
jest.mock('../../../backend/database/index', () =>
    require('../../database/setup/testDatabase').databaseModule
  );
  
  jest.mock('expo-crypto', () => ({
    randomUUID: jest.fn(
      () => '550e8400-e29b-41d4-a716-446655440000'
    ),
  }));
  
  import {
    createCollection,
  } from '../../../backend/database/repositories/collectionRepository';
  
  import {
    setupCollectionTestDatabase,
    TEST_USER_ID,
    getCollectionQueue,
  } from './collectionFixtures';
  
  import { testDb } from '../../database/setup/testDatabase';
  
  describe('Collection Repository - CREATE', () => {
    beforeEach(async () => {
      await setupCollectionTestDatabase();
    });
  
    test('COL-CREATE-001: Create a collection item', async () => {
      const id = await createCollection(TEST_USER_ID, {
        collectionitem_name: 'Hot Wheels',
        collectionitem_amount: 5,
      });
  
      const item = await testDb.getFirstAsync<{
        id: string;
        collectionitem_name: string;
        collectionitem_amount: number;
        sync_status: string;
      }>(
        `SELECT *
         FROM collection_items
         WHERE id = ?`,
        [id]
      );
  
      expect(item).toMatchObject({
        id,
        collectionitem_name: 'Hot Wheels',
        collectionitem_amount: 5,
        sync_status: 'pending',
      });
    });
  
    test('COL-CREATE-002: Generate a UUID for the collection item', async () => {
      const id = await createCollection(TEST_USER_ID, {
        collectionitem_name: 'Model Kit',
      });
  
      expect(id).toBe(
        '550e8400-e29b-41d4-a716-446655440000'
      );
    });
  
    test('COL-CREATE-003: Apply default values when optional fields are omitted', async () => {
      const id = await createCollection(TEST_USER_ID, {
        collectionitem_name: 'Display Figure',
      });
  
      const item = await testDb.getFirstAsync<{
        collectionitem_amount: number;
        category_id: string | null;
        category_name: string | null;
        comments: string | null;
        collectionitem_icon: string | null;
        collectionitem_color: string | null;
      }>(
        `SELECT *
         FROM collection_items
         WHERE id = ?`,
        [id]
      );
  
      expect(item).toMatchObject({
        collectionitem_amount: 0,
        category_id: null,
        category_name: null,
        comments: null,
        collectionitem_icon: null,
        collectionitem_color: null,
      });
    });
  
    test('COL-CREATE-004: Save all supplied collection item fields', async () => {
      const id = await createCollection(TEST_USER_ID, {
        collectionitem_name: 'Gundam Model',
        collectionitem_amount: 3,
        category_id: 'category-1',
        category_name: 'Models',
        comments: 'Limited edition',
        collectionitem_icon: 'box',
        collectionitem_color: '#E6B7D2',
      });
  
      const item = await testDb.getFirstAsync<{
        collectionitem_name: string;
        collectionitem_amount: number;
        category_id: string;
        category_name: string;
        comments: string;
        collectionitem_icon: string;
        collectionitem_color: string;
      }>(
        `SELECT *
         FROM collection_items
         WHERE id = ?`,
        [id]
      );
  
      expect(item).toMatchObject({
        collectionitem_name: 'Gundam Model',
        collectionitem_amount: 3,
        category_id: 'category-1',
        category_name: 'Models',
        comments: 'Limited edition',
        collectionitem_icon: 'box',
        collectionitem_color: '#E6B7D2',
      });
    });
  
    test('COL-CREATE-005: Queue an INSERT operation for synchronization', async () => {
      await createCollection(TEST_USER_ID, {
        collectionitem_name: 'Hot Wheels',
        collectionitem_amount: 5,
      });
  
      const queue = await getCollectionQueue();
  
      expect(queue).toHaveLength(1);
      expect(queue[0].operation).toBe('INSERT');
      expect(queue[0].status).toBe('pending');
    });
  
    test('COL-CREATE-006: Queue a Supabase-compatible payload', async () => {
      await createCollection(TEST_USER_ID, {
        collectionitem_name: 'Hot Wheels',
        collectionitem_amount: 5,
        comments: 'First edition',
      });
  
      const queue = await getCollectionQueue();
      const payload = JSON.parse(queue[0].payload!);
  
      expect(payload).toMatchObject({
        user_id: TEST_USER_ID,
        collectionitem_name: 'Hot Wheels',
        collectionitem_amount: 5,
        comments: 'First edition',
      });
  
      expect(payload.id).toBeDefined();
      expect(payload.created_at).toBeDefined();
      expect(payload.updated_at).toBeDefined();
  
      // Local-only fields must not be sent to Supabase.
      expect(payload).not.toHaveProperty('deleted_at');
      expect(payload).not.toHaveProperty('sync_status');
    });
  });
  