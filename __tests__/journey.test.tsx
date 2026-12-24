import { act, fireEvent, screen } from '@testing-library/react-native';
import { Share } from 'react-native';

import { ActivityScreen } from '@/features/journey/ActivityScreen';
import { getHistory, recommend, recordAttempt, type Activity } from '@/features/journey/repo';
import { getTotals } from '@/features/progress/repo';
import { getTodayItems } from '@/features/today/repo';
import { today } from '@/lib/dates';
import i18n from '@/lib/i18n';

import { openTestDb } from './helpers/nodeDb';
import { renderWithDb, resetApp } from './helpers/renderWithDb';

const press = (id: string) => fireEvent.press(screen.getByTestId(id));

async function start(id: Activity) {
  const db = await openTestDb();
  const onDone = jest.fn();
  await renderWithDb(<ActivityScreen id={id} onDone={onDone} />, db);
  return { db, onDone };
}

describe('guided activities', () => {
  beforeEach(resetApp);
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('makes a one-day scrolling plan and keeps planning separate from trying', async () => {
    const { db, onDone } = await start('scroll');
    await press('cue-bed');
    await press('choice-two');
    await press('activity-add');
    await screen.findByText('Added to today');
    const items = await getTodayItems(db, today());
    expect(items[0]?.action.title).toBe('Before bed, I’ll listen to one song before scrolling.');
    expect(items[0]?.status).toBeNull();
    expect((await getHistory(db)).size).toBe(0);
    await press('tried');
    await press('feedback-notHelpful');
    await screen.findByTestId('activity-close');
    await press('activity-close');
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(recommend(null, null, ['phone'], await getHistory(db))).not.toBe('scroll');
    await recordAttempt(db, 'scroll', 'helped');
    expect(recommend(null, null, [], await getHistory(db))).toBe('scroll');
  });

  it('opens sharing only on request and never saves the edited message', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.dismissedAction, activityType: undefined });
    const { db } = await start('connect');
    await press('draft-talk');
    await fireEvent.changeText(screen.getByTestId('draft'), 'Just a private draft');
    expect(share).not.toHaveBeenCalled();
    await press('share-draft');
    expect(share).toHaveBeenCalledWith({ message: 'Just a private draft' });
    expect((await getHistory(db)).size).toBe(0);
    await press('tried');
    await press('feedback-skip');
    await screen.findByTestId('activity-close');
    expect(await db.getAllAsync('SELECT key, value FROM local_settings ORDER BY key', [])).toEqual([
      { key: `guided:${today()}`, value: '1' }, { key: 'tried:connect', value: 'skip' },
    ]);
  });

  it('can review a thought without creating a journal entry', async () => {
    const { db } = await start('reflect');
    await fireEvent.changeText(screen.getByTestId('note-input-fact'), 'Private thought');
    for (let i = 0; i < 3; i++) await press('note-next');
    expect(screen.getByText('Private thought')).toBeTruthy();
    await press('tried');
    await press('feedback-helped');
    await screen.findByTestId('activity-close');
    expect(await db.getAllAsync('SELECT * FROM journal_entries', [])).toEqual([]);
    expect(await db.getAllAsync('SELECT key, value FROM local_settings ORDER BY key', [])).toEqual([
      { key: `guided:${today()}`, value: '1' }, { key: 'tried:reflect', value: 'helped' },
    ]);
  });

  it('counts a guided-only day once, including when a lesson opens the exercise', async () => {
    const db = await openTestDb();
    await recordAttempt(db, 'connect', 'helped', 'loneliness-4');
    await recordAttempt(db, 'tiny', 'skip');
    expect(await getTotals(db, today(), today())).toMatchObject({ activeDays: 1, guidedDays: 1, actions: 0, lessons: 0 });
  });

  it('uses elapsed time for the phone-free timer without claiming automatic completion', async () => {
    const { db } = await start('focus');
    jest.useFakeTimers();
    await press('focus-start');
    expect(screen.getByText('2:00')).toBeTruthy();
    await act(async () => {
      jest.setSystemTime(Date.now() + 125000);
      jest.advanceTimersByTime(500);
    });
    expect(screen.getByText('0:00')).toBeTruthy();
    expect((await getHistory(db)).size).toBe(0);
  });

  it('offers a small action in Hindi without any setup', async () => {
    await i18n.changeLanguage('hi');
    const { db } = await start('tiny');
    await press('choice-two');
    expect(screen.getByText('एक चीज़ वापस उसकी जगह रखें')).toBeTruthy();
    await press('tried');
    await press('feedback-helped');
    await screen.findByTestId('activity-close');
    expect((await getHistory(db)).get('tiny')).toBe('helped');
  });
});
