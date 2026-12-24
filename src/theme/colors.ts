export type ColorScheme = 'light' | 'dark';

export interface Palette {
  background: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  text: string;
  textMuted: string;
  /** Deep green accent: main actions. */
  primary: string;
  onPrimary: string;
  /** Warm sunrise accent: the Help button and gentle highlights. */
  sunrise: string;
  onSunrise: string;
  /** Sunrise tone that is readable as text on the background. */
  sunriseText: string;
}

export const palettes: Record<ColorScheme, Palette> = {
  light: {
    background: '#FAF7F2',
    surface: '#FFFFFF',
    surfaceMuted: '#F1ECE3',
    border: '#D9D2C5',
    text: '#1F2A26',
    textMuted: '#55625C',
    primary: '#1F5C4A',
    onPrimary: '#FFFFFF',
    sunrise: '#F2B56B',
    onSunrise: '#3A2206',
    sunriseText: '#9A4A12',
  },
  dark: {
    background: '#121815',
    surface: '#1C2420',
    surfaceMuted: '#26302B',
    border: '#3A463F',
    text: '#EDF1EE',
    textMuted: '#A9B5AE',
    primary: '#86D1B5',
    onPrimary: '#0E2A21',
    sunrise: '#F0A85C',
    onSunrise: '#2E1B05',
    sunriseText: '#F3B877',
  },
};

function channel(value: number): number {
  const s = value / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function luminance(hex: string): number {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!match) throw new Error(`Not a 6-digit hex colour: ${hex}`);
  const [r, g, b] = [match[1], match[2], match[3]].map((part) => channel(parseInt(part as string, 16))) as [
    number,
    number,
    number,
  ];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.x contrast ratio between two 6-digit hex colours. */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
