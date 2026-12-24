import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { getDailyEnergy, recordAttempt } from '@/features/journey/repo';
import { getMoodForDate } from '@/features/mood/repo';
import { createAction, createGoal, createMilestone, saveVision } from '@/features/plan/repo';
import { useProfile, useSession } from '@/features/profile/store';
import { getHardDay, getTodayItems } from '@/features/today/repo';
import { TodayScreen } from '@/features/today/TodayScreen';
import { addDays, today } from '@/lib/dates';

import { openTestDb, type TestDb } from './helpers/nodeDb';
import { renderWithDb, resetApp } from './helpers/renderWithDb';

const nav = () => ({
  onOpenHelp: jest.fn(), onOpenBreathe: jest.fn(), onOpenWizard: jest.fn(), onAddAction: jest.fn(),
  onOpenLesson: jest.fn(), onActivity: jest.fn(), onUrge: jest.fn(),
});
const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));
const DATE = today();

async function show(db: TestDb, handlers = nav()) {
  await renderWithDb(<TodayScreen {...handlers} />, db);
  await screen.findByText('How are you feeling?');
  return handlers;
}

const daily = (db: TestDb, title: string, tinyVersion?: string) =>
  createAction(db, { title, tinyVersion, durationMin: 10, repeatRule: { type: 'daily' } });

