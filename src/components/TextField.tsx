import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';

export interface TextFieldProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  /** Dòng gợi ý dưới ô; bị thay bằng `error` khi có lỗi. */
  helperText?: string;
  error?: string;
  editable?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  autoCorrect?: boolean;
  testID?: string;
}

/** Ô nhập một dòng (design-system 4.3): nhãn trên, ô cao >= 48px, dòng phụ dưới (lỗi ưu tiên hơn gợi ý). */
export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  helperText,
  error,
  editable = true,
  autoCapitalize,
  autoCorrect,
  testID,
}: TextFieldProps) {
  const colors = useThemeColors();
  const styles = useThemedStyles(createStyles);
  const [focused, setFocused] = useState(false);
  const caption = error ?? helperText;
  const borderColor = error ? colors.danger : focused ? colors.primary : colors.border;

  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textSecondary}
        editable={editable}
        autoCapitalize={autoCapitalize}
        autoCorrect={autoCorrect}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        accessibilityLabel={label}
        testID={testID}
        style={[styles.input, { borderColor }, !editable && styles.inputDisabled]}
      />
      {caption ? (
        <Text
          style={[styles.caption, { color: error ? colors.dangerText : colors.textSecondary }]}
          accessibilityRole={error ? 'alert' : undefined}
        >
          {caption}
        </Text>
      ) : null}
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  wrapper: { gap: spacing.xs },
  label: { ...typography.body, color: colors.textPrimary },
  input: {
    ...typography.body,
    minHeight: spacing.touch,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.button,
    backgroundColor: colors.bgCard,
    color: colors.textPrimary,
    ...elevation.sm,
  },
  inputDisabled: { opacity: 0.6 },
  caption: { ...typography.caption },
});
