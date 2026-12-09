
import * as Sentry from '@sentry/react-native';

import { updateCollection } from '@/backend/database/repositories/collectionRepository';
import { showToast } from '@/utils/showToast';
import UserStore from '@/stores/UserStore';
import LoaderStore from '@/stores/LoaderStore';

export default function useUpdateCollectionItem() {
    const user = UserStore((state) => state.user);
    const stopLoading = LoaderStore((state) => state.stopLoading);

    const updateCollectionItem = async (
        id,
        values,
        resetForm,
        goToNextScreen
    ) => {
        try {
            if (!user?.id) {
                throw new Error('Authenticated user ID is unavailable.');
            }

            // Update locally and add the operation to sync_queue.
            await updateCollection(user.id, id, {
                collectionitem_name: values.collectionItemName,
                collectionitem_amount: values.collectionItemAmount,
                collectionitem_icon: values.collectionItemIcon,
                collectionitem_color: values.collectionItemColor,
                category_id: values.category_id,
                category_name: values.category_name,
                comments: values.comments,
            });

            showToast(
                'success',
                'Success',
                'Successfully updated an item in the collection'
            );

            goToNextScreen();

        } catch (error) {
            console.error('Update collection item error:', error);

            showToast(
                'error',
                'Error',
                'Failed to update collection item'
            );

            Sentry.captureException(error, {
                extra: {
                    userEmail: user?.email,
                    itemId: id,
                    action: 'update_collection_item',
                },
            });

        } finally {
            stopLoading();
        }
    };

    return { updateCollectionItem };
}
