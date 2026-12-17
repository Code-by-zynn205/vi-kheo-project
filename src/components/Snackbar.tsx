import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';

export const SNACKBAR_DURATION_MS = 8000;

interface SnackbarProps {
  message: string;
  visible: boolean;
  actionLabel?: string;
  onAction?: () => void;
  /** Gọi khi hết 8 giây hoặc sau khi bấm nút hành động – cha đặt `visible = false`. */
  onDismiss?: () => void;
  /** Đặt ở đáy (mặc định) hoặc ở đầu màn hình để không che nút chính. */
  placement?: 'bottom' | 'top';
  /** Khoảng cách từ mép (đáy hoặc đầu) tính theo px, để tránh nút nổi/thanh trên. */
  offset?: number;
}

export function Snackbar({
  message,
  visible,
  actionLabel,
  onAction,
  onDismiss,
  placement = 'bottom',
  offset = spacing.lg,
}: SnackbarProps) {
  const styles = useThemedStyles(createStyles);
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;

  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => dismissRef.current?.(), SNACKBAR_DURATION_MS);
    return () => clearTimeout(timer);
  }, [visible, message]);

  if (!visible) return null;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrapper, placement === 'top' ? { top: offset } : { bottom: offset }]}
    >
      <View style={styles.bar} accessibilityRole="alert" accessibilityLiveRegion="polite">
        <Text style={styles.message}>{message}</Text>
        {actionLabel ? (
          <Pressable
            onPress={() => {
              onAction?.();
              onDismiss?.();
            }}
            style={styles.action}
            accessibilityRole="button"
            accessibilityLabel={actionLabel}
          >
            <Text style={styles.actionLabel}>{actionLabel}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  wrapper: { position: 'absolute', left: spacing.page, right: spacing.page, zIndex: 10 },
  bar: {
    minHeight: spacing.touch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.button,
    backgroundColor: colors.textPrimary,
    ...elevation.lg,
    elevation: 8,
  },
  message: { ...typography.body, color: colors.onPrimary, flex: 1 },
  action: { minHeight: spacing.touch, minWidth: spacing.touch, alignItems: 'center', justifyContent: 'center' },
  actionLabel: { ...typography.bodyStrong, color: colors.primaryLight },
});
