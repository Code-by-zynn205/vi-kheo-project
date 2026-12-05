import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { resolveCategoryColor, type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemedStyles } from '@/theme/ThemeContext';
import { radius, shadow, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { Category, CategoryId } from '@/types';
import { Button } from './Button';

const ERROR_TEXT = 'Chưa gộp được. Thử lại.';

interface CategoryMergeDialogProps {
  visible: boolean;
  /** Danh mục nguồn <A>: sẽ bị ẩn sau khi gộp. */
  source: Category;
  /** Toàn bộ danh mục; hộp thoại tự lọc cùng loại, đang hiện, khác nguồn. */
  categories: readonly Category[];
  /** Gộp `source` vào `targetId`; ném lỗi nếu không gộp được. Thành công thì màn cha đóng hộp thoại. */
  onConfirm: (targetId: CategoryId) => Promise<void>;
  onCancel: () => void;
}

function displayName(category: Category, categories: readonly Category[]): string {
  const parent = category.parentId === null ? undefined : categories.find((c) => c.id === category.parentId);
  return parent ? `${parent.name} › ${category.name}` : category.name;
}

/** CategoryMergeDialog (M13): chọn danh mục đích, giải thích hệ quả (BR-42, EC-22), gộp có hoàn tác trong 24 giờ. */
export function CategoryMergeDialog({ visible, source, categories, onConfirm, onCancel }: CategoryMergeDialogProps) {
  const colors = useThemeColors();
  const styles = useThemedStyles(createStyles);
  const [targetId, setTargetId] = useState<CategoryId | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const busyRef = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!visible) return;
    setTargetId(null);
    setFailed(false);
    busyRef.current = false;
    setBusy(false);
  }, [visible, source.id]);

  const candidates = categories
    .filter((c) => c.kind === source.kind && !c.hidden && c.id !== source.id)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const target = candidates.find((c) => c.id === targetId) ?? null;

  const confirm = async () => {
    if (busyRef.current || target === null) return;
    busyRef.current = true;
    setBusy(true);
    setFailed(false);
    try {
      await onConfirm(target.id);
    } catch {
      if (mounted.current) setFailed(true);
    }
    busyRef.current = false;
    if (mounted.current) setBusy(false);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <View style={styles.scrim}>
        <View style={styles.dialog} accessibilityViewIsModal>
          <Text style={styles.title} accessibilityRole="header">
            Gộp vào danh mục khác
          </Text>
          <ScrollView style={styles.list} contentContainerStyle={styles.listContent} accessibilityRole="radiogroup">
            {candidates.map((c) => {
              const selected = c.id === targetId;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => !busyRef.current && setTargetId(c.id)}
                  accessibilityRole="radio"
                  accessibilityLabel={displayName(c, categories)}
                  accessibilityState={{ selected, checked: selected }}
                  style={[styles.option, selected && styles.optionSelected]}
                >
                  <View style={[styles.dot, { backgroundColor: resolveCategoryColor(c.colorKey, colors) }]} />
                  <Text style={[styles.optionText, selected && styles.optionTextSelected]} numberOfLines={1}>
                    {displayName(c, categories)}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
          {target !== null ? (
            <Text style={styles.message}>
              {`Mọi giao dịch và hạn mức của ${source.name} sẽ chuyển sang ${target.name}, sau đó ${source.name} sẽ bị ẩn. Bạn có thể hoàn tác trong 24 giờ.`}
            </Text>
          ) : null}
          {failed ? (
            <Text style={styles.error} accessibilityRole="alert">
              {ERROR_TEXT}
            </Text>
          ) : null}
          <View style={styles.actions}>
            <Button label="Gộp danh mục" onPress={() => void confirm()} disabled={target === null || busy} />
            <Button label="Huỷ" variant="text" onPress={onCancel} disabled={busy} />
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
    maxHeight: '90%',
    padding: spacing.xl,
    gap: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: colors.bgCard,
    ...shadow,
    elevation: 12,
  },
  title: { ...typography.sectionTitle, color: colors.textPrimary },
  list: { flexGrow: 0, maxHeight: 240 },
  listContent: { gap: spacing.xs },
  option: {
    minHeight: spacing.touch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgCard,
  },
  optionSelected: { borderColor: colors.primary, borderWidth: 2, backgroundColor: colors.primaryLight },
  dot: { width: 12, height: 12, borderRadius: radius.pill },
  optionText: { ...typography.body, color: colors.textPrimary, flex: 1, minWidth: 0 },
  optionTextSelected: { ...typography.bodyStrong, color: colors.primary },
  message: { ...typography.body, color: colors.textSecondary },
  error: { ...typography.caption, color: colors.dangerText },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: spacing.sm },
});
