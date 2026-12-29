import { useEffect, useState } from 'react';
import { Calendar as CalIcon, Check, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../api';
import { CalendarEvent } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { ScrollReveal } from '../components/ScrollReveal';
import { Modal } from '../components/Modal';
import { formatMoney, formatMonthLabel, todayISO } from '../utils/format';

export function CalendarPage() {
  const { user } = useAuth();
  const { refreshKey, bumpRefresh, pushToast } = useData();
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [dailySpend, setDailySpend] = useState<Record<string, number>>({});
  const [open, setOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [eventType, setEventType] = useState<CalendarEvent['eventType']>('bill');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState(todayISO());
  const [recurring, setRecurring] = useState<CalendarEvent['recurring']>('monthly');

  useEffect(() => {
    apiRequest<{ events: CalendarEvent[]; dailySpend: Record<string, number> }>(`/api/calendar?month=${month}`)
      .then((res) => {
        setEvents(res.events);
        setDailySpend(res.dailySpend);
      })
      .catch(() => {});
  }, [month, refreshKey]);

  const currency = user?.currency || 'INR';

  const shiftMonth = (delta: number) => {
    const [y, m] = month.split('-').map(Number);
    const dt = new Date(y, m - 1 + delta, 1);
    setMonth(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/calendar', {
      method: 'POST',
      body: JSON.stringify({ title: title.trim(), eventType, amount: Number(amount), dueDate, recurring }),
    });
    setOpen(false);
    setTitle('');
    setAmount('');
    pushToast({ title: 'Commitment Scheduled', message: `${title.trim()} added to calendar.`, kind: 'info' });
    bumpRefresh();
  };

  const togglePaid = async (ev: CalendarEvent) => {
    await apiRequest(`/api/calendar/${ev.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ paid: !ev.paid }),
    });
    bumpRefresh();
  };

  const deleteEvent = async (id: number) => {
    await apiRequest(`/api/calendar/${id}`, { method: 'DELETE' });
    bumpRefresh();
  };

  const [y, m] = month.split('-').map(Number);
  const firstDow = new Date(y, m - 1, 1).getDay();
  const daysInMonth = new Date(y, m, 0).getDate();
  const today = todayISO();

  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  return (
    <div className="space-y-6">
      <ScrollReveal>
        <div className="brutal-card p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => shiftMonth(-1)} className="brutal-btn p-2">
              <ChevronLeft size={16} />
            </button>
            <div className="font-bold uppercase tracking-widest text-sm px-3 min-w-[170px] text-center">
              {formatMonthLabel(month)}
            </div>
            <button type="button" onClick={() => shiftMonth(1)} className="brutal-btn p-2">
              <ChevronRight size={16} />
            </button>
          </div>
          <button type="button" onClick={() => setOpen(true)} className="brutal-btn brutal-btn-primary">
            <Plus size={15} strokeWidth={3} /> Add Commitment
          </button>
        </div>
      </ScrollReveal>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <ScrollReveal className="xl:col-span-8">
          <div className="brutal-card p-4 sm:p-6">
            <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] font-mono-num uppercase mb-2" style={{ color: 'var(--fg-muted)' }}>
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d} className="py-1">{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {cells.map((day, idx) => {
                if (day === null) return <div key={`e-${idx}`} className="min-h-[68px]" />;
                const dateStr = `${month}-${String(day).padStart(2, '0')}`;
                const spend = dailySpend[dateStr] || 0;
                const dayEvents = events.filter((e) => e.dueDate === dateStr);
                const isToday = dateStr === today;
                return (
                  <div
                    key={dateStr}
                    className="min-h-[68px] p-1.5 border-2 flex flex-col justify-between"
                    style={{
                      borderColor: isToday ? '#25D162' : 'var(--border-muted)',
                      backgroundColor: spend > 0 ? 'rgba(37,209,98,0.12)' : 'var(--bg)',
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono-num text-[11px] font-bold" style={{ color: isToday ? '#25D162' : 'var(--fg)' }}>
                        {day}
                      </span>
                      {dayEvents.length > 0 && (
                        <span className="w-2 h-2 bg-[#25D162] inline-block" />
                      )}
                    </div>
                    {spend > 0 && (
                      <div className="font-mono-num text-[9px] font-bold truncate" style={{ color: '#25D162' }}>
                        {formatMoney(spend, currency)}
                      </div>
                    )}
                    {dayEvents.length > 0 && (
                      <div className="text-[9px] truncate uppercase font-bold opacity-80">
                        {dayEvents[0].title}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </ScrollReveal>

        <ScrollReveal delay={0.05} className="xl:col-span-4">
          <div className="brutal-card p-6 h-full">
            <div className="flex items-center gap-2 mb-4">
              <CalIcon size={16} style={{ color: '#25D162' }} />
              <h3 className="text-sm font-bold uppercase tracking-widest m-0">Upcoming Commitments</h3>
            </div>
            {events.length === 0 ? (
              <div className="border-2 border-dashed p-8 text-center text-xs" style={{ borderColor: 'var(--border-muted)', color: 'var(--fg-muted)' }}>
                Track rent, EMI payments, utility bills, and recurring renewals here.
              </div>
            ) : (
              <div className="space-y-3">
                {events.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-3 border-2 flex items-start justify-between gap-2"
                    style={{
                      borderColor: ev.paid ? 'var(--border-muted)' : 'var(--border)',
                      backgroundColor: 'var(--bg)',
                      opacity: ev.paid ? 0.6 : 1,
                    }}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className="brutal-tag text-[9px]">{ev.eventType}</span>
                        <span className="font-mono-num text-[10px]" style={{ color: 'var(--fg-muted)' }}>{ev.dueDate}</span>
                      </div>
                      <div className={`text-xs font-bold ${ev.paid ? 'line-through' : ''}`}>{ev.title}</div>
                      <div className="font-mono-num text-xs mt-0.5 font-bold" style={{ color: '#25D162' }}>
                        {formatMoney(ev.amount, currency)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => togglePaid(ev)}
                        title={ev.paid ? 'Mark unpaid' : 'Mark paid'}
                        className="p-1.5 border-2 cursor-pointer"
                        style={{
                          borderColor: 'var(--border)',
                          backgroundColor: ev.paid ? '#25D162' : 'transparent',
                          color: ev.paid ? '#1D1D1D' : 'var(--fg)',
                        }}
                      >
                        <Check size={13} strokeWidth={2.5} />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteEvent(ev.id)}
                        className="p-1.5 border-2 cursor-pointer"
                        style={{ borderColor: 'var(--border)', color: 'var(--fg)' }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </ScrollReveal>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Schedule Commitment">
        <form onSubmit={handleAdd} className="space-y-4">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5">Title</label>
            <input className="brutal-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="House Rent / EMI / Utility" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5">Type</label>
              <select className="brutal-input" value={eventType} onChange={(e) => setEventType(e.target.value as any)}>
                <option value="bill">Utility Bill</option>
                <option value="rent">Rent</option>
                <option value="emi">EMI</option>
                <option value="recurring">Recurring</option>
                <option value="goal">Goal Deposit</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5">Amount</label>
              <input type="number" min="1" className="brutal-input font-mono-num" value={amount} onChange={(e) => setAmount(e.target.value)} required />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5">Due Date</label>
              <input type="date" className="brutal-input font-mono-num" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-widest mb-1.5">Frequency</label>
              <select className="brutal-input" value={recurring} onChange={(e) => setRecurring(e.target.value as any)}>
                <option value="none">One-Time</option>
                <option value="monthly">Monthly</option>
                <option value="weekly">Weekly</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="brutal-btn" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="brutal-btn brutal-btn-primary">Save Event</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
