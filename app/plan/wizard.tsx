import { useRouter } from 'expo-router';

import { PlanWizard } from '@/features/plan/PlanWizard';

export default function PlanWizardRoute() {
  const router = useRouter();
  // The wizard ends on Today, where its first action is waiting.
  return <PlanWizard onDone={() => router.dismissTo('/')} />;
}
