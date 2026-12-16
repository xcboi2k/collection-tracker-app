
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
    OTHER_USER_ID,
    setupSyncQueueTestDatabase,
  } from '../syncQueue/syncQueueFixtures';
  
  import { testDb } from '../../setup/testDatabase';
  
  const mockedFrom = jest.mocked(supabase.from);
  
  const RECORD_ID = 'record-001';
  
  const TABLES = [
    'categories',
    'collection_items',
    'wishlist_items',
  ] as const;
  
  type TestTable = (typeof TABLES)[number];
  
  function createSupabaseQueryMock(options?: {
    upsertError?: { message: string } | null;
  }) {
    const query = {
      upsert: jest.fn().mockResolvedValue({
        error: options?.upsertError ?? null,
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
        category_name TEXT NOT NULL,
        category_icon TEXT NOT NULL,
        category_color TEXT NOT NULL,
        sync_status TEXT NOT NULL DEFAULT 'pending'
      );
  
      CREATE TABLE IF NOT EXISTS collection_items (
        id TEXT PRIMARY KEY NOT NULL,
        user_id TEXT NOT NULL,
        collectionitem_name TEXT NOT NULL,
        sync_status TEXT NOT NULL DEFAULT 'pending'
      );
  
      CREATE TABLE IF NOT EXISTS wishlist_items (
        id TEXT PRIMARY KEY NOT NULL,
        user_id TEXT NOT NULL,
        wishlist_name TEXT NOT NULL,
        sync_status TEXT NOT NULL DEFAULT 'pending'
      );
    `);
  }
  
  async function insertLocalRecord(
    tableName: TestTable,
    userId: string,
    recordId: string
  ) {
    if (tableName === 'categories') {
      await testDb.runAsync(
        `INSERT INTO categories (
          id, user_id, category_name, category_icon,
          category_color, sync_status
        ) VALUES (?, ?, ?, ?, ?, ?)`,
        [
          recordId,
          userId,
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
        id, user_id, ${nameColumn}, sync_status
      ) VALUES (?, ?, ?, ?)`,
      [recordId, userId, 'Test record', 'pending']
    );
  }
  
  async function insertQueueOperation(
    tableName: TestTable,
    userId: string,
    recordId: string
  ) {
    const payload = {
      id: recordId,
      user_id: userId,
      name: 'Test record',
    };
  
    await testDb.runAsync(
      `INSERT INTO sync_queue (
        id, user_id, table_name, record_id, operation,
        payload, status, retry_count, last_error,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        `queue-${recordId}`,
        userId,
        tableName,
        recordId,
        'INSERT',
        JSON.stringify(payload),
        'pending',
        0,
        null,
        '2026-12-16T10:00:00.000Z',
        '2026-12-16T10:00:00.000Z',
      ]
    );
  }
  
  async function getLocalSyncStatus(
    tableName: TestTable,
    recordId: string,
    userId: string
  ) {
    return testDb.getFirstAsync<{ sync_status: string }>(
      `SELECT sync_status
       FROM ${tableName}
       WHERE id = ? AND user_id = ?`,
      [recordId, userId]
    );
  }
  
  async function getQueueSyncStatus(recordId: string) {
    return testDb.getFirstAsync<{ status: string }>(
      `SELECT status
       FROM sync_queue
       WHERE record_id = ?`,
      [recordId]
    );
  }
  
  describe('Sync Push Service - LOCAL SYNC STATUS', () => {
    beforeEach(async () => {
      await setupSyncQueueTestDatabase();
      await createLocalTables();
      jest.clearAllMocks();
    });
  
    it.each(TABLES)(
      'SYNC-PUSH-LOCAL-001/002/003: Mark a local %s record as synced after a successful push',
      async (tableName) => {
        createSupabaseQueryMock();
  
        await insertLocalRecord(tableName, TEST_USER_ID, RECORD_ID);
        await insertQueueOperation(tableName, TEST_USER_ID, RECORD_ID);
  
        const result = await pushPendingChanges(TEST_USER_ID);
  
        const localRecord = await getLocalSyncStatus(
          tableName,
          RECORD_ID,
          TEST_USER_ID
        );
  
        const queueRecord = await getQueueSyncStatus(RECORD_ID);
  
        expect(result).toEqual({
          processed: 1,
          failed: 0,
        });
  
        expect(localRecord?.sync_status).toBe('synced');
        expect(queueRecord?.status).toBe('synced');
      }
    );
  
    it('SYNC-PUSH-LOCAL-004: Keep local record pending after a failed push', async () => {
      createSupabaseQueryMock({
        upsertError: {
          message: 'Remote insert failed',
        },
      });
  
      await insertLocalRecord('categories', TEST_USER_ID, RECORD_ID);
      await insertQueueOperation('categories', TEST_USER_ID, RECORD_ID);
  
      const result = await pushPendingChanges(TEST_USER_ID);
  
      const localRecord = await getLocalSyncStatus(
        'categories',
        RECORD_ID,
        TEST_USER_ID
      );
  
      const queueRecord = await getQueueSyncStatus(RECORD_ID);
  
      expect(result).toEqual({
        processed: 0,
        failed: 1,
      });
  
      expect(localRecord?.sync_status).toBe('pending');
      expect(queueRecord?.status).toBe('error');
    });
  
    it('SYNC-PUSH-LOCAL-005: Do not update another user\'s local record', async () => {
      createSupabaseQueryMock();
  
      await insertLocalRecord('categories', OTHER_USER_ID, RECORD_ID);
  
      await insertQueueOperation(
        'categories',
        TEST_USER_ID,
        RECORD_ID
      );
  
      const result = await pushPendingChanges(TEST_USER_ID);
  
      const otherUserRecord = await getLocalSyncStatus(
        'categories',
        RECORD_ID,
        OTHER_USER_ID
      );
  
      expect(result).toEqual({
        processed: 1,
        failed: 0,
      });
  
      expect(otherUserRecord?.sync_status).toBe('pending');
    });
  
    it('SYNC-PUSH-LOCAL-006: Keep queue and local status consistent after success', async () => {
      createSupabaseQueryMock();
  
      await insertLocalRecord('wishlist_items', TEST_USER_ID, RECORD_ID);
      await insertQueueOperation('wishlist_items', TEST_USER_ID, RECORD_ID);
  
      await pushPendingChanges(TEST_USER_ID);
  
      const localRecord = await getLocalSyncStatus(
        'wishlist_items',
        RECORD_ID,
        TEST_USER_ID
      );
  
      const queueRecord = await getQueueSyncStatus(RECORD_ID);
  
      expect(localRecord?.sync_status).toBe('synced');
      expect(queueRecord?.status).toBe('synced');
    });
  });
  