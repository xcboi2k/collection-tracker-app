
import * as Sentry from '@sentry/react-native';

import { deleteWishlistItem as deleteWishlistItemLocal } from '@/backend/database/repositories/wishlistRepository';
import { showToast } from '@/utils/showToast';
import UserStore from '@/stores/UserStore';
import LoaderStore from '@/stores/LoaderStore';

export default function useDeleteWishlistItem() {
    const user = UserStore((state) => state.user);
    const stopLoading = LoaderStore((state) => state.stopLoading);

    const deleteWishlistItem = async (id, goToNextScreen) => {
        try {
            if (!user?.id) {
                throw new Error('Authenticated user ID is unavailable.');
            }

            await deleteWishlistItemLocal(user.id, id);

            showToast(
                'success',
                'Success',
                'Successfully deleted wishlist item'
            );

            goToNextScreen();
        } catch (error) {
            console.error('Delete wishlist item error:', error);

            await new Promise((resolve) => setTimeout(resolve, 100));

            showToast(
                'error',
                'Error',
                'Failed to delete wishlist item'
            );

            Sentry.captureException(error, {
                extra: {
                    userEmail: user?.email,
                    wishlistItemId: id,
                    action: 'delete_wishlist_item',
                },
            });
        } finally {
            stopLoading();
        }
    };

    return { deleteWishlistItem };
}
