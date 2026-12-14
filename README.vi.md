<div align="center">
  <img src="frontend/public/icons/icon-192.png" alt="Logo Sổ Chi Tiêu" width="84" height="84" />
  <h1>Sổ Chi Tiêu — Ứng Dụng Quản Lý Tài Chính Cá Nhân</h1>
  <p>
    Ứng dụng web full-stack hỗ trợ cài đặt như ứng dụng di động (PWA), giúp theo dõi thu chi hằng ngày, quản lý nhiều ví tiền, lập kế hoạch ngân sách tháng và trực quan hóa dòng tiền.
  </p>

  <p>
    <a href="./README.md">🇬🇧 English</a> &nbsp;|&nbsp; <strong>🇻🇳 Tiếng Việt</strong>
  </p>

  <p>
    <a href="https://quan-ly-chi-tieu-five-fawn.vercel.app">
      <img src="https://img.shields.io/badge/Trải%20nghiệm%20ngay-Mở%20ứng%20dụng-2D7A63?style=for-the-badge&logo=vercel&logoColor=white" alt="Trải nghiệm ngay" />
    </a>
    <a href="https://quan-ly-chi-tieu-five-fawn.vercel.app/guide">
      <img src="https://img.shields.io/badge/Hướng%20dẫn%20sử%20dụng-Có%20hình%20minh%20họa-1F6E58?style=for-the-badge&logo=readthedocs&logoColor=white" alt="Hướng dẫn sử dụng" />
    </a>
  </p>

  <p>
    <a href="https://github.com/thainguyen7116/Quan-ly-chi-tieu/actions/workflows/ci.yml">
      <img src="https://github.com/thainguyen7116/Quan-ly-chi-tieu/actions/workflows/ci.yml/badge.svg" alt="Trạng thái CI" />
    </a>
    <a href="./LICENSE">
      <img src="https://img.shields.io/badge/License-MIT-2D7A63?style=flat-square" alt="MIT License" />
    </a>
    <img src="https://img.shields.io/badge/React-19.2-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
    <img src="https://img.shields.io/badge/Vite-8.2-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite 8" />
    <img src="https://img.shields.io/badge/Tailwind%20CSS-v4.3-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
    <img src="https://img.shields.io/badge/Node.js-22%2B-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js 22+" />
    <img src="https://img.shields.io/badge/Express-5.2-000000?style=flat-square&logo=express&logoColor=white" alt="Express 5" />
    <img src="https://img.shields.io/badge/Turso-libSQL%20%2F%20SQLite-4FF8D2?style=flat-square&logo=sqlite&logoColor=black" alt="Turso libSQL" />
    <img src="https://img.shields.io/badge/PWA-Cài%20đặt%20như%20App-5A0FC8?style=flat-square&logo=pwa&logoColor=white" alt="PWA" />
  </p>
</div>

---

## ✨ Tính năng nổi bật

### 💳 Quản lý tài chính cốt lõi
- **Quản lý nhiều ví tiền**: Tách bạch Tiền mặt, Tài khoản ngân hàng và Ví điện tử; hỗ trợ **Chuyển tiền giữa các ví** mà không làm sai lệch tổng Thu / Chi của tháng.
- **Sổ giao dịch thông minh**: Hộp thoại ghi nhanh có nút mệnh giá gợi ý, tự cảnh báo ngân sách ngay trước khi bấm lưu, lọc đa tiêu chí (khoảng ngày, tháng, loại, ví, danh mục, từ khóa), phân trang và **tự động đồng bộ số dư ví nguyên tử** mỗi khi Thêm / Sửa / Xóa.
- **Kế hoạch Ngân sách tháng**: Đặt hạn mức chi tiêu theo từng danh mục, tự đối chiếu với Thu nhập tháng và Tổng số dư ví qua 6 cấp cảnh báo (`safe` → `plan_warning` → `warning` → `over_balance` → `over_income` → `exceeded`), gợi ý mức chi tối đa mỗi ngày và bấm xem chi tiết từng khoản đã chi.
- **Màn hình Tổng quan & Biểu đồ**: 3 thẻ KPI có **con mắt ẩn/hiện số tiền** bảo vệ riêng tư, biểu đồ tròn cơ cấu chi tiêu, biểu đồ cột so sánh Thu – Chi 6 tháng gần nhất, 5 giao dịch gần đây và Top 3 ngân sách cần chú ý.
- **Danh mục linh hoạt**: 15 danh mục thu chi mặc định kèm khả năng tự thêm/sửa/xóa danh mục cá nhân với màu sắc và biểu tượng riêng.

