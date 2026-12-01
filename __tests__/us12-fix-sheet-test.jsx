import { JSDOM } from 'jsdom';
import { act } from 'react';
import { DebtPaymentSheet } from '@/components/DebtPaymentSheet';

jest.mock('react-native', () => ({
  Modal: ({ visible, children }) => (visible ? <div role="dialog">{children}</div> : null),
  StyleSheet: { create: (styles) => styles, hairlineWidth: 1 },
  View: ({ accessibilityLabel, children }) => <div aria-label={accessibilityLabel}>{children}</div>,
  ScrollView: ({ children }) => <div>{children}</div>,
  Text: ({ children }) => <span>{children}</span>,
  Pressable: ({ accessibilityLabel, children, disabled, onPress }) => (
    <button aria-label={accessibilityLabel} disabled={disabled} onClick={onPress}>
      {children}
    </button>
  ),
}));

let dom;
let createRoot;
let container;
let root;

beforeAll(() => {
  dom = new JSDOM();
  globalThis.document = dom.window.document;
  ({ createRoot } = jest.requireActual('react-dom/client'));
});

afterAll(() => {
  dom.window.close();
  delete globalThis.document;
});

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

function button(label) {
  const match = container.querySelector(`button[aria-label="${label}"]`);
  if (!match) throw new Error(`Không tìm thấy nút ${label}`);
  return match;
}

async function press(label) {
  await act(async () => button(label).click());
}

async function type(digits) {
  for (const digit of digits) await press(digit);
}

function renderSheet(onSubmit, remainingAmount = 500000) {
  return act(async () =>
    root.render(<DebtPaymentSheet visible remainingAmount={remainingAmount} onSubmit={onSubmit} onClose={() => {}} />),
  );
}

test('lỗi ERR_DEBT_OVERPAY do dữ liệu đổi đồng thời khoá nút Lưu cho tới khi đổi số tiền', async () => {
  const onSubmit = jest.fn().mockRejectedValue({ code: 'ERR_DEBT_OVERPAY', detail: 'Chỉ còn nợ 300.000đ' });
  await renderSheet(onSubmit);

  await type('350000');
  expect(button('Lưu').disabled).toBe(false);
  await press('Lưu');

  expect(onSubmit).toHaveBeenCalledTimes(1);
  expect(container.textContent).toContain('Chỉ còn nợ 300.000đ');
  expect(button('Lưu').disabled).toBe(true);

  // Bấm lại không gọi thêm lần nào.
  await press('Lưu');
  expect(onSubmit).toHaveBeenCalledTimes(1);

  // Đổi số tiền (xoá lùi thành 35.000đ) thì mở khoá lại.
  await press('Xoá lùi');
  expect(button('Lưu').disabled).toBe(false);
});

test('lỗi lưu thông thường vẫn cho bấm Lưu lại để thử lại', async () => {
  const onSubmit = jest.fn().mockRejectedValueOnce(new Error('io')).mockResolvedValue(undefined);
  await renderSheet(onSubmit);

  await type('100000');
  await press('Lưu');
  expect(container.textContent).toContain('Chưa lưu được. Thử lại.');
  expect(button('Lưu').disabled).toBe(false);

  await press('Lưu');
  expect(onSubmit).toHaveBeenCalledTimes(2);
});

test('ở 99.999.999đ gặp ERR_DEBT_OVERPAY: phím 0 bị từ chối vẫn khoá Lưu, xoá lùi mới mở khoá', async () => {
  const onSubmit = jest.fn().mockRejectedValue({ code: 'ERR_DEBT_OVERPAY', detail: 'Chỉ còn nợ 300.000đ' });
  await renderSheet(onSubmit, 99999999);

  await type('99999999');
  expect(button('Lưu').disabled).toBe(false);
  await press('Lưu');
  expect(button('Lưu').disabled).toBe(true);

  // Số tiền không đổi (vượt trần) thì khoá phải được giữ.
  await press('0');
  expect(button('Lưu').disabled).toBe(true);
  expect(onSubmit).toHaveBeenCalledTimes(1);

  // Số tiền thực sự đổi thì mở khoá.
  await press('Xoá lùi');
  expect(button('Lưu').disabled).toBe(false);
});
