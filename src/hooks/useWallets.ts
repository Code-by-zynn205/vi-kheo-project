import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatTransferTitle } from '@/logic/transfers';
import {
  DEFAULT_WALLET_ID,
  computeAllWalletBalances,
  computeTotalBudgetAssets,
  getBudgetWalletIdSet,
  isWalletType,
  walletIdOf,
} from '@/logic/wallets';
import { getSettings } from '@/storage/settings';
import { listAllActiveTransactions } from '@/storage/transactions';
import { listWallets } from '@/storage/wallets';
import type { Transaction, Wallet } from '@/types';

export const WALLET_LOAD_ERROR_TEXT = 'Không tải được dữ liệu. Thử lại.';

/** Mọi ví (kể cả đã lưu trữ), best-effort: lỗi đọc hoặc dòng không phải ví thì coi như không có. */
export async function readWalletsSafely(): Promise<Wallet[]> {
  try {
    const wallets = (await listWallets({ includeArchived: true })) ?? [];
    return wallets.filter((w) => typeof w?.id === 'string' && typeof w.name === 'string' && isWalletType(w.type));
  } catch {
    return [];
  }
}

/**
 * Id các ví tính vào ngân sách để đưa vào công thức hạn mức. `undefined` khi không có ví nào nằm ngoài ngân sách
 * (kết quả giống hệt công thức cũ) hoặc khi không đọc được ví.
 */
export function budgetWalletIdsOf(wallets: readonly Wallet[]): ReadonlySet<string> | undefined {
  return wallets.some((w) => !w.includeInBudget) ? getBudgetWalletIdSet(wallets) : undefined;
}

/** Tiêu đề "<Từ ví> → <Đến ví>" cho từng dòng chuyển tiền có đủ dòng đối ứng trong `transactions` (BR-02). */
export function buildTransferTitles(
  transactions: readonly Transaction[],
  wallets: readonly Wallet[],
): Record<string, string> {
  const byId = new Map(transactions.map((t) => [t.id, t]));
  const names = new Map(wallets.map((w) => [w.id, w.name]));
  const titles: Record<string, string> = {};
  for (const t of transactions) {
    if (t.type !== 'TRANSFER_OUT' && t.type !== 'TRANSFER_IN') continue;
    const peer = t.transferPeerId ? byId.get(t.transferPeerId) : undefined;
    if (!peer) continue;
    const [from, to] = t.type === 'TRANSFER_OUT' ? [t, peer] : [peer, t];
    const fromName = names.get(walletIdOf(from));
    const toName = names.get(walletIdOf(to));
    if (fromName !== undefined && toName !== undefined) titles[t.id] = formatTransferTitle(fromName, toName);
  }
  return titles;
}

const NO_WALLETS: Wallet[] = [];
const NO_TITLES: Record<string, string> = {};

/**
 * Tiêu đề chuyển tiền cho danh sách đang hiển thị (BR-02). Chỉ đọc ví khi `shown` thật sự có khoản chuyển tiền;
 * tên hai ví được ghép từ `source` (danh sách đầy đủ, trước khi lọc) và đọc lại khi `source` được tải lại.
 */
export function useTransferTitles(
  shown: readonly Transaction[] | null,
  source: readonly Transaction[] | null,
): Record<string, string> {
  const needed = shown?.some((t) => t.type === 'TRANSFER_OUT' || t.type === 'TRANSFER_IN') ?? false;
  const [wallets, setWallets] = useState<Wallet[]>(NO_WALLETS);

  useEffect(() => {
    if (!needed) return undefined;
    let cancelled = false;
    void readWalletsSafely().then((rows) => {
      if (!cancelled) setWallets(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [needed, source]);

  return useMemo(
    () => (needed && source ? buildTransferTitles(source, wallets) : NO_TITLES),
    [needed, source, wallets],
  );
}

/** Danh sách chung (Home, Lịch sử): một lần chuyển tiền chỉ hiện một hàng (dòng ra). */
export function collapseTransferPairs(transactions: readonly Transaction[]): Transaction[] {
  const ids = new Set(transactions.map((t) => t.id));
  return transactions.filter(
    (t) => !(t.type === 'TRANSFER_IN' && t.transferPeerId != null && ids.has(t.transferPeerId)),
  );
}

export interface WalletData {
  /** Mọi ví, ví đang hoạt động đứng trước. */
  wallets: Wallet[];
  active: Wallet[];
  archived: Wallet[];
  transactions: Transaction[];
  balances: Record<string, number>;
  totalBudgetAssets: number;
  defaultWalletId: string;
  /** Chỉ còn đúng ví khởi tạo (chưa thêm ví nào) → gợi ý thêm ví. */
  onlySeedWallet: boolean;
}

export type WalletsState = { status: 'loading' } | { status: 'error' } | ({ status: 'ok' } & WalletData);

async function loadWalletData(): Promise<WalletData> {
  const [wallets, transactions, settings] = await Promise.all([
    listWallets({ includeArchived: true }),
    listAllActiveTransactions(),
    getSettings(),
  ]);
  const active = wallets.filter((w) => w.status === 'ACTIVE');
  const archived = wallets.filter((w) => w.status === 'ARCHIVED');
  return {
    wallets,
    active,
    archived,
    transactions,
    balances: computeAllWalletBalances(wallets, transactions),
    totalBudgetAssets: computeTotalBudgetAssets(wallets, transactions),
    defaultWalletId: settings?.defaultWalletId ?? DEFAULT_WALLET_ID,
    // Ví khởi tạo đã đổi tên hoặc đã có giao dịch vẫn là "chưa thêm ví nào".
    onlySeedWallet: wallets.length === 1 && wallets[0].id === DEFAULT_WALLET_ID,
  };
}

/** Ví, số dư động (BR-34) và ví mặc định; đọc lại mỗi lần màn lấy focus. */
export function useWallets(): WalletsState & { reload: () => void } {
  const [state, setState] = useState<WalletsState>({ status: 'loading' });
  // Chỉ nhận kết quả của lần đọc mới nhất.
  const requestId = useRef(0);

  const reload = useCallback(() => {
    const id = ++requestId.current;
    loadWalletData().then(
      (data) => {
        if (id === requestId.current) setState({ status: 'ok', ...data });
      },
      () => {
        if (id === requestId.current) setState({ status: 'error' });
      },
    );
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
      return () => {
        requestId.current += 1;
      };
    }, [reload]),
  );

  return { ...state, reload };
}
