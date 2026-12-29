import { db } from './db.js';
import { ESSENTIAL_CATEGORIES } from './categorizer.js';

export function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function diffDays(startStr, endStr) {
  const [y1, m1, d1] = startStr.split('-').map(Number);
  const [y2, m2, d2] = endStr.split('-').map(Number);
  const a = new Date(y1, m1 - 1, d1).getTime();
  const b = new Date(y2, m2 - 1, d2).getTime();
  return Math.floor((b - a) / 86400000);
}

export function ensureActiveCycle(user) {
  const today = todayISO();
  let active = db.prepare(`SELECT * FROM budget_cycles WHERE status = 'active' ORDER BY id DESC LIMIT 1`).get();

  if (active && today > active.end_date) {
    db.prepare(`UPDATE budget_cycles SET status = 'completed' WHERE id = ?`).run(active.id);
    // Start a fresh 30-day cycle immediately after previous end date (or today if stale)
    const nextStart = addDaysISO(active.end_date, 1);
    const start = nextStart > today ? today : (diffDays(nextStart, today) >= 30 ? today : nextStart);
    const end = addDaysISO(start, 29);
    const daily = Number((user.monthly_income / 30).toFixed(2));
    db.prepare(`
      INSERT INTO budget_cycles (start_date, end_date, monthly_income, daily_budget, carry_forward_enabled, status, created_at)
      VALUES (?, ?, ?, ?, ?, 'active', ?)
    `).run(start, end, user.monthly_income, daily, user.carry_forward ? 1 : 0, new Date().toISOString());
    active = db.prepare(`SELECT * FROM budget_cycles WHERE status = 'active' ORDER BY id DESC LIMIT 1`).get();
  }

  if (!active) {
    const start = today;
    const end = addDaysISO(start, 29);
    const daily = Number((user.monthly_income / 30).toFixed(2));
    db.prepare(`
      INSERT INTO budget_cycles (start_date, end_date, monthly_income, daily_budget, carry_forward_enabled, status, created_at)
      VALUES (?, ?, ?, ?, ?, 'active', ?)
    `).run(start, end, user.monthly_income, daily, user.carry_forward ? 1 : 0, new Date().toISOString());
    active = db.prepare(`SELECT * FROM budget_cycles WHERE status = 'active' ORDER BY id DESC LIMIT 1`).get();
  }

  return active;
}

export function computeEffectiveExpense(transactions) {
  // Expenses minus refunds and reimbursements. Self transfers and income excluded.
  let total = 0;
  for (const tx of transactions) {
    if (tx.type === 'expense') total += Number(tx.amount);
    else if (tx.type === 'refund' || tx.type === 'reimbursement') total -= Number(tx.amount);
  }
  return Math.max(0, Number(total.toFixed(2)));
}

export function computeCycleMetrics(user) {
  const cycle = ensureActiveCycle(user);
  const today = todayISO();

  const cycleTx = db.prepare(`
    SELECT * FROM transactions
    WHERE tx_date >= ? AND tx_date <= ?
    ORDER BY tx_date DESC, tx_time DESC, id DESC
  `).all(cycle.start_date, cycle.end_date);

  const todayTx = cycleTx.filter((t) => t.tx_date === today);
  const extraIncome = cycleTx
    .filter((t) => t.type === 'income')
    .reduce((acc, t) => acc + Number(t.amount), 0);

  const totalSpent = computeEffectiveExpense(cycleTx);
  const todaySpent = computeEffectiveExpense(todayTx);

  const monthlyIncome = Number(cycle.monthly_income);
  const effectiveMonthlyPool = Number((monthlyIncome + extraIncome).toFixed(2));
  const baseDailyBudget = Number((monthlyIncome / 30).toFixed(2));
  const dayIndex = Math.min(30, Math.max(1, diffDays(cycle.start_date, today) + 1));

  // Optional carry-forward: previous days unused allowance rolls into today
  let carryForwardDelta = 0;
  if (cycle.carry_forward_enabled && dayIndex > 1) {
    const priorTx = cycleTx.filter((t) => t.tx_date < today);
    const priorSpent = computeEffectiveExpense(priorTx);
    const priorExpectedBudget = baseDailyBudget * (dayIndex - 1);
    carryForwardDelta = Number((priorExpectedBudget - priorSpent).toFixed(2));
  }

  const todayAllowance = Number(Math.max(0, baseDailyBudget + carryForwardDelta).toFixed(2));
  const todayRemaining = Number((todayAllowance - todaySpent).toFixed(2));
  const monthlyRemaining = Number((monthlyIncome - totalSpent).toFixed(2));
  const savingsPct = monthlyIncome > 0
    ? Number((((monthlyIncome - totalSpent) / monthlyIncome) * 100).toFixed(1))
    : 0;

  return {
    cycle: {
      id: cycle.id,
      startDate: cycle.start_date,
      endDate: cycle.end_date,
      monthlyIncome,
      extraIncome: Number(extraIncome.toFixed(2)),
      effectiveMonthlyPool,
      dailyBudget: baseDailyBudget,
      carryForwardEnabled: Boolean(cycle.carry_forward_enabled),
      status: cycle.status,
      dayIndex,
      daysRemaining: Math.max(0, 30 - dayIndex),
    },
    today,
    totalSpent,
    todaySpent,
    todayAllowance,
    carryForwardDelta,
    todayRemaining,
    monthlyRemaining,
    savingsPct,
    todayTxCount: todayTx.length,
    cycleTxCount: cycleTx.length,
  };
}

