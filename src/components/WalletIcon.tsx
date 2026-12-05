import { StyleSheet, View } from 'react-native';
import { type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemedStyles } from '@/theme/ThemeContext';
import { radius, spacing } from '@/theme/spacing';
import type { WalletType } from '@/types';
import { Icon, type IconName } from './Icon';

const ICON_BY_TYPE: Record<WalletType, IconName> = {
  CASH: 'wallet',
  BANK: 'nha_tro',
  EWALLET: 'bolt',
  SAVINGS: 'target',
  OTHER: 'khac',
};

/** Icon loại ví trong khung tròn; chỉ trang trí, tên loại ví luôn hiện bằng chữ bên cạnh. */
export function WalletIcon({ type }: { type: WalletType }) {
  const colors = useThemeColors();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.badge}>
      <Icon name={ICON_BY_TYPE[type] ?? 'wallet'} color={colors.primary} />
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  badge: {
    width: spacing.touch - spacing.sm,
    height: spacing.touch - spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
