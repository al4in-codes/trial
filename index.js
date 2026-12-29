import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import { db, getPublicUser } from './db.js';
import {
  hashSecret,
  verifySecret,
  generateRecoveryKey,
  createSession,
  deleteSession,
  deleteAllSessions,
  requireAuth,
} from './auth.js';
import {
  EXPENSE_CATEGORIES,
  categorizeTransaction,
  learnCategoryRule,
} from './categorizer.js';
import {
  todayISO,
  addDaysISO,
  ensureActiveCycle,
  computeEffectiveExpense,
  computeCycleMetrics,
  computeScoreSummary,
  createNotification,
  evaluateTransactionAlerts,
} from './finance.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json({ limit: '1mb' }));

function nowTimeHHMM() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function mapTransaction(row) {
  return {
    id: row.id,
    merchant: row.merchant,
    amount: Number(row.amount),
    type: row.type,
    category: row.category,
    paymentMethod: row.payment_method,
    accountLabel: row.account_label,
    reference: row.reference,
    notes: row.notes,
    txDate: row.tx_date,
    txTime: row.tx_time,
    status: row.status,
    autoCategorized: Boolean(row.auto_categorized),
    createdAt: row.created_at,
  };
}

function computeNoSpendStreak() {
  const today = todayISO();
  const expenseDates = new Set(
    db.prepare(`SELECT DISTINCT tx_date FROM transactions WHERE type = 'expense'`).all().map((r) => r.tx_date)
  );
  const firstTx = db.prepare(`SELECT MIN(tx_date) as minDate FROM transactions`).get();
  if (!firstTx || !firstTx.minDate) {
    return { currentStreak: 0, longestStreak: 0, noSpendDaysThisCycle: 0, badges: [] };
  }

  let currentStreak = 0;
  let cursor = today;
  // Walk backwards while cursor >= minDate
  while (cursor >= firstTx.minDate) {
    if (!expenseDates.has(cursor)) {
      currentStreak++;
      cursor = addDaysISO(cursor, -1);
    } else {
      break;
    }
  }

  // Compute longest streak across recorded span (capped to 180 days)
  let longestStreak = 0;
  let run = 0;
  let walk = firstTx.minDate;
  let safety = 0;
  while (walk <= today && safety < 180) {
    if (!expenseDates.has(walk)) {
      run++;
      if (run > longestStreak) longestStreak = run;
    } else {
      run = 0;
    }
    walk = addDaysISO(walk, 1);
    safety++;
  }

  const cycle = db.prepare(`SELECT * FROM budget_cycles WHERE status = 'active' ORDER BY id DESC LIMIT 1`).get();
  let noSpendDaysThisCycle = 0;
  if (cycle) {
    let d = cycle.start_date;
    while (d <= today && d <= cycle.end_date) {
      if (!expenseDates.has(d)) noSpendDaysThisCycle++;
      d = addDaysISO(d, 1);
    }
  }

  const totalTx = db.prepare(`SELECT COUNT(*) as c FROM transactions`).get().c;
  const totalGoalsDone = db.prepare(`SELECT COUNT(*) as c FROM savings_goals WHERE current_amount >= target_amount AND target_amount > 0`).get().c;
  const badges = [
    {
      id: 'first-entry',
      title: 'Ledger Initialized',
      description: 'Recorded your first real transaction.',
      unlocked: totalTx >= 1,
    },
    {
      id: 'no-spend-1',
      title: 'Zero Outflow Day',
      description: 'Completed a day with no recorded expenses.',
      unlocked: longestStreak >= 1,
    },
    {
      id: 'no-spend-3',
      title: 'Three-Day Orbit',
      description: 'Held a 3-day no-spend streak.',
      unlocked: longestStreak >= 3,
    },
    {
      id: 'no-spend-7',
      title: 'Full Week Discipline',
      description: 'Held a 7-day no-spend streak.',
      unlocked: longestStreak >= 7,
    },
    {
      id: 'goal-hit',
      title: 'Target Reached',
      description: 'Fully funded at least one savings goal.',
      unlocked: totalGoalsDone >= 1,
    },
  ];

  return { currentStreak, longestStreak, noSpendDaysThisCycle, badges };
}

// ─── AUTH (SINGLE ACCOUNT ONLY) ──────────────────────────────────────────────

app.get('/api/auth/status', (_req, res) => {
  const user = db.prepare('SELECT id, full_name, email, theme FROM user_account WHERE id = 1').get();
  res.json({
    configured: Boolean(user),
    hintEmail: user ? user.email : null,
    theme: user ? user.theme : 'dark',
  });
});

