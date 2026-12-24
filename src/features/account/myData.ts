import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { resetSync } from '@/db/sync';
import { SYNCED_TABLES } from '@/db/syncedTables';
import type { Db } from '@/db/types';
import { bumpData } from '@/db/useDbQuery';
import { removeTrustedContact, useTrustedContact } from '@/features/help/trustedContact';
import { useProfile, useSession } from '@/features/profile/store';
import { cancelReminders } from '@/features/reminders/schedule';
import { getSupabase } from '@/lib/supabase/client';

import { signOut, useAccount, waitForSync } from './store';

/** Everything the app holds about this person, as plain JSON. */
export async function collectMyData(db: Db): Promise<Record<string, unknown>> {
  const tables: Record<string, unknown> = {};
  for (const { name, json } of SYNCED_TABLES) {
    const rows = await db.getAllAsync<Record<string, unknown>>(`SELECT * FROM ${name} WHERE deleted_at IS NULL`, []);
    tables[name] = rows.map((row) => {
      const copy = { ...row };
      for (const column of json ?? []) if (typeof copy[column] === 'string') copy[column] = JSON.parse(copy[column]) as unknown;
      return copy;
    });
  }
  const settings = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM local_settings', []);
  const { userId, email } = useAccount.getState();
  const result: Record<string, unknown> = {
    app: 'Uday',
    exported_at: new Date().toISOString(),
    account: userId ? { id: userId, email } : null,
    on_this_phone_only: { settings: Object.fromEntries(settings.map((row) => [row.key, row.value])), trusted_contact: useTrustedContact.getState().contact },
    data: tables,
  };
  const client = userId ? getSupabase() : null;
  if (client) {
    const { data, error } = await client.rpc('export_my_community_data');
    if (error) throw new Error(error.message);
    result.circles = data as unknown;
  }
  return result;
}

/** Opens the share sheet, then removes the temporary copy. */
export async function exportMyData(db: Db): Promise<void> {
  const file = new File(Paths.cache, 'uday-my-data.json');
  const text = JSON.stringify(await collectMyData(db), null, 2);
  try {
    if (file.exists) file.delete();
    file.create();
    file.write(text);
    await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json' });
  } finally {
    if (file.exists) file.delete();
  }
}

/** Empties this phone. Children are cleared before the rows they point at. */
export async function wipePhone(db: Db): Promise<void> {
  for (const { name } of [...SYNCED_TABLES].reverse()) await db.runAsync(`DELETE FROM ${name}`, []);
  await resetSync(db);
  await db.runAsync('DELETE FROM sync_queue', []);
  await db.runAsync('DELETE FROM local_settings', []);
  await removeTrustedContact();
  await cancelReminders();
  useProfile.setState({ energyLevel: null, reasons: [], onboardingDone: false, faithPractice: null, culturePacks: [] });
  useSession.setState({ returnGapDays: 0 });
  useAccount.setState({ backupOn: false, lastSyncedAt: null, status: 'idle' });
  bumpData();
}

/** Deletes the account and all server data, then this phone's data. The server goes first: if it cannot be reached, nothing is removed. */
export async function deleteEverything(db: Db): Promise<void> {
  if (useAccount.getState().userId) {
    const client = getSupabase();
    if (!client) throw new Error('No server configured');
    useAccount.setState({ backupOn: false });
    await waitForSync();
    const { error } = await client.rpc('delete_my_account');
    if (error) throw new Error(error.message);
    await signOut().catch(() => undefined);
    useAccount.setState({ userId: null, email: null });
  }
  await wipePhone(db);
}
