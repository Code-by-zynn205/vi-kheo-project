import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { listCategories } from '@/storage/categories';
import type { Category } from '@/types';

/**
 * US23 AC4: danh sách danh mục (kể cả đã ẩn) để hiện đúng tên/icon của khoản cũ. Đọc lại mỗi lần màn lấy lại focus
 * (quay về từ màn quản lý danh mục); lỗi đọc thì giữ nguyên danh sách cũ, màn vẫn dùng được với 7 danh mục hệ thống.
 */
export function useCategoryList(): Category[] | undefined {
  const [categories, setCategories] = useState<Category[] | undefined>(undefined);
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        try {
          const list = await listCategories({ includeHidden: true });
          if (!cancelled) setCategories(list);
        } catch {
          // best-effort: bỏ qua
        }
      })();
      return () => {
        cancelled = true;
      };
    }, []),
  );
  return categories;
}
