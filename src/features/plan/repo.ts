import { nowIso, parseList, type Db } from '@/db/types';
import { addMonths, firstOfMonth, type LocalDate } from '@/lib/dates';
import { newId } from '@/lib/id';

import { parseRepeatRule, serializeRepeatRule, type RepeatRule } from './repeat';
import {
  GOAL_STATUSES,
  MAX_GOALS_PER_YEAR,
  MAX_MILESTONES_PER_MONTH,
  PlanLimitError,
  TIMES_OF_DAY,
  isLifeArea,
  type Action,
  type GoalStatus,
  type LifeArea,
  type Milestone,
  type TimeOfDay,
  type Vision,
  type YearGoal,
} from './types';

const text = (value: string | null | undefined): string | null => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

// ---- Vision ----------------------------------------------------------------

interface VisionRow {
  id: string;
  statement: string;
  life_areas: string;
}

export async function getVision(db: Db): Promise<Vision | null> {
  const row = await db.getFirstAsync<VisionRow>(
    'SELECT id, statement, life_areas FROM visions WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 1',
    [],
  );
  return row ? { id: row.id, statement: row.statement, lifeAreas: parseList(row.life_areas).filter(isLifeArea) } : null;
}

/** There is one vision; saving again rewrites it. */
export async function saveVision(db: Db, input: { statement: string; lifeAreas: LifeArea[] }): Promise<string> {
  const now = nowIso();
  const areas = JSON.stringify(input.lifeAreas);
  const existing = await getVision(db);
  if (existing) {
    await db.runAsync('UPDATE visions SET statement = ?, life_areas = ?, updated_at = ? WHERE id = ?', [
      input.statement.trim(),
      areas,
      now,
      existing.id,
    ]);
    return existing.id;
  }
  const id = newId();
  await db.runAsync(
    'INSERT INTO visions (id, created_at, updated_at, statement, life_areas) VALUES (?, ?, ?, ?, ?)',
    [id, now, now, input.statement.trim(), areas],
  );
  return id;
}

// ---- Year goals ------------------------------------------------------------

interface GoalRow {
  id: string;
  year: number;
  title: string;
  why: string | null;
  success_criteria: string | null;
  life_area: string | null;
  status: string;
}

const GOAL_COLUMNS = 'id, year, title, why, success_criteria, life_area, status';

function toGoal(row: GoalRow): YearGoal {
  return {
    id: row.id,
    year: row.year,
    title: row.title,
    why: row.why,
    successCriteria: row.success_criteria,
    lifeArea: isLifeArea(row.life_area) ? row.life_area : null,
    status: (GOAL_STATUSES as readonly string[]).includes(row.status) ? (row.status as GoalStatus) : 'active',
  };
}

export async function listGoals(db: Db, year: number): Promise<YearGoal[]> {
  const rows = await db.getAllAsync<GoalRow>(
    `SELECT ${GOAL_COLUMNS} FROM year_goals WHERE deleted_at IS NULL AND year = ? ORDER BY created_at`,
    [year],
  );
  return rows.map(toGoal);
}

export async function getGoal(db: Db, id: string): Promise<YearGoal | null> {
  const row = await db.getFirstAsync<GoalRow>(
    `SELECT ${GOAL_COLUMNS} FROM year_goals WHERE deleted_at IS NULL AND id = ?`,
    [id],
  );
  return row ? toGoal(row) : null;
}

/** Goals that take up one of the year's three places: those in progress or resting. */
export async function countOpenGoals(db: Db, year: number, exceptId?: string): Promise<number> {
  const row = await db.getFirstAsync<{ n: number }>(
    `SELECT count(*) AS n FROM year_goals
     WHERE deleted_at IS NULL AND year = ? AND status IN ('active', 'paused') AND id != ?`,
    [year, exceptId ?? ''],
  );
  return row?.n ?? 0;
}

export interface GoalInput {
  year: number;
  title: string;
  why?: string | null;
  successCriteria?: string | null;
  lifeArea?: LifeArea | null;
}

