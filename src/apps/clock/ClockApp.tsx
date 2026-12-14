import { useEffect, useRef, useState } from 'react';
import { Flag, Pause, Play, RotateCcw } from 'lucide-react';
import { useOSStore } from '../../stores/useOSStore';
import { soundService } from '../../services/notifications/soundService';

export default function ClockApp() {
  const settings = useOSStore((s) => s.settings);
  const pushNotification = useOSStore((s) => s.pushNotification);

  const [tab, setTab] = useState<'clock' | 'timer' | 'stopwatch'>('clock');
  const [now, setNow] = useState(() => new Date());

  // Timer state
  const [timerMins, setTimerMins] = useState(5);
  const [timerRemaining, setTimerRemaining] = useState(300);
  const [timerRunning, setTimerRunning] = useState(false);

  // Stopwatch state
  const [swElapsed, setSwElapsed] = useState(0);
  const [swRunning, setSwRunning] = useState(false);
  const [laps, setLaps] = useState<number[]>([]);
  const swStartRef = useRef<number | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerRemaining((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          soundService.playTone('alarm', settings.soundEnabled, settings.soundVolume);
          pushNotification({
            title: 'Timer finished',
            message: 'Your countdown timer has completed.',
            appId: 'clock',
            type: 'info',
          });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, settings.soundEnabled, settings.soundVolume, pushNotification]);

  useEffect(() => {
    if (!swRunning) return;
    swStartRef.current = performance.now() - swElapsed;
    const id = window.setInterval(() => {
      if (swStartRef.current !== null) {
        setSwElapsed(performance.now() - swStartRef.current);
      }
    }, 50);
    return () => window.clearInterval(id);
  }, [swRunning]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const formatSw = (ms: number) => {
    const totalSec = Math.floor(ms / 1000);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    const cs = Math.floor((ms % 1000) / 10);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
  };

  const worldZones = [
    { label: 'UTC', tz: 'UTC' },
    { label: 'New York', tz: 'America/New_York' },
    { label: 'London', tz: 'Europe/London' },
    { label: 'Tokyo', tz: 'Asia/Tokyo' },
  ];

  return (
    <div className="h-full flex flex-col bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4">
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 mb-5 self-center">
        {(['clock', 'timer', 'stopwatch'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
              tab === t ? 'bg-white dark:bg-slate-800 shadow-sm' : 'text-slate-500'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'clock' && (
        <div className="flex-1 flex flex-col items-center justify-center space-y-6">
          <div className="text-center">
            <div className="text-4xl sm:text-5xl font-mono font-semibold tabular-nums">
              {now.toLocaleTimeString()}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {now.toLocaleDateString([], {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 w-full max-w-md">
            {worldZones.map((z) => (
              <div
                key={z.tz}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs"
              >
                <span className="font-medium text-slate-500">{z.label}</span>
                <span className="font-mono font-semibold tabular-nums">
                  {now.toLocaleTimeString([], {
                    timeZone: z.tz,
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'timer' && (
        <div className="flex-1 flex flex-col items-center justify-center space-y-5">
          <div className="text-5xl font-mono font-semibold tabular-nums">
            {formatTimer(timerRemaining)}
          </div>

          <div className="flex items-center gap-2 text-xs">
            {[1, 5, 10, 25].map((m) => (
              <button
                key={m}
                type="button"
                disabled={timerRunning}
                onClick={() => {
                  setTimerMins(m);
                  setTimerRemaining(m * 60);
                }}
                className={`px-3 py-1.5 rounded-lg border disabled:opacity-40 ${
                  timerMins === m
                    ? 'border-blue-500 bg-blue-500/10 text-blue-500'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                {m}m
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (timerRemaining === 0) setTimerRemaining(timerMins * 60);
                setTimerRunning((r) => !r);
              }}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold"
            >
              {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {timerRunning ? 'Pause' : 'Start'}
            </button>
            <button
              type="button"
              onClick={() => {
                setTimerRunning(false);
                setTimerRemaining(timerMins * 60);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-medium"
            >
              <RotateCcw className="w-4 h-4" />
              Reset
            </button>
          </div>
        </div>
      )}

      {tab === 'stopwatch' && (
        <div className="flex-1 flex flex-col items-center space-y-4">
          <div className="text-4xl sm:text-5xl font-mono font-semibold tabular-nums mt-4">
            {formatSw(swElapsed)}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSwRunning((r) => !r)}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold"
            >
              {swRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {swRunning ? 'Pause' : 'Start'}
            </button>
            <button
              type="button"
              disabled={!swRunning}
              onClick={() => setLaps((prev) => [swElapsed, ...prev])}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-medium disabled:opacity-40"
            >
              <Flag className="w-4 h-4" />
              Lap
            </button>
            <button
              type="button"
              onClick={() => {
                setSwRunning(false);
                setSwElapsed(0);
                setLaps([]);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-medium"
            >
              <RotateCcw className="w-4 h-4" />
              Reset
            </button>
          </div>

          {laps.length > 0 && (
            <div className="w-full max-w-sm flex-1 overflow-y-auto border-t border-slate-200 dark:border-slate-800 pt-2 space-y-1">
              {laps.map((lapMs, idx) => (
                <div
                  key={`${lapMs}-${idx}`}
                  className="flex justify-between text-xs px-2 py-1 rounded bg-slate-50 dark:bg-slate-900 font-mono tabular-nums"
                >
                  <span className="text-slate-400">Lap {laps.length - idx}</span>
                  <span>{formatSw(lapMs)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
