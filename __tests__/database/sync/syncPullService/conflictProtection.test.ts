
jest.mock('../../../../backend/database/index', () =>
    require('../../setup/testDatabase').databaseModule
  );
  
  jest.mock('@/utils/supabase', () => ({
    supabase: {
      from: jest.fn(),
    },
  }));
  
  import { pullRemoteChanges } from '../../../../backend/services/syncPullService';
  import { supabase } from '@/utils/supabase';
  
  import {
    TEST_USER_ID,
    setupSyncQueueTestDatabase,
  } from '../syncQueue/syncQueueFixtures';
  
  import { testDb } from '../../setup/testDatabase';
  
  type TableName = 'categories' | 'collection_items' | 'wishlist_items';
  
  const TABLES: TableName[] = [
    'categories',
    'collection_items',
    'wishlist_items',
  ];
  
  const LOCAL_RECORDS = {
    categories: {
      id: 'category-001',
      user_id: TEST_USER_ID,
      category_name: 'Local Category',
      category_icon: 'local-icon',
      category_color: '#111111',
      source_pre_made_id: null,
      origin: 'custom',
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
      deleted_at: null,
      sync_status: 'pending',
    },
    collection_items: {
      id: 'collection-001',
      user_id: TEST_USER_ID,
      collectionitem_name: 'Local Collection Item',
      collectionitem_amount: 100,
      category_id: 'category-001',
      category_name: 'Local Category',
      comments: 'Local comments',
      collectionitem_icon: 'local-icon',
      collectionitem_color: '#111111',
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
      deleted_at: null,
      sync_status: 'pending',
    },
    wishlist_items: {
      id: 'wishlist-001',
      user_id: TEST_USER_ID,
      wishlist_name: 'Local Wishlist Item',
      wishlist_amount: 200,
      status: 'pending',
      acquired_at: null,
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
      deleted_at: null,
      sync_status: 'pending',
    },
  };
  
  const REMOTE_RECORDS = {
    categories: {
      ...LOCAL_RECORDS.categories,
      category_name: 'Remote Category',
      category_icon: 'remote-icon',
      category_color: '#222222',
      origin: undefined,
      deleted_at: undefined,
      sync_status: undefined,
      updated_at: '2026-12-15T00:00:00.000Z',
    },
    collection_items: {
      ...LOCAL_RECORDS.collection_items,
      collectionitem_name: 'Remote Collection Item',
      collectionitem_amount: 999,
      comments: 'Remote comments',
      deleted_at: undefined,
      sync_status: undefined,
      updated_at: '2026-12-15T00:00:00.000Z',
    },
    wishlist_items: {
      ...LOCAL_RECORDS.wishlist_items,
      wishlist_name: 'Remote Wishlist Item',
      wishlist_amount: 999,
      deleted_at: undefined,
      sync_status: undefined,
      updated_at: '2026-12-15T00:00:00.000Z',
    },
  };
  
  const TABLE_SCHEMAS = `
    CREATE TABLE IF NOT EXISTS sync_metadata (
      user_id TEXT PRIMARY KEY,
      last_pull_at TEXT,
      last_full_sync_at TEXT,
      initial_migration_completed INTEGER NOT NULL DEFAULT 0
    );
  
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      category_name TEXT,
      category_icon TEXT,
      category_color TEXT,
      source_pre_made_id TEXT,
      origin TEXT,
      created_at TEXT,
      updated_at TEXT,
      deleted_at TEXT,
      sync_status TEXT
    );
  
    CREATE TABLE IF NOT EXISTS collection_items (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      collectionitem_name TEXT,
      collectionitem_amount REAL,
      category_id TEXT,
      category_name TEXT,
      comments TEXT,
      collectionitem_icon TEXT,
      collectionitem_color TEXT,
      created_at TEXT,
      updated_at TEXT,
      deleted_at TEXT,
      sync_status TEXT
    );
  
    CREATE TABLE IF NOT EXISTS wishlist_items (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      wishlist_name TEXT,
      wishlist_amount REAL,
      status TEXT,
      acquired_at TEXT,
      created_at TEXT,
      updated_at TEXT,
      deleted_at TEXT,
      sync_status TEXT
    );
  `;
  
  const createRemoteQuery = (records: Record<string, unknown>[]) => {
    const query = {
      select: jest.fn(() => query),
      eq: jest.fn(() => query),
      gt: jest.fn(() => query),
      lte: jest.fn(() => query),
      then: (
        resolve: (value: { data: Record<string, unknown>[]; error: null }) => unknown,
        reject?: (reason: unknown) => unknown
      ) =>
        Promise.resolve({
          data: records,
          error: null,
        }).then(resolve, reject),
    };
  
    return query;
  };
  
  
