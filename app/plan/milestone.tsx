import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';

import { MilestoneForm } from '@/features/plan/MilestoneForm';

export default function MilestoneRoute() {
  const router = useRouter();
  const { id, goalId } = useLocalSearchParams<{ id?: string; goalId?: string }>();
  if (!goalId) return <Redirect href="/plan" />;
  return <MilestoneForm id={id ? id : null} goalId={goalId} onDone={() => router.back()} />;
}
