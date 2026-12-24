import {
  createAction,
  createGoal,
  createMilestone,
  getPlan,
  getVision,
  listActions,
  listGoals,
  milestoneProgress,
  removeAction,
  saveVision,
  setGoalStatus,
  updateGoal,
} from '@/features/plan/repo';
import { PlanLimitError, lifeAreasFor } from '@/features/plan/types';
import { setActionLog } from '@/features/today/repo';

import { openTestDb } from './helpers/nodeDb';

describe('plan: vision to day', () => {
  it('links a vision, a year goal, a month milestone and a daily action', async () => {
    const db = await openTestDb();
    await saveVision(db, { statement: 'Someone who looks after their body', lifeAreas: ['health'] });
    const goalId = await createGoal(db, { year: 2027, title: 'Get healthy', why: 'Energy', lifeArea: 'health' });
    const milestoneId = await createMilestone(db, {
      yearGoalId: goalId,
      month: '2027-01-15',
      title: '12 walks',
      targetValue: 12,
      unit: 'walks',
    });
    const actionId = await createAction(db, {
      milestoneId,
      title: 'Walk for 10 minutes',
      tinyVersion: 'Put on my shoes',
      durationMin: 10,
      repeatRule: { type: 'daily' },
    });

    const plan = await getPlan(db, 2027);
    expect(plan.vision?.statement).toBe('Someone who looks after their body');
    expect(plan.goals).toHaveLength(1);
    expect(plan.goals[0]?.milestones[0]).toMatchObject({ title: '12 walks', month: '2027-01-01', done: 0 });
    expect(plan.goals[0]?.milestones[0]?.actions[0]).toMatchObject({ id: actionId, tinyVersion: 'Put on my shoes' });
    expect(plan.standalone).toEqual([]);
  });

  it('keeps one vision and rewrites it', async () => {
    const db = await openTestDb();
    const first = await saveVision(db, { statement: 'A', lifeAreas: [] });
    const second = await saveVision(db, { statement: 'B', lifeAreas: ['mind'] });
    expect(second).toBe(first);
    expect(await getVision(db)).toEqual({ id: first, statement: 'B', lifeAreas: ['mind'] });
  });

  it('allows up to three open goals a year, and several years ahead', async () => {
    const db = await openTestDb();
    for (const title of ['One', 'Two', 'Three']) await createGoal(db, { year: 2027, title });
    await expect(createGoal(db, { year: 2027, title: 'Four' })).rejects.toBeInstanceOf(PlanLimitError);
    await expect(createGoal(db, { year: 2028, title: 'Next year' })).resolves.toEqual(expect.any(String));
    await expect(createGoal(db, { year: 2030, title: 'Far ahead' })).resolves.toEqual(expect.any(String));
  });

  it('lets a goal rest, change or be set aside without a failure state', async () => {
    const db = await openTestDb();
    const ids: string[] = [];
    for (const title of ['One', 'Two', 'Three']) ids.push(await createGoal(db, { year: 2027, title }));
    const first = ids[0] as string;

    await setGoalStatus(db, first, 'paused');
    await expect(createGoal(db, { year: 2027, title: 'Four' })).rejects.toBeInstanceOf(PlanLimitError); // resting still holds its place

    await setGoalStatus(db, first, 'released');
    await expect(createGoal(db, { year: 2027, title: 'Four' })).resolves.toEqual(expect.any(String));
    await expect(setGoalStatus(db, first, 'active')).rejects.toBeInstanceOf(PlanLimitError); // year is full again

    await updateGoal(db, first, { year: 2027, title: 'One, reworded' });
    const goals = await listGoals(db, 2027);
    expect(goals.find((goal) => goal.id === first)).toMatchObject({ title: 'One, reworded', status: 'released' });
    const statuses = db.raw.prepare('SELECT DISTINCT status FROM year_goals').all() as { status: string }[];
    expect(statuses.map((row) => row.status).some((status) => /fail/i.test(status))).toBe(false);
  });

  it('allows up to three milestones per goal per month', async () => {
    const db = await openTestDb();
    const goalId = await createGoal(db, { year: 2027, title: 'Goal' });
    for (const title of ['a', 'b', 'c']) await createMilestone(db, { yearGoalId: goalId, month: '2027-01-01', title });
    await expect(createMilestone(db, { yearGoalId: goalId, month: '2027-01-20', title: 'd' })).rejects.toBeInstanceOf(
      PlanLimitError,
    );
    await expect(createMilestone(db, { yearGoalId: goalId, month: '2027-02-01', title: 'd' })).resolves.toEqual(
      expect.any(String),
    );
  });

  it('counts milestone progress within its month, tiny versions included', async () => {
    const db = await openTestDb();
    const goalId = await createGoal(db, { year: 2027, title: 'Goal' });
    const milestoneId = await createMilestone(db, { yearGoalId: goalId, month: '2027-01-01', title: '12 walks' });
    const actionId = await createAction(db, { milestoneId, title: 'Walk', repeatRule: { type: 'daily' } });
    await setActionLog(db, actionId, '2027-01-01', 'done');
    await setActionLog(db, actionId, '2027-01-31', 'tiny');
    await setActionLog(db, actionId, '2027-01-15', 'let_go');
    await setActionLog(db, actionId, '2027-02-01', 'done');
    await setActionLog(db, actionId, '2026-12-31', 'done');
    expect(await milestoneProgress(db, { id: milestoneId, month: '2027-01-01' })).toBe(2);
  });

  it('removing an action keeps what was already logged', async () => {
    const db = await openTestDb();
    const actionId = await createAction(db, { title: 'Stretch', repeatRule: { type: 'daily' } });
    await setActionLog(db, actionId, '2026-12-24', 'done');
    await removeAction(db, actionId);
    expect(await listActions(db)).toEqual([]);
    expect(db.raw.prepare('SELECT count(*) AS n FROM action_logs WHERE deleted_at IS NULL').get()).toEqual({ n: 1 });
  });

  it('offers the faith and culture area only to people who chose a practice', () => {
    expect(lifeAreasFor(null)).not.toContain('faith');
    expect(lifeAreasFor('none')).not.toContain('faith');
    expect(lifeAreasFor('prayer')).toContain('faith');
  });
});
