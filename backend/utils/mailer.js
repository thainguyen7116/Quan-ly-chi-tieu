// Helper gửi email đặt lại mật khẩu (hỗ trợ Resend API, fallback log console khi chạy local)
async function sendPasswordResetEmail({ to, fullName, resetUrl }) {
  const apiKey = process.env.RESEND_API_KEY
  const from = process.env.MAIL_FROM || 'So Chi Tieu <onboarding@resend.dev>'

  if (!apiKey) {
    console.log(`[MAIL-DEV] Link đặt lại mật khẩu cho ${to}: ${resetUrl}`)
    return { sent: false, mode: 'console' }
  }

  const html = `
    <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 520px; margin: 0 auto; color: #1e293b;">
      <h2 style="color: #0f766e;">Đặt lại mật khẩu - Sổ Chi Tiêu</h2>
      <p>Xin chào ${fullName || 'bạn'},</p>
      <p>Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản của bạn. Bấm nút bên dưới để tạo mật khẩu mới (liên kết có hiệu lực trong <strong>15 phút</strong>):</p>
      <p style="margin: 24px 0;">
        <a href="${resetUrl}" style="background: #0d9488; color: #ffffff; padding: 12px 20px; border-radius: 10px; text-decoration: none; font-weight: 600;">
          Đặt lại mật khẩu
        </a>
      </p>
      <p style="font-size: 13px; color: #64748b;">Nếu bạn không yêu cầu thao tác này, hãy bỏ qua email này. Mật khẩu hiện tại của bạn vẫn an toàn.</p>
    </div>
  `

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: 'Đặt lại mật khẩu - Sổ Chi Tiêu',
      html,
    }),
  })

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new Error(`Gửi email thất bại (${res.status}): ${errText}`)
  }

  return { sent: true, mode: 'resend' }
}

module.exports = { sendPasswordResetEmail }
