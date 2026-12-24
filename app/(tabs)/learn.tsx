import { useRouter } from 'expo-router';

import { LearnScreen } from '@/features/learn/LearnScreen';

export default function LearnTab() {
  const router = useRouter();
  return (
    <LearnScreen
      onOpenPath={(path) => router.push({ pathname: '/learn/[path]', params: { path } })}
      onActivity={(id) => router.push({ pathname: '/activity/[id]', params: { id } })}
    />
  );
}
