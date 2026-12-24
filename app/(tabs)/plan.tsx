import { useRouter } from 'expo-router';

import { PlanScreen } from '@/features/plan/PlanScreen';

export default function PlanTab() {
  const router = useRouter();
  return (
    <PlanScreen
      onStartWizard={() => router.push('/plan/wizard')}
      onEditVision={() => router.push('/plan/vision')}
      onGoal={(id, year) => router.push({ pathname: '/plan/goal', params: { id: id ?? '', year: String(year) } })}
      onMilestone={(id, goalId) => router.push({ pathname: '/plan/milestone', params: { id: id ?? '', goalId } })}
      onAction={(id, milestoneId) =>
        router.push({ pathname: '/plan/action', params: { id: id ?? '', milestoneId: milestoneId ?? '' } })
      }
    />
  );
}
