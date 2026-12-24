import { create } from 'zustand';

import { getSyncState, resetSync, setSyncState, syncAll, type Remote } from '@/db/sync';
import { nowIso, type Db } from '@/db/types';
import { bumpData } from '@/db/useDbQuery';
import { getCulturePacks, getFaithPractice, getProfile } from '@/features/profile/repo';
import { useProfile } from '@/features/profile/store';
import { getSupabase } from '@/lib/supabase/client';

import { supabaseRemote } from './remote';

export const CONSENT_VERSION = 1;

interface AccountState {
  userId: string | null;
  email: string | null;
  /** The person said yes to backing up, on this phone. */
  backupOn: boolean;
  status: 'idle' | 'syncing' | 'failed';
  lastSyncedAt: string | null;
}

export const useAccount = create<AccountState>(() => ({ userId: null, email: null, backupOn: false, status: 'idle', lastSyncedAt: null }));

/** This phone's data belongs to another account, so the two must not be mixed. */
export class OtherAccountError extends Error {}

let running: Promise<void> | null = null;

/** Reads the profile again, for example after a backup was restored. */
export async function refreshProfile(db: Db): Promise<void> {
  useProfile.setState({ ...(await getProfile(db)), faithPractice: await getFaithPractice(db), culturePacks: await getCulturePacks(db) });
}

export async function loadAccountState(db: Db): Promise<void> {
  const owner = await getSyncState(db, 'account');
  const { userId } = useAccount.getState();
  useAccount.setState({
    backupOn: owner !== null && owner === userId && (await getSyncState(db, 'consent')) === String(CONSENT_VERSION),
    lastSyncedAt: await getSyncState(db, 'last_synced_at'),
  });
}

/** Runs one sync at a time. Never throws: a phone without signal is normal. */
export function syncNow(db: Db, remote?: Remote): Promise<void> {
  const { backupOn, userId } = useAccount.getState();
  const client = getSupabase();
  const target = remote ?? (client ? supabaseRemote(client) : null);
  if (!backupOn || !userId || !target) return Promise.resolve();
  running ??= (async () => {
    useAccount.setState({ status: 'syncing' });
    try {
      const { pulled } = await syncAll(db, target);
      const lastSyncedAt = nowIso();
      await setSyncState(db, 'last_synced_at', lastSyncedAt);
      useAccount.setState({ status: 'idle', lastSyncedAt });
      if (pulled > 0) {
        await refreshProfile(db);
        bumpData();
      }
    } catch {
      useAccount.setState({ status: 'failed' });
    } finally {
      running = null;
    }
  })();
  return running;
}

/** Called only after the person has read what is stored and agreed. */
export async function turnBackupOn(db: Db, remote?: Remote): Promise<void> {
  const { userId } = useAccount.getState();
  if (!userId) throw new Error('Sign in first');
  const owner = await getSyncState(db, 'account');
  if (owner !== null && owner !== userId) throw new OtherAccountError();
  const client = getSupabase();
  if (client && !remote) {
    const { error } = await client.from('consents').insert({ kind: 'backup', version: CONSENT_VERSION, granted: true });
    if (error) throw new Error(error.message);
  }
  await setSyncState(db, 'account', userId);
  await setSyncState(db, 'consent', String(CONSENT_VERSION));
  useAccount.setState({ backupOn: true });
  void syncNow(db, remote);
}

/** Stops backing up and removes the server copy. Everything stays on this phone. */
export async function turnBackupOff(db: Db): Promise<void> {
  const client = getSupabase();
  if (!client) return;
  useAccount.setState({ backupOn: false });
  await running;
  const { error } = await client.rpc('delete_my_backup');
  if (error) {
    useAccount.setState({ backupOn: true });
    throw new Error(error.message);
  }
  await resetSync(db);
  useAccount.setState({ lastSyncedAt: null });
}

export async function signOut(): Promise<void> {
  await running;
  await getSupabase()?.auth.signOut({ scope: 'local' });
  useAccount.setState({ userId: null, email: null, backupOn: false, status: 'idle' });
}

export async function waitForSync(): Promise<void> {
  await running;
}
