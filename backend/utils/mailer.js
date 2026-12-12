/**
 * DỊCH VỤ KIỂM TRA EMAIL TỒN TẠI & GỬI MÃ OTP
 * ------------------------------------------------------------
 * Đảm nhiệm 2 vai trò chính:
 * 1. `verifyEmailMailboxExists(email)`: kiểm tra email đăng ký có thật hay không
 *    qua 3 tầng: phát hiện gõ nhầm tên miền -> tra cứu DNS MX -> bắt tay SMTP `RCPT TO`
 *    (chuẩn RFC 5321 `MAIL FROM:<>`) với máy chủ nhận thư (như Gmail) mà không gửi thư.
 * 2. `sendRegistrationOtpEmail` & `sendPasswordResetOtpEmail`: gửi mã OTP 6 số
 *    qua Resend API, SMTP tùy chỉnh hoặc Gmail SMTP (tự chọn theo cấu hình `.env`).
 */
// === 1. Nạp thư viện & cấu hình tra cứu DNS / lỗi gõ tên miền ===
const dns = require('node:dns/promises')
const net = require('node:net')
const nodemailer = require('nodemailer')

// Bộ phân giải DNS dự phòng trỏ tới Google DNS (8.8.8.8) và Cloudflare DNS (1.1.1.1) phòng trường hợp DNS cục bộ chặn truy vấn MX
const publicDnsResolver = new dns.Resolver()
publicDnsResolver.setServers(['8.8.8.8', '1.1.1.1'])

// Bảng ánh xạ các lỗi gõ nhầm phổ biến của tên miền email để gợi ý chỉnh sửa ngay cho người dùng
const COMMON_DOMAIN_TYPOS = {
  'gmai.com': 'gmail.com',
  'gmial.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.cm': 'gmail.com',
  'yaho.com': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'outlok.com': 'outlook.com',
  'hotmial.com': 'hotmail.com',
}

// === 2. Xác minh địa chỉ email tồn tại (DNS MX + bắt tay SMTP RCPT TO) ===
// Tra cứu bản ghi MX (Mail Exchange) của tên miền; nếu DNS mặc định bị lỗi kết nối/timeout thì tự chuyển sang publicDnsResolver
async function resolveMxWithFallback(domain) {
  try {
    return await dns.resolveMx(domain)
  } catch (err) {
    if (['ECONNREFUSED', 'ETIMEOUT', 'EREFUSED', 'ESERVFAIL'].includes(err.code)) {
      return await publicDnsResolver.resolveMx(domain)
    }
    throw err
  }
}

