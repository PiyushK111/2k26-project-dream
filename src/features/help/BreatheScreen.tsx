import { useEffect, useEffectEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { spacing, useTheme } from '@/theme';

import { BREATH_PATTERNS, breathMomentAt, type BreathPatternId } from './breathing';

/** One minute of 4-6 breathing with a clear end and at most one replay prompt. */
interface Props {
  onClose: () => void;
  /** Label of the button shown at the end. Defaults to "Back to help". */
  closeLabel?: string;
  /** If given, a quiet button with this label lets the person leave before starting. */
  skipLabel?: string;
  heading?: string;
  /** Defaults to the calming 4-6 rhythm used on the Help screen. */
  patternId?: BreathPatternId;
  /** Called once each time the exercise reaches its end. */
  onComplete?: () => void;
}

export function BreatheScreen({ onClose, closeLabel, skipLabel, heading, patternId = 'calm', onComplete }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const pattern = BREATH_PATTERNS[patternId];
  const [started, setStarted] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [replayed, setReplayed] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [scale] = useState(() => new Animated.Value(0.6));

  const moment = breathMomentAt(elapsed, pattern);
  const done = started && moment.phase === 'done';
  const running = started && !done;
  const phase = running ? moment.phase : null;
  const phaseSeconds = pattern.steps.find((step) => step.phase === phase)?.seconds ?? 0;
  const complete = useEffectEvent(() => onComplete?.());

  useEffect(() => {
    if (done) complete();
  }, [done]);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setReduceMotion(enabled);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!running) return;
    const startedAt = Date.now();
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 250);
    return () => clearInterval(timer);
  }, [running]);

  useEffect(() => {
    if (reduceMotion || (phase !== 'in' && phase !== 'out')) return;
    const animation = Animated.timing(scale, {
      toValue: phase === 'in' ? 1 : 0.6,
      duration: phaseSeconds * 1000,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [phase, phaseSeconds, reduceMotion, scale]);

  const start = () => {
    scale.setValue(0.6);
    setElapsed(0);
    setStarted(true);
  };

  if (done) {
    return (
      <Screen>
        <AppText variant="title">{t('breathe.doneTitle')}</AppText>
        <AppText>{t('breathe.doneBody')}</AppText>
        <Button label={closeLabel ?? t('breathe.backToHelp')} onPress={onClose} testID="breathe-close" />
        {!replayed ? (
          <Button
            variant="secondary"
            label={t('breathe.again')}
            onPress={() => {
              setReplayed(true);
              start();
            }}
          />
        ) : null}
      </Screen>
    );
  }

  return (
    <Screen>
      {heading ? <AppText variant="title">{heading}</AppText> : null}
      <AppText>{patternId === 'calm' ? t('breathe.intro') : t('practice.breathe.box')}</AppText>
      {patternId === 'box' ? <AppText tone="muted">{t('practice.breathe.comfort')}</AppText> : null}
      <View style={styles.stage}>
        <Animated.View
          style={[
            styles.circle,
            { backgroundColor: colors.primary, transform: [{ scale: reduceMotion ? 0.8 : scale }] },
          ]}
        />
        {running && moment.phase !== 'done' ? (
          <View accessibilityLiveRegion="polite" style={styles.words}>
            <AppText variant="heading">{t(`breathe.${moment.phase}`)}</AppText>
            <AppText variant="title" accessibilityElementsHidden importantForAccessibility="no">
              {moment.secondsLeft}
            </AppText>
          </View>
        ) : null}
      </View>
      {!started ? <Button label={t('breathe.start')} onPress={start} testID="breathe-start" /> : null}
      {!started && skipLabel ? <Button variant="quiet" label={skipLabel} onPress={onClose} testID="breathe-skip" /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  stage: { alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.xl },
  circle: { width: 200, height: 200, borderRadius: 100, opacity: 0.85 },
  words: { alignItems: 'center', minHeight: 90 },
});