app.post('/api/auth/setup', (req, res) => {
  const existing = db.prepare('SELECT id FROM user_account WHERE id = 1').get();
  if (existing) {
    return res.status(409).json({
      error: 'Single account is already configured. Please sign in instead.',
    });
  }

  const fullName = String(req.body.fullName || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const monthlyIncome = Number(req.body.monthlyIncome);
  const currency = String(req.body.currency || 'INR').trim().toUpperCase().slice(0, 6) || 'INR';

  if (fullName.length < 2) return res.status(400).json({ error: 'Enter your full name.' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  if (!Number.isFinite(monthlyIncome) || monthlyIncome <= 0) {
    return res.status(400).json({ error: 'Enter a valid monthly income greater than 0.' });
  }

  const now = new Date().toISOString();
  const pw = hashSecret(password);
  const recoveryKey = generateRecoveryKey();
  const rec = hashSecret(recoveryKey);
  const sessionSecret = crypto.randomBytes(32).toString('hex');

  db.prepare(`
    INSERT INTO user_account (
      id, full_name, email, password_hash, password_salt, recovery_hash, recovery_salt,
      monthly_income, currency, carry_forward, theme, session_secret, created_at, updated_at
    ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'dark', ?, ?, ?)
  `).run(fullName, email, pw.hash, pw.salt, rec.hash, rec.salt, monthlyIncome, currency, sessionSecret, now, now);

  const user = db.prepare('SELECT * FROM user_account WHERE id = 1').get();
  ensureActiveCycle(user);
  const fmtDaily = `${currency === 'INR' ? '₹' : currency + ' '}${Math.round(monthlyIncome / 30).toLocaleString('en-IN')}`;
  createNotification(
    'Daily Budget Initialized',
    `Good Morning! Your daily income budget is ${fmtDaily}. Every recorded payment updates this balance live.`,
    'morning'
  );

  const session = createSession(1, true);
  res.status(201).json({
    token: session.token,
    expiresAt: session.expiresAt,
    user: getPublicUser(user),
    recoveryKey,
  });
});

app.post('/api/auth/login', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const rememberMe = Boolean(req.body.rememberMe);

  const user = db.prepare('SELECT * FROM user_account WHERE id = 1').get();
  if (!user) {
    return res.status(404).json({ error: 'No account configured yet. Complete initial setup first.' });
  }
  if (user.email !== email || !verifySecret(password, user.password_hash, user.password_salt)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  const session = createSession(user.id, rememberMe);
  res.json({
    token: session.token,
    expiresAt: session.expiresAt,
    user: getPublicUser(user),
  });
});

app.post('/api/auth/recover', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const recoveryKey = String(req.body.recoveryKey || '').trim().toUpperCase();
  const newPassword = String(req.body.newPassword || '');

  const user = db.prepare('SELECT * FROM user_account WHERE id = 1').get();
  if (!user) return res.status(404).json({ error: 'No account configured.' });
  if (user.email !== email || !verifySecret(recoveryKey, user.recovery_hash, user.recovery_salt)) {
    return res.status(401).json({ error: 'Email or recovery key does not match.' });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters.' });
  }

  const pw = hashSecret(newPassword);
  const newRecoveryKey = generateRecoveryKey();
  const rec = hashSecret(newRecoveryKey);
  db.prepare(`
    UPDATE user_account
    SET password_hash = ?, password_salt = ?, recovery_hash = ?, recovery_salt = ?, updated_at = ?
    WHERE id = 1
  `).run(pw.hash, pw.salt, rec.hash, rec.salt, new Date().toISOString());

  deleteAllSessions();
  res.json({ ok: true, recoveryKey: newRecoveryKey });
});

app.post('/api/auth/logout', (req, res) => {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) deleteSession(auth.slice(7).trim());
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: getPublicUser(req.user) });
});

// ─── CATEGORIES PREVIEW ──────────────────────────────────────────────────────

app.get('/api/categories', requireAuth, (_req, res) => {
  res.json({
    categories: EXPENSE_CATEGORIES,
    rules: db.prepare('SELECT merchant_key as merchantKey, category, updated_at as updatedAt FROM category_rules ORDER BY updated_at DESC').all(),
  });
});

app.post('/api/categories/predict', requireAuth, (req, res) => {
  const { merchant, type = 'expense', paymentMethod = 'UPI' } = req.body;
  res.json({ category: categorizeTransaction(merchant, type, paymentMethod) });
});

// ─── DASHBOARD ───────────────────────────────────────────────────────────────

