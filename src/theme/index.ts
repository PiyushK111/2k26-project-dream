import { useColorScheme } from 'react-native';

import { useSettings } from '@/lib/settings';

import { palettes, type ColorScheme, type Palette } from './colors';

export * from './colors';
export * from './spacing';
export * from './typography';

export interface Theme {
  scheme: ColorScheme;
  colors: Palette;
}

export function useTheme(): Theme {
  const system = useColorScheme();
  const preference = useSettings((state) => state.themePreference);
  const scheme: ColorScheme = preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : preference;
  return { scheme, colors: palettes[scheme] };
}
