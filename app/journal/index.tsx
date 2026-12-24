import { useRouter } from 'expo-router';

import { JournalScreen } from '@/features/journal/JournalScreen';

export default function JournalRoute() {
  const router = useRouter();
  return <JournalScreen onOpen={(id) => router.push({ pathname: '/journal/entry', params: { id: id ?? '' } })} />;
}
