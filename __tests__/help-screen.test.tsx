import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { HelpContent } from '@/features/help/HelpContent';
import { useTrustedContact } from '@/features/help/trustedContact';
import i18n from '@/lib/i18n';
import { useSettings } from '@/lib/settings';

describe('Help screen', () => {
  let openURL: jest.SpiedFunction<typeof Linking.openURL>;

  beforeEach(async () => {
    openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await i18n.changeLanguage('en');
    useSettings.setState({ country: 'IN' });
  });

  afterEach(() => {
    openURL.mockRestore();
  });

  it('calls the helpline with one tap, with no database or account', async () => {
    await render(<HelpContent />);
    expect(screen.getByText('Tele-MANAS')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('call-in-tele-manas'));
    expect(openURL).toHaveBeenCalledWith('tel:14416');
  });

  it('calls the emergency number', async () => {
    await render(<HelpContent />);
    await fireEvent.press(screen.getByTestId('emergency-112'));
    expect(openURL).toHaveBeenCalledWith('tel:112');
  });

  it('offers call and text for the US line', async () => {
    useSettings.setState({ country: 'US' });
    await render(<HelpContent />);
    await fireEvent.press(screen.getByTestId('text-us-988'));
    expect(openURL).toHaveBeenCalledWith('sms:988');
    await fireEvent.press(screen.getByTestId('call-us-988'));
    expect(openURL).toHaveBeenCalledWith('tel:988');
  });

  it('switches country when the user picks another one', async () => {
    await render(<HelpContent />);
    await fireEvent.press(screen.getByText('United Kingdom'));
    expect(useSettings.getState().country).toBe('GB');
    expect(screen.getByText('Samaritans')).toBeTruthy();
    expect(screen.getByTestId('emergency-999')).toBeTruthy();
  });

  it('points elsewhere to the helpline directory', async () => {
    useSettings.setState({ country: 'OTHER' });
    await render(<HelpContent />);
    expect(screen.queryByTestId('call-in-tele-manas')).toBeNull();
    await fireEvent.press(screen.getByTestId('helpline-directory'));
    expect(openURL).toHaveBeenCalledWith('https://findahelpline.com');
  });

  it('shows the number to dial if the call cannot be started', async () => {
    openURL.mockRejectedValue(new Error('no dialler'));
    await render(<HelpContent />);
    await fireEvent.press(screen.getByTestId('call-in-tele-manas'));
    expect(await screen.findByText(/Please dial 14416/)).toBeTruthy();
  });

  it('is shown in Hindi when Hindi is chosen', async () => {
    await i18n.changeLanguage('hi');
    await render(<HelpContent />);
    expect(screen.getByText('टेली-मानस')).toBeTruthy();
    expect(screen.getByText('14416 पर कॉल करें')).toBeTruthy();
  });

  it('shows the calming exercises only when navigation is available', async () => {
    const onOpenBreathe = jest.fn();
    await render(<HelpContent onOpenBreathe={onOpenBreathe} onOpenGrounding={jest.fn()} />);
    await fireEvent.press(screen.getByTestId('open-breathe'));
    expect(onOpenBreathe).toHaveBeenCalledTimes(1);
  });
});

describe('Help screen: trusted contact', () => {
  it('calls the trusted person in one tap when one is saved', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await i18n.changeLanguage('en');
    useTrustedContact.setState({ contact: { name: 'Asha', phone: '+91 98765-43210' } });
    await render(<HelpContent />);
    await fireEvent.press(screen.getByText('Call Asha'));
    expect(openURL).toHaveBeenCalledWith('tel:+919876543210');
    useTrustedContact.setState({ contact: null });
    openURL.mockRestore();
  });

  it('shows nothing about a trusted person when none is saved', async () => {
    useTrustedContact.setState({ contact: null });
    await render(<HelpContent />);
    expect(screen.queryByTestId('call-trusted')).toBeNull();
  });
});
