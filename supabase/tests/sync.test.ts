import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';

import type { PGlite } from '@electric-sql/pglite';

import { openTestDb, type TestDb } from '../../__tests__/helpers/nodeDb';
import { RowsRefusedError, pendingCount, syncAll, type Remote } from '../../src/db/sync';
import { SYNCED_TABLES } from '../../src/db/syncedTables';
import { addUser, as, openServer } from './db';

let pg: PGlite;
before(async () => {
  pg = await openServer();
});
after(() => pg.close());

/** Does what the Supabase web API does for the app, as one signed-in person. */
function remoteFor(user: string): Remote {
  return {
    async pull(table, columns, cursor, limit) {
      const where = cursor ? 'where (synced_at > $2 or (synced_at = $2 and id > $3))' : '';
      return as(pg, user, `select ${columns.join(', ')} from public.${table} ${where} order by synced_at, id limit $1`, cursor ? [limit, cursor.syncedAt, cursor.id] : [limit]);
    },
    async push(table, rows) {
      const columns = Object.keys(rows[0] ?? {});
      const set = columns.map((c) => `${c} = excluded.${c}`).join(', ');
      try {
        const saved = await as<{ id: string; updated_at: string }>(
          pg,
          user,
          `insert into public.${table} (${columns.join(', ')}) select ${columns.join(', ')} from jsonb_populate_recordset(null::public.${table}, $1::jsonb)
           on conflict (id) do update set ${set} returning id, updated_at`,
          [JSON.stringify(rows)],
        );
        return saved.map((row) => ({ id: row.id, updatedAt: row.updated_at }));
      } catch (error) {
        if (/^(22|23)/.test((error as { code?: string }).code ?? '')) throw new RowsRefusedError((error as Error).message);
        throw error;
      }
    },
  };
}

let tick = Date.now() - 86_400_000;
const stamp = () => new Date((tick += 1000)).toISOString();

const SAMPLE: Record<string, string | number> = {
  reasons: '["lowMood"]', culture_packs: '[]', reminder_settings: '{"a":1}', life_areas: '["mind"]', tags: '["home"]', triggers: '[]', replacements: '[]',
  result: '{"n":3}', onboarding_done: 1, active: 1, year: 2027, month: '2027-01-01', local_date: '2027-02-28', moved_to: '2027-03-01', period_start: '2027-01-01',
  period_type: 'day', start_date: '2027-01-01', logged_at: '2027-02-28T18:30:00.000Z', completed_at: '2027-02-28T18:30:00.000Z', mood: 1, energy: 5,
  energy_level: 'low', mode: 'quit', intensity: 9, minutes: 30, daily_minutes: 20, daily_cost: 2.5, target_value: 12, duration_sec: 60, duration_min: 5,
};

/** One row in every synced table, linked together. */
function fill(db: TestDb): Map<string, string> {
  const ids = new Map<string, string>();
  for (const table of SYNCED_TABLES) {
    const id = randomUUID();
    ids.set(table.name, id);
    const row: Record<string, string | number> = { id, created_at: stamp(), updated_at: stamp() };
    for (const column of table.columns) {
      const parent = { vision_id: 'visions', year_goal_id: 'year_goals', milestone_id: 'month_milestones', action_id: 'actions', recovery_goal_id: 'recovery_goals' }[column];
      row[column] = parent ? (ids.get(parent) ?? '') : column === 'status' && table.name === 'action_logs' ? 'moved' : (SAMPLE[column] ?? `text हिन्दी ${column}`);
    }
    const columns = Object.keys(row);
    db.raw.prepare(`INSERT INTO ${table.name} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`).run(...Object.values(row));
  }
  return ids;
}

const dump = (db: TestDb) => SYNCED_TABLES.map(({ name }) => [name, db.raw.prepare(`SELECT * FROM ${name} ORDER BY id`).all().map((row) => ({ ...row }))]);
const journal = (db: TestDb, id: string, body: string) =>
  db.raw
    .prepare(`INSERT INTO journal_entries (id, created_at, updated_at, local_date, body) VALUES (?, ?, ?, '2027-01-01', ?) ON CONFLICT (id) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at`)
    .run(id, stamp(), stamp(), body);
const bodies = (db: TestDb) => db.raw.prepare('SELECT body FROM journal_entries WHERE deleted_at IS NULL ORDER BY body').all().map((row) => row.body);

