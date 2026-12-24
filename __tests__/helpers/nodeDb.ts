import { DatabaseSync } from 'node:sqlite';

import { migrate, type MigrationDb } from '@/db/migrate';
import { migrations } from '@/db/schema';
import type { BindValue, Db } from '@/db/types';

export type TestDb = Db & MigrationDb & { raw: DatabaseSync };

/** A real in-memory SQLite database with the app's database interface. */
export function openRawDb(): TestDb {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON');
  return {
    raw,
    execAsync: async (source) => {
      raw.exec(source);
    },
    runAsync: async (source: string, params: BindValue[] = []) => raw.prepare(source).run(...params),
    getFirstAsync: async <T,>(source: string, params: BindValue[] = []) =>
      (raw.prepare(source).get(...params) as T | undefined) ?? null,
    getAllAsync: async <T,>(source: string, params: BindValue[] = []) => raw.prepare(source).all(...params) as T[],
    withTransactionAsync: async (task) => {
      raw.exec('BEGIN');
      try {
        await task();
        raw.exec('COMMIT');
      } catch (error) {
        raw.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

/** The same, with the app's schema applied. */
export async function openTestDb(): Promise<TestDb> {
  const db = openRawDb();
  await migrate(db, migrations);
  return db;
}
