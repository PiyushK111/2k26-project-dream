import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { EndScreen } from '@/components/EndScreen';
import { Screen } from '@/components/Screen';
import { useDb } from '@/db/DbContext';
import { bumpData } from '@/db/useDbQuery';
import { recordGame } from '@/features/practice/repo';
import { shuffle } from '@/lib/shuffle';
import { timestamp } from '@/lib/useElapsed';
import { minTouch, radius, spacing, textVariants, useTheme } from '@/theme';

export const LAST_NUMBER = 25;
const NUMBERS = Array.from({ length: LAST_NUMBER }, (_, index) => index + 1);

export function NumberHunt({ onDone }: { onDone: () => void }) {
  const db = useDb();
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [grid, setGrid] = useState(() => shuffle(NUMBERS));
  const [next, setNext] = useState(1);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [replayed, setReplayed] = useState(false);

  const press = (value: number) => {
    if (value !== next) return; // a wrong tap costs nothing
    const now = timestamp();
    if (value === 1) setStartedAt(now);
    if (value === LAST_NUMBER) {
      const taken = Math.max(1, Math.round((now - (startedAt ?? now)) / 1000));
      setSeconds(taken);
      recordGame(db, 'number_hunt', taken, { seconds: taken }).then(bumpData, () => undefined);
    }
    setNext(value + 1);
  };

  if (next > LAST_NUMBER) {
    return (
      <EndScreen
        title={t('practice.numberHunt.doneTitle')}
        body={t('practice.numberHunt.doneBody', { seconds })}
        onDone={onDone}
        onReplay={
          replayed
            ? undefined
            : () => {
                setReplayed(true);
                setGrid(shuffle(NUMBERS));
                setNext(1);
              }
        }
      />
    );
  }

  return (
    <Screen>
      <AppText tone="muted">{t('practice.numberHunt.intro')}</AppText>
      <AppText variant="heading" accessibilityLiveRegion="polite">
        {t('practice.numberHunt.next', { number: next })}
      </AppText>
      <View style={styles.grid}>
        {grid.map((value) => {
          const found = value < next;
          return (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityState={{ disabled: found }}
              accessibilityLabel={t(found ? 'practice.numberHunt.found' : 'practice.numberHunt.cell', { number: value })}
              onPress={() => press(value)}
              testID={`cell-${value}`}
              style={[
                styles.cell,
                { borderColor: colors.border, backgroundColor: found ? colors.surfaceMuted : colors.surface },
              ]}
            >
              <Text maxFontSizeMultiplier={1.3} style={[textVariants.bodyStrong, { color: found ? colors.textMuted : colors.text }]}>
                {found ? '·' : value}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.xs, justifyContent: 'space-between' },
  cell: {
    width: '19%',
    minHeight: Math.max(minTouch, 56),
    borderWidth: 1,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
