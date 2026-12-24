/** The small part of the expo-sqlite database API that migrations need. */
export interface MigrationDb {
  execAsync(source: string): Promise<void>;
  getFirstAsync<T>(source: string): Promise<T | null>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}

/** Migration N (1-based position in the list) moves the schema from version N-1 to N. */
export type Migration = string;

/**
 * Brings the database up to the latest schema version. Each step and its
 * version bump share one transaction, so a failure leaves the data as it was.
 * Returns the version the database is at afterwards.
 */
export async function migrate(db: MigrationDb, migrations: readonly Migration[]): Promise<number> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if (!row) throw new Error('Could not read the database schema version');
  const current = row.user_version;
  const target = migrations.length;
  if (current > target) throw new Error('Database schema is newer than this app supports');

  for (let version = current + 1; version <= target; version += 1) {
    const sql = migrations[version - 1];
    if (sql === undefined) throw new Error(`Missing migration ${version}`);
    await db.withTransactionAsync(async () => {
      await db.execAsync(sql);
      await db.execAsync(`PRAGMA user_version = ${version}`);
    });
  }
  return target;
}