// Kiểm tra hộp thư thực tế trên máy chủ MX qua cổng 25 bằng lệnh SMTP RCPT TO (dừng ở QUIT, tuyệt đối không gửi thư)
function probeSmtpMailbox(mxHost, email, timeoutMs = 5000) {
  return new Promise((resolve) => {
    // Cờ chống gọi resolve() nhiều lần khi socket đồng thời phát sự kiện data/timeout/error
    let settled = false
    const done = (result) => {
      if (settled) return
      settled = true
      try {
        socket.destroy()
      } catch {}
      resolve(result)
    }

    // Bước 1: Mở kết nối TCP trực tiếp tới cổng SMTP 25 của máy chủ nhận thư đích và đặt giới hạn thời gian chờ
    const socket = net.createConnection(25, mxHost)
    socket.setTimeout(timeoutMs)

    const senderDomain = 'sochitieu.local'
    // Biến trạng thái phiên bắt tay SMTP: 0 = chờ banner 220, 1 = chờ EHLO, 2 = chờ MAIL FROM, 3 = chờ RCPT TO
    let step = 0
    // Bộ đệm gom từng mảnh dữ liệu TCP cho tới khi đủ dòng phản hồi hoàn chỉnh kết thúc bằng '\n'
    let buffer = ''

    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8')
      if (!buffer.endsWith('\n')) return

      const lines = buffer.trim().split(/\r?\n/)
      const lastLine = lines[lines.length - 1] || ''
      // Chờ dòng cuối của phản hồi nhiều dòng SMTP (ví dụ "250-..." -> dòng cuối mới có dấu cách "250 ...")
      if (!/^\d{3} /.test(lastLine)) return

      buffer = ''
      // Tách mã trạng thái 3 chữ số ở đầu dòng phản hồi SMTP (VD: 220, 250, 550...)
      const code = parseInt(lastLine.slice(0, 3), 10)

      if (step === 0 && code === 220) {
        // Bước 2: Máy chủ gửi lời chào 220 -> gửi lệnh EHLO để giới thiệu phiên SMTP
        step = 1
        socket.write(`EHLO ${senderDomain}\r\n`)
      } else if (step === 1 && code === 250) {
        // Bước 3: EHLO thành công (250) -> gửi MAIL FROM:<> chuẩn RFC 5321 (null reverse-path) để máy chủ MX như Gmail không chặn SPF
        step = 2
        // Dùng null reverse-path chuẩn RFC 5321 (<>) để máy chủ MX (như Gmail) không chặn giả mạo SPF
        socket.write('MAIL FROM:<>\r\n')
      } else if (step === 2 && code === 250) {
        // Bước 4: MAIL FROM hợp lệ (250) -> hỏi máy chủ xem hộp thư đích có tồn tại không bằng lệnh RCPT TO
        step = 3
        socket.write(`RCPT TO:<${email}>\r\n`)
      } else if (step === 3) {
        // Bước 5: Nhận kết quả từ RCPT TO rồi lập tức gửi QUIT để ngắt phiên sạch sẽ (không gửi DATA)
        try {
          socket.write('QUIT\r\n')
        } catch {}
        if (code === 250 || code === 251) {
          // 250/251: máy chủ xác nhận hộp thư đích tồn tại
          done({ status: 'exists', code, response: lastLine })
        } else if (code === 550 || code === 551 || code === 553 || code === 510 || code === 511) {
          // Nhóm mã 5xx từ chối người nhận: hộp thư chắc chắn không tồn tại
          done({ status: 'not_found', code, response: lastLine })
        } else {
          // Các mã tạm thời khác (4xx greylisting, 451...) -> không kết luận sai, đánh dấu 'unknown'
          done({ status: 'unknown', code, response: lastLine })
        }
      } else {
        // Phản hồi bất ngờ ở bất kỳ bước nào -> kết thúc an toàn với trạng thái 'unknown'
        done({ status: 'unknown', code, response: lastLine })
      }
    })

    // Nếu mạng chặn cổng 25 hoặc máy chủ phản hồi chậm quá timeoutMs -> trả 'unknown' để không chặn oan user
    socket.on('timeout', () => done({ status: 'unknown', error: 'TIMEOUT' }))
    socket.on('error', (err) => done({ status: 'unknown', error: err.code || err.message }))
  })
}

