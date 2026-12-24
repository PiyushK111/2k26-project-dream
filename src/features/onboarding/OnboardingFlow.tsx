import { useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ChoiceChips } from '@/components/ChoiceChips';
import { MultiChips } from '@/components/MultiChips';
import { Screen } from '@/components/Screen';
import { useDb } from '@/db/DbContext';
import { bumpData } from '@/db/useDbQuery';
import { CulturePicker } from '@/features/culture/CulturePicker';
import { visiblePacks } from '@/features/culture/packs';
import { BreatheScreen } from '@/features/help/BreatheScreen';
import { TrustedContactForm } from '@/features/help/TrustedContactForm';
import {
  ENERGY_LEVELS,
  FAITH_PRACTICES,
  REASONS,
  dailyLoad,
  saveCulturePacks,
  saveFaithPractice,
  saveProfile,
  type EnergyLevel,
  type FaithPractice,
  type Reason,
} from '@/features/profile/repo';
import { useProfile } from '@/features/profile/store';
import { recordOpen } from '@/features/today/repo';
import { today } from '@/lib/dates';
import { LANGUAGES, LANGUAGE_NAMES } from '@/lib/i18n';
import { useSettings } from '@/lib/settings';
import { spacing } from '@/theme';

const STEPS = ['welcome', 'age', 'reasons', 'energy', 'personal', 'contact', 'firstWin'] as const;
type Step = (typeof STEPS)[number] | 'underage';

function deviceTimeZone(): string | null {
  try {
    return new Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
  } catch {
    return null;
  }
}

function StepLayout({ title, body, children }: { title: string; body?: string; children: ReactNode }) {
  return (
    <Screen>
      <AppText variant="title">{title}</AppText>
      {body ? <AppText>{body}</AppText> : null}
      <View style={{ gap: spacing.md }}>{children}</View>
    </Screen>
  );
}

/**
 * First-run flow. Every question can be skipped; only the age confirmation is
 * required. Nothing is saved until the end, except the trusted contact (kept
 * in the phone's keystore) and the language (applied at once so the rest reads right).
 */
