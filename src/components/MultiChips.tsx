import { Pressable, StyleSheet, Text, View } from 'react-native';

import { minTouch, radius, spacing, textVariants, useTheme } from '@/theme';

interface Option<T extends string> {
  value: T;
  label: string;
}

interface Props<T extends string> {
  /** Read by screen readers as the name of the group. */
  label: string;
  options: readonly Option<T>[];
  values: readonly T[];
  onChange: (values: T[]) => void;
}

/** A choose-any group. Each chip is a checkbox for assistive technology. */
export function MultiChips<T extends string>({ label, options, values, onChange }: Props<T>) {
  const { colors } = useTheme();
  return (
    <View accessibilityLabel={label} style={styles.row}>
      {options.map((option) => {
        const checked = values.includes(option.value);
        return (
          <Pressable
            key={option.value}
            accessibilityRole="checkbox"
            accessibilityState={{ checked }}
            onPress={() => onChange(checked ? values.filter((value) => value !== option.value) : [...values, option.value])}
            style={[
              styles.chip,
              { backgroundColor: checked ? colors.primary : colors.surface, borderColor: checked ? colors.primary : colors.textMuted },
            ]}
          >
            <Text style={[textVariants.label, styles.text, { color: checked ? colors.onPrimary : colors.text }]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: minTouch,
    minWidth: minTouch,
    maxWidth: '100%',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { textAlign: 'center', flexShrink: 1 },
});
