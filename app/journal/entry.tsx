import { useLocalSearchParams, useRouter } from 'expo-router';

import { JournalEditor } from '@/features/journal/JournalEditor';

export default function JournalEntryRoute() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <JournalEditor id={id ? id : null} onDone={() => router.back()} onOpenHelp={() => router.replace('/help')} />;
}
