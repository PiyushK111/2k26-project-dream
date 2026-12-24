import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { KindnessQuest } from '@/features/games/KindnessQuest';
import { MemoryPairs } from '@/features/games/MemoryPairs';
import { LAST_NUMBER, NumberHunt } from '@/features/games/NumberHunt';
import { Stillness } from '@/features/games/Stillness';
import { GratitudeJar } from '@/features/practice/GratitudeJar';
import { PracticeScreen } from '@/features/practice/PracticeScreen';
import { QuietTimer } from '@/features/practice/QuietTimer';
import { listGratitude, listIntentions } from '@/features/practice/repo';
import { useProfile } from '@/features/profile/store';
import { getTodayItems } from '@/features/today/repo';
import { today } from '@/lib/dates';
import { shuffle } from '@/lib/shuffle';

import { openTestDb } from './helpers/nodeDb';
import { renderWithDb, resetApp } from './helpers/renderWithDb';

jest.mock('expo-keep-awake', () => ({ useKeepAwake: () => undefined }));

const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));
const RELIGIOUS = /pray|chant|scripture|god|faith/i;

describe('practice', () => {
  beforeEach(resetApp);
  afterEach(() => jest.useRealTimers());

  it('shuffles without losing anything', () => {
    const items = [1, 2, 3, 4, 5];
    expect([...shuffle(items)].sort()).toEqual(items);
    expect(items).toEqual([1, 2, 3, 4, 5]);
  });

  it('shows no religious content unless a practice was chosen', async () => {
    const db = await openTestDb();
    await renderWithDb(<PracticeScreen onOpen={jest.fn()} />, db);
    expect(screen.queryByText(RELIGIOUS)).toBeNull();
    expect(screen.getByText('Quiet time')).toBeTruthy();
    await screen.unmount();
    await renderWithDb(<QuietTimer onDone={jest.fn()} />, db);
    expect(screen.queryByText(RELIGIOUS)).toBeNull();
    await screen.unmount();
    useProfile.setState({ faithPractice: 'prayer' });
    await renderWithDb(<PracticeScreen onOpen={jest.fn()} />, db);
    expect(screen.getByText('Prayer')).toBeTruthy();
  });

  it('Number Hunt: in order only, then ends with a single replay', async () => {
    const db = await openTestDb();
    await renderWithDb(<NumberHunt onDone={jest.fn()} />, db);
    await press('cell-7');
    expect(screen.getByText('Find 1')).toBeTruthy();
    const play = async () => {
      for (let n = 1; n <= LAST_NUMBER; n += 1) await press(`cell-${n}`);
    };
    await play();
    expect(screen.getByText('All 25 found.')).toBeTruthy();
    await press('end-again');
    await play();
    expect(screen.queryByTestId('end-again')).toBeNull();
    await waitFor(() => expect(db.raw.prepare('SELECT count(*) AS n FROM game_sessions').get()).toEqual({ n: 2 }));
  });

  it('Memory Pairs can be completed', async () => {
    jest.useFakeTimers();
    const db = await openTestDb();
    await renderWithDb(<MemoryPairs onDone={jest.fn()} />, db);
    const seen: string[] = [];
    for (let i = 0; i < 16; i += 2) {
      for (const at of [i, i + 1]) {
        await press(`card-${at}`);
        seen[at] = screen.queryByTestId(`card-${at}`)?.props.accessibilityLabel ?? '';
      }
      await act(async () => jest.advanceTimersByTime(1300));
    }
    for (let i = 0; i < 16; i += 1) {
      const pair = seen.indexOf(seen[i] as string, i + 1);
      if (pair < 0) continue;
      if (screen.queryByTestId(`card-${i}`)) await press(`card-${i}`);
      if (screen.queryByTestId(`card-${pair}`)) await press(`card-${pair}`);
    }
    expect(screen.getByText('Every pair found.')).toBeTruthy();
  });

  it('Stillness: finishing and stopping early are both kind', async () => {
    jest.useFakeTimers();
    const db = await openTestDb();
    await renderWithDb(<Stillness onDone={jest.fn()} />, db);
    await fireEvent.press(screen.getByText('1 min'));
    await press('stillness-start');
    await act(async () => jest.advanceTimersByTime(20_000));
    await press('stillness-plant');
    expect(screen.getByText('The plant is resting.')).toBeTruthy();
    await press('end-again');
    await press('stillness-start');
    await act(async () => jest.advanceTimersByTime(61_000));
    expect(screen.getByText('Your plant has grown.')).toBeTruthy();
    expect(screen.queryByTestId('end-again')).toBeNull();
  });

  it('Gratitude Jar: add, shake, take out', async () => {
    const db = await openTestDb();
    await renderWithDb(<GratitudeJar />, db);
    expect(await screen.findByText(/jar is empty/)).toBeTruthy();
    await press('jar-add');
    expect(screen.getByText('Please fill this in.')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('jar-text'), 'Warm tea');
    await press('jar-add');
    expect(await screen.findByText('Notes in your jar: 1')).toBeTruthy();
    await press('jar-shake');
    expect(screen.getByText('Warm tea')).toBeTruthy();
    await press('jar-remove');
    await waitFor(async () => expect(await listGratitude(db)).toEqual([]));
  });

  it('Quiet timer: runs to the end, logs the practice and keeps personal words', async () => {
    const db = await openTestDb();
    useProfile.setState({ faithPractice: 'meditation' });
    await renderWithDb(<QuietTimer onDone={jest.fn()} />, db);
    await fireEvent.changeText(screen.getByTestId('intention-text'), 'May I be patient');
    await press('intention-add');
    await waitFor(async () => expect(await listIntentions(db)).toHaveLength(1));
    jest.useFakeTimers();
    await fireEvent.press(screen.getByText('1 min'));
    await press('quiet-start');
    await act(async () => jest.advanceTimersByTime(61_000));
    expect(screen.getByText('Your time is complete.')).toBeTruthy();
    expect(db.raw.prepare('SELECT type, duration_sec FROM practice_sessions').get()).toEqual({ type: 'meditation', duration_sec: 60 });
  });

  it('Kindness Quest adds one real-world action to today', async () => {
    const db = await openTestDb();
    await renderWithDb(<KindnessQuest onDone={jest.fn()} />, db);
    const first = screen.getByTestId('kindness-idea').props.children;
    await press('kindness-another');
    expect(screen.getByTestId('kindness-idea').props.children).not.toBe(first);
    await press('kindness-add');
    expect(await screen.findByText(/Added to today/)).toBeTruthy();
    expect(await getTodayItems(db, today())).toHaveLength(1);
  });
});
