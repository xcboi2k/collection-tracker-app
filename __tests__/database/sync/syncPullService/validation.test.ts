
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
  
  async function insertSyncMetadata(
    userId: string,
    migrationCompleted: number
  ) {
    await testDb.runAsync(
      `INSERT INTO sync_metadata (
        user_id,
        last_pull_at,
        last_full_sync_at,
        initial_migration_completed
      ) VALUES (?, ?, ?, ?)`,
      [
        userId,
        null,
        null,
        migrationCompleted,
      ]
    );
  }
  
  describe('Sync Pull Service - VALIDATION', () => {
    beforeEach(async () => {
      await setupSyncQueueTestDatabase();
      await createSyncMetadataTable();
      jest.clearAllMocks();
    });
  
    it('SYNC-PULL-VALID-001: Reject a pull when sync metadata does not exist', async () => {
      await expect(
        pullRemoteChanges(TEST_USER_ID)
      ).rejects.toThrow(
        'Sync metadata not found. Complete the initial migration first.'
      );
  
      expect(mockedFrom).not.toHaveBeenCalled();
    });
  
    it('SYNC-PULL-VALID-002: Reject a pull when initial migration is incomplete', async () => {
      await insertSyncMetadata(TEST_USER_ID, 0);
  
      await expect(
        pullRemoteChanges(TEST_USER_ID)
      ).rejects.toThrow(
        'Initial Supabase migration has not been completed.'
      );
  
      expect(mockedFrom).not.toHaveBeenCalled();
    });
  });
  