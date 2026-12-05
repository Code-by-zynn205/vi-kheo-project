import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  MAX_TAGS_PER_TRANSACTION,
  normalizeTagName,
  stripVietnameseDiacritics,
} from '@/logic/tagSearch';
import { createTag, listTags, TagStorageError } from '@/storage/tags';
import { type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemedStyles } from '@/theme/ThemeContext';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { Tag } from '@/types';
import { Button } from './Button';
import { TagChip } from './TagChip';
import { TopBar } from './TopBar';

const DUPLICATE_TEXT = 'Tên này đã có';
const LIMIT_TEXT = 'Tối đa 5 nhãn mỗi khoản';
const TOO_LONG_TEXT = 'Tên nhãn tối đa 20 ký tự';
const LOAD_ERROR_TEXT = 'Không tải được nhãn. Thử lại.';
const CREATE_ERROR_TEXT = 'Chưa tạo được nhãn. Thử lại.';
const FIRST_TAG_HINT = 'Chưa có nhãn nào. Nhập tên để tạo nhãn đầu tiên, ví dụ #cuoi-tuan, #do-an';

interface TagPickerSheetProps {
  visible: boolean;
  /** Các nhãn đang gắn cho khoản; sheet giữ bản nháp riêng và chỉ trả về khi bấm "Xong". */
  selectedIds: readonly string[];
  onDone: (tagIds: string[]) => void;
  onClose: () => void;
}

type ListState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; tags: Tag[] };

