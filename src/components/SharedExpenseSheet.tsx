import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { applyAmountKey, MAX_AMOUNT, type AmountKey } from '@/logic/amountInput';
import { computeEqualShares, computePercentShares, validateExactShares } from '@/logic/splitGroup';
import { addSharedExpense, SplitGroupError } from '@/storage/splitGroups';
import { type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemedStyles } from '@/theme/ThemeContext';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { SplitMember, SplitMethod } from '@/types';
import { formatMoney } from '@/utils/formatMoney';
import { AmountInput } from './AmountInput';
import { Button } from './Button';
import { MemberAvatar } from './MemberAvatar';
import { NoteInput } from './NoteInput';
import { NumericKeypad } from './NumericKeypad';
import { SegmentedControl, type SegmentedOption } from './SegmentedControl';
import { ToggleRow } from './ToggleRow';
import { TopBar } from './TopBar';

const AMOUNT_ERROR_TEXT = `Số tiền tối đa ${formatMoney(MAX_AMOUNT)}`;
const SAVE_ERROR_TEXT = 'Chưa lưu được. Thử lại.';
const NO_PARTICIPANT_TEXT = 'Chọn ít nhất một người tham gia.';

const METHOD_OPTIONS: readonly SegmentedOption<SplitMethod>[] = [
  { value: 'EQUAL', label: 'Chia đều' },
  { value: 'EXACT', label: 'Số cụ thể' },
  { value: 'PERCENT', label: 'Phần trăm' },
];

interface ShareLine {
  memberId: string;
  shareAmount: number;
  percent?: number;
}

type Computed =
  | { status: 'empty' }
  | { status: 'error'; message: string }
  | { status: 'ok'; shares: ShareLine[] };

const toDigits = (text: string): number => {
  const digits = text.replace(/\D/g, '').slice(0, 8);
  return digits === '' ? 0 : Number(digits);
};

const toPercent = (text: string): number => {
  const value = Number.parseFloat(text.replace(',', '.'));
  return Number.isFinite(value) ? value : 0;
};

const cleanPercentText = (text: string): string => {
  const cleaned = text.replace(',', '.').replace(/[^0-9.]/g, '');
  const dot = cleaned.indexOf('.');
  const joined = dot === -1 ? cleaned : `${cleaned.slice(0, dot + 1)}${cleaned.slice(dot + 1).replace(/\./g, '')}`;
  return joined.slice(0, 6);
};

interface SharedExpenseSheetProps {
  visible: boolean;
  groupId: string;
  members: readonly SplitMember[];
  /** Ngày ghi khoản chung (`YYYY-MM-DD`). */
  date: string;
  onSaved: () => void;
  onClose: () => void;
}

