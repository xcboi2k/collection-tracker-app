
import {
    resetTestDatabase,
    testDb,
  } from './testDatabase';
  
  import type {
    SyncOperation,
  } from '../../../backend/database/helpers/localMutation';
  
  export const TEST_USER_ID = 'user-1';
  export const TEST_RECORD_ID = 'category-1';
  
  export async function setupTestDatabase() {
    await resetTestDatabase();
  
    await testDb.runAsync(
      `INSERT INTO local_users (
        id, email, created_at
      ) VALUES (?, ?, ?)`,
      [
        TEST_USER_ID,
        'test@example.com',
        new Date().toISOString(),
      ]
    );
  }
  
  export function createCategoryPayload(
    overrides: Record<string, unknown> = {}
  ) {
    return {
      id: TEST_RECORD_ID,
      user_id: TEST_USER_ID,
      category_name: 'Figures',
      category_icon: 'box',
      category_color: '#8c54a4',
      ...overrides,
    };
  }
  
  export async function queueCategoryMutation(
    queueLocalMutation: (
      userId: string,
      tableName: 'categories',
      recordId: string,
      operation: SyncOperation,
      payload: Record<string, unknown>
    ) => Promise<void>,
    operation: SyncOperation,
    payload = createCategoryPayload()
  ) {
    await queueLocalMutation(
      TEST_USER_ID,
      'categories',
      TEST_RECORD_ID,
      operation,
      payload
    );
  }
  
  export async function getCategoryQueue() {
    return testDb.getAllAsync<{
      id: string;
      record_id: string;
      operation: SyncOperation;
      payload: string;
      status: string;
      retry_count: number;
    }>(
      `SELECT
         id,
         record_id,
         operation,
         payload,
         status,
         retry_count
       FROM sync_queue
       WHERE user_id = ?
         AND table_name = ?
       ORDER BY created_at ASC, rowid ASC`,
      [TEST_USER_ID, 'categories']
    );
  }
  