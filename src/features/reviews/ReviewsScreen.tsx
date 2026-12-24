import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ChoiceChips } from '@/components/ChoiceChips';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useDb } from '@/db/DbContext';
import { bumpData, useDbQuery } from '@/db/useDbQuery';
import { getTotals } from '@/features/progress/repo';
import { useToday } from '@/features/today/useToday';
import { dayLabel, monthName, yearOf, type LocalDate } from '@/lib/dates';
import { useLanguage } from '@/lib/i18n/useLanguage';

import { PERIODS, getReview, listReviews, periodStart, saveReview, type Period, type Review } from './repo';

function periodLabel(period: Period, start: LocalDate, language: string): string {
  if (period === 'day') return dayLabel(start, language);
  return period === 'month' ? `${monthName(start, language)} ${yearOf(start)}` : String(yearOf(start));
}

export function ReviewsScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const date = useToday();
  const [period, setPeriod] = useState<Period>('day');
  const start = periodStart(period, date);
  const { data } = useDbQuery(`review:${period}:${start}:${date}`, async (db) => ({
    current: await getReview(db, period, start),
    earlier: await listReviews(db, period, start),
    totals: await getTotals(db, start, date),
  }));

  return (
    <Screen>
      <ChoiceChips label={t('reviews.title')} options={PERIODS.map((value) => ({ value, label: t(`reviews.periods.${value}`) }))} value={period} onChange={setPeriod} />
      <AppText variant="heading">{periodLabel(period, start, language)}</AppText>
      {data ? (
        <>
          <AppText tone="muted">{t('reviews.soFar', { count: data.totals.actions })}</AppText>
          <Form key={`${period}:${start}`} initial={data.current ?? { period, start, worked: '', hard: '', change: '' }} />
          {data.earlier.map((review) => (
            <Card key={review.start}>
              <AppText variant="label">{periodLabel(period, review.start, language)}</AppText>
              {(['worked', 'hard', 'change'] as const).map((field) =>
                review[field] ? (
                  <AppText key={field}>
                    {t(`reviews.${field}`)} {review[field]}
                  </AppText>
                ) : null,
              )}
            </Card>
          ))}
        </>
      ) : null}
    </Screen>
  );
}

function Form({ initial }: { initial: Review }) {
  const db = useDb();
  const { t } = useTranslation();
  const [review, setReview] = useState(initial);
  const [message, setMessage] = useState<string | null>(null);
  const save = async () => {
    try {
      await saveReview(db, review);
      bumpData();
      setMessage(t('reviews.saved'));
    } catch {
      setMessage(t('common.saveFailed'));
    }
  };
  return (
    <>
      {(['worked', 'hard', 'change'] as const).map((field) => (
        <TextField key={field} label={t(`reviews.${field}`)} value={review[field]} onChangeText={(value) => setReview({ ...review, [field]: value })} multiline maxLength={2000} testID={`review-${field}`} />
      ))}
      <Button label={t('common.save')} onPress={() => void save()} testID="review-save" />
      {message ? (
        <AppText variant="bodyStrong" accessibilityLiveRegion="polite">
          {message}
        </AppText>
      ) : null}
    </>
  );
}
