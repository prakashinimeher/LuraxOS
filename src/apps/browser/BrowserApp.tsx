import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Brush,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FolderDown,
  Globe,
  Home,
  Image as ImageIcon,
  Layers,
  Play,
  Plus,
  RotateCw,
  Search,
  StickyNote,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import type { AppComponentProps } from '../../core/ApplicationManager/appRegistry';
import type { AppId, BookmarkItem } from '../../types/os';
import {
  deleteBookmark,
  getAllBookmarks,
  importImageFromUrl,
  putBookmark,
  putDownload,
  ROOT_FOLDER_IDS,
} from '../../core/FileSystem/vfsDb';
import { useOSStore } from '../../stores/useOSStore';
import {
  deleteBookmarkFromCloud,
  syncBookmarkToCloud,
} from '../../services/synchronization/syncService';
import { osEventBus } from '../../core/EventSystem/eventBus';
import { downloadUrlToVfs } from '../../services/browser/browserDownloadService';
import {
  getExternalSearchUrl,
  parseBrowserInput,
  type SearchEngineId,
} from './browserLogic';

interface SearchHit {
  title: string;
  url: string;
  snippet: string;
  source: string;
  thumbnail?: string;
}

interface ReaderPayload {
  url: string;
  finalUrl: string;
  contentType: string;
  iframeBlocked: boolean;
  title: string;
  description: string;
  textBlocks: string[];
  images: { src: string; alt: string }[];
  links: { text: string; href: string }[];
}

interface BrowserTab {
  id: string;
  title: string;
  url: string; // 'lurax://home' | 'lurax://search?q=...' | http(s) URL
  kind: 'home' | 'search' | 'url';
  query?: string;
  history: string[];
  historyIndex: number;
  viewMode: 'proxy' | 'reader' | 'iframe';
}

const QUICK_SITES = [
  { title: 'Wikipedia (OS)', url: 'https://en.wikipedia.org/wiki/Operating_system' },
  { title: 'MDN Web Docs', url: 'https://developer.mozilla.org/en-US/docs/Web' },
  { title: 'Hacker News', url: 'https://news.ycombinator.com' },
];

