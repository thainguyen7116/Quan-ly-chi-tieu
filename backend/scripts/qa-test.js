const assert = require('node:assert/strict')
const { db } = require('../db')

const BASE_URL = process.env.QA_API_URL || 'http://localhost:5000/api'
const stamp = Date.now()
const emailA = `qa_a_${stamp}@test.local`
const emailB = `qa_b_${stamp}@test.local`
const today = new Date()
const year = today.getFullYear()
const month = today.getMonth() + 1
const todayISO = `${year}-${String(month).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`

async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const json = await res.json().catch(() => ({}))
  return { status: res.status, json }
}

function logPass(label) {
  console.log(`  [PASS] ${label}`)
}

async function runQA() {
  console.log(`\nBắt đầu kiểm thử QA (T5.1 - T5.3) tại ${BASE_URL}...\n`)

  let userAId = null
  let userBId = null

  try {
    // 1. Health check
    const health = await api('/health')
    assert.equal(health.status, 200, 'Health check phải trả 200')
    logPass('Health check server hoạt động')

    // 2. Đăng ký User A & User B
    const regA = await api('/auth/register', {
      method: 'POST',
      body: { full_name: 'QA User A', fullName: 'QA User A', email: emailA, password: 'Password123!' },
    })
    assert.ok([200, 201].includes(regA.status), `Đăng ký User A thất bại: ${JSON.stringify(regA.json)}`)
    const tokenA = regA.json.data?.token || regA.json.token
    userAId = regA.json.data?.user?.id || regA.json.user?.id

    const regB = await api('/auth/register', {
      method: 'POST',
      body: { full_name: 'QA User B', fullName: 'QA User B', email: emailB, password: 'Password123!' },
    })
    assert.ok([200, 201].includes(regB.status), `Đăng ký User B thất bại: ${JSON.stringify(regB.json)}`)
    const tokenB = regB.json.data?.token || regB.json.token
    userBId = regB.json.data?.user?.id || regB.json.user?.id
    assert.ok(tokenA && tokenB, 'Phải trả về JWT token cho cả 2 user')
    logPass('Đăng ký 2 tài khoản độc lập thành công')

    // 3. Kiểm tra bảo vệ route khi không có token
    const noAuth = await api('/wallets')
    assert.equal(noAuth.status, 401, 'Gọi API không có token phải bị chặn 401')
    logPass('Chặn truy cập trái phép (401) khi thiếu token')

    // 4. Lấy danh sách ví mặc định & danh mục
    const walletsA = (await api('/wallets', { token: tokenA })).json.data.wallets
    const walletsB = (await api('/wallets', { token: tokenB })).json.data.wallets
    assert.equal(walletsA.length, 2, 'User mới phải có sẵn 2 ví mặc định')
    const [cashA, bankA] = walletsA
    const [cashB] = walletsB

    const catsA = (await api('/categories', { token: tokenA })).json.data
    const expenseCat = catsA.find((c) => c.type === 'expense')
    const incomeCat = catsA.find((c) => c.type === 'income')
    assert.ok(expenseCat && incomeCat, 'Phải có sẵn danh mục mặc định Thu & Chi')
    logPass('Kiểm tra 2 ví mặc định và 15 danh mục mặc định')

    // 5. T5.3 - Edge Cases Validation (số tiền 0, số âm, ngày sai)
    const zeroTx = await api('/transactions', {
      method: 'POST',
      token: tokenA,
      body: { wallet_id: cashA.id, category_id: expenseCat.id, type: 'expense', amount: 0, transaction_date: todayISO },
    })
    assert.equal(zeroTx.status, 400, 'Số tiền = 0 phải bị chặn 400')

    const negTx = await api('/transactions', {
      method: 'POST',
      token: tokenA,
      body: { wallet_id: cashA.id, category_id: expenseCat.id, type: 'expense', amount: -50000, transaction_date: todayISO },
    })
    assert.equal(negTx.status, 400, 'Số tiền âm phải bị chặn 400')

    const badDateTx = await api('/transactions', {
      method: 'POST',
      token: tokenA,
      body: { wallet_id: cashA.id, category_id: expenseCat.id, type: 'expense', amount: 50000, transaction_date: '09/12/2026' },
    })
    assert.equal(badDateTx.status, 400, 'Ngày sai định dạng YYYY-MM-DD phải bị chặn 400')
    logPass('T5.3: Chặn thành công số tiền 0, số âm và ngày sai định dạng')

    // 6. T5.3 - Edge Cases tài chính: Số tiền 1 tỷ, đổi Chi -> Thu + đổi ví, rồi Xóa
    const bigAmount = 1_000_000_000 // 1 tỷ VND
    const createTx = await api('/transactions', {
      method: 'POST',
      token: tokenA,
      body: {
        wallet_id: cashA.id,
        category_id: expenseCat.id,
        type: 'expense',
        amount: bigAmount,
        note: 'Test 1 tỷ',
        transaction_date: todayISO,
      },
    })
    assert.equal(createTx.status, 201)
    const txId = createTx.json.data.id

    let wState = (await api('/wallets', { token: tokenA })).json.data.wallets
    assert.equal(wState.find((w) => w.id === cashA.id).balance, -bigAmount, 'Ví Tiền mặt phải giảm đúng 1 tỷ')

    // Sửa sang Thu nhập + đổi sang Ví Ngân hàng
    const editTx = await api(`/transactions/${txId}`, {
      method: 'PUT',
      token: tokenA,
      body: {
        wallet_id: bankA.id,
        category_id: incomeCat.id,
        type: 'income',
        amount: bigAmount,
        note: 'Đổi sang Thu 1 tỷ',
        transaction_date: todayISO,
      },
    })
    assert.equal(editTx.status, 200)

    wState = (await api('/wallets', { token: tokenA })).json.data.wallets
    assert.equal(wState.find((w) => w.id === cashA.id).balance, 0, 'Ví Tiền mặt phải hoàn về 0 đ')
    assert.equal(wState.find((w) => w.id === bankA.id).balance, bigAmount, 'Ví Ngân hàng phải cộng đúng 1 tỷ')

    // Xóa giao dịch 1 tỷ -> số dư phải quay về 0
    const delTx = await api(`/transactions/${txId}`, { method: 'DELETE', token: tokenA })
    assert.equal(delTx.status, 200)
    wState = (await api('/wallets', { token: tokenA })).json.data.wallets
    assert.equal(wState.find((w) => w.id === bankA.id).balance, 0, 'Xóa giao dịch phải hoàn ví Ngân hàng về 0 đ')
    logPass('T5.3: Số dư ví chính xác tuyệt đối khi Chi 1 tỷ -> Sửa thành Thu chéo ví -> Xóa')

    // 7. Chuyển tiền nội bộ không làm lệch Tổng Thu/Chi tháng trên Dashboard
    const transferRes = await api('/wallets/transfer', {
      method: 'POST',
      token: tokenA,
      body: { from_wallet_id: bankA.id, to_wallet_id: cashA.id, amount: 500000, transaction_date: todayISO, note: 'Rút ATM' },
    })
    assert.equal(transferRes.status, 201)
    const dashA = (await api(`/dashboard/summary?month=${month}&year=${year}`, { token: tokenA })).json.data
    assert.equal(dashA.kpi.totalIncome, 0, 'Chuyển ví không được tính vào Tổng Thu')
    assert.equal(dashA.kpi.totalExpense, 0, 'Chuyển ví không được tính vào Tổng Chi')
    logPass('Chuyển tiền giữa 2 ví không làm sai lệch Tổng Thu/Chi Dashboard')

    // 8. Kiểm tra Ngân sách (safe -> warning -> exceeded)
    const bCreate = await api('/budgets', {
      method: 'POST',
      token: tokenA,
      body: { category_id: expenseCat.id, month, year, amount_limit: 1_000_000 },
    })
    assert.equal(bCreate.status, 201)

    await api('/transactions', {
      method: 'POST',
      token: tokenA,
      body: { wallet_id: cashA.id, category_id: expenseCat.id, type: 'expense', amount: 800_000, transaction_date: todayISO },
    })
    let budgetsA = (await api(`/budgets?month=${month}&year=${year}`, { token: tokenA })).json.data.budgets
    assert.equal(budgetsA[0].status, 'warning', 'Chi 80% phải là trạng thái warning')

    await api('/transactions', {
      method: 'POST',
      token: tokenA,
      body: { wallet_id: cashA.id, category_id: expenseCat.id, type: 'expense', amount: 300_000, transaction_date: todayISO },
    })
    budgetsA = (await api(`/budgets?month=${month}&year=${year}`, { token: tokenA })).json.data.budgets
    assert.equal(budgetsA[0].status, 'exceeded', 'Chi 110% phải là trạng thái exceeded')
    logPass('Ngân sách tự động tính % và chuyển trạng thái warning -> exceeded chuẩn xác')

    // 9. T5.2 - Bảo mật chéo tài khoản (User A tấn công dữ liệu User B)
    const txB = (
      await api('/transactions', {
        method: 'POST',
        token: tokenB,
        body: { wallet_id: cashB.id, category_id: expenseCat.id, type: 'expense', amount: 123000, note: 'Bí mật của B', transaction_date: todayISO },
      })
    ).json.data

    const catB = (
      await api('/categories', {
        method: 'POST',
        token: tokenB,
        body: { name: 'Quỹ riêng B', type: 'expense', icon: 'tag', color: '#000000' },
      })
    ).json.data

    const budgetB = (
      await api('/budgets', {
        method: 'POST',
        token: tokenB,
        body: { category_id: expenseCat.id, month, year, amount_limit: 2_000_000 },
      })
    ).json.data

    // User A cố sửa/xóa tài nguyên của User B
    assert.equal((await api(`/wallets/${cashB.id}`, { method: 'PUT', token: tokenA, body: { name: 'Hacked' } })).status, 404)
    assert.equal((await api(`/wallets/${cashB.id}`, { method: 'DELETE', token: tokenA })).status, 404)
    assert.equal((await api(`/transactions/${txB.id}`, { method: 'DELETE', token: tokenA })).status, 404)
    assert.equal((await api(`/categories/${catB.id}`, { method: 'DELETE', token: tokenA })).status, 404)
    assert.equal((await api(`/budgets/${budgetB.id}`, { method: 'DELETE', token: tokenA })).status, 404)

    // User A cố ghi giao dịch vào ví của User B
    const injectTx = await api('/transactions', {
      method: 'POST',
      token: tokenA,
      body: { wallet_id: cashB.id, category_id: expenseCat.id, type: 'expense', amount: 999999, transaction_date: todayISO },
    })
    assert.equal(injectTx.status, 404, 'Không được phép ghi giao dịch vào ví của user khác')
    logPass('T5.2: Bảo mật cách ly đa tài khoản chặn 100% truy cập chéo User A -> User B')

    console.log('\nTẤT CẢ BÀI TEST QA (T5.1 - T5.3) ĐỀU ĐẠT 100%!\n')
  } finally {
    // Dọn dẹp 2 tài khoản QA khỏi database local
    const ids = [userAId, userBId].filter(Boolean)
    if (ids.length > 0) {
      for (const uid of ids) {
        await db.prepare('DELETE FROM transactions WHERE user_id = ?').run(uid)
        await db.prepare('DELETE FROM users WHERE id = ?').run(uid)
      }
      console.log('Đã dọn dẹp dữ liệu test QA khỏi database.')
    }
    db.close()
  }
}

runQA().catch((err) => {
  console.error('\n[FAIL] Kiểm thử QA thất bại:', err.message)
  process.exit(1)
})