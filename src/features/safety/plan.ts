import { z } from 'zod';

import { getSetting, setSetting } from '@/db/settingsRepo';
import type { Db } from '@/db/types';

export const SAFETY_FIELDS = ['signs', 'helps', 'people', 'safeSpace', 'reasons'] as const;
export type SafetyField = (typeof SAFETY_FIELDS)[number];

const field = z.string().max(1000).catch('');
const schema = z.object({ signs: field, helps: field, people: field, safeSpace: field, reasons: field });
export type SafetyPlan = z.infer<typeof schema>;

const EMPTY: SafetyPlan = { signs: '', helps: '', people: '', safeSpace: '', reasons: '' };

/** Kept in the device-only settings table, which sync never reads. */
export async function getSafetyPlan(db: Db): Promise<SafetyPlan> {
  const text = await getSetting(db, 'safety_plan');
  if (!text) return EMPTY;
  try {
    const parsed = schema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : EMPTY;
  } catch {
    return EMPTY;
  }
}

export async function saveSafetyPlan(db: Db, plan: SafetyPlan): Promise<void> {
  await setSetting(db, 'safety_plan', JSON.stringify(plan));
}
