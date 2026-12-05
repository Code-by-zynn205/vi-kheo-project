/**
 * US25: phản hồi một lần từ `EditTransactionSheet` về `ReportCategoryDetailScreen`.
 * Sheet vẫn `router.back()` (giữ nguyên stack và tham số danh mục/kỳ), nên kết quả sửa/xoá đi qua bộ nhớ chứ không qua params.
 */
export type ReportDetailFeedback = { type: 'edited' } | { type: 'deleted'; id: string; amount: number };

let pending: ReportDetailFeedback | null = null;

export function setReportDetailFeedback(feedback: ReportDetailFeedback): void {
  pending = feedback;
}

/** Lấy rồi xoá phản hồi đang chờ; không có thì `null`. */
export function consumeReportDetailFeedback(): ReportDetailFeedback | null {
  const feedback = pending;
  pending = null;
  return feedback;
}
