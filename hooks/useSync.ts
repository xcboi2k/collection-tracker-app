
import { useCallback, useEffect, useRef, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';
import type { NetInfoState } from '@react-native-community/netinfo';

import {
  syncUserData,
  type SyncResult,
} from '@/backend/services/syncService';

export type SyncStatus =
  | 'idle'
  | 'syncing'
  | 'success'
  | 'error'
  | 'offline';

interface UseSyncReturn {
  status: SyncStatus;
  isSyncing: boolean;
  lastSyncedAt: string | null;
  error: string | null;
  result: SyncResult | null;
  syncNow: () => Promise<SyncResult | null>;
  retrySync: () => Promise<SyncResult | null>;
}

export default function useSync(
  userId: string | null | undefined
): UseSyncReturn {
  const [status, setStatus] = useState<SyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SyncResult | null>(null);

  const isSyncingRef = useRef(false);
  const isMountedRef = useRef(true);

  const runSync = useCallback(
    async (
      retryFailed = false,
      networkState?: NetInfoState
    ): Promise<SyncResult | null> => {
      if (!userId || isSyncingRef.current) {
        return null;
      }

      isSyncingRef.current = true;

      try {
        const connection = networkState ?? await NetInfo.fetch();

        if (
          connection.isConnected !== true ||
          connection.isInternetReachable === false
        ) {
          if (isMountedRef.current) {
            setStatus('offline');
          }

          return null;
        }

        if (isMountedRef.current) {
          setStatus('syncing');
          setError(null);
        }

        const syncResult = await syncUserData(userId, {
          retryFailed,
        });

        if (isMountedRef.current) {
          setResult(syncResult);

          if (syncResult.success) {
            setStatus('success');
            setLastSyncedAt(new Date().toISOString());
            setError(null);
          } else {
            setStatus('error');
            setError(syncResult.message);
          }
        }

        return syncResult;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'An unexpected synchronization error occurred.';

        if (isMountedRef.current) {
          setStatus('error');
          setError(message);
        }

        return null;
      } finally {
        isSyncingRef.current = false;
      }
    },
    [userId]
  );

  // Automatically synchronize on mount and when connectivity returns.
  useEffect(() => {
    isMountedRef.current = true;

    if (!userId) {
      setStatus('idle');
      setResult(null);
      setError(null);
      setLastSyncedAt(null);

      return () => {
        isMountedRef.current = false;
      };
    }

    const unsubscribe = NetInfo.addEventListener((state) => {
      if (
        state.isConnected === true &&
        state.isInternetReachable !== false
      ) {
        void runSync(false, state);
      } else if (isMountedRef.current) {
        setStatus('offline');
      }
    });

    // Initial synchronization.
    void runSync();

    return () => {
      isMountedRef.current = false;
      unsubscribe();
    };
  }, [userId, runSync]);

  const syncNow = useCallback(
    () => runSync(false),
    [runSync]
  );

  const retrySync = useCallback(
    () => runSync(true),
    [runSync]
  );

  return {
    status,
    isSyncing: status === 'syncing',
    lastSyncedAt,
    error,
    result,
    syncNow,
    retrySync,
  };
}
