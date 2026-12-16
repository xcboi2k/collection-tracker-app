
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
  
  const RECORD_ID = 'record-001';
  const QUEUE_ID = 'queue-001';
  const SECOND_QUEUE_ID = 'queue-002';
  
  const VALID_PAYLOAD = {
    id: RECORD_ID,
    user_id: TEST_USER_ID,
    name: 'Test record',
  };
  
  function createSupabaseQueryMock(options?: {
    upsertError?: { message: string } | null;
    updateData?: { id: string } | null;
    updateError?: { message: string } | null;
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
        data: options?.updateData === undefined
          ? { id: RECORD_ID }
          : options.updateData,
        error: options?.updateError ?? null,
      }),
    };
  
    mockedFrom.mockReturnValue(query as never);
  
    return query;
  }
  
  async function insertQueueOperation(options: {
    id: string;
    recordId?: string;
    operation?: 'INSERT' | 'UPDATE' | 'DELETE';
    payload?: Record<string, unknown> | null;
    tableName?: string;
    createdAt?: string;
  }) {
    const {
      id,
      recordId = RECORD_ID,
      operation = 'INSERT',
      payload = VALID_PAYLOAD,
      tableName = 'categories',
      createdAt = '2026-12-16T10:00:00.000Z',
    } = options;
  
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
        TEST_USER_ID,
        tableName,
        recordId,
        operation,
        payload === null ? null : JSON.stringify(payload),
        'pending',
        0,
        null,
        createdAt,
        createdAt,
      ]
    );
  }
  
  async function getQueueRecord(id: string) {
    return testDb.getFirstAsync<{
      id: string;
      status: string;
      retry_count: number;
      last_error: string | null;
    }>(
      `SELECT id, status, retry_count, last_error
       FROM sync_queue
       WHERE id = ?`,
      [id]
    );
  }
  
  describe('Sync Push Service - FAILURE HANDLING', () => {
    beforeEach(async () => {
      await setupSyncQueueTestDatabase();
      jest.clearAllMocks();
    });
  
    it('SYNC-PUSH-FAIL-001: Reject a queue item with a missing payload', async () => {
      await insertQueueOperation({
        id: QUEUE_ID,
        payload: null,
      });
  
      const result = await pushPendingChanges(TEST_USER_ID);
  
      const queueRecord = await getQueueRecord(QUEUE_ID);
  
      expect(result).toEqual({
        processed: 0,
        failed: 1,
      });
  
      expect(queueRecord?.status).toBe('error');
      expect(queueRecord?.retry_count).toBe(1);
      expect(queueRecord?.last_error).toBeTruthy();
  
      expect(mockedFrom).not.toHaveBeenCalled();
    });
  
    it('SYNC-PUSH-FAIL-002: Reject a payload with a mismatched record ID', async () => {
      await insertQueueOperation({
        id: QUEUE_ID,
        payload: {
          ...VALID_PAYLOAD,
          id: 'different-record-id',
        },
      });
  
      const result = await pushPendingChanges(TEST_USER_ID);
  
      const queueRecord = await getQueueRecord(QUEUE_ID);
  
      expect(result).toEqual({
        processed: 0,
        failed: 1,
      });
  
      expect(queueRecord?.status).toBe('error');
      expect(queueRecord?.retry_count).toBe(1);
      expect(queueRecord?.last_error).toContain('Record ID');
  
      expect(mockedFrom).not.toHaveBeenCalled();
    });
  
    it('SYNC-PUSH-FAIL-003: Reject a payload with a mismatched user ID', async () => {
      await insertQueueOperation({
        id: QUEUE_ID,
        payload: {
          ...VALID_PAYLOAD,
          user_id: 'different-user-id',
        },
      });
  
      const result = await pushPendingChanges(TEST_USER_ID);
  
      const queueRecord = await getQueueRecord(QUEUE_ID);
  
      expect(result).toEqual({
        processed: 0,
        failed: 1,
      });
  
      expect(queueRecord?.status).toBe('error');
      expect(queueRecord?.retry_count).toBe(1);
      expect(queueRecord?.last_error).toContain('User ID');
  
      expect(mockedFrom).not.toHaveBeenCalled();
    });
  
    it('SYNC-PUSH-FAIL-004: Mark an operation as failed when Supabase returns an error', async () => {
      createSupabaseQueryMock({
        upsertError: {
          message: 'Supabase insert failed',
        },
      });
  
      await insertQueueOperation({
        id: QUEUE_ID,
      });
  
      const result = await pushPendingChanges(TEST_USER_ID);
  
      const queueRecord = await getQueueRecord(QUEUE_ID);
  
      expect(result).toEqual({
        processed: 0,
        failed: 1,
      });
  
      expect(mockedFrom).toHaveBeenCalledWith('categories');
  
      expect(queueRecord?.status).toBe('error');
      expect(queueRecord?.retry_count).toBe(1);
      expect(queueRecord?.last_error).toBe('[object Object]');
    });
  
    it('SYNC-PUSH-FAIL-005: Mark an UPDATE as failed when the remote record is not found', async () => {
      createSupabaseQueryMock({
        updateData: null,
      });
  
      await insertQueueOperation({
        id: QUEUE_ID,
        operation: 'UPDATE',
      });
  
      const result = await pushPendingChanges(TEST_USER_ID);
  
      const queueRecord = await getQueueRecord(QUEUE_ID);
  
      expect(result).toEqual({
        processed: 0,
        failed: 1,
      });
  
      expect(mockedFrom).toHaveBeenCalledWith('categories');
  
      expect(queueRecord?.status).toBe('error');
      expect(queueRecord?.retry_count).toBe(1);
      expect(queueRecord?.last_error).toContain('was not found');
    });
  
    it('SYNC-PUSH-FAIL-006: Stop processing after the first failed operation', async () => {
      createSupabaseQueryMock({
        upsertError: {
          message: 'First operation failed',
        },
      });
  
      await insertQueueOperation({
        id: QUEUE_ID,
        createdAt: '2026-12-16T10:00:00.000Z',
      });
  
      await insertQueueOperation({
        id: SECOND_QUEUE_ID,
        recordId: 'record-002',
        payload: {
          id: 'record-002',
          user_id: TEST_USER_ID,
          name: 'Second record',
        },
        createdAt: '2026-12-16T10:01:00.000Z',
      });
  
      const result = await pushPendingChanges(TEST_USER_ID);
  
      const firstRecord = await getQueueRecord(QUEUE_ID);
      const secondRecord = await getQueueRecord(SECOND_QUEUE_ID);
  
      expect(result).toEqual({
        processed: 0,
        failed: 1,
      });
  
      expect(firstRecord?.status).toBe('error');
      expect(firstRecord?.retry_count).toBe(1);
  
      expect(secondRecord?.status).toBe('pending');
      expect(secondRecord?.retry_count).toBe(0);
  
      expect(mockedFrom).toHaveBeenCalledTimes(1);
    });
  });
  