
import { resetTestDatabase, testDb } from '../../setup/testDatabase';

export const TEST_USER_ID = 'user-sync-001';
export const OTHER_USER_ID = 'user-sync-002';

export const TEST_QUEUE_IDS = {
  FIRST: 'queue-001',
  SECOND: 'queue-002',
  THIRD: 'queue-003',
};

export async function setupSyncQueueTestDatabase() {
  await resetTestDatabase();

  await testDb.execAsync(`
    CREATE TABLE IF NOT EXISTS local_users (
      id TEXT PRIMARY KEY NOT NULL,
      email TEXT NOT NULL,
      display_name TEXT,
      last_login TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sync_queue (
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL,
      table_name TEXT NOT NULL,
      record_id TEXT NOT NULL,
      operation TEXT NOT NULL
        CHECK (operation IN ('INSERT', 'UPDATE', 'DELETE')),
      payload TEXT,
      status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'processing', 'synced', 'error')),
      retry_count INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES local_users(id)
    );
  `);

  await insertTestUser(TEST_USER_ID);
  await insertTestUser(OTHER_USER_ID);
}

export async function insertTestUser(userId: string) {
  await testDb.runAsync(
    `INSERT INTO local_users (
      id, email, display_name, last_login, created_at
    ) VALUES (?, ?, ?, ?, ?)`,
    [
      userId,
      `${userId}@example.com`,
      'Sync Test User',
      null,
      '2026-12-16T00:00:00.000Z',
    ]
  );
}

interface InsertQueueItemInput {
  id: string;
  user_id?: string;
  table_name?: string;
  record_id?: string;
  operation?: 'INSERT' | 'UPDATE' | 'DELETE';
  payload?: Record<string, unknown> | null;
  status?: 'pending' | 'processing' | 'synced' | 'error';
  retry_count?: number;
  last_error?: string | null;
  created_at?: string;
  updated_at?: string;
}

export async function insertQueueItem(
  input: InsertQueueItemInput
) {
  const {
    id,
    user_id = TEST_USER_ID,
    table_name = 'categories',
    record_id = `record-${id}`,
    operation = 'INSERT',
    payload = { id: `record-${id}`, user_id },
    status = 'pending',
    retry_count = 0,
    last_error = null,
    created_at = '2026-12-16T00:00:00.000Z',
    updated_at = '2026-12-16T00:00:00.000Z',
  } = input;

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
      user_id,
      table_name,
      record_id,
      operation,
      payload === null ? null : JSON.stringify(payload),
      status,
      retry_count,
      last_error,
      created_at,
      updated_at,
    ]
  );
}

export async function getQueueItem(id: string) {
  return testDb.getFirstAsync<{
    id: string;
    user_id: string;
    table_name: string;
    record_id: string;
    operation: string;
    payload: string | null;
    status: string;
    retry_count: number;
    last_error: string | null;
    created_at: string;
    updated_at: string;
  }>(
    'SELECT * FROM sync_queue WHERE id = ?',
    [id]
  );
}
