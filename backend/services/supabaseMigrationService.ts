
import { supabase } from "@/utils/supabase";
import { dbPromise } from "../database";

type SupabaseRow = Record<string, any>;

const PAGE_SIZE = 500;

async function fetchAll(
  table: string,
  userId?: string
): Promise<SupabaseRow[]> {
  const records: SupabaseRow[] = [];
  let from = 0;

  while (true) {
    let query = (supabase as any)
      .from(table)
      .select('*')
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (userId) {
      query = query.eq('user_id', userId);
    }

    const { data, error } = await query;

    if (error) throw error;

    records.push(...(data ?? []));

    if (!data || data.length < PAGE_SIZE) break;

    from += PAGE_SIZE;
  }

  return records;
}

export async function migrateSupabaseData(userId: string) {
  const db = await dbPromise;

  // Ensure the local user exists first.
  const localUser = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM local_users WHERE id = ?',
    [userId]
  );

  if (!localUser) {
    throw new Error('Local user must be saved before migration.');
  }

  // Prevent repeating the initial migration.
  const metadata = await db.getFirstAsync<{
    initial_migration_completed: number;
  }>(
    'SELECT initial_migration_completed FROM sync_metadata WHERE user_id = ?',
    [userId]
  );

  if (metadata?.initial_migration_completed === 1) {
    return;
  }

  // Fetch remote data before starting the local transaction.
  const [
    predefinedCategories,
    customCategories,
    collectionItems,
    wishlistItems,
  ] = await Promise.all([
    fetchAll('pre_made_categories'),
    fetchAll('categories', userId),
    fetchAll('collection_items', userId),
    fetchAll('wishlist_items', userId),
  ]);

  await db.withTransactionAsync(async () => {
    // 1. Predefined categories
    for (const category of predefinedCategories) {
      await db.runAsync(
        `INSERT INTO categories (
          id, user_id, category_name, category_icon,
          category_color, source_pre_made_id, origin,
          created_at, updated_at, sync_status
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
          category.created_at ?? null,
          category.created_at ?? null,
        ]
      );
    }

    // 2. Custom categories
    for (const category of customCategories) {
      await db.runAsync(
        `INSERT INTO categories (
          id, user_id, category_name, category_icon,
          category_color, source_pre_made_id, origin,
          created_at, updated_at, sync_status
        )
        VALUES (?, ?, ?, ?, ?, ?, 'custom', ?, ?, 'synced')
        ON CONFLICT(id) DO UPDATE SET
          category_name = excluded.category_name,
          category_icon = excluded.category_icon,
          category_color = excluded.category_color,
          source_pre_made_id = excluded.source_pre_made_id,
          updated_at = excluded.updated_at
        WHERE categories.sync_status = 'synced'`,
        [
          category.id,
          userId,
          category.category_name,
          category.category_icon,
          category.category_color,
          category.source_pre_made_id ?? null,
          category.created_at ?? null,
          category.updated_at ?? null,
        ]
      );
    }

    // 3. Collection items
    for (const item of collectionItems) {
      await db.runAsync(
        `INSERT INTO collection_items (
          id, user_id, collectionitem_name,
          collectionitem_amount, category_id, category_name,
          comments, collectionitem_icon, collectionitem_color,
          created_at, updated_at, sync_status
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
          userId,
          item.collectionitem_name,
          item.collectionitem_amount ?? 0,
          item.category_id ?? null,
          item.category_name ?? null,
          item.comments ?? null,
          item.collectionitem_icon ?? null,
          item.collectionitem_color ?? null,
          item.created_at ?? null,
          item.updated_at ?? null,
        ]
      );
    }

    // 4. Wishlist items
    for (const item of wishlistItems) {
      await db.runAsync(
        `INSERT INTO wishlist_items (
          id, user_id, wishlist_name, wishlist_amount,
          status, acquired_at, created_at, updated_at,
          sync_status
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
          userId,
          item.wishlist_name,
          item.wishlist_amount ?? 0,
          item.status ?? 'active',
          item.acquired_at ?? null,
          item.created_at ?? null,
          item.updated_at ?? null,
        ]
      );
    }

    // 5. Mark migration complete only after all inserts succeed.
    await db.runAsync(
      `INSERT INTO sync_metadata (
        user_id, initial_migration_completed, last_pull_at
      )
      VALUES (?, 1, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        initial_migration_completed = 1,
        last_pull_at = excluded.last_pull_at`,
      [userId, new Date().toISOString()]
    );
  });
}

export async function checkLocalMigration(userId: string) {
  const db = await dbPromise;

  const categories = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) as count
     FROM categories
     WHERE user_id = ? OR user_id IS NULL`,
    [userId]
  );

  const collections = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) as count
     FROM collection_items
     WHERE user_id = ?`,
    [userId]
  );

  const wishlist = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) as count
     FROM wishlist_items
     WHERE user_id = ?`,
    [userId]
  );

  const metadata = await db.getFirstAsync(
    `SELECT * FROM sync_metadata WHERE user_id = ?`,
    [userId]
  );

  console.log('migration check:',{
    categories: categories?.count,
    collectionItems: collections?.count,
    wishlistItems: wishlist?.count,
    metadata,
  });
}
