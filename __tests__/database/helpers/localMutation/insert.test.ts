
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
  } from '../../setup/testFixtures';
  
  describe('Offline mutation - INSERT', () => {
    beforeEach(async () => {
      await setupTestDatabase();
    });
  
    it('adds a new record to the synchronization queue', async () => {
      await queueCategoryMutation(
        queueLocalMutation,
        'INSERT'
      );
  
      const queue = await getCategoryQueue();
  
      expect(queue).toHaveLength(1);
      expect(queue[0].operation).toBe('INSERT');
      expect(queue[0].status).toBe('pending');
      expect(queue[0].record_id).toBe('category-1');
    });
  
    it('stores the record data in the queue payload', async () => {
      await queueCategoryMutation(
        queueLocalMutation,
        'INSERT'
      );
  
      const queue = await getCategoryQueue();
      const payload = JSON.parse(queue[0].payload);
  
      expect(payload).toMatchObject({
        id: 'category-1',
        user_id: 'user-1',
        category_name: 'Figures',
      });
    });
  });
  