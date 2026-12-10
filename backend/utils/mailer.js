const nodemailer = require('nodemailer')

function buildOtpHtml({ fullName, otp }) {
  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', Arial, sans-serif; max-width: 520px; margin: 0 auto; color: #1F2E29; background: #F6F8F7; padding: 28px; border: 1px solid #DCE7E2; border-radius: 14px;">
      <h2 style="margin: 0 0 12px; color: #2D7A63; font-size: 20px;">Mã xác nhận đặt lại mật khẩu</h2>
      <p style="margin: 0 0 16px; line-height: 1.6;">Xin chào ${fullName || 'bạn'},</p>
      <p style="margin: 0 0 16px; line-height: 1.6;">Mã OTP gồm 6 chữ số để đặt lại mật khẩu tài khoản <strong>Sổ Chi Tiêu</strong> của bạn là:</p>
      <div style="text-align: center; margin: 24px 0; padding: 16px; background: #2D7A63; color: #FFFFFF; font-size: 32px; letter-spacing: 10px; font-weight: 700; border-radius: 12px;">
        ${otp}
      </div>
      <p style="font-size: 13px; color: #5E746C; margin: 0;">Mã có hiệu lực trong <strong>5 phút</strong>. Tuyệt đối không chia sẻ mã này cho bất kỳ ai.</p>
    </div>
  `
}

// Bắt buộc gửi mã OTP 6 số trực tiếp về hộp thư Gmail của người dùng (không bao giờ trả OTP ra màn hình web)
async function sendPasswordResetOtpEmail({ to, fullName, otp }) {
  const gmailUser = process.env.GMAIL_USER?.trim()
  const gmailPass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, '')

  if (!gmailUser || !gmailPass) {
    const err = new Error(
      'Máy chủ chưa điền GMAIL_APP_PASSWORD trong backend/.env nên chưa thể gửi mã OTP về Gmail.'
    )
    err.status = 503
    throw err
  }

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: gmailUser, pass: gmailPass },
  })

  try {
    await transporter.sendMail({
      from: `Sổ Chi Tiêu <${gmailUser}>`,
      to,
      subject: `${otp} là mã xác nhận đặt lại mật khẩu - Sổ Chi Tiêu`,
      html: buildOtpHtml({ fullName, otp }),
    })
    return { sent: true, mode: 'gmail' }
  } catch (err) {
    if (err.code === 'EAUTH') {
      const authErr = new Error(
        'Xác thực Gmail gửi OTP thất bại. Vui lòng kiểm tra lại GMAIL_USER và Mật khẩu ứng dụng (GMAIL_APP_PASSWORD).'
      )
      authErr.status = 500
      throw authErr
    }
    throw err
  }
}

module.exports = { sendPasswordResetOtpEmail }
