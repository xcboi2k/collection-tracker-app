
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
  
  describe('Offline mutation - UPDATE', () => {
    beforeEach(async () => {
      await setupTestDatabase();
    });
  
    it('adds an UPDATE operation for an existing record', async () => {
      await queueCategoryMutation(
        queueLocalMutation,
        'UPDATE'
      );
  
      const queue = await getCategoryQueue();
  
      expect(queue).toHaveLength(1);
      expect(queue[0].operation).toBe('UPDATE');
      expect(queue[0].status).toBe('pending');
    });
  
    it('stores the latest updated record data', async () => {
      await queueCategoryMutation(
        queueLocalMutation,
        'UPDATE',
        createCategoryPayload({
          category_name: 'Updated Figures',
          category_color: '#96C3B3',
        })
      );
  
      const queue = await getCategoryQueue();
      const payload = JSON.parse(queue[0].payload);
  
      expect(payload.category_name).toBe('Updated Figures');
      expect(payload.category_color).toBe('#96C3B3');
    });
  });
  