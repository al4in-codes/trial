import { useEffect, useState } from 'react';
import { CheckCircle2, Info, ShieldCheck } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiRequest } from '../api';
import { ScoreSummary } from '../types';
import { useData } from '../contexts/DataContext';
import { useTheme } from '../contexts/ThemeContext';
import { ScrollReveal } from '../components/ScrollReveal';

export function ScorePage() {
  const { refreshKey } = useData();
  const { theme } = useTheme();
  const [data, setData] = useState<ScoreSummary | null>(null);

  useEffect(() => {
    apiRequest<ScoreSummary>('/api/score').then(setData).catch(() => {});
  }, [refreshKey]);

  const isDark = theme === 'dark';
  const fg = isDark ? '#FFFFFF' : '#1D1D1D';
  const grid = isDark ? 'rgba(255,255,255,0.14)' : 'rgba(29,29,29,0.14)';
  const dailyScore = data?.daily.score;

  return (
    <div className="space-y-6">
      {/* Top Trio: Daily / Weekly / Monthly */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <ScrollReveal>
          <div className="brutal-card p-6 h-full">
            <div className="text-[10px] font-mono-num uppercase tracking-widest" style={{ color: '#25D162' }}>
              Today's Spentra Score
            </div>
            <div className="font-mono-num text-5xl font-bold mt-3" style={{ color: '#25D162' }}>
              {dailyScore !== null && dailyScore !== undefined ? dailyScore : '--'}
              <span className="text-lg opacity-60">/100</span>
            </div>
            <div className="text-xs font-bold uppercase mt-2">{data?.daily.rating || 'Awaiting Data'}</div>
          </div>
        </ScrollReveal>
        <ScrollReveal delay={0.05}>
          <div className="brutal-card p-6 h-full">
            <div className="text-[10px] font-mono-num uppercase tracking-widest" style={{ color: 'var(--fg-muted)' }}>
              7-Day Rolling Score
            </div>
            <div className="font-mono-num text-5xl font-bold mt-3">
              {data?.weekly ? data.weekly.score : '--'}
              <span className="text-lg opacity-60">/100</span>
            </div>
            <div className="text-xs font-bold uppercase mt-2" style={{ color: 'var(--fg-muted)' }}>
              {data?.weekly?.rating || 'No 7-Day History Yet'}
            </div>
          </div>
        </ScrollReveal>
        <ScrollReveal delay={0.1}>
          <div className="brutal-card p-6 h-full">
            <div className="text-[10px] font-mono-num uppercase tracking-widest" style={{ color: 'var(--fg-muted)' }}>
              Monthly Cycle Score
            </div>
            <div className="font-mono-num text-5xl font-bold mt-3">
              {data?.monthly ? data.monthly.score : '--'}
              <span className="text-lg opacity-60">/100</span>
            </div>
            <div className="text-xs font-bold uppercase mt-2" style={{ color: 'var(--fg-muted)' }}>
              {data?.monthly?.rating || 'No Monthly History Yet'}
            </div>
          </div>
        </ScrollReveal>
      </div>

      {/* Essential-expense protection note */}
      <div className="border-2 p-4 flex items-start gap-3 text-xs" style={{ borderColor: '#25D162', backgroundColor: 'var(--surface)' }}>
        <Info size={16} className="shrink-0 mt-0.5" style={{ color: '#25D162' }} />
        <div>
          <span className="font-bold uppercase tracking-wider">Transparent Non-Punitive Scoring:</span>{' '}
          Essential spending (Groceries, Healthcare, Education, Bills & Utilities, Transportation) is
          protected from harsh daily overspend penalties.
        </div>
      </div>

      {/* Factors & Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <ScrollReveal className="lg:col-span-7">
          <div className="brutal-card p-6 h-full">
            <div className="flex items-center gap-2 mb-4">
              <ShieldCheck size={16} style={{ color: '#25D162' }} />
              <h3 className="text-sm font-bold uppercase tracking-widest m-0">Score Breakdown Rubric</h3>
            </div>
            {!data?.hasData ? (
              <div className="border-2 border-dashed p-10 text-center text-xs" style={{ borderColor: 'var(--border-muted)', color: 'var(--fg-muted)' }}>
                Record payments to activate live factor scoring.
              </div>
            ) : (
              <div className="space-y-4">
                {data.daily.factors.map((f) => (
                  <div key={f.key}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-bold uppercase">{f.label}</span>
                      <span className="font-mono-num font-bold" style={{ color: '#25D162' }}>
                        {f.earned} / {f.max}
                      </span>
                    </div>
                    <div className="h-4 border-2" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}>
                      <div
                        className="h-full transition-all duration-500"
                        style={{ width: `${(f.earned / f.max) * 100}%`, backgroundColor: '#25D162' }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </ScrollReveal>

        <ScrollReveal delay={0.05} className="lg:col-span-5">
          <div className="brutal-card p-6 h-full">
            <h3 className="text-sm font-bold uppercase tracking-widest m-0 mb-4">Guidance</h3>
            <div className="space-y-3">
              {(data?.daily.recommendations || []).map((rec, i) => (
                <div key={i} className="p-3 border-2 flex items-start gap-2.5 text-xs" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}>
                  <CheckCircle2 size={15} className="shrink-0 mt-0.5" style={{ color: '#25D162' }} />
                  <span className="leading-relaxed">{rec}</span>
                </div>
              ))}
            </div>
            <div className="mt-5 pt-4 border-t-2 font-mono-num text-[10px] space-y-1 uppercase" style={{ borderColor: 'var(--border-muted)', color: 'var(--fg-muted)' }}>
              <div>90–100: Excellent Financial Discipline</div>
              <div>75–89: Great Financial Management</div>
              <div>60–74: Good, But Can Improve</div>
              <div>40–59: Spending Needs Attention</div>
              <div>0–39: Financial Habits Need Improvement</div>
            </div>
          </div>
        </ScrollReveal>
      </div>

      {/* History Chart */}
      <ScrollReveal>
        <div className="brutal-card p-6">
          <h3 className="text-sm font-bold uppercase tracking-widest m-0 mb-4">Discipline Score History</h3>
          {!data?.history || data.history.length === 0 ? (
            <div className="border-2 border-dashed p-10 text-center text-xs" style={{ borderColor: 'var(--border-muted)', color: 'var(--fg-muted)' }}>
              Daily history chart activates once transactions exist in the active cycle.
            </div>
          ) : (
            <div className="h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.history}>
                  <CartesianGrid stroke={grid} strokeDasharray="4 4" />
                  <XAxis dataKey="date" stroke={fg} tick={{ fontSize: 10, fontFamily: 'Space Mono' }} />
                  <YAxis domain={[0, 100]} stroke={fg} tick={{ fontSize: 10, fontFamily: 'Space Mono' }} />
                  <Tooltip />
                  <Line type="linear" dataKey="score" stroke="#25D162" strokeWidth={3} dot={{ fill: '#25D162', r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </ScrollReveal>
    </div>
  );
}
