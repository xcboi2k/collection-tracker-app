
import * as Crypto from 'expo-crypto';
import { dbPromise } from '..';
import { queueLocalMutation } from '../helpers/localMutation';

export interface CollectionItem {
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

export interface LocalCollectionItem extends CollectionItem {
  deleted_at: string | null;
  sync_status: 'pending' | 'synced' | 'error';
}

export type CreateCollectionInput = Pick<
  CollectionItem,
  'collectionitem_name'
> & Partial<
  Pick<
    CollectionItem,
    | 'collectionitem_amount'
    | 'category_id'
    | 'category_name'
    | 'comments'
    | 'collectionitem_icon'
    | 'collectionitem_color'
  >
>;

export type UpdateCollectionInput =
  Partial<CreateCollectionInput>;

export async function getCollections(userId: string) {
  const db = await dbPromise;

  return db.getAllAsync<LocalCollectionItem>(
    `SELECT *
     FROM collection_items
     WHERE user_id = ?
       AND deleted_at IS NULL
     ORDER BY created_at DESC`,
    [userId]
  );
}

export async function getCollectionById(
  userId: string,
  itemId: string
) {
  const db = await dbPromise;

  return db.getFirstAsync<LocalCollectionItem>(
    `SELECT *
     FROM collection_items
     WHERE id = ?
       AND user_id = ?
       AND deleted_at IS NULL`,
    [itemId, userId]
  );
}

export async function createCollection(
  userId: string,
  input: CreateCollectionInput
) {
  const db = await dbPromise;
  const id = Crypto.randomUUID();
  const now = new Date().toISOString();

  const item = {
    id,
    user_id: userId,
    collectionitem_name: input.collectionitem_name,
    collectionitem_amount: input.collectionitem_amount ?? 0,
    category_id: input.category_id ?? null,
    category_name: input.category_name ?? null,
    comments: input.comments ?? null,
    collectionitem_icon: input.collectionitem_icon ?? null,
    collectionitem_color: input.collectionitem_color ?? null,
    created_at: now,
    updated_at: now,
  };

  await db.withTransactionAsync(async () => {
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
        sync_status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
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

    await queueLocalMutation(
      userId,
      'collection_items',
      id,
      'INSERT',
      item
    );
  });

  return id;
}

export async function updateCollection(
  userId: string,
  itemId: string,
  input: UpdateCollectionInput
) {
  const db = await dbPromise;

  const allowedFields = [
    'collectionitem_name',
    'collectionitem_amount',
    'category_id',
    'category_name',
    'comments',
    'collectionitem_icon',
    'collectionitem_color',
  ] as const;

  const updates = allowedFields.filter(
    field => input[field] !== undefined
  );

  if (!updates.length) return;

  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    const result = await db.runAsync(
      `UPDATE collection_items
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
      throw new Error('Collection item not found.');
    }

    const record =
      await db.getFirstAsync<LocalCollectionItem>(
        `SELECT *
         FROM collection_items
         WHERE id = ?
           AND user_id = ?
           AND deleted_at IS NULL`,
        [itemId, userId]
      );

    if (!record) {
      throw new Error(
        'Updated collection item could not be retrieved.'
      );
    }

    // Explicit Supabase-compatible payload.
    await queueLocalMutation(
      userId,
      'collection_items',
      itemId,
      'UPDATE',
      {
        id: record.id,
        user_id: record.user_id,
        collectionitem_name: record.collectionitem_name,
        collectionitem_amount: record.collectionitem_amount,
        category_id: record.category_id,
        category_name: record.category_name,
        comments: record.comments,
        collectionitem_icon: record.collectionitem_icon,
        collectionitem_color: record.collectionitem_color,
        created_at: record.created_at,
        updated_at: record.updated_at,
      }
    );
  });
}

export async function deleteCollection(
  userId: string,
  itemId: string
) {
  const db = await dbPromise;
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    const result = await db.runAsync(
      `UPDATE collection_items
       SET deleted_at = ?,
           updated_at = ?,
           sync_status = 'pending'
       WHERE id = ?
         AND user_id = ?
         AND deleted_at IS NULL`,
      [now, now, itemId, userId]
    );

    if (result.changes === 0) {
      throw new Error('Collection item not found.');
    }

    await queueLocalMutation(
      userId,
      'collection_items',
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
