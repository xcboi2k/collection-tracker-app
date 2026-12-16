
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
  
  const LAST_PULL_AT = '2026-12-15T10:00:00.000Z';
  
  const EXPECTED_COLUMNS = {
    categories:
      'id, user_id, category_name, category_icon, category_color, source_pre_made_id, created_at, updated_at',
  
    collection_items:
      'id, user_id, collectionitem_name, collectionitem_amount, category_id, category_name, comments, collectionitem_icon, collectionitem_color, created_at, updated_at',
  
    wishlist_items:
      'id, user_id, wishlist_name, wishlist_amount, status, acquired_at, created_at, updated_at',
  };
  
  type RemoteTable = keyof typeof EXPECTED_COLUMNS;
  
  interface QueryMock {
    select: jest.Mock;
    eq: jest.Mock;
    gt: jest.Mock;
    lte: jest.Mock;
    then: (
      resolve: (value: { data: unknown[]; error: null }) => unknown,
      reject?: (reason: unknown) => unknown
    ) => Promise<unknown>;
  }
  
  const queryMocks = new Map<RemoteTable, QueryMock>();
  
  function createQueryMock(): QueryMock {
    const query: QueryMock = {
      select: jest.fn(),
      eq: jest.fn(),
      gt: jest.fn(),
      lte: jest.fn(),
  
      then(resolve, reject) {
        return Promise.resolve({
          data: [],
          error: null,
        }).then(resolve, reject);
      },
    };
  
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.gt.mockReturnValue(query);
    query.lte.mockReturnValue(query);
  
    return query;
  }
  
  function setupSupabaseMocks() {
    queryMocks.clear();
  
    mockedFrom.mockImplementation(((tableName: RemoteTable) => {
      const query = createQueryMock();
  
      queryMocks.set(tableName, query);
  
      return query as never;
    }) as never);
  }
  
  async function createSyncMetadataTable() {
    await testDb.execAsync(`
      CREATE TABLE IF NOT EXISTS sync_metadata (
        user_id TEXT PRIMARY KEY NOT NULL,
        last_pull_at TEXT,
        last_full_sync_at TEXT,
        initial_migration_completed INTEGER NOT NULL DEFAULT 0
      );
    `);
  }
  
  async function insertSyncMetadata(lastPullAt: string | null) {
    await testDb.runAsync(
      `INSERT INTO sync_metadata (
        user_id,
        last_pull_at,
        last_full_sync_at,
        initial_migration_completed
      ) VALUES (?, ?, ?, ?)`,
      [
        TEST_USER_ID,
        lastPullAt,
        null,
        1,
      ]
    );
  }
  
  describe('Sync Pull Service - FETCH', () => {
    beforeEach(async () => {
      await setupSyncQueueTestDatabase();
      await createSyncMetadataTable();
      jest.clearAllMocks();
      queryMocks.clear();
    });
  
    it('SYNC-PULL-FETCH-001: Fetch changed categories using the incremental date range', async () => {
      setupSupabaseMocks();
      await insertSyncMetadata(LAST_PULL_AT);
  
      const result = await pullRemoteChanges(TEST_USER_ID);
  
      const query = queryMocks.get('categories');
  
      expect(result.categories).toBe(0);
  
      expect(mockedFrom).toHaveBeenCalledWith('categories');
  
      expect(query?.select).toHaveBeenCalledWith(
        EXPECTED_COLUMNS.categories
      );
  
      expect(query?.eq).toHaveBeenCalledWith(
        'user_id',
        TEST_USER_ID
      );
  
      expect(query?.gt).toHaveBeenCalledWith(
        'updated_at',
        LAST_PULL_AT
      );
  
      expect(query?.lte).toHaveBeenCalledWith(
        'updated_at',
        expect.any(String)
      );
  
      expect(new Date(query!.lte.mock.calls[0][1]).toISOString())
        .toBe(query!.lte.mock.calls[0][1]);
    });
  
    it('SYNC-PULL-FETCH-002: Fetch changed collection and wishlist records', async () => {
      setupSupabaseMocks();
      await insertSyncMetadata(LAST_PULL_AT);
  
      const result = await pullRemoteChanges(TEST_USER_ID);
  
      expect(result.collectionItems).toBe(0);
      expect(result.wishlistItems).toBe(0);
  
      expect(mockedFrom).toHaveBeenCalledTimes(3);
  
      for (const tableName of [
        'categories',
        'collection_items',
        'wishlist_items',
      ] as const) {
        const query = queryMocks.get(tableName);
  
        expect(query).toBeDefined();
  
        expect(query?.select).toHaveBeenCalledWith(
          EXPECTED_COLUMNS[tableName]
        );
  
        expect(query?.eq).toHaveBeenCalledWith(
          'user_id',
          TEST_USER_ID
        );
  
        expect(query?.gt).toHaveBeenCalledWith(
          'updated_at',
          LAST_PULL_AT
        );
  
        expect(query?.lte).toHaveBeenCalledWith(
          'updated_at',
          expect.any(String)
        );
      }
    });
  
    it('SYNC-PULL-FETCH-003: Fetch all records up to pull start when no previous pull exists', async () => {
      setupSupabaseMocks();
      await insertSyncMetadata(null);
  
      const result = await pullRemoteChanges(TEST_USER_ID);
  
      expect(result).toEqual({
        categories: 0,
        collectionItems: 0,
        wishlistItems: 0,
        pulledAt: expect.any(String),
      });
  
      for (const tableName of [
        'categories',
        'collection_items',
        'wishlist_items',
      ] as const) {
        const query = queryMocks.get(tableName);
  
        expect(query?.eq).toHaveBeenCalledWith(
          'user_id',
          TEST_USER_ID
        );
  
        expect(query?.gt).not.toHaveBeenCalled();
  
        expect(query?.lte).toHaveBeenCalledWith(
          'updated_at',
          expect.any(String)
        );
      }
    });
  });
  