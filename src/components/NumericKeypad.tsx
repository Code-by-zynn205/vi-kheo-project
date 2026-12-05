import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { AmountKey } from '@/logic/amountInput';
import { type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemedStyles } from '@/theme/ThemeContext';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { Icon } from './Icon';

interface NumericKeypadProps {
  onKey: (key: AmountKey) => void;
  /** Nhấn giữ phím xoá lùi: xoá hết về 0 (AddExpenseScreen.md mục 3). */
  onClear?: () => void;
  disabled?: boolean;
}

const ROWS: readonly (readonly AmountKey[])[] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['000', '0', 'back'],
];

const KEY_HEIGHT = 52;

export function NumericKeypad({ onKey, onClear, disabled = false }: NumericKeypadProps) {
  const colors = useThemeColors();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.keypad}>
      {ROWS.map((row) => (
        <View key={row.join('')} style={styles.row}>
          {row.map((key) => (
            <Pressable
              key={key}
              disabled={disabled}
              onPress={() => onKey(key)}
              onLongPress={key === 'back' ? onClear : undefined}
              delayLongPress={500}
              accessibilityRole="button"
              accessibilityLabel={key === 'back' ? 'Xoá lùi' : key === '000' ? 'Ba số không' : key}
              accessibilityState={{ disabled }}
              style={({ pressed }) => [styles.key, pressed && styles.keyPressed]}
            >
              {key === 'back' ? (
                <Icon name="backspace" color={colors.textPrimary} />
              ) : (
                <Text style={styles.keyLabel}>{key}</Text>
              )}
            </Pressable>
          ))}
        </View>
      ))}
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  keypad: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  key: {
    flex: 1,
    minHeight: KEY_HEIGHT,
    borderRadius: radius.control,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyPressed: { backgroundColor: colors.primaryLight },
  keyLabel: { ...typography.screenTitle, color: colors.textPrimary },
});
