
import {
    deleteWishlistItem,
    getWishlistItems,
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
  
  describe('Wishlist Repository - DELETE', () => {
    beforeEach(async () => {
      await setupWishlistTestDatabase();
      jest.clearAllMocks();
    });
  
    it('WISH-DELETE-001: Soft delete a wishlist item', async () => {
      await insertWishlistItem();
  
      await deleteWishlistItem(TEST_USER_ID, TEST_WISHLIST_ID);
  
      const item = await testDb.getFirstAsync<{
        deleted_at: string | null;
        sync_status: string;
      }>(
        `SELECT deleted_at, sync_status
         FROM wishlist_items
         WHERE id = ?`,
        [TEST_WISHLIST_ID]
      );
  
      expect(item).not.toBeNull();
      expect(item?.deleted_at).not.toBeNull();
      expect(item?.sync_status).toBe('pending');
    });
  
    it('WISH-DELETE-002: Hide deleted items from normal reads', async () => {
      await insertWishlistItem();
  
      await deleteWishlistItem(TEST_USER_ID, TEST_WISHLIST_ID);
  
      const items = await getWishlistItems(TEST_USER_ID);
      const item = await getWishlistItemById(
        TEST_USER_ID,
        TEST_WISHLIST_ID
      );
  
      expect(items).toHaveLength(0);
      expect(item).toBeNull();
    });
  
    it('WISH-DELETE-003: Queue a DELETE operation', async () => {
      await insertWishlistItem();
  
      await deleteWishlistItem(TEST_USER_ID, TEST_WISHLIST_ID);
  
      const queue = await getWishlistQueue();
  
      expect(queue).toHaveLength(1);
      expect(queue[0].operation).toBe('DELETE');
      expect(queue[0].record_id).toBe(TEST_WISHLIST_ID);
  
      const payload = JSON.parse(queue[0].payload!);
  
      expect(payload).toEqual(
        expect.objectContaining({
          id: TEST_WISHLIST_ID,
          user_id: TEST_USER_ID,
        })
      );
  
      expect(payload.deleted_at).toBeTruthy();
    });
  
    it('WISH-DELETE-004: Prevent deleting another user\'s wishlist item', async () => {
      await insertWishlistItem({
        id: 'wishlist-other',
        user_id: OTHER_USER_ID,
        wishlist_name: 'Other User Item',
      });
  
      await expect(
        deleteWishlistItem(TEST_USER_ID, 'wishlist-other')
      ).rejects.toThrow('Wishlist item not found.');
  
      const item = await getWishlistItemById(
        OTHER_USER_ID,
        'wishlist-other'
      );
  
      expect(item).not.toBeNull();
      expect(item?.wishlist_name).toBe('Other User Item');
      expect(item?.deleted_at).toBeNull();
    });
  
    it('WISH-DELETE-005: Throw an error when the wishlist item does not exist', async () => {
      await expect(
        deleteWishlistItem(TEST_USER_ID, 'nonexistent-id')
      ).rejects.toThrow('Wishlist item not found.');
    });
  
    it('WISH-DELETE-006: Prevent deleting an already deleted wishlist item', async () => {
      await insertWishlistItem({
        deleted_at: '2026-12-16T08:00:00.000Z',
      });
  
      await expect(
        deleteWishlistItem(TEST_USER_ID, TEST_WISHLIST_ID)
      ).rejects.toThrow('Wishlist item not found.');
  
      const queue = await getWishlistQueue();
  
      expect(queue).toHaveLength(0);
    });
  });
  