import { newId } from '@/lib/id';

import { SYNCED_TABLES, type SyncedTable } from './syncedTables';
import { nowIso, type BindValue, type Db } from './types';

export type RemoteValue = string | number | boolean | null | object;
export type RemoteRow = Record<string, RemoteValue>;
export interface Cursor {
  syncedAt: string;
  id: string;
}

/** The server, as far as sync is concerned. */
export interface Remote {
  /** Rows changed after the cursor, oldest first. Each has synced_at. */
  pull(table: string, columns: readonly string[], after: Cursor | null, limit: number): Promise<RemoteRow[]>;
  /** Saves rows and returns those that were accepted. A row older than the server's is left out. */
  push(table: string, rows: RemoteRow[]): Promise<{ id: string; updatedAt: string }[]>;
}

/** The server refused the data itself (not the connection), so trying the same rows again in one batch is no use. */
export class RowsRefusedError extends Error {}

const PAGE = 200;
/** Re-reads a little of the past, so a slow write on the server is never skipped. Reading a row twice is harmless. */
const OVERLAP_MS = 120_000;
type LocalRow = Record<string, BindValue>;

const allColumns = (table: SyncedTable): string[] => ['id', 'created_at', 'updated_at', 'deleted_at', ...table.columns];
const iso = (value: RemoteValue): string => new Date(String(value)).toISOString();

export async function getSyncState(db: Db, key: string): Promise<string | null> {
  return (await db.getFirstAsync<{ value: string }>('SELECT value FROM sync_state WHERE key = ?', [key]))?.value ?? null;
}

export async function setSyncState(db: Db, key: string, value: string): Promise<void> {
  await db.runAsync('INSERT INTO sync_state (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', [key, value]);
}

export async function pendingCount(db: Db): Promise<number> {
  return (await db.getFirstAsync<{ n: number }>('SELECT count(*) AS n FROM sync_queue', []))?.n ?? 0;
}

/** Forgets what the server has, so the next sync sends and reads everything again. */
export async function resetSync(db: Db): Promise<void> {
  await db.runAsync('DELETE FROM sync_state', []);
  await db.runAsync('DELETE FROM sync_base', []);
  for (const { name } of SYNCED_TABLES) {
    await db.runAsync(`INSERT OR IGNORE INTO sync_queue (table_name, row_id) SELECT '${name}', id FROM ${name}`, []);
  }
}

function toRemote(table: SyncedTable, row: LocalRow): RemoteRow {
  const result: RemoteRow = {};
  for (const column of allColumns(table)) {
    const value = row[column] ?? null;
    if (value !== null && table.json?.includes(column)) result[column] = JSON.parse(String(value)) as RemoteValue;
    else if (value !== null && table.bool?.includes(column)) result[column] = value === 1;
    else result[column] = value;
  }
  return result;
}

function toLocal(table: SyncedTable, row: RemoteRow): LocalRow {
  const result: LocalRow = {};
  for (const column of allColumns(table)) {
    const value = row[column] ?? null;
    if (value === null) result[column] = null;
    else if (column.endsWith('_at') || table.time?.includes(column)) result[column] = iso(value);
    else if (table.json?.includes(column)) result[column] = JSON.stringify(value);
    else if (typeof value === 'boolean') result[column] = value ? 1 : 0;
    else result[column] = typeof value === 'object' ? JSON.stringify(value) : value;
  }
  return result;
}

/** Takes a row off the queue, unless it has been edited since the version given. */
async function settle(db: Db, table: string, id: string, updatedAt: string): Promise<void> {
  await db.runAsync(
    `DELETE FROM sync_queue WHERE table_name = ? AND row_id = ? AND EXISTS (SELECT 1 FROM ${table} WHERE id = ? AND updated_at = ?)`,
    [table, id, id, updatedAt],
  );
  if (table === 'journal_entries') {
    await db.runAsync(
      'INSERT INTO sync_base (row_id, updated_at) VALUES (?, ?) ON CONFLICT (row_id) DO UPDATE SET updated_at = excluded.updated_at',
      [id, updatedAt],
    );
  }
}

async function write(db: Db, table: SyncedTable, row: LocalRow, force: boolean): Promise<void> {
  const columns = allColumns(table);
  const updates = columns.filter((column) => column !== 'id').map((column) => `${column} = excluded.${column}`);
  // One statement, so an edit made on this phone at the same moment cannot be lost.
  await db.runAsync(
    `INSERT INTO ${table.name} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})
     ON CONFLICT (id) DO UPDATE SET ${updates.join(', ')} ${force ? '' : `WHERE excluded.updated_at > ${table.name}.updated_at`}`,
    columns.map((column) => row[column] ?? null),
  );
}

