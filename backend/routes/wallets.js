/**
 * API QUẢN LÝ VÍ TIỀN & CHUYỂN TIỀN NỘI BỘ (/api/wallets)
 * ------------------------------------------------------------
 * Mọi route đều qua `authMiddleware` và lọc theo `user_id = req.user.id` để cách ly dữ liệu.
 * - GET    /api/wallets          -> lấy danh sách ví đang dùng + tổng số dư toàn bộ ví
 * - POST   /api/wallets          -> tạo ví mới (cash / bank / ewallet)
 * - POST   /api/wallets/transfer -> chuyển tiền giữa 2 ví (trừ ví nguồn, cộng ví đích,
 *                                   ghi nhận type = 'transfer' để không làm lệch Tổng thu/chi tháng)
 * - PUT    /api/wallets/:id      -> sửa tên, loại, màu hoặc số dư ví
 * - DELETE /api/wallets/:id      -> xóa ví (chặn xóa ví duy nhất hoặc ví đã có giao dịch)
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
// Áp dụng xác thực JWT cho toàn bộ các endpoint trong router ví; sau bước này `req.user.id` luôn có giá trị
router.use(authMiddleware)

// ============================================================
// SCHEMA KIỂM TRA DỮ LIỆU ĐẦU VÀO (ZOD)
// ============================================================

// Schema kiểm tra payload khi tạo ví mới (và dùng kết hợp `.partial()` khi cập nhật từng phần ở PUT /:id)
const walletSchema = z.object({
  // Tên ví: tự động cắt khoảng trắng đầu/cuối, bắt buộc 1..50 ký tự
  name: z.string().trim().min(1, 'Tên ví không được để trống').max(50, 'Tên ví tối đa 50 ký tự'),
  // Loại ví chỉ nhận 1 trong 3 giá trị cố định: tiền mặt, ngân hàng hoặc ví điện tử
  type: z.enum(['cash', 'bank', 'ewallet'], { message: 'Loại ví phải là cash, bank hoặc ewallet' }),
  // Số dư ban đầu: dùng `z.coerce.number()` để ép kiểu chuỗi số từ form/JSON sang số nguyên (VNĐ không có phần thập phân), mặc định 0
  balance: z.coerce.number().int('Số dư phải là số nguyên').default(0),
  // Tên icon hiển thị trên giao diện, mặc định 'wallet' nếu client không truyền
  icon: z.string().trim().default('wallet'),
  // Mã màu hiển thị thẻ ví trên UI, mặc định màu xanh ngọc '#0D9488'
  color: z.string().trim().default('#0D9488'),
})

// Schema kiểm tra payload khi chuyển tiền nội bộ giữa 2 ví của cùng 1 người dùng
const transferSchema = z.object({
  // ID ví nguồn: ép sang số nguyên dương vì input select trên form thường gửi dạng chuỗi
  from_wallet_id: z.coerce.number().int().positive('Vui lòng chọn ví nguồn'),
  // ID ví đích: ép sang số nguyên dương tương tự ví nguồn
  to_wallet_id: z.coerce.number().int().positive('Vui lòng chọn ví đích'),
  // Số tiền chuyển: bắt buộc là số nguyên dương (> 0) để tránh giao dịch 0đ hoặc số âm làm đảo chiều chuyển tiền
  amount: z.coerce.number().int('Số tiền phải là số nguyên').positive('Số tiền phải lớn hơn 0'),
  // Ngày thực hiện chuyển tiền: dùng regex khóa cứng định dạng ISO `YYYY-MM-DD` để SQLite `strftime` và sắp xếp ngày chạy chính xác
  transaction_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày giao dịch phải theo định dạng YYYY-MM-DD'),
  // Ghi chú đính kèm (không bắt buộc, tối đa 200 ký tự, mặc định chuỗi rỗng)
  note: z.string().trim().max(200).optional().default(''),
})

// ============================================================
// CÁC ENDPOINT QUẢN LÝ VÍ TIỀN
// ============================================================

// GET /api/wallets - Lấy danh sách ví đang hoạt động và tổng số dư tài sản
router.get('/', async (req, res, next) => {
  try {
    // Bước 1: Truy vấn bảng `wallets`, chỉ lấy các ví thuộc về user hiện tại và chưa bị lưu trữ (`is_archived = 0`), sắp theo thứ tự tạo (`id ASC`)
    const wallets = await db
      .prepare('SELECT * FROM wallets WHERE user_id = ? AND is_archived = 0 ORDER BY id ASC')
      .all(req.user.id)

    // Bước 2: Cộng dồn số dư tất cả các ví đang dùng để hiển thị KPI tổng tài sản trên frontend
    const totalBalance = wallets.reduce((sum, w) => sum + w.balance, 0)
    // Bước 3: Trả về danh sách ví kèm tổng số dư
    res.json({ success: true, data: { wallets, totalBalance } })
  } catch (err) {
    // Đẩy lỗi bất ngờ sang error-handling middleware tập trung
    next(err)
  }
})

// POST /api/wallets - Tạo ví tiền mới cho người dùng hiện tại
router.post('/', validate(walletSchema), async (req, res, next) => {
  try {
    // Bước 1: Lấy dữ liệu đã được `validate(walletSchema)` chuẩn hóa và điền giá trị mặc định
    const { name, type, balance, icon, color } = req.body

    // Bước 2: Thêm bản ghi ví mới vào bảng `wallets` gắn với `req.user.id`
    const result = await db
      .prepare(
        'INSERT INTO wallets (user_id, name, type, balance, icon, color) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(req.user.id, name, type, balance, icon, color)

    // Bước 3: Đọc lại bản ghi ví vừa tạo theo `lastInsertRowid` (ép `Number(...)` vì SQLite có thể trả BigInt) để có đủ các cột mặc định từ DB
    const wallet = await db.prepare('SELECT * FROM wallets WHERE id = ?').get(Number(result.lastInsertRowid))
    // Bước 4: Trả HTTP 201 (Created) kèm thông tin ví mới
    res.status(201).json({ success: true, data: wallet })
  } catch (err) {
    next(err)
  }
})

// POST /api/wallets/transfer - Chuyển tiền nội bộ giữa 2 ví
router.post('/transfer', validate(transferSchema), async (req, res, next) => {
  try {
    // Bước 1: Lấy thông tin chuyển tiền đã qua bước kiểm tra kiểu & định dạng của `transferSchema`
    const { from_wallet_id, to_wallet_id, amount, transaction_date, note } = req.body

    // Bước 2: Chặn trường hợp chuyển từ một ví sang chính nó (vô nghĩa và sinh lịch sử rác)
    if (from_wallet_id === to_wallet_id) {
      return res.status(400).json({ success: false, message: 'Ví nguồn và ví đích phải khác nhau' })
    }

    // Bước 3: Truy vấn kiểm tra cả ví nguồn và ví đích phải tồn tại, thuộc quyền sở hữu của user và đang hoạt động (`is_archived = 0`)
    const fromWallet = await db
      .prepare('SELECT * FROM wallets WHERE id = ? AND user_id = ? AND is_archived = 0')
      .get(from_wallet_id, req.user.id)
    const toWallet = await db
      .prepare('SELECT * FROM wallets WHERE id = ? AND user_id = ? AND is_archived = 0')
      .get(to_wallet_id, req.user.id)

    // Nếu thiếu một trong hai ví (không tồn tại hoặc thuộc user khác) thì dừng và trả 404
    if (!fromWallet || !toWallet) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy ví nguồn hoặc ví đích' })
    }

    // Bước 4: Bọc toàn bộ thao tác trong 1 transaction SQLite để đảm bảo tính nguyên tử (atomic):
    // trừ ví nguồn, cộng ví đích và lưu lịch sử `transfer` phải cùng thành công hoặc cùng rollback
    await runTransaction(async () => {
      // 4a. Trừ số tiền `amount` khỏi ví nguồn (có điều kiện `user_id = ?` để tăng lớp bảo vệ)
      await db.prepare('UPDATE wallets SET balance = balance - ? WHERE id = ? AND user_id = ?').run(
        amount,
        fromWallet.id,
        req.user.id
      )
      // 4b. Cộng đúng số tiền `amount` vào ví đích -> tổng số dư toàn bộ ví của user giữ nguyên không đổi
      await db.prepare('UPDATE wallets SET balance = balance + ? WHERE id = ? AND user_id = ?').run(
        amount,
        toWallet.id,
        req.user.id
      )

      // 4c. Tạo ghi chú tự động thể hiện chiều chuyển tiền (`Ví nguồn → Ví đích`), nối thêm ghi chú người dùng nếu có
      const transferNote = note
        ? `Chuyển ${fromWallet.name} → ${toWallet.name}: ${note}`
        : `Chuyển ${fromWallet.name} → ${toWallet.name}`

      // 4d. Lưu lịch sử vào bảng `transactions` với `type = 'transfer'`, `category_id = NULL` và lưu cả `wallet_id` + `to_wallet_id`:
      // - Nhờ `type = 'transfer'`, các truy vấn thống kê Thu/Chi (chỉ cộng `income`/`expense`) không bị lệch.
      // - Nhờ lưu `to_wallet_id`, sau này nếu xóa giao dịch chuyển ví thì hệ thống hoàn tác được số dư cả 2 ví.
      await db.prepare(
        `INSERT INTO transactions (user_id, wallet_id, to_wallet_id, category_id, type, amount, note, transaction_date)
         VALUES (?, ?, ?, NULL, 'transfer', ?, ?, ?)`
      ).run(req.user.id, fromWallet.id, toWallet.id, amount, transferNote, transaction_date)
    })

    // Bước 5: Trả kết quả chuyển tiền thành công
    res.status(201).json({ success: true, message: 'Chuyển tiền giữa các ví thành công' })
  } catch (err) {
    next(err)
  }
})

// PUT /api/wallets/:id - Cập nhật thông tin hoặc điều chỉnh số dư ví
// Dùng `walletSchema.partial()` để cho phép client chỉ gửi những trường cần sửa (không bắt buộc gửi đủ mọi trường)
router.put('/:id', validate(walletSchema.partial()), async (req, res, next) => {
  try {
    // Bước 1: Kiểm tra ví cần sửa có tồn tại và thuộc quyền sở hữu của user hiện tại không
    const wallet = await db
      .prepare('SELECT * FROM wallets WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user.id)

    if (!wallet) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy ví' })
    }

    // Bước 2: Gộp dữ liệu mới từ `req.body` với dữ liệu cũ đang có trong DB bằng toán tử `??`
    // (dùng `??` thay vì `||` để giá trị hợp lệ như `balance = 0` không bị rơi về số dư cũ)
    const updated = {
      name: req.body.name ?? wallet.name,
      type: req.body.type ?? wallet.type,
      balance: req.body.balance ?? wallet.balance,
      icon: req.body.icon ?? wallet.icon,
      color: req.body.color ?? wallet.color,
    }

    // Bước 3: Cập nhật các trường mới vào bảng `wallets`
    await db.prepare(
      'UPDATE wallets SET name = ?, type = ?, balance = ?, icon = ?, color = ? WHERE id = ? AND user_id = ?'
    ).run(updated.name, updated.type, updated.balance, updated.icon, updated.color, wallet.id, req.user.id)

    // Bước 4: Đọc lại bản ghi ví sau khi cập nhật và trả về cho client
    const newWallet = await db.prepare('SELECT * FROM wallets WHERE id = ?').get(wallet.id)
    res.json({ success: true, data: newWallet })
  } catch (err) {
    next(err)
  }
})

// DELETE /api/wallets/:id - Xóa ví tiền (kèm các ràng buộc bảo toàn dữ liệu)
router.delete('/:id', async (req, res, next) => {
  try {
    // Bước 1: Xác minh ví tồn tại và thuộc về user đang đăng nhập
    const wallet = await db
      .prepare('SELECT * FROM wallets WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user.id)

    if (!wallet) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy ví' })
    }

    // Bước 2: Ràng buộc an toàn 1 - Đếm số ví đang hoạt động; mỗi user phải luôn còn tối thiểu 1 ví để ghi nhận giao dịch
    const walletCount = (
      await db
        .prepare('SELECT COUNT(*) as count FROM wallets WHERE user_id = ? AND is_archived = 0')
        .get(req.user.id)
    ).count
    if (walletCount <= 1) {
      return res.status(400).json({ success: false, message: 'Không thể xóa ví duy nhất của bạn' })
    }

    // Bước 3: Ràng buộc an toàn 2 - Kiểm tra xem ví có từng là ví chính (`wallet_id`) hoặc ví nhận chuyển tiền (`to_wallet_id`) trong `transactions` chưa
    // Nếu đã có giao dịch gắn vào thì chặn xóa để tránh mồ côi lịch sử giao dịch và sai lệch báo cáo
    const txCount = (
      await db
        .prepare('SELECT COUNT(*) as count FROM transactions WHERE (wallet_id = ? OR to_wallet_id = ?) AND user_id = ?')
        .get(wallet.id, wallet.id, req.user.id)
    ).count
    if (txCount > 0) {
      return res.status(400).json({
        success: false,
        message: 'Ví này đang có giao dịch, không thể xóa',
      })
    }

    // Bước 4: Khi vượt qua đủ các điều kiện an toàn, xóa hẳn ví khỏi bảng `wallets`
    await db.prepare('DELETE FROM wallets WHERE id = ? AND user_id = ?').run(wallet.id, req.user.id)
    res.json({ success: true, message: 'Đã xóa ví thành công' })
  } catch (err) {
    next(err)
  }
})

module.exports = router