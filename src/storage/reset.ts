import { getDb } from './db';
import { DEFAULT_WALLET_ID, SEED_DEFAULT_WALLET_SQL, SEED_SYSTEM_CATEGORIES_SQL } from './migrations';

/**
 * BR-129 & EC-13: xoá toàn bộ dữ liệu người dùng nguyên tử trong `withTransactionAsync`.
 * Nếu bất kỳ bước nào lỗi, SQLite rollback toàn bộ và dữ liệu cũ còn nguyên vẹn.
 */
export async function deleteAllData(): Promise<void> {
  const db = getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM transaction_splits');
    await db.runAsync('DELETE FROM transactions');
    await db.runAsync('DELETE FROM monthly_budgets');
    await db.runAsync('DELETE FROM settings');
    await db.runAsync('INSERT INTO settings (id) VALUES (1)');
    await db.runAsync('DELETE FROM app_meta');
    await db.runAsync('DELETE FROM backup_records');
    await db.runAsync('DELETE FROM transaction_tags');
    await db.runAsync('DELETE FROM tags');
    await db.runAsync('DELETE FROM recurring_occurrences');
    await db.runAsync('DELETE FROM recurring_rules');
    await db.runAsync('DELETE FROM goal_contributions');
    await db.runAsync('DELETE FROM savings_goals');
    // US15: xoá cả dữ liệu chia tiền nhóm trong cùng một transaction.
    await db.runAsync('DELETE FROM settlements');
    await db.runAsync('DELETE FROM split_shares');
    await db.runAsync('DELETE FROM split_expenses');
    await db.runAsync('DELETE FROM split_members');
    await db.runAsync('DELETE FROM split_groups');
    // US23 + US14: xoá hạn mức, lịch sử gộp và mọi danh mục, rồi seed lại 7 danh mục hệ thống trong cùng transaction.
    await db.runAsync('DELETE FROM category_budgets');
    await db.runAsync('DELETE FROM category_merges');
    await db.runAsync('DELETE FROM categories');
    await db.execAsync(SEED_SYSTEM_CATEGORIES_SQL);
    // US12: xoá cả khoản vay mượn và các lần trả trong cùng một transaction.
    await db.runAsync('DELETE FROM debt_payments');
    await db.runAsync('DELETE FROM debts');
    // US13a: xoá mọi ví, seed lại ví mặc định và trỏ settings về ví đó trong cùng transaction.
    await db.runAsync('DELETE FROM wallets');
    await db.execAsync(SEED_DEFAULT_WALLET_SQL);
    await db.runAsync('UPDATE settings SET default_wallet_id = ? WHERE id = 1', [DEFAULT_WALLET_ID]);
  });
}
