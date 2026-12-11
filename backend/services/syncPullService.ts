
import { dbPromise } from "../database";
import { supabase } from '@/utils/supabase';

interface SyncMetadata {
  user_id: string;
  last_pull_at: string | null;
  last_full_sync_at: string | null;
  initial_migration_completed: number;
}

interface RemoteCategory {
  id: string;
  user_id: string;
  category_name: string;
  category_icon: string;
  category_color: string;
  source_pre_made_id: string | null;
  created_at: string | null;
  updated_at: string | null;
}

interface RemoteCollectionItem {
  id: string;
  user_id: string;
  collectionitem_name: string;
  collectionitem_amount: number;
  category_id: string | null;
  category_name: string | null;
  comments: string | null;
  collectionitem_icon: string | null;
  collectionitem_color: string | null;
  created_at: string | null;
  updated_at: string | null;
}

interface RemoteWishlistItem {
  id: string;
  user_id: string;
  wishlist_name: string;
  wishlist_amount: number;
  status: string;
  acquired_at: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface PullResult {
  categories: number;
  collectionItems: number;
  wishlistItems: number;
  pulledAt: string;
}

/**
 * Retrieve the last successful pull timestamp.
 */
async function getSyncMetadata(
  userId: string
): Promise<SyncMetadata> {
  const db = await dbPromise;

  const metadata = await db.getFirstAsync<SyncMetadata>(
    `SELECT *
     FROM sync_metadata
     WHERE user_id = ?`,
    [userId]
  );

  if (!metadata) {
    throw new Error(
      'Sync metadata not found. Complete the initial migration first.'
    );
  }

  if (!metadata.initial_migration_completed) {
    throw new Error(
      'Initial Supabase migration has not been completed.'
    );
  }

  return metadata;
}

/**
 * Build the incremental Supabase query.
 *
 * The upper timestamp prevents changes made after this pull
 * started from being accidentally skipped.
 */
function applyPullRange<T extends {
  updated_at: string | null;
}>(
  query: any,
  lastPullAt: string | null,
  pullStartedAt: string
) {
  let rangedQuery = query;

  if (lastPullAt) {
    rangedQuery = rangedQuery.gt(
      'updated_at',
      lastPullAt
    );
  }

  return rangedQuery.lte(
    'updated_at',
    pullStartedAt
  );
}

/**
 * Fetch changed categories from Supabase.
 */
async function fetchRemoteCategories(
  userId: string,
  lastPullAt: string | null,
  pullStartedAt: string
): Promise<RemoteCategory[]> {
  const query = supabase
    .from('categories')
    .select(
      'id, user_id, category_name, category_icon, category_color, source_pre_made_id, created_at, updated_at'
    )
    .eq('user_id', userId);

  const { data, error } = await applyPullRange(
    query,
    lastPullAt,
    pullStartedAt
  );

  if (error) throw error;

  return (data ?? []) as RemoteCategory[];
}

/**
 * Fetch changed collection items from Supabase.
 */
async function fetchRemoteCollectionItems(
  userId: string,
  lastPullAt: string | null,
  pullStartedAt: string
): Promise<RemoteCollectionItem[]> {
  const query = supabase
    .from('collection_items')
    .select(
      'id, user_id, collectionitem_name, collectionitem_amount, category_id, category_name, comments, collectionitem_icon, collectionitem_color, created_at, updated_at'
    )
    .eq('user_id', userId);

  const { data, error } = await applyPullRange(
    query,
    lastPullAt,
    pullStartedAt
  );

  if (error) throw error;

  return (data ?? []) as RemoteCollectionItem[];
}

/**
 * Fetch changed wishlist items from Supabase.
 */
async function fetchRemoteWishlistItems(
  userId: string,
  lastPullAt: string | null,
  pullStartedAt: string
): Promise<RemoteWishlistItem[]> {
  const query = supabase
    .from('wishlist_items')
    .select(
      'id, user_id, wishlist_name, wishlist_amount, status, acquired_at, created_at, updated_at'
    )
    .eq('user_id', userId);

  const { data, error } = await applyPullRange(
    query,
    lastPullAt,
    pullStartedAt
  );

  if (error) throw error;

  return (data ?? []) as RemoteWishlistItem[];
}

/**
 * Apply remote categories to SQLite.
 *
 * Pending/error local records and local tombstones are protected.
 */
async function applyRemoteCategories(
  rows: RemoteCategory[]
): Promise<void> {
  const db = await dbPromise;

  for (const item of rows) {
    await db.runAsync(
      `INSERT INTO categories (
        id,
        user_id,
        category_name,
        category_icon,
        category_color,
        source_pre_made_id,
        origin,
        created_at,
        updated_at,
        deleted_at,
        sync_status
      )
      VALUES (?, ?, ?, ?, ?, ?, 'custom', ?, ?, NULL, 'synced')
      ON CONFLICT(id) DO UPDATE SET
        category_name = excluded.category_name,
        category_icon = excluded.category_icon,
        category_color = excluded.category_color,
        source_pre_made_id = excluded.source_pre_made_id,
        created_at = excluded.created_at,
        updated_at = excluded.updated_at
      WHERE categories.sync_status = 'synced'
        AND categories.deleted_at IS NULL`,
      [
        item.id,
        item.user_id,
        item.category_name,
        item.category_icon,
        item.category_color,
        item.source_pre_made_id,
        item.created_at,
        item.updated_at,
      ]
    );
  }
}

/**
 * Apply remote collection items to SQLite.
 */
async function applyRemoteCollectionItems(
  rows: RemoteCollectionItem[]
): Promise<void> {
  const db = await dbPromise;

  for (const item of rows) {
    await db.runAsync(
      `INSERT INTO collection_items (
        id,
        user_id,
        collectionitem_name,
        collectionitem_amount,
        category_id,
        category_name,
        comments,
        collectionitem_icon,
        collectionitem_color,
        created_at,
        updated_at,
        deleted_at,
        sync_status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'synced')
      ON CONFLICT(id) DO UPDATE SET
        collectionitem_name = excluded.collectionitem_name,
        collectionitem_amount = excluded.collectionitem_amount,
        category_id = excluded.category_id,
        category_name = excluded.category_name,
        comments = excluded.comments,
        collectionitem_icon = excluded.collectionitem_icon,
        collectionitem_color = excluded.collectionitem_color,
        created_at = excluded.created_at,
        updated_at = excluded.updated_at
      WHERE collection_items.sync_status = 'synced'
        AND collection_items.deleted_at IS NULL`,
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
        item.created_at,
        item.updated_at,
      ]
    );
  }
}

