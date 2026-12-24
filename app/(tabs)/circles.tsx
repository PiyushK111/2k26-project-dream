import { Redirect, useRouter } from 'expo-router';

import { CirclesScreen } from '@/features/circles/CirclesScreen';
import { FEATURES } from '@/lib/features';

export default function CirclesTab() {
  const router = useRouter();
  // Hidden from the tab bar and not reachable by link until Circles is switched on.
  if (!FEATURES.circles) return <Redirect href="/" />;
  return <CirclesScreen onSignIn={() => router.push('/account')} onOpen={(id) => router.push({ pathname: '/circle/[id]', params: { id } })} />;
}
