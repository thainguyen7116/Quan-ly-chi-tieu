# So Chi Tieu

Personal finance web app for tracking daily income/expenses, managing multiple wallets, and planning monthly budgets. Built with React, Express, and SQLite (Turso).

[English](./README.md) | [Tieng Viet](./README.vi.md)

[![CI](https://github.com/thainguyen7116/Quan-ly-chi-tieu/actions/workflows/ci.yml/badge.svg)](https://github.com/thainguyen7116/Quan-ly-chi-tieu/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](./LICENSE)

- Live app: https://quan-ly-chi-tieu-five-fawn.vercel.app
- User guide: https://quan-ly-chi-tieu-five-fawn.vercel.app/guide
- Demo Account: x19.1thainguyen@gmail.com
- Pass: taikhoandemo

## What it does

- **Wallets & transfers**: Separate Cash, Bank, and E-Wallet balances. Transfers between wallets update both balances without affecting monthly income/expense totals.
- **Transactions**: Quick-add modal, filters by month/date range/type/wallet/category/keyword, and pagination. Creating, editing, or deleting a transaction recalculates wallet balances inside a single DB transaction.
- **Monthly budgets**: Per-category limits checked against both actual spending and monthly income (or total wallet balance when no income is logged yet), with daily spending suggestions.
- **Dashboard**: Total balance, monthly income/expense cards (with toggleable privacy mask), category breakdown pie chart, and 6-month income vs. expense bar chart.
- **Auth & account**: Email OTP verification on signup and password reset, JWT with `token_version` for "log out other devices", light/dark mode, and avatar upload with crop/zoom.
- **PWA**: Can be installed to phone/desktop home screen with a service worker (`Network-First` for HTML, `Cache-First` for static assets, never caches `/api/*`).
- **Admin panel (`/admin`)**: User management (role, lock/unlock, force logout, password reset, CSV export), activity rankings, user feedback (1-5 stars), update announcements (shown in the notification bell), and audit logs.

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/dashboard.png" alt="Dashboard" /></td>
    <td width="50%"><img src="docs/screenshots/budgets.png" alt="Budgets" /></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/transactions.png" alt="Transactions" /></td>
    <td width="50%"><img src="docs/screenshots/wallets.png" alt="Wallets" /></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/settings.png" alt="Settings" /></td>
    <td width="50%"><img src="docs/screenshots/login.png" alt="Login" /></td>
  </tr>
</table>

## Tech stack

- **Frontend**: React 19, Vite 8, Tailwind CSS v4, React Router v7, Axios, Recharts, Lucide React
- **Backend**: Node.js 22+, Express 5, `@libsql/client`, Zod, `jsonwebtoken`, `bcryptjs`, Helmet, `express-rate-limit`
- **Database**: SQLite locally (`expenses.db`) / Turso Cloud (`libsql`) in production (11 tables)
- **Hosting**: Vercel (frontend), Render (backend), Turso (database), Google Apps Script (OTP emails), UptimeRobot (keeps `/api/health` awake)

## Deployment notes

A few practical issues I ran into while deploying on free tiers and how I handled them:

1. **Data reset on Render Free**: Render's free tier wipes local disk on redeploy/restart, so storing `expenses.db` locally lost user data. I switched `backend/db.js` to `@libsql/client` so it uses local SQLite in dev and connects to Turso Cloud in production, using `AsyncLocalStorage` to keep multi-step transactions atomic.
2. **SMTP timeout on Render Free**: Outbound SMTP ports (25/465/587) are blocked on Render Free. For production OTP emails, `backend/utils/mailer.js` posts over HTTPS to a small Google Apps Script endpoint protected by a shared secret, while still supporting Nodemailer SMTP locally.
3. **Cold start & DB latency**: UptimeRobot pings `GET /api/health` every 5 minutes to avoid sleep delays. On the backend, independent queries in Dashboard, Budgets, Transactions, and Admin run in parallel with `Promise.all` instead of sequentially, paired with a short auth cache (invalidated immediately on password/role/status changes) and a 25s GET cache on the frontend that clears on any write.

## Project structure

```text
Quan-ly-chi-tieu/
├── backend/
│   ├── middleware/       # auth, requireAdmin, validate, errorHandler
│   ├── routes/           # auth, wallets, categories, transactions, budgets, dashboard, admin, feedback, announcements
│   ├── scripts/          # qa-test.js
│   ├── utils/            # mailer.js
│   ├── db.js             # schema (11 tables), dual local/Turso connection, runTransaction
│   └── server.js
├── frontend/
│   ├── public/           # manifest.webmanifest, sw.js, icons, guide images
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

## Running locally

Requires Node.js >= 22.13.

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

Set `JWT_SECRET` in `backend/.env` (SQLite runs locally by default, no external DB needed):

```env
PORT=5000
JWT_SECRET=your_secret_key
CLIENT_URL=http://localhost:5173
```

```bash
npm run dev
```

**Frontend** (in a second terminal)

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. The first account registered on a fresh local database gets the `admin` role automatically.

**Tests & build**

```bash
# Backend QA tests (with backend running on port 5000)
cd backend && node scripts/qa-test.js

# Frontend lint & build
cd frontend && npm run lint && npm run build
```

## License

MIT - see [LICENSE](./LICENSE).
