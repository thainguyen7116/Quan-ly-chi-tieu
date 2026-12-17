/**
 * API TỔNG QUAN & BIỂU ĐỒ BÁO CÁO (/api/dashboard)
 * ------------------------------------------------------------
 * Cung cấp dữ liệu cho trang Dashboard:
 * - GET /api/dashboard/summary?month=&year= -> trả về 1 gói dữ liệu duy nhất gồm:
 *     1. KPI: tổng số dư toàn bộ ví, tổng Thu & tổng Chi tháng (loại trừ chuyển ví `transfer`)
 *     2. Cơ cấu chi tiêu theo danh mục (cho biểu đồ tròn PieChart)
 *     3. 5 giao dịch gần nhất trong tháng
 *     4. Top 3 ngân sách sát/vượt hạn mức nhất trong tháng
 * - GET /api/dashboard/trends?months=6 -> tổng Thu / Chi của 6 tháng gần nhất (cho biểu đồ cột)
 */

// ============================================================
// KHỞI TẠO MODULE & MIDDLEWARE CHUNG
// ============================================================
const express = require('express')
const { db } = require('../db')
const authMiddleware = require('../middleware/auth')
const budgetsRouter = require('./budgets')

const router = express.Router()
// Toàn bộ endpoint báo cáo Dashboard đều yêu cầu đăng nhập để chỉ thống kê dữ liệu của `req.user.id`
router.use(authMiddleware)

// ============================================================
// ENDPOINT 1: TỔNG HỢP DASHBOARD THEO THÁNG
// ============================================================

// GET /api/dashboard/summary?month=&year= - Trả trọn bộ dữ liệu cho trang Tổng quan trong 1 lần gọi API
router.get('/summary', async (req, res, next) => {
  try {
    // Bước 1: Xác định tháng/năm cần xem báo cáo (mặc định lấy tháng/năm hiện tại nếu query không truyền)
    const now = new Date()
    const month = parseInt(req.query.month, 10) || now.getMonth() + 1
    const year = parseInt(req.query.year, 10) || now.getFullYear()
    // Định dạng `YYYY-MM` dùng để lọc giao dịch theo tháng bằng `strftime('%Y-%m', transaction_date)`
    const ym = `${year}-${String(month).padStart(2, '0')}`

    // Tự động nạp các ngân sách tháng đang bật lặp lại trước khi thống kê Top 3 ngân sách
    await budgetsRouter.materializeRecurringMonthly(req.user.id, month, year)

    // Bước 2: Chạy song song 6 truy vấn đọc độc lập bằng Promise.all để giảm từ 6 vòng mạng xuống còn 1 vòng khi dùng Turso Cloud
    const [
      balanceRow,
      incomeExpenseRow,
      rawCategories,
      recentTransactions,
      rawBudgets,
      budgetLimitRow,
    ] = await Promise.all([
      // KPI 1: Tổng số dư toàn bộ ví đang hoạt động (`is_archived = 0`)
      db
        .prepare('SELECT COALESCE(SUM(balance), 0) AS totalBalance FROM wallets WHERE user_id = ? AND is_archived = 0')
        .get(req.user.id),

      // KPI 2: Tổng Thu (`income`) và tổng Chi (`expense`) trong tháng `ym` (tự loại `transfer`)
      db
        .prepare(
          `SELECT
             COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS totalIncome,
             COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS totalExpense
           FROM transactions
           WHERE user_id = ? AND strftime('%Y-%m', transaction_date) = ?`
        )
        .get(req.user.id, ym),

      // Cơ cấu chi tiêu theo danh mục (PieChart)
      db
        .prepare(
          `SELECT
             t.category_id,
             COALESCE(c.name, 'Khác') AS name,
             COALESCE(c.color, '#64748B') AS color,
             COALESCE(c.icon, 'tag') AS icon,
             SUM(t.amount) AS value
           FROM transactions t
           LEFT JOIN categories c ON t.category_id = c.id
           WHERE t.user_id = ? AND t.type = 'expense' AND strftime('%Y-%m', t.transaction_date) = ?
           GROUP BY t.category_id
           ORDER BY value DESC`
        )
        .all(req.user.id, ym),

      // 5 giao dịch gần nhất trong tháng
      db
        .prepare(
          `SELECT t.*,
                  w.name AS wallet_name,
                  c.name AS category_name, c.icon AS category_icon, c.color AS category_color
           FROM transactions t
           JOIN wallets w ON t.wallet_id = w.id
           LEFT JOIN categories c ON t.category_id = c.id
           WHERE t.user_id = ? AND strftime('%Y-%m', t.transaction_date) = ?
           ORDER BY t.transaction_date DESC, t.id DESC
           LIMIT 5`
        )
        .all(req.user.id, ym),

      // Top 3 ngân sách sát/vượt hạn mức nhất trong tháng
      db
        .prepare(
          `SELECT
             b.id,
             b.amount_limit,
             c.name AS category_name,
             c.icon AS category_icon,
             c.color AS category_color,
             COALESCE(SUM(t.amount), 0) AS spent
           FROM budgets b
           JOIN categories c ON b.category_id = c.id
           LEFT JOIN transactions t
             ON t.category_id = b.category_id
             AND t.user_id = b.user_id
             AND t.type = 'expense'
             AND strftime('%Y-%m', t.transaction_date) = ?
           WHERE b.user_id = ? AND b.month = ? AND b.year = ?
           GROUP BY b.id
           ORDER BY (CAST(COALESCE(SUM(t.amount), 0) AS REAL) / b.amount_limit) DESC
           LIMIT 3`
        )
        .all(ym, req.user.id, month, year),

      // Tổng hạn mức kế hoạch tháng để đối chiếu vượt thu nhập / vượt số dư
      db
        .prepare('SELECT COALESCE(SUM(amount_limit), 0) AS totalBudgetLimit FROM budgets WHERE user_id = ? AND month = ? AND year = ?')
        .get(req.user.id, month, year),
    ])

    const totalBalance = Number(balanceRow?.totalBalance || 0)
    const totalIncome = Number(incomeExpenseRow?.totalIncome || 0)
    const totalExpense = Number(incomeExpenseRow?.totalExpense || 0)
    const totalBudgetLimit = Number(budgetLimitRow?.totalBudgetLimit || 0)

    // Tính tỷ trọng phần trăm (%) của từng danh mục trên tổng chi tháng (`totalExpense`), làm tròn 1 chữ số thập phân
    const expenseByCategory = rawCategories.map((item) => ({
      ...item,
      percentage: totalExpense > 0 ? Math.round((item.value / totalExpense) * 1000) / 10 : 0,
    }))

    // Cờ cảnh báo mức kế hoạch tổng tháng (đồng bộ quy tắc với API `/api/budgets`)
    const planOverIncome = totalIncome > 0 && totalBudgetLimit > totalIncome
    const planExceedsBalance = totalIncome === 0 && totalBalance > 0 && totalBudgetLimit > totalBalance

    // Tính % tiến độ và gắn nhãn trạng thái cảnh báo cho từng mục trong Top 3 ngân sách
    // Thứ tự ưu tiên trạng thái: exceeded (>= 100%) > over_income > over_balance > warning (>= 70%) > plan_warning > safe
    const topBudgets = rawBudgets.map((row) => {
      const percentage = Math.round((row.spent / row.amount_limit) * 1000) / 10
      const exceedsIncome = totalIncome > 0 && row.amount_limit > totalIncome
      const exceedsBalance = totalIncome === 0 && totalBalance > 0 && row.amount_limit > totalBalance

      let status = 'safe'
      if (percentage >= 100) status = 'exceeded'
      else if (exceedsIncome) status = 'over_income'
      else if (exceedsBalance) status = 'over_balance'
      else if (percentage >= 70) status = 'warning'
      else if (planOverIncome || planExceedsBalance) status = 'plan_warning'

      return { ...row, percentage, status, exceedsIncome, exceedsBalance }
    })

    // Bước 7: Gói toàn bộ kết quả Dashboard vào một response duy nhất trả về frontend
    res.json({
      success: true,
      data: {
        month,
        year,
        kpi: { totalBalance, totalIncome, totalExpense },
        expenseByCategory,
        recentTransactions,
        topBudgets,
      },
    })
  } catch (err) {
    next(err)
  }
})