/** The same thing was created on two phones: give the local row the server's id. */
async function adoptId(db: Db, table: SyncedTable, remote: LocalRow): Promise<void> {
  if (!table.natural) return;
  const match = table.natural.map((column) => `${column} = ? AND `).join('');
  const twin = await db.getFirstAsync<LocalRow>(`SELECT * FROM ${table.name} WHERE ${match} id <> ? ORDER BY updated_at DESC LIMIT 1`, [
    ...table.natural.map((column) => remote[column] ?? null),
    remote.id ?? null,
  ]);
  if (!twin) return;
  const exists = await db.getFirstAsync(`SELECT 1 AS n FROM ${table.name} WHERE id = ?`, [remote.id ?? null]);
  if (exists) return;
  await db.runAsync(`UPDATE ${table.name} SET id = ? WHERE id = ?`, [remote.id ?? null, twin.id ?? null]);
  await db.runAsync('DELETE FROM sync_queue WHERE table_name = ? AND row_id = ?', [table.name, twin.id ?? null]);

  // Setting up a new phone and skipping questions must not blank out answers given before.
  if (table.natural.length === 0 && String(twin.updated_at) > String(remote.updated_at)) {
    const blank = (value: BindValue | undefined) => value === null || value === undefined || value === '[]' || value === '{}';
    const fill = table.columns.filter((column) => blank(twin[column]) && !blank(remote[column]));
    if (fill.length > 0) {
      await db.runAsync(`UPDATE ${table.name} SET ${fill.map((column) => `${column} = ?`).join(', ')} WHERE id = ?`, [
        ...fill.map((column) => remote[column] ?? null),
        remote.id ?? null,
      ]);
    }
  }
}

/** True when this entry was changed both here and elsewhere since they last agreed. */
async function journalConflict(db: Db, remote: LocalRow): Promise<LocalRow | null> {
  const local = await db.getFirstAsync<LocalRow>(
    `SELECT j.* FROM journal_entries j JOIN sync_queue q ON q.table_name = 'journal_entries' AND q.row_id = j.id WHERE j.id = ?`,
    [remote.id ?? null],
  );
  if (!local || local.body === remote.body || local.deleted_at !== null || remote.deleted_at !== null) return null;
  const base = await db.getFirstAsync<{ updated_at: string }>('SELECT updated_at FROM sync_base WHERE row_id = ?', [remote.id ?? null]);
  return base?.updated_at === remote.updated_at ? null : local;
}

async function applyRow(db: Db, table: SyncedTable, row: RemoteRow): Promise<void> {
  const remote = toLocal(table, row);
  await adoptId(db, table, remote);
  let force = false;
  if (table.name === 'journal_entries') {
    const local = await journalConflict(db, remote);
    if (local) {
      const now = nowIso();
      await write(db, table, { ...local, id: newId(), updated_at: now }, false);
      force = true;
    }
  }
  await write(db, table, remote, force);
  await settle(db, table.name, String(remote.id), String(remote.updated_at));
}

async function pullTable(db: Db, remote: Remote, table: SyncedTable): Promise<number> {
  const key = `cursor:${table.name}`;
  const saved = await getSyncState(db, key);
  let after: Cursor | null = saved ? { syncedAt: new Date(new Date(saved).getTime() - OVERLAP_MS).toISOString(), id: '00000000-0000-0000-0000-000000000000' } : null;
  let count = 0;
  for (;;) {
    const rows = await remote.pull(table.name, [...allColumns(table), 'synced_at'], after, PAGE);
    for (const row of rows) await applyRow(db, table, row);
    count += rows.length;
    const last = rows[rows.length - 1];
    if (last) {
      after = { syncedAt: String(last.synced_at), id: String(last.id) };
      await setSyncState(db, key, after.syncedAt);
    }
    if (rows.length < PAGE) return count;
  }
}

async function pushRows(db: Db, remote: Remote, table: SyncedTable, rows: LocalRow[]): Promise<number> {
  try {
    const accepted = await remote.push(
      table.name,
      rows.map((row) => toRemote(table, row)),
    );
    for (const { id, updatedAt } of accepted) await settle(db, table.name, id, iso(updatedAt));
    return 0;
  } catch (error) {
    if (!(error instanceof RowsRefusedError)) throw error;
    if (rows.length === 1) return 1;
    // One bad row should not hold back the others.
    let refused = 0;
    for (const row of rows) refused += await pushRows(db, remote, table, [row]);
    return refused;
  }
}

async function pushTable(db: Db, remote: Remote, table: SyncedTable): Promise<number> {
  const ids = await db.getAllAsync<{ row_id: string }>('SELECT row_id FROM sync_queue WHERE table_name = ? ORDER BY row_id', [table.name]);
  let refused = 0;
  for (let start = 0; start < ids.length; start += PAGE) {
    const page = ids.slice(start, start + PAGE).map((row) => row.row_id);
    const rows = await db.getAllAsync<LocalRow>(`SELECT * FROM ${table.name} WHERE id IN (${page.map(() => '?').join(', ')})`, page);
    if (rows.length > 0) refused += await pushRows(db, remote, table, rows);
  }
  return refused;
}

export interface SyncResult {
  pulled: number;
  /** Rows the server would not take. They stay on this phone and in the queue. */
  refused: number;
}

/**
 * Two-way sync: read first, then send, so conflicts are settled here before
 * anything is overwritten. Safe to stop at any point and run again.
 */
export async function syncAll(db: Db, remote: Remote): Promise<SyncResult> {
  let pulled = 0;
  let refused = 0;
  for (const table of SYNCED_TABLES) pulled += await pullTable(db, remote, table);
  for (const table of SYNCED_TABLES) refused += await pushTable(db, remote, table);
  return { pulled, refused };
}
