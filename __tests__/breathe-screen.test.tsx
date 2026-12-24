import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { BreatheScreen } from '@/features/help/BreatheScreen';
import i18n from '@/lib/i18n';

describe('Breathe screen', () => {
  beforeEach(async () => {
    jest.useFakeTimers();
    await i18n.changeLanguage('en');
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('runs for one minute, ends clearly, and offers one replay only', async () => {
    const onClose = jest.fn();
    await render(<BreatheScreen onClose={onClose} />);

    await fireEvent.press(screen.getByTestId('breathe-start'));
    expect(screen.getByText('Breathe in')).toBeTruthy();

    await act(async () => {
      jest.advanceTimersByTime(5_000);
    });
    expect(screen.getByText('Breathe out')).toBeTruthy();

    await act(async () => {
      jest.advanceTimersByTime(56_000);
    });
    expect(screen.getByText('That was one minute.')).toBeTruthy();

    await fireEvent.press(screen.getByText('Once more'));
    expect(screen.getByText('Breathe in')).toBeTruthy();

    await act(async () => {
      jest.advanceTimersByTime(61_000);
    });
    expect(screen.getByText('That was one minute.')).toBeTruthy();
    expect(screen.queryByText('Once more')).toBeNull();

    await fireEvent.press(screen.getByTestId('breathe-close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
