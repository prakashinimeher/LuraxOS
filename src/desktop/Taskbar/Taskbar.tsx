import { useEffect, useState } from 'react';
import {
  Bell,
  Layers,
  Search,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useOSStore } from '../../stores/useOSStore';
import { AppIcon, LuraxLogo } from '../../components/AppIcon';
import { APP_MAP } from '../../core/ApplicationManager/appRegistry';
import type { AppId } from '../../types/os';

export function Taskbar() {
  const settings = useOSStore((s) => s.settings);
  const windows = useOSStore((s) => s.windows);
  const activeWindowId = useOSStore((s) => s.activeWindowId);
  const activeWorkspaceId = useOSStore((s) => s.activeWorkspaceId);
  const workspaces = useOSStore((s) => s.workspaces);
  const switchWorkspace = useOSStore((s) => s.switchWorkspace);

  const startMenuOpen = useOSStore((s) => s.startMenuOpen);
  const setStartMenuOpen = useOSStore((s) => s.setStartMenuOpen);
  const quickSettingsOpen = useOSStore((s) => s.quickSettingsOpen);
  const setQuickSettingsOpen = useOSStore((s) => s.setQuickSettingsOpen);
  const notificationCenterOpen = useOSStore((s) => s.notificationCenterOpen);
  const setNotificationCenterOpen = useOSStore((s) => s.setNotificationCenterOpen);
  const notifications = useOSStore((s) => s.notifications);
  const isOnline = useOSStore((s) => s.isOnline);
  const openApp = useOSStore((s) => s.openApp);
  const focusWindow = useOSStore((s) => s.focusWindow);
  const minimizeWindow = useOSStore((s) => s.minimizeWindow);

  const [now, setNow] = useState(() => new Date());
  const [hoveredAutoHide, setHoveredAutoHide] = useState(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15000);
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  const wsWindows = windows.filter((w) => w.workspaceId === activeWorkspaceId);
  const unreadCount = notifications.filter((n) => !n.read).length;

  const pinnedAppIds = settings.pinnedApps.filter((id) => settings.installedApps.includes(id));
  const runningUnpinned = wsWindows.filter((w) => !pinnedAppIds.includes(w.appId));

  const handlePinnedClick = (appId: AppId) => {
    const matching = wsWindows.filter((w) => w.appId === appId);
    if (matching.length === 0) {
      openApp(appId);
      return;
    }
    const activeMatch = matching.find((w) => w.id === activeWindowId && !w.isMinimized);
    if (activeMatch) {
      minimizeWindow(activeMatch.id);
    } else {
      const target = matching[matching.length - 1];
      focusWindow(target.id);
    }
  };

  const dockPos = isMobile ? 'bottom' : settings.taskbarPosition ?? 'bottom';
  const hiddenByAutoHide =
    settings.taskbarAutoHide &&
    !hoveredAutoHide &&
    !startMenuOpen &&
    !quickSettingsOpen &&
    !notificationCenterOpen;

  const dockStyle = {
    backdropFilter: `blur(${settings.blurAmount ?? 20}px)`,
  };

  if (dockPos === 'left') {
    return (
      <div
        onMouseEnter={() => setHoveredAutoHide(true)}
        onMouseLeave={() => setHoveredAutoHide(false)}
        className="fixed top-0 bottom-0 left-0 z-[9000] pointer-events-auto flex"
      >
        {settings.taskbarAutoHide && hiddenByAutoHide && (
          <div className="w-2 h-full bg-transparent" aria-hidden="true" />
        )}
        <aside
          aria-label="LuraxOS Taskbar"
          style={dockStyle}
          className={`w-[68px] h-full py-2.5 px-1.5 border-r border-slate-200/80 dark:border-slate-800/90 bg-white/85 dark:bg-slate-950/85 flex flex-col items-center justify-between gap-2 transition-transform duration-200 ${
            hiddenByAutoHide ? '-translate-x-full' : 'translate-x-0'
          }`}
        >
          <div className="flex flex-col items-center gap-1.5">
            <button
              type="button"
              aria-label="Open Start Menu"
              aria-expanded={startMenuOpen}
              onClick={() => setStartMenuOpen(!startMenuOpen)}
              className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors ${
                startMenuOpen
                  ? 'bg-blue-600/20 text-blue-500'
                  : 'hover:bg-slate-200/70 dark:hover:bg-slate-800/80'
              }`}
            >
              <LuraxLogo className="w-6 h-6" />
            </button>
            <button
              type="button"
              aria-label="Search Apps"
              onClick={() => setStartMenuOpen(true)}
              className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/80"
            >
              <Search className="w-4 h-4" />
            </button>
          </div>

          <nav
            aria-label="Taskbar Applications"
            className="flex-1 min-h-0 flex flex-col items-center gap-1.5 overflow-y-auto py-1"
          >
            {pinnedAppIds.map((appId) => {
              const app = APP_MAP[appId];
              if (!app) return null;
              const runningList = wsWindows.filter((w) => w.appId === appId);
              const isRunning = runningList.length > 0;
              const isActive = runningList.some((w) => w.id === activeWindowId && !w.isMinimized);

              return (
                <button
                  key={appId}
                  type="button"
                  aria-label={`${app.name}${isRunning ? ' (Running)' : ''}`}
                  title={app.name}
                  onClick={() => handlePinnedClick(appId)}
                  className={`relative w-11 h-11 rounded-xl flex items-center justify-center transition-colors shrink-0 ${
                    isActive
                      ? 'bg-slate-200/90 dark:bg-slate-800'
                      : isRunning
                      ? 'bg-slate-100/70 dark:bg-slate-800/50'
                      : 'hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <AppIcon appId={appId} size="sm" />
                  {isRunning && (
                    <span
                      className="absolute left-0.5 top-1/2 -translate-y-1/2 w-1 rounded-full"
                      style={{
                        height: isActive ? 16 : 6,
                        backgroundColor: settings.accentColor,
                      }}
                    />
                  )}
                </button>
              );
            })}

            {runningUnpinned.map((win) => {
              const isActive = win.id === activeWindowId && !win.isMinimized;
              return (
                <button
                  key={win.id}
                  type="button"
                  aria-label={win.title}
                  title={win.title}
                  onClick={() => {
                    if (isActive) minimizeWindow(win.id);
                    else focusWindow(win.id);
                  }}
                  className={`relative w-11 h-11 rounded-xl flex items-center justify-center transition-colors shrink-0 ${
                    isActive
                      ? 'bg-slate-200/90 dark:bg-slate-800'
                      : 'bg-slate-100/70 dark:bg-slate-800/50'
                  }`}
                >
                  <AppIcon appId={win.appId} size="sm" />
                  <span
                    className="absolute left-0.5 top-1/2 -translate-y-1/2 w-1 rounded-full"
                    style={{
                      height: isActive ? 16 : 6,
                      backgroundColor: settings.accentColor,
                    }}
                  />
                </button>
              );
            })}
          </nav>

          <div className="flex flex-col items-center gap-1.5">
            <button
              type="button"
              aria-label="Quick Settings"
              onClick={() => setQuickSettingsOpen(!quickSettingsOpen)}
              className="w-10 h-10 rounded-xl flex items-center justify-center hover:bg-slate-200/70 dark:hover:bg-slate-800"
            >
              {isOnline ? (
                <Wifi className="w-4 h-4 text-slate-700 dark:text-slate-200" />
              ) : (
                <WifiOff className="w-4 h-4 text-rose-500" />
              )}
            </button>
            <button
              type="button"
              aria-label={`Notifications (${unreadCount} unread)`}
              onClick={() => setNotificationCenterOpen(!notificationCenterOpen)}
              className="relative w-10 h-10 rounded-xl flex items-center justify-center hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[14px] h-[14px] px-1 rounded-full bg-blue-600 text-white text-[9px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              aria-label="Open Clock and Calendar"
              onClick={() => openApp('calendar')}
              className="text-[10px] font-semibold tabular-nums text-slate-700 dark:text-slate-200 py-1"
            >
              {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </button>
          </div>
        </aside>
      </div>
    );
  }

  const isTop = dockPos === 'top';

  return (
    <div
      onMouseEnter={() => setHoveredAutoHide(true)}
      onMouseLeave={() => setHoveredAutoHide(false)}
      className={`fixed left-0 right-0 z-[9000] pointer-events-auto ${
        isTop ? 'top-0' : 'bottom-0'
      }`}
    >
      {settings.taskbarAutoHide && hiddenByAutoHide && !isTop && (
        <div className="h-2 w-full bg-transparent" aria-hidden="true" />
      )}

      <footer
        aria-label="LuraxOS Taskbar"
        style={dockStyle}
        className={`h-16 md:h-14 px-2.5 md:px-4 ${
          isTop ? 'border-b' : 'border-t'
        } border-slate-200/80 dark:border-slate-800/90 bg-white/85 dark:bg-slate-950/85 flex items-center justify-between gap-2 transition-transform duration-200 ${
          hiddenByAutoHide ? (isTop ? '-translate-y-full' : 'translate-y-full') : 'translate-y-0'
        }`}
      >
        {/* Left */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            aria-label="Open Start Menu"
            aria-expanded={startMenuOpen}
            onClick={() => setStartMenuOpen(!startMenuOpen)}
            className={`min-h-[40px] min-w-[40px] px-2.5 rounded-xl flex items-center justify-center transition-colors ${
              settings.taskbarAlign === 'center' ? 'md:hidden' : ''
            } ${
              startMenuOpen
                ? 'bg-blue-600/20 text-blue-600 dark:text-blue-400'
                : 'hover:bg-slate-200/70 dark:hover:bg-slate-800/80 text-slate-800 dark:text-slate-100'
            }`}
          >
            <LuraxLogo className="w-6 h-6" />
          </button>
          {settings.taskbarAlign === 'left' && (
            <button
              type="button"
              aria-label="Search Apps"
              onClick={() => setStartMenuOpen(true)}
              className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl hidden sm:flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/80 transition-colors"
            >
              <Search className="w-4 h-4" />
            </button>
          )}

          {/* Workspace Quick Switcher */}
          <div className="hidden lg:flex items-center gap-1 p-1 rounded-xl bg-slate-100/80 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800">
            <Layers className="w-3.5 h-3.5 text-slate-400 ml-1.5 mr-0.5" />
            {workspaces.map((ws) => (
              <button
                key={ws.id}
                type="button"
                onClick={() => switchWorkspace(ws.id)}
                className={`px-2 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                  ws.id === activeWorkspaceId
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {ws.name}
              </button>
            ))}
          </div>
        </div>

        {/* Center Dock */}
        <nav
          aria-label="Taskbar Applications"
          className={`flex-1 min-w-0 flex items-center gap-1 overflow-x-auto py-1 ${
            settings.taskbarAlign === 'left'
              ? 'justify-start ml-1 md:ml-2'
              : 'justify-start sm:justify-center'
          }`}
        >
          {settings.taskbarAlign === 'center' && (
            <>
              <button
                type="button"
                aria-label="Open Start Menu"
                aria-expanded={startMenuOpen}
                onClick={() => setStartMenuOpen(!startMenuOpen)}
                className={`hidden md:flex min-h-[40px] min-w-[40px] px-2.5 rounded-xl items-center justify-center transition-colors shrink-0 ${
                  startMenuOpen
                    ? 'bg-blue-600/20 text-blue-600 dark:text-blue-400'
                    : 'hover:bg-slate-200/70 dark:hover:bg-slate-800/80'
                }`}
              >
                <LuraxLogo className="w-6 h-6" />
              </button>
              <button
                type="button"
                aria-label="Search Apps"
                onClick={() => setStartMenuOpen(true)}
                className="min-h-[40px] min-w-[40px] rounded-xl hidden sm:flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/80 transition-colors shrink-0"
              >
                <Search className="w-4 h-4" />
              </button>
              <div className="hidden md:block w-px h-5 bg-slate-300/70 dark:bg-slate-700/70 mx-1 shrink-0" />
            </>
          )}

          {pinnedAppIds.map((appId) => {
            const app = APP_MAP[appId];
            if (!app) return null;
            const runningList = wsWindows.filter((w) => w.appId === appId);
            const isRunning = runningList.length > 0;
            const isActive = runningList.some((w) => w.id === activeWindowId && !w.isMinimized);

            return (
              <button
                key={appId}
                type="button"
                aria-label={`${app.name}${isRunning ? ' (Running)' : ''}`}
                title={app.name}
                onClick={() => handlePinnedClick(appId)}
                className={`relative min-h-[40px] min-w-[40px] px-2 rounded-xl flex items-center justify-center transition-colors shrink-0 ${
                  isActive
                    ? 'bg-slate-200/90 dark:bg-slate-800 shadow-inner'
                    : isRunning
                    ? 'bg-slate-100/70 dark:bg-slate-800/50 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                    : 'hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
                }`}
              >
                <AppIcon appId={appId} size="sm" />
                {isRunning && (
                  <span
                    className="absolute bottom-1 left-1/2 -translate-x-1/2 h-0.5 rounded-full transition-all"
                    style={{
                      width: isActive ? 16 : 6,
                      backgroundColor: settings.accentColor,
                    }}
                  />
                )}
              </button>
            );
          })}

          {runningUnpinned.map((win) => {
            const isActive = win.id === activeWindowId && !win.isMinimized;
            return (
              <button
                key={win.id}
                type="button"
                aria-label={win.title}
                title={win.title}
                onClick={() => {
                  if (isActive) minimizeWindow(win.id);
                  else focusWindow(win.id);
                }}
                className={`relative min-h-[40px] min-w-[40px] px-2 rounded-xl flex items-center gap-1.5 transition-colors shrink-0 ${
                  isActive
                    ? 'bg-slate-200/90 dark:bg-slate-800'
                    : 'bg-slate-100/70 dark:bg-slate-800/50 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
              >
                <AppIcon appId={win.appId} size="sm" />
                <span className="hidden xl:inline text-xs font-medium text-slate-700 dark:text-slate-200 max-w-[90px] truncate">
                  {win.title}
                </span>
                <span
                  className="absolute bottom-1 left-1/2 -translate-x-1/2 h-0.5 rounded-full"
                  style={{
                    width: isActive ? 16 : 6,
                    backgroundColor: settings.accentColor,
                  }}
                />
              </button>
            );
          })}
        </nav>

        {/* Right: System Tray */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            aria-label="Quick Settings"
            aria-expanded={quickSettingsOpen}
            onClick={() => setQuickSettingsOpen(!quickSettingsOpen)}
            className={`min-h-[40px] px-2 rounded-xl flex items-center gap-2 text-slate-700 dark:text-slate-200 transition-colors ${
              quickSettingsOpen
                ? 'bg-blue-600/20 text-blue-600 dark:text-blue-400'
                : 'hover:bg-slate-200/70 dark:hover:bg-slate-800/80'
            }`}
          >
            {isOnline ? (
              <Wifi className="w-3.5 h-3.5" aria-label="Online" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-rose-500" aria-label="Offline" />
            )}
            {settings.soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 hidden sm:block" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
            )}
            <SlidersHorizontal className="w-3.5 h-3.5 hidden md:block" />
          </button>

          <button
            type="button"
            aria-label={`Notifications (${unreadCount} unread)`}
            aria-expanded={notificationCenterOpen}
            onClick={() => setNotificationCenterOpen(!notificationCenterOpen)}
            className={`relative min-h-[40px] min-w-[40px] px-2 rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-200 transition-colors ${
              notificationCenterOpen
                ? 'bg-blue-600/20 text-blue-600 dark:text-blue-400'
                : 'hover:bg-slate-200/70 dark:hover:bg-slate-800/80'
            }`}
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[14px] h-[14px] px-1 rounded-full bg-blue-600 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            aria-label="Open Clock and Calendar"
            onClick={() => openApp('calendar')}
            className="min-h-[40px] px-2.5 rounded-xl text-right hover:bg-slate-200/70 dark:hover:bg-slate-800/80 transition-colors hidden sm:block"
          >
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 tabular-nums leading-tight">
              {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums leading-tight">
              {now.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
            </div>
          </button>
        </div>
      </footer>

      {settings.taskbarAutoHide && hiddenByAutoHide && isTop && (
        <div className="h-2 w-full bg-transparent" aria-hidden="true" />
      )}
    </div>
  );
}
