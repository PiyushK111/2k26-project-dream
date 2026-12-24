import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TextInput, View, type KeyboardTypeOptions } from 'react-native';

import { minTouch, radius, spacing, textVariants, useTheme } from '@/theme';

import { AppText } from './AppText';

interface TextFieldProps {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  onBlur?: () => void;
  error?: string | null;
  hint?: string;
  multiline?: boolean;
  keyboardType?: KeyboardTypeOptions;
  maxLength?: number;
  testID?: string;
}

export function TextField({ label, value, onChangeText, onBlur, error, hint, multiline, keyboardType, maxLength, testID }: TextFieldProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.wrap}>
      <AppText variant="label">{label}</AppText>
      {hint ? (
        <AppText variant="caption" tone="muted">
          {hint}
        </AppText>
      ) : null}
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={hint}
        value={value}
        onChangeText={onChangeText}
        onBlur={onBlur}
        multiline={multiline}
        keyboardType={keyboardType}
        maxLength={maxLength}
        testID={testID}
        placeholderTextColor={colors.textMuted}
        style={[
          textVariants.body,
          styles.input,
          multiline ? styles.multiline : null,
          { color: colors.text, backgroundColor: colors.surface, borderColor: error ? colors.sunriseText : colors.textMuted },
        ]}
      />
      {error ? (
        <AppText variant="caption" accessibilityLiveRegion="polite" style={{ color: colors.sunriseText }}>
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

const ERROR_CODES = ['required', 'tooLong', 'invalidPhone', 'invalidNumber'] as const;
type ErrorCode = (typeof ERROR_CODES)[number];

function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === 'string' && (ERROR_CODES as readonly string[]).includes(value);
}

type FormTextFieldProps<T extends FieldValues> = Omit<TextFieldProps, 'value' | 'onChangeText' | 'onBlur' | 'error'> & {
  control: Control<T>;
  name: Path<T>;
};

/** A TextField bound to a React Hook Form field. Validation messages are error codes, translated here. */
export function FormTextField<T extends FieldValues>({ control, name, ...rest }: FormTextFieldProps<T>) {
  const { t } = useTranslation();
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const code = fieldState.error?.message;
        return (
          <TextField
            {...rest}
            value={typeof field.value === 'string' ? field.value : ''}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error ? t(`form.${isErrorCode(code) ? code : 'required'}`) : null}
          />
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  input: {
    minHeight: minTouch,
    borderWidth: 1.5,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  multiline: { minHeight: 96, textAlignVertical: 'top' },
});
