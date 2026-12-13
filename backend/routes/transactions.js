/**
 * API QUẢN LÝ GIAO DỊCH THU / CHI (/api/transactions)
 * ------------------------------------------------------------
 * Nguyên tắc kế toán quan trọng nhất trong file này:
 * - Mọi thao tác Thêm / Sửa / Xóa giao dịch đều bọc trong `runTransaction` để cập nhật
 *   đồng thời bảng `transactions` và số dư `wallets.balance` (không bao giờ lệch tiền ví).
 * - Khi Sửa giao dịch: hoàn tác (revert) số tiền cũ về ví cũ trước, rồi mới cộng/trừ số tiền mới vào ví mới.
 * - Khi Xóa giao dịch: tự hoàn lại số dư ví (nếu là `transfer` thì hoàn đồng thời cả ví nguồn và ví đích).
 * - Sau khi Thêm / Sửa khoản Chi (`expense`): gọi `checkSpendingAlerts` đối chiếu ngay với
 *   ngân sách tháng của danh mục đó và tổng thu nhập tháng để trả cảnh báo tức thì về frontend.
 *
 * Danh sách endpoint:
 * - GET    /api/transactions     -> lọc nâng cao (ngày/tháng/loại/ví/danh mục/từ khóa) + tổng Thu/Chi + phân trang
 * - POST   /api/transactions     -> tạo giao dịch thu/chi mới, cập nhật số dư ví và kiểm tra cảnh báo chi tiêu
 * - PUT    /api/transactions/:id -> sửa giao dịch thu/chi (hoàn tác ví cũ -> áp ví mới) và kiểm tra lại cảnh báo
 * - DELETE /api/transactions/:id -> xóa giao dịch (cả thu/chi lẫn chuyển ví) và hoàn lại số dư ví tương ứng
 */

// ============================================================
// KHỞI TẠO MODULE & MIDDLEWARE CHUNG
// ============================================================
const express = require('express')
const { z } = require('zod')
const { db, runTransaction } = require('../db')
const authMiddleware = require('../middleware/auth')
const validate = require('../middleware/validate')

const router = express.Router()
// Mọi API giao dịch đều yêu cầu đăng nhập; `req.user.id` dùng để cách ly dữ liệu từng người dùng
router.use(authMiddleware)

// ============================================================
// SCHEMA KIỂM TRA DỮ LIỆU ĐẦU VÀO (ZOD)
// ============================================================

// Schema kiểm tra dữ liệu cho thao tác tạo mới (POST) và cập nhật (PUT) giao dịch Thu / Chi
// Lưu ý: giao dịch chuyển ví (`transfer`) đi qua endpoint riêng `/api/wallets/transfer` nên không nằm trong enum này
const transactionSchema = z.object({
  // ID ví phát sinh giao dịch: dùng `z.coerce.number()` để ép chuỗi ID từ select/form sang số nguyên dương
  wallet_id: z.coerce.number().int().positive('Vui lòng chọn ví'),
  // ID danh mục thu/chi: ép sang số nguyên dương tương tự `wallet_id`
  category_id: z.coerce.number().int().positive('Vui lòng chọn danh mục'),
  // Loại giao dịch chỉ chấp nhận 'income' (Thu) hoặc 'expense' (Chi)
  type: z.enum(['income', 'expense'], { message: 'Loại giao dịch phải là income hoặc expense' }),
  // Số tiền giao dịch: ép sang số nguyên dương (> 0) vì tiền tệ lưu theo đơn vị nguyên VNĐ
  amount: z.coerce.number().int('Số tiền phải là số nguyên').positive('Số tiền phải lớn hơn 0'),
  // Ghi chú mô tả: cắt khoảng trắng đầu/cuối, tối đa 255 ký tự, không bắt buộc (mặc định rỗng)
  note: z.string().trim().max(255, 'Ghi chú tối đa 255 ký tự').optional().default(''),
  // Ngày giao dịch: regex khóa cứng chuẩn ISO `YYYY-MM-DD` để so sánh khoảng ngày và `strftime('%Y-%m', ...)` hoạt động đúng
  transaction_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày giao dịch phải theo định dạng YYYY-MM-DD'),
})

