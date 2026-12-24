import { useTranslation } from 'react-i18next';

import type { RecoveryGoal } from './repo';

export function useGoalName(): (goal: Pick<RecoveryGoal, 'type' | 'name'>) => string {
  const { t } = useTranslation();
  return (goal) => goal.name ?? t(`recovery.types.${goal.type}`);
}