describe('Today', () => {
  beforeEach(resetApp);

  it('takes a new user to a completed action in two taps', async () => {
    const db = await openTestDb();
    await show(db);
    expect(screen.getByText('Nothing is planned for today yet.')).toBeTruthy();

    await press('starter-water');
    const row = await screen.findByLabelText('Mark as done: Drink a glass of water');
    await fireEvent.press(row);

    expect(await screen.findByText("You're done for today. Go live it.")).toBeTruthy();
    const items = await getTodayItems(db, DATE);
    expect(items).toHaveLength(1);
    expect(items[0]?.status).toBe('done');
    expect(await getTodayItems(db, addDays(DATE, 1))).toEqual([]); // a starter is for today only
  });

  it('offers the plan wizard until there is a vision, then a quiet add button', async () => {
    const db = await openTestDb();
    const handlers = await show(db);
    await press('plan-path');
    expect(handlers.onOpenWizard).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('add-action')).toBeNull();
  });

  it('shows only as many open actions as the daily load, with the rest one tap away', async () => {
    const db = await openTestDb();
    for (const title of ['One', 'Two', 'Three']) await daily(db, title);
    useProfile.setState({ energyLevel: 'low' });
    await show(db);

    expect(await screen.findByText('One')).toBeTruthy();
    expect(screen.queryByText('Two')).toBeNull();
    await fireEvent.press(screen.getByText('Show 2 more'));
    expect(screen.getByText('Two')).toBeTruthy();
    expect(screen.getByText('Three')).toBeTruthy();
  });

  it('lets an action be shrunk, moved, let go, and undone', async () => {
    const db = await openTestDb();
    const walk = await daily(db, 'Walk', 'Put on my shoes');
    const read = await daily(db, 'Read');
    const call = await daily(db, 'Call');
    await show(db);
    await screen.findByText('Walk');

    await press(`options-${walk}`);
    expect(screen.getByText('Tiny version: Put on my shoes')).toBeTruthy();
    await press(`tiny-${walk}`);
    expect(await screen.findByText('Tiny version done')).toBeTruthy();

    await press(`options-${read}`);
    await press(`move-${read}`);
    expect(await screen.findByText('Moved to tomorrow')).toBeTruthy();

    await press(`options-${call}`);
    await press(`letgo-${call}`);
    expect(await screen.findByText('Let go for today')).toBeTruthy();
    expect(screen.getByText("You're done for today. Go live it.")).toBeTruthy();

    const statuses = Object.fromEntries((await getTodayItems(db, DATE)).map((item) => [item.action.title, item.status]));
    expect(statuses).toEqual({ Walk: 'tiny', Read: 'moved', Call: 'let_go' });

    await press(`undo-${call}`);
    await waitFor(async () =>
      expect((await getTodayItems(db, DATE)).find((item) => item.action.id === call)?.status).toBeNull(),
    );
  });

  it('never uses shaming words when everything was let go', async () => {
    const db = await openTestDb();
    const walk = await daily(db, 'Walk');
    await show(db);
    await screen.findByText('Walk');
    await press(`options-${walk}`);
    await press(`letgo-${walk}`);
    expect(await screen.findByText('Nothing more for today. Rest counts too.')).toBeTruthy();
  });

  it('hard-day mode swaps actions for their tiny versions, and one is enough', async () => {
    const db = await openTestDb();
    const walk = await daily(db, 'Walk', 'Put on my shoes');
    await daily(db, 'Read');
    await show(db);
    await screen.findByText('Walk');

    await fireEvent(screen.getByTestId('hard-day'), 'valueChange', true);
    expect(await screen.findByText('Put on my shoes')).toBeTruthy();
    expect(screen.queryByText('Walk')).toBeNull();
    expect(screen.getByText('Read')).toBeTruthy(); // no tiny version, so it stays as it is
    expect(await getHardDay(db, DATE)).toBe(true);

    await press(`do-${walk}`);
    expect(await screen.findByText("That counts. You're done for today. Go live it.")).toBeTruthy();
    expect(screen.queryByText('Read')).toBeNull();
    expect(screen.queryByTestId('show-more')).toBeNull();
    expect((await getTodayItems(db, DATE)).find((item) => item.action.id === walk)?.status).toBe('tiny');
    await press(`undo-${walk}`);
    expect(await screen.findByText('Read')).toBeTruthy();
  });

  it('saves the mood check-in without fuss for most moods', async () => {
    const db = await openTestDb();
    await show(db);
    await fireEvent.press(screen.getByText('Okay'));
    expect(await screen.findByText('Noted. Thank you for checking in.')).toBeTruthy();
    expect(screen.queryByTestId('safety-check')).toBeNull();
    expect(await getMoodForDate(db, DATE)).toBe(3);
  });

  it('asks "Are you safe right now?" after the lowest mood and goes straight to Help', async () => {
    const db = await openTestDb();
    const handlers = await show(db);
    await fireEvent.press(screen.getByText('Very low'));

    expect(await screen.findByText('Are you safe right now?')).toBeTruthy();
    expect(screen.queryByTestId('toggle-activities')).toBeNull();
    expect(screen.getByText('I need help now')).toBeTruthy();
    expect(screen.getByText("I'm safe, but struggling")).toBeTruthy();
    expect(screen.getByText("I'm okay")).toBeTruthy();
    await waitFor(async () => expect(await getMoodForDate(db, DATE)).toBe(1));

    await press('safe-need-help');
    expect(handlers.onOpenHelp).toHaveBeenCalledTimes(1);
  });

  it('offers a gentle day to someone who is safe but struggling', async () => {
    const db = await openTestDb();
    await show(db);
    await fireEvent.press(screen.getByText('Very low'));
    await press('safe-struggling');
    expect(screen.getByText('Today can be a small day. One tiny thing is enough.')).toBeTruthy();
    await press('struggling-gentle');
    await waitFor(async () => expect(await getHardDay(db, DATE)).toBe(true));
  });

  it('lets "I\'m okay" close the question', async () => {
    await show(await openTestDb());
    await fireEvent.press(screen.getByText('Very low'));
    await press('safe-okay');
    expect(screen.queryByTestId('safety-check')).toBeNull();
  });

  it('welcomes someone back after 10 days away, kindly', async () => {
    const db = await openTestDb();
    await daily(db, 'Walk', 'Put on my shoes');
    useSession.setState({ returnGapDays: 10 });
    await show(db);

    expect(screen.getByText('Welcome back.')).toBeTruthy();
    expect(screen.getByText('Want to start with one small thing?')).toBeTruthy();
    expect(screen.queryByText(/streak|missed|lost/i)).toBeNull();

    await press('return-small');
    expect(await screen.findByText('Put on my shoes')).toBeTruthy();
    expect(screen.queryByTestId('welcome-back')).toBeNull();
  });

  it('does not show the welcome back card after a short gap', async () => {
    useSession.setState({ returnGapDays: 1 });
    await show(await openTestDb());
    expect(screen.queryByTestId('welcome-back')).toBeNull();
  });

  it('shows how an action connects to its milestone and goal', async () => {
    const db = await openTestDb();
    await saveVision(db, { statement: 'Healthy me', lifeAreas: ['health'] });
    const goalId = await createGoal(db, { year: 2027, title: 'Get healthy' });
    const milestoneId = await createMilestone(db, { yearGoalId: goalId, month: '2027-01-01', title: '12 walks' });
    const walk = await createAction(db, { milestoneId, title: 'Walk', repeatRule: { type: 'daily' } });
    const handlers = await show(db);
    await screen.findByText('Walk');

    await press(`options-${walk}`);
    expect(screen.getByText('This step → 12 walks in January → Get healthy in 2027')).toBeTruthy();

    await press('add-action');
    expect(handlers.onAddAction).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('plan-path')).toBeNull();
  });

  it('keeps a direct way to reach urge support and a choice of other practices', async () => {
    const handlers = await show(await openTestDb());
    await press('quick-urge');
    expect(handlers.onUrge).toHaveBeenCalledTimes(1);
    await press('toggle-activities');
    await press('start-connect');
    expect(handlers.onActivity).toHaveBeenCalledWith('connect');
    await press('suggestion');
    expect(handlers.onOpenBreathe).toHaveBeenCalledTimes(1);
  });

  it('adapts to daily energy without changing the profile or tomorrow', async () => {
    const db = await openTestDb();
    useProfile.setState({ reasons: ['phone'], energyLevel: 'high' });
    await daily(db, 'First');
    await daily(db, 'Second');
    await show(db);
    expect(screen.getByTestId('start-scroll')).toBeTruthy();
    await fireEvent.press(screen.getByText('A little'));
    expect(await screen.findByTestId('start-tiny')).toBeTruthy();
    expect(screen.queryByText('Second')).toBeNull();
    expect(await getDailyEnergy(db, DATE)).toBe('low');
    expect(await getDailyEnergy(db, addDays(DATE, 1))).toBeNull();
    expect(useProfile.getState().energyLevel).toBe('high');
  });

  it('prioritises previous feedback, then offers a lighter step on a low day', async () => {
    const db = await openTestDb();
    await recordAttempt(db, 'focus', 'helped');
    await show(db);
    expect(screen.getByTestId('start-focus')).toBeTruthy();
    expect(screen.getByText('You said this helped before.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Low'));
    expect(await screen.findByTestId('start-tiny')).toBeTruthy();
  });
});
