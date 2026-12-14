import { create } from 'zustand';
import type {
  AppId,
  AuthUserSummary,
  CustomDesktopLink,
  DesktopIconPosition,
  OSNotification,
  OSSettings,
  SyncStatus,
  WifiNetwork,
  WindowLaunchPayload,
  WindowState,
  Workspace,
} from '../types/os';
import { APP_CATALOG, APP_MAP } from '../core/ApplicationManager/appRegistry';
import {
  clampWindowRect,
  computeCascadePosition,
  computeSnapRect,
  getNextZIndex,
  getTopWindowId,
  type ViewportBounds,
} from '../core/WindowManager/windowLogic';
import { soundService } from '../services/notifications/soundService';
import { syncPreferencesToCloud } from '../services/synchronization/syncService';

export const WALLPAPERS = [
  {
    id: 'aurora-night',
    name: 'Aurora Sculpt',
    url: '/src/assets/images/wallpaper_aurora_night_1797236542124.jpg',
    themeHint: 'dark' as const,
  },
  {
    id: 'horizon-light',
    name: 'Horizon Mist',
    url: '/src/assets/images/wallpaper_horizon_light_1797236542187.jpg',
    themeHint: 'light' as const,
  },
  {
    id: 'obsidian-prism',
    name: 'Obsidian Prism',
    url: '/src/assets/images/wallpaper_obsidian_prism_1797236542649.jpg',
    themeHint: 'dark' as const,
  },
  {
    id: 'alpine-dusk',
    name: 'Alpine Dusk',
    url: '/src/assets/images/wallpaper_alpine_dusk_1797236543505.jpg',
    themeHint: 'dark' as const,
  },
];

export const ACCENT_COLORS = [
  { name: 'Cobalt Blue', value: '#3b82f6' },
  { name: 'Indigo Violet', value: '#6366f1' },
  { name: 'Arctic Cyan', value: '#06b6d4' },
  { name: 'Amethyst', value: '#8b5cf6' },
  { name: 'Emerald', value: '#10b981' },
  { name: 'Rose', value: '#f43f5e' },
];

export const WIFI_PROFILES: WifiNetwork[] = [
  { ssid: 'Browser Wi-Fi (Live)', signal: 4, secured: true, band: '5 GHz', speedMbps: 420 },
  { ssid: 'Lurax-5G-Studio', signal: 4, secured: true, band: '5 GHz', speedMbps: 866 },
  { ssid: 'Workspace-Mesh', signal: 3, secured: true, band: '5 GHz', speedMbps: 300 },
  { ssid: 'Public-Hotspot', signal: 2, secured: false, band: '2.4 GHz', speedMbps: 72 },
];

const SETTINGS_STORAGE_KEY = 'lurax_os_settings_v1';
const SESSION_WINDOWS_KEY = 'lurax_os_session_windows_v1';
const WORKSPACES_STORAGE_KEY = 'lurax_os_workspaces_v1';

const DEFAULT_DESKTOP_ICONS: DesktopIconPosition[] = APP_CATALOG.filter((a) => a.desktopByDefault).map(
  (app, idx) => ({
    appId: app.id,
    col: Math.floor(idx / 6),
    row: idx % 6,
  })
);

const DEFAULT_CUSTOMIZATION = {
  accentColor: '#3b82f6',
  wallpaperMode: 'image' as const,
  wallpaperGradient: {
    from: '#0f172a',
    via: '#312e81',
    to: '#0891b2',
    angle: 135,
  },
  surfaceColor: '#0f172a',
  glassOpacity: 92,
  blurAmount: 20,
  windowRadius: 12,
  fontFamily: 'sans' as const,
  uiScale: 100 as const,
  taskbarAlign: 'center' as const,
  taskbarPosition: 'bottom' as const,
  taskbarAutoHide: false,
  showDesktopWidgets: false,
  customCss: '',
};

