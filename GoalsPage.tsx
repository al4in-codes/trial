import { useEffect, useState } from 'react';
import { Award, Flame, Plus, Target, Trash2 } from 'lucide-react';
import { apiRequest } from '../api';
import { SavingsGoal, StreakInfo } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { ScrollReveal } from '../components/ScrollReveal';
import { Modal } from '../components/Modal';
import { formatMoney, GOAL_CATEGORIES } from '../utils/format';

export function GoalsPage() {
  const { user } = useAuth();
  const { refreshKey, bumpRefresh, pushToast } = useData();
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [streak, setStreak] = useState<StreakInfo | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState(GOAL_CATEGORIES[0]);
  const [targetAmount, setTargetAmount] = useState('');
  const [targetDate, setTargetDate] = useState('');

  const [contribGoal, setContribGoal] = useState<SavingsGoal | null>(null);
  const [contribAmount, setContribAmount] = useState('');
  const [contribNote, setContribNote] = useState('');

  useEffect(() => {
    apiRequest<{ goals: SavingsGoal[]; streak: StreakInfo }>('/api/goals')
      .then((res) => {
        setGoals(res.goals);
        setStreak(res.streak);
      })
      .catch(() => {});
  }, [refreshKey]);

  const currency = user?.currency || 'INR';

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/goals', {
      method: 'POST',
      body: JSON.stringify({
        name: name.trim(),
        category,
        targetAmount: Number(targetAmount),
        targetDate,
      }),
    });
    setName('');
    setTargetAmount('');
    setTargetDate('');
    setCreateOpen(false);
    pushToast({ title: 'Goal Created', message: 'Savings target added to your vault.', kind: 'income' });
    bumpRefresh();
  };

  const handleContribute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contribGoal) return;
    await apiRequest(`/api/goals/${contribGoal.id}/contribute`, {
      method: 'POST',
      body: JSON.stringify({ amount: Number(contribAmount), note: contribNote.trim() }),
    });
    setContribGoal(null);
    setContribAmount('');
    setContribNote('');
    pushToast({ title: 'Contribution Added', message: 'Progress bar updated.', kind: 'income' });
    bumpRefresh();
  };

  const handleDelete = async (id: number) => {
    await apiRequest(`/api/goals/${id}`, { method: 'DELETE' });
    bumpRefresh();
  };

  return (
    <div className="space-y-6">
      {/* No-Spend Challenge & Streak Header */}
      <ScrollReveal>
        <div className="brutal-card p-6 grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 border-2 flex items-center justify-center shrink-0" style={{ backgroundColor: '#25D162', color: '#1D1D1D', borderColor: 'var(--border)' }}>
              <Flame size={24} strokeWidth={2.5} />
            </div>
            <div>
              <div className="text-[10px] font-mono-num uppercase tracking-widest" style={{ color: 'var(--fg-muted)' }}>
                Current No-Spend Streak
              </div>
              <div className="font-mono-num text-3xl font-bold" style={{ color: '#25D162' }}>
                {streak?.currentStreak ?? 0} DAYS
              </div>
            </div>
          </div>
          <div className="font-mono-num text-xs space-y-1">
            <div>BEST STREAK: <span className="font-bold">{streak?.longestStreak ?? 0} DAYS</span></div>
            <div>NO-SPEND THIS CYCLE: <span className="font-bold">{streak?.noSpendDaysThisCycle ?? 0} DAYS</span></div>
          </div>
          <div className="flex md:justify-end">
            <button type="button" onClick={() => setCreateOpen(true)} className="brutal-btn brutal-btn-primary">
              <Plus size={16} strokeWidth={3} /> New Savings Goal
            </button>
          </div>
        </div>
      </ScrollReveal>

      {/* Goals Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {goals.length === 0 ? (
          <div className="md:col-span-2 brutal-card p-12 text-center">
            <Target size={32} className="mx-auto mb-3 opacity-50" />
            <div className="text-sm font-bold uppercase tracking-wider">No Savings Goals Yet</div>
            <p className="text-xs mt-1" style={{ color: 'var(--fg-muted)' }}>
              Create targets like Emergency Fund, New Smartphone, Vacation, Vehicle, or Education.
            </p>
            <button type="button" onClick={() => setCreateOpen(true)} className="brutal-btn brutal-btn-primary mt-4">
              <Plus size={15} strokeWidth={3} /> Create First Goal
            </button>
          </div>
        ) : (
          goals.map((g, i) => {
            const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100)) : 0;
            return (
              <ScrollReveal key={g.id} delay={i * 0.04}>
                <div className="brutal-card p-6 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="brutal-tag brutal-tag-green mb-2">{g.category}</span>
                      <h3 className="text-lg font-bold m-0">{g.name}</h3>
                      {g.targetDate && (
                        <div className="text-[11px] font-mono-num mt-1" style={{ color: 'var(--fg-muted)' }}>
                          Target: {g.targetDate}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(g.id)}
                      className="p-1.5 border-2 cursor-pointer"
                      style={{ borderColor: 'var(--border)', color: 'var(--fg)' }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  <div>
                    <div className="flex justify-between font-mono-num text-xs mb-1.5">
                      <span className="font-bold" style={{ color: '#25D162' }}>
                        {formatMoney(g.currentAmount, currency)}
                      </span>
                      <span>
                        {formatMoney(g.targetAmount, currency)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-5 w-full border-2" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}>
                      <div className="h-full transition-all duration-500" style={{ width: `${pct}%`, backgroundColor: '#25D162' }} />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setContribGoal(g)}
                    className="brutal-btn brutal-btn-primary w-full py-2"
                  >
                    <Plus size={14} strokeWidth={3} /> Add Contribution
                  </button>
                </div>
              </ScrollReveal>
            );
          })
        )}
      </div>

      {/* Achievement Badges */}
      <ScrollReveal>
        <div className="brutal-card p-6">
          <div className="flex items-center gap-2 mb-4">
            <Award size={18} style={{ color: '#25D162' }} />
            <h3 className="text-sm font-bold uppercase tracking-widest m-0">Discipline Badges</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {(streak?.badges || []).map((b) => (
              <div
                key={b.id}
                className="p-4 border-2"
                style={{
                  borderColor: b.unlocked ? '#25D162' : 'var(--border-muted)',
                  backgroundColor: b.unlocked ? 'var(--bg)' : 'transparent',
                  opacity: b.unlocked ? 1 : 0.55,
                }}
              >
                <div className="flex items-center justify-between mb-2">
                  <Award size={18} style={{ color: b.unlocked ? '#25D162' : 'var(--fg-muted)' }} />
                  <span className={`brutal-tag text-[9px] ${b.unlocked ? 'brutal-tag-green' : ''}`}>
                    {b.unlocked ? 'UNLOCKED' : 'LOCKED'}
                  </span>
                </div>
                <div className="text-xs font-bold uppercase">{b.title}</div>
                <div className="text-[11px] mt-1" style={{ color: 'var(--fg-muted)' }}>{b.description}</div>
              </div>
            ))}
          </div>
        </div>
      </ScrollReveal>

      {/* Create Goal Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Savings Goal">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5">Goal Name</label>
            <input className="brutal-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Emergency Reserve" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5">Category</label>
              <select className="brutal-input" value={category} onChange={(e) => setCategory(e.target.value)}>
                {GOAL_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5">Target Amount</label>
              <input type="number" min="1" className="brutal-input font-mono-num" value={targetAmount} onChange={(e) => setTargetAmount(e.target.value)} required />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5">Target Date (Optional)</label>
            <input type="date" className="brutal-input font-mono-num" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="brutal-btn" onClick={() => setCreateOpen(false)}>Cancel</button>
            <button type="submit" className="brutal-btn brutal-btn-primary">Create Goal</button>
          </div>
        </form>
      </Modal>

      {/* Contribute Modal */}
      <Modal open={Boolean(contribGoal)} onClose={() => setContribGoal(null)} title={`Fund: ${contribGoal?.name || ''}`}>
        <form onSubmit={handleContribute} className="space-y-4">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5">Contribution Amount</label>
            <input type="number" min="1" className="brutal-input font-mono-num" value={contribAmount} onChange={(e) => setContribAmount(e.target.value)} required />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5">Note (Optional)</label>
            <input className="brutal-input" value={contribNote} onChange={(e) => setContribNote(e.target.value)} placeholder="Monthly set-aside" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="brutal-btn" onClick={() => setContribGoal(null)}>Cancel</button>
            <button type="submit" className="brutal-btn brutal-btn-primary">Add Funds</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
