import { useRouter } from 'expo-router';

import { GroundingScreen } from '@/features/help/GroundingScreen';

export default function GroundingRoute() {
  const router = useRouter();
  return <GroundingScreen onClose={() => router.back()} />;
}
