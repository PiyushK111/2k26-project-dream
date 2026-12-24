/**
 * Runs the real schema against a real SQLite engine (Node's built-in one), so
 * the SQL itself is checked, not a mock of it.
 */
import type { DatabaseSync } from 'node:sqlite';

import { migrate, type MigrationDb } from '@/db/migrate';
import { migrations } from '@/db/schema';

import { openRawDb } from './helpers/nodeDb';

function open(): { raw: DatabaseSync; db: MigrationDb } {
  const db = openRawDb();
  return { raw: db.raw, db };
}

const tableNames = (raw: DatabaseSync): string[] =>
  (raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[]).map(
    (row) => row.name,
  );

const version = (raw: DatabaseSync): number =>
  (raw.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;

const NOW = '2026-12-24T00:00:00.000Z';

describe('local database schema', () => {
  it('creates every mirrored personal table and no Circles tables', async () => {
    const { raw, db } = open();
    await migrate(db, migrations);
    const tables = tableNames(raw);
    for (const expected of [
      'profiles', 'preferences', 'visions', 'year_goals', 'month_milestones', 'actions', 'action_logs',
      'reviews', 'mood_logs', 'journal_entries', 'gratitude_notes', 'recovery_goals', 'urge_logs',
      'practice_sessions', 'game_sessions', 'lesson_progress', 'local_settings',
    ]) {
      expect(tables).toContain(expected);
    }
    expect(tables.filter((name) => /circle|report|block|moderation|community/.test(name))).toEqual([]);
    expect(version(raw)).toBe(migrations.length);
  });

  it('gives every personal table the shared columns', async () => {
    const { raw, db } = open();
    await migrate(db, migrations);
    for (const table of tableNames(raw).filter((name) => name !== 'local_settings' && !name.startsWith('sync_'))) {
      const columns = (raw.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
      expect(columns).toEqual(expect.arrayContaining(['id', 'user_id', 'created_at', 'updated_at', 'deleted_at']));
    }
  });

  it('is safe to run again', async () => {
    const { raw, db } = open();
    await migrate(db, migrations);
    await expect(migrate(db, migrations)).resolves.toBe(migrations.length);
    expect(version(raw)).toBe(migrations.length);
  });

  it('allows one log per action per day', async () => {
    const { raw, db } = open();
    await migrate(db, migrations);
    raw.prepare('INSERT INTO actions (id, created_at, updated_at, title) VALUES (?, ?, ?, ?)').run('a1', NOW, NOW, 'Walk');
    const log = raw.prepare(
      'INSERT INTO action_logs (id, created_at, updated_at, action_id, local_date, status) VALUES (?, ?, ?, ?, ?, ?)',
    );
    log.run('l1', NOW, NOW, 'a1', '2026-12-24', 'done');
    expect(() => log.run('l2', NOW, NOW, 'a1', '2026-12-24', 'tiny')).toThrow(/UNIQUE/);
    expect(() => log.run('l3', NOW, NOW, 'a1', '2026-12-25', 'tiny')).not.toThrow();
  });

  it('rejects values outside the allowed ranges', async () => {
    const { raw, db } = open();
    await migrate(db, migrations);
    const mood = raw.prepare(
      'INSERT INTO mood_logs (id, created_at, updated_at, logged_at, local_date, mood) VALUES (?, ?, ?, ?, ?, ?)',
    );
    expect(() => mood.run('m1', NOW, NOW, NOW, '2026-12-24', 6)).toThrow(/CHECK/);
    expect(() => mood.run('m2', NOW, NOW, NOW, '2026-12-24', 1)).not.toThrow();
    raw.prepare('INSERT INTO actions (id, created_at, updated_at, title) VALUES (?, ?, ?, ?)').run('a1', NOW, NOW, 'Walk');
    expect(() =>
      raw
        .prepare('INSERT INTO action_logs (id, created_at, updated_at, action_id, local_date, status) VALUES (?, ?, ?, ?, ?, ?)')
        .run('l1', NOW, NOW, 'a1', '2026-12-24', 'failed'),
    ).toThrow(/CHECK/);
  });

  it('indexes the log tables by user and date', async () => {
    const { raw, db } = open();
    await migrate(db, migrations);
    const indexes = (raw.prepare("SELECT name FROM sqlite_master WHERE type = 'index'").all() as { name: string }[]).map(
      (row) => row.name,
    );
    for (const table of ['action_logs', 'mood_logs', 'journal_entries', 'gratitude_notes', 'urge_logs', 'practice_sessions']) {
      expect(indexes).toContain(`${table}_user_date`);
    }
  });
});

describe('migration runner', () => {
  it('rolls back a step that fails and keeps earlier data', async () => {
    const { raw, db } = open();
    await migrate(db, ['CREATE TABLE a (x TEXT); INSERT INTO a VALUES (1);']);
    await expect(migrate(db, ['', 'CREATE TABLE b (y TEXT); THIS IS NOT SQL;'])).rejects.toThrow();
    expect(version(raw)).toBe(1);
    expect(tableNames(raw)).toEqual(['a']);
    expect(raw.prepare('SELECT count(*) AS n FROM a').get()).toEqual({ n: 1 });
  });

  it('upgrades an older database step by step', async () => {
    const { raw, db } = open();
    await migrate(db, ['CREATE TABLE a (x TEXT);']);
    await migrate(db, ['CREATE TABLE a (x TEXT);', 'ALTER TABLE a ADD COLUMN y TEXT;']);
    expect(version(raw)).toBe(2);
  });

  it('refuses a database from a newer app version', async () => {
    const { raw, db } = open();
    raw.exec('PRAGMA user_version = 99');
    await expect(migrate(db, migrations)).rejects.toThrow(/newer/);
  });
});