app.get('/api/dashboard', requireAuth, (req, res) => {
  const metrics = computeCycleMetrics(req.user);
  const score = computeScoreSummary(req.user);

  const recentTx = db
    .prepare('SELECT * FROM transactions ORDER BY tx_date DESC, tx_time DESC, id DESC LIMIT 8')
    .all()
    .map(mapTransaction);

  const cycleTx = db
    .prepare('SELECT * FROM transactions WHERE tx_date >= ? AND tx_date <= ? ORDER BY tx_date ASC')
    .all(metrics.cycle.startDate, metrics.cycle.endDate);

  // Category breakdown from real expenses only
  const catMap = new Map();
  for (const tx of cycleTx) {
    if (tx.type !== 'expense') continue;
    catMap.set(tx.category, Number(((catMap.get(tx.category) || 0) + Number(tx.amount)).toFixed(2)));
  }
  const categoryBreakdown = Array.from(catMap.entries())
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);

  // Daily trend over elapsed days (or last 14 days of cycle)
  const dailyTrend = [];
  for (let i = 0; i < metrics.cycle.dayIndex; i++) {
    const d = addDaysISO(metrics.cycle.startDate, i);
    const dayTx = cycleTx.filter((t) => t.tx_date === d);
    const spent = computeEffectiveExpense(dayTx);
    const income = dayTx.filter((t) => t.type === 'income').reduce((a, t) => a + Number(t.amount), 0);
    dailyTrend.push({
      date: d,
      label: d.slice(5),
      spent,
      income: Number(income.toFixed(2)),
      budget: metrics.cycle.dailyBudget,
    });
  }

  const unreadNotifications = db.prepare('SELECT COUNT(*) as c FROM notifications WHERE is_read = 0').get().c;
  const totalTransactions = db.prepare('SELECT COUNT(*) as c FROM transactions').get().c;

  res.json({
    metrics,
    score: {
      hasData: score.hasData,
      daily: score.daily,
      weekly: score.weekly,
      monthly: score.monthly,
    },
    categoryBreakdown,
    dailyTrend,
    recentTransactions: recentTx,
    unreadNotifications,
    totalTransactions,
    streak: computeNoSpendStreak(),
  });
});

// ─── TRANSACTIONS ────────────────────────────────────────────────────────────

app.get('/api/transactions', requireAuth, (req, res) => {
  const { search = '', type = 'all', category = 'all', from = '', to = '' } = req.query;
  const clauses = [];
  const params = [];

  if (search) {
    clauses.push('(LOWER(merchant) LIKE ? OR LOWER(notes) LIKE ? OR LOWER(reference) LIKE ?)');
    const q = `%${String(search).toLowerCase()}%`;
    params.push(q, q, q);
  }
  if (type !== 'all') {
    clauses.push('type = ?');
    params.push(String(type));
  }
  if (category !== 'all') {
    clauses.push('category = ?');
    params.push(String(category));
  }
  if (from) {
    clauses.push('tx_date >= ?');
    params.push(String(from));
  }
  if (to) {
    clauses.push('tx_date <= ?');
    params.push(String(to));
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db.prepare(`SELECT * FROM transactions ${where} ORDER BY tx_date DESC, tx_time DESC, id DESC`).all(...params);
  res.json({ transactions: rows.map(mapTransaction) });
});

app.post('/api/transactions', requireAuth, (req, res) => {
  const merchant = String(req.body.merchant || '').trim();
  const amount = Number(req.body.amount);
  const type = String(req.body.type || 'expense');
  const paymentMethod = String(req.body.paymentMethod || 'UPI').trim();
  const accountLabel = String(req.body.accountLabel || 'Primary Account').trim();
  const reference = String(req.body.reference || '').trim() || `TXN-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const notes = String(req.body.notes || '').trim();
  const txDate = String(req.body.txDate || todayISO()).trim();
  const txTime = String(req.body.txTime || nowTimeHHMM()).trim();
  const status = String(req.body.status || 'completed').trim();
  const requestedCategory = String(req.body.category || '').trim();

  if (!merchant) return res.status(400).json({ error: 'Merchant or recipient name is required.' });
  if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ error: 'Enter a valid amount greater than 0.' });
  if (!['expense', 'income', 'refund', 'reimbursement', 'transfer'].includes(type)) {
    return res.status(400).json({ error: 'Invalid transaction type.' });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(txDate)) return res.status(400).json({ error: 'Date must be YYYY-MM-DD.' });

  const previousTxList = db.prepare('SELECT * FROM transactions ORDER BY id DESC LIMIT 200').all();

  let category;
  let autoCategorized = 1;
  if (requestedCategory && requestedCategory !== 'auto') {
    category = requestedCategory;
    autoCategorized = 0;
    if (type === 'expense') learnCategoryRule(merchant, category);
  } else {
    category = categorizeTransaction(merchant, type, paymentMethod);
  }

  const now = new Date().toISOString();
  const info = db.prepare(`
    INSERT INTO transactions (
      merchant, amount, type, category, payment_method, account_label,
      reference, notes, tx_date, tx_time, status, auto_categorized, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(merchant, Number(amount.toFixed(2)), type, category, paymentMethod, accountLabel, reference, notes, txDate, txTime, status, autoCategorized, now);

  const created = db.prepare('SELECT * FROM transactions WHERE id = ?').get(info.lastInsertRowid);
  const alerts = evaluateTransactionAlerts(req.user, created, previousTxList);

  res.status(201).json({
    transaction: mapTransaction(created),
    alerts,
  });
});

app.patch('/api/transactions/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM transactions WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Transaction not found.' });

  const merchant = req.body.merchant !== undefined ? String(req.body.merchant).trim() : existing.merchant;
  const amount = req.body.amount !== undefined ? Number(req.body.amount) : existing.amount;
  const type = req.body.type !== undefined ? String(req.body.type) : existing.type;
  const paymentMethod = req.body.paymentMethod !== undefined ? String(req.body.paymentMethod).trim() : existing.payment_method;
  const accountLabel = req.body.accountLabel !== undefined ? String(req.body.accountLabel).trim() : existing.account_label;
  const notes = req.body.notes !== undefined ? String(req.body.notes).trim() : existing.notes;
  const txDate = req.body.txDate !== undefined ? String(req.body.txDate).trim() : existing.tx_date;
  const txTime = req.body.txTime !== undefined ? String(req.body.txTime).trim() : existing.tx_time;
  const status = req.body.status !== undefined ? String(req.body.status).trim() : existing.status;

  if (!merchant || !Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: 'Valid merchant and amount are required.' });
  }

  let category = existing.category;
  let autoCategorized = existing.auto_categorized;
  if (req.body.category !== undefined) {
    category = String(req.body.category).trim();
    autoCategorized = 0;
    if (type === 'expense' && req.body.learnRule !== false) {
      learnCategoryRule(merchant, category);
    }
  } else if (type !== existing.type) {
    category = categorizeTransaction(merchant, type, paymentMethod);
    autoCategorized = 1;
  }

  db.prepare(`
    UPDATE transactions
    SET merchant = ?, amount = ?, type = ?, category = ?, payment_method = ?,
        account_label = ?, notes = ?, tx_date = ?, tx_time = ?, status = ?, auto_categorized = ?
    WHERE id = ?
  `).run(merchant, Number(amount.toFixed(2)), type, category, paymentMethod, accountLabel, notes, txDate, txTime, status, autoCategorized, id);

  const updated = db.prepare('SELECT * FROM transactions WHERE id = ?').get(id);
  res.json({ transaction: mapTransaction(updated), learnedRule: Boolean(req.body.category !== undefined && type === 'expense') });
});

