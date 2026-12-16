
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
  
  const mockedFrom = jest.mocked(supabase.from);
  
  const RECORD_ID = 'record-001';
  const CREATED_AT = '2026-12-15T10:00:00.000Z';
  const UPDATED_AT = '2026-12-16T10:00:00.000Z';
  
  const TABLES = [
    'categories',
    'collection_items',
    'wishlist_items',
  ] as const;
  
  type TestTable = (typeof TABLES)[number];
  
  const REMOTE_RECORDS = {
    categories: {
      id: RECORD_ID,
      user_id: TEST_USER_ID,
      category_name: 'Updated category',
      category_icon: 'folder',
      category_color: '#8c54a4',
      source_pre_made_id: null,
      created_at: CREATED_AT,
      updated_at: UPDATED_AT,
    },
  
    collection_items: {
      id: RECORD_ID,
      user_id: TEST_USER_ID,
      collectionitem_name: 'Updated collection',
      collectionitem_amount: 25,
      category_id: null,
      category_name: null,
      comments: 'Updated comments',
      collectionitem_icon: 'box',
      collectionitem_color: '#96C3B3',
      created_at: CREATED_AT,
      updated_at: UPDATED_AT,
    },
  
    wishlist_items: {
      id: RECORD_ID,
      user_id: TEST_USER_ID,
      wishlist_name: 'Updated wishlist',
      wishlist_amount: 150,
      status: 'active',
      acquired_at: null,
      created_at: CREATED_AT,
      updated_at: UPDATED_AT,
    },
  };
  
  const TABLE_COLUMNS: Record<TestTable, string> = {
    categories: `
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL,
      category_name TEXT NOT NULL,
      category_icon TEXT NOT NULL,
      category_color TEXT NOT NULL,
      source_pre_made_id TEXT,
      origin TEXT,
      created_at TEXT,
      updated_at TEXT,
      deleted_at TEXT,
      sync_status TEXT NOT NULL DEFAULT 'pending'
    `,
  
    collection_items: `
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL,
      collectionitem_name TEXT NOT NULL,
      collectionitem_amount REAL NOT NULL DEFAULT 0,
      category_id TEXT,
      category_name TEXT,
      comments TEXT,
      collectionitem_icon TEXT,
      collectionitem_color TEXT,
      created_at TEXT,
      updated_at TEXT,
      deleted_at TEXT,
      sync_status TEXT NOT NULL DEFAULT 'pending'
    `,
  
    wishlist_items: `
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL,
      wishlist_name TEXT NOT NULL,
      wishlist_amount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      acquired_at TEXT,
      created_at TEXT,
      updated_at TEXT,
      deleted_at TEXT,
      sync_status TEXT NOT NULL DEFAULT 'pending'
    `,
  };
  
  async function createTables() {
    for (const tableName of TABLES) {
      await testDb.execAsync(`
        CREATE TABLE IF NOT EXISTS ${tableName} (
          ${TABLE_COLUMNS[tableName]}
        );
      `);
    }
  
    await testDb.execAsync(`
      CREATE TABLE IF NOT EXISTS sync_metadata (
        user_id TEXT PRIMARY KEY NOT NULL,
        last_pull_at TEXT,
        last_full_sync_at TEXT,
        initial_migration_completed INTEGER NOT NULL DEFAULT 0
      );
    `);
  }
  
  async function insertSyncMetadata() {
    await testDb.runAsync(
      `INSERT INTO sync_metadata (
        user_id,
        last_pull_at,
        last_full_sync_at,
        initial_migration_completed
      ) VALUES (?, ?, ?, ?)`,
      [TEST_USER_ID, null, null, 1]
    );
  }
  
  function createSupabaseQueryMock(
    remoteRecords: Partial<Record<TestTable, unknown[]>>
  ) {
    mockedFrom.mockImplementation(((tableName: TestTable) => {
      const query = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        gt: jest.fn().mockReturnThis(),
        lte: jest.fn().mockReturnThis(),
  
        then(
          resolve: (value: {
            data: unknown[];
            error: null;
          }) => unknown,
          reject?: (reason: unknown) => unknown
        ) {
          return Promise.resolve({
            data: remoteRecords[tableName] ?? [],
            error: null,
          }).then(resolve, reject);
        },
      };
  
      return query as never;
    }) as never);
  }
  
  async function insertExistingRecord(tableName: TestTable) {
    if (tableName === 'categories') {
      await testDb.runAsync(
        `INSERT INTO categories (
          id, user_id, category_name, category_icon,
          category_color, source_pre_made_id, origin,
          created_at, updated_at, deleted_at, sync_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          RECORD_ID,
          TEST_USER_ID,
          'Original category',
          'folder',
          '#000000',
          null,
          'custom',
          CREATED_AT,
          CREATED_AT,
          null,
          'synced',
        ]
      );
  
      return;
    }
  
    if (tableName === 'collection_items') {
      await testDb.runAsync(
        `INSERT INTO collection_items (
          id, user_id, collectionitem_name,
          collectionitem_amount, category_id,
          category_name, comments, collectionitem_icon,
          collectionitem_color, created_at, updated_at,
          deleted_at, sync_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          RECORD_ID,
          TEST_USER_ID,
          'Original collection',
          5,
          null,
          null,
          'Original comments',
          'box',
          '#000000',
          CREATED_AT,
          CREATED_AT,
          null,
          'synced',
        ]
      );
  
      return;
    }
  
    await testDb.runAsync(
      `INSERT INTO wishlist_items (
        id, user_id, wishlist_name, wishlist_amount,
        status, acquired_at, created_at, updated_at,
        deleted_at, sync_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        RECORD_ID,
        TEST_USER_ID,
        'Original wishlist',
        50,
        'active',
        null,
        CREATED_AT,
        CREATED_AT,
        null,
        'synced',
      ]
    );
  }
  
  async function getLocalRecord(tableName: TestTable) {
    return testDb.getFirstAsync<Record<string, unknown>>(
      `SELECT *
       FROM ${tableName}
       WHERE id = ? AND user_id = ?`,
      [RECORD_ID, TEST_USER_ID]
    );
  }
  
  describe('Sync Pull Service - APPLY', () => {
    beforeEach(async () => {
      await setupSyncQueueTestDatabase();
      await createTables();
      await insertSyncMetadata();
      jest.clearAllMocks();
    });
  
    it.each(TABLES)(
      'SYNC-PULL-APPLY-001/002/003: Insert a new remote %s record',
      async (tableName) => {
        createSupabaseQueryMock({
          [tableName]: [REMOTE_RECORDS[tableName]],
        });
  
        const result = await pullRemoteChanges(TEST_USER_ID);
  
        const localRecord = await getLocalRecord(tableName);
  
        expect(localRecord).not.toBeNull();
        expect(localRecord?.user_id).toBe(TEST_USER_ID);
        expect(localRecord?.sync_status).toBe('synced');
        expect(localRecord?.deleted_at).toBeNull();
        expect(localRecord?.updated_at).toBe(UPDATED_AT);
  
        if (tableName === 'categories') {
          expect(localRecord?.category_name).toBe('Updated category');
          expect(localRecord?.category_icon).toBe('folder');
          expect(localRecord?.origin).toBe('custom');
        }
  
        if (tableName === 'collection_items') {
          expect(localRecord?.collectionitem_name).toBe('Updated collection');
          expect(localRecord?.collectionitem_amount).toBe(25);
          expect(localRecord?.comments).toBe('Updated comments');
        }
  
        if (tableName === 'wishlist_items') {
          expect(localRecord?.wishlist_name).toBe('Updated wishlist');
          expect(localRecord?.wishlist_amount).toBe(150);
          expect(localRecord?.status).toBe('active');
        }
  
        expect(result).toMatchObject({
          categories: tableName === 'categories' ? 1 : 0,
          collectionItems: tableName === 'collection_items' ? 1 : 0,
          wishlistItems: tableName === 'wishlist_items' ? 1 : 0,
        });
      }
    );
  
    it.each(TABLES)(
      'SYNC-PULL-APPLY-004/005/006: Update an existing synced %s record',
      async (tableName) => {
        await insertExistingRecord(tableName);
  
        createSupabaseQueryMock({
          [tableName]: [REMOTE_RECORDS[tableName]],
        });
  
        const result = await pullRemoteChanges(TEST_USER_ID);
  
        const localRecord = await getLocalRecord(tableName);
  
        expect(localRecord).not.toBeNull();
        expect(localRecord?.sync_status).toBe('synced');
        expect(localRecord?.updated_at).toBe(UPDATED_AT);
  
        if (tableName === 'categories') {
          expect(localRecord?.category_name).toBe('Updated category');
          expect(localRecord?.category_color).toBe('#8c54a4');
        }
  
        if (tableName === 'collection_items') {
          expect(localRecord?.collectionitem_name).toBe('Updated collection');
          expect(localRecord?.collectionitem_amount).toBe(25);
          expect(localRecord?.comments).toBe('Updated comments');
        }
  
        if (tableName === 'wishlist_items') {
          expect(localRecord?.wishlist_name).toBe('Updated wishlist');
          expect(localRecord?.wishlist_amount).toBe(150);
        }
  
        expect(result).toMatchObject({
          categories: tableName === 'categories' ? 1 : 0,
          collectionItems: tableName === 'collection_items' ? 1 : 0,
          wishlistItems: tableName === 'wishlist_items' ? 1 : 0,
        });
      }
    );
  });
  