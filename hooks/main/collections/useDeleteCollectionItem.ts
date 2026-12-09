
import * as Sentry from '@sentry/react-native';

import { deleteCollection } from '@/backend/database/repositories/collectionRepository';
import { showToast } from '@/utils/showToast';
import UserStore from '@/stores/UserStore';
import LoaderStore from '@/stores/LoaderStore';

export default function useDeleteCollectionItem() {
    const user = UserStore((state) => state.user);
    const stopLoading = LoaderStore((state) => state.stopLoading);

    const deleteCollectionItem = async (id, goToNextScreen) => {
        try {
            if (!user?.id) {
                throw new Error('Authenticated user ID is unavailable.');
            }

            // Soft-delete locally and queue the deletion for synchronization.
            await deleteCollection(user.id, id);

            showToast(
                'success',
                'Success',
                'Successfully deleted an item in the collection'
            );

            goToNextScreen();

        } catch (error) {
            console.error('Delete collection item error:', error);

            showToast(
                'error',
                'Error',
                'Failed to delete collection item'
            );

            Sentry.captureException(error, {
                extra: {
                    userEmail: user?.email,
                    itemId: id,
                    action: 'delete_collection_item',
                },
            });

        } finally {
            stopLoading();
        }
    };

    return { deleteCollectionItem };
}
