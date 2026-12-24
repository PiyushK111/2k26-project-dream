import { getSetting, setSetting } from '@/db/settingsRepo';
import type { Db } from '@/db/types';
import type { Mood } from '@/features/mood/repo';
import { ENERGY_LEVELS, type EnergyLevel, type Reason } from '@/features/profile/repo';
import { addDays, today, type LocalDate } from '@/lib/dates';

export const STEPS = ['tiny', 'scroll', 'connect', 'focus', 'reflect'] as const;
export type Activity = (typeof STEPS)[number];
export type Feedback = 'helped' | 'notHelpful' | 'skip';
export type History = ReadonlyMap<string, Feedback>;

export function isActivity(value: unknown): value is Activity {
  return STEPS.some((step) => step === value);
}

// Keep just the most recent response per exercise on this device. No drafts or journal text.
export function recordAttempt(db: Db, id: string, feedback: Feedback, lessonId?: string) {
  const date = today();
  return db.withTransactionAsync(async () => {
    await setSetting(db, `tried:${id}`, feedback);
    if (lessonId) await setSetting(db, `tried:${lessonId}`, feedback);
    // A day counts once, even for multiple activities. Keep no activity details in the 30-day summary.
    await setSetting(db, `guided:${date}`, '1');
    await db.runAsync("DELETE FROM local_settings WHERE key GLOB 'guided:*' AND key < ?", [`guided:${addDays(date, -29)}`]);
  });
}

export async function getHistory(db: Db): Promise<History> {
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    "SELECT key, value FROM local_settings WHERE key LIKE 'tried:%' ORDER BY updated_at DESC", [],
  );
  const history = new Map<string, Feedback>();
  for (const { key, value } of rows) {
    if (value === 'helped' || value === 'notHelpful' || value === 'skip') history.set(key.slice(6), value);
  }
  return history;
}

export function setDailyEnergy(db: Db, date: LocalDate, level: EnergyLevel) {
  return setSetting(db, 'daily_energy', `${date}:${level}`);
}

export async function getDailyEnergy(db: Db, date: LocalDate) {
  const saved = await getSetting(db, 'daily_energy');
  return ENERGY_LEVELS.find((level) => saved === `${date}:${level}`) ?? null;
}

const BY_REASON: Record<Reason, Activity> = {
  loneliness: 'connect', phone: 'scroll', lowMood: 'tiny', anxiety: 'reflect',
  addiction: 'tiny', stuck: 'tiny', building: 'focus',
};

export function recommend(mood: Mood | null, energy: EnergyLevel | null, reasons: Reason[], history: History): Activity | null {
  const gentle = energy === 'low' || (mood !== null && mood <= 2);
  const helpful = [...history.keys()].filter((id): id is Activity => isActivity(id) && history.get(id) === 'helped');
  const candidates: Activity[] = gentle
    ? ['tiny', 'connect']
    : [...helpful, ...reasons.map((reason) => BY_REASON[reason]), mood && mood >= 4 ? 'focus' : 'tiny', ...STEPS];
  return candidates.find((id) => history.get(id) !== 'notHelpful') ?? null;
}
