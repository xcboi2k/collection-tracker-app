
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
  
  describe('Offline mutation - Payload validation', () => {
    beforeEach(async () => {
      await setupTestDatabase();
    });
  
    it('rejects a mutation when the payload record ID does not match', async () => {
      await expect(
        queueCategoryMutation(
          queueLocalMutation,
          'INSERT',
          createCategoryPayload({
            id: 'different-record-id',
          })
        )
      ).rejects.toThrow(
        'Sync payload ID or user ID does not match the mutation.'
      );
  
      expect(await getCategoryQueue()).toHaveLength(0);
    });
  
    it('rejects a mutation when the payload user ID does not match', async () => {
      await expect(
        queueCategoryMutation(
          queueLocalMutation,
          'INSERT',
          createCategoryPayload({
            user_id: 'different-user-id',
          })
        )
      ).rejects.toThrow(
        'Sync payload ID or user ID does not match the mutation.'
      );
  
      expect(await getCategoryQueue()).toHaveLength(0);
    });
  });
  