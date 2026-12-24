import { useRouter } from 'expo-router';

import { SafetyPlanScreen } from '@/features/safety/SafetyPlanScreen';

export default function SafetyPlanRoute() {
  const router = useRouter();
  return <SafetyPlanScreen onDone={() => router.back()} />;
}
