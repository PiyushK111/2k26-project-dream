import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { minTouch, radius, spacing, textVariants, useTheme } from '@/theme';

interface Props {
  label: string;
  onPress: () => void;
  /** 'quiet' is a text-only button for the less important choice on a screen. */
  variant?: 'primary' | 'secondary' | 'sunrise' | 'quiet';
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Button({ label, onPress, variant = 'primary', disabled = false, accessibilityLabel, accessibilityHint, style, testID }: Props) {
  const { colors } = useTheme();
  const look = {
    primary: { backgroundColor: colors.primary, borderColor: colors.primary, color: colors.onPrimary },
    secondary: { backgroundColor: 'transparent', borderColor: colors.primary, color: colors.primary },
    sunrise: { backgroundColor: colors.sunrise, borderColor: colors.sunrise, color: colors.onSunrise },
    quiet: { backgroundColor: 'transparent', borderColor: 'transparent', color: colors.primary },
  }[variant];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: look.backgroundColor, borderColor: look.borderColor, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 },
        style,
      ]}
    >
      <Text style={[textVariants.label, styles.label, { color: look.color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: minTouch,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.md,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { textAlign: 'center' },
});
