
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
    setupSyncQueueTestDatabase,
    getQueueItem,
  } from '../syncQueue/syncQueueFixtures';
  
  describe('Local Mutation Helper - CREATE', () => {
    beforeEach(async () => {
      await setupSyncQueueTestDatabase();
    });
  
    describe('queueLocalMutation', () => {
      it('SYNC-MUTATION-CREATE-001: Create a new INSERT queue operation', async () => {
        const payload = {
          id: 'category-001',
          user_id: TEST_USER_ID,
          category_name: 'Action Figures',
        };
  
        await queueLocalMutation(
          TEST_USER_ID,
          'categories',
          'category-001',
          'INSERT',
          payload
        );
  
        const result = await getQueueItem(
          '550e8400-e29b-41d4-a716-446655440000'
        );
  
        expect(result).not.toBeNull();
        expect(result?.operation).toBe('INSERT');
        expect(result?.status).toBe('pending');
        expect(result?.table_name).toBe('categories');
        expect(result?.record_id).toBe('category-001');
        expect(result?.user_id).toBe(TEST_USER_ID);
      });
  
      it('SYNC-MUTATION-CREATE-002: Create a new UPDATE queue operation', async () => {
        const payload = {
          id: 'category-002',
          user_id: TEST_USER_ID,
          category_name: 'Updated Figures',
        };
  
        await queueLocalMutation(
          TEST_USER_ID,
          'categories',
          'category-002',
          'UPDATE',
          payload
        );
  
        const result = await getQueueItem(
          '550e8400-e29b-41d4-a716-446655440000'
        );
  
        expect(result?.operation).toBe('UPDATE');
        expect(result?.record_id).toBe('category-002');
      });
  
      it('SYNC-MUTATION-CREATE-003: Create a new DELETE queue operation', async () => {
        const payload = {
          id: 'category-003',
          user_id: TEST_USER_ID,
          deleted_at: '2026-12-16T10:00:00.000Z',
        };
  
        await queueLocalMutation(
          TEST_USER_ID,
          'categories',
          'category-003',
          'DELETE',
          payload
        );
  
        const result = await getQueueItem(
          '550e8400-e29b-41d4-a716-446655440000'
        );
  
        expect(result?.operation).toBe('DELETE');
        expect(result?.record_id).toBe('category-003');
      });
  
      it('SYNC-MUTATION-CREATE-004: Store the mutation payload as JSON', async () => {
        const payload = {
          id: 'category-004',
          user_id: TEST_USER_ID,
          category_name: 'Models',
          category_icon: 'box',
          category_color: '#8c54a4',
        };
  
        await queueLocalMutation(
          TEST_USER_ID,
          'categories',
          'category-004',
          'INSERT',
          payload
        );
  
        const result = await getQueueItem(
          '550e8400-e29b-41d4-a716-446655440000'
        );
  
        expect(result?.payload).not.toBeNull();
        expect(JSON.parse(result!.payload!)).toEqual(payload);
      });
  
      it('SYNC-MUTATION-CREATE-005: Initialize retry count to zero', async () => {
        const payload = {
          id: 'category-005',
          user_id: TEST_USER_ID,
          category_name: 'Collectibles',
        };
  
        await queueLocalMutation(
          TEST_USER_ID,
          'categories',
          'category-005',
          'INSERT',
          payload
        );
  
        const result = await getQueueItem(
          '550e8400-e29b-41d4-a716-446655440000'
        );
  
        expect(result?.retry_count).toBe(0);
      });
  
      it('SYNC-MUTATION-CREATE-006: Initialize queue status as pending', async () => {
        const payload = {
          id: 'category-006',
          user_id: TEST_USER_ID,
          category_name: 'Statues',
        };
  
        await queueLocalMutation(
          TEST_USER_ID,
          'categories',
          'category-006',
          'INSERT',
          payload
        );
  
        const result = await getQueueItem(
          '550e8400-e29b-41d4-a716-446655440000'
        );
  
        expect(result?.status).toBe('pending');
      });
    });
  });
  