
import {
    resetTestDatabase,
    testDb,
  } from '../../database/setup/testDatabase';
  
  export const TEST_USER_ID = 'user-1';
  export const OTHER_USER_ID = 'user-2';
  
  export const TEST_COLLECTION_ID = 'collection-1';
  export const OTHER_COLLECTION_ID = 'collection-2';
  
  export const TEST_COLLECTION_ITEM = {
    id: TEST_COLLECTION_ID,
    user_id: TEST_USER_ID,
    collectionitem_name: 'Hot Wheels',
    collectionitem_amount: 5,
    category_id: null,
    category_name: null,
    comments: 'First collection item',
    collectionitem_icon: 'car',
    collectionitem_color: '#8c54a4',
    created_at: '2026-12-15T01:00:00.000Z',
    updated_at: '2026-12-15T01:00:00.000Z',
    deleted_at: null,
    sync_status: 'synced',
  };
  
  export async function setupCollectionTestDatabase() {
    await resetTestDatabase();
  
    await testDb.runAsync(
      `INSERT INTO local_users (
        id,
        email,
        display_name,
        created_at
      )
      VALUES (?, ?, ?, ?)`,
      [
        TEST_USER_ID,
        'user1@example.com',
        'Test User',
        '2026-12-15T01:00:00.000Z',
      ]
    );
  
    await testDb.runAsync(
      `INSERT INTO local_users (
        id,
        email,
        display_name,
        created_at
      )
      VALUES (?, ?, ?, ?)`,
      [
        OTHER_USER_ID,
        'user2@example.com',
        'Other User',
        '2026-12-15T01:00:00.000Z',
      ]
    );
  }
  
  export async function insertCollectionItem(
    overrides: Record<string, unknown> = {}
  ) {
    const item = {
      ...TEST_COLLECTION_ITEM,
      ...overrides,
    };
  
    const params = [
      item.id,
      item.user_id,
      item.collectionitem_name,
      item.collectionitem_amount,
      item.category_id,
      item.category_name,
      item.comments,
      item.collectionitem_icon,
      item.collectionitem_color,
      item.created_at,
      item.updated_at,
      item.deleted_at,
      item.sync_status,
    ];
  
    if (params.some(value => value === undefined)) {
      throw new Error(
        'Collection fixture contains undefined values.'
      );
    }
  
    await testDb.runAsync(
      `INSERT INTO collection_items (
        id,
        user_id,
        collectionitem_name,
        collectionitem_amount,
        category_id,
        category_name,
        comments,
        collectionitem_icon,
        collectionitem_color,
        created_at,
        updated_at,
        deleted_at,
        sync_status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      params as (string | number | null)[]
    );
  
    return item;
  }
  
  export async function getCollectionQueue() {
    return testDb.getAllAsync<{
      id: string;
      record_id: string;
      operation: string;
      payload: string | null;
      status: string;
    }>(
      `SELECT *
       FROM sync_queue
       WHERE user_id = ?
         AND table_name = 'collection_items'
       ORDER BY created_at ASC, rowid ASC`,
      [TEST_USER_ID]
    );
  }
  