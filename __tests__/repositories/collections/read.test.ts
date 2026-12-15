
jest.mock('../../../backend/database/index', () =>
    require('../../database/setup/testDatabase').databaseModule
  );
  
  import {
    getCollections,
    getCollectionById,
  } from '../../../backend/database/repositories/collectionRepository';
  
  import {
    setupCollectionTestDatabase,
    insertCollectionItem,
    TEST_USER_ID,
    OTHER_USER_ID,
    TEST_COLLECTION_ID,
  } from './collectionFixtures';
  
  describe('Collection Repository - READ', () => {
    beforeEach(async () => {
      await setupCollectionTestDatabase();
    });
  
    test('COL-READ-001: Return all collection items belonging to the user', async () => {
      await insertCollectionItem({
        id: 'collection-1',
        collectionitem_name: 'Hot Wheels',
      });
  
      await insertCollectionItem({
        id: 'collection-3',
        collectionitem_name: 'Gundam',
      });
  
      const items = await getCollections(TEST_USER_ID);
  
      expect(items).toHaveLength(2);
      expect(items.map(item => item.collectionitem_name)).toEqual(
        expect.arrayContaining(['Hot Wheels', 'Gundam'])
      );
    });
  
    test('COL-READ-002: Exclude collection items belonging to another user', async () => {
      await insertCollectionItem({
        id: 'collection-1',
        user_id: TEST_USER_ID,
      });
  
      await insertCollectionItem({
        id: 'collection-2',
        user_id: OTHER_USER_ID,
        collectionitem_name: 'Other User Item',
      });
  
      const items = await getCollections(TEST_USER_ID);
  
      expect(items).toHaveLength(1);
      expect(items[0].user_id).toBe(TEST_USER_ID);
    });
  
    test('COL-READ-003: Retrieve a collection item by ID', async () => {
      await insertCollectionItem();
  
      const item = await getCollectionById(
        TEST_USER_ID,
        TEST_COLLECTION_ID
      );
  
      expect(item).not.toBeNull();
      expect(item?.collectionitem_name).toBe('Hot Wheels');
    });
  
    test('COL-READ-004: Return null when the collection item does not exist', async () => {
      const item = await getCollectionById(
        TEST_USER_ID,
        'missing-collection'
      );
  
      expect(item).toBeNull();
    });
  
    test('COL-READ-005: Exclude soft-deleted collection items', async () => {
      await insertCollectionItem({
        id: 'active-item',
        collectionitem_name: 'Active Item',
      });
  
      await insertCollectionItem({
        id: 'deleted-item',
        collectionitem_name: 'Deleted Item',
        deleted_at: '2026-12-14T10:00:00.000Z',
      });
  
      const items = await getCollections(TEST_USER_ID);
  
      expect(items).toHaveLength(1);
      expect(items[0].collectionitem_name).toBe('Active Item');
    });
  
    test('COL-READ-006: Return collection items in descending creation-date order', async () => {
      await insertCollectionItem({
        id: 'old-item',
        collectionitem_name: 'Old Item',
        created_at: '2026-12-13T10:00:00.000Z',
      });
  
      await insertCollectionItem({
        id: 'new-item',
        collectionitem_name: 'New Item',
        created_at: '2026-12-15T10:00:00.000Z',
      });
  
      await insertCollectionItem({
        id: 'middle-item',
        collectionitem_name: 'Middle Item',
        created_at: '2026-12-14T10:00:00.000Z',
      });
  
      const items = await getCollections(TEST_USER_ID);
  
      expect(items.map(item => item.id)).toEqual([
        'new-item',
        'middle-item',
        'old-item',
      ]);
    });
  
    test('COL-READ-007: Do not retrieve another user collection item by ID', async () => {
      await insertCollectionItem({
        id: 'other-user-item',
        user_id: OTHER_USER_ID,
        collectionitem_name: 'Private Item',
      });
  
      const item = await getCollectionById(
        TEST_USER_ID,
        'other-user-item'
      );
  
      expect(item).toBeNull();
    });
  });
  