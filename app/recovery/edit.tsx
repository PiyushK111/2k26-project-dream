import { useLocalSearchParams, useRouter } from 'expo-router';

import { RecoveryForm } from '@/features/recovery/RecoveryForm';

export default function RecoveryEditRoute() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <RecoveryForm id={id ? id : null} onDone={() => router.back()} />;
}
