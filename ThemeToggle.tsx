import { motion } from 'framer-motion';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import { useAuth } from '../contexts/AuthContext';
import { apiRequest } from '../api';

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, toggleTheme } = useTheme();
  const { user, setUser } = useAuth();
  const isDark = theme === 'dark';

  const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    const next = isDark ? 'light' : 'dark';
    toggleTheme(e);
    if (user) {
      apiRequest('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({ theme: next }),
      })
        .then((res) => setUser(res.user))
        .catch(() => {});
    }
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={`Switch to ${isDark ? 'light' : 'dark'} mode`}
      title={`Switch to ${isDark ? 'light' : 'dark'} mode`}
      className="relative flex items-center h-9 px-1 border-2 cursor-pointer overflow-hidden select-none"
      style={{
        width: compact ? 76 : 112,
        borderColor: 'var(--border)',
        backgroundColor: 'var(--surface)',
        boxShadow: '3px 3px 0px 0px var(--accent)',
      }}
    >
      {/* Animated sliding brutalist block */}
      <motion.div
        layout
        transition={{ type: 'spring', stiffness: 460, damping: 32 }}
        className="absolute top-0.5 bottom-0.5 w-[34px] flex items-center justify-center"
        style={{
          left: isDark ? 2 : 'calc(100% - 36px)',
          backgroundColor: '#25D162',
          border: '2px solid #1D1D1D',
          color: '#1D1D1D',
        }}
      >
        <motion.div
          key={theme}
          initial={{ rotate: -110, scale: 0.4, opacity: 0 }}
          animate={{ rotate: 0, scale: 1, opacity: 1 }}
          transition={{ duration: 0.32, ease: 'easeOut' }}
        >
          {isDark ? <Moon size={15} strokeWidth={2.5} /> : <Sun size={15} strokeWidth={2.5} />}
        </motion.div>
      </motion.div>

      {/* Mode label opposite thumb */}
      {!compact && (
        <span
          className="font-mono-num text-[10px] font-bold tracking-widest uppercase w-full transition-all duration-200"
          style={{
            textAlign: isDark ? 'right' : 'left',
            paddingRight: isDark ? 8 : 0,
            paddingLeft: isDark ? 0 : 8,
            color: 'var(--fg)',
          }}
        >
          {isDark ? 'DARK' : 'LIGHT'}
        </span>
      )}
    </button>
  );
}
