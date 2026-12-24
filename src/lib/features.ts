/**
 * Build-time feature switches.
 * Circles is built but stays hidden until trained moderators are assigned.
 * EXPO_PUBLIC_CIRCLES=1 shows it in an internal test build.
 */
export const FEATURES = {
  circles: process.env.EXPO_PUBLIC_CIRCLES === '1',
} as const;

/** Where the published privacy policy lives. Both stores ask for a link inside the app. */
export const PRIVACY_URL: string | null = process.env.EXPO_PUBLIC_PRIVACY_URL || null;
