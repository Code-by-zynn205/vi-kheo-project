import { ConfirmDialog } from './ConfirmDialog';

interface CategoryHideDialogProps {
  visible: boolean;
  /** Số giao dịch đang dùng danh mục (BR-41). */
  count: number;
  onHide: () => void;
  onCancel: () => void;
}

/** CategoryHideDialog (M13 / HasTransactions): không xoá được danh mục đã có giao dịch, đề nghị ẩn khỏi màn nhập. */
export function CategoryHideDialog({ visible, count, onHide, onCancel }: CategoryHideDialogProps) {
  return (
    <ConfirmDialog
      visible={visible}
      title={`Danh mục này đã có ${count} giao dịch`}
      message="Không thể xoá để giữ lịch sử báo cáo. Bạn có thể ẩn khỏi màn nhập."
      confirmLabel="Ẩn danh mục"
      cancelLabel="Để sau"
      confirmVariant="primary"
      onConfirm={onHide}
      onCancel={onCancel}
    />
  );
}
