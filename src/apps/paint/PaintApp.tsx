import React, { useEffect, useRef, useState } from 'react';
import {
  Brush,
  Circle,
  Download,
  Eraser,
  FolderPlus,
  Minus,
  Redo2,
  Square,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import type { AppComponentProps } from '../../core/ApplicationManager/appRegistry';
import { ROOT_FOLDER_IDS, saveBinaryFile } from '../../core/FileSystem/vfsDb';
import { osEventBus } from '../../core/EventSystem/eventBus';
import { useOSStore } from '../../stores/useOSStore';

type ToolMode = 'brush' | 'eraser' | 'line' | 'rect' | 'circle';

const SWATCHES = [
  '#0f172a',
  '#ffffff',
  '#3b82f6',
  '#6366f1',
  '#06b6d4',
  '#10b981',
  '#f59e0b',
  '#f43f5e',
  '#a855f7',
];

export default function PaintApp({ payload }: AppComponentProps) {
  const pushNotification = useOSStore((s) => s.pushNotification);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const snapshotRef = useRef<ImageData | null>(null);
  const startPtRef = useRef<{ x: number; y: number } | null>(null);
  const drawingRef = useRef(false);

  const [tool, setTool] = useState<ToolMode>('brush');
  const [color, setColor] = useState('#3b82f6');
  const [strokeWidth, setStrokeWidth] = useState(4);
  const [undoStack, setUndoStack] = useState<ImageData[]>([]);
  const [redoStack, setRedoStack] = useState<ImageData[]>([]);
  const [dragHover, setDragHover] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (payload?.imageUrl) {
      drawImageSrc(payload.imageUrl);
    }
  }, [payload?.imageUrl]);

  const pushHistory = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
    setUndoStack((prev) => [...prev.slice(-19), snap]);
    setRedoStack([]);
  };

  const drawImageSrc = (src: string) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      pushHistory();
      const ratio = Math.min(canvas.width / img.width, canvas.height / img.height, 1);
      const w = img.width * ratio;
      const h = img.height * ratio;
      ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
    };
    img.src = /^https?:\/\//i.test(src) ? `/api/browser/image?url=${encodeURIComponent(src)}` : src;
  };

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    pushHistory();
    drawingRef.current = true;
    const pt = getCoords(e);
    startPtRef.current = pt;
    snapshotRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);
    e.currentTarget.setPointerCapture(e.pointerId);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = strokeWidth;
    ctx.strokeStyle = tool === 'eraser' ? '#ffffff' : color;

    if (tool === 'brush' || tool === 'eraser') {
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.lineTo(pt.x + 0.01, pt.y + 0.01);
      ctx.stroke();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !startPtRef.current) return;

    const pt = getCoords(e);
    if (tool === 'brush' || tool === 'eraser') {
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      return;
    }

    if (snapshotRef.current) {
      ctx.putImageData(snapshotRef.current, 0, 0);
    }
    ctx.beginPath();
    const s = startPtRef.current;
    if (tool === 'line') {
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(pt.x, pt.y);
    } else if (tool === 'rect') {
      ctx.rect(s.x, s.y, pt.x - s.x, pt.y - s.y);
    } else if (tool === 'circle') {
      const r = Math.hypot(pt.x - s.x, pt.y - s.y);
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
    }
    ctx.stroke();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
    startPtRef.current = null;
    snapshotRef.current = null;
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || undoStack.length === 0) return;
    const current = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const prev = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, current]);
    setUndoStack((u) => u.slice(0, -1));
    ctx.putImageData(prev, 0, 0);
  };

  const handleRedo = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || redoStack.length === 0) return;
    const current = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const next = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, current]);
    setRedoStack((r) => r.slice(0, -1));
    ctx.putImageData(next, 0, 0);
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    pushHistory();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  const handleSaveToPictures = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      const saved = await saveBinaryFile(
        ROOT_FOLDER_IDS.PICTURES,
        `Sketch_${new Date().toISOString().slice(11, 19).replace(/:/g, '-')}.png`,
        blob
      );
      osEventBus.emit('vfs:changed', { reason: 'paint-save' });
      pushNotification({
        title: 'Artwork saved',
        message: `Saved ${saved.name} to Pictures.`,
        appId: 'files',
        type: 'success',
      });
    }, 'image/png');
  };

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `lurax-sketch-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragHover(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      drawImageSrc(URL.createObjectURL(file));
      return;
    }
    const url = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain');
    if (url && /^https?:\/\//i.test(url.trim())) {
      drawImageSrc(url.trim());
    }
  };

  const tools: { id: ToolMode; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'brush', label: 'Brush', icon: Brush },
    { id: 'eraser', label: 'Eraser', icon: Eraser },
    { id: 'line', label: 'Line', icon: Minus },
    { id: 'rect', label: 'Rectangle', icon: Square },
    { id: 'circle', label: 'Circle', icon: Circle },
  ];

  return (
    <div className="h-full flex flex-col bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Toolbar */}
      <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1">
          {tools.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                aria-label={t.label}
                title={t.label}
                onClick={() => setTool(t.id)}
                className={`p-1.5 rounded-lg transition-colors ${
                  tool === t.id
                    ? 'bg-blue-600 text-white'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
              </button>
            );
          })}

          <div className="w-px h-4 bg-slate-300 dark:bg-slate-700 mx-1" />

          <div className="flex items-center gap-1">
            {SWATCHES.map((sw) => (
              <button
                key={sw}
                type="button"
                aria-label={`Color ${sw}`}
                onClick={() => {
                  setColor(sw);
                  if (tool === 'eraser') setTool('brush');
                }}
                className={`w-5 h-5 rounded-full border border-slate-300 dark:border-slate-700 ${
                  color === sw ? 'ring-2 ring-blue-500 scale-110' : ''
                }`}
                style={{ backgroundColor: sw }}
              />
            ))}
            <input
              type="color"
              aria-label="Custom color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
            />
          </div>

          <div className="flex items-center gap-1.5 ml-1">
            <span className="text-[11px] text-slate-400">Size</span>
            <input
              type="range"
              min={1}
              max={28}
              value={strokeWidth}
              aria-label="Brush size"
              onChange={(e) => setStrokeWidth(Number(e.target.value))}
              className="w-16 accent-blue-600"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            aria-label="Undo"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Redo"
            disabled={redoStack.length === 0}
            onClick={handleRedo}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Clear canvas"
            onClick={handleClear}
            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
          >
            <Upload className="w-3.5 h-3.5" />
            Import
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) drawImageSrc(URL.createObjectURL(f));
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={handleSaveToPictures}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            Save to Pictures
          </button>
          <button
            type="button"
            aria-label="Download PNG"
            onClick={handleDownloadPng}
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
          >
            <Download className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Canvas Stage */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragHover(true);
        }}
        onDragLeave={() => setDragHover(false)}
        onDrop={handleDrop}
        className={`flex-1 overflow-auto p-4 flex items-center justify-center transition-colors ${
          dragHover ? 'bg-blue-500/15' : ''
        }`}
      >
        <canvas
          ref={canvasRef}
          width={960}
          height={600}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          className="max-w-full max-h-full rounded-xl shadow-lg bg-white border border-slate-200 dark:border-slate-800 cursor-crosshair touch-none"
        />
      </div>
    </div>
  );
}
