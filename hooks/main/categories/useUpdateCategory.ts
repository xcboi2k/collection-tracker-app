
import * as Sentry from '@sentry/react-native';

import { updateCategory } from '@/backend/database/repositories/categoryRepository';
import { showToast } from '@/utils/showToast';
import UserStore from '@/stores/UserStore';
import LoaderStore from '@/stores/LoaderStore';

export default function useUpdateCategory() {
    const user = UserStore((state) => state.user);
    const stopLoading = LoaderStore((state) => state.stopLoading);

    const updateCategoryItem = async (id, values, resetForm, goToNextScreen) => {
        try {
            if (!user?.id) {
                throw new Error('Authenticated user ID is unavailable.');
            }

            await updateCategory(user.id, id, {
                category_name: values.categoryName,
                category_icon: values.categoryIcon,
                category_color: values.categoryColor,
            });

            resetForm();

            showToast(
                'success',
                'Success',
                'Successfully updated category'
            );

            goToNextScreen();
        } catch (error) {
            console.error('Update category error:', error);

            await new Promise((resolve) => setTimeout(resolve, 100));

            showToast(
                'error',
                'Error',
                'Failed to update category'
            );

            Sentry.captureException(error, {
                extra: {
                    userEmail: user?.email,
                    categoryId: id,
                    action: 'update_category',
                },
            });
        } finally {
            stopLoading();
        }
    };

    return { updateCategory: updateCategoryItem };
}