export function OnboardingFlow({ onDone }: { onDone: () => void }) {
  const db = useDb();
  const { t } = useTranslation();
  const language = useSettings((state) => state.language);
  const setLanguage = useSettings((state) => state.setLanguage);
  const country = useSettings((state) => state.country);

  const [step, setStep] = useState<Step>('welcome');
  const [reasons, setReasons] = useState<Reason[]>([]);
  const [energy, setEnergy] = useState<EnergyLevel | null>(null);
  const [faith, setFaith] = useState<FaithPractice | null>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'failed'>('idle');

  const move = (by: 1 | -1) => {
    if (saveState === 'saving') return;
    setSaveState('idle');
    if (step === 'underage') return setStep('age');
    const next = STEPS[STEPS.indexOf(step) + by];
    if (next) setStep(next);
  };

  const onHardwareBack = useEffectEvent((): boolean => {
    if (step === 'welcome') return false;
    move(-1);
    return true;
  });

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => onHardwareBack());
    return () => subscription.remove();
  }, []);

  const finish = async () => {
    if (saveState === 'saving') return;
    setSaveState('saving');
    try {
      await saveProfile(db, {
        locale: language,
        timezone: deviceTimeZone(),
        country,
        energyLevel: energy,
        reasons,
        onboardingDone: true,
      });
      await saveFaithPractice(db, faith);
      await saveCulturePacks(db, useProfile.getState().culturePacks);
      await recordOpen(db, today());
      useProfile.setState({ energyLevel: energy, reasons, faithPractice: faith, onboardingDone: true });
      bumpData();
      onDone();
    } catch {
      setSaveState('failed');
    }
  };

  const nav = (onSkip?: () => void) => (
    <>
      <Button label={t('common.continue')} onPress={() => move(1)} testID="onboarding-continue" />
      {onSkip ? (
        <Button
          variant="quiet"
          label={t('common.skip')}
          onPress={() => {
            onSkip();
            move(1);
          }}
          testID="onboarding-skip"
        />
      ) : null}
      <Button variant="quiet" label={t('common.back')} onPress={() => move(-1)} testID="onboarding-back" />
    </>
  );

  if (step === 'welcome') {
    return (
      <StepLayout title={t('onboarding.welcomeTitle')} body={t('onboarding.welcomeBody')}>
        <ChoiceChips
          label={t('onboarding.languageLabel')}
          options={LANGUAGES.map((code) => ({ value: code, label: LANGUAGE_NAMES[code] }))}
          value={language}
          onChange={setLanguage}
        />
        <AppText variant="bodyStrong">{t('onboarding.notTherapy')}</AppText>
        <AppText tone="muted">{t('onboarding.helpNote')}</AppText>
        <Button label={t('onboarding.begin')} onPress={() => move(1)} testID="onboarding-begin" />
      </StepLayout>
    );
  }

  if (step === 'age') {
    return (
      <StepLayout title={t('onboarding.ageTitle')} body={t('onboarding.ageBody')}>
        <Button label={t('onboarding.ageYes')} onPress={() => move(1)} testID="age-yes" />
        <Button variant="secondary" label={t('onboarding.ageNo')} onPress={() => setStep('underage')} testID="age-no" />
        <Button variant="quiet" label={t('common.back')} onPress={() => move(-1)} />
      </StepLayout>
    );
  }

  if (step === 'underage') {
    return (
      <StepLayout title={t('onboarding.underageTitle')} body={t('onboarding.underageBody')}>
        <Button variant="quiet" label={t('common.back')} onPress={() => move(-1)} testID="onboarding-back" />
      </StepLayout>
    );
  }

  if (step === 'reasons') {
    const saving = saveState === 'saving';
    return (
      <StepLayout title={t('onboarding.reasonsTitle')} body={t('onboarding.reasonsBody')}>
        <MultiChips
          label={t('onboarding.reasonsTitle')}
          options={REASONS.map((reason) => ({ value: reason, label: t(`onboarding.reasons.${reason}`) }))}
          values={reasons}
          onChange={(values) => {
            if (!saving) setReasons(values);
          }}
        />
        {saveState === 'failed' ? <AppText variant="bodyStrong">{t('common.saveFailed')}</AppText> : null}
        <Button
          label={t('onboarding.goToToday')}
          onPress={() => void finish()}
          disabled={saving}
          testID="onboarding-go-to-today"
        />
        <Button
          variant="secondary"
          label={t('onboarding.personalizeMore')}
          onPress={() => move(1)}
          disabled={saving}
          testID={reasons.length ? 'onboarding-continue' : 'onboarding-skip'}
        />
        <Button
          variant="quiet"
          label={t('common.back')}
          onPress={() => move(-1)}
          disabled={saving}
          testID="onboarding-back"
        />
      </StepLayout>
    );
  }

  if (step === 'energy') {
    return (
      <StepLayout title={t('onboarding.energyTitle')} body={t('onboarding.energyBody')}>
        <ChoiceChips
          label={t('onboarding.energyTitle')}
          options={ENERGY_LEVELS.map((level) => ({ value: level, label: t(`onboarding.energy.${level}`) }))}
          value={energy ?? ''}
          onChange={(value) => setEnergy(value === '' ? null : value)}
        />
        <AppText tone="muted">{t('onboarding.energyResult', { count: dailyLoad(energy) })}</AppText>
        {nav(() => setEnergy(null))}
      </StepLayout>
    );
  }

  if (step === 'personal') {
    return (
      <StepLayout title={t('onboarding.personalTitle')}>
        <AppText variant="label">{t('onboarding.languageLabel')}</AppText>
        <ChoiceChips
          label={t('onboarding.languageLabel')}
          options={LANGUAGES.map((code) => ({ value: code, label: LANGUAGE_NAMES[code] }))}
          value={language}
          onChange={setLanguage}
        />
        <AppText variant="label">{t('onboarding.faithLabel')}</AppText>
        <ChoiceChips
          label={t('onboarding.faithLabel')}
          options={FAITH_PRACTICES.map((practice) => ({ value: practice, label: t(`onboarding.faith.${practice}`) }))}
          value={faith ?? ''}
          onChange={(value) => setFaith(value === '' ? null : value)}
        />
        <AppText variant="caption" tone="muted">
          {t('onboarding.faithNote')}
        </AppText>
        {visiblePacks().length > 0 ? (
          <>
            <AppText variant="label">{t('onboarding.cultureLabel')}</AppText>
            <CulturePicker save={false} />
          </>
        ) : null}
        {nav(() => {
          setFaith(null);
          useProfile.setState({ culturePacks: [] });
        })}
      </StepLayout>
    );
  }

  if (step === 'contact') {
    return (
      <StepLayout title={t('onboarding.contactTitle')} body={t('onboarding.contactBody')}>
        <TrustedContactForm onSaved={() => move(1)} />
        <Button variant="quiet" label={t('common.skip')} onPress={() => move(1)} testID="onboarding-skip" />
        <Button variant="quiet" label={t('common.back')} onPress={() => move(-1)} testID="onboarding-back" />
      </StepLayout>
    );
  }

  if (saveState === 'failed') {
    return (
      <StepLayout title={t('onboarding.firstWinTitle')} body={t('common.saveFailed')}>
        <Button label={t('onboarding.goToToday')} onPress={() => void finish()} testID="onboarding-retry" />
      </StepLayout>
    );
  }

  return (
    <BreatheScreen
      heading={t('onboarding.firstWinTitle')}
      closeLabel={t('onboarding.goToToday')}
      skipLabel={t('onboarding.firstWinSkip')}
      onClose={() => void finish()}
    />
  );
}