// ============================================================
// ENDPOINT 2: XU HƯỚNG THU / CHI NHIỀU THÁNG GẦN NHẤT
// ============================================================

// GET /api/dashboard/trends?months=6 - Lấy dữ liệu biểu đồ cột so sánh Thu / Chi theo từng tháng
router.get('/trends', async (req, res, next) => {
  try {
    // Bước 1: Chuẩn hóa số tháng cần thống kê (mặc định 6 tháng, giới hạn trong khoảng 1..12 tháng)
    const monthsCount = Math.min(12, Math.max(1, parseInt(req.query.months, 10) || 6))
    const now = new Date()

    // Bước 2: Xây dựng khung mảng liên tiếp `monthsCount` tháng gần nhất theo thứ tự từ cũ -> mới (kết thúc ở tháng hiện tại)
    // Dùng ngày `1` (`new Date(year, month - i, 1)`) để tránh lỗi nhảy tháng khi hôm nay là ngày 29/30/31
    // Mục đích tạo khung trước là đảm bảo các tháng không có giao dịch nào vẫn xuất hiện trên biểu đồ với giá trị 0
    const monthKeys = []
    for (let i = monthsCount - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const y = d.getFullYear()
      const m = d.getMonth() + 1
      monthKeys.push({
        ym: `${y}-${String(m).padStart(2, '0')}`,
        label: `T${m}/${y}`,
      })
    }

    // Bước 3: Truy vấn SQL gom nhóm tổng Thu & tổng Chi theo từng tháng tính từ tháng đầu tiên (`startYm`) trở về sau
    // Giao dịch `transfer` không khớp 2 nhánh CASE nên tự động không cộng vào `income` hay `expense`
    const startYm = monthKeys[0].ym
    const rows = await db
      .prepare(
        `SELECT
           strftime('%Y-%m', transaction_date) AS ym,
           COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS income,
           COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS expense
         FROM transactions
         WHERE user_id = ? AND strftime('%Y-%m', transaction_date) >= ?
         GROUP BY ym
         ORDER BY ym ASC`
      )
      .all(req.user.id, startYm)

    // Bước 4: Đưa kết quả SQL sang bảng tra cứu nhanh theo khóa `ym` (O(1)) rồi ghép vào khung `monthKeys`
    // Tháng nào không có dữ liệu trong `mapByYm` sẽ tự động được điền `income: 0, expense: 0`
    const mapByYm = Object.fromEntries(rows.map((r) => [r.ym, r]))
    const trends = monthKeys.map((item) => ({
      month: item.label,
      ym: item.ym,
      income: mapByYm[item.ym]?.income || 0,
      expense: mapByYm[item.ym]?.expense || 0,
    }))

    // Bước 5: Trả mảng xu hướng đầy đủ các tháng về cho biểu đồ cột trên frontend
    res.json({ success: true, data: trends })
  } catch (err) {
    next(err)
  }
})

module.exports = router