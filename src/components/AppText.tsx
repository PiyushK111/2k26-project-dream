import { Text, type TextProps } from 'react-native';

import { textVariants, useTheme, type TextVariant } from '@/theme';

interface Props extends TextProps {
  variant?: TextVariant;
  tone?: 'default' | 'muted';
}

export function AppText({ variant = 'body', tone = 'default', style, ...rest }: Props) {
  const { colors } = useTheme();
  const isHeading = variant === 'title' || variant === 'heading';
  return (
    <Text
      accessibilityRole={isHeading ? 'header' : undefined}
      {...rest}
      style={[textVariants[variant], { color: tone === 'muted' ? colors.textMuted : colors.text }, style]}
    />
  );
}
