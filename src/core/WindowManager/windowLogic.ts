import type { WindowState } from '../../types/os';

export interface ViewportBounds {
  width: number;
  height: number;
  taskbarHeight: number;
  leftInset?: number;
  topInset?: number;
}

/**
 * Clamps window geometry so title bar and edges remain accessible inside the desktop viewport.
 */
export function clampWindowRect(
  rect: { x: number; y: number; width: number; height: number; minWidth: number; minHeight: number },
  bounds: ViewportBounds
): { x: number; y: number; width: number; height: number } {
  const leftInset = bounds.leftInset ?? 0;
  const topInset = bounds.topInset ?? 0;
  const usableHeight = Math.max(240, bounds.height - bounds.taskbarHeight - topInset);
  const usableWidth = Math.max(320, bounds.width - leftInset);

  const width = Math.min(Math.max(rect.width, Math.min(rect.minWidth, usableWidth)), usableWidth);
  const height = Math.min(Math.max(rect.height, Math.min(rect.minHeight, usableHeight)), usableHeight);

  // Keep at least 120px of width and full titlebar height inside desktop bounds
  const minVisibleX = Math.min(120, width);
  const minX = leftInset - (width - minVisibleX);
  const maxX = bounds.width - minVisibleX;
  const x = Math.min(Math.max(rect.x, minX), maxX);

  const maxY = Math.max(topInset, topInset + usableHeight - 40);
  const y = Math.min(Math.max(rect.y, topInset), maxY);

  return { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) };
}

/**
 * Computes initial cascaded coordinates for a newly opened window.
 */
export function computeCascadePosition(
  existingCount: number,
  defaultSize: { width: number; height: number },
  bounds: ViewportBounds
): { x: number; y: number; width: number; height: number } {
  const leftInset = bounds.leftInset ?? 0;
  const topInset = bounds.topInset ?? 0;
  const usableWidth = Math.max(320, bounds.width - leftInset);
  const usableHeight = Math.max(240, bounds.height - bounds.taskbarHeight - topInset);
  const width = Math.min(defaultSize.width, Math.max(320, usableWidth - 32));
  const height = Math.min(defaultSize.height, Math.max(240, usableHeight - 24));
  const offset = (existingCount % 7) * 28;
  const rawX = Math.max(leftInset + 16, leftInset + Math.round((usableWidth - width) / 2) - 40 + offset);
  const rawY = Math.max(topInset + 16, topInset + Math.round((usableHeight - height) / 2) - 30 + offset);

  return clampWindowRect(
    { x: rawX, y: rawY, width, height, minWidth: 300, minHeight: 220 },
    bounds
  );
}

/**
 * Computes Linux-style half-screen tiling geometry.
 */
export function computeSnapRect(
  mode: 'left' | 'right' | 'top' | 'bottom',
  bounds: ViewportBounds
): { x: number; y: number; width: number; height: number } {
  const leftInset = bounds.leftInset ?? 0;
  const topInset = bounds.topInset ?? 0;
  const usableWidth = Math.max(320, bounds.width - leftInset);
  const usableHeight = Math.max(240, bounds.height - bounds.taskbarHeight - topInset);

  if (mode === 'left') {
    return { x: leftInset, y: topInset, width: Math.floor(usableWidth / 2), height: usableHeight };
  }
  if (mode === 'right') {
    const half = Math.floor(usableWidth / 2);
    return { x: leftInset + half, y: topInset, width: usableWidth - half, height: usableHeight };
  }
  if (mode === 'top') {
    return { x: leftInset, y: topInset, width: usableWidth, height: Math.floor(usableHeight / 2) };
  }
  const halfH = Math.floor(usableHeight / 2);
  return { x: leftInset, y: topInset + halfH, width: usableWidth, height: usableHeight - halfH };
}

/**
 * Returns the highest zIndex + 1 across all windows.
 */
export function getNextZIndex(windows: WindowState[]): number {
  if (windows.length === 0) return 10;
  return Math.max(...windows.map((w) => w.zIndex)) + 1;
}

/**
 * Returns the top-most non-minimized window id in a given workspace.
 */
export function getTopWindowId(windows: WindowState[], workspaceId: string): string | null {
  const visible = windows.filter((w) => w.workspaceId === workspaceId && !w.isMinimized);
  if (visible.length === 0) return null;
  return visible.reduce((top, cur) => (cur.zIndex > top.zIndex ? cur : top), visible[0]).id;
}
