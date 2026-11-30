import { useMemo, useRef } from 'react';
import { PanResponder, type GestureResponderHandlers } from 'react-native';

const SWIPE_DISTANCE = 60;

function isDownwardSwipe(dx: number, dy: number, minDistance: number): boolean {
  return dy > minDistance && Math.abs(dy) > Math.abs(dx);
}

/**
 * Cử chỉ vuốt dọc xuống để đóng sheet. Expo Router tắt `gestureEnabled` cho modal trên Android
 * nên AddExpenseScreen tự xử lý (AddExpenseScreen.md mục 3). Gắn `panHandlers` vào vùng đầu sheet.
 */
export function useSwipeDownToClose(onClose: () => void): GestureResponderHandlers {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  return useMemo(() => {
    // Môi trường không có PanResponder (test, web rút gọn): không có cử chỉ, nút X vẫn dùng được.
    if (typeof PanResponder?.create !== 'function') return {};
    return PanResponder.create({
      // Chỉ nhận cử chỉ khi kéo dọc xuống rõ ràng; chạm nút X và cuộn nội dung không bị ảnh hưởng.
      onMoveShouldSetPanResponder: (_event, { dx, dy }) => isDownwardSwipe(dx, dy, 10),
      onPanResponderRelease: (_event, { dx, dy }) => {
        if (isDownwardSwipe(dx, dy, SWIPE_DISTANCE)) onCloseRef.current();
      },
    }).panHandlers;
  }, []);
}
