import { useEffect, useState } from 'react';
import {
  Activity,
  AppWindow,
  Cpu,
  HardDrive,
  Layers,
  Minimize2,
  Trash2,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { useOSStore } from '../../stores/useOSStore';
import { APP_CATALOG } from '../../core/ApplicationManager/appRegistry';
import { AppIcon } from '../../components/AppIcon';
import { formatBytes } from '../../core/FileSystem/vfsLogic';

export default function TaskManagerApp() {
  const windows = useOSStore((s) => s.windows);
  const workspaces = useOSStore((s) => s.workspaces);
  const installedApps = useOSStore((s) => s.settings.installedApps);
  const wifiEnabled = useOSStore((s) => s.settings.wifiEnabled);
  const wifiSsid = useOSStore((s) => s.settings.wifiSsid);
  const isOnline = useOSStore((s) => s.isOnline);
  const focusWindow = useOSStore((s) => s.focusWindow);
  const minimizeWindow = useOSStore((s) => s.minimizeWindow);
  const closeWindow = useOSStore((s) => s.closeWindow);
  const switchWorkspace = useOSStore((s) => s.switchWorkspace);
  const openApp = useOSStore((s) => s.openApp);
  const uninstallApp = useOSStore((s) => s.uninstallApp);

  const [tab, setTab] = useState<'processes' | 'performance' | 'apps'>('processes');
  const [fps, setFps] = useState(60);
  const [fpsHistory, setFpsHistory] = useState<number[]>([60, 60, 60, 60, 60, 60, 60, 60]);
  const [storageInfo, setStorageInfo] = useState<{ usage: number; quota: number } | null>(null);
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [pingBusy, setPingBusy] = useState(false);

  const perfMem = (performance as unknown as {
    memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
  }).memory;

  useEffect(() => {
    let frames = 0;
    let lastTime = performance.now();
    let rafId = 0;
    const tick = (now: number) => {
      frames += 1;
      const elapsed = now - lastTime;
      if (elapsed >= 1000) {
        const currentFps = Math.min(120, Math.round((frames * 1000) / elapsed));
        setFps(currentFps);
        setFpsHistory((prev) => [...prev.slice(-19), currentFps]);
        frames = 0;
        lastTime = now;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  useEffect(() => {
    if (navigator.storage?.estimate) {
      void navigator.storage
        .estimate()
        .then((est) => {
          if (typeof est.usage === 'number' && typeof est.quota === 'number') {
            setStorageInfo({ usage: est.usage, quota: est.quota });
          }
        })
        .catch(() => {});
    }
  }, [tab]);

  const runPing = async () => {
    if (!isOnline) {
      setPingMs(null);
      return;
    }
    setPingBusy(true);
    const t0 = performance.now();
    try {
      const res = await fetch('/api/network/ping');
      if (res.ok) {
        setPingMs(Math.max(1, Math.round(performance.now() - t0)));
      }
    } catch {
      setPingMs(null);
    } finally {
      setPingBusy(false);
    }
  };

  return (
    <div className="h-full flex flex-col bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-emerald-500" />
          <h2 className="text-sm font-semibold">Task Manager</h2>
        </div>

        <div className="flex items-center gap-1 p-0.5 rounded-xl bg-slate-100 dark:bg-slate-900 text-xs">
          {([
            { id: 'processes', label: `Processes (${windows.length})` },
            { id: 'performance', label: 'Performance' },
            { id: 'apps', label: `Apps (${installedApps.length})` },
          ] as const).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                tab === item.id
                  ? 'bg-white dark:bg-slate-800 shadow-sm text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4">
        {tab === 'processes' && (
          <>
            {windows.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-10">
                No active application windows.
              </p>
            ) : (
              <>
                {/* Mobile Card Layout */}
                <div className="sm:hidden space-y-2">
                  {windows.map((w) => {
                    const ws = workspaces.find((x) => x.id === w.workspaceId);
                    return (
                      <div
                        key={w.id}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (ws) switchWorkspace(ws.id);
                            focusWindow(w.id);
                          }}
                          className="flex items-center gap-2.5 min-w-0 text-left"
                        >
                          <AppIcon appId={w.appId} size="sm" />
                          <div className="min-w-0">
                            <div className="font-semibold truncate">{w.title}</div>
                            <div className="text-[11px] text-slate-400">
                              {ws?.name ?? 'Workspace'} ·{' '}
                              {w.isMinimized ? 'Minimized' : w.isMaximized ? 'Maximized' : 'Running'}
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => closeWindow(w.id)}
                          className="px-2.5 py-1 rounded-lg text-rose-500 bg-rose-500/10 font-medium shrink-0"
                        >
                          End
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <table className="hidden sm:table w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-400">
                      <th className="py-2 font-medium">Application</th>
                      <th className="py-2 font-medium">Workspace</th>
                      <th className="py-2 font-medium">State</th>
                      <th className="py-2 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                    {windows.map((w) => {
                      const ws = workspaces.find((x) => x.id === w.workspaceId);
                      return (
                        <tr key={w.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/60">
                          <td className="py-2.5 pr-2">
                            <button
                              type="button"
                              onClick={() => {
                                if (ws) switchWorkspace(ws.id);
                                focusWindow(w.id);
                              }}
                              className="flex items-center gap-2 font-medium hover:text-blue-500"
                            >
                              <AppIcon appId={w.appId} size="xs" />
                              <span>{w.title}</span>
                            </button>
                          </td>
                          <td className="py-2.5 text-slate-500">
                            <span className="inline-flex items-center gap-1">
                              <Layers className="w-3 h-3" />
                              {ws?.name ?? 'Workspace'}
                            </span>
                          </td>
                          <td className="py-2.5 text-slate-500">
                            {w.isMinimized ? 'Minimized' : w.isMaximized ? 'Maximized' : 'Running'}
                          </td>
                          <td className="py-2.5 text-right space-x-1">
                            {!w.isMinimized && (
                              <button
                                type="button"
                                onClick={() => minimizeWindow(w.id)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800"
                              >
                                <Minimize2 className="w-3 h-3" />
                                Min
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => closeWindow(w.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-rose-500 hover:bg-rose-500/10"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              End Task
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </>
            )}
          </>
        )}

        {tab === 'performance' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold flex items-center gap-1.5">
                  <Cpu className="w-4 h-4 text-blue-500" />
                  UI Frame Rate &amp; CPU Cores
                </span>
                <span className="font-mono text-sm font-bold tabular-nums text-emerald-500">
                  {fps} FPS
                </span>
              </div>
              <div className="h-14 flex items-end gap-1">
                {fpsHistory.map((val, idx) => (
                  <div
                    key={idx}
                    style={{ height: `${Math.max(15, Math.min(100, (val / 75) * 100))}%` }}
                    className="flex-1 rounded-t bg-blue-500/70"
                  />
                ))}
              </div>
              <div className="text-[11px] text-slate-500 flex justify-between">
                <span>Logical Processors</span>
                <span className="font-mono">{navigator.hardwareConcurrency ?? 'N/A'}</span>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
              <div className="font-semibold flex items-center gap-1.5">
                <HardDrive className="w-4 h-4 text-indigo-500" />
                Memory &amp; Computer Storage
              </div>
              {perfMem && (
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-400">JS Heap Used</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(perfMem.usedJSHeapSize / (1024 * 1024))} MB /{' '}
                    {Math.round(perfMem.jsHeapSizeLimit / (1024 * 1024))} MB
                  </span>
                </div>
              )}
              {storageInfo && (
                <>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-400">Browser IndexedDB Quota</span>
                    <span className="font-mono tabular-nums">
                      {formatBytes(storageInfo.usage)} / {formatBytes(storageInfo.quota)}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-indigo-500 rounded-full"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(2, (storageInfo.usage / Math.max(1, storageInfo.quota)) * 100)
                        )}%`,
                      }}
                    />
                  </div>
                </>
              )}
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs md:col-span-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold flex items-center gap-1.5">
                  {isOnline ? (
                    <Wifi className="w-4 h-4 text-emerald-500" />
                  ) : (
                    <WifiOff className="w-4 h-4 text-amber-500" />
                  )}
                  Wi-Fi Adapter ({wifiEnabled ? wifiSsid : 'Disabled'})
                </span>
                <button
                  type="button"
                  disabled={!isOnline || pingBusy}
                  onClick={() => void runPing()}
                  className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium disabled:opacity-40"
                >
                  {pingBusy ? 'Pinging...' : 'Test Latency'}
                </button>
              </div>
              <div className="text-[11px] text-slate-500 flex flex-wrap gap-4">
                <span>Status: {isOnline ? 'Connected' : 'Disconnected'}</span>
                {pingMs !== null && <span className="font-mono">Latency: {pingMs} ms</span>}
              </div>
            </div>
          </div>
        )}

        {tab === 'apps' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {APP_CATALOG.filter((a) => installedApps.includes(a.id)).map((app) => (
              <div
                key={app.id}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <AppIcon appId={app.id} size="sm" />
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{app.name}</div>
                    <div className="text-[11px] text-slate-400">{app.category}</div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openApp(app.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 text-white font-medium"
                  >
                    <AppWindow className="w-3 h-3" />
                    Open
                  </button>
                  {app.isOptional && (
                    <button
                      type="button"
                      aria-label={`Uninstall ${app.name}`}
                      onClick={() => uninstallApp(app.id)}
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
