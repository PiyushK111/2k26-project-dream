import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { useLanguage } from '@/lib/i18n/useLanguage';

import { useProfile } from '@/features/profile/store';

import { CulturePicker } from './CulturePicker';
import { chosenPacks, visiblePacks } from './packs';

export function CultureScreen({ onOpenPack }: { onOpenPack: (id: string) => void }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const chosen = chosenPacks(useProfile((state) => state.culturePacks));
  if (visiblePacks().length === 0) {
    return (
      <Screen>
        <AppText>{t('culture.empty')}</AppText>
      </Screen>
    );
  }
  return (
    <Screen>
      <AppText>{t('culture.body')}</AppText>
      <CulturePicker save />
      {chosen.map((pack) => (
        <Card key={pack.id}>
          <Button variant="secondary" label={pack.title[language]} onPress={() => onOpenPack(pack.id)} testID={`pack-${pack.id}`} />
          <AppText variant="caption" tone="muted">
            {pack.about[language]}
          </AppText>
        </Card>
      ))}
    </Screen>
  );
}
