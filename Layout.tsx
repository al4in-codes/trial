import React, { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  ArrowLeftRight,
  BarChart3,
  Bell,
  Calendar,
  CheckCheck,
  Gauge,
  LayoutDashboard,
  LogOut,
  Plus,
  Settings,
  ShieldCheck,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { PageId } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { ThemeToggle } from './ThemeToggle';
import { apiRequest } from '../api';
import { formatMoney } from '../utils/format';

const NAV_ITEMS: { id: PageId; label: string; short: string; icon: any }[] = [
  { id: 'dashboard', label: 'Dashboard', short: 'Home', icon: LayoutDashboard },
  { id: 'transactions', label: 'Transactions', short: 'Ledger', icon: ArrowLeftRight },
  { id: 'analytics', label: 'Expense Analytics', short: 'Charts', icon: BarChart3 },
  { id: 'budget', label: 'Daily Budget', short: 'Budget', icon: Gauge },
  { id: 'goals', label: 'Savings Goals', short: 'Goals', icon: Target },
  { id: 'score', label: 'Financial Score', short: 'Score', icon: ShieldCheck },
  { id: 'calendar', label: 'Financial Calendar', short: 'Cal', icon: Calendar },
  { id: 'settings', label: 'Profile & Settings', short: 'Setup', icon: Settings },
];

export function Layout({
  page,
  setPage,
  onOpenNewTx,
  children,
}: {
  page: PageId;
  setPage: (p: PageId) => void;
  onOpenNewTx: () => void;
  children: React.ReactNode;
}) {
  const { user, logout } = useAuth();
  const { dashboard, notifications, loadNotifications, unreadCount, loadDashboard } = useData();
  const [notifOpen, setNotifOpen] = useState(false);

  useEffect(() => {
    if (notifOpen) loadNotifications().catch(() => {});
  }, [notifOpen, loadNotifications]);

  const markAllRead = async () => {
    await apiRequest('/api/notifications/read-all', { method: 'POST' });
    await loadNotifications();
    await loadDashboard();
  };

  const clearNotifs = async () => {
    await apiRequest('/api/notifications', { method: 'DELETE' });
    await loadNotifications();
    await loadDashboard();
  };

  const activeNav = NAV_ITEMS.find((n) => n.id === page) || NAV_ITEMS[0];

  return (
    <div className="relative z-10 min-h-screen flex flex-col lg:flex-row">
      {/* Desktop Brutalist Sidebar */}
      <aside
        className="hidden lg:flex flex-col w-[264px] shrink-0 border-r-2 sticky top-0 h-screen z-30"
        style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
      >
        {/* Brand */}
        <div className="p-5 border-b-2" style={{ borderColor: 'var(--border)' }}>
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 flex items-center justify-center border-2 shrink-0"
              style={{
                backgroundColor: '#25D162',
                borderColor: 'var(--border)',
                boxShadow: '3px 3px 0px var(--border)',
                color: '#1D1D1D',
              }}
            >
              <Activity size={22} strokeWidth={3} />
            </div>
            <div>
              <div className="text-xl font-bold tracking-[0.14em] leading-none">SPENTRA</div>
              <div className="text-[10px] font-mono-num uppercase tracking-widest mt-1" style={{ color: '#25D162' }}>
                CORE LEDGER v1
              </div>
            </div>
          </div>
        </div>

        {/* Daily Live Mini Readout */}
        {user && (
          <div className="p-4 border-b-2" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
            <div className="text-[10px] font-mono-num uppercase tracking-widest" style={{ color: 'var(--fg-muted)' }}>
              Daily Allowance
            </div>
            <div className="font-mono-num text-xl font-bold mt-1" style={{ color: '#25D162' }}>
              {formatMoney(dashboard?.metrics.todayRemaining ?? user.dailyBudget, user.currency)}
            </div>
            <div className="text-[10px] font-mono-num mt-0.5" style={{ color: 'var(--fg-subtle)' }}>
              OF {formatMoney(dashboard?.metrics.todayAllowance ?? user.dailyBudget, user.currency)} / DAY
            </div>
          </div>
        )}

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = page === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setPage(item.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 border-2 text-left text-xs font-bold uppercase tracking-wider cursor-pointer transition-all"
                style={{
                  borderColor: active ? 'var(--border)' : 'transparent',
                  backgroundColor: active ? '#25D162' : 'transparent',
                  color: active ? '#1D1D1D' : 'var(--fg)',
                  boxShadow: active ? '4px 4px 0px var(--border)' : 'none',
                  transform: active ? 'translate(-2px, -2px)' : 'none',
                }}
              >
                <Icon size={16} strokeWidth={2.5} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Action + Account */}
        <div className="p-3 border-t-2 space-y-2" style={{ borderColor: 'var(--border)' }}>
          <button type="button" onClick={onOpenNewTx} className="brutal-btn brutal-btn-primary w-full">
            <Plus size={16} strokeWidth={3} />
            Record Payment
          </button>
          <div className="flex items-center justify-between gap-2 pt-2">
            <div className="min-w-0">
              <div className="text-xs font-bold truncate">{user?.fullName}</div>
              <div className="text-[10px] font-mono-num truncate" style={{ color: 'var(--fg-muted)' }}>
                {user?.email}
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              title="Sign Out"
              className="p-2 border-2 cursor-pointer transition-colors hover:bg-[#25D162] hover:text-[#1D1D1D]"
              style={{ borderColor: 'var(--border)', color: 'var(--fg)' }}
            >
              <LogOut size={14} strokeWidth={2.5} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-10">
        {/* Top Bar */}
        <header
          className="sticky top-0 z-20 flex items-center justify-between gap-3 px-4 lg:px-8 h-16 border-b-2"
          style={{
            backgroundColor: 'var(--bg)',
            borderColor: 'var(--border)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="lg:hidden w-8 h-8 flex items-center justify-center border-2 shrink-0"
              style={{ backgroundColor: '#25D162', borderColor: 'var(--border)', color: '#1D1D1D' }}
            >
              <Activity size={18} strokeWidth={3} />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-mono-num uppercase tracking-widest hidden sm:block" style={{ color: 'var(--fg-muted)' }}>
                SPENTRA / {activeNav.short}
              </div>
              <h1 className="text-base lg:text-lg font-bold uppercase tracking-wider m-0 truncate">
                {activeNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenNewTx}
              className="brutal-btn brutal-btn-primary hidden sm:inline-flex py-1.5 px-3 text-xs"
            >
              <Plus size={15} strokeWidth={3} />
              <span>Add</span>
            </button>

            <ThemeToggle compact />

            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label="Open notifications"
              className="relative h-9 w-9 flex items-center justify-center border-2 cursor-pointer transition-colors hover:bg-[#25D162] hover:text-[#1D1D1D]"
              style={{
                borderColor: 'var(--border)',
                backgroundColor: 'var(--surface)',
                boxShadow: '3px 3px 0px var(--border)',
                color: 'var(--fg)',
              }}
            >
              <Bell size={16} strokeWidth={2.5} />
              {unreadCount > 0 && (
                <span
                  className="absolute -top-2 -right-2 min-w-[18px] h-[18px] px-1 flex items-center justify-center font-mono-num text-[10px] font-bold border-2"
                  style={{ backgroundColor: '#25D162', color: '#1D1D1D', borderColor: 'var(--border)' }}
                >
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 lg:px-8 py-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={page}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 flex items-stretch overflow-x-auto border-t-2"
        style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
      >
        {NAV_ITEMS.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active = page === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setPage(item.id)}
              className="flex-1 min-w-[64px] py-2 px-1 flex flex-col items-center justify-center gap-0.5 text-[9px] font-bold uppercase tracking-wider cursor-pointer border-0"
              style={{
                backgroundColor: active ? '#25D162' : 'transparent',
                color: active ? '#1D1D1D' : 'var(--fg)',
              }}
            >
              <Icon size={16} strokeWidth={2.5} />
              <span>{item.short}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setPage('settings')}
          className="flex-1 min-w-[60px] py-2 px-1 flex flex-col items-center justify-center gap-0.5 text-[9px] font-bold uppercase tracking-wider cursor-pointer border-0"
          style={{
            backgroundColor: page === 'settings' || page === 'score' || page === 'calendar' ? '#25D162' : 'transparent',
            color: page === 'settings' || page === 'score' || page === 'calendar' ? '#1D1D1D' : 'var(--fg)',
          }}
        >
          <Settings size={16} strokeWidth={2.5} />
          <span>More</span>
        </button>
      </nav>

      {/* Notification Slide-Over Drawer */}
      <AnimatePresence>
        {notifOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex justify-end"
            style={{ backgroundColor: 'rgba(29, 29, 29, 0.72)' }}
            onClick={() => setNotifOpen(false)}
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 36 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md h-full border-l-2 flex flex-col"
              style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
            >
              <div className="p-4 border-b-2 flex items-center justify-between" style={{ borderColor: 'var(--border)' }}>
                <div>
                  <div className="text-sm font-bold uppercase tracking-wider">Alerts & Notices</div>
                  <div className="text-[10px] font-mono-num" style={{ color: 'var(--fg-muted)' }}>
                    Real-time budget, duplicate & unusual spend triggers
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  className="p-1.5 border-2 cursor-pointer"
                  style={{ borderColor: 'var(--border)', color: 'var(--fg)' }}
                >
                  <X size={16} strokeWidth={2.5} />
                </button>
              </div>
              <div className="px-4 py-2 border-b-2 flex items-center justify-between gap-2" style={{ borderColor: 'var(--border-muted)' }}>
                <button type="button" onClick={markAllRead} className="brutal-btn py-1 px-2.5 text-[10px]">
                  <CheckCheck size={13} /> Mark All Read
                </button>
                <button type="button" onClick={clearNotifs} className="brutal-btn py-1 px-2.5 text-[10px]">
                  <Trash2 size={13} /> Clear
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {notifications.length === 0 ? (
                  <div className="border-2 border-dashed p-6 text-center" style={{ borderColor: 'var(--border-muted)' }}>
                    <Bell size={24} className="mx-auto mb-2 opacity-50" />
                    <div className="text-xs font-bold uppercase">No Alerts Yet</div>
                    <p className="text-xs mt-1" style={{ color: 'var(--fg-muted)' }}>
                      Smart notifications appear automatically when payments are recorded.
                    </p>
                  </div>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      className="p-3 border-2"
                      style={{
                        borderColor: n.isRead ? 'var(--border-muted)' : '#25D162',
                        backgroundColor: 'var(--surface)',
                        boxShadow: n.isRead ? 'none' : '3px 3px 0px #25D162',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider">{n.title}</span>
                        <span className="font-mono-num text-[10px]" style={{ color: 'var(--fg-subtle)' }}>
                          {n.createdAt.slice(11, 16)}
                        </span>
                      </div>
                      <p className="text-xs mt-1.5 leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                        {n.message}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
