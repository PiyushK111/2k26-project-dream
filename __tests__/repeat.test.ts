import { isDueOn, parseRepeatRule, serializeRepeatRule, type RepeatRule } from '@/features/plan/repeat';
import { isoWeekday } from '@/lib/dates';

describe('repeat rules', () => {
  it('knows the weekday of a date', () => {
    expect(isoWeekday('2026-12-24')).toBe(4); // Thursday
    expect(isoWeekday('2026-12-27')).toBe(7); // Sunday
    expect(isoWeekday('2024-02-29')).toBe(4); // leap day, Thursday
  });

  it('a one-off action is due on its day only', () => {
    const rule: RepeatRule = { type: 'once', date: '2026-12-24' };
    expect(isDueOn(rule, '2026-12-24')).toBe(true);
    expect(isDueOn(rule, '2026-12-25')).toBe(false);
    expect(isDueOn(rule, '2026-12-23')).toBe(false);
  });

  it('a daily action is due every day, across month and year ends', () => {
    const rule: RepeatRule = { type: 'daily' };
    for (const date of ['2026-12-31', '2027-01-01', '2024-02-29', '2025-03-01']) expect(isDueOn(rule, date)).toBe(true);
  });

  it('a weekly action is due on its weekdays only', () => {
    const rule: RepeatRule = { type: 'weekly', days: [1, 4] }; // Monday, Thursday
    expect(isDueOn(rule, '2026-12-24')).toBe(true);
    expect(isDueOn(rule, '2026-12-25')).toBe(false);
    expect(isDueOn(rule, '2026-12-28')).toBe(true);
    expect(isDueOn(rule, '2027-01-04')).toBe(true);
  });

  it('survives storage and treats unreadable rules as never due', () => {
    const rule: RepeatRule = { type: 'weekly', days: [2, 6] };
    expect(parseRepeatRule(serializeRepeatRule(rule))).toEqual(rule);
    expect(parseRepeatRule(null)).toBeNull();
    expect(parseRepeatRule('not json')).toBeNull();
    expect(parseRepeatRule('{"type":"weekly","days":[9]}')).toBeNull();
    expect(isDueOn(null, '2026-12-24')).toBe(false);
  });
});
