import { useEffect, useState } from 'react';
import { BarChart3, CalendarDays, Compass } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../api';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { useTheme } from '../contexts/ThemeContext';
import { ScrollReveal } from '../components/ScrollReveal';
import { formatMoney } from '../utils/format';

export function AnalyticsPage() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const { refreshKey } = useData();
  const [data, setData] = useState<any>(null);
  const [mode, setMode] = useState<'daily' | 'weekly' | 'monthly'>('daily');

  useEffect(() => {
    apiRequest('/api/analytics').then(setData).catch(() => {});
  }, [refreshKey]);

  const currency = user?.currency || 'INR';
  const isDark = theme === 'dark';
  const fg = isDark ? '#FFFFFF' : '#1D1D1D';
  const grid = isDark ? 'rgba(255,255,255,0.14)' : 'rgba(29,29,29,0.14)';

  const series = mode === 'daily' ? data?.daily || [] : mode === 'weekly' ? data?.weekly || [] : data?.monthly || [];
  const heatmap: { date: string; amount: number }[] = data?.heatmap || [];
  const maxHeat = Math.max(1, ...heatmap.map((h) => h.amount));

  return (
    <div className="space-y-6">
      {/* Mode Switcher */}
      <ScrollReveal>
        <div className="brutal-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-widest m-0">Income vs Expenditure</h2>
            <p className="text-xs mt-0.5 m-0" style={{ color: 'var(--fg-muted)' }}>
              Switch timeframe to inspect verified cash flow
            </p>
          </div>
          <div className="flex border-2" style={{ borderColor: 'var(--border)' }}>
            {(['daily', 'weekly', 'monthly'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className="px-4 py-1.5 text-xs font-bold uppercase tracking-wider cursor-pointer border-0"
                style={{
                  backgroundColor: mode === m ? '#25D162' : 'var(--bg)',
                  color: mode === m ? '#1D1D1D' : 'var(--fg)',
                }}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </ScrollReveal>

      {/* Main Bar Chart */}
      <ScrollReveal delay={0.04}>
        <div className="brutal-card p-6">
          {!data?.hasData || series.length === 0 ? (
            <div className="border-2 border-dashed p-12 text-center" style={{ borderColor: 'var(--border-muted)' }}>
              <BarChart3 size={32} className="mx-auto mb-3 opacity-50" />
              <div className="text-xs font-bold uppercase tracking-wider">No Analytics Data Yet</div>
              <p className="text-xs mt-1" style={{ color: 'var(--fg-muted)' }}>
                Record expenses or income to generate live charts and comparisons.
              </p>
            </div>
          ) : (
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={series} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke={grid} strokeDasharray="4 4" />
                  <XAxis dataKey="label" stroke={fg} tick={{ fontSize: 11, fontFamily: 'Space Mono' }} />
                  <YAxis stroke={fg} tick={{ fontSize: 11, fontFamily: 'Space Mono' }} />
                  <Tooltip formatter={(v: any) => formatMoney(Number(v), currency)} />
                  <Bar dataKey="income" name="Income" fill="#25D162" stroke={fg} strokeWidth={1.5} />
                  <Bar dataKey="spent" name="Expense" fill={fg} stroke={fg} strokeWidth={1.5} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </ScrollReveal>

      {/* Category Breakdown + Predictions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <ScrollReveal className="lg:col-span-7">
          <div className="brutal-card p-6 h-full">
            <h3 className="text-sm font-bold uppercase tracking-widest m-0 mb-4">Category-Wise Spending</h3>
            {!data?.categories || data.categories.length === 0 ? (
              <div className="border-2 border-dashed p-10 text-center text-xs" style={{ borderColor: 'var(--border-muted)', color: 'var(--fg-muted)' }}>
                Category bars populate once expenses are logged.
              </div>
            ) : (
              <div className="space-y-3">
                {data.categories.map((cat: any) => (
                  <div key={cat.category}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-bold">{cat.category}</span>
                      <span className="font-mono-num">
                        {formatMoney(cat.amount, currency)} · {cat.pct}%
                      </span>
                    </div>
                    <div className="h-4 w-full border-2" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}>
                      <div
                        className="h-full transition-all duration-500"
                        style={{
                          width: `${Math.min(100, cat.pct)}%`,
                          backgroundColor: '#25D162',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </ScrollReveal>

        <ScrollReveal delay={0.05} className="lg:col-span-5">
          <div className="brutal-card p-6 h-full flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="text-sm font-bold uppercase tracking-widest m-0">Spending Forecast</h3>
                <span className="brutal-tag brutal-tag-green">
                  <Compass size={11} /> Estimate
                </span>
              </div>
              <p className="text-xs leading-relaxed mb-4" style={{ color: 'var(--fg-muted)' }}>
                Forecast values are statistical estimates derived strictly from your recorded run rate
                plus unpaid calendar commitments — never mixed with actual transactions.
              </p>

              {!data?.predictions ? (
                <div className="border-2 border-dashed p-6 text-center text-xs" style={{ borderColor: 'var(--border-muted)', color: 'var(--fg-muted)' }}>
                  Add at least one real expense to unlock pace projections.
                </div>
              ) : (
                <div className="space-y-2.5 font-mono-num text-xs">
                  <div className="p-3 border-2 flex justify-between" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}>
                    <span style={{ color: 'var(--fg-muted)' }}>AVG DAILY SPEND</span>
                    <span className="font-bold">{formatMoney(data.predictions.avgDailySpend, currency)}</span>
                  </div>
                  <div className="p-3 border-2 flex justify-between" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}>
                    <span style={{ color: 'var(--fg-muted)' }}>UPCOMING COMMITMENTS</span>
                    <span className="font-bold">{formatMoney(data.predictions.upcomingCommitments, currency)}</span>
                  </div>
                  <div className="p-3 border-2 flex justify-between" style={{ borderColor: '#25D162', backgroundColor: 'var(--bg)' }}>
                    <span style={{ color: 'var(--fg-muted)' }}>EST. 30-DAY SPEND</span>
                    <span className="font-bold" style={{ color: '#25D162' }}>
                      {formatMoney(data.predictions.projectedMonthlyExpense, currency)}
                    </span>
                  </div>
                  <div className="p-3 border-2 flex justify-between" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}>
                    <span style={{ color: 'var(--fg-muted)' }}>EST. SAVINGS</span>
                    <span className="font-bold">{formatMoney(data.predictions.projectedSavings, currency)}</span>
                  </div>
                  {data.predictions.potentialOverrun > 0 && (
                    <div className="p-3 border-2 brutal-hazard text-xs font-bold uppercase">
                      <span className="px-2 py-0.5" style={{ backgroundColor: 'var(--bg)', color: 'var(--fg)' }}>
                        Projected Overrun: {formatMoney(data.predictions.potentialOverrun, currency)}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </ScrollReveal>
      </div>

      {/* Spending Heatmap (84 days, strictly 4 colors) */}
      <ScrollReveal>
        <div className="brutal-card p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <CalendarDays size={16} style={{ color: '#25D162' }} />
              <h3 className="text-sm font-bold uppercase tracking-widest m-0">84-Day Spending Heatmap</h3>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] font-mono-num uppercase" style={{ color: 'var(--fg-muted)' }}>
              <span>Low</span>
              <span className="w-3 h-3 border" style={{ borderColor: fg, backgroundColor: 'var(--bg)' }} />
              <span className="w-3 h-3 border" style={{ borderColor: fg, backgroundColor: '#25D162', opacity: 0.4 }} />
              <span className="w-3 h-3 border" style={{ borderColor: fg, backgroundColor: '#25D162', opacity: 0.75 }} />
              <span className="w-3 h-3 border" style={{ borderColor: fg, backgroundColor: '#25D162' }} />
              <span>High</span>
            </div>
          </div>

          <div className="grid grid-cols-12 sm:grid-cols-14 gap-1.5">
            {heatmap.map((cell) => {
              const ratio = cell.amount > 0 ? cell.amount / maxHeat : 0;
              const opacity = ratio === 0 ? 1 : ratio < 0.35 ? 0.35 : ratio < 0.7 ? 0.68 : 1;
              return (
                <div
                  key={cell.date}
                  title={`${cell.date}: ${formatMoney(cell.amount, currency)}`}
                  className="aspect-square border transition-transform hover:scale-110"
                  style={{
                    borderColor: 'var(--border-muted)',
                    backgroundColor: cell.amount > 0 ? '#25D162' : 'var(--bg)',
                    opacity,
                  }}
                />
              );
            })}
          </div>
        </div>
      </ScrollReveal>
    </div>
  );
}