const DEFAULT_SETTINGS: OSSettings = {
  theme: 'dark',
  ...DEFAULT_CUSTOMIZATION,
  wallpaper: WALLPAPERS[0].url,
  soundEnabled: true,
  soundVolume: 65,
  notificationsEnabled: true,
  browserNotifications: false,
  language: 'en-US',
  pinnedApps: APP_CATALOG.filter((a) => a.pinnedByDefault).map((a) => a.id),
  installedApps: APP_CATALOG.filter((a) => !a.isOptional).map((a) => a.id),
  installedPackages: ['bash'],
  desktopIcons: DEFAULT_DESKTOP_ICONS,
  customDesktopLinks: [],
  searchEngine: 'duckduckgo',
  localOnlyMode: true,
  wifiEnabled: true,
  wifiSsid: WIFI_PROFILES[0].ssid,
};

function loadInitialSettings(): OSSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<OSSettings>;
    const installed = Array.isArray(parsed.installedApps)
      ? Array.from(new Set([...parsed.installedApps, 'task-manager' as AppId, 'runner' as AppId]))
      : DEFAULT_SETTINGS.installedApps;
    const installedPackages = Array.isArray(parsed.installedPackages)
      ? Array.from(new Set(['bash', ...parsed.installedPackages]))
      : DEFAULT_SETTINGS.installedPackages;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      wallpaperGradient: parsed.wallpaperGradient
        ? { ...DEFAULT_SETTINGS.wallpaperGradient, ...parsed.wallpaperGradient }
        : DEFAULT_SETTINGS.wallpaperGradient,
      pinnedApps: Array.isArray(parsed.pinnedApps) ? parsed.pinnedApps : DEFAULT_SETTINGS.pinnedApps,
      installedApps: installed,
      installedPackages,
      desktopIcons: Array.isArray(parsed.desktopIcons)
        ? parsed.desktopIcons
        : DEFAULT_SETTINGS.desktopIcons,
      customDesktopLinks: Array.isArray(parsed.customDesktopLinks)
        ? parsed.customDesktopLinks
        : [],
      localOnlyMode: typeof parsed.localOnlyMode === 'boolean' ? parsed.localOnlyMode : true,
      wifiEnabled: typeof parsed.wifiEnabled === 'boolean' ? parsed.wifiEnabled : true,
      wifiSsid: typeof parsed.wifiSsid === 'string' ? parsed.wifiSsid : WIFI_PROFILES[0].ssid,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadWorkspaces(): { workspaces: Workspace[]; activeWorkspaceId: string } {
  const fallback: Workspace[] = [
    { id: 'ws-1', name: 'Workspace 1', createdAt: Date.now() },
    { id: 'ws-2', name: 'Workspace 2', createdAt: Date.now() },
  ];
  try {
    const raw = localStorage.getItem(WORKSPACES_STORAGE_KEY);
    if (!raw) return { workspaces: fallback, activeWorkspaceId: 'ws-1' };
    const parsed = JSON.parse(raw) as { workspaces?: Workspace[]; activeWorkspaceId?: string };
    if (Array.isArray(parsed.workspaces) && parsed.workspaces.length > 0) {
      const activeId = parsed.workspaces.some((w) => w.id === parsed.activeWorkspaceId)
        ? parsed.activeWorkspaceId!
        : parsed.workspaces[0].id;
      return { workspaces: parsed.workspaces, activeWorkspaceId: activeId };
    }
  } catch {
    // ignore
  }
  return { workspaces: fallback, activeWorkspaceId: 'ws-1' };
}

