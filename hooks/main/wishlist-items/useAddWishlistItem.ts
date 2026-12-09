
import * as Sentry from '@sentry/react-native';

import { createWishlistItem } from '@/backend/database/repositories/wishlistRepository';
import { showToast } from '@/utils/showToast';
import UserStore from '@/stores/UserStore';
import LoaderStore from '@/stores/LoaderStore';

export default function useAddWishlistItem() {
    const user = UserStore((state) => state.user);
    const stopLoading = LoaderStore((state) => state.stopLoading);

    const addWishlistItem = async (values, resetForm, goToNextScreen) => {
        try {
            if (!user?.id) {
                throw new Error('Authenticated user ID is unavailable.');
            }

            await createWishlistItem(user.id, {
                wishlist_name: values.wishlistName,
                wishlist_amount: values.wishlistAmount,
            });

            resetForm();

            showToast(
                'success',
                'Success',
                'Successfully added an item in the wishlist'
            );

            goToNextScreen();
        } catch (error) {
            console.error('Add wishlist item error:', error);

            await new Promise((resolve) => setTimeout(resolve, 100));

            showToast(
                'error',
                'Error',
                'Failed to add wishlist item'
            );

            Sentry.captureException(error, {
                extra: {
                    userEmail: user?.email,
                    action: 'add_wishlist_item',
                },
            });
        } finally {
            stopLoading();
        }
    };

    return { addWishlistItem };
}
