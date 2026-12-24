import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { chosenPacks } from '@/features/culture/packs';
import { useProfile } from '@/features/profile/store';
import { spacing } from '@/theme';

export const PRACTICES = ['breathe', 'grounding', 'numberHunt', 'memory', 'stillness', 'jar', 'quiet', 'kindness', 'cultureQuiz'] as const;
export type PracticeId = (typeof PRACTICES)[number];

const GROUPS = [
  { id: 'calm', items: ['breathe', 'grounding'] },
  { id: 'gratitude', items: ['jar'] },
  { id: 'quiet', items: ['quiet'] },
  { id: 'focus', items: ['numberHunt', 'memory', 'stillness'] },
  { id: 'connection', items: ['kindness'] },
  { id: 'culture', items: ['cultureQuiz'] },
] as const satisfies readonly { id: string; items: readonly PracticeId[] }[];

export function PracticeScreen({ onOpen }: { onOpen: (id: PracticeId) => void }) {
  const { t } = useTranslation();
  const practice = useProfile((state) => state.faithPractice);
  const hasCulture = chosenPacks(useProfile((state) => state.culturePacks)).length > 0;
  const chosen = practice !== null && practice !== 'none';
  return (
    <Screen>
      <AppText variant="title">{t('practice.title')}</AppText>
      <AppText tone="muted">{t('practice.body')}</AppText>
      {GROUPS.filter((group) => group.id !== 'culture' || hasCulture).map((group) => (
        <View key={group.id} style={{ gap: spacing.sm }}>
          <AppText variant="heading">{t(`practice.groups.${group.id}`)}</AppText>
          {group.items.map((id) => (
            <Card key={id}>
              <Button
                variant="secondary"
                label={id === 'quiet' && chosen ? t(`onboarding.faith.${practice}`) : t(`practice.${id}.title`)}
                onPress={() => onOpen(id)}
                testID={`practice-${id}`}
              />
              <AppText variant="caption" tone="muted">
                {id === 'quiet' && chosen ? t('practice.quiet.practiceBody') : t(`practice.${id}.body`)}
              </AppText>
            </Card>
          ))}
        </View>
      ))}
    </Screen>
  );
}
