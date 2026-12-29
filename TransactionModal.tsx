import { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, RotateCcw, Sparkles } from 'lucide-react';
import { Modal } from './Modal';
import { apiRequest } from '../api';
import { Transaction, TransactionType } from '../types';
import { currentTimeHHMM, EXPENSE_CATEGORIES, PAYMENT_METHODS, todayISO } from '../utils/format';
import { useData } from '../contexts/DataContext';

const TYPE_OPTIONS: { value: TransactionType; label: string; icon: any }[] = [
  { value: 'expense', label: 'Expense', icon: ArrowUpRight },
  { value: 'income', label: 'Income', icon: ArrowDownLeft },
  { value: 'refund', label: 'Refund', icon: RotateCcw },
  { value: 'reimbursement', label: 'Reimburse', icon: RotateCcw },
  { value: 'transfer', label: 'Self Transfer', icon: ArrowLeftRight },
];

export function TransactionModal({
  open,
  onClose,
  editing,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  editing?: Transaction | null;
  onSaved?: () => void;
}) {
  const { bumpRefresh, pushToast, loadNotifications } = useData();
  const [type, setType] = useState<TransactionType>('expense');
  const [merchant, setMerchant] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('auto');
  const [predictedCategory, setPredictedCategory] = useState('Uncategorized UPI Payment');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [accountLabel, setAccountLabel] = useState('Primary Account');
  const [reference, setReference] = useState('');
  const [txDate, setTxDate] = useState(todayISO());
  const [txTime, setTxTime] = useState(currentTimeHHMM());
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editing) {
      setType(editing.type);
      setMerchant(editing.merchant);
      setAmount(String(editing.amount));
      setCategory(editing.category);
      setPaymentMethod(editing.paymentMethod);
      setAccountLabel(editing.accountLabel);
      setReference(editing.reference);
      setTxDate(editing.txDate);
      setTxTime(editing.txTime);
      setNotes(editing.notes);
    } else {
      setType('expense');
      setMerchant('');
      setAmount('');
      setCategory('auto');
      setPaymentMethod('UPI');
      setAccountLabel('Primary Account');
      setReference('');
      setTxDate(todayISO());
      setTxTime(currentTimeHHMM());
      setNotes('');
      setPredictedCategory('Uncategorized UPI Payment');
    }
  }, [open, editing]);

  useEffect(() => {
    if (!open || editing) return;
    const handle = window.setTimeout(() => {
      apiRequest<{ category: string }>('/api/categories/predict', {
        method: 'POST',
        body: JSON.stringify({ merchant, type, paymentMethod }),
      })
        .then((res) => setPredictedCategory(res.category))
        .catch(() => {});
    }, 180);
    return () => window.clearTimeout(handle);
  }, [merchant, type, paymentMethod, open, editing]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const num = Number(amount);
    if (!merchant.trim()) {
      setError('Enter merchant or recipient name.');
      return;
    }
    if (!Number.isFinite(num) || num <= 0) {
      setError('Enter a valid amount greater than 0.');
      return;
    }
    setSubmitting(true);
    try {
      if (editing) {
        await apiRequest(`/api/transactions/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            merchant: merchant.trim(),
            amount: num,
            type,
            category: type === 'expense' ? (category === 'auto' ? predictedCategory : category) : undefined,
            paymentMethod,
            accountLabel,
            notes,
            txDate,
            txTime,
            learnRule: true,
          }),
        });
        pushToast({
          title: 'Transaction Updated',
          message: `Updated ${merchant.trim()}. Category learning saved.`,
          kind: 'info',
        });
      } else {
        const res = await apiRequest<{ transaction: Transaction; alerts: { title: string; message: string; kind: string }[] }>(
          '/api/transactions',
          {
            method: 'POST',
            body: JSON.stringify({
              merchant: merchant.trim(),
              amount: num,
              type,
              category: type === 'expense' ? category : 'auto',
              paymentMethod,
              accountLabel,
              reference,
              txDate,
              txTime,
              notes,
            }),
          }
        );
        if (res.alerts && res.alerts.length > 0) {
          res.alerts.slice(0, 2).forEach((a) => pushToast(a));
        } else {
          pushToast({
            title: 'Payment Logged',
            message: `${res.transaction.merchant} categorized as ${res.transaction.category}.`,
            kind: type === 'income' ? 'income' : 'info',
          });
        }
      }
      await loadNotifications().catch(() => {});
      bumpRefresh();
      onSaved?.();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save transaction.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Edit Transaction' : 'Record Payment'}
      subtitle="Every verified entry updates your daily allowance, charts, and score immediately."
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Transaction Type Grid */}
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-widest mb-2" style={{ color: 'var(--fg-muted)' }}>
            Transaction Type
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {TYPE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = type === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setType(opt.value)}
                  className="px-2 py-2 border-2 text-[11px] font-bold uppercase tracking-wider flex flex-col items-center gap-1 cursor-pointer transition-all"
                  style={{
                    borderColor: 'var(--border)',
                    backgroundColor: active ? '#25D162' : 'var(--bg)',
                    color: active ? '#1D1D1D' : 'var(--fg)',
                    boxShadow: active ? '3px 3px 0px var(--border)' : 'none',
                  }}
                >
                  <Icon size={14} strokeWidth={2.5} />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
          {type === 'transfer' && (
            <p className="text-[11px] mt-2 font-mono-num" style={{ color: '#25D162' }}>
              Self-transfers are excluded from daily and monthly expenditure totals.
            </p>
          )}
        </div>

        {/* Merchant & Amount */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5" style={{ color: 'var(--fg-muted)' }}>
              Merchant / Recipient *
            </label>
            <input
              type="text"
              className="brutal-input"
              placeholder="e.g. Swiggy, Blinkit, Salary"
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5" style={{ color: 'var(--fg-muted)' }}>
              Amount *
            </label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              className="brutal-input font-mono-num"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </div>
        </div>

        {/* Category (Expense only) */}
        {type === 'expense' && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-bold uppercase tracking-widest" style={{ color: 'var(--fg-muted)' }}>
                Category
              </label>
              {!editing && (
                <span className="brutal-tag brutal-tag-green">
                  <Sparkles size={11} strokeWidth={2.5} />
                  Auto: {predictedCategory}
                </span>
              )}
            </div>
            <select
              className="brutal-input"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {!editing && <option value="auto">Auto Detect ({predictedCategory})</option>}
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <p className="text-[11px] mt-1" style={{ color: 'var(--fg-subtle)' }}>
              Manual overrides are remembered for future transactions with the same merchant.
            </p>
          </div>
        )}

        {/* Payment Method & Date/Time */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5" style={{ color: 'var(--fg-muted)' }}>
              Method
            </label>
            <select
              className="brutal-input"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5" style={{ color: 'var(--fg-muted)' }}>
              Date
            </label>
            <input
              type="date"
              className="brutal-input font-mono-num"
              value={txDate}
              onChange={(e) => setTxDate(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5" style={{ color: 'var(--fg-muted)' }}>
              Time
            </label>
            <input
              type="time"
              className="brutal-input font-mono-num"
              value={txTime}
              onChange={(e) => setTxTime(e.target.value)}
              required
            />
          </div>
        </div>

        {/* Account & Notes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5" style={{ color: 'var(--fg-muted)' }}>
              Account Label
            </label>
            <input
              type="text"
              className="brutal-input"
              placeholder="Primary Account"
              value={accountLabel}
              onChange={(e) => setAccountLabel(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5" style={{ color: 'var(--fg-muted)' }}>
              Reference (Optional)
            </label>
            <input
              type="text"
              className="brutal-input font-mono-num"
              placeholder="Auto-generated if empty"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5" style={{ color: 'var(--fg-muted)' }}>
            Notes (Optional)
          </label>
          <input
            type="text"
            className="brutal-input"
            placeholder="Context for this transaction..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {error && (
          <div className="border-2 p-3 text-xs font-bold uppercase tracking-wider brutal-hazard">
            <span className="px-2 py-0.5" style={{ backgroundColor: 'var(--bg)', color: 'var(--fg)' }}>
              {error}
            </span>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2 border-t-2" style={{ borderColor: 'var(--border-muted)' }}>
          <button type="button" className="brutal-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="brutal-btn brutal-btn-primary" disabled={submitting}>
            {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Record Transaction'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