const seedLocalRecords = async (status: string, deletedAt: string | null) => {
    for (const table of TABLES) {
      if (table === 'categories') {
        const record = LOCAL_RECORDS.categories;
  
        await testDb.runAsync(
          `INSERT INTO categories (
            id, user_id, category_name, category_icon, category_color,
            source_pre_made_id, origin, created_at, updated_at,
            deleted_at, sync_status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            record.id,
            record.user_id,
            record.category_name,
            record.category_icon,
            record.category_color,
            record.source_pre_made_id,
            record.origin,
            record.created_at,
            record.updated_at,
            deletedAt,
            status,
          ]
        );
      } else if (table === 'collection_items') {
        const record = LOCAL_RECORDS.collection_items;
  
        await testDb.runAsync(
          `INSERT INTO collection_items (
            id, user_id, collectionitem_name, collectionitem_amount,
            category_id, category_name, comments, collectionitem_icon,
            collectionitem_color, created_at, updated_at,
            deleted_at, sync_status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            record.id,
            record.user_id,
            record.collectionitem_name,
            record.collectionitem_amount,
            record.category_id,
            record.category_name,
            record.comments,
            record.collectionitem_icon,
            record.collectionitem_color,
            record.created_at,
            record.updated_at,
            deletedAt,
            status,
          ]
        );
      } else {
        const record = LOCAL_RECORDS.wishlist_items;
  
        await testDb.runAsync(
          `INSERT INTO wishlist_items (
            id, user_id, wishlist_name, wishlist_amount, status,
            acquired_at, created_at, updated_at, deleted_at, sync_status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            record.id,
            record.user_id,
            record.wishlist_name,
            record.wishlist_amount,
            record.status,
            record.acquired_at,
            record.created_at,
            record.updated_at,
            deletedAt,
            status,
          ]
        );
      }
    }
  };
  
  
  const setupPullTest = async (status: string, deletedAt: string | null) => {
    await setupSyncQueueTestDatabase();
  
    await testDb.execAsync(TABLE_SCHEMAS);
  
    await testDb.runAsync(
      `INSERT INTO sync_metadata (
        user_id,
        last_pull_at,
        last_full_sync_at,
        initial_migration_completed
      ) VALUES (?, ?, ?, ?)`,
      [TEST_USER_ID, null, null, 1]
    );
  
    await seedLocalRecords(status, deletedAt);
  
    const mockFrom = supabase.from as jest.Mock;
  
    mockFrom.mockImplementation((table: TableName) =>
      createRemoteQuery([REMOTE_RECORDS[table]])
    );
  };
  
  describe('Sync Pull Service - Conflict Protection', () => {
    beforeEach(() => {
      jest.clearAllMocks();
    });
  
    it('should preserve records with pending local changes', async () => {
      await setupPullTest('pending', null);
  
      await pullRemoteChanges(TEST_USER_ID);
  
      for (const table of TABLES) {
        const record = await testDb.getFirstAsync<Record<string, unknown>>(
          `SELECT * FROM ${table} WHERE id = ?`,
          [LOCAL_RECORDS[table].id]
        );
  
        expect(record).toBeDefined();
        expect(record?.sync_status).toBe('pending');
  
        if (table === 'categories') {
          expect(record?.category_name).toBe('Local Category');
        }
  
        if (table === 'collection_items') {
          expect(record?.collectionitem_name).toBe('Local Collection Item');
        }
  
        if (table === 'wishlist_items') {
          expect(record?.wishlist_name).toBe('Local Wishlist Item');
        }
      }
    });
  
    it('should preserve records with failed local changes', async () => {
      await setupPullTest('error', null);
  
      await pullRemoteChanges(TEST_USER_ID);
  
      for (const table of TABLES) {
        const record = await testDb.getFirstAsync<Record<string, unknown>>(
          `SELECT * FROM ${table} WHERE id = ?`,
          [LOCAL_RECORDS[table].id]
        );
  
        expect(record).toBeDefined();
        expect(record?.sync_status).toBe('error');
  
        if (table === 'categories') {
          expect(record?.category_name).toBe('Local Category');
        }
  
        if (table === 'collection_items') {
          expect(record?.collectionitem_name).toBe('Local Collection Item');
        }
  
        if (table === 'wishlist_items') {
          expect(record?.wishlist_name).toBe('Local Wishlist Item');
        }
      }
    });
  
    it('should preserve locally deleted records', async () => {
      const deletedAt = '2026-12-10T00:00:00.000Z';
  
      await setupPullTest('pending', deletedAt);
  
      await pullRemoteChanges(TEST_USER_ID);
  
      for (const table of TABLES) {
        const record = await testDb.getFirstAsync<Record<string, unknown>>(
          `SELECT * FROM ${table} WHERE id = ?`,
          [LOCAL_RECORDS[table].id]
        );
  
        expect(record).toBeDefined();
        expect(record?.deleted_at).toBe(deletedAt);
        expect(record?.sync_status).toBe('pending');
  
        if (table === 'categories') {
          expect(record?.category_name).toBe('Local Category');
        }
  
        if (table === 'collection_items') {
          expect(record?.collectionitem_name).toBe('Local Collection Item');
        }
  
        if (table === 'wishlist_items') {
          expect(record?.wishlist_name).toBe('Local Wishlist Item');
        }
      }
    });
  });
  