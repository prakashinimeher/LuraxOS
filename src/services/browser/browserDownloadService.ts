import {
  createTextFile,
  putDownload,
  ROOT_FOLDER_IDS,
  saveBinaryFile,
} from '../../core/FileSystem/vfsDb';
import { osEventBus } from '../../core/EventSystem/eventBus';
import type { AppId, VfsNode } from '../../types/os';

const TEXT_EXT_RE = /\.(txt|md|html?|css|js|jsx|ts|tsx|json|csv|xml|svg|py|java|sh|bash|bat|cmd|hta|desktop|ini|yml|yaml|log)$/i;

export function inferAppForVfsFile(fileName: string, mimeType = ''): AppId {
  const lower = fileName.toLowerCase();
  if (/\.(py|java|sh|bash|bat|cmd|hta|desktop|exe|elf|bin|jar)$/.test(lower)) {
    return 'runner';
  }
  if (/\.(html?|js|ts|tsx|jsx|css|json|md|txt|csv|xml|svg)$/.test(lower)) {
    return 'code';
  }
  if (mimeType.startsWith('image/') || /\.(png|jpe?g|gif|webp|avif|bmp|ico)$/.test(lower)) {
    return 'image-viewer';
  }
  if (mimeType === 'application/pdf' || lower.endsWith('.pdf')) {
    return 'pdf-viewer';
  }
  if (mimeType.startsWith('audio/') || mimeType.startsWith('video/') || /\.(mp3|wav|ogg|mp4|webm)$/.test(lower)) {
    return 'media';
  }
  return 'files';
}

export async function downloadUrlToVfs(
  url: string,
  targetFolderId: string = ROOT_FOLDER_IDS.DOWNLOADS,
  sourceLabel = 'Lurax Browser'
): Promise<{ node: VfsNode; recommendedApp: AppId }> {
  const res = await fetch(`/api/browser/download?url=${encodeURIComponent(url)}`);
  if (!res.ok) {
    let msg = `Download failed (${res.status})`;
    try {
      const errData = (await res.json()) as { error?: string };
      if (errData.error) msg = errData.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }

  const headerName = res.headers.get('X-Lurax-Filename');
  const fallbackName = new URL(url).pathname.split('/').filter(Boolean).pop() || 'download.html';
  const fileName = (headerName || fallbackName).replace(/[^a-zA-Z0-9._-]/g, '_') || 'download.bin';
  const ct = (res.headers.get('content-type') || 'application/octet-stream').split(';')[0].trim();

  const isText =
    ct.startsWith('text/') ||
    ct === 'application/json' ||
    ct === 'application/javascript' ||
    ct === 'application/xml' ||
    ct === 'image/svg+xml' ||
    TEXT_EXT_RE.test(fileName);

  let node: VfsNode;
  if (isText) {
    const text = await res.text();
    node = await createTextFile(targetFolderId, fileName, text);
  } else {
    const blob = await res.blob();
    node = await saveBinaryFile(targetFolderId, fileName, blob);
  }

  await putDownload({
    id: `dl_web_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    fileName: node.name,
    mimeType: node.mimeType,
    size: node.size,
    source: sourceLabel,
    vfsId: node.id,
    createdAt: Date.now(),
  });

  osEventBus.emit('vfs:changed', { reason: 'browser-download' });
  return {
    node,
    recommendedApp: inferAppForVfsFile(node.name, node.mimeType),
  };
}
