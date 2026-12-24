import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { loadTrustedContact, removeTrustedContact, useTrustedContact } from '@/features/help/trustedContact';
import { OnboardingFlow } from '@/features/onboarding/OnboardingFlow';
import { getFaithPractice, getProfile } from '@/features/profile/repo';
import { useProfile } from '@/features/profile/store';

import { openTestDb } from './helpers/nodeDb';
import { renderWithDb, resetApp } from './helpers/renderWithDb';

const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));

describe('onboarding', () => {
  beforeEach(async () => {
    await resetApp();
    await removeTrustedContact();
  });

  it('says plainly what the app is and is not', async () => {
    await renderWithDb(<OnboardingFlow onDone={jest.fn()} />, await openTestDb());
    expect(screen.getByText(/not therapy, diagnosis or treatment/)).toBeTruthy();
  });

  it('goes straight to Today with the selected reasons after age confirmation', async () => {
    const db = await openTestDb();
    const onDone = jest.fn();
    await renderWithDb(<OnboardingFlow onDone={onDone} />, db);

    await press('onboarding-begin');
    expect(screen.queryByTestId('onboarding-go-to-today')).toBeNull();
    await press('age-yes');
    await fireEvent.press(screen.getByText('Loneliness'));
    await fireEvent.press(screen.getByText('Anxiety'));
    await fireEvent.press(screen.getByText('Go to Today'));

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    const profile = { energyLevel: null, reasons: ['loneliness', 'anxiety'], onboardingDone: true };
    expect(await getProfile(db)).toEqual(profile);
    expect(useProfile.getState()).toMatchObject({ ...profile, faithPractice: null, culturePacks: [] });
    expect(useTrustedContact.getState().contact).toBeNull();
  });

  it('lets someone leave reasons blank and retry a failed quick save', async () => {
    const db = await openTestDb();
    const onDone = jest.fn();
    await renderWithDb(<OnboardingFlow onDone={onDone} />, db);
    await press('onboarding-begin');
    await press('age-yes');
    jest.spyOn(db, 'runAsync').mockRejectedValueOnce(new Error('Write failed'));
    await press('onboarding-go-to-today');
    expect(await screen.findByText('That did not save. Please try again.')).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
    expect(useProfile.getState().onboardingDone).toBe(false);

    await press('onboarding-go-to-today');
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(await getProfile(db)).toEqual({ energyLevel: null, reasons: [], onboardingDone: true });
  });

  it('can be finished by skipping every question', async () => {
    const db = await openTestDb();
    const onDone = jest.fn();
    await renderWithDb(<OnboardingFlow onDone={onDone} />, db);

    await press('onboarding-begin');
    await press('age-yes');
    await press('onboarding-skip'); // reasons
    await press('onboarding-skip'); // energy
    await press('onboarding-skip'); // language and practice
    await press('onboarding-skip'); // trusted contact
    await press('breathe-skip'); // first win

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(await getProfile(db)).toEqual({ energyLevel: null, reasons: [], onboardingDone: true });
    expect(await getFaithPractice(db)).toBeNull();
    expect(useProfile.getState().onboardingDone).toBe(true);
    expect(useTrustedContact.getState().contact).toBeNull();
  });

  it('saves the answers that are given', async () => {
    const db = await openTestDb();
    const onDone = jest.fn();
    await renderWithDb(<OnboardingFlow onDone={onDone} />, db);

    await press('onboarding-begin');
    await press('age-yes');
    await fireEvent.press(screen.getByText('Loneliness'));
    await fireEvent.press(screen.getByText('Feeling stuck'));
    await press('onboarding-continue');

    await fireEvent.press(screen.getByText('Low'));
    expect(screen.getByText('Actions shown each day: 1')).toBeTruthy();
    await press('onboarding-continue');

    await fireEvent.press(screen.getByText('हिन्दी'));
    expect(screen.getByText('इसे अपना बनाएँ')).toBeTruthy(); // the screen switched language at once
    await fireEvent.press(screen.getByText('English'));
    await fireEvent.press(screen.getByText('Meditation'));
    await press('onboarding-continue');

    await fireEvent.changeText(screen.getByTestId('trusted-name'), 'Asha');
    await fireEvent.changeText(screen.getByTestId('trusted-phone'), '+91 98765 43210');
    await press('trusted-save');

    await waitFor(() => expect(screen.getByTestId('breathe-skip')).toBeTruthy());
    await press('breathe-skip');
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));

    expect(await getProfile(db)).toEqual({ energyLevel: 'low', reasons: ['loneliness', 'stuck'], onboardingDone: true });
    expect(await getFaithPractice(db)).toBe('meditation');
    expect(db.raw.prepare('SELECT locale, country FROM profiles').get()).toEqual({ locale: 'en', country: 'IN' });

    // The trusted contact is in the keystore only, never in the database.
    useTrustedContact.setState({ contact: null });
    await loadTrustedContact();
    expect(useTrustedContact.getState().contact).toEqual({ name: 'Asha', phone: '+91 98765 43210' });
    const dump = JSON.stringify(
      (db.raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((table) =>
        db.raw.prepare(`SELECT * FROM ${table.name}`).all(),
      ),
    );
    expect(dump).not.toContain('Asha');
    expect(dump).not.toContain('98765');
  });

  it('rejects a trusted contact without a usable phone number', async () => {
    await renderWithDb(<OnboardingFlow onDone={jest.fn()} />, await openTestDb());
    await press('onboarding-begin');
    await press('age-yes');
    await press('onboarding-skip');
    await press('onboarding-skip');
    await press('onboarding-skip');
    await fireEvent.changeText(screen.getByTestId('trusted-name'), 'Asha');
    await fireEvent.changeText(screen.getByTestId('trusted-phone'), 'call me');
    await press('trusted-save');
    expect(await screen.findByText('Please enter a phone number, digits only.')).toBeTruthy();
    expect(useTrustedContact.getState().contact).toBeNull();
  });

  it('stops under-18s kindly and saves nothing', async () => {
    const db = await openTestDb();
    const onDone = jest.fn();
    await renderWithDb(<OnboardingFlow onDone={onDone} />, db);
    await press('onboarding-begin');
    await press('age-no');
    expect(screen.getByText('Uday is for adults')).toBeTruthy();
    expect(screen.queryByTestId('onboarding-continue')).toBeNull();
    expect(screen.queryByTestId('onboarding-go-to-today')).toBeNull();
    expect(onDone).not.toHaveBeenCalled();
    expect((await getProfile(db)).onboardingDone).toBe(false);

    await press('onboarding-back');
    expect(screen.getByTestId('age-yes')).toBeTruthy();
  });

  it('lets the person go back a step', async () => {
    await renderWithDb(<OnboardingFlow onDone={jest.fn()} />, await openTestDb());
    await press('onboarding-begin');
    await press('age-yes');
    expect(screen.getByText('What brings you here?')).toBeTruthy();
    await press('onboarding-back');
    expect(screen.getByText('Are you 18 or older?')).toBeTruthy();
  });
});