async function fallbackWikipediaSearch(query: string): Promise<SearchHit[]> {
  const apiUrl = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
    query
  )}&gsrlimit=8&prop=pageimages|extracts|info&inprop=url&exintro=1&explaintext=1&exsentences=2&pithumbsize=320&origin=*&format=json`;
  const res = await fetch(apiUrl);
  if (!res.ok) return [];
  const data = (await res.json()) as {
    query?: {
      pages?: Record<
        string,
        {
          index?: number;
          title?: string;
          fullurl?: string;
          extract?: string;
          thumbnail?: { source?: string };
        }
      >;
    };
  };
  return Object.values(data.query?.pages ?? {})
    .sort((a, b) => (a.index ?? 99) - (b.index ?? 99))
    .filter((p) => p.title && p.fullurl)
    .map((p) => ({
      title: p.title!,
      url: p.fullurl!,
      snippet: p.extract || 'Wikipedia article',
      source: 'Wikipedia',
      thumbnail: p.thumbnail?.source,
    }));
}

export default function BrowserApp({ payload }: AppComponentProps) {
  const searchEngine = useOSStore((s) => s.settings.searchEngine);
  const localOnlyMode = useOSStore((s) => s.settings.localOnlyMode);
  const updateSettings = useOSStore((s) => s.updateSettings);
  const openApp = useOSStore((s) => s.openApp);
  const pushNotification = useOSStore((s) => s.pushNotification);
  const user = useOSStore((s) => s.user);
  const isOnline = useOSStore((s) => s.isOnline);

  const [tabs, setTabs] = useState<BrowserTab[]>([
    {
      id: 'tab-1',
      title: 'Lurax Start',
      url: 'lurax://home',
      kind: 'home',
      history: ['lurax://home'],
      historyIndex: 0,
      viewMode: 'proxy',
    },
  ]);
  const [activeTabId, setActiveTabId] = useState('tab-1');
  const [addressInput, setAddressInput] = useState('');
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [searchResults, setSearchResults] = useState<Record<string, SearchHit[]>>({});
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [readerPages, setReaderPages] = useState<Record<string, ReaderPayload>>({});
  const [readerLoading, setReaderLoading] = useState(false);
  const [readerError, setReaderError] = useState<string | null>(null);
  const [copiedBanner, setCopiedBanner] = useState<string | null>(null);
  const [downloadingUrl, setDownloadingUrl] = useState(false);
  const [lastDownload, setLastDownload] = useState<{
    fileName: string;
    fileId: string;
    appId: AppId;
  } | null>(null);

  useEffect(() => {
    void getAllBookmarks().then(setBookmarks);
  }, []);

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

  const showToast = useCallback((msg: string) => {
    setCopiedBanner(msg);
    window.setTimeout(() => setCopiedBanner(null), 2600);
  }, []);

  const handleDownloadUrl = useCallback(
    async (targetUrl: string, sourceHint = 'Lurax Browser') => {
      if (!isOnline) {
        showToast('Wi-Fi is disabled. Connect to Wi-Fi to download files.');
        return;
      }
      setDownloadingUrl(true);
      try {
        const res = await downloadUrlToVfs(targetUrl, ROOT_FOLDER_IDS.DOWNLOADS, sourceHint);
        setLastDownload({
          fileName: res.node.name,
          fileId: res.node.id,
          appId: res.recommendedApp,
        });
        pushNotification({
          title: 'Download complete',
          message: `${res.node.name} saved to Downloads on your computer.`,
          appId: 'downloads',
          type: 'success',
        });
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Download failed');
      } finally {
        setDownloadingUrl(false);
      }
    },
    [isOnline, pushNotification, showToast]
  );

  const updateTabWithNav = useCallback((raw: string) => {
    const parsed = parseBrowserInput(raw);
    setTabs((prev) =>
      prev.map((t) => {
        if (t.id !== activeTabId) return t;
        const nextHistory = [...t.history.slice(0, t.historyIndex + 1), parsed.targetUrl];
        return {
          ...t,
          url: parsed.targetUrl,
          kind: parsed.kind,
          query: parsed.query,
          title: parsed.title,
          history: nextHistory,
          historyIndex: nextHistory.length - 1,
        };
      })
    );
  }, [activeTabId]);

  useEffect(() => {
    if (payload?.url) {
      updateTabWithNav(payload.url);
    }
  }, [payload?.url, updateTabWithNav]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const data = e.data as { type?: string; url?: string; title?: string } | null;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'lurax-proxy-nav' && typeof data.url === 'string') {
        updateTabWithNav(data.url);
      } else if (data.type === 'lurax-proxy-download' && typeof data.url === 'string') {
        void handleDownloadUrl(data.url, activeTab.title || 'Lurax Browser');
      } else if (data.type === 'lurax-proxy-title' && typeof data.title === 'string') {
        const nextTitle = data.title.trim();
        if (nextTitle) {
          setTabs((prev) =>
            prev.map((t) => (t.id === activeTabId ? { ...t, title: nextTitle } : t))
          );
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [activeTab.title, activeTabId, handleDownloadUrl, updateTabWithNav]);

  useEffect(() => {
    if (activeTab.kind === 'home') {
      setAddressInput('');
    } else if (activeTab.kind === 'search') {
      setAddressInput(activeTab.query ?? '');
    } else {
      setAddressInput(activeTab.url);
    }
  }, [activeTab.id, activeTab.url, activeTab.kind, activeTab.query]);

  // Execute search query when active tab is lurax://search
  useEffect(() => {
    if (activeTab.kind !== 'search' || !activeTab.query) return;
    if (!isOnline) {
      setSearchError('Wi-Fi is turned off. Connect to a Wi-Fi network in Quick Settings to search the web.');
      return;
    }

    const q = activeTab.query;
    let cancelled = false;
    setSearchLoading(true);
    setSearchError(null);

    void (async () => {
      try {
        const res = await fetch(
          `/api/browser/search?q=${encodeURIComponent(q)}&engine=${encodeURIComponent(searchEngine)}`
        );
        let hits: SearchHit[] = [];
        if (res.ok) {
          const data = (await res.json()) as { results?: SearchHit[] };
          hits = data.results ?? [];
        }
        if (hits.length === 0) {
          hits = await fallbackWikipediaSearch(q);
        }
        if (!cancelled) {
          setSearchResults((prev) => ({ ...prev, [activeTab.url]: hits }));
        }
      } catch {
        try {
          const fallback = await fallbackWikipediaSearch(q);
          if (!cancelled) {
            setSearchResults((prev) => ({ ...prev, [activeTab.url]: fallback }));
          }
        } catch {
          if (!cancelled) {
            setSearchError('Unable to reach search providers right now.');
          }
        }
      } finally {
        if (!cancelled) setSearchLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeTab.kind, activeTab.query, activeTab.url, searchEngine, isOnline, reloadNonce]);

  // Fetch Reader & Media extraction for URL tabs
  useEffect(() => {
    if (activeTab.kind !== 'url' || activeTab.viewMode !== 'reader') return;
    if (!isOnline) {
      setReaderError('Wi-Fi is disabled. Enable Wi-Fi in Quick Settings to load webpages.');
      return;
    }

    let cancelled = false;
    setReaderLoading(true);
    setReaderError(null);

    void (async () => {
      try {
        const res = await fetch(`/api/browser/fetch?url=${encodeURIComponent(activeTab.url)}`);
        const data = (await res.json()) as ReaderPayload & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Could not extract page content');
        }
        if (!cancelled) {
          setReaderPages((prev) => ({ ...prev, [activeTab.url]: data }));
          if (data.title) {
            setTabs((prev) =>
              prev.map((t) => (t.id === activeTab.id ? { ...t, title: data.title } : t))
            );
          }
        }
      } catch (err) {
        if (!cancelled) {
          setReaderError(err instanceof Error ? err.message : 'Unable to fetch webpage.');
        }
      } finally {
        if (!cancelled) setReaderLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeTab.id, activeTab.kind, activeTab.url, activeTab.viewMode, isOnline, reloadNonce]);

  const goBack = () => {
    if (activeTab.historyIndex <= 0) return;
    setTabs((prev) =>
      prev.map((t) => {
        if (t.id !== activeTab.id) return t;
        const idx = t.historyIndex - 1;
        const parsed = parseBrowserInput(t.history[idx]);
        return {
          ...t,
          historyIndex: idx,
          url: parsed.targetUrl,
          kind: parsed.kind,
          query: parsed.query,
          title: parsed.title,
        };
      })
    );
  };

  const goForward = () => {
    if (activeTab.historyIndex >= activeTab.history.length - 1) return;
    setTabs((prev) =>
      prev.map((t) => {
        if (t.id !== activeTab.id) return t;
        const idx = t.historyIndex + 1;
        const parsed = parseBrowserInput(t.history[idx]);
        return {
          ...t,
          historyIndex: idx,
          url: parsed.targetUrl,
          kind: parsed.kind,
          query: parsed.query,
          title: parsed.title,
        };
      })
    );
  };

  const addTab = () => {
    const id = `tab-${Date.now()}`;
    setTabs((prev) => [
      ...prev,
      {
        id,
        title: 'Lurax Start',
        url: 'lurax://home',
        kind: 'home',
        history: ['lurax://home'],
        historyIndex: 0,
        viewMode: 'proxy',
      },
    ]);
    setActiveTabId(id);
  };

  const closeTab = (id: string) => {
    if (tabs.length === 1) {
      updateTabWithNav('lurax://home');
      return;
    }
    const remaining = tabs.filter((t) => t.id !== id);
    setTabs(remaining);
    if (activeTabId === id) {
      setActiveTabId(remaining[remaining.length - 1].id);
    }
  };

  const isBookmarked = bookmarks.some((b) => b.url === activeTab.url);

  const toggleBookmark = async () => {
    if (activeTab.kind !== 'url') return;
    const existing = bookmarks.find((b) => b.url === activeTab.url);
    if (existing) {
      await deleteBookmark(existing.id);
      if (!localOnlyMode && user && isOnline) void deleteBookmarkFromCloud(existing.id).catch(() => {});
      setBookmarks((prev) => prev.filter((b) => b.id !== existing.id));
    } else {
      const bm: BookmarkItem = {
        id: `bm_${Date.now()}`,
        title: activeTab.title,
        url: activeTab.url,
        createdAt: Date.now(),
      };
      await putBookmark(bm);
      if (!localOnlyMode && user && isOnline) void syncBookmarkToCloud(bm).catch(() => {});
      setBookmarks((prev) => [bm, ...prev]);
    }
  };

  const handleCopyText = async (text: string, label = 'Text copied to clipboard') => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(label);
    } catch {
      showToast('Clipboard permission blocked by browser');
    }
  };

  const handleCopySelectedPageText = async () => {
    const sel = window.getSelection()?.toString().trim();
    if (sel) {
      await handleCopyText(sel, 'Selected text copied');
      return;
    }
    const page = readerPages[activeTab.url];
    if (page && page.textBlocks.length > 0) {
      await handleCopyText(page.textBlocks.slice(0, 6).join('\n\n'), 'Page excerpt copied');
    }
  };

  const handleSendSelectionToNotes = () => {
    const sel = window.getSelection()?.toString().trim();
    const page = readerPages[activeTab.url];
    const text =
      sel ||
      (page
        ? `# ${page.title}\nSource: ${page.finalUrl}\n\n${page.textBlocks.slice(0, 6).join('\n\n')}`
        : activeTab.url);
    openApp('notes', { initialText: text });
  };

  const handleSaveImageToPictures = async (imageUrl: string, titleHint: string) => {
    try {
      const saved = await importImageFromUrl(ROOT_FOLDER_IDS.PICTURES, imageUrl, titleHint);
      await putDownload({
        id: `dl_${Date.now()}`,
        fileName: saved.name,
        mimeType: saved.mimeType,
        size: saved.size,
        source: 'Lurax Browser',
        vfsId: saved.id,
        createdAt: Date.now(),
      });
      osEventBus.emit('vfs:changed', { reason: 'browser-save-image' });
      showToast(`Saved ${saved.name} to Pictures`);
      pushNotification({
        title: 'Image saved locally',
        message: `${saved.name} added to Pictures on this computer.`,
        appId: 'files',
        type: 'success',
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save image');
    }
  };

  const currentSearchHits = searchResults[activeTab.url] ?? [];
  const currentReader = readerPages[activeTab.url];

  return (
    <div className="h-full flex flex-col bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Tabs Strip */}
      <div className="flex items-center gap-1 px-2 pt-1.5 border-b border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900/90 overflow-x-auto">
        {tabs.map((tab) => (
          <div
            key={tab.id}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-t-lg text-xs max-w-[180px] shrink-0 ${
              tab.id === activeTab.id
                ? 'bg-white dark:bg-slate-950 font-semibold border-x border-t border-slate-200 dark:border-slate-800'
                : 'text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800'
            }`}
          >
            <button
              type="button"
              onClick={() => setActiveTabId(tab.id)}
              className="truncate flex-1 text-left"
            >
              {tab.title}
            </button>
            <button
              type="button"
              aria-label={`Close tab ${tab.title}`}
              onClick={() => closeTab(tab.id)}
              className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ))}
        <button
          type="button"
          aria-label="New Tab"
          onClick={addTab}
          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Navigation Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          updateTabWithNav(addressInput);
        }}
        className="px-2.5 sm:px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-1.5 bg-white dark:bg-slate-950"
      >
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            aria-label="Back"
            disabled={activeTab.historyIndex <= 0}
            onClick={goBack}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Forward"
            disabled={activeTab.historyIndex >= activeTab.history.length - 1}
            onClick={goForward}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Reload"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <RotateCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Home"
            onClick={() => updateTabWithNav('lurax://home')}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Home className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-w-[170px] relative flex items-center">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
          <input
            type="text"
            value={addressInput}
            onChange={(e) => setAddressInput(e.target.value)}
            placeholder="Search anything or enter https://..."
            aria-label="Browser address bar"
            className="w-full pl-8 pr-3 py-1.5 rounded-xl text-xs bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
        </div>

        <select
          aria-label="Search Engine"
          value={searchEngine}
          onChange={(e) =>
            updateSettings({
              searchEngine: e.target.value as SearchEngineId,
            })
          }
          className="px-2 py-1.5 rounded-lg text-xs bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
        >
          <option value="duckduckgo">DuckDuckGo</option>
          <option value="google">Google</option>
          <option value="bing">Bing</option>
          <option value="wikipedia">Wikipedia</option>
        </select>

        {activeTab.kind === 'url' && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={downloadingUrl}
              onClick={() => void handleDownloadUrl(activeTab.url, activeTab.title)}
              title="Download page or file to Downloads folder"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-blue-600/10 text-blue-600 dark:text-blue-400 hover:bg-blue-600/20 disabled:opacity-50"
            >
              <FolderDown className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{downloadingUrl ? 'Saving...' : 'Download'}</span>
            </button>
            <button
              type="button"
              aria-label="Bookmark page"
              onClick={() => void toggleBookmark()}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {isBookmarked ? (
                <BookmarkCheck className="w-4 h-4 text-blue-500" />
              ) : (
                <Bookmark className="w-4 h-4" />
              )}
            </button>
            <a
              href={activeTab.url}
              target="_blank"
              rel="noopener noreferrer"
              title="Open in real browser tab"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden md:inline">External</span>
            </a>
          </div>
        )}
      </form>

      {/* Bookmarks Bar */}
      {bookmarks.length > 0 && (
        <div className="px-3 py-1 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 overflow-x-auto text-xs bg-slate-50/60 dark:bg-slate-900/40">
          {bookmarks.map((bm) => (
            <div key={bm.id} className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => updateTabWithNav(bm.url)}
                className="px-2 py-0.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              >
                {bm.title}
              </button>
              <button
                type="button"
                aria-label={`Remove bookmark ${bm.title}`}
                onClick={async () => {
                  await deleteBookmark(bm.id);
                  if (!localOnlyMode && user && isOnline) {
                    void deleteBookmarkFromCloud(bm.id).catch(() => {});
                  }
                  setBookmarks((prev) => prev.filter((x) => x.id !== bm.id));
                }}
                className="text-slate-400 hover:text-rose-500"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {copiedBanner && (
        <div className="px-3 py-1.5 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-medium border-b border-emerald-500/20">
          {copiedBanner}
        </div>
      )}

      {lastDownload && (
        <div className="px-3 py-1.5 bg-blue-500/10 text-blue-700 dark:text-blue-200 text-xs border-b border-blue-500/20 flex flex-wrap items-center justify-between gap-2">
          <span className="truncate font-medium">
            Saved <span className="font-mono">{lastDownload.fileName}</span> to Downloads
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => openApp(lastDownload.appId, { fileId: lastDownload.fileId })}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-500 text-white font-medium"
            >
              <Play className="w-3 h-3" />
              Open / Run
            </button>
            <button
              type="button"
              onClick={() => openApp('downloads')}
              className="px-2 py-1 rounded-md bg-white/80 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
            >
              Downloads
            </button>
            <button
              type="button"
              aria-label="Dismiss download bar"
              onClick={() => setLastDownload(null)}
              className="p-1 rounded hover:bg-slate-200/60 dark:hover:bg-slate-800"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Viewport */}
      <div className="flex-1 min-h-0 flex flex-col">
        {!isOnline && activeTab.kind !== 'home' ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3">
            <WifiOff className="w-10 h-10 text-amber-500" />
            <h3 className="text-base font-semibold">You are offline</h3>
            <p className="text-xs text-slate-500 max-w-sm">
              Wi-Fi is currently turned off in LuraxOS. Enable Wi-Fi from Quick Settings or System Settings to search and browse websites.
            </p>
            <button
              type="button"
              onClick={() => openApp('settings', { section: 'network' })}
              className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-medium"
            >
              Open Wi-Fi Settings
            </button>
          </div>
        ) : activeTab.kind === 'home' ? (
          <div className="flex-1 overflow-y-auto p-5 sm:p-10 flex flex-col items-center justify-center max-w-2xl mx-auto text-center space-y-6 w-full">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">Lurax Browser</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Search live web queries or open any URL with Reader, Media &amp; Drag-and-Drop extraction.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateTabWithNav(addressInput);
              }}
              className="w-full flex items-center gap-2"
            >
              <input
                type="text"
                value={addressInput}
                onChange={(e) => setAddressInput(e.target.value)}
                placeholder="Search any topic (e.g. quantum computing) or https://..."
                className="flex-1 px-4 py-2.5 rounded-xl text-sm bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium shrink-0"
              >
                Search
              </button>
            </form>

            <div className="w-full space-y-2 text-left">
              <div className="text-xs font-semibold text-slate-500">Quick Reference Pages</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {QUICK_SITES.map((site) => (
                  <button
                    key={site.url}
                    type="button"
                    onClick={() => updateTabWithNav(site.url)}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 text-left transition-colors"
                  >
                    <div className="text-xs font-semibold">{site.title}</div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">{site.url}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 text-left text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1 flex-1 min-w-[200px]">
                <div className="font-semibold text-slate-800 dark:text-slate-100">
                  Built-in Search, Downloads &amp; Drag-and-Drop
                </div>
                <p>
                  Download files or scripts straight into LuraxOS and launch them immediately, or drag images and text snippets onto Desktop, Files, Notes, or Paint.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openApp('downloads')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300/80 dark:hover:bg-slate-700 font-medium shrink-0"
              >
                <FolderDown className="w-3.5 h-3.5 text-blue-500" />
                Downloads Manager
              </button>
            </div>
          </div>
        ) : activeTab.kind === 'search' ? (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-semibold">
                  Results for &ldquo;{activeTab.query}&rdquo;
                </h3>
                <p className="text-[11px] text-slate-500">
                  Drag any card or thumbnail onto Desktop, Files, or Notes to save on your computer.
                </p>
              </div>
              <a
                href={getExternalSearchUrl(searchEngine, activeTab.query ?? '')}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open in {searchEngine}
              </a>
            </div>

            {searchLoading ? (
              <div className="py-12 text-center text-xs text-slate-400">
                Searching web &amp; reference sources...
              </div>
            ) : searchError ? (
              <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-500">
                {searchError}
              </div>
            ) : currentSearchHits.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                No results found. Try a broader query or open externally.
              </div>
            ) : (
              <div className="space-y-3 max-w-3xl">
                {currentSearchHits.map((hit) => (
                  <div
                    key={hit.url}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(
                        'application/x-lurax-clip',
                        JSON.stringify({
                          kind: 'text',
                          title: hit.title,
                          text: `${hit.title}\n${hit.url}\n\n${hit.snippet}`,
                        })
                      );
                      e.dataTransfer.setData('text/plain', `${hit.title} — ${hit.url}\n${hit.snippet}`);
                    }}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/60 transition-colors flex flex-col sm:flex-row gap-3"
                  >
                    {hit.thumbnail && (
                      <div className="shrink-0 flex flex-col items-center gap-1.5">
                        <img
                          src={`/api/browser/image?url=${encodeURIComponent(hit.thumbnail)}`}
                          alt={hit.title}
                          draggable
                          onDragStart={(e) => {
                            e.stopPropagation();
                            e.dataTransfer.setData(
                              'application/x-lurax-clip',
                              JSON.stringify({ kind: 'image', url: hit.thumbnail, title: hit.title })
                            );
                            e.dataTransfer.setData('text/uri-list', hit.thumbnail!);
                          }}
                          className="w-24 h-20 rounded-lg object-cover border border-slate-200 dark:border-slate-700 cursor-grab"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveImageToPictures(hit.thumbnail!, hit.title)}
                          className="text-[10px] text-blue-500 hover:underline inline-flex items-center gap-1"
                        >
                          <Download className="w-3 h-3" />
                          Save Image
                        </button>
                      </div>
                    )}

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center gap-2 text-[11px] text-slate-400">
                        <span className="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-500 font-medium">
                          {hit.source}
                        </span>
                        <span className="truncate">{hit.url}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateTabWithNav(hit.url)}
                        className="text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline text-left block"
                      >
                        {hit.title}
                      </button>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {hit.snippet}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                        <button
                          type="button"
                          onClick={() => updateTabWithNav(hit.url)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 text-white font-medium"
                        >
                          <FileText className="w-3 h-3" />
                          Open Reader
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyText(`${hit.title}\n${hit.url}\n${hit.snippet}`, 'Result copied')
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
                        >
                          <Copy className="w-3 h-3" />
                          Copy Text
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openApp('notes', {
                              initialText: `# ${hit.title}\nSource: ${hit.url}\n\n${hit.snippet}`,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
                        >
                          <StickyNote className="w-3 h-3" />
                          Save to Notes
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="flex-1 flex flex-col min-h-0">
            {/* View Mode Bar */}
            <div className="px-3 py-1.5 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-[11px] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  onClick={() =>
                    setTabs((prev) =>
                      prev.map((t) => (t.id === activeTab.id ? { ...t, viewMode: 'proxy' } : t))
                    )
                  }
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium ${
                    activeTab.viewMode === 'proxy'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <Globe className="w-3 h-3" />
                  Proxy Frame
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setTabs((prev) =>
                      prev.map((t) => (t.id === activeTab.id ? { ...t, viewMode: 'reader' } : t))
                    )
                  }
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium ${
                    activeTab.viewMode === 'reader'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <Layers className="w-3 h-3" />
                  Reader &amp; Media
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setTabs((prev) =>
                      prev.map((t) => (t.id === activeTab.id ? { ...t, viewMode: 'iframe' } : t))
                    )
                  }
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium ${
                    activeTab.viewMode === 'iframe'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  Direct Frame
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                {activeTab.viewMode === 'reader' && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleCopySelectedPageText()}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50"
                    >
                      <Copy className="w-3 h-3" />
                      Copy Text
                    </button>
                    <button
                      type="button"
                      onClick={handleSendSelectionToNotes}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50"
                    >
                      <StickyNote className="w-3 h-3" />
                      Send to Notes
                    </button>
                  </>
                )}
              </div>
            </div>

            {activeTab.viewMode === 'proxy' ? (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="px-3 py-1 bg-blue-500/10 text-blue-700 dark:text-blue-300 text-[11px] flex items-center justify-between gap-2 border-b border-blue-500/15">
                  <span className="truncate">
                    Interactive Web Proxy active — strips frame blocks so websites render &amp; navigate inside LuraxOS.
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setTabs((prev) =>
                        prev.map((t) => (t.id === activeTab.id ? { ...t, viewMode: 'reader' } : t))
                      )
                    }
                    className="px-2 py-0.5 rounded bg-blue-600 text-white shrink-0"
                  >
                    Extract Images &amp; Text
                  </button>
                </div>
                <iframe
                  key={`proxy-${activeTab.id}-${activeTab.url}-${reloadNonce}`}
                  title={activeTab.title}
                  src={`/api/browser/proxy?url=${encodeURIComponent(activeTab.url)}`}
                  sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                  className="w-full flex-1 border-0 bg-white"
                />
              </div>
            ) : activeTab.viewMode === 'iframe' ? (
              <div className="flex-1 flex flex-col min-h-0">
                {currentReader?.iframeBlocked && (
                  <div className="px-3 py-1.5 bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs flex items-center justify-between gap-2">
                    <span>
                      This site sends X-Frame-Options/CSP headers blocking direct iframes. Use Proxy Frame or Reader &amp; Media instead.
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setTabs((prev) =>
                          prev.map((t) => (t.id === activeTab.id ? { ...t, viewMode: 'proxy' } : t))
                        )
                      }
                      className="px-2 py-0.5 rounded bg-amber-600 text-white shrink-0"
                    >
                      Use Proxy Frame
                    </button>
                  </div>
                )}
                <iframe
                  key={`${activeTab.id}-${activeTab.url}-${reloadNonce}`}
                  title={activeTab.title}
                  src={activeTab.url}
                  sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                  className="w-full flex-1 border-0 bg-white"
                />
              </div>
            ) : readerLoading ? (
              <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
                Loading page content &amp; extracting images...
              </div>
            ) : readerError ? (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3">
                <p className="text-xs text-rose-500">{readerError}</p>
                <a
                  href={activeTab.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-medium"
                >
                  Open in External Browser Tab
                </a>
              </div>
            ) : currentReader ? (
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
                <div className="max-w-3xl space-y-2 pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] text-slate-400 truncate">{currentReader.finalUrl}</div>
                  <h1 className="text-xl font-bold">{currentReader.title}</h1>
                  {currentReader.description && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {currentReader.description}
                    </p>
                  )}
                </div>

                {/* Extracted Images (Draggable & Saveable) */}
                {currentReader.images.length > 0 && (
                  <div className="space-y-2.5 max-w-4xl">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      <ImageIcon className="w-4 h-4 text-teal-500" />
                      Extracted Images ({currentReader.images.length}) — Drag to Desktop, Files, or Paint
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                      {currentReader.images.map((img, i) => (
                        <div
                          key={`${img.src}-${i}`}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-900/60 flex flex-col"
                        >
                          <img
                            src={`/api/browser/image?url=${encodeURIComponent(img.src)}`}
                            alt={img.alt}
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData(
                                'application/x-lurax-clip',
                                JSON.stringify({ kind: 'image', url: img.src, title: img.alt || 'web-img' })
                              );
                              e.dataTransfer.setData('text/uri-list', img.src);
                            }}
                            className="w-full h-28 object-cover cursor-grab bg-slate-200 dark:bg-slate-800"
                          />
                          <div className="p-2 flex items-center justify-between gap-1 text-[10px]">
                            <button
                              type="button"
                              onClick={() => void handleSaveImageToPictures(img.src, img.alt || `web_${i}`)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-blue-600 text-white font-medium"
                            >
                              <Download className="w-3 h-3" />
                              Save
                            </button>
                            <button
                              type="button"
                              title="Open in Image Viewer"
                              onClick={() => openApp('image-viewer', { imageUrl: img.src })}
                              className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800"
                            >
                              <ImageIcon className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Edit in Paint"
                              onClick={() => openApp('paint', { imageUrl: img.src })}
                              className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800"
                            >
                              <Brush className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Copy image URL"
                              onClick={() => void handleCopyText(img.src, 'Image URL copied')}
                              className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Extracted Text Paragraphs */}
                <div className="space-y-2.5 max-w-3xl">
                  <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Article Text (Select or drag any paragraph into Notes, Desktop, or Files)
                  </div>
                  {currentReader.textBlocks.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      No readable paragraphs extracted. Try Web Frame or External.
                    </p>
                  ) : (
                    currentReader.textBlocks.map((block, idx) => (
                      <div
                        key={idx}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData(
                            'application/x-lurax-clip',
                            JSON.stringify({
                              kind: 'text',
                              title: currentReader.title,
                              text: block,
                            })
                          );
                          e.dataTransfer.setData('text/plain', block);
                        }}
                        className="group p-3 rounded-xl border border-slate-200/70 dark:border-slate-800/80 hover:border-blue-500/40 bg-white dark:bg-slate-900/30 text-xs leading-relaxed select-text flex items-start justify-between gap-2"
                      >
                        <p className="flex-1">{block}</p>
                        <div className="opacity-70 group-hover:opacity-100 flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            title="Copy paragraph"
                            onClick={() => void handleCopyText(block, 'Paragraph copied')}
                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Send paragraph to Notes"
                            onClick={() => openApp('notes', { initialText: block })}
                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800"
                          >
                            <StickyNote className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Extracted Links */}
                {currentReader.links.length > 0 && (
                  <div className="space-y-2 max-w-3xl pt-2">
                    <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Links on Page
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {currentReader.links.map((lk, idx) => (
                        <div
                          key={`${lk.href}-${idx}`}
                          className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900/40"
                        >
                          <button
                            type="button"
                            onClick={() => updateTabWithNav(lk.href)}
                            className="px-2.5 py-1 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] text-blue-600 dark:text-blue-400 truncate max-w-[200px]"
                          >
                            {lk.text}
                          </button>
                          <button
                            type="button"
                            title={`Download ${lk.text}`}
                            onClick={() => void handleDownloadUrl(lk.href, lk.text)}
                            className="px-1.5 py-1 border-l border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                          >
                            <Download className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
