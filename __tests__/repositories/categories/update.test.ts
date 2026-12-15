
jest.mock('../../../backend/database/index', () =>
    require('../../database/setup/testDatabase').databaseModule
  );
  
  jest.mock('expo-crypto', () => ({
    randomUUID: jest.fn(
      () => '550e8400-e29b-41d4-a716-446655440000'
    ),
  }));
  
  import {
    updateCategory,
    getCategoryById,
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
  
  describe('Category Repository - UPDATE', () => {
    beforeEach(async () => {
      await setupCategoryTestDatabase();
    });
  
    test('CAT-UPDATE-001: Update the category name', async () => {
      await insertCustomCategory();
  
      await updateCategory(TEST_USER_ID, TEST_CATEGORY_ID, {
        category_name: 'Updated Figures',
      });
  
      const category = await testDb.getFirstAsync<{
        category_name: string;
        sync_status: string;
      }>(
        `SELECT category_name, sync_status
         FROM categories
         WHERE id = ?`,
        [TEST_CATEGORY_ID]
      );
  
      expect(category?.category_name).toBe('Updated Figures');
      expect(category?.sync_status).toBe('pending');
    });
  
    test('CAT-UPDATE-002: Update the category icon and color', async () => {
      await insertCustomCategory();
  
      await updateCategory(TEST_USER_ID, TEST_CATEGORY_ID, {
        category_icon: 'star',
        category_color: '#E6B7D2',
      });
  
      const category = await getCategoryById(
        TEST_USER_ID,
        TEST_CATEGORY_ID
      );
  
      expect(category?.category_icon).toBe('star');
      expect(category?.category_color).toBe('#E6B7D2');
    });
  
    test('CAT-UPDATE-003: Update multiple category fields', async () => {
      await insertCustomCategory();
  
      await updateCategory(TEST_USER_ID, TEST_CATEGORY_ID, {
        category_name: 'Updated Collection',
        category_icon: 'folder',
        category_color: '#B2D2B2',
      });
  
      const category = await testDb.getFirstAsync<{
        category_name: string;
        category_icon: string;
        category_color: string;
      }>(
        `SELECT category_name, category_icon, category_color
         FROM categories
         WHERE id = ?`,
        [TEST_CATEGORY_ID]
      );
  
      expect(category).toMatchObject({
        category_name: 'Updated Collection',
        category_icon: 'folder',
        category_color: '#B2D2B2',
      });
    });
  
    test('CAT-UPDATE-004: Reject an update when the category does not exist', async () => {
      await expect(
        updateCategory(TEST_USER_ID, 'missing-category', {
          category_name: 'Unknown',
        })
      ).rejects.toThrow('Custom category not found.');
    });
  
    test('CAT-UPDATE-005: Reject an update to a predefined category', async () => {
      await insertPredefinedCategory();
  
      await expect(
        updateCategory(TEST_USER_ID, PREDEFINED_CATEGORY_ID, {
          category_name: 'Changed Predefined',
        })
      ).rejects.toThrow('Custom category not found.');
    });
  
    test('CAT-UPDATE-006: Queue the latest category data for synchronization', async () => {
      await insertCustomCategory();
  
      await updateCategory(TEST_USER_ID, TEST_CATEGORY_ID, {
        category_name: 'Updated Figures',
        category_icon: 'star',
      });
  
      const queue = await getCategoryQueue();
  
      expect(queue).toHaveLength(1);
      expect(queue[0].operation).toBe('UPDATE');
      expect(queue[0].status).toBe('pending');
  
      const payload = JSON.parse(queue[0].payload!);
  
      expect(payload).toMatchObject({
        id: TEST_CATEGORY_ID,
        user_id: TEST_USER_ID,
        category_name: 'Updated Figures',
        category_icon: 'star',
        category_color: '#8c54a4',
      });
  
      // Local-only fields must not be included in the remote payload.
      expect(payload).not.toHaveProperty('deleted_at');
      expect(payload).not.toHaveProperty('sync_status');
      expect(payload).not.toHaveProperty('origin');
    });
  });
  