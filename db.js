import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'spentra.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS user_account (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    recovery_hash TEXT NOT NULL,
    recovery_salt TEXT NOT NULL,
    monthly_income REAL NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'INR',
    carry_forward INTEGER NOT NULL DEFAULT 0,
    theme TEXT NOT NULL DEFAULT 'dark',
    session_secret TEXT NOT NULL,
    notif_morning INTEGER NOT NULL DEFAULT 1,
    notif_expense INTEGER NOT NULL DEFAULT 1,
    notif_warning_pct INTEGER NOT NULL DEFAULT 80,
    notif_overspend INTEGER NOT NULL DEFAULT 1,
    notif_night INTEGER NOT NULL DEFAULT 1,
    notif_large_amount REAL NOT NULL DEFAULT 2500,
    notif_duplicate INTEGER NOT NULL DEFAULT 1,
    notif_unusual INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    remember_me INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES user_account(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS budget_cycles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    monthly_income REAL NOT NULL,
    daily_budget REAL NOT NULL,
    carry_forward_enabled INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    merchant TEXT NOT NULL,
    amount REAL NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('expense', 'income', 'refund', 'reimbursement', 'transfer')),
    category TEXT NOT NULL,
    payment_method TEXT NOT NULL DEFAULT 'UPI',
    account_label TEXT NOT NULL DEFAULT 'Primary Account',
    reference TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    tx_date TEXT NOT NULL,
    tx_time TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'completed',
    auto_categorized INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS category_rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    merchant_key TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS savings_goals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Emergency Fund',
    target_amount REAL NOT NULL,
    current_amount REAL NOT NULL DEFAULT 0,
    target_date TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS goal_contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    goal_id INTEGER NOT NULL,
    amount REAL NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    FOREIGN KEY (goal_id) REFERENCES savings_goals(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS calendar_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    event_type TEXT NOT NULL CHECK (event_type IN ('bill', 'rent', 'emi', 'recurring', 'goal')),
    amount REAL NOT NULL,
    due_date TEXT NOT NULL,
    recurring TEXT NOT NULL DEFAULT 'none' CHECK (recurring IN ('none', 'monthly', 'weekly')),
    category TEXT NOT NULL DEFAULT 'Bills & Utilities',
    paid INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'info',
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS daily_challenges (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    challenge_date TEXT NOT NULL UNIQUE,
    is_no_spend INTEGER NOT NULL DEFAULT 0,
    target_label TEXT NOT NULL DEFAULT ''
  );
`);

export function getPublicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    monthlyIncome: row.monthly_income,
    dailyBudget: Number((row.monthly_income / 30).toFixed(2)),
    currency: row.currency,
    carryForward: Boolean(row.carry_forward),
    theme: row.theme,
    notifications: {
      morning: Boolean(row.notif_morning),
      expense: Boolean(row.notif_expense),
      warningPct: row.notif_warning_pct,
      overspend: Boolean(row.notif_overspend),
      night: Boolean(row.notif_night),
      largeAmount: row.notif_large_amount,
      duplicate: Boolean(row.notif_duplicate),
      unusual: Boolean(row.notif_unusual),
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
