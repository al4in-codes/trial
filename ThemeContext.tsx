import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';

type Theme = 'dark' | 'light';

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: (e?: React.MouseEvent<HTMLElement>) => void;
  setTheme: (next: Theme) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);
const STORAGE_KEY = 'spentra_theme';

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === 'light' ? 'light' : 'dark';
  });
  const [wipe, setWipe] = useState<{ active: boolean; next: Theme; x: number; y: number } | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(STORAGE_KEY, theme);
  }, [theme]);

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback((e?: React.MouseEvent<HTMLElement>) => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    const xPct = e ? Math.round((e.clientX / window.innerWidth) * 100) : 92;
    const yPct = e ? Math.round((e.clientY / window.innerHeight) * 100) : 5;

    setWipe({ active: true, next, x: xPct, y: yPct });
    // Swap actual palette variables slightly after wipe expands
    window.setTimeout(() => {
      setThemeState(next);
    }, 180);
    window.setTimeout(() => {
      setWipe(null);
    }, 560);
  }, [theme]);

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
      {wipe && (
        <div
          className="theme-eclipse-overlay"
          style={{
            backgroundColor: wipe.next === 'dark' ? '#1D1D1D' : '#FFFFFF',
            borderBottom: '4px solid #25D162',
            ['--toggle-x' as any]: `${wipe.x}%`,
            ['--toggle-y' as any]: `${wipe.y}%`,
          }}
        />
      )}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
