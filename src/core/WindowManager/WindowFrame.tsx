import React, { Suspense, useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  Minus,
  MoveRight,
  PanelLeft,
  PanelRight,
  Pin,
  X,
} from 'lucide-react';
import type { WindowState } from '../../types/os';
import { useOSStore } from '../../stores/useOSStore';
import { APP_COMPONENTS, APP_MAP } from '../ApplicationManager/appRegistry';
import { AppIcon } from '../../components/AppIcon';
import { ErrorBoundary } from '../../components/ErrorBoundary';

type ResizeDir = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return `rgba(15, 23, 42, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function WindowFrame({
  win,
  isActive,
}: {
  win: WindowState;
  isActive: boolean;
}) {
  const focusWindow = useOSStore((s) => s.focusWindow);
  const closeWindow = useOSStore((s) => s.closeWindow);
  const minimizeWindow = useOSStore((s) => s.minimizeWindow);
  const toggleMaximizeWindow = useOSStore((s) => s.toggleMaximizeWindow);
  const snapWindow = useOSStore((s) => s.snapWindow);
  const toggleAlwaysOnTop = useOSStore((s) => s.toggleAlwaysOnTop);
  const updateWindowRect = useOSStore((s) => s.updateWindowRect);
  const workspaces = useOSStore((s) => s.workspaces);
  const moveWindowToWorkspace = useOSStore((s) => s.moveWindowToWorkspace);
  const settings = useOSStore((s) => s.settings);

  const [wsMenuOpen, setWsMenuOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const resizeRef = useRef<{
    dir: ResizeDir;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  if (win.isMinimized) return null;

  const AppComponent = APP_COMPONENTS[win.appId];
  const appDef = APP_MAP[win.appId];
  const maximized = win.isMaximized || isMobile;
  const dockPos = isMobile ? 'bottom' : settings.taskbarPosition;
  const effectiveZ = win.zIndex + (win.alwaysOnTop ? 5000 : 0);

  const handleTitlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    focusWindow(win.id);
    if (maximized) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: win.x,
      origY: win.y,
    };
  };

  const handleTitlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    updateWindowRect(win.id, {
      x: dragRef.current.origX + dx,
      y: dragRef.current.origY + dy,
    });
  };

  const handleTitlePointerUp = () => {
    dragRef.current = null;
  };

  const handleResizePointerDown = (dir: ResizeDir, e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    focusWindow(win.id);
    if (maximized) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    resizeRef.current = {
      dir,
      startX: e.clientX,
      startY: e.clientY,
      origX: win.x,
      origY: win.y,
      origW: win.width,
      origH: win.height,
    };
  };

  const handleResizePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = resizeRef.current;
    if (!r) return;
    const dx = e.clientX - r.startX;
    const dy = e.clientY - r.startY;

    let nextX = r.origX;
    let nextY = r.origY;
    let nextW = r.origW;
    let nextH = r.origH;

    if (r.dir.includes('e')) nextW = Math.max(win.minWidth, r.origW + dx);
    if (r.dir.includes('s')) nextH = Math.max(win.minHeight, r.origH + dy);
    if (r.dir.includes('w')) {
      const candidateW = Math.max(win.minWidth, r.origW - dx);
      nextX = r.origX + (r.origW - candidateW);
      nextW = candidateW;
    }
    if (r.dir.includes('n')) {
      const candidateH = Math.max(win.minHeight, r.origH - dy);
      nextY = Math.max(0, r.origY + (r.origH - candidateH));
      nextH = candidateH;
    }

    updateWindowRect(win.id, { x: nextX, y: nextY, width: nextW, height: nextH });
  };

  const handleResizePointerUp = () => {
    resizeRef.current = null;
  };

  const frameStyle: React.CSSProperties = maximized
    ? {
        top: dockPos === 'top' ? 56 : 0,
        left: dockPos === 'left' ? 68 : 0,
        right: 0,
        bottom: dockPos === 'bottom' ? (isMobile ? 64 : 56) : 0,
        zIndex: effectiveZ,
        borderRadius: 0,
      }
    : {
        transform: `translate3d(${win.x}px, ${win.y}px, 0)`,
        width: win.width,
        height: win.height,
        zIndex: effectiveZ,
        borderRadius: `${settings.windowRadius ?? 12}px`,
      };

  const resizeHandles: { dir: ResizeDir; className: string }[] = [
    { dir: 'n', className: 'top-0 left-2 right-2 h-1.5 cursor-n-resize' },
    { dir: 's', className: 'bottom-0 left-2 right-2 h-1.5 cursor-s-resize' },
    { dir: 'e', className: 'top-2 bottom-2 right-0 w-1.5 cursor-e-resize' },
    { dir: 'w', className: 'top-2 bottom-2 left-0 w-1.5 cursor-w-resize' },
    { dir: 'nw', className: 'top-0 left-0 w-3 h-3 cursor-nw-resize' },
    { dir: 'ne', className: 'top-0 right-0 w-3 h-3 cursor-ne-resize' },
    { dir: 'sw', className: 'bottom-0 left-0 w-3 h-3 cursor-sw-resize' },
    { dir: 'se', className: 'bottom-0 right-0 w-3 h-3 cursor-se-resize' },
  ];

  const bgAlpha = isMobile ? 0.98 : Math.max(0.55, (settings.glassOpacity ?? 92) / 100);
  const glassSurfaceBg =
    settings.theme === 'dark'
      ? hexToRgba(settings.surfaceColor || '#0f172a', bgAlpha)
      : `rgba(255, 255, 255, ${Math.max(0.82, bgAlpha)})`;

  return (
    <section
      data-testid={`window-${win.appId}`}
      aria-label={win.title}
      onPointerDown={() => {
        if (!isActive) focusWindow(win.id);
      }}
      style={{
        ...frameStyle,
        backgroundColor: glassSurfaceBg,
        backdropFilter: `blur(${settings.blurAmount ?? 20}px)`,
        boxShadow: isActive
          ? `0 22px 55px -12px rgba(2, 6, 23, 0.65), 0 0 0 1px ${settings.accentColor}66`
          : '0 14px 36px -14px rgba(2, 6, 23, 0.45)',
      }}
      className={`lurax-window fixed flex flex-col overflow-hidden transition-shadow duration-150 border ${
        isActive
          ? 'border-slate-300 dark:border-slate-700'
          : 'border-slate-200/80 dark:border-slate-800/90'
      }`}
    >
      {/* Title Bar */}
      <div
        onPointerDown={handleTitlePointerDown}
        onPointerMove={handleTitlePointerMove}
        onPointerUp={handleTitlePointerUp}
        onDoubleClick={() => {
          if (!isMobile) toggleMaximizeWindow(win.id);
        }}
        className={`h-10 px-3 flex items-center justify-between shrink-0 border-b select-none touch-none ${
          isActive
            ? 'bg-slate-100/90 dark:bg-slate-900 border-slate-200 dark:border-slate-800'
            : 'bg-slate-50/80 dark:bg-slate-950/70 border-slate-200/70 dark:border-slate-800/60'
        } ${maximized ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <AppIcon appId={win.appId} size="xs" />
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
            {win.title}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0 relative">
          {!isMobile && (
            <>
              <button
                type="button"
                aria-label={`Pin ${win.title} always on top`}
                title={win.alwaysOnTop ? 'Unpin Always on Top' : 'Pin Always on Top'}
                onClick={() => toggleAlwaysOnTop(win.id)}
                className={`w-7 h-7 rounded-md hidden sm:flex items-center justify-center transition-colors ${
                  win.alwaysOnTop
                    ? 'text-blue-500 bg-blue-500/15'
                    : 'text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
              >
                <Pin className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label={`Tile ${win.title} left`}
                title="Tile Left Half"
                onClick={() => snapWindow(win.id, 'left')}
                className="w-7 h-7 rounded-md hidden sm:flex items-center justify-center text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
              >
                <PanelLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label={`Tile ${win.title} right`}
                title="Tile Right Half"
                onClick={() => snapWindow(win.id, 'right')}
                className="w-7 h-7 rounded-md hidden sm:flex items-center justify-center text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
              >
                <PanelRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          {workspaces.length > 1 && (
            <div className="relative">
              <button
                type="button"
                aria-label={`Move ${win.title} to workspace`}
                title="Move to workspace"
                onClick={() => setWsMenuOpen((v) => !v)}
                className="w-7 h-7 rounded-md flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
              >
                <MoveRight className="w-3.5 h-3.5" />
              </button>
              {wsMenuOpen && (
                <div className="absolute right-0 top-8 z-50 w-44 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl py-1">
                  <div className="px-2.5 py-1 text-[11px] font-medium text-slate-400">
                    Move to Workspace
                  </div>
                  {workspaces.map((ws) => (
                    <button
                      key={ws.id}
                      type="button"
                      disabled={ws.id === win.workspaceId}
                      onClick={() => {
                        moveWindowToWorkspace(win.id, ws.id);
                        setWsMenuOpen(false);
                      }}
                      className="w-full text-left px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                    >
                      {ws.name} {ws.id === win.workspaceId ? '(Current)' : ''}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            aria-label={`Minimize ${win.title}`}
            onClick={() => minimizeWindow(win.id)}
            className="w-7 h-7 rounded-md flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>

          {!isMobile && (
            <button
              type="button"
              aria-label={win.isMaximized ? `Restore ${win.title}` : `Maximize ${win.title}`}
              onClick={() => toggleMaximizeWindow(win.id)}
              className="w-7 h-7 rounded-md flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
            >
              {win.isMaximized ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>
          )}

          <button
            type="button"
            aria-label={`Close ${win.title}`}
            onClick={() => closeWindow(win.id)}
            className="w-7 h-7 rounded-md flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-rose-500 hover:text-white transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* App Content */}
      <div
        style={{ backgroundColor: glassSurfaceBg }}
        className="flex-1 min-h-0 overflow-hidden text-slate-900 dark:text-slate-100 select-text"
      >
        <ErrorBoundary appName={appDef?.name}>
          <Suspense
            fallback={
              <div className="h-full w-full flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                Loading {appDef?.name}...
              </div>
            }
          >
            <AppComponent windowId={win.id} payload={win.payload} />
          </Suspense>
        </ErrorBoundary>
      </div>

      {/* Resize Handles */}
      {!maximized &&
        resizeHandles.map((h) => (
          <div
            key={h.dir}
            onPointerDown={(e) => handleResizePointerDown(h.dir, e)}
            onPointerMove={handleResizePointerMove}
            onPointerUp={handleResizePointerUp}
            className={`absolute z-20 ${h.className}`}
          />
        ))}
    </section>
  );
}
