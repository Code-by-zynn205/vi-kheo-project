import { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { radius, shadow, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { DebtDirection } from '@/types';
import { formatMoney } from '@/utils/formatMoney';
import { Button } from './Button';
import { ToggleRow } from './ToggleRow';

interface DebtForgiveDialogProps {
  visible: boolean;
  direction: DebtDirection;
  /** Phần còn nợ sẽ bị xoá. */
  remainingAmount: number;
  /** `recordAsExpense` chỉ có thể `true` với chiều `OWED_TO_ME` (BR-75). */
  onConfirm: (recordAsExpense: boolean) => void;
  onCancel: () => void;
}

/** Hộp xác nhận "Xoá nợ" (US12, BR-75): chiều `OWED_TO_ME` có công tắc ghi phần còn lại vào chi danh mục Khác (mặc định tắt). */
export function DebtForgiveDialog({ visible, direction, remainingAmount, onConfirm, onCancel }: DebtForgiveDialogProps) {
  const styles = useThemedStyles(createStyles);
  const [recordAsExpense, setRecordAsExpense] = useState(false);
  const canRecord = direction === 'OWED_TO_ME';

  // Mỗi lần mở hộp: công tắc về tắt.
  useEffect(() => {
    if (visible) setRecordAsExpense(false);
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <View style={styles.scrim}>
        <View style={styles.dialog} accessibilityViewIsModal>
          <Text style={styles.title} accessibilityRole="header">
            Xoá nợ
          </Text>
          <Text style={styles.message}>
            {`Phần còn lại ${formatMoney(remainingAmount)} sẽ không còn tính là khoản nợ. Không thể hoàn tác.`}
          </Text>
          {canRecord ? (
            <ToggleRow
              label="Ghi nhận phần còn lại vào khoản chi danh mục Khác"
              value={recordAsExpense}
              onValueChange={setRecordAsExpense}
            />
          ) : null}
          <View style={styles.actions}>
            <Button label="Xoá nợ" variant="dangerText" onPress={() => onConfirm(canRecord && recordAsExpense)} />
            <Button label="Huỷ" variant="text" onPress={onCancel} />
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
