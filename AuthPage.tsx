import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  KeyRound,
  Lock,
  ShieldCheck,
  Terminal,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { ThemeToggle } from '../components/ThemeToggle';
import { CURRENCIES, formatMoney } from '../utils/format';
import { apiRequest, isStaticMode } from '../api';
import { Modal } from '../components/Modal';

export function AuthPage() {
  const { configured, hintEmail, setupAccount, login } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState(hintEmail || '');
  const [password, setPassword] = useState('');
  const [monthlyIncome, setMonthlyIncome] = useState('100000');
  const [currency, setCurrency] = useState('INR');
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [recoverOpen, setRecoverOpen] = useState(false);
  const [recEmail, setRecEmail] = useState(hintEmail || '');
  const [recKey, setRecKey] = useState('');
  const [recNewPass, setRecNewPass] = useState('');
  const [recStatus, setRecStatus] = useState<{ ok?: boolean; msg: string; nextKey?: string } | null>(null);

  const previewDaily = (() => {
    const n = Number(monthlyIncome);
    return Number.isFinite(n) && n > 0 ? n / 30 : 0;
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (!configured) {
        await setupAccount({
          fullName: fullName.trim(),
          email: email.trim(),
          password,
          monthlyIncome: Number(monthlyIncome),
          currency,
        });
      } else {
        await login(email.trim(), password, rememberMe);
      }
    } catch (err: any) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecStatus(null);
    try {
      const res = await apiRequest<{ ok: boolean; recoveryKey: string }>('/api/auth/recover', {
        method: 'POST',
        body: JSON.stringify({
          email: recEmail.trim(),
          recoveryKey: recKey.trim(),
          newPassword: recNewPass,
        }),
      });
      setRecStatus({
        ok: true,
        msg: 'Password reset. Save your new recovery key below and sign in.',
        nextKey: res.recoveryKey,
      });
    } catch (err: any) {
      setRecStatus({ ok: false, msg: err.message || 'Recovery failed.' });
    }
  };

  return (
    <div className="relative z-10 min-h-screen flex flex-col">
      {/* Top Bar */}
      <header className="flex items-center justify-between px-6 lg:px-10 h-16 border-b-2" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}>
        <div className="flex items-center gap-3">
          <div
            className="w-9 h-9 flex items-center justify-center border-2"
            style={{ backgroundColor: '#25D162', borderColor: 'var(--border)', color: '#1D1D1D', boxShadow: '3px 3px 0px var(--border)' }}
          >
            <Activity size={20} strokeWidth={3} />
          </div>
          <span className="font-bold text-lg tracking-[0.16em]">SPENTRA</span>
        </div>
        <ThemeToggle />
      </header>

      {/* Main Split Screen */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-[1060px] grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Cosmic Brutalist Spec Panel */}
          <motion.section
            initial={{ opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6 brutal-card p-6 sm:p-8 flex flex-col justify-between relative overflow-hidden"
          >
            <div>
              <div className="flex items-center gap-2 mb-6">
                <span className="brutal-tag brutal-tag-green">
                  <Terminal size={11} strokeWidth={2.5} /> Single-Vault Edition
                </span>
                <span className="brutal-tag font-mono-num">
                  {configured ? 'VAULT LOCKED' : 'FIRST-RUN SETUP'}
                </span>
              </div>

              <h1 className="text-4xl sm:text-5xl font-bold uppercase tracking-tight leading-[1.02] m-0">
                Know Your Money.
                <br />
                <span style={{ color: '#25D162' }}>Own Your Future.</span>
              </h1>

              <p className="text-sm mt-5 leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                Your monthly income divides into a live daily spending allowance. Every recorded
                payment updates your remaining balance, categorizes automatically, and scores your
                financial discipline without pre-loaded noise.
              </p>

              {/* Live Formula Box */}
              <div
                className="mt-7 p-4 border-2 font-mono-num text-xs space-y-2"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}
              >
                <div className="flex items-center justify-between">
                  <span style={{ color: 'var(--fg-muted)' }}>CYCLE DURATION</span>
                  <span className="font-bold">30 DAYS</span>
                </div>
                <div className="flex items-center justify-between">
                  <span style={{ color: 'var(--fg-muted)' }}>ALLOWANCE FORMULA</span>
                  <span className="font-bold" style={{ color: '#25D162' }}>INCOME / 30</span>
                </div>
                {!configured && previewDaily > 0 && (
                  <div className="flex items-center justify-between pt-2 border-t-2" style={{ borderColor: 'var(--border-muted)' }}>
                    <span style={{ color: 'var(--fg-muted)' }}>YOUR DAILY BUDGET</span>
                    <span className="font-bold text-base" style={{ color: '#25D162' }}>
                      {formatMoney(previewDaily, currency, true)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-8 pt-4 border-t-2 flex items-center justify-between gap-3 text-[11px] font-mono-num uppercase" style={{ borderColor: 'var(--border-muted)', color: 'var(--fg-muted)' }}>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck size={14} style={{ color: '#25D162' }} /> {isStaticMode() ? 'Browser Local Vault' : 'Local SQLite Vault'}
              </span>
              <span>One Account Only</span>
            </div>
          </motion.section>

          {/* Right Form Panel */}
          <motion.section
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.45, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6 brutal-card p-6 sm:p-8 flex flex-col justify-center"
          >
            <div className="flex items-center gap-3 mb-6">
              <div
                className="w-10 h-10 flex items-center justify-center border-2"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)', color: '#25D162' }}
              >
                {configured ? <Lock size={18} strokeWidth={2.5} /> : <UserPlus size={18} strokeWidth={2.5} />}
              </div>
              <div>
                <h2 className="text-xl font-bold uppercase tracking-wider m-0">
                  {configured ? 'Sign In' : 'Initialize Account'}
                </h2>
                <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--fg-muted)' }}>
                  {configured
                    ? 'Enter your credentials to unlock your private ledger.'
                    : 'Create your single personal vault. Additional accounts are disabled.'}
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {!configured && (
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5" style={{ color: 'var(--fg-muted)' }}>
                    Full Name
                  </label>
                  <input
                    type="text"
                    className="brutal-input"
                    placeholder="Alex Sharma"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5" style={{ color: 'var(--fg-muted)' }}>
                  Email Address
                </label>
                <input
                  type="email"
                  className="brutal-input"
                  placeholder="you@domain.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5" style={{ color: 'var(--fg-muted)' }}>
                  Password
                </label>
                <input
                  type="password"
                  className="brutal-input"
                  placeholder={configured ? 'Enter password' : 'Minimum 6 characters'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>

              {!configured && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5" style={{ color: 'var(--fg-muted)' }}>
                      Monthly Income
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      className="brutal-input font-mono-num"
                      value={monthlyIncome}
                      onChange={(e) => setMonthlyIncome(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5" style={{ color: 'var(--fg-muted)' }}>
                      Currency
                    </label>
                    <select
                      className="brutal-input font-mono-num"
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                    >
                      {CURRENCIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {configured && (
                <div className="flex items-center justify-between gap-2 text-xs">
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none font-medium">
                    <input
                      type="checkbox"
                      className="brutal-checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                    />
                    Remember Me
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setRecEmail(email || hintEmail || '');
                      setRecStatus(null);
                      setRecoverOpen(true);
                    }}
                    className="bg-transparent border-0 p-0 cursor-pointer font-bold uppercase tracking-wider text-[11px] underline underline-offset-4"
                    style={{ color: '#25D162' }}
                  >
                    Forgot Password?
                  </button>
                </div>
              )}

              {error && (
                <div className="border-2 p-3 text-xs font-bold uppercase tracking-wider brutal-hazard">
                  <span className="px-2 py-0.5" style={{ backgroundColor: 'var(--bg)', color: 'var(--fg)' }}>
                    {error}
                  </span>
                </div>
              )}

              <button type="submit" disabled={loading} className="brutal-btn brutal-btn-primary w-full py-3 mt-2">
                <span>{loading ? 'Processing...' : configured ? 'Unlock Vault' : 'Create Single Vault'}</span>
                <ArrowRight size={16} strokeWidth={2.5} />
              </button>
            </form>
          </motion.section>
        </div>
      </main>

      {/* Recovery Key Password Reset Modal */}
      <Modal
        open={recoverOpen}
        onClose={() => setRecoverOpen(false)}
        title="Reset Vault Password"
        subtitle="Use the one-time Recovery Key issued during vault initialization."
      >
        <form onSubmit={handleRecover} className="space-y-4">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5" style={{ color: 'var(--fg-muted)' }}>
              Account Email
            </label>
            <input
              type="email"
              className="brutal-input"
              value={recEmail}
              onChange={(e) => setRecEmail(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5" style={{ color: 'var(--fg-muted)' }}>
              Recovery Key
            </label>
            <input
              type="text"
              className="brutal-input font-mono-num uppercase"
              placeholder="SPT-XXXX-XXXX-XXXX-XXXX"
              value={recKey}
              onChange={(e) => setRecKey(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5" style={{ color: 'var(--fg-muted)' }}>
              New Password
            </label>
            <input
              type="password"
              className="brutal-input"
              placeholder="Minimum 6 characters"
              value={recNewPass}
              onChange={(e) => setRecNewPass(e.target.value)}
              required
            />
          </div>

          {recStatus && (
            <div
              className="border-2 p-3 text-xs space-y-2"
              style={{
                borderColor: recStatus.ok ? '#25D162' : 'var(--border)',
                backgroundColor: recStatus.ok ? 'var(--bg)' : 'var(--surface)',
              }}
            >
              <div className="font-bold uppercase tracking-wider">{recStatus.msg}</div>
              {recStatus.nextKey && (
                <div className="font-mono-num font-bold text-sm p-2 border-2 flex items-center gap-2" style={{ borderColor: '#25D162', color: '#25D162' }}>
                  <KeyRound size={15} /> {recStatus.nextKey}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button type="button" className="brutal-btn" onClick={() => setRecoverOpen(false)}>
              Close
            </button>
            <button type="submit" className="brutal-btn brutal-btn-primary">
              Reset Password
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