app.delete('/api/transactions/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare('DELETE FROM transactions WHERE id = ?').run(id);
  if (info.changes === 0) return res.status(404).json({ error: 'Transaction not found.' });
  res.json({ ok: true });
});

// ─── ANALYTICS ───────────────────────────────────────────────────────────────

app.get('/api/analytics', requireAuth, (req, res) => {
  const metrics = computeCycleMetrics(req.user);
  const allTx = db.prepare('SELECT * FROM transactions ORDER BY tx_date ASC').all();
  const cycleTx = allTx.filter((t) => t.tx_date >= metrics.cycle.startDate && t.tx_date <= metrics.cycle.endDate);

  // Category breakdown
  const catMap = new Map();
  for (const tx of cycleTx) {
    if (tx.type !== 'expense') continue;
    catMap.set(tx.category, Number(((catMap.get(tx.category) || 0) + Number(tx.amount)).toFixed(2)));
  }
  const categories = Array.from(catMap.entries())
    .map(([category, amount]) => ({
      category,
      amount,
      pct: metrics.totalSpent > 0 ? Number(((amount / metrics.totalSpent) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  // Daily series (current cycle)
  const daily = [];
  for (let i = 0; i < metrics.cycle.dayIndex; i++) {
    const d = addDaysISO(metrics.cycle.startDate, i);
    const dayRows = cycleTx.filter((t) => t.tx_date === d);
    const spent = computeEffectiveExpense(dayRows);
    const income = dayRows.filter((t) => t.type === 'income').reduce((a, t) => a + Number(t.amount), 0);
    daily.push({ date: d, label: d.slice(5), spent, income: Number(income.toFixed(2)), budget: metrics.cycle.dailyBudget });
  }

  // Weekly buckets (4-5 weeks of cycle)
  const weekly = [];
  for (let w = 0; w < 5; w++) {
    const wStart = addDaysISO(metrics.cycle.startDate, w * 7);
    const wEnd = addDaysISO(metrics.cycle.startDate, Math.min(29, w * 7 + 6));
    if (wStart > metrics.cycle.endDate) break;
    const rows = cycleTx.filter((t) => t.tx_date >= wStart && t.tx_date <= wEnd);
    const spent = computeEffectiveExpense(rows);
    const income = rows.filter((t) => t.type === 'income').reduce((a, t) => a + Number(t.amount), 0);
    weekly.push({ label: `W${w + 1}`, range: `${wStart.slice(5)} to ${wEnd.slice(5)}`, spent, income: Number(income.toFixed(2)) });
  }

  // Monthly across all recorded transactions
  const monthMap = new Map();
  for (const tx of allTx) {
    const m = tx.tx_date.slice(0, 7);
    if (!monthMap.has(m)) monthMap.set(m, { month: m, rows: [] });
    monthMap.get(m).rows.push(tx);
  }
  const monthly = Array.from(monthMap.values()).map(({ month, rows }) => ({
    label: month,
    spent: computeEffectiveExpense(rows),
    income: Number(rows.filter((t) => t.type === 'income').reduce((a, t) => a + Number(t.amount), 0).toFixed(2)),
  }));

  // Heatmap (last 84 days up to today)
  const today = todayISO();
  const heatmapMap = new Map();
  for (const tx of allTx) {
    if (tx.type === 'expense') {
      heatmapMap.set(tx.tx_date, (heatmapMap.get(tx.tx_date) || 0) + Number(tx.amount));
    }
  }
  const heatmap = [];
  for (let i = 83; i >= 0; i--) {
    const d = addDaysISO(today, -i);
    heatmap.push({ date: d, amount: Number((heatmapMap.get(d) || 0).toFixed(2)) });
  }

  // Spending predictions (strictly labeled as estimates, only when >=1 expense exists)
  const hasExpenses = metrics.totalSpent > 0;
  const elapsedDays = Math.max(1, metrics.cycle.dayIndex);
  const upcomingEvents = db.prepare(`SELECT SUM(amount) as total FROM calendar_events WHERE paid = 0 AND due_date >= ? AND due_date <= ?`).get(today, metrics.cycle.endDate);
  const upcomingCommitments = Number(upcomingEvents?.total || 0);
  const avgDailySpend = hasExpenses ? metrics.totalSpent / elapsedDays : 0;
  const projectedMonthlyExpense = hasExpenses ? Number((avgDailySpend * 30 + upcomingCommitments).toFixed(2)) : 0;
  const projectedSavings = hasExpenses ? Number((metrics.cycle.monthlyIncome - projectedMonthlyExpense).toFixed(2)) : 0;
  const potentialOverrun = hasExpenses && projectedMonthlyExpense > metrics.cycle.monthlyIncome
    ? Number((projectedMonthlyExpense - metrics.cycle.monthlyIncome).toFixed(2))
    : 0;

  res.json({
    hasData: allTx.length > 0,
    metrics,
    categories,
    daily,
    weekly,
    monthly,
    heatmap,
    predictions: hasExpenses
      ? {
          isEstimate: true,
          avgDailySpend: Number(avgDailySpend.toFixed(2)),
          upcomingCommitments: Number(upcomingCommitments.toFixed(2)),
          projectedMonthlyExpense,
          projectedSavings,
          potentialOverrun,
        }
      : null,
  });
});

// ─── DAILY BUDGET & CYCLES ───────────────────────────────────────────────────

app.get('/api/budget', requireAuth, (req, res) => {
  const metrics = computeCycleMetrics(req.user);
  const score = computeScoreSummary(req.user);
  const cycles = db.prepare('SELECT * FROM budget_cycles ORDER BY id DESC').all().map((c) => {
    const tx = db.prepare('SELECT * FROM transactions WHERE tx_date >= ? AND tx_date <= ?').all(c.start_date, c.end_date);
    const spent = computeEffectiveExpense(tx);
    return {
      id: c.id,
      startDate: c.start_date,
      endDate: c.end_date,
      monthlyIncome: Number(c.monthly_income),
      dailyBudget: Number(c.daily_budget),
      carryForwardEnabled: Boolean(c.carry_forward_enabled),
      status: c.status,
      totalSpent: spent,
      remaining: Number((Number(c.monthly_income) - spent).toFixed(2)),
      txCount: tx.length,
    };
  });

  const todayTx = db
    .prepare('SELECT * FROM transactions WHERE tx_date = ? ORDER BY tx_time DESC, id DESC')
    .all(metrics.today)
    .map(mapTransaction);

  res.json({
    metrics,
    todayScore: score.daily,
    todayTransactions: todayTx,
    history: cycles,
  });
});

app.patch('/api/budget/config', requireAuth, (req, res) => {
  const cycle = ensureActiveCycle(req.user);
  const updates = {};
  if (req.body.monthlyIncome !== undefined) {
    const inc = Number(req.body.monthlyIncome);
    if (!Number.isFinite(inc) || inc <= 0) return res.status(400).json({ error: 'Monthly income must be > 0.' });
    updates.monthlyIncome = inc;
    const daily = Number((inc / 30).toFixed(2));
    db.prepare('UPDATE user_account SET monthly_income = ?, updated_at = ? WHERE id = 1').run(inc, new Date().toISOString());
    db.prepare('UPDATE budget_cycles SET monthly_income = ?, daily_budget = ? WHERE id = ?').run(inc, daily, cycle.id);
  }
  if (req.body.carryForward !== undefined) {
    const cf = req.body.carryForward ? 1 : 0;
    db.prepare('UPDATE user_account SET carry_forward = ?, updated_at = ? WHERE id = 1').run(cf, new Date().toISOString());
    db.prepare('UPDATE budget_cycles SET carry_forward_enabled = ? WHERE id = ?').run(cf, cycle.id);
  }
  const freshUser = db.prepare('SELECT * FROM user_account WHERE id = 1').get();
  res.json({ user: getPublicUser(freshUser), metrics: computeCycleMetrics(freshUser) });
});

app.post('/api/budget/new-cycle', requireAuth, (req, res) => {
  const active = ensureActiveCycle(req.user);
  db.prepare(`UPDATE budget_cycles SET status = 'completed' WHERE id = ?`).run(active.id);
  const start = todayISO();
  const end = addDaysISO(start, 29);
  const daily = Number((req.user.monthly_income / 30).toFixed(2));
  db.prepare(`
    INSERT INTO budget_cycles (start_date, end_date, monthly_income, daily_budget, carry_forward_enabled, status, created_at)
    VALUES (?, ?, ?, ?, ?, 'active', ?)
  `).run(start, end, req.user.monthly_income, daily, req.user.carry_forward ? 1 : 0, new Date().toISOString());
  createNotification('New 30-Day Cycle Started', `Fresh cycle started (${start} to ${end}). Historical transactions remain preserved.`, 'info');
  res.json({ metrics: computeCycleMetrics(req.user) });
});

// ─── FINANCIAL SCORE ─────────────────────────────────────────────────────────

app.get('/api/score', requireAuth, (req, res) => {
  res.json(computeScoreSummary(req.user));
});

// ─── SAVINGS GOALS & NO-SPEND CHALLENGE ──────────────────────────────────────

app.get('/api/goals', requireAuth, (_req, res) => {
  const goals = db.prepare('SELECT * FROM savings_goals ORDER BY id DESC').all().map((g) => ({
    id: g.id,
    name: g.name,
    category: g.category,
    targetAmount: Number(g.target_amount),
    currentAmount: Number(g.current_amount),
    targetDate: g.target_date,
    createdAt: g.created_at,
    contributions: db
      .prepare('SELECT id, amount, note, created_at as createdAt FROM goal_contributions WHERE goal_id = ? ORDER BY id DESC LIMIT 10')
      .all(g.id),
  }));
  res.json({ goals, streak: computeNoSpendStreak() });
});

app.post('/api/goals', requireAuth, (req, res) => {
  const name = String(req.body.name || '').trim();
  const category = String(req.body.category || 'Emergency Fund').trim();
  const targetAmount = Number(req.body.targetAmount);
  const targetDate = String(req.body.targetDate || '').trim();
  if (!name || !Number.isFinite(targetAmount) || targetAmount <= 0) {
    return res.status(400).json({ error: 'Goal name and valid target amount required.' });
  }
  const info = db.prepare(`
    INSERT INTO savings_goals (name, category, target_amount, current_amount, target_date, created_at)
    VALUES (?, ?, ?, 0, ?, ?)
  `).run(name, category, Number(targetAmount.toFixed(2)), targetDate, new Date().toISOString());
  const row = db.prepare('SELECT * FROM savings_goals WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({
    goal: {
      id: row.id,
      name: row.name,
      category: row.category,
      targetAmount: Number(row.target_amount),
      currentAmount: Number(row.current_amount),
      targetDate: row.target_date,
      createdAt: row.created_at,
      contributions: [],
    },
  });
});

app.post('/api/goals/:id/contribute', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const amount = Number(req.body.amount);
  const note = String(req.body.note || '').trim();
  const goal = db.prepare('SELECT * FROM savings_goals WHERE id = ?').get(id);
  if (!goal) return res.status(404).json({ error: 'Goal not found.' });
  if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ error: 'Contribution must be > 0.' });

  const now = new Date().toISOString();
  db.prepare('INSERT INTO goal_contributions (goal_id, amount, note, created_at) VALUES (?, ?, ?, ?)').run(id, Number(amount.toFixed(2)), note, now);
  db.prepare('UPDATE savings_goals SET current_amount = current_amount + ? WHERE id = ?').run(Number(amount.toFixed(2)), id);
  const updated = db.prepare('SELECT * FROM savings_goals WHERE id = ?').get(id);
  res.json({
    goal: {
      id: updated.id,
      name: updated.name,
      category: updated.category,
      targetAmount: Number(updated.target_amount),
      currentAmount: Number(updated.current_amount),
      targetDate: updated.target_date,
      createdAt: updated.created_at,
    },
  });
});

app.delete('/api/goals/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM savings_goals WHERE id = ?').run(id);
  res.json({ ok: true });
});