/** Sheet "Ghi khoản chung" (US15, M12): chia đều / số cụ thể / phần trăm; chỉ tính qua `@/logic/splitGroup`. */
export function SharedExpenseSheet({ visible, groupId, members, date, onSaved, onClose }: SharedExpenseSheetProps) {
  const colors = useThemeColors();
  const styles = useThemedStyles(createStyles);
  const me = members.find((m) => m.isMe);
  const defaultPayer = me?.id ?? members[0]?.id ?? '';

  const [amount, setAmount] = useState(0);
  const [amountError, setAmountError] = useState<string | undefined>();
  const [note, setNote] = useState('');
  const [payerId, setPayerId] = useState(defaultPayer);
  const [method, setMethod] = useState<SplitMethod>('EQUAL');
  const [participants, setParticipants] = useState<string[]>(() => members.map((m) => m.id));
  const [exactText, setExactText] = useState<Record<string, string>>({});
  const [percentText, setPercentText] = useState<Record<string, string>>({});
  // `null` = chưa chạm công tắc: mặc định bật khi mình có phần chịu > 0.
  const [recordMine, setRecordMine] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | undefined>();
  // Khoá đồng bộ chống bấm đúp "Lưu khoản chung" cùng tick.
  const busyRef = useRef(false);
  const membersRef = useRef(members);
  membersRef.current = members;

  // Mỗi lần mở: nhập lại từ đầu, mặc định người trả là "Tôi" và mọi người cùng tham gia.
  useEffect(() => {
    if (!visible) return;
    const list = membersRef.current;
    setAmount(0);
    setAmountError(undefined);
    setNote('');
    setPayerId(list.find((m) => m.isMe)?.id ?? list[0]?.id ?? '');
    setMethod('EQUAL');
    setParticipants(list.map((m) => m.id));
    setExactText({});
    setPercentText({});
    setRecordMine(null);
    setSaving(false);
    setSaveError(undefined);
    busyRef.current = false;
  }, [visible]);

  const computed = useMemo<Computed>(() => {
    if (amount < 1) return { status: 'empty' };
    if (method === 'EQUAL') {
      const ids = members.filter((m) => participants.includes(m.id)).map((m) => m.id);
      if (ids.length === 0) return { status: 'error', message: NO_PARTICIPANT_TEXT };
      return { status: 'ok', shares: computeEqualShares(amount, ids, payerId) };
    }
    if (method === 'EXACT') {
      const entries = members.map((m) => ({ memberId: m.id, shareAmount: toDigits(exactText[m.id] ?? '') }));
      const result = validateExactShares(amount, entries);
      if (!result.ok) return { status: 'error', message: result.message };
      return { status: 'ok', shares: entries.filter((e) => e.shareAmount > 0) };
    }
    const entries = members.map((m) => ({ memberId: m.id, percent: toPercent(percentText[m.id] ?? '') }));
    const result = computePercentShares(amount, entries, payerId);
    if (!result.ok) return { status: 'error', message: result.message };
    // Giữ mọi phần có tiền (kể cả phần dư 1đ của người trả dù họ nhập 0%) để tổng luôn khớp `amount`.
    return { status: 'ok', shares: result.shares.filter((s) => s.shareAmount > 0 || (s.percent ?? 0) > 0) };
  }, [amount, method, members, participants, exactText, percentText, payerId]);

  const shareOf = (memberId: string): number | undefined =>
    computed.status === 'ok' ? computed.shares.find((s) => s.memberId === memberId)?.shareAmount : undefined;

  const myShare = me ? (shareOf(me.id) ?? 0) : 0;
  const recordMineOn = myShare > 0 && (recordMine ?? true);
  const canSave = computed.status === 'ok' && !saving;

  const onKey = (key: AmountKey) => {
    if (busyRef.current) return;
    const result = applyAmountKey(amount, key);
    setAmount(result.value);
    setAmountError(result.error === 'ERR_AMOUNT_MAX' ? AMOUNT_ERROR_TEXT : undefined);
  };

  const toggleParticipant = (memberId: string) => {
    if (busyRef.current) return;
    setParticipants((current) =>
      current.includes(memberId) ? current.filter((id) => id !== memberId) : [...current, memberId],
    );
  };

  const onSave = async () => {
    if (busyRef.current || computed.status !== 'ok') return;
    busyRef.current = true;
    setSaving(true);
    setSaveError(undefined);
    try {
      await addSharedExpense({
        groupId,
        payerMemberId: payerId,
        amount,
        note: note.trim() === '' ? undefined : note.trim(),
        splitMethod: method,
        date,
        shares: computed.shares.map((s) => ({
          memberId: s.memberId,
          shareAmount: s.shareAmount,
          percent: method === 'PERCENT' ? (s.percent ?? null) : null,
        })),
        recordMyExpense: recordMineOn,
      });
      busyRef.current = false;
      setSaving(false);
      onSaved();
    } catch (e) {
      busyRef.current = false;
      setSaving(false);
      setSaveError(e instanceof SplitGroupError ? e.message : SAVE_ERROR_TEXT);
    }
  };

  const errorText = computed.status === 'error' ? computed.message : undefined;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityRole="button" accessibilityLabel="Đóng ghi khoản chung" />
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.handle} />
          <TopBar variant="sheet" title="Ghi khoản chung" onClose={onClose} />

          <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <AmountInput amount={amount} tone="expense" error={amountError} focused />
            <NumericKeypad onKey={onKey} onClear={() => setAmount(0)} disabled={saving} />
            <NoteInput value={note} onChange={setNote} />

            <Text style={styles.sectionLabel}>Người trả</Text>
            <View style={styles.chips}>
              {members.map((m) => {
                const selected = m.id === payerId;
                return (
                  <Pressable
                    key={m.id}
                    onPress={() => !busyRef.current && setPayerId(m.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Người trả: ${m.displayName}`}
                    accessibilityState={{ selected }}
                    style={[styles.chip, selected ? styles.chipSelected : styles.chipIdle]}
                  >
                    <Text style={selected ? styles.chipLabelSelected : styles.chipLabelIdle} numberOfLines={1}>
                      {m.displayName}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <SegmentedControl options={METHOD_OPTIONS} value={method} onChange={setMethod} disabled={saving} />

            <View style={styles.memberList}>
              {members.map((m) => {
                const share = shareOf(m.id);
                if (method === 'EQUAL') {
                  const checked = participants.includes(m.id);
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => toggleParticipant(m.id)}
                      accessibilityRole="checkbox"
                      accessibilityLabel={m.displayName}
                      accessibilityState={{ checked }}
                      style={styles.memberRow}
                    >
                      <View style={[styles.checkbox, checked && styles.checkboxOn]}>
                        {checked ? <View style={styles.checkboxDot} /> : null}
                      </View>
                      <MemberAvatar displayName={m.displayName} isMe={m.isMe} size={32} />
                      <Text style={styles.memberName} numberOfLines={1}>
                        {m.displayName}
                      </Text>
                      <Text style={styles.memberShare}>{checked && share !== undefined ? formatMoney(share) : ''}</Text>
                    </Pressable>
                  );
                }
                const isPercent = method === 'PERCENT';
                return (
                  <View key={m.id} style={styles.memberRow}>
                    <MemberAvatar displayName={m.displayName} isMe={m.isMe} size={32} />
                    <View style={styles.memberTexts}>
                      <Text style={styles.memberName} numberOfLines={1}>
                        {m.displayName}
                      </Text>
                      {isPercent && share !== undefined && share > 0 ? (
                        <Text style={styles.memberHint}>{formatMoney(share)}</Text>
                      ) : null}
                    </View>
                    <TextInput
                      value={isPercent ? (percentText[m.id] ?? '') : (exactText[m.id] ?? '')}
                      onChangeText={(text) => {
                        if (busyRef.current) return;
                        if (isPercent) setPercentText((cur) => ({ ...cur, [m.id]: cleanPercentText(text) }));
                        else setExactText((cur) => ({ ...cur, [m.id]: text.replace(/\D/g, '').slice(0, 8) }));
                      }}
                      placeholder="0"
                      placeholderTextColor={colors.textSecondary}
                      keyboardType={isPercent ? 'decimal-pad' : 'number-pad'}
                      accessibilityLabel={isPercent ? `Phần trăm của ${m.displayName}` : `Số tiền của ${m.displayName}`}
                      style={styles.shareInput}
                    />
                    <Text style={styles.unit}>{isPercent ? '%' : 'đ'}</Text>
                  </View>
                );
              })}
            </View>

            {errorText ? (
              <Text style={styles.error} accessibilityRole="alert" accessibilityLiveRegion="polite">
                {errorText}
              </Text>
            ) : null}

            <ToggleRow
              label="Ghi phần của tôi vào chi tiêu cá nhân"
              description={
                myShare > 0
                  ? `Phần của bạn: ${formatMoney(myShare)} sẽ ghi vào chi tiêu cá nhân`
                  : 'Bạn chưa có phần chịu trong khoản này'
              }
              value={recordMineOn}
              onValueChange={(next) => setRecordMine(next)}
              disabled={myShare <= 0 || saving}
            />
          </ScrollView>

          {saveError ? (
            <Text style={styles.error} accessibilityRole="alert">
              {saveError}
            </Text>
          ) : null}
          <Button label="Lưu khoản chung" onPress={onSave} disabled={!canSave} />
        </View>
      </View>
    </Modal>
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
    maxHeight: '94%',
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    marginTop: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
  },
  scroll: { flexGrow: 0 },
  content: { gap: spacing.md, paddingBottom: spacing.sm },
  sectionLabel: { ...typography.sectionTitle, color: colors.textPrimary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: spacing.touch,
    minWidth: spacing.touch,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipIdle: { backgroundColor: colors.bgCard, borderColor: colors.border },
  chipLabelSelected: { ...typography.sectionTitle, color: colors.onPrimary },
  chipLabelIdle: { ...typography.body, color: colors.textPrimary },
  memberList: { gap: spacing.xs },
  memberRow: {
    minHeight: spacing.touch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  memberTexts: { flex: 1 },
  memberName: { ...typography.body, flex: 1, color: colors.textPrimary },
  memberHint: { ...typography.caption, color: colors.textSecondary },
  memberShare: { ...typography.sectionTitle, color: colors.textPrimary },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: radius.control / 2,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxOn: { borderColor: colors.primary },
  checkboxDot: { width: 12, height: 12, borderRadius: 3, backgroundColor: colors.primary },
  shareInput: {
    ...typography.body,
    width: 112,
    minHeight: spacing.touch,
    paddingHorizontal: spacing.md,
    textAlign: 'right',
    borderWidth: 1,
    borderRadius: radius.control,
    borderColor: colors.border,
    backgroundColor: colors.bgCard,
    color: colors.textPrimary,
  },
  unit: { ...typography.body, width: 16, color: colors.textSecondary },
  error: { ...typography.caption, color: colors.dangerText },
});
