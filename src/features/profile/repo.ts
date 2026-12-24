import { nowIso, parseList, type Db } from '@/db/types';
import { newId } from '@/lib/id';

export const ENERGY_LEVELS = ['low', 'medium', 'high'] as const;
export type EnergyLevel = (typeof ENERGY_LEVELS)[number];

export const REASONS = ['loneliness', 'lowMood', 'anxiety', 'phone', 'addiction', 'stuck', 'building'] as const;
export type Reason = (typeof REASONS)[number];

/** 'none' is a real answer; null means the question was skipped. Both show no faith content. */
export const FAITH_PRACTICES = ['prayer', 'meditation', 'chanting', 'scripture', 'silence', 'none'] as const;
export type FaithPractice = (typeof FAITH_PRACTICES)[number];

export function isEnergyLevel(value: unknown): value is EnergyLevel {
  return typeof value === 'string' && (ENERGY_LEVELS as readonly string[]).includes(value);
}

export function isFaithPractice(value: unknown): value is FaithPractice {
  return typeof value === 'string' && (FAITH_PRACTICES as readonly string[]).includes(value);
}

/** How many actions Today shows at first. Skipping the question gives the middle load. */
export function dailyLoad(energy: EnergyLevel | null): number {
  return energy === 'low' ? 1 : energy === 'high' ? 5 : 3;
}

export interface Profile {
  energyLevel: EnergyLevel | null;
  reasons: Reason[];
  onboardingDone: boolean;
}

interface ProfileRow {
  id: string;
  energy_level: string | null;
  reasons: string;
  onboarding_done: number;
}

async function profileRow(db: Db): Promise<ProfileRow | null> {
  return db.getFirstAsync<ProfileRow>(
    'SELECT id, energy_level, reasons, onboarding_done FROM profiles WHERE deleted_at IS NULL ORDER BY created_at LIMIT 1',
    [],
  );
}

export async function getProfile(db: Db): Promise<Profile> {
  const row = await profileRow(db);
  return {
    energyLevel: isEnergyLevel(row?.energy_level) ? row.energy_level : null,
    reasons: parseList(row?.reasons ?? null).filter((item): item is Reason => (REASONS as readonly string[]).includes(item)),
    onboardingDone: row?.onboarding_done === 1,
  };
}

export interface ProfileInput extends Profile {
  locale: string;
  timezone: string | null;
  country: string | null;
}

/** The device holds one profile. It has no user id until the person signs in (Phase 6). */
export async function saveProfile(db: Db, input: ProfileInput): Promise<void> {
  const now = nowIso();
  const values = [
    input.locale,
    input.timezone,
    input.country,
    input.energyLevel,
    JSON.stringify(input.reasons),
    input.onboardingDone ? 1 : 0,
    now,
  ];
  const row = await profileRow(db);
  if (row) {
    await db.runAsync(
      `UPDATE profiles SET locale = ?, timezone = ?, country = ?, energy_level = ?, reasons = ?, onboarding_done = ?, updated_at = ?
       WHERE id = ?`,
      [...values, row.id],
    );
    return;
  }
  await db.runAsync(
    `INSERT INTO profiles (locale, timezone, country, energy_level, reasons, onboarding_done, updated_at, id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [...values, newId(), now],
  );
}

/** Changes only the daily load, from Settings. Does nothing before onboarding has saved a profile. */
export async function saveEnergyLevel(db: Db, energyLevel: EnergyLevel): Promise<void> {
  const row = await profileRow(db);
  if (!row) return;
  await db.runAsync('UPDATE profiles SET energy_level = ?, updated_at = ? WHERE id = ?', [energyLevel, nowIso(), row.id]);
}

export async function getFaithPractice(db: Db): Promise<FaithPractice | null> {
  const row = await db.getFirstAsync<{ faith_practice: string | null }>(
    'SELECT faith_practice FROM preferences WHERE deleted_at IS NULL ORDER BY created_at LIMIT 1',
    [],
  );
  return isFaithPractice(row?.faith_practice) ? row.faith_practice : null;
}

/** Both preferences live in one row, created the first time either is saved. */
async function savePreference(db: Db, column: 'faith_practice' | 'culture_packs', value: string | null): Promise<void> {
  const now = nowIso();
  const row = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM preferences WHERE deleted_at IS NULL ORDER BY created_at LIMIT 1',
    [],
  );
  if (row) {
    await db.runAsync(`UPDATE preferences SET ${column} = ?, updated_at = ? WHERE id = ?`, [value, now, row.id]);
    return;
  }
  await db.runAsync(`INSERT INTO preferences (id, created_at, updated_at, ${column}) VALUES (?, ?, ?, ?)`, [newId(), now, now, value]);
}

export async function saveFaithPractice(db: Db, practice: FaithPractice | null): Promise<void> {
  await savePreference(db, 'faith_practice', practice);
}

/** Ids of the culture packs the person chose. Empty means no culture content anywhere. */
export async function getCulturePacks(db: Db): Promise<string[]> {
  const row = await db.getFirstAsync<{ culture_packs: string }>(
    'SELECT culture_packs FROM preferences WHERE deleted_at IS NULL ORDER BY created_at LIMIT 1',
    [],
  );
  return parseList(row?.culture_packs ?? null);
}

export async function saveCulturePacks(db: Db, packs: readonly string[]): Promise<void> {
  await savePreference(db, 'culture_packs', JSON.stringify(packs));
}
