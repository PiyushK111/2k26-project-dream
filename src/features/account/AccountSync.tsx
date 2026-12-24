import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useDb } from '@/db/DbContext';
import { useDataVersion } from '@/db/useDbQuery';
import { getSupabase } from '@/lib/supabase/client';

import { loadAccountState, syncNow, useAccount } from './store';

const QUIET_MS = 5000;

/** Keeps the session and the backup up to date in the background. Shows nothing. */
export function AccountSync() {
  const db = useDb();
  const version = useDataVersion((state) => state.version);
  const backupOn = useAccount((state) => state.backupOn);

  useEffect(() => {
    const client = getSupabase();
    if (!client) return;
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      useAccount.setState({ userId: session?.user.id ?? null, email: session?.user.email ?? null });
      // The client must not be used inside this callback, so the rest runs just after it.
      setTimeout(() => {
        loadAccountState(db)
          .then(() => syncNow(db))
          .catch(() => undefined);
      }, 0);
    });
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void client.auth.startAutoRefresh();
        void syncNow(db);
      } else void client.auth.stopAutoRefresh();
    });
    return () => {
      data.subscription.unsubscribe();
      appState.remove();
    };
  }, [db]);

  // After a change, wait for a quiet moment and send it.
  useEffect(() => {
    if (!backupOn) return;
    const timer = setTimeout(() => void syncNow(db), QUIET_MS);
    return () => clearTimeout(timer);
  }, [db, version, backupOn]);

  return null;
}
