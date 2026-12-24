import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';

import { ActivityScreen } from '@/features/journey/ActivityScreen';
import { isActivity } from '@/features/journey/repo';

export default function ActivityRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  if (!isActivity(id)) return <Redirect href="/" />;
  return <ActivityScreen key={id} id={id} onDone={() => router.canGoBack() ? router.back() : router.replace('/')} />;
}
