import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Switch, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ChoiceChips } from '@/components/ChoiceChips';
import { Screen } from '@/components/Screen';
import { useDb } from '@/db/DbContext';
import { bumpData, useDbQuery } from '@/db/useDbQuery';
import { getDailyEnergy, getHistory, recommend, setDailyEnergy, type Activity } from '@/features/journey/repo';
import { LOWEST_MOOD, MOODS, getMoodForDate, isMood, saveMoodForDate } from '@/features/mood/repo';
import { suggestLesson } from '@/features/learn/lessons';
import { getReadLessonIds } from '@/features/learn/repo';
import { createAction, getVision } from '@/features/plan/repo';
import { dailyLoad, ENERGY_LEVELS, isEnergyLevel } from '@/features/profile/repo';
import { RETURN_GAP_DAYS, useProfile, useSession } from '@/features/profile/store';
import { useLanguage } from '@/lib/i18n/useLanguage';
import { spacing, useTheme } from '@/theme';

import { ActionRow } from './ActionRow';
import { NextStep } from './NextStep';
import { clearActionLog, getHardDay, getTodayItems, setActionLog, setHardDay, type LogStatus } from './repo';
import { useToday } from './useToday';

const STARTERS = ['water', 'outside', 'message'] as const;

interface Props {
  onOpenHelp: () => void;
  onOpenBreathe: () => void;
  onOpenWizard: () => void;
  onAddAction: () => void;
  onOpenLesson: (id: string) => void;
  onActivity: (id: Activity) => void;
  onUrge: () => void;
}

