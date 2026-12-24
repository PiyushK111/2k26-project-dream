import { useLocalSearchParams, useRouter } from 'expo-router';

import { UrgeScreen } from '@/features/recovery/UrgeScreen';

export default function UrgeRoute() {
  const router = useRouter();
  const { id, start } = useLocalSearchParams<{ id?: string; start?: string }>();
  return (
    <UrgeScreen
      goalId={id}
      start={start === 'log-lapse' ? 'log-lapse' : 'timer'}
      onOpenHelp={() => router.push('/help')}
      onDone={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}
