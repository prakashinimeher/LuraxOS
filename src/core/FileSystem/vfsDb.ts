import type {
  BookmarkItem,
  DownloadRecord,
  NoteItem,
  VfsNode,
} from '../../types/os';
import { collectDescendantIds, inferMimeType, resolveUniqueName } from './vfsLogic';

const DB_NAME = 'lurax_vfs_v1';
const DB_VERSION = 1;

export interface CalendarEventItem {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  time: string;
  notes?: string;
  createdAt: number;
}

export const ROOT_FOLDER_IDS = {
  HOME: 'home',
  DESKTOP: 'desktop',
  DOCUMENTS: 'documents',
  DOWNLOADS: 'downloads',
  PICTURES: 'pictures',
  MUSIC: 'music',
  VIDEOS: 'videos',
} as const;

let dbPromise: Promise<IDBDatabase> | null = null;

function openVfsDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('nodes')) {
        const store = db.createObjectStore('nodes', { keyPath: 'id' });
        store.createIndex('parentId', 'parentId', { unique: false });
      }
      if (!db.objectStoreNames.contains('notes')) {
        db.createObjectStore('notes', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('bookmarks')) {
        db.createObjectStore('bookmarks', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('downloads')) {
        db.createObjectStore('downloads', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('calendarEvents')) {
        db.createObjectStore('calendarEvents', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

function idbRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txComplete(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function ensureSeededVfs(): Promise<void> {
  const db = await openVfsDb();
  const tx = db.transaction(['meta', 'nodes', 'notes', 'bookmarks'], 'readonly');
  const seeded = await idbRequest<{ key: string; value: boolean } | undefined>(
    tx.objectStore('meta').get('seeded_v1')
  );
  if (seeded?.value) return;

  const now = Date.now();
  const seedNodes: VfsNode[] = [
    {
      id: ROOT_FOLDER_IDS.HOME,
      name: 'Home',
      parentId: null,
      kind: 'folder',
      mimeType: 'inode/directory',
      size: 0,
      systemLocked: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: ROOT_FOLDER_IDS.DESKTOP,
      name: 'Desktop',
      parentId: ROOT_FOLDER_IDS.HOME,
      kind: 'folder',
      mimeType: 'inode/directory',
      size: 0,
      systemLocked: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: ROOT_FOLDER_IDS.DOCUMENTS,
      name: 'Documents',
      parentId: ROOT_FOLDER_IDS.HOME,
      kind: 'folder',
      mimeType: 'inode/directory',
      size: 0,
      systemLocked: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: ROOT_FOLDER_IDS.DOWNLOADS,
      name: 'Downloads',
      parentId: ROOT_FOLDER_IDS.HOME,
      kind: 'folder',
      mimeType: 'inode/directory',
      size: 0,
      systemLocked: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: ROOT_FOLDER_IDS.PICTURES,
      name: 'Pictures',
      parentId: ROOT_FOLDER_IDS.HOME,
      kind: 'folder',
      mimeType: 'inode/directory',
      size: 0,
      systemLocked: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: ROOT_FOLDER_IDS.MUSIC,
      name: 'Music',
      parentId: ROOT_FOLDER_IDS.HOME,
      kind: 'folder',
      mimeType: 'inode/directory',
      size: 0,
      systemLocked: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: ROOT_FOLDER_IDS.VIDEOS,
      name: 'Videos',
      parentId: ROOT_FOLDER_IDS.HOME,
      kind: 'folder',
      mimeType: 'inode/directory',
      size: 0,
      systemLocked: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'seed_readme',
      name: 'Welcome_to_LuraxOS.md',
      parentId: ROOT_FOLDER_IDS.DOCUMENTS,
      kind: 'file',
      mimeType: 'text/markdown',
      size: 620,
      content: `# Welcome to LuraxOS 0.1.0\n\n**Your World. Your Workspace. Your OS.**\n\nCreated by **Yashowant Meher**, LuraxOS is a modular browser-based desktop operating environment.\n\n## Quick Tips\n- Drag and resize any window, double-click title bars to maximize.\n- Use **Lurax Files** to import files from your device, organize folders, and preview images or documents.\n- Open **Lurax Code** to edit HTML/CSS/JS with live sandboxed preview.\n- Sign in with Google inside **System Settings -> Account** to sync preferences, notes, and bookmarks across devices.\n- Press **Alt+Tab** to switch windows or **Escape** to dismiss overlays.\n`,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'seed_code_folder',
      name: 'Lurax-Starter-Web',
      parentId: ROOT_FOLDER_IDS.DOCUMENTS,
      kind: 'folder',
      mimeType: 'inode/directory',
      size: 0,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'seed_index_html',
      name: 'index.html',
      parentId: 'seed_code_folder',
      kind: 'file',
      mimeType: 'text/html',
      size: 480,
      content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>LuraxOS Sandbox App</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: #0b1120;
      color: #e2e8f0;
      font-family: system-ui, sans-serif;
    }
    .card {
      padding: 2rem 2.5rem;
      border-radius: 16px;
      background: rgba(30, 41, 59, 0.72);
      border: 1px solid rgba(148, 163, 184, 0.2);
      text-align: center;
    }
    button {
      margin-top: 1rem;
      padding: 0.6rem 1.2rem;
      border-radius: 8px;
      border: none;
      background: #3b82f6;
      color: white;
      font-weight: 600;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="card">
    <h1>Hello from Lurax Code</h1>
    <p id="status">Edit index.html and click Run Preview.</p>
    <button onclick="document.getElementById('status').textContent = 'Interactive sandbox verified at ' + new Date().toLocaleTimeString()">
      Test Interaction
    </button>
  </div>
</body>
</html>`,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'seed_app_js',
      name: 'main.js',
      parentId: 'seed_code_folder',
      kind: 'file',
      mimeType: 'application/javascript',
      size: 195,
      content: `// LuraxOS Sample Script\nconst osInfo = {\n  name: 'LuraxOS',\n  version: '0.1.0',\n  creator: 'Yashowant Meher'\n};\n\nconsole.log('Initialized:', osInfo.name, osInfo.version);\n`,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'seed_config_json',
      name: 'workspace.json',
      parentId: 'seed_code_folder',
      kind: 'file',
      mimeType: 'application/json',
      size: 140,
      content: JSON.stringify(
        {
          name: 'lurax-starter-web',
          version: '0.1.0',
          sandbox: true,
          author: 'Yashowant Meher',
        },
        null,
        2
      ),
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'seed_pic_aurora',
      name: 'Aurora_Night.jpg',
      parentId: ROOT_FOLDER_IDS.PICTURES,
      kind: 'file',
      mimeType: 'image/jpeg',
      size: 245760,
      dataUrl: '/src/assets/images/wallpaper_aurora_night_1797236542124.jpg',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'seed_pic_horizon',
      name: 'Horizon_Light.jpg',
      parentId: ROOT_FOLDER_IDS.PICTURES,
      kind: 'file',
      mimeType: 'image/jpeg',
      size: 198400,
      dataUrl: '/src/assets/images/wallpaper_horizon_light_1797236542187.jpg',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'seed_pic_obsidian',
      name: 'Obsidian_Prism.jpg',
      parentId: ROOT_FOLDER_IDS.PICTURES,
      kind: 'file',
      mimeType: 'image/jpeg',
      size: 214000,
      dataUrl: '/src/assets/images/wallpaper_obsidian_prism_1797236542649.jpg',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'seed_pic_alpine',
      name: 'Alpine_Dusk.jpg',
      parentId: ROOT_FOLDER_IDS.PICTURES,
      kind: 'file',
      mimeType: 'image/jpeg',
      size: 229500,
      dataUrl: '/src/assets/images/wallpaper_alpine_dusk_1797236543505.jpg',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const seedNotes: NoteItem[] = [
    {
      id: 'note_welcome',
      title: 'LuraxOS Workspace Notes',
      content:
        'Welcome to Lurax Notes.\n\n- Notes autosave directly to IndexedDB.\n- Sign in via System Settings -> Account to sync notes with Cloud Firestore.\n- Use the formatting toolbar above to structure checklists and code snippets.',
      folder: 'General',
      pinned: true,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const seedBookmarks: BookmarkItem[] = [
    {
      id: 'bm_mdn',
      title: 'MDN Web Docs',
      url: 'https://developer.mozilla.org',
      createdAt: now,
    },
    {
      id: 'bm_wiki',
      title: 'Wikipedia',
      url: 'https://en.wikipedia.org',
      createdAt: now,
    },
    {
      id: 'bm_github',
      title: 'GitHub',
      url: 'https://github.com',
      createdAt: now,
    },
  ];

  const writeTx = db.transaction(['meta', 'nodes', 'notes', 'bookmarks'], 'readwrite');
  const nodesStore = writeTx.objectStore('nodes');
  for (const node of seedNodes) {
    nodesStore.put(node);
  }
  const notesStore = writeTx.objectStore('notes');
  for (const note of seedNotes) {
    notesStore.put(note);
  }
  const bmStore = writeTx.objectStore('bookmarks');
  for (const bm of seedBookmarks) {
    bmStore.put(bm);
  }
  writeTx.objectStore('meta').put({ key: 'seeded_v1', value: true });
  await txComplete(writeTx);
}

export async function getAllNodes(): Promise<VfsNode[]> {
  await ensureSeededVfs();
  const db = await openVfsDb();
  const tx = db.transaction('nodes', 'readonly');
  return idbRequest<VfsNode[]>(tx.objectStore('nodes').getAll());
}

export async function getNodeById(id: string): Promise<VfsNode | undefined> {
  await ensureSeededVfs();
  const db = await openVfsDb();
  const tx = db.transaction('nodes', 'readonly');
  return idbRequest<VfsNode | undefined>(tx.objectStore('nodes').get(id));
}

export async function putNode(node: VfsNode): Promise<void> {
  const db = await openVfsDb();
  const tx = db.transaction('nodes', 'readwrite');
  tx.objectStore('nodes').put(node);
  await txComplete(tx);
}

export async function createFolder(parentId: string, name: string): Promise<VfsNode> {
  const all = await getAllNodes();
  const siblings = all.filter((n) => n.parentId === parentId);
  const safeName = resolveUniqueName(name.trim() || 'New Folder', siblings);
  const now = Date.now();
  const folder: VfsNode = {
    id: `fld_${now}_${Math.random().toString(36).slice(2, 7)}`,
    name: safeName,
    parentId,
    kind: 'folder',
    mimeType: 'inode/directory',
    size: 0,
    createdAt: now,
    updatedAt: now,
  };
  await putNode(folder);
  return folder;
}

export async function createTextFile(
  parentId: string,
  name: string,
  content = ''
): Promise<VfsNode> {
  const all = await getAllNodes();
  const siblings = all.filter((n) => n.parentId === parentId);
  const safeName = resolveUniqueName(name.trim() || 'untitled.txt', siblings);
  const now = Date.now();
  const node: VfsNode = {
    id: `fil_${now}_${Math.random().toString(36).slice(2, 7)}`,
    name: safeName,
    parentId,
    kind: 'file',
    mimeType: inferMimeType(safeName),
    size: new Blob([content]).size,
    content,
    createdAt: now,
    updatedAt: now,
  };
  await putNode(node);
  return node;
}

export async function importExternalFiles(parentId: string, files: FileList | File[]): Promise<VfsNode[]> {
  const all = await getAllNodes();
  const siblings = all.filter((n) => n.parentId === parentId);
  const created: VfsNode[] = [];
  const fileArray = Array.from(files);

  for (const file of fileArray) {
    const safeName = resolveUniqueName(file.name, [...siblings, ...created]);
    const now = Date.now();
    const mimeType = file.type || inferMimeType(safeName);
    const isText =
      mimeType.startsWith('text/') ||
      mimeType === 'application/json' ||
      mimeType === 'application/javascript' ||
      mimeType === 'application/typescript' ||
      /\.(md|txt|html|css|js|ts|tsx|json|svg)$/i.test(safeName);

    let content: string | undefined;
    let blobData: ArrayBuffer | undefined;
    if (isText) {
      content = await file.text();
    } else {
      blobData = await file.arrayBuffer();
    }

    const node: VfsNode = {
      id: `imp_${now}_${Math.random().toString(36).slice(2, 7)}`,
      name: safeName,
      parentId,
      kind: 'file',
      mimeType,
      size: file.size,
      content,
      blobData,
      createdAt: now,
      updatedAt: now,
    };
    await putNode(node);
    created.push(node);
  }

  return created;
}

export async function renameNode(id: string, newName: string): Promise<VfsNode | null> {
  const all = await getAllNodes();
  const target = all.find((n) => n.id === id);
  if (!target || target.systemLocked) return null;
  const siblings = all.filter((n) => n.parentId === target.parentId);
  const unique = resolveUniqueName(newName.trim() || target.name, siblings, id);
  const updated: VfsNode = {
    ...target,
    name: unique,
    mimeType: target.kind === 'file' ? inferMimeType(unique) : target.mimeType,
    updatedAt: Date.now(),
  };
  await putNode(updated);
  return updated;
}

export async function deleteNodesRecursive(ids: string[]): Promise<void> {
  const all = await getAllNodes();
  const toDelete = new Set<string>();
  for (const id of ids) {
    const node = all.find((n) => n.id === id);
    if (!node || node.systemLocked) continue;
    for (const desc of collectDescendantIds(all, id)) {
      const descNode = all.find((n) => n.id === desc);
      if (descNode && !descNode.systemLocked) {
        toDelete.add(desc);
      }
    }
  }
  if (toDelete.size === 0) return;
  const db = await openVfsDb();
  const tx = db.transaction('nodes', 'readwrite');
  const store = tx.objectStore('nodes');
  for (const id of toDelete) {
    store.delete(id);
  }
  await txComplete(tx);
}

export async function moveNodes(ids: string[], targetParentId: string): Promise<void> {
  const all = await getAllNodes();
  const targetSiblings = all.filter((n) => n.parentId === targetParentId);
  for (const id of ids) {
    const node = all.find((n) => n.id === id);
    if (!node || node.systemLocked) continue;
    const descendants = collectDescendantIds(all, id);
    if (descendants.includes(targetParentId)) continue; // Prevent cyclic folder move
    const safeName = resolveUniqueName(node.name, targetSiblings, id);
    const updated: VfsNode = {
      ...node,
      parentId: targetParentId,
      name: safeName,
      updatedAt: Date.now(),
    };
    await putNode(updated);
    targetSiblings.push(updated);
  }
}

export async function copyNodes(ids: string[], targetParentId: string): Promise<void> {
  const all = await getAllNodes();
  const targetSiblings = all.filter((n) => n.parentId === targetParentId);

  const cloneTree = async (sourceId: string, newParentId: string, siblings: VfsNode[]) => {
    const src = all.find((n) => n.id === sourceId);
    if (!src) return;
    const now = Date.now();
    const newId = `${src.kind === 'folder' ? 'fld' : 'fil'}_${now}_${Math.random().toString(36).slice(2, 7)}`;
    const safeName = resolveUniqueName(src.name, siblings);
    const cloned: VfsNode = {
      ...src,
      id: newId,
      parentId: newParentId,
      name: safeName,
      systemLocked: false,
      createdAt: now,
      updatedAt: now,
    };
    await putNode(cloned);
    siblings.push(cloned);
    if (src.kind === 'folder') {
      const children = all.filter((n) => n.parentId === src.id);
      const nextSiblings: VfsNode[] = [];
      for (const child of children) {
        await cloneTree(child.id, newId, nextSiblings);
      }
    }
  };

  for (const id of ids) {
    await cloneTree(id, targetParentId, targetSiblings);
  }
}

export async function saveNodeContent(id: string, content: string): Promise<VfsNode | null> {
  const existing = await getNodeById(id);
  if (!existing || existing.kind !== 'file') return null;
  const updated: VfsNode = {
    ...existing,
    content,
    size: new Blob([content]).size,
    updatedAt: Date.now(),
  };
  await putNode(updated);
  return updated;
}

export function getNodeDownloadBlob(node: VfsNode): Blob | null {
  if (node.content !== undefined) {
    return new Blob([node.content], { type: node.mimeType || 'text/plain' });
  }
  if (node.blobData) {
    return new Blob([node.blobData], { type: node.mimeType || 'application/octet-stream' });
  }
  return null;
}

// Notes CRUD
export async function getAllNotes(): Promise<NoteItem[]> {
  await ensureSeededVfs();
  const db = await openVfsDb();
  const tx = db.transaction('notes', 'readonly');
  const notes = await idbRequest<NoteItem[]>(tx.objectStore('notes').getAll());
  return notes.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
}

export async function putNote(note: NoteItem): Promise<void> {
  const db = await openVfsDb();
  const tx = db.transaction('notes', 'readwrite');
  tx.objectStore('notes').put(note);
  await txComplete(tx);
}

export async function deleteNote(id: string): Promise<void> {
  const db = await openVfsDb();
  const tx = db.transaction('notes', 'readwrite');
  tx.objectStore('notes').delete(id);
  await txComplete(tx);
}

// Bookmarks CRUD
export async function getAllBookmarks(): Promise<BookmarkItem[]> {
  await ensureSeededVfs();
  const db = await openVfsDb();
  const tx = db.transaction('bookmarks', 'readonly');
  const items = await idbRequest<BookmarkItem[]>(tx.objectStore('bookmarks').getAll());
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

export async function putBookmark(bookmark: BookmarkItem): Promise<void> {
  const db = await openVfsDb();
  const tx = db.transaction('bookmarks', 'readwrite');
  tx.objectStore('bookmarks').put(bookmark);
  await txComplete(tx);
}

export async function deleteBookmark(id: string): Promise<void> {
  const db = await openVfsDb();
  const tx = db.transaction('bookmarks', 'readwrite');
  tx.objectStore('bookmarks').delete(id);
  await txComplete(tx);
}

// Downloads Manager CRUD
export async function getAllDownloads(): Promise<DownloadRecord[]> {
  const db = await openVfsDb();
  const tx = db.transaction('downloads', 'readonly');
  const items = await idbRequest<DownloadRecord[]>(tx.objectStore('downloads').getAll());
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

export async function putDownload(record: DownloadRecord): Promise<void> {
  const db = await openVfsDb();
  const tx = db.transaction('downloads', 'readwrite');
  tx.objectStore('downloads').put(record);
  await txComplete(tx);
}

export async function clearDownloads(): Promise<void> {
  const db = await openVfsDb();
  const tx = db.transaction('downloads', 'readwrite');
  tx.objectStore('downloads').clear();
  await txComplete(tx);
}

// Calendar Events CRUD
export async function getAllCalendarEvents(): Promise<CalendarEventItem[]> {
  const db = await openVfsDb();
  const tx = db.transaction('calendarEvents', 'readonly');
  return idbRequest<CalendarEventItem[]>(tx.objectStore('calendarEvents').getAll());
}

export async function putCalendarEvent(ev: CalendarEventItem): Promise<void> {
  const db = await openVfsDb();
  const tx = db.transaction('calendarEvents', 'readwrite');
  tx.objectStore('calendarEvents').put(ev);
  await txComplete(tx);
}

export async function deleteCalendarEvent(id: string): Promise<void> {
  const db = await openVfsDb();
  const tx = db.transaction('calendarEvents', 'readwrite');
  tx.objectStore('calendarEvents').delete(id);
  await txComplete(tx);
}

export async function saveBinaryFile(
  parentId: string,
  name: string,
  blob: Blob
): Promise<VfsNode> {
  const all = await getAllNodes();
  const siblings = all.filter((n) => n.parentId === parentId);
  const safeName = resolveUniqueName(name.trim() || 'file.bin', siblings);
  const now = Date.now();
  const buf = await blob.arrayBuffer();
  const node: VfsNode = {
    id: `bin_${now}_${Math.random().toString(36).slice(2, 7)}`,
    name: safeName,
    parentId,
    kind: 'file',
    mimeType: blob.type || inferMimeType(safeName),
    size: blob.size,
    blobData: buf,
    createdAt: now,
    updatedAt: now,
  };
  await putNode(node);
  return node;
}

export async function importImageFromUrl(
  parentId: string,
  imageUrl: string,
  suggestedName = 'browser-image.png'
): Promise<VfsNode> {
  let fetchUrl = imageUrl;
  if (/^https?:\/\//i.test(imageUrl)) {
    fetchUrl = `/api/browser/image?url=${encodeURIComponent(imageUrl)}`;
  }
  const res = await fetch(fetchUrl);
  if (!res.ok) {
    throw new Error('Could not download remote image.');
  }
  const blob = await res.blob();
  const extFromType = blob.type.split('/')[1]?.split(';')[0]?.replace('jpeg', 'jpg') || 'png';
  const cleanBase = suggestedName.replace(/[^a-z0-9._-]/gi, '_').replace(/\.[a-z0-9]+$/i, '') || 'image';
  const finalName = `${cleanBase}.${extFromType}`;
  return saveBinaryFile(parentId, finalName, blob);
}

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export async function exportLocalBackupBundle(): Promise<string> {
  const [nodes, notes, bookmarks, downloads, calendarEvents] = await Promise.all([
    getAllNodes(),
    getAllNotes(),
    getAllBookmarks(),
    getAllDownloads(),
    getAllCalendarEvents(),
  ]);

  const serializedNodes = nodes.map((n) => ({
    ...n,
    blobData: undefined,
    blobBase64: n.blobData ? arrayBufferToBase64(n.blobData) : undefined,
  }));

  return JSON.stringify(
    {
      format: 'luraxos-local-backup-v1',
      exportedAt: Date.now(),
      nodes: serializedNodes,
      notes,
      bookmarks,
      downloads,
      calendarEvents,
    },
    null,
    2
  );
}

export async function restoreLocalBackupBundle(rawJson: string): Promise<{
  nodesCount: number;
  notesCount: number;
}> {
  const parsed = JSON.parse(rawJson) as {
    format?: string;
    nodes?: (VfsNode & { blobBase64?: string })[];
    notes?: NoteItem[];
    bookmarks?: BookmarkItem[];
    downloads?: DownloadRecord[];
    calendarEvents?: CalendarEventItem[];
  };
  if (parsed.format !== 'luraxos-local-backup-v1' || !Array.isArray(parsed.nodes)) {
    throw new Error('Invalid LuraxOS backup file.');
  }

  const db = await openVfsDb();
  const tx = db.transaction(
    ['nodes', 'notes', 'bookmarks', 'downloads', 'calendarEvents', 'meta'],
    'readwrite'
  );
  const nodesStore = tx.objectStore('nodes');
  for (const item of parsed.nodes) {
    const { blobBase64, ...rest } = item;
    const restored: VfsNode = {
      ...rest,
      blobData: blobBase64 ? base64ToArrayBuffer(blobBase64) : undefined,
    };
    nodesStore.put(restored);
  }
  if (Array.isArray(parsed.notes)) {
    const s = tx.objectStore('notes');
    for (const n of parsed.notes) s.put(n);
  }
  if (Array.isArray(parsed.bookmarks)) {
    const s = tx.objectStore('bookmarks');
    for (const b of parsed.bookmarks) s.put(b);
  }
  if (Array.isArray(parsed.downloads)) {
    const s = tx.objectStore('downloads');
    for (const d of parsed.downloads) s.put(d);
  }
  if (Array.isArray(parsed.calendarEvents)) {
    const s = tx.objectStore('calendarEvents');
    for (const ev of parsed.calendarEvents) s.put(ev);
  }
  tx.objectStore('meta').put({ key: 'seeded_v1', value: true });
  await txComplete(tx);

  return {
    nodesCount: parsed.nodes.length,
    notesCount: parsed.notes?.length ?? 0,
  };
}

