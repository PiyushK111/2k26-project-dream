import { fireEvent, render, screen } from '@testing-library/react-native';

import { GroundingScreen } from '@/features/help/GroundingScreen';
import i18n from '@/lib/i18n';

it('walks through five senses and then ends', async () => {
  await i18n.changeLanguage('en');
  const onClose = jest.fn();
  await render(<GroundingScreen onClose={onClose} />);

  expect(screen.getByText('Step 1 of 5')).toBeTruthy();
  expect(screen.getByText(/5 things you can see/)).toBeTruthy();
  for (let step = 0; step < 4; step += 1) await fireEvent.press(screen.getByTestId('grounding-next'));
  expect(screen.getByText('Step 5 of 5')).toBeTruthy();
  expect(screen.getByText(/1 thing you can taste/)).toBeTruthy();

  await fireEvent.press(screen.getByTestId('grounding-next'));
  expect(screen.getByText('You are here.')).toBeTruthy();
  expect(screen.queryByTestId('grounding-next')).toBeNull();

  await fireEvent.press(screen.getByTestId('grounding-close'));
  expect(onClose).toHaveBeenCalledTimes(1);
});
