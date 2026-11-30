import type { Settings } from '@/types';

export type StartRoute = '/onboarding' | '/(tabs)';

/** Màn hình khởi động: chưa xong onboarding → '/onboarding', ngược lại → '/(tabs)' (BR-120). */
export function startRoute(settings: Pick<Settings, 'onboardingDoneAt'>): StartRoute {
  return settings.onboardingDoneAt === null ? '/onboarding' : '/(tabs)';
}
