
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
  
  describe('Offline mutation - DELETE', () => {
    beforeEach(async () => {
      await setupTestDatabase();
    });
  
    it('adds a DELETE operation to the synchronization queue', async () => {
      await queueCategoryMutation(
        queueLocalMutation,
        'DELETE',
        createCategoryPayload({
          deleted_at: '2026-12-14T00:00:00.000Z',
        })
      );
  
      const queue = await getCategoryQueue();
  
      expect(queue).toHaveLength(1);
      expect(queue[0].operation).toBe('DELETE');
      expect(queue[0].status).toBe('pending');
    });
  
    it('stores the deletion timestamp in the queue payload', async () => {
      const deletedAt = '2026-12-14T00:00:00.000Z';
  
      await queueCategoryMutation(
        queueLocalMutation,
        'DELETE',
        createCategoryPayload({
          deleted_at: deletedAt,
        })
      );
  
      const queue = await getCategoryQueue();
      const payload = JSON.parse(queue[0].payload);
  
      expect(payload.deleted_at).toBe(deletedAt);
    });
  });
  