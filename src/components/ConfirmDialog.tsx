import { Modal, StyleSheet, Text, View } from 'react-native';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { radius, shadow, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { Button } from './Button';

interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  /** Đoạn mô tả dưới tiêu đề (tuỳ chọn). */
  message?: string;
  confirmLabel: string;
  cancelLabel: string;
  /** `dangerText` (mặc định, thao tác bỏ/xoá) hoặc `primary` (thao tác tích cực như bật nhắc). */
  confirmVariant?: 'dangerText' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}

/** Hộp xác nhận cho thao tác không hoàn tác; nút ghi đúng hành động, không chọn sẵn nút huỷ bỏ. */
export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel,
  confirmVariant = 'dangerText',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const styles = useThemedStyles(createStyles);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <View style={styles.scrim}>
        <View style={styles.dialog} accessibilityViewIsModal>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          {message ? <Text style={styles.message}>{message}</Text> : null}
          <View style={styles.actions}>
            <Button label={confirmLabel} variant={confirmVariant} onPress={onConfirm} />
            <Button label={cancelLabel} variant="text" onPress={onCancel} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  scrim: {
    flex: 1,
    backgroundColor: colors.scrim,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.page,
  },
  dialog: {
    width: '100%',
    maxWidth: 400,
    padding: spacing.xl,
    gap: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: colors.bgCard,
    ...shadow,
    elevation: 12,
  },
  title: { ...typography.sectionTitle, color: colors.textPrimary },
  message: { ...typography.body, color: colors.textSecondary },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: spacing.sm },
});
