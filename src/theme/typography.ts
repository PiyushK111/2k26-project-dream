import type { TextStyle } from 'react-native';

/**
 * Mukta covers Latin and Devanagari in one family. On Android a custom font
 * must be selected by family name, not fontWeight, so each weight has a name.
 */
export const fonts = {
  regular: 'Mukta_400Regular',
  semibold: 'Mukta_600SemiBold',
  bold: 'Mukta_700Bold',
} as const;

export type TextVariant = 'title' | 'heading' | 'body' | 'bodyStrong' | 'label' | 'caption';

/** Line heights are generous so Devanagari marks above and below are not clipped. */
export const textVariants: Record<TextVariant, TextStyle> = {
  title: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 44 },
  heading: { fontFamily: fonts.semibold, fontSize: 22, lineHeight: 34 },
  body: { fontFamily: fonts.regular, fontSize: 18, lineHeight: 28 },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 18, lineHeight: 28 },
  label: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 26 },
  caption: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
};
