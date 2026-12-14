import { useEffect, useRef, useState } from 'react';
import { Download, FolderPlus, Mic, Play, Square } from 'lucide-react';
import { ROOT_FOLDER_IDS, saveBinaryFile } from '../../core/FileSystem/vfsDb';
import { osEventBus } from '../../core/EventSystem/eventBus';
import { useOSStore } from '../../stores/useOSStore';

export default function RecorderApp() {
  const pushNotification = useOSStore((s) => s.pushNotification);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    if (!recording) return;
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [recording]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      void audioCtxRef.current?.close();
    };
  }, []);

  const startRecording = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const mr = new MediaRecorder(stream);
      recorderRef.current = mr;

      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
        setAudioBlob(blob);
        setAudioUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };

      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const draw = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const c2d = canvas.getContext('2d');
        if (!c2d) return;
        analyser.getByteFrequencyData(data);
        c2d.clearRect(0, 0, canvas.width, canvas.height);
        const barW = canvas.width / data.length;
        for (let i = 0; i < data.length; i++) {
          const h = (data[i] / 255) * canvas.height;
          c2d.fillStyle = '#38bdf8';
          c2d.fillRect(i * barW, canvas.height - h, Math.max(2, barW - 2), h);
        }
        rafRef.current = requestAnimationFrame(draw);
      };
      draw();

      mr.start();
      setSeconds(0);
      setRecording(true);
    } catch {
      setError('Microphone permission is required to record audio.');
    }
  };

  const stopRecording = () => {
    recorderRef.current?.stop();
    setRecording(false);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
  };

  const handleSaveToMusic = async () => {
    if (!audioBlob) return;
    const saved = await saveBinaryFile(
      ROOT_FOLDER_IDS.MUSIC,
      `Recording_${new Date().toISOString().slice(11, 19).replace(/:/g, '-')}.webm`,
      audioBlob
    );
    osEventBus.emit('vfs:changed', { reason: 'recorder-save' });
    pushNotification({
      title: 'Recording saved',
      message: `Saved ${saved.name} to Music.`,
      appId: 'media',
      type: 'success',
    });
  };

  const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');

  return (
    <div className="h-full flex flex-col items-center justify-center bg-slate-950 text-slate-100 p-6 space-y-6">
      <div className="text-center space-y-1">
        <h2 className="text-base font-semibold">Voice & Audio Studio</h2>
        <p className="text-xs text-slate-400">Record microphone clips directly to your computer.</p>
      </div>

      <canvas
        ref={canvasRef}
        width={420}
        height={96}
        className="w-full max-w-md h-24 rounded-xl bg-slate-900 border border-slate-800"
      />

      <div className="text-3xl font-mono font-semibold tabular-nums">
        {mins}:{secs}
      </div>

      <div className="flex items-center gap-3">
        {!recording ? (
          <button
            type="button"
            onClick={startRecording}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
          >
            <Mic className="w-4 h-4" />
            Start Recording
          </button>
        ) : (
          <button
            type="button"
            onClick={stopRecording}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold"
          >
            <Square className="w-4 h-4" />
            Stop
          </button>
        )}
      </div>

      {error && <p className="text-xs text-rose-400 text-center">{error}</p>}

      {audioUrl && (
        <div className="w-full max-w-md p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <Play className="w-3.5 h-3.5 text-emerald-400" />
            Latest Recording
          </div>
          <audio controls src={audioUrl} className="w-full" />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSaveToMusic}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              Save to Music
            </button>
            <a
              href={audioUrl}
              download={`recording-${Date.now()}.webm`}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium"
            >
              <Download className="w-3.5 h-3.5" />
              Download
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
