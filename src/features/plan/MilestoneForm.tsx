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
import { firstOfMonth, monthName, today, yearOf, type LocalDate } from '@/lib/dates';
import { optionalText, optionalWholeNumber, requiredText } from '@/lib/validation';

import { createMilestone, getGoal, getMilestone, updateMilestone } from './repo';
import { PlanLimitError, type Milestone, type YearGoal } from './types';

const schema = z.object({ title: requiredText(80), target: optionalWholeNumber, unit: optionalText(30) });
type Values = z.infer<typeof schema>;

/** The months a milestone can sit in: the rest of this year, or all of a later year. */
export function monthChoices(goalYear: number, now: LocalDate, keep?: LocalDate): LocalDate[] {
  const all = Array.from({ length: 12 }, (_, index) => `${goalYear}-${String(index + 1).padStart(2, '0')}-01`);
  const current = firstOfMonth(now);
  return all.filter((month) => goalYear !== yearOf(now) || month >= current || month === keep);
}

/** The month a new milestone starts in. */
export function defaultMonth(goalYear: number, now: LocalDate): LocalDate {
  return goalYear === yearOf(now) ? firstOfMonth(now) : `${goalYear}-01-01`;
}

interface Props {
  /** Milestone to edit; null for a new one. */
  id: string | null;
  goalId: string;
  onDone: () => void;
}

export function MilestoneForm({ id, goalId, onDone }: Props) {
  const { data } = useDbQuery(`milestone:${id ?? 'new'}:${goalId}`, async (db) => ({
    milestone: id ? await getMilestone(db, id) : null,
    goal: await getGoal(db, goalId),
  }));
  if (!data?.goal) return <Screen>{null}</Screen>;
  return <Form initial={data.milestone} goal={data.goal} onDone={onDone} />;
}

function Form({ initial, goal, onDone }: { initial: Milestone | null; goal: YearGoal; onDone: () => void }) {
  const db = useDb();
  const { t, i18n } = useTranslation();
  const now = today();
  const [month, setMonth] = useState<LocalDate>(initial?.month ?? defaultMonth(goal.year, now));
  const [problem, setProblem] = useState<'limit' | 'failed' | null>(null);
  const { control, handleSubmit } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: initial?.title ?? '',
      target: initial?.targetValue != null ? String(initial.targetValue) : '',
      unit: initial?.unit ?? '',
    },
  });

  const save = handleSubmit(async (values) => {
    const input = {
      yearGoalId: goal.id,
      month,
      title: values.title,
      targetValue: values.target === '' ? null : Number(values.target),
      unit: values.unit,
    };
    try {
      if (initial) await updateMilestone(db, initial.id, input);
      else await createMilestone(db, input);
      bumpData();
      onDone();
    } catch (error) {
      setProblem(error instanceof PlanLimitError ? 'limit' : 'failed');
    }
  });

  return (
    <Screen>
      <AppText tone="muted">{goal.title}</AppText>
      <AppText variant="label">{t('plan.milestoneForm.month')}</AppText>
      <ChoiceChips
        label={t('plan.milestoneForm.month')}
        options={monthChoices(goal.year, now, initial?.month).map((value) => ({ value, label: monthName(value, i18n.language) }))}
        value={month}
        onChange={setMonth}
      />
      <FormTextField control={control} name="title" label={t('plan.milestoneForm.name')} maxLength={80} testID="milestone-title" />
      <FormTextField
        control={control}
        name="target"
        label={t('plan.milestoneForm.target')}
        hint={t('plan.milestoneForm.targetHint')}
        keyboardType="number-pad"
        maxLength={5}
        testID="milestone-target"
      />
      <FormTextField
        control={control}
        name="unit"
        label={t('plan.milestoneForm.unit')}
        hint={t('plan.milestoneForm.unitHint')}
        maxLength={30}
        testID="milestone-unit"
      />
      {problem ? (
        <AppText variant="bodyStrong" accessibilityLiveRegion="polite" testID="milestone-problem">
          {problem === 'limit' ? t('plan.milestoneLimit') : t('common.saveFailed')}
        </AppText>
      ) : null}
      <Button label={t('common.save')} onPress={() => void save()} testID="milestone-save" />
    </Screen>
  );
}
