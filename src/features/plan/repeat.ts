import { z } from 'zod';

import { isoWeekday, type LocalDate } from '@/lib/dates';

const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const ruleSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('once'), date: localDate }),
  z.object({ type: z.literal('daily') }),
  /** ISO weekdays, 1 = Monday ... 7 = Sunday. */
  z.object({ type: z.literal('weekly'), days: z.array(z.number().int().min(1).max(7)).min(1) }),
]);

export type RepeatRule = z.infer<typeof ruleSchema>;

export function serializeRepeatRule(rule: RepeatRule): string {
  return JSON.stringify(rule);
}

/** Returns null for missing or unreadable rules; such an action is simply never due. */
export function parseRepeatRule(text: string | null): RepeatRule | null {
  if (!text) return null;
  try {
    const parsed = ruleSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function isDueOn(rule: RepeatRule | null, date: LocalDate): boolean {
  if (!rule) return false;
  if (rule.type === 'once') return rule.date === date;
  if (rule.type === 'daily') return true;
  return rule.days.includes(isoWeekday(date));
}
