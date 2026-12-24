import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppText } from '@/components/AppText';
import { ChoiceChips } from '@/components/ChoiceChips';
import { useDb } from '@/db/DbContext';
import { bumpData, useDbQuery } from '@/db/useDbQuery';
import { useLanguage } from '@/lib/i18n/useLanguage';
import { spacing } from '@/theme';

import { HOURS, REMINDERS, applyReminders, getReminders, saveReminders, type ReminderId, type ReminderPlan } from './schedule';

export function ReminderSettings() {
  const db = useDb();
  const { t } = useTranslation();
  const language = useLanguage();
  const [problem, setProblem] = useState<'denied' | 'failed' | null>(null);
  const { data } = useDbQuery('reminders', getReminders);
  const active = data !== undefined && REMINDERS.some((id) => data[id] !== null);

  // Reminders already waiting were written in the old language.
  useEffect(() => {
    if (active) void applyReminders(data).catch(() => undefined);
  }, [language, active, data]);

  const change = async (plan: ReminderPlan, id: ReminderId, value: string) => {
    try {
      setProblem((await saveReminders(db, { ...plan, [id]: value === 'off' ? null : Number(value) })) ? null : 'denied');
      bumpData();
    } catch {
      setProblem('failed');
    }
  };
  const time = (value: number) => new Intl.DateTimeFormat(language === 'en' ? 'en-IN' : 'hi-IN', { hour: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 0, 1, value)));

  return (
    <View style={{ gap: spacing.sm }}>
      <AppText variant="heading">{t('reminders.title')}</AppText>
      <AppText variant="caption" tone="muted">
        {t('reminders.body')}
      </AppText>
      {data
        ? REMINDERS.map((id) => (
            <View key={id} style={{ gap: spacing.xs }}>
              <AppText variant="label">{t(`reminders.names.${id}`)}</AppText>
              <ChoiceChips
                label={t(`reminders.names.${id}`)}
                options={[{ value: 'off', label: t('reminders.off') }, ...HOURS.map((value) => ({ value: String(value), label: time(value) }))]}
                value={data[id] === null ? 'off' : String(data[id])}
                onChange={(value) => void change(data, id, value)}
              />
            </View>
          ))
        : null}
      {problem ? (
        <AppText variant="bodyStrong" accessibilityLiveRegion="polite">
          {t(problem === 'denied' ? 'reminders.denied' : 'common.saveFailed')}
        </AppText>
      ) : null}
    </View>
  );
}
