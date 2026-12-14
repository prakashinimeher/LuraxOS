import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
} from '../firebase/firebaseClient';
import type { BookmarkItem, NoteItem, OSSettings, VfsNode } from '../../types/os';
import {
  getAllBookmarks,
  getAllNodes,
  getAllNotes,
  putBookmark,
  putNode,
  putNote,
} from '../../core/FileSystem/vfsDb';

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `doc_${Date.now()}`;
}

export async function syncPreferencesToCloud(settings: OSSettings): Promise<void> {
  if (!isFirebaseConfigured || !db || !auth?.currentUser) return;
  const user = auth.currentUser;
  if (!user.emailVerified) return;

  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);

  const safeDisplayName = (user.displayName || user.email?.split('@')[0] || 'Lurax User').slice(0, 100);
  const safeAccent = /^#[0-9a-fA-F]{6}$/.test(settings.accentColor) ? settings.accentColor : '#3b82f6';

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: safeDisplayName,
        email: (user.email || '').slice(0, 200),
        photoURL: (user.photoURL || '').slice(0, 500),
        theme: settings.theme,
        accentColor: safeAccent,
        wallpaper: settings.wallpaper.slice(0, 500),
        taskbarAlign: settings.taskbarAlign,
        taskbarAutoHide: settings.taskbarAutoHide,
        soundEnabled: settings.soundEnabled,
        soundVolume: Math.max(0, Math.min(100, Math.round(settings.soundVolume))),
        notificationsEnabled: settings.notificationsEnabled,
        language: settings.language.slice(0, 20),
        installedApps: settings.installedApps.slice(0, 30),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: safeDisplayName,
        email: (user.email || '').slice(0, 200),
        photoURL: (user.photoURL || '').slice(0, 500),
        theme: settings.theme,
        accentColor: safeAccent,
        wallpaper: settings.wallpaper.slice(0, 500),
        taskbarAlign: settings.taskbarAlign,
        taskbarAutoHide: settings.taskbarAutoHide,
        soundEnabled: settings.soundEnabled,
        soundVolume: Math.max(0, Math.min(100, Math.round(settings.soundVolume))),
        notificationsEnabled: settings.notificationsEnabled,
        language: settings.language.slice(0, 20),
        installedApps: settings.installedApps.slice(0, 30),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function fetchCloudPreferences(): Promise<Partial<OSSettings> | null> {
  if (!isFirebaseConfigured || !db || !auth?.currentUser) return null;
  const uid = auth.currentUser.uid;
  const userPath = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      theme: data.theme === 'light' ? 'light' : 'dark',
      accentColor: typeof data.accentColor === 'string' ? data.accentColor : undefined,
      wallpaper: typeof data.wallpaper === 'string' ? data.wallpaper : undefined,
      taskbarAlign: data.taskbarAlign === 'left' ? 'left' : 'center',
      taskbarAutoHide: typeof data.taskbarAutoHide === 'boolean' ? data.taskbarAutoHide : undefined,
      soundEnabled: typeof data.soundEnabled === 'boolean' ? data.soundEnabled : undefined,
      soundVolume: typeof data.soundVolume === 'number' ? data.soundVolume : undefined,
      notificationsEnabled:
        typeof data.notificationsEnabled === 'boolean' ? data.notificationsEnabled : undefined,
      language: typeof data.language === 'string' ? data.language : undefined,
      installedApps: Array.isArray(data.installedApps) ? data.installedApps : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }
}

