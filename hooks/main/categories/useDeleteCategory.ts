
import * as Sentry from '@sentry/react-native';

import { deleteCategory } from '@/backend/database/repositories/categoryRepository';
import { showToast } from '@/utils/showToast';
import UserStore from '@/stores/UserStore';
import LoaderStore from '@/stores/LoaderStore';

export default function useDeleteCategory() {
    const user = UserStore((state) => state.user);
    const stopLoading = LoaderStore((state) => state.stopLoading);

    const deleteCategoryItem = async (id, goToNextScreen) => {
        try {
            if (!user?.id) {
                throw new Error('Authenticated user ID is unavailable.');
            }

            await deleteCategory(user.id, id);

            showToast(
                'success',
                'Success',
                'Successfully deleted a category'
            );

            goToNextScreen();
        } catch (error) {
            console.error('Delete category error:', error);

            await new Promise((resolve) => setTimeout(resolve, 100));

            showToast(
                'error',
                'Error',
                'Failed to delete category'
            );

            Sentry.captureException(error, {
                extra: {
                    userEmail: user?.email,
                    categoryId: id,
                    action: 'delete_category',
                },
            });
        } finally {
            stopLoading();
        }
    };

    return { deleteCategory: deleteCategoryItem };
}
