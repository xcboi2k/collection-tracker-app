
import * as Sentry from '@sentry/react-native';

import { createCollection } from '@/backend/database/repositories/collectionRepository';
import { showToast } from '@/utils/showToast';
import UserStore from '@/stores/UserStore';
import LoaderStore from '@/stores/LoaderStore';

export default function useAddCollectionItem() {
    const user = UserStore((state) => state.user);
    const stopLoading = LoaderStore((state) => state.stopLoading);

    const addCollectionItem = async (
        values,
        resetForm,
        goToNextScreen
    ) => {
        try {
            if (!user?.id) {
                throw new Error('Authenticated user ID is unavailable.');
            }

            // Save directly to SQLite.
            // No internet connection is required.
            await createCollection(user.id, {
                collectionitem_name: values.collectionItemName,
                collectionitem_amount: values.collectionItemAmount,
                collectionitem_icon: values.collectionItemIcon,
                collectionitem_color: values.collectionItemColor,
                comments: values.comments,
                category_id: values.categoryID,
                category_name: values.categoryName,
            });

            resetForm();

            showToast(
                'success',
                'Success',
                'Successfully added an item in the collection'
            );

            goToNextScreen();

        } catch (error) {
            console.error('Add collection item error:', error);

            showToast(
                'error',
                'Error',
                'Failed to add collection item'
            );

            Sentry.captureException(error, {
                extra: {
                    userEmail: user?.email,
                    action: 'add_collection_item',
                },
            });

        } finally {
            stopLoading();
        }
    };

    return { addCollectionItem };
}