export function getRatingLabel(score) {
  if (score >= 90) return 'Excellent Financial Discipline';
  if (score >= 75) return 'Great Financial Management';
  if (score >= 60) return 'Good, But Can Improve';
  if (score >= 40) return 'Spending Needs Attention';
  return 'Financial Habits Need Improvement';
}

export function computeDayScore(dateStr, dayTx, dailyBudget, monthlyRatio, hasDataForCycle) {
  // Neutral state when no payments have occurred at all
  if (!hasDataForCycle && dayTx.length === 0) {
    return {
      date: dateStr,
      score: null,
      rating: 'Awaiting Transaction Data',
      spent: 0,
      essentialSpent: 0,
      discretionarySpent: 0,
      dailyBudget,
      factors: [],
      recommendations: ['Record your first payment to activate your transparent Financial Discipline Score.'],
    };
  }

  const spent = computeEffectiveExpense(dayTx);
  const expenseOnly = dayTx.filter((t) => t.type === 'expense');
  const essentialSpent = expenseOnly
    .filter((t) => ESSENTIAL_CATEGORIES.has(t.category))
    .reduce((acc, t) => acc + Number(t.amount), 0);
  const discretionarySpent = Math.max(0, spent - essentialSpent);
  const subSpent = expenseOnly
    .filter((t) => t.category === 'Subscriptions')
    .reduce((acc, t) => acc + Number(t.amount), 0);
  const impulseCount = expenseOnly.filter(
    (t) => !ESSENTIAL_CATEGORIES.has(t.category) && t.category !== 'Subscriptions' && Number(t.amount) > 0
  ).length;

  // Transparent 100-point rubric (never penalizing essential spending!)
  let dailyAdherence = 40;
  if (dailyBudget > 0) {
    const discRatio = discretionarySpent / dailyBudget;
    const totalRatio = spent / dailyBudget;
    if (totalRatio <= 1) {
      dailyAdherence = 40;
    } else if (discRatio <= 0.15) {
      // Overspend was driven by essential expenses -> do NOT penalize harshly
      dailyAdherence = 36;
    } else {
      const overagePct = (totalRatio - 1);
      dailyAdherence = Math.max(4, Math.round(40 - overagePct * 45));
    }
  }

  let monthlyAdherence = 25;
  if (monthlyRatio > 1) {
    monthlyAdherence = Math.max(0, Math.round(25 - (monthlyRatio - 1) * 40));
  } else if (monthlyRatio > 0.85) {
    monthlyAdherence = 20;
  }

  let discretionaryControl = 20;
  if (dailyBudget > 0) {
    const dPct = discretionarySpent / dailyBudget;
    if (dPct > 0.8) discretionaryControl = 6;
    else if (dPct > 0.6) discretionaryControl = 12;
    else if (dPct > 0.4) discretionaryControl = 16;
  }

  let impulseFactor = 15;
  if (impulseCount >= 5) impulseFactor = 5;
  else if (impulseCount >= 3) impulseFactor = 10;
  else if (impulseCount >= 2) impulseFactor = 13;

  const score = Math.max(0, Math.min(100, dailyAdherence + monthlyAdherence + discretionaryControl + impulseFactor));

  const recommendations = [];
  if (spent === 0) {
    recommendations.push('Zero recorded outflow today — keeps your monthly reserve intact.');
  } else if (spent > dailyBudget && discretionarySpent > essentialSpent) {
    recommendations.push(`Discretionary spend exceeded your daily target. Scaling non-essentials by ₹${Math.round(discretionarySpent * 0.25)} restores pace.`);
  } else if (spent > dailyBudget && essentialSpent >= discretionarySpent) {
    recommendations.push('Daily spend exceeded target primarily due to essential categories — your score was protected from harsh penalties.');
  }
  if (impulseCount >= 3) {
    recommendations.push(`${impulseCount} non-essential transactions logged today. Grouping discretionary buys helps protect your allowance.`);
  }
  if (subSpent > 0 && dailyBudget > 0 && subSpent > dailyBudget * 0.5) {
    recommendations.push('Subscription outflow took a large share of today’s allowance.');
  }
  if (recommendations.length === 0) {
    recommendations.push('Spending remained balanced and aligned with your daily allowance.');
  }

  return {
    date: dateStr,
    score,
    rating: getRatingLabel(score),
    spent: Number(spent.toFixed(2)),
    essentialSpent: Number(essentialSpent.toFixed(2)),
    discretionarySpent: Number(discretionarySpent.toFixed(2)),
    dailyBudget,
    factors: [
      { key: 'daily', label: 'Daily Budget Adherence', earned: dailyAdherence, max: 40 },
      { key: 'monthly', label: 'Monthly Cycle Pace', earned: monthlyAdherence, max: 25 },
      { key: 'discretionary', label: 'Non-Essential Control', earned: discretionaryControl, max: 20 },
      { key: 'impulse', label: 'Transaction Frequency Discipline', earned: impulseFactor, max: 15 },
    ],
    recommendations,
  };
}

