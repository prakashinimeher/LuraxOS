import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Editor, { type OnMount } from '@monaco-editor/react';
import type * as monacoType from 'monaco-editor';
import {
  FileCode2,
  FilePlus,
  Folder,
  Play,
  Save,
  Search,
  Sparkles,
  SunMoon,
  X,
} from 'lucide-react';
import type { AppComponentProps } from '../../core/ApplicationManager/appRegistry';
import type { VfsNode } from '../../types/os';
import {
  createTextFile,
  getAllNodes,
  importExternalFiles,
  ROOT_FOLDER_IDS,
  saveNodeContent,
} from '../../core/FileSystem/vfsDb';
import { useOSStore } from '../../stores/useOSStore';
import { osEventBus } from '../../core/EventSystem/eventBus';
import { ensureMonacoConfigured } from './monacoSetup';
import { syncTextFileToCloud } from '../../services/synchronization/syncService';

ensureMonacoConfigured();

function detectLanguage(fileName: string): string {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  switch (ext) {
    case 'html':
    case 'htm':
      return 'html';
    case 'css':
      return 'css';
    case 'js':
    case 'mjs':
      return 'javascript';
    case 'ts':
    case 'tsx':
      return 'typescript';
    case 'json':
      return 'json';
    case 'md':
      return 'markdown';
    default:
      return 'plaintext';
  }
}

