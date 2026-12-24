import { useRouter } from 'expo-router';

import { BreatheScreen } from '@/features/help/BreatheScreen';

export default function BreatheRoute() {
  const router = useRouter();
  return <BreatheScreen onClose={() => router.back()} />;
}
