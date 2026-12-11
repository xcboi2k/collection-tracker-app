
import * as Crypto from 'expo-crypto';
import { dbPromise } from '..';

export type SyncOperation = 'INSERT' | 'UPDATE' | 'DELETE';

export type SyncTable =
    | 'categories'
    | 'collection_items'
    | 'wishlist_items';

interface PendingMutation {
    id: string;
    operation: SyncOperation;
    payload: string | null;
}

function resolveOperation(
    previous: SyncOperation,
    next: SyncOperation
): SyncOperation {
    // A deleted record stays deleted unless it is explicitly recreated.
    if (previous === 'DELETE') {
        return next === 'INSERT' ? 'INSERT' : 'DELETE';
    }

    // An unsynced insert followed by an update remains an insert.
    if (previous === 'INSERT') {
        return next === 'DELETE' ? 'DELETE' : 'INSERT';
    }

    // An update followed by a delete becomes a delete.
    if (previous === 'UPDATE') {
        return next === 'DELETE' ? 'DELETE' : 'UPDATE';
    }

    return next;
}

export async function queueLocalMutation(
    userId: string,
    tableName: SyncTable,
    recordId: string,
    operation: SyncOperation,
    payload: Record<string, unknown>
) {
    const db = await dbPromise;
    const now = new Date().toISOString();

    const serializedPayload = JSON.stringify(payload);

    // Find existing pending operations for this record.
    const pendingMutations = await db.getAllAsync<PendingMutation>(
        `SELECT id, operation, payload
         FROM sync_queue
         WHERE user_id = ?
           AND table_name = ?
           AND record_id = ?
           AND status = 'pending'
         ORDER BY created_at ASC`,
        [userId, tableName, recordId]
    );

    if (pendingMutations.length === 0) {
        await db.runAsync(
            `INSERT INTO sync_queue (
                id,
                user_id,
                table_name,
                record_id,
                operation,
                payload,
                status,
                retry_count,
                created_at,
                updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?)`,
            [
                Crypto.randomUUID(),
                userId,
                tableName,
                recordId,
                operation,
                serializedPayload,
                now,
                now,
            ]
        );

        return;
    }

    // Combine existing pending operations with the latest operation.
    let resolvedOperation = pendingMutations[0].operation;

    for (let i = 1; i < pendingMutations.length; i++) {
        resolvedOperation = resolveOperation(
            resolvedOperation,
            pendingMutations[i].operation
        );
    }

    resolvedOperation = resolveOperation(
        resolvedOperation,
        operation
    );

    const primaryQueueId = pendingMutations[0].id;

    // Keep the earliest queue entry and update it.
    await db.runAsync(
        `UPDATE sync_queue
         SET operation = ?,
             payload = ?,
             status = 'pending',
             last_error = NULL,
             updated_at = ?
         WHERE id = ?`,
        [
            resolvedOperation,
            serializedPayload,
            now,
            primaryQueueId,
        ]
    );

    // Remove duplicate pending entries.
    if (pendingMutations.length > 1) {
        const duplicateIds = pendingMutations
            .slice(1)
            .map((item) => item.id);

        const placeholders = duplicateIds.map(() => '?').join(', ');

        await db.runAsync(
            `DELETE FROM sync_queue
             WHERE id IN (${placeholders})
               AND status = 'pending'`,
            duplicateIds
        );
    }
}