/**
 * Apply remote wishlist items to SQLite.
 */
async function applyRemoteWishlistItems(
  rows: RemoteWishlistItem[]
): Promise<void> {
  const db = await dbPromise;

  for (const item of rows) {
    await db.runAsync(
      `INSERT INTO wishlist_items (
        id,
        user_id,
        wishlist_name,
        wishlist_amount,
        status,
        acquired_at,
        created_at,
        updated_at,
        deleted_at,
        sync_status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 'synced')
      ON CONFLICT(id) DO UPDATE SET
        wishlist_name = excluded.wishlist_name,
        wishlist_amount = excluded.wishlist_amount,
        status = excluded.status,
        acquired_at = excluded.acquired_at,
        created_at = excluded.created_at,
        updated_at = excluded.updated_at
      WHERE wishlist_items.sync_status = 'synced'
        AND wishlist_items.deleted_at IS NULL`,
      [
        item.id,
        item.user_id,
        item.wishlist_name,
        item.wishlist_amount,
        item.status,
        item.acquired_at,
        item.created_at,
        item.updated_at,
      ]
    );
  }
}

/**
 * Pull remote changes and apply them to local SQLite.
 */
export async function pullRemoteChanges(
  userId: string
): Promise<PullResult> {
  const db = await dbPromise;

  const metadata = await getSyncMetadata(userId);

  // Capture this before fetching so later remote changes
  // will be picked up on the next pull.
  const pullStartedAt = new Date().toISOString();

  const [
    categories,
    collectionItems,
    wishlistItems,
  ] = await Promise.all([
    fetchRemoteCategories(
      userId,
      metadata.last_pull_at,
      pullStartedAt
    ),
    fetchRemoteCollectionItems(
      userId,
      metadata.last_pull_at,
      pullStartedAt
    ),
    fetchRemoteWishlistItems(
      userId,
      metadata.last_pull_at,
      pullStartedAt
    ),
  ]);

  await db.withTransactionAsync(async () => {
    await applyRemoteCategories(categories);
    await applyRemoteCollectionItems(collectionItems);
    await applyRemoteWishlistItems(wishlistItems);

    await db.runAsync(
      `UPDATE sync_metadata
       SET last_pull_at = ?
       WHERE user_id = ?`,
      [pullStartedAt, userId]
    );
  });

  return {
    categories: categories.length,
    collectionItems: collectionItems.length,
    wishlistItems: wishlistItems.length,
    pulledAt: pullStartedAt,
  };
}