export default function CodeApp({ windowId, payload }: AppComponentProps) {
  const osTheme = useOSStore((s) => s.settings.theme);
  const localOnlyMode = useOSStore((s) => s.settings.localOnlyMode);
  const isOnline = useOSStore((s) => s.isOnline);
  const pushNotification = useOSStore((s) => s.pushNotification);
  const user = useOSStore((s) => s.user);

  const [nodes, setNodes] = useState<VfsNode[]>([]);
  const [openTabIds, setOpenTabIds] = useState<string[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [dirtyIds, setDirtyIds] = useState<Set<string>>(new Set());
  const [editorTheme, setEditorTheme] = useState<'vs-dark' | 'light'>(
    osTheme === 'dark' ? 'vs-dark' : 'light'
  );
  useEffect(() => {
    setEditorTheme(osTheme === 'dark' ? 'vs-dark' : 'light');
  }, [osTheme]);

  const isLight = editorTheme === 'light';
  const [showPreview, setShowPreview] = useState(true);
  const [compactPane, setCompactPane] = useState<'explorer' | 'editor' | 'preview'>('editor');
  const [previewDoc, setPreviewDoc] = useState('');
  const [creatingFile, setCreatingFile] = useState(false);
  const [newFileName, setNewFileName] = useState('app.html');

  const editorRef = useRef<monacoType.editor.IStandaloneCodeEditor | null>(null);

  const loadFiles = useCallback(async () => {
    const all = await getAllNodes();
    setNodes(all);
    return all;
  }, []);

  useEffect(() => {
    void loadFiles().then((all) => {
      const targetId = payload?.fileId ?? 'seed_index_html';
      const target = all.find((n) => n.id === targetId && n.kind === 'file');
      if (target) {
        setOpenTabIds([target.id]);
        setActiveTabId(target.id);
        setDrafts({ [target.id]: target.content ?? '' });
        if (target.name.endsWith('.html')) {
          setPreviewDoc(target.content ?? '');
        }
      }
    });
  }, [loadFiles, payload?.fileId]);

  const openFileTab = (node: VfsNode) => {
    if (node.kind !== 'file') return;
    setOpenTabIds((prev) => (prev.includes(node.id) ? prev : [...prev, node.id]));
    setActiveTabId(node.id);
    setDrafts((prev) =>
      prev[node.id] !== undefined ? prev : { ...prev, [node.id]: node.content ?? '' }
    );
    setCompactPane('editor');
  };

  const closeTab = (id: string) => {
    setOpenTabIds((prev) => {
      const next = prev.filter((t) => t !== id);
      if (activeTabId === id) {
        setActiveTabId(next[next.length - 1] ?? null);
      }
      return next;
    });
  };

  const activeNode = useMemo(
    () => nodes.find((n) => n.id === activeTabId) ?? null,
    [nodes, activeTabId]
  );

  const activeContent = activeTabId ? drafts[activeTabId] ?? activeNode?.content ?? '' : '';

  const handleSave = useCallback(
    async (id: string) => {
      const content = drafts[id];
      if (content === undefined) return;
      const saved = await saveNodeContent(id, content);
      if (saved) {
        setNodes((prev) => prev.map((n) => (n.id === saved.id ? saved : n)));
        setDirtyIds((prev) => {
          const copy = new Set(prev);
          copy.delete(id);
          return copy;
        });
        osEventBus.emit('vfs:changed', { reason: 'code-save' });
        if (!localOnlyMode && user && isOnline) void syncTextFileToCloud(saved).catch(() => {});
        if (saved.name.endsWith('.html') || saved.name.endsWith('.htm')) {
          setPreviewDoc(content);
        }
      }
    },
    [drafts, localOnlyMode, user, isOnline]
  );

  useEffect(() => {
    return osEventBus.on('shortcut:save', ({ windowId: activeWin }) => {
      if (activeWin === windowId && activeTabId) {
        void handleSave(activeTabId);
      }
    });
  }, [windowId, activeTabId, handleSave]);

  const runPreview = () => {
    if (!activeNode) return;
    const lang = detectLanguage(activeNode.name);
    if (lang === 'html') {
      setPreviewDoc(activeContent);
    } else if (lang === 'javascript') {
      setPreviewDoc(`<!doctype html><html><body style="font-family:monospace;padding:16px;background:#0f172a;color:#e2e8f0"><h3>Console Output</h3><pre id="out"></pre><script>
        const out = document.getElementById('out');
        const origLog = console.log;
        console.log = (...args) => { out.textContent += args.map(a => typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a)).join(' ') + '\\n'; origLog(...args); };
        try { ${activeContent} } catch(e) { out.textContent += 'Error: ' + e.message; }
      </script></body></html>`);
    } else if (lang === 'css') {
      setPreviewDoc(`<!doctype html><html><head><style>${activeContent}</style></head><body><div class="preview-box">CSS Preview Element</div></body></html>`);
    } else {
      setPreviewDoc(
        `<!doctype html><html><body style="font-family:system-ui;padding:16px;"><pre>${activeContent
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')}</pre></body></html>`
      );
    }
    setShowPreview(true);
    setCompactPane('preview');
  };

  const handleCreateFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFileName.trim()) return;
    const node = await createTextFile('seed_code_folder', newFileName, '');
    await loadFiles();
    setCreatingFile(false);
    openFileTab(node);
    pushNotification({
      title: 'File created',
      message: `Created ${node.name} in Lurax-Starter-Web.`,
      appId: 'code',
      type: 'success',
    });
  };

  const handleDropFiles = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!e.dataTransfer.files || e.dataTransfer.files.length === 0) return;
    const imported = await importExternalFiles('seed_code_folder', e.dataTransfer.files);
    await loadFiles();
    if (imported[0]) openFileTab(imported[0]);
    osEventBus.emit('vfs:changed', { reason: 'code-drop' });
  };

  const handleEditorMount: OnMount = (editor) => {
    editorRef.current = editor;
  };

  const editableFiles = useMemo(
    () =>
      nodes.filter(
        (n) =>
          n.kind === 'file' &&
          !n.mimeType.startsWith('image/') &&
          !n.mimeType.startsWith('audio/') &&
          !n.mimeType.startsWith('video/') &&
          n.mimeType !== 'application/pdf'
      ),
    [nodes]
  );

  const explorerFolders = useMemo(
    () =>
      nodes.filter(
        (n) =>
          n.kind === 'folder' &&
          (n.id === 'seed_code_folder' || n.parentId === ROOT_FOLDER_IDS.DOCUMENTS)
      ),
    [nodes]
  );

  const btnCls = isLight
    ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
    : 'bg-slate-800 hover:bg-slate-700 text-slate-200';

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => void handleDropFiles(e)}
      className={`h-full flex flex-col ${
        isLight ? 'bg-white text-slate-900' : 'bg-slate-950 text-slate-100'
      }`}
    >
      {/* Top Toolbar */}
      <div
        className={`px-3 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-xs ${
          isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-900'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCreatingFile((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg ${btnCls}`}
          >
            <FilePlus className="w-3.5 h-3.5 text-blue-500" />
            New File
          </button>
          <button
            type="button"
            disabled={!activeTabId}
            onClick={() => activeTabId && void handleSave(activeTabId)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-40"
          >
            <Save className="w-3.5 h-3.5" />
            Save
          </button>
          <button
            type="button"
            disabled={!activeTabId}
            onClick={() => void editorRef.current?.getAction('editor.action.formatDocument')?.run()}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg disabled:opacity-40 ${btnCls}`}
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            Format
          </button>
          <button
            type="button"
            disabled={!activeTabId}
            onClick={() => void editorRef.current?.getAction('actions.find')?.run()}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg disabled:opacity-40 ${btnCls}`}
          >
            <Search className="w-3.5 h-3.5" />
            Find
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setEditorTheme((t) => (t === 'vs-dark' ? 'light' : 'vs-dark'))}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg ${btnCls}`}
          >
            <SunMoon className="w-3.5 h-3.5" />
            {editorTheme === 'vs-dark' ? 'Dark' : 'Light'}
          </button>
          <button
            type="button"
            onClick={runPreview}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
          >
            <Play className="w-3.5 h-3.5" />
            Run Preview
          </button>
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className={`hidden lg:inline-flex px-2 py-1 rounded-lg ${btnCls}`}
          >
            {showPreview ? 'Hide Preview' : 'Show Preview'}
          </button>
        </div>
      </div>

      {/* Responsive Pane Tabs for Narrow / Tablet / Mobile Windows */}
      <div
        className={`lg:hidden px-3 py-1.5 border-b flex items-center gap-1.5 text-xs ${
          isLight ? 'border-slate-200 bg-slate-100' : 'border-slate-800 bg-slate-900/70'
        }`}
      >
        {(['explorer', 'editor', 'preview'] as const).map((pane) => (
          <button
            key={pane}
            type="button"
            onClick={() => setCompactPane(pane)}
            className={`px-3 py-1 rounded-lg font-medium capitalize ${
              compactPane === pane
                ? 'bg-blue-600 text-white'
                : isLight
                ? 'text-slate-600 hover:bg-slate-200'
                : 'text-slate-400 hover:bg-slate-800'
            }`}
          >
            {pane === 'explorer' ? 'Files' : pane}
          </button>
        ))}
      </div>

      {creatingFile && (
        <form
          onSubmit={handleCreateFile}
          className={`px-3 py-2 border-b flex items-center gap-2 text-xs ${
            isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-900/90'
          }`}
        >
          <span>Filename:</span>
          <input
            type="text"
            autoFocus
            value={newFileName}
            onChange={(e) => setNewFileName(e.target.value)}
            className={`px-2 py-1 rounded border ${
              isLight
                ? 'bg-white border-slate-300 text-slate-900'
                : 'bg-slate-950 border-slate-700 text-white'
            }`}
          />
          <button type="submit" className="px-3 py-1 rounded bg-blue-600 text-white">
            Create
          </button>
          <button
            type="button"
            onClick={() => setCreatingFile(false)}
            className="px-2 py-1 text-slate-400"
          >
            Cancel
          </button>
        </form>
      )}

      {/* Workspace Body */}
      <div className="flex-1 flex min-h-0">
        {/* Explorer Sidebar */}
        <aside
          className={`${
            compactPane === 'explorer' ? 'flex w-full lg:w-48' : 'hidden lg:flex lg:w-48'
          } flex-col shrink-0 border-r overflow-y-auto p-2 ${
            isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-900/60'
          }`}
        >
          <div className="px-2 py-1 text-[11px] font-semibold text-slate-400">Explorer</div>
          {explorerFolders.map((folder) => (
            <div key={folder.id} className="mb-2">
              <div
                className={`flex items-center gap-1.5 px-2 py-1 text-xs font-medium ${
                  isLight ? 'text-slate-700' : 'text-slate-300'
                }`}
              >
                <Folder className="w-3.5 h-3.5 text-blue-500" />
                <span className="truncate">{folder.name}</span>
              </div>
              <div className="pl-3 space-y-0.5">
                {editableFiles
                  .filter((f) => f.parentId === folder.id)
                  .map((file) => (
                    <button
                      key={file.id}
                      type="button"
                      onClick={() => openFileTab(file)}
                      className={`w-full flex items-center gap-1.5 px-2 py-1 rounded text-xs text-left truncate ${
                        activeTabId === file.id
                          ? 'bg-blue-600/15 text-blue-600 dark:text-blue-300 font-medium'
                          : isLight
                          ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{file.name}</span>
                    </button>
                  ))}
              </div>
            </div>
          ))}

          <div className="px-2 py-1 text-[11px] font-semibold text-slate-400 mt-2">Other Files</div>
          <div className="space-y-0.5">
            {editableFiles
              .filter(
                (f) =>
                  f.parentId !== 'seed_code_folder' &&
                  !explorerFolders.some((fol) => fol.id === f.parentId)
              )
              .slice(0, 15)
              .map((file) => (
                <button
                  key={file.id}
                  type="button"
                  onClick={() => openFileTab(file)}
                  className={`w-full flex items-center gap-1.5 px-2 py-1 rounded text-xs text-left truncate ${
                    activeTabId === file.id
                      ? 'bg-blue-600/15 text-blue-600 dark:text-blue-300 font-medium'
                      : isLight
                      ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{file.name}</span>
                </button>
              ))}
          </div>
        </aside>

        {/* Editor + Preview Split */}
        <div
          className={`${
            compactPane === 'explorer' ? 'hidden lg:flex' : 'flex'
          } flex-1 flex-col min-w-0`}
        >
          {/* Tabs */}
          <div
            className={`flex items-center overflow-x-auto border-b ${
              isLight ? 'border-slate-200 bg-slate-100' : 'border-slate-800 bg-slate-900/90'
            }`}
          >
            {openTabIds.map((id) => {
              const node = nodes.find((n) => n.id === id);
              if (!node) return null;
              const isDirty = dirtyIds.has(id);
              return (
                <div
                  key={id}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs border-r shrink-0 ${
                    isLight ? 'border-slate-200' : 'border-slate-800'
                  } ${
                    activeTabId === id
                      ? isLight
                        ? 'bg-white text-slate-900 font-medium'
                        : 'bg-slate-950 text-white font-medium'
                      : isLight
                      ? 'text-slate-500 hover:bg-slate-200/70'
                      : 'text-slate-400 hover:bg-slate-800/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTabId(id);
                      setCompactPane('editor');
                    }}
                    className="truncate max-w-[140px]"
                  >
                    {node.name}
                    {isDirty ? ' *' : ''}
                  </button>
                  <button
                    type="button"
                    aria-label={`Close ${node.name}`}
                    onClick={() => closeTab(id)}
                    className={`p-0.5 rounded ${isLight ? 'hover:bg-slate-200' : 'hover:bg-slate-700'}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="flex-1 flex min-h-0">
            <div
              className={`${
                compactPane === 'preview' ? 'hidden lg:block' : 'block'
              } flex-1 min-w-0`}
            >
              {activeNode ? (
                <Editor
                  height="100%"
                  language={detectLanguage(activeNode.name)}
                  theme={editorTheme}
                  value={activeContent}
                  onMount={handleEditorMount}
                  onChange={(val) => {
                    if (!activeTabId) return;
                    setDrafts((prev) => ({ ...prev, [activeTabId]: val ?? '' }));
                    setDirtyIds((prev) => new Set(prev).add(activeTabId));
                  }}
                  options={{
                    minimap: { enabled: false },
                    fontSize: 13,
                    fontFamily: 'JetBrains Mono, monospace',
                    wordWrap: 'on',
                    automaticLayout: true,
                    padding: { top: 12 },
                  }}
                />
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-slate-500">
                  Select a file from Files to start editing.
                </div>
              )}
            </div>

            {(showPreview || compactPane === 'preview') && (
              <div
                className={`${
                  compactPane === 'preview'
                    ? 'flex w-full lg:w-[42%]'
                    : showPreview
                    ? 'hidden lg:flex lg:w-[42%]'
                    : 'hidden'
                } flex-col border-l bg-white ${
                  isLight ? 'border-slate-200' : 'border-slate-800'
                }`}
              >
                <div
                  className={`px-3 py-1.5 border-b text-[11px] flex items-center justify-between ${
                    isLight
                      ? 'bg-slate-50 border-slate-200 text-slate-600'
                      : 'bg-slate-900 border-slate-800 text-slate-300'
                  }`}
                >
                  <span>Sandboxed Preview</span>
                  <span className="text-slate-400">allow-scripts</span>
                </div>
                <iframe
                  title="Lurax Code Sandboxed Preview"
                  sandbox="allow-scripts"
                  srcDoc={
                    previewDoc ||
                    '<body style="font-family:system-ui;padding:24px;color:#475569">Click Run Preview to render HTML, CSS, or JavaScript safely inside an isolated sandbox.</body>'
                  }
                  className="w-full flex-1 border-0 bg-white"
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
