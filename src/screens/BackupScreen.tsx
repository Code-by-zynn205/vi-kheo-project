import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Icon } from '@/components/Icon';
import { Snackbar } from '@/components/Snackbar';
import { TopBar } from '@/components/TopBar';
import {
  buildBackupFileName,
  buildBackupPayload,
  parseBackupJson,
  serializeBackupData,
  serializeTransactionsToCsv,
  type BackupPayload,
} from '@/logic/backup';
import { syncReminders } from '@/reminder/scheduler';
import { exportSnapshot, getLastBackupRecord, importSnapshotAtomic, recordBackup } from '@/storage/backup';
import { CURRENT_SCHEMA_VERSION } from '@/storage/migrations';
import { type ThemeColors } from '@/theme/colors';
import { useTheme, useThemeColors, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { BackupRecord } from '@/types';
import { computeSha256, pickBackupJsonFile, shareBackupFile } from '@/utils/backupFileAdapter';
import { formatFullDate, toLocalDate } from '@/utils/date';

const EXPORT_ERROR_TEXT = 'Chưa xuất được file sao lưu. Thử lại.';
const INVALID_FILE_TEXT = 'File sao lưu không hợp lệ hoặc bị hỏng';
const RESTORE_ERROR_TEXT = 'Chưa khôi phục được dữ liệu. Thử lại.';
const NEWER_SCHEMA_TEXT = 'Hãy cập nhật app để khôi phục file này';

interface SnackbarState {
  id: number;
  message: string;
}

/**
 * BackupScreen (US10): xuất JSON/CSV, khôi phục từ file JSON. Không tính toán nghiệp vụ ở đây;
 * mọi việc đọc/ghi dữ liệu nằm ở `src/logic/backup.ts` và `src/storage/backup.ts`.
 */
export function BackupScreen() {
  const colors = useThemeColors();
  const { refreshTheme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const fromOnboarding = from === 'onboarding';
  const [lastRecord, setLastRecord] = useState<BackupRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [newerSchemaError, setNewerSchemaError] = useState(false);
  const [pendingPayload, setPendingPayload] = useState<BackupPayload | null>(null);
  const [snackbar, setSnackbar] = useState<SnackbarState | null>(null);

  // Khoá đồng bộ chống bấm nhanh hai lần trước khi state kịp cập nhật (Review Focus #4).
  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  const snackbarIdRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const showSnackbar = (message: string) => {
    snackbarIdRef.current += 1;
    setSnackbar({ id: snackbarIdRef.current, message });
  };

  const lock = (): boolean => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    return true;
  };

  const unlock = () => {
    busyRef.current = false;
    if (mountedRef.current) setBusy(false);
  };

  const reloadLastRecord = useCallback(async () => {
    try {
      const record = await getLastBackupRecord();
      if (mountedRef.current) setLastRecord(record);
    } catch {
      // Không đọc được thì giữ dòng trạng thái đang hiện.
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void reloadLastRecord();
    }, [reloadLastRecord]),
  );

  const onExportJson = async () => {
    if (!lock()) return;
    try {
      const snapshot = await exportSnapshot();
      const dataJson = serializeBackupData(snapshot.data);
      const checksum = await computeSha256(dataJson);
      const payload = buildBackupPayload(snapshot.data, snapshot.schemaVersion, snapshot.exportedAt, checksum);
      const fileName = buildBackupFileName(toLocalDate(new Date(snapshot.exportedAt)), 'json');
      await shareBackupFile(fileName, JSON.stringify(payload, null, 2), 'application/json');
      const recordCount = snapshot.data.transactions.length + snapshot.data.monthlyBudgets.length;
      const record = await recordBackup({
        kind: 'EXPORT_JSON_FULL',
        createdAt: snapshot.exportedAt,
        schemaVersion: snapshot.schemaVersion,
        recordCount,
        checksum,
      });
      if (mountedRef.current) {
        setLastRecord(record);
        setNewerSchemaError(false);
        showSnackbar(`Đã xuất file ${fileName}`);
      }
    } catch {
      if (mountedRef.current) showSnackbar(EXPORT_ERROR_TEXT);
    } finally {
      unlock();
    }
  };

  const onExportCsv = async () => {
    if (!lock()) return;
    try {
      const snapshot = await exportSnapshot();
      const csv = serializeTransactionsToCsv(snapshot.data.transactions);
      const activeCount = snapshot.data.transactions.filter((t) => t.deletedAt === null).length;
      const fileName = buildBackupFileName(toLocalDate(new Date(snapshot.exportedAt)), 'csv');
      await shareBackupFile(fileName, csv, 'text/csv');
      const record = await recordBackup({
        kind: 'EXPORT_CSV',
        createdAt: snapshot.exportedAt,
        schemaVersion: snapshot.schemaVersion,
        recordCount: activeCount,
        checksum: null,
      });
      if (mountedRef.current) {
        setLastRecord(record);
        showSnackbar(`Đã xuất file ${fileName}`);
      }
    } catch {
      if (mountedRef.current) showSnackbar(EXPORT_ERROR_TEXT);
    } finally {
      unlock();
    }
  };

  const onPickFile = async () => {
    if (!lock()) return;
    setNewerSchemaError(false);
    try {
      const picked = await pickBackupJsonFile();
      if (!picked) return; // Người dùng huỷ: dừng im lặng.
      const firstPass = parseBackupJson(picked.content, CURRENT_SCHEMA_VERSION);
      if (!firstPass.ok) {
        if (!mountedRef.current) return;
        if (firstPass.code === 'ERR_IMPORT_NEWER_SCHEMA') setNewerSchemaError(true);
        else showSnackbar(INVALID_FILE_TEXT);
        return;
      }
      const actualHash = await computeSha256(serializeBackupData(firstPass.payload.data));
      const verified = parseBackupJson(
        picked.content,
        CURRENT_SCHEMA_VERSION,
        (_json, expected) => actualHash === expected,
      );
      if (!mountedRef.current) return;
      if (!verified.ok) {
        showSnackbar(INVALID_FILE_TEXT);
        return;
      }
      setPendingPayload(verified.payload);
    } catch {
      if (mountedRef.current) showSnackbar(INVALID_FILE_TEXT);
    } finally {
      unlock();
    }
  };

  const onConfirmRestore = async () => {
    const payload = pendingPayload;
    if (!payload || !lock()) return;
    setPendingPayload(null);
    try {
      const result = await importSnapshotAtomic(
        payload,
        CURRENT_SCHEMA_VERSION,
        undefined,
        undefined,
        fromOnboarding ? { markOnboardingDone: true } : undefined,
      );
      try {
        await syncReminders();
      } catch {
        // Best-effort: hẹn lại nhắc nhở lỗi không làm hỏng việc khôi phục.
      }
      // US26: file sao lưu có thể mang chế độ giao diện khác.
      await refreshTheme();
      if (fromOnboarding) {
        try {
          if (typeof router.dismissAll === 'function') router.dismissAll();
        } catch {
          // Một số ngăn xếp hoặc môi trường test không cho dismissAll khi chỉ có 1 màn phía trên.
        }
        router.replace({ pathname: '/', params: { restoredCount: String(result.totalProcessed) } });
        return;
      }
      await reloadLastRecord();
      if (mountedRef.current) showSnackbar(`Đã khôi phục ${result.totalProcessed} bản ghi`);
    } catch {
      if (mountedRef.current) showSnackbar(RESTORE_ERROR_TEXT);
    } finally {
      unlock();
    }
  };

  const lastText = lastRecord
    ? `Lần sao lưu gần nhất: ${formatFullDate(toLocalDate(new Date(lastRecord.createdAt)))} · ${lastRecord.recordCount} bản ghi`
    : 'Chưa từng sao lưu trên máy này';

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <TopBar
        variant="back-title"
        title={fromOnboarding ? 'Khôi phục dữ liệu' : 'Sao lưu & khôi phục'}
        onBack={() => router.back()}
      />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <Text style={styles.status}>{lastText}</Text>
          <Text style={styles.caption}>File sao lưu chứa lịch sử chi tiêu. Chỉ lưu ở nơi riêng tư của bạn.</Text>
        </View>

        {!fromOnboarding ? (
          <View style={styles.card}>
            <Button label="Xuất file sao lưu (JSON)" variant="primary" onPress={() => void onExportJson()} disabled={busy} />
            <Button label="Xuất bảng tính (CSV)" variant="secondary" onPress={() => void onExportCsv()} disabled={busy} />
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.body}>Chọn file sao lưu JSON đã xuất trước đó. Khoản trùng sẽ giữ bản mới hơn.</Text>
          {newerSchemaError ? (
            <View style={styles.errorBox} accessibilityRole="alert">
              <Icon name="warning" color={colors.dangerText} />
              <Text style={styles.errorText}>{NEWER_SCHEMA_TEXT}</Text>
            </View>
          ) : null}
          <Button label="Chọn file để khôi phục" variant="secondary" onPress={() => void onPickFile()} disabled={busy} />
        </View>
      </ScrollView>

      {snackbar ? (
        <Snackbar key={snackbar.id} message={snackbar.message} visible onDismiss={() => setSnackbar(null)} />
      ) : null}

      <ConfirmDialog
        visible={pendingPayload !== null}
        title="Khôi phục dữ liệu?"
        message={
          pendingPayload
            ? `File ngày ${formatFullDate(toLocalDate(new Date(pendingPayload.exportedAt)))} · ${pendingPayload.data.transactions.length} giao dịch · ${pendingPayload.data.monthlyBudgets.length} ngân sách tháng`
            : undefined
        }
        confirmLabel="Khôi phục"
        confirmVariant="primary"
        cancelLabel="Huỷ"
        onConfirm={() => void onConfirmRestore()}
        onCancel={() => setPendingPayload(null)}
      />
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPage },
  content: { paddingHorizontal: spacing.page, paddingTop: spacing.sm, paddingBottom: spacing.xl, gap: spacing.lg },
  card: {
    backgroundColor: colors.bgCard,
    borderRadius: radius.card,
    padding: spacing.card,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...elevation.sm,
  },
  status: { ...typography.body, color: colors.textPrimary },
  body: { ...typography.body, color: colors.textSecondary },
  caption: { ...typography.caption, color: colors.textSecondary },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.card,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.danger,
    backgroundColor: colors.warningLight,
  },
  errorText: { ...typography.body, color: colors.dangerText, flex: 1 },
});
