import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';

import { RoomScreen } from '@/features/circles/RoomScreen';
import { FEATURES } from '@/lib/features';

export default function CircleRoute() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  if (!FEATURES.circles || !id) return <Redirect href="/" />;
  return <RoomScreen circleId={id} onOpenHelp={() => router.push('/help')} />;
}