describe('sync between two phones through the real server schema', () => {
  it('carries every table and every column across unchanged', async () => {
    const user = await addUser(pg);
    const [a, b] = [await openTestDb(), await openTestDb()];
    fill(a);
    assert.equal((await syncAll(a, remoteFor(user))).refused, 0);
    assert.equal(await pendingCount(a), 0);
    await syncAll(b, remoteFor(user));
    assert.deepEqual(dump(b), dump(a));
    assert.equal(await pendingCount(b), 0, 'reading does not queue anything to send back');
  });

  it('keeps the newest edit whichever phone syncs first', async () => {
    const user = await addUser(pg);
    const [a, b] = [await openTestDb(), await openTestDb()];
    const id = randomUUID();
    const vision = (db: TestDb, text: string, at: string) =>
      db.raw.prepare(`INSERT INTO visions (id, created_at, updated_at, statement) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET statement = excluded.statement, updated_at = excluded.updated_at`).run(id, at, at, text);
    vision(a, 'first', stamp());
    await syncAll(a, remoteFor(user));
    await syncAll(b, remoteFor(user));
    const older = stamp();
    const newer = stamp();
    vision(b, 'newer', newer);
    vision(a, 'older', older);
    await syncAll(b, remoteFor(user));
    await syncAll(a, remoteFor(user));
    await syncAll(b, remoteFor(user));
    for (const db of [a, b]) assert.equal(db.raw.prepare('SELECT statement FROM visions').get()?.statement, 'newer');
    assert.equal(await pendingCount(a), 0);
  });

  it('carries deletions', async () => {
    const user = await addUser(pg);
    const [a, b] = [await openTestDb(), await openTestDb()];
    const id = randomUUID();
    journal(a, id, 'private');
    await syncAll(a, remoteFor(user));
    await syncAll(b, remoteFor(user));
    a.raw.prepare("UPDATE journal_entries SET deleted_at = ?, updated_at = ?, body = '' WHERE id = ?").run(stamp(), stamp(), id);
    await syncAll(a, remoteFor(user));
    await syncAll(b, remoteFor(user));
    assert.deepEqual(bodies(b), []);
    assert.deepEqual(await as(pg, user, 'select body from journal_entries'), [{ body: '' }], 'the words are gone from the server too');
  });

  it('keeps both copies when one journal entry was changed on two phones', async () => {
    const user = await addUser(pg);
    const [a, b] = [await openTestDb(), await openTestDb()];
    const id = randomUUID();
    journal(a, id, 'start');
    await syncAll(a, remoteFor(user));
    await syncAll(b, remoteFor(user));
    journal(a, id, 'from A');
    journal(b, id, 'from B');
    await syncAll(a, remoteFor(user));
    await syncAll(b, remoteFor(user));
    await syncAll(a, remoteFor(user));
    assert.deepEqual(bodies(a), ['from A', 'from B']);
    assert.deepEqual(bodies(b), ['from A', 'from B']);
    // Editing again on one phone is not a conflict.
    journal(a, id, 'from A, more');
    await syncAll(a, remoteFor(user));
    journal(a, id, 'from A, even more');
    await syncAll(a, remoteFor(user));
    assert.deepEqual(bodies(a), ['from A, even more', 'from B']);
  });

  it('treats one action done on two phones on one day as one', async () => {
    const user = await addUser(pg);
    const [a, b] = [await openTestDb(), await openTestDb()];
    const action = randomUUID();
    a.raw.prepare("INSERT INTO actions (id, created_at, updated_at, title) VALUES (?, ?, ?, 'Walk')").run(action, stamp(), stamp());
    await syncAll(a, remoteFor(user));
    await syncAll(b, remoteFor(user));
    const log = (db: TestDb, status: string) =>
      db.raw.prepare("INSERT INTO action_logs (id, created_at, updated_at, action_id, local_date, status) VALUES (?, ?, ?, ?, '2027-01-01', ?)").run(randomUUID(), stamp(), stamp(), action, status);
    log(a, 'tiny');
    log(b, 'done');
    await syncAll(a, remoteFor(user));
    assert.equal((await syncAll(b, remoteFor(user))).refused, 0);
    await syncAll(a, remoteFor(user));
    for (const db of [a, b]) assert.deepEqual(db.raw.prepare('SELECT status FROM action_logs').all().map((r) => r.status), ['done']);
  });

  it('a new phone does not blank out earlier answers', async () => {
    const user = await addUser(pg);
    const [a, b] = [await openTestDb(), await openTestDb()];
    const profile = (db: TestDb, energy: string | null, reasons: string) =>
      db.raw.prepare('INSERT INTO profiles (id, created_at, updated_at, energy_level, reasons, onboarding_done) VALUES (?, ?, ?, ?, ?, 1)').run(randomUUID(), stamp(), stamp(), energy, reasons);
    profile(a, 'low', '["anxiety"]');
    await syncAll(a, remoteFor(user));
    profile(b, null, '["loneliness"]');
    await syncAll(b, remoteFor(user));
    assert.deepEqual({ ...b.raw.prepare('SELECT count(*) AS n, energy_level, reasons FROM profiles').get() }, { n: 1, energy_level: 'low', reasons: '["loneliness"]' });
  });

  it('does not lose an edit made while a sync is running', async () => {
    const user = await addUser(pg);
    const a = await openTestDb();
    const id = randomUUID();
    journal(a, id, 'before');
    const remote = remoteFor(user);
    let edited = false;
    await syncAll(a, {
      pull: remote.pull,
      push: async (table, rows) => {
        const saved = await remote.push(table, rows);
        if (table === 'journal_entries' && !edited) {
          edited = true;
          journal(a, id, 'during');
        }
        return saved;
      },
    });
    assert.equal(await pendingCount(a), 1);
    await syncAll(a, remote);
    assert.deepEqual(await as(pg, user, 'select body from journal_entries'), [{ body: 'during' }]);
  });

  it('pages through many rows, and one bad row does not block the rest', async () => {
    const user = await addUser(pg);
    const [a, b] = [await openTestDb(), await openTestDb()];
    for (let i = 0; i < 450; i += 1) journal(a, randomUUID(), `entry ${i}`);
    const bad = randomUUID();
    journal(a, bad, 'bad');
    a.raw.prepare("UPDATE journal_entries SET local_date = 'not a date' WHERE id = ?").run(bad);
    assert.equal((await syncAll(a, remoteFor(user))).refused, 1);
    await syncAll(b, remoteFor(user));
    assert.equal(b.raw.prepare('SELECT count(*) AS n FROM journal_entries').get()?.n, 450);
    assert.equal(await pendingCount(a), 1);
  });
});
