
jest.mock('../../../../backend/database/index', () =>
    require('../../setup/testDatabase').databaseModule
  );
  
  jest.mock('expo-crypto', () => ({
    randomUUID: jest.fn(
      () => '550e8400-e29b-41d4-a716-446655440000'
    ),
  }));
  
  import { queueLocalMutation } from '../../../../backend/database/helpers/localMutation';
  
  import {
    TEST_USER_ID,
    TEST_QUEUE_IDS,
    setupSyncQueueTestDatabase,
    insertQueueItem,
    getQueueItem,
  } from '../syncQueue/syncQueueFixtures';
  
  describe('Local Mutation Helper - RESOLVE', () => {
    beforeEach(async () => {
      await setupSyncQueueTestDatabase();
    });
  
    describe('Operation merging', () => {
      it('SYNC-MUTATION-RESOLVE-001: Merge INSERT followed by UPDATE into INSERT', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          record_id: 'category-001',
          operation: 'INSERT',
          payload: {
            id: 'category-001',
            user_id: TEST_USER_ID,
            category_name: 'Original',
          },
        });
  
        await queueLocalMutation(
          TEST_USER_ID,
          'categories',
          'category-001',
          'UPDATE',
          {
            id: 'category-001',
            user_id: TEST_USER_ID,
            category_name: 'Updated',
          }
        );
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result?.operation).toBe('INSERT');
        expect(JSON.parse(result!.payload!).category_name).toBe('Updated');
      });
  
      it('SYNC-MUTATION-RESOLVE-002: Merge INSERT followed by DELETE by cancelling the queue operation', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          record_id: 'category-002',
          operation: 'INSERT',
        });
  
        await queueLocalMutation(
          TEST_USER_ID,
          'categories',
          'category-002',
          'DELETE',
          {
            id: 'category-002',
            user_id: TEST_USER_ID,
            deleted_at: '2026-12-16T10:00:00.000Z',
          }
        );
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result).toBeNull();
      });
  
      it('SYNC-MUTATION-RESOLVE-003: Merge UPDATE followed by UPDATE into UPDATE', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          record_id: 'category-003',
          operation: 'UPDATE',
          payload: {
            id: 'category-003',
            user_id: TEST_USER_ID,
            category_name: 'First Update',
          },
        });
  
        await queueLocalMutation(
          TEST_USER_ID,
          'categories',
          'category-003',
          'UPDATE',
          {
            id: 'category-003',
            user_id: TEST_USER_ID,
            category_name: 'Second Update',
          }
        );
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result?.operation).toBe('UPDATE');
        expect(JSON.parse(result!.payload!).category_name).toBe(
          'Second Update'
        );
      });
  
      it('SYNC-MUTATION-RESOLVE-004: Merge UPDATE followed by DELETE into DELETE', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          record_id: 'category-004',
          operation: 'UPDATE',
        });
  
        await queueLocalMutation(
          TEST_USER_ID,
          'categories',
          'category-004',
          'DELETE',
          {
            id: 'category-004',
            user_id: TEST_USER_ID,
            deleted_at: '2026-12-16T10:00:00.000Z',
          }
        );
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result?.operation).toBe('DELETE');
      });
  
      it('SYNC-MUTATION-RESOLVE-005: Merge DELETE followed by INSERT into INSERT', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          record_id: 'category-005',
          operation: 'DELETE',
        });
  
        await queueLocalMutation(
          TEST_USER_ID,
          'categories',
          'category-005',
          'INSERT',
          {
            id: 'category-005',
            user_id: TEST_USER_ID,
            category_name: 'Recreated',
          }
        );
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result?.operation).toBe('INSERT');
        expect(JSON.parse(result!.payload!).category_name).toBe('Recreated');
      });
  
      it('SYNC-MUTATION-RESOLVE-006: Merge DELETE followed by UPDATE into DELETE', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          record_id: 'category-006',
          operation: 'DELETE',
        });
  
        await queueLocalMutation(
          TEST_USER_ID,
          'categories',
          'category-006',
          'UPDATE',
          {
            id: 'category-006',
            user_id: TEST_USER_ID,
            category_name: 'Updated After Delete',
          }
        );
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result?.operation).toBe('DELETE');
      });
  
      it('SYNC-MUTATION-RESOLVE-007: Keep the earliest queue ID when merging operations', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          record_id: 'category-007',
          operation: 'UPDATE',
          created_at: '2026-12-16T01:00:00.000Z',
        });
  
        await queueLocalMutation(
          TEST_USER_ID,
          'categories',
          'category-007',
          'UPDATE',
          {
            id: 'category-007',
            user_id: TEST_USER_ID,
            category_name: 'Updated',
          }
        );
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result?.id).toBe(TEST_QUEUE_IDS.FIRST);
      });
  
      it('SYNC-MUTATION-RESOLVE-008: Reset retry count and status when merging an errored operation', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          record_id: 'category-008',
          operation: 'UPDATE',
          status: 'error',
          retry_count: 3,
          last_error: 'Previous failure',
        });
  
        await queueLocalMutation(
          TEST_USER_ID,
          'categories',
          'category-008',
          'UPDATE',
          {
            id: 'category-008',
            user_id: TEST_USER_ID,
            category_name: 'Updated',
          }
        );
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result?.status).toBe('pending');
        expect(result?.retry_count).toBe(0);
        expect(result?.last_error).toBeNull();
      });
    });
  });
  