/**
 * KHỞI TẠO & QUẢN LÝ CƠ SỞ DỮ LIỆU SQLITE (node:sqlite)
 * ------------------------------------------------------------
 * File này chạy 1 lần khi server khởi động để:
 * 1. Mở file database cục bộ `expenses.db` với khóa ngoại (FOREIGN KEY) & chế độ WAL.
 * 2. Cung cấp helper `runTransaction(fn)` giúp gom nhiều câu SQL vào 1 giao dịch nguyên tử
 *    (thành công hết hoặc hoàn tác toàn bộ nếu có lỗi giữa chừng — ví dụ khi ghi giao dịch
 *    và trừ tiền ví phải luôn đồng bộ với nhau).
 * 3. Tạo toàn bộ bảng (users, wallets, categories, transactions, budgets,
 *    password_reset_otps, registration_otps, admin_audit_logs) nếu chưa tồn tại.
 * 4. Chạy migration an toàn (`ensureColumn`) cho các DB cũ đã tạo trước đó.
 * 5. Seed 15 danh mục thu/chi mặc định và tự cấp quyền Admin cho tài khoản gốc.
 */
// === 1. Kết nối SQLite & cấu hình Transaction ===
const { DatabaseSync } = require('node:sqlite')
const bcrypt = require('bcryptjs')
const fs = require('fs')
const path = require('path')

// Mở (hoặc tự tạo mới nếu chưa có) file cơ sở dữ liệu SQLite.
// Hỗ trợ cấu hình DB_PATH qua biến môi trường khi deploy lên server có ổ đĩa lưu trữ bền vững (VD: /data/expenses.db)
const dbPath = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(__dirname, 'expenses.db')
fs.mkdirSync(path.dirname(dbPath), { recursive: true })
const db = new DatabaseSync(dbPath)

// Bật kiểm tra toàn vẹn khóa ngoại (FOREIGN KEY) và chế độ WAL (Write-Ahead Logging) giúp đọc/ghi đồng thời mượt hơn
db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;')

