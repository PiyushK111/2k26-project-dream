import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/AppText';
import { Screen } from '@/components/Screen';

import { HelpContent } from './HelpContent';

/** Shown if local data cannot be opened. Help stays reachable with zero taps. */
export function DatabaseErrorScreen() {
  const { t } = useTranslation();
  useEffect(() => {
    SplashScreen.hide();
  }, []);
  return (
    <Screen edges={['top', 'bottom', 'left', 'right']}>
      <AppText variant="title">{t('dbError.title')}</AppText>
      <AppText>{t('dbError.body')}</AppText>
      <AppText variant="heading">{t('help.title')}</AppText>
      <HelpContent />
    </Screen>
  );
}
