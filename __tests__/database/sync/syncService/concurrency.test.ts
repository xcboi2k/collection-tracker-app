
jest.mock('../../../../backend/database/index', () =>
    require('../../setup/testDatabase').databaseModule
  );
  
  jest.mock('../../../../backend/database/repositories/syncQueueRepository', () => ({
    recoverStaleSyncOperations: jest.fn(),
    retryFailedSyncOperations: jest.fn(),
    getSyncQueueCounts: jest.fn(),
  }));
  
  jest.mock('../../../../backend/services/syncPushService', () => ({
    pushPendingChanges: jest.fn(),
  }));
  
  jest.mock('../../../../backend/services/syncPullService', () => ({
    pullRemoteChanges: jest.fn(),
  }));
  
  import { syncUserData } from '../../../../backend/services/syncService';
  
  import {
    recoverStaleSyncOperations,
    retryFailedSyncOperations,
    getSyncQueueCounts,
  } from '../../../../backend/database/repositories/syncQueueRepository';
  
  import { pushPendingChanges } from '../../../../backend/services/syncPushService';
  import { pullRemoteChanges } from '../../../../backend/services/syncPullService';
  
  import { testDb } from '../../setup/testDatabase';
  
  import {
    TEST_USER_ID,
    OTHER_USER_ID,
    setupSyncQueueTestDatabase,
  } from '../syncQueue/syncQueueFixtures';
  
  const mockedRecover = jest.mocked(recoverStaleSyncOperations);
  const mockedRetry = jest.mocked(retryFailedSyncOperations);
  const mockedGetCounts = jest.mocked(getSyncQueueCounts);
  const mockedPush = jest.mocked(pushPendingChanges);
  const mockedPull = jest.mocked(pullRemoteChanges);
  
  const EMPTY_QUEUE = {
    pending: 0,
    processing: 0,
    synced: 0,
    error: 0,
  };
  
  const SUCCESSFUL_PUSH = {
    processed: 2,
    failed: 0,
  };
  
  const SUCCESSFUL_PULL = {
    categories: 2,
    collectionItems: 3,
    wishlistItems: 1,
    pulledAt: '2026-12-16T00:00:00.000Z',
  };
  
  async function completeInitialMigration(userId: string) {
    await testDb.execAsync(`
      CREATE TABLE IF NOT EXISTS sync_metadata (
        user_id TEXT PRIMARY KEY NOT NULL,
        initial_migration_completed INTEGER NOT NULL DEFAULT 0
      );
    `);
  
    await testDb.runAsync(
      `INSERT INTO sync_metadata (
        user_id,
        initial_migration_completed
      ) VALUES (?, ?)`,
      [userId, 1]
    );
  }
  
  describe('Sync Service - CONCURRENCY', () => {
    beforeEach(async () => {
      await setupSyncQueueTestDatabase();
  
      jest.clearAllMocks();
  
      mockedRecover.mockResolvedValue(undefined);
      mockedRetry.mockResolvedValue(undefined);
      mockedGetCounts.mockResolvedValue(EMPTY_QUEUE);
      mockedPush.mockResolvedValue(SUCCESSFUL_PUSH);
      mockedPull.mockResolvedValue(SUCCESSFUL_PULL);
    });
  
    describe('Same-user synchronization', () => {
      it('SYNC-SERVICE-CONCURRENCY-001: Skip a second synchronization while the first is running', async () => {
        await completeInitialMigration(TEST_USER_ID);
  
        let releasePush!: (
          value: typeof SUCCESSFUL_PUSH
        ) => void;
  
        let notifyPushStarted!: () => void;
  
        const pushStarted = new Promise<void>((resolve) => {
          notifyPushStarted = resolve;
        });
  
        mockedPush.mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              releasePush = resolve;
              notifyPushStarted();
            })
        );
  
        const firstSyncPromise = syncUserData(TEST_USER_ID);
  
        // Wait until the first sync actually reaches push.
        await pushStarted;
  
        const secondResult = await syncUserData(TEST_USER_ID);
  
        expect(secondResult.success).toBe(false);
        expect(secondResult.skipped).toBe(true);
        expect(secondResult.message).toBe(
          'Synchronization is already running for this user.'
        );
  
        expect(mockedPush).toHaveBeenCalledTimes(1);
        expect(mockedPull).not.toHaveBeenCalled();
  
        // Allow the first synchronization to finish.
        releasePush(SUCCESSFUL_PUSH);
  
        const firstResult = await firstSyncPromise;
  
        expect(firstResult.success).toBe(true);
        expect(firstResult.skipped).toBe(false);
      });
  
      it('SYNC-SERVICE-CONCURRENCY-002: Allow synchronization again after the first operation finishes', async () => {
        await completeInitialMigration(TEST_USER_ID);
  
        const firstResult = await syncUserData(TEST_USER_ID);
        const secondResult = await syncUserData(TEST_USER_ID);
  
        expect(firstResult.success).toBe(true);
        expect(secondResult.success).toBe(true);
  
        expect(mockedPush).toHaveBeenCalledTimes(2);
        expect(mockedPull).toHaveBeenCalledTimes(2);
      });
    });
  
    describe('Different-user synchronization', () => {
      it('SYNC-SERVICE-CONCURRENCY-003: Allow different users to synchronize independently', async () => {
        await completeInitialMigration(TEST_USER_ID);
        await completeInitialMigration(OTHER_USER_ID);
  
        let releaseFirstPush!: (
          value: typeof SUCCESSFUL_PUSH
        ) => void;
  
        let notifyFirstPushStarted!: () => void;
  
        const firstPushStarted = new Promise<void>((resolve) => {
          notifyFirstPushStarted = resolve;
        });
  
        mockedPush
          .mockImplementationOnce(
            () =>
              new Promise((resolve) => {
                releaseFirstPush = resolve;
                notifyFirstPushStarted();
              })
          )
          .mockResolvedValueOnce(SUCCESSFUL_PUSH);
  
        const firstSyncPromise = syncUserData(TEST_USER_ID);
  
        // Ensure the first user's synchronization is active.
        await firstPushStarted;
  
        // A different user should still be allowed to synchronize.
        const secondResult = await syncUserData(OTHER_USER_ID);
  
        expect(secondResult.success).toBe(true);
        expect(secondResult.skipped).toBe(false);
  
        expect(mockedPush).toHaveBeenCalledTimes(2);
  
        releaseFirstPush(SUCCESSFUL_PUSH);
  
        const firstResult = await firstSyncPromise;
  
        expect(firstResult.success).toBe(true);
        expect(firstResult.skipped).toBe(false);
      });
    });
  });