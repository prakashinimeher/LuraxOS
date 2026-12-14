import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bold,
  CheckSquare,
  Cloud,
  Code,
  Heading2,
  Italic,
  List,
  Pin,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { AppComponentProps } from '../../core/ApplicationManager/appRegistry';
import type { NoteItem } from '../../types/os';
import { deleteNote, getAllNotes, putNote } from '../../core/FileSystem/vfsDb';
import { deleteNoteFromCloud, syncNoteToCloud } from '../../services/synchronization/syncService';
import { useOSStore } from '../../stores/useOSStore';
import { osEventBus } from '../../core/EventSystem/eventBus';

export default function NotesApp({ windowId, payload }: AppComponentProps) {
  const user = useOSStore((s) => s.user);
  const localOnlyMode = useOSStore((s) => s.settings.localOnlyMode);
  const isOnline = useOSStore((s) => s.isOnline);
  const setSyncState = useOSStore((s) => s.setSyncState);

  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(payload?.noteId ?? null);
  const [mobilePane, setMobilePane] = useState<'list' | 'editor'>(
    payload?.noteId || payload?.initialText ? 'editor' : 'list'
  );
  const [search, setSearch] = useState('');
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [dropActive, setDropActive] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const debounceRef = useRef<number | null>(null);
  const appliedInitialTextRef = useRef<string | null>(null);

  const loadNotes = useCallback(async () => {
    const all = await getAllNotes();
    setNotes(all);
    setActiveId((prev) => {
      if (prev && all.some((n) => n.id === prev)) return prev;
      return all[0]?.id ?? null;
    });
  }, []);

  useEffect(() => {
    void loadNotes();
  }, [loadNotes]);

  useEffect(() => {
    if (payload?.noteId) {
      setActiveId(payload.noteId);
      setMobilePane('editor');
    }
  }, [payload?.noteId]);

  useEffect(() => {
    if (!payload?.initialText || appliedInitialTextRef.current === payload.initialText) return;
    appliedInitialTextRef.current = payload.initialText;
    const now = Date.now();
    const note: NoteItem = {
      id: `note_${now}_${Math.random().toString(36).slice(2, 6)}`,
      title: 'Web Clip Note',
      content: payload.initialText,
      folder: 'Clips',
      pinned: false,
      createdAt: now,
      updatedAt: now,
    };
    void putNote(note).then(() => {
      setNotes((prev) => [note, ...prev]);
      setActiveId(note.id);
      setMobilePane('editor');
    });
  }, [payload?.initialText]);

  const activeNote = useMemo(
    () => notes.find((n) => n.id === activeId) ?? null,
    [notes, activeId]
  );

  const persistNote = useCallback(
    async (note: NoteItem) => {
      setSaveState('saving');
      await putNote(note);
      if (!localOnlyMode && user && isOnline) {
        setSyncState('syncing');
        try {
          await syncNoteToCloud(note);
          setSyncState('synced');
        } catch (err) {
          setSyncState('error', err instanceof Error ? err.message : 'Note sync failed');
        }
      }
      setSaveState('saved');
    },
    [localOnlyMode, user, isOnline, setSyncState]
  );

  useEffect(() => {
    return osEventBus.on('shortcut:save', ({ windowId: activeWin }) => {
      if (activeWin === windowId && activeNote) {
        void persistNote(activeNote);
      }
    });
  }, [windowId, activeNote, persistNote]);

  const scheduleSave = (updated: NoteItem) => {
    setSaveState('saving');
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      void persistNote(updated);
    }, 650);
  };

  const handleCreateNote = async () => {
    const now = Date.now();
    const note: NoteItem = {
      id: `note_${now}_${Math.random().toString(36).slice(2, 6)}`,
      title: 'Untitled Note',
      content: '',
      folder: 'General',
      pinned: false,
      createdAt: now,
      updatedAt: now,
    };
    await putNote(note);
    setNotes((prev) => [note, ...prev]);
    setActiveId(note.id);
    setMobilePane('editor');
    if (!localOnlyMode && user && isOnline) void syncNoteToCloud(note).catch(() => {});
  };

  const handleDeleteNote = async (id: string) => {
    await deleteNote(id);
    if (!localOnlyMode && user && isOnline) void deleteNoteFromCloud(id).catch(() => {});
    setNotes((prev) => {
      const remaining = prev.filter((n) => n.id !== id);
      if (activeId === id) {
        setActiveId(remaining[0]?.id ?? null);
        setMobilePane('list');
      }
      return remaining;
    });
  };

  const updateActive = (patch: Partial<NoteItem>) => {
    if (!activeNote) return;
    const updated: NoteItem = {
      ...activeNote,
      ...patch,
      updatedAt: Date.now(),
    };
    setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
    scheduleSave(updated);
  };

  const handleDropText = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDropActive(false);

    let text = '';
    const clipRaw = e.dataTransfer.getData('application/x-lurax-clip');
    if (clipRaw) {
      try {
        const parsed = JSON.parse(clipRaw) as { kind: string; text?: string; url?: string; title?: string };
        text = parsed.text || parsed.url || '';
      } catch {
        // ignore
      }
    }
    if (!text) {
      text = e.dataTransfer.getData('text/plain') || e.dataTransfer.getData('text/uri-list') || '';
    }
    text = text.trim();
    if (!text) return;

    if (activeNote) {
      const nextContent = activeNote.content ? `${activeNote.content}\n\n${text}` : text;
      updateActive({ content: nextContent });
    } else {
      const now = Date.now();
      const note: NoteItem = {
        id: `note_${now}`,
        title: 'Dropped Clip',
        content: text,
        folder: 'General',
        pinned: false,
        createdAt: now,
        updatedAt: now,
      };
      await putNote(note);
      setNotes((prev) => [note, ...prev]);
      setActiveId(note.id);
      setMobilePane('editor');
    }
  };

  const insertFormat = (prefix: string, suffix = '') => {
    const el = textareaRef.current;
    if (!el || !activeNote) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = activeNote.content.slice(start, end);
    const nextContent =
      activeNote.content.slice(0, start) +
      prefix +
      (selected || 'text') +
      suffix +
      activeNote.content.slice(end);
    updateActive({ content: nextContent });
    window.setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length + (selected || 'text').length);
    }, 10);
  };

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter(
      (n) => n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q)
    );
  }, [notes, search]);

  return (
    <div className="flex h-full bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Notes List Sidebar (full width on <sm when mobilePane==='list') */}
      <aside
        className={`${
          mobilePane === 'list' ? 'flex w-full' : 'hidden'
        } sm:flex sm:w-60 shrink-0 border-r border-slate-200 dark:border-slate-800 flex-col bg-slate-50/70 dark:bg-slate-900/40`}
      >
        <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">All Notes ({notes.length})</span>
            <button
              type="button"
              aria-label="New Note"
              onClick={handleCreateNote}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              New
            </button>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes..."
              aria-label="Search notes"
              className="w-full pl-8 pr-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filteredNotes.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-8">No notes found.</p>
          ) : (
            filteredNotes.map((note) => (
              <button
                key={note.id}
                type="button"
                onClick={() => {
                  setActiveId(note.id);
                  setMobilePane('editor');
                }}
                className={`w-full text-left p-2.5 rounded-xl transition-colors ${
                  note.id === activeId
                    ? 'bg-blue-600/15 text-blue-700 dark:text-blue-300'
                    : 'hover:bg-slate-200/60 dark:hover:bg-slate-800/70'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-semibold truncate">{note.title || 'Untitled'}</span>
                  {note.pinned && <Pin className="w-3 h-3 text-amber-500 shrink-0" />}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {note.content || 'Empty note'}
                </p>
              </button>
            ))
          )}
        </div>
      </aside>

      {/* Editor */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDropActive(true);
        }}
        onDragLeave={() => setDropActive(false)}
        onDrop={(e) => void handleDropText(e)}
        className={`${
          mobilePane === 'editor' ? 'flex' : 'hidden'
        } sm:flex flex-1 flex-col min-w-0 transition-colors ${dropActive ? 'bg-blue-500/5' : ''}`}
      >
        {activeNote ? (
          <>
            <div className="px-3 sm:px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Back to notes list"
                  onClick={() => setMobilePane('list')}
                  className="sm:hidden p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 mr-1"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Bold"
                  onClick={() => insertFormat('**', '**')}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Bold className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Italic"
                  onClick={() => insertFormat('*', '*')}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Italic className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Heading"
                  onClick={() => insertFormat('## ', '')}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Heading2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Bullet List"
                  onClick={() => insertFormat('- ', '')}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Checklist"
                  onClick={() => insertFormat('- [ ] ', '')}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <CheckSquare className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Inline Code"
                  onClick={() => insertFormat('`', '`')}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Code className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className="text-[11px] text-slate-400 flex items-center gap-1">
                  {!localOnlyMode && user && <Cloud className="w-3 h-3 text-blue-500" />}
                  {saveState === 'saving' ? 'Saving...' : 'Saved locally'}
                </span>
                <button
                  type="button"
                  aria-label={activeNote.pinned ? 'Unpin note' : 'Pin note'}
                  onClick={() => updateActive({ pinned: !activeNote.pinned })}
                  className={`p-1.5 rounded-lg ${
                    activeNote.pinned
                      ? 'text-amber-500 bg-amber-500/10'
                      : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Pin className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={`Delete note ${activeNote.title}`}
                  onClick={() => void handleDeleteNote(activeNote.id)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex-1 flex flex-col p-4 sm:p-5 overflow-hidden">
              <input
                type="text"
                value={activeNote.title}
                onChange={(e) => updateActive({ title: e.target.value })}
                placeholder="Note title..."
                aria-label="Note title"
                className="text-lg font-semibold bg-transparent border-none outline-none mb-3 text-slate-900 dark:text-white"
              />
              <textarea
                ref={textareaRef}
                value={activeNote.content}
                onChange={(e) => updateActive({ content: e.target.value })}
                placeholder="Write notes or drag text clips from Lurax Browser right here..."
                aria-label="Note content"
                className="flex-1 w-full resize-none bg-transparent border-none outline-none text-sm leading-relaxed text-slate-700 dark:text-slate-200"
              />
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-slate-400">
            <p className="text-sm font-medium mb-2">No note selected</p>
            <button
              type="button"
              onClick={handleCreateNote}
              className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-medium"
            >
              Create New Note
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
