import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import { DbProvider } from '@/db/DbContext';
import { useTrustedContact } from '@/features/help/trustedContact';
import { useProfile, useSession } from '@/features/profile/store';
import i18n from '@/lib/i18n';
import { useSettings } from '@/lib/settings';

import type { TestDb } from './nodeDb';

export function renderWithDb(ui: ReactElement, db: TestDb) {
  return render(<DbProvider db={db}>{ui}</DbProvider>);
}

/** Puts the in-memory stores back to a fresh install, in English. */
export async function resetApp(): Promise<void> {
  await i18n.changeLanguage('en');
  useSettings.setState({ language: 'en', themePreference: 'system', country: 'IN' });
  useProfile.setState({ energyLevel: null, reasons: [], onboardingDone: false, faithPractice: null, culturePacks: [] });
  useSession.setState({ returnGapDays: 0 });
  useTrustedContact.setState({ contact: null });
}
