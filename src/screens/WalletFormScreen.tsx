import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AmountInput } from '@/components/AmountInput';
import { Button } from '@/components/Button';
import { useGoalAmount } from '@/components/ContributeSheet';
import { EmptyState } from '@/components/EmptyState';
import { NumericKeypad } from '@/components/NumericKeypad';
import { Snackbar } from '@/components/Snackbar';
import { TextField } from '@/components/TextField';
import { ToggleRow } from '@/components/ToggleRow';
import { TopBar } from '@/components/TopBar';
import { WalletArchiveDialog } from '@/components/WalletArchiveDialog';
import { WalletTypeChip } from '@/components/WalletTypeChip';
import { WALLET_LOAD_ERROR_TEXT } from '@/hooks/useWallets';
import {
  DEFAULT_WALLET_ID,
  MAX_WALLET_NAME_LENGTH,
  WALLET_TYPES,
  computeWalletBalance,
  defaultIncludeInBudget,
} from '@/logic/wallets';
import { getSettings } from '@/storage/settings';
import { listTransactionsByWallet } from '@/storage/transactions';
import { archiveWallet, createWallet, listWallets, updateWallet } from '@/storage/wallets';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { Wallet, WalletType } from '@/types';

const SAVE_ERROR_TEXT = 'Chưa lưu được. Thử lại.';
const NAME_DUPLICATE_TEXT = 'Tên này đã có';
const NAME_TOO_LONG_TEXT = `Tên ví tối đa ${MAX_WALLET_NAME_LENGTH} ký tự`;
const LAST_ACTIVE_TEXT = 'Cần giữ ít nhất một ví đang dùng.';

const codeOf = (error: unknown): unknown => (error as { code?: unknown } | null)?.code;

interface ArchiveState {
  balance: number;
  error?: string;
}