export function computeScoreSummary(user) {
  const metrics = computeCycleMetrics(user);
  const { cycle, today } = metrics;
  const allTx = db.prepare(`SELECT * FROM transactions WHERE tx_date >= ? AND tx_date <= ? ORDER BY tx_date ASC`).all(cycle.startDate, today);
  const hasDataForCycle = allTx.length > 0;
  const byDate = new Map();
  for (const tx of allTx) {
    if (!byDate.has(tx.tx_date)) byDate.set(tx.tx_date, []);
    byDate.get(tx.tx_date).push(tx);
  }

  const expectedSoFar = cycle.dailyBudget * cycle.dayIndex;
  const monthlyRatio = expectedSoFar > 0 ? metrics.totalSpent / expectedSoFar : 0;

  const history = [];
  for (let i = 0; i < cycle.dayIndex; i++) {
    const d = addDaysISO(cycle.startDate, i);
    const dayTx = byDate.get(d) || [];
    const expectedDayRatio = (cycle.dailyBudget * (i + 1)) > 0
      ? computeEffectiveExpense(allTx.filter((t) => t.tx_date <= d)) / (cycle.dailyBudget * (i + 1))
      : 0;
    // Only include days once at least one tx exists in the cycle up to that day or today
    const anyUpToDay = allTx.some((t) => t.tx_date <= d);
    if (anyUpToDay) {
      history.push(computeDayScore(d, dayTx, cycle.dailyBudget, expectedDayRatio, true));
    }
  }

  const todayScoreObj = computeDayScore(today, byDate.get(today) || [], cycle.dailyBudget, monthlyRatio, hasDataForCycle);
  const validScores = history.filter((h) => h.score !== null).map((h) => h.score);
  const last7 = history.slice(-7).filter((h) => h.score !== null).map((h) => h.score);

  const weeklyScore = last7.length > 0 ? Math.round(last7.reduce((a, b) => a + b, 0) / last7.length) : null;
  const monthlyScore = validScores.length > 0 ? Math.round(validScores.reduce((a, b) => a + b, 0) / validScores.length) : null;

  return {
    hasData: hasDataForCycle,
    daily: todayScoreObj,
    weekly: weeklyScore !== null ? { score: weeklyScore, rating: getRatingLabel(weeklyScore) } : null,
    monthly: monthlyScore !== null ? { score: monthlyScore, rating: getRatingLabel(monthlyScore) } : null,
    history,
  };
}

