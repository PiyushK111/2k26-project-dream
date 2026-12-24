import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { ActionForm } from '@/features/plan/ActionForm';
import { GoalForm } from '@/features/plan/GoalForm';
import { MilestoneForm, defaultMonth, monthChoices } from '@/features/plan/MilestoneForm';
import { PlanScreen } from '@/features/plan/PlanScreen';
import { PlanWizard } from '@/features/plan/PlanWizard';
import { createAction, createGoal, createMilestone, getAction, getPlan, getVision, listActions, listGoals, listMilestones } from '@/features/plan/repo';
import { VisionForm } from '@/features/plan/VisionForm';
import { useProfile } from '@/features/profile/store';
import { getTodayItems, setActionLog } from '@/features/today/repo';
import { addDays, firstOfMonth, today, yearOf } from '@/lib/dates';

import { openTestDb } from './helpers/nodeDb';
import { renderWithDb, resetApp } from './helpers/renderWithDb';

const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));
const type = (testID: string, text: string) => fireEvent.changeText(screen.getByTestId(testID), text);
const DATE = today();
const YEAR = yearOf(DATE);
const planNav = () => ({ onStartWizard: jest.fn(), onEditVision: jest.fn(), onGoal: jest.fn(), onMilestone: jest.fn(), onAction: jest.fn() });

describe('plan wizard', () => {
  beforeEach(resetApp);

  it('goes from vision to today\'s first action using an editable template', async () => {
    const db = await openTestDb();
    const onDone = jest.fn();
    await renderWithDb(<PlanWizard onDone={onDone} />, db);
    await screen.findByText('Step 1 of 4');

    await fireEvent.press(screen.getByText('Health'));
    expect(screen.getByDisplayValue('I want to be someone who takes care of my body.')).toBeTruthy();
    await type('wizard-vision', 'I want to be strong enough to play with my kids.');
    await press('wizard-next');

    await screen.findByText('Step 2 of 4');
    expect(screen.getByDisplayValue('Get healthier')).toBeTruthy();
    await fireEvent.press(screen.getByText(String(YEAR + 1)));
    await press('wizard-next');

    await screen.findByText('Step 3 of 4');
    expect(screen.getByText('A milestone for January')).toBeTruthy();
    expect(screen.getByText(/Uday counts completed actions, not amounts/)).toBeTruthy();
    expect(screen.getByDisplayValue('12')).toBeTruthy();
    await press('wizard-next');

    await screen.findByText('Step 4 of 4');
    await press('wizard-finish');
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));

    expect(await getVision(db)).toMatchObject({ statement: 'I want to be strong enough to play with my kids.', lifeAreas: ['health'] });
    const plan = await getPlan(db, YEAR + 1);
    expect(plan.goals[0]).toMatchObject({ title: 'Get healthier', lifeArea: 'health', status: 'active' });
    expect(plan.goals[0]?.milestones[0]).toMatchObject({ title: '12 walks', targetValue: 12, unit: 'walks', month: `${YEAR + 1}-01-01` });
    expect(plan.goals[0]?.milestones[0]?.actions[0]).toMatchObject({
      title: 'Walk for 10 minutes',
      tinyVersion: 'Put on my shoes and step outside',
      durationMin: 10,
      repeatRule: { type: 'daily' },
    });

    // The first action is waiting on Today, with its chain.
    const items = await getTodayItems(db, DATE);
    expect(items).toHaveLength(1);
    expect(items[0]?.chain).toMatchObject({ milestoneTitle: '12 walks', goalTitle: 'Get healthier', goalYear: YEAR + 1 });
  });

  it('does not move on while a required field is empty', async () => {
    await renderWithDb(<PlanWizard onDone={jest.fn()} />, await openTestDb());
    await screen.findByText('Step 1 of 4');
    await press('wizard-next');
    expect(await screen.findByText('Please fill this in.')).toBeTruthy();
    expect(screen.getByText('Step 1 of 4')).toBeTruthy();
  });

  it('explains kindly when the year already holds three goals', async () => {
    const db = await openTestDb();
    for (const title of ['One', 'Two', 'Three']) await createGoal(db, { year: YEAR, title });
    await renderWithDb(<PlanWizard onDone={jest.fn()} />, db);
    await screen.findByText('Step 1 of 4');
    await fireEvent.press(screen.getByText('Mind'));
    await press('wizard-next');
    await screen.findByText('Step 2 of 4');
    await press('wizard-next');
    expect(await screen.findByTestId('wizard-problem')).toBeTruthy();
    expect(screen.getByText('Step 2 of 4')).toBeTruthy();
    expect(await listGoals(db, YEAR)).toHaveLength(3);
  });
});

