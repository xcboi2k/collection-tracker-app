
jest.mock('../../../../backend/database/index', () =>
    require('../../setup/testDatabase').databaseModule
  );
  
  import {
    recoverStaleSyncOperations,
    retryFailedSyncOperations,
  } from '../../../../backend/database/repositories/syncQueueRepository';
  
  import {
    TEST_USER_ID,
    OTHER_USER_ID,
    TEST_QUEUE_IDS,
    setupSyncQueueTestDatabase,
    insertQueueItem,
    getQueueItem,
  } from './syncQueueFixtures';
  
  describe('Sync Queue Repository - RECOVERY', () => {
    beforeEach(async () => {
      await setupSyncQueueTestDatabase();
    });
  
    describe('recoverStaleSyncOperations', () => {
      it('SYNC-RECOVERY-001: Recover stale processing operations', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          status: 'processing',
          updated_at: '2026-12-16T00:00:00.000Z',
        });
  
        await recoverStaleSyncOperations(TEST_USER_ID, 60 * 1000);
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result?.status).toBe('pending');
      });
  
      it('SYNC-RECOVERY-002: Do not recover recently updated processing operations', async () => {
        const recentTimestamp = new Date().toISOString();
  
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          status: 'processing',
          updated_at: recentTimestamp,
        });
  
        await recoverStaleSyncOperations(TEST_USER_ID, 60 * 60 * 1000);
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result?.status).toBe('processing');
      });
  
      it('SYNC-RECOVERY-003: Recover only operations belonging to the specified user', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          user_id: OTHER_USER_ID,
          status: 'processing',
          updated_at: '2026-12-16T00:00:00.000Z',
        });
  
        await recoverStaleSyncOperations(TEST_USER_ID, 0);
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result?.status).toBe('processing');
      });
  
      it('SYNC-RECOVERY-004: Do not change pending, synced, or error operations', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          status: 'pending',
        });
  
        await insertQueueItem({
          id: TEST_QUEUE_IDS.SECOND,
          status: 'synced',
        });
  
        await insertQueueItem({
          id: TEST_QUEUE_IDS.THIRD,
          status: 'error',
        });
  
        await recoverStaleSyncOperations(TEST_USER_ID, 0);
  
        expect(
          (await getQueueItem(TEST_QUEUE_IDS.FIRST))?.status
        ).toBe('pending');
  
        expect(
          (await getQueueItem(TEST_QUEUE_IDS.SECOND))?.status
        ).toBe('synced');
  
        expect(
          (await getQueueItem(TEST_QUEUE_IDS.THIRD))?.status
        ).toBe('error');
      });
    });
  
    describe('retryFailedSyncOperations', () => {
      it('SYNC-RECOVERY-005: Move failed operations back to pending', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          status: 'error',
          last_error: 'Network unavailable',
          retry_count: 2,
        });
  
        await retryFailedSyncOperations(TEST_USER_ID);
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result?.status).toBe('pending');
      });
  
      it('SYNC-RECOVERY-006: Clear the previous error when retrying', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          status: 'error',
          last_error: 'Server unavailable',
        });
  
        await retryFailedSyncOperations(TEST_USER_ID);
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result?.last_error).toBeNull();
      });
  
      it('SYNC-RECOVERY-007: Preserve retry count when retrying failed operations', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          status: 'error',
          retry_count: 3,
        });
  
        await retryFailedSyncOperations(TEST_USER_ID);
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result?.retry_count).toBe(3);
      });
  
      it('SYNC-RECOVERY-008: Retry only failed operations belonging to the specified user', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          user_id: OTHER_USER_ID,
          status: 'error',
          last_error: 'Other user error',
        });
  
        await retryFailedSyncOperations(TEST_USER_ID);
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result?.status).toBe('error');
        expect(result?.last_error).toBe('Other user error');
      });
  
      it('SYNC-RECOVERY-009: Do not change operations that are not failed', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          status: 'processing',
        });
  
        await insertQueueItem({
          id: TEST_QUEUE_IDS.SECOND,
          status: 'synced',
        });
  
        await insertQueueItem({
          id: TEST_QUEUE_IDS.THIRD,
          status: 'pending',
        });
  
        await retryFailedSyncOperations(TEST_USER_ID);
  
        expect(
          (await getQueueItem(TEST_QUEUE_IDS.FIRST))?.status
        ).toBe('processing');
  
        expect(
          (await getQueueItem(TEST_QUEUE_IDS.SECOND))?.status
        ).toBe('synced');
  
        expect(
          (await getQueueItem(TEST_QUEUE_IDS.THIRD))?.status
        ).toBe('pending');
      });
    });
  });
  