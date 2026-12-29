# SPENTRA

> **Know Your Money. Own Your Future.**

A neo-brutalist, cosmic-themed personal finance web application that turns your monthly income into a live daily spending allowance (`Monthly Income / 30`). Built with React, TypeScript, Vite, Tailwind CSS v4, Framer Motion, Recharts, Express 5, and Node's built-in `node:sqlite`.

## Key Features

- **Single-Account Vault:** First-run setup creates one personal account backed by SQLite with `scrypt` password hashing and a one-time recovery key (`SPT-...`). Additional accounts are blocked (`409 Conflict`).
- **Real Data Only:** Starts completely empty (`₹0`) with no pre-loaded sample transactions. All charts, gauges, heatmaps, forecasts, and scores update dynamically from recorded payments.
- **Daily Budget Engine:** Calculates `Monthly Income / 30`, supports optional daily carry-forward, manages 30-day cycles, and preserves previous cycle history.
- **Smart Auto-Categorization:** Rule-based categorization (`Swiggy` → Food & Dining, `Blinkit` → Groceries, unknown UPI → Uncategorized UPI Payment) that learns permanently from your inline overrides. Self-transfers are excluded from expenditure.
- **Included Pages:** Auth / Setup, Dashboard, Transactions, Expense Analytics, Daily Budget, Savings Goals (+ No-Spend streaks & badges), Financial Score (0–100, non-punitive toward essential spending), Financial Calendar, and Profile & Settings.
- **Design System:** Strict 4-color brutalist palette (`#25D162`, `#2B2B2B`, `#1D1D1D`, `#FFFFFF`), sharp `0px` corners, Lucide icons only, scroll-linked animations, cosmic starfield canvas, and an animated dark/light theme toggle.

## Requirements

- **Node.js 22.5+ (LTS recommended)** — uses built-in `node:sqlite` (`DatabaseSync`), no native compilation required.

## Getting Started

```bash
# 1. Install dependencies
npm install

# 2. Run in development mode (API on :3001, Vite HMR on :5173)
npm run dev

# Or build and run production server on http://127.0.0.1:3001
npm run build
npm start
```

> On Windows PowerShell, if script execution policy blocks `npm.ps1`, use `npm.cmd` instead (e.g., `npm.cmd install`, `npm.cmd run build`, `npm.cmd start`).

## Project Structure

```text
spentra/
├── index.html
├── package.json
├── package-lock.json
├── tsconfig.json
├── vite.config.ts
├── server/
│   ├── index.js          # Express 5 REST API & static file server
│   ├── db.js             # SQLite schema & helpers (node:sqlite)
│   ├── auth.js           # scrypt hashing, sessions, recovery keys
│   ├── categorizer.js    # Merchant auto-categorizer & learning rules
│   ├── finance.js        # Daily budget engine, cycles, score & alerts
│   └── start-dev.js      # Runs API + Vite client together in dev mode
└── src/
    ├── main.tsx
    ├── App.tsx
    ├── index.css         # Tailwind v4 + 4-color brutalist theme & animations
    ├── types.ts
    ├── api.ts
    ├── utils/
    │   └── format.ts
    ├── contexts/
    │   ├── AuthContext.tsx
    │   ├── DataContext.tsx
    │   └── ThemeContext.tsx
    ├── components/
    │   ├── CosmicBackground.tsx
    │   ├── Layout.tsx
    │   ├── Modal.tsx
    │   ├── ScrollReveal.tsx
    │   ├── ThemeToggle.tsx
    │   ├── ToastStack.tsx
    │   └── TransactionModal.tsx
    └── pages/
        ├── AnalyticsPage.tsx
        ├── AuthPage.tsx
        ├── CalendarPage.tsx
        ├── DailyBudgetPage.tsx
        ├── DashboardPage.tsx
        ├── GoalsPage.tsx
        ├── ScorePage.tsx
        ├── SettingsPage.tsx
        └── TransactionsPage.tsx
```

## Privacy Note

Your local database (`data/spentra.db`) is ignored via `.gitignore` so personal financial records are never uploaded to GitHub.
