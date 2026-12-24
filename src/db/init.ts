import type { SQLiteDatabase } from 'expo-sqlite';

import { getOrCreateDbKey } from './key';
import { migrate } from './migrate';
import { migrations } from './schema';

export const DATABASE_NAME = 'uday.db';

/** True only when the app was built with SQLCipher, i.e. the file is really encrypted. */
export async function isEncrypted(db: SQLiteDatabase): Promise<boolean> {
  const row = await db.getFirstAsync<{ cipher_version: string }>('PRAGMA cipher_version');
  return row !== null;
}

export async function initializeDatabase(db: SQLiteDatabase): Promise<void> {
  // The key must be set before anything else touches the file. It is validated
  // as 64 hex characters, so it is safe to place in the statement. Plain SQLite
  // (Expo Go) ignores this pragma; see isEncrypted().
  const key = await getOrCreateDbKey();
  await db.execAsync(`PRAGMA key = "x'${key}'";`);
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  await migrate(db, migrations);

  if (__DEV__ && !(await isEncrypted(db))) {
    console.warn(
      'Local database is NOT encrypted in this runtime (Expo Go has no SQLCipher). ' +
        'Use a development build to test with encryption.',
    );
  }
}
