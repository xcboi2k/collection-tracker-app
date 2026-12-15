
jest.mock('../../../backend/database/index', () =>
    require('../../database/setup/testDatabase').databaseModule
  );

  jest.mock('expo-crypto', () => ({
    randomUUID: jest.fn(
      () => '550e8400-e29b-41d4-a716-446655440000'
    ),
  }));
  
  import {
    deleteCategory,
    getCategoryById,
    getCategories,
  } from '../../../backend/database/repositories/categoryRepository';
  
  import {
    setupCategoryTestDatabase,
    insertCustomCategory,
    insertPredefinedCategory,
    TEST_USER_ID,
    TEST_CATEGORY_ID,
    PREDEFINED_CATEGORY_ID,
    getCategoryQueue,
  } from './categoryFixtures';
  
  import { testDb } from '../../database/setup/testDatabase';
  
  describe('Category Repository - DELETE', () => {
    beforeEach(async () => {
      await setupCategoryTestDatabase();
    });
  
    test('CAT-DELETE-001: Soft-delete a custom category', async () => {
      await insertCustomCategory();
  
      await deleteCategory(TEST_USER_ID, TEST_CATEGORY_ID);
  
      const category = await testDb.getFirstAsync<{
        deleted_at: string | null;
        sync_status: string;
      }>(
        `SELECT deleted_at, sync_status
         FROM categories
         WHERE id = ?`,
        [TEST_CATEGORY_ID]
      );
  
      expect(category?.deleted_at).not.toBeNull();
      expect(category?.sync_status).toBe('pending');
    });
  
    test('CAT-DELETE-002: Hide a deleted category from normal reads', async () => {
      await insertCustomCategory();
  
      await deleteCategory(TEST_USER_ID, TEST_CATEGORY_ID);
  
      const categoryById = await getCategoryById(
        TEST_USER_ID,
        TEST_CATEGORY_ID
      );
  
      const categories = await getCategories(TEST_USER_ID);
  
      expect(categoryById).toBeNull();
  
      expect(
        categories.some(category => category.id === TEST_CATEGORY_ID)
      ).toBe(false);
    });
  
    test('CAT-DELETE-003: Queue a DELETE operation for synchronization', async () => {
      await insertCustomCategory();
  
      await deleteCategory(TEST_USER_ID, TEST_CATEGORY_ID);
  
      const queue = await getCategoryQueue();
  
      expect(queue).toHaveLength(1);
      expect(queue[0].operation).toBe('DELETE');
      expect(queue[0].status).toBe('pending');
  
      const payload = JSON.parse(queue[0].payload!);
  
      expect(payload).toMatchObject({
        id: TEST_CATEGORY_ID,
        user_id: TEST_USER_ID,
      });
  
      expect(payload.deleted_at).toBeTruthy();
    });
  
    test('CAT-DELETE-004: Reject deletion of a predefined category', async () => {
      await insertPredefinedCategory();
  
      await expect(
        deleteCategory(TEST_USER_ID, PREDEFINED_CATEGORY_ID)
      ).rejects.toThrow('Custom category not found.');
    });
  
    test('CAT-DELETE-005: Reject deletion of a nonexistent category', async () => {
      await expect(
        deleteCategory(TEST_USER_ID, 'missing-category')
      ).rejects.toThrow('Custom category not found.');
    });
  });
  