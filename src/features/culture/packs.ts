import { z } from 'zod';

import festivals from '@content/culture/festivals.json';
import indiaEveryday from '@content/culture/india-everyday.json';
import worldNeighbours from '@content/culture/world-neighbours.json';

import { SHOW_DRAFTS, isVisible } from '@/lib/content';
import { shuffle } from '@/lib/shuffle';

export const ITEM_KINDS = ['story', 'proverb', 'festival', 'music', 'food', 'craft', 'word'] as const;

const both = z.object({ en: z.string().min(1), hi: z.string().min(1) });
const paragraphs = z.object({ en: z.array(z.string().min(1)).min(1), hi: z.array(z.string().min(1)).min(1) });

const packSchema = z
  .object({
    id: z.string().regex(/^[a-z-]+$/),
    order: z.number().int().positive(),
    version: z.number().int().positive(),
    review_status: z.enum(['draft', 'approved']),
    /** Someone from the traditions described; required once approved. */
    reviewed_by: z.string().min(1).nullable(),
    /** True if any item is about a religion. Said plainly before the person chooses the pack. */
    contains_faith: z.boolean(),
    title: both,
    about: both,
    items: z
      .array(
        z.object({
          id: z.string().min(1),
          kind: z.enum(ITEM_KINDS),
          title: both,
          body: paragraphs,
          source: z.object({ title: z.string().min(1), url: z.string().url().startsWith('https://') }).nullable(),
        }),
      )
      .min(1),
    activities: z.array(z.object({ id: z.string().min(1), title: z.object({ en: z.string().max(80), hi: z.string().max(80) }) })),
    quiz: z.array(
      z.object({
        id: z.string().min(1),
        /** The item that holds the answer. */
        item: z.string().min(1),
        question: both,
        options: z.array(both).min(3).max(4),
        answer: z.number().int().min(0),
        why: both,
      }),
    ),
  })
  .refine((pack) => pack.review_status !== 'approved' || pack.reviewed_by !== null, 'approved packs need a reviewer')
  .refine((pack) => pack.contains_faith || pack.items.every((item) => item.kind !== 'festival'), 'a pack with festivals must say that it contains faith')
  .refine(
    (pack) => pack.quiz.every((q) => q.answer < q.options.length && pack.items.some((item) => item.id === q.item)),
    'every question needs a right answer and an item in the pack',
  );

export type CulturePack = z.infer<typeof packSchema>;
export type QuizQuestion = CulturePack['quiz'][number];

export function parsePacks(input: unknown): CulturePack[] {
  return z.array(packSchema).parse(input);
}

export const allPacks: readonly CulturePack[] = parsePacks([indiaEveryday, worldNeighbours, festivals]).sort((a, b) => a.order - b.order);

export function visiblePacks(showDrafts: boolean = SHOW_DRAFTS): CulturePack[] {
  return allPacks.filter((pack) => isVisible(pack, showDrafts));
}

/** Only what the person has chosen, and only if it may be shown. */
export function chosenPacks(ids: readonly string[], packs: readonly CulturePack[] = visiblePacks()): CulturePack[] {
  return packs.filter((pack) => ids.includes(pack.id));
}

export const QUIZ_LENGTH = 5;

export interface Round extends Omit<QuizQuestion, 'options' | 'answer'> {
  options: { text: QuizQuestion['options'][number]; right: boolean }[];
}

export function makeQuiz(packs: readonly CulturePack[], random: () => number = Math.random): Round[] {
  return shuffle(packs.flatMap((pack) => pack.quiz), random)
    .slice(0, QUIZ_LENGTH)
    .map(({ options, answer, ...rest }) => ({
      ...rest,
      options: shuffle(options.map((text, index) => ({ text, right: index === answer })), random),
    }));
}
