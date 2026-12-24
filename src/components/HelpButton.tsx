import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text } from 'react-native';

import { minTouch, radius, spacing, textVariants, useTheme } from '@/theme';

/** Always-visible way into Help. One tap opens Help; a second tap places a call. */
export function HelpButton() {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('help.buttonA11y')}
      onPress={() => router.push('/help')}
      testID="help-button"
      style={({ pressed }) => [styles.button, { backgroundColor: colors.sunrise, opacity: pressed ? 0.8 : 1 }]}
    >
      <Text style={[textVariants.label, { color: colors.onSunrise }]}>{t('help.button')}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: minTouch,
    minWidth: minTouch + spacing.lg,
    paddingHorizontal: spacing.md,
    marginHorizontal: spacing.sm,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
