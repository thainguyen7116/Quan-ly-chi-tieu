<div align="center">
  <img src="frontend/public/icons/icon-192.png" alt="So Chi Tieu Logo" width="84" height="84" />
  <h1>Sổ Chi Tiêu — Personal Finance & Expense Tracker</h1>
  <p>
    A full-stack, installable PWA personal finance web application for tracking daily income & expenses, multi-wallet balances, monthly budgets, and financial analytics.
  </p>

  <p>
    <strong>🇬🇧 English</strong> &nbsp;|&nbsp; <a href="./README.vi.md">🇻🇳 Tiếng Việt</a>
  </p>

  <p>
    <a href="https://quan-ly-chi-tieu-five-fawn.vercel.app">
      <img src="https://img.shields.io/badge/Live%20Demo-Visit%20App-2D7A63?style=for-the-badge&logo=vercel&logoColor=white" alt="Live Demo" />
    </a>
    <a href="https://quan-ly-chi-tieu-five-fawn.vercel.app/guide">
      <img src="https://img.shields.io/badge/User%20Guide-Illustrated-1F6E58?style=for-the-badge&logo=readthedocs&logoColor=white" alt="User Guide" />
    </a>
  </p>

  <p>
    <a href="https://github.com/thainguyen7116/Quan-ly-chi-tieu/actions/workflows/ci.yml">
      <img src="https://github.com/thainguyen7116/Quan-ly-chi-tieu/actions/workflows/ci.yml/badge.svg" alt="CI Status" />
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
    <img src="https://img.shields.io/badge/PWA-Installable-5A0FC8?style=flat-square&logo=pwa&logoColor=white" alt="PWA" />
  </p>
</div>

---

## ✨ Key Features

### 💳 Core Personal Finance
- **Multi-Wallet Management**: Track Cash, Bank Accounts, and E-Wallets separately with internal **Wallet-to-Wallet Transfers** that never distort monthly Income/Expense totals.
- **Smart Transaction Ledger**: Quick-add modal with preset denominations, real-time budget warning preview before saving, multi-filter search (date range, month, type, wallet, category, keyword), pagination, and **atomic balance synchronization** on Create / Edit / Delete.
- **Monthly Budget Planner**: Per-category spending caps automatically cross-checked against monthly income and wallet balances with 6 alert levels (`safe` → `plan_warning` → `warning` → `over_balance` → `over_income` → `exceeded`), daily spending allowance suggestions, and drill-down modals for planned vs. actual spending.
- **Interactive Dashboard**: Privacy-first KPI cards (toggleable balance visibility), category spending donut chart, 6-month Income vs. Expense bar chart, recent transactions, and top budget trackers.
- **Custom Categories**: 15 built-in Vietnamese categories plus full CRUD for custom income/expense categories with icons and colors.

### 🔐 Authentication & Security
- **3-Step Email OTP Registration**: Verifies email validity, sends a 6-digit OTP to the user's Gmail, and unlocks password creation only after OTP verification.
- **OTP Password Recovery**: 6-digit email verification with instant invalidation of all existing sessions upon password reset.
- **Multi-Device Session Control**: `token_version` embedded in JWT enables instant **"Log out all other devices"** and immediate session revocation when locked or reset.
- **Strict Multi-Tenant Isolation**: Every query is strictly scoped by `req.user.id` with Zod schema validation, bcrypt hashing (10 salt rounds), Helmet headers, CORS whitelist, and tiered rate limiting.

### 📱 Native-Like PWA & User Experience
- **Installable Progressive Web App (PWA)**: Custom manifest, Service Worker (`Network-First` for HTML, `Cache-First` for hashed assets, never caches `/api/*`), and in-app install guide for iOS Safari, Android Chrome, and Desktop.
- **Modern Mobile UX**: Floating glass-pill bottom navigation bar with safe-area insets, locked viewport zoom for native feel, Light/Dark mode synced per user, and interactive **Avatar Crop & Zoom** modal.
- **Built-In Illustrated Guide (`/guide`)**: Plain-language onboarding with 10 red-annotated screenshots and a custom **pinch-to-zoom (up to 400%) & pan lightbox**.

