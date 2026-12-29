import { useEffect } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Flame,
  Moon,
  PieChart as PieIcon,
  Plus,
  ShieldCheck,
  Sun,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { useTheme } from '../contexts/ThemeContext';
import { ScrollReveal } from '../components/ScrollReveal';
import { formatMoney, formatShortDate } from '../utils/format';
import { PageId } from '../types';

export function DashboardPage({
  onOpenNewTx,
  setPage,
}: {
  onOpenNewTx: () => void;
  setPage: (p: PageId) => void;
}) {
  const { user } = useAuth();
  const { theme } = useTheme();
  const { dashboard, loadDashboard, refreshKey } = useData();

  useEffect(() => {
    loadDashboard().catch(() => {});
  }, [loadDashboard, refreshKey]);

  const currency = user?.currency || 'INR';
  const metrics = dashboard?.metrics;
  const dailyBudget = metrics?.todayAllowance ?? user?.dailyBudget ?? 0;
  const todaySpent = metrics?.todaySpent ?? 0;
  const todayRemaining = metrics?.todayRemaining ?? dailyBudget;
  const usagePct = dailyBudget > 0 ? Math.min(100, Math.round((todaySpent / dailyBudget) * 100)) : 0;
  const isOver = todaySpent > dailyBudget && dailyBudget > 0;
  const isWarning = !isOver && usagePct >= (user?.notifications.warningPct ?? 80);

  // Circular SVG Ring Math
  const size = 216;
  const stroke = 16;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ - (circ * usagePct) / 100;

  const isDark = theme === 'dark';
  const chartFg = isDark ? '#FFFFFF' : '#1D1D1D';
  const chartGrid = isDark ? 'rgba(255,255,255,0.14)' : 'rgba(29,29,29,0.14)';

  // Strictly 4-color slice fills using SVG hatch patterns + exact palette hexes
  const SLICE_FILLS = [
    '#25D162',
    'url(#hatch-primary)',
    isDark ? '#FFFFFF' : '#1D1D1D',
    'url(#hatch-dots)',
    '#2B2B2B',
    'url(#hatch-green)',
  ];

  const isEvening = new Date().getHours() >= 19;
  const hasAnyTx = (dashboard?.totalTransactions ?? 0) > 0;

  return (
    <div className="space-y-6">
      {/* Shared SVG Patterns strictly in 4 colors */}
      <svg width="0" height="0" className="absolute">
        <defs>
          <pattern id="hatch-primary" width="8" height="8" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
            <rect width="8" height="8" fill={isDark ? '#2B2B2B' : '#FFFFFF'} />
            <line x1="0" y1="0" x2="0" y2="8" stroke={isDark ? '#FFFFFF' : '#1D1D1D'} strokeWidth="2.5" />
          </pattern>
          <pattern id="hatch-green" width="8" height="8" patternTransform="rotate(-45 0 0)" patternUnits="userSpaceOnUse">
            <rect width="8" height="8" fill="#1D1D1D" />
            <line x1="0" y1="0" x2="0" y2="8" stroke="#25D162" strokeWidth="2.5" />
          </pattern>
          <pattern id="hatch-dots" width="8" height="8" patternUnits="userSpaceOnUse">
            <rect width="8" height="8" fill={isDark ? '#1D1D1D' : '#2B2B2B'} />
            <rect x="2" y="2" width="3" height="3" fill="#25D162" />
          </pattern>
        </defs>
      </svg>

      {/* Live Morning / Night Briefing Banner (strictly Lucide icons, zero emojis) */}
      <ScrollReveal>
        <div
          className={`brutal-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 ${isOver ? 'brutal-hazard' : ''}`}
        >
          <div className="flex items-start gap-4 p-2" style={{ backgroundColor: isOver ? 'var(--surface)' : 'transparent' }}>
            <div
              className="w-11 h-11 border-2 flex items-center justify-center shrink-0"
              style={{
                backgroundColor: isOver ? 'var(--fg)' : '#25D162',
                color: isOver ? 'var(--bg)' : '#1D1D1D',
                borderColor: 'var(--border)',
              }}
            >
              {isEvening ? <Moon size={22} strokeWidth={2.5} /> : <Sun size={22} strokeWidth={2.5} />}
            </div>
            <div>
              <div className="text-xs font-mono-num uppercase tracking-widest" style={{ color: '#25D162' }}>
                {isEvening ? 'Night Summary' : 'Morning Allowance'} · Day {metrics?.cycle.dayIndex ?? 1} / 30
              </div>
              <h2 className="text-lg font-bold mt-1 m-0">
                {isEvening
                  ? isOver
                    ? `Daily budget exceeded by ${formatMoney(todaySpent - dailyBudget, currency)}.`
                    : `Daily allowance: ${formatMoney(dailyBudget, currency)} · Spent: ${formatMoney(todaySpent, currency)}.`
                  : `Good Morning, ${user?.fullName.split(' ')[0]}. Your daily budget is ${formatMoney(dailyBudget, currency)}.`}
              </h2>
              <p className="text-xs mt-1 m-0" style={{ color: 'var(--fg-muted)' }}>
                {hasAnyTx
                  ? `Score today: ${dashboard?.score.daily.score ?? '--'}/100 · ${dashboard?.score.daily.rating}.`
                  : 'No payments recorded yet. Data across every chart updates live when you log a payment.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={onOpenNewTx} className="brutal-btn brutal-btn-primary">
              <Plus size={16} strokeWidth={3} />
              Record Payment
            </button>
          </div>
        </div>
      </ScrollReveal>

      {/* A. Financial Overview KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {[
          {
            label: 'Monthly Income',
            value: formatMoney(metrics?.cycle.monthlyIncome ?? user?.monthlyIncome ?? 0, currency),
            sub: `Cycle ${metrics ? `${formatShortDate(metrics.cycle.startDate)} – ${formatShortDate(metrics.cycle.endDate)}` : '30 Days'}`,
            accent: false,
            icon: Wallet,
          },
          {
            label: 'Total Money Spent',
            value: formatMoney(metrics?.totalSpent ?? 0, currency),
            sub: `${metrics?.cycleTxCount ?? 0} cycle entries logged`,
            accent: false,
            icon: ArrowUpRight,
          },
          {
            label: 'Remaining Monthly Budget',
            value: formatMoney(metrics?.monthlyRemaining ?? user?.monthlyIncome ?? 0, currency),
            sub: `${metrics?.cycle.daysRemaining ?? 29} days left in cycle`,
            accent: true,
            icon: ShieldCheck,
          },
          {
            label: "Today's Spending",
            value: formatMoney(todaySpent, currency),
            sub: `${metrics?.todayTxCount ?? 0} transactions today`,
            accent: false,
            icon: ArrowUpRight,
          },
          {
            label: "Today's Remaining Allowance",
            value: formatMoney(todayRemaining, currency),
            sub: isOver ? 'Limit exceeded — review discretionary buys' : `${100 - usagePct}% of daily allowance left`,
            accent: !isOver,
            icon: TrendingUp,
          },
          {
            label: 'Savings Percentage',
            value: `${metrics?.savingsPct ?? 100}%`,
            sub: `No-spend streak: ${dashboard?.streak.currentStreak ?? 0} day(s)`,
            accent: false,
            icon: Flame,
          },
        ].map((card, i) => {
          const Icon = card.icon;
          return (
            <ScrollReveal key={card.label} delay={i * 0.04}>
              <div className={`p-5 h-full flex flex-col justify-between ${card.accent ? 'brutal-card brutal-card-hover' : 'brutal-card brutal-card-hover'}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-widest" style={{ color: 'var(--fg-muted)' }}>
                    {card.label}
                  </span>
                  <div
                    className="w-8 h-8 border-2 flex items-center justify-center shrink-0"
                    style={{
                      borderColor: 'var(--border)',
                      backgroundColor: card.accent ? '#25D162' : 'var(--bg)',
                      color: card.accent ? '#1D1D1D' : 'var(--fg)',
                    }}
                  >
                    <Icon size={15} strokeWidth={2.5} />
                  </div>
                </div>
                <div
                  className="font-mono-num text-2xl sm:text-3xl font-bold mt-4 tracking-tight"
                  style={{ color: card.accent ? '#25D162' : 'var(--fg)' }}
                >
                  {card.value}
                </div>
                <div className="text-xs font-mono-num mt-2" style={{ color: 'var(--fg-subtle)' }}>
                  {card.sub}
                </div>
              </div>
            </ScrollReveal>
          );
        })}
      </div>

      {/* B. Daily Spending Circular Card + C. Expense Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <ScrollReveal className="lg:col-span-5">
          <div className="brutal-card p-6 h-full flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold uppercase tracking-widest m-0">Daily Spending Gauge</h3>
                <p className="text-xs mt-1 m-0" style={{ color: 'var(--fg-muted)' }}>
                  Live allowance utilization
                </p>
              </div>
              {isOver && (
                <span className="brutal-tag font-mono-num" style={{ backgroundColor: 'var(--fg)', color: 'var(--bg)' }}>
                  <AlertTriangle size={11} /> OVERSPENT
                </span>
              )}
              {isWarning && (
                <span className="brutal-tag brutal-tag-green font-mono-num">
                  <AlertTriangle size={11} /> {usagePct}% USED
                </span>
              )}
            </div>

            <div className="my-6 flex items-center justify-center relative">
              <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke="var(--border-muted)"
                  strokeWidth={stroke}
                />
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke={isOver ? (isDark ? '#FFFFFF' : '#1D1D1D') : '#25D162'}
                  strokeWidth={stroke}
                  strokeDasharray={circ}
                  strokeDashoffset={dashOffset}
                  strokeLinecap="butt"
                  className="gauge-ring"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
                <span className="text-[10px] font-mono-num uppercase tracking-widest" style={{ color: 'var(--fg-muted)' }}>
                  {isOver ? 'Exceeded By' : 'Remaining'}
                </span>
                <span
                  className="font-mono-num text-2xl font-bold mt-1"
                  style={{ color: isOver ? 'var(--fg)' : '#25D162' }}
                >
                  {formatMoney(isOver ? todaySpent - dailyBudget : todayRemaining, currency)}
                </span>
                <span className="font-mono-num text-[11px] mt-1" style={{ color: 'var(--fg-subtle)' }}>
                  {usagePct}% USED
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-4 border-t-2 font-mono-num text-xs" style={{ borderColor: 'var(--border-muted)' }}>
              <div>
                <div className="text-[10px] uppercase" style={{ color: 'var(--fg-muted)' }}>Budget</div>
                <div className="font-bold mt-0.5">{formatMoney(dailyBudget, currency)}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase" style={{ color: 'var(--fg-muted)' }}>Spent</div>
                <div className="font-bold mt-0.5">{formatMoney(todaySpent, currency)}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase" style={{ color: 'var(--fg-muted)' }}>Balance</div>
                <div className="font-bold mt-0.5" style={{ color: '#25D162' }}>
                  {formatMoney(todayRemaining, currency)}
                </div>
              </div>
            </div>
          </div>
        </ScrollReveal>

        <ScrollReveal delay={0.06} className="lg:col-span-7">
          <div className="brutal-card p-6 h-full flex flex-col">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-sm font-bold uppercase tracking-widest m-0">Expense Breakdown</h3>
                <p className="text-xs mt-1 m-0" style={{ color: 'var(--fg-muted)' }}>
                  Current 30-day cycle categories (hatch + solid high contrast)
                </p>
              </div>
              <button type="button" onClick={() => setPage('analytics')} className="brutal-btn py-1 px-2.5 text-[10px]">
                Full Analytics
              </button>
            </div>

            {!dashboard || dashboard.categoryBreakdown.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center border-2 border-dashed p-8 text-center" style={{ borderColor: 'var(--border-muted)' }}>
                <PieIcon size={32} className="mb-3 opacity-50" />
                <div className="text-xs font-bold uppercase tracking-wider">No Expense Data Yet</div>
                <p className="text-xs mt-1 max-w-xs" style={{ color: 'var(--fg-muted)' }}>
                  Chart segments appear strictly when real expenses are recorded.
                </p>
                <button type="button" onClick={onOpenNewTx} className="brutal-btn brutal-btn-primary mt-4 py-1.5 px-3 text-xs">
                  <Plus size={14} strokeWidth={3} /> Log First Expense
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center flex-1">
                <div className="h-[240px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={dashboard.categoryBreakdown}
                        dataKey="amount"
                        nameKey="category"
                        cx="50%"
                        cy="50%"
                        innerRadius={56}
                        outerRadius={94}
                        stroke={chartFg}
                        strokeWidth={2}
                      >
                        {dashboard.categoryBreakdown.map((entry, idx) => (
                          <Cell key={entry.category} fill={SLICE_FILLS[idx % SLICE_FILLS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v: any) => formatMoney(Number(v), currency)} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
                  {dashboard.categoryBreakdown.map((c, idx) => {
                    const pct = metrics && metrics.totalSpent > 0 ? Math.round((c.amount / metrics.totalSpent) * 100) : 0;
                    return (
                      <div key={c.category} className="flex items-center justify-between gap-2 p-2 border-2 text-xs" style={{ borderColor: 'var(--border-muted)' }}>
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-3.5 h-3.5 shrink-0 border"
                            style={{
                              borderColor: chartFg,
                              backgroundColor: idx === 0 ? '#25D162' : idx === 2 ? chartFg : '#2B2B2B',
                            }}
                          />
                          <span className="truncate font-bold">{c.category}</span>
                        </div>
                        <span className="font-mono-num shrink-0 font-bold">
                          {formatMoney(c.amount, currency)} ({pct}%)
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </ScrollReveal>
      </div>

      {/* D. Spending Trends Chart */}
      <ScrollReveal>
        <div className="brutal-card p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-widest m-0">Daily Spend vs Income Trend</h3>
              <p className="text-xs mt-1 m-0" style={{ color: 'var(--fg-muted)' }}>
                Elapsed days of current 30-day cycle
              </p>
            </div>
            <div className="flex items-center gap-3 text-[10px] font-mono-num uppercase">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 inline-block border" style={{ backgroundColor: '#25D162', borderColor: chartFg }} /> Income
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 inline-block border" style={{ backgroundColor: chartFg, borderColor: chartFg }} /> Expense
              </span>
            </div>
          </div>

          {!hasAnyTx ? (
            <div className="border-2 border-dashed p-10 text-center" style={{ borderColor: 'var(--border-muted)' }}>
              <TrendingUp size={28} className="mx-auto mb-2 opacity-50" />
              <div className="text-xs font-bold uppercase tracking-wider">Waiting for Transaction History</div>
              <p className="text-xs mt-1" style={{ color: 'var(--fg-muted)' }}>
                Trend lines activate automatically as soon as your first payment or credit is logged.
              </p>
            </div>
          ) : (
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dashboard?.dailyTrend || []} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke={chartGrid} strokeDasharray="4 4" />
                  <XAxis dataKey="label" stroke={chartFg} tick={{ fontSize: 11, fontFamily: 'Space Mono' }} />
                  <YAxis stroke={chartFg} tick={{ fontSize: 11, fontFamily: 'Space Mono' }} />
                  <Tooltip formatter={(v: any) => formatMoney(Number(v), currency)} />
                  <Area
                    type="linear"
                    dataKey="income"
                    name="Income"
                    stroke="#25D162"
                    strokeWidth={2.5}
                    fill="#25D162"
                    fillOpacity={0.22}
                  />
                  <Area
                    type="linear"
                    dataKey="spent"
                    name="Expense"
                    stroke={chartFg}
                    strokeWidth={2.5}
                    fill={chartFg}
                    fillOpacity={0.14}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </ScrollReveal>

      {/* E. Recent Transactions */}
      <ScrollReveal>
        <div className="brutal-card p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-widest m-0">Recent Transactions</h3>
              <p className="text-xs mt-1 m-0" style={{ color: 'var(--fg-muted)' }}>
                Latest verified activity in your ledger
              </p>
            </div>
            <button type="button" onClick={() => setPage('transactions')} className="brutal-btn py-1 px-2.5 text-[10px]">
              View All
            </button>
          </div>

          {!dashboard || dashboard.recentTransactions.length === 0 ? (
            <div className="border-2 border-dashed p-10 text-center" style={{ borderColor: 'var(--border-muted)' }}>
              <ArrowLeftRight size={28} className="mx-auto mb-2 opacity-50" />
              <div className="text-xs font-bold uppercase tracking-wider">Ledger Is Empty</div>
              <p className="text-xs mt-1" style={{ color: 'var(--fg-muted)' }}>
                Spentra shows zero fabricated transactions. Click Record Payment to add your first entry.
              </p>
              <button type="button" onClick={onOpenNewTx} className="brutal-btn brutal-btn-primary mt-4">
                <Plus size={15} strokeWidth={3} /> Record First Payment
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b-2 text-[10px] font-mono-num uppercase tracking-widest" style={{ borderColor: 'var(--border)', color: 'var(--fg-muted)' }}>
                    <th className="py-2.5 pr-4">Merchant</th>
                    <th className="py-2.5 pr-4">Category</th>
                    <th className="py-2.5 pr-4">Date & Time</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {dashboard.recentTransactions.map((tx) => {
                    const isCredit = tx.type === 'income' || tx.type === 'refund' || tx.type === 'reimbursement';
                    const isTransfer = tx.type === 'transfer';
                    return (
                      <tr key={tx.id} className="border-b text-xs" style={{ borderColor: 'var(--border-muted)' }}>
                        <td className="py-3 pr-4 font-bold">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-6 h-6 border-2 flex items-center justify-center shrink-0"
                              style={{
                                borderColor: 'var(--border)',
                                backgroundColor: isCredit ? '#25D162' : 'var(--bg)',
                                color: isCredit ? '#1D1D1D' : 'var(--fg)',
                              }}
                            >
                              {isCredit ? <ArrowDownLeft size={12} strokeWidth={2.5} /> : isTransfer ? <ArrowLeftRight size={12} strokeWidth={2.5} /> : <ArrowUpRight size={12} strokeWidth={2.5} />}
                            </span>
                            <span>{tx.merchant}</span>
                          </div>
                        </td>
                        <td className="py-3 pr-4">
                          <span className="brutal-tag">{tx.category}</span>
                        </td>
                        <td className="py-3 pr-4 font-mono-num" style={{ color: 'var(--fg-muted)' }}>
                          {tx.txDate} · {tx.txTime}
                        </td>
                        <td className="py-3 pr-4">
                          <span className="brutal-tag brutal-tag-green">{tx.status}</span>
                        </td>
                        <td
                          className="py-3 text-right font-mono-num font-bold whitespace-nowrap"
                          style={{ color: isCredit ? '#25D162' : 'var(--fg)' }}
                        >
                          {isCredit ? '+' : isTransfer ? '' : '-'}{formatMoney(tx.amount, currency)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </ScrollReveal>
    </div>
  );
}