### 🔐 Xác thực & Bảo mật tài khoản
- **Đăng ký 3 bước xác thực Email thật (OTP)**: Kiểm tra email tồn tại, gửi mã OTP 6 số về Gmail người dùng và chỉ mở bước đặt mật khẩu sau khi xác thực thành công.
- **Quên mật khẩu qua OTP**: Chỉ hiển thị khung đổi mật khẩu sau khi nhập đúng mã 6 số, tự động thu hồi toàn bộ phiên đăng nhập cũ.
- **Kiểm soát phiên đa thiết bị**: Cơ chế `token_version` trong JWT hỗ trợ **Đăng xuất khỏi tất cả thiết bị khác** tức thì và khóa phiên ngay lập tức khi đổi mật khẩu hoặc bị Admin khóa.
- **Bảo mật nhiều lớp**: Cách ly dữ liệu tuyệt đối theo `req.user.id`, xác thực đầu vào bằng Zod, mã hóa mật khẩu & OTP bằng bcrypt (10 vòng salt), Helmet security headers, CORS whitelist và giới hạn tần suất request (Rate Limiting).

### 📱 Trải nghiệm PWA chuẩn App di động
- **Cài đặt ra màn hình chính như App gốc (PWA)**: Đầy đủ `manifest.webmanifest`, Service Worker (`Network-First` cho HTML, `Cache-First` cho tài nguyên tĩnh, tuyệt đối không cache `/api/*`) và hộp thoại hướng dẫn cài đặt 1 chạm trên Android/PC & từng bước trên iPhone Safari.
- **Giao diện hiện đại cho điện thoại**: Thanh điều hướng đáy dạng **viên thuốc kính mờ nổi (Floating Glass Pill)** có safe-area iPhone, khóa thu phóng giao diện tránh vỡ bố cục, chế độ **Sáng / Tối (Light / Dark Mode)** lưu theo tài khoản và công cụ **cắt / zoom ảnh đại diện**.
- **Trang Hướng dẫn sử dụng tích hợp (`/guide`)**: Ngôn ngữ thân thiện cho người mới kèm 10 ảnh chụp thực tế khoanh đỏ đánh số và tính năng **chụm 2 ngón phóng to đến 400% & kéo xem chi tiết**.

### 🛡️ Hệ thống Quản trị Admin & Cộng đồng (`/admin`)
- **Quản lý tài khoản**: Tìm kiếm, lọc, xem chi tiết, cấp/hạ quyền Admin, khóa/mở khóa, ép đăng xuất, đặt lại mật khẩu tạm, xóa tài khoản (có cơ chế chống tự khóa/hạ quyền Admin cuối cùng) và xuất danh sách CSV.
- **Bảng xếp hạng người dùng**: Thống kê mức độ sử dụng web theo 5 bậc Rank (*Kim Cương → Tân thủ*).
- **Góp ý & Đánh giá 1–5 sao**: Người dùng chấm sao & gửi phản hồi ngay trong ứng dụng; Admin nhận chấm đỏ thông báo, lọc theo số sao/trạng thái và trả lời trực tiếp.
- **Chuông thông báo cập nhật**: Admin đăng bản tin cập nhật / tính năng mới đẩy thẳng tới chuông thông báo của mọi người dùng kèm bộ đếm tin chưa đọc.
- **Nhật ký quản trị (Audit Logs)**: Lưu vết đầy đủ mọi thao tác nhạy cảm của quản trị viên.

---

## 🖼️ Giao diện thực tế

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/dashboard.png" alt="Màn hình Tổng quan" />
      <br /><sub><b>Tổng quan — Thẻ KPI, Biểu đồ cơ cấu chi & Xu hướng 6 tháng</b></sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/budgets.png" alt="Ngân sách tháng" />
      <br /><sub><b>Kế hoạch Ngân sách tháng & Cảnh báo đối chiếu thu nhập</b></sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/transactions.png" alt="Sổ giao dịch" />
      <br /><sub><b>Sổ giao dịch — Lọc nâng cao & Gom nhóm theo ngày</b></sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/wallets.png" alt="Quản lý Ví tiền" />
      <br /><sub><b>Ví tiền & Chuyển tiền nội bộ giữa các nguồn tiền</b></sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/settings.png" alt="Cài đặt tài khoản" />
      <br /><sub><b>Cài đặt — Hồ sơ, Cắt ảnh đại diện, Giao diện Sáng/Tối & Góp ý</b></sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/login.png" alt="Đăng nhập" />
      <br /><sub><b>Màn hình Đăng nhập tích hợp cài PWA & Hướng dẫn sử dụng</b></sub>
    </td>
  </tr>
