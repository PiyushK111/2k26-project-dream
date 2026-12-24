import { getSetting, removeSetting, setSetting } from '@/db/settingsRepo';
import { nowIso, type Db } from '@/db/types';
import { addDays, daysBetween, type LocalDate } from '@/lib/dates';
import { newId } from '@/lib/id';
import { ACTION_COLUMNS, toAction, type ActionRow } from '@/features/plan/repo';
import { isDueOn } from '@/features/plan/repeat';
import type { Action } from '@/features/plan/types';

export type LogStatus = 'done' | 'tiny' | 'moved' | 'let_go';

/** Where an action sits in the plan: "this step → milestone in month → goal in year". */
export interface Chain {
  milestoneTitle: string;
  milestoneMonth: LocalDate;
  goalTitle: string;
  goalYear: number;
}

export interface TodayItem {
  action: Action;
  /** What the user decided about this action today, if anything. */
  status: LogStatus | null;
  chain: Chain | null;
}

interface JoinedRow extends ActionRow {
  milestone_title: string | null;
  milestone_month: string | null;
  goal_title: string | null;
  goal_year: number | null;
}

/**
 * The actions for one day: those whose repeat rule falls on it, plus those the
 * user moved to it. Nothing unfinished is ever carried over automatically.
 */
export async function getTodayItems(db: Db, date: LocalDate): Promise<TodayItem[]> {
  const rows = await db.getAllAsync<JoinedRow>(
    `SELECT ${ACTION_COLUMNS.split(', ').map((column) => `a.${column}`).join(', ')},
            m.title AS milestone_title, m.month AS milestone_month, g.title AS goal_title, g.year AS goal_year
     FROM actions a
     LEFT JOIN month_milestones m ON m.id = a.milestone_id AND m.deleted_at IS NULL
     LEFT JOIN year_goals g ON g.id = m.year_goal_id AND g.deleted_at IS NULL
     WHERE a.deleted_at IS NULL AND a.active = 1
     ORDER BY CASE a.time_of_day WHEN 'morning' THEN 1 WHEN 'afternoon' THEN 2 WHEN 'evening' THEN 3 ELSE 4 END, a.created_at`,
    [],
  );
  const logs = await db.getAllAsync<{ action_id: string; status: LogStatus }>(
    'SELECT action_id, status FROM action_logs WHERE deleted_at IS NULL AND local_date = ?',
    [date],
  );
  const movedIn = await db.getAllAsync<{ action_id: string }>(
    "SELECT action_id FROM action_logs WHERE deleted_at IS NULL AND status = 'moved' AND moved_to = ?",
    [date],
  );
  const statusOf = new Map(logs.map((log) => [log.action_id, log.status]));
  const moved = new Set(movedIn.map((log) => log.action_id));

  const items: TodayItem[] = [];
  for (const row of rows) {
    const action = toAction(row);
    if (!isDueOn(action.repeatRule, date) && !moved.has(action.id) && !statusOf.has(action.id)) continue;
    const chain =
      row.milestone_title !== null && row.milestone_month !== null && row.goal_title !== null && row.goal_year !== null
        ? {
            milestoneTitle: row.milestone_title,
            milestoneMonth: row.milestone_month,
            goalTitle: row.goal_title,
            goalYear: row.goal_year,
          }
        : null;
    items.push({ action, status: statusOf.get(action.id) ?? null, chain });
  }
  return items;
}

/** Records the decision for one action on one day. A later decision replaces the earlier one. */
export async function setActionLog(db: Db, actionId: string, date: LocalDate, status: LogStatus): Promise<void> {
  const now = nowIso();
  await db.runAsync(
    `INSERT INTO action_logs (id, created_at, updated_at, action_id, local_date, status, moved_to)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (action_id, local_date) DO UPDATE SET
       status = excluded.status, moved_to = excluded.moved_to, updated_at = excluded.updated_at, deleted_at = NULL`,
    [newId(), now, now, actionId, date, status, status === 'moved' ? addDays(date, 1) : null],
  );
}

/** Undo: the action goes back to being open for that day. */
export async function clearActionLog(db: Db, actionId: string, date: LocalDate): Promise<void> {
  const now = nowIso();
  await db.runAsync(
    'UPDATE action_logs SET deleted_at = ?, updated_at = ? WHERE action_id = ? AND local_date = ? AND deleted_at IS NULL',
    [now, now, actionId, date],
  );
}

/** Hard-day mode belongs to one date, so it switches itself off the next morning. */
export async function getHardDay(db: Db, date: LocalDate): Promise<boolean> {
  return (await getSetting(db, 'hard_day_date')) === date;
}

export async function setHardDay(db: Db, date: LocalDate, on: boolean): Promise<void> {
  if (on) await setSetting(db, 'hard_day_date', date);
  else await removeSetting(db, 'hard_day_date');
}

/**
 * Notes that the app was opened today and returns how many days have passed
 * since the last time (0 on the first ever open). It only reads and writes one
 * setting; no history is touched.
 */
export async function recordOpen(db: Db, date: LocalDate): Promise<number> {
  const last = await getSetting(db, 'last_open_date');
  await setSetting(db, 'last_open_date', date);
  if (!last) return 0;
  try {
    return Math.max(0, daysBetween(last, date));
  } catch {
    return 0;
  }
}
