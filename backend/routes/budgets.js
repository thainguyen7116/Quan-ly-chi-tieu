/**
 * API KẾ HOẠCH NGÂN SÁCH THÁNG (/api/budgets)
 * ------------------------------------------------------------
 * Quản lý hạn mức chi tiêu theo từng danh mục trong từng tháng/năm:
 * - GET    /api/budgets?month=&year= -> trả danh sách ngân sách kèm số tiền thực tế đã chi
 *   (JOIN với `transactions`), gợi ý mức chi mỗi ngày, và đối chiếu tổng kế hoạch với
 *   Thu nhập tháng (hoặc Tổng số dư ví nếu tháng đó chưa ghi thu nhập).
 * - POST   /api/budgets              -> đặt hạn mức mới cho 1 danh mục chi tiêu trong tháng
 * - PUT    /api/budgets/:id          -> cập nhật hạn mức
 * - DELETE /api/budgets/:id          -> xóa ngân sách
 *
 * Quy tắc trạng thái từng mục:
 *   exceeded (vượt hạn mức >= 100%) > over_income / over_balance (hạn mức vượt thu/số dư)
 *   > warning (sắp vượt >= 70%) > plan_warning (tổng kế hoạch tháng vượt thu) > safe.
 */

// ============================================================
// KHỞI TẠO MODULE & MIDDLEWARE CHUNG
// ============================================================
const express = require('express')
const { z } = require('zod')
const { db } = require('../db')
const authMiddleware = require('../middleware/auth')
const validate = require('../middleware/validate')

const router = express.Router()
// Áp dụng xác thực JWT cho toàn bộ route ngân sách để luôn có `req.user.id`
router.use(authMiddleware)

// ============================================================
// SCHEMA KIỂM TRA DỮ LIỆU ĐẦU VÀO (ZOD)
// ============================================================

// Schema kiểm tra dữ liệu khi tạo mới ngân sách cho 1 danh mục trong tháng/năm
const createBudgetSchema = z.object({
  // ID danh mục chi tiêu: dùng `z.coerce.number()` để ép chuỗi từ dropdown/form sang số nguyên dương
  category_id: z.coerce.number().int().positive('Vui lòng chọn danh mục chi tiêu'),
  // Tháng lập ngân sách: ép kiểu số nguyên và giới hạn đúng phạm vi 1..12
  month: z.coerce.number().int().min(1).max(12, 'Tháng phải từ 1 đến 12'),
  // Năm lập ngân sách: ép kiểu số nguyên và giới hạn trong khoảng hợp lý 2000..2100
  year: z.coerce.number().int().min(2000).max(2100, 'Năm không hợp lệ'),
  // Hạn mức chi tối đa: bắt buộc số nguyên dương (> 0) tính theo VNĐ
  amount_limit: z.coerce.number().int('Hạn mức phải là số nguyên').positive('Hạn mức phải lớn hơn 0'),
})

// Schema kiểm tra dữ liệu khi cập nhật ngân sách: chỉ cho phép sửa số tiền hạn mức (`amount_limit`), không đổi danh mục/tháng/năm
const updateBudgetSchema = z.object({
  amount_limit: z.coerce.number().int('Hạn mức phải là số nguyên').positive('Hạn mức phải lớn hơn 0'),
})

// ============================================================
// HÀM HỖ TRỢ NGHIỆP VỤ TÍNH NGÀY, BỐI CẢNH TÀI CHÍNH & CẢNH BÁO
// ============================================================

// Helper tính số ngày còn lại trong tháng được chọn để chia mức chi tiêu gợi ý mỗi ngày (`dailyAllowance`)
function getRemainingDays(month, year) {
  const now = new Date()
  const currentYear = now.getFullYear()
  const currentMonth = now.getMonth() + 1
  // Truyền `day = 0` vào `new Date(year, month, 0)` là mẹo chuẩn của JS để lấy ngày cuối cùng (= tổng số ngày) của tháng `month`
  const daysInMonth = new Date(year, month, 0).getDate()

  // Trường hợp 1: Tháng/năm đã trôi qua -> không còn ngày nào để chia hạn mức (trả 0)
  if (year < currentYear || (year === currentYear && month < currentMonth)) {
    return 0 // Tháng đã qua
  }
  // Trường hợp 2: Đang ở đúng tháng hiện tại -> đếm từ hôm nay đến hết tháng (`+ 1` để tính cả hôm nay, tối thiểu là 1)
  if (year === currentYear && month === currentMonth) {
    return Math.max(1, daysInMonth - now.getDate() + 1) // Tính cả hôm nay
  }
  // Trường hợp 3: Tháng tương lai -> còn trọn vẹn toàn bộ số ngày trong tháng
  return daysInMonth // Tháng tương lai
}

