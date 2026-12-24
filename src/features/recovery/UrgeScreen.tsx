import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ChoiceChips } from '@/components/ChoiceChips';
import { Screen } from '@/components/Screen';
import { useDb } from '@/db/DbContext';
import { bumpData, useDbQuery } from '@/db/useDbQuery';
import { NumberHunt } from '@/features/games/NumberHunt';
import { BreatheScreen } from '@/features/help/BreatheScreen';
import { dialable, useTrustedContact } from '@/features/help/trustedContact';
import { clockText, useElapsed } from '@/lib/useElapsed';

import { DoctorWarning } from './DoctorWarning';
import { listRecoveryGoals, logUrge, needsDoctorWarning, type RecoveryGoal, type UrgeOutcome } from './repo';
import { useGoalName } from './useGoalName';

const URGE_SECONDS = 600;
const HELPED = ['breathing', 'waiting', 'reasons', 'game', 'person', 'other'] as const;
const STRENGTHS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] as const;

interface Props {
  goalId?: string;
  /** 'log-lapse' skips the timer and goes straight to noting a slip. */
  start?: 'timer' | 'log-lapse';
  onOpenHelp: () => void;
  onDone: () => void;
}

export function UrgeScreen({ goalId, start, onDone, onOpenHelp }: Props) {
  const { t } = useTranslation();
  const nameOf = useGoalName();
  const trusted = useTrustedContact((state) => state.contact);
  // Support starts immediately, even if the goals are still loading or cannot be read.
  const { data: goals = [] } = useDbQuery('urge-goals', listRecoveryGoals);
  const requestedGoal = goals.find((item) => item.id === goalId);
  const [chosenId, setChosenId] = useState('');
  const goal = requestedGoal ?? goals.find((item) => item.id === chosenId);
  // The clock keeps running while the person breathes or plays.
  const [startedAt] = useState(() => Date.now());
  const elapsed = Math.min(URGE_SECONDS, useElapsed(startedAt));
  const [view, setView] = useState<'timer' | 'breathe' | 'game' | UrgeOutcome>(start === 'log-lapse' && goalId ? 'lapsed' : 'timer');
  const [problem, setProblem] = useState<string | null>(null);
  const back = () => setView('timer');

  if (view === 'breathe') return <BreatheScreen onClose={back} closeLabel={t('recovery.urgeFlow.backToTimer')} skipLabel={t('recovery.urgeFlow.backToTimer')} />;
  if (view === 'game') {
    return (
      <>
        <Button variant="quiet" label={t('recovery.urgeFlow.backToTimer')} onPress={back} testID="urge-game-back" />
        <NumberHunt onDone={back} />
      </>
    );
  }
  if (goal && (view === 'rode_out' || view === 'lapsed')) return <UrgeLog goal={goal} outcome={view} onDone={onDone} />;

  return (
    <Screen>
      <AppText variant="title">{elapsed >= URGE_SECONDS ? t('recovery.urgeFlow.timeUp') : t('recovery.urgeFlow.title')}</AppText>
      {elapsed < URGE_SECONDS ? (
        <>
          <AppText>{t('recovery.urgeFlow.body')}</AppText>
          <AppText variant="title" testID="urge-clock">
            {clockText(URGE_SECONDS - elapsed)}
          </AppText>
        </>
      ) : null}
      <Button label={t('recovery.urgeFlow.passed')} onPress={goal ? () => setView('rode_out') : onDone} testID="urge-passed" />
      <Button variant="secondary" label={t('recovery.urgeFlow.breathe')} onPress={() => setView('breathe')} testID="urge-breathe" />
      <Button variant="secondary" label={t('recovery.urgeFlow.game')} onPress={() => setView('game')} testID="urge-game" />
      {trusted ? (
        <Button
          variant="secondary"
          label={t('trusted.call', { name: trusted.name })}
          onPress={() => {
            Linking.openURL(`tel:${dialable(trusted.phone)}`).catch(() => setProblem(t('help.callFailed', { number: trusted.phone })));
          }}
          testID="urge-call"
        />
      ) : null}
      {problem ? <AppText variant="bodyStrong">{problem}</AppText> : null}
      <Button variant="sunrise" label={t('help.buttonA11y')} onPress={onOpenHelp} testID="urge-help" />
      <Button variant="quiet" label={t('common.close')} onPress={onDone} testID="urge-close" />
      {!requestedGoal && goals.length > 0 ? (
        <>
          <AppText variant="label">{t('recovery.urgeFlow.chooseGoal')}</AppText>
          <ChoiceChips
            label={t('recovery.urgeFlow.chooseGoal')}
            options={[
              { value: '', label: t('recovery.urgeFlow.noGoal') },
              ...goals.map((item) => ({ value: item.id, label: nameOf(item) })),
            ]}
            value={goal?.id ?? ''}
            onChange={(id) => {
              setChosenId(id);
              back();
            }}
          />
        </>
      ) : null}
      {goal && needsDoctorWarning(goal.type) ? <DoctorWarning /> : null}
      {goal && goal.reasons.length > 0 ? (
        <Card>
          <AppText variant="bodyStrong">{t('recovery.urgeFlow.reasons')}</AppText>
          {goal.reasons.map((reason) => (
            <AppText key={reason}>{reason}</AppText>
          ))}
        </Card>
      ) : null}
      {goal && goal.replacements.length > 0 ? (
        <Card>
          <AppText variant="bodyStrong">{t('recovery.urgeFlow.instead')}</AppText>
          {goal.replacements.map((item) => (
            <AppText key={item}>{item}</AppText>
          ))}
        </Card>
      ) : null}
      {goal ? <Button variant="quiet" label={t('recovery.urgeFlow.slipped')} onPress={() => setView('lapsed')} testID="urge-slipped" /> : null}
    </Screen>
  );
}

