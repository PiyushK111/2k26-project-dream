import * as LocalAuthentication from 'expo-local-authentication';
import * as Notifications from 'expo-notifications';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AppState, Text } from 'react-native';

import { JournalEditor } from '@/features/journal/JournalEditor';
import { JournalScreen } from '@/features/journal/JournalScreen';
import { deleteEntry, listEntries, saveEntry } from '@/features/journal/repo';
import { AppLock } from '@/features/lock/AppLock';
import { useLock } from '@/features/lock/store';
import { saveMoodForDate, type Mood } from '@/features/mood/repo';
import { setActionLog } from '@/features/today/repo';
import { createAction } from '@/features/plan/repo';
import { recordGame, recordPractice } from '@/features/practice/repo';
import { ProgressScreen } from '@/features/progress/ProgressScreen';
import { findPatterns, getMoodDays, getTotals } from '@/features/progress/repo';
import { getReminders, saveReminders } from '@/features/reminders/schedule';
import { ReviewsScreen } from '@/features/reviews/ReviewsScreen';
import { getReview, periodStart } from '@/features/reviews/repo';
import { addDays, today } from '@/lib/dates';
import en from '@/lib/i18n/locales/en.json';
import hi from '@/lib/i18n/locales/hi.json';

import { openTestDb, type TestDb } from './helpers/nodeDb';
import { renderWithDb, resetApp } from './helpers/renderWithDb';

jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DAILY: 'daily' },
  cancelAllScheduledNotificationsAsync: jest.fn(async () => undefined),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  setNotificationChannelAsync: jest.fn(async () => null),
}));
jest.mock('expo-local-authentication', () => ({
  SecurityLevel: { NONE: 0, SECRET: 1 },
  getEnrolledLevelAsync: jest.fn(async () => 1),
  authenticateAsync: jest.fn(async () => ({ success: true })),
}));

const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));
beforeEach(async () => {
  await resetApp();
  useLock.setState({ enabled: false, locked: false });
});

describe('journal', () => {
  it('saves, then shows the entry in the list', async () => {
    const db = await openTestDb();
    const onDone = jest.fn();
    await renderWithDb(<JournalEditor id={null} onDone={onDone} onOpenHelp={jest.fn()} />, db);
    await fireEvent.changeText(await screen.findByTestId('journal-body'), 'Rain on the roof.');
    await fireEvent.press(screen.getByText('Good'));
    await fireEvent.press(screen.getByText('Hope'));
    await press('journal-save');
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect((await listEntries(db, 5)).entries[0]).toMatchObject({ body: 'Rain on the roof.', mood: 4, tags: ['hope'] });
    await screen.unmount();
    await renderWithDb(<JournalScreen onOpen={jest.fn()} />, db);
    expect(await screen.findByText('Rain on the roof.')).toBeTruthy();
  });

  it.each(['I want to kill myself', 'मुझे नहीं जीना', 'main marna chahti hu'])('saves first and then offers Help: %s', async (body) => {
    const db = await openTestDb();
    const onOpenHelp = jest.fn();
    await renderWithDb(<JournalEditor id={null} onDone={jest.fn()} onOpenHelp={onOpenHelp} />, db);
    await fireEvent.changeText(await screen.findByTestId('journal-body'), body);
    await press('journal-save');
    expect(await screen.findByTestId('journal-help')).toBeTruthy();
    expect((await listEntries(db, 5)).entries).toHaveLength(1);
    expect(screen.queryByText(/detect|monitor|noticed/i)).toBeNull();
    await press('journal-open-help');
    expect(onOpenHelp).toHaveBeenCalled();
  });

  it('deleting removes the words, not only the entry', async () => {
    const db = await openTestDb();
    const id = await saveEntry(db, null, { date: today(), body: 'secret', promptId: null, mood: 1, tags: ['hard'] });
    await deleteEntry(db, id);
    expect(db.raw.prepare('SELECT body, tags, mood FROM journal_entries').get()).toEqual({ body: '', tags: '[]', mood: null });
  });

  it('shows older entries a page at a time', async () => {
    const db = await openTestDb();
    for (let i = 0; i < 25; i += 1) await saveEntry(db, null, { date: addDays(today(), -i), body: `entry ${i}.`, promptId: null, mood: null, tags: [] });
    await renderWithDb(<JournalScreen onOpen={jest.fn()} />, db);
    await screen.findByText('entry 0.');
    expect(screen.queryByText('entry 24.')).toBeNull();
    await press('journal-older');
    expect(await screen.findByText('entry 24.')).toBeTruthy();
    expect(screen.queryByTestId('journal-older')).toBeNull();
  });
});

