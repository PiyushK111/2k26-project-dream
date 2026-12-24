import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';

import { setSetting } from '@/db/settingsRepo';
import { getSyncState, pendingCount, type Remote } from '@/db/sync';
import { SYNCED_TABLES } from '@/db/syncedTables';
import { AccountScreen } from '@/features/account/AccountScreen';
import { collectMyData, wipePhone } from '@/features/account/myData';
import { OtherAccountError, syncNow, turnBackupOn, useAccount } from '@/features/account/store';
import { saveTrustedContact, useTrustedContact } from '@/features/help/trustedContact';
import { saveEntry } from '@/features/journal/repo';
import { saveSafetyPlan } from '@/features/safety/plan';
import { chunkedStore } from '@/lib/supabase/chunkedStore';
import { today } from '@/lib/dates';

import { openTestDb } from './helpers/nodeDb';
import { renderWithDb, resetApp } from './helpers/renderWithDb';

jest.mock('expo-notifications', () => ({ cancelAllScheduledNotificationsAsync: jest.fn(async () => undefined) }));

const entry = { date: today(), body: 'private', promptId: null, mood: null, tags: [] };
const accepting = () => {
  const sent: string[] = [];
  const remote: Remote = {
    pull: async () => [],
    push: async (table, rows) => {
      sent.push(`${table}:${JSON.stringify(rows)}`);
      return rows.map((row) => ({ id: String(row.id), updatedAt: String(row.updated_at) }));
    },
  };
  return { sent, remote };
};

beforeEach(async () => {
  await resetApp();
  useAccount.setState({ userId: null, email: null, backupOn: false, status: 'idle', lastSyncedAt: null });
});

describe('backup', () => {
  it('sends nothing before the person agrees, and never the trusted person or safety plan', async () => {
    const db = await openTestDb();
    const { sent, remote } = accepting();
    await saveEntry(db, null, entry);
    await saveSafetyPlan(db, { signs: 'SAFETYPLAN', helps: '', people: '', safeSpace: '', reasons: '' });
    await saveTrustedContact({ name: 'TRUSTEDNAME', phone: '12345' });
    useAccount.setState({ userId: 'user-1' });
    await syncNow(db, remote);
    expect(sent).toEqual([]);
    await turnBackupOn(db, remote);
    await waitFor(() => expect(useAccount.getState().lastSyncedAt).not.toBeNull());
    expect(sent.join()).toContain('private');
    expect(sent.join()).not.toMatch(/SAFETYPLAN|TRUSTEDNAME/);
    expect(await pendingCount(db)).toBe(0);
  });

  it('does not mix two accounts on one phone', async () => {
    const db = await openTestDb();
    const { remote } = accepting();
    useAccount.setState({ userId: 'user-1' });
    await turnBackupOn(db, remote);
    useAccount.setState({ userId: 'user-2', backupOn: false });
    await expect(turnBackupOn(db, remote)).rejects.toBeInstanceOf(OtherAccountError);
    expect(await getSyncState(db, 'account')).toBe('user-1');
  });

  it('having no signal is not an error for the person', async () => {
    const db = await openTestDb();
    await saveEntry(db, null, entry);
    useAccount.setState({ userId: 'user-1', backupOn: true });
    await syncNow(db, { pull: async () => { throw new Error('offline'); }, push: async () => [] });
    expect(useAccount.getState().status).toBe('failed');
    expect(await pendingCount(db)).toBe(1);
  });
});

describe('my data', () => {
  it('exports everything, including what stays on the phone', async () => {
    const db = await openTestDb();
    await saveEntry(db, null, entry);
    await saveSafetyPlan(db, { signs: 'sign', helps: '', people: '', safeSpace: '', reasons: '' });
    await saveTrustedContact({ name: 'Asha', phone: '12345' });
    const data = await collectMyData(db);
    expect(Object.keys(data.data as object).sort()).toEqual(SYNCED_TABLES.map((table) => table.name).sort());
    expect(JSON.stringify(data)).toMatch(/private.*|.*sign/);
    expect(JSON.stringify(data)).toContain('Asha');
  });

  it('wipes every table, setting and the trusted person', async () => {
    const db = await openTestDb();
    await saveEntry(db, null, entry);
    await setSetting(db, 'language', 'hi');
    await saveTrustedContact({ name: 'Asha', phone: '12345' });
    await wipePhone(db);
    const tables = db.raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[];
    for (const { name } of tables) expect([name, db.raw.prepare(`SELECT count(*) AS n FROM ${name}`).get()]).toEqual([name, { n: 0 }]);
    expect(useTrustedContact.getState().contact).toBeNull();
  });

  it('asks before deleting, and says plainly when accounts are not set up', async () => {
    const db = await openTestDb();
    const onDeleted = jest.fn();
    await saveEntry(db, null, entry);
    await renderWithDb(<AccountScreen onDeleted={onDeleted} />, db);
    expect(screen.getByText(/Accounts are not set up in this build/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('account-delete'));
    expect(onDeleted).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('account-delete-confirm'));
    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
    expect(db.raw.prepare('SELECT count(*) AS n FROM journal_entries').get()).toEqual({ n: 0 });
  });
});

it('keeps a long session in small pieces', async () => {
  const set = jest.spyOn(SecureStore, 'setItemAsync');
  const long = 'नमस्ते'.repeat(400);
  await chunkedStore.setItem('sb-token', long);
  expect(set.mock.calls.every(([, value]) => value.length <= 2000)).toBe(true);
  expect(await chunkedStore.getItem('sb-token')).toBe(long);
  await chunkedStore.setItem('sb-token', 'short');
  expect(await chunkedStore.getItem('sb-token')).toBe('short');
  await chunkedStore.removeItem('sb-token');
  expect(await chunkedStore.getItem('sb-token')).toBeNull();
});
