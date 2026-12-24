import {
  addDays,
  addMonths,
  daysBetween,
  daysInMonth,
  firstOfMonth,
  isLeapYear,
  lastOfMonth,
  parseLocalDate,
  toLocalDate,
} from '@/lib/dates';

describe('leap years and month lengths', () => {
  it('knows leap years, including century rules', () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2025)).toBe(false);
    expect(isLeapYear(1900)).toBe(false);
    expect(isLeapYear(2000)).toBe(true);
  });

  it('gives the right number of days in each month', () => {
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2025, 2)).toBe(28);
    expect(daysInMonth(2026, 4)).toBe(30);
    expect(daysInMonth(2026, 12)).toBe(31);
  });

  it('rejects dates that do not exist', () => {
    expect(() => parseLocalDate('2025-02-29')).toThrow();
    expect(() => parseLocalDate('2026-04-31')).toThrow();
    expect(() => parseLocalDate('2026-13-01')).toThrow();
    expect(() => parseLocalDate('26-1-1')).toThrow();
    expect(parseLocalDate('2024-02-29')).toEqual({ year: 2024, month: 2, day: 29 });
  });
});

describe('day arithmetic', () => {
  it('crosses month and year ends', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2025-02-28', 1)).toBe('2025-03-01');
  });

  it('counts days between dates, so a 10-day gap is 10', () => {
    expect(daysBetween('2026-12-14', '2026-12-24')).toBe(10);
    expect(daysBetween('2026-12-24', '2026-12-14')).toBe(-10);
    expect(daysBetween('2024-02-01', '2024-03-01')).toBe(29);
  });

  it('finds the first and last day of a month', () => {
    expect(firstOfMonth('2026-12-24')).toBe('2026-12-01');
    expect(lastOfMonth('2024-02-10')).toBe('2024-02-29');
    expect(lastOfMonth('2025-02-10')).toBe('2025-02-28');
  });

  it('adds months and clamps to the month end', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29');
    expect(addMonths('2026-11-15', 3)).toBe('2027-02-15');
    expect(addMonths('2026-01-15', -2)).toBe('2025-11-15');
  });
});

describe('time zones', () => {
  it('gives each zone its own calendar date for the same instant', () => {
    const instant = new Date('2026-12-31T20:00:00Z');
    expect(toLocalDate(instant, 'Asia/Kolkata')).toBe('2027-01-01');
    expect(toLocalDate(instant, 'America/Los_Angeles')).toBe('2026-12-31');
    expect(toLocalDate(instant, 'UTC')).toBe('2026-12-31');
  });

  it('handles a leap day across zones', () => {
    const instant = new Date('2024-02-29T23:30:00Z');
    expect(toLocalDate(instant, 'Asia/Kolkata')).toBe('2024-03-01');
    expect(toLocalDate(instant, 'Europe/London')).toBe('2024-02-29');
  });
});
