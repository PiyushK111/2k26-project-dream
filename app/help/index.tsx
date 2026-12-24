import { useRouter } from 'expo-router';

import { Screen } from '@/components/Screen';
import { HelpContent } from '@/features/help/HelpContent';

export default function HelpRoute() {
  const router = useRouter();
  return (
    <Screen>
      <HelpContent
        onOpenBreathe={() => router.push('/help/breathe')}
        onOpenGrounding={() => router.push('/help/grounding')}
        onOpenSafetyPlan={() => router.push('/safety-plan')}
      />
    </Screen>
  );
}
