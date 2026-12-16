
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
  
  const createQuery = () => {
    const query = {
      select: jest.fn(() => query),
      eq: jest.fn(() => query),
      gt: jest.fn(() => query),
      lte: jest.fn(() => query),
      then: (
        resolve: (value: { data: unknown[]; error: null }) => unknown,
        reject?: (reason: unknown) => unknown
      ) =>
        Promise.resolve({
          data: [],
          error: null,
        }).then(resolve, reject),
    };
  
    return query;
  };
  
  const setupTimestampTest = async () => {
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
      [
        TEST_USER_ID,
        '2026-12-01T00:00:00.000Z',
        null,
        1,
      ]
    );
  
    (supabase.from as jest.Mock).mockImplementation(() => createQuery());
  };
  
  describe('Sync Pull Service - Timestamp Handling', () => {
    beforeEach(() => {
      jest.clearAllMocks();
    });
  
    it('should update last_pull_at after a successful pull', async () => {
      await setupTimestampTest();
  
      const result = await pullRemoteChanges(TEST_USER_ID);
  
      const metadata = await testDb.getFirstAsync<{
        last_pull_at: string;
      }>(
        `SELECT last_pull_at
         FROM sync_metadata
         WHERE user_id = ?`,
        [TEST_USER_ID]
      );
  
      expect(metadata?.last_pull_at).toBe(result.pulledAt);
      expect(Date.parse(result.pulledAt)).not.toBeNaN();
    });
  
    it('should return the timestamp saved in sync metadata', async () => {
      await setupTimestampTest();
  
      const result = await pullRemoteChanges(TEST_USER_ID);
  
      const metadata = await testDb.getFirstAsync<{
        last_pull_at: string;
      }>(
        `SELECT last_pull_at
         FROM sync_metadata
         WHERE user_id = ?`,
        [TEST_USER_ID]
      );
  
      expect(result.pulledAt).toBe(metadata?.last_pull_at);
    });
  
    it('should capture the pull timestamp before fetching remote records', async () => {
      await setupTimestampTest();
  
      let timestampAtFetch: string | null = null;
  
      (supabase.from as jest.Mock).mockImplementation(() => {
        if (timestampAtFetch === null) {
          timestampAtFetch = new Date().toISOString();
        }
  
        return createQuery();
      });
  
      const result = await pullRemoteChanges(TEST_USER_ID);
  
      expect(timestampAtFetch).not.toBeNull();
      expect(Date.parse(result.pulledAt)).not.toBeNaN();
  
      expect(
        Date.parse(result.pulledAt)
      ).toBeLessThanOrEqual(
        Date.parse(timestampAtFetch!)
      );
    });
  });
  