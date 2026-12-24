import { useRouter } from 'expo-router';

import { TodayScreen } from '@/features/today/TodayScreen';

export default function TodayTab() {
  const router = useRouter();
  return (
    <TodayScreen
      onOpenHelp={() => router.push('/help')}
      onActivity={(id) => router.push({ pathname: '/activity/[id]', params: { id } })}
      onUrge={() => router.push('/recovery/urge')}
      onOpenBreathe={() => router.push('/help/breathe')}
      onOpenWizard={() => router.push('/plan/wizard')}
      onOpenLesson={(id) => router.push({ pathname: '/learn/lesson/[id]', params: { id } })}
      onAddAction={() => router.push('/plan/action')}
    />
  );
}