/** Sheet gắn nhãn (US24, M15): chọn tối đa 5 nhãn, tìm hoặc tạo nhãn mới. */
export function TagPickerSheet({ visible, selectedIds, onDone, onClose }: TagPickerSheetProps) {
  const colors = useThemeColors();
  const styles = useThemedStyles(createStyles);
  const [list, setList] = useState<ListState>({ status: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [draft, setDraft] = useState<string[]>([...selectedIds]);
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [creating, setCreating] = useState(false);
  // Khoá đồng bộ: hai cú bấm "Tạo nhãn" cùng tick chỉ tạo một lần.
  const creatingRef = useRef(false);
  const selectedRef = useRef(selectedIds);
  selectedRef.current = selectedIds;

  // Mỗi lần mở: bản nháp lấy lại từ khoản, ô nhập sạch, đọc lại danh sách nhãn.
  useEffect(() => {
    if (!visible) return;
    setDraft([...selectedRef.current]);
    setInput('');
    setError(undefined);
    let cancelled = false;
    setList({ status: 'loading' });
    listTags().then(
      (tags) => {
        if (!cancelled) setList({ status: 'ready', tags });
      },
      () => {
        if (!cancelled) setList({ status: 'error' });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [visible, reloadKey]);

  const tags = list.status === 'ready' ? list.tags : [];
  const parsed = normalizeTagName(input);
  const query = stripVietnameseDiacritics(input.replace(/^\s*#+/, ''));
  const shown = query.length === 0 ? tags : tags.filter((tag) => tag.normalizedName.includes(query));
  const full = draft.length >= MAX_TAGS_PER_TRANSACTION;

  const onInputChange = (text: string) => {
    setInput(text);
    setError(undefined);
  };

  const toggle = useCallback((id: string) => {
    setDraft((current) => {
      if (current.includes(id)) return current.filter((x) => x !== id);
      return current.length >= MAX_TAGS_PER_TRANSACTION ? current : [...current, id];
    });
  }, []);

  const onCreate = async () => {
    if (creatingRef.current || !parsed.ok) return;
    creatingRef.current = true;
    setCreating(true);
    setError(undefined);
    try {
      const tag = await createTag(input);
      setList((current) => (current.status === 'ready' ? { status: 'ready', tags: [tag, ...current.tags] } : current));
      setDraft((current) =>
        current.length < MAX_TAGS_PER_TRANSACTION && !current.includes(tag.id) ? [...current, tag.id] : current,
      );
      setInput('');
    } catch (e) {
      if (e instanceof TagStorageError) {
        setError(e.code === 'ERR_NAME_DUPLICATE' ? DUPLICATE_TEXT : e.code === 'ERR_TAG_TOO_LONG' ? TOO_LONG_TEXT : (e.message ?? CREATE_ERROR_TEXT));
      } else {
        setError(CREATE_ERROR_TEXT);
      }
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  };

  const helper = error ?? (!parsed.ok && parsed.code === 'ERR_TAG_TOO_LONG' ? TOO_LONG_TEXT : undefined);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityRole="button" accessibilityLabel="Đóng gắn nhãn" />
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.handle} />
          <TopBar variant="sheet" title="Gắn nhãn" onClose={onClose} />

          <View style={styles.field}>
            <TextInput
              value={input}
              onChangeText={onInputChange}
              placeholder="Tìm hoặc tạo nhãn mới"
              placeholderTextColor={colors.textSecondary}
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Tìm hoặc tạo nhãn mới"
              style={[styles.input, error ? styles.inputError : null]}
            />
            {helper ? (
              <Text style={styles.error} accessibilityRole="alert">
                {helper}
              </Text>
            ) : null}
          </View>

          {parsed.ok ? (
            <Pressable
              onPress={onCreate}
              disabled={creating}
              accessibilityRole="button"
              accessibilityLabel={`+ Tạo nhãn #${parsed.name}`}
              accessibilityState={{ disabled: creating }}
              style={({ pressed }) => [styles.create, pressed && !creating && styles.pressed]}
            >
              <Text style={styles.createLabel}>{`+ Tạo nhãn #${parsed.name}`}</Text>
            </Pressable>
          ) : null}

          <Text style={styles.count} accessibilityLiveRegion="polite">
            {`Đã chọn ${draft.length}/${MAX_TAGS_PER_TRANSACTION} nhãn`}
          </Text>
          {full ? <Text style={styles.hint}>{LIMIT_TEXT}</Text> : null}

          <ScrollView style={styles.chipScroll} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
            {list.status === 'error' ? (
              <View style={styles.stateBlock}>
                <Text style={styles.hint}>{LOAD_ERROR_TEXT}</Text>
                <Button label="Thử lại" variant="secondary" onPress={() => setReloadKey((k) => k + 1)} />
              </View>
            ) : list.status === 'ready' && tags.length === 0 ? (
              <Text style={styles.hint}>{FIRST_TAG_HINT}</Text>
            ) : (
              shown.map((tag) => {
                const selected = draft.includes(tag.id);
                return (
                  <TagChip
                    key={tag.id}
                    name={tag.name}
                    color={tag.color}
                    selected={selected}
                    disabled={full && !selected}
                    onPress={() => toggle(tag.id)}
                  />
                );
              })
            )}
          </ScrollView>

          <Button label="Xong" onPress={() => onDone(draft)} />
        </View>
      </View>
    </Modal>
  );
}

interface TagPickerButtonProps {
  /** Số nhãn đã chọn; > 0 thì nhãn nút thành "Gắn nhãn (k)". */
  count: number;
  onPress: () => void;
  disabled?: boolean;
}

/** Nút chip gọn "Gắn nhãn" mở `TagPickerSheet` (vùng bấm >= 48px). */
export function TagPickerButton({ count, onPress, disabled = false }: TagPickerButtonProps) {
  const styles = useThemedStyles(createStyles);
  const label = count > 0 ? `Gắn nhãn (${count})` : 'Gắn nhãn';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.trigger,
        count > 0 && styles.triggerActive,
        disabled && styles.triggerDisabled,
        pressed && !disabled && styles.pressed,
      ]}
    >
      <Text style={[styles.triggerLabel, count > 0 && styles.triggerLabelActive]}>{label}</Text>
    </Pressable>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.scrim },
  sheet: {
    backgroundColor: colors.bgCard,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    paddingHorizontal: spacing.page,
    paddingBottom: spacing.xl,
    gap: spacing.sm,
    maxHeight: '90%',
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    marginTop: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
  },
  field: { gap: spacing.xs },
  input: {
    ...typography.body,
    minHeight: spacing.touch,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.control,
    borderColor: colors.border,
    backgroundColor: colors.bgCard,
    color: colors.textPrimary,
  },
  inputError: { borderColor: colors.danger },
  error: { ...typography.caption, color: colors.dangerText },
  create: {
    minHeight: spacing.touch,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.control,
    backgroundColor: colors.primaryLight,
  },
  createLabel: { ...typography.sectionTitle, color: colors.primary },
  count: { ...typography.body, color: colors.textSecondary },
  hint: { ...typography.caption, color: colors.textSecondary },
  chipScroll: { flexGrow: 0, maxHeight: 280 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingVertical: spacing.xs },
  stateBlock: { gap: spacing.sm },
  pressed: { opacity: 0.85 },
  trigger: {
    alignSelf: 'flex-start',
    minHeight: spacing.touch,
    minWidth: spacing.touch,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgCard,
  },
  triggerActive: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  triggerDisabled: { opacity: 0.5 },
  triggerLabel: { ...typography.body, color: colors.textPrimary },
  triggerLabelActive: { ...typography.bodyStrong, color: colors.primary },
});
