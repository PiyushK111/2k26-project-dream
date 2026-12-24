import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ChoiceChips } from '@/components/ChoiceChips';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useDb } from '@/db/DbContext';
import { bumpData, useDbQuery } from '@/db/useDbQuery';

import { DoctorWarning } from './DoctorWarning';
import { RECOVERY_TYPES, getRecoveryGoal, needsDoctorWarning, saveRecoveryGoal, setAsideRecoveryGoal, type RecoveryGoal, type RecoveryMode, type RecoveryType } from './repo';

const lines = (text: string): string[] => text.split('\n').map((line) => line.trim()).filter(Boolean).slice(0, 10);

export function RecoveryForm({ id, onDone }: { id: string | null; onDone: () => void }) {
  const { data } = useDbQuery(`recovery-goal:${id ?? 'new'}`, async (db) => (id ? getRecoveryGoal(db, id) : null));
  if (data === undefined) return <Screen>{null}</Screen>;
  return <Form initial={data} onDone={onDone} />;
}

function Form({ initial, onDone }: { initial: RecoveryGoal | null; onDone: () => void }) {
  const db = useDb();
  const { t } = useTranslation();
  const [type, setType] = useState<RecoveryType | ''>(initial?.type ?? '');
  const [name, setName] = useState(initial?.name ?? '');
  const [mode, setMode] = useState<RecoveryMode>(initial?.mode ?? 'reduce');
  const [reasons, setReasons] = useState(initial?.reasons.join('\n') ?? '');
  const [triggers, setTriggers] = useState(initial?.triggers.join('\n') ?? '');
  const [replacements, setReplacements] = useState(initial?.replacements.join('\n') ?? '');
  const [minutes, setMinutes] = useState(initial?.dailyMinutes?.toString() ?? '');
  const [cost, setCost] = useState(initial?.dailyCost?.toString() ?? '');
  const [problem, setProblem] = useState<string | null>(null);

  const run = async (task: () => Promise<unknown>) => {
    try {
      await task();
      bumpData();
      onDone();
    } catch {
      setProblem(t('common.saveFailed'));
    }
  };

  const save = () => {
    if (type === '' || (type === 'other' && !name.trim())) return setProblem(t('form.required'));
    const costText = cost.trim().replace(',', '.');
    if (!/^\d{0,4}$/.test(minutes.trim()) || Number(minutes) > 1440 || !/^(\d{0,7}(\.\d{1,2})?)$/.test(costText)) {
      return setProblem(t('form.invalidNumber'));
    }
    void run(() =>
      saveRecoveryGoal(db, initial?.id ?? null, {
        type,
        name: type === 'other' ? name : null,
        mode,
        reasons: lines(reasons),
        triggers: lines(triggers),
        replacements: lines(replacements),
        dailyMinutes: minutes.trim() ? Number(minutes) : null,
        dailyCost: costText ? Number(costText) : null,
      }),
    );
  };

  return (
    <Screen>
      <AppText variant="label">{t('recovery.form.type')}</AppText>
      <ChoiceChips
        label={t('recovery.form.type')}
        options={RECOVERY_TYPES.map((value) => ({ value, label: t(`recovery.types.${value}`) }))}
        value={type}
        onChange={(value) => setType(value)}
      />
      {type !== '' && needsDoctorWarning(type) ? <DoctorWarning /> : null}
      {type === 'other' ? <TextField label={t('recovery.form.name')} value={name} onChangeText={setName} maxLength={60} testID="recovery-name" /> : null}
      <AppText variant="label">{t('recovery.form.mode')}</AppText>
      <ChoiceChips
        label={t('recovery.form.mode')}
        options={(['reduce', 'quit'] as const).map((value) => ({ value, label: t(`recovery.modes.${value}`) }))}
        value={mode}
        onChange={setMode}
      />
      <TextField label={t('recovery.form.reasons')} hint={t('recovery.form.reasonsHint')} value={reasons} onChangeText={setReasons} multiline maxLength={600} testID="recovery-reasons" />
      <TextField label={t('recovery.form.triggers')} hint={t('recovery.form.triggersHint')} value={triggers} onChangeText={setTriggers} multiline maxLength={600} testID="recovery-triggers" />
      <TextField label={t('recovery.form.replacements')} hint={t('recovery.form.replacementsHint')} value={replacements} onChangeText={setReplacements} multiline maxLength={600} testID="recovery-replacements" />
      <TextField label={t('recovery.form.minutes')} value={minutes} onChangeText={setMinutes} keyboardType="number-pad" maxLength={4} testID="recovery-minutes" />
      <TextField label={t('recovery.form.cost')} value={cost} onChangeText={setCost} keyboardType="decimal-pad" maxLength={10} testID="recovery-cost" />
      {problem ? (
        <AppText variant="bodyStrong" accessibilityLiveRegion="polite">
          {problem}
        </AppText>
      ) : null}
      <Button label={t('common.save')} onPress={save} testID="recovery-save" />
      {initial ? <Button variant="quiet" label={t('recovery.stop')} onPress={() => void run(() => setAsideRecoveryGoal(db, initial.id))} testID="recovery-stop" /> : null}
    </Screen>
  );
}
