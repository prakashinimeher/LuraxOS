import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  Cloud,
  Download,
  Globe,
  HardDrive,
  Info,
  Layers,
  Layout,
  Lock,
  LogIn,
  LogOut,
  Monitor,
  Palette,
  RefreshCw,
  RotateCcw,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  User,
  Volume2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { AppComponentProps } from '../../core/ApplicationManager/appRegistry';
import { APP_CATALOG } from '../../core/ApplicationManager/appRegistry';
import { ACCENT_COLORS, useOSStore, WALLPAPERS, WIFI_PROFILES } from '../../stores/useOSStore';
import type { FontFamilyChoice, TaskbarPosition, WallpaperMode } from '../../types/os';
import { formatBytes } from '../../core/FileSystem/vfsLogic';
import {
  exportLocalBackupBundle,
  getAllNodes,
  getAllNotes,
  restoreLocalBackupBundle,
} from '../../core/FileSystem/vfsDb';
import {
  isFirebaseConfigured,
  signInWithEmail,
  signInWithGoogle,
  signOutAccount,
  signUpWithEmail,
} from '../../services/firebase/firebaseClient';
import { runFullCloudSync } from '../../services/synchronization/syncService';
import { soundService } from '../../services/notifications/soundService';
import { osEventBus } from '../../core/EventSystem/eventBus';
import {
  getLocalNetworkSnapshot,
  type LocalNetworkSnapshot,
} from '../../services/network/localNetworkInfo';
import { PWAInstallButton } from '../../components/PWAInstallButton';

type SectionId =
  | 'personalization'
  | 'theme-studio'
  | 'wallpaper'
  | 'network'
  | 'display'
  | 'taskbar'
  | 'sound'
  | 'notifications'
  | 'language'
  | 'storage'
  | 'account'
  | 'privacy'
  | 'about';

