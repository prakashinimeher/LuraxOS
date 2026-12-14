import { useState } from 'react';
import { Camera, Download, Save } from 'lucide-react';
import { putDownload, putNode, ROOT_FOLDER_IDS } from '../../core/FileSystem/vfsDb';
import { useOSStore } from '../../stores/useOSStore';
import { osEventBus } from '../../core/EventSystem/eventBus';

export default function ScreenshotApp() {
  const pushNotification = useOSStore((s) => s.pushNotification);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);

  const handleCapture = async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setError('Screen Capture API (getDisplayMedia) is unavailable in this browser context.');
      return;
    }
    setCapturing(true);
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const video = document.createElement('video');
      video.srcObject = stream;
      await video.play();

      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 1280;
      canvas.height = video.videoHeight || 720;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(video, 0, 0, canvas.width, canvas.height);

      stream.getTracks().forEach((t) => t.stop());
      const dataUrl = canvas.toDataURL('image/png');
      setPreviewUrl(dataUrl);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Screen capture permission was denied or cancelled.'
      );
    } finally {
      setCapturing(false);
    }
  };

  const handleSaveToPictures = async () => {
    if (!previewUrl) return;
    const now = Date.now();
    const name = `Screenshot_${new Date(now).toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`;
    await putNode({
      id: `scr_${now}`,
      name,
      parentId: ROOT_FOLDER_IDS.PICTURES,
      kind: 'file',
      mimeType: 'image/png',
      size: Math.round((previewUrl.length * 3) / 4),
      dataUrl: previewUrl,
      createdAt: now,
      updatedAt: now,
    });
    osEventBus.emit('vfs:changed', { reason: 'screenshot-save' });
    pushNotification({
      title: 'Screenshot saved',
      message: `Saved ${name} to Pictures.`,
      appId: 'image-viewer',
      type: 'success',
    });
  };

  const handleDownload = async () => {
    if (!previewUrl) return;
    const name = `LuraxOS_Capture_${Date.now()}.png`;
    const a = document.createElement('a');
    a.href = previewUrl;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    await putDownload({
      id: `dl_${Date.now()}`,
      fileName: name,
      mimeType: 'image/png',
      size: Math.round((previewUrl.length * 3) / 4),
      source: 'Screen Capture',
      dataUrl: previewUrl,
      createdAt: Date.now(),
    });
  };

  return (
    <div className="h-full flex flex-col bg-slate-950 text-slate-100 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">Screen Capture</h2>
          <p className="text-[11px] text-slate-400">
            Requires explicit browser permission to capture a tab, window, or screen.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={capturing}
            onClick={() => void handleCapture()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold disabled:opacity-50"
          >
            <Camera className="w-4 h-4" />
            {capturing ? 'Capturing...' : 'Capture Screen'}
          </button>
          {previewUrl && (
            <>
              <button
                type="button"
                onClick={() => void handleSaveToPictures()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium"
              >
                <Save className="w-3.5 h-3.5" />
                Save to Pictures
              </button>
              <button
                type="button"
                onClick={() => void handleDownload()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
          {error}
        </div>
      )}

      <div className="flex-1 rounded-xl border border-slate-800 bg-slate-900/60 flex items-center justify-center overflow-hidden p-3">
        {previewUrl ? (
          <img
            src={previewUrl}
            alt="Captured screenshot"
            className="max-h-full max-w-full object-contain rounded-lg"
          />
        ) : (
          <div className="text-center text-xs text-slate-400 space-y-2">
            <Camera className="w-8 h-8 mx-auto opacity-40" />
            <p>Click Capture Screen to take a snapshot.</p>
          </div>
        )}
      </div>
    </div>
  );
}
