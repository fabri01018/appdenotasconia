/**
 * Portfolio Excerpt — Battery-Aware Offline-First Auto-Sync Hook (React Native)
 *
 * Periodically pushes pending local SQLite changes to Supabase while:
 *   1. Running a fast local dirty-check before touching the network
 *   2. Preventing overlapping sync runs
 *   3. Pausing timers when `AppState` moves to background and resuming on foreground
 *   4. Invalidating TanStack Query caches after successful sync
 *
 * Note: External sync/database helpers are represented as injected dependencies
 * so this excerpt remains self-contained without exposing internal sync code.
 */

import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';

const AUTO_SYNC_INTERVAL_MS = 4 * 60 * 1000; // 4 minutes

export interface AutoSyncState {
  isSyncing: boolean;
  lastSyncTime: Date | null;
  lastSyncResult: 'success' | 'failure' | 'skipped' | null;
  pendingCount: number;
}

export interface SyncAdapter {
  isConfigured: () => boolean;
  hasPendingChanges: () => Promise<boolean>;
  getPendingCounts: () => Promise<{ total: number }>;
  pushAllLocalChanges: () => Promise<{ success: boolean; synced?: number; error?: string }>;
}

export function useAutoSync(adapter: SyncAdapter, isEnabled: boolean) {
  const queryClient = useQueryClient();
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);
  const isSyncingRef = useRef(false);

  const configured = adapter.isConfigured();
  const active = configured && isEnabled;

  const [state, setState] = useState<AutoSyncState>({
    isSyncing: false,
    lastSyncTime: null,
    lastSyncResult: null,
    pendingCount: 0,
  });

  const invalidateWorkspaceQueries = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['projects'] });
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
    queryClient.invalidateQueries({ queryKey: ['tags'] });
    queryClient.invalidateQueries({ queryKey: ['sections'] });
  }, [queryClient]);

  const performSync = useCallback(async () => {
    if (!active || isSyncingRef.current) return;

    try {
      // Dirty check: skip network calls when local SQLite has no pending rows
      const hasChanges = await adapter.hasPendingChanges();
      if (!hasChanges) {
        setState((prev) => ({
          ...prev,
          lastSyncTime: new Date(),
          lastSyncResult: 'skipped',
          pendingCount: 0,
        }));
        return;
      }

      const counts = await adapter.getPendingCounts();
      isSyncingRef.current = true;
      setState((prev) => ({ ...prev, isSyncing: true, pendingCount: counts.total }));

      const result = await adapter.pushAllLocalChanges();

      if (result.success) {
        invalidateWorkspaceQueries();
        setState({
          isSyncing: false,
          lastSyncTime: new Date(),
          lastSyncResult: 'success',
          pendingCount: 0,
        });
      } else {
        setState((prev) => ({
          ...prev,
          isSyncing: false,
          lastSyncTime: new Date(),
          lastSyncResult: 'failure',
        }));
      }
    } catch {
      setState((prev) => ({
        ...prev,
        isSyncing: false,
        lastSyncTime: new Date(),
        lastSyncResult: 'failure',
      }));
    } finally {
      isSyncingRef.current = false;
    }
  }, [active, adapter, invalidateWorkspaceQueries]);

  const startTimer = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      performSync();
    }, AUTO_SYNC_INTERVAL_MS);
  }, [performSync]);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // Pause background polling to preserve battery; resume when foregrounded
  useEffect(() => {
    if (!configured) return;

    const subscription = AppState.addEventListener('change', (nextAppState) => {
      const wasBackground = /inactive|background/.test(appStateRef.current);
      const isNowBackground = /inactive|background/.test(nextAppState);

      if (wasBackground && nextAppState === 'active' && active) {
        startTimer();
      } else if (appStateRef.current === 'active' && isNowBackground) {
        stopTimer();
      }

      appStateRef.current = nextAppState;
    });

    return () => subscription.remove();
  }, [configured, active, startTimer, stopTimer]);

  useEffect(() => {
    if (active) startTimer();
    else stopTimer();
    return () => stopTimer();
  }, [active, startTimer, stopTimer]);

  const syncNow = useCallback(() => {
    if (!configured) return;
    performSync();
  }, [configured, performSync]);

  return {
    isEnabled: active,
    ...state,
    syncNow,
  };
}
