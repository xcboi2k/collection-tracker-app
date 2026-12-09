import * as Sentry from '@sentry/react-native';

import { createCategory } from '@/backend/database/repositories/categoryRepository';
import { showToast } from '@/utils/showToast';
import UserStore from '@/stores/UserStore';
import LoaderStore from '@/stores/LoaderStore';

export default function useAddCategory() {
    const user = UserStore((state) => state.user);
    const stopLoading = LoaderStore((state) => state.stopLoading);

    const addCategory = async (values, resetForm, goToNextScreen) => {
        try {
            if (!user?.id) {
                throw new Error('Authenticated user ID is unavailable.');
            }

            await createCategory(user.id, {
                category_name: values.categoryName,
                category_icon: values.categoryIcon,
                category_color: values.categoryColor,
            });

            resetForm();

            showToast(
                'success',
                'Success',
                'Successfully added a category'
            );

            goToNextScreen();
        } catch (error) {
            console.error('Add category error:', error);

            await new Promise((resolve) => setTimeout(resolve, 100));

            showToast(
                'error',
                'Error',
                'Failed to add category'
            );

            Sentry.captureException(error, {
                extra: {
                    userEmail: user?.email,
                    action: 'add_category',
                },
            });
        } finally {
            stopLoading();
        }
    };

    return { addCategory };
}