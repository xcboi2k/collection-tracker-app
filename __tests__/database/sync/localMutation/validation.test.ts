
jest.mock('../../../../backend/database/index', () =>
    require('../../setup/testDatabase').databaseModule
  );
  
  jest.mock('expo-crypto', () => ({
    randomUUID: jest.fn(
      () => '550e8400-e29b-41d4-a716-446655440000'
    ),
  }));

  import { testDb } from '../../setup/testDatabase';
  
  import { queueLocalMutation } from '../../../../backend/database/helpers/localMutation';
  
  import {
    TEST_USER_ID,
    OTHER_USER_ID,
    TEST_QUEUE_IDS,
    setupSyncQueueTestDatabase,
    insertQueueItem,
    getQueueItem,
  } from '../syncQueue/syncQueueFixtures';
  
  describe('Local Mutation Helper - VALIDATION', () => {
    beforeEach(async () => {
      await setupSyncQueueTestDatabase();
    });
  
    describe('Payload validation', () => {
      it('SYNC-MUTATION-VALIDATION-001: Reject a payload with a mismatched record ID', async () => {
        await expect(
          queueLocalMutation(
            TEST_USER_ID,
            'categories',
            'category-001',
            'INSERT',
            {
              id: 'category-002',
              user_id: TEST_USER_ID,
              category_name: 'Action Figures',
            }
          )
        ).rejects.toThrow(
          'Sync payload ID or user ID does not match the mutation.'
        );
      });
  
      it('SYNC-MUTATION-VALIDATION-002: Reject a payload with a mismatched user ID', async () => {
        await expect(
          queueLocalMutation(
            TEST_USER_ID,
            'categories',
            'category-001',
            'INSERT',
            {
              id: 'category-001',
              user_id: OTHER_USER_ID,
              category_name: 'Action Figures',
            }
          )
        ).rejects.toThrow(
          'Sync payload ID or user ID does not match the mutation.'
        );
      });
  
      it('SYNC-MUTATION-VALIDATION-003: Do not create a queue operation when payload validation fails', async () => {
        await expect(
          queueLocalMutation(
            TEST_USER_ID,
            'categories',
            'category-001',
            'INSERT',
            {
              id: 'wrong-id',
              user_id: TEST_USER_ID,
              category_name: 'Action Figures',
            }
          )
        ).rejects.toThrow();
  
        const result = await getQueueItem(
          '550e8400-e29b-41d4-a716-446655440000'
        );
  
        expect(result).toBeNull();
      });
    });
  
    describe('Queue handling safeguards', () => {
      it('SYNC-MUTATION-VALIDATION-004: Do not merge an operation that is currently processing', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          record_id: 'category-004',
          operation: 'UPDATE',
          status: 'processing',
        });
  
        await queueLocalMutation(
          TEST_USER_ID,
          'categories',
          'category-004',
          'UPDATE',
          {
            id: 'category-004',
            user_id: TEST_USER_ID,
            category_name: 'Updated',
          }
        );
  
        const existing = await getQueueItem(TEST_QUEUE_IDS.FIRST);
        const newOperation = await getQueueItem(
          '550e8400-e29b-41d4-a716-446655440000'
        );
  
        expect(existing?.status).toBe('processing');
        expect(existing?.operation).toBe('UPDATE');
  
        expect(newOperation).not.toBeNull();
        expect(newOperation?.status).toBe('pending');
      });
  
      it('SYNC-MUTATION-VALIDATION-005: Preserve a failed INSERT when followed by DELETE', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          record_id: 'category-005',
          operation: 'INSERT',
          status: 'error',
          retry_count: 2,
          last_error: 'Previous synchronization failure',
        });
  
        await queueLocalMutation(
          TEST_USER_ID,
          'categories',
          'category-005',
          'DELETE',
          {
            id: 'category-005',
            user_id: TEST_USER_ID,
            deleted_at: '2026-12-16T10:00:00.000Z',
          }
        );
  
        const result = await getQueueItem(TEST_QUEUE_IDS.FIRST);
  
        expect(result).not.toBeNull();
        expect(result?.operation).toBe('DELETE');
        expect(result?.status).toBe('pending');
      });
  
      it('SYNC-MUTATION-VALIDATION-006: Keep only one queue entry when merging duplicate pending operations', async () => {
        await insertQueueItem({
          id: TEST_QUEUE_IDS.FIRST,
          record_id: 'category-006',
          operation: 'UPDATE',
          created_at: '2026-12-16T01:00:00.000Z',
        });
  
        await insertQueueItem({
          id: TEST_QUEUE_IDS.SECOND,
          record_id: 'category-006',
          operation: 'UPDATE',
          created_at: '2026-12-16T02:00:00.000Z',
        });
  
        await queueLocalMutation(
          TEST_USER_ID,
          'categories',
          'category-006',
          'UPDATE',
          {
            id: 'category-006',
            user_id: TEST_USER_ID,
            category_name: 'Latest Update',
          }
        );
  
        const remaining = await testDb.getAllAsync<{
          id: string;
          operation: string;
          status: string;
        }>(
          `SELECT id, operation, status
           FROM sync_queue
           WHERE user_id = ?
             AND table_name = ?
             AND record_id = ?
             AND status IN ('pending', 'error')`,
          [TEST_USER_ID, 'categories', 'category-006']
        );
  
        expect(remaining).toHaveLength(1);
        expect(remaining[0].id).toBe(TEST_QUEUE_IDS.FIRST);
        expect(remaining[0].operation).toBe('UPDATE');
      });
    });
  });
  