/** WalletFormScreen (US13a, M8): thêm ví, hoặc sửa / lưu trữ khi có `params.id`. */
export function WalletFormScreen() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editing = typeof id === 'string' && id.length > 0;

  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>(editing ? 'loading' : 'ready');
  const [name, setName] = useState('');
  const [type, setType] = useState<WalletType>('CASH');
  const [includeInBudget, setIncludeInBudget] = useState(true);
  const [setAsDefault, setSetAsDefault] = useState(false);
  const [wasDefault, setWasDefault] = useState(false);
  const [archivedWallet, setArchivedWallet] = useState(false);
  const [targets, setTargets] = useState<Wallet[]>([]);
  const { amount, error: amountError, onKey, onClear } = useGoalAmount();
  const [duplicateName, setDuplicateName] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [archive, setArchive] = useState<ArchiveState | null>(null);

  // Khoá đồng bộ chống bấm đúp (EC-11).
  const busyRef = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const loadWallet = useCallback(() => {
    if (!editing || typeof id !== 'string') return;
    setLoadState('loading');
    void (async () => {
      try {
        const [wallets, settings] = await Promise.all([listWallets({ includeArchived: true }), getSettings()]);
        if (!mounted.current) return;
        const wallet = wallets.find((w) => w.id === id);
        if (!wallet) {
          setLoadState('error');
          return;
        }
        const isDefault = (settings?.defaultWalletId ?? DEFAULT_WALLET_ID) === wallet.id;
        setName(wallet.name);
        setType(wallet.type);
        setIncludeInBudget(wallet.includeInBudget);
        setWasDefault(isDefault);
        setSetAsDefault(isDefault);
        setArchivedWallet(wallet.status === 'ARCHIVED');
        setTargets(wallets.filter((w) => w.status === 'ACTIVE' && w.id !== wallet.id));
        setLoadState('ready');
      } catch {
        if (mounted.current) setLoadState('error');
      }
    })();
  }, [editing, id]);

  useEffect(() => {
    loadWallet();
  }, [loadWallet]);

  const trimmedName = name.trim();
  const nameTooLong = Array.from(trimmedName).length > MAX_WALLET_NAME_LENGTH;
  const canSave = trimmedName.length >= 1 && !nameTooLong && !saving;

  const onChangeName = (next: string) => {
    setName(next);
    setDuplicateName(false);
  };

  const onSelectType = (next: WalletType) => {
    if (busyRef.current) return;
    setType(next);
    // Chỉ khi tạo mới: loại ví quyết định mặc định của "Tính vào ngân sách".
    if (!editing) setIncludeInBudget(defaultIncludeInBudget(next));
  };

  const onSave = async () => {
    if (busyRef.current || !canSave) return;
    busyRef.current = true;
    setSaving(true);
    setFailed(false);
    setDuplicateName(false);
    try {
      if (editing && typeof id === 'string') {
        await updateWallet(id, {
          name: trimmedName,
          type,
          includeInBudget,
          ...(setAsDefault && !wasDefault ? { setAsDefault: true } : {}),
        });
      } else {
        await createWallet({ name: trimmedName, type, openingBalance: amount, includeInBudget, setAsDefault });
      }
      router.back();
    } catch (error) {
      // Giữ nguyên dữ liệu đã nhập để sửa rồi lưu lại.
      busyRef.current = false;
      if (!mounted.current) return;
      setSaving(false);
      if (codeOf(error) === 'ERR_NAME_DUPLICATE') setDuplicateName(true);
      else setFailed(true);
    }
  };

  // Số dư đọc lại ngay lúc bấm để hộp xác nhận nói đúng số hiện tại.
  const onAskArchive = async () => {
    if (busyRef.current || typeof id !== 'string') return;
    busyRef.current = true;
    setFailed(false);
    try {
      const balance = computeWalletBalance(id, await listTransactionsByWallet(id));
      if (mounted.current) setArchive({ balance });
    } catch {
      if (mounted.current) setFailed(true);
    } finally {
      busyRef.current = false;
    }
  };

  const onConfirmArchive = async (transferToWalletId?: string) => {
    if (busyRef.current || typeof id !== 'string') return;
    busyRef.current = true;
    setSaving(true);
    try {
      await archiveWallet(id, transferToWalletId === undefined ? {} : { transferToWalletId });
      // Ví đã lưu trữ: về danh sách ví, không quay lại màn chi tiết của ví đó.
      router.dismissTo('/wallets');
    } catch (error) {
      busyRef.current = false;
      if (!mounted.current) return;
      setSaving(false);
      const code = codeOf(error);
      if (code === 'ERR_WALLET_HAS_BALANCE') {
        // Số dư vừa đổi từ 0 sang khác 0: đọc lại để hiện phần chọn ví nhận.
        try {
          const balance = computeWalletBalance(id, await listTransactionsByWallet(id));
          if (mounted.current) setArchive({ balance });
          return;
        } catch {
          // Rơi xuống thông báo lỗi chung.
        }
      }
      if (!mounted.current) return;
      setArchive((current) =>
        current ? { ...current, error: code === 'ERR_WALLET_LAST_ACTIVE' ? LAST_ACTIVE_TEXT : SAVE_ERROR_TEXT } : current,
      );
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <TopBar variant="back-title" title={editing ? 'Sửa ví' : 'Thêm ví'} onBack={() => router.back()} />

      {loadState === 'error' ? (
        <EmptyState message={WALLET_LOAD_ERROR_TEXT} actionLabel="Thử lại" onAction={loadWallet} />
      ) : loadState === 'ready' ? (
        <>
          <ScrollView style={styles.body} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <TextField
              label="Tên ví"
              value={name}
              onChangeText={onChangeName}
              placeholder="Ví dụ: Vietcombank, MoMo"
              error={duplicateName ? NAME_DUPLICATE_TEXT : nameTooLong ? NAME_TOO_LONG_TEXT : undefined}
              editable={!saving}
            />

            <View style={styles.group}>
              <Text style={styles.label}>Loại ví</Text>
              <View style={styles.chips}>
                {WALLET_TYPES.map((t) => (
                  <WalletTypeChip
                    key={t}
                    type={t}
                    selected={t === type}
                    onPress={() => onSelectType(t)}
                    disabled={saving}
                  />
                ))}
              </View>
            </View>

            {editing ? null : (
              <View style={styles.group}>
                <Text style={styles.label}>Số dư ban đầu</Text>
                <AmountInput amount={amount} tone="expense" error={amountError} focused />
                <NumericKeypad
                  onKey={(key) => !busyRef.current && onKey(key)}
                  onClear={() => !busyRef.current && onClear()}
                  disabled={saving}
                />
              </View>
            )}

            <ToggleRow
              label="Tính vào ngân sách & hạn mức ngày"
              value={includeInBudget}
              onValueChange={(next) => !busyRef.current && setIncludeInBudget(next)}
              disabled={saving}
            />
            {archivedWallet ? null : (
              <ToggleRow
                label="Đặt làm ví mặc định khi ghi chi"
                // Ví đang là mặc định: muốn đổi thì bật mục này ở ví khác.
                value={setAsDefault}
                onValueChange={(next) => !busyRef.current && setSetAsDefault(next)}
                disabled={saving || wasDefault}
              />
            )}

            {editing && !archivedWallet ? (
              <Button label="Lưu trữ ví" variant="dangerText" onPress={() => void onAskArchive()} disabled={saving} />
            ) : null}
          </ScrollView>

          <View style={styles.footer}>
            <Button label="Lưu ví" onPress={() => void onSave()} disabled={!canSave} />
          </View>
        </>
      ) : null}

      <WalletArchiveDialog
        visible={archive !== null}
        walletName={trimmedName}
        balance={archive?.balance ?? 0}
        targets={targets}
        busy={saving}
        error={archive?.error}
        onConfirm={(target) => void onConfirmArchive(target)}
        onCancel={() => {
          if (!busyRef.current) setArchive(null);
        }}
      />

      <Snackbar
        key={failed ? 'save-failed' : 'idle'}
        message={SAVE_ERROR_TEXT}
        visible={failed}
        onDismiss={() => setFailed(false)}
        placement="top"
        offset={64}
      />
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPage },
  body: { flex: 1 },
  content: { paddingHorizontal: spacing.page, paddingBottom: spacing.lg, gap: spacing.lg },
  group: { gap: spacing.sm },
  label: { ...typography.body, color: colors.textPrimary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  footer: { paddingHorizontal: spacing.page, paddingBottom: spacing.sm },
});
