import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import {
  deleteCalendarEvent,
  getAllCalendarEvents,
  putCalendarEvent,
  type CalendarEventItem,
} from '../../core/FileSystem/vfsDb';

function toDateKey(y: number, m: number, d: number): string {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export default function CalendarApp() {
  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedKey, setSelectedKey] = useState(
    toDateKey(today.getFullYear(), today.getMonth(), today.getDate())
  );
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [titleInput, setTitleInput] = useState('');
  const [timeInput, setTimeInput] = useState('09:00');

  useEffect(() => {
    void getAllCalendarEvents().then(setEvents);
  }, []);

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString([], {
    month: 'long',
    year: 'numeric',
  });

  const dayEvents = useMemo(
    () => events.filter((e) => e.date === selectedKey).sort((a, b) => a.time.localeCompare(b.time)),
    [events, selectedKey]
  );

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleInput.trim()) return;
    const ev: CalendarEventItem = {
      id: `cal_${Date.now()}`,
      date: selectedKey,
      title: titleInput.trim(),
      time: timeInput || '09:00',
      createdAt: Date.now(),
    };
    await putCalendarEvent(ev);
    setEvents((prev) => [...prev, ev]);
    setTitleInput('');
  };

  const handleDeleteEvent = async (id: string) => {
    await deleteCalendarEvent(id);
    setEvents((prev) => prev.filter((e) => e.id !== id));
  };

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const todayKey = toDateKey(today.getFullYear(), today.getMonth(), today.getDate());

  return (
    <div className="h-full flex flex-col sm:flex-row bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Month Grid */}
      <div className="flex-1 p-4 flex flex-col">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold">{monthLabel}</h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Previous month"
              onClick={prevMonth}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setViewYear(today.getFullYear());
                setViewMonth(today.getMonth());
                setSelectedKey(todayKey);
              }}
              className="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800"
            >
              Today
            </button>
            <button
              type="button"
              aria-label="Next month"
              onClick={nextMonth}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-400 mb-1">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
            <div key={d} className="py-1">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1 flex-1">
          {Array.from({ length: firstWeekday }).map((_, i) => (
            <div key={`pad-${i}`} />
          ))}
          {Array.from({ length: daysInMonth }).map((_, idx) => {
            const day = idx + 1;
            const key = toDateKey(viewYear, viewMonth, day);
            const hasEvents = events.some((e) => e.date === key);
            const isSelected = key === selectedKey;
            const isToday = key === todayKey;

            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedKey(key)}
                className={`relative rounded-xl p-1.5 flex flex-col items-center justify-center text-xs tabular-nums transition-colors ${
                  isSelected
                    ? 'bg-blue-600 text-white font-semibold'
                    : isToday
                    ? 'border border-blue-500 text-blue-600 dark:text-blue-400 font-semibold'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-900'
                }`}
              >
                <span>{day}</span>
                {hasEvents && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                      isSelected ? 'bg-white' : 'bg-blue-500'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Day Events */}
      <aside className="sm:w-64 border-t sm:border-t-0 sm:border-l border-slate-200 dark:border-slate-800 p-4 flex flex-col bg-slate-50/60 dark:bg-slate-900/40">
        <div className="text-xs font-semibold mb-3">{selectedKey}</div>

        <form onSubmit={handleAddEvent} className="space-y-2 mb-4">
          <input
            type="text"
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
            placeholder="Add event..."
            aria-label="Event title"
            className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
          />
          <div className="flex gap-2">
            <input
              type="time"
              value={timeInput}
              onChange={(e) => setTimeInput(e.target.value)}
              aria-label="Event time"
              className="flex-1 px-2 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
            />
            <button
              type="submit"
              aria-label="Add Event"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </div>
        </form>

        <div className="flex-1 overflow-y-auto space-y-2">
          {dayEvents.length === 0 ? (
            <p className="text-xs text-slate-400">No events scheduled.</p>
          ) : (
            dayEvents.map((ev) => (
              <div
                key={ev.id}
                className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium truncate">{ev.title}</div>
                  <div className="text-[11px] text-slate-400 font-mono tabular-nums">{ev.time}</div>
                </div>
                <button
                  type="button"
                  aria-label={`Delete event ${ev.title}`}
                  onClick={() => void handleDeleteEvent(ev.id)}
                  className="p-1 text-slate-400 hover:text-rose-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
