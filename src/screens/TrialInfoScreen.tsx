import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState } from '@/components/EmptyState';
import { TopBar } from '@/components/TopBar';
import { useToday } from '@/hooks/useToday';
import { useTrialInfo } from '@/hooks/useTrialInfo';
import type { Day7Status, TrialStats } from '@/logic/trialStats';
import { type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { formatFullDate } from '@/utils/date';

const DOT_SIZE = 32;

const DAY7_TEXT: Record<Day7Status, string> = {
  YES: 'Có',
  NO: 'Không',
  NOT_YET: 'Chưa tới',
};

/** TrialInfoScreen (US19): số ngày dùng / số ngày có ghi chép. Tuyệt đối không hiện số tiền (BR-126). */
export function TrialInfoScreen() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const today = useToday();
  const info = useTrialInfo(today);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <TopBar variant="back-title" title="Thông tin dùng thử" onBack={() => router.back()} />

      {info.status === 'error' ? (
        <EmptyState message="Không tải được dữ liệu. Thử mở lại app." actionLabel="Thử lại" onAction={info.reload} />
      ) : info.status === 'ok' ? (
        <ScrollView contentContainerStyle={styles.content}>
          <SummaryCard stats={info.stats} />
          <DotsRow stats={info.stats} />
          <View style={styles.card}>
            <InfoRow label="Ngày bắt đầu" value={formatFullDate(info.firstOpenDate)} />
            <View style={styles.divider} />
            <InfoRow label="Ngày thứ 7" value={formatFullDate(info.stats.day7Date)} />
            <View style={styles.divider} />
            <InfoRow label="Ngày thứ 7 có ghi" value={DAY7_TEXT[info.stats.day7Status]} />
          </View>
          <Text style={styles.note}>
            Màn này không hiện số tiền. Khi nhóm hỏi, bạn chỉ cần chụp màn hình này gửi lại.
          </Text>
        </ScrollView>
      ) : null}
    </SafeAreaView>
  );
}

function SummaryCard({ stats }: { stats: TrialStats }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.summary}>
      <Text style={styles.summaryLead}>Bạn đã dùng Ví Khéo {stats.daysUsed} ngày</Text>
      <Text style={styles.hero} numberOfLines={1} adjustsFontSizeToFit>
        {stats.daysWithEntry}/{stats.daysUsed} ngày
      </Text>
      <Text style={styles.caption}>có ghi ít nhất 1 khoản</Text>
    </View>
  );
}

function DotsRow({ stats }: { stats: TrialStats }) {
  const colors = useThemeColors();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.dotsRow}>
      {stats.last7.map((day) => (
        <View
          key={day.date}
          style={styles.dotCell}
          accessible
          accessibilityLabel={`${day.weekdayShort}, ${day.hasEntry ? 'có ghi' : 'không ghi'}`}
        >
          <View style={[styles.dot, { backgroundColor: day.hasEntry ? colors.success : colors.border }]} />
          <Text style={styles.caption}>{day.weekdayShort}</Text>
        </View>
      ))}
    </View>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPage },
  content: { paddingHorizontal: spacing.page, paddingTop: spacing.sm, paddingBottom: spacing.xl, gap: spacing.lg },
  caption: { ...typography.caption, color: colors.textSecondary },
  summary: {
    backgroundColor: colors.primaryLight,
    borderRadius: radius.card,
    padding: spacing.card,
    gap: spacing.xs,
    ...elevation.sm,
  },
  summaryLead: { ...typography.body, color: colors.textPrimary },
  hero: { ...typography.hero, color: colors.primary },
  dotsRow: { flexDirection: 'row', justifyContent: 'space-between' },
  dotCell: { flex: 1, alignItems: 'center', gap: spacing.xs },
  dot: { width: DOT_SIZE, height: DOT_SIZE, borderRadius: DOT_SIZE / 2 },
  card: {
    backgroundColor: colors.bgCard,
    borderRadius: radius.card,
    paddingHorizontal: spacing.card,
    borderWidth: 1,
    borderColor: colors.border,
    ...elevation.sm,
  },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  infoRow: {
    minHeight: spacing.touch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  infoLabel: { ...typography.body, color: colors.textSecondary, flexShrink: 1 },
  infoValue: { ...typography.body, color: colors.textPrimary, textAlign: 'right' },
  note: { ...typography.caption, color: colors.textSecondary },
});
