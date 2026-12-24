import { contrastRatio, palettes, type ColorScheme } from '@/theme/colors';

const AA_TEXT = 4.5;

describe.each<ColorScheme>(['light', 'dark'])('%s palette meets WCAG AA for text', (scheme) => {
  const c = palettes[scheme];
  const pairs: [string, string, string][] = [
    ['text on background', c.text, c.background],
    ['text on surface', c.text, c.surface],
    ['muted text on background', c.textMuted, c.background],
    ['muted text on surface', c.textMuted, c.surface],
    ['primary button label', c.onPrimary, c.primary],
    ['primary as text on background', c.primary, c.background],
    ['primary as text on surface', c.primary, c.surface],
    ['help button label', c.onSunrise, c.sunrise],
    ['sunrise text on background', c.sunriseText, c.background],
  ];

  it.each(pairs)('%s', (_name, foreground, background) => {
    expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(AA_TEXT);
  });
});

it('computes known contrast ratios', () => {
  expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
  expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
});
