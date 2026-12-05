import { useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { radius, shadow, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { Wallet } from '@/types';
import { formatMoney } from '@/utils/formatMoney';
import { Button } from './Button';
import { OptionChip } from './SplitCategoriesSheet';

interface WalletArchiveDialogProps {
  visible: boolean;
  walletName: string;
  balance: number;
  /** Ví đang hoạt động khác, nhận số dư. */
  targets: readonly Wallet[];
  busy?: boolean;
  error?: string;
  /** `transferToWalletId` chỉ có khi ví còn số dư (EC-18). */
  onConfirm: (transferToWalletId?: string) => void;
  onCancel: () => void;
}

/** Hộp xác nhận lưu trữ ví (BR-35). Còn số dư thì phải chọn ví nhận trước (EC-18). */
export function WalletArchiveDialog({
  visible,
  walletName,
  balance,
  targets,
  busy = false,
  error,
  onConfirm,
  onCancel,
}: WalletArchiveDialogProps) {
  const styles = useThemedStyles(createStyles);
  const [targetId, setTargetId] = useState<string | undefined>();
  const hasBalance = balance !== 0;

  useEffect(() => {
    if (visible) setTargetId(undefined);
  }, [visible]);

  const selected = targets.find((w) => w.id === targetId) ?? targets[0];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <View style={styles.scrim}>
        <View style={styles.dialog} accessibilityViewIsModal>
          <ScrollView contentContainerStyle={styles.content}>
            <Text style={styles.title} accessibilityRole="header">
              {`Lưu trữ ví "${walletName}"?`}
            </Text>
            <Text style={styles.message}>
              {hasBalance
                ? `Ví còn số dư ${formatMoney(balance)}. Chuyển số dư sang ví khác trước khi lưu trữ?`
                : 'Ví sẽ ẩn khỏi màn ghi khoản. Giao dịch cũ vẫn được giữ lại.'}
            </Text>
            {hasBalance && targets.length > 0 ? (
              <View style={styles.group}>
                <Text style={styles.groupTitle}>Ví nhận</Text>
                <View style={styles.chips}>
                  {targets.map((w) => (
                    <OptionChip
                      key={w.id}
                      label={w.name}
                      hint="Ví nhận"
                      active={w.id === selected?.id}
                      onPress={() => setTargetId(w.id)}
                      disabled={busy}
                    />
                  ))}
                </View>
              </View>
            ) : null}
            {error ? (
              <Text style={styles.error} accessibilityRole="alert">
                {error}
              </Text>
            ) : null}
            <View style={styles.actions}>
              <Button
                label={hasBalance ? 'Chuyển số dư và lưu trữ' : 'Lưu trữ'}
                variant="dangerText"
                onPress={() => onConfirm(hasBalance ? selected?.id : undefined)}
                disabled={busy}
              />
              <Button label="Huỷ" variant="text" onPress={onCancel} disabled={busy} />
            </View>
          </ScrollView>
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
    maxHeight: '90%',
    borderRadius: radius.card,
    backgroundColor: colors.bgCard,
    ...shadow,
    elevation: 12,
  },
  content: { padding: spacing.xl, gap: spacing.lg },
  title: { ...typography.sectionTitle, color: colors.textPrimary },
  message: { ...typography.body, color: colors.textSecondary },
  group: { gap: spacing.sm },
  groupTitle: { ...typography.bodyStrong, color: colors.textPrimary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  error: { ...typography.caption, color: colors.dangerText },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: spacing.sm },
});
