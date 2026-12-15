
jest.mock('../../../backend/database/index', () =>
    require('../../database/setup/testDatabase').databaseModule
  );
  
  jest.mock('expo-crypto', () => ({
    randomUUID: jest.fn(
      () => '550e8400-e29b-41d4-a716-446655440000'
    ),
  }));
  
  import {
    deleteCollection,
    getCollections,
    getCollectionById,
  } from '../../../backend/database/repositories/collectionRepository';
  
  import {
    setupCollectionTestDatabase,
    insertCollectionItem,
    TEST_USER_ID,
    TEST_COLLECTION_ID,
    OTHER_USER_ID,
    getCollectionQueue,
  } from './collectionFixtures';
  
  import { testDb } from '../../database/setup/testDatabase';
  
  describe('Collection Repository - DELETE', () => {
    beforeEach(async () => {
      await setupCollectionTestDatabase();
    });
  
    test('COL-DELETE-001: Soft-delete a collection item', async () => {
      await insertCollectionItem();
  
      await deleteCollection(TEST_USER_ID, TEST_COLLECTION_ID);
  
      const item = await testDb.getFirstAsync<{
        deleted_at: string | null;
        sync_status: string;
      }>(
        `SELECT deleted_at, sync_status
         FROM collection_items
         WHERE id = ?`,
        [TEST_COLLECTION_ID]
      );
  
      expect(item?.deleted_at).not.toBeNull();
      expect(item?.sync_status).toBe('pending');
    });
  
    test('COL-DELETE-002: Exclude deleted items from normal reads', async () => {
      await insertCollectionItem();
  
      await deleteCollection(TEST_USER_ID, TEST_COLLECTION_ID);
  
      const item = await getCollectionById(
        TEST_USER_ID,
        TEST_COLLECTION_ID
      );
  
      const items = await getCollections(TEST_USER_ID);
  
      expect(item).toBeNull();
      expect(items).toHaveLength(0);
    });
  
    test('COL-DELETE-003: Queue a DELETE operation for synchronization', async () => {
      await insertCollectionItem();
  
      await deleteCollection(TEST_USER_ID, TEST_COLLECTION_ID);
  
      const queue = await getCollectionQueue();
  
      expect(queue).toHaveLength(1);
      expect(queue[0].operation).toBe('DELETE');
      expect(queue[0].status).toBe('pending');
  
      const payload = JSON.parse(queue[0].payload!);
  
      expect(payload).toMatchObject({
        id: TEST_COLLECTION_ID,
        user_id: TEST_USER_ID,
      });
  
      expect(payload.deleted_at).toBeDefined();
    });
  
    test('COL-DELETE-004: Reject deletion of another user collection item', async () => {
      await insertCollectionItem({
        id: 'other-user-item',
        user_id: OTHER_USER_ID,
      });
  
      await expect(
        deleteCollection(TEST_USER_ID, 'other-user-item')
      ).rejects.toThrow('Collection item not found.');
    });
  
    test('COL-DELETE-005: Reject deletion when the collection item does not exist', async () => {
      await expect(
        deleteCollection(TEST_USER_ID, 'missing-item')
      ).rejects.toThrow('Collection item not found.');
    });
  
    test('COL-DELETE-006: Reject deleting an already deleted item', async () => {
      await insertCollectionItem({
        deleted_at: '2026-12-14T10:00:00.000Z',
      });
  
      await expect(
        deleteCollection(TEST_USER_ID, TEST_COLLECTION_ID)
      ).rejects.toThrow('Collection item not found.');
    });
  });
  