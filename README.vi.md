# Sổ Chi Tiêu

Ứng dụng web quản lý tài chính cá nhân giúp ghi chép thu chi hằng ngày, theo dõi số dư nhiều ví và lập kế hoạch ngân sách theo tháng. Làm bằng React, Express và SQLite (Turso).

[English](./README.md) | [Tiếng Việt](./README.vi.md)

[![CI](https://github.com/thainguyen7116/Quan-ly-chi-tieu/actions/workflows/ci.yml/badge.svg)](https://github.com/thainguyen7116/Quan-ly-chi-tieu/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](./LICENSE)

- Web chạy thật: https://quan-ly-chi-tieu-five-fawn.vercel.app
- Hướng dẫn sử dụng: https://quan-ly-chi-tieu-five-fawn.vercel.app/guide
- Tài khoản demo: x19.1thainguyen@gmail.com
- Mật khẩu: taikhoandemo

## Chức năng chính

- **Ví tiền & chuyển ví**: Tách riêng Tiền mặt, Ngân hàng và Ví điện tử. Chuyển tiền giữa 2 ví chỉ cập nhật số dư 2 bên, không cộng nhầm vào tổng Thu/Chi tháng.
- **Sổ giao dịch**: Ghi nhanh qua modal, lọc theo tháng, khoảng ngày, loại, ví, danh mục, từ khóa và phân trang. Mọi thao tác thêm, sửa, xóa đều cập nhật lại số dư ví trong cùng 1 transaction để tránh lệch tiền.
- **Ngân sách tháng**: Đặt hạn mức theo từng danh mục, đối chiếu với thực chi và tổng thu nhập tháng (hoặc tổng số dư ví nếu chưa ghi thu nhập), có gợi ý mức chi mỗi ngày.
- **Tổng quan**: Hiển thị tổng số dư, tổng thu, tổng chi (có nút ẩn/hiện số tiền), biểu đồ tròn cơ cấu chi tiêu và biểu đồ cột Thu/Chi 6 tháng gần nhất.
- **Tài khoản & bảo mật**: Xác thực email bằng mã OTP 6 số khi đăng ký và quên mật khẩu, JWT kèm `token_version` để đăng xuất các thiết bị khác, chế độ sáng/tối và đổi avatar có cắt/zoom ảnh.
- **PWA**: Cài ra màn hình chính điện thoại như app nhờ manifest và service worker (`Network-First` cho HTML, `Cache-First` cho file tĩnh, không cache `/api/*`).
- **Trang quản trị (`/admin`)**: Quản lý tài khoản (phân quyền, khóa/mở khóa, ép đăng xuất, đặt lại mật khẩu, xuất CSV), xếp hạng người dùng, xem góp ý 1-5 sao, đăng thông báo cập nhật lên chuông và xem nhật ký thao tác.

## Ảnh giao diện

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/dashboard.png" alt="Tổng quan" /></td>
    <td width="50%"><img src="docs/screenshots/budgets.png" alt="Ngân sách" /></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/transactions.png" alt="Sổ giao dịch" /></td>
    <td width="50%"><img src="docs/screenshots/wallets.png" alt="Ví tiền" /></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/settings.png" alt="Cài đặt" /></td>
    <td width="50%"><img src="docs/screenshots/login.png" alt="Đăng nhập" /></td>
  </tr>
</table>

## Công nghệ sử dụng

- **Frontend**: React 19, Vite 8, Tailwind CSS v4, React Router v7, Axios, Recharts, Lucide React
- **Backend**: Node.js 22+, Express 5, `@libsql/client`, Zod, `jsonwebtoken`, `bcryptjs`, Helmet, `express-rate-limit`
- **Database**: SQLite cục bộ (`expenses.db`) khi dev / Turso Cloud (`libsql`) khi deploy (11 bảng)
- **Deploy**: Vercel (frontend), Render (backend), Turso (database), Google Apps Script (gửi email OTP), UptimeRobot (ping `/api/health` mỗi 5 phút)

## Ghi chú khi đưa lên server miễn phí

Một vài vấn đề thực tế gặp phải lúc deploy và cách mình xử lý:

1. **Mất dữ liệu trên Render Free**: Ổ cứng của Render gói miễn phí bị reset mỗi lần deploy lại nên file `expenses.db` bị xóa sạch. Mình đổi `backend/db.js` sang `@libsql/client` để chạy song song: local dùng file SQLite, lên server tự nối vào Turso Cloud, kết hợp `AsyncLocalStorage` giữ nguyên transaction.
2. **Không gửi được mail SMTP trên Render Free**: Render chặn các cổng SMTP (25/465/587) nên Nodemailer bị timeout. Mình viết thêm nhánh gọi qua Google Apps Script bằng HTTPS kèm mã bí mật trong `backend/utils/mailer.js`, còn chạy ở máy cá nhân vẫn dùng SMTP bình thường.
3. **Trễ phản hồi & độ trễ mạng DB**: Dùng UptimeRobot ping `/api/health` 5 phút/lần để server không bị ngủ đông. Bên backend gom các câu truy vấn độc lập chạy song song bằng `Promise.all`, thêm cache auth 10s (tự xóa khi đổi mật khẩu/khóa) và cache GET 25s ở frontend (tự xóa mỗi khi có thao tác ghi).

## Cấu trúc thư mục

```text
Quan-ly-chi-tieu/
├── backend/
│   ├── middleware/       # auth, requireAdmin, validate, errorHandler
│   ├── routes/           # auth, wallets, categories, transactions, budgets, dashboard, admin, feedback, announcements
│   ├── scripts/          # qa-test.js
│   ├── utils/            # mailer.js
│   ├── db.js             # khởi tạo 11 bảng, kết nối local/Turso, runTransaction
│   └── server.js
├── frontend/
│   ├── public/           # manifest.webmanifest, sw.js, icons, ảnh hướng dẫn
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── pages/
│   │   ├── services/
│   │   └── utils/
│   └── vercel.json
└── docs/screenshots/
```

## Chạy trên máy cá nhân

Cần Node.js >= 22.13.

```bash
git clone https://github.com/thainguyen7116/Quan-ly-chi-tieu.git
cd Quan-ly-chi-tieu
```

**Backend**

```bash
cd backend
npm install
cp .env.example .env
```

Mở `backend/.env` và điền `JWT_SECRET` (chạy local sẽ tự tạo file SQLite, không cần cài thêm database):

```env
PORT=5000
JWT_SECRET=chuoi_bi_mat_cua_ban
CLIENT_URL=http://localhost:5173
```

```bash
npm run dev
```

**Frontend** (mở thêm 1 terminal khác)

```bash
cd frontend
npm install
npm run dev
```

Mở `http://localhost:5173`. Tài khoản đầu tiên đăng ký trên database trống ở máy cá nhân sẽ tự động có quyền `admin`.

**Chạy test và build**

```bash
# Test backend (khi server đang chạy ở cổng 5000)
cd backend && node scripts/qa-test.js

# Lint và build frontend
cd frontend && npm run lint && npm run build
```

## Bản quyền

MIT - xem chi tiết trong [LICENSE](./LICENSE).
