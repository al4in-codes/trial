import React, { createContext, useContext, useState, useCallback } from 'react';
import { apiRequest } from '../api';
import { AppNotification, DashboardData } from '../types';

export interface ToastItem {
  id: number;
  title: string;
  message: string;
  kind: string;
}

interface DataContextValue {
  refreshKey: number;
  bumpRefresh: () => void;
  dashboard: DashboardData | null;
  loadDashboard: () => Promise<void>;
  notifications: AppNotification[];
  loadNotifications: () => Promise<void>;
  unreadCount: number;
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: number) => void;
}

const DataContext = createContext<DataContextValue | null>(null);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [refreshKey, setRefreshKey] = useState(0);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const bumpRefresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  const loadDashboard = useCallback(async () => {
    const data = await apiRequest<DashboardData>('/api/dashboard');
    setDashboard(data);
  }, []);

  const loadNotifications = useCallback(async () => {
    const data = await apiRequest<{ notifications: AppNotification[] }>('/api/notifications');
    setNotifications(data.notifications);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [{ ...toast, id }, ...prev].slice(0, 4));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5200);
  }, []);

  const unreadCount = notifications.filter((n) => !n.isRead).length || (dashboard?.unreadNotifications ?? 0);

  return (
    <DataContext.Provider
      value={{
        refreshKey,
        bumpRefresh,
        dashboard,
        loadDashboard,
        notifications,
        loadNotifications,
        unreadCount,
        toasts,
        pushToast,
        dismissToast,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}
