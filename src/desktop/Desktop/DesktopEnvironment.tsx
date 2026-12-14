import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useOSStore } from '../../stores/useOSStore';
import { APP_MAP } from '../../core/ApplicationManager/appRegistry';
import { AppIcon } from '../../components/AppIcon';
import { WindowLayer } from '../../core/WindowManager/WindowLayer';
import { Taskbar } from '../Taskbar/Taskbar';
import { StartMenu } from '../StartMenu/StartMenu';
import { QuickSettingsPanel } from '../SystemTray/QuickSettingsPanel';
import { NotificationCenter } from '../SystemTray/NotificationCenter';
import { DesktopContextMenu } from '../ContextMenu/DesktopContextMenu';
import { osEventBus } from '../../core/EventSystem/eventBus';
import { normalizeMarqueeRect, rectsIntersect } from '../../core/WindowManager/selectionLogic';
import {
  createTextFile,
  importExternalFiles,
  importImageFromUrl,
  ROOT_FOLDER_IDS,
} from '../../core/FileSystem/vfsDb';
import {
  Activity,
  Cpu,
  Globe,
  HardDrive,
  Terminal,
  Wifi,
  X,
} from 'lucide-react';
import type { AppId } from '../../types/os';

function formatUptimeShort(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  const h = Math.floor(m / 60);
  if (h > 0) return `${h}h ${m % 60}m`;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

export function DesktopEnvironment() {
  const settings = useOSStore((s) => s.settings);
  const windows = useOSStore((s) => s.windows);
  const isOnline = useOSStore((s) => s.isOnline);
  const selectedDesktopApps = useOSStore((s) => s.selectedDesktopApps);
  const setSelectedDesktopApps = useOSStore((s) => s.setSelectedDesktopApps);
  const toggleSelectedDesktopApp = useOSStore((s) => s.toggleSelectedDesktopApp);
  const moveDesktopIconsBatch = useOSStore((s) => s.moveDesktopIconsBatch);
  const removeCustomDesktopLink = useOSStore((s) => s.removeCustomDesktopLink);
  const openApp = useOSStore((s) => s.openApp);
  const closeAllOverlays = useOSStore((s) => s.closeAllOverlays);
  const setStartMenuOpen = useOSStore((s) => s.setStartMenuOpen);
  const cycleAltTab = useOSStore((s) => s.cycleAltTab);
  const commitAltTab = useOSStore((s) => s.commitAltTab);
  const reclampAllWindows = useOSStore((s) => s.reclampAllWindows);
  const pushNotification = useOSStore((s) => s.pushNotification);

  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const [refreshFlash, setRefreshFlash] = useState(false);
  const [dropActive, setDropActive] = useState(false);
  const [uptimeSec, setUptimeSec] = useState(1);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [marquee, setMarquee] = useState<{
    startX: number;
    startY: number;
    endX: number;
    endY: number;
  } | null>(null);

  const iconRefs = useRef<Partial<Record<AppId, HTMLButtonElement | null>>>({});
  const marqueeActiveRef = useRef(false);

  const draggingIconRef = useRef<{
    appId: AppId;
    startX: number;
    startY: number;
    group: { appId: AppId; origCol: number; origRow: number }[];
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    if (!settings.showDesktopWidgets) return;
    const t = window.setInterval(() => setUptimeSec((u) => u + 1), 1000);
    return () => window.clearInterval(t);
  }, [settings.showDesktopWidgets]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeAllOverlays();
        setContextMenu(null);
        setSelectedDesktopApps([]);
        return;
      }

      if (e.key === 'Meta' && !e.ctrlKey && !e.altKey && !e.shiftKey) {
        setStartMenuOpen(!useOSStore.getState().startMenuOpen);
        return;
      }

      if (e.altKey && e.key === 'Tab') {
        e.preventDefault();
        cycleAltTab(e.shiftKey);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        osEventBus.emit('shortcut:save', { windowId: useOSStore.getState().activeWindowId });
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        osEventBus.emit('shortcut:new-folder', { windowId: useOSStore.getState().activeWindowId });
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Alt' && useOSStore.getState().altTabOpen) {
        commitAltTab();
      }
    };

    const onResize = () => {
      setIsMobile(window.innerWidth < 768);
      reclampAllWindows();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
    };
  }, [
    closeAllOverlays,
    setStartMenuOpen,
    cycleAltTab,
    commitAltTab,
    reclampAllWindows,
    setSelectedDesktopApps,
  ]);

  const updateMarqueeSelection = useCallback(
    (startX: number, startY: number, endX: number, endY: number) => {
      const box = normalizeMarqueeRect(startX, startY, endX, endY);
      if (box.width < 4 && box.height < 4) return;
      const hits: AppId[] = [];
      for (const [id, el] of Object.entries(iconRefs.current)) {
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (rectsIntersect(box, { x: r.left, y: r.top, width: r.width, height: r.height })) {
          hits.push(id as AppId);
        }
      }
      setSelectedDesktopApps(hits);
    },
    [setSelectedDesktopApps]
  );

  const handleDesktopPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    setContextMenu(null);
    closeAllOverlays();
    if (e.button !== 0) return;
    if (!e.ctrlKey && !e.metaKey) {
      setSelectedDesktopApps([]);
    }
    if (!isMobile) {
      marqueeActiveRef.current = true;
      setMarquee({
        startX: e.clientX,
        startY: e.clientY,
        endX: e.clientX,
        endY: e.clientY,
      });
    }
  };

  const handleDesktopPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!marqueeActiveRef.current || !marquee) return;
    const next = { ...marquee, endX: e.clientX, endY: e.clientY };
    setMarquee(next);
    updateMarqueeSelection(next.startX, next.startY, next.endX, next.endY);
  };

  const handleDesktopPointerUp = () => {
    if (marqueeActiveRef.current) {
      marqueeActiveRef.current = false;
      setMarquee(null);
    }
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    closeAllOverlays();
    setContextMenu({ x: e.clientX, y: e.clientY });
  };

  const handleRefresh = useCallback(() => {
    setRefreshFlash(true);
    window.setTimeout(() => setRefreshFlash(false), 180);
  }, []);

  const handleDesktopDrop = async (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    setDropActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const imported = await importExternalFiles(ROOT_FOLDER_IDS.DESKTOP, e.dataTransfer.files);
      osEventBus.emit('vfs:changed', { reason: 'desktop-drop' });
      pushNotification({
        title: 'Saved to Desktop',
        message: `Imported ${imported.length} file${imported.length > 1 ? 's' : ''} onto your local Desktop.`,
        appId: 'files',
        type: 'success',
      });
      return;
    }

    const clipRaw = e.dataTransfer.getData('application/x-lurax-clip');
    if (clipRaw) {
      try {
        const clip = JSON.parse(clipRaw) as { kind: 'image' | 'text'; url?: string; text?: string; title?: string };
        if (clip.kind === 'image' && clip.url) {
          const saved = await importImageFromUrl(
            ROOT_FOLDER_IDS.DESKTOP,
            clip.url,
            clip.title || 'web-image'
          );
          osEventBus.emit('vfs:changed', { reason: 'browser-image-drop' });
          pushNotification({
            title: 'Image saved to Desktop',
            message: `Saved ${saved.name} from Lurax Browser.`,
            appId: 'image-viewer',
            type: 'success',
          });
          return;
        }
        if (clip.kind === 'text' && clip.text) {
          const saved = await createTextFile(
            ROOT_FOLDER_IDS.DESKTOP,
            `${(clip.title || 'web-clip').replace(/[^a-z0-9_-]/gi, '_').slice(0, 28)}.txt`,
            clip.text
          );
          osEventBus.emit('vfs:changed', { reason: 'browser-text-drop' });
          pushNotification({
            title: 'Text clip saved',
            message: `Saved ${saved.name} to Desktop.`,
            appId: 'files',
            type: 'success',
          });
          return;
        }
      } catch {
        // fallback below
      }
    }

    const uri = e.dataTransfer.getData('text/uri-list') || '';
    const plain = e.dataTransfer.getData('text/plain') || '';
    const candidate = (uri || plain).trim();
    if (!candidate) return;

    if (/^https?:\/\/.+\.(png|jpe?g|gif|webp|avif)(\?.*)?$/i.test(candidate)) {
      try {
        const saved = await importImageFromUrl(ROOT_FOLDER_IDS.DESKTOP, candidate, 'dropped-image');
        osEventBus.emit('vfs:changed', { reason: 'url-image-drop' });
        pushNotification({
          title: 'Image saved',
          message: `Saved ${saved.name} to Desktop.`,
          appId: 'image-viewer',
          type: 'success',
        });
        return;
      } catch {
        // fallback to text clip
      }
    }

    const saved = await createTextFile(ROOT_FOLDER_IDS.DESKTOP, 'Desktop_Clip.txt', candidate);
    osEventBus.emit('vfs:changed', { reason: 'text-drop' });
    pushNotification({
      title: 'Clip saved to Desktop',
      message: `Saved ${saved.name} on this computer.`,
      appId: 'files',
      type: 'success',
    });
  };

  const visibleIcons = settings.desktopIcons.filter((item) =>
    settings.installedApps.includes(item.appId)
  );

  const marqueeBox = marquee
    ? normalizeMarqueeRect(marquee.startX, marquee.startY, marquee.endX, marquee.endY)
    : null;

  const dockPos = isMobile ? 'bottom' : settings.taskbarPosition;
  const iconCanvasSpacing =
    dockPos === 'left'
      ? 'h-full pl-[84px] p-4'
      : dockPos === 'top'
      ? 'h-full pt-[72px] p-4'
      : 'h-[calc(100%-64px)] md:h-[calc(100%-56px)] p-4';

  const grad = settings.wallpaperGradient;
  const wallpaperStyle: React.CSSProperties =
    settings.wallpaperMode === 'gradient' || settings.wallpaperMode === 'animated'
      ? {
          backgroundImage: `linear-gradient(${grad.angle}deg, ${grad.from}, ${grad.via}, ${grad.to})`,
          opacity: refreshFlash ? 0.65 : 1,
        }
      : {
          backgroundImage: `url(${settings.wallpaper})`,
          opacity: refreshFlash ? 0.65 : 1,
        };

  const customLinkBaseCol = Math.max(2, Math.ceil(visibleIcons.length / 6));

  return (
    <main
      aria-label="LuraxOS Desktop"
      onPointerDown={handleDesktopPointerDown}
      onPointerMove={handleDesktopPointerMove}
      onPointerUp={handleDesktopPointerUp}
      onContextMenu={handleContextMenu}
      onDragOver={(e) => {
        e.preventDefault();
        if (!dropActive) setDropActive(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDropActive(false);
      }}
      onDrop={(e) => void handleDesktopDrop(e)}
      className="relative w-full h-full overflow-hidden bg-slate-950 select-none"
    >
      {/* Wallpaper Layer */}
      <div
        className={`absolute inset-0 bg-cover bg-center transition-opacity duration-300 ${
          settings.wallpaperMode === 'animated' ? 'lurax-aurora-bg' : ''
        }`}
        style={wallpaperStyle}
        aria-hidden="true"
      />
      <div
        className="absolute inset-0 pointer-events-none bg-gradient-to-b from-slate-950/10 via-transparent to-slate-950/30 dark:from-slate-950/20 dark:to-slate-950/45"
        aria-hidden="true"
      />

      {/* Drop Overlay */}
      {dropActive && (
        <div className="absolute inset-3 z-[8900] pointer-events-none rounded-2xl border-2 border-dashed border-blue-400 bg-blue-500/10 backdrop-blur-[2px] flex items-center justify-center">
          <div className="px-4 py-2 rounded-xl bg-slate-900/85 text-white text-xs font-semibold shadow-lg">
            Drop files, images, or browser clips to save onto your Desktop
          </div>
        </div>
      )}

      {/* Linux Conky-Style Desktop HUD Widget */}
      {settings.showDesktopWidgets && !isMobile && (
        <aside
          aria-label="Linux Desktop System HUD"
          onPointerDown={(e) => e.stopPropagation()}
          style={{ borderRadius: 'var(--lurax-radius)' }}
          className={`fixed right-5 z-[2] w-64 p-3.5 border border-white/15 bg-slate-950/75 text-slate-100 backdrop-blur-xl shadow-2xl space-y-2.5 text-[11px] ${
            dockPos === 'top' ? 'top-20' : 'top-5'
          }`}
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <span className="font-mono font-semibold text-cyan-300 flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5" />
              lurax@kernel-6.8
            </span>
            <span className="font-mono text-[10px] text-emerald-400">UP {formatUptimeShort(uptimeSec)}</span>
          </div>
          <div className="grid grid-cols-2 gap-2 font-mono">
            <div className="p-2 rounded-lg bg-white/5 border border-white/5">
              <div className="text-[10px] text-slate-400 flex items-center gap-1">
                <Activity className="w-3 h-3 text-blue-400" />
                Windows
              </div>
              <div className="text-xs font-semibold mt-0.5 tabular-nums">{windows.length} active</div>
            </div>
            <div className="p-2 rounded-lg bg-white/5 border border-white/5">
              <div className="text-[10px] text-slate-400 flex items-center gap-1">
                <Cpu className="w-3 h-3 text-violet-400" />
                Cores
              </div>
              <div className="text-xs font-semibold mt-0.5 tabular-nums">
                {typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4} threads
              </div>
            </div>
          </div>
          <div className="space-y-1 font-mono text-[10px] text-slate-300">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 text-slate-400">
                <Wifi className="w-3 h-3 text-emerald-400" />
                Network
              </span>
              <span className="truncate max-w-[125px]">{isOnline ? settings.wifiSsid : 'Offline'}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 text-slate-400">
                <HardDrive className="w-3 h-3 text-amber-400" />
                Runtimes
              </span>
              <span className="truncate max-w-[125px]">
                {settings.installedPackages.join(', ') || 'bash'}
              </span>
            </div>
          </div>
        </aside>
      )}

      {/* Desktop Icons */}
      <div
        className={`relative z-0 w-full ${iconCanvasSpacing} ${
          isMobile ? 'grid grid-cols-4 gap-3 content-start overflow-y-auto' : ''
        }`}
      >
        {visibleIcons.map((iconPos) => {
          const app = APP_MAP[iconPos.appId];
          if (!app) return null;
          const isSelected = selectedDesktopApps.includes(iconPos.appId);
          const leftOffset = dockPos === 'left' ? 84 : 16;
          const topOffset = dockPos === 'top' ? 72 : 16;

          const desktopStyle: React.CSSProperties = isMobile
            ? {}
            : {
                position: 'absolute',
                left: leftOffset + iconPos.col * 96,
                top: topOffset + iconPos.row * 102,
              };

          return (
            <button
              key={iconPos.appId}
              ref={(el) => {
                iconRefs.current[iconPos.appId] = el;
              }}
              type="button"
              style={desktopStyle}
              aria-label={`Open ${app.name}`}
              aria-pressed={isSelected}
              onPointerDown={(e) => {
                e.stopPropagation();
                setContextMenu(null);
                if (e.ctrlKey || e.metaKey) {
                  toggleSelectedDesktopApp(iconPos.appId);
                } else if (!selectedDesktopApps.includes(iconPos.appId)) {
                  setSelectedDesktopApps([iconPos.appId]);
                }
                if (isMobile) return;

                const curSel = useOSStore.getState().selectedDesktopApps;
                const activeGroupIds = curSel.includes(iconPos.appId) ? curSel : [iconPos.appId];
                const group = activeGroupIds
                  .map((id) => settings.desktopIcons.find((i) => i.appId === id))
                  .filter((i): i is NonNullable<typeof i> => Boolean(i))
                  .map((i) => ({ appId: i.appId, origCol: i.col, origRow: i.row }));

                e.currentTarget.setPointerCapture(e.pointerId);
                draggingIconRef.current = {
                  appId: iconPos.appId,
                  startX: e.clientX,
                  startY: e.clientY,
                  group,
                  moved: false,
                };
              }}
              onPointerMove={(e) => {
                const d = draggingIconRef.current;
                if (!d || d.appId !== iconPos.appId) return;
                const dx = e.clientX - d.startX;
                const dy = e.clientY - d.startY;
                if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
                  d.moved = true;
                }
              }}
              onPointerUp={(e) => {
                const d = draggingIconRef.current;
                if (!d || d.appId !== iconPos.appId) return;
                if (d.moved) {
                  const dx = e.clientX - d.startX;
                  const dy = e.clientY - d.startY;
                  const dCol = Math.round(dx / 96);
                  const dRow = Math.round(dy / 102);
                  const maxCol = Math.max(1, Math.floor((window.innerWidth - 110) / 96));
                  const maxRow = Math.max(1, Math.floor((window.innerHeight - 170) / 102));
                  moveDesktopIconsBatch(
                    d.group.map((g) => ({
                      appId: g.appId,
                      col: Math.max(0, Math.min(maxCol, g.origCol + dCol)),
                      row: Math.max(0, Math.min(maxRow, g.origRow + dRow)),
                    }))
                  );
                } else if (isMobile) {
                  openApp(iconPos.appId);
                }
                draggingIconRef.current = null;
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                openApp(iconPos.appId);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  if (selectedDesktopApps.length > 1) {
                    selectedDesktopApps.forEach((id) => openApp(id));
                  } else {
                    openApp(iconPos.appId);
                  }
                }
              }}
              className={`w-[84px] p-2 rounded-xl flex flex-col items-center gap-1.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
                isSelected
                  ? 'bg-blue-500/30 ring-1 ring-blue-300/80 backdrop-blur-md'
                  : 'hover:bg-white/15 dark:hover:bg-slate-900/45'
              }`}
            >
              <AppIcon appId={iconPos.appId} size="lg" />
              <span className="px-1.5 py-0.5 rounded-md text-[11px] font-medium text-slate-900 bg-white/75 dark:bg-slate-950/50 dark:text-white backdrop-blur-[2px] text-center leading-tight line-clamp-2 shadow-xs">
                {app.shortName}
              </span>
            </button>
          );
        })}

        {/* User Pinned Custom Shortcuts / .desktop Entries */}
        {settings.customDesktopLinks.map((link, idx) => {
          const leftOffset = dockPos === 'left' ? 84 : 16;
          const topOffset = dockPos === 'top' ? 72 : 16;
          const desktopStyle: React.CSSProperties = isMobile
            ? {}
            : {
                position: 'absolute',
                left: leftOffset + (customLinkBaseCol + Math.floor(idx / 6)) * 96,
                top: topOffset + (idx % 6) * 102,
              };
          return (
            <div key={link.id} style={desktopStyle} className="group relative w-[84px]">
              <button
                type="button"
                aria-label={`Open shortcut ${link.label}`}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => {
                  if (isMobile) openApp(link.appId, { url: link.url, fileId: link.fileId });
                }}
                onDoubleClick={() => openApp(link.appId, { url: link.url, fileId: link.fileId })}
                className="w-full p-2 rounded-xl flex flex-col items-center gap-1.5 hover:bg-white/15 dark:hover:bg-slate-900/45 transition-colors"
              >
                {link.url ? (
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-cyan-500 to-blue-600 text-white flex items-center justify-center shadow-lg">
                    <Globe className="w-5 h-5" />
                  </div>
                ) : (
                  <AppIcon appId={link.appId} size="lg" />
                )}
                <span className="px-1.5 py-0.5 rounded-md text-[11px] font-medium text-slate-900 bg-white/75 dark:bg-slate-950/50 dark:text-white backdrop-blur-[2px] text-center leading-tight line-clamp-2 shadow-xs">
                  {link.label}
                </span>
              </button>
              <button
                type="button"
                aria-label={`Remove ${link.label}`}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => removeCustomDesktopLink(link.id)}
                className="opacity-0 group-hover:opacity-100 absolute top-1 right-1 w-4 h-4 rounded-full bg-slate-900/80 text-white flex items-center justify-center hover:bg-rose-600 transition-opacity"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Desktop Marquee Selection Rectangle */}
      {marqueeBox && (marqueeBox.width > 4 || marqueeBox.height > 4) && (
        <div
          data-testid="desktop-marquee"
          aria-hidden="true"
          style={{
            left: marqueeBox.x,
            top: marqueeBox.y,
            width: marqueeBox.width,
            height: marqueeBox.height,
            borderColor: settings.accentColor,
          }}
          className="fixed z-[5] pointer-events-none border rounded-sm bg-blue-500/20 backdrop-blur-[1px]"
        />
      )}

      {/* Window Layer */}
      <WindowLayer />

      {/* Overlays */}
      <StartMenu />
      <QuickSettingsPanel />
      <NotificationCenter />

      {contextMenu && (
        <DesktopContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          onClose={() => setContextMenu(null)}
          onRefreshDesktop={handleRefresh}
        />
      )}

      {/* Taskbar */}
      <Taskbar />
    </main>
  );
}
