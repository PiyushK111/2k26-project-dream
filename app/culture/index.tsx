import { useRouter } from 'expo-router';

import { CultureScreen } from '@/features/culture/CultureScreen';

export default function CultureRoute() {
  const router = useRouter();
  return <CultureScreen onOpenPack={(pack) => router.push({ pathname: '/culture/[pack]', params: { pack } })} />;
}
