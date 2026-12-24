import { nowIso, parseList, type Db } from '@/db/types';
import { daysBetween, today, type LocalDate } from '@/lib/dates';
import { newId } from '@/lib/id';

export const RECOVERY_TYPES = [
  'socialMedia', 'phone', 'gaming', 'gambling', 'pornography', 'smoking', 'alcohol', 'medicines', 'drugs', 'other',
] as const;
export type RecoveryType = (typeof RECOVERY_TYPES)[number];
export type RecoveryMode = 'quit' | 'reduce';

/** Stopping these suddenly can be dangerous, so the doctor warning is always shown. */
export function needsDoctorWarning(type: RecoveryType): boolean {
  return type === 'alcohol' || type === 'medicines' || type === 'drugs';
}

export function tracksTime(type: RecoveryType): boolean {
  return type === 'socialMedia' || type === 'phone' || type === 'gaming';
}

export interface RecoveryGoal {
  id: string;
  type: RecoveryType;
  /** The person's own word for it, used for "other". */
  name: string | null;
  mode: RecoveryMode;
  reasons: string[];
  triggers: string[];
  replacements: string[];
  startDate: LocalDate;
  dailyMinutes: number | null;
  dailyCost: number | null;
}

interface Row {
  id: string; type: string; name: string | null; mode: RecoveryMode; reasons: string; triggers: string;
  replacements: string; start_date: string; daily_minutes: number | null; daily_cost: number | null;
}

const COLUMNS = 'id, type, name, mode, reasons, triggers, replacements, start_date, daily_minutes, daily_cost';

const toGoal = (row: Row): RecoveryGoal => ({
  id: row.id,
  type: RECOVERY_TYPES.find((type) => type === row.type) ?? 'other',
  name: row.name,
  mode: row.mode,
  reasons: parseList(row.reasons),
  triggers: parseList(row.triggers),
  replacements: parseList(row.replacements),
  startDate: row.start_date,
  dailyMinutes: row.daily_minutes,
  dailyCost: row.daily_cost,
});

export async function listRecoveryGoals(db: Db): Promise<RecoveryGoal[]> {
  const rows = await db.getAllAsync<Row>(
    `SELECT ${COLUMNS} FROM recovery_goals WHERE deleted_at IS NULL AND active = 1 ORDER BY created_at`,
    [],
  );
  return rows.map(toGoal);
}

export async function getRecoveryGoal(db: Db, id: string): Promise<RecoveryGoal | null> {
  const row = await db.getFirstAsync<Row>(`SELECT ${COLUMNS} FROM recovery_goals WHERE deleted_at IS NULL AND id = ?`, [id]);
  return row ? toGoal(row) : null;
}

export type RecoveryInput = Omit<RecoveryGoal, 'id' | 'startDate'>;

export async function saveRecoveryGoal(db: Db, id: string | null, input: RecoveryInput): Promise<string> {
  const now = nowIso();
  const values = [
    input.type, input.name?.trim() || null, input.mode, JSON.stringify(input.reasons), JSON.stringify(input.triggers),
    JSON.stringify(input.replacements), input.dailyMinutes, input.dailyCost, now,
  ];
  if (id) {
    await db.runAsync(
      `UPDATE recovery_goals SET type = ?, name = ?, mode = ?, reasons = ?, triggers = ?, replacements = ?, daily_minutes = ?, daily_cost = ?, updated_at = ? WHERE id = ?`,
      [...values, id],
    );
    return id;
  }
  const created = newId();
  await db.runAsync(
    `INSERT INTO recovery_goals (type, name, mode, reasons, triggers, replacements, daily_minutes, daily_cost, updated_at, id, created_at, start_date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [...values, created, now, today()],
  );
  return created;
}

/** Sets a goal aside. Its history stays. */
export async function setAsideRecoveryGoal(db: Db, id: string): Promise<void> {
  await db.runAsync('UPDATE recovery_goals SET active = 0, updated_at = ? WHERE id = ?', [nowIso(), id]);
}

export type UrgeOutcome = 'rode_out' | 'lapsed';

export interface UrgeInput {
  goalId: string;
  outcome: UrgeOutcome;
  intensity: number | null;
  trigger: string | null;
  helpedBy: string | null;
  date?: LocalDate;
}

export async function logUrge(db: Db, input: UrgeInput): Promise<void> {
  const now = nowIso();
  await db.runAsync(
    `INSERT INTO urge_logs (id, created_at, updated_at, recovery_goal_id, local_date, intensity, trigger, helped_by, outcome)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [newId(), now, now, input.goalId, input.date ?? today(), input.intensity, input.trigger, input.helpedBy, input.outcome],
  );
}

export async function logUsage(db: Db, goalId: string, date: LocalDate, minutes: number): Promise<void> {
  const now = nowIso();
  await db.runAsync(
    `INSERT INTO usage_logs (id, created_at, updated_at, recovery_goal_id, local_date, minutes) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (recovery_goal_id, local_date) DO UPDATE SET minutes = excluded.minutes, updated_at = excluded.updated_at, deleted_at = NULL`,
    [newId(), now, now, goalId, date, minutes],
  );
}

export interface RecoveryStats {
  /** Days counted since the start, including today. */
  daysSinceStart: number;
  /** Days since the start without a logged slip. A slip takes away its own day and nothing else. */
  daysFree: number;
  urgesRiddenOut: number;
  minutesRegained: number | null;
  moneyKept: number | null;
  minutesToday: number | null;
}

export async function getRecoveryStats(db: Db, goal: RecoveryGoal, date: LocalDate): Promise<RecoveryStats> {
  const one = async (sql: string, params: (string | number)[]) => (await db.getFirstAsync<{ n: number | null }>(sql, params))?.n ?? null;
  const lapsedDays =
    (await one(
      "SELECT count(DISTINCT local_date) AS n FROM urge_logs WHERE deleted_at IS NULL AND recovery_goal_id = ? AND outcome = 'lapsed' AND local_date BETWEEN ? AND ?",
      [goal.id, goal.startDate, date],
    )) ?? 0;
  const ridden =
    (await one("SELECT count(*) AS n FROM urge_logs WHERE deleted_at IS NULL AND recovery_goal_id = ? AND outcome = 'rode_out'", [goal.id])) ?? 0;
  const minutesToday = await one('SELECT minutes AS n FROM usage_logs WHERE deleted_at IS NULL AND recovery_goal_id = ? AND local_date = ?', [goal.id, date]);

  const daysSinceStart = Math.max(1, daysBetween(goal.startDate, date) + 1);
  const daysFree = Math.max(0, daysSinceStart - lapsedDays);
  let minutesRegained: number | null = null;
  if (goal.dailyMinutes !== null) {
    minutesRegained =
      goal.mode === 'quit'
        ? daysFree * goal.dailyMinutes
        : // When cutting down, count only days with a logged time: no log, no claim.
          ((await one(
            'SELECT sum(max(0, ? - minutes)) AS n FROM usage_logs WHERE deleted_at IS NULL AND recovery_goal_id = ? AND local_date BETWEEN ? AND ?',
            [goal.dailyMinutes, goal.id, goal.startDate, date],
          )) ?? 0);
  }
  return {
    daysSinceStart,
    daysFree,
    urgesRiddenOut: ridden,
    minutesRegained,
    moneyKept: goal.mode === 'quit' && goal.dailyCost !== null ? Math.round(daysFree * goal.dailyCost * 100) / 100 : null,
    minutesToday,
  };
}
