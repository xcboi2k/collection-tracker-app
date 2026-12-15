
const initSqlJs: typeof import('sql.js').default =
  require('sql.js/dist/sql-asm.js');
import type { Database as SqlJsDatabase, SqlValue } from 'sql.js';

import { INITIAL_SCHEMA } from '../../../backend/database/schema';

type TestParams = Array<
  string | number | null | Uint8Array
>;

let rawDb: SqlJsDatabase | null = null;
let SQLInstance: Awaited<ReturnType<typeof initSqlJs>> | null = null;

async function initializeSqlJs() {
    if (!SQLInstance) {
      SQLInstance = await initSqlJs();
    }
  
    return SQLInstance;
}

function getRawDb(): SqlJsDatabase {
  if (!rawDb) {
    throw new Error(
      'Test database has not been initialized. Call resetTestDatabase() first.'
    );
  }

  return rawDb;
}

function validateParams(
  method: string,
  sql: string,
  params: TestParams
) {
  const undefinedIndexes = params
    .map((value, index) => value === undefined ? index : -1)
    .filter(index => index !== -1);

  if (undefinedIndexes.length > 0) {
    throw new Error(
      [
        `Undefined SQL parameter detected in ${method}.`,
        `Indexes: ${undefinedIndexes.join(', ')}`,
        `SQL: ${sql}`,
        `Params: ${JSON.stringify(params)}`,
      ].join('\n')
    );
  }
}

const adapter = {
  async execAsync(sql: string): Promise<void> {
    getRawDb().run(sql);
  },

  async runAsync(
    sql: string,
    params: TestParams = []
  ): Promise<{
    changes: number;
    lastInsertRowId: number;
  }> {
    validateParams('runAsync', sql, params);
    const db = getRawDb();
    const statement = db.prepare(sql);

    try {
      statement.bind(params as SqlValue[]);
      statement.step();

      const changes = db.getRowsModified();

      const result = db.exec(
        'SELECT last_insert_rowid() AS id'
      );

      const lastInsertRowId =
        (result[0]?.values[0]?.[0] as number | undefined) ?? 0;

      return {
        changes,
        lastInsertRowId,
      };
    } finally {
      statement.free();
    }
  },

  async getFirstAsync<T>(
    sql: string,
    params: TestParams = []
  ): Promise<T | null> {
    validateParams('getFirstAsync', sql, params);

    const db = getRawDb();
    const statement = db.prepare(sql);

    try {
      statement.bind(params as SqlValue[]);

      if (!statement.step()) {
        return null;
      }

      return statement.getAsObject() as T;
    } finally {
      statement.free();
    }
  },

  async getAllAsync<T>(
    sql: string,
    params: TestParams = []
  ): Promise<T[]> {
    validateParams('getAllSync', sql, params);
    const db = getRawDb();
    const statement = db.prepare(sql);
    const rows: T[] = [];

    try {
      statement.bind(params as SqlValue[]);

      while (statement.step()) {
        rows.push(statement.getAsObject() as T);
      }

      return rows;
    } finally {
      statement.free();
    }
  },

  async withTransactionAsync(
    task: () => Promise<void>
  ): Promise<void> {
    const db = getRawDb();

    db.run('BEGIN TRANSACTION');

    try {
      await task();
      db.run('COMMIT');
    } catch (error) {
      db.run('ROLLBACK');
      throw error;
    }
  },
};

export const databaseModule = {
  dbPromise: Promise.resolve(adapter),
};

export async function resetTestDatabase(): Promise<void> {
  const SQL = await initializeSqlJs();

  rawDb?.close();
  rawDb = new SQL.Database();

  rawDb.run('PRAGMA foreign_keys = ON;');
  rawDb.run(INITIAL_SCHEMA);
}

export { adapter as testDb };
