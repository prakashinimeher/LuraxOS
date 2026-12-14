export type ThemeMode = 'dark' | 'light';
export type TaskbarAlign = 'center' | 'left';
export type TaskbarPosition = 'bottom' | 'top' | 'left';
export type WallpaperMode = 'image' | 'gradient' | 'animated';
export type FontFamilyChoice = 'sans' | 'mono' | 'display' | 'serif';
export type SyncStatus = 'local' | 'syncing' | 'synced' | 'offline' | 'error';

export type AppId =
  | 'files'
  | 'code'
  | 'notes'
  | 'calculator'
  | 'browser'
  | 'media'
  | 'image-viewer'
  | 'pdf-viewer'
  | 'settings'
  | 'store'
  | 'terminal'
  | 'runner'
  | 'calendar'
  | 'clock'
  | 'downloads'
  | 'task-manager'
  | 'weather'
  | 'sysinfo'
  | 'screenshot'
  | 'paint'
  | 'recorder'
  | 'tasks'
  | 'converter'
  | 'spreadsheet'
  | 'games';

export interface AppDefinition {
  id: AppId;
  name: string;
  shortName: string;
  description: string;
  category:
    | 'System'
    | 'Productivity'
    | 'Developer'
    | 'Media'
    | 'Utilities'
    | 'Internet'
    | 'Games';
  defaultSize: { width: number; height: number };
  minSize: { width: number; height: number };
  isOptional?: boolean;
  pinnedByDefault?: boolean;
  desktopByDefault?: boolean;
  iconName: string;
  accentTint: string;
  downloadSizeLabel?: string;
  version?: string;
}

export interface WindowLaunchPayload {
  fileId?: string;
  folderId?: string;
  url?: string;
  noteId?: string;
  section?: string;
  imageUrl?: string;
  initialText?: string;
  language?: string;
}

export interface WindowState {
  id: string;
  appId: AppId;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  minWidth: number;
  minHeight: number;
  isMinimized: boolean;
  isMaximized: boolean;
  alwaysOnTop?: boolean;
  zIndex: number;
  workspaceId: string;
  payload?: WindowLaunchPayload;
}

export interface Workspace {
  id: string;
  name: string;
  createdAt: number;
}

export interface DesktopIconPosition {
  appId: AppId;
  col: number;
  row: number;
}

export interface CustomDesktopLink {
  id: string;
  label: string;
  appId: AppId;
  url?: string;
  fileId?: string;
}

export interface WallpaperGradientConfig {
  from: string;
  via: string;
  to: string;
  angle: number;
}

export interface WifiNetwork {
  ssid: string;
  signal: number; // 1..4
  secured: boolean;
  band: '5 GHz' | '2.4 GHz';
  speedMbps: number;
}

export interface OSSettings {
  theme: ThemeMode;
  accentColor: string;
  wallpaper: string;
  wallpaperMode: WallpaperMode;
  wallpaperGradient: WallpaperGradientConfig;
  surfaceColor: string;
  glassOpacity: number;
  blurAmount: number;
  windowRadius: number;
  fontFamily: FontFamilyChoice;
  uiScale: 90 | 100 | 110;
  taskbarAlign: TaskbarAlign;
  taskbarPosition: TaskbarPosition;
  taskbarAutoHide: boolean;
  showDesktopWidgets: boolean;
  customCss: string;
  soundEnabled: boolean;
  soundVolume: number;
  notificationsEnabled: boolean;
  browserNotifications: boolean;
  language: string;
  pinnedApps: AppId[];
  installedApps: AppId[];
  installedPackages: string[];
  desktopIcons: DesktopIconPosition[];
  customDesktopLinks: CustomDesktopLink[];
  searchEngine: 'duckduckgo' | 'google' | 'bing' | 'wikipedia';
  localOnlyMode: boolean;
  wifiEnabled: boolean;
  wifiSsid: string;
}

export interface OSNotification {
  id: string;
  title: string;
  message: string;
  appId?: AppId;
  type: 'info' | 'success' | 'warning' | 'error';
  createdAt: number;
  read: boolean;
}

export type VfsNodeKind = 'file' | 'folder';

export interface VfsNode {
  id: string;
  name: string;
  parentId: string | null;
  kind: VfsNodeKind;
  mimeType: string;
  size: number;
  content?: string;
  blobData?: ArrayBuffer;
  dataUrl?: string;
  systemLocked?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  folder: string;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface BookmarkItem {
  id: string;
  title: string;
  url: string;
  createdAt: number;
}

export interface DownloadRecord {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  source: string;
  vfsId?: string;
  dataUrl?: string;
  createdAt: number;
}

export interface AuthUserSummary {
  uid: string;
  displayName: string;
  email: string | null;
  photoURL: string | null;
  emailVerified: boolean;
}
