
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
    processed: 3,
    failed: 0,
  };
  
  const SUCCESSFUL_PULL = {
    categories: 2,
    collectionItems: 4,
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
  
  describe('Sync Service - FLOW', () => {
    beforeEach(async () => {
      await setupSyncQueueTestDatabase();
  
      jest.clearAllMocks();
  
      mockedRecover.mockResolvedValue(undefined);
      mockedRetry.mockResolvedValue(undefined);
  
      mockedGetCounts.mockResolvedValue(EMPTY_QUEUE);
  
      mockedPush.mockResolvedValue(SUCCESSFUL_PUSH);
  
      mockedPull.mockResolvedValue(SUCCESSFUL_PULL);
    });
  
    describe('Synchronization preparation', () => {
      it('SYNC-SERVICE-FLOW-001: Recover stale operations before pushing local changes', async () => {
        await completeInitialMigration();
  
        const callOrder: string[] = [];
  
        mockedRecover.mockImplementation(async () => {
          callOrder.push('recover');
        });
  
        mockedPush.mockImplementation(async () => {
          callOrder.push('push');
          return SUCCESSFUL_PUSH;
        });
  
        mockedPull.mockImplementation(async () => {
          callOrder.push('pull');
          return SUCCESSFUL_PULL;
        });
  
        await syncUserData(TEST_USER_ID);
  
        expect(callOrder).toEqual([
          'recover',
          'push',
          'pull',
        ]);
  
        expect(mockedRecover).toHaveBeenCalledWith(
          TEST_USER_ID,
          0
        );
      });
  
      it('SYNC-SERVICE-FLOW-002: Do not retry failed operations by default', async () => {
        await completeInitialMigration();
  
        await syncUserData(TEST_USER_ID);
  
        expect(mockedRetry).not.toHaveBeenCalled();
      });
  
      it('SYNC-SERVICE-FLOW-003: Retry failed operations when explicitly requested', async () => {
        await completeInitialMigration();
  
        await syncUserData(TEST_USER_ID, {
          retryFailed: true,
        });
  
        expect(mockedRetry).toHaveBeenCalledTimes(1);
        expect(mockedRetry).toHaveBeenCalledWith(TEST_USER_ID);
      });
  
      it('SYNC-SERVICE-FLOW-004: Use the configured maximum operation limit', async () => {
        await completeInitialMigration();
  
        await syncUserData(TEST_USER_ID, {
          maxOperations: 10,
        });
  
        expect(mockedPush).toHaveBeenCalledWith(
          TEST_USER_ID,
          10
        );
      });
  
      it('SYNC-SERVICE-FLOW-005: Use the default maximum operation limit when not configured', async () => {
        await completeInitialMigration();
  
        await syncUserData(TEST_USER_ID);
  
        expect(mockedPush).toHaveBeenCalledWith(
          TEST_USER_ID,
          50
        );
      });
    });
  
    describe('Push and pull sequence', () => {
      it('SYNC-SERVICE-FLOW-006: Pull remote changes only after local changes are pushed', async () => {
        await completeInitialMigration();
  
        const callOrder: string[] = [];
  
        mockedPush.mockImplementation(async () => {
          callOrder.push('push');
          return SUCCESSFUL_PUSH;
        });
  
        mockedPull.mockImplementation(async () => {
          callOrder.push('pull');
          return SUCCESSFUL_PULL;
        });
  
        const result = await syncUserData(TEST_USER_ID);
  
        expect(callOrder).toEqual(['push', 'pull']);
        expect(result.success).toBe(true);
      });
  
      it('SYNC-SERVICE-FLOW-007: Skip remote pull when pending operations remain', async () => {
        await completeInitialMigration();
  
        mockedGetCounts.mockResolvedValue({
          pending: 2,
          processing: 0,
          synced: 1,
          error: 0,
        });
  
        const result = await syncUserData(TEST_USER_ID);
  
        expect(result.success).toBe(false);
        expect(result.message).toBe(
          'More local changes remain to be uploaded. Remote pull was skipped.'
        );
  
        expect(result.pushed).toBe(3);
        expect(result.pulled).toEqual({
          categories: 0,
          collectionItems: 0,
          wishlistItems: 0,
        });
  
        expect(mockedPull).not.toHaveBeenCalled();
      });
  
      it('SYNC-SERVICE-FLOW-008: Skip remote pull when processing operations remain', async () => {
        await completeInitialMigration();
  
        mockedGetCounts.mockResolvedValue({
          pending: 0,
          processing: 1,
          synced: 2,
          error: 0,
        });
  
        const result = await syncUserData(TEST_USER_ID);
  
        expect(result.success).toBe(false);
        expect(result.message).toBe(
          'More local changes remain to be uploaded. Remote pull was skipped.'
        );
  
        expect(mockedPull).not.toHaveBeenCalled();
      });
  
      it('SYNC-SERVICE-FLOW-009: Skip remote pull when push operations fail', async () => {
        await completeInitialMigration();
  
        mockedPush.mockResolvedValue({
          processed: 2,
          failed: 1,
        });
  
        mockedGetCounts.mockResolvedValue({
          pending: 0,
          processing: 0,
          synced: 2,
          error: 1,
        });
  
        const result = await syncUserData(TEST_USER_ID);
  
        expect(result.success).toBe(false);
        expect(result.failed).toBe(1);
        expect(result.message).toBe(
          'Some local changes failed to synchronize. Remote pull was skipped.'
        );
  
        expect(mockedPull).not.toHaveBeenCalled();
      });
    });
  
    describe('Successful synchronization', () => {
      it('SYNC-SERVICE-FLOW-010: Return final queue counts after successful synchronization', async () => {
        await completeInitialMigration();
  
        mockedGetCounts
          .mockResolvedValueOnce(EMPTY_QUEUE)
          .mockResolvedValueOnce({
            pending: 0,
            processing: 0,
            synced: 3,
            error: 0,
          });
  
        const result = await syncUserData(TEST_USER_ID);
  
        expect(result.success).toBe(true);
        expect(result.skipped).toBe(false);
  
        expect(result.pushed).toBe(3);
        expect(result.failed).toBe(0);
  
        expect(result.pulled).toEqual({
          categories: 2,
          collectionItems: 4,
          wishlistItems: 1,
        });
  
        expect(result.queue).toEqual({
          pending: 0,
          processing: 0,
          synced: 3,
          error: 0,
        });
  
        expect(mockedGetCounts).toHaveBeenCalledTimes(2);
      });
    });
  });
  