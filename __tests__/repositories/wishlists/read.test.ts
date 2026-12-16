
import {
    getWishlistItems,
    getWishlistItemById,
  } from '../../../backend/database/repositories/wishlistRepository';
  
  import {
    setupWishlistTestDatabase,
    insertWishlistItem,
    TEST_USER_ID,
    OTHER_USER_ID,
    TEST_WISHLIST_ID,
  } from './wishlistFixtures';

  jest.mock('../../../backend/database/index', () =>
    require('../../database/setup/testDatabase').databaseModule
  );
  
  describe('Wishlist Repository - READ', () => {
    beforeEach(async () => {
      await setupWishlistTestDatabase();
    });
  
    it('WISH-READ-001: Retrieve all wishlist items belonging to the user', async () => {
      await insertWishlistItem();
  
      await insertWishlistItem({
        id: 'wishlist-3',
        wishlist_name: 'Mechanical Keyboard',
      });
  
      const items = await getWishlistItems(TEST_USER_ID);
  
      expect(items).toHaveLength(2);
      expect(items.every(item => item.user_id === TEST_USER_ID)).toBe(true);
    });
  
    it('WISH-READ-002: Exclude wishlist items belonging to other users', async () => {
      await insertWishlistItem();
  
      await insertWishlistItem({
        id: 'wishlist-2',
        user_id: OTHER_USER_ID,
        wishlist_name: 'Other User Item',
      });
  
      const items = await getWishlistItems(TEST_USER_ID);
  
      expect(items).toHaveLength(1);
      expect(items[0].user_id).toBe(TEST_USER_ID);
    });
  
    it('WISH-READ-003: Retrieve a wishlist item by ID', async () => {
      await insertWishlistItem();
  
      const item = await getWishlistItemById(
        TEST_USER_ID,
        TEST_WISHLIST_ID
      );
  
      expect(item).not.toBeNull();
      expect(item?.id).toBe(TEST_WISHLIST_ID);
      expect(item?.wishlist_name).toBe('Nintendo Switch');
    });
  
    it('WISH-READ-004: Return null when the wishlist item does not exist', async () => {
      const item = await getWishlistItemById(
        TEST_USER_ID,
        'nonexistent-id'
      );
  
      expect(item).toBeNull();
    });
  
    it('WISH-READ-005: Exclude soft-deleted wishlist items', async () => {
      await insertWishlistItem();
  
      await insertWishlistItem({
        id: 'wishlist-deleted',
        wishlist_name: 'Deleted Item',
        deleted_at: '2026-12-16T03:00:00.000Z',
      });
  
      const items = await getWishlistItems(TEST_USER_ID);
  
      expect(items).toHaveLength(1);
      expect(items[0].id).toBe(TEST_WISHLIST_ID);
    });
  
    it('WISH-READ-006: Return wishlist items in descending creation date', async () => {
      await insertWishlistItem({
        id: 'wishlist-old',
        wishlist_name: 'Old Item',
        created_at: '2026-12-14T01:00:00.000Z',
      });
  
      await insertWishlistItem({
        id: 'wishlist-new',
        wishlist_name: 'New Item',
        created_at: '2026-12-16T01:00:00.000Z',
      });
  
      await insertWishlistItem({
        id: 'wishlist-middle',
        wishlist_name: 'Middle Item',
        created_at: '2026-12-15T01:00:00.000Z',
      });
  
      const items = await getWishlistItems(TEST_USER_ID);
  
      expect(items.map(item => item.id)).toEqual([
        'wishlist-new',
        'wishlist-middle',
        'wishlist-old',
      ]);
    });
  
    it('WISH-READ-007: Prevent retrieving another user\'s wishlist item', async () => {
      await insertWishlistItem({
        id: 'wishlist-other',
        user_id: OTHER_USER_ID,
        wishlist_name: 'Other User Item',
      });
  
      const item = await getWishlistItemById(
        TEST_USER_ID,
        'wishlist-other'
      );
  
      expect(item).toBeNull();
    });
  });
  