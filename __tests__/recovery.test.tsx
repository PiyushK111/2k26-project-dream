import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { useTrustedContact } from '@/features/help/trustedContact';
import { getRecoveryGoal, getRecoveryStats, listRecoveryGoals, logUrge, logUsage, saveRecoveryGoal, type RecoveryInput } from '@/features/recovery/repo';
import { RecoveryForm } from '@/features/recovery/RecoveryForm';
import { RecoveryScreen } from '@/features/recovery/RecoveryScreen';
import { UrgeScreen } from '@/features/recovery/UrgeScreen';
import { getSafetyPlan } from '@/features/safety/plan';
import { SafetyPlanScreen } from '@/features/safety/SafetyPlanScreen';
import { addDays, today } from '@/lib/dates';

import UrgeRoute from '../app/recovery/urge';
import { openTestDb, type TestDb } from './helpers/nodeDb';
import { renderWithDb, resetApp } from './helpers/renderWithDb';

const mockRouter = { push: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true), replace: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({}) }));

const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));
const base: RecoveryInput = {
  type: 'smoking', name: null, mode: 'quit', reasons: ['My children'], triggers: ['Stress', 'After meals'],
  replacements: ['Walk'], dailyMinutes: 30, dailyCost: 10,
};

async function goalStarted(db: TestDb, daysAgo: number, input: Partial<RecoveryInput> = {}) {
  const id = await saveRecoveryGoal(db, null, { ...base, ...input });
  db.raw.prepare('UPDATE recovery_goals SET start_date = ? WHERE id = ?').run(addDays(today(), -daysAgo), id);
  const goal = await getRecoveryGoal(db, id);
  if (!goal) throw new Error('goal not saved');
  return goal;
}

describe('break free totals', () => {
  it('a slip takes away its own day and never resets the total', async () => {
    const db = await openTestDb();
    const goal = await goalStarted(db, 29);
    expect((await getRecoveryStats(db, goal, today())).daysFree).toBe(30);
    const slip = { goalId: goal.id, outcome: 'lapsed' as const, intensity: null, trigger: null, helpedBy: null, date: addDays(today(), -3) };
    await logUrge(db, slip);
    await logUrge(db, slip); // twice in one day is still one day
    await logUrge(db, { ...slip, outcome: 'rode_out', date: today() });
    expect(await getRecoveryStats(db, goal, today())).toMatchObject({ daysFree: 29, urgesRiddenOut: 1, minutesRegained: 870, moneyKept: 290 });
  });

  it('when cutting down, counts regained time only from logged days', async () => {
    const db = await openTestDb();
    const goal = await goalStarted(db, 9, { type: 'socialMedia', mode: 'reduce', dailyMinutes: 120, dailyCost: null });
    expect((await getRecoveryStats(db, goal, today())).minutesRegained).toBe(0);
    await logUsage(db, goal.id, addDays(today(), -1), 60);
    await logUsage(db, goal.id, today(), 200);
    await logUsage(db, goal.id, today(), 150);
    expect(await getRecoveryStats(db, goal, today())).toMatchObject({ minutesRegained: 60, moneyKept: null, minutesToday: 150 });
  });
});

