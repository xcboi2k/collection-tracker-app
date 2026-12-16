
import {
    resetTestDatabase,
    testDb,
  } from '../../database/setup/testDatabase';
  
  export const TEST_USER_ID = 'user-1';
  export const OTHER_USER_ID = 'user-2';
  
  export const TEST_WISHLIST_ID = 'wishlist-1';
  export const OTHER_WISHLIST_ID = 'wishlist-2';
  
  export const TEST_WISHLIST_ITEM = {
    id: TEST_WISHLIST_ID,
    user_id: TEST_USER_ID,
    wishlist_name: 'Nintendo Switch',
    wishlist_amount: 15000,
    status: 'active' as const,
    acquired_at: null,
    created_at: '2026-12-16T01:00:00.000Z',
    updated_at: '2026-12-16T01:00:00.000Z',
    deleted_at: null,
    sync_status: 'synced',
  };
  
  export async function setupWishlistTestDatabase() {
    await resetTestDatabase();
  
    await testDb.runAsync(
      `INSERT INTO local_users (
        id, email, display_name, created_at
      ) VALUES (?, ?, ?, ?)`,
      [
        TEST_USER_ID,
        'user1@example.com',
        'Test User',
        '2026-12-16T01:00:00.000Z',
      ]
    );
  
    await testDb.runAsync(
      `INSERT INTO local_users (
        id, email, display_name, created_at
      ) VALUES (?, ?, ?, ?)`,
      [
        OTHER_USER_ID,
        'user2@example.com',
        'Other User',
        '2026-12-16T01:00:00.000Z',
      ]
    );
  }
  
  export async function insertWishlistItem(
    overrides: Record<string, unknown> = {}
  ) {
    const item = {
      ...TEST_WISHLIST_ITEM,
      ...overrides,
    };
  
    const params = [
      item.id,
      item.user_id,
      item.wishlist_name,
      item.wishlist_amount,
      item.status,
      item.acquired_at,
      item.created_at,
      item.updated_at,
      item.deleted_at,
      item.sync_status,
    ];
  
    if (params.some(value => value === undefined)) {
      throw new Error(
        'Wishlist fixture contains undefined values.'
      );
    }
  
    await testDb.runAsync(
      `INSERT INTO wishlist_items (
        id,
        user_id,
        wishlist_name,
        wishlist_amount,
        status,
        acquired_at,
        created_at,
        updated_at,
        deleted_at,
        sync_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      params as (string | number | null)[]
    );
  
    return item;
  }
  
  export async function getWishlistQueue() {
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
         AND table_name = 'wishlist_items'
       ORDER BY created_at ASC, rowid ASC`,
      [TEST_USER_ID]
    );
  }
  