### 🛡️ Admin Panel & Community Suite (`/admin`)
- **User Management**: Search, filter, role assignment (`admin` / `user`), account lock/unlock, force logout, temporary password reset, permanent deletion (with last-admin safeguards), and CSV export.
- **Usage Rankings**: Leaderboard ranking users by platform engagement across 5 tiers (*Diamond* → *Starter*).
- **1–5★ Feedback & Ratings**: In-app rating/feedback submission with unread badge alerts for Admins, star/status filtering, and direct Admin replies.
- **Update Announcements**: Publish changelog/feature announcements directly to every user's **Notification Bell** with unread counters.
- **Audit Logs**: Full trail of all sensitive administrative actions.

---

## 🖼️ Screenshots

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/dashboard.png" alt="Financial Dashboard" />
      <br /><sub><b>Dashboard — KPIs, Category Donut & 6-Month Trends</b></sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/budgets.png" alt="Monthly Budgets" />
      <br /><sub><b>Monthly Budget Planner & Income Cross-Check Alerts</b></sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/transactions.png" alt="Transactions Ledger" />
      <br /><sub><b>Transaction Ledger — Multi-Filter & Daily Grouping</b></sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/wallets.png" alt="Wallets Management" />
      <br /><sub><b>Wallets & Internal Transfers</b></sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/settings.png" alt="Settings & Profile" />
      <br /><sub><b>Settings — Profile, Avatar Crop, Theme, Guide & Feedback</b></sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/login.png" alt="Authentication" />
      <br /><sub><b>Clean Auth Flow with PWA Install & Guide Shortcuts</b></sub>
    </td>
  </tr>
</table>

---

## 🏗️ System Architecture

```mermaid
flowchart LR
    U["User (Web / Mobile PWA)"] -->|"HTTPS / Static Assets"| V["Vercel CDN (React 19 + Vite 8)"]
    V -->|"REST API + JWT Bearer"| R["Render Web Service (Node.js + Express 5)"]
    R -->|"libSQL over HTTPS (Promise.all)"| T["Turso Cloud (SQLite - Singapore)"]
    R -->|"HTTPS Webhook + Secret"| G["Google Apps Script (Gmail OTP Relay)"]
    G -->|"6-Digit OTP Email"| M["User Gmail Inbox"]
    UP["UptimeRobot (Every 5 min)"] -->|"GET /api/health"| R
```

---

## 🧠 Engineering Highlights (Real-World Challenges Solved)

| Challenge | Solution Implemented |
|---|---|
| **Ephemeral disk on Render Free** wiped local SQLite data after redeploys | Migrated to **`@libsql/client`** with a dual-mode database layer (`backend/db.js`): automatically uses **Turso Cloud** in production and local `expenses.db` in development, paired with **`AsyncLocalStorage`** for seamless atomic `runTransaction()` support. |
| **Outbound SMTP ports (25/465/587) blocked** on Render Free (`ETIMEDOUT`) | Built a multi-provider mail utility (`backend/utils/mailer.js`) featuring a **Google Apps Script HTTPS Relay** authenticated via `GMAIL_SCRIPT_SECRET`, while retaining Nodemailer SMTP for local development. |
| **Render Free 15-minute spin-down** caused 50s cold starts | Added a lightweight `/api/health` endpoint ahead of rate limiting and paired it with **UptimeRobot** pinging every 5 minutes for 24/7 availability. |
| **Cross-region DB latency** between Render & Turso Cloud | Refactored sequential queries in Dashboard, Budgets, Transactions, and Admin routes to run concurrently via **`Promise.all`**, added a 10s **invalidatable auth cache**, and implemented a 25s **frontend GET cache + in-flight request deduplication** that auto-clears on mutations. |
| **Mobile modal clipping inside `backdrop-blur` headers** | Upgraded `Modal.jsx` to render via **`createPortal(..., document.body)`** with Escape/backdrop close, scroll lock, and iOS safe-area insets. |

---

