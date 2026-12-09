
import { useState } from 'react';
import * as Sentry from '@sentry/react-native';

import { getCategories } from '@/backend/database/repositories/categoryRepository';
import UserStore from '@/stores/UserStore';
import CategoryStore from '@/stores/CategoryStore';
import { showToast } from '@/utils/showToast';

const useGetCategories = () => {
    const setCategories = CategoryStore((state) => state.setCategories);
    const user = UserStore((state) => state.user);

    const [loading, setLoading] = useState(false);
    const [data, setData] = useState(null);

    const getCategoriesList = async () => {
        setLoading(true);

        try {
            if (!user?.id) {
                throw new Error('Authenticated user ID is unavailable.');
            }

            const categories = await getCategories(user.id);

            setData(categories);
            setCategories(categories);
        } catch (error) {
            console.error('Get categories error:', error);

            setData([]);
            setCategories([]);

            await new Promise((resolve) => setTimeout(resolve, 100));

            showToast(
                'error',
                'Error',
                'Failed to fetch categories'
            );

            Sentry.captureException(error, {
                extra: {
                    userEmail: user?.email,
                    action: 'get_categories',
                },
            });
        } finally {
            setLoading(false);
        }
    };

    return {
        data,
        loading,
        getCategories: getCategoriesList,
    };
};

export default useGetCategories;