// ─── CALENDAR ────────────────────────────────────────────────────────────────

app.get('/api/calendar', requireAuth, (req, res) => {
  const month = String(req.query.month || todayISO().slice(0, 7));
  const events = db.prepare('SELECT * FROM calendar_events ORDER BY due_date ASC, id ASC').all().map((e) => ({
    id: e.id,
    title: e.title,
    eventType: e.event_type,
    amount: Number(e.amount),
    dueDate: e.due_date,
    recurring: e.recurring,
    category: e.category,
    paid: Boolean(e.paid),
    notes: e.notes,
  }));

  const txRows = db.prepare('SELECT tx_date, type, amount FROM transactions WHERE tx_date LIKE ?').all(`${month}%`);
  const dailySpend = {};
  for (const r of txRows) {
    if (r.type === 'expense') dailySpend[r.tx_date] = Number(((dailySpend[r.tx_date] || 0) + Number(r.amount)).toFixed(2));
  }

  res.json({ month, events, dailySpend });
});

app.post('/api/calendar', requireAuth, (req, res) => {
  const title = String(req.body.title || '').trim();
  const eventType = String(req.body.eventType || 'bill');
  const amount = Number(req.body.amount);
  const dueDate = String(req.body.dueDate || todayISO()).trim();
  const recurring = String(req.body.recurring || 'none');
  const category = String(req.body.category || 'Bills & Utilities').trim();
  const notes = String(req.body.notes || '').trim();

  if (!title || !Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: 'Title and valid amount are required.' });
  }
  const info = db.prepare(`
    INSERT INTO calendar_events (title, event_type, amount, due_date, recurring, category, paid, notes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)
  `).run(title, eventType, Number(amount.toFixed(2)), dueDate, recurring, category, notes, new Date().toISOString());

  const row = db.prepare('SELECT * FROM calendar_events WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({
    event: {
      id: row.id,
      title: row.title,
      eventType: row.event_type,
      amount: Number(row.amount),
      dueDate: row.due_date,
      recurring: row.recurring,
      category: row.category,
      paid: Boolean(row.paid),
      notes: row.notes,
    },
  });
});

