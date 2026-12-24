import { z } from 'zod';

import addiction from '@content/lessons/addiction.json';
import anxiety from '@content/lessons/anxiety.json';
import attention from '@content/lessons/attention.json';
import building from '@content/lessons/building.json';
import loneliness from '@content/lessons/loneliness.json';
import lowMood from '@content/lessons/lowMood.json';

import type { Reason } from '@/features/profile/repo';
import { SHOW_DRAFTS, isVisible } from '@/lib/content';

export const PATHS = ['attention', 'loneliness', 'lowMood', 'anxiety', 'addiction', 'building'] as const;
export type PathId = (typeof PATHS)[number];

const paragraphs = z.array(z.string().min(1)).min(1);
const lessonText = z.object({
  title: z.string().min(1),
  what: paragraphs,
  why: paragraphs,
  try: paragraphs,
  action: z.object({ title: z.string().min(1).max(80), tiny: z.string().min(1).max(80) }),
});

const lessonSchema = z
  .object({
    id: z.string().regex(/^[a-zA-Z]+-\d+$/),
    path: z.enum(PATHS),
    order: z.number().int().positive(),
    minutes: z.number().int().min(1).max(4),
    version: z.number().int().positive(),
    review_status: z.enum(['draft', 'approved']),
    /** Name and qualification of the reviewer; required once approved. */
    reviewed_by: z.string().min(1).nullable(),
    sources: z.array(z.object({ title: z.string().min(1), url: z.string().url().startsWith('https://') })).min(1),
    text: z.object({ en: lessonText, hi: lessonText }),
  })
  .refine((lesson) => lesson.review_status !== 'approved' || lesson.reviewed_by !== null, 'approved lessons need a reviewer');

export type Lesson = z.infer<typeof lessonSchema>;

export function parseLessons(input: unknown): Lesson[] {
  return z.array(lessonSchema).parse(input);
}

export const allLessons: readonly Lesson[] = parseLessons([...attention, ...loneliness, ...lowMood, ...anxiety, ...addiction, ...building]).sort(
  (a, b) => PATHS.indexOf(a.path) - PATHS.indexOf(b.path) || a.order - b.order,
);

export function visibleLessons(showDrafts: boolean = SHOW_DRAFTS): Lesson[] {
  return allLessons.filter((lesson) => isVisible(lesson, showDrafts));
}

export function findLesson(id: string): Lesson | null {
  return visibleLessons().find((lesson) => lesson.id === id) ?? null;
}

const PATH_FOR_REASON: Record<Reason, PathId> = {
  loneliness: 'loneliness',
  lowMood: 'lowMood',
  anxiety: 'anxiety',
  phone: 'attention',
  addiction: 'addiction',
  stuck: 'building',
  building: 'building',
};

/** Paths that match what brought the person here come first; the rest keep their order. */
export function orderedPaths(reasons: readonly Reason[], lessons: readonly Lesson[] = visibleLessons()): { id: PathId; suggested: boolean }[] {
  const wanted = new Set(reasons.map((reason) => PATH_FOR_REASON[reason]));
  const available = PATHS.filter((path) => lessons.some((lesson) => lesson.path === path));
  return [
    ...available.filter((path) => wanted.has(path)).map((id) => ({ id, suggested: true })),
    ...available.filter((path) => !wanted.has(path)).map((id) => ({ id, suggested: false })),
  ];
}

/** The next unread lesson from a path the person's own reasons point to, if any. */
export function suggestLesson(reasons: readonly Reason[], readIds: ReadonlySet<string>, lessons: readonly Lesson[] = visibleLessons()): Lesson | null {
  for (const path of orderedPaths(reasons, lessons)) {
    if (!path.suggested) break;
    const next = lessons.find((lesson) => lesson.path === path.id && !readIds.has(lesson.id));
    if (next) return next;
  }
  return null;
}
