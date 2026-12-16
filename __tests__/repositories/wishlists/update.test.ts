
import {
    updateWishlistItem,
    getWishlistItemById,
  } from '../../../backend/database/repositories/wishlistRepository';
  
  import {
    setupWishlistTestDatabase,
    insertWishlistItem,
    TEST_USER_ID,
    OTHER_USER_ID,
    TEST_WISHLIST_ID,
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
  
  describe('Wishlist Repository - UPDATE', () => {
    beforeEach(async () => {
      await setupWishlistTestDatabase();
      jest.clearAllMocks();
    });
  
    it('WISH-UPDATE-001: Update the wishlist item name', async () => {
      await insertWishlistItem();
  
      await updateWishlistItem(TEST_USER_ID, TEST_WISHLIST_ID, {
        wishlist_name: 'Nintendo Switch OLED',
      });
  
      const item = await getWishlistItemById(
        TEST_USER_ID,
        TEST_WISHLIST_ID
      );
  
      expect(item?.wishlist_name).toBe('Nintendo Switch OLED');
      expect(item?.sync_status).toBe('pending');
    });
  
    it('WISH-UPDATE-002: Update the wishlist item amount', async () => {
      await insertWishlistItem();
  
      await updateWishlistItem(TEST_USER_ID, TEST_WISHLIST_ID, {
        wishlist_amount: 18000,
      });
  
      const item = await getWishlistItemById(
        TEST_USER_ID,
        TEST_WISHLIST_ID
      );
  
      expect(item?.wishlist_amount).toBe(18000);
    });
  
    it('WISH-UPDATE-003: Update the wishlist item status', async () => {
      await insertWishlistItem();
  
      await updateWishlistItem(TEST_USER_ID, TEST_WISHLIST_ID, {
        status: 'acquired',
      });
  
      const item = await getWishlistItemById(
        TEST_USER_ID,
        TEST_WISHLIST_ID
      );
  
      expect(item?.status).toBe('acquired');
    });
  
    it('WISH-UPDATE-004: Update the acquired date', async () => {
      await insertWishlistItem();
  
      const acquiredAt = '2026-12-16T05:00:00.000Z';
  
      await updateWishlistItem(TEST_USER_ID, TEST_WISHLIST_ID, {
        acquired_at: acquiredAt,
      });
  
      const item = await getWishlistItemById(
        TEST_USER_ID,
        TEST_WISHLIST_ID
      );
  
      expect(item?.acquired_at).toBe(acquiredAt);
    });
  
    it('WISH-UPDATE-005: Update multiple wishlist fields', async () => {
      await insertWishlistItem();
  
      const acquiredAt = '2026-12-16T06:00:00.000Z';
  
      await updateWishlistItem(TEST_USER_ID, TEST_WISHLIST_ID, {
        wishlist_name: 'Nintendo Switch OLED',
        wishlist_amount: 18000,
        status: 'acquired',
        acquired_at: acquiredAt,
      });
  
      const item = await getWishlistItemById(
        TEST_USER_ID,
        TEST_WISHLIST_ID
      );
  
      expect(item).toEqual(
        expect.objectContaining({
          wishlist_name: 'Nintendo Switch OLED',
          wishlist_amount: 18000,
          status: 'acquired',
          acquired_at: acquiredAt,
          sync_status: 'pending',
        })
      );
    });
  
    it('WISH-UPDATE-006: Throw an error when the wishlist item does not exist', async () => {
      await expect(
        updateWishlistItem(TEST_USER_ID, 'nonexistent-id', {
          wishlist_name: 'Updated Item',
        })
      ).rejects.toThrow('Wishlist item not found.');
    });
  
    it('WISH-UPDATE-007: Prevent updating another user\'s wishlist item', async () => {
      await insertWishlistItem({
        id: 'wishlist-other',
        user_id: OTHER_USER_ID,
        wishlist_name: 'Other User Item',
      });
  
      await expect(
        updateWishlistItem(TEST_USER_ID, 'wishlist-other', {
          wishlist_name: 'Unauthorized Update',
        })
      ).rejects.toThrow('Wishlist item not found.');
  
      const item = await getWishlistItemById(
        OTHER_USER_ID,
        'wishlist-other'
      );
  
      expect(item?.wishlist_name).toBe('Other User Item');
    });
  
    it('WISH-UPDATE-008: Do not queue a mutation when the update input is empty', async () => {
      await insertWishlistItem();
  
      await updateWishlistItem(TEST_USER_ID, TEST_WISHLIST_ID, {});
  
      const queue = await getWishlistQueue();
  
      expect(queue).toHaveLength(0);
  
      const item = await getWishlistItemById(
        TEST_USER_ID,
        TEST_WISHLIST_ID
      );
  
      expect(item?.wishlist_name).toBe('Nintendo Switch');
      expect(item?.sync_status).toBe('synced');
    });
  
    it('WISH-UPDATE-009: Queue the updated Supabase-compatible payload', async () => {
      await insertWishlistItem();
  
      await updateWishlistItem(TEST_USER_ID, TEST_WISHLIST_ID, {
        wishlist_name: 'Nintendo Switch OLED',
        wishlist_amount: 18000,
        status: 'acquired',
        acquired_at: '2026-12-16T07:00:00.000Z',
      });
  
      const queue = await getWishlistQueue();
  
      expect(queue).toHaveLength(1);
      expect(queue[0].operation).toBe('UPDATE');
      expect(queue[0].record_id).toBe(TEST_WISHLIST_ID);
  
      const payload = JSON.parse(queue[0].payload!);
  
      expect(payload).toEqual(
        expect.objectContaining({
          id: TEST_WISHLIST_ID,
          user_id: TEST_USER_ID,
          wishlist_name: 'Nintendo Switch OLED',
          wishlist_amount: 18000,
          status: 'acquired',
          acquired_at: '2026-12-16T07:00:00.000Z',
        })
      );
  
      expect(payload).toHaveProperty('created_at');
      expect(payload).toHaveProperty('updated_at');
  
      expect(payload).not.toHaveProperty('deleted_at');
      expect(payload).not.toHaveProperty('sync_status');
    });
  });
  