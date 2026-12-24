import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useEffectEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ChoiceChips } from '@/components/ChoiceChips';
import { EndScreen } from '@/components/EndScreen';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useDb } from '@/db/DbContext';
import { bumpData, useDbQuery } from '@/db/useDbQuery';
import { useProfile } from '@/features/profile/store';
import { clockText, useElapsed } from '@/lib/useElapsed';
import { spacing } from '@/theme';

import { addIntention, listIntentions, recordPractice, removeIntention } from './repo';

const LENGTHS = ['1', '3', '5', '10', '20'] as const;

/** A timer for the person's chosen practice, or plain quiet time if they chose none. */
export function QuietTimer({ onDone }: { onDone: () => void }) {
  const db = useDb();
  const { t } = useTranslation();
  const practice = useProfile((state) => state.faithPractice);
  const chosen = practice !== null && practice !== 'none';
  const { data: words } = useDbQuery('intentions', listIntentions);
  const [minutes, setMinutes] = useState<(typeof LENGTHS)[number]>('3');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [ended, setEnded] = useState<{ seconds: number; full: boolean } | null>(null);
  const [text, setText] = useState('');
  const [failed, setFailed] = useState(false);
  const goal = Number(minutes) * 60;

  const end = (seconds: number) => {
    setStartedAt(null);
    setEnded({ seconds, full: seconds >= goal });
    recordPractice(db, chosen ? practice : 'quiet', seconds).then(bumpData, () => undefined);
  };

  const write = async (task: () => Promise<void>) => {
    try {
      await task();
      setFailed(false);
      bumpData();
    } catch {
      setFailed(true);
    }
  };

  if (ended) {
    const whole = Math.floor(ended.seconds / 60);
    return (
      <EndScreen
        title={t('practice.quiet.doneTitle')}
        body={
          ended.full
            ? t('practice.quiet.doneBody')
            : t('practice.quiet.partial', {
                minutes: whole < 1 ? t('practice.stillness.lessThanMinute') : t('practice.stillness.minutesText', { count: whole }),
              })
        }
        onDone={onDone}
      />
    );
  }

  if (startedAt !== null) {
    return <Running startedAt={startedAt} goal={goal} words={(chosen && words) || []} onEnd={end} />;
  }

  return (
    <Screen>
      <AppText variant="title">{chosen ? t(`onboarding.faith.${practice}`) : t('practice.quiet.title')}</AppText>
      <AppText variant="label">{t('practice.quiet.length')}</AppText>
      <ChoiceChips
        label={t('practice.quiet.length')}
        options={LENGTHS.map((value) => ({ value, label: t('practice.minutes', { count: Number(value) }) }))}
        value={minutes}
        onChange={setMinutes}
      />
      <Button label={t('practice.quiet.start')} onPress={() => setStartedAt(Date.now())} testID="quiet-start" />
      {chosen ? (
        <View style={{ gap: spacing.md }}>
          <AppText variant="heading">{t('practice.quiet.intentions')}</AppText>
          <AppText variant="caption" tone="muted">
            {t('practice.quiet.intentionsBody')}
          </AppText>
          {words?.map((item) => (
            <Card key={item.id}>
              <AppText>{item.body}</AppText>
              <Button
                variant="quiet"
                label={t('practice.quiet.remove')}
                accessibilityLabel={`${t('practice.quiet.remove')}: ${item.body}`}
                onPress={() => void write(() => removeIntention(db, item.id))}
              />
            </Card>
          ))}
          <TextField
            label={t('practice.quiet.intentionLabel')}
            value={text}
            onChangeText={setText}
            multiline
            maxLength={500}
            testID="intention-text"
          />
          {failed ? <AppText variant="bodyStrong">{t('common.saveFailed')}</AppText> : null}
          <Button
            variant="secondary"
            label={t('practice.quiet.addIntention')}
            onPress={() => {
              if (!text.trim()) return;
              void write(async () => {
                await addIntention(db, text);
                setText('');
              });
            }}
            testID="intention-add"
          />
        </View>
      ) : null}
    </Screen>
  );
}

interface RunningProps {
  startedAt: number;
  goal: number;
  words: { id: string; body: string }[];
  onEnd: (seconds: number) => void;
}

function Running({ startedAt, goal, words, onEnd }: RunningProps) {
  useKeepAwake();
  const { t } = useTranslation();
  const elapsed = Math.min(goal, useElapsed(startedAt));
  const end = useEffectEvent((seconds: number) => onEnd(seconds));
  useEffect(() => {
    if (elapsed >= goal) end(goal);
  }, [elapsed, goal]);
  return (
    <Screen>
      <AppText variant="heading">{t('practice.quiet.left', { time: clockText(goal - elapsed) })}</AppText>
      {words.map((item) => (
        <AppText key={item.id}>{item.body}</AppText>
      ))}
      <Button variant="quiet" label={t('practice.quiet.end')} onPress={() => onEnd(elapsed)} testID="quiet-end" />
    </Screen>
  );
}
