import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppText } from '@/components/AppText';
import { ChoiceChips } from '@/components/ChoiceChips';
import { Screen } from '@/components/Screen';
import { useDb } from '@/db/DbContext';
import { bumpData } from '@/db/useDbQuery';
import { TrustedContactForm } from '@/features/help/TrustedContactForm';
import { ENERGY_LEVELS, FAITH_PRACTICES, dailyLoad, saveEnergyLevel, saveFaithPractice, type EnergyLevel, type FaithPractice } from '@/features/profile/repo';
import { useProfile } from '@/features/profile/store';
import { LockSetting } from '@/features/lock/LockSetting';
import { ReminderSettings } from '@/features/reminders/ReminderSettings';
import { LANGUAGES, LANGUAGE_NAMES } from '@/lib/i18n';
import { useSettings, type ThemePreference } from '@/lib/settings';
import { spacing } from '@/theme';

export default function SettingsRoute() {
  const { t } = useTranslation();
  const db = useDb();
  const { language, themePreference, setLanguage, setThemePreference } = useSettings();
  const energy = useProfile((state) => state.energyLevel);

  const changeEnergy = (level: EnergyLevel) => {
    useProfile.setState({ energyLevel: level });
    saveEnergyLevel(db, level)
      .then(bumpData)
      .catch(() => undefined); // still applies for this session
  };

  const practice = useProfile((state) => state.faithPractice);
  const changePractice = (next: FaithPractice) => {
    useProfile.setState({ faithPractice: next });
    saveFaithPractice(db, next)
      .then(bumpData)
      .catch(() => undefined);
  };

  const themeOptions: { value: ThemePreference; label: string }[] = [
    { value: 'system', label: t('settings.themeSystem') },
    { value: 'light', label: t('settings.themeLight') },
    { value: 'dark', label: t('settings.themeDark') },
  ];

  return (
    <Screen>
      <View style={{ gap: spacing.sm }}>
        <AppText variant="heading">{t('settings.language')}</AppText>
        <ChoiceChips
          label={t('settings.language')}
          options={LANGUAGES.map((code) => ({ value: code, label: LANGUAGE_NAMES[code] }))}
          value={language}
          onChange={setLanguage}
        />
      </View>
      <View style={{ gap: spacing.sm }}>
        <AppText variant="heading">{t('settings.theme')}</AppText>
        <ChoiceChips
          label={t('settings.theme')}
          options={themeOptions}
          value={themePreference}
          onChange={setThemePreference}
        />
      </View>
      <View style={{ gap: spacing.sm }}>
        <AppText variant="heading">{t('settings.load')}</AppText>
        <AppText variant="caption" tone="muted">
          {t('settings.loadBody')}
        </AppText>
        <ChoiceChips
          label={t('settings.load')}
          options={ENERGY_LEVELS.map((level) => ({
            value: level,
            label: `${t(`onboarding.energy.${level}`)} · ${dailyLoad(level)}`,
          }))}
          value={energy ?? 'medium'}
          onChange={changeEnergy}
        />
      </View>
      <View style={{ gap: spacing.sm }}>
        <AppText variant="heading">{t('settings.practice')}</AppText>
        <AppText variant="caption" tone="muted">
          {t('settings.practiceBody')}
        </AppText>
        <ChoiceChips
          label={t('settings.practice')}
          options={FAITH_PRACTICES.map((value) => ({ value, label: t(`onboarding.faith.${value}`) }))}
          value={practice ?? 'none'}
          onChange={changePractice}
        />
      </View>
      <View style={{ gap: spacing.sm }}>
        <AppText variant="heading">{t('trusted.heading')}</AppText>
        <AppText variant="caption" tone="muted">
          {t('trusted.settingsBody')}
        </AppText>
        <TrustedContactForm />
      </View>
      <ReminderSettings />
      <LockSetting />
    </Screen>
  );
}
