
jest.mock('../../../../backend/database/index', () =>
    require('../../setup/testDatabase').databaseModule
  );
  
  jest.mock('@/utils/supabase', () => ({
    supabase: {
      from: jest.fn(),
    },
  }));
  
  import { pushPendingChanges } from '../../../../backend/services/syncPushService';
  
  import { supabase } from '@/utils/supabase';
  
  import {
    TEST_USER_ID,
    setupSyncQueueTestDatabase,
  } from '../syncQueue/syncQueueFixtures';
  
  import { testDb } from '../../setup/testDatabase';
  
  const mockedFrom = jest.mocked(supabase.from);
  
  const TABLES = [
    'categories',
    'collection_items',
    'wishlist_items',
  ] as const;
  
  type TestTable = (typeof TABLES)[number];
  
  type TestOperation = 'INSERT' | 'UPDATE' | 'DELETE';
  
  const RECORD_ID = 'record-001';
  
  const TEST_PAYLOAD = {
    id: RECORD_ID,
    user_id: TEST_USER_ID,
    name: 'Test record',
  };
  
  function createSupabaseQueryMock() {
    const query = {
      upsert: jest.fn().mockResolvedValue({
        error: null,
      }),
      update: jest.fn().mockReturnThis(),
      delete: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: { id: RECORD_ID },
        error: null,
      }),
    };
  
    mockedFrom.mockReturnValue(query as never);
  
    return query;
  }
  
  async function createLocalTables() {
    await testDb.execAsync(`
      CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY NOT NULL,
        user_id TEXT NOT NULL,
        sync_status TEXT NOT NULL DEFAULT 'pending'
      );
  
      CREATE TABLE IF NOT EXISTS collection_items (
        id TEXT PRIMARY KEY NOT NULL,
        user_id TEXT NOT NULL,
        sync_status TEXT NOT NULL DEFAULT 'pending'
      );
  
      CREATE TABLE IF NOT EXISTS wishlist_items (
        id TEXT PRIMARY KEY NOT NULL,
        user_id TEXT NOT NULL,
        sync_status TEXT NOT NULL DEFAULT 'pending'
      );
    `);
  }
  
  async function insertLocalRecord(tableName: TestTable) {
    if (tableName === 'categories') {
      await testDb.runAsync(
        `INSERT INTO categories (
          id,
          user_id,
          category_name,
          category_icon,
          category_color,
          sync_status
        ) VALUES (?, ?, ?, ?, ?, ?)`,
        [
          RECORD_ID,
          TEST_USER_ID,
          'Test category',
          'folder',
          '#8c54a4',
          'pending',
        ]
      );
  
      return;
    }
  
    const nameColumn =
      tableName === 'collection_items'
        ? 'collectionitem_name'
        : 'wishlist_name';
  
    await testDb.runAsync(
      `INSERT INTO ${tableName} (
        id,
        user_id,
        ${nameColumn},
        sync_status
      ) VALUES (?, ?, ?, ?)`,
      [RECORD_ID, TEST_USER_ID, 'Test record', 'pending']
    );
  }
  
  async function insertQueueOperation(
    tableName: TestTable,
    operation: TestOperation
  ) {
    const now = new Date().toISOString();
  
    await testDb.runAsync(
      `INSERT INTO sync_queue (
        id,
        user_id,
        table_name,
        record_id,
        operation,
        payload,
        status,
        retry_count,
        last_error,
        created_at,
        updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        `queue-${tableName}-${operation}`,
        TEST_USER_ID,
        tableName,
        RECORD_ID,
        operation,
        JSON.stringify(TEST_PAYLOAD),
        'pending',
        0,
        null,
        now,
        now,
      ]
    );
  }
  
  async function getLocalRecord(tableName: TestTable) {
    return testDb.getFirstAsync<{
      id: string;
      sync_status: string;
    }>(
      `SELECT id, sync_status
       FROM ${tableName}
       WHERE id = ?`,
      [RECORD_ID]
    );
  }
  
  async function getQueueRecord(tableName: TestTable) {
    return testDb.getFirstAsync<{
      id: string;
      operation: string;
      status: string;
      retry_count: number;
    }>(
      `SELECT id, operation, status, retry_count
       FROM sync_queue
       WHERE user_id = ?
         AND table_name = ?
         AND record_id = ?`,
      [TEST_USER_ID, tableName, RECORD_ID]
    );
  }
  
  describe('Sync Push Service - OPERATIONS', () => {
    beforeEach(async () => {
      await setupSyncQueueTestDatabase();
  
      jest.clearAllMocks();
  
      await createLocalTables();
    });
  
    describe('INSERT operations', () => {
      it.each(TABLES)(
        'SYNC-PUSH-INSERT: Push a new record to %s',
        async (tableName) => {
          const query = createSupabaseQueryMock();
  
          await insertLocalRecord(tableName);
          await insertQueueOperation(tableName, 'INSERT');
  
          const result = await pushPendingChanges(TEST_USER_ID);
  
          expect(mockedFrom).toHaveBeenCalledWith(tableName);
  
          expect(query.upsert).toHaveBeenCalledWith(
            TEST_PAYLOAD,
            { onConflict: 'id' }
          );
  
          expect(result).toEqual({
            processed: 1,
            failed: 0,
          });
  
          const localRecord = await getLocalRecord(tableName);
          const queueRecord = await getQueueRecord(tableName);
  
          expect(localRecord?.sync_status).toBe('synced');
          expect(queueRecord?.status).toBe('synced');
          expect(queueRecord?.retry_count).toBe(0);
        }
      );
    });
  
    describe('UPDATE operations', () => {
      it.each(TABLES)(
        'SYNC-PUSH-UPDATE: Update an existing record in %s',
        async (tableName) => {
          const query = createSupabaseQueryMock();
  
          await insertLocalRecord(tableName);
          await insertQueueOperation(tableName, 'UPDATE');
  
          const result = await pushPendingChanges(TEST_USER_ID);
  
          expect(mockedFrom).toHaveBeenCalledWith(tableName);
  
          expect(query.update).toHaveBeenCalledWith({
            name: 'Test record',
          });
  
          expect(query.eq).toHaveBeenCalledWith('id', RECORD_ID);
  
          expect(query.eq).toHaveBeenCalledWith(
            'user_id',
            TEST_USER_ID
          );
  
          expect(query.select).toHaveBeenCalledWith('id');
          expect(query.maybeSingle).toHaveBeenCalledTimes(1);
  
          expect(result).toEqual({
            processed: 1,
            failed: 0,
          });
  
          const localRecord = await getLocalRecord(tableName);
          const queueRecord = await getQueueRecord(tableName);
  
          expect(localRecord?.sync_status).toBe('synced');
          expect(queueRecord?.status).toBe('synced');
        }
      );
    });
  
    describe('DELETE operations', () => {
      it.each(TABLES)(
        'SYNC-PUSH-DELETE: Delete an existing remote record from %s',
        async (tableName) => {
          const query = createSupabaseQueryMock();
  
          await insertLocalRecord(tableName);
          await insertQueueOperation(tableName, 'DELETE');
  
          const result = await pushPendingChanges(TEST_USER_ID);
  
          expect(mockedFrom).toHaveBeenCalledWith(tableName);
  
          expect(query.delete).toHaveBeenCalledTimes(1);
  
          expect(query.eq).toHaveBeenCalledWith('id', RECORD_ID);
  
          expect(query.eq).toHaveBeenCalledWith(
            'user_id',
            TEST_USER_ID
          );
  
          expect(result).toEqual({
            processed: 1,
            failed: 0,
          });
  
          // Deleted local records remain as tombstones.
          const localRecord = await getLocalRecord(tableName);
          const queueRecord = await getQueueRecord(tableName);
  
          expect(localRecord?.sync_status).toBe('synced');
          expect(queueRecord?.status).toBe('synced');
        }
      );
    });
  });
  