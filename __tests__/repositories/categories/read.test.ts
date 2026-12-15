
jest.mock('../../../backend/database/index', () =>
    require('../../database/setup/testDatabase').databaseModule
  );
  
  import {
    getCategories,
    getCategoryById,
  } from '../../../backend/database/repositories/categoryRepository';
  
  import {
    setupCategoryTestDatabase,
    insertCustomCategory,
    insertPredefinedCategory,
    TEST_USER_ID,
    OTHER_USER_ID,
    TEST_CATEGORY_ID,
    PREDEFINED_CATEGORY_ID,
  } from './categoryFixtures';
  
  describe('Category Repository - READ', () => {
    beforeEach(async () => {
      await setupCategoryTestDatabase();
    });
  
    test('CAT-READ-001: Get predefined and user-owned categories', async () => {
      await insertCustomCategory();
      await insertPredefinedCategory();
  
      const categories = await getCategories(TEST_USER_ID);
  
      expect(categories).toHaveLength(2);
      expect(categories.map(category => category.id)).toContain(
        TEST_CATEGORY_ID
      );
      expect(categories.map(category => category.id)).toContain(
        PREDEFINED_CATEGORY_ID
      );
    });
  
    test('CAT-READ-002: Exclude categories belonging to another user', async () => {
      await insertCustomCategory();
  
      await insertCustomCategory({
        id: 'other-category',
        user_id: OTHER_USER_ID,
        category_name: 'Other User Category',
      });
  
      const categories = await getCategories(TEST_USER_ID);
  
      expect(
        categories.some(category => category.id === 'other-category')
      ).toBe(false);
    });
  
    test('CAT-READ-003: Get a category by its ID', async () => {
      await insertCustomCategory();
  
      const category = await getCategoryById(
        TEST_USER_ID,
        TEST_CATEGORY_ID
      );
  
      expect(category).not.toBeNull();
      expect(category?.id).toBe(TEST_CATEGORY_ID);
      expect(category?.category_name).toBe('Figures');
    });
  
    test('CAT-READ-004: Return null when requesting a deleted category', async () => {
      await insertCustomCategory({
        deleted_at: '2026-12-15T02:00:00.000Z',
      });
  
      const category = await getCategoryById(
        TEST_USER_ID,
        TEST_CATEGORY_ID
      );
  
      expect(category).toBeNull();
    });
  
    test('CAT-READ-005: Return categories in alphabetical order', async () => {
        // Insert the default category: Figures
        await insertCustomCategory();
      
        // Insert additional categories
        await insertCustomCategory({
          id: 'category-z',
          category_name: 'Z Figures',
        });
      
        await insertCustomCategory({
          id: 'category-a',
          category_name: 'action Figures',
        });
      
        await insertCustomCategory({
          id: 'category-m',
          category_name: 'Models',
        });
      
        // Retrieve categories
        const categories = await getCategories(TEST_USER_ID);
      
        const names = categories.map(category => category.category_name);
      
        // Verify alphabetical order
        expect(names).toEqual([
          'action Figures',
          'Figures',
          'Models',
          'Z Figures',
        ]);
      });
  });
  