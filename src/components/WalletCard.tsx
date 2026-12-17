import { Pressable, StyleSheet, Text, View } from 'react-native';
import { type ThemeColors } from '@/theme/colors';
import { useThemeSurfaces, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { Wallet } from '@/types';
import { formatMoney } from '@/utils/formatMoney';
import { WalletIcon } from './WalletIcon';
import { WALLET_TYPE_LABELS } from './WalletTypeChip';

export const NEGATIVE_BALANCE_TEXT = 'Số dư đang âm';

interface WalletCardProps {
  wallet: Wallet;
  balance: number;
  isDefault?: boolean;
  onPress: () => void;
}

/** Thẻ ví (design-system 4.3): icon, tên, loại, nhãn "Mặc định" / "Ngoài ngân sách", số dư (âm thì cảnh báo). */
export function WalletCard({ wallet, balance, isDefault = false, onPress }: WalletCardProps) {
  const styles = useThemedStyles(createStyles);
  const surfaces = useThemeSurfaces();
  const negative = balance < 0;
  const badges = [...(isDefault ? ['Mặc định'] : []), ...(wallet.includeInBudget ? [] : ['Ngoài ngân sách'])];
  const label = [
    wallet.name,
    WALLET_TYPE_LABELS[wallet.type],
    ...badges,
    formatMoney(balance),
    ...(negative ? [NEGATIVE_BALANCE_TEXT] : []),
  ].join(', ');

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.card, { borderColor: surfaces.cardBorder }, pressed && styles.pressed]}
    >
      <View style={styles.row}>
        <WalletIcon type={wallet.type} />
        <View style={styles.texts}>
          <Text style={styles.name}>{wallet.name}</Text>
          <Text style={styles.type}>{WALLET_TYPE_LABELS[wallet.type]}</Text>
        </View>
      </View>
      {badges.length > 0 ? (
        <View style={styles.badges}>
          {badges.map((badge) => (
            <View key={badge} style={styles.badge}>
              <Text style={styles.badgeText}>{badge}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {/* Số dư nằm dòng riêng để số lớn không bị cắt ở màn 360px. */}
      <Text style={[styles.balance, negative && styles.negative]} numberOfLines={1} adjustsFontSizeToFit>
        {formatMoney(balance)}
      </Text>
      {negative ? <Text style={styles.warning}>{NEGATIVE_BALANCE_TEXT}</Text> : null}
    </Pressable>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  card: {
    minHeight: spacing.touch,
    gap: spacing.sm,
    padding: spacing.card,
    borderRadius: radius.card,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    ...elevation.sm,
  },
  pressed: { opacity: 0.94, transform: [{ scale: 0.985 }] },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  texts: { flex: 1 },
  name: { ...typography.sectionTitle, color: colors.textPrimary },
  type: { ...typography.caption, color: colors.textSecondary },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryLight,
  },
  badgeText: { ...typography.captionStrong, color: colors.textPrimary },
  balance: { ...typography.screenTitle, color: colors.textPrimary, textAlign: 'right' },
  negative: { color: colors.dangerText },
  warning: { ...typography.caption, color: colors.dangerText, textAlign: 'right' },
});
