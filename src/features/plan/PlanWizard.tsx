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
import { monthName, today, yearOf } from '@/lib/dates';
import { optionalText, optionalWholeNumber, requiredText } from '@/lib/validation';

import { DURATIONS } from './ActionForm';
import { defaultMonth } from './MilestoneForm';
import { PLAN_YEARS } from './PlanScreen';
import { countOpenGoals, createAction, createGoal, createMilestone, getVision, saveVision } from './repo';
import { MAX_GOALS_PER_YEAR, PlanLimitError, type LifeArea, type Vision } from './types';

/** Starting points the person can pick and then reword. Each is also a life area. */
const TEMPLATES = {
  health: { target: 12, duration: 10 },
  mind: { target: 15, duration: 30 },
  relationships: { target: 4, duration: 5 },
  work: { target: 10, duration: 20 },
} as const satisfies Partial<Record<LifeArea, { target: number; duration: number }>>;
type TemplateKey = keyof typeof TEMPLATES;
const TEMPLATE_KEYS = Object.keys(TEMPLATES) as TemplateKey[];

const schema = z.object({
  vision: requiredText(300),
  goalTitle: requiredText(80),
  why: optionalText(200),
  success: optionalText(200),
  milestoneTitle: requiredText(80),
  target: optionalWholeNumber,
  unit: optionalText(30),
  actionTitle: requiredText(80),
  tiny: optionalText(80),
});
type Values = z.infer<typeof schema>;

const STEPS = ['vision', 'goal', 'milestone', 'action'] as const;
const STEP_FIELDS: Record<(typeof STEPS)[number], (keyof Values)[]> = {
  vision: ['vision'],
  goal: ['goalTitle', 'why', 'success'],
  milestone: ['milestoneTitle', 'target', 'unit'],
  action: ['actionTitle', 'tiny'],
};

/** Guided path from "who do I want to become" down to one small step for today. */
export function PlanWizard({ onDone }: { onDone: () => void }) {
  const { data } = useDbQuery('vision', getVision);
  if (data === undefined) return <Screen>{null}</Screen>;
  return <Wizard existing={data} onDone={onDone} />;
}

