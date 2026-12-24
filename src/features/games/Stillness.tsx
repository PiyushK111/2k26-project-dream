import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useEffectEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ChoiceChips } from '@/components/ChoiceChips';
import { EndScreen } from '@/components/EndScreen';
import { Screen } from '@/components/Screen';
import { useDb } from '@/db/DbContext';
import { bumpData } from '@/db/useDbQuery';
import { recordGame } from '@/features/practice/repo';
import { useElapsed } from '@/lib/useElapsed';
import { spacing, useTheme } from '@/theme';

const LENGTHS = ['1', '3', '5'] as const;

export function Stillness({ onDone }: { onDone: () => void }) {
  const db = useDb();
  const { t } = useTranslation();
  const [minutes, setMinutes] = useState<(typeof LENGTHS)[number]>('3');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [result, setResult] = useState<{ seconds: number; full: boolean } | null>(null);
  const [replayed, setReplayed] = useState(false);
  const goal = Number(minutes) * 60;

  const finish = (seconds: number) => {
    setStartedAt(null);
    setResult({ seconds, full: seconds >= goal });
    recordGame(db, 'stillness', seconds, { goal }).then(bumpData, () => undefined);
  };

  if (result) {
    const whole = Math.floor(result.seconds / 60);
    return (
      <EndScreen
        title={t(result.full ? 'practice.stillness.doneTitle' : 'practice.stillness.restTitle')}
        body={
          result.full
            ? t('practice.stillness.doneBody')
            : t('practice.stillness.restBody', {
                minutes: whole < 1 ? t('practice.stillness.lessThanMinute') : t('practice.stillness.minutesText', { count: whole }),
              })
        }
        onDone={onDone}
        onReplay={
          replayed
            ? undefined
            : () => {
                setReplayed(true);
                setResult(null);
              }
        }
      />
    );
  }

  if (startedAt !== null) return <Growing startedAt={startedAt} goal={goal} onEnd={finish} />;

  return (
    <Screen>
      <AppText>{t('practice.stillness.intro')}</AppText>
      <ChoiceChips
        label={t('practice.quiet.length')}
        options={LENGTHS.map((value) => ({ value, label: t('practice.minutes', { count: Number(value) }) }))}
        value={minutes}
        onChange={setMinutes}
      />
      <Button label={t('practice.stillness.start')} onPress={() => setStartedAt(Date.now())} testID="stillness-start" />
    </Screen>
  );
}

function Growing({ startedAt, goal, onEnd }: { startedAt: number; goal: number; onEnd: (seconds: number) => void }) {
  useKeepAwake();
  const { t } = useTranslation();
  const { colors } = useTheme();
  const elapsed = Math.min(goal, useElapsed(startedAt));
  const end = useEffectEvent((seconds: number) => onEnd(seconds));

  useEffect(() => {
    if (elapsed >= goal) end(goal);
  }, [elapsed, goal]);

  useEffect(() => {
    // Leaving the app rests the plant. "inactive" (a notification shade) is ignored.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') end(Math.min(goal, Math.floor((Date.now() - startedAt) / 1000)));
    });
    return () => subscription.remove();
  }, [goal, startedAt]);

  const grown = elapsed / goal;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('practice.stillness.touch')}
      onPress={() => onEnd(elapsed)}
      testID="stillness-plant"
      style={[styles.fill, { backgroundColor: colors.background }]}
    >
      <AppText tone="muted">{t('practice.stillness.growing')}</AppText>
      <View style={styles.pot}>
        <View style={[styles.bloom, { backgroundColor: colors.sunrise, opacity: grown > 0.9 ? 1 : 0 }]} />
        <View style={[styles.stem, { backgroundColor: colors.primary, height: 12 + grown * 180 }]}>
          {[0.3, 0.55, 0.8].map((at, index) => (
            <View
              key={at}
              style={[
                styles.leaf,
                index % 2 === 0 ? styles.left : styles.right,
                { backgroundColor: colors.primary, bottom: `${at * 90}%`, opacity: grown > at ? 1 : 0 },
              ]}
            />
          ))}
        </View>
        <View style={[styles.soil, { backgroundColor: colors.sunriseText }]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xl, padding: spacing.lg },
  pot: { height: 260, alignItems: 'center', justifyContent: 'flex-end' },
  stem: { width: 8, borderRadius: 4 },
  leaf: { position: 'absolute', width: 34, height: 18, borderRadius: 12 },
  left: { right: 6 },
  right: { left: 6 },
  bloom: { width: 40, height: 40, borderRadius: 20 },
  soil: { width: 120, height: 14, borderRadius: 7 },
});