export async function syncNoteToCloud(note: NoteItem): Promise<void> {
  if (!isFirebaseConfigured || !db || !auth?.currentUser) return;
  const user = auth.currentUser;
  if (!user.emailVerified) return;

  const safeId = sanitizeId(note.id);
  const notePath = `users/${user.uid}/notes/${safeId}`;
  const ref = doc(db, 'users', user.uid, 'notes', safeId);

  try {
    const existing = await getDoc(ref);
    const payload = {
      id: safeId,
      ownerId: user.uid,
      title: (note.title.trim() || 'Untitled Note').slice(0, 200),
      content: note.content.slice(0, 50000),
      folder: (note.folder || 'General').slice(0, 64),
      pinned: Boolean(note.pinned),
      updatedAt: serverTimestamp(),
    };
    if (!existing.exists()) {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    } else {
      await updateDoc(ref, {
        title: payload.title,
        content: payload.content,
        folder: payload.folder,
        pinned: payload.pinned,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, notePath);
  }
}

export async function deleteNoteFromCloud(noteId: string): Promise<void> {
  if (!isFirebaseConfigured || !db || !auth?.currentUser) return;
  const user = auth.currentUser;
  if (!user.emailVerified) return;
  const safeId = sanitizeId(noteId);
  const path = `users/${user.uid}/notes/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'notes', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncBookmarkToCloud(bookmark: BookmarkItem): Promise<void> {
  if (!isFirebaseConfigured || !db || !auth?.currentUser) return;
  const user = auth.currentUser;
  if (!user.emailVerified) return;
  const safeId = sanitizeId(bookmark.id);
  const path = `users/${user.uid}/bookmarks/${safeId}`;
  try {
    await setDoc(doc(db, 'users', user.uid, 'bookmarks', safeId), {
      id: safeId,
      ownerId: user.uid,
      title: (bookmark.title.trim() || 'Bookmark').slice(0, 120),
      url: bookmark.url.slice(0, 1000),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteBookmarkFromCloud(bookmarkId: string): Promise<void> {
  if (!isFirebaseConfigured || !db || !auth?.currentUser) return;
  const user = auth.currentUser;
  if (!user.emailVerified) return;
  const safeId = sanitizeId(bookmarkId);
  const path = `users/${user.uid}/bookmarks/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'bookmarks', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncTextFileToCloud(node: VfsNode): Promise<void> {
  if (!isFirebaseConfigured || !db || !auth?.currentUser) return;
  const user = auth.currentUser;
  if (!user.emailVerified || node.systemLocked) return;
  // Only sync metadata and small text documents <= 90KB
  if (node.kind === 'file' && node.content && node.content.length > 90000) return;

  const safeId = sanitizeId(node.id);
  const path = `users/${user.uid}/filesMeta/${safeId}`;
  const ref = doc(db, 'users', user.uid, 'filesMeta', safeId);

  try {
    const snap = await getDoc(ref);
    const base = {
      id: safeId,
      ownerId: user.uid,
      name: node.name.slice(0, 255),
      parentId: (node.parentId || 'home').slice(0, 128),
      kind: node.kind,
      mimeType: (node.mimeType || 'application/octet-stream').slice(0, 120),
      size: Math.min(1048576, Math.max(0, node.size)),
      ...(node.content !== undefined ? { textContent: node.content.slice(0, 100000) } : {}),
      updatedAt: serverTimestamp(),
    };
    if (!snap.exists()) {
      await setDoc(ref, { ...base, createdAt: serverTimestamp() });
    } else {
      await updateDoc(ref, {
        name: base.name,
        parentId: base.parentId,
        mimeType: base.mimeType,
        size: base.size,
        ...(base.textContent !== undefined ? { textContent: base.textContent } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Performs a bi-directional conflict-safe merge between IndexedDB and Cloud Firestore.
 */
export async function runFullCloudSync(currentSettings: OSSettings): Promise<Partial<OSSettings> | null> {
  if (!isFirebaseConfigured || !db || !auth?.currentUser) return null;
  const user = auth.currentUser;
  const uid = user.uid;

  // 1. Preferences: pull if exists, otherwise push current
  const cloudPrefs = await fetchCloudPreferences();
  if (!cloudPrefs) {
    await syncPreferencesToCloud(currentSettings);
  }

  // 2. Notes bidirectional merge by updatedAt
  const notesColPath = `users/${uid}/notes`;
  let cloudNotes: NoteItem[] = [];
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'notes'));
    cloudNotes = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id,
        title: data.title,
        content: data.content,
        folder: data.folder || 'General',
        pinned: Boolean(data.pinned),
        createdAt: toMillis(data.createdAt),
        updatedAt: toMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, notesColPath);
  }

  const localNotes = await getAllNotes();
  const localNotesMap = new Map(localNotes.map((n) => [n.id, n]));
  const cloudNotesMap = new Map(cloudNotes.map((n) => [n.id, n]));

  for (const cn of cloudNotes) {
    const ln = localNotesMap.get(cn.id);
    if (!ln || cn.updatedAt > ln.updatedAt + 1000) {
      await putNote(cn);
    }
  }
  for (const ln of localNotes) {
    const cn = cloudNotesMap.get(ln.id);
    if (!cn || ln.updatedAt > cn.updatedAt + 1000) {
      await syncNoteToCloud(ln);
    }
  }

  // 3. Bookmarks merge
  const bmColPath = `users/${uid}/bookmarks`;
  let cloudBms: BookmarkItem[] = [];
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'bookmarks'));
    cloudBms = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id,
        title: data.title,
        url: data.url,
        createdAt: toMillis(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, bmColPath);
  }

  const localBms = await getAllBookmarks();
  const localBmIds = new Set(localBms.map((b) => b.id));
  const cloudBmIds = new Set(cloudBms.map((b) => b.id));
  for (const cb of cloudBms) {
    if (!localBmIds.has(cb.id)) await putBookmark(cb);
  }
  for (const lb of localBms) {
    if (!cloudBmIds.has(lb.id)) await syncBookmarkToCloud(lb);
  }

  // 4. Lightweight text files & custom folders merge (bounded to 100)
  const filesPath = `users/${uid}/filesMeta`;
  let cloudFiles: VfsNode[] = [];
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'filesMeta'));
    cloudFiles = snap.docs.slice(0, 100).map((d) => {
      const data = d.data();
      return {
        id: data.id,
        name: data.name,
        parentId: data.parentId,
        kind: data.kind === 'folder' ? 'folder' : 'file',
        mimeType: data.mimeType || 'text/plain',
        size: typeof data.size === 'number' ? data.size : 0,
        content: typeof data.textContent === 'string' ? data.textContent : undefined,
        createdAt: toMillis(data.createdAt),
        updatedAt: toMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, filesPath);
  }

  const localNodes = await getAllNodes();
  const localNodeMap = new Map(localNodes.map((n) => [n.id, n]));
  const cloudNodeMap = new Map(cloudFiles.map((n) => [n.id, n]));

  for (const cf of cloudFiles) {
    const lf = localNodeMap.get(cf.id);
    if (!lf || cf.updatedAt > lf.updatedAt + 1000) {
      await putNode(cf);
    }
  }
  for (const lf of localNodes) {
    if (lf.systemLocked || lf.id.startsWith('seed_')) continue;
    if (lf.kind === 'file' && lf.content === undefined) continue;
    const cf = cloudNodeMap.get(lf.id);
    if (!cf || lf.updatedAt > cf.updatedAt + 1000) {
      await syncTextFileToCloud(lf);
    }
  }

  // Unused import guard for limit
  void limit;

  return cloudPrefs;
}