export default function SettingsApp({ payload }: AppComponentProps) {
  const settings = useOSStore((s) => s.settings);
  const setTheme = useOSStore((s) => s.setTheme);
  const updateSettings = useOSStore((s) => s.updateSettings);
  const setWifiConnection = useOSStore((s) => s.setWifiConnection);
  const resetThemeCustomization = useOSStore((s) => s.resetThemeCustomization);
  const togglePinApp = useOSStore((s) => s.togglePinApp);
  const workspaces = useOSStore((s) => s.workspaces);
  const activeWorkspaceId = useOSStore((s) => s.activeWorkspaceId);
  const createWorkspace = useOSStore((s) => s.createWorkspace);
  const renameWorkspace = useOSStore((s) => s.renameWorkspace);
  const removeWorkspace = useOSStore((s) => s.removeWorkspace);
  const user = useOSStore((s) => s.user);
  const syncStatus = useOSStore((s) => s.syncStatus);
  const lastSyncedAt = useOSStore((s) => s.lastSyncedAt);
  const syncError = useOSStore((s) => s.syncError);
  const setSyncState = useOSStore((s) => s.setSyncState);
  const isOnline = useOSStore((s) => s.isOnline);
  const pushNotification = useOSStore((s) => s.pushNotification);

  const [section, setSection] = useState<SectionId>(
    (payload?.section as SectionId) ?? 'personalization'
  );
  const [storageInfo, setStorageInfo] = useState<{
    usage: number;
    quota: number;
    vfsCount: number;
    notesCount: number;
  } | null>(null);
  const [authMode, setAuthMode] = useState<'google' | 'login' | 'signup'>('google');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [authMessage, setAuthMessage] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [pingResult, setPingResult] = useState<string | null>(null);
  const [netSnapshot, setNetSnapshot] = useState<LocalNetworkSnapshot | null>(null);
  const [connectingSsid, setConnectingSsid] = useState<string | null>(null);
  const [wifiPasskey, setWifiPasskey] = useState('');
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [customWallpaperUrl, setCustomWallpaperUrl] = useState('');
  const [themePresetMessage, setThemePresetMessage] = useState<string | null>(null);
  const restoreInputRef = useRef<HTMLInputElement>(null);
  const wallpaperUploadRef = useRef<HTMLInputElement>(null);
  const themeImportRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (payload?.section) setSection(payload.section as SectionId);
  }, [payload?.section]);

  useEffect(() => {
    if (section === 'network') {
      void getLocalNetworkSnapshot().then(setNetSnapshot);
      return;
    }
    if (section !== 'storage') return;
    void (async () => {
      const [nodes, notes] = await Promise.all([getAllNodes(), getAllNotes()]);
      let usage = 0;
      let quota = 0;
      if (navigator.storage?.estimate) {
        const est = await navigator.storage.estimate();
        usage = est.usage ?? 0;
        quota = est.quota ?? 0;
      }
      setStorageInfo({ usage, quota, vfsCount: nodes.length, notesCount: notes.length });
    })();
  }, [section]);

  const navItems: { id: SectionId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'personalization', label: 'Personalization', icon: Palette },
    { id: 'theme-studio', label: 'Theme Studio', icon: Sparkles },
    { id: 'wallpaper', label: 'Wallpaper', icon: Monitor },
    { id: 'network', label: 'Wi-Fi & Network', icon: Wifi },
    { id: 'display', label: 'Workspaces', icon: Layers },
    { id: 'taskbar', label: 'Taskbar & HUD', icon: Layout },
    { id: 'sound', label: 'Sound', icon: Volume2 },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'language', label: 'Language', icon: Globe },
    { id: 'storage', label: 'Storage & Backup', icon: HardDrive },
    { id: 'account', label: 'Account & Sync', icon: User },
    { id: 'privacy', label: 'Privacy', icon: Shield },
    { id: 'about', label: 'About LuraxOS', icon: Info },
  ];

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    setAuthMessage(null);
    try {
      await signInWithGoogle();
      pushNotification({
        title: 'Signed in',
        message: 'Account linked. Disable "This Computer Only" in Storage or Sync below if you want cloud sync.',
        appId: 'settings',
        type: 'success',
      });
    } catch (err) {
      setAuthMessage(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthMessage(null);
    try {
      if (authMode === 'login') {
        await signInWithEmail(emailInput, passwordInput);
      } else {
        await signUpWithEmail(emailInput, passwordInput, nameInput);
        setAuthMessage('Account created. Check your inbox to verify your email before cloud writes.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      if (msg.includes('operation-not-allowed')) {
        setAuthMessage(
          'Email/Password sign-in is disabled in Firebase Console. Enable it under Authentication -> Sign-in method, or use Google Sign-In.'
        );
      } else {
        setAuthMessage(msg);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSyncNow = async () => {
    if (!user || !isOnline || settings.localOnlyMode) return;
    setSyncState('syncing');
    try {
      const prefs = await runFullCloudSync(settings);
      if (prefs) updateSettings(prefs, false);
      setSyncState('synced');
      pushNotification({
        title: 'Cloud sync complete',
        message: 'Settings, notes, and bookmarks are up to date.',
        appId: 'settings',
        type: 'success',
      });
    } catch (err) {
      setSyncState('error', err instanceof Error ? err.message : 'Sync failed');
    }
  };

  const handleExportBackup = async () => {
    const json = await exportLocalBackupBundle();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `luraxos-computer-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setBackupMessage('Backup file downloaded to your computer.');
  };

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = await restoreLocalBackupBundle(text);
      osEventBus.emit('vfs:changed', { reason: 'backup-restore' });
      setBackupMessage(`Restored ${res.nodesCount} files/folders and ${res.notesCount} notes.`);
    } catch (err) {
      setBackupMessage(err instanceof Error ? err.message : 'Invalid backup file.');
    }
    e.target.value = '';
  };

  const handleWallpaperFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateSettings({ wallpaper: reader.result, wallpaperMode: 'image' });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleExportThemePreset = () => {
    const preset = {
      theme: settings.theme,
      accentColor: settings.accentColor,
      surfaceColor: settings.surfaceColor,
      wallpaper: settings.wallpaper,
      wallpaperMode: settings.wallpaperMode,
      wallpaperGradient: settings.wallpaperGradient,
      glassOpacity: settings.glassOpacity,
      blurAmount: settings.blurAmount,
      windowRadius: settings.windowRadius,
      fontFamily: settings.fontFamily,
      uiScale: settings.uiScale,
      taskbarAlign: settings.taskbarAlign,
      taskbarPosition: settings.taskbarPosition,
      showDesktopWidgets: settings.showDesktopWidgets,
      customCss: settings.customCss,
    };
    const blob = new Blob([JSON.stringify(preset, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `luraxos-theme-preset.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setThemePresetMessage('Exported Theme Preset (.json).');
  };

  const handleImportThemePreset = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (parsed && typeof parsed === 'object') {
        updateSettings(parsed);
        setThemePresetMessage('Theme preset applied!');
      }
    } catch {
      setThemePresetMessage('Invalid preset JSON.');
    }
    e.target.value = '';
  };

  const handlePingDiagnostics = async () => {
    if (!isOnline) {
      setPingResult('Wi-Fi is disabled.');
      return;
    }
    const t0 = performance.now();
    try {
      const res = await fetch('/api/network/ping');
      if (res.ok) {
        setPingResult(`Connected — ${Math.max(1, Math.round(performance.now() - t0))} ms latency`);
      } else {
        setPingResult(`Server responded ${res.status}`);
      }
    } catch {
      setPingResult('Ping failed — offline or blocked');
    }
  };

  return (
    <div className="h-full flex flex-col md:flex-row bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Mobile Horizontal Nav */}
      <nav
        aria-label="Settings sections"
        className="flex md:hidden items-center gap-1.5 px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 overflow-x-auto shrink-0"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 ${
                active
                  ? 'bg-blue-600 text-white'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-52 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-2.5 overflow-y-auto space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors text-left ${
                active
                  ? 'bg-blue-600/15 text-blue-600 dark:text-blue-400'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </aside>

      {/* Panel Content */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 min-w-0">
        {section === 'personalization' && (
          <div className="space-y-6 max-w-xl">
            <div>
              <h2 className="text-lg font-semibold">Personalization</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Customize system appearance, color mode, and highlight accent.
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold">System Theme</div>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    settings.theme === 'dark'
                      ? 'border-blue-500 bg-blue-500/10'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="text-xs font-semibold">Dark Theme</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Deep navy &amp; slate surfaces</div>
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    settings.theme === 'light'
                      ? 'border-blue-500 bg-blue-500/10'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="text-xs font-semibold">Light Theme</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Crisp daylight contrast</div>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold">Accent Color</div>
              <div className="flex flex-wrap items-center gap-2.5">
                {ACCENT_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => updateSettings({ accentColor: c.value })}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs ${
                      settings.accentColor === c.value
                        ? 'border-blue-500 bg-blue-500/10 font-semibold'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full"
                      style={{ backgroundColor: c.value }}
                    />
                    {c.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {section === 'theme-studio' && (
          <div className="space-y-6 max-w-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold">Theme Studio (Infinite Customization)</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Fine-tune colors, glassmorphism, corners, typography, UI scale, and live CSS overrides.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  resetThemeCustomization();
                  setThemePresetMessage('Visual settings reset to defaults.');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Defaults
              </button>
            </div>

            {/* Unlimited Hex Color Pickers */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <label htmlFor="accent-picker" className="text-xs font-semibold block">
                  Unlimited Accent Color
                </label>
                <div className="flex items-center gap-2.5">
                  <input
                    id="accent-picker"
                    type="color"
                    value={settings.accentColor}
                    onChange={(e) => updateSettings({ accentColor: e.target.value })}
                    className="w-10 h-9 rounded-lg border-0 bg-transparent cursor-pointer"
                  />
                  <span className="font-mono text-xs uppercase text-slate-500">
                    {settings.accentColor}
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <label htmlFor="surface-picker" className="text-xs font-semibold block">
                  Surface Tint Color
                </label>
                <div className="flex items-center gap-2.5">
                  <input
                    id="surface-picker"
                    type="color"
                    value={settings.surfaceColor}
                    onChange={(e) => updateSettings({ surfaceColor: e.target.value })}
                    className="w-10 h-9 rounded-lg border-0 bg-transparent cursor-pointer"
                  />
                  <span className="font-mono text-xs uppercase text-slate-500">
                    {settings.surfaceColor}
                  </span>
                </div>
              </div>
            </div>

            {/* Glassmorphism & Window Geometry Sliders */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-semibold">Window Glass Opacity</span>
                  <span className="font-mono tabular-nums">{settings.glassOpacity}%</span>
                </div>
                <input
                  type="range"
                  aria-label="Window Glass Opacity"
                  min={55}
                  max={100}
                  value={settings.glassOpacity}
                  onChange={(e) => updateSettings({ glassOpacity: Number(e.target.value) })}
                  className="w-full accent-blue-600"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-semibold">Backdrop Blur Radius</span>
                  <span className="font-mono tabular-nums">{settings.blurAmount}px</span>
                </div>
                <input
                  type="range"
                  aria-label="Backdrop Blur Radius"
                  min={0}
                  max={32}
                  value={settings.blurAmount}
                  onChange={(e) => updateSettings({ blurAmount: Number(e.target.value) })}
                  className="w-full accent-blue-600"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-semibold">Window Corner Radius</span>
                  <span className="font-mono tabular-nums">{settings.windowRadius}px</span>
                </div>
                <input
                  type="range"
                  aria-label="Window Corner Radius"
                  min={0}
                  max={24}
                  value={settings.windowRadius}
                  onChange={(e) => updateSettings({ windowRadius: Number(e.target.value) })}
                  className="w-full accent-blue-600"
                />
              </div>
            </div>

            {/* Typography & UI Scale */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="text-xs font-semibold">System Font Family</div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'sans', label: 'Modern Sans' },
                      { id: 'display', label: 'Geometric' },
                      { id: 'mono', label: 'Linux Mono' },
                      { id: 'serif', label: 'Editorial Serif' },
                    ] as { id: FontFamilyChoice; label: string }[]
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => updateSettings({ fontFamily: f.id })}
                      className={`px-3 py-2 rounded-xl border text-xs font-medium ${
                        settings.fontFamily === f.id
                          ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold">Interface Scale</div>
                <div className="grid grid-cols-3 gap-2">
                  {([90, 100, 110] as const).map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => updateSettings({ uiScale: sc })}
                      className={`px-3 py-2 rounded-xl border text-xs font-medium tabular-nums ${
                        settings.uiScale === sc
                          ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {sc}%
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Live Custom CSS */}
            <div className="space-y-2">
              <label htmlFor="custom-css-editor" className="text-xs font-semibold block">
                Live Custom CSS Injection (targets <code className="font-mono">.lurax-window</code>, etc.)
              </label>
              <textarea
                id="custom-css-editor"
                value={settings.customCss}
                onChange={(e) => updateSettings({ customCss: e.target.value })}
                rows={4}
                spellCheck={false}
                placeholder=".lurax-window { box-shadow: 0 0 30px rgba(59,130,246,0.35); }"
                className="w-full p-3 rounded-xl font-mono text-xs bg-slate-950 text-cyan-200 border border-slate-700 outline-none focus:border-blue-500"
              />
            </div>

            {/* Export / Import Preset */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs">
                <div className="font-semibold">Theme Preset Sharing</div>
                <div className="text-[11px] text-slate-500">
                  {themePresetMessage ?? 'Save or load your entire custom OS theme as JSON.'}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportThemePreset}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Preset
                </button>
                <button
                  type="button"
                  onClick={() => themeImportRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Import Preset
                </button>
                <input
                  ref={themeImportRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => void handleImportThemePreset(e)}
                />
              </div>
            </div>
          </div>
        )}

        {section === 'wallpaper' && (
          <div className="space-y-5 max-w-2xl">
            <div>
              <h2 className="text-lg font-semibold">Wallpaper &amp; Live Shader Backdrops</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Pick a curated image, upload your own photo, or design a 3-stop animated aurora gradient.
              </p>
            </div>

            {/* Wallpaper Mode Selector */}
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'image', label: 'Image Wallpaper' },
                  { id: 'gradient', label: '3-Stop Gradient' },
                  { id: 'animated', label: 'Animated Aurora' },
                ] as { id: WallpaperMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => updateSettings({ wallpaperMode: m.id })}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-medium ${
                    settings.wallpaperMode === m.id
                      ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {(settings.wallpaperMode === 'gradient' || settings.wallpaperMode === 'animated') && (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
                <div
                  className={`h-24 rounded-xl border border-white/10 ${
                    settings.wallpaperMode === 'animated' ? 'lurax-aurora-bg' : ''
                  }`}
                  style={{
                    backgroundImage: `linear-gradient(${settings.wallpaperGradient.angle}deg, ${settings.wallpaperGradient.from}, ${settings.wallpaperGradient.via}, ${settings.wallpaperGradient.to})`,
                  }}
                />
                <div className="grid grid-cols-3 gap-3 text-xs">
                  {(['from', 'via', 'to'] as const).map((stop) => (
                    <label key={stop} className="space-y-1 block">
                      <span className="capitalize font-medium text-slate-500">Stop {stop}</span>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={settings.wallpaperGradient[stop]}
                          onChange={(e) =>
                            updateSettings({
                              wallpaperGradient: {
                                ...settings.wallpaperGradient,
                                [stop]: e.target.value,
                              },
                            })
                          }
                          className="w-8 h-8 rounded cursor-pointer bg-transparent border-0"
                        />
                        <span className="font-mono text-[11px]">
                          {settings.wallpaperGradient[stop]}
                        </span>
                      </div>
                    </label>
                  ))}
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium">Gradient Angle</span>
                    <span className="font-mono">{settings.wallpaperGradient.angle}°</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    value={settings.wallpaperGradient.angle}
                    onChange={(e) =>
                      updateSettings({
                        wallpaperGradient: {
                          ...settings.wallpaperGradient,
                          angle: Number(e.target.value),
                        },
                      })
                    }
                    className="w-full accent-blue-600"
                  />
                </div>
              </div>
            )}

            {/* Custom Image Upload or URL */}
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="text-xs font-semibold">Custom Image File or URL</div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => wallpaperUploadRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload Image
                </button>
                <input
                  ref={wallpaperUploadRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleWallpaperFileUpload}
                />
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!customWallpaperUrl.trim()) return;
                    updateSettings({
                      wallpaper: customWallpaperUrl.trim(),
                      wallpaperMode: 'image',
                    });
                    setCustomWallpaperUrl('');
                  }}
                  className="flex-1 flex gap-1.5 min-w-[200px]"
                >
                  <input
                    type="url"
                    value={customWallpaperUrl}
                    onChange={(e) => setCustomWallpaperUrl(e.target.value)}
                    placeholder="https://... wallpaper image URL"
                    className="flex-1 px-2.5 py-1.5 rounded-lg text-xs bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-xs font-medium"
                  >
                    Apply
                  </button>
                </form>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {WALLPAPERS.map((wp) => {
                const active = settings.wallpaper === wp.url && settings.wallpaperMode === 'image';
                return (
                  <button
                    key={wp.id}
                    type="button"
                    onClick={() => updateSettings({ wallpaper: wp.url, wallpaperMode: 'image' })}
                    className={`group rounded-xl overflow-hidden border text-left transition-all ${
                      active
                        ? 'border-blue-500 ring-2 ring-blue-500/30'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <img
                      src={wp.url}
                      alt={wp.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-32 object-cover"
                    />
                    <div className="px-3 py-2 text-xs font-medium flex items-center justify-between">
                      <span>{wp.name}</span>
                      {active && <span className="text-blue-500 text-[11px]">Active</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {section === 'network' && (
          <div className="space-y-5 max-w-xl">
            <div>
              <h2 className="text-lg font-semibold">Wi-Fi &amp; Network</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Manage browser Wi-Fi adapter connectivity, virtual network profiles, and latency.
              </p>
            </div>

            <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
              <div className="flex items-center gap-3">
                {settings.wifiEnabled ? (
                  <Wifi className="w-5 h-5 text-blue-500" />
                ) : (
                  <WifiOff className="w-5 h-5 text-amber-500" />
                )}
                <div>
                  <div className="text-xs font-semibold">Wi-Fi Adapter</div>
                  <div className="text-[11px] text-slate-500">
                    {settings.wifiEnabled
                      ? `Connected to ${settings.wifiSsid}`
                      : 'Airplane / Offline Mode active'}
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.wifiEnabled}
                onChange={(e) => setWifiConnection(e.target.checked)}
                className="w-4 h-4 accent-blue-600"
              />
            </label>

            <div className="space-y-2">
              <div className="text-xs font-semibold">Available Networks</div>
              <div className="space-y-2">
                {WIFI_PROFILES.map((net) => {
                  const connected = settings.wifiEnabled && settings.wifiSsid === net.ssid;
                  return (
                    <div
                      key={net.ssid}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2.5">
                          <Wifi className="w-4 h-4 text-blue-500" />
                          <div>
                            <div className="font-semibold flex items-center gap-1.5">
                              {net.ssid}
                              {net.secured && <Lock className="w-3 h-3 text-slate-400" />}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {net.band} · {net.speedMbps} Mbps
                            </div>
                          </div>
                        </div>

                        {connected ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-500">
                            <Check className="w-3.5 h-3.5" />
                            Connected
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (net.secured && net.ssid !== 'Browser Wi-Fi (Live)') {
                                setConnectingSsid(net.ssid);
                                setWifiPasskey('');
                              } else {
                                setWifiConnection(true, net.ssid);
                              }
                            }}
                            className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-medium"
                          >
                            Connect
                          </button>
                        )}
                      </div>

                      {connectingSsid === net.ssid && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            setWifiConnection(true, net.ssid);
                            setConnectingSsid(null);
                          }}
                          className="flex items-center gap-2 pt-1"
                        >
                          <input
                            type="password"
                            required
                            value={wifiPasskey}
                            onChange={(e) => setWifiPasskey(e.target.value)}
                            placeholder="Enter network passkey..."
                            className="flex-1 px-2.5 py-1 rounded-lg text-xs bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                          />
                          <button
                            type="submit"
                            className="px-3 py-1 rounded-lg bg-blue-600 text-white text-xs"
                          >
                            Join
                          </button>
                        </form>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">Local Computer Network Details</span>
                <button
                  type="button"
                  onClick={() => void getLocalNetworkSnapshot().then(setNetSnapshot)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px]"
                >
                  <RefreshCw className="w-3 h-3" />
                  Refresh IP
                </button>
              </div>
              <div className="grid grid-cols-2 gap-y-1.5 text-[11px]">
                <span className="text-slate-500">Client IP Address</span>
                <span className="font-mono text-right">{netSnapshot?.clientIp ?? 'Detecting...'}</span>
                {netSnapshot?.localIp && (
                  <>
                    <span className="text-slate-500">Local Interface IP</span>
                    <span className="font-mono text-right">{netSnapshot.localIp}</span>
                  </>
                )}
                <span className="text-slate-500">DNS Resolvers</span>
                <span className="font-mono text-right">
                  {netSnapshot ? netSnapshot.dnsServers.join(', ') : '8.8.8.8, 1.1.1.1'}
                </span>
                <span className="text-slate-500">Link Profile</span>
                <span className="font-mono text-right">
                  {netSnapshot
                    ? `${netSnapshot.effectiveType.toUpperCase()}${netSnapshot.downlinkMbps ? ` · ${netSnapshot.downlinkMbps} Mbps` : ''}`
                    : 'Detecting...'}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-semibold">Connection Latency Test</div>
                <div className="text-[11px] text-slate-500">
                  {pingResult ?? 'Test real round-trip time to LuraxOS network gateway.'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handlePingDiagnostics()}
                className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-medium"
              >
                Ping Now
              </button>
            </div>
          </div>
        )}

        {section === 'display' && (
          <div className="space-y-5 max-w-xl">
            <div>
              <h2 className="text-lg font-semibold">Workspaces &amp; Display</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Organize open applications across virtual desktops.
              </p>
            </div>
            <div className="space-y-2">
              {workspaces.map((ws) => (
                <div
                  key={ws.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800"
                >
                  <input
                    type="text"
                    value={ws.name}
                    aria-label={`Rename ${ws.name}`}
                    onChange={(e) => renameWorkspace(ws.id, e.target.value)}
                    className="text-xs font-medium bg-transparent border-b border-transparent focus:border-blue-500 outline-none px-1 py-0.5"
                  />
                  <div className="flex items-center gap-2 text-xs">
                    {ws.id === activeWorkspaceId && (
                      <span className="text-blue-500 font-medium">Current</span>
                    )}
                    {workspaces.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Remove ${ws.name}`}
                        onClick={() => removeWorkspace(ws.id)}
                        className="p-1 text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={() => createWorkspace()}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium"
              >
                Create Virtual Workspace
              </button>
            </div>
          </div>
        )}

        {section === 'taskbar' && (
          <div className="space-y-6 max-w-xl">
            <div>
              <h2 className="text-lg font-semibold">Taskbar, Linux Dock &amp; HUD</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Switch between Bottom Windows/ChromeOS bar, Top macOS/GNOME bar, or Left Ubuntu dock.
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold">Dock / Taskbar Screen Edge</div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'bottom', label: 'Bottom Bar' },
                    { id: 'top', label: 'Top Bar' },
                    { id: 'left', label: 'Left Linux Dock' },
                  ] as { id: TaskbarPosition; label: string }[]
                ).map((pos) => (
                  <button
                    key={pos.id}
                    type="button"
                    onClick={() => updateSettings({ taskbarPosition: pos.id })}
                    className={`px-3 py-2 rounded-xl border text-xs font-medium ${
                      settings.taskbarPosition === pos.id
                        ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {pos.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold">Taskbar Alignment</div>
              <div className="flex gap-2">
                {(['center', 'left'] as const).map((align) => (
                  <button
                    key={align}
                    type="button"
                    onClick={() => updateSettings({ taskbarAlign: align })}
                    className={`px-4 py-2 rounded-xl border text-xs font-medium capitalize ${
                      settings.taskbarAlign === align
                        ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {align}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
              <div>
                <div className="text-xs font-semibold">Show Linux Conky System HUD</div>
                <div className="text-[11px] text-slate-500">
                  Display live kernel, uptime, active windows, and installed runtimes on the desktop
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.showDesktopWidgets}
                onChange={(e) => updateSettings({ showDesktopWidgets: e.target.checked })}
                className="w-4 h-4 accent-blue-600"
              />
            </label>

            <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
              <div>
                <div className="text-xs font-semibold">Auto-hide Taskbar</div>
                <div className="text-[11px] text-slate-500">
                  Reveal taskbar when hovering near the edge
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.taskbarAutoHide}
                onChange={(e) => updateSettings({ taskbarAutoHide: e.target.checked })}
                className="w-4 h-4 accent-blue-600"
              />
            </label>

            <div className="space-y-2">
              <div className="text-xs font-semibold">Pinned Applications</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {APP_CATALOG.filter((a) => settings.installedApps.includes(a.id)).map((app) => {
                  const pinned = settings.pinnedApps.includes(app.id);
                  return (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => togglePinApp(app.id)}
                      className={`px-3 py-2 rounded-xl border text-xs text-left flex items-center justify-between ${
                        pinned
                          ? 'border-blue-500/50 bg-blue-500/10 font-medium'
                          : 'border-slate-200 dark:border-slate-800 text-slate-500'
                      }`}
                    >
                      <span className="truncate">{app.name}</span>
                      <span>{pinned ? 'Pinned' : 'Pin'}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {section === 'sound' && (
          <div className="space-y-5 max-w-xl">
            <h2 className="text-lg font-semibold">Sound Preferences</h2>
            <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
              <span className="text-xs font-semibold">Enable OS Sound Effects</span>
              <input
                type="checkbox"
                checked={settings.soundEnabled}
                onChange={(e) => updateSettings({ soundEnabled: e.target.checked })}
                className="w-4 h-4 accent-blue-600"
              />
            </label>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span>Master Volume</span>
                <span className="font-mono tabular-nums">{settings.soundVolume}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={settings.soundVolume}
                onChange={(e) => updateSettings({ soundVolume: Number(e.target.value) })}
                className="w-full accent-blue-600"
              />
            </div>

            <button
              type="button"
              onClick={() =>
                soundService.playTone('notify', settings.soundEnabled, settings.soundVolume)
              }
              className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium"
            >
              Test System Chime
            </button>
          </div>
        )}

        {section === 'notifications' && (
          <div className="space-y-4 max-w-xl">
            <h2 className="text-lg font-semibold">Notifications</h2>
            <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
              <div>
                <div className="text-xs font-semibold">In-OS Notification Center</div>
                <div className="text-[11px] text-slate-500">
                  Show application alerts and local activity updates
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.notificationsEnabled}
                onChange={(e) => updateSettings({ notificationsEnabled: e.target.checked })}
                className="w-4 h-4 accent-blue-600"
              />
            </label>

            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold">Browser Native Notifications</div>
                <div className="text-[11px] text-slate-500">
                  Current permission:{' '}
                  {typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'}
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  if (typeof Notification === 'undefined') return;
                  const perm = await Notification.requestPermission();
                  updateSettings({ browserNotifications: perm === 'granted' });
                }}
                className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium"
              >
                Enable
              </button>
            </div>
          </div>
        )}

        {section === 'language' && (
          <div className="space-y-4 max-w-md">
            <h2 className="text-lg font-semibold">Language &amp; Region</h2>
            <select
              aria-label="System Language"
              value={settings.language}
              onChange={(e) => updateSettings({ language: e.target.value })}
              className="w-full px-3 py-2 rounded-xl text-xs bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
            >
              <option value="en-US">English (United States)</option>
              <option value="en-GB">English (United Kingdom)</option>
              <option value="en-IN">English (India)</option>
              <option value="es-ES">Español</option>
              <option value="fr-FR">Français</option>
              <option value="de-DE">Deutsch</option>
              <option value="ja-JP">日本語</option>
            </select>
          </div>
        )}

        {section === 'storage' && (
          <div className="space-y-5 max-w-xl">
            <div>
              <h2 className="text-lg font-semibold">Computer Storage &amp; Public Privacy</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Every visitor&apos;s files, notes, and settings stay strictly on their own computer by default.
              </p>
            </div>

            <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  This Computer Only (Public Mode)
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  When enabled, zero data leaves this browser — ideal when publishing LuraxOS publicly.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.localOnlyMode}
                onChange={(e) => {
                  updateSettings({ localOnlyMode: e.target.checked }, false);
                  setSyncState(e.target.checked ? 'local' : user ? 'synced' : 'local');
                }}
                className="w-4 h-4 accent-emerald-600 shrink-0"
              />
            </label>

            {storageInfo ? (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex justify-between text-xs">
                  <span className="font-medium">Private Computer Quota Usage</span>
                  <span className="font-mono tabular-nums">
                    {formatBytes(storageInfo.usage)} / {formatBytes(storageInfo.quota)}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-blue-600 rounded-full"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.max(2, (storageInfo.usage / Math.max(1, storageInfo.quota)) * 100)
                      )}%`,
                    }}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900">
                    <div className="text-slate-400">Local Files &amp; Folders</div>
                    <div className="text-base font-semibold tabular-nums mt-0.5">
                      {storageInfo.vfsCount}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900">
                    <div className="text-slate-400">Saved Notes</div>
                    <div className="text-base font-semibold tabular-nums mt-0.5">
                      {storageInfo.notesCount}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-400">Calculating storage metrics...</p>
            )}

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="text-xs font-semibold">Portable Computer Backup</div>
              <p className="text-[11px] text-slate-500">
                Export all your local files, notes, and bookmarks to a single JSON backup file on your hard drive, or restore them on another browser.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleExportBackup()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Backup (.json)
                </button>
                <button
                  type="button"
                  onClick={() => restoreInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Restore Backup
                </button>
                <input
                  ref={restoreInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => void handleRestoreBackup(e)}
                />
              </div>
              {backupMessage && <p className="text-xs text-emerald-500">{backupMessage}</p>}
            </div>
          </div>
        )}

        {section === 'account' && (
          <div className="space-y-5 max-w-lg">
            <div>
              <h2 className="text-lg font-semibold">Account &amp; Optional Cloud Sync</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                LuraxOS stores all data locally on your computer by default. Cloud sync is strictly opt-in.
              </p>
            </div>

            {settings.localOnlyMode && (
              <div className="p-3.5 rounded-xl border border-blue-500/30 bg-blue-500/10 text-xs flex flex-wrap items-center justify-between gap-2">
                <span>
                  &ldquo;This Computer Only&rdquo; mode is active. Cloud writes are paused.
                </span>
                <button
                  type="button"
                  onClick={() => updateSettings({ localOnlyMode: false }, false)}
                  className="px-3 py-1 rounded-lg bg-blue-600 text-white font-medium shrink-0"
                >
                  Enable Cloud Sync
                </button>
              </div>
            )}

            {!isFirebaseConfigured ? (
              <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs">
                Firebase credentials are not configured. LuraxOS is running purely on this computer.
              </div>
            ) : user ? (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex items-center gap-3">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded-full object-cover"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-full bg-blue-600/20 text-blue-500 flex items-center justify-center">
                      <User className="w-5 h-5" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold truncate">{user.displayName}</div>
                    <div className="text-xs text-slate-500 truncate">{user.email}</div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900">
                  <span className="flex items-center gap-1.5">
                    <Cloud className="w-4 h-4 text-blue-500" />
                    Status: <strong className="capitalize">{syncStatus}</strong>
                  </span>
                  {lastSyncedAt && (
                    <span className="text-slate-400 tabular-nums">
                      Last sync: {new Date(lastSyncedAt).toLocaleTimeString()}
                    </span>
                  )}
                </div>

                {syncError && <p className="text-xs text-rose-500">{syncError}</p>}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!isOnline || settings.localOnlyMode || syncStatus === 'syncing'}
                    onClick={handleSyncNow}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium disabled:opacity-40"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
                    />
                    Sync Now
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOutAccount()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 text-xs">
                  {(['google', 'login', 'signup'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        setAuthMode(mode);
                        setAuthMessage(null);
                      }}
                      className={`flex-1 py-1.5 rounded-lg font-medium capitalize ${
                        authMode === mode
                          ? 'bg-white dark:bg-slate-800 shadow-sm'
                          : 'text-slate-500'
                      }`}
                    >
                      {mode === 'google' ? 'Google' : mode === 'login' ? 'Email Login' : 'Sign Up'}
                    </button>
                  ))}
                </div>

                {authMode === 'google' ? (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={handleGoogleSignIn}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    <LogIn className="w-4 h-4" />
                    {authBusy ? 'Connecting...' : 'Sign in with Google'}
                  </button>
                ) : (
                  <form onSubmit={handleEmailAuth} className="space-y-3">
                    {authMode === 'signup' && (
                      <input
                        type="text"
                        required
                        value={nameInput}
                        onChange={(e) => setNameInput(e.target.value)}
                        placeholder="Display name"
                        className="w-full px-3 py-2 rounded-xl text-xs bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                      />
                    )}
                    <input
                      type="email"
                      required
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="Email address"
                      className="w-full px-3 py-2 rounded-xl text-xs bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="Password (min 6 characters)"
                      className="w-full px-3 py-2 rounded-xl text-xs bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    />
                    <button
                      type="submit"
                      disabled={authBusy}
                      className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold disabled:opacity-50"
                    >
                      {authBusy
                        ? 'Please wait...'
                        : authMode === 'login'
                        ? 'Sign In'
                        : 'Create Account'}
                    </button>
                  </form>
                )}

                {authMessage && <p className="text-xs text-amber-500">{authMessage}</p>}
              </div>
            )}
          </div>
        )}

        {section === 'privacy' && (
          <div className="space-y-4 max-w-xl text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Public Deployment &amp; Per-Computer Isolation
            </h2>
            <p>
              When published as a public web operating system, every visitor&apos;s workspace runs
              completely inside their own browser&apos;s private IndexedDB and LocalStorage sandbox.
              One visitor can never see another visitor&apos;s files, notes, downloads, or settings.
            </p>
            <p>
              Cloud Firestore synchronization stays disabled by default (&ldquo;This Computer Only&rdquo;)
              and only activates if a user explicitly signs in and turns off Local-Only mode.
            </p>
          </div>
        )}

        {section === 'about' && (
          <div className="space-y-4 max-w-lg">
            <h2 className="text-lg font-semibold">About LuraxOS</h2>
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Product</span>
                <span className="font-semibold">LuraxOS</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Tagline</span>
                <span>Your World. Your Workspace. Your OS.</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Version</span>
                <span className="font-mono">0.1.0</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Developer / Creator</span>
                <span className="font-semibold">Yashowant Meher</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Storage Model</span>
                <span>{settings.localOnlyMode ? 'This Computer Only' : 'Local + Cloud Sync'}</span>
              </div>
            </div>
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs">
                <div className="font-semibold">Install LuraxOS on This Device</div>
                <div className="text-[11px] text-slate-500">
                  Run LuraxOS in its own desktop or mobile app window with offline support.
                </div>
              </div>
              <PWAInstallButton />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
