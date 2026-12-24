import { useLocalSearchParams, useRouter } from 'expo-router';

import { GoalForm } from '@/features/plan/GoalForm';
import { today, yearOf } from '@/lib/dates';

export default function GoalRoute() {
  const router = useRouter();
  const { id, year } = useLocalSearchParams<{ id?: string; year?: string }>();
  const parsedYear = Number(year);
  return (
    <GoalForm
      id={id ? id : null}
      year={Number.isInteger(parsedYear) && parsedYear > 2000 ? parsedYear : yearOf(today())}
      onDone={() => router.back()}
    />
  );
}
