/**
 * API KẾ HOẠCH NGÂN SÁCH THEO THÁNG / TUẦN & LẶP LẠI TỰ ĐỘNG (/api/budgets)
 * ------------------------------------------------------------
 * Quản lý hạn mức chi tiêu theo từng danh mục cho cả kỳ Tháng và kỳ Tuần (Thứ 2 -> Chủ nhật),
 * kèm tính năng tự động lặp lại cho các kỳ sau (VD: tiền trọ 1tr8 lặp hằng tháng) và ngưng lặp:
 * - GET    /api/budgets?period=monthly&month=&year=
 * - GET    /api/budgets?period=weekly&weekStart=YYYY-MM-DD
 * - POST   /api/budgets                     -> tạo hạn mức tháng/tuần (tùy chọn `is_recurring`)
 * - PUT    /api/budgets/:id                 -> cập nhật hạn mức & bật/tắt lặp lại
 * - DELETE /api/budgets/:id?period=&stopRecurring= -> xóa hạn mức 1 kỳ (hoặc ngưng lặp luôn)
 * - POST   /api/budgets/recurring/:id/stop  -> ngưng lặp lại tự động cho các kỳ tương lai
 */

const express = require('express')
const { z } = require('zod')
const { db, runTransaction } = require('../db')
const authMiddleware = require('../middleware/auth')
const validate = require('../middleware/validate')

const router = express.Router()
router.use(authMiddleware)

// ============================================================
// SCHEMA KIỂM TRA DỮ LIỆU ĐẦU VÀO (ZOD)
// ============================================================

const createBudgetSchema = z
  .object({
    category_id: z.coerce.number().int().positive('Vui lòng chọn danh mục chi tiêu'),
    period_type: z.enum(['monthly', 'weekly']).optional().default('monthly'),
    month: z.coerce.number().int().min(1).max(12, 'Tháng phải từ 1 đến 12').optional(),
    year: z.coerce.number().int().min(2000).max(2100, 'Năm không hợp lệ').optional(),
    week_start: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày đầu tuần phải theo định dạng YYYY-MM-DD')
      .optional(),
    amount_limit: z.coerce.number().int('Hạn mức phải là số nguyên').positive('Hạn mức phải lớn hơn 0'),
    is_recurring: z.boolean().optional().default(false),
  })
  .superRefine((val, ctx) => {
    if (val.period_type === 'monthly') {
      if (!val.month || !val.year) {
        ctx.addIssue({ code: 'custom', message: 'Vui lòng chọn tháng và năm', path: ['month'] })
      }
    } else if (!val.week_start) {
      ctx.addIssue({ code: 'custom', message: 'Vui lòng chọn tuần áp dụng', path: ['week_start'] })
    }
  })

const updateBudgetSchema = z.object({
  period_type: z.enum(['monthly', 'weekly']).optional().default('monthly'),
  amount_limit: z.coerce.number().int('Hạn mức phải là số nguyên').positive('Hạn mức phải lớn hơn 0'),
  is_recurring: z.boolean().optional(),
})

// ============================================================
// HÀM HỖ TRỢ NGÀY, TUẦN, LẶP LẠI TỰ ĐỘNG & CẢNH BÁO
// ============================================================

