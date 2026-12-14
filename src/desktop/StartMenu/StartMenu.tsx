import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  LogOut,
  Pin,
  PinOff,
  RotateCcw,
  Search,
  Settings,
  User,
} from 'lucide-react';
import { useOSStore } from '../../stores/useOSStore';
import { APP_CATALOG, APP_MAP } from '../../core/ApplicationManager/appRegistry';
import { AppIcon } from '../../components/AppIcon';
import { PWAInstallButton } from '../../components/PWAInstallButton';
import { getAllNotes } from '../../core/FileSystem/vfsDb';
import type { NoteItem } from '../../types/os';

export function StartMenu() {
  const startMenuOpen = useOSStore((s) => s.startMenuOpen);
  const setStartMenuOpen = useOSStore((s) => s.setStartMenuOpen);
  const settings = useOSStore((s) => s.settings);
  const openApp = useOSStore((s) => s.openApp);
  const togglePinApp = useOSStore((s) => s.togglePinApp);
  const user = useOSStore((s) => s.user);
  const restartOS = useOSStore((s) => s.restartOS);
  const signOutSession = useOSStore((s) => s.signOutSession);

  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<'pinned' | 'all'>('pinned');
  const [recentNotes, setRecentNotes] = useState<NoteItem[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!startMenuOpen) {
      setQuery('');
      return;
    }
    window.setTimeout(() => inputRef.current?.focus(), 40);
    void getAllNotes().then((items) => setRecentNotes(items.slice(0, 4)));
  }, [startMenuOpen]);

  const installedApps = useMemo(
    () => APP_CATALOG.filter((app) => settings.installedApps.includes(app.id)),
    [settings.installedApps]
  );

  const filteredApps = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      if (viewMode === 'pinned') {
        return settings.pinnedApps
          .map((id) => APP_MAP[id])
          .filter((a) => a && settings.installedApps.includes(a.id));
      }
      return [...installedApps].sort((a, b) => a.name.localeCompare(b.name));
    }
    return installedApps.filter(
      (app) =>
        app.name.toLowerCase().includes(q) ||
        app.description.toLowerCase().includes(q) ||
        app.category.toLowerCase().includes(q)
    );
  }, [query, viewMode, settings.pinnedApps, settings.installedApps, installedApps]);

  if (!startMenuOpen) return null;

  const alignLeft = settings.taskbarAlign === 'left';
  const dockPos =
    typeof window !== 'undefined' && window.innerWidth < 768
      ? 'bottom'
      : settings.taskbarPosition ?? 'bottom';

  const posClass =
    dockPos === 'left'
      ? 'md:top-3 md:bottom-auto md:left-[76px] bottom-16 left-3'
      : dockPos === 'top'
      ? alignLeft
        ? 'md:top-16 md:bottom-auto md:left-3 bottom-16 left-3'
        : 'md:top-16 md:bottom-auto md:left-1/2 md:-translate-x-1/2 bottom-16 left-1/2 -translate-x-1/2'
      : alignLeft
      ? 'bottom-16 left-3'
      : 'bottom-16 left-1/2 -translate-x-1/2';

  return (
    <div
      role="dialog"
      aria-label="Start Menu"
      onPointerDown={(e) => e.stopPropagation()}
      className={`fixed z-[9100] w-[min(94vw,540px)] max-h-[calc(100dvh-84px)] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl shadow-2xl overflow-hidden ${posClass}`}
    >
      {/* Search Bar */}
      <div className="p-3.5 sm:p-4 pb-3 border-b border-slate-200/80 dark:border-slate-800">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search apps, tools, and settings..."
            aria-label="Search applications"
            className="w-full pl-9 pr-3 py-2 text-sm rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
          />
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-5">
        {/* Apps Header */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {query.trim() ? 'Search Results' : viewMode === 'pinned' ? 'Pinned Applications' : 'All Applications'}
            </h2>
            {!query.trim() && (
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setViewMode('pinned')}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    viewMode === 'pinned'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Pinned
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('all')}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    viewMode === 'all'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  All Apps ({installedApps.length})
                </button>
              </div>
            )}
          </div>

          {filteredApps.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
              No matching applications found.
            </p>
          ) : viewMode === 'pinned' && !query.trim() ? (
            <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
              {filteredApps.map((app) => (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => openApp(app.id)}
                  className="group flex flex-col items-center gap-1.5 p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors text-center"
                >
                  <AppIcon appId={app.id} size="md" />
                  <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200 truncate w-full">
                    {app.shortName}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="space-y-1">
              {filteredApps.map((app) => {
                const isPinned = settings.pinnedApps.includes(app.id);
                return (
                  <div
                    key={app.id}
                    className="flex items-center justify-between gap-2 p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => openApp(app.id)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left"
                    >
                      <AppIcon appId={app.id} size="sm" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {app.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {app.category} · {app.description}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      aria-label={isPinned ? `Unpin ${app.name}` : `Pin ${app.name}`}
                      title={isPinned ? 'Unpin from Start & Taskbar' : 'Pin to Start & Taskbar'}
                      onClick={() => togglePinApp(app.id)}
                      className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700/60 transition-colors shrink-0"
                    >
                      {isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recommended / Recent Documents */}
        {!query.trim() && recentNotes.length > 0 && (
          <div>
            <h2 className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
              Recent Notes &amp; Documents
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {recentNotes.map((note) => (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => openApp('notes', { noteId: note.id })}
                  className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors text-left"
                >
                  <div className="w-7 h-7 rounded-lg bg-sky-500/10 text-sky-500 flex items-center justify-center shrink-0">
                    <FileText className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">
                      {note.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {new Date(note.updatedAt).toLocaleDateString()}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Footer: Profile + Settings + Power */}
      <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/60 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            openApp('settings', { section: settings.localOnlyMode ? 'storage' : 'account' });
            setStartMenuOpen(false);
          }}
          className="flex items-center gap-2.5 px-2 py-1.5 rounded-xl hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors min-w-0"
        >
          {user?.photoURL && !settings.localOnlyMode ? (
            <img
              src={user.photoURL}
              alt={user.displayName}
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-full object-cover shrink-0"
            />
          ) : (
            <div className="w-7 h-7 rounded-full bg-blue-600/20 text-blue-500 flex items-center justify-center shrink-0">
              <User className="w-3.5 h-3.5" />
            </div>
          )}
          <div className="min-w-0 text-left">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
              {user && !settings.localOnlyMode ? user.displayName : 'This Computer'}
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
              {user && !settings.localOnlyMode
                ? user.email || 'Cloud synced'
                : 'Private local storage'}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <PWAInstallButton compact />
          <button
            type="button"
            aria-label="Open System Settings"
            title="System Settings"
            onClick={() => openApp('settings')}
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Restart LuraxOS"
            title="Restart LuraxOS"
            onClick={() => restartOS()}
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Lock or Sign Out Session"
            title="Lock Session"
            onClick={() => signOutSession()}
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-rose-500/15 hover:text-rose-500 transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
