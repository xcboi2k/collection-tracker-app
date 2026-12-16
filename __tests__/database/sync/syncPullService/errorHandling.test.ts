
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
  
  const createQuery = (table: TableName, failedTable: TableName) => {
    const query = {
      select: jest.fn(() => query),
      eq: jest.fn(() => query),
      gt: jest.fn(() => query),
      lte: jest.fn(() => query),
      then: (
        resolve: (value: {
          data: unknown[] | null;
          error: Error | null;
        }) => unknown,
        reject?: (reason: unknown) => unknown
      ) =>
        Promise.resolve({
          data: table === failedTable ? null : [],
          error:
            table === failedTable
              ? new Error(`Failed to fetch ${table}`)
              : null,
        }).then(resolve, reject),
    };
  
    return query;
  };
  
  const setupErrorTest = async (failedTable: TableName) => {
    await setupSyncQueueTestDatabase();
  
    await testDb.execAsync(`
      CREATE TABLE IF NOT EXISTS sync_metadata (
        user_id TEXT PRIMARY KEY,
        last_pull_at TEXT,
        last_full_sync_at TEXT,
        initial_migration_completed INTEGER NOT NULL DEFAULT 0
      );
    `);
  
    await testDb.runAsync(
      `INSERT INTO sync_metadata (
        user_id,
        last_pull_at,
        last_full_sync_at,
        initial_migration_completed
      ) VALUES (?, ?, ?, ?)`,
      [TEST_USER_ID, null, null, 1]
    );
  
    const mockFrom = supabase.from as jest.Mock;
  
    mockFrom.mockImplementation((table: TableName) =>
      createQuery(table, failedTable)
    );
  };
  
  describe('Sync Pull Service - Error Handling', () => {
    beforeEach(() => {
      jest.clearAllMocks();
    });
  
    it.each(TABLES)(
      'should reject when fetching %s fails',
      async (failedTable) => {
        await setupErrorTest(failedTable);
  
        await expect(
          pullRemoteChanges(TEST_USER_ID)
        ).rejects.toThrow(`Failed to fetch ${failedTable}`);
  
        expect(supabase.from).toHaveBeenCalledTimes(3);
      }
    );
  
    it.each(TABLES)(
      'should not update last_pull_at when fetching %s fails',
      async (failedTable) => {
        await setupErrorTest(failedTable);
  
        await expect(
          pullRemoteChanges(TEST_USER_ID)
        ).rejects.toThrow(`Failed to fetch ${failedTable}`);
  
        const metadata = await testDb.getFirstAsync<{
          last_pull_at: string | null;
        }>(
          `SELECT last_pull_at
           FROM sync_metadata
           WHERE user_id = ?`,
          [TEST_USER_ID]
        );
  
        expect(metadata?.last_pull_at).toBeNull();
      }
    );
  });
  