
jest.mock('../../../../backend/database/index', () =>
    require('../../setup/testDatabase').databaseModule
  );
  
  import {
    getSyncQueueCounts,
  } from '../../../../backend/database/repositories/syncQueueRepository';
  
  import {
    TEST_USER_ID,
    OTHER_USER_ID,
    TEST_QUEUE_IDS,
    setupSyncQueueTestDatabase,
    insertQueueItem,
  } from './syncQueueFixtures';
  
  describe('Sync Queue Repository - COUNTS', () => {
    beforeEach(async () => {
      await setupSyncQueueTestDatabase();
    });
  
    describe('getSyncQueueCounts', () => {
      it('SYNC-COUNTS-001: Return zero counts when the queue is empty', async () => {
        const result = await getSyncQueueCounts(TEST_USER_ID);
  
        expect(result).toEqual({
          pending: 0,
          processing: 0,
          synced: 0,
          error: 0,
        });
      });
  
      it('SYNC-COUNTS-002: Count pending operations', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          status: 'pending',
        });
  
        await insertQueueItem({
          id: TEST_QUEUE_IDS.SECOND,
          status: 'pending',
        });
  
        const result = await getSyncQueueCounts(TEST_USER_ID);
  
        expect(result.pending).toBe(2);
      });
  
      it('SYNC-COUNTS-003: Count processing operations', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          status: 'processing',
        });
  
        const result = await getSyncQueueCounts(TEST_USER_ID);
  
        expect(result.processing).toBe(1);
      });
  
      it('SYNC-COUNTS-004: Count synced operations', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          status: 'synced',
        });
  
        const result = await getSyncQueueCounts(TEST_USER_ID);
  
        expect(result.synced).toBe(1);
      });
  
      it('SYNC-COUNTS-005: Count failed operations', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          status: 'error',
        });
  
        const result = await getSyncQueueCounts(TEST_USER_ID);
  
        expect(result.error).toBe(1);
      });
  
      it('SYNC-COUNTS-006: Return accurate counts for all queue statuses', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          status: 'pending',
        });
  
        await insertQueueItem({
          id: TEST_QUEUE_IDS.SECOND,
          status: 'processing',
        });
  
        await insertQueueItem({
          id: TEST_QUEUE_IDS.THIRD,
          status: 'synced',
        });
  
        await insertQueueItem({
          id: 'queue-004',
          status: 'error',
        });
  
        await insertQueueItem({
          id: 'queue-005',
          status: 'pending',
        });
  
        const result = await getSyncQueueCounts(TEST_USER_ID);
  
        expect(result).toEqual({
          pending: 2,
          processing: 1,
          synced: 1,
          error: 1,
        });
      });
  
      it('SYNC-COUNTS-007: Count only operations belonging to the specified user', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          user_id: TEST_USER_ID,
          status: 'pending',
        });
  
        await insertQueueItem({
          id: TEST_QUEUE_IDS.SECOND,
          user_id: OTHER_USER_ID,
          status: 'pending',
        });
  
        await insertQueueItem({
          id: TEST_QUEUE_IDS.THIRD,
          user_id: OTHER_USER_ID,
          status: 'error',
        });
  
        const result = await getSyncQueueCounts(TEST_USER_ID);
  
        expect(result).toEqual({
          pending: 1,
          processing: 0,
          synced: 0,
          error: 0,
        });
      });
  
      it('SYNC-COUNTS-008: Return zero for statuses with no operations', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          status: 'pending',
        });
  
        const result = await getSyncQueueCounts(TEST_USER_ID);
  
        expect(result).toEqual({
          pending: 1,
          processing: 0,
          synced: 0,
          error: 0,
        });
      });
    });
  });
  