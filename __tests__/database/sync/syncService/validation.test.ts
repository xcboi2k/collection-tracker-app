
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
    categories: 3,
    collectionItems: 4,
    wishlistItems: 2,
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
  
  describe('Sync Service - VALIDATION', () => {
    beforeEach(async () => {
      await setupSyncQueueTestDatabase();
  
      jest.clearAllMocks();
  
      mockedRecover.mockResolvedValue(undefined);
      mockedRetry.mockResolvedValue(undefined);
  
      mockedGetCounts.mockResolvedValue(EMPTY_QUEUE);
  
      mockedPush.mockResolvedValue(SUCCESSFUL_PUSH);
  
      mockedPull.mockResolvedValue(SUCCESSFUL_PULL);
    });
  
    describe('User validation', () => {
      it('SYNC-SERVICE-VALIDATION-001: Reject synchronization when user ID is empty', async () => {
        await expect(syncUserData('')).rejects.toThrow(
          'A valid user ID is required to synchronize.'
        );
  
        expect(mockedRecover).not.toHaveBeenCalled();
        expect(mockedPush).not.toHaveBeenCalled();
        expect(mockedPull).not.toHaveBeenCalled();
      });
    });
  
    describe('Initial migration validation', () => {
      it('SYNC-SERVICE-VALIDATION-002: Reject synchronization when initial migration is incomplete', async () => {
        const result = await syncUserData(TEST_USER_ID);
  
        expect(result.success).toBe(false);
        expect(result.skipped).toBe(false);
        expect(result.message).toBe(
          'Initial migration has not been completed for this user.'
        );
  
        expect(result.pushed).toBe(0);
        expect(result.failed).toBe(0);
        expect(result.pulled).toEqual({
          categories: 0,
          collectionItems: 0,
          wishlistItems: 0,
        });
  
        expect(mockedRecover).not.toHaveBeenCalled();
        expect(mockedPush).not.toHaveBeenCalled();
        expect(mockedPull).not.toHaveBeenCalled();
      });
  
      it('SYNC-SERVICE-VALIDATION-003: Allow synchronization after initial migration is completed', async () => {
        await completeInitialMigration();
  
        const result = await syncUserData(TEST_USER_ID);
  
        expect(result.success).toBe(true);
        expect(result.skipped).toBe(false);
        expect(result.message).toBe(
          'Synchronization completed successfully.'
        );
  
        expect(result.pushed).toBe(2);
        expect(result.failed).toBe(0);
        expect(result.pulled).toEqual({
            categories: 3,
            collectionItems: 4,
            wishlistItems: 2,
          });
  
        expect(mockedRecover).toHaveBeenCalledWith(TEST_USER_ID, 0);
        expect(mockedPush).toHaveBeenCalledWith(TEST_USER_ID, 50);
        expect(mockedPull).toHaveBeenCalledWith(TEST_USER_ID);
      });
    });
  
    describe('Synchronization lock handling', () => {
      it('SYNC-SERVICE-VALIDATION-004: Release the active sync lock after a failed attempt', async () => {
        await completeInitialMigration();
  
        mockedPush.mockRejectedValueOnce(
          new Error('Push service unavailable.')
        );
  
        const failedResult = await syncUserData(TEST_USER_ID);
  
        expect(failedResult.success).toBe(false);
        expect(failedResult.message).toBe(
          'Push service unavailable.'
        );
  
        mockedPush.mockResolvedValueOnce(SUCCESSFUL_PUSH);
  
        const retryResult = await syncUserData(TEST_USER_ID);
  
        expect(retryResult.success).toBe(true);
        expect(retryResult.message).toBe(
          'Synchronization completed successfully.'
        );
  
        expect(mockedPush).toHaveBeenCalledTimes(2);
        expect(mockedPull).toHaveBeenCalledTimes(1);
      });
    });
  });
  