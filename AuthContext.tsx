import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiRequest, clearStoredToken, getStoredToken, setStoredToken } from '../api';
import { UserProfile } from '../types';
import { useTheme } from './ThemeContext';

interface AuthContextValue {
  loading: boolean;
  configured: boolean;
  hintEmail: string | null;
  user: UserProfile | null;
  pendingRecoveryKey: string | null;
  clearRecoveryKey: () => void;
  refreshStatus: () => Promise<void>;
  setupAccount: (payload: {
    fullName: string;
    email: string;
    password: string;
    monthlyIncome: number;
    currency: string;
  }) => Promise<string>;
  login: (email: string, password: string, rememberMe: boolean) => Promise<void>;
  logout: () => Promise<void>;
  setUser: React.Dispatch<React.SetStateAction<UserProfile | null>>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(false);
  const [hintEmail, setHintEmail] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [pendingRecoveryKey, setPendingRecoveryKey] = useState<string | null>(null);
  const { setTheme } = useTheme();

  const refreshStatus = useCallback(async () => {
    try {
      const status = await apiRequest<{ configured: boolean; hintEmail: string | null; theme: 'dark' | 'light' }>(
        '/api/auth/status'
      );
      setConfigured(status.configured);
      setHintEmail(status.hintEmail);
      if (getStoredToken()) {
        try {
          const me = await apiRequest<{ user: UserProfile }>('/api/auth/me');
          setUser(me.user);
          if (me.user.theme) setTheme(me.user.theme);
        } catch {
          clearStoredToken();
          setUser(null);
        }
      } else {
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, [setTheme]);

  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);

  const setupAccount = useCallback(async (payload: {
    fullName: string;
    email: string;
    password: string;
    monthlyIncome: number;
    currency: string;
  }) => {
    const res = await apiRequest<{ token: string; user: UserProfile; recoveryKey: string }>('/api/auth/setup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setStoredToken(res.token, true);
    setConfigured(true);
    setHintEmail(res.user.email);
    setUser(res.user);
    setPendingRecoveryKey(res.recoveryKey);
    return res.recoveryKey;
  }, []);

  const login = useCallback(async (email: string, password: string, rememberMe: boolean) => {
    const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, rememberMe }),
    });
    setStoredToken(res.token, rememberMe);
    setUser(res.user);
    if (res.user.theme) setTheme(res.user.theme);
  }, [setTheme]);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    clearStoredToken();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        loading,
        configured,
        hintEmail,
        user,
        pendingRecoveryKey,
        clearRecoveryKey: () => setPendingRecoveryKey(null),
        refreshStatus,
        setupAccount,
        login,
        logout,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
