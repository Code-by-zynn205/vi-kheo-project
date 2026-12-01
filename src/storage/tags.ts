import { randomUUID } from 'expo-crypto';
import {
  MAX_TAGS_PER_TRANSACTION,
  TAG_COLOR_KEYS,
  normalizeTagName,
  type TagErrorCode,
} from '@/logic/tagSearch';
import type { Tag, TagColorKey, Transaction } from '@/types';
import { getDb } from './db';
import { listTransactions } from './transactions';

interface TagRow {
  id: string;
  name: string;
  normalized_name: string;
  color: TagColorKey;
  created_at: string;
}

const TAG_COLUMNS = 'id, name, normalized_name, color, created_at';

export class TagStorageError extends Error {
  constructor(
    public readonly code: TagErrorCode,
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'TagStorageError';
  }
}

const ERROR_MESSAGES: Record<TagErrorCode, string> = {
  ERR_TAG_EMPTY: 'Nhập tên nhãn',
  ERR_TAG_TOO_LONG: 'Tên nhãn tối đa 20 ký tự',
  ERR_NAME_DUPLICATE: 'Tên này đã có',
  ERR_TAG_LIMIT: 'Tối đa 5 nhãn mỗi khoản',
};

function toTag(row: TagRow): Tag {
  return {
    id: row.id,
    name: row.name,
    normalizedName: row.normalized_name,
    color: row.color,
    createdAt: row.created_at,
  };
}

/** AC1, TG2: chuẩn hoá tên, chặn trùng không phân biệt hoa/thường và dấu (kiểm trước, đồng thời bắt UNIQUE của SQLite). */
export async function createTag(
  rawName: string,
  options: { color?: TagColorKey; now?: Date; newId?: () => string } = {},
): Promise<Tag> {
  const normalized = normalizeTagName(rawName);
  if (!normalized.ok) throw new TagStorageError(normalized.code, ERROR_MESSAGES[normalized.code]);

  const db = getDb();
  const duplicate = () => new TagStorageError('ERR_NAME_DUPLICATE', ERROR_MESSAGES.ERR_NAME_DUPLICATE);
  const existing = await db.getFirstAsync<{ id: string }>('SELECT id FROM tags WHERE normalized_name = ?', [
    normalized.normalizedName,
  ]);
  if (existing) throw duplicate();

  let color = options.color;
  if (!color) {
    const row = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM tags');
    color = TAG_COLOR_KEYS[(row?.count ?? 0) % TAG_COLOR_KEYS.length];
  }

  const tag: Tag = {
    id: (options.newId ?? randomUUID)(),
    name: normalized.name,
    normalizedName: normalized.normalizedName,
    color,
    createdAt: (options.now ?? new Date()).toISOString(),
  };
  try {
    await db.runAsync(`INSERT INTO tags (${TAG_COLUMNS}) VALUES (?, ?, ?, ?, ?)`, [
      tag.id,
      tag.name,
      tag.normalizedName,
      tag.color,
      tag.createdAt,
    ]);
  } catch (error) {
    if (error instanceof Error && /UNIQUE constraint failed/i.test(error.message)) throw duplicate();
    throw error;
  }
  return tag;
}

export async function listTags(): Promise<Tag[]> {
  const rows = await getDb().getAllAsync<TagRow>(`SELECT ${TAG_COLUMNS} FROM tags ORDER BY created_at DESC, name ASC`);
  return rows.map(toTag);
}

export async function deleteTag(id: string): Promise<void> {
  const db = getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM transaction_tags WHERE tag_id = ?', [id]);
    await db.runAsync('DELETE FROM tags WHERE id = ?', [id]);
  });
}

/** AC2: khử trùng, chặn quá 5 nhãn; thay toàn bộ nhãn của khoản nguyên tử. */
export async function setTransactionTags(transactionId: string, tagIds: readonly string[]): Promise<void> {
  const uniqueIds = [...new Set(tagIds)];
  if (uniqueIds.length > MAX_TAGS_PER_TRANSACTION) {
    throw new TagStorageError('ERR_TAG_LIMIT', ERROR_MESSAGES.ERR_TAG_LIMIT);
  }
  const db = getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM transaction_tags WHERE transaction_id = ?', [transactionId]);
    for (const tagId of uniqueIds) {
      await db.runAsync('INSERT INTO transaction_tags (transaction_id, tag_id) VALUES (?, ?)', [transactionId, tagId]);
    }
  });
}

export async function getTransactionTags(transactionId: string): Promise<Tag[]> {
  const rows = await getDb().getAllAsync<TagRow>(
    `SELECT t.id, t.name, t.normalized_name, t.color, t.created_at
     FROM tags t JOIN transaction_tags tt ON tt.tag_id = t.id
     WHERE tt.transaction_id = ?
     ORDER BY t.created_at ASC, t.name ASC`,
    [transactionId],
  );
  return rows.map(toTag);
}

// Giữ dưới giới hạn biến SQLite (999) khi gom nhiều id vào `IN (...)`.
const IN_CHUNK_SIZE = 500;

export async function listTagsByTransactions(transactionIds: readonly string[]): Promise<Record<string, Tag[]>> {
  const result: Record<string, Tag[]> = {};
  const ids = [...new Set(transactionIds)];
  if (ids.length === 0) return result;

  const db = getDb();
  for (let i = 0; i < ids.length; i += IN_CHUNK_SIZE) {
    const chunk = ids.slice(i, i + IN_CHUNK_SIZE);
    const rows = await db.getAllAsync<TagRow & { transaction_id: string }>(
      `SELECT tt.transaction_id AS transaction_id, t.id, t.name, t.normalized_name, t.color, t.created_at
       FROM transaction_tags tt JOIN tags t ON t.id = tt.tag_id
       WHERE tt.transaction_id IN (${chunk.map(() => '?').join(', ')})
       ORDER BY t.created_at ASC, t.name ASC`,
      chunk,
    );
    for (const row of rows) (result[row.transaction_id] ??= []).push(toTag(row));
  }
  return result;
}

/** Mọi khoản chưa xoá mềm (BR-91), dùng `listTransactions` sẵn có. */
export function listAllActiveTransactions(): Promise<Transaction[]> {
  return listTransactions('0000-01-01', '9999-12-31');
}
