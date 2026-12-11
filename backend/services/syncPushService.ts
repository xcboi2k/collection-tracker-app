
import { dbPromise } from '../database';
import { supabase } from '@/utils/supabase';

import {
  claimNextSyncOperation,
  markSyncOperationAsFailed,
} from '../database/repositories/syncQueueRepository';

import type {
  SyncQueueItem,
} from '../database/repositories/syncQueueRepository';

type PushResult = {
  processed: number;
  failed: number;
};

/**
 * Validate that the payload belongs to the queue operation.
 */
function validatePayload(
  item: SyncQueueItem
): Record<string, unknown> {
  const payload = item.payload;

  if (!payload) {
    throw new Error(
      `Missing payload for sync operation ${item.id}`
    );
  }

  if (payload.id !== item.record_id) {
    throw new Error(
      `Record ID mismatch in sync operation ${item.id}`
    );
  }

  if (payload.user_id !== item.user_id) {
    throw new Error(
      `User ID mismatch in sync operation ${item.id}`
    );
  }

  return payload;
}

/**
 * Insert or update a record in Supabase.
 *
 * Uses the existing local UUID as the remote ID.
 */
async function pushInsert(
  tableName: SyncQueueItem['table_name'],
  payload: Record<string, unknown>
): Promise<void> {
  let result;

  switch (tableName) {
    case 'categories':
      result = await supabase
        .from('categories')
        .upsert(payload as never, {
          onConflict: 'id',
        });
      break;

    case 'collection_items':
      result = await supabase
        .from('collection_items')
        .upsert(payload as never, {
          onConflict: 'id',
        });
      break;

    case 'wishlist_items':
      result = await supabase
        .from('wishlist_items')
        .upsert(payload as never, {
          onConflict: 'id',
        });
      break;

    default:
      throw new Error(
        `Unsupported sync table: ${tableName}`
      );
  }

  if (result.error) {
    throw result.error;
  }
}

/**
 * Update an existing record in Supabase.
 */
async function pushUpdate(
  tableName: SyncQueueItem['table_name'],
  payload: Record<string, unknown>
): Promise<void> {
  const { id, user_id, ...updateData } = payload;

  let result;

  switch (tableName) {
    case 'categories':
      result = await supabase
        .from('categories')
        .update(updateData as never)
        .eq('id', String(id))
        .eq('user_id', String(user_id))
        .select('id')
        .maybeSingle();
      break;

    case 'collection_items':
      result = await supabase
        .from('collection_items')
        .update(updateData as never)
        .eq('id', String(id))
        .eq('user_id', String(user_id))
        .select('id')
        .maybeSingle();
      break;

    case 'wishlist_items':
      result = await supabase
        .from('wishlist_items')
        .update(updateData as never)
        .eq('id', String(id))
        .eq('user_id', String(user_id))
        .select('id')
        .maybeSingle();
      break;

    default:
      throw new Error(
        `Unsupported sync table: ${tableName}`
      );
  }

  if (result.error) {
    throw result.error;
  }

  if (!result.data) {
    throw new Error(
      `Remote ${tableName} record ${String(id)} was not found for update.`
    );
  }
}

/**
 * Delete a record from Supabase.
 *
 * A record that is already absent is treated as successfully deleted.
 */
async function pushDelete(
  tableName: SyncQueueItem['table_name'],
  payload: Record<string, unknown>
): Promise<void> {
  const id = String(payload.id);
  const userId = String(payload.user_id);

  let result;

  switch (tableName) {
    case 'categories':
      result = await supabase
        .from('categories')
        .delete()
        .eq('id', id)
        .eq('user_id', userId);
      break;

    case 'collection_items':
      result = await supabase
        .from('collection_items')
        .delete()
        .eq('id', id)
        .eq('user_id', userId);
      break;

    case 'wishlist_items':
      result = await supabase
        .from('wishlist_items')
        .delete()
        .eq('id', id)
        .eq('user_id', userId);
      break;

    default:
      throw new Error(
        `Unsupported sync table: ${tableName}`
      );
  }

  if (result.error) {
    throw result.error;
  }
}

/**
 * Apply a single queued operation to Supabase.
 */
async function pushOperation(
  item: SyncQueueItem
): Promise<void> {
  const payload = validatePayload(item);

  switch (item.operation) {
    case 'INSERT':
      await pushInsert(item.table_name, payload);
      break;

    case 'UPDATE':
      await pushUpdate(item.table_name, payload);
      break;

    case 'DELETE':
      await pushDelete(item.table_name, payload);
      break;

    default:
      throw new Error(
        `Unsupported operation: ${item.operation}`
      );
  }
}

/**
 * Mark the corresponding local record as synchronized.
 *
 * Deleted records remain as local tombstones so that a
 * subsequent pull does not restore them.
 */
async function markLocalRecordAsSynced(
  item: SyncQueueItem
): Promise<void> {
  const db = await dbPromise;

  await db.runAsync(
    `UPDATE ${item.table_name}
     SET sync_status = 'synced'
     WHERE id = ?
       AND user_id = ?`,
    [item.record_id, item.user_id]
  );
}

/**
 * Push pending changes for one user.
 *
 * Stops at the first failed operation to preserve queue order.
 */
export async function pushPendingChanges(
  userId: string,
  maxOperations = 50
): Promise<PushResult> {
  let processed = 0;
  let failed = 0;

  for (
    let index = 0;
    index < maxOperations;
    index += 1
  ) {
    const item = await claimNextSyncOperation(userId);

    if (!item) {
      break;
    }

    try {
      await pushOperation(item);

      const db = await dbPromise;

      // Keep the local record and queue status consistent.
      await db.withTransactionAsync(async () => {
        await markLocalRecordAsSynced(item);

        await db.runAsync(
          `UPDATE sync_queue
           SET status = 'synced',
               last_error = NULL,
               updated_at = ?
           WHERE id = ?
             AND user_id = ?
             AND status = 'processing'`,
          [
            new Date().toISOString(),
            item.id,
            userId,
          ]
        );
      });

      processed += 1;
    } catch (error) {
      failed += 1;

      await markSyncOperationAsFailed(
        userId,
        item.id,
        error
      );

      // Stop here to avoid processing later dependent records.
      break;
    }
  }

  return {
    processed,
    failed,
  };
}