// Kiểm tra hộp thư qua 3 tầng: (1) phát hiện gõ nhầm tên miền, (2) tra DNS MX, (3) bắt tay SMTP RCPT TO
async function verifyEmailMailboxExists(email) {
  // Bước 1: Chuẩn hóa chuỗi email và kiểm tra có đúng cấu trúc local@domain hay không
  const normalized = String(email || '').trim().toLowerCase()
  const parts = normalized.split('@')
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    const err = new Error('Email không đúng định dạng')
    err.status = 400
    throw err
  }

  // Bước 2: Chặn sớm các lỗi gõ nhầm tên miền quen thuộc (VD: gmai.com -> gợi ý gmail.com)
  const domain = parts[1]
  if (COMMON_DOMAIN_TYPOS[domain]) {
    const err = new Error(
      `Tên miền "@${domain}" không hợp lệ. Có phải bạn muốn nhập "@${COMMON_DOMAIN_TYPOS[domain]}"?`
    )
    err.status = 400
    throw err
  }

  // Bước 3: Tra cứu bản ghi MX của tên miền với giới hạn timeout 4 giây bằng Promise.race
  let mxRecords
  try {
    mxRecords = await Promise.race([
      resolveMxWithFallback(domain),
      new Promise((_, reject) =>
        setTimeout(() => reject(Object.assign(new Error('DNS_TIMEOUT'), { code: 'ETIMEOUT' })), 4000)
      ),
    ])
  } catch (err) {
    // Tên miền không tồn tại hoặc không có bản ghi nhận thư -> báo lỗi 400 cho người dùng
    if (['ENOTFOUND', 'ENODATA', 'ESERVFAIL', 'EREFUSED', 'EBADNAME'].includes(err.code)) {
      const domainErr = new Error('Địa chỉ email này không tồn tại, vui lòng kiểm tra lại')
      domainErr.status = 400
      throw domainErr
    }
    // Nếu chỉ bị timeout mạng thì bỏ qua bước xác minh sâu để vẫn tiếp tục gửi OTP
    return { verified: false, reason: 'dns_timeout' }
  }

  // Bước 4: Lọc các bản ghi MX hợp lệ (loại bỏ Null MX '.') và sắp xếp theo độ ưu tiên priority tăng dần
  const validMx = Array.isArray(mxRecords)
    ? mxRecords
        .filter((r) => r && r.exchange && r.exchange !== '.')
        .sort((a, b) => (a.priority ?? 10) - (b.priority ?? 10))
    : []

  // Không có máy chủ nhận thư nào -> email chắc chắn không nhận được thư
  if (validMx.length === 0) {
    const err = new Error('Địa chỉ email này không tồn tại, vui lòng kiểm tra lại')
    err.status = 400
    throw err
  }

  // Bước 5: Kết nối SMTP tới máy chủ MX ưu tiên cao nhất (validMx[0]) để dò hộp thư đích
  // Trên Render (tự gắn RENDER=true) hoặc khi đặt SKIP_SMTP_PROBE=true, tường lửa chặn cổng 25 nên bỏ qua để không mất 5 giây chờ timeout
  if (process.env.SKIP_SMTP_PROBE === 'true' || process.env.RENDER === 'true') {
    return { verified: false, reason: 'probe_skipped' }
  }
  // Kiểm tra trực tiếp trên máy chủ MX (ví dụ gmail-smtp-in.l.google.com) xem hộp thư có thật không
  const probe = await probeSmtpMailbox(validMx[0].exchange, normalized, 5000)
  // Chỉ chặn khi máy chủ MX khẳng định rõ ràng hộp thư không tồn tại ('not_found')
  if (probe.status === 'not_found') {
    const err = new Error('Địa chỉ email này không tồn tại, vui lòng kiểm tra lại')
    err.status = 400
    throw err
  }

  return { verified: probe.status === 'exists', probe }
}

