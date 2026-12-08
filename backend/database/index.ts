
import * as SQLite from 'expo-sqlite';
import { INITIAL_SCHEMA } from './schema';

export const dbPromise = SQLite.openDatabaseAsync(
  'collectorplus.db'
);

export async function initializeDatabase() {
  const db = await dbPromise;

  await db.execAsync(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
  `);

  const result = await db.getFirstAsync<{
    user_version: number;
  }>('PRAGMA user_version');

  const version = result?.user_version ?? 0;

  if (version < 1) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(INITIAL_SCHEMA);
      await db.execAsync('PRAGMA user_version = 1;');
    });
  }

  return db;
}
