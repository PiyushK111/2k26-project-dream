import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { today, type LocalDate } from '@/lib/dates';

/** Today's date, refreshed when the app comes back to the foreground (for example after midnight). */
export function useToday(): LocalDate {
  const [date, setDate] = useState(() => today());
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setDate(today());
    });
    return () => subscription.remove();
  }, []);
  return date;
}
