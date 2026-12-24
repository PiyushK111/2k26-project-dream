import { Redirect, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { CultureQuiz } from '@/features/games/CultureQuiz';
import { KindnessQuest } from '@/features/games/KindnessQuest';
import { MemoryPairs } from '@/features/games/MemoryPairs';
import { NumberHunt } from '@/features/games/NumberHunt';
import { Stillness } from '@/features/games/Stillness';
import { chosenPacks } from '@/features/culture/packs';
import { GroundingScreen } from '@/features/help/GroundingScreen';
import { BreathePractice } from '@/features/practice/BreathePractice';
import { GratitudeJar } from '@/features/practice/GratitudeJar';
import { PRACTICES } from '@/features/practice/PracticeScreen';
import { QuietTimer } from '@/features/practice/QuietTimer';
import { useProfile } from '@/features/profile/store';

export default function PracticeRoute() {
  const router = useRouter();
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const known = PRACTICES.find((item) => item === id);
  const packs = chosenPacks(useProfile((state) => state.culturePacks));
  if (!known || (known === 'cultureQuiz' && packs.length === 0)) return <Redirect href="/practice" />;
  const done = () => router.back();
  const screens = {
    breathe: <BreathePractice onDone={done} />,
    grounding: <GroundingScreen onClose={done} closeLabel={t('practice.done')} />,
    numberHunt: <NumberHunt onDone={done} />,
    memory: <MemoryPairs onDone={done} />,
    stillness: <Stillness onDone={done} />,
    jar: <GratitudeJar />,
    quiet: <QuietTimer onDone={done} />,
    kindness: <KindnessQuest onDone={done} />,
    cultureQuiz: <CultureQuiz packs={packs} onDone={done} />,
  };
  return (
    <>
      <Stack.Screen options={{ title: known === 'quiet' ? t('practice.quiet.title') : t(`practice.${known}.title`) }} />
      {screens[known]}
    </>
  );
}
