import { useOSStore } from '../../stores/useOSStore';
import { WindowFrame } from './WindowFrame';
import { AppIcon } from '../../components/AppIcon';

export function WindowLayer() {
  const windows = useOSStore((s) => s.windows);
  const activeWindowId = useOSStore((s) => s.activeWindowId);
  const activeWorkspaceId = useOSStore((s) => s.activeWorkspaceId);
  const altTabOpen = useOSStore((s) => s.altTabOpen);
  const altTabIndex = useOSStore((s) => s.altTabIndex);
  const focusWindow = useOSStore((s) => s.focusWindow);

  const visibleWindows = windows.filter((w) => w.workspaceId === activeWorkspaceId);
  const sortedForAltTab = [...visibleWindows].sort((a, b) => b.zIndex - a.zIndex);

  return (
    <>
      <div className="fixed inset-0 pointer-events-none z-10">
        {visibleWindows.map((win) => (
          <div key={win.id} className="pointer-events-auto">
            <WindowFrame win={win} isActive={win.id === activeWindowId} />
          </div>
        ))}
      </div>

      {altTabOpen && sortedForAltTab.length > 0 && (
        <div
          className="fixed inset-0 z-[9500] flex items-center justify-center bg-slate-950/35 backdrop-blur-sm"
          role="dialog"
          aria-label="Window Switcher"
        >
          <div className="flex flex-wrap items-center justify-center gap-3 p-4 max-w-2xl rounded-2xl border border-white/15 bg-slate-900/90 text-slate-100 shadow-2xl">
            {sortedForAltTab.map((win, idx) => {
              const selected = idx === altTabIndex;
              return (
                <button
                  key={win.id}
                  type="button"
                  onClick={() => focusWindow(win.id)}
                  className={`flex flex-col items-center gap-2 w-28 p-3 rounded-xl border transition-colors ${
                    selected
                      ? 'bg-blue-600/25 border-blue-400 text-white'
                      : 'bg-white/5 border-transparent text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <AppIcon appId={win.appId} size="md" />
                  <span className="text-xs font-medium truncate w-full text-center">{win.title}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
