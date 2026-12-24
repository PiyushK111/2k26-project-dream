import { useRouter } from 'expo-router';

import { AccountScreen } from '@/features/account/AccountScreen';

export default function AccountRoute() {
  const router = useRouter();
  return <AccountScreen onDeleted={() => router.replace('/onboarding')} />;
}
