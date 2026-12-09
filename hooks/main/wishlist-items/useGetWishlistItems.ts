
import { useState } from 'react';
import * as Sentry from '@sentry/react-native';

import { getWishlistItems } from '@/backend/database/repositories/wishlistRepository';
import { showToast } from '@/utils/showToast';

import WishlistStore from '@/stores/WishlistStore';
import UserStore from '@/stores/UserStore';

const useGetWishlistItems = () => {
    const setWishlistItems = WishlistStore(
        (state) => state.setWishlistItems
    );

    const user = UserStore((state) => state.user);

    const [loading, setLoading] = useState(false);
    const [data, setData] = useState(null);

    const getWishlistItemsList = async () => {
        setLoading(true);

        try {
            if (!user?.id) {
                throw new Error('Authenticated user ID is unavailable.');
            }

            const wishlistItems = await getWishlistItems(user.id);

            setData(wishlistItems);
            setWishlistItems(wishlistItems);
        } catch (error) {
            console.error('Get wishlist items error:', error);

            setData([]);
            setWishlistItems([]);

            await new Promise((resolve) => setTimeout(resolve, 100));

            showToast(
                'error',
                'Error',
                'Failed to fetch wishlist items'
            );

            Sentry.captureException(error, {
                extra: {
                    userEmail: user?.email,
                    action: 'get_wishlist_items',
                },
            });
        } finally {
            setLoading(false);
        }
    };

    return {
        data,
        loading,
        getWishlistItems: getWishlistItemsList,
    };
};

export default useGetWishlistItems;
