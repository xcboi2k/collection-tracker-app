
jest.mock('../../../backend/database/index', () =>
    require('../../database/setup/testDatabase').databaseModule
  );
  
  jest.mock('expo-crypto', () => ({
    randomUUID: jest.fn(
      () => '550e8400-e29b-41d4-a716-446655440000'
    ),
  }));
  
  import {
    updateCollection,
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
  
  describe('Collection Repository - UPDATE', () => {
    beforeEach(async () => {
      await setupCollectionTestDatabase();
    });
  
    test('COL-UPDATE-001: Update the collection item name', async () => {
      await insertCollectionItem();
  
      await updateCollection(TEST_USER_ID, TEST_COLLECTION_ID, {
        collectionitem_name: 'Updated Hot Wheels',
      });
  
      const item = await getCollectionById(
        TEST_USER_ID,
        TEST_COLLECTION_ID
      );
  
      expect(item?.collectionitem_name).toBe('Updated Hot Wheels');
      expect(item?.sync_status).toBe('pending');
    });
  
    test('COL-UPDATE-002: Update the collection item amount', async () => {
      await insertCollectionItem();
  
      await updateCollection(TEST_USER_ID, TEST_COLLECTION_ID, {
        collectionitem_amount: 10,
      });
  
      const item = await getCollectionById(
        TEST_USER_ID,
        TEST_COLLECTION_ID
      );
  
      expect(item?.collectionitem_amount).toBe(10);
    });
  
    test('COL-UPDATE-003: Update category information', async () => {
      await insertCollectionItem();
  
      await updateCollection(TEST_USER_ID, TEST_COLLECTION_ID, {
        category_id: 'category-1',
        category_name: 'Models',
      });
  
      const item = await getCollectionById(
        TEST_USER_ID,
        TEST_COLLECTION_ID
      );
  
      expect(item).toMatchObject({
        category_id: 'category-1',
        category_name: 'Models',
      });
    });
  
    test('COL-UPDATE-004: Update comments, icon, and color', async () => {
      await insertCollectionItem();
  
      await updateCollection(TEST_USER_ID, TEST_COLLECTION_ID, {
        comments: 'Updated collection notes',
        collectionitem_icon: 'star',
        collectionitem_color: '#E6B7D2',
      });
  
      const item = await getCollectionById(
        TEST_USER_ID,
        TEST_COLLECTION_ID
      );
  
      expect(item).toMatchObject({
        comments: 'Updated collection notes',
        collectionitem_icon: 'star',
        collectionitem_color: '#E6B7D2',
      });
    });
  
    test('COL-UPDATE-005: Update multiple collection item fields', async () => {
      await insertCollectionItem();
  
      await updateCollection(TEST_USER_ID, TEST_COLLECTION_ID, {
        collectionitem_name: 'Updated Model',
        collectionitem_amount: 15,
        category_name: 'Figures',
        comments: 'Updated details',
      });
  
      const item = await getCollectionById(
        TEST_USER_ID,
        TEST_COLLECTION_ID
      );
  
      expect(item).toMatchObject({
        collectionitem_name: 'Updated Model',
        collectionitem_amount: 15,
        category_name: 'Figures',
        comments: 'Updated details',
      });
    });
  
    test('COL-UPDATE-006: Reject an update when the collection item does not exist', async () => {
      await expect(
        updateCollection(TEST_USER_ID, 'missing-item', {
          collectionitem_name: 'Unknown',
        })
      ).rejects.toThrow('Collection item not found.');
    });
  
    test('COL-UPDATE-007: Reject an update to another user collection item', async () => {
      await insertCollectionItem({
        id: 'other-user-item',
        user_id: OTHER_USER_ID,
      });
  
      await expect(
        updateCollection(TEST_USER_ID, 'other-user-item', {
          collectionitem_name: 'Unauthorized Update',
        })
      ).rejects.toThrow('Collection item not found.');
    });
  
    test('COL-UPDATE-008: Do not update when no fields are provided', async () => {
      await insertCollectionItem();
  
      await updateCollection(
        TEST_USER_ID,
        TEST_COLLECTION_ID,
        {}
      );
  
      const item = await getCollectionById(
        TEST_USER_ID,
        TEST_COLLECTION_ID
      );
  
      expect(item?.collectionitem_name).toBe('Hot Wheels');
  
      const queue = await getCollectionQueue();
      expect(queue).toHaveLength(0);
    });
  
    test('COL-UPDATE-009: Queue the latest collection item data for synchronization', async () => {
      await insertCollectionItem();
  
      await updateCollection(TEST_USER_ID, TEST_COLLECTION_ID, {
        collectionitem_name: 'Updated Hot Wheels',
        collectionitem_amount: 10,
        comments: 'Updated notes',
      });
  
      const queue = await getCollectionQueue();
  
      expect(queue).toHaveLength(1);
      expect(queue[0].operation).toBe('UPDATE');
      expect(queue[0].status).toBe('pending');
  
      const payload = JSON.parse(queue[0].payload!);
  
      expect(payload).toMatchObject({
        id: TEST_COLLECTION_ID,
        user_id: TEST_USER_ID,
        collectionitem_name: 'Updated Hot Wheels',
        collectionitem_amount: 10,
        comments: 'Updated notes',
      });
  
      expect(payload).not.toHaveProperty('deleted_at');
      expect(payload).not.toHaveProperty('sync_status');
    });
  });
  