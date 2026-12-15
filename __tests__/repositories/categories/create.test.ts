
jest.mock('../../../backend/database/index', () =>
    require('../../database/setup/testDatabase').databaseModule
  );
  
  jest.mock('expo-crypto', () => ({
    randomUUID: jest.fn(
      () => '550e8400-e29b-41d4-a716-446655440000'
    ),
  }));
  
  import { createCategory } from '../../../backend/database/repositories/categoryRepository';
  
  import {
    setupCategoryTestDatabase,
    TEST_USER_ID,
    getCategoryQueue,
  } from './categoryFixtures';
  
  import { testDb } from '../../database/setup/testDatabase';
  
  describe('Category Repository - CREATE', () => {
    beforeEach(async () => {
      await setupCategoryTestDatabase();
    });
  
    test('CAT-CREATE-001: Create a custom category successfully', async () => {
      const categoryId = await createCategory(TEST_USER_ID, {
        category_name: 'Figures',
        category_icon: 'box',
        category_color: '#8c54a4',
      });
  
      const category = await testDb.getFirstAsync<{
        id: string;
        category_name: string;
        origin: string;
        sync_status: string;
      }>(
        `SELECT id, category_name, origin, sync_status
         FROM categories
         WHERE id = ?`,
        [categoryId]
      );
  
      expect(category).not.toBeNull();
      expect(category?.category_name).toBe('Figures');
      expect(category?.origin).toBe('custom');
      expect(category?.sync_status).toBe('pending');
    });
  
    test('CAT-CREATE-002: Generate a valid UUID for the category', async () => {
      const categoryId = await createCategory(TEST_USER_ID, {
        category_name: 'Comics',
        category_icon: 'book',
        category_color: '#96C3B3',
      });
  
      expect(categoryId).toBe(
        '550e8400-e29b-41d4-a716-446655440000'
      );
    });
  
    test('CAT-CREATE-003: Use null as the default source_pre_made_id', async () => {
      const categoryId = await createCategory(TEST_USER_ID, {
        category_name: 'Toys',
        category_icon: 'toy',
        category_color: '#E6B7D2',
      });
  
      const category = await testDb.getFirstAsync<{
        source_pre_made_id: string | null;
      }>(
        `SELECT source_pre_made_id
         FROM categories
         WHERE id = ?`,
        [categoryId]
      );
  
      expect(category?.source_pre_made_id).toBeNull();
    });
  
    test('CAT-CREATE-004: Add an INSERT operation to the sync queue', async () => {
      await createCategory(TEST_USER_ID, {
        category_name: 'Models',
        category_icon: 'box',
        category_color: '#F7D1D1',
      });
  
      const queue = await getCategoryQueue();
  
      expect(queue).toHaveLength(1);
      expect(queue[0].operation).toBe('INSERT');
      expect(queue[0].status).toBe('pending');
    });
  
    test('CAT-CREATE-005: Store the category data in the sync queue payload', async () => {
      await createCategory(TEST_USER_ID, {
        category_name: 'Posters',
        category_icon: 'image',
        category_color: '#B2D2B2',
      });
  
      const queue = await getCategoryQueue();
      const payload = JSON.parse(queue[0].payload!);
  
      expect(payload).toMatchObject({
        user_id: TEST_USER_ID,
        category_name: 'Posters',
        category_icon: 'image',
        category_color: '#B2D2B2',
        source_pre_made_id: null,
      });
  
      expect(payload.id).toBeTruthy();
      expect(payload.created_at).toBeTruthy();
      expect(payload.updated_at).toBeTruthy();
    });
  });
  