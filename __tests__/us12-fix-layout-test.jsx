import { JSDOM } from 'jsdom';
import { act } from 'react';
import RootLayout from '@/app/_layout';
import { subscribeReminderTap } from '@/reminder/scheduler';

const mockPush = jest.fn();

jest.mock('react-native', () => ({
  AppState: { addEventListener: jest.fn(() => ({ remove: jest.fn() })) },
  StyleSheet: { create: (styles) => styles, hairlineWidth: 1 },
  View: ({ children }) => <div>{children}</div>,
  Text: ({ children }) => <span>{children}</span>,
}));
jest.mock('@/reminder/scheduler', () => ({
  syncReminders: jest.fn().mockResolvedValue(undefined),
  subscribeReminderTap: jest.fn(() => () => {}),
}));
jest.mock('@/hooks/useAppBootstrap', () => ({
  useAppBootstrap: () => ({ status: 'ready', initialRoute: '/' }),
}));
jest.mock('expo-router', () => {
  const Stack = ({ children }) => <div>{children}</div>;
  Stack.Screen = () => null;
  return { Stack, useRouter: () => ({ push: mockPush, replace: jest.fn() }) };
});
jest.mock('@/screens/SplashScreen', () => ({ SplashScreen: () => null }));

let dom;
let createRoot;
let root;
let container;

beforeAll(() => {
  dom = new JSDOM();
  globalThis.document = dom.window.document;
  ({ createRoot } = jest.requireActual('react-dom/client'));
});

afterAll(() => {
  dom.window.close();
  delete globalThis.document;
});

beforeEach(async () => {
  mockPush.mockClear();
  subscribeReminderTap.mockClear();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(<RootLayout />));
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

function tap(target) {
  const handler = subscribeReminderTap.mock.calls.at(-1)[0];
  handler(target);
}

test('chạm thông báo vay mượn mở /debts', () => {
  tap('/debts');
  expect(mockPush).toHaveBeenCalledWith('/debts');
});

test('chạm thông báo định kỳ mở /recurring', () => {
  tap('/recurring');
  expect(mockPush).toHaveBeenCalledWith('/recurring');
});

test('thiếu hoặc lạ target thì mở /add (tương thích US05/US09a)', () => {
  tap(undefined);
  tap('/khong-ton-tai');
  tap('/add');
  expect(mockPush.mock.calls).toEqual([['/add'], ['/add'], ['/add']]);
});
