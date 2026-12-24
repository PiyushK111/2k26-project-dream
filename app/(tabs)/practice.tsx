import { useRouter } from 'expo-router';

import { PracticeScreen } from '@/features/practice/PracticeScreen';

export default function PracticeTab() {
  const router = useRouter();
  return <PracticeScreen onOpen={(id) => router.push({ pathname: '/practice/[id]', params: { id } })} />;
}
