import { useEffect, useState } from 'react';

/** Whole seconds since `startedAt`, by the clock, so time in the background still counts. */
export function useElapsed(startedAt: number | null, stopAfterSeconds = Infinity): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (startedAt === null) return;
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current - startedAt >= stopAfterSeconds * 1000) clearInterval(timer);
    }, 250);
    return () => clearInterval(timer);
  }, [startedAt, stopAfterSeconds]);
  return startedAt === null ? 0 : Math.max(0, Math.floor((now - startedAt) / 1000));
}

export function clockText(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** The current time, for use in event handlers. */
export function timestamp(): number {
  return Date.now();
}