</table>

---

## 🏗️ Kiến trúc hệ thống & Vận hành 24/24

```mermaid
flowchart LR
    U["Người dùng (Web / Mobile PWA)"] -->|"HTTPS / Tài nguyên tĩnh"| V["Vercel CDN (React 19 + Vite 8)"]
    V -->|"REST API + JWT Bearer"| R["Render Web Service (Node.js + Express 5)"]
    R -->|"libSQL qua HTTPS (Promise.all)"| T["Turso Cloud (SQLite - Singapore)"]
    R -->|"HTTPS Webhook + Secret"| G["Google Apps Script (Gửi Gmail OTP)"]
    G -->|"Email mã OTP 6 số"| M["Hộp thư Gmail người dùng"]
    UP["UptimeRobot (Mỗi 5 phút)"] -->|"GET /api/health"| R
```

---

## 🧠 Điểm nhấn kỹ thuật & Bài toán thực tế đã xử lý

| Bài toán thực tế | Giải pháp đã triển khai |
|---|---|
| **Render Free xóa ổ đĩa cục bộ** mỗi lần deploy lại khiến mất sạch dữ liệu SQLite | Chuyển đổi sang **`@libsql/client`** với kiến trúc chạy kép (`backend/db.js`): tự động kết nối **Turso Cloud (Singapore)** trên production và dùng file `expenses.db` khi chạy local, kết hợp **`AsyncLocalStorage`** để bảo toàn transaction nguyên tử (`runTransaction`). |
| **Render Free chặn các cổng SMTP (25/465/587)** gây lỗi `ETIMEDOUT` khi gửi OTP | Xây dựng bộ gửi mail đa kênh (`backend/utils/mailer.js`), tích hợp **Google Apps Script HTTPS Relay** xác thực bằng `GMAIL_SCRIPT_SECRET` để gửi Gmail ổn định trên server, vẫn giữ Nodemailer SMTP cho môi trường máy cá nhân. |
| **Render Free tự ngủ đông sau 15 phút** khiến lần đăng nhập đầu chờ ~50 giây | Tạo endpoint nhẹ `/api/health` (đặt trước rate limiter) và cấu hình **UptimeRobot** ping định kỳ mỗi 5 phút để giữ Backend luôn thức 24/24. |
| **Độ trễ mạng chéo vùng** khi truy vấn tuần tự từ Render sang Turso Cloud | Gom các truy vấn độc lập chạy song song bằng **`Promise.all`** ở Dashboard, Budgets, Transactions và Admin; thêm **cache xác thực 10 giây** (tự xóa tức thì khi đổi mật khẩu/khóa) và **bộ nhớ đệm GET 25 giây + gộp request trùng** ở Frontend. |
| **Hộp thoại bị kẹt/cắt trên Mobile** khi đặt bên trong `<header>` dùng `backdrop-blur` | Nâng cấp `Modal.jsx` render qua **`createPortal(..., document.body)`**, hỗ trợ bấm nền/nhấn `Esc` để đóng, khóa cuộn nền và chừa vùng an toàn đáy trên iPhone. |

---

## 🛠️ Công nghệ & Thư viện sử dụng

| Tầng | Công nghệ / Thư viện |
|---|---|
| **Frontend** | React 19.2, Vite 8.2, Tailwind CSS v4.3, React Router v7.18, Axios 1.22, Recharts 3.11, Lucide React, React Hot Toast, Oxlint |
| **Backend** | Node.js (>= 22.13), Express 5.2, `@libsql/client` 0.18, Zod 4.6, `jsonwebtoken` 9.0, `bcryptjs` 3.0, Helmet 8.3, CORS, `express-rate-limit` 8.7, Nodemailer 10.6 |
| **Cơ sở dữ liệu** | SQLite / libSQL (11 bảng quan hệ chuẩn hóa: `users`, `wallets`, `categories`, `transactions`, `budgets`, `registration_otps`, `password_reset_otps`, `admin_audit_logs`, `feedbacks`, `announcements`, `announcement_reads`) |
| **Triển khai & Vận hành** | Vercel (Frontend), Render (Backend), Turso Cloud (Database), Google Apps Script (Email OTP), UptimeRobot (Giữ server 24/24), GitHub (CI/CD tự động) |

