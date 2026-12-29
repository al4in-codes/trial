import { useEffect, useState, useCallback } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../api';
import { Transaction } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { ScrollReveal } from '../components/ScrollReveal';
import { EXPENSE_CATEGORIES, formatMoney } from '../utils/format';

export function TransactionsPage({
  onOpenNewTx,
  onEditTx,
}: {
  onOpenNewTx: () => void;
  onEditTx: (tx: Transaction) => void;
}) {
  const { user } = useAuth();
  const { refreshKey, bumpRefresh, pushToast } = useData();
  const [rows, setRows] = useState<Transaction[]>([]);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (typeFilter !== 'all') qs.set('type', typeFilter);
      if (categoryFilter !== 'all') qs.set('category', categoryFilter);
      const res = await apiRequest<{ transactions: Transaction[] }>(`/api/transactions?${qs.toString()}`);
      setRows(res.transactions);
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter, categoryFilter]);

  useEffect(() => {
    const t = window.setTimeout(load, 160);
    return () => window.clearTimeout(t);
  }, [load, refreshKey]);

  const handleQuickCategory = async (tx: Transaction, nextCategory: string) => {
    await apiRequest(`/api/transactions/${tx.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ category: nextCategory, learnRule: true }),
    });
    pushToast({
      title: 'Rule Learned',
      message: `Future payments to "${tx.merchant}" will auto-categorize as ${nextCategory}.`,
      kind: 'info',
    });
    bumpRefresh();
  };

  const handleDelete = async (tx: Transaction) => {
    await apiRequest(`/api/transactions/${tx.id}`, { method: 'DELETE' });
    pushToast({ title: 'Entry Deleted', message: `Removed ${tx.merchant} from ledger.`, kind: 'info' });
    bumpRefresh();
  };

  const currency = user?.currency || 'INR';

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <ScrollReveal>
        <div className="brutal-card p-4 flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
          <div className="flex flex-col sm:flex-row gap-3 flex-1">
            <div className="relative flex-1 min-w-[200px]">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 opacity-60" />
              <input
                type="text"
                className="brutal-input pl-9"
                placeholder="Search merchant, reference, notes..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select className="brutal-input sm:w-44" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="all">All Types</option>
              <option value="expense">Expense</option>
              <option value="income">Income</option>
              <option value="refund">Refund</option>
              <option value="reimbursement">Reimbursement</option>
              <option value="transfer">Self Transfer</option>
            </select>
            <select className="brutal-input sm:w-52" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
              <option value="all">All Categories</option>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
              <option value="Income">Income</option>
              <option value="Refund">Refund</option>
              <option value="Self Transfer">Self Transfer</option>
            </select>
          </div>
          <button type="button" onClick={onOpenNewTx} className="brutal-btn brutal-btn-primary shrink-0">
            <Plus size={15} strokeWidth={3} /> Record Payment
          </button>
        </div>
      </ScrollReveal>

      {/* Info Banner on AI Learning */}
      <div className="flex items-center gap-2 text-xs font-mono-num px-1" style={{ color: 'var(--fg-muted)' }}>
        <Sparkles size={14} style={{ color: '#25D162' }} />
        <span>Change any expense category inline below — Spentra permanently remembers that merchant rule.</span>
      </div>

      {/* Ledger Table */}
      <ScrollReveal delay={0.05}>
        <div className="brutal-card p-0 overflow-hidden">
          {loading && rows.length === 0 ? (
            <div className="p-10 text-center font-mono-num text-xs uppercase">Loading ledger...</div>
          ) : rows.length === 0 ? (
            <div className="p-12 text-center">
              <ArrowLeftRight size={30} className="mx-auto mb-3 opacity-50" />
              <div className="text-sm font-bold uppercase tracking-wider">No Transactions Found</div>
              <p className="text-xs mt-1" style={{ color: 'var(--fg-muted)' }}>
                Real transactions appear only when you record payments or income.
              </p>
              <button type="button" onClick={onOpenNewTx} className="brutal-btn brutal-btn-primary mt-4">
                <Plus size={15} strokeWidth={3} /> Add Transaction
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b-2 text-[10px] font-mono-num uppercase tracking-widest" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)', color: 'var(--fg-muted)' }}>
                    <th className="py-3 px-4">Merchant</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Method / Ref</th>
                    <th className="py-3 px-4">Date & Time</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((tx) => {
                    const isCredit = tx.type === 'income' || tx.type === 'refund' || tx.type === 'reimbursement';
                    const isTransfer = tx.type === 'transfer';
                    return (
                      <tr key={tx.id} className="border-b text-xs" style={{ borderColor: 'var(--border-muted)' }}>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <span
                              className="w-7 h-7 border-2 flex items-center justify-center shrink-0"
                              style={{
                                borderColor: 'var(--border)',
                                backgroundColor: isCredit ? '#25D162' : 'var(--bg)',
                                color: isCredit ? '#1D1D1D' : 'var(--fg)',
                              }}
                            >
                              {isCredit ? <ArrowDownLeft size={13} strokeWidth={2.5} /> : isTransfer ? <ArrowLeftRight size={13} strokeWidth={2.5} /> : <ArrowUpRight size={13} strokeWidth={2.5} />}
                            </span>
                            <div>
                              <div className="font-bold">{tx.merchant}</div>
                              <div className="text-[10px] font-mono-num uppercase" style={{ color: 'var(--fg-subtle)' }}>
                                {tx.type}{isTransfer ? ' (Excluded)' : ''} · {tx.accountLabel}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          {tx.type === 'expense' ? (
                            <select
                              value={tx.category}
                              onChange={(e) => handleQuickCategory(tx, e.target.value)}
                              className="brutal-input py-1 px-2 text-xs min-w-[165px]"
                            >
                              {EXPENSE_CATEGORIES.map((c) => (
                                <option key={c} value={c}>{c}</option>
                              ))}
                            </select>
                          ) : (
                            <span className="brutal-tag brutal-tag-green">{tx.category}</span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono-num text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                          <div>{tx.paymentMethod}</div>
                          <div className="opacity-70">{tx.reference}</div>
                        </td>
                        <td className="py-3 px-4 font-mono-num whitespace-nowrap" style={{ color: 'var(--fg-muted)' }}>
                          {tx.txDate} · {tx.txTime}
                        </td>
                        <td
                          className="py-3 px-4 text-right font-mono-num font-bold text-sm whitespace-nowrap"
                          style={{ color: isCredit ? '#25D162' : 'var(--fg)' }}
                        >
                          {isCredit ? '+' : isTransfer ? '' : '-'}{formatMoney(tx.amount, currency)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onEditTx(tx)}
                              title="Edit"
                              className="p-1.5 border-2 cursor-pointer hover:bg-[#25D162] hover:text-[#1D1D1D]"
                              style={{ borderColor: 'var(--border)', color: 'var(--fg)' }}
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(tx)}
                              title="Delete"
                              className="p-1.5 border-2 cursor-pointer hover:bg-[#FFFFFF] hover:text-[#1D1D1D]"
                              style={{ borderColor: 'var(--border)', color: 'var(--fg)' }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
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
