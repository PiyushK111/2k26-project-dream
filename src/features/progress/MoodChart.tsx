import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { dayLabel } from '@/lib/dates';
import { useLanguage } from '@/lib/i18n/useLanguage';
import { spacing, useTheme } from '@/theme';

import type { MoodDay } from './repo';

const HEIGHT = 120;

/** One colour, one measure. Tapping a day names it; the list says the same in words. */
export function MoodChart({ days }: { days: MoodDay[] }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const language = useLanguage();
  const [picked, setPicked] = useState<string | null>(null);
  const [asList, setAsList] = useState(false);
  const known = days.filter((day) => day.mood !== null);
  const say = (day: MoodDay) => `${dayLabel(day.date, language)}: ${day.mood === null ? t('progress.noMood') : t(`today.mood.${day.mood}`)}`;
  const chosen = days.find((day) => day.date === picked);

  if (known.length === 0) return <AppText tone="muted">{t('progress.noMoods')}</AppText>;
  return (
    <View style={styles.wrap}>
      {asList ? (
        [...known].reverse().map((day) => <AppText key={day.date}>{say(day)}</AppText>)
      ) : (
        <>
          <AppText variant="caption" tone="muted" accessibilityLiveRegion="polite">
            {chosen ? say(chosen) : t('progress.tapDay')}
          </AppText>
          <View style={[styles.plot, { borderBottomColor: colors.border }]} accessibilityLabel={t('progress.moodChart', { count: known.length, total: days.length })} testID="mood-chart">
            {days.map((day) => (
              <Pressable key={day.date} accessible={false} onPress={() => setPicked(day.date)} style={styles.slot}>
                <View
                  style={[
                    styles.bar,
                    day.mood === null
                      ? { height: 2, backgroundColor: colors.border }
                      : { height: (day.mood / 5) * HEIGHT, backgroundColor: colors.primary, opacity: picked === null || picked === day.date ? 1 : 0.5 },
                  ]}
                />
              </Pressable>
            ))}
          </View>
          <View style={styles.ends}>
            <AppText variant="caption" tone="muted">
              {dayLabel(days[0]?.date ?? '', language)}
            </AppText>
            <AppText variant="caption" tone="muted">
              {t('progress.today')}
            </AppText>
          </View>
        </>
      )}
      <Button variant="quiet" label={t(asList ? 'progress.asChart' : 'progress.asList')} onPress={() => setAsList(!asList)} testID="mood-list-toggle" />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  plot: { flexDirection: 'row', height: HEIGHT, borderBottomWidth: 1, gap: 2 },
  slot: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: '100%', maxWidth: 20, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  ends: { flexDirection: 'row', justifyContent: 'space-between' },
});
