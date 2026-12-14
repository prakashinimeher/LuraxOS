import type { VfsNode } from '../../types/os';

export function sortVfsNodes(
  nodes: VfsNode[],
  sortBy: 'name' | 'size' | 'updatedAt' = 'name',
  direction: 'asc' | 'desc' = 'asc'
): VfsNode[] {
  const copy = [...nodes];
  copy.sort((a, b) => {
    // Folders always first
    if (a.kind !== b.kind) {
      return a.kind === 'folder' ? -1 : 1;
    }
    let cmp = 0;
    if (sortBy === 'name') {
      cmp = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    } else if (sortBy === 'size') {
      cmp = a.size - b.size;
    } else {
      cmp = a.updatedAt - b.updatedAt;
    }
    return direction === 'asc' ? cmp : -cmp;
  });
  return copy;
}

export function buildBreadcrumbs(allNodes: VfsNode[], currentFolderId: string): VfsNode[] {
  const byId = new Map(allNodes.map((n) => [n.id, n]));
  const chain: VfsNode[] = [];
  let cursor: VfsNode | undefined = byId.get(currentFolderId);
  const visited = new Set<string>();
  while (cursor && !visited.has(cursor.id)) {
    visited.add(cursor.id);
    chain.unshift(cursor);
    cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined;
  }
  return chain;
}

export function collectDescendantIds(allNodes: VfsNode[], rootId: string): string[] {
  const ids: string[] = [rootId];
  const queue: string[] = [rootId];
  while (queue.length > 0) {
    const parentId = queue.shift()!;
    for (const node of allNodes) {
      if (node.parentId === parentId && !ids.includes(node.id)) {
        ids.push(node.id);
        if (node.kind === 'folder') {
          queue.push(node.id);
        }
      }
    }
  }
  return ids;
}

export function resolveUniqueName(
  desiredName: string,
  siblings: VfsNode[],
  excludeId?: string
): string {
  const existingNames = new Set(
    siblings.filter((n) => n.id !== excludeId).map((n) => n.name.toLowerCase())
  );
  if (!existingNames.has(desiredName.toLowerCase())) {
    return desiredName;
  }
  const dotIdx = desiredName.lastIndexOf('.');
  const base = dotIdx > 0 ? desiredName.slice(0, dotIdx) : desiredName;
  const ext = dotIdx > 0 ? desiredName.slice(dotIdx) : '';
  let counter = 2;
  while (existingNames.has(`${base} (${counter})${ext}`.toLowerCase())) {
    counter++;
  }
  return `${base} (${counter})${ext}`;
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, idx);
  return `${value >= 10 || idx === 0 ? Math.round(value) : value.toFixed(1)} ${units[idx]}`;
}

export function inferMimeType(fileName: string): string {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  const map: Record<string, string> = {
    txt: 'text/plain',
    md: 'text/markdown',
    html: 'text/html',
    htm: 'text/html',
    css: 'text/css',
    js: 'application/javascript',
    mjs: 'application/javascript',
    ts: 'application/typescript',
    tsx: 'application/typescript',
    json: 'application/json',
    svg: 'image/svg+xml',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    gif: 'image/gif',
    pdf: 'application/pdf',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    mp4: 'video/mp4',
    webm: 'video/webm',
  };
  return map[ext] || 'application/octet-stream';
}