export async function createGoal(db: Db, input: GoalInput): Promise<string> {
  if ((await countOpenGoals(db, input.year)) >= MAX_GOALS_PER_YEAR) throw new PlanLimitError('goals');
  const vision = await getVision(db);
  const id = newId();
  const now = nowIso();
  await db.runAsync(
    `INSERT INTO year_goals (id, created_at, updated_at, vision_id, year, title, why, success_criteria, life_area, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
    [id, now, now, vision?.id ?? null, input.year, input.title.trim(), text(input.why), text(input.successCriteria), input.lifeArea ?? null],
  );
  return id;
}

export async function updateGoal(db: Db, id: string, input: GoalInput): Promise<void> {
  const current = await getGoal(db, id);
  if (!current) return;
  const takesPlace = current.status === 'active' || current.status === 'paused';
  if (takesPlace && input.year !== current.year && (await countOpenGoals(db, input.year, id)) >= MAX_GOALS_PER_YEAR) {
    throw new PlanLimitError('goals');
  }
  await db.runAsync(
    'UPDATE year_goals SET year = ?, title = ?, why = ?, success_criteria = ?, life_area = ?, updated_at = ? WHERE id = ?',
    [input.year, input.title.trim(), text(input.why), text(input.successCriteria), input.lifeArea ?? null, nowIso(), id],
  );
}

export async function setGoalStatus(db: Db, id: string, status: GoalStatus): Promise<void> {
  const current = await getGoal(db, id);
  if (!current) return;
  const reopening = (status === 'active' || status === 'paused') && current.status !== 'active' && current.status !== 'paused';
  if (reopening && (await countOpenGoals(db, current.year, id)) >= MAX_GOALS_PER_YEAR) throw new PlanLimitError('goals');
  await db.runAsync('UPDATE year_goals SET status = ?, updated_at = ? WHERE id = ?', [status, nowIso(), id]);
}

// ---- Month milestones ------------------------------------------------------

interface MilestoneRow {
  id: string;
  year_goal_id: string;
  month: string;
  title: string;
  target_value: number | null;
  unit: string | null;
}

const MILESTONE_COLUMNS = 'id, year_goal_id, month, title, target_value, unit';

function toMilestone(row: MilestoneRow): Milestone {
  return {
    id: row.id,
    yearGoalId: row.year_goal_id,
    month: row.month,
    title: row.title,
    targetValue: row.target_value,
    unit: row.unit,
  };
}

export async function listMilestones(db: Db, goalId: string): Promise<Milestone[]> {
  const rows = await db.getAllAsync<MilestoneRow>(
    `SELECT ${MILESTONE_COLUMNS} FROM month_milestones WHERE deleted_at IS NULL AND year_goal_id = ? ORDER BY month, created_at`,
    [goalId],
  );
  return rows.map(toMilestone);
}

export async function getMilestone(db: Db, id: string): Promise<Milestone | null> {
  const row = await db.getFirstAsync<MilestoneRow>(
    `SELECT ${MILESTONE_COLUMNS} FROM month_milestones WHERE deleted_at IS NULL AND id = ?`,
    [id],
  );
  return row ? toMilestone(row) : null;
}

async function countMilestones(db: Db, goalId: string, month: LocalDate, exceptId?: string): Promise<number> {
  const row = await db.getFirstAsync<{ n: number }>(
    'SELECT count(*) AS n FROM month_milestones WHERE deleted_at IS NULL AND year_goal_id = ? AND month = ? AND id != ?',
    [goalId, month, exceptId ?? ''],
  );
  return row?.n ?? 0;
}

export interface MilestoneInput {
  yearGoalId: string;
  month: LocalDate;
  title: string;
  targetValue?: number | null;
  unit?: string | null;
}

export async function createMilestone(db: Db, input: MilestoneInput): Promise<string> {
  const month = firstOfMonth(input.month);
  if ((await countMilestones(db, input.yearGoalId, month)) >= MAX_MILESTONES_PER_MONTH) {
    throw new PlanLimitError('milestones');
  }
  const id = newId();
  const now = nowIso();
  await db.runAsync(
    `INSERT INTO month_milestones (id, created_at, updated_at, year_goal_id, month, title, target_value, unit, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
    [id, now, now, input.yearGoalId, month, input.title.trim(), input.targetValue ?? null, text(input.unit)],
  );
  return id;
}

export async function updateMilestone(db: Db, id: string, input: MilestoneInput): Promise<void> {
  const month = firstOfMonth(input.month);
  if ((await countMilestones(db, input.yearGoalId, month, id)) >= MAX_MILESTONES_PER_MONTH) {
    throw new PlanLimitError('milestones');
  }
  await db.runAsync(
    'UPDATE month_milestones SET month = ?, title = ?, target_value = ?, unit = ?, updated_at = ? WHERE id = ?',
    [month, input.title.trim(), input.targetValue ?? null, text(input.unit), nowIso(), id],
  );
}

/** Times this month that an action under the milestone was done, in full or in its tiny version. */
export async function milestoneProgress(db: Db, milestone: Pick<Milestone, 'id' | 'month'>): Promise<number> {
  const row = await db.getFirstAsync<{ n: number }>(
    `SELECT count(*) AS n FROM action_logs l JOIN actions a ON a.id = l.action_id
     WHERE a.milestone_id = ? AND l.deleted_at IS NULL AND l.status IN ('done', 'tiny')
       AND l.local_date >= ? AND l.local_date < ?`,
    [milestone.id, milestone.month, addMonths(milestone.month, 1)],
  );
  return row?.n ?? 0;
}

// ---- Daily actions ---------------------------------------------------------

export interface ActionRow {
  id: string;
  milestone_id: string | null;
  title: string;
  tiny_version: string | null;
  duration_min: number | null;
  time_of_day: string | null;
  repeat_rule: string | null;
}

export const ACTION_COLUMNS = 'id, milestone_id, title, tiny_version, duration_min, time_of_day, repeat_rule';

export function toAction(row: ActionRow): Action {
  return {
    id: row.id,
    milestoneId: row.milestone_id,
    title: row.title,
    tinyVersion: row.tiny_version,
    durationMin: row.duration_min,
    timeOfDay: (TIMES_OF_DAY as readonly string[]).includes(row.time_of_day ?? '') ? (row.time_of_day as TimeOfDay) : null,
    repeatRule: parseRepeatRule(row.repeat_rule),
  };
}

export async function listActions(db: Db): Promise<Action[]> {
  const rows = await db.getAllAsync<ActionRow>(
    `SELECT ${ACTION_COLUMNS} FROM actions WHERE deleted_at IS NULL AND active = 1 ORDER BY created_at`,
    [],
  );
  return rows.map(toAction);
}

export async function getAction(db: Db, id: string): Promise<Action | null> {
  const row = await db.getFirstAsync<ActionRow>(
    `SELECT ${ACTION_COLUMNS} FROM actions WHERE deleted_at IS NULL AND id = ?`,
    [id],
  );
  return row ? toAction(row) : null;
}

export interface ActionInput {
  milestoneId?: string | null;
  title: string;
  tinyVersion?: string | null;
  durationMin?: number | null;
  timeOfDay?: TimeOfDay | null;
  repeatRule: RepeatRule;
}

export async function createAction(db: Db, input: ActionInput): Promise<string> {
  const id = newId();
  const now = nowIso();
  await db.runAsync(
    `INSERT INTO actions (id, created_at, updated_at, milestone_id, title, tiny_version, duration_min, time_of_day, repeat_rule, active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    [
      id,
      now,
      now,
      input.milestoneId ?? null,
      input.title.trim(),
      text(input.tinyVersion),
      input.durationMin ?? null,
      input.timeOfDay ?? null,
      serializeRepeatRule(input.repeatRule),
    ],
  );
  return id;
}

export async function updateAction(db: Db, id: string, input: ActionInput): Promise<void> {
  await db.runAsync(
    `UPDATE actions SET milestone_id = ?, title = ?, tiny_version = ?, duration_min = ?, time_of_day = ?, repeat_rule = ?, updated_at = ?
     WHERE id = ?`,
    [
      input.milestoneId ?? null,
      input.title.trim(),
      text(input.tinyVersion),
      input.durationMin ?? null,
      input.timeOfDay ?? null,
      serializeRepeatRule(input.repeatRule),
      nowIso(),
      id,
    ],
  );
}

/** Stops the action from appearing again. What was already logged stays. */
export async function removeAction(db: Db, id: string): Promise<void> {
  const now = nowIso();
  await db.runAsync('UPDATE actions SET active = 0, deleted_at = ?, updated_at = ? WHERE id = ?', [now, now, id]);
}

// ---- The whole plan for one year --------------------------------------------

export interface PlanMilestone extends Milestone {
  done: number;
  actions: Action[];
}

export interface PlanGoal extends YearGoal {
  milestones: PlanMilestone[];
}

export interface Plan {
  vision: Vision | null;
  goals: PlanGoal[];
  /** Actions that belong to no milestone. */
  standalone: Action[];
}

export async function getPlan(db: Db, year: number): Promise<Plan> {
  const actions = await listActions(db);
  const goals: PlanGoal[] = [];
  for (const goal of await listGoals(db, year)) {
    const milestones: PlanMilestone[] = [];
    for (const milestone of await listMilestones(db, goal.id)) {
      milestones.push({
        ...milestone,
        done: await milestoneProgress(db, milestone),
        actions: actions.filter((action) => action.milestoneId === milestone.id),
      });
    }
    goals.push({ ...goal, milestones });
  }
  return { vision: await getVision(db), goals, standalone: actions.filter((action) => action.milestoneId === null) };
}
