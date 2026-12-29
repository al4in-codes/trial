import { useState } from 'react';
import { Bell, KeyRound, Lock, RotateCcw, Save, ShieldAlert, Trash2, User } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { ThemeToggle } from '../components/ThemeToggle';
import { ScrollReveal } from '../components/ScrollReveal';
import { apiRequest, clearStoredToken } from '../api';
import { CURRENCIES } from '../utils/format';

export function SettingsPage() {
  const { user, setUser, refreshStatus } = useAuth();
  const { bumpRefresh, pushToast } = useData();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [monthlyIncome, setMonthlyIncome] = useState(String(user?.monthlyIncome || ''));
  const [currency, setCurrency] = useState(user?.currency || 'INR');
  const [carryForward, setCarryForward] = useState(Boolean(user?.carryForward));

  const [notif, setNotif] = useState(
    user?.notifications || {
      morning: true,
      expense: true,
      warningPct: 80,
      overspend: true,
      night: true,
      largeAmount: 2500,
      duplicate: true,
      unusual: true,
    }
  );

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRecoveryKey, setNewRecoveryKey] = useState('');

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        fullName: fullName.trim(),
        monthlyIncome: Number(monthlyIncome),
        currency,
        carryForward,
        notifications: notif,
      }),
    });
    setUser(res.user);
    bumpRefresh();
    pushToast({ title: 'Settings Saved', message: 'Profile and preferences updated.', kind: 'income' });
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/settings/password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      pushToast({ title: 'Password Updated', message: 'Vault password changed successfully.', kind: 'income' });
    } catch (err: any) {
      pushToast({ title: 'Update Failed', message: err.message, kind: 'warning' });
    }
  };

  const regenKey = async () => {
    const res = await apiRequest<{ recoveryKey: string }>('/api/settings/recovery-key', { method: 'POST' });
    setNewRecoveryKey(res.recoveryKey);
    pushToast({ title: 'Recovery Key Rotated', message: 'Store the new key securely.', kind: 'warning' });
  };

  const resetLedger = async () => {
    if (!window.confirm('Delete all transactions, goals, calendar events, and alerts? Your account stays intact.')) return;
    await apiRequest('/api/settings/reset-data', { method: 'POST' });
    bumpRefresh();
    pushToast({ title: 'Ledger Cleared', message: 'Fresh empty state restored.', kind: 'info' });
  };

  const deleteVault = async () => {
    if (!window.confirm('PERMANENTLY delete your single account and all stored data?')) return;
    await apiRequest('/api/settings/account', { method: 'DELETE' });
    clearStoredToken();
    setUser(null);
    await refreshStatus();
  };

  return (
    <div className="space-y-6">
      {/* Theme Appearance Card */}
      <ScrollReveal>
        <div className="brutal-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-widest m-0">Appearance & Theme</h3>
            <p className="text-xs mt-1 m-0" style={{ color: 'var(--fg-muted)' }}>
              Strict 4-color palette (#25D162, #2B2B2B, #1D1D1D, #FFFFFF) with cosmic backdrop
            </p>
          </div>
          <ThemeToggle />
        </div>
      </ScrollReveal>

      {/* Profile & Notification Form */}
      <ScrollReveal>
        <form onSubmit={saveProfile} className="brutal-card p-6 space-y-6">
          <div className="flex items-center gap-2 border-b-2 pb-3" style={{ borderColor: 'var(--border)' }}>
            <User size={16} style={{ color: '#25D162' }} />
            <h3 className="text-sm font-bold uppercase tracking-widest m-0">Profile & Budget Engine</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5">Full Name</label>
              <input className="brutal-input" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5">Monthly Income</label>
              <input type="number" min="1" className="brutal-input font-mono-num" value={monthlyIncome} onChange={(e) => setMonthlyIncome(e.target.value)} required />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5">Currency</label>
              <select className="brutal-input font-mono-num" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>

          <label className="flex items-center gap-3 cursor-pointer text-xs font-bold uppercase">
            <input type="checkbox" className="brutal-checkbox" checked={carryForward} onChange={(e) => setCarryForward(e.target.checked)} />
            Enable Daily Allowance Carry-Forward
          </label>

          <div className="flex items-center gap-2 border-b-2 pb-3 pt-2" style={{ borderColor: 'var(--border)' }}>
            <Bell size={16} style={{ color: '#25D162' }} />
            <h3 className="text-sm font-bold uppercase tracking-widest m-0">Smart Notification Preferences</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {[
              { key: 'morning', label: 'Morning Allowance Briefing' },
              { key: 'expense', label: 'Instant Expense Alert' },
              { key: 'overspend', label: 'Daily Overspend Alert' },
              { key: 'night', label: 'Night Financial Report' },
              { key: 'duplicate', label: 'Duplicate Payment Detection' },
              { key: 'unusual', label: 'Unusual Category Spend Alert' },
            ].map((item) => (
              <label key={item.key} className="flex items-center gap-3 p-3 border-2 cursor-pointer" style={{ borderColor: 'var(--border-muted)', backgroundColor: 'var(--bg)' }}>
                <input
                  type="checkbox"
                  className="brutal-checkbox"
                  checked={Boolean((notif as any)[item.key])}
                  onChange={(e) => setNotif((prev) => ({ ...prev, [item.key]: e.target.checked }))}
                />
                <span className="font-bold uppercase tracking-wider text-[11px]">{item.label}</span>
              </label>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5">Budget Warning Threshold (%)</label>
              <input
                type="number"
                min="20"
                max="99"
                className="brutal-input font-mono-num"
                value={notif.warningPct}
                onChange={(e) => setNotif((prev) => ({ ...prev, warningPct: Number(e.target.value) }))}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5">Large Payment Threshold</label>
              <input
                type="number"
                min="0"
                className="brutal-input font-mono-num"
                value={notif.largeAmount}
                onChange={(e) => setNotif((prev) => ({ ...prev, largeAmount: Number(e.target.value) }))}
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button type="submit" className="brutal-btn brutal-btn-primary">
              <Save size={15} /> Save All Settings
            </button>
          </div>
        </form>
      </ScrollReveal>

      {/* Security & Recovery */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ScrollReveal>
          <form onSubmit={changePassword} className="brutal-card p-6 space-y-4 h-full">
            <div className="flex items-center gap-2">
              <Lock size={16} style={{ color: '#25D162' }} />
              <h3 className="text-sm font-bold uppercase tracking-widest m-0">Change Password</h3>
            </div>
            <input type="password" className="brutal-input" placeholder="Current password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
            <input type="password" className="brutal-input" placeholder="New password (min 6 chars)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
            <button type="submit" className="brutal-btn brutal-btn-primary">Update Password</button>
          </form>
        </ScrollReveal>

        <ScrollReveal delay={0.05}>
          <div className="brutal-card p-6 space-y-4 h-full flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <KeyRound size={16} style={{ color: '#25D162' }} />
                <h3 className="text-sm font-bold uppercase tracking-widest m-0">Recovery Key</h3>
              </div>
              <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                Rotate your one-time recovery key used on the Forgot Password screen.
              </p>
              {newRecoveryKey && (
                <div className="p-3 border-2 font-mono-num font-bold text-sm" style={{ borderColor: '#25D162', color: '#25D162', backgroundColor: 'var(--bg)' }}>
                  {newRecoveryKey}
                </div>
              )}
            </div>
            <button type="button" onClick={regenKey} className="brutal-btn self-start">
              <KeyRound size={14} /> Regenerate Key
            </button>
          </div>
        </ScrollReveal>
      </div>

      {/* Danger Zone */}
      <ScrollReveal>
        <div className="brutal-card p-6 space-y-4 brutal-hazard">
          <div className="p-4 border-2 space-y-4" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
            <div className="flex items-center gap-2">
              <ShieldAlert size={18} style={{ color: '#25D162' }} />
              <h3 className="text-sm font-bold uppercase tracking-widest m-0">Data Controls</h3>
            </div>
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={resetLedger} className="brutal-btn">
                <RotateCcw size={14} /> Clear All Ledger Data
              </button>
              <button type="button" onClick={deleteVault} className="brutal-btn brutal-btn-inverted">
                <Trash2 size={14} /> Delete Vault Account
              </button>
            </div>
          </div>
        </div>
      </ScrollReveal>
    </div>
  );
}
