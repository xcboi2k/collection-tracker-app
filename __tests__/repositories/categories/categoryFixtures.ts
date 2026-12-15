
import {
    resetTestDatabase,
    testDb,
  } from '../../database/setup/testDatabase';
  
  export const TEST_USER_ID = 'user-1';
  export const OTHER_USER_ID = 'user-2';
  
  export const TEST_CATEGORY_ID = 'category-1';
  export const OTHER_CATEGORY_ID = 'category-2';
  export const PREDEFINED_CATEGORY_ID = 'category-predefined';
  
  export const TEST_CATEGORY = {
    id: TEST_CATEGORY_ID,
    user_id: TEST_USER_ID,
    category_name: 'Figures',
    category_icon: 'box',
    category_color: '#8c54a4',
    source_pre_made_id: null,
    origin: 'custom',
    created_at: '2026-12-15T01:00:00.000Z',
    updated_at: '2026-12-15T01:00:00.000Z',
    deleted_at: null,
    sync_status: 'synced',
  };
  
  export async function setupCategoryTestDatabase() {
    await resetTestDatabase();
  
    const now = new Date().toISOString();
  
    await testDb.runAsync(
      `INSERT INTO local_users (id, email, created_at)
       VALUES (?, ?, ?)`,
      [TEST_USER_ID, 'user1@example.com', now]
    );
  
    await testDb.runAsync(
      `INSERT INTO local_users (id, email, created_at)
       VALUES (?, ?, ?)`,
      [OTHER_USER_ID, 'user2@example.com', now]
    );
  }
  
  export async function insertCustomCategory(
    overrides: Record<string, unknown> = {}
  ) {
    const category = {
      ...TEST_CATEGORY,
      ...overrides,
    };
  
    const params = [
      category.id,
      category.user_id,
      category.category_name,
      category.category_icon,
      category.category_color,
      category.source_pre_made_id,
      category.origin,
      category.created_at,
      category.updated_at,
      category.deleted_at,
      category.sync_status,
    ];
  
    const undefinedIndexes = params
      .map((value, index) => value === undefined ? index : -1)
      .filter(index => index !== -1);
  
    if (undefinedIndexes.length > 0) {
      throw new Error(
        `Category fixture contains undefined values at indexes: ${undefinedIndexes.join(', ')}`
      );
    }
  
    await testDb.runAsync(
      `INSERT INTO categories (
        id, user_id, category_name, category_icon,
        category_color, source_pre_made_id, origin,
        created_at, updated_at, deleted_at, sync_status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      params as (string | number | null)[]
    );
  
    return category;
  }
  
  export async function insertPredefinedCategory(
    overrides: Record<string, unknown> = {}
  ) {
    const category = {
      ...TEST_CATEGORY,
      id: PREDEFINED_CATEGORY_ID,
      user_id: null,
      category_name: 'Books',
      origin: 'predefined',
      ...overrides,
    };
  
    await testDb.runAsync(
      `INSERT INTO categories (
        id,
        user_id,
        category_name,
        category_icon,
        category_color,
        source_pre_made_id,
        origin,
        created_at,
        updated_at,
        deleted_at,
        sync_status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        category.id,
        category.user_id,
        category.category_name,
        category.category_icon,
        category.category_color,
        category.source_pre_made_id,
        category.origin,
        category.created_at,
        category.updated_at,
        category.deleted_at,
        category.sync_status,
      ] as (string | number | null)[]
    );
  
    return category;
  }
  
  export async function getCategoryQueue() {
    return testDb.getAllAsync<{
      id: string;
      user_id: string;
      table_name: string;
      record_id: string;
      operation: string;
      payload: string | null;
      status: string;
      retry_count: number;
    }>(
      `SELECT *
       FROM sync_queue
       WHERE user_id = ?
         AND table_name = 'categories'
       ORDER BY created_at ASC, rowid ASC`,
      [TEST_USER_ID]
    );
  }
  