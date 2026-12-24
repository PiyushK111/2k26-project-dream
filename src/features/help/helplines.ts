import { getLocales } from 'expo-localization';
import { z } from 'zod';

import raw from '@content/helplines.json';

const localized = z.object({ en: z.string().min(1), hi: z.string().min(1) });
const dialable = z.string().regex(/^\+?[0-9]{2,15}$/, 'digits only, so it can be dialled');

const helplineSchema = z.object({
  id: z.string().min(1),
  name: localized,
  description: localized,
  phone: dialable,
  sms: dialable.nullable(),
  source_url: z.string().url(),
  /** ISO date a team member last checked the number against its official source; null = not yet. */
  last_verified: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
});

const countrySchema = z.object({
  code: z.string().regex(/^[A-Z]{2}$/),
  name: localized,
  emergency: z.array(dialable).min(1),
  lines: z.array(helplineSchema).min(1),
});

const fileSchema = z.object({
  version: z.number().int().positive(),
  directory_url: z.string().url(),
  countries: z.array(countrySchema).min(1),
});

export type Helpline = z.infer<typeof helplineSchema>;
export type HelplineCountry = z.infer<typeof countrySchema>;
export type HelplineFile = z.infer<typeof fileSchema>;

/** Parses helpline content and throws if it is malformed. Exported for tests. */
export function parseHelplines(input: unknown): HelplineFile {
  return fileSchema.parse(input);
}

/** Bundled with the app, so it is available offline and without an account. */
export const helplines: HelplineFile = parseHelplines(raw);

/** A supported country code, or 'OTHER' when we have no number for the user's country. */
export type CountryChoice = string;
export const OTHER_COUNTRY = 'OTHER';

export function countryCodes(): string[] {
  return helplines.countries.map((country) => country.code);
}

export function isCountryChoice(value: unknown): value is CountryChoice {
  return typeof value === 'string' && (value === OTHER_COUNTRY || countryCodes().includes(value));
}

export function findCountry(choice: CountryChoice): HelplineCountry | null {
  return helplines.countries.find((country) => country.code === choice) ?? null;
}

/**
 * First guess from the phone's region setting. The user can change it on the
 * Help screen. Nothing but the helpline list is inferred from this.
 */
export function deviceCountry(): CountryChoice {
  try {
    const region = getLocales()[0]?.regionCode?.toUpperCase();
    return region && countryCodes().includes(region) ? region : OTHER_COUNTRY;
  } catch {
    return OTHER_COUNTRY;
  }
}
