import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { ChoiceChips } from '@/components/ChoiceChips';
import { Screen } from '@/components/Screen';
import { useDbQuery } from '@/db/useDbQuery';
import { useToday } from '@/features/today/useToday';
import { addDays } from '@/lib/dates';

import { MoodChart } from './MoodChart';
import { MIN_DAYS, findPatterns, getMoodDays, getTotals } from './repo';

export function ProgressScreen() {
  const { t } = useTranslation();
  const date = useToday();
  const [range, setRange] = useState<'7' | '30'>('7');
  const from = addDays(date, 1 - Number(range));
  const { data } = useDbQuery(`progress:${from}:${date}`, async (db) => ({
    totals: await getTotals(db, from, date),
    moods: await getMoodDays(db, from, date),
    patterns: await findPatterns(db, date),
  }));
  return (
    <Screen>
      <ChoiceChips label={t('progress.title')} options={[{ value: '7', label: t('progress.week') }, { value: '30', label: t('progress.month') }]} value={range} onChange={setRange} />
      {data ? (
        <>
          <Card>
            <AppText variant="heading">{data.totals.activeDays > 0 ? t('progress.activeDays', { count: data.totals.activeDays, total: range }) : t('progress.beginning')}</AppText>
            {data.totals.actions > 0 ? <AppText>{t('progress.actions', { count: data.totals.actions })}</AppText> : null}
            {data.totals.practiceSessions > 0 ? (
              <AppText>
                {data.totals.practiceMinutes > 0
                  ? t('progress.practice', { count: data.totals.practiceMinutes })
                  : t('progress.shortPractice')}
              </AppText>
            ) : null}
            {data.totals.games > 0 ? <AppText>{t('progress.games', { count: data.totals.games })}</AppText> : null}
            {data.totals.guidedDays > 0 ? <AppText>{t('progress.guidedDays', { count: data.totals.guidedDays })}</AppText> : null}
            {data.totals.urgesRiddenOut > 0 ? <AppText>{t('progress.urges', { count: data.totals.urgesRiddenOut })}</AppText> : null}
            {data.totals.lessons > 0 ? <AppText>{t('progress.lessons', { count: data.totals.lessons })}</AppText> : null}
            <AppText variant="caption" tone="muted">
              {t('progress.kind')}
            </AppText>
          </Card>
          <AppText variant="heading">{t('progress.moodTitle')}</AppText>
          <MoodChart key={range} days={data.moods} />
          <AppText variant="heading">{t('progress.patternsTitle')}</AppText>
          {data.patterns.patterns.map((pattern) => (
            <AppText key={pattern.kind === 'action' ? pattern.title : pattern.kind}>
              {pattern.kind === 'action' ? t('progress.pattern.action', { title: pattern.title }) : t(`progress.pattern.${pattern.kind}`)}
            </AppText>
          ))}
          <AppText variant="caption" tone="muted">
            {!data.patterns.enoughDays
              ? t('progress.patternsWait', { count: MIN_DAYS })
              : data.patterns.patterns.length > 0
                ? t('progress.patternsNote')
                : t('progress.patternsNone')}
          </AppText>
        </>
      ) : null}
    </Screen>
  );
}
