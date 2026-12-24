import { BREATH_PATTERNS, breathMomentAt, breathTotalSeconds } from '@/features/help/breathing';

describe('one-minute breathing', () => {
  it('lasts exactly one minute', () => {
    expect(breathTotalSeconds(BREATH_PATTERNS.calm)).toBe(60);
    expect(breathTotalSeconds(BREATH_PATTERNS.box)).toBe(64);
    expect([0, 4, 8, 12, 16, 64].map((s) => breathMomentAt(s, BREATH_PATTERNS.box).phase)).toEqual(['in', 'hold', 'out', 'hold', 'in', 'done']);
  });

  it('breathes in for 4 seconds, then out for 6', () => {
    expect(breathMomentAt(0)).toEqual({ phase: 'in', secondsLeft: 4 });
    expect(breathMomentAt(3)).toEqual({ phase: 'in', secondsLeft: 1 });
    expect(breathMomentAt(4)).toEqual({ phase: 'out', secondsLeft: 6 });
    expect(breathMomentAt(9)).toEqual({ phase: 'out', secondsLeft: 1 });
    expect(breathMomentAt(10)).toEqual({ phase: 'in', secondsLeft: 4 });
  });

  it('has a clear end', () => {
    expect(breathMomentAt(59)).toEqual({ phase: 'out', secondsLeft: 1 });
    expect(breathMomentAt(60)).toEqual({ phase: 'done', secondsLeft: 0 });
    expect(breathMomentAt(600)).toEqual({ phase: 'done', secondsLeft: 0 });
  });
});
