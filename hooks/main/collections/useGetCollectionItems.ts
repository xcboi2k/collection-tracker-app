
import { useState } from 'react';
import * as Sentry from '@sentry/react-native';

import { getCollections } from '@/backend/database/repositories/collectionRepository';
import { showToast } from '@/utils/showToast';
import CollectionStore from '@/stores/CollectionStore';
import UserStore from '@/stores/UserStore';

export default function useGetCollectionItems() {
    const setCollectionItems = CollectionStore(
        (state) => state.setCollectionItems
    );

    const user = UserStore((state) => state.user);

    const [loading, setLoading] = useState(false);
    const [data, setData] = useState(null);
    const [chartData, setChartData] = useState(null);

    const getCollectionItems = async () => {
        setLoading(true);

        try {
            if (!user?.id) {
                throw new Error('Authenticated user ID is unavailable.');
            }

            // Fetch collection items from SQLite.
            const collectionItems = await getCollections(user.id);

            console.log(
                'get collection items response:',
                collectionItems
            );

            setData(collectionItems);
            setCollectionItems(collectionItems);

            // Prepare chart data.
            const categoryData = [];

            collectionItems.forEach((item) => {
                const category = item.category_name;
                const amount = Number(item.collectionitem_amount) || 0;
                const icon = item.collectionitem_icon;
                const color = item.collectionitem_color;

                const existingCategory = categoryData.find(
                    (c) => c.category === category
                );

                if (existingCategory) {
                    existingCategory.amount += amount;
                } else {
                    categoryData.push({
                        category,
                        amount,
                        icon,
                        color,
                    });
                }
            });

            setChartData(categoryData);

        } catch (error) {
            console.error('Get collection items error:', error);

            setData([]);
            setChartData([]);
            setCollectionItems([]);

            await new Promise((resolve) => setTimeout(resolve, 100));

            showToast(
                'error',
                'Error',
                'Failed to fetch collection items'
            );

            Sentry.captureException(error, {
                extra: {
                    userEmail: user?.email,
                    action: 'get_collection_items',
                },
            });

        } finally {
            setLoading(false);
        }
    };

    return {
        data,
        chartData,
        loading,
        getCollectionItems,
    };
}
