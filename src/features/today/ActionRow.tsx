import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { monthName } from '@/lib/dates';
import { minTouch, spacing, useTheme } from '@/theme';

import type { LogStatus, TodayItem } from './repo';

interface Props {
  item: TodayItem;
  hardDay: boolean;
  expanded: boolean;
  onToggleOptions: () => void;
  onLog: (status: LogStatus) => void;
  onUndo: () => void;
}

/** One action on Today: tap to complete it, or open its options to shrink, move or let go. */
export function ActionRow({ item, hardDay, expanded, onToggleOptions, onLog, onUndo }: Props) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const { action, status, chain } = item;
  const tiny = action.tinyVersion;
  const showTiny = hardDay && tiny !== null;
  const shown = showTiny ? tiny : action.title;

  const meta = [
    action.durationMin !== null && !showTiny ? t('today.minutes', { count: action.durationMin }) : null,
    action.timeOfDay ? t(`today.time.${action.timeOfDay}`) : null,
  ]
    .filter((part): part is string => part !== null)
    .join(' · ');

  if (status !== null) {
    const completed = status === 'done' || status === 'tiny';
    return (
      <Card>
        <View style={styles.row}>
          <View
            style={[styles.mark, { borderColor: colors.primary, backgroundColor: completed ? colors.primary : 'transparent' }]}
          />
          <View style={styles.words}>
            <AppText tone="muted">{status === 'tiny' && tiny ? tiny : action.title}</AppText>
            <AppText variant="caption" tone="muted">
              {t(`today.status.${status}`)}
            </AppText>
          </View>
        </View>
        <Button variant="quiet" label={t('common.undo')} onPress={onUndo} testID={`undo-${action.id}`} />
      </Card>
    );
  }

  return (
    <Card>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: false }}
        accessibilityLabel={t('today.markDone', { title: shown })}
        onPress={() => onLog(showTiny ? 'tiny' : 'done')}
        testID={`do-${action.id}`}
        style={({ pressed }) => [styles.row, styles.touch, { opacity: pressed ? 0.7 : 1 }]}
      >
        <View style={[styles.mark, { borderColor: colors.primary }]} />
        <View style={styles.words}>
          <AppText variant="bodyStrong">{shown}</AppText>
          {meta ? (
            <AppText variant="caption" tone="muted">
              {meta}
            </AppText>
          ) : null}
        </View>
      </Pressable>
      <Button
        variant="quiet"
        label={t('today.options')}
        accessibilityLabel={t('today.optionsFor', { title: shown })}
        onPress={onToggleOptions}
        testID={`options-${action.id}`}
      />
      {expanded ? (
        <View style={{ gap: spacing.sm }}>
          {chain ? (
            <AppText variant="caption" tone="muted">
              {t('today.chain', {
                milestone: chain.milestoneTitle,
                month: monthName(chain.milestoneMonth, i18n.language),
                goal: chain.goalTitle,
                year: chain.goalYear,
              })}
            </AppText>
          ) : null}
          {tiny && !showTiny ? (
            <>
              <AppText variant="caption" tone="muted">
                {t('today.tinyLabel', { tiny })}
              </AppText>
              <Button variant="secondary" label={t('today.doTiny')} onPress={() => onLog('tiny')} testID={`tiny-${action.id}`} />
            </>
          ) : null}
          <Button variant="secondary" label={t('today.move')} onPress={() => onLog('moved')} testID={`move-${action.id}`} />
          <Button variant="secondary" label={t('today.letGo')} onPress={() => onLog('let_go')} testID={`letgo-${action.id}`} />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  touch: { minHeight: minTouch },
  mark: { width: 26, height: 26, borderRadius: 13, borderWidth: 2 },
  words: { flex: 1 },
});
