
import { dbPromise } from '..';
import type {
  SyncOperation,
  SyncTable,
} from '../helpers/localMutation';

export type SyncQueueStatus =
  | 'pending'
  | 'processing'
  | 'synced'
  | 'error';

export interface SyncQueueItem {
  id: string;
  user_id: string;
  table_name: SyncTable;
  record_id: string;
  operation: SyncOperation;
  payload: Record<string, unknown> | null;
  status: SyncQueueStatus;
  retry_count: number;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

interface RawSyncQueueItem
  extends Omit<SyncQueueItem, 'payload'> {
  payload: string | null;
}

/**
 * Convert the SQLite JSON payload into an object.
 */
function parseQueueItem(
  item: RawSyncQueueItem
): SyncQueueItem {
  let payload: Record<string, unknown> | null = null;

  if (item.payload) {
    try {
      payload = JSON.parse(item.payload);
    } catch {
      throw new Error(
        `Invalid JSON payload in sync queue item ${item.id}`
      );
    }
  }

  return {
    ...item,
    payload,
  };
}

/**
 * Claim the next pending operation for a user.
 *
 * Changes its status to processing before returning it,
 * preventing another worker from claiming the same item.
 */
export async function claimNextSyncOperation(
  userId: string
): Promise<SyncQueueItem | null> {
  const db = await dbPromise;
  const now = new Date().toISOString();

  let claimedItem: SyncQueueItem | null = null;

  await db.withTransactionAsync(async () => {
    const pendingItem =
      await db.getFirstAsync<RawSyncQueueItem>(
        `SELECT *
         FROM sync_queue
         WHERE user_id = ?
           AND status = 'pending'
         ORDER BY created_at ASC, rowid ASC
         LIMIT 1`,
        [userId]
      );

    if (!pendingItem) return;

    const result = await db.runAsync(
      `UPDATE sync_queue
       SET status = 'processing',
           updated_at = ?
       WHERE id = ?
         AND user_id = ?
         AND status = 'pending'`,
      [now, pendingItem.id, userId]
    );

    if (result.changes === 0) return;

    const updatedItem =
      await db.getFirstAsync<RawSyncQueueItem>(
        `SELECT *
         FROM sync_queue
         WHERE id = ?
           AND user_id = ?`,
        [pendingItem.id, userId]
      );

    if (updatedItem) {
      claimedItem = parseQueueItem(updatedItem);
    }
  });

  return claimedItem;
}

/**
 * Mark an operation as successfully synchronized.
 */
export async function markSyncOperationAsSynced(
  userId: string,
  queueId: string
): Promise<void> {
  const db = await dbPromise;

  await db.runAsync(
    `UPDATE sync_queue
     SET status = 'synced',
         last_error = NULL,
         updated_at = ?
     WHERE id = ?
       AND user_id = ?
       AND status = 'processing'`,
    [new Date().toISOString(), queueId, userId]
  );
}

/**
 * Mark an operation as failed and record its error.
 */
export async function markSyncOperationAsFailed(
  userId: string,
  queueId: string,
  error: unknown
): Promise<void> {
  const db = await dbPromise;

  const errorMessage =
    error instanceof Error
      ? error.message
      : String(error);

  await db.runAsync(
    `UPDATE sync_queue
     SET status = 'error',
         retry_count = retry_count + 1,
         last_error = ?,
         updated_at = ?
     WHERE id = ?
       AND user_id = ?
       AND status = 'processing'`,
    [
      errorMessage,
      new Date().toISOString(),
      queueId,
      userId,
    ]
  );
}

/**
 * Recover operations that were left processing
 * after an unexpected app shutdown.
 *
 * Only recovers operations that have been processing
 * longer than the specified threshold.
 */
export async function recoverStaleSyncOperations(
  userId: string,
  staleAfterMs = 5 * 60 * 1000
): Promise<void> {
  const db = await dbPromise;

  const staleBefore = new Date(
    Date.now() - staleAfterMs
  ).toISOString();

  await db.runAsync(
    `UPDATE sync_queue
     SET status = 'pending',
         updated_at = ?
     WHERE user_id = ?
       AND status = 'processing'
       AND updated_at <= ?`,
    [
      new Date().toISOString(),
      userId,
      staleBefore,
    ]
  );
}

/**
 * Retry operations previously marked as errors.
 */
export async function retryFailedSyncOperations(
  userId: string
): Promise<void> {
  const db = await dbPromise;

  await db.runAsync(
    `UPDATE sync_queue
     SET status = 'pending',
         last_error = NULL,
         updated_at = ?
     WHERE user_id = ?
       AND status = 'error'`,
    [new Date().toISOString(), userId]
  );
}

/**
 * Remove successfully synchronized queue entries.
 *
 * Call only after their successful completion.
 */
export async function clearSyncedOperations(
  userId: string
): Promise<void> {
  const db = await dbPromise;

  await db.runAsync(
    `DELETE FROM sync_queue
     WHERE user_id = ?
       AND status = 'synced'`,
    [userId]
  );
}

/**
 * Get the number of operations in each queue status.
 */
export async function getSyncQueueCounts(
  userId: string
): Promise<Record<SyncQueueStatus, number>> {
  const db = await dbPromise;

  const rows = await db.getAllAsync<{
    status: SyncQueueStatus;
    count: number;
  }>(
    `SELECT status, COUNT(*) AS count
     FROM sync_queue
     WHERE user_id = ?
     GROUP BY status`,
    [userId]
  );

  const counts: Record<SyncQueueStatus, number> = {
    pending: 0,
    processing: 0,
    synced: 0,
    error: 0,
  };

  for (const row of rows) {
    counts[row.status] = row.count;
  }

  return counts;
}
