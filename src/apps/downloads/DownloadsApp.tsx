import { useEffect, useState } from 'react';
import { Download, FolderOpen, Play, Trash2 } from 'lucide-react';
import type { DownloadRecord } from '../../types/os';
import {
  clearDownloads,
  getAllDownloads,
  ROOT_FOLDER_IDS,
} from '../../core/FileSystem/vfsDb';
import { formatBytes } from '../../core/FileSystem/vfsLogic';
import { useOSStore } from '../../stores/useOSStore';
import { osEventBus } from '../../core/EventSystem/eventBus';
import { inferAppForVfsFile } from '../../services/browser/browserDownloadService';

export default function DownloadsApp() {
  const openApp = useOSStore((s) => s.openApp);
  const [records, setRecords] = useState<DownloadRecord[]>([]);

  const load = async () => {
    setRecords(await getAllDownloads());
  };

  useEffect(() => {
    void load();
    return osEventBus.on('vfs:changed', () => {
      void load();
    });
  }, []);

  return (
    <div className="h-full flex flex-col bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h2 className="text-sm font-semibold">Downloads Manager</h2>
          <p className="text-[11px] text-slate-500">
            Files downloaded from the web or exported from LuraxOS applications
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openApp('files', { folderId: ROOT_FOLDER_IDS.DOWNLOADS })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            Open Downloads Folder
          </button>
          {records.length > 0 && (
            <button
              type="button"
              onClick={async () => {
                await clearDownloads();
                setRecords([]);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-rose-500 hover:bg-rose-500/10"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear History
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {records.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 py-12">
            <Download className="w-9 h-9 mb-2 opacity-40" />
            <p className="text-xs font-medium">No downloads recorded yet.</p>
            <p className="text-[11px] mt-1">
              Download files from Lurax Browser or export from Lurax Files to see them here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {records.map((rec) => {
              const targetApp = inferAppForVfsFile(rec.fileName, rec.mimeType);
              return (
                <div key={rec.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold truncate">{rec.fileName}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {rec.source} · {formatBytes(rec.size)} ·{' '}
                      {new Date(rec.createdAt).toLocaleString()}
                    </div>
                  </div>
                  {rec.vfsId && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openApp(targetApp, { fileId: rec.vfsId })}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium"
                      >
                        <Play className="w-3 h-3" />
                        {targetApp === 'runner' ? 'Run' : 'Open'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openApp('files', { folderId: ROOT_FOLDER_IDS.DOWNLOADS })}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium"
                      >
                        Show in Files
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
