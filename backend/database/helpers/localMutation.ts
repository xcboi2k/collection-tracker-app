
import * as Crypto from 'expo-crypto';
import { dbPromise } from '..';

export type SyncOperation = 'INSERT' | 'UPDATE' | 'DELETE';

export type SyncTable =
  | 'categories'
  | 'collection_items'
  | 'wishlist_items';

export async function queueLocalMutation(
  userId: string,
  tableName: SyncTable,
  recordId: string,
  operation: SyncOperation,
  payload: Record<string, unknown>
) {
  const db = await dbPromise;
  const now = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO sync_queue (
      id,
      user_id,
      table_name,
      record_id,
      operation,
      payload,
      status,
      retry_count,
      created_at,
      updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?)`,
    [
      Crypto.randomUUID(),
      userId,
      tableName,
      recordId,
      operation,
      JSON.stringify(payload),
      now,
      now,
    ]
  );
}
