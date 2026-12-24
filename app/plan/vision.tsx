import { useRouter } from 'expo-router';

import { VisionForm } from '@/features/plan/VisionForm';

export default function VisionRoute() {
  const router = useRouter();
  return <VisionForm onDone={() => router.back()} />;
}
