/**
 * ============================================================================
 * format.js — Các hàm tiện ích định dạng tiền tệ & ngày tháng chuẩn Việt Nam
 * ============================================================================
 */

/**
 * Định dạng số tiền sang chuẩn VNĐ có dấu chấm phân cách hàng nghìn.
 * Ví dụ: 1500000 -> "1.500.000 đ"
 */
export function formatVND(amount) {
  // Ép kiểu an toàn về số; nếu null/undefined/NaN thì fallback về 0
  const num = Number(amount) || 0
  // Định dạng phân cách hàng nghìn theo chuẩn Việt Nam rồi nối đơn vị " đ"
  return new Intl.NumberFormat('vi-VN').format(num) + ' đ'
}

/**
 * Trả về ngày hôm nay theo giờ địa phương định dạng YYYY-MM-DD
 * (không dùng toISOString() vì UTC có thể lệch 1 ngày ở múi giờ UTC+7).
 */
export function getTodayISO() {
  const now = new Date()
  const year = now.getFullYear()
  // Tháng trong JS bắt đầu từ 0 nên cộng thêm 1 và đệm số 0 ở đầu cho đủ 2 chữ số
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * Tạo tiêu đề nhóm ngày trong Sổ giao dịch (VD: "Hôm nay, 12/12/2026", "Hôm qua, 11/12/2026").
 * @param {string} dateStr - Chuỗi ngày chuẩn YYYY-MM-DD từ database
 */
export function formatDateHeader(dateStr) {
  // Tính chuỗi ISO cho hôm nay và hôm qua theo giờ địa phương để so sánh trực tiếp
  const today = getTodayISO()
  const yesterdayDate = new Date()
  yesterdayDate.setDate(yesterdayDate.getDate() - 1)
  const yesterday = `${yesterdayDate.getFullYear()}-${String(yesterdayDate.getMonth() + 1).padStart(2, '0')}-${String(yesterdayDate.getDate()).padStart(2, '0')}`

  // Đảo chuỗi YYYY-MM-DD sang định dạng hiển thị DD/MM/YYYY quen thuộc tại Việt Nam
  const [y, m, d] = dateStr.split('-')
  const formatted = `${d}/${m}/${y}`

  // Gắn nhãn thân thiện nếu trùng hôm nay hoặc hôm qua; các ngày khác giữ nguyên DD/MM/YYYY
  if (dateStr === today) return `Hôm nay, ${formatted}`
  if (dateStr === yesterday) return `Hôm qua, ${formatted}`
  return formatted
}