export function createNotification(title, message, kind = 'info') {
  db.prepare(`
    INSERT INTO notifications (title, message, kind, is_read, created_at)
    VALUES (?, ?, ?, 0, ?)
  `).run(title, message, kind, new Date().toISOString());
}

export function evaluateTransactionAlerts(user, tx, previousTxList) {
  const alerts = [];
  const metrics = computeCycleMetrics(user);
  const fmt = (n) => `${user.currency === 'INR' ? '₹' : user.currency + ' '}${Math.round(n).toLocaleString('en-IN')}`;

  if (tx.type === 'expense') {
    if (user.notif_expense) {
      const remaining = Math.max(0, metrics.todayRemaining);
      const msg = `${fmt(tx.amount)} spent on ${tx.merchant}. Remaining daily allowance: ${fmt(remaining)}.`;
      createNotification('Expense Recorded', msg, 'expense');
      alerts.push({ title: 'Expense Recorded', message: msg, kind: 'expense' });
    }

    if (metrics.todayAllowance > 0) {
      const usagePct = (metrics.todaySpent / metrics.todayAllowance) * 100;
      if (usagePct >= 100 && user.notif_overspend) {
        const over = metrics.todaySpent - metrics.todayAllowance;
        const msg = `You have exceeded your daily budget by ${fmt(over)}.`;
        createNotification('Daily Budget Exceeded', msg, 'overspend');
        alerts.push({ title: 'Daily Budget Exceeded', message: msg, kind: 'overspend' });
      } else if (usagePct >= user.notif_warning_pct) {
        const msg = `You have used ${Math.round(usagePct)}% of your daily budget.`;
        createNotification('Budget Threshold Warning', msg, 'warning');
        alerts.push({ title: 'Budget Threshold Warning', message: msg, kind: 'warning' });
      }
    }

    if (user.notif_large_amount > 0 && tx.amount >= user.notif_large_amount) {
      const msg = `Large payment detected: ${fmt(tx.amount)} to ${tx.merchant}.`;
      createNotification('Large Payment Alert', msg, 'warning');
      alerts.push({ title: 'Large Payment Alert', message: msg, kind: 'warning' });
    }

    if (user.notif_duplicate) {
      const dup = previousTxList.find(
        (p) =>
          p.type === 'expense' &&
          p.tx_date === tx.tx_date &&
          Math.abs(Number(p.amount) - Number(tx.amount)) < 0.01 &&
          p.merchant.toLowerCase() === tx.merchant.toLowerCase()
      );
      if (dup) {
        const msg = `Possible duplicate transaction: ${fmt(tx.amount)} at ${tx.merchant} on ${tx.tx_date}.`;
        createNotification('Duplicate Alert', msg, 'warning');
        alerts.push({ title: 'Duplicate Alert', message: msg, kind: 'warning' });
      }
    }

    if (user.notif_unusual) {
      const sameCategory = previousTxList.filter((p) => p.type === 'expense' && p.category === tx.category);
      if (sameCategory.length >= 3) {
        const avg = sameCategory.reduce((a, p) => a + Number(p.amount), 0) / sameCategory.length;
        if (tx.amount > avg * 2.5) {
          const msg = `Unusual spend in ${tx.category}: ${fmt(tx.amount)} is over 2.5x your usual ${fmt(avg)}.`;
          createNotification('Unusual Spending Detected', msg, 'warning');
          alerts.push({ title: 'Unusual Spending Detected', message: msg, kind: 'warning' });
        }
      }
    }
  } else if (tx.type === 'income') {
    const msg = `${fmt(tx.amount)} credited from ${tx.merchant}. Logged as incoming funds.`;
    createNotification('Income Credited', msg, 'income');
    alerts.push({ title: 'Income Credited', message: msg, kind: 'income' });
  } else if (tx.type === 'transfer') {
    const msg = `${fmt(tx.amount)} self-transfer recorded and excluded from expenditure.`;
    createNotification('Self Transfer Excluded', msg, 'info');
    alerts.push({ title: 'Self Transfer Excluded', message: msg, kind: 'info' });
  }

  return alerts;
}