// Helper tổng hợp bối cảnh tài chính tháng gồm: tổng thu nhập tháng, tổng chi tháng, tổng số dư ví & tổng hạn mức kế hoạch
async function getMonthlyFinancialContext(userId, month, year) {
  // Chuẩn hóa chuỗi `YYYY-MM` để so khớp với `strftime('%Y-%m', transaction_date)` của SQLite
  const ym = `${year}-${String(month).padStart(2, '0')}`

  // Truy vấn 1: Đọc bảng `transactions` lấy tổng Thu (`income`) và tổng Chi (`expense`) trong tháng `ym`
  // Các giao dịch chuyển ví (`transfer`) không khớp nhánh CASE nào nên tự động bị loại trừ
  const txRow = await db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS monthlyIncome,
         COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS totalMonthlyExpense
       FROM transactions
       WHERE user_id = ? AND strftime('%Y-%m', transaction_date) = ?`
    )
    .get(userId, ym)

  // Truy vấn 2: Cộng tổng số dư các ví đang hoạt động (`is_archived = 0`) làm mốc đối chiếu dự phòng khi tháng chưa có thu nhập
  const walletRow = await db
    .prepare('SELECT COALESCE(SUM(balance), 0) AS totalBalance FROM wallets WHERE user_id = ? AND is_archived = 0')
    .get(userId)

  // Truy vấn 3: Cộng tổng tất cả hạn mức ngân sách đã đặt trong tháng/năm này
  const budgetRow = await db
    .prepare('SELECT COALESCE(SUM(amount_limit), 0) AS totalLimit FROM budgets WHERE user_id = ? AND month = ? AND year = ?')
    .get(userId, month, year)

  // Ép kiểu `Number(...)` và mặc định 0 để đảm bảo đầu ra luôn là số học an toàn
  return {
    monthlyIncome: Number(txRow?.monthlyIncome || 0),
    totalMonthlyExpense: Number(txRow?.totalMonthlyExpense || 0),
    totalBalance: Number(walletRow?.totalBalance || 0),
    totalLimit: Number(budgetRow?.totalLimit || 0),
  }
}

// Helper tạo đối tượng cảnh báo kế hoạch tổng tháng trả về sau khi Thêm/Sửa ngân sách (POST/PUT)
function buildPlanWarning(ctx) {
  // Ưu tiên 1: Nếu tháng đã ghi nhận thu nhập và tổng hạn mức kế hoạch > tổng thu nhập tháng -> cảnh báo vượt thu nhập (`over_income`)
  if (ctx.monthlyIncome > 0 && ctx.totalLimit > ctx.monthlyIncome) {
    const overAmount = ctx.totalLimit - ctx.monthlyIncome
    return {
      type: 'over_income',
      overAmount,
      totalLimit: ctx.totalLimit,
      referenceAmount: ctx.monthlyIncome,
      message: `Tổng kế hoạch tháng vượt thu nhập ${overAmount.toLocaleString('vi-VN')} đ`,
    }
  }
  // Ưu tiên 2: Nếu tháng chưa có thu nhập (`monthlyIncome === 0`), so sánh với tổng số dư ví hiện có -> cảnh báo vượt số dư (`over_balance`)
  if (ctx.monthlyIncome === 0 && ctx.totalBalance > 0 && ctx.totalLimit > ctx.totalBalance) {
    const overAmount = ctx.totalLimit - ctx.totalBalance
    return {
      type: 'over_balance',
      overAmount,
      totalLimit: ctx.totalLimit,
      referenceAmount: ctx.totalBalance,
      message: `Tổng kế hoạch tháng vượt số dư ví ${overAmount.toLocaleString('vi-VN')} đ`,
    }
  }
  // Kế hoạch nằm trong khả năng chi trả -> không có cảnh báo
  return null
}

// ============================================================
// CÁC ENDPOINT QUẢN LÝ NGÂN SÁCH
// ============================================================

// GET /api/budgets?month=&year= - Lấy danh sách ngân sách tháng kèm tiến độ chi tiêu và phân tích kế hoạch
router.get('/', async (req, res, next) => {
  try {
    // Bước 1: Đọc tháng/năm từ query string; nếu không truyền thì mặc định lấy tháng/năm hiện tại
    const now = new Date()
    const month = parseInt(req.query.month, 10) || now.getMonth() + 1
    const year = parseInt(req.query.year, 10) || now.getFullYear()
    const ym = `${year}-${String(month).padStart(2, '0')}`
    const remainingDays = getRemainingDays(month, year)

    // Bước 2: Lấy bối cảnh tài chính tháng (tổng thu, tổng chi toàn tháng, tổng số dư ví) để đối chiếu độ khả thi của kế hoạch
    const finCtx = await getMonthlyFinancialContext(req.user.id, month, year)
    const { monthlyIncome, totalMonthlyExpense, totalBalance } = finCtx

    // Bước 3: Truy vấn danh sách ngân sách tháng từ bảng `budgets`:
    // - JOIN `categories` lấy tên, icon, màu sắc danh mục
    // - LEFT JOIN `transactions` lọc đúng danh mục, user, `type = 'expense'` và tháng `ym` để tính tổng tiền đã chi (`spent`)
    //   (đặt điều kiện lọc `transactions` trong ON thay vì WHERE để danh mục chưa chi đồng nào vẫn giữ lại với `spent = 0`)
    // - GROUP BY `b.id` và sắp xếp theo tỷ lệ đã chi (`spent / amount_limit`) giảm dần để các mục sát/vượt hạn mức nổi lên đầu
    const rows = await db
      .prepare(
        `SELECT
           b.id,
           b.category_id,
           b.month,
           b.year,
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
         ORDER BY (CAST(COALESCE(SUM(t.amount), 0) AS REAL) / b.amount_limit) DESC, b.id ASC`
      )
      .all(ym, req.user.id, month, year)

    // Bước 4: Tính các chỉ số tổng hợp kế hoạch tháng (tổng hạn mức, tổng đã chi trong các mục có ngân sách, mức vượt thu/số dư)
    const totalLimit = rows.reduce((sum, r) => sum + r.amount_limit, 0)
    const totalSpent = rows.reduce((sum, r) => sum + r.spent, 0)
    // Kiểm tra tổng kế hoạch tháng có vượt thu nhập tháng không
    const planOverIncome = monthlyIncome > 0 && totalLimit > monthlyIncome
    const planOverIncomeAmount = planOverIncome ? totalLimit - monthlyIncome : 0
    // Khi chưa ghi thu nhập trong tháng, kiểm tra tổng kế hoạch có vượt tổng số dư hiện có trong các ví không
    const planExceedsBalance = monthlyIncome === 0 && totalBalance > 0 && totalLimit > totalBalance
    const planExceedsBalanceAmount = planExceedsBalance ? totalLimit - totalBalance : 0
    // Tỷ lệ % tổng ngân sách chiếm trên tổng thu nhập tháng (làm tròn 1 chữ số thập phân; trả `null` nếu chưa có thu nhập)
    const planRatio = monthlyIncome > 0 ? Math.round((totalLimit / monthlyIncome) * 1000) / 10 : null

    // Bước 5: Làm giàu dữ liệu cho từng mục ngân sách (hạn mức còn lại, %, trạng thái cảnh báo, mức chi gợi ý mỗi ngày)
    const budgets = rows.map((row) => {
      // Hạn mức còn lại (có thể âm nếu đã chi vượt hạn mức)
      const remaining = row.amount_limit - row.spent
      // Phần trăm đã sử dụng, làm tròn 1 chữ số thập phân (vd: 72.5%)
      const percentage = Math.round((row.spent / row.amount_limit) * 1000) / 10
      // Kiểm tra riêng hạn mức của 1 danh mục có tự nó lớn hơn cả thu nhập tháng hoặc tổng số dư ví hay không
      const exceedsIncome = monthlyIncome > 0 && row.amount_limit > monthlyIncome
      const exceedsBalance = monthlyIncome === 0 && totalBalance > 0 && row.amount_limit > totalBalance

      // Xác định trạng thái theo thứ tự ưu tiên từ nghiêm trọng nhất đến an toàn:
      // exceeded (>= 100%) > over_income > over_balance > warning (>= 70%) > plan_warning (tổng kế hoạch vượt nguồn tiền) > safe
      let status = 'safe'
      if (percentage >= 100) {
        status = 'exceeded'
      } else if (exceedsIncome) {
        status = 'over_income'
      } else if (exceedsBalance) {
        status = 'over_balance'
      } else if (percentage >= 70) {
        status = 'warning'
      } else if (planOverIncome || planExceedsBalance) {
        status = 'plan_warning'
      }

      // Gợi ý số tiền nên chi tối đa mỗi ngày (`dailyAllowance`): chia đều phần còn lại cho số ngày còn lại, làm tròn xuống (`Math.floor`)
      // Nếu tháng đã qua (`remainingDays === 0`) hoặc đã hết/vượt hạn mức (`remaining <= 0`) thì trả 0
      const dailyAllowance =
        remainingDays > 0 && remaining > 0 ? Math.floor(remaining / remainingDays) : 0

      return {
        ...row,
        remaining,
        percentage,
        status,
        exceedsIncome,
        exceedsBalance,
        remainingDays,
        dailyAllowance,
      }
    })

    // Bước 6: Trả về gói dữ liệu đầy đủ gồm thông tin kỳ, tóm tắt kế hoạch (`summary`) và danh sách ngân sách chi tiết
    res.json({
      success: true,
      data: {
        month,
        year,
        remainingDays,
        summary: {
          totalLimit,
          totalSpent,
          totalRemaining: totalLimit - totalSpent,
          monthlyIncome,
          totalMonthlyExpense,
          totalBalance,
          // Phần thu nhập chưa phân bổ vào kế hoạch ngân sách (nếu âm nghĩa là lập kế hoạch vượt thu)
          unallocatedIncome: monthlyIncome - totalLimit,
          planOverIncome,
          planOverIncomeAmount,
          planExceedsBalance,
          planExceedsBalanceAmount,
          planRatio,
        },
        budgets,
      },
    })
  } catch (err) {
    next(err)
  }
})

// POST /api/budgets - Tạo hạn mức ngân sách cho 1 danh mục chi tiêu
router.post('/', validate(createBudgetSchema), async (req, res, next) => {
  try {
    // Bước 1: Lấy dữ liệu đã được `createBudgetSchema` xác thực và ép kiểu
    const { category_id, month, year, amount_limit } = req.body

    // Bước 2: Kiểm tra danh mục có tồn tại, phải thuộc loại Chi tiêu (`type = 'expense'`) và thuộc quyền sử dụng của user (mặc định hoặc cá nhân)
    const category = await db
      .prepare("SELECT id FROM categories WHERE id = ? AND type = 'expense' AND (is_default = 1 OR user_id = ?)")
      .get(category_id, req.user.id)

    if (!category) {
      return res.status(404).json({ success: false, message: 'Danh mục chi tiêu không tồn tại' })
    }

    // Bước 3: Chặn đặt trùng ngân sách cho cùng 1 danh mục trong cùng tháng/năm
    const existing = await db
      .prepare('SELECT id FROM budgets WHERE user_id = ? AND category_id = ? AND month = ? AND year = ?')
      .get(req.user.id, category_id, month, year)

    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'Danh mục này đã được đặt ngân sách trong tháng đã chọn',
      })
    }

    // Bước 4: Thêm bản ghi ngân sách mới vào bảng `budgets`
    const result = await db
      .prepare(
        'INSERT INTO budgets (user_id, category_id, month, year, amount_limit) VALUES (?, ?, ?, ?, ?)'
      )
      .run(req.user.id, category_id, month, year, amount_limit)

    // Bước 5: Đọc lại bản ghi vừa tạo và tính cảnh báo kế hoạch tổng tháng (`warning`) nếu tổng hạn mức vượt thu nhập hoặc số dư ví
    const budget = await db.prepare('SELECT * FROM budgets WHERE id = ?').get(Number(result.lastInsertRowid))
    const warning = buildPlanWarning(await getMonthlyFinancialContext(req.user.id, month, year))

    res.status(201).json({ success: true, data: budget, warning })
  } catch (err) {
    next(err)
  }
})

// PUT /api/budgets/:id - Sửa hạn mức ngân sách đã đặt
router.put('/:id', validate(updateBudgetSchema), async (req, res, next) => {
  try {
    // Bước 1: Tìm bản ghi ngân sách theo `id` và `user_id` (lấy đầy đủ cột để biết `month`/`year` phục vụ tính lại cảnh báo)
    const budget = await db
      .prepare('SELECT * FROM budgets WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user.id)

    if (!budget) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy ngân sách' })
    }

    // Bước 2: Cập nhật cột `amount_limit` mới trong bảng `budgets`
    await db.prepare('UPDATE budgets SET amount_limit = ? WHERE id = ? AND user_id = ?').run(
      req.body.amount_limit,
      budget.id,
      req.user.id
    )

    // Bước 3: Đọc lại bản ghi sau khi cập nhật và kiểm tra lại cảnh báo kế hoạch tổng của tháng đó
    const updated = await db.prepare('SELECT * FROM budgets WHERE id = ?').get(budget.id)
    const warning = buildPlanWarning(await getMonthlyFinancialContext(req.user.id, budget.month, budget.year))

    res.json({ success: true, data: updated, warning })
  } catch (err) {
    next(err)
  }
})

// DELETE /api/budgets/:id - Xóa ngân sách của 1 danh mục trong tháng
router.delete('/:id', async (req, res, next) => {
  try {
    // Bước 1: Xác minh ngân sách tồn tại và thuộc quyền sở hữu của user hiện tại
    const budget = await db
      .prepare('SELECT id FROM budgets WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user.id)

    if (!budget) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy ngân sách' })
    }

    // Bước 2: Xóa bản ghi khỏi bảng `budgets` (không ảnh hưởng tới các giao dịch đã ghi nhận) và trả thông báo thành công
    await db.prepare('DELETE FROM budgets WHERE id = ? AND user_id = ?').run(budget.id, req.user.id)
    res.json({ success: true, message: 'Đã xóa ngân sách thành công' })
  } catch (err) {
    next(err)
  }
})

module.exports = router