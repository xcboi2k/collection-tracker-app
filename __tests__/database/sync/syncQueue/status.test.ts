
jest.mock('../../../../backend/database/index', () =>
    require('../../setup/testDatabase').databaseModule
  );
  
  import {
    markSyncOperationAsSynced,
    markSyncOperationAsFailed,
  } from '../../../../backend/database/repositories/syncQueueRepository';
  
  import {
    TEST_USER_ID,
    OTHER_USER_ID,
    TEST_QUEUE_IDS,
    setupSyncQueueTestDatabase,
    insertQueueItem,
    getQueueItem,
  } from './syncQueueFixtures';
  
  describe('Sync Queue Repository - STATUS', () => {
    beforeEach(async () => {
      await setupSyncQueueTestDatabase();
    });
  
    describe('markSyncOperationAsSynced', () => {
      it('SYNC-STATUS-001: Mark a processing operation as synced', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          status: 'processing',
        });
  
        await markSyncOperationAsSynced(
          TEST_USER_ID,
          TEST_QUEUE_IDS.FIRST
        );
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result?.status).toBe('synced');
      });
  
      it('SYNC-STATUS-002: Clear the last error when marking as synced', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          status: 'processing',
          last_error: 'Previous synchronization error',
        });
  
        await markSyncOperationAsSynced(
          TEST_USER_ID,
          TEST_QUEUE_IDS.FIRST
        );
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result?.last_error).toBeNull();
      });
  
      it('SYNC-STATUS-003: Do not update an operation belonging to another user', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          user_id: OTHER_USER_ID,
          status: 'processing',
        });
  
        await markSyncOperationAsSynced(
          TEST_USER_ID,
          TEST_QUEUE_IDS.FIRST
        );
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result?.status).toBe('processing');
      });
  
      it('SYNC-STATUS-004: Do not update an operation that is not processing', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          status: 'pending',
        });
  
        await markSyncOperationAsSynced(
          TEST_USER_ID,
          TEST_QUEUE_IDS.FIRST
        );
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result?.status).toBe('pending');
      });
    });
  
    describe('markSyncOperationAsFailed', () => {
      it('SYNC-STATUS-005: Mark a processing operation as failed', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          status: 'processing',
        });
  
        await markSyncOperationAsFailed(
          TEST_USER_ID,
          TEST_QUEUE_IDS.FIRST,
          new Error('Network connection failed')
        );
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result?.status).toBe('error');
        expect(result?.last_error).toBe('Network connection failed');
      });
  
      it('SYNC-STATUS-006: Increment the retry count when an operation fails', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          status: 'processing',
          retry_count: 2,
        });
  
        await markSyncOperationAsFailed(
          TEST_USER_ID,
          TEST_QUEUE_IDS.FIRST,
          new Error('Server unavailable')
        );
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result?.retry_count).toBe(3);
      });
  
      it('SYNC-STATUS-007: Convert a string error into the stored error message', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          status: 'processing',
        });
  
        await markSyncOperationAsFailed(
          TEST_USER_ID,
          TEST_QUEUE_IDS.FIRST,
          'Unexpected synchronization error'
        );
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result?.last_error).toBe(
          'Unexpected synchronization error'
        );
        expect(result?.status).toBe('error');
      });
  
      it('SYNC-STATUS-008: Do not fail an operation belonging to another user', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          user_id: OTHER_USER_ID,
          status: 'processing',
        });
  
        await markSyncOperationAsFailed(
          TEST_USER_ID,
          TEST_QUEUE_IDS.FIRST,
          new Error('Network error')
        );
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result?.status).toBe('processing');
        expect(result?.retry_count).toBe(0);
        expect(result?.last_error).toBeNull();
      });
  
      it('SYNC-STATUS-009: Do not fail an operation that is not processing', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          status: 'pending',
        });
  
        await markSyncOperationAsFailed(
          TEST_USER_ID,
          TEST_QUEUE_IDS.FIRST,
          new Error('Network error')
        );
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result?.status).toBe('pending');
        expect(result?.retry_count).toBe(0);
      });
    });
  });
  