// ============================================================
// HÀM HỖ TRỢ NGHIỆP VỤ KẾ TOÁN & CẢNH BÁO CHI TIÊU
// ============================================================

// Quy đổi số tiền sang biến động số dư ví: Thu nhập cộng vào (+amount), Chi tiêu trừ ra (-amount)
// Khi cần hoàn tác (revert) một giao dịch cũ, chỉ việc đảo dấu `-getBalanceDelta(oldTx.type, oldTx.amount)`
const getBalanceDelta = (type, amount) => (type === 'income' ? amount : -amount)

// Kiểm tra cảnh báo vượt ngân sách danh mục & vượt tổng thu nhập tháng ngay sau khi ghi/sửa khoản chi
async function checkSpendingAlerts(userId, categoryId, type, transactionDate) {
  // Bước 1: Chỉ phát sinh cảnh báo với khoản Chi (`expense`) có ngày hợp lệ; khoản Thu bỏ qua ngay
  if (type !== 'expense' || !transactionDate) {
    return { budgetAlert: null, incomeAlert: null }
  }

  // Tách năm và tháng từ chuỗi `YYYY-MM-DD` để đối chiếu đúng kỳ ngân sách của tháng phát sinh giao dịch
  const [yearStr, monthStr] = transactionDate.split('-')
  const year = Number(yearStr)
  const month = Number(monthStr)
  const ym = `${yearStr}-${monthStr}`

  // Bước 2: Kiểm tra cảnh báo ngân sách của riêng danh mục vừa chi
  let budgetAlert = null
  // Truy vấn bảng `budgets` JOIN `categories` để lấy hạn mức (`amount_limit`) và tên danh mục trong tháng/năm tương ứng
  const budget = await db
    .prepare(
      `SELECT b.amount_limit, c.name AS category_name
       FROM budgets b
       JOIN categories c ON c.id = b.category_id
       WHERE b.user_id = ? AND b.category_id = ? AND b.month = ? AND b.year = ?`
    )
    .get(userId, categoryId, month, year)

  // Chỉ tính cảnh báo ngân sách nếu người dùng đã thiết lập hạn mức cho danh mục này trong tháng
  if (budget) {
    // Cộng tổng tiền thực tế đã chi (`type = 'expense'`) của danh mục trong tháng `ym` (COALESCE đảm bảo trả 0 khi chưa có dòng nào)
    const { spent } = await db
      .prepare(
        `SELECT COALESCE(SUM(amount), 0) AS spent
         FROM transactions
         WHERE user_id = ? AND category_id = ? AND type = 'expense'
           AND strftime('%Y-%m', transaction_date) = ?`
      )
      .get(userId, categoryId, ym)

    // Tính % đã sử dụng (làm tròn 1 chữ số thập phân bằng `* 1000 / 10`) và số tiền hạn mức còn lại
    const percentage = Math.round((spent / budget.amount_limit) * 1000) / 10
    const remaining = budget.amount_limit - spent

    // Phân cấp cảnh báo: >= 100% hoặc chi vượt hạn mức -> mức đỏ (`exceeded`); từ 70% đến < 100% -> mức vàng (`warning`)
    if (spent > budget.amount_limit || percentage >= 100) {
      budgetAlert = {
        level: 'exceeded',
        categoryName: budget.category_name,
        spent,
        limit: budget.amount_limit,
        overAmount: Math.max(0, spent - budget.amount_limit),
        percentage,
      }
    } else if (percentage >= 70) {
      budgetAlert = {
        level: 'warning',
        categoryName: budget.category_name,
        spent,
        limit: budget.amount_limit,
        remaining,
        percentage,
      }
    }
  }

  // Bước 3: Kiểm tra cảnh báo tổng chi toàn tháng vượt tổng thu nhập toàn tháng
  let incomeAlert = null
  // Tính tổng Thu và tổng Chi trong tháng `ym` bằng SUM có điều kiện; giao dịch `transfer` tự động bị loại vì không khớp 2 nhánh CASE
  const monthly = await db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS totalIncome,
         COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS totalExpense
       FROM transactions
       WHERE user_id = ? AND strftime('%Y-%m', transaction_date) = ?`
    )
    .get(userId, ym)

  // Chỉ bật cảnh báo khi tháng đó đã có ghi nhận thu nhập (`totalIncome > 0`) và tổng chi vượt tổng thu
  if (monthly.totalIncome > 0 && monthly.totalExpense > monthly.totalIncome) {
    incomeAlert = {
      level: 'exceeded',
      totalIncome: monthly.totalIncome,
      totalExpense: monthly.totalExpense,
      overAmount: monthly.totalExpense - monthly.totalIncome,
    }
  }

  return { budgetAlert, incomeAlert }
}

// ============================================================
// CÁC ENDPOINT QUẢN LÝ GIAO DỊCH
// ============================================================

// GET /api/transactions - Lọc nâng cao + Tìm kiếm + Phân trang
router.get('/', async (req, res, next) => {
  try {
    // Bước 1: Đọc toàn bộ tham số lọc, tìm kiếm và phân trang từ query string
    const {
      month,
      year,
      startDate,
      endDate,
      type,
      walletId,
      categoryId,
      search,
      page = 1,
      limit = 20,
    } = req.query

    // Khởi tạo mảng mệnh đề WHERE động và mảng tham số bind (tránh SQL injection); luôn khóa theo `t.user_id = ?`
    const whereClauses = ['t.user_id = ?']
    const params = [req.user.id]

    // Bước 2: Xây dựng điều kiện lọc thời gian - ưu tiên khoảng ngày (`startDate`/`endDate`) nếu có, ngược lại lọc theo `month`/`year`
    if (startDate || endDate) {
      if (startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
        whereClauses.push('t.transaction_date >= ?')
        params.push(startDate)
      }
      if (endDate && /^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
        whereClauses.push('t.transaction_date <= ?')
        params.push(endDate)
      }
    } else if (month && year) {
      // Đệm số 0 đầu tháng (vd: 5 -> '05') để khớp định dạng `YYYY-MM` của hàm SQLite `strftime('%Y-%m', ...)`
      const monthStr = String(month).padStart(2, '0')
      whereClauses.push("strftime('%Y-%m', t.transaction_date) = ?")
      params.push(`${year}-${monthStr}`)
    }

    // Bước 3: Nối thêm các điều kiện lọc tùy chọn theo loại giao dịch, ví, danh mục và từ khóa tìm kiếm
    if (type === 'income' || type === 'expense' || type === 'transfer') {
      whereClauses.push('t.type = ?')
      params.push(type)
    }
    if (walletId) {
      // Khi lọc theo 1 ví, lấy cả giao dịch dùng ví đó làm ví chính (`wallet_id`) lẫn ví nhận chuyển tiền (`to_wallet_id`)
      whereClauses.push('(t.wallet_id = ? OR t.to_wallet_id = ?)')
      params.push(Number(walletId), Number(walletId))
    }
    if (categoryId) {
      whereClauses.push('t.category_id = ?')
      params.push(Number(categoryId))
    }
    if (search && search.trim()) {
      // Tìm gần đúng (LIKE) theo ghi chú giao dịch hoặc tên danh mục (`COALESCE` xử lý giao dịch `transfer` không có danh mục)
      whereClauses.push("(t.note LIKE ? OR COALESCE(c.name, '') LIKE ?)")
      const keyword = `%${search.trim()}%`
      params.push(keyword, keyword)
    }

    // Ghép toàn bộ điều kiện thành chuỗi WHERE hoàn chỉnh dùng chung cho cả 2 truy vấn (tổng hợp và lấy trang)
    const whereSQL = whereClauses.join(' AND ')

    // Bước 4: Tính tổng số dòng thỏa bộ lọc & tổng Thu/Chi trên toàn bộ tập lọc (không tính `transfer` vào Thu/Chi)
    // Phải LEFT JOIN `categories` vì `whereSQL` có thể lọc theo tên danh mục (`c.name`)
    const summaryRow = await db
      .prepare(
        `SELECT
           COUNT(*) AS total,
           COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0) AS totalIncome,
           COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) AS totalExpense
         FROM transactions t
         LEFT JOIN categories c ON t.category_id = c.id
         WHERE ${whereSQL}`
      )
      .get(...params)

    // Bước 5: Chuẩn hóa tham số phân trang: `page >= 1`, `limit` trong khoảng 1..100 để tránh truy vấn quá nặng
    const pageNum = Math.max(1, parseInt(page, 10) || 1)
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20))
    const offset = (pageNum - 1) * limitNum
    const totalPages = Math.max(1, Math.ceil(summaryRow.total / limitNum))

    // Bước 6: Truy vấn danh sách giao dịch của trang hiện tại
    // - JOIN `wallets w` lấy thông tin ví nguồn (mọi giao dịch đều có ví nguồn)
    // - LEFT JOIN `wallets w2` lấy tên ví đích (chỉ có giá trị với giao dịch `transfer`)
    // - LEFT JOIN `categories c` lấy tên/icon/màu danh mục (có thể NULL với `transfer`)
    // - Sắp xếp theo ngày giao dịch mới nhất trước, cùng ngày thì giao dịch tạo sau (`id DESC`) lên trước
    const transactions = await db
      .prepare(
        `SELECT t.*,
                w.name AS wallet_name, w.type AS wallet_type, w.color AS wallet_color,
                w2.name AS to_wallet_name,
                c.name AS category_name, c.icon AS category_icon, c.color AS category_color
         FROM transactions t
         JOIN wallets w ON t.wallet_id = w.id
         LEFT JOIN wallets w2 ON t.to_wallet_id = w2.id
         LEFT JOIN categories c ON t.category_id = c.id
         WHERE ${whereSQL}
         ORDER BY t.transaction_date DESC, t.id DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, limitNum, offset)

    // Bước 7: Trả danh sách giao dịch kèm tóm tắt Thu/Chi và thông tin phân trang
    res.json({
      success: true,
      data: {
        transactions,
        summary: {
          totalIncome: summaryRow.totalIncome,
          totalExpense: summaryRow.totalExpense,
        },
        pagination: {
          page: pageNum,
          limit: limitNum,
          total: summaryRow.total,
          totalPages,
        },
      },
    })
  } catch (err) {
    next(err)
  }
})

