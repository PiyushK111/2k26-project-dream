import { useLocalSearchParams, useRouter } from 'expo-router';

import { ActionForm } from '@/features/plan/ActionForm';

export default function ActionRoute() {
  const router = useRouter();
  const { id, milestoneId } = useLocalSearchParams<{ id?: string; milestoneId?: string }>();
  return <ActionForm id={id ? id : null} milestoneId={milestoneId ? milestoneId : null} onDone={() => router.back()} />;
}
