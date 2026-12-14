import { useState } from 'react';
import {
  Activity,
  Bell,
  BellOff,
  ChevronRight,
  HardDrive,
  Layers,
  Lock,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  Sun,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { ACCENT_COLORS, useOSStore, WIFI_PROFILES } from '../../stores/useOSStore';
import { runFullCloudSync } from '../../services/synchronization/syncService';

export function QuickSettingsPanel() {
  const quickSettingsOpen = useOSStore((s) => s.quickSettingsOpen);
  const settings = useOSStore((s) => s.settings);
  const setTheme = useOSStore((s) => s.setTheme);
  const setWifiConnection = useOSStore((s) => s.setWifiConnection);
  const updateSettings = useOSStore((s) => s.updateSettings);
  const openApp = useOSStore((s) => s.openApp);
  const isOnline = useOSStore((s) => s.isOnline);
  const browserOnline = useOSStore((s) => s.browserOnline);
  const user = useOSStore((s) => s.user);
  const syncStatus = useOSStore((s) => s.syncStatus);
  const setSyncState = useOSStore((s) => s.setSyncState);
  const workspaces = useOSStore((s) => s.workspaces);
  const activeWorkspaceId = useOSStore((s) => s.activeWorkspaceId);
  const switchWorkspace = useOSStore((s) => s.switchWorkspace);
  const createWorkspace = useOSStore((s) => s.createWorkspace);

  const [wifiExpanded, setWifiExpanded] = useState(false);
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [pingBusy, setPingBusy] = useState(false);

  if (!quickSettingsOpen) return null;

  const netInfo = (
    navigator as unknown as {
      connection?: { effectiveType?: string; downlink?: number; rtt?: number };
    }
  ).connection;

  const handleManualSync = async () => {
    if (!user || !isOnline || settings.localOnlyMode) return;
    setSyncState('syncing');
    try {
      const prefs = await runFullCloudSync(settings);
      if (prefs) updateSettings(prefs, false);
      setSyncState('synced');
    } catch (err) {
      setSyncState('error', err instanceof Error ? err.message : 'Sync failed');
    }
  };

  const runPing = async () => {
    if (!settings.wifiEnabled) return;
    setPingBusy(true);
    const start = performance.now();
    try {
      await fetch('/api/network/ping', { cache: 'no-store' });
      setPingMs(Math.round(performance.now() - start));
    } catch {
      setPingMs(null);
    } finally {
      setPingBusy(false);
    }
  };

  const dockPos =
    typeof window !== 'undefined' && window.innerWidth < 768
      ? 'bottom'
      : settings.taskbarPosition ?? 'bottom';
  const posClass =
    dockPos === 'top'
      ? 'md:top-16 md:bottom-auto md:right-3 bottom-16 right-3'
      : dockPos === 'left'
      ? 'md:bottom-3 md:left-[76px] md:right-auto bottom-16 right-3'
      : 'bottom-16 right-3';

  return (
    <div
      role="dialog"
      aria-label="Quick Settings"
      onPointerDown={(e) => e.stopPropagation()}
      className={`fixed ${posClass} z-[9100] w-[min(92vw,360px)] max-h-[calc(100dvh-84px)] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl shadow-2xl p-4 space-y-4 text-slate-800 dark:text-slate-100`}
    >
      {/* Quick Toggles */}
      <div className="grid grid-cols-4 gap-2">
        <button
          type="button"
          aria-label="Toggle Wi-Fi"
          onClick={() => setWifiConnection(!settings.wifiEnabled)}
          className={`flex flex-col items-start gap-1.5 p-2.5 rounded-xl border transition-colors ${
            isOnline
              ? 'border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400'
              : 'border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-800/70 text-slate-500'
          }`}
        >
          {isOnline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
          <span className="text-[11px] font-medium truncate w-full text-left">
            {isOnline ? 'Wi-Fi On' : 'Wi-Fi Off'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTheme(settings.theme === 'dark' ? 'light' : 'dark')}
          className="flex flex-col items-start gap-1.5 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-800/70 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
        >
          {settings.theme === 'dark' ? (
            <Moon className="w-4 h-4 text-blue-400" />
          ) : (
            <Sun className="w-4 h-4 text-amber-500" />
          )}
          <span className="text-[11px] font-medium">
            {settings.theme === 'dark' ? 'Dark' : 'Light'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => updateSettings({ soundEnabled: !settings.soundEnabled })}
          className={`flex flex-col items-start gap-1.5 p-2.5 rounded-xl border transition-colors ${
            settings.soundEnabled
              ? 'border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400'
              : 'border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-800/70 text-slate-500'
          }`}
        >
          {settings.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          <span className="text-[11px] font-medium">
            {settings.soundEnabled ? 'Sound' : 'Muted'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => updateSettings({ notificationsEnabled: !settings.notificationsEnabled })}
          className={`flex flex-col items-start gap-1.5 p-2.5 rounded-xl border transition-colors ${
            settings.notificationsEnabled
              ? 'border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400'
              : 'border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-800/70 text-slate-500'
          }`}
        >
          {settings.notificationsEnabled ? (
            <Bell className="w-4 h-4" />
          ) : (
            <BellOff className="w-4 h-4" />
          )}
          <span className="text-[11px] font-medium">
            {settings.notificationsEnabled ? 'Alerts' : 'Quiet'}
          </span>
        </button>
      </div>

      {/* Wi-Fi Connection Drawer */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 overflow-hidden">
        <button
          type="button"
          onClick={() => setWifiExpanded((v) => !v)}
          className="w-full px-3 py-2.5 flex items-center justify-between text-xs hover:bg-slate-100 dark:hover:bg-slate-900/70"
        >
          <div className="flex items-center gap-2 min-w-0">
            {isOnline ? (
              <Wifi className="w-4 h-4 text-emerald-500 shrink-0" />
            ) : (
              <WifiOff className="w-4 h-4 text-rose-500 shrink-0" />
            )}
            <div className="text-left min-w-0">
              <div className="font-semibold truncate">
                {!browserOnline
                  ? 'No Host Internet'
                  : settings.wifiEnabled
                  ? settings.wifiSsid
                  : 'Wi-Fi Disconnected'}
              </div>
              <div className="text-[10px] text-slate-500">
                {isOnline
                  ? `${netInfo?.effectiveType?.toUpperCase() || '5 GHz'} · ${
                      netInfo?.downlink ? `${netInfo.downlink} Mbps` : 'Connected'
                    }`
                  : 'Click to connect'}
              </div>
            </div>
          </div>
          <ChevronRight
            className={`w-4 h-4 text-slate-400 transition-transform ${
              wifiExpanded ? 'rotate-90' : ''
            }`}
          />
        </button>

        {wifiExpanded && (
          <div className="px-2.5 pb-2.5 pt-1 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
            {WIFI_PROFILES.map((net) => {
              const active = settings.wifiEnabled && settings.wifiSsid === net.ssid;
              return (
                <button
                  key={net.ssid}
                  type="button"
                  onClick={() => setWifiConnection(true, net.ssid)}
                  className={`w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between text-xs transition-colors ${
                    active
                      ? 'bg-blue-600/15 text-blue-600 dark:text-blue-400 font-medium'
                      : 'hover:bg-slate-200/60 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <Wifi className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{net.ssid}</span>
                  </span>
                  <span className="flex items-center gap-1.5 text-[10px] text-slate-400 shrink-0">
                    <span>{net.band}</span>
                    {net.secured && <Lock className="w-3 h-3" />}
                  </span>
                </button>
              );
            })}

            <div className="pt-1 flex items-center justify-between gap-2 text-[11px]">
              <button
                type="button"
                disabled={!settings.wifiEnabled || pingBusy}
                onClick={() => void runPing()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300/70 dark:hover:bg-slate-700 disabled:opacity-40"
              >
                <Activity className="w-3 h-3 text-emerald-500" />
                {pingBusy ? 'Testing...' : pingMs !== null ? `Ping: ${pingMs} ms` : 'Test Ping'}
              </button>
              <button
                type="button"
                onClick={() => openApp('settings', { section: 'network' })}
                className="text-blue-500 hover:underline"
              >
                Network Settings
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Volume Slider */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>System Volume</span>
          <span className="tabular-nums font-mono">{settings.soundVolume}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={settings.soundVolume}
          aria-label="System Volume"
          onChange={(e) =>
            updateSettings({
              soundVolume: Number(e.target.value),
              soundEnabled: Number(e.target.value) > 0,
            })
          }
          className="w-full accent-blue-500 cursor-pointer"
        />
      </div>

      {/* Accent Color */}
      <div className="space-y-1.5">
        <div className="text-xs text-slate-500 dark:text-slate-400">Accent Color</div>
        <div className="flex items-center gap-2">
          {ACCENT_COLORS.map((c) => (
            <button
              key={c.value}
              type="button"
              aria-label={`Accent ${c.name}`}
              onClick={() => updateSettings({ accentColor: c.value })}
              className={`w-6 h-6 rounded-full transition-transform ${
                settings.accentColor === c.value ? 'ring-2 ring-offset-2 ring-slate-400 scale-110' : ''
              }`}
              style={{ backgroundColor: c.value }}
            />
          ))}
        </div>
      </div>

      {/* Virtual Workspaces */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span className="flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5" />
            Virtual Workspaces
          </span>
          <button
            type="button"
            onClick={() => createWorkspace()}
            aria-label="New Workspace"
            className="text-blue-500 hover:text-blue-400 flex items-center gap-0.5 font-medium"
          >
            <Plus className="w-3.5 h-3.5" />
            New
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {workspaces.map((ws) => (
            <button
              key={ws.id}
              type="button"
              onClick={() => switchWorkspace(ws.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                ws.id === activeWorkspaceId
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {ws.name}
            </button>
          ))}
        </div>
      </div>

      {/* Footer Status */}
      <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
        <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 min-w-0">
          <HardDrive className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <span className="truncate">
            {settings.localOnlyMode
              ? 'This Computer Only'
              : user
              ? syncStatus === 'syncing'
                ? 'Syncing...'
                : 'Cloud Ready'
              : 'Local Storage'}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {!settings.localOnlyMode && user && isOnline && (
            <button
              type="button"
              onClick={handleManualSync}
              aria-label="Sync Cloud Now"
              title="Sync Now"
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
            </button>
          )}
          <button
            type="button"
            onClick={() => openApp('settings')}
            aria-label="Open All Settings"
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
