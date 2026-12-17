import { StyleSheet, Text, TextInput, View } from 'react-native';
import { clampNote } from '@/logic/amountInput';
import { type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';

const NOTE_LIMIT = 100;
const COUNTER_FROM = 80;

interface NoteInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  onFocus?: () => void;
  onBlur?: () => void;
}

/** Ô ghi chú một dòng; bộ đếm "x/100" hiện từ 80 ký tự, đủ 100 ký tự dùng màu cảnh báo. */
export function NoteInput({
  value,
  onChange,
  placeholder = 'Ghi chú nhanh (không bắt buộc)…',
  onFocus,
  onBlur,
}: NoteInputProps) {
  const colors = useThemeColors();
  const styles = useThemedStyles(createStyles);
  const length = [...value].length;
  const full = length >= NOTE_LIMIT;

  return (
    <View style={styles.field}>
      <TextInput
        value={value}
        onChangeText={(text) => onChange(clampNote(text))}
        placeholder={placeholder}
        placeholderTextColor={colors.textSecondary}
        onFocus={onFocus}
        onBlur={onBlur}
        style={styles.input}
        returnKeyType="done"
        submitBehavior="blurAndSubmit"
        accessibilityLabel="Ghi chú"
      />
      {length >= COUNTER_FROM ? (
        <Text style={[styles.counter, full && styles.counterFull]} accessibilityLiveRegion="polite">
          {`${length}/${NOTE_LIMIT}`}
        </Text>
      ) : null}
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  field: {
    minHeight: spacing.touch,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgCard,
    gap: spacing.sm,
    ...elevation.sm,
  },
  input: {
    flex: 1,
    minHeight: spacing.touch,
    paddingVertical: spacing.sm,
    ...typography.body,
    color: colors.textPrimary,
  },
  counter: { ...typography.caption, color: colors.textSecondary },
  counterFull: { color: colors.warningText },
});
