export type BreathPhase = 'in' | 'hold' | 'out';

interface BreathPattern {
  steps: readonly { phase: BreathPhase; seconds: number }[];
  cycles: number;
}

/** Each pattern lasts about a minute and then ends. */
export const BREATH_PATTERNS = {
  calm: { steps: [{ phase: 'in', seconds: 4 }, { phase: 'out', seconds: 6 }], cycles: 6 },
  box: {
    steps: [
      { phase: 'in', seconds: 4 },
      { phase: 'hold', seconds: 4 },
      { phase: 'out', seconds: 4 },
      { phase: 'hold', seconds: 4 },
    ],
    cycles: 4,
  },
} as const satisfies Record<string, BreathPattern>;
export type BreathPatternId = keyof typeof BREATH_PATTERNS;

const cycleSeconds = (pattern: BreathPattern): number => pattern.steps.reduce((sum, step) => sum + step.seconds, 0);

export function breathTotalSeconds(pattern: BreathPattern): number {
  return cycleSeconds(pattern) * pattern.cycles;
}

export interface BreathMoment {
  phase: BreathPhase | 'done';
  /** Seconds left in the current phase, counting down to 1. Zero when done. */
  secondsLeft: number;
}

export function breathMomentAt(elapsedSec: number, pattern: BreathPattern = BREATH_PATTERNS.calm): BreathMoment {
  if (elapsedSec >= breathTotalSeconds(pattern)) return { phase: 'done', secondsLeft: 0 };
  let left = Math.max(0, Math.floor(elapsedSec)) % cycleSeconds(pattern);
  for (const step of pattern.steps) {
    if (left < step.seconds) return { phase: step.phase, secondsLeft: step.seconds - left };
    left -= step.seconds;
  }
  return { phase: 'done', secondsLeft: 0 };
}
