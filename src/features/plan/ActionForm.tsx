import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ChoiceChips } from '@/components/ChoiceChips';
import { MultiChips } from '@/components/MultiChips';
import { Screen } from '@/components/Screen';
import { FormTextField } from '@/components/TextField';
import { useDb } from '@/db/DbContext';
import { bumpData, useDbQuery } from '@/db/useDbQuery';
import { today } from '@/lib/dates';
import { optionalText, requiredText } from '@/lib/validation';

import type { RepeatRule } from './repeat';
import { createAction, getAction, removeAction, updateAction } from './repo';
import { TIMES_OF_DAY, type Action, type TimeOfDay } from './types';

export const DURATIONS = [2, 5, 10, 20, 30, 45, 60] as const;
const WEEKDAYS = ['1', '2', '3', '4', '5', '6', '7'] as const;
type Weekday = (typeof WEEKDAYS)[number];

const schema = z.object({ title: requiredText(80), tiny: optionalText(80) });
type Values = z.infer<typeof schema>;

interface Props {
  /** Action to edit; null for a new one. */
  id: string | null;
  /** Milestone a new action belongs to; null for a standalone action. */
  milestoneId: string | null;
  onDone: () => void;
}

export function ActionForm({ id, milestoneId, onDone }: Props) {
  const { data } = useDbQuery(`action:${id ?? 'new'}`, async (db) => (id ? getAction(db, id) : null));
  if (data === undefined) return <Screen>{null}</Screen>;
  return <Form initial={data} milestoneId={data?.milestoneId ?? milestoneId} onDone={onDone} />;
}

function Form({ initial, milestoneId, onDone }: { initial: Action | null; milestoneId: string | null; onDone: () => void }) {
  const db = useDb();
  const { t } = useTranslation();
  const rule = initial?.repeatRule ?? null;
  const [duration, setDuration] = useState(initial?.durationMin != null ? String(initial.durationMin) : '');
  const [time, setTime] = useState<TimeOfDay | 'any'>(initial?.timeOfDay ?? 'any');
  const [repeat, setRepeat] = useState<RepeatRule['type']>(rule?.type ?? 'once');
  const [days, setDays] = useState<Weekday[]>(
    rule?.type === 'weekly' ? WEEKDAYS.filter((day) => rule.days.includes(Number(day))) : [],
  );
  const [daysMissing, setDaysMissing] = useState(false);
  const [failed, setFailed] = useState(false);
  const { control, handleSubmit } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { title: initial?.title ?? '', tiny: initial?.tinyVersion ?? '' },
  });

  const save = handleSubmit(async (values) => {
    if (repeat === 'weekly' && days.length === 0) return setDaysMissing(true);
    const repeatRule: RepeatRule =
      repeat === 'daily'
        ? { type: 'daily' }
        : repeat === 'weekly'
          ? { type: 'weekly', days: days.map(Number).sort() }
          : { type: 'once', date: rule?.type === 'once' ? rule.date : today() };
    const input = {
      milestoneId,
      title: values.title,
      tinyVersion: values.tiny,
      durationMin: duration === '' ? null : Number(duration),
      timeOfDay: time === 'any' ? null : time,
      repeatRule,
    };
    try {
      if (initial) await updateAction(db, initial.id, input);
      else await createAction(db, input);
      bumpData();
      onDone();
    } catch {
      setFailed(true);
    }
  });

  const remove = async () => {
    if (!initial) return;
    try {
      await removeAction(db, initial.id);
      bumpData();
      onDone();
    } catch {
      setFailed(true);
    }
  };

  return (
    <Screen>
      <FormTextField control={control} name="title" label={t('plan.actionForm.name')} maxLength={80} testID="action-title" />
      <FormTextField
        control={control}
        name="tiny"
        label={t('plan.actionForm.tiny')}
        hint={t('plan.actionForm.tinyHint')}
        maxLength={80}
        testID="action-tiny"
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
      <AppText variant="label">{t('plan.actionForm.time')}</AppText>
      <ChoiceChips
        label={t('plan.actionForm.time')}
        options={[
          { value: 'any' as const, label: t('plan.actionForm.anyTime') },
          ...TIMES_OF_DAY.map((value) => ({ value, label: t(`today.time.${value}`) })),
        ]}
        value={time}
        onChange={setTime}
      />
      <AppText variant="label">{t('plan.actionForm.repeat')}</AppText>
      <ChoiceChips
        label={t('plan.actionForm.repeat')}
        options={(['once', 'daily', 'weekly'] as const).map((value) => ({ value, label: t(`plan.repeat.${value}`) }))}
        value={repeat}
        onChange={setRepeat}
      />
      {repeat === 'weekly' ? (
        <>
          <AppText variant="label">{t('plan.actionForm.days')}</AppText>
          <MultiChips
            label={t('plan.actionForm.days')}
            options={WEEKDAYS.map((value) => ({ value, label: t(`plan.weekdays.${value}`) }))}
            values={days}
            onChange={(next) => {
              setDays(next);
              setDaysMissing(false);
            }}
          />
          {daysMissing ? (
            <AppText variant="bodyStrong" accessibilityLiveRegion="polite">
              {t('plan.actionForm.daysRequired')}
            </AppText>
          ) : null}
        </>
      ) : null}
      {failed ? <AppText variant="bodyStrong">{t('common.saveFailed')}</AppText> : null}
      <Button label={t('common.save')} onPress={() => void save()} testID="action-save" />
      {initial ? <Button variant="quiet" label={t('plan.actionForm.remove')} onPress={() => void remove()} testID="action-remove" /> : null}
    </Screen>
  );
}