// POST /api/transactions - Ghi nhận giao dịch Thu hoặc Chi mới
router.post('/', validate(transactionSchema), async (req, res, next) => {
  try {
    // Bước 1: Lấy dữ liệu đã qua kiểm tra của `transactionSchema`
    const { wallet_id, category_id, type, amount, note, transaction_date } = req.body

    // Bước 2: Xác minh ví tồn tại, thuộc user hiện tại và chưa bị lưu trữ (`is_archived = 0`)
    const wallet = await db
      .prepare('SELECT id FROM wallets WHERE id = ? AND user_id = ? AND is_archived = 0')
      .get(wallet_id, req.user.id)
    if (!wallet) {
      return res.status(404).json({ success: false, message: 'Ví không tồn tại' })
    }

    // Bước 3: Xác minh danh mục tồn tại (là danh mục mặc định hoặc danh mục cá nhân của user)
    // và kiểm tra loại danh mục (`category.type`) phải khớp với loại giao dịch (`income` đi với `income`, `expense` đi với `expense`)
    const category = await db
      .prepare('SELECT id, type FROM categories WHERE id = ? AND (is_default = 1 OR user_id = ?)')
      .get(category_id, req.user.id)
    if (!category) {
      return res.status(404).json({ success: false, message: 'Danh mục không tồn tại' })
    }
    if (category.type !== type) {
      return res.status(400).json({ success: false, message: 'Danh mục không khớp với loại giao dịch' })
    }

    // Bước 4: Ghi giao dịch và cập nhật số dư ví trong cùng 1 transaction nguyên tử
    const newTx = await runTransaction(async () => {
      // 4a. Chèn bản ghi giao dịch mới vào bảng `transactions`
      const result = await db
        .prepare(
          `INSERT INTO transactions (user_id, wallet_id, category_id, type, amount, note, transaction_date)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(req.user.id, wallet_id, category_id, type, amount, note, transaction_date)

      // 4b. Tính biến động số dư (+amount nếu Thu, -amount nếu Chi) rồi cộng trực tiếp vào `wallets.balance`
      const delta = getBalanceDelta(type, amount)
      await db.prepare('UPDATE wallets SET balance = balance + ? WHERE id = ? AND user_id = ?').run(
        delta,
        wallet_id,
        req.user.id
      )

      // 4c. Đọc lại bản ghi giao dịch vừa chèn để trả về cho frontend
      return await db.prepare('SELECT * FROM transactions WHERE id = ?').get(Number(result.lastInsertRowid))
    })

    // Bước 5: Chạy kiểm tra cảnh báo ngân sách & vượt thu nhập ngay sau khi ghi nhận khoản chi
    const alerts = await checkSpendingAlerts(req.user.id, category_id, type, transaction_date)
    res.status(201).json({ success: true, data: newTx, alerts })
  } catch (err) {
    next(err)
  }
})

// PUT /api/transactions/:id - Chỉnh sửa giao dịch Thu / Chi đã có
router.put('/:id', validate(transactionSchema), async (req, res, next) => {
  try {
    // Bước 1: Tìm giao dịch cũ trong DB theo `id` và `user_id` để có số tiền/ví/loại cũ phục vụ hoàn tác
    const oldTx = await db
      .prepare('SELECT * FROM transactions WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user.id)

    if (!oldTx) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy giao dịch' })
    }
    // Chặn sửa trực tiếp giao dịch chuyển ví vì nó liên quan đến 2 ví; muốn đổi cần xóa và chuyển lại
    if (oldTx.type === 'transfer') {
      return res.status(400).json({ success: false, message: 'Không thể sửa giao dịch chuyển ví' })
    }

    // Bước 2: Lấy dữ liệu mới và kiểm tra tính hợp lệ của ví mới & danh mục mới
    const { wallet_id, category_id, type, amount, note, transaction_date } = req.body

    const wallet = await db
      .prepare('SELECT id FROM wallets WHERE id = ? AND user_id = ? AND is_archived = 0')
      .get(wallet_id, req.user.id)
    if (!wallet) {
      return res.status(404).json({ success: false, message: 'Ví không tồn tại' })
    }

    const category = await db
      .prepare('SELECT id, type FROM categories WHERE id = ? AND (is_default = 1 OR user_id = ?)')
      .get(category_id, req.user.id)
    if (!category) {
      return res.status(404).json({ success: false, message: 'Danh mục không tồn tại' })
    }
    if (category.type !== type) {
      return res.status(400).json({ success: false, message: 'Danh mục không khớp với loại giao dịch' })
    }

    // Bước 3: Cập nhật giao dịch theo quy trình kế toán 3 bước trong cùng 1 transaction:
    // Hoàn tác số dư ví cũ -> cập nhật dòng giao dịch -> áp số dư mới vào ví mới
    // Cách làm này xử lý đúng mọi kịch bản: đổi số tiền, đổi từ Thu sang Chi (hoặc ngược lại), hay đổi sang ví khác
    const updatedTx = await runTransaction(async () => {
      // 3a. Hoàn tác (revert) biến động cũ về ví cũ: nếu cũ là Chi (-100k) thì cộng lại +100k; nếu cũ là Thu (+100k) thì trừ đi -100k
      const revertDelta = -getBalanceDelta(oldTx.type, oldTx.amount)
      await db.prepare('UPDATE wallets SET balance = balance + ? WHERE id = ? AND user_id = ?').run(
        revertDelta,
        oldTx.wallet_id,
        req.user.id
      )

      // 3b. Ghi đè thông tin mới vào bản ghi trong bảng `transactions`
      await db.prepare(
        `UPDATE transactions
         SET wallet_id = ?, category_id = ?, type = ?, amount = ?, note = ?, transaction_date = ?
         WHERE id = ? AND user_id = ?`
      ).run(wallet_id, category_id, type, amount, note, transaction_date, oldTx.id, req.user.id)

      // 3c. Áp biến động số dư mới vào ví mới (kể cả khi ví mới trùng ví cũ thì kết quả cộng trừ vẫn khớp tuyệt đối)
      const applyDelta = getBalanceDelta(type, amount)
      await db.prepare('UPDATE wallets SET balance = balance + ? WHERE id = ? AND user_id = ?').run(
        applyDelta,
        wallet_id,
        req.user.id
      )

      // 3d. Đọc lại bản ghi sau khi cập nhật
      return await db.prepare('SELECT * FROM transactions WHERE id = ?').get(oldTx.id)
    })

    // Bước 4: Đánh giá lại cảnh báo ngân sách & thu nhập sau khi số tiền/danh mục/ngày thay đổi
    const alerts = await checkSpendingAlerts(req.user.id, category_id, type, transaction_date)
    res.json({ success: true, data: updatedTx, alerts })
  } catch (err) {
    next(err)
  }
})

// DELETE /api/transactions/:id - Xóa giao dịch và tự động hoàn lại số dư ví
router.delete('/:id', async (req, res, next) => {
  try {
    // Bước 1: Tìm bản ghi giao dịch cần xóa thuộc quyền sở hữu của user hiện tại
    const oldTx = await db
      .prepare('SELECT * FROM transactions WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user.id)

    if (!oldTx) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy giao dịch' })
    }

    // Bước 2: Nhánh riêng cho giao dịch chuyển ví nội bộ (`type === 'transfer'`)
    if (oldTx.type === 'transfer') {
      // Bảo vệ tương thích dữ liệu cũ: nếu bản ghi transfer thời kỳ đầu chưa có `to_wallet_id` thì không biết trừ lại ví nào
      if (!oldTx.to_wallet_id) {
        return res.status(400).json({
          success: false,
          message: 'Giao dịch chuyển ví cũ chưa lưu ví đích nên không thể hoàn tác tự động',
        })
      }

      // Chạy trong 1 transaction: cộng trả tiền về ví nguồn, trừ lại tiền ở ví đích rồi xóa dòng lịch sử
      await runTransaction(async () => {
        // Cộng trả `oldTx.amount` cho ví nguồn (`oldTx.wallet_id`)
        await db.prepare('UPDATE wallets SET balance = balance + ? WHERE id = ? AND user_id = ?').run(
          oldTx.amount,
          oldTx.wallet_id,
          req.user.id
        )
        // Trừ lại `oldTx.amount` ở ví đích (`oldTx.to_wallet_id`)
        await db.prepare('UPDATE wallets SET balance = balance - ? WHERE id = ? AND user_id = ?').run(
          oldTx.amount,
          oldTx.to_wallet_id,
          req.user.id
        )
        // Xóa bản ghi giao dịch chuyển ví khỏi bảng `transactions`
        await db.prepare('DELETE FROM transactions WHERE id = ? AND user_id = ?').run(oldTx.id, req.user.id)
      })

      return res.json({ success: true, message: 'Đã xóa giao dịch chuyển ví và hoàn lại số dư cả 2 ví' })
    }

    // Bước 3: Nhánh cho giao dịch Thu / Chi thông thường - hoàn tác số dư ví và xóa bản ghi trong 1 transaction
    await runTransaction(async () => {
      // Đảo dấu biến động ban đầu: xóa khoản Chi thì cộng lại tiền vào ví; xóa khoản Thu thì trừ lại tiền khỏi ví
      const revertDelta = -getBalanceDelta(oldTx.type, oldTx.amount)
      await db.prepare('UPDATE wallets SET balance = balance + ? WHERE id = ? AND user_id = ?').run(
        revertDelta,
        oldTx.wallet_id,
        req.user.id
      )

      // Xóa bản ghi khỏi bảng `transactions`
      await db.prepare('DELETE FROM transactions WHERE id = ? AND user_id = ?').run(oldTx.id, req.user.id)
    })

    // Bước 4: Trả thông báo xóa thành công
    res.json({ success: true, message: 'Đã xóa giao dịch và hoàn lại số dư ví' })
  } catch (err) {
    next(err)
  }
})

module.exports = router