describe('reviews', () => {
  it('keeps one review per period', async () => {
    const db = await openTestDb();
    expect(periodStart('month', '2028-02-29')).toBe('2028-02-01');
    expect(periodStart('year', '2028-02-29')).toBe('2028-01-01');
    await renderWithDb(<ReviewsScreen />, db);
    await fireEvent.press(screen.getByText('This month'));
    await fireEvent.changeText(await screen.findByTestId('review-worked'), 'Walking');
    await press('review-save');
    await screen.findByText('Saved. That is enough for now.');
    await fireEvent.changeText(screen.getByTestId('review-worked'), 'Walking and sleep');
    await press('review-save');
    await waitFor(async () => expect((await getReview(db, 'month', periodStart('month', today())))?.worked).toBe('Walking and sleep'));
    expect(db.raw.prepare('SELECT count(*) AS n FROM reviews').get()).toEqual({ n: 1 });
  });
});

describe('progress', () => {
  async function history(db: TestDb, days: number, moodOn: Mood, moodOff: Mood) {
    const id = await createAction(db, { title: 'Walk', tinyVersion: null, durationMin: null, repeatRule: { type: 'daily' } });
    for (let i = 0; i < days; i += 1) {
      const date = addDays(today(), -i);
      await saveMoodForDate(db, date, i % 2 === 0 ? moodOn : moodOff);
      if (i % 2 === 0) await setActionLog(db, id, date, 'tiny');
    }
  }

  it('says nothing about patterns before 14 days', async () => {
    const db = await openTestDb();
    await history(db, 13, 5, 1);
    expect(await findPatterns(db, today())).toEqual({ enoughDays: false, patterns: [] });
    await renderWithDb(<ProgressScreen />, db);
    expect(await screen.findByText(/After 14 days/)).toBeTruthy();
    expect(screen.queryByText(/You often feel better/)).toBeNull();
  });

  it('describes a pattern carefully once there is enough', async () => {
    const db = await openTestDb();
    await history(db, 14, 4, 2);
    await renderWithDb(<ProgressScreen />, db);
    expect(await screen.findByText('You often feel better on days with "Walk".')).toBeTruthy();
    expect(screen.getByText(/does not mean one caused the other/)).toBeTruthy();
    expect(screen.queryByText(/fixed|cured|because of/i)).toBeNull();
    await press('mood-list-toggle');
    expect(screen.getAllByText(/: Good$/).length).toBeGreaterThan(0);
  });

  it('does not invent a pattern from flat moods', async () => {
    const db = await openTestDb();
    await history(db, 20, 3, 3);
    expect(await findPatterns(db, today())).toEqual({ enoughDays: true, patterns: [] });
  });

  it('counts days out of the period and leaves gaps as gaps', async () => {
    const db = await openTestDb();
    await history(db, 4, 3, 3);
    expect(await getTotals(db, addDays(today(), -6), today())).toMatchObject({ actions: 2, activeDays: 2 });
    const moods = await getMoodDays(db, addDays(today(), -6), today());
    expect(moods.map((day) => day.mood)).toEqual([null, null, null, 3, 3, 3, 3]);
  });

  it('shows both games but counts their day once in a games-only week', async () => {
    const db = await openTestDb();
    await recordGame(db, 'memory_pairs', 60, { moves: 8 });
    await recordGame(db, 'number_hunt', 15, { seconds: 15 });
    await renderWithDb(<ProgressScreen />, db);
    expect(await screen.findByText('Games played: 2')).toBeTruthy();
    expect(screen.getByText('You did something on 1 of the last 7 days')).toBeTruthy();
    expect(screen.queryByText(en.progress.beginning)).toBeNull();
  });

  it.each([
    [120, 'Minutes of practice: 2'],
    [15, 'Practice: less than a minute'],
  ] as const)('recognizes a week with only %i seconds of practice', async (seconds, label) => {
    const db = await openTestDb();
    await recordPractice(db, 'quiet', seconds);
    await renderWithDb(<ProgressScreen />, db);
    expect(await screen.findByText(label)).toBeTruthy();
    expect(screen.queryByText(en.progress.beginning)).toBeNull();
    expect(screen.queryByText(/Games played/)).toBeNull();
  });

  it('counts overlapping activities once and ignores activity outside the selected range', async () => {
    const db = await openTestDb();
    await recordGame(db, 'stillness', 30, { goal: 30 });
    await recordPractice(db, 'quiet', 90);
    const action = await createAction(db, { title: 'Walk', repeatRule: { type: 'daily' } });
    await setActionLog(db, action, addDays(today(), -6), 'tiny');
    await setActionLog(db, action, addDays(today(), -7), 'done');
    expect(await getTotals(db, addDays(today(), -6), today())).toMatchObject({ activeDays: 2, actions: 1, games: 1, practiceMinutes: 2 });
    expect(await getTotals(db, addDays(today(), -5), addDays(today(), -1))).toMatchObject({ activeDays: 0, games: 0, practiceMinutes: 0 });
  });
});

