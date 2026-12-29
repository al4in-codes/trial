import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, Info, X } from 'lucide-react';
import { useData } from '../contexts/DataContext';

export function ToastStack() {
  const { toasts, dismissToast } = useData();

  return (
    <div className="fixed bottom-20 lg:bottom-6 right-4 z-[60] flex flex-col gap-3 w-[320px] max-w-[calc(100vw-2rem)] pointer-events-none">
      <AnimatePresence>
        {toasts.map((t) => {
          const isWarn = t.kind === 'warning' || t.kind === 'overspend';
          const isIncome = t.kind === 'income';
          const Icon = isWarn ? AlertTriangle : isIncome ? ArrowDownLeft : t.kind === 'expense' ? ArrowUpRight : Info;

          return (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 40 }}
              transition={{ duration: 0.2 }}
              className="pointer-events-auto border-2 p-3 flex items-start gap-3"
              style={{
                backgroundColor: isIncome ? '#25D162' : isWarn ? 'var(--fg)' : 'var(--surface)',
                color: isIncome ? '#1D1D1D' : isWarn ? 'var(--bg)' : 'var(--fg)',
                borderColor: isWarn ? '#25D162' : 'var(--border)',
                boxShadow: '4px 4px 0px #25D162',
              }}
            >
              <Icon size={18} strokeWidth={2.5} className="mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold uppercase tracking-wider">{t.title}</div>
                <div className="text-xs mt-1 leading-snug opacity-90">{t.message}</div>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="p-0.5 cursor-pointer bg-transparent border-0"
                style={{ color: 'inherit' }}
                aria-label="Dismiss notification"
              >
                <X size={14} strokeWidth={2.5} />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
