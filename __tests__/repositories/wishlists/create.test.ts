
import {
    createWishlistItem,
  } from '../../../backend/database/repositories/wishlistRepository';
  
  import {
    setupWishlistTestDatabase,
    TEST_USER_ID,
    getWishlistQueue,
  } from './wishlistFixtures';
  
  import {
    testDb,
  } from '../../database/setup/testDatabase';
  
  jest.mock('../../../backend/database/index', () =>
    require('../../database/setup/testDatabase').databaseModule
  );
  
  jest.mock('expo-crypto', () => ({
    randomUUID: jest.fn(
      () => '550e8400-e29b-41d4-a716-446655440000'
    ),
  }));
  
  describe('Wishlist Repository - CREATE', () => {
    beforeEach(async () => {
      await setupWishlistTestDatabase();
      jest.clearAllMocks();
    });
  
    it('WISH-CREATE-001: Create a wishlist item successfully', async () => {
      const id = await createWishlistItem(TEST_USER_ID, {
        wishlist_name: 'Nintendo Switch',
        wishlist_amount: 15000,
      });
  
      const item = await testDb.getFirstAsync<{
        id: string;
        user_id: string;
        wishlist_name: string;
        wishlist_amount: number;
        status: string;
        sync_status: string;
      }>(
        `SELECT *
         FROM wishlist_items
         WHERE id = ?`,
        [id]
      );
  
      expect(item).not.toBeNull();
      expect(item?.user_id).toBe(TEST_USER_ID);
      expect(item?.wishlist_name).toBe('Nintendo Switch');
      expect(item?.wishlist_amount).toBe(15000);
      expect(item?.status).toBe('active');
      expect(item?.sync_status).toBe('pending');
    });
  
    it('WISH-CREATE-002: Generate a UUID for the wishlist item', async () => {
      const id = await createWishlistItem(TEST_USER_ID, {
        wishlist_name: 'Mechanical Keyboard',
      });
  
      expect(id).toBe(
        '550e8400-e29b-41d4-a716-446655440000'
      );
    });
  
    it('WISH-CREATE-003: Apply default values when optional fields are omitted', async () => {
      const id = await createWishlistItem(TEST_USER_ID, {
        wishlist_name: 'Gaming Monitor',
      });
  
      const item = await testDb.getFirstAsync<{
        wishlist_amount: number;
        status: string;
        acquired_at: string | null;
      }>(
        `SELECT wishlist_amount, status, acquired_at
         FROM wishlist_items
         WHERE id = ?`,
        [id]
      );
  
      expect(item).toEqual({
        wishlist_amount: 0,
        status: 'active',
        acquired_at: null,
      });
    });
  
    it('WISH-CREATE-004: Save all supplied wishlist fields', async () => {
      const acquiredAt = '2026-12-16T02:00:00.000Z';
  
      const id = await createWishlistItem(TEST_USER_ID, {
        wishlist_name: 'PlayStation 5',
        wishlist_amount: 30000,
        status: 'acquired',
        acquired_at: acquiredAt,
      });
  
      const item = await testDb.getFirstAsync<{
        wishlist_name: string;
        wishlist_amount: number;
        status: string;
        acquired_at: string | null;
      }>(
        `SELECT wishlist_name, wishlist_amount, status, acquired_at
         FROM wishlist_items
         WHERE id = ?`,
        [id]
      );
  
      expect(item).toEqual({
        wishlist_name: 'PlayStation 5',
        wishlist_amount: 30000,
        status: 'acquired',
        acquired_at: acquiredAt,
      });
    });
  
    it('WISH-CREATE-005: Add an INSERT operation to the sync queue', async () => {
      await createWishlistItem(TEST_USER_ID, {
        wishlist_name: 'Gaming Chair',
        wishlist_amount: 8000,
      });
  
      const queue = await getWishlistQueue();
  
      expect(queue).toHaveLength(1);
      expect(queue[0].operation).toBe('INSERT');
      expect(queue[0].record_id).toBe(
        '550e8400-e29b-41d4-a716-446655440000'
      );
    });
  
    it('WISH-CREATE-006: Queue a Supabase-compatible payload', async () => {
      await createWishlistItem(TEST_USER_ID, {
        wishlist_name: 'Gaming Headset',
        wishlist_amount: 5000,
        status: 'active',
      });
  
      const queue = await getWishlistQueue();
  
      const payload = JSON.parse(queue[0].payload!);
  
      expect(payload).toEqual(
        expect.objectContaining({
          id: '550e8400-e29b-41d4-a716-446655440000',
          user_id: TEST_USER_ID,
          wishlist_name: 'Gaming Headset',
          wishlist_amount: 5000,
          status: 'active',
          acquired_at: null,
        })
      );
  
      expect(payload).toHaveProperty('created_at');
      expect(payload).toHaveProperty('updated_at');
  
      expect(payload).not.toHaveProperty('deleted_at');
      expect(payload).not.toHaveProperty('sync_status');
    });
  });
  