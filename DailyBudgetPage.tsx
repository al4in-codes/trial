import { useEffect, useState } from 'react';
import { History, Moon, RefreshCw, Sun } from 'lucide-react';
import { apiRequest } from '../api';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { ScrollReveal } from '../components/ScrollReveal';
import { formatMoney } from '../utils/format';

export function DailyBudgetPage() {
  const { user, setUser } = useAuth();
  const { refreshKey, bumpRefresh, pushToast } = useData();
  const [data, setData] = useState<any>(null);
  const [incomeInput, setIncomeInput] = useState(String(user?.monthlyIncome || ''));
  const [saving, setSaving] = useState(false);

  const load = () => {
    apiRequest('/api/budget')
      .then((res) => {
        setData(res);
        setIncomeInput(String(res.metrics.cycle.monthlyIncome));
      })
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, [refreshKey]);

  const currency = user?.currency || 'INR';
  const metrics = data?.metrics;

  const updateIncome = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(incomeInput);
    if (!Number.isFinite(num) || num <= 0) return;
    setSaving(true);
    try {
      const res = await apiRequest('/api/budget/config', {
        method: 'PATCH',
        body: JSON.stringify({ monthlyIncome: num }),
      });
      setUser(res.user);
      bumpRefresh();
      pushToast({
        title: 'Income Updated',
        message: `New daily allowance: ${formatMoney(num / 30, currency, true)}. Historical entries unchanged.`,
        kind: 'income',
      });
    } finally {
      setSaving(false);
    }
  };

  const toggleCarryForward = async () => {
    const next = !metrics?.cycle.carryForwardEnabled;
    const res = await apiRequest('/api/budget/config', {
      method: 'PATCH',
      body: JSON.stringify({ carryForward: next }),
    });
    setUser(res.user);
    bumpRefresh();
    pushToast({
      title: next ? 'Carry-Forward Enabled' : 'Carry-Forward Disabled',
      message: next
        ? 'Unused daily balance now rolls forward into today’s allowance.'
        : 'Daily allowance resets strictly to Monthly Income / 30.',
      kind: 'info',
    });
  };

  const startNewCycle = async () => {
    await apiRequest('/api/budget/new-cycle', { method: 'POST' });
    bumpRefresh();
    pushToast({
      title: 'New Cycle Started',
      message: 'A fresh 30-day cycle is active. Previous history preserved.',
      kind: 'info',
    });
  };

  const dailyBudget = metrics?.todayAllowance ?? user?.dailyBudget ?? 0;
  const todaySpent = metrics?.todaySpent ?? 0;
  const over = todaySpent > dailyBudget;

  return (
    <div className="space-y-6">
      {/* Morning & Night Briefing Cards (Zero Emojis) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ScrollReveal>
          <div className="brutal-card p-6 h-full">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 border-2 flex items-center justify-center" style={{ backgroundColor: '#25D162', color: '#1D1D1D', borderColor: 'var(--border)' }}>
                <Sun size={20} strokeWidth={2.5} />
              </div>
              <div>
                <div className="text-[10px] font-mono-num uppercase tracking-widest" style={{ color: '#25D162' }}>
                  12:00 AM Reset Briefing
                </div>
                <h3 className="text-base font-bold uppercase m-0">Morning Allowance</h3>
              </div>
            </div>
            <p className="text-sm leading-relaxed">
              Your daily income budget is{' '}
              <span className="font-mono-num font-bold" style={{ color: '#25D162' }}>
                {formatMoney(dailyBudget, currency, true)}
              </span>
              . Spend wisely, save consistently, and stay in control.
            </p>
            {metrics?.carryForwardDelta !== 0 && metrics?.cycle.carryForwardEnabled && (
              <div className="mt-3 text-xs font-mono-num p-2.5 border-2" style={{ borderColor: '#25D162', backgroundColor: 'var(--bg)' }}>
                Carry-forward adjustment: {metrics.carryForwardDelta >= 0 ? '+' : ''}
                {formatMoney(metrics.carryForwardDelta, currency)}
              </div>
            )}
          </div>
        </ScrollReveal>

        <ScrollReveal delay={0.05}>
          <div className={`brutal-card p-6 h-full ${over ? 'brutal-hazard' : ''}`}>
            <div className="p-1" style={{ backgroundColor: over ? 'var(--surface)' : 'transparent' }}>
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 border-2 flex items-center justify-center" style={{ backgroundColor: 'var(--fg)', color: 'var(--bg)', borderColor: 'var(--border)' }}>
                  <Moon size={20} strokeWidth={2.5} />
                </div>
                <div>
                  <div className="text-[10px] font-mono-num uppercase tracking-widest" style={{ color: 'var(--fg-muted)' }}>
                    End-of-Day Summary
                  </div>
                  <h3 className="text-base font-bold uppercase m-0">Night Financial Report</h3>
                </div>
              </div>
              <div className="space-y-1.5 font-mono-num text-xs">
                <div className="flex justify-between">
                  <span style={{ color: 'var(--fg-muted)' }}>Daily budget:</span>
                  <span className="font-bold">{formatMoney(dailyBudget, currency)}</span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: 'var(--fg-muted)' }}>Total expenditure:</span>
                  <span className="font-bold">{formatMoney(todaySpent, currency)}</span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: 'var(--fg-muted)' }}>{over ? 'Budget exceeded by:' : 'Remaining today:'}</span>
                  <span className="font-bold" style={{ color: over ? 'var(--fg)' : '#25D162' }}>
                    {formatMoney(Math.abs(dailyBudget - todaySpent), currency)}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t-2" style={{ borderColor: 'var(--border-muted)' }}>
                  <span style={{ color: 'var(--fg-muted)' }}>Discipline score today:</span>
                  <span className="font-bold" style={{ color: '#25D162' }}>
                    {data?.todayScore?.score !== null && data?.todayScore?.score !== undefined
                      ? `${data.todayScore.score}/100`
                      : 'Awaiting Data'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </ScrollReveal>
      </div>

      {/* 30-Day Cycle Config */}
      <ScrollReveal>
        <div className="brutal-card p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={updateIncome} className="space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-widest m-0">Update Monthly Income</h3>
            <p className="text-xs m-0" style={{ color: 'var(--fg-muted)' }}>
              Recalculates your active cycle allowance without duplicating income or erasing past entries.
            </p>
            <div className="flex gap-2">
              <input
                type="number"
                min="1"
                className="brutal-input font-mono-num"
                value={incomeInput}
                onChange={(e) => setIncomeInput(e.target.value)}
                required
              />
              <button type="submit" disabled={saving} className="brutal-btn brutal-btn-primary shrink-0">
                Save
              </button>
            </div>
            <div className="text-xs font-mono-num" style={{ color: '#25D162' }}>
              Formula: {formatMoney(Number(incomeInput) || 0, currency)} / 30 ={' '}
              {formatMoney((Number(incomeInput) || 0) / 30, currency, true)} / day
            </div>
          </form>

          <div className="space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-widest m-0">Cycle Controls</h3>
            <div className="p-4 border-2 flex items-center justify-between gap-4" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}>
              <div>
                <div className="text-xs font-bold uppercase">Daily Carry-Forward</div>
                <div className="text-[11px] mt-0.5" style={{ color: 'var(--fg-muted)' }}>
                  Roll unused prior-day allowance into today’s limit
                </div>
              </div>
              <button
                type="button"
                onClick={toggleCarryForward}
                className="brutal-btn py-1.5 px-3 text-[11px] shrink-0"
                style={{
                  backgroundColor: metrics?.cycle.carryForwardEnabled ? '#25D162' : 'var(--surface)',
                  color: metrics?.cycle.carryForwardEnabled ? '#1D1D1D' : 'var(--fg)',
                }}
              >
                {metrics?.cycle.carryForwardEnabled ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <div className="text-xs font-mono-num" style={{ color: 'var(--fg-muted)' }}>
                Active: Day {metrics?.cycle.dayIndex ?? 1} of 30 ({metrics?.cycle.startDate} to {metrics?.cycle.endDate})
              </div>
              <button type="button" onClick={startNewCycle} className="brutal-btn py-1.5 px-3 text-[11px]">
                <RefreshCw size={13} /> New Cycle
              </button>
            </div>
          </div>
        </div>
      </ScrollReveal>

      {/* Previous Cycle History */}
      <ScrollReveal>
        <div className="brutal-card p-6">
          <div className="flex items-center gap-2 mb-4">
            <History size={16} style={{ color: '#25D162' }} />
            <h3 className="text-sm font-bold uppercase tracking-widest m-0">30-Day Cycle History</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b-2 text-[10px] font-mono-num uppercase tracking-widest" style={{ borderColor: 'var(--border)', color: 'var(--fg-muted)' }}>
                  <th className="py-2 pr-4">Date Range</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Income</th>
                  <th className="py-2 pr-4">Daily</th>
                  <th className="py-2 pr-4">Spent</th>
                  <th className="py-2 text-right">Remaining</th>
                </tr>
              </thead>
              <tbody>
                {(data?.history || []).map((c: any) => (
                  <tr key={c.id} className="border-b font-mono-num" style={{ borderColor: 'var(--border-muted)' }}>
                    <td className="py-3 pr-4">{c.startDate} → {c.endDate}</td>
                    <td className="py-3 pr-4">
                      <span className={`brutal-tag ${c.status === 'active' ? 'brutal-tag-green' : ''}`}>
                        {c.status}
                      </span>
                    </td>
                    <td className="py-3 pr-4">{formatMoney(c.monthlyIncome, currency)}</td>
                    <td className="py-3 pr-4">{formatMoney(c.dailyBudget, currency)}</td>
                    <td className="py-3 pr-4">{formatMoney(c.totalSpent, currency)}</td>
                    <td className="py-3 text-right font-bold" style={{ color: c.remaining >= 0 ? '#25D162' : 'var(--fg)' }}>
                      {formatMoney(c.remaining, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </ScrollReveal>
    </div>
  );
}
