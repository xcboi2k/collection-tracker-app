
jest.mock('../../../../backend/database/index', () =>
    require('../../setup/testDatabase').databaseModule
  );
  
  import {
    clearSyncedOperations,
  } from '../../../../backend/database/repositories/syncQueueRepository';
  
  import {
    TEST_USER_ID,
    OTHER_USER_ID,
    TEST_QUEUE_IDS,
    setupSyncQueueTestDatabase,
    insertQueueItem,
    getQueueItem,
  } from './syncQueueFixtures';
  
  describe('Sync Queue Repository - CLEANUP', () => {
    beforeEach(async () => {
      await setupSyncQueueTestDatabase();
    });
  
    describe('clearSyncedOperations', () => {
      it('SYNC-CLEANUP-001: Delete synced operations belonging to the user', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          status: 'synced',
        });
  
        await clearSyncedOperations(TEST_USER_ID);
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result).toBeNull();
      });
  
      it('SYNC-CLEANUP-002: Preserve pending operations', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          status: 'pending',
        });
  
        await clearSyncedOperations(TEST_USER_ID);
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result?.status).toBe('pending');
      });
  
      it('SYNC-CLEANUP-003: Preserve processing operations', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          status: 'processing',
        });
  
        await clearSyncedOperations(TEST_USER_ID);
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result?.status).toBe('processing');
      });
  
      it('SYNC-CLEANUP-004: Preserve failed operations', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          status: 'error',
          last_error: 'Network unavailable',
        });
  
        await clearSyncedOperations(TEST_USER_ID);
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result?.status).toBe('error');
        expect(result?.last_error).toBe('Network unavailable');
      });
  
      it('SYNC-CLEANUP-005: Do not delete synced operations belonging to another user', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          user_id: OTHER_USER_ID,
          status: 'synced',
        });
  
        await clearSyncedOperations(TEST_USER_ID);
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result?.status).toBe('synced');
        expect(result?.user_id).toBe(OTHER_USER_ID);
      });
  
      it('SYNC-CLEANUP-006: Delete only synced operations while preserving other statuses', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          status: 'synced',
        });
  
        await insertQueueItem({
          id: TEST_QUEUE_IDS.SECOND,
          status: 'pending',
        });
  
        await insertQueueItem({
          id: TEST_QUEUE_IDS.THIRD,
          status: 'error',
        });
  
        await clearSyncedOperations(TEST_USER_ID);
  
        expect(
          await getQueueItem(TEST_QUEUE_IDS.FIRST)
        ).toBeNull();
  
        expect(
          (await getQueueItem(TEST_QUEUE_IDS.SECOND))?.status
        ).toBe('pending');
  
        expect(
          (await getQueueItem(TEST_QUEUE_IDS.THIRD))?.status
        ).toBe('error');
      });
    });
  });
  