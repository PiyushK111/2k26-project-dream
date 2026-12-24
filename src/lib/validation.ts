import { z } from 'zod';

/** Form rules. The messages are error codes that FormTextField translates. */
export const requiredText = (max: number) => z.string().trim().min(1, 'required').max(max, 'tooLong');
export const optionalText = (max: number) => z.string().max(max, 'tooLong');
export const optionalWholeNumber = z.string().regex(/^\d{0,5}$/, 'invalidNumber');
