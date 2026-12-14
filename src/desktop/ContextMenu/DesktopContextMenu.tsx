import {
  Activity,
  FolderPlus,
  Image,
  LayoutGrid,
  Package,
  RefreshCw,
  Settings,
  Sparkles,
  SunMoon,
  Terminal,
  Wifi,
} from 'lucide-react';
import { useOSStore } from '../../stores/useOSStore';
import { createFolder, ROOT_FOLDER_IDS } from '../../core/FileSystem/vfsDb';
import { osEventBus } from '../../core/EventSystem/eventBus';

interface Props {
  x: number;
  y: number;
  onClose: () => void;
  onRefreshDesktop: () => void;
}

export function DesktopContextMenu({ x, y, onClose, onRefreshDesktop }: Props) {
  const openApp = useOSStore((s) => s.openApp);
  const theme = useOSStore((s) => s.settings.theme);
  const showDesktopWidgets = useOSStore((s) => s.settings.showDesktopWidgets);
  const setTheme = useOSStore((s) => s.setTheme);
  const updateSettings = useOSStore((s) => s.updateSettings);
  const selectedDesktopApps = useOSStore((s) => s.selectedDesktopApps);
  const pushNotification = useOSStore((s) => s.pushNotification);

  const clampedX = Math.min(x, (typeof window !== 'undefined' ? window.innerWidth : 1440) - 220);
  const clampedY = Math.min(y, (typeof window !== 'undefined' ? window.innerHeight : 900) - 390);

  const handleNewFolder = async () => {
    onClose();
    const folder = await createFolder(ROOT_FOLDER_IDS.DESKTOP, 'New Folder');
    osEventBus.emit('vfs:changed', { reason: 'desktop-new-folder' });
    pushNotification({
      title: 'Folder created',
      message: `Created "${folder.name}" in Desktop.`,
      appId: 'files',
      type: 'success',
    });
    openApp('files', { folderId: ROOT_FOLDER_IDS.DESKTOP });
  };

  return (
    <div
      role="menu"
      aria-label="Desktop Context Menu"
      style={{ left: Math.max(8, clampedX), top: Math.max(8, clampedY) }}
      className="fixed z-[9200] w-52 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl shadow-2xl py-1.5 text-xs text-slate-800 dark:text-slate-100"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {selectedDesktopApps.length > 1 && (
        <>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              selectedDesktopApps.forEach((id) => openApp(id));
              onClose();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left font-semibold text-blue-600 dark:text-blue-400"
          >
            <span>Open Selected ({selectedDesktopApps.length})</span>
          </button>
          <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
        </>
      )}

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onRefreshDesktop();
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left"
      >
        <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
        <span>Refresh Desktop</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={handleNewFolder}
        className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left"
      >
        <FolderPlus className="w-3.5 h-3.5 text-blue-500" />
        <span>New Folder</span>
      </button>

      <div className="my-1 border-t border-slate-200 dark:border-slate-800" />

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          openApp('settings', { section: 'theme-studio' });
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left"
      >
        <Sparkles className="w-3.5 h-3.5 text-fuchsia-500" />
        <span>Theme Studio</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          openApp('settings', { section: 'wallpaper' });
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left"
      >
        <Image className="w-3.5 h-3.5 text-indigo-500" />
        <span>Change Wallpaper</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          updateSettings({ showDesktopWidgets: !showDesktopWidgets });
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left"
      >
        <LayoutGrid className="w-3.5 h-3.5 text-cyan-500" />
        <span>{showDesktopWidgets ? 'Hide Desktop HUD' : 'Show Desktop HUD'}</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          setTheme(theme === 'dark' ? 'light' : 'dark');
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left"
      >
        <SunMoon className="w-3.5 h-3.5 text-amber-500" />
        <span>Switch to {theme === 'dark' ? 'Light' : 'Dark'} Theme</span>
      </button>

      <div className="my-1 border-t border-slate-200 dark:border-slate-800" />

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          openApp('terminal');
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left"
      >
        <Terminal className="w-3.5 h-3.5 text-violet-500" />
        <span>Open Terminal</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          openApp('runner');
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left"
      >
        <Package className="w-3.5 h-3.5 text-emerald-500" />
        <span>Lurax App Runner</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          openApp('task-manager');
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left"
      >
        <Activity className="w-3.5 h-3.5 text-emerald-500" />
        <span>Task Manager</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          openApp('settings', { section: 'network' });
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left"
      >
        <Wifi className="w-3.5 h-3.5 text-cyan-500" />
        <span>Wi-Fi &amp; Network</span>
      </button>

      <div className="my-1 border-t border-slate-200 dark:border-slate-800" />

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          openApp('settings', { section: 'personalization' });
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left"
      >
        <Settings className="w-3.5 h-3.5 text-slate-500" />
        <span>System Settings</span>
      </button>
    </div>
  );
}
