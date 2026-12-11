
import * as Crypto from 'expo-crypto';
import { dbPromise } from '..';
import { queueLocalMutation } from '../helpers/localMutation';

export interface Category {
  id: string;
  user_id: string | null;
  category_name: string;
  category_icon: string;
  category_color: string;
  source_pre_made_id: string | null;
  origin: 'predefined' | 'custom';
  created_at: string | null;
  updated_at: string | null;
}

export interface LocalCategory extends Category {
  deleted_at: string | null;
  sync_status: 'pending' | 'synced' | 'error';
}

export interface CreateCategoryInput {
  category_name: string;
  category_icon: string;
  category_color: string;
  source_pre_made_id?: string | null;
}

export type UpdateCategoryInput = Partial<CreateCategoryInput>;

export async function getCategories(userId: string) {
  const db = await dbPromise;

  return db.getAllAsync<LocalCategory>(
    `SELECT *
     FROM categories
     WHERE deleted_at IS NULL
       AND (user_id IS NULL OR user_id = ?)
     ORDER BY category_name COLLATE NOCASE ASC`,
    [userId]
  );
}

export async function getCategoryById(
  userId: string,
  categoryId: string
) {
  const db = await dbPromise;

  return db.getFirstAsync<LocalCategory>(
    `SELECT *
     FROM categories
     WHERE id = ?
       AND deleted_at IS NULL
       AND (user_id IS NULL OR user_id = ?)`,
    [categoryId, userId]
  );
}

export async function createCategory(
  userId: string,
  input: CreateCategoryInput
) {
  const db = await dbPromise;
  const id = Crypto.randomUUID();
  const now = new Date().toISOString();

  const payload = {
    id,
    user_id: userId,
    category_name: input.category_name,
    category_icon: input.category_icon,
    category_color: input.category_color,
    source_pre_made_id: input.source_pre_made_id ?? null,
    created_at: now,
    updated_at: now,
  };

  await db.withTransactionAsync(async () => {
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
        sync_status
      )
      VALUES (?, ?, ?, ?, ?, ?, 'custom', ?, ?, 'pending')`,
      [
        id,
        userId,
        payload.category_name,
        payload.category_icon,
        payload.category_color,
        payload.source_pre_made_id,
        now,
        now,
      ]
    );

    await queueLocalMutation(
      userId,
      'categories',
      id,
      'INSERT',
      payload
    );
  });

  return id;
}

export async function updateCategory(
  userId: string,
  categoryId: string,
  input: UpdateCategoryInput
) {
  const db = await dbPromise;

  const allowedFields = [
    'category_name',
    'category_icon',
    'category_color',
    'source_pre_made_id',
  ] as const;

  const updates = allowedFields.filter(
    field => input[field] !== undefined
  );

  if (!updates.length) return;

  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    const result = await db.runAsync(
      `UPDATE categories
       SET ${updates.map(field => `${field} = ?`).join(', ')},
           updated_at = ?,
           sync_status = 'pending'
       WHERE id = ?
         AND user_id = ?
         AND origin = 'custom'
         AND deleted_at IS NULL`,
      [
        ...updates.map(field => input[field]),
        now,
        categoryId,
        userId,
      ]
    );

    if (result.changes === 0) {
      throw new Error('Custom category not found.');
    }

    const record = await db.getFirstAsync<LocalCategory>(
      `SELECT *
       FROM categories
       WHERE id = ?
         AND user_id = ?
         AND origin = 'custom'
         AND deleted_at IS NULL`,
      [categoryId, userId]
    );

    if (!record) {
      throw new Error(
        'Updated category could not be retrieved.'
      );
    }

    // Explicit Supabase-compatible payload.
    await queueLocalMutation(
      userId,
      'categories',
      categoryId,
      'UPDATE',
      {
        id: record.id,
        user_id: record.user_id,
        category_name: record.category_name,
        category_icon: record.category_icon,
        category_color: record.category_color,
        source_pre_made_id: record.source_pre_made_id,
        created_at: record.created_at,
        updated_at: record.updated_at,
      }
    );
  });
}

export async function deleteCategory(
  userId: string,
  categoryId: string
) {
  const db = await dbPromise;
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    const result = await db.runAsync(
      `UPDATE categories
       SET deleted_at = ?,
           updated_at = ?,
           sync_status = 'pending'
       WHERE id = ?
         AND user_id = ?
         AND origin = 'custom'
         AND deleted_at IS NULL`,
      [now, now, categoryId, userId]
    );

    if (result.changes === 0) {
      throw new Error('Custom category not found.');
    }

    await queueLocalMutation(
      userId,
      'categories',
      categoryId,
      'DELETE',
      {
        id: categoryId,
        user_id: userId,
        deleted_at: now,
      }
    );
  });
}
