import { startRoute } from '@/logic/startRoute';
import type { Settings } from '@/types';

describe('startRoute (BR-120)', () => {
  test('onboardingDoneAt = null → /onboarding', () => {
    expect(startRoute({ onboardingDoneAt: null })).toBe('/onboarding');
  });

  test('onboardingDoneAt có giá trị → /(tabs)', () => {
    expect(startRoute({ onboardingDoneAt: '2026-12-01T08:00:00.000Z' })).toBe('/(tabs)');
  });

  test('chấp nhận cả Settings đầy đủ (Pick<Settings, onboardingDoneAt>)', () => {
    const settings: Settings = {
      reminderEnabled: false,
      reminderTime: '21:00',
      weekStartsOn: 'MONDAY',
      onboardingDoneAt: null,
      reminderInviteShownAt: null,
    };
    expect(startRoute(settings)).toBe('/onboarding');
  });
});
