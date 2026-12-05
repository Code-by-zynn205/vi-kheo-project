import { Stack, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { StatusBar } from 'react-native';
import { BootstrapContext } from '@/hooks/BootstrapContext';
import { useAppBootstrap } from '@/hooks/useAppBootstrap';
import { subscribeReminderTap, syncReminders } from '@/reminder/scheduler';
import { SplashScreen } from '@/screens/SplashScreen';
import { ThemeProvider, useTheme } from '@/theme/ThemeContext';

export default function RootLayout() {
  const bootstrap = useAppBootstrap();
  // US26: CSDL chỉ đọc được sau khi khởi tạo xong nên giao diện đã lưu được đọc khi bootstrap sẵn sàng.
  return (
    <ThemeProvider ready={bootstrap.status === 'ready'}>
      <RootNavigator bootstrap={bootstrap} />
    </ThemeProvider>
  );
}

function RootNavigator({ bootstrap }: { bootstrap: ReturnType<typeof useAppBootstrap> }) {
  const { colors, resolvedScheme } = useTheme();
  const router = useRouter();
  // Chuyển sang onboarding đúng một lần (BR-120); `initialRoute` thiếu coi như '/(tabs)'.
  const redirectedRef = useRef(false);

  useEffect(() => {
    // Khởi tạo lại (vd. sau "Xoá toàn bộ dữ liệu", US20): cho phép chuyển sang onboarding thêm một lần nữa.
    if (bootstrap.status === 'loading') redirectedRef.current = false;
    if (bootstrap.status === 'ready' && bootstrap.initialRoute === '/onboarding' && !redirectedRef.current) {
      redirectedRef.current = true;
      router.replace('/onboarding');
    }
  }, [bootstrap.status, bootstrap.initialRoute, router]);

  // Giữ router trong ref để effect bên dưới chỉ chạy lại khi bootstrap đổi trạng thái (không đăng ký lại listener).
  const routerRef = useRef(router);
  routerRef.current = router;

  // Mở app xong: làm mới lịch nhắc cuộn 7 ngày (AC10, ADR-04) và mở màn ghi khoản khi chạm thông báo (AC8).
  useEffect(() => {
    if (bootstrap.status !== 'ready') return;
    void syncReminders().catch(() => {});
    return subscribeReminderTap((target) => {
      // Thông báo vay mượn mở /debts, định kỳ mở /recurring; thiếu target giữ nguyên /add (tương thích US05/US09a).
      const route = target === '/debts' || target === '/recurring' || target === '/add' ? target : '/add';
      routerRef.current.push(route);
    });
  }, [bootstrap.status]);

  // Splash chỉ hiện trong lúc đang khởi tạo. Lỗi (AC17) thì vào thẳng Home với trạng thái lỗi + "Thử lại".
  // Chữ và icon thanh hệ thống tương phản với nền; môi trường test không có `StatusBar`.
  const statusBar = StatusBar ? (
    <StatusBar barStyle={resolvedScheme === 'dark' ? 'light-content' : 'dark-content'} />
  ) : null;

  if (bootstrap.status === 'loading') {
    return (
      <>
        {statusBar}
        <SplashScreen />
      </>
    );
  }

  return (
    <BootstrapContext.Provider value={bootstrap}>
      {statusBar}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bgPage } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        <Stack.Screen name="add" options={{ presentation: 'modal' }} />
        <Stack.Screen name="edit/[id]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="onboarding-budget" options={{ headerShown: false }} />
        <Stack.Screen name="settings" />
        <Stack.Screen name="trial-info" />
        <Stack.Screen name="privacy" />
        <Stack.Screen name="about" />
        <Stack.Screen name="history" />
        <Stack.Screen name="backup" />
        <Stack.Screen name="report-category" />
        <Stack.Screen name="delete-all-data" />
        <Stack.Screen name="recurring/index" />
        <Stack.Screen name="recurring/form" />
        <Stack.Screen name="goals/index" />
        <Stack.Screen name="goals/form" />
        <Stack.Screen name="goals/[id]" />
        <Stack.Screen name="groups/index" />
        <Stack.Screen name="groups/form" />
        <Stack.Screen name="groups/[id]" />
        <Stack.Screen name="groups/settle" />
        <Stack.Screen name="categories/index" />
        <Stack.Screen name="categories/form" />
        <Stack.Screen name="category-budgets/index" />
        <Stack.Screen name="debts/index" />
        <Stack.Screen name="debts/form" />
        <Stack.Screen name="debts/[id]" />
        <Stack.Screen name="wallets/index" />
        <Stack.Screen name="wallets/form" />
        <Stack.Screen name="wallets/[id]" />
      </Stack>
    </BootstrapContext.Provider>
  );
}