describe('plan tab', () => {
  beforeEach(resetApp);

  it('invites a first plan when there is none', async () => {
    const handlers = planNav();
    await renderWithDb(<PlanScreen {...handlers} />, await openTestDb());
    await fireEvent.press(await screen.findByTestId('plan-start'));
    expect(handlers.onStartWizard).toHaveBeenCalledTimes(1);
  });

  it('shows the plan from vision down to actions, with progress', async () => {
    const db = await openTestDb();
    await renderWithDb(<PlanWizard onDone={jest.fn()} />, db);
    await screen.findByText('Step 1 of 4');
    await fireEvent.press(screen.getByText('Relationships'));
    for (let step = 0; step < 3; step += 1) await press('wizard-next');
    await screen.findByText('Step 4 of 4');
    await press('wizard-finish');
    await waitFor(async () => expect(await listActions(db)).toHaveLength(1));
    await screen.unmount();

    const handlers = planNav();
    await renderWithDb(<PlanScreen {...handlers} />, db);
    expect(await screen.findByText('I want to be someone who stays close to the people I care about.')).toBeTruthy();
    expect(screen.getByText(`Goals for ${YEAR}`)).toBeTruthy();
    expect(screen.getByText('Feel more connected')).toBeTruthy();
    expect(screen.getByText('Reach out to 4 people')).toBeTruthy();
    expect(screen.getByText('Target: 4 people')).toBeTruthy();
    expect(screen.getByText('Actions completed (including tiny versions): 0')).toBeTruthy();
    expect(screen.queryByText('0 of 4 people')).toBeNull();
    expect(screen.getByText('Send a message to one person')).toBeTruthy();

    await press('add-goal');
    expect(handlers.onGoal).toHaveBeenCalledWith(null, YEAR);

    await fireEvent.press(screen.getByText(String(YEAR + 2)));
    expect(await screen.findByText(`No goals for ${YEAR + 2} yet.`)).toBeTruthy();
  });

  it('counts full and tiny actions without claiming a number of pages read', async () => {
    const db = await openTestDb();
    const yearGoalId = await createGoal(db, { year: YEAR, title: 'Read more' });
    const month = firstOfMonth(DATE);
    const milestoneId = await createMilestone(db, { yearGoalId, month, title: 'Finish a book', targetValue: 100, unit: 'pages' });
    const action = await createAction(db, { milestoneId, title: 'Read ten pages', repeatRule: { type: 'daily' } });
    await setActionLog(db, action, month, 'done');
    await setActionLog(db, action, addDays(month, 1), 'tiny');
    await createMilestone(db, { yearGoalId, month, title: 'Join a book club' });
    await renderWithDb(<PlanScreen {...planNav()} />, db);
    expect(await screen.findByText('Target: 100 pages')).toBeTruthy();
    expect(screen.getByText('Actions completed (including tiny versions): 2')).toBeTruthy();
    expect(screen.getByText('Actions completed (including tiny versions): 0')).toBeTruthy();
    expect(screen.queryByText(/2 (of 100 )?pages/)).toBeNull();
  });
});

