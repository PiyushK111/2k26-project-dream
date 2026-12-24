import { Redirect } from 'expo-router';

import { OnboardingFlow } from '@/features/onboarding/OnboardingFlow';
import { useProfile } from '@/features/profile/store';

export default function OnboardingRoute() {
  // Finishing the flow marks the profile as done, and this redirect then leads to Today.
  const done = useProfile((state) => state.onboardingDone);
  if (done) return <Redirect href="/" />;
  return <OnboardingFlow onDone={() => undefined} />;
}