function loadSessionWindows(): WindowState[] {
  try {
    const raw = sessionStorage.getItem(SESSION_WINDOWS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as WindowState[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistSettings(settings: OSSettings) {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

function persistWindows(windows: WindowState[]) {
  try {
    sessionStorage.setItem(SESSION_WINDOWS_KEY, JSON.stringify(windows));
  } catch {
    // ignore
  }
}

function persistWorkspaces(workspaces: Workspace[], activeWorkspaceId: string) {
  try {
    localStorage.setItem(
      WORKSPACES_STORAGE_KEY,
      JSON.stringify({ workspaces, activeWorkspaceId })
    );
  } catch {
    // ignore
  }
}

export function applyDomThemeAndAccent(settings: OSSettings) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (settings.theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  root.style.setProperty('--lurax-accent', settings.accentColor);
  root.style.setProperty('--lurax-radius', `${settings.windowRadius ?? 12}px`);
  root.style.setProperty('--lurax-glass-opacity', String((settings.glassOpacity ?? 92) / 100));
  root.style.setProperty('--lurax-blur', `${settings.blurAmount ?? 20}px`);
  root.style.setProperty('--lurax-surface', settings.surfaceColor || '#0f172a');
  const fontMap: Record<string, string> = {
    sans: 'var(--lurax-font-sans)',
    mono: 'var(--lurax-font-mono)',
    display: 'var(--lurax-font-display)',
    serif: 'var(--lurax-font-serif)',
  };
  root.style.setProperty('--lurax-font-active', fontMap[settings.fontFamily || 'sans'] || fontMap.sans);
  root.style.setProperty('--lurax-scale', String((settings.uiScale ?? 100) / 100));

  let styleTag = document.getElementById('lurax-custom-css') as HTMLStyleElement | null;
  if (!styleTag) {
    styleTag = document.createElement('style');
    styleTag.id = 'lurax-custom-css';
    document.head.appendChild(styleTag);
  }
  styleTag.textContent = settings.customCss || '';
}

function getViewportBounds(settings?: OSSettings): ViewportBounds {
  if (typeof window === 'undefined') {
    return { width: 1440, height: 900, taskbarHeight: 56, leftInset: 0, topInset: 0 };
  }
  const isMobile = window.innerWidth < 768;
  const pos = isMobile ? 'bottom' : settings?.taskbarPosition ?? 'bottom';
  return {
    width: window.innerWidth,
    height: window.innerHeight,
    taskbarHeight: pos === 'bottom' ? (isMobile ? 64 : 56) : 0,
    topInset: pos === 'top' ? 56 : 0,
    leftInset: pos === 'left' ? 68 : 0,
  };
}

export type BootPhase = 'booting' | 'ready' | 'restarting' | 'signed-out';

interface OSStoreState {
  bootPhase: BootPhase;
  settings: OSSettings;
  windows: WindowState[];
  activeWindowId: string | null;
  workspaces: Workspace[];
  activeWorkspaceId: string;
  startMenuOpen: boolean;
  quickSettingsOpen: boolean;
  notificationCenterOpen: boolean;
  searchOverlayOpen: boolean;
  altTabOpen: boolean;
  altTabIndex: number;
  selectedDesktopApps: AppId[];
  notifications: OSNotification[];
  authReady: boolean;
  user: AuthUserSummary | null;
  syncStatus: SyncStatus;
  lastSyncedAt: number | null;
  syncError: string | null;
  browserOnline: boolean;
  isOnline: boolean;

  setBootPhase: (phase: BootPhase) => void;
  restartOS: () => void;
  signOutSession: () => void;

  updateSettings: (patch: Partial<OSSettings>, syncCloud?: boolean) => void;
  setTheme: (theme: 'dark' | 'light') => void;
  setWifiConnection: (enabled: boolean, ssid?: string) => void;
  togglePinApp: (appId: AppId) => void;
  toggleDesktopShortcut: (appId: AppId) => void;
  installApp: (appId: AppId) => void;
  uninstallApp: (appId: AppId) => void;
  installPackage: (pkgId: string) => void;
  uninstallPackage: (pkgId: string) => void;
  addCustomDesktopLink: (link: Omit<CustomDesktopLink, 'id'>) => void;
  removeCustomDesktopLink: (id: string) => void;
  resetThemeCustomization: () => void;
  moveDesktopIcon: (appId: AppId, col: number, row: number) => void;
  moveDesktopIconsBatch: (moves: { appId: AppId; col: number; row: number }[]) => void;
  setSelectedDesktopApps: (appIds: AppId[]) => void;
  toggleSelectedDesktopApp: (appId: AppId) => void;

  openApp: (appId: AppId, payload?: WindowLaunchPayload) => string;
  closeWindow: (id: string) => void;
  focusWindow: (id: string) => void;
  minimizeWindow: (id: string) => void;
  toggleMaximizeWindow: (id: string) => void;
  snapWindow: (id: string, mode: 'left' | 'right' | 'top' | 'bottom') => void;
  toggleAlwaysOnTop: (id: string) => void;
  updateWindowRect: (id: string, rect: { x?: number; y?: number; width?: number; height?: number }) => void;
  moveWindowToWorkspace: (windowId: string, workspaceId: string) => void;
  reclampAllWindows: () => void;

  createWorkspace: (name?: string) => void;
  renameWorkspace: (id: string, name: string) => void;
  switchWorkspace: (id: string) => void;
  removeWorkspace: (id: string) => void;

  setStartMenuOpen: (open: boolean) => void;
  setQuickSettingsOpen: (open: boolean) => void;
  setNotificationCenterOpen: (open: boolean) => void;
  setSearchOverlayOpen: (open: boolean) => void;
  closeAllOverlays: () => void;
  cycleAltTab: (reverse?: boolean) => void;
  commitAltTab: () => void;

  pushNotification: (n: Omit<OSNotification, 'id' | 'createdAt' | 'read'>) => void;
  dismissNotification: (id: string) => void;
  clearNotifications: () => void;
  markAllNotificationsRead: () => void;

  setAuthState: (ready: boolean, user: AuthUserSummary | null) => void;
  setSyncState: (status: SyncStatus, error?: string | null) => void;
  setOnline: (online: boolean) => void;
}

const initialSettings = loadInitialSettings();
applyDomThemeAndAccent(initialSettings);
const initialWorkspaces = loadWorkspaces();
const initialWindows = loadSessionWindows();
const initialBrowserOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

const autostartParam =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('autostart') === '1';

export const useOSStore = create<OSStoreState>((set, get) => ({
  bootPhase: autostartParam ? 'ready' : 'booting',
  settings: initialSettings,
  windows: initialWindows,
  activeWindowId: getTopWindowId(initialWindows, initialWorkspaces.activeWorkspaceId),
  workspaces: initialWorkspaces.workspaces,
  activeWorkspaceId: initialWorkspaces.activeWorkspaceId,
  startMenuOpen: false,
  quickSettingsOpen: false,
  notificationCenterOpen: false,
  searchOverlayOpen: false,
  altTabOpen: false,
  altTabIndex: 0,
  selectedDesktopApps: [],
  notifications: [],
  authReady: false,
  user: null,
  syncStatus: 'local',
  lastSyncedAt: null,
  syncError: null,
  browserOnline: initialBrowserOnline,
  isOnline: initialBrowserOnline && initialSettings.wifiEnabled,

  setBootPhase: (phase) => set({ bootPhase: phase }),

  restartOS: () => {
    set({
      bootPhase: 'restarting',
      startMenuOpen: false,
      quickSettingsOpen: false,
      notificationCenterOpen: false,
      searchOverlayOpen: false,
    });
    window.setTimeout(() => {
      set({ bootPhase: 'ready' });
    }, 900);
  },

  signOutSession: () => {
    set({
      bootPhase: 'signed-out',
      startMenuOpen: false,
      quickSettingsOpen: false,
      notificationCenterOpen: false,
    });
  },

  updateSettings: (patch, syncCloud = true) => {
    const next = { ...get().settings, ...patch };
    persistSettings(next);
    applyDomThemeAndAccent(next);
    const effectiveOnline = get().browserOnline && next.wifiEnabled;
    set({ settings: next, isOnline: effectiveOnline });
    if (
      syncCloud &&
      !next.localOnlyMode &&
      get().user &&
      effectiveOnline
    ) {
      set({ syncStatus: 'syncing' });
      void syncPreferencesToCloud(next)
        .then(() => set({ syncStatus: 'synced', lastSyncedAt: Date.now(), syncError: null }))
        .catch((err) =>
          set({
            syncStatus: 'error',
            syncError: err instanceof Error ? err.message : 'Sync failed',
          })
        );
    }
  },

  setTheme: (theme) => {
    const cur = get().settings;
    const isDefaultDarkWall = cur.wallpaper === WALLPAPERS[0].url;
    const isDefaultLightWall = cur.wallpaper === WALLPAPERS[1].url;
    const nextWallpaper =
      theme === 'light' && isDefaultDarkWall
        ? WALLPAPERS[1].url
        : theme === 'dark' && isDefaultLightWall
        ? WALLPAPERS[0].url
        : cur.wallpaper;
    get().updateSettings({ theme, wallpaper: nextWallpaper });
  },

  setWifiConnection: (enabled, ssid) => {
    const nextSsid = ssid ?? get().settings.wifiSsid;
    get().updateSettings({ wifiEnabled: enabled, wifiSsid: nextSsid }, false);
    if (!enabled) {
      set({ syncStatus: 'offline' });
    } else if (get().settings.localOnlyMode) {
      set({ syncStatus: 'local' });
    }
  },

  togglePinApp: (appId) => {
    const cur = get().settings.pinnedApps;
    const pinnedApps = cur.includes(appId) ? cur.filter((id) => id !== appId) : [...cur, appId];
    get().updateSettings({ pinnedApps });
  },

  toggleDesktopShortcut: (appId) => {
    const cur = get().settings.desktopIcons;
    const exists = cur.some((i) => i.appId === appId);
    if (exists) {
      get().updateSettings({ desktopIcons: cur.filter((i) => i.appId !== appId) }, false);
    } else {
      const col = Math.floor(cur.length / 6);
      const row = cur.length % 6;
      get().updateSettings({ desktopIcons: [...cur, { appId, col, row }] }, false);
    }
  },

  installApp: (appId) => {
    const cur = get().settings.installedApps;
    if (cur.includes(appId)) return;
    get().updateSettings({ installedApps: [...cur, appId] });
    const app = APP_MAP[appId];
    get().pushNotification({
      title: `${app.name} installed`,
      message: 'Ready to launch from Start Menu or Lurax Store.',
      appId,
      type: 'success',
    });
  },

  uninstallApp: (appId) => {
    const app = APP_MAP[appId];
    if (!app?.isOptional) return;
    const cur = get().settings;
    const installedApps = cur.installedApps.filter((id) => id !== appId);
    const pinnedApps = cur.pinnedApps.filter((id) => id !== appId);
    const desktopIcons = cur.desktopIcons.filter((icon) => icon.appId !== appId);
    const remainingWindows = get().windows.filter((w) => w.appId !== appId);
    persistWindows(remainingWindows);
    set({ windows: remainingWindows });
    get().updateSettings({ installedApps, pinnedApps, desktopIcons });
  },

  installPackage: (pkgId) => {
    const cur = get().settings.installedPackages;
    if (cur.includes(pkgId)) return;
    get().updateSettings({ installedPackages: [...cur, pkgId] });
  },

  uninstallPackage: (pkgId) => {
    if (pkgId === 'bash') return;
    const cur = get().settings.installedPackages;
    get().updateSettings({ installedPackages: cur.filter((p) => p !== pkgId) });
  },

  addCustomDesktopLink: (link) => {
    const cur = get().settings.customDesktopLinks;
    const next: CustomDesktopLink = {
      ...link,
      id: `link_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    };
    get().updateSettings({ customDesktopLinks: [...cur, next] });
  },

  removeCustomDesktopLink: (id) => {
    const cur = get().settings.customDesktopLinks;
    get().updateSettings({ customDesktopLinks: cur.filter((l) => l.id !== id) });
  },

  resetThemeCustomization: () => {
    get().updateSettings({
      ...DEFAULT_CUSTOMIZATION,
      wallpaper: get().settings.theme === 'light' ? WALLPAPERS[1].url : WALLPAPERS[0].url,
    });
  },

  moveDesktopIcon: (appId, col, row) => {
    const cur = get().settings.desktopIcons;
    const exists = cur.some((i) => i.appId === appId);
    const updated = exists
      ? cur.map((i) => (i.appId === appId ? { ...i, col, row } : i))
      : [...cur, { appId, col, row }];
    get().updateSettings({ desktopIcons: updated }, false);
  },

  moveDesktopIconsBatch: (moves) => {
    const map = new Map(moves.map((m) => [m.appId, m]));
    const updated = get().settings.desktopIcons.map((icon) => {
      const m = map.get(icon.appId);
      return m ? { ...icon, col: m.col, row: m.row } : icon;
    });
    get().updateSettings({ desktopIcons: updated }, false);
  },

  setSelectedDesktopApps: (appIds) => set({ selectedDesktopApps: appIds }),

  toggleSelectedDesktopApp: (appId) =>
    set((s) => ({
      selectedDesktopApps: s.selectedDesktopApps.includes(appId)
        ? s.selectedDesktopApps.filter((id) => id !== appId)
        : [...s.selectedDesktopApps, appId],
    })),

  openApp: (appId, payload) => {
    const state = get();
    const app = APP_MAP[appId];
    if (!state.settings.installedApps.includes(appId)) {
      get().installApp(appId);
    }

    const singleInstanceApps: AppId[] = ['settings', 'store', 'task-manager', 'downloads', 'sysinfo'];
    if (singleInstanceApps.includes(appId)) {
      const existing = state.windows.find((w) => w.appId === appId);
      if (existing) {
        const nextZ = getNextZIndex(state.windows);
        const updated = state.windows.map((w) =>
          w.id === existing.id
            ? {
                ...w,
                isMinimized: false,
                workspaceId: state.activeWorkspaceId,
                zIndex: nextZ,
                payload: payload ?? w.payload,
              }
            : w
        );
        persistWindows(updated);
        set({
          windows: updated,
          activeWindowId: existing.id,
          startMenuOpen: false,
          searchOverlayOpen: false,
          quickSettingsOpen: false,
          notificationCenterOpen: false,
        });
        return existing.id;
      }
    }

    if (
      (appId === 'image-viewer' || appId === 'pdf-viewer' || appId === 'media' || appId === 'paint') &&
      (payload?.fileId || payload?.imageUrl)
    ) {
      const existing = state.windows.find((w) => w.appId === appId);
      if (existing) {
        const nextZ = getNextZIndex(state.windows);
        const updated = state.windows.map((w) =>
          w.id === existing.id
            ? { ...w, isMinimized: false, workspaceId: state.activeWorkspaceId, zIndex: nextZ, payload }
            : w
        );
        persistWindows(updated);
        set({
          windows: updated,
          activeWindowId: existing.id,
          startMenuOpen: false,
          searchOverlayOpen: false,
        });
        return existing.id;
      }
    }

    const bounds = getViewportBounds(state.settings);
    const workspaceWins = state.windows.filter((w) => w.workspaceId === state.activeWorkspaceId);
    const geom = computeCascadePosition(workspaceWins.length, app.defaultSize, bounds);
    const newId = `win_${appId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const win: WindowState = {
      id: newId,
      appId,
      title: app.name,
      x: geom.x,
      y: geom.y,
      width: geom.width,
      height: geom.height,
      minWidth: app.minSize.width,
      minHeight: app.minSize.height,
      isMinimized: false,
      isMaximized: bounds.width < 768,
      zIndex: getNextZIndex(state.windows),
      workspaceId: state.activeWorkspaceId,
      payload,
    };

    const updated = [...state.windows, win];
    persistWindows(updated);
    soundService.playTone('click', state.settings.soundEnabled, state.settings.soundVolume);
    set({
      windows: updated,
      activeWindowId: newId,
      startMenuOpen: false,
      searchOverlayOpen: false,
      quickSettingsOpen: false,
      notificationCenterOpen: false,
    });
    return newId;
  },

  closeWindow: (id) => {
    const remaining = get().windows.filter((w) => w.id !== id);
    persistWindows(remaining);
    const activeWindowId = getTopWindowId(remaining, get().activeWorkspaceId);
    set({ windows: remaining, activeWindowId });
  },

  focusWindow: (id) => {
    const state = get();
    const target = state.windows.find((w) => w.id === id);
    if (!target) return;
    const nextZ = getNextZIndex(state.windows);
    const updated = state.windows.map((w) =>
      w.id === id ? { ...w, isMinimized: false, zIndex: nextZ } : w
    );
    persistWindows(updated);
    set({
      windows: updated,
      activeWindowId: id,
      startMenuOpen: false,
      quickSettingsOpen: false,
      notificationCenterOpen: false,
      searchOverlayOpen: false,
    });
  },

  minimizeWindow: (id) => {
    const updated = get().windows.map((w) => (w.id === id ? { ...w, isMinimized: true } : w));
    persistWindows(updated);
    const activeWindowId = getTopWindowId(updated, get().activeWorkspaceId);
    set({ windows: updated, activeWindowId });
  },

  toggleMaximizeWindow: (id) => {
    const state = get();
    const nextZ = getNextZIndex(state.windows);
    const updated = state.windows.map((w) =>
      w.id === id ? { ...w, isMaximized: !w.isMaximized, isMinimized: false, zIndex: nextZ } : w
    );
    persistWindows(updated);
    set({ windows: updated, activeWindowId: id });
  },

  snapWindow: (id, mode) => {
    const state = get();
    const bounds = getViewportBounds(state.settings);
    const rect = computeSnapRect(mode, bounds);
    const nextZ = getNextZIndex(state.windows);
    const updated = state.windows.map((w) =>
      w.id === id
        ? { ...w, ...rect, isMaximized: false, isMinimized: false, zIndex: nextZ }
        : w
    );
    persistWindows(updated);
    set({ windows: updated, activeWindowId: id });
  },

  toggleAlwaysOnTop: (id) => {
    const updated = get().windows.map((w) =>
      w.id === id ? { ...w, alwaysOnTop: !w.alwaysOnTop } : w
    );
    persistWindows(updated);
    set({ windows: updated });
  },

  updateWindowRect: (id, rect) => {
    const bounds = getViewportBounds(get().settings);
    const updated = get().windows.map((w) => {
      if (w.id !== id) return w;
      const clamped = clampWindowRect(
        {
          x: rect.x ?? w.x,
          y: rect.y ?? w.y,
          width: rect.width ?? w.width,
          height: rect.height ?? w.height,
          minWidth: w.minWidth,
          minHeight: w.minHeight,
        },
        bounds
      );
      return { ...w, ...clamped };
    });
    persistWindows(updated);
    set({ windows: updated });
  },

  moveWindowToWorkspace: (windowId, workspaceId) => {
    const updated = get().windows.map((w) =>
      w.id === windowId ? { ...w, workspaceId } : w
    );
    persistWindows(updated);
    set({ windows: updated, activeWindowId: getTopWindowId(updated, get().activeWorkspaceId) });
  },

  reclampAllWindows: () => {
    const bounds = getViewportBounds(get().settings);
    const updated = get().windows.map((w) => {
      const clamped = clampWindowRect(
        {
          x: w.x,
          y: w.y,
          width: w.width,
          height: w.height,
          minWidth: w.minWidth,
          minHeight: w.minHeight,
        },
        bounds
      );
      return { ...w, ...clamped };
    });
    persistWindows(updated);
    set({ windows: updated });
  },

  createWorkspace: (name) => {
    const cur = get().workspaces;
    const id = `ws-${Date.now()}`;
    const next: Workspace = {
      id,
      name: name?.trim() || `Workspace ${cur.length + 1}`,
      createdAt: Date.now(),
    };
    const updated = [...cur, next];
    persistWorkspaces(updated, id);
    set({ workspaces: updated, activeWorkspaceId: id, activeWindowId: getTopWindowId(get().windows, id) });
  },

  renameWorkspace: (id, name) => {
    const updated = get().workspaces.map((w) =>
      w.id === id ? { ...w, name: name.trim() || w.name } : w
    );
    persistWorkspaces(updated, get().activeWorkspaceId);
    set({ workspaces: updated });
  },

  switchWorkspace: (id) => {
    if (!get().workspaces.some((w) => w.id === id)) return;
    persistWorkspaces(get().workspaces, id);
    set({
      activeWorkspaceId: id,
      activeWindowId: getTopWindowId(get().windows, id),
    });
  },

  removeWorkspace: (id) => {
    const cur = get().workspaces;
    if (cur.length <= 1) return;
    const remaining = cur.filter((w) => w.id !== id);
    const fallbackId = remaining[0].id;
    const updatedWindows = get().windows.map((w) =>
      w.workspaceId === id ? { ...w, workspaceId: fallbackId } : w
    );
    const nextActive = get().activeWorkspaceId === id ? fallbackId : get().activeWorkspaceId;
    persistWorkspaces(remaining, nextActive);
    persistWindows(updatedWindows);
    set({
      workspaces: remaining,
      activeWorkspaceId: nextActive,
      windows: updatedWindows,
      activeWindowId: getTopWindowId(updatedWindows, nextActive),
    });
  },

  setStartMenuOpen: (open) =>
    set({
      startMenuOpen: open,
      quickSettingsOpen: false,
      notificationCenterOpen: false,
      searchOverlayOpen: false,
    }),

  setQuickSettingsOpen: (open) =>
    set({
      quickSettingsOpen: open,
      startMenuOpen: false,
      notificationCenterOpen: false,
      searchOverlayOpen: false,
    }),

  setNotificationCenterOpen: (open) => {
    if (open) get().markAllNotificationsRead();
    set({
      notificationCenterOpen: open,
      startMenuOpen: false,
      quickSettingsOpen: false,
      searchOverlayOpen: false,
    });
  },

  setSearchOverlayOpen: (open) =>
    set({
      searchOverlayOpen: open,
      startMenuOpen: false,
      quickSettingsOpen: false,
      notificationCenterOpen: false,
    }),

  closeAllOverlays: () =>
    set({
      startMenuOpen: false,
      quickSettingsOpen: false,
      notificationCenterOpen: false,
      searchOverlayOpen: false,
      altTabOpen: false,
    }),

  cycleAltTab: (reverse = false) => {
    const state = get();
    const wsWindows = state.windows
      .filter((w) => w.workspaceId === state.activeWorkspaceId)
      .sort((a, b) => b.zIndex - a.zIndex);
    if (wsWindows.length === 0) return;
    const nextIdx = !state.altTabOpen
      ? wsWindows.length > 1
        ? 1
        : 0
      : (state.altTabIndex + (reverse ? -1 : 1) + wsWindows.length) % wsWindows.length;
    set({ altTabOpen: true, altTabIndex: nextIdx });
  },

  commitAltTab: () => {
    const state = get();
    if (!state.altTabOpen) return;
    const wsWindows = state.windows
      .filter((w) => w.workspaceId === state.activeWorkspaceId)
      .sort((a, b) => b.zIndex - a.zIndex);
    const chosen = wsWindows[state.altTabIndex];
    set({ altTabOpen: false, altTabIndex: 0 });
    if (chosen) {
      get().focusWindow(chosen.id);
    }
  },

  pushNotification: (n) => {
    const state = get();
    if (!state.settings.notificationsEnabled) return;
    const item: OSNotification = {
      ...n,
      id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: Date.now(),
      read: false,
    };
    set({ notifications: [item, ...state.notifications].slice(0, 40) });
    soundService.playTone('notify', state.settings.soundEnabled, state.settings.soundVolume);

    if (
      state.settings.browserNotifications &&
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification(`LuraxOS — ${n.title}`, { body: n.message });
      } catch {
        // ignore
      }
    }
  },

  dismissNotification: (id) =>
    set((s) => ({ notifications: s.notifications.filter((n) => n.id !== id) })),

  clearNotifications: () => set({ notifications: [] }),

  markAllNotificationsRead: () =>
    set((s) => ({ notifications: s.notifications.map((n) => ({ ...n, read: true })) })),

  setAuthState: (ready, user) => set({ authReady: ready, user }),

  setSyncState: (status, error = null) =>
    set({
      syncStatus: status,
      syncError: error,
      ...(status === 'synced' ? { lastSyncedAt: Date.now() } : {}),
    }),

  setOnline: (online) =>
    set((s) => ({
      browserOnline: online,
      isOnline: online && s.settings.wifiEnabled,
    })),
}));
