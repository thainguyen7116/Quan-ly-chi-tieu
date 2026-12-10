const { DatabaseSync } = require('node:sqlite')
const path = require('path')

const db = new DatabaseSync(path.join(__dirname, 'expenses.db'))

// Bật khóa ngoại và chế độ WAL
db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;')

// Helper chạy Transaction an toàn (thay thế cho db.transaction của better-sqlite3)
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

// 1. Bảng users
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    currency TEXT DEFAULT 'VND',
    cycle_start_day INTEGER NOT NULL DEFAULT 1,
    hide_balance INTEGER NOT NULL DEFAULT 0,
    token_version INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )
`)

// 2. Bảng wallets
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

// 3. Bảng categories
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

// 4. Bảng transactions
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

// 5. Bảng budgets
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

// 6. Bảng password_reset_otps (OTP 6 số gửi qua Email hoặc SMS)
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

db.exec(`
  CREATE INDEX IF NOT EXISTS idx_password_reset_otps_user
  ON password_reset_otps(user_id, created_at DESC)
`)

db.exec(`
  CREATE INDEX IF NOT EXISTS idx_transactions_user_date
  ON transactions(user_id, transaction_date DESC)
`)

// Migration an toàn cho database đã tạo trước đó
function ensureColumn(table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all()
  if (!columns.some((col) => col.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
  }
}

ensureColumn('users', 'token_version', 'INTEGER NOT NULL DEFAULT 0')
ensureColumn('users', 'cycle_start_day', 'INTEGER NOT NULL DEFAULT 1')
ensureColumn('users', 'hide_balance', 'INTEGER NOT NULL DEFAULT 1')
ensureColumn('users', 'phone', 'TEXT')
ensureColumn('users', 'auth_provider', "TEXT NOT NULL DEFAULT 'local'")
ensureColumn('users', 'provider_id', 'TEXT')
ensureColumn('transactions', 'to_wallet_id', 'INTEGER REFERENCES wallets(id) ON DELETE RESTRICT')

db.exec(`
  CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone_unique
  ON users(phone) WHERE phone IS NOT NULL
`)
db.exec(`
  CREATE UNIQUE INDEX IF NOT EXISTS idx_users_provider_unique
  ON users(auth_provider, provider_id) WHERE provider_id IS NOT NULL
`)

// Danh mục mặc định (chỉnh tên danh mục tại đây)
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

// Seed danh mục mặc định nếu chưa có
const defaultCount = db.prepare('SELECT COUNT(*) as count FROM categories WHERE is_default = 1').get().count
if (defaultCount === 0) {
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
  // Đồng bộ tên danh mục mặc định cũ khớp với danh sách defaultCategories hiện tại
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
  runTransaction(() => {
    for (const [oldName, newName] of renameMap) {
      updateName.run(newName, oldName)
    }
  })
}

module.exports = { db, runTransaction }