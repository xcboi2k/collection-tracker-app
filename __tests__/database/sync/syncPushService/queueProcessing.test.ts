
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
  
  const TEST_TABLE = 'categories';
  
  function createSupabaseQueryMock() {
    const query = {
      upsert: jest.fn().mockResolvedValue({ error: null }),
      update: jest.fn().mockReturnThis(),
      delete: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: { id: 'record-001' },
        error: null,
      }),
    };
  
    mockedFrom.mockReturnValue(query as never);
  
    return query;
  }
  
  async function insertQueueOperation(options: {
    id: string;
    userId?: string;
    recordId: string;
    createdAt: string;
  }) {
    const {
      id,
      userId = TEST_USER_ID,
      recordId,
      createdAt,
    } = options;
  
    const payload = {
      id: recordId,
      user_id: userId,
      name: `Record ${recordId}`,
    };
  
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
        id,
        userId,
        TEST_TABLE,
        recordId,
        'INSERT',
        JSON.stringify(payload),
        'pending',
        0,
        null,
        createdAt,
        createdAt,
      ]
    );
  }
  
  async function getQueueStatus(id: string) {
    return testDb.getFirstAsync<{
      id: string;
      user_id: string;
      status: string;
    }>(
      `SELECT id, user_id, status
       FROM sync_queue
       WHERE id = ?`,
      [id]
    );
  }
  
  describe('Sync Push Service - QUEUE PROCESSING', () => {
    beforeEach(async () => {
      await setupSyncQueueTestDatabase();
      jest.clearAllMocks();
    });
  
    it('SYNC-PUSH-QUEUE-001: Process only the specified maximum number of operations', async () => {
      createSupabaseQueryMock();
  
      await insertQueueOperation({
        id: 'queue-001',
        recordId: 'record-001',
        createdAt: '2026-12-16T10:00:00.000Z',
      });
  
      await insertQueueOperation({
        id: 'queue-002',
        recordId: 'record-002',
        createdAt: '2026-12-16T10:01:00.000Z',
      });
  
      await insertQueueOperation({
        id: 'queue-003',
        recordId: 'record-003',
        createdAt: '2026-12-16T10:02:00.000Z',
      });
  
      const result = await pushPendingChanges(TEST_USER_ID, 2);
  
      expect(result).toEqual({
        processed: 2,
        failed: 0,
      });
  
      expect((await getQueueStatus('queue-001'))?.status).toBe('synced');
      expect((await getQueueStatus('queue-002'))?.status).toBe('synced');
      expect((await getQueueStatus('queue-003'))?.status).toBe('pending');
  
      expect(mockedFrom).toHaveBeenCalledTimes(2);
    });
  
    it('SYNC-PUSH-QUEUE-002: Process all pending operations when the limit is sufficient', async () => {
      createSupabaseQueryMock();
  
      for (let i = 1; i <= 3; i++) {
        await insertQueueOperation({
          id: `queue-00${i}`,
          recordId: `record-00${i}`,
          createdAt: `2026-12-16T10:0${i}:00.000Z`,
        });
      }
  
      const result = await pushPendingChanges(TEST_USER_ID, 10);
  
      expect(result).toEqual({
        processed: 3,
        failed: 0,
      });
  
      for (let i = 1; i <= 3; i++) {
        expect((await getQueueStatus(`queue-00${i}`))?.status).toBe('synced');
      }
  
      expect(mockedFrom).toHaveBeenCalledTimes(3);
    });
  
    it('SYNC-PUSH-QUEUE-003: Process only the requesting user\'s operations', async () => {
      createSupabaseQueryMock();
  
      await insertQueueOperation({
        id: 'queue-user-001',
        userId: TEST_USER_ID,
        recordId: 'record-user-001',
        createdAt: '2026-12-16T10:00:00.000Z',
      });
  
      await insertQueueOperation({
        id: 'queue-user-002',
        userId: OTHER_USER_ID,
        recordId: 'record-user-002',
        createdAt: '2026-12-16T10:01:00.000Z',
      });
  
      const result = await pushPendingChanges(TEST_USER_ID);
  
      expect(result).toEqual({
        processed: 1,
        failed: 0,
      });
  
      expect((await getQueueStatus('queue-user-001'))?.status).toBe('synced');
      expect((await getQueueStatus('queue-user-002'))?.status).toBe('pending');
  
      expect(mockedFrom).toHaveBeenCalledTimes(1);
    });
  
    it('SYNC-PUSH-QUEUE-004: Return zero counts when the queue is empty', async () => {
      const result = await pushPendingChanges(TEST_USER_ID);
  
      expect(result).toEqual({
        processed: 0,
        failed: 0,
      });
  
      expect(mockedFrom).not.toHaveBeenCalled();
    });
  
    it('SYNC-PUSH-QUEUE-005: Stop when no more pending operations are available', async () => {
      createSupabaseQueryMock();
  
      await insertQueueOperation({
        id: 'queue-001',
        recordId: 'record-001',
        createdAt: '2026-12-16T10:00:00.000Z',
      });
  
      const result = await pushPendingChanges(TEST_USER_ID, 50);
  
      expect(result).toEqual({
        processed: 1,
        failed: 0,
      });
  
      expect((await getQueueStatus('queue-001'))?.status).toBe('synced');
      expect(mockedFrom).toHaveBeenCalledTimes(1);
    });
  });
  