export function TodayScreen({ onOpenHelp, onOpenBreathe, onOpenWizard, onAddAction, onOpenLesson, onActivity, onUrge }: Props) {
  const db = useDb();
  const { t } = useTranslation();
  const { colors } = useTheme();
  const date = useToday();
  const usualEnergy = useProfile((state) => state.energyLevel);
  const reasons = useProfile((state) => state.reasons);
  const language = useLanguage();
  const returnGap = useSession((state) => state.returnGapDays);

  const [safety, setSafety] = useState<'ask' | 'struggling' | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);

  const { data } = useDbQuery(`today:${date}`, async (database) => ({
    items: await getTodayItems(database, date),
    mood: await getMoodForDate(database, date),
    hardDay: await getHardDay(database, date),
    energy: await getDailyEnergy(database, date),
    history: await getHistory(database),
    readLessons: await getReadLessonIds(database),
    hasVision: (await getVision(database)) !== null,
  }));

  const write = async (task: () => Promise<void>) => {
    try {
      await task();
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    } finally {
      bumpData();
    }
  };

  if (!data) return <Screen>{null}</Screen>;
  const { items, mood, hardDay, hasVision, readLessons, history } = data;
  const energy = data.energy ?? usualEnergy;
  const load = dailyLoad(energy);
  const suggestion = recommend(mood, hardDay ? 'low' : energy, reasons, history);
  const lesson = hardDay || energy === 'low' || (mood !== null && mood < 3)
    ? null
    : suggestLesson(reasons, new Set([...readLessons, ...history.keys()]));

  const pending = items.filter((item) => item.status === null);
  const resolved = items.filter((item) => item.status !== null);
  const completed = items.filter((item) => item.status === 'done' || item.status === 'tiny').length;
  const enough = hardDay && completed > 0;
  const visiblePending = enough ? [] : showAll ? pending : pending.slice(0, load);
  const hiddenCount = enough ? 0 : pending.length - visiblePending.length;

  const closing =
    hardDay && completed > 0
      ? t('today.doneHard')
      : items.length > 0 && pending.length === 0
        ? completed > 0
          ? t('today.doneAll')
          : t('today.restDay')
        : null;

  const hour = new Date().getHours();
  const greeting = hour < 12 ? t('today.greetingMorning') : hour < 17 ? t('today.greetingAfternoon') : t('today.greetingEvening');

  const acknowledgeReturn = (keepSmall: boolean) => {
    useSession.setState({ returnGapDays: 0 });
    if (keepSmall) void write(() => setHardDay(db, date, true));
  };

  const chooseMood = (value: string) => {
    const next = Number(value);
    if (!isMood(next)) return;
    setSafety(next === LOWEST_MOOD ? 'ask' : null);
    void write(() => saveMoodForDate(db, date, next));
  };

  const log = (actionId: string, status: LogStatus) => {
    setOpenId(null);
    void write(() => setActionLog(db, actionId, date, status));
  };

  const addStarter = (key: (typeof STARTERS)[number]) =>
    void write(async () => {
      await createAction(db, {
        title: t(`today.starters.${key}.title`),
        tinyVersion: t(`today.starters.${key}.tiny`),
        durationMin: 2,
        repeatRule: { type: 'once', date },
      });
    });

  return (
    <Screen>
      <AppText variant="title">{greeting}</AppText>

      {returnGap >= RETURN_GAP_DAYS ? (
        <Card testID="welcome-back">
          <AppText variant="heading">{t('today.welcomeBackTitle')}</AppText>
          <AppText>{t('today.welcomeBackBody')}</AppText>
          <Button label={t('today.welcomeBackSmall')} onPress={() => acknowledgeReturn(true)} testID="return-small" />
          <Button variant="quiet" label={t('today.welcomeBackUsual')} onPress={() => acknowledgeReturn(false)} testID="return-usual" />
        </Card>
      ) : null}

      {saveFailed ? (
        <Card accessibilityLiveRegion="assertive">
          <AppText variant="bodyStrong">{t('common.saveFailed')}</AppText>
        </Card>
      ) : null}

      <View style={styles.section}>
        <AppText variant="heading">{t('today.moodTitle')}</AppText>
        <ChoiceChips
          label={t('today.moodTitle')}
          options={MOODS.map((value) => ({ value: String(value), label: t(`today.mood.${value}`) }))}
          value={mood === null ? '' : String(mood)}
          onChange={chooseMood}
        />
        {mood !== null && safety === null ? (
          <AppText variant="caption" tone="muted">
            {t('today.moodSaved')}
          </AppText>
        ) : null}
      </View>

      {safety === 'ask' ? (
        <Card testID="safety-check" accessibilityLiveRegion="polite">
          <AppText variant="heading">{t('today.safeTitle')}</AppText>
          <AppText>{t('today.safeBody')}</AppText>
          <Button
            variant="sunrise"
            label={t('today.safeNeedHelp')}
            onPress={() => {
              setSafety(null);
              onOpenHelp();
            }}
            testID="safe-need-help"
          />
          <Button variant="secondary" label={t('today.safeStruggling')} onPress={() => setSafety('struggling')} testID="safe-struggling" />
          <Button variant="quiet" label={t('today.safeOkay')} onPress={() => setSafety(null)} testID="safe-okay" />
        </Card>
      ) : null}

      {safety === 'struggling' ? (
        <Card testID="struggling-card">
          <AppText variant="heading">{t('today.strugglingTitle')}</AppText>
          <AppText>{t('today.strugglingBody')}</AppText>
          {!hardDay ? (
            <Button
              label={t('today.strugglingGentle')}
              onPress={() => {
                setSafety(null);
                void write(() => setHardDay(db, date, true));
              }}
              testID="struggling-gentle"
            />
          ) : null}
          <Button variant="secondary" label={t('today.suggestionBreathe')} onPress={onOpenBreathe} />
          <Button variant="quiet" label={t('help.button')} onPress={onOpenHelp} />
        </Card>
      ) : null}

      {!safety && !closing && (
        <NextStep
          suggestion={suggestion}
          helped={suggestion !== null && history.get(suggestion) === 'helped'}
          onOpen={onActivity}
          onBreathe={onOpenBreathe}
          onUrge={onUrge}
        />
      )}
      {closing && !safety && <Button label={t('journey.urge')} variant="secondary" onPress={onUrge} testID="quick-urge" />}

      {!safety && !closing && (
        <View style={styles.section}>
          <AppText variant="label">{t('journey.energy')}</AppText>
          <ChoiceChips
            label={t('journey.energy')}
            options={ENERGY_LEVELS.map((level) => ({ value: level, label: t(`journey.energyLevels.${level}`) }))}
            value={energy ?? ''}
            onChange={(level) => {
              if (!isEnergyLevel(level)) return;
              setShowAll(false);
              void write(() => setDailyEnergy(db, date, level));
            }}
          />
        </View>
      )}

      <View style={[styles.switchRow, { borderColor: colors.border }]}>
        <View style={styles.switchWords}>
          <AppText variant="bodyStrong">{t('today.hardDay')}</AppText>
          <AppText variant="caption" tone="muted">{t('today.hardDayBody')}</AppText>
        </View>
        <Switch
          accessibilityLabel={t('today.hardDay')}
          accessibilityHint={t('today.hardDayBody')}
          value={hardDay}
          onValueChange={(on) => void write(() => setHardDay(db, date, on))}
          trackColor={{ true: colors.primary, false: colors.textMuted }}
          testID="hard-day"
        />
      </View>

      <View style={styles.section}>
        <AppText variant="heading">{t('today.actionsTitle')}</AppText>

        {items.length === 0 ? (
          <>
            <AppText>{t('today.emptyTitle')}</AppText>
            <AppText tone="muted">{t('today.emptyBody')}</AppText>
            {STARTERS.map((key) => (
              <Button
                key={key}
                variant="secondary"
                label={t(`today.starters.${key}.title`)}
                onPress={() => addStarter(key)}
                testID={`starter-${key}`}
              />
            ))}
          </>
        ) : null}

        {visiblePending.map((item) => (
          <ActionRow
            key={item.action.id}
            item={item}
            hardDay={hardDay}
            expanded={openId === item.action.id}
            onToggleOptions={() => setOpenId(openId === item.action.id ? null : item.action.id)}
            onLog={(status) => log(item.action.id, status)}
            onUndo={() => undefined}
          />
        ))}

        {hiddenCount > 0 ? (
          <Button variant="quiet" label={t('today.showMore', { count: hiddenCount })} onPress={() => setShowAll(true)} testID="show-more" />
        ) : null}

        {resolved.map((item) => (
          <ActionRow
            key={item.action.id}
            item={item}
            hardDay={hardDay}
            expanded={false}
            onToggleOptions={() => undefined}
            onLog={() => undefined}
            onUndo={() => void write(() => clearActionLog(db, item.action.id, date))}
          />
        ))}

        {closing ? (
          <AppText variant="bodyStrong" accessibilityLiveRegion="polite" testID="closing">
            {closing}
          </AppText>
        ) : null}

        {enough ? null : hasVision ? (
          <Button variant="quiet" label={t('today.addAction')} onPress={onAddAction} testID="add-action" />
        ) : (
          <Button variant={items.length === 0 ? 'primary' : 'quiet'} label={t('today.planPath')} onPress={onOpenWizard} testID="plan-path" />
        )}
      </View>

      {!closing && !safety && lesson && (
        <Button
          variant="quiet"
          label={t('today.suggestionLesson', { title: lesson.text[language].title })}
          onPress={() => onOpenLesson(lesson.id)}
          testID="suggestion-lesson"
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 48,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderBottomWidth: 1,
  },
  switchWords: { flex: 1 },
});