describe('break free screens', () => {
  beforeEach(resetApp);
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it.each(['Alcohol', 'Sleeping pills, benzodiazepines or opioids', 'Other drugs'])('warns about stopping suddenly for %s', async (label) => {
    await renderWithDb(<RecoveryForm id={null} onDone={jest.fn()} />, await openTestDb());
    await screen.findByTestId('recovery-save');
    expect(screen.queryByTestId('doctor-warning')).toBeNull();
    await fireEvent.press(screen.getByText(label));
    expect(screen.getByText('Please speak to a doctor first')).toBeTruthy();
    expect(screen.getByText(/Stopping suddenly can be dangerous/)).toBeTruthy();
  });

  it('creates a goal and shows it with its totals', async () => {
    const db = await openTestDb();
    const onDone = jest.fn();
    await renderWithDb(<RecoveryForm id={null} onDone={onDone} />, db);
    await screen.findByTestId('recovery-save');
    await press('recovery-save');
    expect(screen.getByText('Please fill this in.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Social media'));
    await fireEvent.changeText(screen.getByTestId('recovery-reasons'), 'More sleep\n\n More time ');
    await press('recovery-save');
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const goal = (await listRecoveryGoals(db))[0];
    expect(goal).toMatchObject({ type: 'socialMedia', mode: 'reduce', reasons: ['More sleep', 'More time'] });
    await screen.unmount();
    await renderWithDb(<RecoveryScreen onEdit={jest.fn()} onUrge={jest.fn()} onLapse={jest.fn()} />, db);
    expect(await screen.findByText('Days since you began: 1')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId(`minutes-${goal?.id}`), '45');
    await press(`save-minutes-${goal?.id}`);
    expect(await screen.findByText('Today: 45 min')).toBeTruthy();
  });

  it('opens the urge route without params and offers support without creating a goal or log', async () => {
    const db = await openTestDb();
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    useTrustedContact.setState({ contact: { name: 'Sam', phone: '+1 (555) 0100' } });
    await renderWithDb(<UrgeRoute />, db);
    expect(screen.getByText('10:00')).toBeTruthy();
    expect(screen.queryByTestId('urge-slipped')).toBeNull();
    await press('urge-help');
    expect(mockRouter.push).toHaveBeenCalledWith('/help');
    await press('urge-call');
    expect(openURL).toHaveBeenCalledWith('tel:+15550100');
    await press('urge-breathe');
    await press('breathe-skip');
    await press('urge-game');
    expect(screen.getByText('Find 1')).toBeTruthy();
    await press('urge-game-back');
    await press('urge-passed');
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('urge-save')).toBeNull();
    expect(await listRecoveryGoals(db)).toEqual([]);
    expect(db.raw.prepare('SELECT * FROM urge_logs').all()).toEqual([]);
  });

  it('keeps Help and a neutral exit available while goals are still loading, even without history', async () => {
    const db = await openTestDb();
    jest.spyOn(db, 'getAllAsync').mockImplementationOnce(() => new Promise(() => {}));
    mockRouter.canGoBack.mockReturnValueOnce(false);
    await renderWithDb(<UrgeRoute />, db);
    expect(screen.getByText('10:00')).toBeTruthy();
    await press('urge-help');
    expect(mockRouter.push).toHaveBeenCalledWith('/help');
    await press('urge-close');
    expect(mockRouter.replace).toHaveBeenCalledWith('/');
    expect(db.raw.prepare('SELECT * FROM urge_logs').all()).toEqual([]);
  });

  it('falls back to support for a missing lapse goal without picking another goal', async () => {
    const db = await openTestDb();
    await goalStarted(db, 2);
    const onDone = jest.fn();
    await renderWithDb(<UrgeScreen goalId="missing" start="log-lapse" onDone={onDone} onOpenHelp={jest.fn()} />, db);
    expect(await screen.findByText('Smoking or vaping')).toBeTruthy();
    expect(screen.getByTestId('urge-clock')).toBeTruthy();
    expect(screen.queryByText('My children')).toBeNull();
    expect(screen.queryByTestId('urge-save')).toBeNull();
    await press('urge-passed');
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(db.raw.prepare('SELECT * FROM urge_logs').all()).toEqual([]);
  });

  it('uses an explicitly chosen goal without restarting the timer and warns before logging', async () => {
    const db = await openTestDb();
    await goalStarted(db, 2);
    const goal = await goalStarted(db, 1, { type: 'alcohol', reasons: ['Sleep better'] });
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    await renderWithDb(<UrgeScreen onDone={jest.fn()} onOpenHelp={jest.fn()} />, db);
    await screen.findByText('Alcohol');
    expect(screen.queryByText('Sleep better')).toBeNull();
    await act(async () => jest.advanceTimersByTime(30_000));
    await fireEvent.press(screen.getByText('Alcohol'));
    expect(screen.getByText('9:30')).toBeTruthy();
    expect(screen.getByText('Sleep better')).toBeTruthy();
    expect(screen.getByText('Walk')).toBeTruthy();
    expect(screen.getByTestId('doctor-warning')).toBeTruthy();
    await fireEvent.press(screen.getByText('Continue without a goal'));
    expect(screen.queryByTestId('urge-slipped')).toBeNull();
    await fireEvent.press(screen.getByText('Alcohol'));
    await press('urge-slipped');
    expect(screen.getByTestId('doctor-warning')).toBeTruthy();
    expect(db.raw.prepare('SELECT * FROM urge_logs').all()).toEqual([]);
    await press('urge-save');
    expect(db.raw.prepare('SELECT recovery_goal_id, outcome FROM urge_logs').all()).toEqual([
      { recovery_goal_id: goal.id, outcome: 'lapsed' },
    ]);
  });

  it('urge flow: ten minutes, own reasons, calm tools, then a log', async () => {
    const db = await openTestDb();
    const goal = await goalStarted(db, 2);
    const onDone = jest.fn();
    await renderWithDb(<UrgeScreen goalId={goal.id} start="timer" onDone={onDone} onOpenHelp={jest.fn()} />, db);
    expect(await screen.findByText('10:00')).toBeTruthy();
    expect(screen.getByText('My children')).toBeTruthy();
    await press('urge-breathe');
    await press('breathe-skip');
    await press('urge-game');
    expect(screen.getByText('Find 1')).toBeTruthy();
    await screen.unmount();

    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    await renderWithDb(<UrgeScreen goalId={goal.id} start="timer" onDone={onDone} onOpenHelp={jest.fn()} />, db);
    await screen.findByTestId('urge-passed');
    await act(async () => jest.advanceTimersByTime(601_000));
    expect(screen.getByText('Ten minutes. You stayed with it.')).toBeTruthy();
    jest.useRealTimers();
    await press('urge-passed');
    await fireEvent.press(screen.getByText('8'));
    await fireEvent.press(screen.getByText('Stress'));
    await fireEvent.press(screen.getByText('Waiting'));
    await press('urge-save');
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(db.raw.prepare('SELECT intensity, trigger, helped_by, outcome FROM urge_logs').get()).toEqual({
      intensity: 8, trigger: 'Stress', helped_by: 'waiting', outcome: 'rode_out',
    });
  });

  it('a slip is met without judgement and needs no details', async () => {
    const db = await openTestDb();
    const goal = await goalStarted(db, 2);
    const onDone = jest.fn();
    await renderWithDb(<UrgeScreen goalId={goal.id} start="log-lapse" onDone={onDone} onOpenHelp={jest.fn()} />, db);
    expect(await screen.findByText(/One slip does not undo/)).toBeTruthy();
    expect(screen.queryByText(/fail|relapse|reset/i)).toBeNull();
    await press('urge-save');
    await waitFor(() => expect(onDone).toHaveBeenCalled());
  });

  it('keeps the safety plan in device-only settings', async () => {
    const db = await openTestDb();
    const onDone = jest.fn();
    await renderWithDb(<SafetyPlanScreen onDone={onDone} />, db);
    await fireEvent.changeText(await screen.findByTestId('safety-reasons'), 'My dog');
    await press('safety-save');
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect((await getSafetyPlan(db)).reasons).toBe('My dog');
    expect(db.raw.prepare("SELECT count(*) AS n FROM local_settings WHERE key = 'safety_plan'").get()).toEqual({ n: 1 });
  });
});
