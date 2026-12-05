import type { Wallet } from '@/types';

/** US13b: hàm thuần cho chuyển tiền giữa ví và đối chiếu số dư. Không đọc DB, không đọc giờ máy. */

export type TransferErrorCode =
  | 'ERR_TRANSFER_SAME_WALLET'
  | 'ERR_WALLET_NOT_FOUND'
  | 'ERR_WALLET_ARCHIVED'
  | 'ERR_WALLET_HAS_TRANSACTIONS'
  | 'ERR_WALLET_HAS_BALANCE'
  | 'ERR_WALLET_LAST_ACTIVE'
  | 'ERR_NAME_DUPLICATE';

/** Lỗi nghiệp vụ ví/chuyển tiền: `message` và `code` đều là mã lỗi; mô tả cho người dùng nằm ở `detail`. */
export class WalletError extends Error {
  constructor(
    public readonly code: TransferErrorCode,
    public readonly detail?: string,
  ) {
    super(code);
    this.name = 'WalletError';
  }
}

export type CrossBudgetKind = 'OUT_OF_BUDGET' | 'INTO_BUDGET' | 'INTERNAL';

/**
 * BR-32/BR-33: chuyển từ ví trong ngân sách sang ví ngoài → `OUT_OF_BUDGET` (trừ quỹ); ngược lại → `INTO_BUDGET`
 * (cộng quỹ); cùng phía → `INTERNAL` (không đổi quỹ).
 */
export function isCrossBudgetTransfer(
  fromWallet: Pick<Wallet, 'includeInBudget'>,
  toWallet: Pick<Wallet, 'includeInBudget'>,
): CrossBudgetKind {
  if (fromWallet.includeInBudget && !toWallet.includeInBudget) return 'OUT_OF_BUDGET';
  if (!fromWallet.includeInBudget && toWallet.includeInBudget) return 'INTO_BUDGET';
  return 'INTERNAL';
}

/** Chênh lệch cần ghi `ADJUSTMENT` để số dư trên app bằng số dư thực tế. */
export function computeReconcileDelta(currentBalance: number, actualBalance: number): number {
  return actualBalance - currentBalance;
}

/** BR-02: tiêu đề chuyển tiền, không có dấu `+/−`. */
export function formatTransferTitle(fromWalletName: string, toWalletName: string): string {
  return `${fromWalletName} → ${toWalletName}`;
}
