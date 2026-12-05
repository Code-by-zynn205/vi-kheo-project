import { StyleSheet, Text, View } from 'react-native';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { formatMoney } from '@/utils/formatMoney';
import { MemberAvatar } from './MemberAvatar';

interface BalanceRowProps {
  displayName: string;
  isMe: boolean;
  /** BR-82: > 0 được nhận (xanh), < 0 cần trả (đỏ), 0 trung tính. */
  balance: number;
}

/** Hàng số dư một thành viên trong nhóm (cao >= 48px). */
export function BalanceRow({ displayName, isMe, balance }: BalanceRowProps) {
  const styles = useThemedStyles(createStyles);
  const text = balance > 0 ? formatMoney(balance, 'plus') : balance < 0 ? formatMoney(balance) : '0đ';
  const name = isMe ? `${displayName} (Bạn)` : displayName;
  return (
    <View style={styles.row} accessible accessibilityLabel={`${name}: ${text}`}>
      <MemberAvatar displayName={displayName} isMe={isMe} size={36} />
      <Text style={styles.name} numberOfLines={1}>
        {name}
      </Text>
      <Text style={[styles.amount, balance > 0 ? styles.plus : balance < 0 ? styles.minus : styles.zero]}>{text}</Text>
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  row: {
    minHeight: spacing.touch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  name: { ...typography.body, flex: 1, color: colors.textPrimary },
  amount: { ...typography.sectionTitle },
  plus: { color: colors.successText },
  minus: { color: colors.dangerText },
  zero: { color: colors.textSecondary },
});
