import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { useAccount } from '@/features/account/store';
import { circlesApi, type CircleMessage, type CirclesHome } from '@/features/circles/api';
import { CirclesScreen } from '@/features/circles/CirclesScreen';
import { RoomScreen } from '@/features/circles/RoomScreen';
import { randomNickname } from '@/features/circles/names';
import { FEATURES } from '@/lib/features';

import { openTestDb } from './helpers/nodeDb';
import { renderWithDb, resetApp } from './helpers/renderWithDb';

const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));
let client: QueryClient | undefined;

const home: CirclesHome = {
  running: true,
  profile: { nickname: 'calm-river-27', avatar: 'sun', status: 'active', until: null, appeal_open: false },
  circles: [{ id: 'c1', topic: 'feeling_alone', language: 'en', max_members: 12, members: 3, joined: true }],
};
const message: CircleMessage = {
  id: 'm1', body: 'My tea was hot', created_at: '2026-12-24T10:00:00Z', waiting: false, mine: false,
  author: { id: 'p2', nickname: 'kind-hill-11', avatar: 'leaf' }, reactions: ['me_too'], my_reactions: [],
};

async function show(ui: React.ReactElement) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { gcTime: 0 } } });
  await renderWithDb(<QueryClientProvider client={client}>{ui}</QueryClientProvider>, await openTestDb());
}

beforeEach(async () => {
  await resetApp();
  useAccount.setState({ userId: 'u1' });
  jest.spyOn(circlesApi, 'home').mockResolvedValue(home);
  jest.spyOn(circlesApi, 'blocks').mockResolvedValue([]);
  jest.spyOn(circlesApi, 'feed').mockResolvedValue([message]);
});
afterEach(() => {
  client?.clear();
  jest.restoreAllMocks();
});

describe('Circles', () => {
  it('is hidden by default', () => expect(FEATURES.circles).toBe(false));

  it('makes nicknames the server accepts', () => {
    for (let i = 0; i < 200; i += 1) expect(randomNickname()).toMatch(/^[a-z]+-[a-z]+-[1-9]\d{1,2}$/);
  });

  it('needs sign-in, then age and rules before anything else', async () => {
    useAccount.setState({ userId: null });
    await show(<CirclesScreen onSignIn={jest.fn()} onOpen={jest.fn()} />);
    expect(screen.getByTestId('circles-sign-in')).toBeTruthy();
    await screen.unmount();
    useAccount.setState({ userId: 'u1' });
    jest.mocked(circlesApi.home).mockResolvedValue({ ...home, profile: null });
    const save = jest.spyOn(circlesApi, 'saveProfile').mockResolvedValue();
    await show(<CirclesScreen onSignIn={jest.fn()} onOpen={jest.fn()} />);
    await screen.findByTestId('circles-start');
    await press('circles-start');
    expect(save).not.toHaveBeenCalled();
    await fireEvent(screen.getByTestId('agree-adult'), 'valueChange', true);
    await fireEvent(screen.getByTestId('agree-rules'), 'valueChange', true);
    await press('circles-start');
    await waitFor(() => expect(save).toHaveBeenCalled());
  });

  it('lets a suspended person appeal', async () => {
    jest.mocked(circlesApi.home).mockResolvedValue({ ...home, profile: { ...home.profile!, status: 'suspended', until: '2027-01-01T00:00:00Z' } });
    const appeal = jest.spyOn(circlesApi, 'appeal').mockResolvedValue();
    await show(<CirclesScreen onSignIn={jest.fn()} onOpen={jest.fn()} />);
    await fireEvent.changeText(await screen.findByTestId('appeal-body'), 'I was quoting');
    await press('appeal-send');
    await waitFor(() => expect(appeal).toHaveBeenCalledWith('I was quoting'));
  });

  it('keeps blocked words in the box with a kind note', async () => {
    jest.spyOn(circlesApi, 'send').mockResolvedValue({ result: 'blocked', reason: 'hurtful' });
    await show(<RoomScreen circleId="c1" onOpenHelp={jest.fn()} />);
    await screen.findByText('My tea was hot');
    await fireEvent.changeText(screen.getByTestId('room-text'), 'unkind words');
    await press('room-send');
    expect(await screen.findByText('This may hurt someone. Want to reword it?')).toBeTruthy();
    expect(screen.getByTestId('room-text').props.value).toBe('unkind words');
  });

  it('offers Help at once to someone in distress, without a telling-off', async () => {
    jest.spyOn(circlesApi, 'send').mockResolvedValue({ result: 'held', support: true });
    const onOpenHelp = jest.fn();
    await show(<RoomScreen circleId="c1" onOpenHelp={onOpenHelp} />);
    await fireEvent.changeText(await screen.findByTestId('room-text'), 'I cannot go on');
    await press('room-send');
    await screen.findByTestId('room-support');
    expect(screen.queryByTestId('room-notice')).toBeNull();
    await press('room-help');
    expect(onOpenHelp).toHaveBeenCalled();
  });

  it('can report, block and show support on every message from others', async () => {
    const report = jest.spyOn(circlesApi, 'report').mockResolvedValue();
    const block = jest.spyOn(circlesApi, 'block').mockResolvedValue();
    const react = jest.spyOn(circlesApi, 'react').mockResolvedValue();
    await show(<RoomScreen circleId="c1" onOpenHelp={jest.fn()} />);
    await screen.findByTestId('menu-m1');
    await fireEvent.press(screen.getByText('I hear you'));
    await waitFor(() => expect(react).toHaveBeenCalledWith('m1', 'hear_you', true));
    await press('menu-m1');
    await press('menu-report');
    await press('report-threat');
    await waitFor(() => expect(report).toHaveBeenCalledWith('m1', 'threat'));
    await fireEvent.press(await screen.findByTestId('menu-m1'));
    await press('menu-block');
    await press('block-yes');
    await waitFor(() => expect(block).toHaveBeenCalledWith('p2'));
  });
});