// Helper chạy Transaction an toàn: bọc toàn bộ hàm fn() trong BEGIN ... COMMIT
// Nếu bất kỳ câu SQL nào bên trong phát sinh lỗi thì tự động ROLLBACK để dữ liệu không bao giờ bị ghi nửa vời
function runTransaction(fn) {
  db.exec('BEGIN')
  try {
    const result = fn()
    db.exec('COMMIT')
    return result
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

// === 2. Khởi tạo lược đồ bảng (Schema) & chỉ mục (Index) ===
// 1. Bảng users: lưu thông tin tài khoản, tùy chọn cá nhân (tiền tệ, chu kỳ lương, ẩn số dư, theme), quyền & phiên đăng nhập
db.exec(`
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

// 2. Bảng wallets: lưu các ví tiền của từng user (tiền mặt, ngân hàng, ví điện tử); xóa user sẽ CASCADE xóa toàn bộ ví
db.exec(`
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

// 3. Bảng categories: lưu danh mục thu/chi (user_id = NULL & is_default = 1 là danh mục dùng chung toàn hệ thống)
db.exec(`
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
// ON DELETE RESTRICT trên ví ngăn việc xóa ví đang có giao dịch; ON DELETE SET NULL giữ lịch sử khi danh mục bị xóa
db.exec(`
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

// 5. Bảng budgets: lưu hạn mức chi tiêu theo từng danh mục trong mỗi tháng/năm (UNIQUE tránh trùng ngân sách cùng tháng)
db.exec(`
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

// 6. Bảng password_reset_otps: lưu mã OTP 6 số đã băm SHA-256 dùng cho luồng quên mật khẩu (đếm số lần thử sai & hạn dùng)
db.exec(`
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

// Chỉ mục tăng tốc truy vấn lấy bản ghi OTP đặt lại mật khẩu mới nhất của một user
db.exec(`
  CREATE INDEX IF NOT EXISTS idx_password_reset_otps_user
  ON password_reset_otps(user_id, created_at DESC)
`)

// 6b. Bảng registration_otps: lưu tạm thông tin đăng ký & mã OTP 6 số (đã băm) để xác thực email thật trước khi tạo user
db.exec(`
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

// Chỉ mục tăng tốc lọc và sắp xếp giao dịch theo người dùng và ngày giao dịch mới nhất (dùng nhiều ở Dashboard & Lịch sử)
db.exec(`
  CREATE INDEX IF NOT EXISTS idx_transactions_user_date
  ON transactions(user_id, transaction_date DESC)
`)

// 7. Bảng admin_audit_logs: lưu nhật ký mọi thao tác quản trị (đổi quyền, khóa/mở khóa, reset mật khẩu, xóa user)
db.exec(`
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

// Chỉ mục hỗ trợ sắp xếp nhật ký quản trị theo thời gian mới nhất
db.exec(`
  CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created
  ON admin_audit_logs(created_at DESC)
`)

// === 3. Migration an toàn cho cơ sở dữ liệu cũ ===
// Kiểm tra danh sách cột hiện có của bảng bằng PRAGMA table_info; chỉ chạy ALTER TABLE ADD COLUMN nếu cột chưa tồn tại
function ensureColumn(table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all()
  if (!columns.some((col) => col.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
  }
}

// Bổ sung các cột mới cho bảng users và transactions nếu file expenses.db được tạo từ phiên bản cũ hơn
ensureColumn('users', 'token_version', 'INTEGER NOT NULL DEFAULT 0')
ensureColumn('users', 'cycle_start_day', 'INTEGER NOT NULL DEFAULT 1')
ensureColumn('users', 'hide_balance', 'INTEGER NOT NULL DEFAULT 1')
ensureColumn('users', 'phone', 'TEXT')
ensureColumn('users', 'avatar', 'TEXT')
ensureColumn('users', 'theme', "TEXT NOT NULL DEFAULT 'light'")
ensureColumn('users', 'role', "TEXT NOT NULL DEFAULT 'user'")
ensureColumn('users', 'status', "TEXT NOT NULL DEFAULT 'active'")
ensureColumn('users', 'last_login_at', 'TEXT')
ensureColumn('users', 'auth_provider', "TEXT NOT NULL DEFAULT 'local'")
ensureColumn('users', 'provider_id', 'TEXT')
ensureColumn('transactions', 'to_wallet_id', 'INTEGER REFERENCES wallets(id) ON DELETE RESTRICT')

// Partial unique index: đảm bảo số điện thoại (nếu có) không trùng giữa các tài khoản
db.exec(`
  CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone_unique
  ON users(phone) WHERE phone IS NOT NULL
`)
// Partial unique index: đảm bảo mỗi tài khoản OAuth (auth_provider + provider_id) chỉ liên kết 1 user duy nhất
db.exec(`
  CREATE UNIQUE INDEX IF NOT EXISTS idx_users_provider_unique
  ON users(auth_provider, provider_id) WHERE provider_id IS NOT NULL
`)

// === 4. Seed danh mục thu/chi mặc định & đồng bộ tên cũ ===
// Danh sách 15 danh mục mặc định dùng chung (10 danh mục chi tiêu + 5 danh mục thu nhập)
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

// Kiểm tra trong bảng categories đã có danh mục mặc định nào chưa
const defaultCount = db.prepare('SELECT COUNT(*) as count FROM categories WHERE is_default = 1').get().count
if (defaultCount === 0) {
  // Nếu DB mới hoàn toàn -> chèn toàn bộ 15 danh mục trong 1 transaction để đảm bảo chèn đủ và nhanh
  const insertCat = db.prepare(
    'INSERT INTO categories (user_id, name, type, icon, color, is_default) VALUES (NULL, ?, ?, ?, ?, 1)'
  )

  runTransaction(() => {
    for (const item of defaultCategories) {
      insertCat.run(item.name, item.type, item.icon, item.color)
    }
  })
  console.log('Đã khởi tạo danh mục mặc định thành công.')
} else {
  // Nếu DB đã có sẵn danh mục từ phiên bản trước -> cập nhật lại tên cũ cho khớp tên gọn mới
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
  const updateName = db.prepare('UPDATE categories SET name = ? WHERE name = ? AND is_default = 1')
  // Chạy toàn bộ lệnh đổi tên trong 1 transaction
  runTransaction(() => {
    for (const [oldName, newName] of renameMap) {
      updateName.run(newName, oldName)
    }
  })
}

// === 5. Khởi tạo tài khoản & quyền quản trị (Admin) mặc định ===
// Nếu cấu hình SEED_ADMIN_EMAIL & SEED_ADMIN_PASSWORD trong biến môi trường (hữu ích khi deploy lên server mới có DB trống)
// thì tự động tạo tài khoản Admin kèm 2 ví mặc định nếu email đó chưa tồn tại trong DB
const seedAdminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase()
const seedAdminPassword = process.env.SEED_ADMIN_PASSWORD?.trim()
const seedAdminName = process.env.SEED_ADMIN_NAME?.trim() || 'Admin'

if (seedAdminEmail && seedAdminPassword && seedAdminPassword.length >= 6) {
  const existingAdmin = db
    .prepare('SELECT id FROM users WHERE LOWER(email) = ?')
    .get(seedAdminEmail)

  if (!existingAdmin) {
    const passwordHash = bcrypt.hashSync(seedAdminPassword, 10)
    runTransaction(() => {
      const insertRes = db
        .prepare(
          `INSERT INTO users (full_name, email, password_hash, role, status)
           VALUES (?, ?, ?, 'admin', 'active')`
        )
        .run(seedAdminName, seedAdminEmail, passwordHash)

      const newAdminId = Number(insertRes.lastInsertRowid)
      // Khởi tạo sẵn 2 ví mặc định (Tiền mặt & Ngân hàng) giống luồng đăng ký chuẩn
      const insertWallet = db.prepare(
        'INSERT INTO wallets (user_id, name, type, balance, icon, color) VALUES (?, ?, ?, ?, ?, ?)'
      )
      insertWallet.run(newAdminId, 'Tiền mặt', 'cash', 0, 'banknote', '#16A34A')
      insertWallet.run(newAdminId, 'Ngân hàng', 'bank', 0, 'landmark', '#2563EB')
    })
    console.log(`Đã khởi tạo tài khoản Admin mặc định: ${seedAdminEmail}`)
  }
}

// Đọc danh sách email được chỉ định làm Admin trong biến môi trường ADMIN_EMAILS (cách nhau bằng dấu phẩy)
const envAdminEmails = (process.env.ADMIN_EMAILS || '')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean)

// Bước 1: Nếu có cấu hình ADMIN_EMAILS -> tự động nâng quyền các tài khoản có email khớp lên 'admin'
if (envAdminEmails.length > 0) {
  const promoteByEmail = db.prepare("UPDATE users SET role = 'admin' WHERE LOWER(email) = ?")
  for (const email of envAdminEmails) {
    promoteByEmail.run(email)
  }
}

// Bước 2: Đảm bảo hệ thống luôn có ít nhất 1 Admin — nếu chưa có ai thì cấp quyền cho tài khoản đăng ký đầu tiên
const adminCount = db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'admin'").get().count
if (adminCount === 0) {
  const firstUser = db.prepare('SELECT id FROM users ORDER BY id ASC LIMIT 1').get()
  if (firstUser) {
    db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(firstUser.id)
  }
}

module.exports = { db, runTransaction }