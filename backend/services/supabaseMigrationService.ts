
import { supabase } from "@/utils/supabase";
import { dbPromise } from "../database";

const PAGE_SIZE = 500;

async function fetchAll<T>(
  table: string,
  userId?: string
): Promise<T[]> {
  const records: T[] = [];

  for (let offset = 0; ; offset += PAGE_SIZE) {
    let query = supabase
      .from(table)
      .select('*')
      .range(offset, offset + PAGE_SIZE - 1);

    if (userId) {
      query = query.eq('user_id', userId);
    }

    const { data, error } = await query;

    if (error) throw error;

    records.push(...((data ?? []) as T[]));

    if (!data || data.length < PAGE_SIZE) break;
  }

  return records;
}

export async function migrateSupabaseData(userId: string) {
  const db = await dbPromise;

  // Verify local account
  const localUser = await db.getFirstAsync(
    'SELECT id FROM local_users WHERE id = ?',
    [userId]
  );

  if (!localUser) {
    throw new Error('Local user must be initialized first.');
  }

  // Check initial migration status
  const metadata = await db.getFirstAsync<{
    initial_migration_completed: number;
  }>(
    `SELECT initial_migration_completed
     FROM sync_metadata
     WHERE user_id = ?`,
    [userId]
  );

  if (metadata?.initial_migration_completed === 1) {
    return { migrated: false };
  }

  // Fetch existing Supabase data
  const [
    predefinedCategories,
    customCategories,
    collectionItems,
    wishlistItems
  ] = await Promise.all([
    fetchAll('pre_made_categories'),
    fetchAll('categories', userId),
    fetchAll('collection_items', userId),
    fetchAll('wishlist_items', userId)
  ]);

  const now = new Date().toISOString();

  // Save everything locally
  await db.withTransactionAsync(async () => {
    // Predefined categories
    for (const category of predefinedCategories as any[]) {
      await db.runAsync(
        `INSERT INTO categories (
          id, user_id, category_name, category_icon,
          category_color, source_pre_made_id,
          origin, created_at, updated_at, sync_status
        )
        VALUES (?, NULL, ?, ?, ?, NULL, 'predefined', ?, ?, 'synced')
        ON CONFLICT(id) DO UPDATE SET
          category_name = excluded.category_name,
          category_icon = excluded.category_icon,
          category_color = excluded.category_color
        WHERE categories.sync_status = 'synced'`,
        [
          category.id,
          category.category_name,
          category.category_icon,
          category.category_color,
          category.created_at ?? now,
          category.created_at ?? now
        ]
      );
    }

    // User-created categories
    for (const category of customCategories as any[]) {
      await db.runAsync(
        `INSERT INTO categories (
          id, user_id, category_name, category_icon,
          category_color, source_pre_made_id,
          origin, created_at, updated_at, sync_status
        )
        VALUES (?, ?, ?, ?, ?, ?, 'custom', ?, ?, 'synced')
        ON CONFLICT(id) DO UPDATE SET
          category_name = excluded.category_name,
          category_icon = excluded.category_icon,
          category_color = excluded.category_color,
          source_pre_made_id = excluded.source_pre_made_id
        WHERE categories.sync_status = 'synced'`,
        [
          category.id,
          category.user_id,
          category.category_name,
          category.category_icon,
          category.category_color,
          category.source_pre_made_id,
          category.created_at ?? now,
          category.updated_at ?? now
        ]
      );
    }

    // Collection items
    for (const item of collectionItems as any[]) {
      await db.runAsync(
        `INSERT INTO collection_items (
          id, user_id, collectionitem_name,
          collectionitem_amount, category_id,
          category_name, comments, collectionitem_icon,
          collectionitem_color, created_at, updated_at,
          sync_status
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced')
        ON CONFLICT(id) DO UPDATE SET
          collectionitem_name = excluded.collectionitem_name,
          collectionitem_amount = excluded.collectionitem_amount,
          category_id = excluded.category_id,
          category_name = excluded.category_name,
          comments = excluded.comments,
          collectionitem_icon = excluded.collectionitem_icon,
          collectionitem_color = excluded.collectionitem_color,
          updated_at = excluded.updated_at
        WHERE collection_items.sync_status = 'synced'`,
        [
          item.id,
          item.user_id,
          item.collectionitem_name,
          item.collectionitem_amount,
          item.category_id,
          item.category_name,
          item.comments,
          item.collectionitem_icon,
          item.collectionitem_color,
          item.created_at ?? now,
          item.updated_at ?? now
        ]
      );
    }

    // Wishlist items
    for (const item of wishlistItems as any[]) {
      await db.runAsync(
        `INSERT INTO wishlist_items (
          id, user_id, wishlist_name,
          wishlist_amount, status, acquired_at,
          created_at, updated_at, sync_status
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'synced')
        ON CONFLICT(id) DO UPDATE SET
          wishlist_name = excluded.wishlist_name,
          wishlist_amount = excluded.wishlist_amount,
          status = excluded.status,
          acquired_at = excluded.acquired_at,
          updated_at = excluded.updated_at
        WHERE wishlist_items.sync_status = 'synced'`,
        [
          item.id,
          item.user_id,
          item.wishlist_name,
          item.wishlist_amount,
          item.status,
          item.acquired_at,
          item.created_at ?? now,
          item.updated_at ?? now
        ]
      );
    }

    // Mark initial migration complete
    await db.runAsync(
      `INSERT INTO sync_metadata (
        user_id,
        last_pull_at,
        last_full_sync_at,
        initial_migration_completed
      )
      VALUES (?, ?, ?, 1)
      ON CONFLICT(user_id) DO UPDATE SET
        last_pull_at = excluded.last_pull_at,
        last_full_sync_at = excluded.last_full_sync_at,
        initial_migration_completed = 1`,
      [userId, now, now]
    );
  });

  return {
    migrated: true,
    counts: {
      predefinedCategories: predefinedCategories.length,
      customCategories: customCategories.length,
      collectionItems: collectionItems.length,
      wishlistItems: wishlistItems.length
    }
  };
}
