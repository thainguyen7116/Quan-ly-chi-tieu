/**
 * KHỞI TẠO & QUẢN LÝ CƠ SỞ DỮ LIỆU SQLITE / TURSO CLOUD (@libsql/client)
 * ------------------------------------------------------------
 * Hỗ trợ tự động 2 chế độ:
 * - Chế độ Cloud (Render / Production): khi có biến môi trường `TURSO_DATABASE_URL`
 *   (+ `TURSO_AUTH_TOKEN`), toàn bộ dữ liệu được lưu vĩnh viễn trên Turso SQLite Cloud
 *   (không bao giờ mất khi redeploy hay restart server).
 * - Chế độ Cục bộ (máy cá nhân): khi không có `TURSO_DATABASE_URL`, tự mở file SQLite
 *   `expenses.db` (hoặc `DB_PATH` nếu có) với khóa ngoại & chế độ WAL.
 *
 * Kiến trúc truy vấn bất đồng bộ & Transaction an toàn:
 * - Cung cấp API quen thuộc `await db.prepare(sql).get/all/run(...)` và `await db.exec(sql)`.
 * - `await runTransaction(async () => { ... })` dùng `AsyncLocalStorage` gắn transaction
 *   hiện hành vào ngữ cảnh async, giúp mọi câu SQL gọi bên trong (kể cả qua hàm phụ)
 *   đều chạy chung 1 giao dịch nguyên tử (thành công hết hoặc tự động ROLLBACK khi lỗi).
 * - `await initDb()` chạy 1 lần lúc khởi động server để tạo 8 bảng, migration cột mới,
 *   seed 15 danh mục mặc định và khởi tạo tài khoản/quyền Admin.
 */
// === 1. Kết nối libSQL (Turso Cloud hoặc SQLite cục bộ) & Transaction ===
const { createClient } = require('@libsql/client')
const { AsyncLocalStorage } = require('node:async_hooks')
const { pathToFileURL } = require('node:url')
const bcrypt = require('bcryptjs')
const fs = require('fs')
const path = require('path')

const tursoUrl = process.env.TURSO_DATABASE_URL?.trim()
const tursoAuthToken = process.env.TURSO_AUTH_TOKEN?.trim()
const isTurso = Boolean(tursoUrl)

let client
if (isTurso) {
  // Kết nối Turso SQLite Cloud qua libsql:// hoặc https://
  client = createClient({
    url: tursoUrl,
    authToken: tursoAuthToken || undefined,
  })
} else {
  // Chạy cục bộ: mở (hoặc tự tạo mới) file expenses.db trong thư mục backend/ hoặc DB_PATH
  const dbPath = process.env.DB_PATH
    ? path.resolve(process.env.DB_PATH)
    : path.join(__dirname, 'expenses.db')
  fs.mkdirSync(path.dirname(dbPath), { recursive: true })
  client = createClient({
    url: pathToFileURL(dbPath).href,
  })
}

// Lưu ngữ cảnh transaction đang mở cho từng luồng async (tránh xung đột giữa các request song song)
const txStorage = new AsyncLocalStorage()

// Trả về transaction đang mở (nếu đang ở trong runTransaction) hoặc client gốc
function getExecutor() {
  return txStorage.getStore() || client
}

// Chuẩn hóa dòng dữ liệu trả về từ libSQL thành plain object JS và chuyển BigInt -> Number để JSON.stringify không lỗi
function normalizeRow(row) {
  if (!row) return undefined
  const out = {}
  for (const [k, v] of Object.entries(row)) {
    out[k] = typeof v === 'bigint' ? Number(v) : v
  }
  return out
}

// Chuẩn hóa danh sách tham số đầu vào cho SQL (chuyển undefined thành null theo chuẩn SQLite)
function normalizeArgs(args) {
  return args.map((v) => (v === undefined ? null : v))
}

