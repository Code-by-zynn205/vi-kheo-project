import { Tabs } from 'expo-router';
import type { ReactNode } from 'react';
import type { ColorValue } from 'react-native';
import { Icon, type IconName } from '@/components/Icon';
import { useThemeColors } from '@/theme/ThemeContext';
import { elevation, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';

// Icon tab 24x24 nhận màu từ tab (primary khi chọn, textSecondary khi chưa chọn).
const tabIcon =
  (name: IconName) =>
  ({ color }: { color: ColorValue }) => <Icon name={name} color={typeof color === 'string' ? color : undefined} />;

// Màu thanh tab theo giao diện sáng/tối (US26). Tách khỏi TabsLayout để TabsLayout không dùng hook.
function ThemedTabs({ children }: { children: ReactNode }) {
  const colors = useThemeColors();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarLabelStyle: typography.captionStrong,
        tabBarStyle: {
          backgroundColor: colors.bgCard,
          borderTopColor: colors.border,
          height: 64,
          paddingTop: spacing.xs,
          paddingBottom: spacing.sm,
          ...elevation.md,
        },
      }}
    >
      {children}
    </Tabs>
  );
}

export default function TabsLayout() {
  return (
    <ThemedTabs>
      <Tabs.Screen
        name="index"
        options={{ title: 'Trang chủ', tabBarIcon: tabIcon('home') }}
      />
      <Tabs.Screen
        name="budget"
        options={{ title: 'Ngân sách', tabBarIcon: tabIcon('wallet') }}
      />
      <Tabs.Screen
        name="report"
        options={{ title: 'Báo cáo', tabBarIcon: tabIcon('report') }}
      />
    </ThemedTabs>
  );
}