app.patch('/api/calendar/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM calendar_events WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Event not found.' });
  const paid = req.body.paid !== undefined ? (req.body.paid ? 1 : 0) : existing.paid;
  db.prepare('UPDATE calendar_events SET paid = ? WHERE id = ?').run(paid, id);
  res.json({ ok: true, paid: Boolean(paid) });
});

app.delete('/api/calendar/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM calendar_events WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ─── NOTIFICATIONS ───────────────────────────────────────────────────────────

app.get('/api/notifications', requireAuth, (_req, res) => {
  const rows = db.prepare('SELECT * FROM notifications ORDER BY id DESC LIMIT 40').all().map((n) => ({
    id: n.id,
    title: n.title,
    message: n.message,
    kind: n.kind,
    isRead: Boolean(n.is_read),
    createdAt: n.created_at,
  }));
  res.json({ notifications: rows });
});

app.post('/api/notifications/read-all', requireAuth, (_req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1').run();
  res.json({ ok: true });
});

app.delete('/api/notifications', requireAuth, (_req, res) => {
  db.prepare('DELETE FROM notifications').run();
  res.json({ ok: true });
});

// ─── SETTINGS & PROFILE ──────────────────────────────────────────────────────

app.patch('/api/settings', requireAuth, (req, res) => {
  const u = req.user;
  const fullName = req.body.fullName !== undefined ? String(req.body.fullName).trim() : u.full_name;
  const monthlyIncome = req.body.monthlyIncome !== undefined ? Number(req.body.monthlyIncome) : u.monthly_income;
  const currency = req.body.currency !== undefined ? String(req.body.currency).trim().toUpperCase().slice(0, 6) : u.currency;
  const carryForward = req.body.carryForward !== undefined ? (req.body.carryForward ? 1 : 0) : u.carry_forward;
  const theme = req.body.theme !== undefined ? (req.body.theme === 'light' ? 'light' : 'dark') : u.theme;

  const n = req.body.notifications || {};
  const notifMorning = n.morning !== undefined ? (n.morning ? 1 : 0) : u.notif_morning;
  const notifExpense = n.expense !== undefined ? (n.expense ? 1 : 0) : u.notif_expense;
  const notifWarningPct = n.warningPct !== undefined ? Math.min(99, Math.max(20, Number(n.warningPct))) : u.notif_warning_pct;
  const notifOverspend = n.overspend !== undefined ? (n.overspend ? 1 : 0) : u.notif_overspend;
  const notifNight = n.night !== undefined ? (n.night ? 1 : 0) : u.notif_night;
  const notifLargeAmount = n.largeAmount !== undefined ? Math.max(0, Number(n.largeAmount)) : u.notif_large_amount;
  const notifDuplicate = n.duplicate !== undefined ? (n.duplicate ? 1 : 0) : u.notif_duplicate;
  const notifUnusual = n.unusual !== undefined ? (n.unusual ? 1 : 0) : u.notif_unusual;

  if (!fullName || !Number.isFinite(monthlyIncome) || monthlyIncome <= 0) {
    return res.status(400).json({ error: 'Valid name and monthly income required.' });
  }

  db.prepare(`
    UPDATE user_account SET
      full_name = ?, monthly_income = ?, currency = ?, carry_forward = ?, theme = ?,
      notif_morning = ?, notif_expense = ?, notif_warning_pct = ?, notif_overspend = ?,
      notif_night = ?, notif_large_amount = ?, notif_duplicate = ?, notif_unusual = ?, updated_at = ?
    WHERE id = 1
  `).run(
    fullName, monthlyIncome, currency, carryForward, theme,
    notifMorning, notifExpense, notifWarningPct, notifOverspend,
    notifNight, notifLargeAmount, notifDuplicate, notifUnusual, new Date().toISOString()
  );

  // Sync active cycle
  const cycle = ensureActiveCycle(db.prepare('SELECT * FROM user_account WHERE id = 1').get());
  db.prepare('UPDATE budget_cycles SET monthly_income = ?, daily_budget = ?, carry_forward_enabled = ? WHERE id = ?')
    .run(monthlyIncome, Number((monthlyIncome / 30).toFixed(2)), carryForward, cycle.id);

  const fresh = db.prepare('SELECT * FROM user_account WHERE id = 1').get();
  res.json({ user: getPublicUser(fresh) });
});

app.post('/api/settings/password', requireAuth, (req, res) => {
  const currentPassword = String(req.body.currentPassword || '');
  const newPassword = String(req.body.newPassword || '');
  if (!verifySecret(currentPassword, req.user.password_hash, req.user.password_salt)) {
    return res.status(401).json({ error: 'Current password is incorrect.' });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters.' });
  }
  const pw = hashSecret(newPassword);
  db.prepare('UPDATE user_account SET password_hash = ?, password_salt = ?, updated_at = ? WHERE id = 1')
    .run(pw.hash, pw.salt, new Date().toISOString());
  res.json({ ok: true });
});

app.post('/api/settings/recovery-key', requireAuth, (_req, res) => {
  const recoveryKey = generateRecoveryKey();
  const rec = hashSecret(recoveryKey);
  db.prepare('UPDATE user_account SET recovery_hash = ?, recovery_salt = ?, updated_at = ? WHERE id = 1')
    .run(rec.hash, rec.salt, new Date().toISOString());
  res.json({ recoveryKey });
});

app.post('/api/settings/reset-data', requireAuth, (_req, res) => {
  db.exec(`
    DELETE FROM transactions;
    DELETE FROM goal_contributions;
    DELETE FROM savings_goals;
    DELETE FROM calendar_events;
    DELETE FROM notifications;
    DELETE FROM category_rules;
    DELETE FROM daily_challenges;
    DELETE FROM budget_cycles;
  `);
  ensureActiveCycle(req.user);
  res.json({ ok: true });
});

app.delete('/api/settings/account', requireAuth, (_req, res) => {
  db.exec(`
    DELETE FROM sessions;
    DELETE FROM transactions;
    DELETE FROM goal_contributions;
    DELETE FROM savings_goals;
    DELETE FROM calendar_events;
    DELETE FROM notifications;
    DELETE FROM category_rules;
    DELETE FROM daily_challenges;
    DELETE FROM budget_cycles;
    DELETE FROM user_account;
  `);
  res.json({ ok: true });
});

// ─── STATIC PROD BUILD ───────────────────────────────────────────────────────

const distDir = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (req, res) => {
    if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Not found' });
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const PORT = Number(process.env.PORT || 3001);
app.listen(PORT, '127.0.0.1', () => {
  console.log(`SPENTRA API listening on http://127.0.0.1:${PORT}`);
});
