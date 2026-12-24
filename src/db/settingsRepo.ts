import type { SettingKey, StoredSettings } from '@/lib/settings';

import { nowIso, type Db } from './types';

/** Device-only values kept beside the user-facing settings. */
export type LocalKey = SettingKey | 'hard_day_date' | 'last_open_date' | 'safety_plan' | 'reminders' | 'app_lock'
  | 'daily_energy' | `tried:${string}` | `guided:${string}`;

export async function getAllSettings(db: Db): Promise<StoredSettings> {
  const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM local_settings', []);
  const result: Record<string, string> = {};
  for (const row of rows) result[row.key] = row.value;
  return result;
}

export async function getSetting(db: Db, key: LocalKey): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM local_settings WHERE key = ?', [key]);
  return row?.value ?? null;
}

export async function setSetting(db: Db, key: LocalKey, value: string): Promise<void> {
  await db.runAsync(
    `INSERT INTO local_settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [key, value, nowIso()],
  );
}

export async function removeSetting(db: Db, key: LocalKey): Promise<void> {
  await db.runAsync('DELETE FROM local_settings WHERE key = ?', [key]);
}
