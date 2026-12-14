import React, { useEffect, useRef, useState } from 'react';
import {
  Brush,
  ChevronLeft,
  ChevronRight,
  Download,
  FolderPlus,
  Maximize,
  RotateCw,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { AppComponentProps } from '../../core/ApplicationManager/appRegistry';
import {
  getAllNodes,
  getNodeDownloadBlob,
  importExternalFiles,
  importImageFromUrl,
  ROOT_FOLDER_IDS,
} from '../../core/FileSystem/vfsDb';
import { osEventBus } from '../../core/EventSystem/eventBus';
import { useOSStore } from '../../stores/useOSStore';

interface ImageEntry {
  id: string;
  name: string;
  src: string;
  rawUrl?: string;
}

export default function ImageViewerApp({ payload }: AppComponentProps) {
  const openApp = useOSStore((s) => s.openApp);
  const pushNotification = useOSStore((s) => s.pushNotification);

  const [images, setImages] = useState<ImageEntry[]>([]);
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [fitScreen, setFitScreen] = useState(true);
  const [rotation, setRotation] = useState(0);
  const [dragHover, setDragHover] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const loadImages = async () => {
      const nodes = await getAllNodes();
      const imgNodes = nodes.filter((n) => n.kind === 'file' && n.mimeType.startsWith('image/'));
      const entries: ImageEntry[] = [];
      for (const n of imgNodes) {
        const blob = getNodeDownloadBlob(n);
        const src = blob ? URL.createObjectURL(blob) : n.dataUrl;
        if (src) entries.push({ id: n.id, name: n.name, src });
      }
      if (payload?.imageUrl) {
        const src = /^https?:\/\//i.test(payload.imageUrl)
          ? `/api/browser/image?url=${encodeURIComponent(payload.imageUrl)}`
          : payload.imageUrl;
        entries.unshift({
          id: `ext_${Date.now()}`,
          name: 'Browser Image',
          src,
          rawUrl: payload.imageUrl,
        });
      }
      setImages(entries);
      if (payload?.fileId && !payload?.imageUrl) {
        const foundIdx = entries.findIndex((i) => i.id === payload.fileId);
        if (foundIdx >= 0) setIndex(foundIdx);
      } else {
        setIndex(0);
      }
    };
    void loadImages();
  }, [payload?.fileId, payload?.imageUrl]);

  const current = images[index] ?? null;

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    const saved = await importExternalFiles(ROOT_FOLDER_IDS.PICTURES, files);
    osEventBus.emit('vfs:changed', { reason: 'image-viewer-import' });
    const added = files.map((file, i) => ({
      id: saved[i]?.id ?? `local_img_${Date.now()}_${i}`,
      name: file.name,
      src: URL.createObjectURL(file),
    }));
    setImages((prev) => [...added, ...prev]);
    setIndex(0);
    setRotation(0);
    setFitScreen(true);
    e.target.value = '';
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragHover(false);
    const files = Array.from(e.dataTransfer.files ?? []).filter((f) => f.type.startsWith('image/'));
    if (files.length > 0) {
      const saved = await importExternalFiles(ROOT_FOLDER_IDS.PICTURES, files);
      osEventBus.emit('vfs:changed', { reason: 'image-viewer-drop' });
      const added = files.map((file, i) => ({
        id: saved[i]?.id ?? `drop_img_${Date.now()}_${i}`,
        name: file.name,
        src: URL.createObjectURL(file),
      }));
      setImages((prev) => [...added, ...prev]);
      setIndex(0);
      return;
    }

    const clipRaw = e.dataTransfer.getData('application/x-lurax-clip');
    if (clipRaw) {
      try {
        const clip = JSON.parse(clipRaw) as { kind: string; url?: string; title?: string };
        if (clip.kind === 'image' && clip.url) {
          setImages((prev) => [
            {
              id: `clip_${Date.now()}`,
              name: clip.title || 'Browser Image',
              src: `/api/browser/image?url=${encodeURIComponent(clip.url!)}`,
              rawUrl: clip.url,
            },
            ...prev,
          ]);
          setIndex(0);
          return;
        }
      } catch {
        // ignore
      }
    }

    const uri = (e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain')).trim();
    if (/^https?:\/\//i.test(uri)) {
      setImages((prev) => [
        {
          id: `url_${Date.now()}`,
          name: 'Web Image',
          src: `/api/browser/image?url=${encodeURIComponent(uri)}`,
          rawUrl: uri,
        },
        ...prev,
      ]);
      setIndex(0);
    }
  };

  const handleSaveToPictures = async () => {
    if (!current) return;
    try {
      const targetUrl = current.rawUrl || current.src;
      const saved = await importImageFromUrl(ROOT_FOLDER_IDS.PICTURES, targetUrl, current.name);
      osEventBus.emit('vfs:changed', { reason: 'image-viewer-save' });
      pushNotification({
        title: 'Saved to Pictures',
        message: `${saved.name} saved locally.`,
        appId: 'files',
        type: 'success',
      });
    } catch {
      pushNotification({
        title: 'Save failed',
        message: 'Could not save this image to Pictures.',
        appId: 'image-viewer',
        type: 'error',
      });
    }
  };

  const handleDownload = () => {
    if (!current) return;
    const a = document.createElement('a');
    a.href = current.src;
    a.download = current.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div className="h-full flex flex-col bg-slate-950 text-slate-100">
      <div className="px-3 py-2 border-b border-slate-800 bg-slate-900 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="font-medium truncate max-w-[180px]">
          {current ? current.name : 'No Image Loaded'}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            aria-label="Zoom Out"
            onClick={() => {
              setFitScreen(false);
              setZoom((z) => Math.max(0.25, Number((z - 0.2).toFixed(2))));
            }}
            className="p-1.5 rounded-lg hover:bg-slate-800"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-[11px] font-mono tabular-nums w-10 text-center">
            {fitScreen ? 'Fit' : `${Math.round(zoom * 100)}%`}
          </span>
          <button
            type="button"
            aria-label="Zoom In"
            onClick={() => {
              setFitScreen(false);
              setZoom((z) => Math.min(3, Number((z + 0.2).toFixed(2))));
            }}
            className="p-1.5 rounded-lg hover:bg-slate-800"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Fit to Screen"
            onClick={() => {
              setFitScreen(true);
              setZoom(1);
            }}
            className="p-1.5 rounded-lg hover:bg-slate-800"
            title="Fit to screen"
          >
            <Maximize className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Rotate Image"
            onClick={() => setRotation((r) => (r + 90) % 360)}
            className="p-1.5 rounded-lg hover:bg-slate-800"
          >
            <RotateCw className="w-4 h-4" />
          </button>
          {current && (
            <>
              <button
                type="button"
                title="Edit in Lurax Paint"
                onClick={() => openApp('paint', { imageUrl: current.rawUrl || current.src })}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-sky-400"
              >
                <Brush className="w-4 h-4" />
              </button>
              <button
                type="button"
                title="Save to Pictures"
                onClick={() => void handleSaveToPictures()}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-emerald-400"
              >
                <FolderPlus className="w-4 h-4" />
              </button>
            </>
          )}
          <button
            type="button"
            aria-label="Download Image"
            disabled={!current}
            onClick={handleDownload}
            className="p-1.5 rounded-lg hover:bg-slate-800 disabled:opacity-40"
          >
            <Download className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white ml-1"
          >
            <Upload className="w-3.5 h-3.5" />
            Open
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => void handleUpload(e)}
          />
        </div>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragHover(true);
        }}
        onDragLeave={() => setDragHover(false)}
        onDrop={(e) => void handleDrop(e)}
        className={`flex-1 relative overflow-auto flex items-center justify-center p-4 transition-colors ${
          dragHover ? 'bg-blue-950/50' : 'bg-slate-950'
        }`}
      >
        {current ? (
          <img
            src={current.src}
            alt={current.name}
            referrerPolicy="no-referrer"
            style={{
              transform: `rotate(${rotation}deg) scale(${fitScreen ? 1 : zoom})`,
              transition: 'transform 150ms ease',
            }}
            className={fitScreen ? 'max-w-full max-h-full object-contain rounded-lg' : 'rounded-lg'}
          />
        ) : (
          <p className="text-xs text-slate-400 text-center">
            Open or drop any image from your computer or Lurax Browser to preview.
          </p>
        )}

        {images.length > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous image"
              onClick={() => {
                setIndex((i) => (i - 1 + images.length) % images.length);
                setRotation(0);
              }}
              className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-slate-900/80 border border-white/15 flex items-center justify-center hover:bg-slate-800"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              aria-label="Next image"
              onClick={() => {
                setIndex((i) => (i + 1) % images.length);
                setRotation(0);
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-slate-900/80 border border-white/15 flex items-center justify-center hover:bg-slate-800"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