// === 3. Dựng nội dung email OTP (HTML & văn bản thuần) ===
// Mẫu email HTML tối giản, tự nhiên (hạn chế bị Gmail phân loại Spam) và đặt mã OTP ngay dòng đầu để xem nhanh trên thông báo
function buildOtpHtml({ fullName, otp, introLine }) {
  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 480px; color: #1F2E29; line-height: 1.6; font-size: 14px;">
      <p style="margin: 0 0 12px;">Mã xác nhận của bạn là <strong>${otp}</strong> (hiệu lực 5 phút).</p>
      <p style="margin: 0 0 12px;">Chào ${fullName || 'bạn'},</p>
      <p style="margin: 0 0 16px;">${introLine}</p>
      <p style="margin: 0 0 16px; font-size: 26px; font-weight: 700; letter-spacing: 6px; color: #2D7A63;">${otp}</p>
      <p style="margin: 0; font-size: 13px; color: #5E746C;">Nếu bạn không yêu cầu mã này, hãy bỏ qua thư này.</p>
    </div>
  `
}

// Phiên bản văn bản thuần (plain-text) đi kèm email HTML giúp tăng điểm tin cậy chống spam và hỗ trợ trình đọc thư cũ
function buildOtpText({ fullName, otp, introLine }) {
  return [
    `Mã xác nhận của bạn là ${otp} (hiệu lực 5 phút).`,
    '',
    `Chào ${fullName || 'bạn'},`,
    introLine,
    '',
    `Mã xác nhận: ${otp}`,
    '',
    'Nếu bạn không yêu cầu mã này, hãy bỏ qua thư này.',
  ].join('\n')
}

// === 4. Các kênh gửi email (Google Apps Script HTTPS, Brevo, Resend & Nodemailer SMTP) ===
// Gửi email trực tiếp từ chính Gmail của bạn qua Google Apps Script Web App (HTTPS cổng 443 — không cần tạo thêm tài khoản bên thứ 3)
async function sendViaGoogleScript({ to, subject, text, html }) {
  const scriptUrl = process.env.GMAIL_SCRIPT_URL?.trim()
  const secret = process.env.GMAIL_SCRIPT_SECRET?.trim() || ''

  // Bước 1: Gửi POST JSON tới Web App URL của Google Apps Script (fetch tự theo dõi redirect 302 của Google)
  const res = await fetch(scriptUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    redirect: 'follow',
    body: JSON.stringify({ secret, to, subject, text, html }),
  })

  // Bước 2: Đọc phản hồi JSON từ Apps Script và kiểm tra cờ `ok`
  const rawText = await res.text()
  let data = {}
  try {
    data = JSON.parse(rawText)
  } catch {
    const err = new Error('Google Apps Script chưa cấp quyền truy cập "Anyone" hoặc sai URL Web App')
    err.status = 502
    throw err
  }

  if (!res.ok || data.ok === false) {
    const err = new Error(data.error || 'Gửi email OTP qua Google Apps Script thất bại')
    err.status = 502
    throw err
  }

  console.log(`[MAILER:google-script] Đã gửi OTP -> tới ${to}`)
  return { sent: true, mode: 'google-script', to }
}

// Gửi email qua HTTPS API của Brevo (cổng 443 — không bao giờ bị Render/cloud chặn cổng SMTP, gửi được tới mọi Gmail miễn phí 300 thư/ngày)
async function sendViaBrevo({ to, subject, text, html }) {
  const apiKey = process.env.BREVO_API_KEY?.trim()
  const senderEmail = process.env.MAIL_FROM_ADDRESS?.trim() || process.env.GMAIL_USER?.trim()
  if (!senderEmail) {
    const err = new Error('Thiếu địa chỉ email người gửi (MAIL_FROM_ADDRESS hoặc GMAIL_USER) để gửi qua Brevo')
    err.status = 500
    throw err
  }

  // Bước 1: Gọi POST tới endpoint Transactional Email của Brevo bằng HTTPS kèm header api-key
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      sender: { name: 'Sổ Chi Tiêu', email: senderEmail },
      to: [{ email: to }],
      subject,
      textContent: text,
      htmlContent: html,
    }),
  })

  // Bước 2: Đọc JSON phản hồi và báo lỗi rõ ràng nếu Brevo từ chối (sai key hoặc sender chưa xác minh)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data?.message || 'Gửi email OTP qua Brevo thất bại')
    err.status = 502
    throw err
  }

  console.log(`[MAILER:brevo] Đã gửi OTP từ ${senderEmail} -> tới ${to} (messageId: ${data.messageId || 'ok'})`)
  return { sent: true, mode: 'brevo', to, id: data.messageId }
}

// Gửi email thông qua HTTP API của Resend (được ưu tiên dùng nếu biến RESEND_API_KEY được cấu hình)
async function sendViaResend({ to, subject, text, html }) {
  const apiKey = process.env.RESEND_API_KEY?.trim()
  const from = process.env.MAIL_FROM?.trim() || 'So Chi Tieu <onboarding@resend.dev>'

  // Bước 1: Gọi POST tới endpoint gửi thư của Resend kèm Bearer API key
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to: [to], subject, text, html }),
  })

  // Bước 2: Đọc JSON phản hồi và ném lỗi 502 Bad Gateway nếu dịch vụ Resend trả lỗi
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data?.message || 'Gửi email OTP qua Resend thất bại')
    err.status = 502
    throw err
  }

  console.log(`[MAILER:resend] Đã gửi OTP từ ${from} -> tới ${to} (id: ${data.id || 'ok'})`)
  return { sent: true, mode: 'resend', to, id: data.id }
}

// Đọc biến môi trường để tạo cấu hình SMTP cho Nodemailer: ưu tiên SMTP tùy chỉnh trước, sau đó fallback sang Gmail App Password
function createSmtpConfig() {
  // Nhánh 1: Máy chủ SMTP tùy chỉnh (SMTP_HOST + SMTP_USER + SMTP_PASS; xóa khoảng trắng thừa trong mật khẩu)
  const smtpHost = process.env.SMTP_HOST?.trim()
  const smtpUser = process.env.SMTP_USER?.trim()
  const smtpPass = process.env.SMTP_PASS?.replace(/\s+/g, '')

  if (smtpHost && smtpUser && smtpPass) {
    const port = Number(process.env.SMTP_PORT || 587)
    // Cổng 465 dùng SSL/TLS trực tiếp (secure = true), cổng 587 dùng STARTTLS (trừ khi ép SMTP_SECURE=true)
    const secure = process.env.SMTP_SECURE === 'true' || port === 465
    const fromAddress = process.env.MAIL_FROM_ADDRESS?.trim() || smtpUser
    return {
      mode: 'smtp',
      fromAddress,
      transportOptions: {
        host: smtpHost,
        port,
        secure,
        auth: { user: smtpUser, pass: smtpPass },
      },
    }
  }

  // Nhánh 2: Tài khoản Gmail cá nhân dùng Mật khẩu ứng dụng (App Password 16 ký tự) qua cổng 465 SSL
  const gmailUser = process.env.GMAIL_USER?.trim()
  const gmailPass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, '')
  if (gmailUser && gmailPass) {
    return {
      mode: 'gmail',
      fromAddress: gmailUser,
      transportOptions: {
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        auth: { user: gmailUser, pass: gmailPass },
      },
    }
  }

  // Không tìm thấy cấu hình SMTP nào trong .env
  return null
}

// Hàm điều phối gửi email giao dịch: tự động chọn Resend hoặc SMTP/Gmail tùy biến môi trường hiện có
async function sendTransactionalEmail({ to, subject, text, html }) {
  // Bước 1: Chuẩn hóa và kiểm tra bắt buộc phải có địa chỉ email người nhận
  const recipient = String(to || '').trim().toLowerCase()
  if (!recipient) {
    const err = new Error('Thiếu địa chỉ email người nhận OTP')
    err.status = 400
    throw err
  }

  // Bước 2: Ưu tiên gửi qua HTTPS (Google Apps Script, Brevo hoặc Resend) để không bị server cloud chặn cổng SMTP 465/587
  if (process.env.GMAIL_SCRIPT_URL?.trim()) {
    return sendViaGoogleScript({ to: recipient, subject, text, html })
  }
  if (process.env.BREVO_API_KEY?.trim()) {
    return sendViaBrevo({ to: recipient, subject, text, html })
  }
  if (process.env.RESEND_API_KEY?.trim()) {
    return sendViaResend({ to: recipient, subject, text, html })
  }

  // Bước 3: Lấy cấu hình SMTP/Gmail; nếu server chưa cấu hình bất kỳ dịch vụ email nào thì báo lỗi 503 Service Unavailable
  const smtpConfig = createSmtpConfig()
  if (!smtpConfig) {
    const err = new Error(
      'Máy chủ chưa cấu hình email gửi OTP (GMAIL_SCRIPT_URL, BREVO_API_KEY, RESEND_API_KEY hoặc GMAIL_USER / GMAIL_APP_PASSWORD).'
    )
    err.status = 503
    throw err
  }

  // Bước 4: Khởi tạo kết nối transporter của Nodemailer và gửi email
  const transporter = nodemailer.createTransport(smtpConfig.transportOptions)

  try {
    const info = await transporter.sendMail({
      from: { name: 'Sổ Chi Tiêu', address: smtpConfig.fromAddress },
      replyTo: smtpConfig.fromAddress,
      to: recipient,
      // Đặt rõ envelope SMTP để địa chỉ gửi/nhận khớp với tài khoản xác thực
      envelope: {
        from: smtpConfig.fromAddress,
        to: recipient,
      },
      subject,
      text,
      html,
    })

    // Bước 5: Kiểm tra phản hồi SMTP xem địa chỉ người nhận có bị máy chủ từ chối (rejected) hay không
    if (!info.accepted?.length || (info.rejected && info.rejected.length > 0)) {
      const rejectErr = new Error('Địa chỉ email này không tồn tại, vui lòng kiểm tra lại')
      rejectErr.status = 400
      throw rejectErr
    }

    console.log(
      `[MAILER:${smtpConfig.mode}] Đã gửi OTP từ ${smtpConfig.fromAddress} -> tới ${recipient} (messageId: ${info.messageId})`
    )
    return { sent: true, mode: smtpConfig.mode, to: recipient, messageId: info.messageId }
  } catch (err) {
    // Bắt riêng lỗi sai tài khoản / Mật khẩu ứng dụng (EAUTH) để thông báo rõ cho người vận hành server
    if (err.code === 'EAUTH') {
      const authErr = new Error(
        'Xác thực email gửi OTP thất bại. Vui lòng kiểm tra lại tài khoản và Mật khẩu ứng dụng trong backend/.env.'
      )
      authErr.status = 500
      throw authErr
    }
    throw err
  }
}

// === 5. Hàm nghiệp vụ gửi OTP (Quên mật khẩu & Đăng ký tài khoản) ===
// Gửi email chứa mã OTP 6 số phục vụ luồng đặt lại mật khẩu (POST /api/auth/forgot-password)
async function sendPasswordResetOtpEmail({ to, fullName, otp }) {
  const introLine = 'Vui lòng nhập mã bên dưới để đặt lại mật khẩu tài khoản Sổ Chi Tiêu của bạn.'
  return sendTransactionalEmail({
    to,
    subject: `Mã xác nhận Sổ Chi Tiêu: ${otp}`,
    text: buildOtpText({ fullName, otp, introLine }),
    html: buildOtpHtml({ fullName, otp, introLine }),
  })
}

// Gửi email chứa mã OTP 6 số phục vụ luồng xác nhận email khi đăng ký (POST /api/auth/register/send-otp)
async function sendRegistrationOtpEmail({ to, fullName, otp }) {
  const introLine = 'Vui lòng nhập mã bên dưới để xác nhận email đăng ký tài khoản Sổ Chi Tiêu của bạn.'
  return sendTransactionalEmail({
    to,
    subject: `Mã xác nhận Sổ Chi Tiêu: ${otp}`,
    text: buildOtpText({ fullName, otp, introLine }),
    html: buildOtpHtml({ fullName, otp, introLine }),
  })
}

module.exports = {
  verifyEmailMailboxExists,
  sendPasswordResetOtpEmail,
  sendRegistrationOtpEmail,
}
