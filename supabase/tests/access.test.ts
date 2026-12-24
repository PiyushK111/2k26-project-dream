import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';

import type { PGlite } from '@electric-sql/pglite';

import { SYNCED_TABLES } from '../../src/db/syncedTables';
import { addUser, as, openServer } from './db';

let pg: PGlite;
let alice: string;
let bob: string;
const ids: Record<string, string> = {};

const EXTRA: Record<string, string> = {
  profiles: '', preferences: '', visions: "statement => 'x'", year_goals: "year => 2027, title => 'x'",
  month_milestones: "month => '2027-01-01', title => 'x'", actions: "title => 'x'", action_logs: "local_date => '2027-01-01', status => 'done'",
  reviews: "period_type => 'day', period_start => '2027-01-01'", mood_logs: "logged_at => 'now', local_date => '2027-01-01', mood => 1",
  journal_entries: "local_date => '2027-01-01', body => 'secret'", gratitude_notes: "local_date => '2027-01-01', body => 'x'", intentions: "body => 'x'",
  recovery_goals: "type => 'alcohol', mode => 'quit', start_date => '2027-01-01'", urge_logs: "local_date => '2027-01-01'",
  usage_logs: "local_date => '2027-01-01', minutes => 1", practice_sessions: "type => 'x', duration_sec => 1, local_date => '2027-01-01'",
  game_sessions: "game => 'x', duration_sec => 1, local_date => '2027-01-01'", lesson_progress: "lesson_id => 'x', status => 'read'",
};
const PARENT: Record<string, [string, string]> = {
  year_goals: ['vision_id', 'visions'], month_milestones: ['year_goal_id', 'year_goals'], actions: ['milestone_id', 'month_milestones'],
  action_logs: ['action_id', 'actions'], urge_logs: ['recovery_goal_id', 'recovery_goals'], usage_logs: ['recovery_goal_id', 'recovery_goals'],
};

function insertSql(table: string, id: string, extra: Record<string, string> = {}): string {
  const pairs: [string, string][] = [['id', `'${id}'`]];
  for (const part of (EXTRA[table] ?? '').split(', ').filter(Boolean)) {
    const [key = '', value = ''] = part.split(' => ');
    pairs.push([key, value]);
  }
  for (const [key, value] of Object.entries(extra)) pairs.push([key, `'${value}'`]);
  return `insert into public.${table} (${pairs.map((p) => p[0]).join(', ')}) values (${pairs.map((p) => p[1]).join(', ')})`;
}

before(async () => {
  pg = await openServer();
  alice = await addUser(pg);
  bob = await addUser(pg);
  for (const { name } of SYNCED_TABLES) {
    const id = randomUUID();
    ids[name] = id;
    const parent = PARENT[name];
    await as(pg, alice, insertSql(name, id, parent ? { [parent[0]]: ids[parent[1]] ?? '' } : {}));
  }
});
after(() => pg.close());

describe('one person cannot reach another person\'s data', () => {
  for (const { name } of SYNCED_TABLES) {
    it(name, async () => {
      assert.equal((await as(pg, alice, `select id from public.${name}`)).length, 1, 'the owner can read it');
      assert.deepEqual(await as(pg, bob, `select id from public.${name}`), []);
      assert.deepEqual(await as(pg, bob, `update public.${name} set updated_at = now() + interval '1 minute' returning id`), []);
      await assert.rejects(as(pg, bob, `delete from public.${name}`), /permission denied/);
      await assert.rejects(as(pg, null, `select id from public.${name}`), /permission denied/);
      await assert.rejects(as(pg, bob, insertSql(name, randomUUID(), { user_id: alice })), /row-level security/);
      // Overwriting by reusing the id, the way the app saves.
      await assert.rejects(as(pg, bob, `${insertSql(name, ids[name] ?? '')} on conflict (id) do update set updated_at = excluded.updated_at`), /row-level security|foreign key|null value/);
      const parent = PARENT[name];
      if (parent) await assert.rejects(as(pg, bob, insertSql(name, randomUUID(), { [parent[0]]: ids[parent[1]] ?? '' })), /foreign key|unique/, 'cannot link to it');
    });
  }

  it('every table in the public schema has row level security on', async () => {
    const open = await pg.query(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`);
    assert.deepEqual(open.rows, []);
  });

  it('nothing personal can be read or run while signed out', async () => {
    const grants = await pg.query<{ table_name: string }>(`select distinct table_name from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public' order by 1`);
    assert.deepEqual(grants.rows.map((r) => r.table_name), ['culture_packs', 'helplines', 'lessons']);
    const functions = await pg.query(`select proname from pg_proc where pronamespace = 'public'::regnamespace and has_function_privilege('anon', oid, 'execute')`);
    assert.deepEqual(functions.rows, []);
  });

  it('only approved lessons are public', async () => {
    await pg.query(`insert into lessons (id, version, review_status, content) values ('a', 1, 'draft', '{}'), ('b', 1, 'approved', '{}')`);
    assert.deepEqual(await as(pg, null, 'select id from lessons'), [{ id: 'b' }]);
  });
});

describe('deleting', () => {
  it('turning backup off removes the server copy and keeps the account', async () => {
    const user = await addUser(pg);
    await as(pg, user, insertSql('journal_entries', randomUUID()));
    await as(pg, user, 'select delete_my_backup()');
    assert.deepEqual(await as(pg, user, 'select id from journal_entries'), []);
    assert.equal((await pg.query('select 1 from auth.users where id = $1', [user])).rows.length, 1);
  });

  it('clears long-deleted rows', async () => {
    const user = await addUser(pg);
    await as(pg, user, insertSql('journal_entries', randomUUID(), { deleted_at: '2020-01-01' }));
    await as(pg, user, insertSql('journal_entries', randomUUID()));
    await pg.query('select private.purge_deleted()');
    assert.equal((await as(pg, user, 'select id from journal_entries')).length, 1);
  });

  it('deleting the account leaves no row behind, and nobody else\'s data is touched', async () => {
    await as(pg, bob, insertSql('visions', randomUUID()));
    await as(pg, alice, 'select delete_my_account()');
    const columns = await pg.query<{ table_name: string }>(`select table_name from information_schema.columns where table_schema = 'public' and column_name = 'user_id'`);
    assert.ok(columns.rows.length >= SYNCED_TABLES.length);
    for (const { table_name } of columns.rows) {
      assert.deepEqual((await pg.query(`select 1 from public.${table_name} where user_id = $1`, [alice])).rows, [], table_name);
    }
    assert.equal((await as(pg, bob, 'select id from visions')).length, 1);
  });
});
