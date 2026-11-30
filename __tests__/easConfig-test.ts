import { readFileSync } from 'fs';
import { join } from 'path';

// ADR-03 §6 / SPEC §3.1A–B: cấu hình build APK nội bộ cho bản dùng thử, không chứa khoá ký.
const root = join(__dirname, '..');
const readText = (file: string) => readFileSync(join(root, file), 'utf8');

describe('eas.json (ADR-03)', () => {
  const eas = JSON.parse(readText('eas.json'));

  test('profile preview build APK phân phối nội bộ', () => {
    expect(eas.build.preview.distribution).toBe('internal');
    expect(eas.build.preview.android.buildType).toBe('apk');
  });

  test('appVersionSource là local', () => {
    expect(eas.cli.appVersionSource).toBe('local');
  });

  test('không dùng credentialsSource local ở bất kỳ profile nào', () => {
    const raw = JSON.stringify(eas);
    expect(raw).not.toMatch(/"credentialsSource"\s*:\s*"local"/);
    for (const profile of Object.values<Record<string, any>>(eas.build)) {
      expect(profile.credentialsSource).not.toBe('local');
      expect(profile.android?.credentialsSource).not.toBe('local');
    }
  });
});

describe('app.json (SPEC §3.1B)', () => {
  const { expo } = JSON.parse(readText('app.json'));

  test('có android.package đúng định danh', () => {
    expect(expo.android.package).toBe('com.vikheo.app');
  });

  test('android.versionCode là số nguyên dương', () => {
    expect(Number.isInteger(expo.android.versionCode)).toBe(true);
    expect(expo.android.versionCode).toBeGreaterThanOrEqual(1);
  });

  test('giữ nguyên các khoá có sẵn của expo', () => {
    expect(expo.slug).toBe('vi-kheo');
    expect(expo.platforms).toEqual(['android']);
    expect(expo.plugins).toEqual(['expo-router', 'expo-sqlite']);
  });
});

describe('.gitignore chặn tệp bí mật (ADR-03 §7)', () => {
  const lines = readText('.gitignore')
    .split(/\r?\n/)
    .map((line) => line.trim());

  test.each(['credentials.json', '*.jks', '*.keystore', '.env'])('chặn %s', (pattern) => {
    expect(lines).toContain(pattern);
  });
});
