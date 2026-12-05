import {
  WalletError,
  computeReconcileDelta,
  formatTransferTitle,
  isCrossBudgetTransfer,
} from '@/logic/transfers';

describe('isCrossBudgetTransfer (BR-32, BR-33)', () => {
  test.each([
    [true, false, 'OUT_OF_BUDGET'],
    [false, true, 'INTO_BUDGET'],
    [true, true, 'INTERNAL'],
    [false, false, 'INTERNAL'],
  ] as const)('từ includeInBudget=%p sang %p → %s', (from, to, expected) => {
    expect(isCrossBudgetTransfer({ includeInBudget: from }, { includeInBudget: to })).toBe(expected);
  });
});

describe('computeReconcileDelta', () => {
  test('chênh lệch = thực tế − trên app (dương, âm, 0, số dư âm)', () => {
    expect(computeReconcileDelta(1_200_000, 1_150_000)).toBe(-50_000);
    expect(computeReconcileDelta(1_200_000, 1_250_000)).toBe(50_000);
    expect(computeReconcileDelta(300_000, 300_000)).toBe(0);
    expect(computeReconcileDelta(-20_000, 0)).toBe(20_000);
    expect(computeReconcileDelta(0, -20_000)).toBe(-20_000);
  });
});

describe('formatTransferTitle (BR-02)', () => {
  test('"<Từ ví> → <Đến ví>", không có dấu +/−', () => {
    const title = formatTransferTitle('Ví chính', 'MoMo');
    expect(title).toBe('Ví chính → MoMo');
    expect(title).not.toMatch(/[+−-]/);
  });
});

describe('WalletError', () => {
  test('code và message đều là mã lỗi, là Error', () => {
    const error = new WalletError('ERR_TRANSFER_SAME_WALLET', 'Chọn hai ví khác nhau');
    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe('ERR_TRANSFER_SAME_WALLET');
    expect(error.message).toBe('ERR_TRANSFER_SAME_WALLET');
    expect(error.detail).toBe('Chọn hai ví khác nhau');
  });
});
