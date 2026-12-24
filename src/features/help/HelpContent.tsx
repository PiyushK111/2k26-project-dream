import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ChoiceChips } from '@/components/ChoiceChips';
import { isLanguage, type Language } from '@/lib/i18n';
import { useSettings } from '@/lib/settings';
import { spacing } from '@/theme';

import { OTHER_COUNTRY, findCountry, helplines } from './helplines';
import { dialable, useTrustedContact } from './trustedContact';

interface Props {
  /** Omitted on the database-error screen, where navigation is not available. */
  onOpenBreathe?: () => void;
  onOpenGrounding?: () => void;
  onOpenSafetyPlan?: () => void;
}

/**
 * Everything on the Help screen. It reads only bundled content and in-memory
 * settings, so it works offline, signed out, and even if the database is broken.
 */
export function HelpContent({ onOpenBreathe, onOpenGrounding, onOpenSafetyPlan }: Props) {
  const { t, i18n } = useTranslation();
  const lang: Language = isLanguage(i18n.language) ? i18n.language : 'en';
  const choice = useSettings((state) => state.country);
  const setCountry = useSettings((state) => state.setCountry);
  const [problem, setProblem] = useState<string | null>(null);
  const country = findCountry(choice);
  const trusted = useTrustedContact((state) => state.contact);

  const open = (url: string, failure: string) => {
    setProblem(null);
    Linking.openURL(url).catch(() => setProblem(failure));
  };
  const call = (number: string) => open(`tel:${number}`, t('help.callFailed', { number }));
  const text = (number: string) => open(`sms:${number}`, t('help.callFailed', { number }));

  const countryOptions = [
    ...helplines.countries.map((item) => ({ value: item.code, label: item.name[lang] })),
    { value: OTHER_COUNTRY, label: t('help.otherCountry') },
  ];

  return (
    <View style={{ gap: spacing.lg }}>
      <AppText>{t('help.intro')}</AppText>

      {problem ? (
        <Card accessibilityLiveRegion="assertive">
          <AppText variant="bodyStrong">{problem}</AppText>
        </Card>
      ) : null}

      <View style={{ gap: spacing.md }}>
        <AppText variant="heading">{t('help.talkHeading')}</AppText>
        {country ? (
          country.lines.map((line) => (
            <Card key={line.id}>
              <AppText variant="bodyStrong">{line.name[lang]}</AppText>
              <AppText tone="muted">{line.description[lang]}</AppText>
              <Button
                label={t('help.call', { number: line.phone })}
                onPress={() => call(line.phone)}
                testID={`call-${line.id}`}
              />
              {line.sms ? (
                <Button
                  variant="secondary"
                  label={t('help.text', { number: line.sms })}
                  onPress={() => text(line.sms as string)}
                  testID={`text-${line.id}`}
                />
              ) : null}
              {line.last_verified === null ? (
                <AppText variant="caption" tone="muted">
                  {t('help.unverified')}
                </AppText>
              ) : null}
            </Card>
          ))
        ) : (
          <AppText>{t('help.otherBody')}</AppText>
        )}
      </View>

      {trusted ? (
        <Card>
          <AppText variant="bodyStrong">{t('trusted.heading')}</AppText>
          <Button
            label={t('trusted.call', { name: trusted.name })}
            onPress={() => call(dialable(trusted.phone))}
            testID="call-trusted"
          />
        </Card>
      ) : null}

      {country ? (
        <Card>
          <AppText variant="bodyStrong">{t('help.emergencyHeading')}</AppText>
          <AppText tone="muted">{t('help.emergencyBody')}</AppText>
          {country.emergency.map((number) => (
            <Button
              key={number}
              variant="secondary"
              label={t('help.call', { number })}
              onPress={() => call(number)}
              testID={`emergency-${number}`}
            />
          ))}
        </Card>
      ) : null}

      <View style={{ gap: spacing.sm }}>
        <AppText variant="bodyStrong">{t('help.countryHeading')}</AppText>
        <ChoiceChips
          label={t('help.countryHeading')}
          options={countryOptions}
          value={choice}
          onChange={setCountry}
        />
      </View>

      <View style={{ gap: spacing.sm }}>
        <Button
          variant="secondary"
          label={t('help.directory')}
          accessibilityHint={t('help.directoryNote')}
          onPress={() => open(helplines.directory_url, t('help.linkFailed', { url: helplines.directory_url }))}
          testID="helpline-directory"
        />
        <AppText variant="caption" tone="muted">
          {t('help.directoryNote')}
        </AppText>
      </View>

      {onOpenBreathe && onOpenGrounding ? (
        <View style={{ gap: spacing.md }}>
          <AppText variant="heading">{t('help.calmHeading')}</AppText>
          <Button variant="secondary" label={t('help.breathe')} onPress={onOpenBreathe} testID="open-breathe" />
          <Button variant="secondary" label={t('help.grounding')} onPress={onOpenGrounding} testID="open-grounding" />
          {onOpenSafetyPlan ? <Button variant="secondary" label={t('safety.open')} onPress={onOpenSafetyPlan} testID="open-safety-plan" /> : null}
        </View>
      ) : null}

      <AppText variant="caption" tone="muted">
        {t('help.disclaimer')}
      </AppText>
    </View>
  );
}
