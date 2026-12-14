
jest.mock('../../../../backend/database/index', () =>
    require('../../../database/setup/testDatabase').databaseModule
  );
  
  jest.mock('expo-crypto', () => ({
    randomUUID: jest.fn(() => 'test-queue-id-1'),
  }));
  
  import { queueLocalMutation } from '../../../../backend/database/helpers/localMutation';
  
  import {
    setupTestDatabase,
    queueCategoryMutation,
    getCategoryQueue,
    createCategoryPayload,
  } from '../../setup/testFixtures';

  
  
  describe('Offline mutation - Coalescing', () => {
    beforeEach(async () => {
      await setupTestDatabase();
    });
  
    it('keeps INSERT when a new record is edited before synchronization', async () => {
      await queueCategoryMutation(
        queueLocalMutation,
        'INSERT'
      );
  
      await queueCategoryMutation(
        queueLocalMutation,
        'UPDATE',
        createCategoryPayload({
          category_name: 'Updated Figures',
        })
      );
  
      const queue = await getCategoryQueue();
  
      expect(queue).toHaveLength(1);
      expect(queue[0].operation).toBe('INSERT');
  
      const payload = JSON.parse(queue[0].payload);
  
      expect(payload.category_name).toBe('Updated Figures');
    });
  
    it('cancels INSERT when a new record is deleted before synchronization', async () => {
      await queueCategoryMutation(
        queueLocalMutation,
        'INSERT'
      );
  
      await queueCategoryMutation(
        queueLocalMutation,
        'DELETE',
        createCategoryPayload({
          deleted_at: new Date().toISOString(),
        })
      );
  
      const queue = await getCategoryQueue();
  
      expect(queue).toHaveLength(0);
    });
  
    it('keeps DELETE when an existing record is deleted after being updated', async () => {
      await queueCategoryMutation(
        queueLocalMutation,
        'UPDATE'
      );
  
      await queueCategoryMutation(
        queueLocalMutation,
        'DELETE',
        createCategoryPayload({
          deleted_at: new Date().toISOString(),
        })
      );
  
      const queue = await getCategoryQueue();
  
      expect(queue).toHaveLength(1);
      expect(queue[0].operation).toBe('DELETE');
    });
  
    it('keeps only the latest payload when a record is updated multiple times', async () => {
      await queueCategoryMutation(
        queueLocalMutation,
        'UPDATE',
        createCategoryPayload({
          category_name: 'First Update',
        })
      );
  
      await queueCategoryMutation(
        queueLocalMutation,
        'UPDATE',
        createCategoryPayload({
          category_name: 'Second Update',
        })
      );
  
      const queue = await getCategoryQueue();
  
      expect(queue).toHaveLength(1);
      expect(queue[0].operation).toBe('UPDATE');
  
      const payload = JSON.parse(queue[0].payload);
  
      expect(payload.category_name).toBe('Second Update');
    });
  
    it('preserves DELETE when a previous INSERT failed', async () => {
      await queueCategoryMutation(
        queueLocalMutation,
        'INSERT'
      );
  
      // Simulate a failed synchronization attempt.
      const { testDb } = require('../../../database/setup/testDatabase');
  
      await testDb.runAsync(
        `UPDATE sync_queue
         SET status = 'error',
             retry_count = 1
         WHERE record_id = ?`,
        ['category-1']
      );
  
      await queueCategoryMutation(
        queueLocalMutation,
        'DELETE',
        createCategoryPayload({
          deleted_at: new Date().toISOString(),
        })
      );
  
      const queue = await getCategoryQueue();
  
      expect(queue).toHaveLength(1);
      expect(queue[0].operation).toBe('DELETE');
      expect(queue[0].status).toBe('pending');
    });
  });
  