describe('plan forms', () => {
  beforeEach(resetApp);

  it('creates a goal, then lets it rest without calling it a failure', async () => {
    const db = await openTestDb();
    const onDone = jest.fn();
    await renderWithDb(<GoalForm id={null} year={YEAR} onDone={onDone} />, db);
    await screen.findByTestId('goal-title');
    await type('goal-title', 'Learn to cook');
    await type('goal-why', 'To look after myself');
    await press('goal-save');
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    const goal = (await listGoals(db, YEAR))[0];
    expect(goal).toMatchObject({ title: 'Learn to cook', why: 'To look after myself', status: 'active' });
    await screen.unmount();

    await renderWithDb(<GoalForm id={goal?.id ?? ''} year={YEAR} onDone={onDone} />, db);
    await screen.findByDisplayValue('Learn to cook');
    for (const label of ['In progress', 'Resting', 'Completed', 'Set aside']) expect(screen.getByText(label)).toBeTruthy();
    expect(screen.queryByText(/fail/i)).toBeNull();
    await fireEvent.press(screen.getByText('Resting'));
    await press('goal-save');
    await waitFor(async () => expect((await listGoals(db, YEAR))[0]?.status).toBe('paused'));
  });

  it('hides the faith and culture area unless a practice was chosen', async () => {
    const db = await openTestDb();
    await renderWithDb(<GoalForm id={null} year={YEAR} onDone={jest.fn()} />, db);
    await screen.findByTestId('goal-title');
    expect(screen.queryByText('Faith and culture')).toBeNull();
    await screen.unmount();

    useProfile.setState({ faithPractice: 'prayer' });
    await renderWithDb(<VisionForm onDone={jest.fn()} />, db);
    await screen.findByTestId('vision-statement');
    expect(screen.getByText('Faith and culture')).toBeTruthy();
  });

  it('creates a milestone under a goal', async () => {
    const db = await openTestDb();
    const goalId = await createGoal(db, { year: YEAR + 1, title: 'Get healthy' });
    const onDone = jest.fn();
    await renderWithDb(<MilestoneForm id={null} goalId={goalId} onDone={onDone} />, db);
    await screen.findByTestId('milestone-title');
    expect(screen.getByText(/Uday counts completed actions, not amounts/)).toBeTruthy();
    await fireEvent.press(screen.getByText('March'));
    await type('milestone-title', '8 swims');
    await type('milestone-target', '8');
    await type('milestone-unit', 'swims');
    await press('milestone-save');
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(await listMilestones(db, goalId)).toEqual([
      expect.objectContaining({ month: `${YEAR + 1}-03-01`, title: '8 swims', targetValue: 8, unit: 'swims' }),
    ]);
  });

  it('offers only months that make sense for a milestone', () => {
    expect(monthChoices(2026, '2026-12-24')).toEqual(['2026-12-01']);
    expect(monthChoices(2027, '2026-12-24')).toHaveLength(12);
    expect(monthChoices(2026, '2026-12-24', '2026-03-01')).toEqual(['2026-03-01', '2026-12-01']);
    expect(defaultMonth(2026, '2026-12-24')).toBe('2026-12-01');
    expect(defaultMonth(2027, '2026-12-24')).toBe('2027-01-01');
  });

  it('creates a weekly action, asks for days, and can remove it later', async () => {
    const db = await openTestDb();
    const onDone = jest.fn();
    await renderWithDb(<ActionForm id={null} milestoneId={null} onDone={onDone} />, db);
    await screen.findByTestId('action-title');
    await type('action-title', 'Yoga');
    await type('action-tiny', 'Roll out the mat');
    await fireEvent.press(screen.getByText('20 min'));
    await fireEvent.press(screen.getByText('Evening'));
    await fireEvent.press(screen.getByText('Some days'));
    await press('action-save');
    expect(await screen.findByText('Choose at least one day.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Mon'));
    await fireEvent.press(screen.getByText('Thu'));
    await press('action-save');
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));

    const action = (await listActions(db))[0];
    expect(action).toMatchObject({
      title: 'Yoga',
      tinyVersion: 'Roll out the mat',
      durationMin: 20,
      timeOfDay: 'evening',
      repeatRule: { type: 'weekly', days: [1, 4] },
      milestoneId: null,
    });
    await screen.unmount();

    await renderWithDb(<ActionForm id={action?.id ?? ''} milestoneId={null} onDone={onDone} />, db);
    await screen.findByDisplayValue('Yoga');
    await press('action-remove');
    await waitFor(async () => expect(await listActions(db)).toEqual([]));
  });

  it('keeps the original day when a one-off action is edited', async () => {
    const db = await openTestDb();
    const id = await createAction(db, { title: 'Dentist', repeatRule: { type: 'once', date: '2027-02-03' } });
    const onDone = jest.fn();
    await renderWithDb(<ActionForm id={id} milestoneId={null} onDone={onDone} />, db);
    await screen.findByDisplayValue('Dentist');
    await type('action-title', 'Dentist check-up');
    await press('action-save');
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(await getAction(db, id)).toMatchObject({ title: 'Dentist check-up', repeatRule: { type: 'once', date: '2027-02-03' } });
  });
});
