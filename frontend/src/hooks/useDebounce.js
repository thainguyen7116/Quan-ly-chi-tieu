/**
 * HOOK CHỐNG GỌI API LIÊN TỤC KHI GÕ TÌM KIẾM (Debounce)
 * Chỉ cập nhật giá trị sau khi người dùng ngừng gõ `delay` ms (mặc định 300ms),
 * giúp tránh bắn hàng chục request tìm kiếm lên backend mỗi lần nhấn phím.
 */
import { useEffect, useState } from 'react'

export function useDebounce(value, delay = 300) {
  // Lưu giá trị đã trễ nhịp, khởi tạo bằng giá trị đầu vào ban đầu
  const [debouncedValue, setDebouncedValue] = useState(value)

  useEffect(() => {
    // Hẹn giờ cập nhật `debouncedValue` sau `delay` ms kể từ lần thay đổi gần nhất
    const timer = setTimeout(() => setDebouncedValue(value), delay)
    // Hủy timer cũ nếu `value` tiếp tục thay đổi trước khi hết hạn (hoặc khi component unmount)
    return () => clearTimeout(timer)
  }, [value, delay])

  return debouncedValue
}