// Wrapper thống nhất cho mọi truy vấn SQL (hỗ trợ cả .get, .all, .run và .exec)
const db = {
  prepare(sql) {
    return {
      // Trả về 1 bản ghi đầu tiên hoặc undefined nếu không tìm thấy
      async get(...args) {
        const res = await getExecutor().execute({ sql, args: normalizeArgs(args) })
        return normalizeRow(res.rows[0])
      },
      // Trả về mảng tất cả các bản ghi khớp câu truy vấn
      async all(...args) {
        const res = await getExecutor().execute({ sql, args: normalizeArgs(args) })
        return res.rows.map(normalizeRow)
      },
      // Chạy lệnh ghi (INSERT/UPDATE/DELETE) và trả về { changes, lastInsertRowid }
      async run(...args) {
        const res = await getExecutor().execute({ sql, args: normalizeArgs(args) })
        return {
          changes: Number(res.rowsAffected ?? 0),
          lastInsertRowid: Number(res.lastInsertRowid ?? 0),
        }
      },
    }
  },
  // Chạy 1 hoặc nhiều câu lệnh DDL (CREATE TABLE, CREATE INDEX, PRAGMA, ALTER TABLE...)
  async exec(sql) {
    await getExecutor().executeMultiple(sql)
  },
  // Đóng kết nối DB khi kết thúc tiến trình (dùng trong script test)
  close() {
    client.close()
  },
}

// Helper chạy Transaction nguyên tử: thành công hết thì COMMIT, có bất kỳ lỗi nào thì ROLLBACK toàn bộ
async function runTransaction(fn) {
  // Nếu đã nằm bên trong 1 transaction cha -> chạy tiếp trong transaction hiện tại, tránh khóa lồng nhau
  if (txStorage.getStore()) {
    return await fn()
  }

  const tx = await client.transaction('write')
  try {
    const result = await txStorage.run(tx, () => fn())
    await tx.commit()
    return result
  } catch (err) {
    try {
      await tx.rollback()
    } catch {
      // Bỏ qua lỗi rollback nếu kết nối đã đóng
    }
    throw err
  } finally {
    tx.close()
  }
}

// === 2. Khởi tạo lược đồ bảng (Schema), Migration & Seed dữ liệu mặc định ===
async function ensureColumn(table, column, definition) {
  const columns = await db.prepare(`PRAGMA table_info(${table})`).all()
  if (!columns.some((col) => col.name === column)) {
    await db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
  }
}

let initPromise = null

