
import * as Crypto from 'expo-crypto';
import { dbPromise } from '..';
import { queueLocalMutation } from '../helpers/localMutation';

export type WishlistStatus = 'active' | 'acquired';

export interface WishlistItem {
  id: string;
  user_id: string;
  wishlist_name: string;
  wishlist_amount: number;
  status: WishlistStatus;
  acquired_at: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface LocalWishlistItem extends WishlistItem {
  deleted_at: string | null;
  sync_status: 'pending' | 'synced' | 'error';
}

export type CreateWishlistInput = {
  wishlist_name: string;
  wishlist_amount?: number;
  status?: WishlistStatus;
  acquired_at?: string | null;
};

export type UpdateWishlistInput =
  Partial<CreateWishlistInput>;

export async function getWishlistItems(userId: string) {
  const db = await dbPromise;

  return db.getAllAsync<LocalWishlistItem>(
    `SELECT *
     FROM wishlist_items
     WHERE user_id = ?
       AND deleted_at IS NULL
     ORDER BY created_at DESC`,
    [userId]
  );
}

export async function getWishlistItemById(
  userId: string,
  itemId: string
) {
  const db = await dbPromise;

  return db.getFirstAsync<LocalWishlistItem>(
    `SELECT *
     FROM wishlist_items
     WHERE id = ?
       AND user_id = ?
       AND deleted_at IS NULL`,
    [itemId, userId]
  );
}

export async function createWishlistItem(
  userId: string,
  input: CreateWishlistInput
) {
  const db = await dbPromise;
  const id = Crypto.randomUUID();
  const now = new Date().toISOString();

  const item = {
    id,
    user_id: userId,
    wishlist_name: input.wishlist_name,
    wishlist_amount: input.wishlist_amount ?? 0,
    status: input.status ?? 'active',
    acquired_at: input.acquired_at ?? null,
    created_at: now,
    updated_at: now,
  };

  await db.withTransactionAsync(async () => {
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
        sync_status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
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

    await queueLocalMutation(
      userId,
      'wishlist_items',
      id,
      'INSERT',
      item
    );
  });

  return id;
}

export async function updateWishlistItem(
  userId: string,
  itemId: string,
  input: UpdateWishlistInput
) {
  const db = await dbPromise;

  const allowedFields = [
    'wishlist_name',
    'wishlist_amount',
    'status',
    'acquired_at',
  ] as const;

  const updates = allowedFields.filter(
    field => input[field] !== undefined
  );

  if (!updates.length) return;

  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    const result = await db.runAsync(
      `UPDATE wishlist_items
       SET ${updates.map(field => `${field} = ?`).join(', ')},
           updated_at = ?,
           sync_status = 'pending'
       WHERE id = ?
         AND user_id = ?
         AND deleted_at IS NULL`,
      [
        ...updates.map(field => input[field]),
        now,
        itemId,
        userId,
      ]
    );

    if (result.changes === 0) {
      throw new Error('Wishlist item not found.');
    }

    const record =
      await db.getFirstAsync<LocalWishlistItem>(
        `SELECT *
         FROM wishlist_items
         WHERE id = ?
           AND user_id = ?
           AND deleted_at IS NULL`,
        [itemId, userId]
      );

    if (!record) {
      throw new Error(
        'Updated wishlist item could not be retrieved.'
      );
    }

    // Explicit Supabase-compatible payload.
    await queueLocalMutation(
      userId,
      'wishlist_items',
      itemId,
      'UPDATE',
      {
        id: record.id,
        user_id: record.user_id,
        wishlist_name: record.wishlist_name,
        wishlist_amount: record.wishlist_amount,
        status: record.status,
        acquired_at: record.acquired_at,
        created_at: record.created_at,
        updated_at: record.updated_at,
      }
    );
  });
}

export async function deleteWishlistItem(
  userId: string,
  itemId: string
) {
  const db = await dbPromise;
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    const result = await db.runAsync(
      `UPDATE wishlist_items
       SET deleted_at = ?,
           updated_at = ?,
           sync_status = 'pending'
       WHERE id = ?
         AND user_id = ?
         AND deleted_at IS NULL`,
      [now, now, itemId, userId]
    );

    if (result.changes === 0) {
      throw new Error('Wishlist item not found.');
    }

    await queueLocalMutation(
      userId,
      'wishlist_items',
      itemId,
      'DELETE',
      {
        id: itemId,
        user_id: userId,
        deleted_at: now,
      }
    );
  });
}
