
import * as Sentry from '@sentry/react-native';

import {
    updateWishlistItem as updateWishlistItemLocal,
} from '@/backend/database/repositories/wishlistRepository';

import { showToast } from '@/utils/showToast';
import UserStore from '@/stores/UserStore';
import LoaderStore from '@/stores/LoaderStore';

export default function useUpdateWishlistItem() {
    const user = UserStore((state) => state.user);
    const stopLoading = LoaderStore((state) => state.stopLoading);

    const updateWishlistItem = async (
        id,
        values,
        resetForm,
        goToNextScreen
    ) => {
        try {
            if (!user?.id) {
                throw new Error('Authenticated user ID is unavailable.');
            }

            await updateWishlistItemLocal(user.id, id, {
                wishlist_name: values.wishlistName,
                wishlist_amount: values.wishlistAmount,
            });

            resetForm();

            showToast(
                'success',
                'Success',
                'Successfully updated wishlist item'
            );

            goToNextScreen();
        } catch (error) {
            console.error('Update wishlist item error:', error);

            await new Promise((resolve) => setTimeout(resolve, 100));

            showToast(
                'error',
                'Error',
                'Failed to update wishlist item'
            );

            Sentry.captureException(error, {
                extra: {
                    userEmail: user?.email,
                    wishlistItemId: id,
                    action: 'update_wishlist_item',
                },
            });
        } finally {
            stopLoading();
        }
    };

    const markWishlistItemAcquired = async (id, goToNextScreen) => {
        try {
            if (!user?.id) {
                throw new Error('Authenticated user ID is unavailable.');
            }

            await updateWishlistItemLocal(user.id, id, {
                status: 'acquired',
                acquired_at: new Date().toISOString(),
            });

            showToast(
                'success',
                'Success',
                'Successfully marked wishlist item to acquired'
            );

            goToNextScreen();
        } catch (error) {
            console.error('Mark wishlist item acquired error:', error);

            await new Promise((resolve) => setTimeout(resolve, 100));

            showToast(
                'error',
                'Error',
                'Failed to mark wishlist item to acquired'
            );

            Sentry.captureException(error, {
                extra: {
                    userEmail: user?.email,
                    wishlistItemId: id,
                    action: 'mark_wishlist_item_acquired',
                },
            });
        } finally {
            stopLoading();
        }
    };

    return {
        updateWishlistItem,
        markWishlistItemAcquired,
    };
}
