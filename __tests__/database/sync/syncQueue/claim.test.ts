
jest.mock('../../../../backend/database/index', () =>
    require('../../setup/testDatabase').databaseModule
  );
  
  import { claimNextSyncOperation } from '../../../../backend/database/repositories/syncQueueRepository';
  
  import {
    TEST_USER_ID,
    OTHER_USER_ID,
    TEST_QUEUE_IDS,
    setupSyncQueueTestDatabase,
    insertQueueItem,
    getQueueItem,
  } from './syncQueueFixtures';
  
  describe('Sync Queue Repository - CLAIM', () => {
    beforeEach(async () => {
      await setupSyncQueueTestDatabase();
    });
  
    describe('claimNextSyncOperation', () => {
      it('SYNC-CLAIM-001: Claim the oldest pending operation', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          created_at: '2026-12-16T01:00:00.000Z',
        });
  
        await insertQueueItem({
          id: TEST_QUEUE_IDS.SECOND,
          created_at: '2026-12-16T02:00:00.000Z',
        });
  
        const result = await claimNextSyncOperation(TEST_USER_ID);
  
        expect(result).not.toBeNull();
        expect(result?.id).toBe(TEST_QUEUE_IDS.FIRST);
        expect(result?.status).toBe('processing');
  
        const firstQueueItem = await getQueueItem(
          TEST_QUEUE_IDS.FIRST
        );
  
        const secondQueueItem = await getQueueItem(
          TEST_QUEUE_IDS.SECOND
        );
  
        expect(firstQueueItem?.status).toBe('processing');
        expect(secondQueueItem?.status).toBe('pending');
      });
  
      it('SYNC-CLAIM-002: Return null when no pending operations exist', async () => {
        const result = await claimNextSyncOperation(TEST_USER_ID);
  
        expect(result).toBeNull();
      });
  
      it('SYNC-CLAIM-003: Claim only operations belonging to the specified user', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          user_id: OTHER_USER_ID,
          created_at: '2026-12-16T01:00:00.000Z',
        });
  
        await insertQueueItem({
          id: TEST_QUEUE_IDS.SECOND,
          user_id: TEST_USER_ID,
          created_at: '2026-12-16T02:00:00.000Z',
        });
  
        const result = await claimNextSyncOperation(TEST_USER_ID);
  
        expect(result).not.toBeNull();
        expect(result?.id).toBe(TEST_QUEUE_IDS.SECOND);
        expect(result?.user_id).toBe(TEST_USER_ID);
  
        const otherUserItem = await getQueueItem(
          TEST_QUEUE_IDS.FIRST
        );
  
        expect(otherUserItem?.status).toBe('pending');
      });
  
      it('SYNC-CLAIM-004: Skip operations that are not pending', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          status: 'processing',
          created_at: '2026-12-16T01:00:00.000Z',
        });
  
        await insertQueueItem({
          id: TEST_QUEUE_IDS.SECOND,
          status: 'synced',
          created_at: '2026-12-16T02:00:00.000Z',
        });
  
        await insertQueueItem({
          id: TEST_QUEUE_IDS.THIRD,
          status: 'error',
          created_at: '2026-12-16T03:00:00.000Z',
        });
  
        const result = await claimNextSyncOperation(TEST_USER_ID);
  
        expect(result).toBeNull();
  
        expect(
          (await getQueueItem(TEST_QUEUE_IDS.FIRST))?.status
        ).toBe('processing');
  
        expect(
          (await getQueueItem(TEST_QUEUE_IDS.SECOND))?.status
        ).toBe('synced');
  
        expect(
          (await getQueueItem(TEST_QUEUE_IDS.THIRD))?.status
        ).toBe('error');
      });
  
      it('SYNC-CLAIM-005: Return the parsed queue payload', async () => {
        const payload = {
          id: 'category-001',
          user_id: TEST_USER_ID,
          category_name: 'Action Figures',
          category_icon: 'box',
        };
  
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          table_name: 'categories',
          record_id: 'category-001',
          operation: 'INSERT',
          payload,
        });
  
        const result = await claimNextSyncOperation(TEST_USER_ID);
  
        expect(result).not.toBeNull();
        expect(result?.payload).toEqual(payload);
        expect(result?.table_name).toBe('categories');
        expect(result?.record_id).toBe('category-001');
        expect(result?.operation).toBe('INSERT');
      });
    });
  });
  