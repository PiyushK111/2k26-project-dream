import { getMoodForDate, saveMoodForDate } from '@/features/mood/repo';
import { createAction, createGoal, createMilestone } from '@/features/plan/repo';
import { dailyLoad, getFaithPractice, getProfile, saveFaithPractice, saveProfile } from '@/features/profile/repo';
import {
  clearActionLog,
  getHardDay,
  getTodayItems,
  recordOpen,
  setActionLog,
  setHardDay,
} from '@/features/today/repo';

import { openTestDb } from './helpers/nodeDb';

const TODAY = '2026-12-24'; // a Thursday
const TOMORROW = '2026-12-25';

const titles = (items: { action: { title: string } }[]) => items.map((item) => item.action.title);

describe('today: which actions are due', () => {
  it('shows one-off, daily and matching weekly actions, in time order', async () => {
    const db = await openTestDb();
    await createAction(db, { title: 'Evening walk', timeOfDay: 'evening', repeatRule: { type: 'daily' } });
    await createAction(db, { title: 'Call mum', repeatRule: { type: 'once', date: TODAY } });
    await createAction(db, { title: 'Thursday class', timeOfDay: 'morning', repeatRule: { type: 'weekly', days: [4] } });
    await createAction(db, { title: 'Friday class', repeatRule: { type: 'weekly', days: [5] } });
    await createAction(db, { title: 'Yesterday only', repeatRule: { type: 'once', date: '2026-12-23' } });

    expect(titles(await getTodayItems(db, TODAY))).toEqual(['Thursday class', 'Evening walk', 'Call mum']);
  });

  it('never carries an unfinished one-off action over by itself', async () => {
    const db = await openTestDb();
    await createAction(db, { title: 'Call mum', repeatRule: { type: 'once', date: TODAY } });
    expect(titles(await getTodayItems(db, TOMORROW))).toEqual([]);
  });

  it('shows the chain from action to milestone to goal', async () => {
    const db = await openTestDb();
    const goalId = await createGoal(db, { year: 2027, title: 'Get healthy' });
    const milestoneId = await createMilestone(db, { yearGoalId: goalId, month: '2027-01-01', title: '12 walks' });
    await createAction(db, { milestoneId, title: 'Walk', repeatRule: { type: 'daily' } });
    await createAction(db, { title: 'Water', repeatRule: { type: 'daily' } });

    const items = await getTodayItems(db, TODAY);
    expect(items.find((item) => item.action.title === 'Walk')?.chain).toEqual({
      milestoneTitle: '12 walks',
      milestoneMonth: '2027-01-01',
      goalTitle: 'Get healthy',
      goalYear: 2027,
    });
    expect(items.find((item) => item.action.title === 'Water')?.chain).toBeNull();
  });
});

describe('today: done, tiny, moved, let go', () => {
  it('records one decision per action per day and lets it be changed or undone', async () => {
    const db = await openTestDb();
    const id = await createAction(db, { title: 'Walk', repeatRule: { type: 'daily' } });

    await setActionLog(db, id, TODAY, 'done');
    expect((await getTodayItems(db, TODAY))[0]?.status).toBe('done');

    await setActionLog(db, id, TODAY, 'tiny');
    expect((await getTodayItems(db, TODAY))[0]?.status).toBe('tiny');
    expect(db.raw.prepare('SELECT count(*) AS n FROM action_logs').get()).toEqual({ n: 1 });

    await clearActionLog(db, id, TODAY);
    expect((await getTodayItems(db, TODAY))[0]?.status).toBeNull();

    await setActionLog(db, id, TODAY, 'let_go');
    expect((await getTodayItems(db, TODAY))[0]?.status).toBe('let_go');
    expect((await getTodayItems(db, TOMORROW))[0]?.status).toBeNull();
  });

  it('moves a one-off action to tomorrow, once', async () => {
    const db = await openTestDb();
    const id = await createAction(db, { title: 'Call mum', repeatRule: { type: 'once', date: TODAY } });
    await setActionLog(db, id, TODAY, 'moved');

    expect((await getTodayItems(db, TODAY))[0]?.status).toBe('moved');
    const tomorrow = await getTodayItems(db, TOMORROW);
    expect(titles(tomorrow)).toEqual(['Call mum']);
    expect(tomorrow[0]?.status).toBeNull();
    expect(titles(await getTodayItems(db, '2026-12-26'))).toEqual([]);

    await clearActionLog(db, id, TODAY);
    expect(titles(await getTodayItems(db, TOMORROW))).toEqual([]);
  });
});

