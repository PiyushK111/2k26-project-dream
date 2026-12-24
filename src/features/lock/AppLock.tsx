import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { HelpContent } from '@/features/help/HelpContent';

import { askToUnlock, useLock } from './store';

/** A short trip to another app does not lock; anything longer does. */
const GRACE_MS = 60_000;

/**
 * Covers the app until the phone's owner unlocks it. The app stays underneath,
 * so half-written words are not lost. Help is on the lock screen itself:
 * nobody should need to unlock anything to reach a helpline.
 */
export function AppLock({ children }: { children: ReactNode }) {
  const { enabled, locked } = useLock();
  const leftAt = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'background') leftAt.current = Date.now();
      else if (state === 'active' && leftAt.current !== null) {
        if (Date.now() - leftAt.current > GRACE_MS) useLock.setState({ locked: true });
        leftAt.current = null;
      }
    });
    return () => listener.remove();
  }, [enabled]);

  return (
    <View style={styles.fill}>
      <View style={styles.fill} accessibilityElementsHidden={locked} importantForAccessibility={locked ? 'no-hide-descendants' : 'auto'}>
        {children}
      </View>
      {locked ? (
        <View style={StyleSheet.absoluteFill} testID="lock-screen">
          <LockScreen />
        </View>
      ) : null}
    </View>
  );
}

function LockScreen() {
  const { t } = useTranslation();
  const unlock = async () => {
    const result = await askToUnlock(t('lock.prompt')).catch(() => 'cancelled' as const);
    // No fingerprint, face or PIN on the phone any more: there is nothing left to check against.
    if (result !== 'cancelled') useLock.setState({ locked: false });
  };
  return (
    <Screen edges={['top', 'bottom', 'left', 'right']}>
      <AppText variant="title">{t('lock.title')}</AppText>
      <Button label={t('lock.unlock')} onPress={() => void unlock()} testID="unlock" />
      <HelpContent />
    </Screen>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
