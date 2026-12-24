import { create } from 'zustand';

import { deviceCountry, isCountryChoice, type CountryChoice } from '@/features/help/helplines';

import i18n, { deviceLanguage, isLanguage, type Language } from './i18n';

export type ThemePreference = 'system' | 'light' | 'dark';
export type SettingKey = 'language' | 'theme' | 'country';
export type StoredSettings = Partial<Record<SettingKey, string>>;

type Persister = (key: SettingKey, value: string) => Promise<void>;

/**
 * Settings live in memory first and are saved through an optional persister.
 * This keeps Help usable even if the local database cannot be opened.
 */
let persister: Persister | null = null;

export function setSettingsPersister(next: Persister | null): void {
  persister = next;
}

function save(key: SettingKey, value: string): void {
  persister?.(key, value).catch(() => {
    // The choice still applies for this session; it is simply not remembered.
  });
}

function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}

interface SettingsState {
  language: Language;
  themePreference: ThemePreference;
  country: CountryChoice;
  hydrate: (stored: StoredSettings) => void;
  setLanguage: (language: Language) => void;
  setThemePreference: (preference: ThemePreference) => void;
  setCountry: (country: CountryChoice) => void;
}

export const useSettings = create<SettingsState>((set) => ({
  language: deviceLanguage(),
  themePreference: 'system',
  country: deviceCountry(),
  hydrate: (stored) => {
    const next: Partial<SettingsState> = {};
    if (isLanguage(stored.language)) next.language = stored.language;
    if (isThemePreference(stored.theme)) next.themePreference = stored.theme;
    if (isCountryChoice(stored.country)) next.country = stored.country;
    set(next);
    if (next.language) void i18n.changeLanguage(next.language);
  },
  setLanguage: (language) => {
    set({ language });
    void i18n.changeLanguage(language);
    save('language', language);
  },
  setThemePreference: (themePreference) => {
    set({ themePreference });
    save('theme', themePreference);
  },
  setCountry: (country) => {
    set({ country });
    save('country', country);
  },
}));
