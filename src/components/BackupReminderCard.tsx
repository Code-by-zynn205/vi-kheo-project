import { StyleSheet, Text, View } from 'react-native';
import { formatBackupReminderSubtitle, type BackupReminderState } from '@/logic/backupReminder';
import { type ThemeColors } from '@/theme/colors';
import { resolveCategoryTint } from '@/theme/surfaces';
import { useThemeColors, useThemeSurfaces, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { Button } from './Button';
import { Icon } from './Icon';

interface BackupReminderCardProps {
  state: BackupReminderState;
  busy?: boolean;
  onBackupNow: () => void;
  onDismiss: () => void;
}

/**
 * Thẻ nhắc sao lưu định kỳ trên HomeScreen (US27).
 * Ẩn hoàn toàn khi `state.visible === false`; dùng 100% token theme (hỗ trợ Dark Mode, 0 hex/fontWeight cứng).
 */
export function BackupReminderCard({ state, busy = false, onBackupNow, onDismiss }: BackupReminderCardProps) {
  const colors = useThemeColors();
  const surfaces = useThemeSurfaces();
  const styles = useThemedStyles(createStyles);
  if (!state.visible) return null;

  return (
    <View style={[styles.card, { borderColor: surfaces.cardBorder }]}>
      <View style={styles.header}>
        <View style={[styles.iconWrap, { backgroundColor: resolveCategoryTint('primary', surfaces) }]}>
          <Icon name="lock" size={20} color={colors.primary} />
        </View>
        <View style={styles.texts}>
          <Text style={styles.title}>Sao lưu dữ liệu định kỳ</Text>
          <Text style={styles.subtitle}>{formatBackupReminderSubtitle(state)}</Text>
        </View>
      </View>
      <View style={styles.actions}>
        <Button label="Sao lưu ngay" variant="secondary" onPress={onBackupNow} disabled={busy} />
        <Button label="Để sau" variant="text" onPress={onDismiss} disabled={busy} />
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      gap: spacing.sm,
      padding: spacing.card,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.bgCard,
      ...elevation.sm,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    iconWrap: {
      width: spacing.touch - 8,
      height: spacing.touch - 8,
      borderRadius: radius.badge,
      alignItems: 'center',
      justifyContent: 'center',
    },
    texts: { flex: 1, flexShrink: 1, gap: spacing.xs },
    title: { ...typography.bodyStrong, color: colors.textPrimary, flexShrink: 1 },
    subtitle: { ...typography.caption, color: colors.textSecondary, flexShrink: 1 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  });
