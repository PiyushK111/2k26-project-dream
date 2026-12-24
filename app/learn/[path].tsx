import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';

import { PATHS } from '@/features/learn/lessons';
import { PathScreen } from '@/features/learn/PathScreen';

export default function PathRoute() {
  const router = useRouter();
  const { path } = useLocalSearchParams<{ path: string }>();
  const known = PATHS.find((id) => id === path);
  if (!known) return <Redirect href="/learn" />;
  return <PathScreen path={known} onOpenLesson={(id) => router.push({ pathname: '/learn/lesson/[id]', params: { id } })} />;
}
