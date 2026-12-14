import { Bell, CheckCircle2, Info, Trash2, X, AlertTriangle } from 'lucide-react';
import { useOSStore } from '../../stores/useOSStore';

export function NotificationCenter() {
  const open = useOSStore((s) => s.notificationCenterOpen);
  const notifications = useOSStore((s) => s.notifications);
  const dismissNotification = useOSStore((s) => s.dismissNotification);
  const clearNotifications = useOSStore((s) => s.clearNotifications);
  const openApp = useOSStore((s) => s.openApp);

  const taskbarPosition = useOSStore((s) => s.settings.taskbarPosition);

  if (!open) return null;

  const dockPos =
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'bottom' : taskbarPosition ?? 'bottom';
  const posClass =
    dockPos === 'top'
      ? 'md:top-16 md:bottom-auto md:right-3 bottom-16 right-3'
      : dockPos === 'left'
      ? 'md:bottom-3 md:left-[76px] md:right-auto bottom-16 right-3'
      : 'bottom-16 right-3';

  return (
    <div
      role="dialog"
      aria-label="Notification Center"
      onPointerDown={(e) => e.stopPropagation()}
      className={`fixed ${posClass} z-[9100] w-[min(92vw,360px)] max-h-[min(72vh,520px)] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl shadow-2xl overflow-hidden text-slate-800 dark:text-slate-100`}
    >
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-blue-500" />
          <h2 className="text-sm font-semibold">Notifications</h2>
        </div>
        {notifications.length > 0 && (
          <button
            type="button"
            onClick={() => clearNotifications()}
            className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-rose-500 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear all
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {notifications.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <Bell className="w-7 h-7 mx-auto text-slate-300 dark:text-slate-700" />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No notifications right now.
            </p>
          </div>
        ) : (
          notifications.map((n) => (
            <div
              key={n.id}
              className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 flex items-start gap-2.5"
            >
              <div className="mt-0.5 shrink-0">
                {n.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                ) : n.type === 'warning' || n.type === 'error' ? (
                  <AlertTriangle className="w-4 h-4 text-amber-500" />
                ) : (
                  <Info className="w-4 h-4 text-blue-500" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold truncate">{n.title}</span>
                  <span className="text-[10px] text-slate-400 tabular-nums shrink-0">
                    {new Date(n.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 break-words">
                  {n.message}
                </p>
                {n.appId && (
                  <button
                    type="button"
                    onClick={() => openApp(n.appId!)}
                    className="mt-1.5 text-[11px] font-medium text-blue-500 hover:underline"
                  >
                    Open App
                  </button>
                )}
              </div>
              <button
                type="button"
                aria-label={`Dismiss ${n.title}`}
                onClick={() => dismissNotification(n.id)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
