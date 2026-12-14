import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Clipboard,
  Copy,
  Download,
  FileCode2,
  FileImage,
  FilePlus,
  FileText,
  Film,
  Folder,
  FolderOpen,
  FolderPlus,
  Grid,
  Home,
  List,
  Music,
  Pencil,
  Scissors,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AppComponentProps } from '../../core/ApplicationManager/appRegistry';
import type { VfsNode } from '../../types/os';
import {
  copyNodes,
  createFolder,
  createTextFile,
  deleteNodesRecursive,
  getAllNodes,
  getNodeDownloadBlob,
  importExternalFiles,
  importImageFromUrl,
  moveNodes,
  putDownload,
  renameNode,
  ROOT_FOLDER_IDS,
} from '../../core/FileSystem/vfsDb';
import { buildBreadcrumbs, formatBytes, sortVfsNodes } from '../../core/FileSystem/vfsLogic';
import { normalizeMarqueeRect, rectsIntersect } from '../../core/WindowManager/selectionLogic';
import { useOSStore } from '../../stores/useOSStore';
import { osEventBus } from '../../core/EventSystem/eventBus';
import { syncTextFileToCloud } from '../../services/synchronization/syncService';

export default function FilesApp({ windowId, payload }: AppComponentProps) {
  const openApp = useOSStore((s) => s.openApp);
  const pushNotification = useOSStore((s) => s.pushNotification);
  const user = useOSStore((s) => s.user);
  const localOnlyMode = useOSStore((s) => s.settings.localOnlyMode);
  const isOnline = useOSStore((s) => s.isOnline);

  const [nodes, setNodes] = useState<VfsNode[]>([]);
  const [currentFolderId, setCurrentFolderId] = useState<string>(
    payload?.folderId ?? ROOT_FOLDER_IDS.HOME
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [sortBy, setSortBy] = useState<'name' | 'size' | 'updatedAt'>('name');
  const [searchQuery, setSearchQuery] = useState('');
  const [clipboard, setClipboard] = useState<{ mode: 'copy' | 'cut'; ids: string[] } | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [creatingType, setCreatingType] = useState<'folder' | 'file' | null>(null);
  const [createDraft, setCreateDraft] = useState('');
  const [storageEstimate, setStorageEstimate] = useState<{ usage: number; quota: number } | null>(
    null
  );
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [marquee, setMarquee] = useState<{
    startX: number;
    startY: number;
    endX: number;
    endY: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Record<string, HTMLElement | null>>({});
  const marqueeActiveRef = useRef(false);

  const refresh = useCallback(async () => {
    const all = await getAllNodes();
    setNodes(all);
    if (navigator.storage?.estimate) {
      try {
        const est = await navigator.storage.estimate();
        if (typeof est.usage === 'number' && typeof est.quota === 'number') {
          setStorageEstimate({ usage: est.usage, quota: est.quota });
        }
      } catch {
        // ignore
      }
    }
  }, []);

  useEffect(() => {
    void refresh();
    const unsub = osEventBus.on('vfs:changed', () => {
      void refresh();
    });
    return unsub;
  }, [refresh]);

  useEffect(() => {
    if (payload?.folderId) {
      setCurrentFolderId(payload.folderId);
    }
  }, [payload?.folderId]);

  useEffect(() => {
    return osEventBus.on('shortcut:new-folder', ({ windowId: activeId }) => {
      if (activeId === windowId) {
        setCreatingType('folder');
        setCreateDraft('New Folder');
      }
    });
  }, [windowId]);

  const breadcrumbs = useMemo(
    () => buildBreadcrumbs(nodes, currentFolderId),
    [nodes, currentFolderId]
  );

  const currentFolder = nodes.find((n) => n.id === currentFolderId);

  const displayedNodes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const pool = q
      ? nodes.filter((n) => n.parentId !== null && n.name.toLowerCase().includes(q))
      : nodes.filter((n) => n.parentId === currentFolderId);
    return sortVfsNodes(pool, sortBy, 'asc');
  }, [nodes, currentFolderId, searchQuery, sortBy]);

  const primarySelected = nodes.find((n) => n.id === selectedIds[0]) ?? null;

  const sidebarPlaces = [
    { id: ROOT_FOLDER_IDS.HOME, label: 'Home', icon: Home },
    { id: ROOT_FOLDER_IDS.DESKTOP, label: 'Desktop', icon: Folder },
    { id: ROOT_FOLDER_IDS.DOCUMENTS, label: 'Documents', icon: FileText },
    { id: ROOT_FOLDER_IDS.DOWNLOADS, label: 'Downloads', icon: Download },
    { id: ROOT_FOLDER_IDS.PICTURES, label: 'Pictures', icon: FileImage },
    { id: ROOT_FOLDER_IDS.MUSIC, label: 'Music', icon: Music },
    { id: ROOT_FOLDER_IDS.VIDEOS, label: 'Videos', icon: Film },
  ];

  const handleOpenNode = (node: VfsNode) => {
    if (node.kind === 'folder') {
      setCurrentFolderId(node.id);
      setSelectedIds([]);
      setSearchQuery('');
      return;
    }
    const mime = node.mimeType;
    const lower = node.name.toLowerCase();
    if (/\.(py|java|sh|bash|bat|cmd|hta|desktop|exe|elf|bin|jar)$/i.test(lower)) {
      openApp('runner', { fileId: node.id });
    } else if (mime.startsWith('image/')) {
      openApp('image-viewer', { fileId: node.id });
    } else if (mime === 'application/pdf') {
      openApp('pdf-viewer', { fileId: node.id });
    } else if (mime.startsWith('audio/') || mime.startsWith('video/')) {
      openApp('media', { fileId: node.id });
    } else {
      openApp('code', { fileId: node.id });
    }
  };

  const handleSelectItem = (e: React.MouseEvent, id: string) => {
    if (e.ctrlKey || e.metaKey) {
      setSelectedIds((prev) =>
        prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
      );
      return;
    }
    if (e.shiftKey && selectedIds.length > 0) {
      const anchor = selectedIds[selectedIds.length - 1];
      const ids = displayedNodes.map((n) => n.id);
      const a = ids.indexOf(anchor);
      const b = ids.indexOf(id);
      if (a >= 0 && b >= 0) {
        const slice = ids.slice(Math.min(a, b), Math.max(a, b) + 1);
        setSelectedIds(slice);
        return;
      }
    }
    setSelectedIds([id]);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createDraft.trim() || !creatingType) return;
    let created: VfsNode;
    if (creatingType === 'folder') {
      created = await createFolder(currentFolderId, createDraft);
    } else {
      created = await createTextFile(currentFolderId, createDraft, '');
    }
    if (!localOnlyMode && user && isOnline) void syncTextFileToCloud(created).catch(() => {});
    setCreatingType(null);
    setCreateDraft('');
    await refresh();
    setSelectedIds([created.id]);
    osEventBus.emit('vfs:changed', { reason: 'create' });
  };

  const handleRenameSubmit = async (id: string) => {
    if (!renameDraft.trim()) {
      setRenamingId(null);
      return;
    }
    const updated = await renameNode(id, renameDraft);
    if (updated && !localOnlyMode && user && isOnline) void syncTextFileToCloud(updated).catch(() => {});
    setRenamingId(null);
    await refresh();
    osEventBus.emit('vfs:changed', { reason: 'rename' });
  };

  const handleDeleteSelected = async () => {
    if (selectedIds.length === 0) return;
    await deleteNodesRecursive(selectedIds);
    setSelectedIds([]);
    await refresh();
    osEventBus.emit('vfs:changed', { reason: 'delete' });
  };

  const handlePaste = async () => {
    if (!clipboard || clipboard.ids.length === 0) return;
    if (clipboard.mode === 'copy') {
      await copyNodes(clipboard.ids, currentFolderId);
    } else {
      await moveNodes(clipboard.ids, currentFolderId);
      setClipboard(null);
    }
    await refresh();
    osEventBus.emit('vfs:changed', { reason: 'paste' });
  };

  const handleImportFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const imported = await importExternalFiles(currentFolderId, e.target.files);
    e.target.value = '';
    await refresh();
    osEventBus.emit('vfs:changed', { reason: 'import' });
    pushNotification({
      title: 'Files imported',
      message: `Added ${imported.length} item${imported.length > 1 ? 's' : ''} to ${currentFolder?.name ?? 'folder'}.`,
      appId: 'files',
      type: 'success',
    });
  };

  const handleConnectComputerFolder = async () => {
    const picker = (window as unknown as {
      showDirectoryPicker?: () => Promise<{
        name: string;
        values: () => AsyncIterable<{ kind: string; name: string; getFile?: () => Promise<File> }>;
      }>;
    }).showDirectoryPicker;
    if (!picker) {
      pushNotification({
        title: 'Use Import or Drag & Drop',
        message: 'Your browser restricts direct folder mounting inside embedded views. Drag files or folders directly into Lurax Files instead.',
        appId: 'files',
        type: 'info',
      });
      return;
    }
    try {
      const dirHandle = await picker();
      const targetFolder = await createFolder(currentFolderId, dirHandle.name);
      const files: File[] = [];
      for await (const entry of dirHandle.values()) {
        if (entry.kind === 'file' && entry.getFile && files.length < 25) {
          files.push(await entry.getFile());
        }
      }
      if (files.length > 0) {
        await importExternalFiles(targetFolder.id, files);
      }
      await refresh();
      osEventBus.emit('vfs:changed', { reason: 'local-folder-import' });
      pushNotification({
        title: 'Computer folder imported',
        message: `Imported ${files.length} files from "${dirHandle.name}" into local storage.`,
        appId: 'files',
        type: 'success',
      });
    } catch {
      // user cancelled or sandbox blocked
    }
  };

  const handleExportNode = async (node: VfsNode) => {
    if (node.kind === 'folder') return;
    let href: string | null = null;
    let revoke = false;

    const blob = getNodeDownloadBlob(node);
    if (blob) {
      href = URL.createObjectURL(blob);
      revoke = true;
    } else if (node.dataUrl) {
      href = node.dataUrl;
    }
    if (!href) return;

    const a = document.createElement('a');
    a.href = href;
    a.download = node.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (revoke) URL.revokeObjectURL(href);

    await putDownload({
      id: `dl_${Date.now()}`,
      fileName: node.name,
      mimeType: node.mimeType,
      size: node.size,
      source: 'Lurax Files',
      vfsId: node.id,
      dataUrl: node.dataUrl,
      createdAt: Date.now(),
    });
  };

  const handleDropIntoFolder = async (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDropTargetId(null);

    // 1. Internal VFS drag (move, or copy if Alt/Ctrl held)
    const vfsPayload = e.dataTransfer.getData('application/x-lurax-vfs-ids');
    if (vfsPayload) {
      try {
        const ids = JSON.parse(vfsPayload) as string[];
        if (Array.isArray(ids) && ids.length > 0 && !ids.includes(targetId)) {
          if (e.altKey || e.ctrlKey) {
            await copyNodes(ids, targetId);
          } else {
            await moveNodes(ids, targetId);
          }
          await refresh();
          osEventBus.emit('vfs:changed', { reason: 'dnd-move' });
          pushNotification({
            title: e.altKey || e.ctrlKey ? 'Items copied' : 'Items moved',
            message: `${e.altKey || e.ctrlKey ? 'Copied' : 'Moved'} ${ids.length} item(s).`,
            appId: 'files',
            type: 'success',
          });
        }
        return;
      } catch {
        // continue
      }
    }

    // 2. Computer files dropped
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const imported = await importExternalFiles(targetId, e.dataTransfer.files);
      await refresh();
      osEventBus.emit('vfs:changed', { reason: 'dnd-import' });
      pushNotification({
        title: 'Files dropped',
        message: `Imported ${imported.length} file(s) onto this computer.`,
        appId: 'files',
        type: 'success',
      });
      return;
    }

    // 3. Lurax Browser clip dropped
    const clipRaw = e.dataTransfer.getData('application/x-lurax-clip');
    if (clipRaw) {
      try {
        const clip = JSON.parse(clipRaw) as {
          kind: 'image' | 'text';
          url?: string;
          text?: string;
          title?: string;
        };
        if (clip.kind === 'image' && clip.url) {
          const saved = await importImageFromUrl(targetId, clip.url, clip.title || 'browser-image');
          await refresh();
          osEventBus.emit('vfs:changed', { reason: 'browser-image-drop' });
          pushNotification({
            title: 'Image saved',
            message: `Saved ${saved.name} from Browser.`,
            appId: 'files',
            type: 'success',
          });
          return;
        }
        if (clip.kind === 'text' && clip.text) {
          const saved = await createTextFile(
            targetId,
            `${(clip.title || 'web-clip').replace(/[^a-z0-9_-]/gi, '_').slice(0, 28)}.txt`,
            clip.text
          );
          await refresh();
          osEventBus.emit('vfs:changed', { reason: 'browser-text-drop' });
          pushNotification({
            title: 'Text clip saved',
            message: `Saved ${saved.name}.`,
            appId: 'files',
            type: 'success',
          });
          return;
        }
      } catch {
        // fallback
      }
    }

    const plain = e.dataTransfer.getData('text/plain');
    if (plain && plain.trim()) {
      const saved = await createTextFile(targetId, 'Dropped_Clip.txt', plain.trim());
      await refresh();
      osEventBus.emit('vfs:changed', { reason: 'dnd-text' });
      pushNotification({
        title: 'Text saved',
        message: `Created ${saved.name}.`,
        appId: 'files',
        type: 'success',
      });
    }
  };

  const handleWorkspacePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || e.target !== e.currentTarget) return;
    if (!e.ctrlKey && !e.metaKey) setSelectedIds([]);
    marqueeActiveRef.current = true;
    setMarquee({
      startX: e.clientX,
      startY: e.clientY,
      endX: e.clientX,
      endY: e.clientY,
    });
  };

  const handleWorkspacePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!marqueeActiveRef.current || !marquee) return;
    const next = { ...marquee, endX: e.clientX, endY: e.clientY };
    setMarquee(next);
    const box = normalizeMarqueeRect(next.startX, next.startY, next.endX, next.endY);
    if (box.width < 5 && box.height < 5) return;
    const hits: string[] = [];
    for (const node of displayedNodes) {
      const el = itemRefs.current[node.id];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (rectsIntersect(box, { x: r.left, y: r.top, width: r.width, height: r.height })) {
        hits.push(node.id);
      }
    }
    setSelectedIds(hits);
  };

  const handleWorkspacePointerUp = () => {
    if (marqueeActiveRef.current) {
      marqueeActiveRef.current = false;
      setMarquee(null);
    }
  };

  const marqueeBox = marquee
    ? normalizeMarqueeRect(marquee.startX, marquee.startY, marquee.endX, marquee.endY)
    : null;

  const renderNodeIcon = (node: VfsNode) => {
    if (node.kind === 'folder') {
      return <Folder className="w-8 h-8 text-blue-500 fill-blue-500/20" />;
    }
    if (node.mimeType.startsWith('image/')) {
      return node.dataUrl ? (
        <img
          src={node.dataUrl}
          alt={node.name}
          referrerPolicy="no-referrer"
          className="w-10 h-8 rounded object-cover border border-slate-200 dark:border-slate-700"
        />
      ) : (
        <FileImage className="w-8 h-8 text-teal-500" />
      );
    }
    if (node.mimeType.startsWith('video/')) return <Film className="w-8 h-8 text-pink-500" />;
    if (node.mimeType.startsWith('audio/')) return <Music className="w-8 h-8 text-purple-500" />;
    if (
      node.mimeType.includes('javascript') ||
      node.mimeType.includes('html') ||
      node.mimeType.includes('css') ||
      node.mimeType.includes('json')
    ) {
      return <FileCode2 className="w-8 h-8 text-indigo-500" />;
    }
    return <FileText className="w-8 h-8 text-slate-400" />;
  };

  return (
    <div className="flex h-full bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden sm:flex flex-col w-48 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-2.5 justify-between">
        <div className="space-y-1">
          <div className="px-2 py-1 text-[11px] font-semibold text-slate-400">
            This Computer
          </div>
          {sidebarPlaces.map((place) => {
            const Icon = place.icon;
            const active = currentFolderId === place.id && !searchQuery;
            const isDrop = dropTargetId === place.id;
            return (
              <button
                key={place.id}
                type="button"
                onClick={() => {
                  setCurrentFolderId(place.id);
                  setSearchQuery('');
                  setSelectedIds([]);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDropTargetId(place.id);
                }}
                onDragLeave={() => setDropTargetId(null)}
                onDrop={(e) => void handleDropIntoFolder(e, place.id)}
                className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  isDrop
                    ? 'bg-blue-500/25 ring-1 ring-blue-500'
                    : active
                    ? 'bg-blue-600/15 text-blue-600 dark:text-blue-400'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{place.label}</span>
              </button>
            );
          })}
        </div>

        {storageEstimate && (
          <div className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-950/60 space-y-1.5">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Private Computer Storage
            </div>
            <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-blue-500 rounded-full"
                style={{
                  width: `${Math.min(
                    100,
                    Math.max(2, (storageEstimate.usage / Math.max(1, storageEstimate.quota)) * 100)
                  )}%`,
                }}
              />
            </div>
            <div className="text-[10px] text-slate-500 tabular-nums">
              {formatBytes(storageEstimate.usage)} / {formatBytes(storageEstimate.quota)}
            </div>
          </div>
        )}
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Places Strip */}
        <div className="flex sm:hidden items-center gap-1 px-2.5 py-1.5 border-b border-slate-200 dark:border-slate-800 overflow-x-auto bg-slate-50/70 dark:bg-slate-900/40">
          {sidebarPlaces.map((place) => {
            const Icon = place.icon;
            const active = currentFolderId === place.id && !searchQuery;
            return (
              <button
                key={place.id}
                type="button"
                onClick={() => {
                  setCurrentFolderId(place.id);
                  setSearchQuery('');
                  setSelectedIds([]);
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium shrink-0 ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {place.label}
              </button>
            );
          })}
        </div>

        {/* Toolbar */}
        <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/40 dark:bg-slate-900/30">
          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              aria-label="Up one folder"
              disabled={!currentFolder?.parentId}
              onClick={() => {
                if (currentFolder?.parentId) {
                  setCurrentFolderId(currentFolder.parentId);
                  setSelectedIds([]);
                }
              }}
              className="p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-30"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-xs overflow-x-auto">
              {breadcrumbs.map((crumb, idx) => (
                <React.Fragment key={crumb.id}>
                  {idx > 0 && <span className="text-slate-400">/</span>}
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentFolderId(crumb.id);
                      setSearchQuery('');
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDropTargetId(crumb.id);
                    }}
                    onDragLeave={() => setDropTargetId(null)}
                    onDrop={(e) => void handleDropIntoFolder(e, crumb.id)}
                    className={`px-1.5 py-1 rounded font-medium whitespace-nowrap ${
                      dropTargetId === crumb.id
                        ? 'bg-blue-500/20 text-blue-500'
                        : 'hover:bg-slate-200/60 dark:hover:bg-slate-800'
                    }`}
                  >
                    {crumb.name}
                  </button>
                </React.Fragment>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search files..."
                aria-label="Search virtual files"
                className="w-32 sm:w-44 pl-8 pr-2.5 py-1 rounded-lg text-xs bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
            </div>

            <select
              aria-label="Sort files"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'name' | 'size' | 'updatedAt')}
              className="px-2 py-1 rounded-lg text-xs bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
            >
              <option value="name">Name</option>
              <option value="size">Size</option>
              <option value="updatedAt">Modified</option>
            </select>

            <button
              type="button"
              aria-label="Grid View"
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-lg ${
                viewMode === 'grid' ? 'bg-blue-600/15 text-blue-500' : 'hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="List View"
              onClick={() => setViewMode('list')}
              className={`p-1.5 rounded-lg ${
                viewMode === 'list' ? 'bg-blue-600/15 text-blue-500' : 'hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Action Strip */}
        <div className="px-3 py-1.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => {
              setCreatingType('folder');
              setCreateDraft('New Folder');
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-medium"
          >
            <FolderPlus className="w-3.5 h-3.5 text-blue-500" />
            New Folder
          </button>
          <button
            type="button"
            onClick={() => {
              setCreatingType('file');
              setCreateDraft('notes.txt');
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-medium"
          >
            <FilePlus className="w-3.5 h-3.5 text-indigo-500" />
            New File
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-medium"
          >
            <Upload className="w-3.5 h-3.5 text-emerald-500" />
            Import Files
          </button>
          <button
            type="button"
            onClick={() => void handleConnectComputerFolder()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-medium"
          >
            <FolderOpen className="w-3.5 h-3.5 text-amber-500" />
            <span className="hidden md:inline">Mount Folder</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={handleImportFiles}
          />

          {selectedIds.length > 0 && (
            <>
              <div className="w-px h-4 bg-slate-300 dark:bg-slate-700 mx-1" />
              <span className="text-[11px] text-slate-400">{selectedIds.length} selected</span>
              <button
                type="button"
                aria-label="Copy selected"
                onClick={() => setClipboard({ mode: 'copy', ids: selectedIds })}
                className="p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800"
                title="Copy"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Cut selected"
                onClick={() => setClipboard({ mode: 'cut', ids: selectedIds })}
                className="p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800"
                title="Cut"
              >
                <Scissors className="w-3.5 h-3.5" />
              </button>
              {primarySelected && !primarySelected.systemLocked && (
                <>
                  <button
                    type="button"
                    aria-label="Rename selected"
                    onClick={() => {
                      setRenamingId(primarySelected.id);
                      setRenameDraft(primarySelected.name);
                    }}
                    className="p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800"
                    title="Rename"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete selected"
                    onClick={handleDeleteSelected}
                    className="p-1.5 rounded-lg hover:bg-rose-500/15 text-rose-500"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
              {primarySelected && primarySelected.kind === 'file' && (
                <button
                  type="button"
                  aria-label="Export file"
                  onClick={() => void handleExportNode(primarySelected)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export
                </button>
              )}
            </>
          )}

          {clipboard && clipboard.ids.length > 0 && (
            <button
              type="button"
              onClick={handlePaste}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 text-white font-medium ml-auto"
            >
              <Clipboard className="w-3.5 h-3.5" />
              Paste ({clipboard.ids.length})
            </button>
          )}
        </div>

        {/* Inline Create Bar */}
        {creatingType && (
          <form
            onSubmit={handleCreateSubmit}
            className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-blue-500/5 flex items-center gap-2"
          >
            <span className="text-xs font-medium">
              {creatingType === 'folder' ? 'Folder name:' : 'File name:'}
            </span>
            <input
              type="text"
              autoFocus
              value={createDraft}
              onChange={(e) => setCreateDraft(e.target.value)}
              className="px-2.5 py-1 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
            />
            <button
              type="submit"
              className="px-3 py-1 rounded-lg bg-blue-600 text-white text-xs font-medium"
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => setCreatingType(null)}
              className="px-2.5 py-1 rounded-lg text-xs text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
          </form>
        )}

        {/* File Workspace + Inspector */}
        <div className="flex-1 flex min-h-0 relative">
          <div
            ref={workspaceRef}
            onPointerDown={handleWorkspacePointerDown}
            onPointerMove={handleWorkspacePointerMove}
            onPointerUp={handleWorkspacePointerUp}
            onDragOver={(e) => {
              e.preventDefault();
              setDropTargetId(currentFolderId);
            }}
            onDragLeave={(e) => {
              if (e.currentTarget === e.target) setDropTargetId(null);
            }}
            onDrop={(e) => void handleDropIntoFolder(e, currentFolderId)}
            className={`flex-1 overflow-y-auto p-3 select-none relative transition-colors ${
              dropTargetId === currentFolderId ? 'bg-blue-500/10' : ''
            }`}
          >
            {displayedNodes.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 py-12 pointer-events-none">
                <Folder className="w-10 h-10 mb-2 opacity-40" />
                <p className="text-xs font-medium">
                  {searchQuery ? 'No matching files found.' : 'This folder is empty.'}
                </p>
                <p className="text-[11px] mt-1">
                  Drag &amp; drop files, images, or browser text clips right here.
                </p>
              </div>
            ) : viewMode === 'grid' ? (
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
                {displayedNodes.map((node) => {
                  const isSel = selectedIds.includes(node.id);
                  const isFolderDrop = node.kind === 'folder' && dropTargetId === node.id;
                  return (
                    <div
                      key={node.id}
                      ref={(el) => {
                        itemRefs.current[node.id] = el;
                      }}
                      draggable={!node.systemLocked}
                      onDragStart={(e) => {
                        const dragIds = selectedIds.includes(node.id) ? selectedIds : [node.id];
                        e.dataTransfer.setData('application/x-lurax-vfs-ids', JSON.stringify(dragIds));
                        e.dataTransfer.effectAllowed = 'copyMove';
                      }}
                      onDragOver={(e) => {
                        if (node.kind === 'folder') {
                          e.preventDefault();
                          e.stopPropagation();
                          setDropTargetId(node.id);
                        }
                      }}
                      onDragLeave={() => {
                        if (dropTargetId === node.id) setDropTargetId(null);
                      }}
                      onDrop={(e) => {
                        if (node.kind === 'folder') {
                          void handleDropIntoFolder(e, node.id);
                        }
                      }}
                      className={`group rounded-xl p-2.5 flex flex-col items-center gap-1.5 border transition-colors ${
                        isFolderDrop
                          ? 'bg-blue-500/25 border-blue-500 ring-1 ring-blue-500'
                          : isSel
                          ? 'bg-blue-600/15 border-blue-500/40'
                          : 'border-transparent hover:bg-slate-100 dark:hover:bg-slate-900/80'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={(e) => handleSelectItem(e, node.id)}
                        onDoubleClick={() => handleOpenNode(node)}
                        className="flex flex-col items-center gap-1.5 w-full focus:outline-none"
                      >
                        <div className="h-10 flex items-center justify-center">
                          {renderNodeIcon(node)}
                        </div>
                        {renamingId === node.id ? (
                          <input
                            type="text"
                            autoFocus
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onBlur={() => void handleRenameSubmit(node.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void handleRenameSubmit(node.id);
                              if (e.key === 'Escape') setRenamingId(null);
                            }}
                            onClick={(e) => e.stopPropagation()}
                            className="w-full text-center text-xs px-1 py-0.5 rounded bg-white dark:bg-slate-900 border border-blue-500"
                          />
                        ) : (
                          <span className="text-xs font-medium text-center truncate w-full">
                            {node.name}
                          </span>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                {displayedNodes.map((node) => {
                  const isSel = selectedIds.includes(node.id);
                  return (
                    <button
                      key={node.id}
                      ref={(el) => {
                        itemRefs.current[node.id] = el;
                      }}
                      type="button"
                      draggable={!node.systemLocked}
                      onDragStart={(e) => {
                        const dragIds = selectedIds.includes(node.id) ? selectedIds : [node.id];
                        e.dataTransfer.setData('application/x-lurax-vfs-ids', JSON.stringify(dragIds));
                      }}
                      onDragOver={(e) => {
                        if (node.kind === 'folder') {
                          e.preventDefault();
                          e.stopPropagation();
                          setDropTargetId(node.id);
                        }
                      }}
                      onDrop={(e) => {
                        if (node.kind === 'folder') {
                          void handleDropIntoFolder(e, node.id);
                        }
                      }}
                      onClick={(e) => handleSelectItem(e, node.id)}
                      onDoubleClick={() => handleOpenNode(node)}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2 text-left rounded-lg transition-colors ${
                        dropTargetId === node.id
                          ? 'bg-blue-500/25'
                          : isSel
                          ? 'bg-blue-600/15 text-blue-600 dark:text-blue-400'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-900/70'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="scale-75 origin-left">{renderNodeIcon(node)}</span>
                        <span className="text-xs font-medium truncate">{node.name}</span>
                      </div>
                      <div className="flex items-center gap-4 text-[11px] text-slate-400 tabular-nums shrink-0">
                        <span>{node.kind === 'folder' ? 'Folder' : formatBytes(node.size)}</span>
                        <span className="hidden sm:inline">
                          {new Date(node.updatedAt).toLocaleDateString()}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {marqueeBox && (marqueeBox.width > 4 || marqueeBox.height > 4) && (
              <div
                aria-hidden="true"
                style={{
                  left: marqueeBox.x,
                  top: marqueeBox.y,
                  width: marqueeBox.width,
                  height: marqueeBox.height,
                }}
                className="fixed z-40 pointer-events-none border border-blue-500 bg-blue-500/15 rounded-xs"
              />
            )}
          </div>

          {/* File Details Panel */}
          {primarySelected && (
            <aside className="hidden md:flex flex-col w-56 shrink-0 border-l border-slate-200 dark:border-slate-800 p-3 space-y-3 bg-slate-50/50 dark:bg-slate-900/30">
              <div className="flex flex-col items-center text-center gap-2 pt-2">
                {renderNodeIcon(primarySelected)}
                <div className="text-xs font-semibold break-all">{primarySelected.name}</div>
                <div className="text-[11px] text-slate-500">
                  {primarySelected.kind === 'folder' ? 'Folder' : primarySelected.mimeType}
                </div>
              </div>
              <div className="border-t border-slate-200 dark:border-slate-800 pt-2 space-y-1.5 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-slate-400">Size</span>
                  <span className="tabular-nums">
                    {primarySelected.kind === 'folder' ? '—' : formatBytes(primarySelected.size)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Modified</span>
                  <span className="tabular-nums">
                    {new Date(primarySelected.updatedAt).toLocaleDateString()}
                  </span>
                </div>
              </div>
              {primarySelected.content !== undefined && (
                <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-900 text-[10px] font-mono text-slate-600 dark:text-slate-300 max-h-28 overflow-hidden whitespace-pre-wrap">
                  {primarySelected.content.slice(0, 220)}
                </div>
              )}
              <button
                type="button"
                onClick={() => handleOpenNode(primarySelected)}
                className="w-full py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium"
              >
                Open
              </button>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
