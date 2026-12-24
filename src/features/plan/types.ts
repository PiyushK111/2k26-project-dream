import type { LocalDate } from '@/lib/dates';

import type { RepeatRule } from './repeat';

export const LIFE_AREAS = ['health', 'mind', 'relationships', 'work', 'money', 'faith', 'creativity'] as const;
export type LifeArea = (typeof LIFE_AREAS)[number];

export function isLifeArea(value: unknown): value is LifeArea {
  return typeof value === 'string' && (LIFE_AREAS as readonly string[]).includes(value);
}

/** The faith and culture area is offered only to people who chose a practice. */
export function lifeAreasFor(faithPractice: string | null): LifeArea[] {
  const optedIn = faithPractice !== null && faithPractice !== 'none';
  return LIFE_AREAS.filter((area) => area !== 'faith' || optedIn);
}

/** None of these means failure: a goal can rest, change, or be set aside. */
export const GOAL_STATUSES = ['active', 'paused', 'completed', 'released'] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];

export const TIMES_OF_DAY = ['morning', 'afternoon', 'evening'] as const;
export type TimeOfDay = (typeof TIMES_OF_DAY)[number];

export const MAX_GOALS_PER_YEAR = 3;
export const MAX_MILESTONES_PER_MONTH = 3;

export interface Vision {
  id: string;
  statement: string;
  lifeAreas: LifeArea[];
}

export interface YearGoal {
  id: string;
  year: number;
  title: string;
  why: string | null;
  successCriteria: string | null;
  lifeArea: LifeArea | null;
  status: GoalStatus;
}

export interface Milestone {
  id: string;
  yearGoalId: string;
  /** First day of the month. */
  month: LocalDate;
  title: string;
  targetValue: number | null;
  unit: string | null;
}

export interface Action {
  id: string;
  milestoneId: string | null;
  title: string;
  tinyVersion: string | null;
  durationMin: number | null;
  timeOfDay: TimeOfDay | null;
  repeatRule: RepeatRule | null;
}

export class PlanLimitError extends Error {
  constructor(public readonly limit: 'goals' | 'milestones') {
    super(`Plan limit reached: ${limit}`);
    this.name = 'PlanLimitError';
  }
}
