import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { AppComponentProps } from '../../core/ApplicationManager/appRegistry';
import { getNodeById, getNodeDownloadBlob } from '../../core/FileSystem/vfsDb';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export default function PdfViewerApp({ payload }: AppComponentProps) {
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [pageNum, setPageNum] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1.2);
  const [fitWidth, setFitWidth] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadPdfFromBytes = useCallback(async (bytes: Uint8Array, name: string) => {
    try {
      setError(null);
      setPdfBytes(bytes);
      setFileName(name);
      const task = pdfjsLib.getDocument({ data: bytes.slice(0) });
      const doc = await task.promise;
      setPdfDoc(doc);
      setNumPages(doc.numPages);
      setPageNum(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse PDF file.');
    }
  }, []);

  useEffect(() => {
    if (!payload?.fileId) return;
    void getNodeById(payload.fileId).then(async (node) => {
      if (!node) return;
      const blob = getNodeDownloadBlob(node);
      if (blob) {
        const buf = await blob.arrayBuffer();
        await loadPdfFromBytes(new Uint8Array(buf), node.name);
      }
    });
  }, [payload?.fileId, loadPdfFromBytes]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;
    void (async () => {
      const page = await pdfDoc.getPage(pageNum);
      if (cancelled || !canvasRef.current) return;

      let effectiveScale = scale;
      if (fitWidth && containerRef.current) {
        const baseViewport = page.getViewport({ scale: 1 });
        const availWidth = Math.max(240, containerRef.current.clientWidth - 40);
        effectiveScale = availWidth / baseViewport.width;
      }

      const viewport = page.getViewport({ scale: effectiveScale });
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    })();
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, pageNum, scale, fitWidth]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    await loadPdfFromBytes(new Uint8Array(buf), file.name);
    e.target.value = '';
  };

  const handleDownload = () => {
    if (!pdfBytes) return;
    const copy = new Uint8Array(pdfBytes.byteLength);
    copy.set(pdfBytes);
    const blob = new Blob([copy.buffer], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName || 'document.pdf';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="h-full flex flex-col bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium"
          >
            <Upload className="w-3.5 h-3.5" />
            Open PDF
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={handleFileChange}
          />
          <span className="font-medium truncate max-w-[160px]">
            {fileName || 'No PDF selected'}
          </span>
        </div>

        {pdfDoc && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Previous page"
              disabled={pageNum <= 1}
              onClick={() => setPageNum((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="tabular-nums font-mono px-1">
              {pageNum} / {numPages}
            </span>
            <button
              type="button"
              aria-label="Next page"
              disabled={pageNum >= numPages}
              onClick={() => setPageNum((p) => Math.min(numPages, p + 1))}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <div className="w-px h-4 bg-slate-300 dark:bg-slate-700 mx-1" />

            <button
              type="button"
              aria-label="Zoom out PDF"
              onClick={() => {
                setFitWidth(false);
                setScale((s) => Math.max(0.5, Number((s - 0.15).toFixed(2))));
              }}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Zoom in PDF"
              onClick={() => {
                setFitWidth(false);
                setScale((s) => Math.min(2.5, Number((s + 0.15).toFixed(2))));
              }}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setFitWidth((v) => !v)}
              className={`px-2 py-1 rounded-lg ${
                fitWidth ? 'bg-blue-600/15 text-blue-600 dark:text-blue-400' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Fit Width
            </button>
            <button
              type="button"
              aria-label="Download PDF"
              onClick={handleDownload}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Download className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      <div
        ref={containerRef}
        className="flex-1 overflow-auto p-4 flex flex-col items-center justify-start"
      >
        {error ? (
          <div className="m-auto text-center text-xs text-rose-500">{error}</div>
        ) : pdfDoc ? (
          <canvas ref={canvasRef} className="shadow-xl rounded bg-white" />
        ) : (
          <div className="m-auto text-center space-y-3 text-slate-400">
            <FileText className="w-10 h-10 mx-auto opacity-40" />
            <p className="text-xs">Select a PDF document from your computer or Lurax Files.</p>
          </div>
        )}
      </div>
    </div>
  );
}
