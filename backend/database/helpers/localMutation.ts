
import * as Crypto from 'expo-crypto';
import { dbPromise } from '..';

export type SyncOperation = 'INSERT' | 'UPDATE' | 'DELETE';

export type SyncTable =
    | 'categories'
    | 'collection_items'
    | 'wishlist_items';

interface ExistingMutation {
    id: string;
    operation: SyncOperation;
}

type ResolvedOperation = SyncOperation | null;

/**
 * Resolve consecutive mutations.
 *
 * null means the record does not need to be synchronized.
 */
function resolveOperation(
    previous: SyncOperation,
    next: SyncOperation
): ResolvedOperation {
    // An unsynced INSERT followed by DELETE cancels out.
    if (previous === 'INSERT' && next === 'DELETE') {
        return null;
    }

    // A deleted record explicitly recreated with the same ID.
    if (previous === 'DELETE' && next === 'INSERT') {
        return 'INSERT';
    }

    // A deleted record remains deleted after an UPDATE.
    if (previous === 'DELETE') {
        return 'DELETE';
    }

    // An unsynced INSERT followed by UPDATE remains INSERT.
    if (previous === 'INSERT') {
        return 'INSERT';
    }

    // UPDATE followed by DELETE becomes DELETE.
    if (next === 'DELETE') {
        return 'DELETE';
    }

    // A new INSERT after an UPDATE becomes INSERT/upsert.
    if (next === 'INSERT') {
        return 'INSERT';
    }

    // UPDATE followed by UPDATE remains UPDATE.
    return 'UPDATE';
}

export async function queueLocalMutation(
    userId: string,
    tableName: SyncTable,
    recordId: string,
    operation: SyncOperation,
    payload: Record<string, unknown>
): Promise<void> {
    const db = await dbPromise;
    const now = new Date().toISOString();

    // Validate that the payload belongs to this mutation.
    if (
        payload.id !== recordId ||
        payload.user_id !== userId
    ) {
        throw new Error(
            'Sync payload ID or user ID does not match the mutation.'
        );
    }

    const serializedPayload = JSON.stringify(payload);

    /*
     * Only pending/error operations can be coalesced.
     *
     * Processing operations must remain untouched because
     * they may already be uploading to Supabase.
     */
    const existingMutations =
        await db.getAllAsync<ExistingMutation>(
            `SELECT id, operation
             FROM sync_queue
             WHERE user_id = ?
               AND table_name = ?
               AND record_id = ?
               AND status IN ('pending', 'error')
             ORDER BY created_at ASC, rowid ASC`,
            [userId, tableName, recordId]
        );

    // No existing operations to combine.
    if (existingMutations.length === 0) {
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

    // Resolve all previous operations with the latest mutation.
    let resolvedOperation: ResolvedOperation =
        existingMutations[0].operation;

    for (let i = 1; i < existingMutations.length; i++) {
        if (resolvedOperation === null) break;

        resolvedOperation = resolveOperation(
            resolvedOperation,
            existingMutations[i].operation
        );
    }

    if (resolvedOperation !== null) {
        resolvedOperation = resolveOperation(
            resolvedOperation,
            operation
        );
    }

    const primaryQueueId = existingMutations[0].id;

    if (resolvedOperation === null) {
        // INSERT + DELETE: nothing needs to reach Supabase.
        await db.runAsync(
            `DELETE FROM sync_queue
             WHERE user_id = ?
               AND table_name = ?
               AND record_id = ?
               AND status IN ('pending', 'error')`,
            [userId, tableName, recordId]
        );

        // The local tombstone represents an already-synced absence.
        await db.runAsync(
            `UPDATE ${tableName}
             SET sync_status = 'synced'
             WHERE id = ?
               AND user_id = ?
               AND deleted_at IS NOT NULL`,
            [recordId, userId]
        );

        return;
    }

    // Keep the earliest queue entry and replace its operation/payload.
    await db.runAsync(
        `UPDATE sync_queue
         SET operation = ?,
             payload = ?,
             status = 'pending',
             retry_count = 0,
             last_error = NULL,
             updated_at = ?
         WHERE id = ?
           AND user_id = ?`,
        [
            resolvedOperation,
            serializedPayload,
            now,
            primaryQueueId,
            userId,
        ]
    );

    // Remove duplicate pending/error entries.
    if (existingMutations.length > 1) {
        const duplicateIds = existingMutations
            .slice(1)
            .map((item) => item.id);

        const placeholders = duplicateIds
            .map(() => '?')
            .join(', ');

        await db.runAsync(
            `DELETE FROM sync_queue
             WHERE id IN (${placeholders})
               AND user_id = ?
               AND status IN ('pending', 'error')`,
            [...duplicateIds, userId]
        );
    }
}
