import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useDb } from '@/db/DbContext';
import { bumpData, useDbQuery } from '@/db/useDbQuery';
import { useToday } from '@/features/today/useToday';

import { DoctorWarning } from './DoctorWarning';
import { getRecoveryStats, listRecoveryGoals, logUsage, needsDoctorWarning, tracksTime, type RecoveryGoal, type RecoveryStats } from './repo';
import { useGoalName } from './useGoalName';

interface Props {
  onEdit: (id: string | null) => void;
  onUrge: (id: string) => void;
  onLapse: (id: string) => void;
}

export function RecoveryScreen({ onEdit, onUrge, onLapse }: Props) {
  const { t } = useTranslation();
  const date = useToday();
  const { data } = useDbQuery(`recovery:${date}`, async (db) => {
    const goals = await listRecoveryGoals(db);
    return Promise.all(goals.map(async (goal) => ({ goal, stats: await getRecoveryStats(db, goal, date) })));
  });
  if (!data) return <Screen>{null}</Screen>;
  return (
    <Screen>
      <AppText tone={data.length ? 'muted' : 'default'}>{t('recovery.intro')}</AppText>
      {data.map(({ goal, stats }) => (
        <GoalCard key={goal.id} goal={goal} stats={stats} date={date} onEdit={onEdit} onUrge={onUrge} onLapse={onLapse} />
      ))}
      <Button variant={data.length ? 'quiet' : 'primary'} label={t('recovery.add')} onPress={() => onEdit(null)} testID="recovery-add" />
      <AppText variant="caption" tone="muted">
        {t('recovery.needHelp')}
      </AppText>
    </Screen>
  );
}

function GoalCard({ goal, stats, date, onEdit, onUrge, onLapse }: Props & { goal: RecoveryGoal; stats: RecoveryStats; date: string }) {
  const db = useDb();
  const { t } = useTranslation();
  const nameOf = useGoalName();
  const [minutes, setMinutes] = useState('');
  const [error, setError] = useState<string | null>(null);

  const saveMinutes = async () => {
    const value = Number(minutes);
    if (!/^\d{1,4}$/.test(minutes) || value > 1440) return setError(t('form.invalidNumber'));
    try {
      await logUsage(db, goal.id, date, value);
      setMinutes('');
      setError(null);
      bumpData();
    } catch {
      setError(t('common.saveFailed'));
    }
  };

  return (
    <Card testID={`recovery-${goal.id}`}>
      <AppText variant="heading">{nameOf(goal)}</AppText>
      <AppText variant="caption" tone="muted">
        {t(`recovery.modes.${goal.mode}`)}
      </AppText>
      <AppText variant="bodyStrong">
        {goal.mode === 'quit' ? t('recovery.stats.days', { count: stats.daysFree }) : t('recovery.stats.began', { count: stats.daysSinceStart })}
      </AppText>
      <AppText>{t('recovery.stats.urges', { count: stats.urgesRiddenOut })}</AppText>
      {stats.minutesRegained ? <AppText>{t('recovery.stats.time', { hours: Math.round(stats.minutesRegained / 6) / 10 })}</AppText> : null}
      {stats.moneyKept ? <AppText>{t('recovery.stats.money', { amount: stats.moneyKept })}</AppText> : null}
      <AppText variant="caption" tone="muted">
        {t('recovery.stats.note')}
      </AppText>
      {needsDoctorWarning(goal.type) ? <DoctorWarning /> : null}
      <Button variant="sunrise" label={t('recovery.urge')} onPress={() => onUrge(goal.id)} testID={`urge-${goal.id}`} />
      <Button variant="quiet" label={t('recovery.lapse')} onPress={() => onLapse(goal.id)} testID={`lapse-${goal.id}`} />
      {tracksTime(goal.type) ? (
        <>
          {stats.minutesToday !== null ? <AppText>{t('recovery.time.saved', { count: stats.minutesToday })}</AppText> : null}
          <TextField
            label={t('recovery.time.label')}
            hint={t('recovery.time.hint')}
            value={minutes}
            onChangeText={setMinutes}
            keyboardType="number-pad"
            maxLength={4}
            error={error}
            testID={`minutes-${goal.id}`}
          />
          <Button variant="secondary" label={t('recovery.logTime')} onPress={() => void saveMinutes()} testID={`save-minutes-${goal.id}`} />
        </>
      ) : null}
      <Button variant="quiet" label={t('recovery.edit')} accessibilityLabel={`${t('recovery.edit')}: ${nameOf(goal)}`} onPress={() => onEdit(goal.id)} testID={`edit-${goal.id}`} />
    </Card>
  );
}