function UrgeLog({ goal, outcome, onDone }: { goal: RecoveryGoal; outcome: UrgeOutcome; onDone: () => void }) {
  const db = useDb();
  const { t } = useTranslation();
  const [strength, setStrength] = useState<(typeof STRENGTHS)[number] | ''>('');
  const [trigger, setTrigger] = useState('');
  const [helped, setHelped] = useState<(typeof HELPED)[number] | ''>('');
  const [failed, setFailed] = useState(false);
  const rode = outcome === 'rode_out';

  const save = async () => {
    try {
      await logUrge(db, {
        goalId: goal.id,
        outcome,
        intensity: strength === '' ? null : Number(strength),
        trigger: trigger || null,
        helpedBy: helped || null,
      });
      bumpData();
      onDone();
    } catch {
      setFailed(true);
    }
  };

  return (
    <Screen>
      <AppText variant="title">{t(rode ? 'recovery.log.rodeTitle' : 'recovery.log.slipTitle')}</AppText>
      <AppText>{t(rode ? 'recovery.log.rodeBody' : 'recovery.log.slipBody')}</AppText>
      {needsDoctorWarning(goal.type) ? <DoctorWarning /> : null}
      <AppText variant="label">{t('recovery.log.strength')}</AppText>
      <ChoiceChips label={t('recovery.log.strength')} options={STRENGTHS.map((value) => ({ value, label: value }))} value={strength} onChange={setStrength} />
      {goal.triggers.length > 0 ? (
        <>
          <AppText variant="label">{t('recovery.log.trigger')}</AppText>
          <ChoiceChips label={t('recovery.log.trigger')} options={goal.triggers.map((value) => ({ value, label: value }))} value={trigger} onChange={setTrigger} />
        </>
      ) : null}
      {rode ? (
        <>
          <AppText variant="label">{t('recovery.log.helped')}</AppText>
          <ChoiceChips label={t('recovery.log.helped')} options={HELPED.map((value) => ({ value, label: t(`recovery.log.helpedOptions.${value}`) }))} value={helped} onChange={setHelped} />
        </>
      ) : null}
      {failed ? <AppText variant="bodyStrong">{t('common.saveFailed')}</AppText> : null}
      <Button label={t('recovery.log.save')} onPress={() => void save()} testID="urge-save" />
      <Button variant="quiet" label={t('common.close')} onPress={onDone} testID="urge-close" />
    </Screen>
  );
}