---

## 📂 Cấu trúc thư mục

```text
Quan-ly-chi-tieu/
├── backend/
│   ├── middleware/          # Xác thực JWT (+ cache ngắn), requireAdmin, Zod validate, errorHandler
│   ├── routes/              # auth, wallets, categories, transactions, budgets, dashboard, admin, feedback, announcements
│   ├── scripts/             # Bộ kiểm thử tự động E2E (qa-test.js)
│   ├── utils/               # Gửi email OTP đa kênh (Apps Script / Brevo / Resend / SMTP)
│   ├── db.js                # Kết nối kép SQLite/Turso, khởi tạo 11 bảng & transaction AsyncLocalStorage
│   └── server.js            # Khởi tạo Express, Helmet, CORS, Rate Limit & gắn các nhóm router
├── frontend/
│   ├── public/              # PWA manifest, Service Worker (sw.js), bộ icon & 10 ảnh hướng dẫn WebP
│   ├── src/
│   │   ├── components/      # AppLayout, Portal Modal, NotificationBell, FeedbackModal, AvatarCropModal, tab Admin
│   │   ├── context/         # AuthContext (nạp nhanh từ cache) & ThemeContext (Sáng/Tối)
│   │   ├── hooks/           # usePwaInstall, useDebounce
│   │   ├── pages/           # Dashboard, Transactions, Wallets, Budgets, Categories, Settings, Admin, Guide, Auth
│   │   ├── services/        # Axios client (+ cache GET & gộp request trùng) và các service gọi API
│   │   └── utils/           # Định dạng tiền tệ & bảng biểu tượng danh mục
│   └── vercel.json          # Cấu hình SPA rewrite & header cache cho Service Worker
├── docs/screenshots/        # Ảnh chụp giao diện phục vụ tài liệu README
├── README.md                # Tài liệu Tiếng Anh
└── README.vi.md             # Tài liệu Tiếng Việt
```

---

## 🚀 Hướng dẫn cài đặt và chạy trên máy cá nhân

### Yêu cầu môi trường
- **Node.js** phiên bản `>= 22.13.0` và **npm**

### 1. Tải mã nguồn về máy
```bash
git clone https://github.com/thainguyen7116/Quan-ly-chi-tieu.git
cd Quan-ly-chi-tieu
```

### 2. Cài đặt và khởi chạy Backend
```bash
cd backend
npm install
cp .env.example .env
```
Mở file `backend/.env` và điền tối thiểu biến `JWT_SECRET` (mặc định sẽ tự tạo file SQLite cục bộ `expenses.db`, không cần cài thêm phần mềm database):
```env
PORT=5000
JWT_SECRET=chuoi_bi_mat_dai_cua_ban
CLIENT_URL=http://localhost:5173
```
Chạy server Backend:
```bash
npm run dev
```

### 3. Cài đặt và khởi chạy Frontend
Mở thêm một cửa sổ terminal mới:
```bash
cd frontend
npm install
npm run dev
```
Truy cập **`http://localhost:5173`** — tài khoản đăng ký đầu tiên trên máy cục bộ sẽ tự động được cấp quyền `admin` để trải nghiệm đầy đủ cả trang Quản trị.

### 4. Chạy kiểm thử tự động & Build
```bash
# Chạy bộ test tự động Backend (khi server đang chạy tại cổng 5000)
cd backend && node scripts/qa-test.js

# Kiểm tra lint và build bản production cho Frontend
cd frontend && npm run lint && npm run build
```

---

## 👤 Tác giả

**Nguyễn Thái Nguyên**
- GitHub: [@thainguyen7116](https://github.com/thainguyen7116)
- Ứng dụng trực tuyến: [quan-ly-chi-tieu-five-fawn.vercel.app](https://quan-ly-chi-tieu-five-fawn.vercel.app)

---

<p align="center">
  Nếu bạn thấy dự án này hữu ích, hãy tặng một ⭐️ trên GitHub để ủng hộ nhé!
</p>
