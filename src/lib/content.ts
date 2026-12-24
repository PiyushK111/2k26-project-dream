/**
 * Reviewed-content gate. A production build shows only content a qualified
 * person has approved. Drafts are visible in development, and in internal test
 * builds that set EXPO_PUBLIC_SHOW_DRAFTS=1, always with a "Draft" label.
 */
export const SHOW_DRAFTS: boolean = __DEV__ || process.env.EXPO_PUBLIC_SHOW_DRAFTS === '1';

export type ReviewStatus = 'draft' | 'approved';

export function isVisible(item: { review_status: ReviewStatus }, showDrafts: boolean = SHOW_DRAFTS): boolean {
  return item.review_status === 'approved' || showDrafts;
}
