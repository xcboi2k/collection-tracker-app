
import { dbPromise } from '../database';

import {
  recoverStaleSyncOperations,
  retryFailedSyncOperations,
  getSyncQueueCounts,
} from '../database/repositories/syncQueueRepository';

import { pushPendingChanges } from './syncPushService';
import { pullRemoteChanges } from './syncPullService';

export interface SyncOptions {
  /**
   * Retry operations previously marked as errors.
   * Defaults to false.
   */
  retryFailed?: boolean;

  /**
   * Maximum number of queued operations to push
   * in one synchronization attempt.
   */
  maxOperations?: number;
}

export interface SyncResult {
  success: boolean;
  skipped: boolean;
  message: string;
  pushed: number;
  failed: number;
  pulled: {
    categories: number;
    collectionItems: number;
    wishlistItems: number;
  };
  queue: {
    pending: number;
    processing: number;
    synced: number;
    error: number;
  };
}

// Prevent overlapping sync operations for the same user
// within this JavaScript runtime.
const activeSyncUsers = new Set<string>();

/**
 * Verify that the initial migration has completed.
 */
async function verifyInitialMigration(
  userId: string
): Promise<void> {
  const db = await dbPromise;

  const metadata = await db.getFirstAsync<{
    initial_migration_completed: number;
  }>(
    `SELECT initial_migration_completed
     FROM sync_metadata
     WHERE user_id = ?`,
    [userId]
  );

  if (!metadata?.initial_migration_completed) {
    throw new Error(
      'Initial migration has not been completed for this user.'
    );
  }
}

/**
 * Return an empty pull result.
 */
function emptyPullResult() {
  return {
    categories: 0,
    collectionItems: 0,
    wishlistItems: 0,
  };
}

/**
 * Synchronize local and remote data for one user.
 *
 * Order:
 * 1. Recover interrupted operations.
 * 2. Optionally retry failed operations.
 * 3. Push local changes.
 * 4. Pull remote changes when the push queue is clear.
 */
export async function syncUserData(
  userId: string,
  options: SyncOptions = {}
): Promise<SyncResult> {
  if (!userId) {
    throw new Error('A valid user ID is required to synchronize.');
  }

  if (activeSyncUsers.has(userId)) {
    return {
      success: false,
      skipped: true,
      message: 'Synchronization is already running for this user.',
      pushed: 0,
      failed: 0,
      pulled: emptyPullResult(),
      queue: {
        pending: 0,
        processing: 0,
        synced: 0,
        error: 0,
      },
    };
  }

  activeSyncUsers.add(userId);

  try {
    await verifyInitialMigration(userId);

    // Recover operations left processing after an app interruption.
    await recoverStaleSyncOperations(userId, 0);

    // Retry failed operations only when explicitly requested.
    if (options.retryFailed === true) {
      await retryFailedSyncOperations(userId);
    }

    // Push local changes first.
    const pushResult = await pushPendingChanges(
      userId,
      options.maxOperations ?? 50
    );

    // Inspect the queue before pulling remote data.
    const queue = await getSyncQueueCounts(userId);

    // Do not pull if operations remain pending or processing.
    // This also handles batches larger than maxOperations.
    if (
      pushResult.failed > 0 ||
      queue.pending > 0 ||
      queue.processing > 0
    ) {
      return {
        success: false,
        skipped: false,
        message: pushResult.failed > 0
          ? 'Some local changes failed to synchronize. Remote pull was skipped.'
          : 'More local changes remain to be uploaded. Remote pull was skipped.',
        pushed: pushResult.processed,
        failed: pushResult.failed,
        pulled: emptyPullResult(),
        queue,
      };
    }

    // Pull remote changes after local changes have been pushed.
    const pullResult = await pullRemoteChanges(userId);

    const finalQueue = await getSyncQueueCounts(userId);

    return {
      success: true,
      skipped: false,
      message: 'Synchronization completed successfully.',
      pushed: pushResult.processed,
      failed: pushResult.failed,
      pulled: {
        categories: pullResult.categories,
        collectionItems: pullResult.collectionItems,
        wishlistItems: pullResult.wishlistItems,
      },
      queue: finalQueue,
    };
  } catch (error) {
    const queue = await getSyncQueueCounts(userId).catch(() => ({
      pending: 0,
      processing: 0,
      synced: 0,
      error: 0,
    }));

    return {
      success: false,
      skipped: false,
      message: error instanceof Error
        ? error.message
        : 'An unexpected synchronization error occurred.',
      pushed: 0,
      failed: 0,
      pulled: emptyPullResult(),
      queue,
    };
  } finally {
    activeSyncUsers.delete(userId);
  }
}
