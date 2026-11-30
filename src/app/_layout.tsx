import { Stack } from 'expo-router';
import { BootstrapContext } from '@/hooks/BootstrapContext';
import { useAppBootstrap } from '@/hooks/useAppBootstrap';
import { SplashScreen } from '@/screens/SplashScreen';
import { colors } from '@/theme/colors';

export default function RootLayout() {
  const bootstrap = useAppBootstrap();

  // Splash chỉ hiện trong lúc đang khởi tạo. Lỗi (AC17) thì vào thẳng Home với trạng thái lỗi + "Thử lại".
  if (bootstrap.status === 'loading') return <SplashScreen />;

  return (
    <BootstrapContext.Provider value={bootstrap}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bgPage } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="add" options={{ presentation: 'modal' }} />
        <Stack.Screen name="onboarding-budget" options={{ headerShown: false }} />
        <Stack.Screen name="settings" />
        <Stack.Screen name="trial-info" />
      </Stack>
    </BootstrapContext.Provider>
  );
}