function Wizard({ existing, onDone }: { existing: Vision | null; onDone: () => void }) {
  const db = useDb();
  const { t, i18n } = useTranslation();
  const now = today();
  const thisYear = yearOf(now);

  const [stepIndex, setStepIndex] = useState(0);
  const [template, setTemplate] = useState<TemplateKey | ''>('');
  const [year, setYear] = useState(thisYear);
  const [duration, setDuration] = useState('');
  const [repeat, setRepeat] = useState<'once' | 'daily'>('daily');
  const [problem, setProblem] = useState<'limit' | 'failed' | null>(null);

  const { control, handleSubmit, setValue, trigger } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      vision: existing?.statement ?? '',
      goalTitle: '',
      why: '',
      success: '',
      milestoneTitle: '',
      target: '',
      unit: '',
      actionTitle: '',
      tiny: '',
    },
  });

  const step = STEPS[stepIndex] ?? 'vision';
  const month = defaultMonth(year, now);

  const applyTemplate = (key: TemplateKey) => {
    setTemplate(key);
    setValue('vision', t(`plan.wizard.templates.${key}.vision`));
    setValue('goalTitle', t(`plan.wizard.templates.${key}.goal`));
    setValue('why', t(`plan.wizard.templates.${key}.why`));
    setValue('success', t(`plan.wizard.templates.${key}.success`));
    setValue('milestoneTitle', t(`plan.wizard.templates.${key}.milestone`));
    setValue('target', String(TEMPLATES[key].target));
    setValue('unit', t(`plan.wizard.templates.${key}.unit`));
    setValue('actionTitle', t(`plan.wizard.templates.${key}.action`));
    setValue('tiny', t(`plan.wizard.templates.${key}.tiny`));
    setDuration(String(TEMPLATES[key].duration));
  };

  const next = async () => {
    if (!(await trigger(STEP_FIELDS[step]))) return;
    if (step === 'goal' && (await countOpenGoals(db, year)) >= MAX_GOALS_PER_YEAR) return setProblem('limit');
    setProblem(null);
    setStepIndex(stepIndex + 1);
  };

  const finish = handleSubmit(async (values) => {
    const lifeArea: LifeArea | null = template === '' ? null : template;
    try {
      await db.withTransactionAsync(async () => {
        const areas = new Set<LifeArea>(existing?.lifeAreas ?? []);
        if (lifeArea) areas.add(lifeArea);
        await saveVision(db, { statement: values.vision, lifeAreas: [...areas] });
        const goalId = await createGoal(db, {
          year,
          title: values.goalTitle,
          why: values.why,
          successCriteria: values.success,
          lifeArea,
        });
        const milestoneId = await createMilestone(db, {
          yearGoalId: goalId,
          month,
          title: values.milestoneTitle,
          targetValue: values.target === '' ? null : Number(values.target),
          unit: values.unit,
        });
        await createAction(db, {
          milestoneId,
          title: values.actionTitle,
          tinyVersion: values.tiny,
          durationMin: duration === '' ? null : Number(duration),
          repeatRule: repeat === 'daily' ? { type: 'daily' } : { type: 'once', date: now },
        });
      });
      bumpData();
      onDone();
    } catch (error) {
      setProblem(error instanceof PlanLimitError ? 'limit' : 'failed');
    }
  });

  const years = Array.from({ length: PLAN_YEARS }, (_, index) => thisYear + index);

  return (
    <Screen>
      <AppText variant="caption" tone="muted">
        {t('plan.wizard.stepOf', { current: stepIndex + 1, total: STEPS.length })}
      </AppText>

      {step === 'vision' ? (
        <>
          <AppText variant="title">{t('plan.wizard.visionTitle')}</AppText>
          <AppText tone="muted">{t('plan.wizard.templatesLabel')}</AppText>
          <ChoiceChips
            label={t('plan.wizard.templatesLabel')}
            options={TEMPLATE_KEYS.map((key) => ({ value: key, label: t(`plan.areas.${key}`) }))}
            value={template}
            onChange={(key) => {
              if (key !== '') applyTemplate(key);
            }}
          />
          <FormTextField
            control={control}
            name="vision"
            label={t('plan.visionForm.label')}
            hint={t('plan.visionForm.hint')}
            multiline
            maxLength={300}
            testID="wizard-vision"
          />
        </>
      ) : null}

      {step === 'goal' ? (
        <>
          <AppText variant="title">{t('plan.wizard.goalTitle')}</AppText>
          <ChoiceChips
            label={t('plan.yearLabel')}
            options={years.map((value) => ({ value: String(value), label: String(value) }))}
            value={String(year)}
            onChange={(value) => {
              setYear(Number(value));
              setProblem(null);
            }}
          />
          <FormTextField control={control} name="goalTitle" label={t('plan.goalForm.name')} maxLength={80} testID="wizard-goal" />
          <FormTextField control={control} name="why" label={t('plan.goalForm.why')} multiline maxLength={200} testID="wizard-why" />
          <FormTextField control={control} name="success" label={t('plan.goalForm.success')} multiline maxLength={200} testID="wizard-success" />
        </>
      ) : null}

      {step === 'milestone' ? (
        <>
          <AppText variant="title">{t('plan.wizard.milestoneTitle', { month: monthName(month, i18n.language) })}</AppText>
          <FormTextField control={control} name="milestoneTitle" label={t('plan.milestoneForm.name')} maxLength={80} testID="wizard-milestone" />
          <FormTextField
            control={control}
            name="target"
            label={t('plan.milestoneForm.target')}
            hint={t('plan.milestoneForm.targetHint')}
            keyboardType="number-pad"
            maxLength={5}
            testID="wizard-target"
          />
          <FormTextField
            control={control}
            name="unit"
            label={t('plan.milestoneForm.unit')}
            hint={t('plan.milestoneForm.unitHint')}
            maxLength={30}
            testID="wizard-unit"
          />
        </>
      ) : null}

      {step === 'action' ? (
        <>
          <AppText variant="title">{t('plan.wizard.actionTitle')}</AppText>
          <FormTextField control={control} name="actionTitle" label={t('plan.actionForm.name')} maxLength={80} testID="wizard-action" />
          <FormTextField
            control={control}
            name="tiny"
            label={t('plan.actionForm.tiny')}
            hint={t('plan.actionForm.tinyHint')}
            maxLength={80}
            testID="wizard-tiny"
          />
          <AppText variant="label">{t('plan.actionForm.duration')}</AppText>
          <ChoiceChips
            label={t('plan.actionForm.duration')}
            options={[
              { value: '', label: t('plan.actionForm.noDuration') },
              ...DURATIONS.map((value) => ({ value: String(value), label: t('today.minutes', { count: value }) })),
            ]}
            value={duration}
            onChange={setDuration}
          />
          <AppText variant="label">{t('plan.actionForm.repeat')}</AppText>
          <ChoiceChips
            label={t('plan.actionForm.repeat')}
            options={(['daily', 'once'] as const).map((value) => ({ value, label: t(`plan.repeat.${value}`) }))}
            value={repeat}
            onChange={setRepeat}
          />
        </>
      ) : null}

      {problem ? (
        <AppText variant="bodyStrong" accessibilityLiveRegion="polite" testID="wizard-problem">
          {problem === 'limit' ? t('plan.goalLimit', { year }) : t('common.saveFailed')}
        </AppText>
      ) : null}

      {step === 'action' ? (
        <Button label={t('plan.wizard.finish')} onPress={() => void finish()} testID="wizard-finish" />
      ) : (
        <Button label={t('common.continue')} onPress={() => void next()} testID="wizard-next" />
      )}
      {stepIndex > 0 ? (
        <Button
          variant="quiet"
          label={t('common.back')}
          onPress={() => {
            setProblem(null);
            setStepIndex(stepIndex - 1);
          }}
          testID="wizard-back"
        />
      ) : null}
    </Screen>
  );
}
