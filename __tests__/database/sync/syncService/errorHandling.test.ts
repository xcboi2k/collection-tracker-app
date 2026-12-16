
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
  
  async function completeInitialMigration() {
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
      [TEST_USER_ID, 1]
    );
  }
  
  describe('Sync Service - ERROR HANDLING', () => {
    beforeEach(async () => {
      await setupSyncQueueTestDatabase();
  
      jest.clearAllMocks();
  
      mockedRecover.mockResolvedValue(undefined);
      mockedRetry.mockResolvedValue(undefined);
      mockedGetCounts.mockResolvedValue(EMPTY_QUEUE);
      mockedPush.mockResolvedValue(SUCCESSFUL_PUSH);
      mockedPull.mockResolvedValue(SUCCESSFUL_PULL);
    });
  
    describe('Push errors', () => {
      it('SYNC-SERVICE-ERROR-001: Return an unsuccessful result when push service throws an error', async () => {
        await completeInitialMigration();
  
        mockedPush.mockRejectedValueOnce(
          new Error('Push service unavailable.')
        );
  
        const result = await syncUserData(TEST_USER_ID);
  
        expect(result.success).toBe(false);
        expect(result.skipped).toBe(false);
        expect(result.message).toBe('Push service unavailable.');
  
        expect(result.pushed).toBe(0);
        expect(result.failed).toBe(0);
  
        expect(result.pulled).toEqual({
          categories: 0,
          collectionItems: 0,
          wishlistItems: 0,
        });
  
        expect(mockedPull).not.toHaveBeenCalled();
      });
    });
  
    describe('Pull errors', () => {
      it('SYNC-SERVICE-ERROR-002: Return an unsuccessful result when pull service throws an error', async () => {
        await completeInitialMigration();
  
        mockedPull.mockRejectedValueOnce(
          new Error('Remote pull failed.')
        );
  
        const result = await syncUserData(TEST_USER_ID);
  
        expect(result.success).toBe(false);
        expect(result.message).toBe('Remote pull failed.');
  
        expect(result.pushed).toBe(0);
        expect(result.failed).toBe(0);
  
        expect(result.pulled).toEqual({
          categories: 0,
          collectionItems: 0,
          wishlistItems: 0,
        });
  
        expect(mockedPush).toHaveBeenCalledTimes(1);
        expect(mockedPull).toHaveBeenCalledTimes(1);
      });
    });
  
    describe('Queue count errors', () => {
      it('SYNC-SERVICE-ERROR-003: Return an unsuccessful result when queue count retrieval fails', async () => {
        await completeInitialMigration();
  
        mockedGetCounts.mockRejectedValueOnce(
          new Error('Queue count retrieval failed.')
        );
  
        const result = await syncUserData(TEST_USER_ID);
  
        expect(result.success).toBe(false);
        expect(result.message).toBe(
          'Queue count retrieval failed.'
        );
  
        expect(result.queue).toEqual(EMPTY_QUEUE);
        expect(mockedPull).not.toHaveBeenCalled();
      });
  
      it('SYNC-SERVICE-ERROR-004: Use zero queue counts when error recovery also fails', async () => {
        await completeInitialMigration();
  
        mockedPush.mockRejectedValueOnce(
          new Error('Push failed.')
        );
  
        mockedGetCounts.mockRejectedValue(
          new Error('Queue database unavailable.')
        );
  
        const result = await syncUserData(TEST_USER_ID);
  
        expect(result.success).toBe(false);
        expect(result.message).toBe('Push failed.');
  
        expect(result.queue).toEqual(EMPTY_QUEUE);
      });
    });
  
    describe('Unexpected errors', () => {
      it('SYNC-SERVICE-ERROR-005: Handle non-Error exceptions with a fallback message', async () => {
        await completeInitialMigration();
  
        mockedPush.mockRejectedValueOnce('Unexpected failure');
  
        const result = await syncUserData(TEST_USER_ID);
  
        expect(result.success).toBe(false);
        expect(result.message).toBe(
          'An unexpected synchronization error occurred.'
        );
  
        expect(result.pushed).toBe(0);
        expect(result.failed).toBe(0);
        expect(result.pulled).toEqual({
          categories: 0,
          collectionItems: 0,
          wishlistItems: 0,
        });
      });
    });
  });
  