describe('today: hard day, mood, returning', () => {
  it('hard-day mode lasts for its own date only', async () => {
    const db = await openTestDb();
    expect(await getHardDay(db, TODAY)).toBe(false);
    await setHardDay(db, TODAY, true);
    expect(await getHardDay(db, TODAY)).toBe(true);
    expect(await getHardDay(db, TOMORROW)).toBe(false);
    await setHardDay(db, TODAY, false);
    expect(await getHardDay(db, TODAY)).toBe(false);
  });

  it('keeps one mood check-in per day and lets it be corrected', async () => {
    const db = await openTestDb();
    expect(await getMoodForDate(db, TODAY)).toBeNull();
    await saveMoodForDate(db, TODAY, 1);
    await saveMoodForDate(db, TODAY, 3);
    expect(await getMoodForDate(db, TODAY)).toBe(3);
    expect(db.raw.prepare('SELECT count(*) AS n FROM mood_logs').get()).toEqual({ n: 1 });
    expect(await getMoodForDate(db, TOMORROW)).toBeNull();
  });

  it('after 10 days away, reports the gap and loses no history', async () => {
    const db = await openTestDb();
    const id = await createAction(db, { title: 'Walk', repeatRule: { type: 'daily' } });
    expect(await recordOpen(db, '2026-12-14')).toBe(0); // first open
    await setActionLog(db, id, '2026-12-14', 'done');
    await saveMoodForDate(db, '2026-12-14', 4);

    expect(await recordOpen(db, TODAY)).toBe(10);
    expect(await recordOpen(db, TODAY)).toBe(0); // same day again

    expect((await getTodayItems(db, '2026-12-14'))[0]?.status).toBe('done');
    expect(await getMoodForDate(db, '2026-12-14')).toBe(4);
    expect((await getTodayItems(db, TODAY))[0]?.status).toBeNull(); // nothing piled up, nothing marked missed
    expect(db.raw.prepare('SELECT count(*) AS n FROM action_logs').get()).toEqual({ n: 1 });
  });
});

describe('profile', () => {
  it('starts empty and saves onboarding answers', async () => {
    const db = await openTestDb();
    expect(await getProfile(db)).toEqual({ energyLevel: null, reasons: [], onboardingDone: false });

    const input = { locale: 'hi', timezone: 'Asia/Kolkata', country: 'IN' };
    await saveProfile(db, { ...input, energyLevel: 'low', reasons: ['loneliness', 'phone'], onboardingDone: true });
    await saveProfile(db, { ...input, energyLevel: 'high', reasons: ['stuck'], onboardingDone: true });
    expect(await getProfile(db)).toEqual({ energyLevel: 'high', reasons: ['stuck'], onboardingDone: true });
    expect(db.raw.prepare('SELECT count(*) AS n FROM profiles').get()).toEqual({ n: 1 });
  });

  it('maps energy to the daily load of 1, 3 or 5 actions', () => {
    expect(dailyLoad('low')).toBe(1);
    expect(dailyLoad('medium')).toBe(3);
    expect(dailyLoad('high')).toBe(5);
    expect(dailyLoad(null)).toBe(3);
  });

  it('stores the chosen practice, or none', async () => {
    const db = await openTestDb();
    expect(await getFaithPractice(db)).toBeNull();
    await saveFaithPractice(db, 'meditation');
    expect(await getFaithPractice(db)).toBe('meditation');
    await saveFaithPractice(db, null);
    expect(await getFaithPractice(db)).toBeNull();
  });
});