function formatLocalISO(dateObj) {
  const y = dateObj.getFullYear()
  const m = String(dateObj.getMonth() + 1).padStart(2, '0')
  const d = String(dateObj.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function parseISODate(isoStr) {
  const [y, m, d] = isoStr.split('-').map(Number)
  return new Date(y, m - 1, d)
}

// Tính ngày Thứ 2 (weekStart) và Chủ nhật (weekEnd) chứa một ngày ISO bất kỳ (mặc định hôm nay)
function getWeekBounds(isoDateStr) {
  const base =
    isoDateStr && /^\d{4}-\d{2}-\d{2}$/.test(isoDateStr) ? parseISODate(isoDateStr) : new Date()
  const clean = new Date(base.getFullYear(), base.getMonth(), base.getDate())
  // getDay(): 0 = Chủ nhật -> đổi về offset từ Thứ 2 (0..6)
  const dayFromMonday = (clean.getDay() + 6) % 7
  const monday = new Date(clean)
  monday.setDate(clean.getDate() - dayFromMonday)
  const sunday = new Date(monday)
  sunday.setDate(monday.getDate() + 6)
  return {
    weekStart: formatLocalISO(monday),
    weekEnd: formatLocalISO(sunday),
  }
}

function getRemainingDaysInMonth(month, year) {
  const now = new Date()
  const currentYear = now.getFullYear()
  const currentMonth = now.getMonth() + 1
  const daysInMonth = new Date(year, month, 0).getDate()

  if (year < currentYear || (year === currentYear && month < currentMonth)) return 0
  if (year === currentYear && month === currentMonth) return Math.max(1, daysInMonth - now.getDate() + 1)
  return daysInMonth
}

function getRemainingDaysInWeek(weekStart, weekEnd) {
  const todayISO = formatLocalISO(new Date())
  if (todayISO > weekEnd) return 0
  if (todayISO < weekStart) return 7
  const msPerDay = 86_400_000
  const diff = Math.round((parseISODate(weekEnd) - parseISODate(todayISO)) / msPerDay)
  return Math.max(1, diff + 1)
}

// Tự động chèn các ngân sách tháng đang bật "Lặp lại" vào tháng (month, year) nếu chưa có và chưa bị người dùng xóa bỏ kỳ này
async function materializeRecurringMonthly(userId, month, year) {
  const ym = `${year}-${String(month).padStart(2, '0')}`
  const missingRules = await db
    .prepare(
      `SELECT r.id, r.category_id, r.amount_limit
       FROM recurring_budgets r
       LEFT JOIN budgets b
         ON b.user_id = r.user_id
         AND b.category_id = r.category_id
         AND b.month = ?
         AND b.year = ?
       LEFT JOIN recurring_budget_skips s
         ON s.recurring_id = r.id AND s.period_key = ?
       WHERE r.user_id = ?
         AND r.period_type = 'monthly'
         AND r.is_active = 1
         AND (r.start_year < ? OR (r.start_year = ? AND r.start_month <= ?))
         AND b.id IS NULL
         AND s.recurring_id IS NULL`
    )
    .all(month, year, ym, userId, year, year, month)

  if (missingRules.length === 0) return

  await runTransaction(async () => {
    for (const rule of missingRules) {
      await db
        .prepare(
          `INSERT OR IGNORE INTO budgets (user_id, category_id, month, year, amount_limit, recurring_id)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(userId, rule.category_id, month, year, rule.amount_limit, rule.id)
    }
  })
}

// Tự động chèn các ngân sách tuần đang bật "Lặp lại" vào tuần (weekStart..weekEnd) nếu chưa có và chưa bị bỏ qua
async function materializeRecurringWeekly(userId, weekStart, weekEnd) {
  const missingRules = await db
    .prepare(
      `SELECT r.id, r.category_id, r.amount_limit
       FROM recurring_budgets r
       LEFT JOIN weekly_budgets wb
         ON wb.user_id = r.user_id
         AND wb.category_id = r.category_id
         AND wb.week_start = ?
       LEFT JOIN recurring_budget_skips s
         ON s.recurring_id = r.id AND s.period_key = ?
       WHERE r.user_id = ?
         AND r.period_type = 'weekly'
         AND r.is_active = 1
         AND r.start_week <= ?
         AND wb.id IS NULL
         AND s.recurring_id IS NULL`
    )
    .all(weekStart, weekStart, userId, weekStart)

  if (missingRules.length === 0) return

  await runTransaction(async () => {
    for (const rule of missingRules) {
      await db
        .prepare(
          `INSERT OR IGNORE INTO weekly_budgets (user_id, category_id, week_start, week_end, amount_limit, recurring_id)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(userId, rule.category_id, weekStart, weekEnd, rule.amount_limit, rule.id)
    }
  })
}

// Tạo hoặc kích hoạt lại quy tắc lặp lại cho 1 danh mục + 1 loại kỳ (`monthly` hoặc `weekly`)
async function upsertRecurringRule({ userId, categoryId, periodType, amountLimit, month, year, weekStart }) {
  const existing = await db
    .prepare(
      `SELECT id FROM recurring_budgets
       WHERE user_id = ? AND category_id = ? AND period_type = ?
       ORDER BY id DESC LIMIT 1`
    )
    .get(userId, categoryId, periodType)

  if (existing) {
    if (periodType === 'monthly') {
      await db
        .prepare(
          `UPDATE recurring_budgets
           SET amount_limit = ?, start_year = ?, start_month = ?, is_active = 1
           WHERE id = ?`
        )
        .run(amountLimit, year, month, existing.id)
    } else {
      await db
        .prepare(
          `UPDATE recurring_budgets
           SET amount_limit = ?, start_week = ?, is_active = 1
           WHERE id = ?`
        )
        .run(amountLimit, weekStart, existing.id)
    }
    const periodKey =
      periodType === 'monthly' ? `${year}-${String(month).padStart(2, '0')}` : weekStart
    await db
      .prepare('DELETE FROM recurring_budget_skips WHERE recurring_id = ? AND period_key = ?')
      .run(existing.id, periodKey)
    return existing.id
  }

  const inserted = await db
    .prepare(
      `INSERT INTO recurring_budgets
         (user_id, category_id, period_type, amount_limit, start_year, start_month, start_week, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
    )
    .run(
      userId,
      categoryId,
      periodType,
      amountLimit,
      periodType === 'monthly' ? year : null,
      periodType === 'monthly' ? month : null,
      periodType === 'weekly' ? weekStart : null
    )
  return Number(inserted.lastInsertRowid)
}

async function getMonthlyFinancialContext(userId, month, year) {
  const ym = `${year}-${String(month).padStart(2, '0')}`
  const [txRow, walletRow, budgetRow] = await Promise.all([
    db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS monthlyIncome,
           COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS totalMonthlyExpense
         FROM transactions
         WHERE user_id = ? AND strftime('%Y-%m', transaction_date) = ?`
      )
      .get(userId, ym),
    db
      .prepare('SELECT COALESCE(SUM(balance), 0) AS totalBalance FROM wallets WHERE user_id = ? AND is_archived = 0')
      .get(userId),
    db
      .prepare('SELECT COALESCE(SUM(amount_limit), 0) AS totalLimit FROM budgets WHERE user_id = ? AND month = ? AND year = ?')
      .get(userId, month, year),
  ])

  return {
    monthlyIncome: Number(txRow?.monthlyIncome || 0),
    totalMonthlyExpense: Number(txRow?.totalMonthlyExpense || 0),
    totalBalance: Number(walletRow?.totalBalance || 0),
    totalLimit: Number(budgetRow?.totalLimit || 0),
  }
}

async function getWeeklyFinancialContext(userId, weekStart, weekEnd) {
  const [txRow, walletRow, budgetRow] = await Promise.all([
    db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS weeklyIncome,
           COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS totalWeeklyExpense
         FROM transactions
         WHERE user_id = ? AND transaction_date >= ? AND transaction_date <= ?`
      )
      .get(userId, weekStart, weekEnd),
    db
      .prepare('SELECT COALESCE(SUM(balance), 0) AS totalBalance FROM wallets WHERE user_id = ? AND is_archived = 0')
      .get(userId),
    db
      .prepare('SELECT COALESCE(SUM(amount_limit), 0) AS totalLimit FROM weekly_budgets WHERE user_id = ? AND week_start = ?')
      .get(userId, weekStart),
  ])

  return {
    monthlyIncome: Number(txRow?.weeklyIncome || 0),
    totalMonthlyExpense: Number(txRow?.totalWeeklyExpense || 0),
    totalBalance: Number(walletRow?.totalBalance || 0),
    totalLimit: Number(budgetRow?.totalLimit || 0),
  }
}

function buildPlanWarning(ctx, periodType = 'monthly') {
  const periodLabel = periodType === 'weekly' ? 'tuần' : 'tháng'
  if (ctx.monthlyIncome > 0 && ctx.totalLimit > ctx.monthlyIncome) {
    const overAmount = ctx.totalLimit - ctx.monthlyIncome
    return {
      type: 'over_income',
      overAmount,
      totalLimit: ctx.totalLimit,
      referenceAmount: ctx.monthlyIncome,
      message: `Tổng kế hoạch ${periodLabel} vượt thu nhập ${overAmount.toLocaleString('vi-VN')} đ`,
    }
  }
  if (ctx.monthlyIncome === 0 && ctx.totalBalance > 0 && ctx.totalLimit > ctx.totalBalance) {
    const overAmount = ctx.totalLimit - ctx.totalBalance
    return {
      type: 'over_balance',
      overAmount,
      totalLimit: ctx.totalLimit,
      referenceAmount: ctx.totalBalance,
      message: `Tổng kế hoạch ${periodLabel} vượt số dư ví ${overAmount.toLocaleString('vi-VN')} đ`,
    }
  }
  return null
}

function enrichBudgetsList(rows, { periodIncome, totalBalance, remainingDays, periodType }) {
  const totalLimit = rows.reduce((sum, r) => sum + Number(r.amount_limit), 0)
  const totalSpent = rows.reduce((sum, r) => sum + Number(r.spent), 0)
  const planOverIncome = periodIncome > 0 && totalLimit > periodIncome
  const planOverIncomeAmount = planOverIncome ? totalLimit - periodIncome : 0
  const planExceedsBalance = periodIncome === 0 && totalBalance > 0 && totalLimit > totalBalance
  const planExceedsBalanceAmount = planExceedsBalance ? totalLimit - totalBalance : 0
  const planRatio = periodIncome > 0 ? Math.round((totalLimit / periodIncome) * 1000) / 10 : null

  const budgets = rows.map((row) => {
    const amountLimit = Number(row.amount_limit)
    const spent = Number(row.spent)
    const remaining = amountLimit - spent
    const percentage = Math.round((spent / amountLimit) * 1000) / 10
    const exceedsIncome = periodIncome > 0 && amountLimit > periodIncome
    const exceedsBalance = periodIncome === 0 && totalBalance > 0 && amountLimit > totalBalance

    let status = 'safe'
    if (percentage >= 100) status = 'exceeded'
    else if (exceedsIncome) status = 'over_income'
    else if (exceedsBalance) status = 'over_balance'
    else if (percentage >= 70) status = 'warning'
    else if (planOverIncome || planExceedsBalance) status = 'plan_warning'

    const dailyAllowance =
      remainingDays > 0 && remaining > 0 ? Math.floor(remaining / remainingDays) : 0

    return {
      ...row,
      period_type: periodType,
      amount_limit: amountLimit,
      spent,
      remaining,
      percentage,
      status,
      exceedsIncome,
      exceedsBalance,
      remainingDays,
      dailyAllowance,
      is_recurring: Boolean(row.recurring_active),
      recurring_id: row.recurring_active ? row.recurring_id : null,
    }
  })

  return {
    budgets,
    summaryMeta: {
      totalLimit,
      totalSpent,
      totalRemaining: totalLimit - totalSpent,
      planOverIncome,
      planOverIncomeAmount,
      planExceedsBalance,
      planExceedsBalanceAmount,
      planRatio,
    },
  }
}

// ============================================================
// CÁC ENDPOINT QUẢN LÝ NGÂN SÁCH (THÁNG + TUẦN + LẶP LẠI)
// ============================================================

// GET /api/budgets?period=monthly|weekly&month=&year=&weekStart=
router.get('/', async (req, res, next) => {
  try {
    const period = req.query.period === 'weekly' ? 'weekly' : 'monthly'

    if (period === 'weekly') {
      const { weekStart, weekEnd } = getWeekBounds(req.query.weekStart)
      const remainingDays = getRemainingDaysInWeek(weekStart, weekEnd)

      // Tự động tạo các mục ngân sách tuần đang bật lặp lại nếu tuần này chưa có
      await materializeRecurringWeekly(req.user.id, weekStart, weekEnd)

      const [finCtx, rows, recurringRules] = await Promise.all([
        getWeeklyFinancialContext(req.user.id, weekStart, weekEnd),
        db
          .prepare(
            `SELECT
               wb.id,
               wb.category_id,
               wb.week_start,
               wb.week_end,
               wb.amount_limit,
               wb.recurring_id,
               COALESCE(r.is_active, 0) AS recurring_active,
               c.name AS category_name,
               c.icon AS category_icon,
               c.color AS category_color,
               COALESCE(SUM(t.amount), 0) AS spent
             FROM weekly_budgets wb
             JOIN categories c ON wb.category_id = c.id
             LEFT JOIN recurring_budgets r ON r.id = wb.recurring_id
             LEFT JOIN transactions t
               ON t.category_id = wb.category_id
               AND t.user_id = wb.user_id
               AND t.type = 'expense'
               AND t.transaction_date >= wb.week_start
               AND t.transaction_date <= wb.week_end
             WHERE wb.user_id = ? AND wb.week_start = ?
             GROUP BY wb.id
             ORDER BY (CAST(COALESCE(SUM(t.amount), 0) AS REAL) / wb.amount_limit) DESC, wb.id ASC`
          )
          .all(req.user.id, weekStart),
        db
          .prepare(
            `SELECT r.id, r.category_id, r.period_type, r.amount_limit, r.start_week,
                    c.name AS category_name, c.icon AS category_icon, c.color AS category_color
             FROM recurring_budgets r
             JOIN categories c ON c.id = r.category_id
             WHERE r.user_id = ? AND r.period_type = 'weekly' AND r.is_active = 1
             ORDER BY r.id DESC`
          )
          .all(req.user.id),
      ])

      const { budgets, summaryMeta } = enrichBudgetsList(rows, {
        periodIncome: finCtx.monthlyIncome,
        totalBalance: finCtx.totalBalance,
        remainingDays,
        periodType: 'weekly',
      })

      return res.json({
        success: true,
        data: {
          period: 'weekly',
          weekStart,
          weekEnd,
          remainingDays,
          summary: {
            ...summaryMeta,
            monthlyIncome: finCtx.monthlyIncome,
            totalMonthlyExpense: finCtx.totalMonthlyExpense,
            totalBalance: finCtx.totalBalance,
            unallocatedIncome: finCtx.monthlyIncome - summaryMeta.totalLimit,
          },
          budgets,
          recurringRules,
        },
      })
    }

    // Chế độ mặc định: Ngân sách theo Tháng
    const now = new Date()
    const month = parseInt(req.query.month, 10) || now.getMonth() + 1
    const year = parseInt(req.query.year, 10) || now.getFullYear()
    const ym = `${year}-${String(month).padStart(2, '0')}`
    const remainingDays = getRemainingDaysInMonth(month, year)

    // Tự động chèn các mục ngân sách tháng đang bật lặp lại nếu tháng này chưa có
    await materializeRecurringMonthly(req.user.id, month, year)

    const [finCtx, rows, recurringRules] = await Promise.all([
      getMonthlyFinancialContext(req.user.id, month, year),
      db
        .prepare(
          `SELECT
             b.id,
             b.category_id,
             b.month,
             b.year,
             b.amount_limit,
             b.recurring_id,
             COALESCE(r.is_active, 0) AS recurring_active,
             c.name AS category_name,
             c.icon AS category_icon,
             c.color AS category_color,
             COALESCE(SUM(t.amount), 0) AS spent
           FROM budgets b
           JOIN categories c ON b.category_id = c.id
           LEFT JOIN recurring_budgets r ON r.id = b.recurring_id
           LEFT JOIN transactions t
             ON t.category_id = b.category_id
             AND t.user_id = b.user_id
             AND t.type = 'expense'
             AND strftime('%Y-%m', t.transaction_date) = ?
           WHERE b.user_id = ? AND b.month = ? AND b.year = ?
           GROUP BY b.id
           ORDER BY (CAST(COALESCE(SUM(t.amount), 0) AS REAL) / b.amount_limit) DESC, b.id ASC`
        )
        .all(ym, req.user.id, month, year),
      db
        .prepare(
          `SELECT r.id, r.category_id, r.period_type, r.amount_limit, r.start_month, r.start_year,
                  c.name AS category_name, c.icon AS category_icon, c.color AS category_color
           FROM recurring_budgets r
           JOIN categories c ON c.id = r.category_id
           WHERE r.user_id = ? AND r.period_type = 'monthly' AND r.is_active = 1
           ORDER BY r.id DESC`
        )
        .all(req.user.id),
    ])

    const { budgets, summaryMeta } = enrichBudgetsList(rows, {
      periodIncome: finCtx.monthlyIncome,
      totalBalance: finCtx.totalBalance,
      remainingDays,
      periodType: 'monthly',
    })

    res.json({
      success: true,
      data: {
        period: 'monthly',
        month,
        year,
        remainingDays,
        summary: {
          ...summaryMeta,
          monthlyIncome: finCtx.monthlyIncome,
          totalMonthlyExpense: finCtx.totalMonthlyExpense,
          totalBalance: finCtx.totalBalance,
          unallocatedIncome: finCtx.monthlyIncome - summaryMeta.totalLimit,
        },
        budgets,
        recurringRules,
      },
    })
  } catch (err) {
    next(err)
  }
})

// POST /api/budgets - Tạo hạn mức ngân sách (tháng hoặc tuần) kèm tùy chọn lặp lại tự động
router.post('/', validate(createBudgetSchema), async (req, res, next) => {
  try {
    const { category_id, period_type, month, year, week_start, amount_limit, is_recurring } = req.body

    const category = await db
      .prepare("SELECT id FROM categories WHERE id = ? AND type = 'expense' AND (is_default = 1 OR user_id = ?)")
      .get(category_id, req.user.id)

    if (!category) {
      return res.status(404).json({ success: false, message: 'Danh mục chi tiêu không tồn tại' })
    }

    if (period_type === 'weekly') {
      const { weekStart, weekEnd } = getWeekBounds(week_start)
      const existing = await db
        .prepare('SELECT id FROM weekly_budgets WHERE user_id = ? AND category_id = ? AND week_start = ?')
        .get(req.user.id, category_id, weekStart)

      if (existing) {
        return res.status(400).json({
          success: false,
          message: 'Danh mục này đã được đặt ngân sách trong tuần đã chọn',
        })
      }

      let createdId
      await runTransaction(async () => {
        let recurringId = null
        if (is_recurring) {
          recurringId = await upsertRecurringRule({
            userId: req.user.id,
            categoryId: category_id,
            periodType: 'weekly',
            amountLimit: amount_limit,
            weekStart,
          })
        }
        const result = await db
          .prepare(
            `INSERT INTO weekly_budgets (user_id, category_id, week_start, week_end, amount_limit, recurring_id)
             VALUES (?, ?, ?, ?, ?, ?)`
          )
          .run(req.user.id, category_id, weekStart, weekEnd, amount_limit, recurringId)
        createdId = Number(result.lastInsertRowid)
      })

      const [budget, finCtx] = await Promise.all([
        db.prepare('SELECT * FROM weekly_budgets WHERE id = ?').get(createdId),
        getWeeklyFinancialContext(req.user.id, weekStart, weekEnd),
      ])
      return res.status(201).json({
        success: true,
        data: { ...budget, period_type: 'weekly', is_recurring: Boolean(is_recurring) },
        warning: buildPlanWarning(finCtx, 'weekly'),
      })
    }

    // Nhánh mặc định: Ngân sách theo Tháng
    const existing = await db
      .prepare('SELECT id FROM budgets WHERE user_id = ? AND category_id = ? AND month = ? AND year = ?')
      .get(req.user.id, category_id, month, year)

    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'Danh mục này đã được đặt ngân sách trong tháng đã chọn',
      })
    }

    let createdId
    await runTransaction(async () => {
      let recurringId = null
      if (is_recurring) {
        recurringId = await upsertRecurringRule({
          userId: req.user.id,
          categoryId: category_id,
          periodType: 'monthly',
          amountLimit: amount_limit,
          month,
          year,
        })
      }
      const result = await db
        .prepare(
          'INSERT INTO budgets (user_id, category_id, month, year, amount_limit, recurring_id) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(req.user.id, category_id, month, year, amount_limit, recurringId)
      createdId = Number(result.lastInsertRowid)
    })

    const [budget, finCtx] = await Promise.all([
      db.prepare('SELECT * FROM budgets WHERE id = ?').get(createdId),
      getMonthlyFinancialContext(req.user.id, month, year),
    ])

    res.status(201).json({
      success: true,
      data: { ...budget, period_type: 'monthly', is_recurring: Boolean(is_recurring) },
      warning: buildPlanWarning(finCtx, 'monthly'),
    })
  } catch (err) {
    next(err)
  }
})

// POST /api/budgets/recurring/:id/stop - Ngưng tự động lặp lại ngân sách cho các kỳ tương lai
router.post('/recurring/:id/stop', async (req, res, next) => {
  try {
    const ruleId = Number(req.params.id)
    if (!Number.isInteger(ruleId) || ruleId <= 0) {
      return res.status(400).json({ success: false, message: 'ID quy tắc lặp không hợp lệ' })
    }

    const rule = await db
      .prepare('SELECT id, period_type FROM recurring_budgets WHERE id = ? AND user_id = ?')
      .get(ruleId, req.user.id)

    if (!rule) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy mục lặp lại' })
    }

    await db.prepare('UPDATE recurring_budgets SET is_active = 0 WHERE id = ? AND user_id = ?').run(
      ruleId,
      req.user.id
    )

    res.json({
      success: true,
      message:
        rule.period_type === 'weekly'
          ? 'Đã ngưng lặp lại ngân sách hằng tuần (giữ nguyên các tuần đã tạo)'
          : 'Đã ngưng lặp lại ngân sách hằng tháng (giữ nguyên các tháng đã tạo)',
    })
  } catch (err) {
    next(err)
  }
})

// PUT /api/budgets/:id - Sửa hạn mức (và bật/tắt lặp lại) cho ngân sách tháng hoặc tuần
router.put('/:id', validate(updateBudgetSchema), async (req, res, next) => {
  try {
    const { period_type, amount_limit, is_recurring } = req.body

    if (period_type === 'weekly') {
      const budget = await db
        .prepare('SELECT * FROM weekly_budgets WHERE id = ? AND user_id = ?')
        .get(req.params.id, req.user.id)

      if (!budget) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy ngân sách tuần' })
      }

      await runTransaction(async () => {
        let nextRecurringId = budget.recurring_id
        if (is_recurring === true) {
          nextRecurringId = await upsertRecurringRule({
            userId: req.user.id,
            categoryId: budget.category_id,
            periodType: 'weekly',
            amountLimit: amount_limit,
            weekStart: budget.week_start,
          })
        } else if (is_recurring === false && budget.recurring_id) {
          await db
            .prepare('UPDATE recurring_budgets SET is_active = 0 WHERE id = ? AND user_id = ?')
            .run(budget.recurring_id, req.user.id)
        } else if (is_recurring === undefined && budget.recurring_id) {
          await db
            .prepare('UPDATE recurring_budgets SET amount_limit = ? WHERE id = ? AND user_id = ? AND is_active = 1')
            .run(amount_limit, budget.recurring_id, req.user.id)
        }

        await db
          .prepare('UPDATE weekly_budgets SET amount_limit = ?, recurring_id = ? WHERE id = ? AND user_id = ?')
          .run(amount_limit, nextRecurringId, budget.id, req.user.id)
      })

      const [updated, finCtx] = await Promise.all([
        db.prepare('SELECT * FROM weekly_budgets WHERE id = ?').get(budget.id),
        getWeeklyFinancialContext(req.user.id, budget.week_start, budget.week_end),
      ])

      return res.json({
        success: true,
        data: { ...updated, period_type: 'weekly' },
        warning: buildPlanWarning(finCtx, 'weekly'),
      })
    }

    // Nhánh mặc định: Sửa ngân sách tháng
    const budget = await db
      .prepare('SELECT * FROM budgets WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user.id)

    if (!budget) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy ngân sách' })
    }

    await runTransaction(async () => {
      let nextRecurringId = budget.recurring_id
      if (is_recurring === true) {
        nextRecurringId = await upsertRecurringRule({
          userId: req.user.id,
          categoryId: budget.category_id,
          periodType: 'monthly',
          amountLimit: amount_limit,
          month: budget.month,
          year: budget.year,
        })
      } else if (is_recurring === false && budget.recurring_id) {
        await db
          .prepare('UPDATE recurring_budgets SET is_active = 0 WHERE id = ? AND user_id = ?')
          .run(budget.recurring_id, req.user.id)
      } else if (is_recurring === undefined && budget.recurring_id) {
        await db
          .prepare('UPDATE recurring_budgets SET amount_limit = ? WHERE id = ? AND user_id = ? AND is_active = 1')
          .run(amount_limit, budget.recurring_id, req.user.id)
      }

      await db
        .prepare('UPDATE budgets SET amount_limit = ?, recurring_id = ? WHERE id = ? AND user_id = ?')
        .run(amount_limit, nextRecurringId, budget.id, req.user.id)
    })

    const [updated, finCtx] = await Promise.all([
      db.prepare('SELECT * FROM budgets WHERE id = ?').get(budget.id),
      getMonthlyFinancialContext(req.user.id, budget.month, budget.year),
    ])

    res.json({
      success: true,
      data: { ...updated, period_type: 'monthly' },
      warning: buildPlanWarning(finCtx, 'monthly'),
    })
  } catch (err) {
    next(err)
  }
})

// DELETE /api/budgets/:id?period=monthly|weekly&stopRecurring=true|false
router.delete('/:id', async (req, res, next) => {
  try {
    const period = req.query.period === 'weekly' ? 'weekly' : 'monthly'
    const stopRecurring = req.query.stopRecurring === 'true'

    if (period === 'weekly') {
      const budget = await db
        .prepare('SELECT id, week_start, recurring_id FROM weekly_budgets WHERE id = ? AND user_id = ?')
        .get(req.params.id, req.user.id)

      if (!budget) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy ngân sách tuần' })
      }

      await runTransaction(async () => {
        if (budget.recurring_id) {
          if (stopRecurring) {
            await db
              .prepare('UPDATE recurring_budgets SET is_active = 0 WHERE id = ? AND user_id = ?')
              .run(budget.recurring_id, req.user.id)
          } else {
            await db
              .prepare('INSERT OR IGNORE INTO recurring_budget_skips (recurring_id, period_key) VALUES (?, ?)')
              .run(budget.recurring_id, budget.week_start)
          }
        }
        await db.prepare('DELETE FROM weekly_budgets WHERE id = ? AND user_id = ?').run(budget.id, req.user.id)
      })

      return res.json({ success: true, message: 'Đã xóa ngân sách tuần thành công' })
    }

    const budget = await db
      .prepare('SELECT id, month, year, recurring_id FROM budgets WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user.id)

    if (!budget) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy ngân sách' })
    }

    await runTransaction(async () => {
      if (budget.recurring_id) {
        if (stopRecurring) {
          await db
            .prepare('UPDATE recurring_budgets SET is_active = 0 WHERE id = ? AND user_id = ?')
            .run(budget.recurring_id, req.user.id)
        } else {
          const ym = `${budget.year}-${String(budget.month).padStart(2, '0')}`
          await db
            .prepare('INSERT OR IGNORE INTO recurring_budget_skips (recurring_id, period_key) VALUES (?, ?)')
            .run(budget.recurring_id, ym)
        }
      }
      await db.prepare('DELETE FROM budgets WHERE id = ? AND user_id = ?').run(budget.id, req.user.id)
    })

    res.json({ success: true, message: 'Đã xóa ngân sách thành công' })
  } catch (err) {
    next(err)
  }
})

router.materializeRecurringMonthly = materializeRecurringMonthly
router.materializeRecurringWeekly = materializeRecurringWeekly
router.getWeekBounds = getWeekBounds

module.exports = router
