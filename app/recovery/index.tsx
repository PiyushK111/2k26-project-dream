import { useRouter } from 'expo-router';

import { RecoveryScreen } from '@/features/recovery/RecoveryScreen';

export default function RecoveryRoute() {
  const router = useRouter();
  return (
    <RecoveryScreen
      onEdit={(id) => router.push({ pathname: '/recovery/edit', params: { id: id ?? '' } })}
      onUrge={(id) => router.push({ pathname: '/recovery/urge', params: { id } })}
      onLapse={(id) => router.push({ pathname: '/recovery/urge', params: { id, start: 'log-lapse' } })}
    />
  );
}