describe('reminders', () => {
  it('are off at first, need permission, and are scheduled on the phone', async () => {
    const db = await openTestDb();
    expect(await getReminders(db)).toEqual({ checkin: null, practice: null, review: null });
    jest.mocked(Notifications.requestPermissionsAsync).mockResolvedValueOnce({ granted: false } as never);
    expect(await saveReminders(db, { checkin: 20, practice: null, review: null })).toBe(false);
    expect((await getReminders(db)).checkin).toBeNull();
    expect(await saveReminders(db, { checkin: 20, practice: null, review: null })).toBe(true);
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({ content: { title: 'Uday', body: 'Time for your check-in.' }, trigger: expect.objectContaining({ hour: 20 }) }),
    );
  });
  it('never name a condition, habit or faith', () => {
    for (const text of [...Object.values(en.reminders.text), ...Object.values(hi.reminders.text)]) {
      expect(text).not.toMatch(/mood|journal|urge|anx|depress|addict|pray|alone|मूड|डायरी|तलब|चिंता|उदासी|नशा|प्रार्थना|अकेल/i);
    }
  });
});

describe('app lock', () => {
  it('covers the app but keeps Help open, and unlocks with the phone', async () => {
    useLock.setState({ enabled: true, locked: true });
    const db = await openTestDb();
    await renderWithDb(<AppLock><Text>private words</Text></AppLock>, db);
    expect(screen.getByTestId('lock-screen')).toBeTruthy();
    expect(screen.queryByText('private words')).toBeNull(); // hidden from screen readers too
    expect(screen.getByTestId('call-in-tele-manas')).toBeTruthy();
    jest.mocked(LocalAuthentication.authenticateAsync).mockResolvedValueOnce({ success: false, error: 'user_cancel' } as never);
    await press('unlock');
    expect(screen.getByTestId('lock-screen')).toBeTruthy();
    await press('unlock');
    await waitFor(() => expect(screen.queryByTestId('lock-screen')).toBeNull());
    expect(screen.getByText('private words')).toBeTruthy();
  });

  it('locks again after a minute away, not after a glance', async () => {
    useLock.setState({ enabled: true, locked: false });
    let listener: (state: string) => void = () => undefined;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
      listener = handler as typeof listener;
      return { remove: jest.fn() } as never;
    });
    const now = jest.spyOn(Date, 'now');
    await renderWithDb(<AppLock><Text>x</Text></AppLock>, await openTestDb());
    const away = async (ms: number) => {
      const start = 1_800_000_000_000;
      now.mockReturnValue(start);
      await act(async () => listener('background'));
      now.mockReturnValue(start + ms);
      await act(async () => listener('active'));
    };
    await away(10_000);
    expect(useLock.getState().locked).toBe(false);
    await away(61_000);
    expect(useLock.getState().locked).toBe(true);
    jest.restoreAllMocks();
  });
});