## 🛠️ Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 19.2, Vite 8.2, Tailwind CSS v4.3, React Router v7.18, Axios 1.22, Recharts 3.11, Lucide React, React Hot Toast, Oxlint |
| **Backend** | Node.js (>= 22.13), Express 5.2, `@libsql/client` 0.18, Zod 4.6, `jsonwebtoken` 9.0, `bcryptjs` 3.0, Helmet 8.3, CORS, `express-rate-limit` 8.7, Nodemailer 10.6 |
| **Database** | SQLite / libSQL (11 normalized tables: `users`, `wallets`, `categories`, `transactions`, `budgets`, `registration_otps`, `password_reset_otps`, `admin_audit_logs`, `feedbacks`, `announcements`, `announcement_reads`) |
| **Deployment & Ops** | Vercel (Frontend), Render (Backend), Turso Cloud (Database), Google Apps Script (OTP Email), UptimeRobot (24/7 Keep-Alive), GitHub (Auto Deploy) |

---

## 📂 Project Structure

```text
Quan-ly-chi-tieu/
├── backend/
│   ├── middleware/          # JWT auth (+ short TTL cache), requireAdmin, Zod validate, errorHandler
│   ├── routes/              # auth, wallets, categories, transactions, budgets, dashboard, admin, feedback, announcements
│   ├── scripts/             # Automated E2E QA suite (qa-test.js)
│   ├── utils/               # Multi-provider OTP emailer (Apps Script / Brevo / Resend / SMTP)
│   ├── db.js                # Dual-mode SQLite/Turso client, 11-table schema & AsyncLocalStorage transactions
│   └── server.js            # Express entry point, Helmet, CORS, rate limiters & route mounting
├── frontend/
│   ├── public/              # PWA manifest, Service Worker (sw.js), icons & illustrated guide WebP assets
│   ├── src/
│   │   ├── components/      # AppLayout, Portal Modal, NotificationBell, FeedbackModal, AvatarCropModal, Admin tabs
│   │   ├── context/         # AuthContext (instant cached hydration) & ThemeContext (Light/Dark)
│   │   ├── hooks/           # usePwaInstall, useDebounce
│   │   ├── pages/           # Dashboard, Transactions, Wallets, Budgets, Categories, Settings, Admin, Guide, Auth pages
│   │   ├── services/        # Axios client (+ GET cache & dedup) and domain API services
│   │   └── utils/           # Currency formatting & category icon registry
│   └── vercel.json          # SPA fallback rewrite & Service Worker cache-control headers
├── docs/screenshots/        # Clean showcase screenshots for documentation
├── README.md                # English documentation
└── README.vi.md             # Vietnamese documentation
```

---

## 🚀 Getting Started (Local Development)

### Prerequisites
- **Node.js** `>= 22.13.0` and **npm**

### 1. Clone the repository
```bash
git clone https://github.com/thainguyen7116/Quan-ly-chi-tieu.git
cd Quan-ly-chi-tieu
```

### 2. Setup & run Backend
```bash
cd backend
npm install
cp .env.example .env
```
Edit `backend/.env` and set at least `JWT_SECRET` (SQLite runs locally out of the box with zero external DB setup):
```env
PORT=5000
JWT_SECRET=your_long_random_secret_key
CLIENT_URL=http://localhost:5173
```
Start the backend server:
```bash
npm run dev
```

### 3. Setup & run Frontend
Open a second terminal:
```bash
cd frontend
npm install
npm run dev
```
Visit **`http://localhost:5173`** — the first account registered automatically receives the `admin` role for local testing.

### 4. Run Tests, Linter & Production Build
```bash
# Backend automated QA suite (with backend server running on port 5000)
cd backend && node scripts/qa-test.js

# Frontend lint & production build
cd frontend && npm run lint && npm run build
```

---

## 👤 Author

**Nguyễn Thái Nguyên**
- GitHub: [@thainguyen7116](https://github.com/thainguyen7116)
- Live App: [quan-ly-chi-tieu-five-fawn.vercel.app](https://quan-ly-chi-tieu-five-fawn.vercel.app)

---

<p align="center">
  If you find this project helpful, feel free to give it a ⭐️ on GitHub!
</p>
