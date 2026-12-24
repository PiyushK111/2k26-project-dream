import { z } from 'zod';

import { getSetting, setSetting } from '@/db/settingsRepo';
import type { Db } from '@/db/types';
import i18n from '@/lib/i18n';

export const REMINDERS = ['checkin', 'practice', 'review'] as const;
export type ReminderId = (typeof REMINDERS)[number];
export const HOURS = [7, 9, 13, 18, 20, 22] as const;

const hour = z.number().int().min(0).max(23).nullable().catch(null).default(null);
const schema = z.object({ checkin: hour, practice: hour, review: hour });
export type ReminderPlan = z.infer<typeof schema>;
const NONE: ReminderPlan = { checkin: null, practice: null, review: null };
const CHANNEL = 'reminders';

/** Loaded only when needed: most people will never turn reminders on. */
// eslint-disable-next-line @typescript-eslint/no-require-imports -- a lazy import; Expo Go on Android complains if this loads at start
const notifications = async () => require('expo-notifications') as typeof import('expo-notifications');

/** Off until the person turns one on. Kept per phone, not backed up. */
export async function getReminders(db: Db): Promise<ReminderPlan> {
  const text = await getSetting(db, 'reminders');
  if (!text) return NONE;
  try {
    return schema.parse(JSON.parse(text));
  } catch {
    return NONE;
  }
}

export async function cancelReminders(): Promise<void> {
  try {
    await (await notifications()).cancelAllScheduledNotificationsAsync();
  } catch {
    // Not available here, so nothing was scheduled either.
  }
}

/** Puts the plan into effect in the current language. The words never name a mood, habit or faith. */
export async function applyReminders(plan: ReminderPlan): Promise<void> {
  const api = await notifications();
  await api.cancelAllScheduledNotificationsAsync();
  if (REMINDERS.every((id) => plan[id] === null)) return;
  await api.setNotificationChannelAsync(CHANNEL, { name: i18n.t('reminders.title'), importance: api.AndroidImportance.DEFAULT });
  for (const id of REMINDERS) {
    const at = plan[id];
    if (at === null) continue;
    await api.scheduleNotificationAsync({
      content: { title: 'Uday', body: i18n.t(`reminders.text.${id}`) },
      trigger: { type: api.SchedulableTriggerInputTypes.DAILY, hour: at, minute: 0, channelId: CHANNEL },
    });
  }
}

/** False when the phone does not allow notifications; nothing is changed then. */
export async function saveReminders(db: Db, plan: ReminderPlan): Promise<boolean> {
  if (REMINDERS.some((id) => plan[id] !== null)) {
    const api = await notifications();
    const { granted } = await api.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: false, allowBadge: false } });
    if (!granted) return false;
  }
  await applyReminders(plan);
  await setSetting(db, 'reminders', JSON.stringify(plan));
  return true;
}
