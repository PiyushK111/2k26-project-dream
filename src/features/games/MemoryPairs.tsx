import { useEffect, useState } from 'react';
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
import { radius, spacing, useTheme } from '@/theme';

/** Nature only, so the game carries no religious or national symbols. */
const PICTURES = { leaf: '🍃', flower: '🌼', moon: '🌙', mountain: '⛰️', wave: '🌊', bird: '🐦', sun: '☀️', tree: '🌳' } as const;
type Picture = keyof typeof PICTURES;
const KEYS = Object.keys(PICTURES) as Picture[];
const deal = () => shuffle([...KEYS, ...KEYS]);
const LOOK_MS = 1200;

export function MemoryPairs({ onDone }: { onDone: () => void }) {
  const db = useDb();
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [cards, setCards] = useState(deal);
  const [open, setOpen] = useState<number[]>([]);
  const [matched, setMatched] = useState<ReadonlySet<Picture>>(new Set());
  const [moves, setMoves] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [replayed, setReplayed] = useState(false);

  useEffect(() => {
    if (open.length < 2) return;
    const timer = setTimeout(() => setOpen([]), LOOK_MS);
    return () => clearTimeout(timer);
  }, [open]);

  const turn = (index: number) => {
    const card = cards[index];
    if (!card || matched.has(card) || open.length === 2 || open.includes(index)) return;
    const now = timestamp();
    if (startedAt === null) setStartedAt(now);
    const first = open[0];
    if (first === undefined) return setOpen([index]);
    const count = moves + 1;
    setMoves(count);
    if (cards[first] !== card) return setOpen([first, index]);
    const nextMatched = new Set(matched).add(card);
    setMatched(nextMatched);
    setOpen([]);
    if (nextMatched.size === KEYS.length) {
      recordGame(db, 'memory_pairs', (now - (startedAt ?? now)) / 1000, { moves: count }).then(bumpData, () => undefined);
    }
  };

  if (matched.size === KEYS.length) {
    return (
      <EndScreen
        title={t('practice.memory.doneTitle')}
        body={t('practice.memory.doneBody', { moves })}
        onDone={onDone}
        onReplay={
          replayed
            ? undefined
            : () => {
                setReplayed(true);
                setCards(deal());
                setMatched(new Set());
                setMoves(0);
                setStartedAt(null);
              }
        }
      />
    );
  }

  return (
    <Screen>
      <AppText tone="muted">{t('practice.memory.intro')}</AppText>
      <View style={styles.grid}>
        {cards.map((card, index) => {
          const shown = matched.has(card) || open.includes(index);
          return (
            <Pressable
              key={index}
              accessibilityRole="button"
              accessibilityLabel={shown ? t(`practice.memory.cards.${card}`) : t('practice.memory.hidden', { number: index + 1 })}
              onPress={() => turn(index)}
              testID={`card-${index}`}
              style={[
                styles.card,
                { backgroundColor: shown ? colors.surface : colors.primary, borderColor: matched.has(card) ? colors.primary : colors.border },
              ]}
            >
              <Text maxFontSizeMultiplier={1.2} style={styles.picture}>
                {shown ? PICTURES[card] : ''}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.sm, justifyContent: 'space-between' },
  card: { width: '23%', aspectRatio: 0.85, borderWidth: 2, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  picture: { fontSize: 32, lineHeight: 42 },
});
