import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ChoiceChips } from '@/components/ChoiceChips';
import { Screen } from '@/components/Screen';
import { FormTextField } from '@/components/TextField';
import { useDb } from '@/db/DbContext';
import { bumpData, useDbQuery } from '@/db/useDbQuery';
import { useProfile } from '@/features/profile/store';
import { today, yearOf } from '@/lib/dates';
import { optionalText, requiredText } from '@/lib/validation';

import { PLAN_YEARS } from './PlanScreen';
import { createGoal, getGoal, setGoalStatus, updateGoal } from './repo';
import { GOAL_STATUSES, PlanLimitError, lifeAreasFor, type GoalStatus, type LifeArea, type YearGoal } from './types';

const schema = z.object({ title: requiredText(80), why: optionalText(200), success: optionalText(200) });
type Values = z.infer<typeof schema>;

interface Props {
  /** Goal to edit; null for a new one. */
  id: string | null;
  /** Year a new goal starts in. */
  year: number;
  onDone: () => void;
}

export function GoalForm({ id, year, onDone }: Props) {
  const { data } = useDbQuery(`goal:${id ?? 'new'}`, async (db) => (id ? getGoal(db, id) : null));
  if (data === undefined) return <Screen>{null}</Screen>;
  return <Form initial={data} startYear={year} onDone={onDone} />;
}

function Form({ initial, startYear, onDone }: { initial: YearGoal | null; startYear: number; onDone: () => void }) {
  const db = useDb();
  const { t } = useTranslation();
  const faithPractice = useProfile((state) => state.faithPractice);
  const [year, setYear] = useState(initial?.year ?? startYear);
  const [area, setArea] = useState<LifeArea | ''>(initial?.lifeArea ?? '');
  const [status, setStatus] = useState<GoalStatus>(initial?.status ?? 'active');
  const [problem, setProblem] = useState<'limit' | 'failed' | null>(null);
  const { control, handleSubmit } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { title: initial?.title ?? '', why: initial?.why ?? '', success: initial?.successCriteria ?? '' },
  });

  const thisYear = yearOf(today());
  const years = Array.from(new Set([...Array.from({ length: PLAN_YEARS }, (_, index) => thisYear + index), year])).sort();

  const save = handleSubmit(async (values) => {
    const input = { year, title: values.title, why: values.why, successCriteria: values.success, lifeArea: area === '' ? null : area };
    try {
      await db.withTransactionAsync(async () => {
        if (initial) {
          await updateGoal(db, initial.id, input);
          if (status !== initial.status) await setGoalStatus(db, initial.id, status);
        } else {
          await createGoal(db, input);
        }
      });
      bumpData();
      onDone();
    } catch (error) {
      setProblem(error instanceof PlanLimitError ? 'limit' : 'failed');
    }
  });

  return (
    <Screen>
      <AppText variant="label">{t('plan.yearLabel')}</AppText>
      <ChoiceChips
        label={t('plan.yearLabel')}
        options={years.map((value) => ({ value: String(value), label: String(value) }))}
        value={String(year)}
        onChange={(value) => setYear(Number(value))}
      />
      <FormTextField control={control} name="title" label={t('plan.goalForm.name')} maxLength={80} testID="goal-title" />
      <FormTextField control={control} name="why" label={t('plan.goalForm.why')} multiline maxLength={200} testID="goal-why" />
      <FormTextField control={control} name="success" label={t('plan.goalForm.success')} multiline maxLength={200} testID="goal-success" />
      <AppText variant="label">{t('plan.goalForm.area')}</AppText>
      <ChoiceChips
        label={t('plan.goalForm.area')}
        options={lifeAreasFor(faithPractice).map((value) => ({ value, label: t(`plan.areas.${value}`) }))}
        value={area}
        onChange={setArea}
      />
      {initial ? (
        <>
          <AppText variant="label">{t('plan.goalForm.status')}</AppText>
          <ChoiceChips
            label={t('plan.goalForm.status')}
            options={GOAL_STATUSES.map((value) => ({ value, label: t(`plan.status.${value}`) }))}
            value={status}
            onChange={setStatus}
          />
        </>
      ) : null}
      {problem ? (
        <AppText variant="bodyStrong" accessibilityLiveRegion="polite" testID="goal-problem">
          {problem === 'limit' ? t('plan.goalLimit', { year }) : t('common.saveFailed')}
        </AppText>
      ) : null}
      <Button label={t('common.save')} onPress={() => void save()} testID="goal-save" />
    </Screen>
  );
}