function initDb() {
  if (initPromise) return initPromise
  initPromise = (async () => {
    // Bật kiểm tra toàn vẹn khóa ngoại và chế độ WAL khi chạy SQLite cục bộ
    if (!isTurso) {
      await db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;')
    } else {
      await db.exec('PRAGMA foreign_keys = ON;')
    }

    // 1. Bảng users: lưu thông tin tài khoản, tùy chọn cá nhân, quyền & phiên đăng nhập
    await db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        full_name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        currency TEXT DEFAULT 'VND',
        cycle_start_day INTEGER NOT NULL DEFAULT 1,
        hide_balance INTEGER NOT NULL DEFAULT 0,
        avatar TEXT,
        theme TEXT NOT NULL DEFAULT 'light',
        role TEXT NOT NULL DEFAULT 'user',
        status TEXT NOT NULL DEFAULT 'active',
        last_login_at TEXT,
        token_version INTEGER NOT NULL DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      )
    `)

    // 2. Bảng wallets: lưu các ví tiền của từng user (tiền mặt, ngân hàng, ví điện tử)
    await db.exec(`
      CREATE TABLE IF NOT EXISTS wallets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        type TEXT NOT NULL CHECK(type IN ('cash', 'bank', 'ewallet')),
        balance INTEGER NOT NULL DEFAULT 0,
        icon TEXT DEFAULT 'wallet',
        color TEXT DEFAULT '#0D9488',
        is_archived INTEGER DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `)

    // 3. Bảng categories: lưu danh mục thu/chi (user_id = NULL & is_default = 1 là danh mục mặc định dùng chung)
    await db.exec(`
      CREATE TABLE IF NOT EXISTS categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        name TEXT NOT NULL,
        type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
        icon TEXT DEFAULT 'tag',
        color TEXT DEFAULT '#64748B',
        is_default INTEGER DEFAULT 0,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `)

    // 4. Bảng transactions: lưu giao dịch thu, chi và chuyển khoản giữa 2 ví (wallet_id -> to_wallet_id)
    await db.exec(`
      CREATE TABLE IF NOT EXISTS transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        wallet_id INTEGER NOT NULL,
        to_wallet_id INTEGER,
        category_id INTEGER,
        type TEXT NOT NULL CHECK(type IN ('income', 'expense', 'transfer')),
        amount INTEGER NOT NULL CHECK(amount > 0),
        note TEXT DEFAULT '',
        transaction_date TEXT NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (wallet_id) REFERENCES wallets(id) ON DELETE RESTRICT,
        FOREIGN KEY (to_wallet_id) REFERENCES wallets(id) ON DELETE RESTRICT,
        FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
      )
    `)

    // 5. Bảng budgets: lưu hạn mức chi tiêu theo từng danh mục trong mỗi tháng/năm
    await db.exec(`
      CREATE TABLE IF NOT EXISTS budgets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        category_id INTEGER NOT NULL,
        month INTEGER NOT NULL CHECK(month BETWEEN 1 AND 12),
        year INTEGER NOT NULL,
        amount_limit INTEGER NOT NULL CHECK(amount_limit > 0),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE,
        UNIQUE(user_id, category_id, month, year)
      )
    `)

    // 6. Bảng password_reset_otps: lưu mã OTP 6 số (đã băm SHA-256) dùng cho luồng quên mật khẩu
    await db.exec(`
      CREATE TABLE IF NOT EXISTS password_reset_otps (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        channel TEXT NOT NULL CHECK(channel IN ('email', 'sms')),
        target TEXT NOT NULL,
        otp_hash TEXT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        expires_at INTEGER NOT NULL,
        used_at TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `)

    await db.exec(`
      CREATE INDEX IF NOT EXISTS idx_password_reset_otps_user
      ON password_reset_otps(user_id, created_at DESC)
    `)

    // 6b. Bảng registration_otps: lưu tạm thông tin đăng ký & mã OTP 6 số (đã băm) trước khi tạo user
    await db.exec(`
      CREATE TABLE IF NOT EXISTS registration_otps (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT UNIQUE NOT NULL,
        full_name TEXT NOT NULL,
        password_hash TEXT NOT NULL DEFAULT '',
        otp_hash TEXT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        expires_at INTEGER NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      )
    `)

    // Chỉ mục tăng tốc lọc và sắp xếp giao dịch theo người dùng và ngày mới nhất
    await db.exec(`
      CREATE INDEX IF NOT EXISTS idx_transactions_user_date
      ON transactions(user_id, transaction_date DESC)
    `)

    // 7. Bảng admin_audit_logs: lưu nhật ký mọi thao tác quản trị
    await db.exec(`
      CREATE TABLE IF NOT EXISTS admin_audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        admin_id INTEGER NOT NULL,
        target_user_id INTEGER,
        target_email TEXT,
        action TEXT NOT NULL,
        detail TEXT DEFAULT '',
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (admin_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `)

    await db.exec(`
      CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created
      ON admin_audit_logs(created_at DESC)
    `)

    // 8. Bảng feedbacks: lưu góp ý và đánh giá 1-5 sao của người dùng gửi lên chủ dự án
    await db.exec(`
      CREATE TABLE IF NOT EXISTS feedbacks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
        category TEXT NOT NULL DEFAULT 'general',
        content TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'unread' CHECK(status IN ('unread', 'read')),
        admin_reply TEXT DEFAULT '',
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `)

    await db.exec(`
      CREATE INDEX IF NOT EXISTS idx_feedbacks_status_created
      ON feedbacks(status, created_at DESC)
    `)

    // 9. Bảng announcements: lưu thông báo cập nhật / tính năng mới do Admin đăng cho toàn bộ người dùng
    await db.exec(`
      CREATE TABLE IF NOT EXISTS announcements (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        admin_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        type TEXT NOT NULL DEFAULT 'feature' CHECK(type IN ('feature', 'update', 'notice')),
        version TEXT DEFAULT '',
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (admin_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `)

    await db.exec(`
      CREATE INDEX IF NOT EXISTS idx_announcements_created
      ON announcements(created_at DESC)
    `)

    // 10. Bảng announcement_reads: lưu dấu đã đọc từng thông báo theo từng user để hiện đúng số trên chuông thông báo
    await db.exec(`
      CREATE TABLE IF NOT EXISTS announcement_reads (
        user_id INTEGER NOT NULL,
        announcement_id INTEGER NOT NULL,
        read_at TEXT DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (user_id, announcement_id),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (announcement_id) REFERENCES announcements(id) ON DELETE CASCADE
      )
    `)

    // 11. Bảng recurring_budgets: lưu quy tắc tự động lặp lại ngân sách theo tháng hoặc theo tuần (VD: tiền trọ 1tr8 lặp hằng tháng)
    await db.exec(`
      CREATE TABLE IF NOT EXISTS recurring_budgets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        category_id INTEGER NOT NULL,
        period_type TEXT NOT NULL CHECK(period_type IN ('monthly', 'weekly')),
        amount_limit INTEGER NOT NULL CHECK(amount_limit > 0),
        start_year INTEGER,
        start_month INTEGER,
        start_week TEXT,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
      )
    `)

    await db.exec(`
      CREATE INDEX IF NOT EXISTS idx_recurring_budgets_user_period
      ON recurring_budgets(user_id, period_type, is_active)
    `)

    // 12. Bảng weekly_budgets: lưu hạn mức chi tiêu theo từng tuần (Thứ 2 -> Chủ nhật) cho từng danh mục
    await db.exec(`
      CREATE TABLE IF NOT EXISTS weekly_budgets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        category_id INTEGER NOT NULL,
        week_start TEXT NOT NULL,
        week_end TEXT NOT NULL,
        amount_limit INTEGER NOT NULL CHECK(amount_limit > 0),
        recurring_id INTEGER REFERENCES recurring_budgets(id) ON DELETE SET NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE,
        UNIQUE(user_id, category_id, week_start)
      )
    `)

    await db.exec(`
      CREATE INDEX IF NOT EXISTS idx_weekly_budgets_user_week
      ON weekly_budgets(user_id, week_start)
    `)

    // 13. Bảng recurring_budget_skips: ghi nhận các kỳ mà người dùng chủ động xóa 1 lần để không bị tự động tạo lại khi tải trang
    await db.exec(`
      CREATE TABLE IF NOT EXISTS recurring_budget_skips (
        recurring_id INTEGER NOT NULL,
        period_key TEXT NOT NULL,
        PRIMARY KEY (recurring_id, period_key),
        FOREIGN KEY (recurring_id) REFERENCES recurring_budgets(id) ON DELETE CASCADE
      )
    `)

    // === 3. Migration an toàn cho cơ sở dữ liệu cũ ===
    await ensureColumn('users', 'token_version', 'INTEGER NOT NULL DEFAULT 0')
    await ensureColumn('users', 'cycle_start_day', 'INTEGER NOT NULL DEFAULT 1')
    await ensureColumn('users', 'hide_balance', 'INTEGER NOT NULL DEFAULT 1')
    await ensureColumn('users', 'phone', 'TEXT')
    await ensureColumn('users', 'avatar', 'TEXT')
    await ensureColumn('users', 'theme', "TEXT NOT NULL DEFAULT 'light'")
    await ensureColumn('users', 'role', "TEXT NOT NULL DEFAULT 'user'")
    await ensureColumn('users', 'status', "TEXT NOT NULL DEFAULT 'active'")
    await ensureColumn('users', 'last_login_at', 'TEXT')
    await ensureColumn('users', 'auth_provider', "TEXT NOT NULL DEFAULT 'local'")
    await ensureColumn('users', 'provider_id', 'TEXT')
    await ensureColumn('transactions', 'to_wallet_id', 'INTEGER REFERENCES wallets(id) ON DELETE RESTRICT')
    await ensureColumn('budgets', 'recurring_id', 'INTEGER REFERENCES recurring_budgets(id) ON DELETE SET NULL')

    await db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone_unique
      ON users(phone) WHERE phone IS NOT NULL
    `)
    await db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_users_provider_unique
      ON users(auth_provider, provider_id) WHERE provider_id IS NOT NULL
    `)

    // === 4. Seed 15 danh mục thu/chi mặc định & đồng bộ tên cũ ===
    const defaultCategories = [
      { name: 'Ăn uống', type: 'expense', icon: 'utensils', color: '#EF4444' },
      { name: 'Đi lại', type: 'expense', icon: 'car', color: '#F97316' },
      { name: 'Tiền nhà/trọ', type: 'expense', icon: 'home', color: '#8B5CF6' },
      { name: 'Mua sắm', type: 'expense', icon: 'shopping-bag', color: '#EC4899' },
      { name: 'Cà phê', type: 'expense', icon: 'coffee', color: '#D97706' },
      { name: 'Giải trí', type: 'expense', icon: 'gamepad-2', color: '#6366F1' },
      { name: 'Sức khỏe', type: 'expense', icon: 'heart-pulse', color: '#10B981' },
      { name: 'Học tập', type: 'expense', icon: 'book-open', color: '#3B82F6' },
      { name: 'Quà cáp', type: 'expense', icon: 'gift', color: '#F43F5E' },
      { name: 'Chi tiêu khác', type: 'expense', icon: 'more-horizontal', color: '#64748B' },
      { name: 'Lương', type: 'income', icon: 'banknote', color: '#16A34A' },
      { name: 'Thưởng', type: 'income', icon: 'award', color: '#0D9488' },
      { name: 'Làm thêm', type: 'income', icon: 'briefcase', color: '#2563EB' },
      { name: 'Gia đình cho', type: 'income', icon: 'users', color: '#059669' },
      { name: 'Thu nhập khác', type: 'income', icon: 'plus-circle', color: '#64748B' },
    ]

    const defaultCountRow = await db
      .prepare('SELECT COUNT(*) as count FROM categories WHERE is_default = 1')
      .get()
    if ((defaultCountRow?.count ?? 0) === 0) {
      await runTransaction(async () => {
        for (const item of defaultCategories) {
          await db
            .prepare(
              'INSERT INTO categories (user_id, name, type, icon, color, is_default) VALUES (NULL, ?, ?, ?, ?, 1)'
            )
            .run(item.name, item.type, item.icon, item.color)
        }
      })
      console.log('Đã khởi tạo danh mục mặc định thành công.')
    } else {
      const renameMap = [
        ['Đi lại & Xăng xe', 'Đi lại'],
        ['Xăng xe, đi lại', 'Đi lại'],
        ['Tiền nhà & Điện nước', 'Tiền nhà/trọ'],
        ['Tiền nhà, điện nước', 'Tiền nhà/trọ'],
        ['Cà phê & Giao lưu', 'Cà phê'],
        ['Cà phê, tụ tập', 'Cà phê'],
        ['Hiếu hỉ & Quà tặng', 'Quà cáp'],
        ['Hiếu hỉ, quà cáp', 'Quà cáp'],
        ['Làm thêm / Freelance', 'Làm thêm'],
        ['Gia đình hỗ trợ', 'Gia đình cho'],
      ]
      await runTransaction(async () => {
        for (const [oldName, newName] of renameMap) {
          await db
            .prepare('UPDATE categories SET name = ? WHERE name = ? AND is_default = 1')
            .run(newName, oldName)
        }
      })
    }

    // === 5. Khởi tạo tài khoản & quyền quản trị (Admin) mặc định ===
    const seedAdminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase()
    const seedAdminPassword = process.env.SEED_ADMIN_PASSWORD?.trim()
    const seedAdminName = process.env.SEED_ADMIN_NAME?.trim() || 'Admin'

    if (seedAdminEmail && seedAdminPassword && seedAdminPassword.length >= 6) {
      const existingAdmin = await db
        .prepare('SELECT id FROM users WHERE LOWER(email) = ?')
        .get(seedAdminEmail)

      if (!existingAdmin) {
        const passwordHash = bcrypt.hashSync(seedAdminPassword, 10)
        await runTransaction(async () => {
          const insertRes = await db
            .prepare(
              `INSERT INTO users (full_name, email, password_hash, role, status)
               VALUES (?, ?, ?, 'admin', 'active')`
            )
            .run(seedAdminName, seedAdminEmail, passwordHash)

          const newAdminId = Number(insertRes.lastInsertRowid)
          await db
            .prepare(
              'INSERT INTO wallets (user_id, name, type, balance, icon, color) VALUES (?, ?, ?, ?, ?, ?)'
            )
            .run(newAdminId, 'Tiền mặt', 'cash', 0, 'banknote', '#16A34A')
          await db
            .prepare(
              'INSERT INTO wallets (user_id, name, type, balance, icon, color) VALUES (?, ?, ?, ?, ?, ?)'
            )
            .run(newAdminId, 'Ngân hàng', 'bank', 0, 'landmark', '#2563EB')
        })
        console.log(`Đã khởi tạo tài khoản Admin mặc định: ${seedAdminEmail}`)
      }
    }

    const envAdminEmails = (process.env.ADMIN_EMAILS || '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)

    if (envAdminEmails.length > 0) {
      for (const email of envAdminEmails) {
        await db.prepare("UPDATE users SET role = 'admin' WHERE LOWER(email) = ?").run(email)
      }
    }

    const adminCountRow = await db
      .prepare("SELECT COUNT(*) as count FROM users WHERE role = 'admin'")
      .get()
    if ((adminCountRow?.count ?? 0) === 0) {
      const firstUser = await db.prepare('SELECT id FROM users ORDER BY id ASC LIMIT 1').get()
      if (firstUser) {
        await db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(firstUser.id)
      }
    }

    console.log(
      isTurso
        ? 'Đã kết nối cơ sở dữ liệu Turso Cloud thành công.'
        : 'Đã kết nối cơ sở dữ liệu SQLite cục bộ thành công.'
    )
  })()

  return initPromise
}

module.exports = { db, runTransaction, initDb, isTurso }
