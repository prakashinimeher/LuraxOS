import React, { useEffect, useRef, useState } from 'react';
import {
  FolderOpen,
  Maximize2,
  Music,
  Pause,
  Play,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AppComponentProps } from '../../core/ApplicationManager/appRegistry';
import { getAllNodes, getNodeDownloadBlob } from '../../core/FileSystem/vfsDb';
import type { VfsNode } from '../../types/os';

interface MediaItem {
  id: string;
  name: string;
  url: string;
  kind: 'audio' | 'video';
}

export default function MediaApp({ payload }: AppComponentProps) {
  const [playlist, setPlaylist] = useState<MediaItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(0.8);
  const [muted, setMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const loadFromVfs = async () => {
      const nodes: VfsNode[] = await getAllNodes();
      const mediaNodes = nodes.filter(
        (n) =>
          n.kind === 'file' &&
          (n.mimeType.startsWith('audio/') || n.mimeType.startsWith('video/'))
      );
      const items: MediaItem[] = [];
      for (const n of mediaNodes) {
        const blob = getNodeDownloadBlob(n);
        const url = blob ? URL.createObjectURL(blob) : n.dataUrl;
        if (url) {
          items.push({
            id: n.id,
            name: n.name,
            url,
            kind: n.mimeType.startsWith('video/') ? 'video' : 'audio',
          });
        }
      }
      setPlaylist(items);
      if (payload?.fileId && items.some((i) => i.id === payload.fileId)) {
        setActiveId(payload.fileId);
      } else if (items.length > 0) {
        setActiveId(items[0].id);
      }
    };
    void loadFromVfs();
  }, [payload?.fileId]);

  const activeItem = playlist.find((i) => i.id === activeId) ?? null;

  const getMediaEl = (): HTMLMediaElement | null =>
    activeItem?.kind === 'video' ? videoRef.current : audioRef.current;

  useEffect(() => {
    const el = getMediaEl();
    if (el) {
      el.volume = volume;
      el.muted = muted;
    }
  }, [volume, muted, activeItem]);

  const handleLocalFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    const added: MediaItem[] = files.map((file, idx) => ({
      id: `local_${Date.now()}_${idx}`,
      name: file.name,
      url: URL.createObjectURL(file),
      kind: file.type.startsWith('video/') ? 'video' : 'audio',
    }));
    setPlaylist((prev) => [...added, ...prev]);
    setActiveId(added[0].id);
    setIsPlaying(false);
    e.target.value = '';
  };

  const togglePlay = async () => {
    const el = getMediaEl();
    if (!el) return;
    if (el.paused) {
      await el.play().catch(() => {});
      setIsPlaying(true);
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const formatTime = (sec: number) => {
    if (!Number.isFinite(sec)) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="h-full flex flex-col bg-slate-950 text-slate-100">
      <div className="px-4 py-2.5 border-b border-slate-800 bg-slate-900 flex items-center justify-between gap-2">
        <div className="text-xs font-semibold truncate">
          {activeItem ? activeItem.name : 'Media Player'}
        </div>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium shrink-0"
        >
          <Upload className="w-3.5 h-3.5" />
          Open Local Media
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*,video/*"
          multiple
          className="hidden"
          onChange={handleLocalFiles}
        />
      </div>

      <div className="flex-1 flex min-h-0">
        {/* Stage */}
        <div className="flex-1 flex flex-col items-center justify-center p-4 relative bg-slate-950">
          {activeItem ? (
            activeItem.kind === 'video' ? (
              <video
                ref={videoRef}
                src={activeItem.url}
                onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
                onEnded={() => setIsPlaying(false)}
                className="max-h-full max-w-full rounded-xl bg-black"
              />
            ) : (
              <div className="flex flex-col items-center gap-4 text-center">
                <div className="w-24 h-24 rounded-3xl bg-pink-500/15 border border-pink-500/30 flex items-center justify-center text-pink-400">
                  <Music className="w-10 h-10" />
                </div>
                <div>
                  <div className="text-sm font-semibold">{activeItem.name}</div>
                  <div className="text-xs text-slate-400 mt-0.5">Audio Track</div>
                </div>
                <audio
                  ref={audioRef}
                  src={activeItem.url}
                  onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                  onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
                  onEnded={() => setIsPlaying(false)}
                />
              </div>
            )
          ) : (
            <div className="text-center space-y-3 text-slate-400">
              <FolderOpen className="w-10 h-10 mx-auto opacity-40" />
              <p className="text-xs">
                Select an audio or video file from your computer to begin playback.
              </p>
            </div>
          )}
        </div>

        {/* Playlist */}
        {playlist.length > 0 && (
          <aside className="hidden sm:flex flex-col w-56 border-l border-slate-800 bg-slate-900/50 p-2 overflow-y-auto">
            <div className="px-2 py-1 text-[11px] font-semibold text-slate-400">Playlist</div>
            <div className="space-y-1">
              {playlist.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveId(item.id);
                    setIsPlaying(false);
                    setCurrentTime(0);
                  }}
                  className={`w-full text-left px-2.5 py-2 rounded-lg text-xs truncate ${
                    item.id === activeId
                      ? 'bg-blue-600/20 text-blue-300 font-medium'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {item.name}
                </button>
              ))}
            </div>
          </aside>
        )}
      </div>

      {/* Controls */}
      <div className="px-4 py-3 border-t border-slate-800 bg-slate-900 space-y-2">
        <div className="flex items-center gap-3 text-xs tabular-nums">
          <span className="text-slate-400 w-10">{formatTime(currentTime)}</span>
          <input
            type="range"
            min={0}
            max={duration || 100}
            value={currentTime}
            aria-label="Seek media position"
            disabled={!activeItem}
            onChange={(e) => {
              const val = Number(e.target.value);
              const el = getMediaEl();
              if (el) el.currentTime = val;
              setCurrentTime(val);
            }}
            className="flex-1 accent-blue-500 cursor-pointer"
          />
          <span className="text-slate-400 w-10 text-right">{formatTime(duration)}</span>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={isPlaying ? 'Pause' : 'Play'}
              disabled={!activeItem}
              onClick={() => void togglePlay()}
              className="w-9 h-9 rounded-full bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center disabled:opacity-40"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={muted ? 'Unmute' : 'Mute'}
              onClick={() => setMuted((m) => !m)}
              className="p-1.5 rounded-lg hover:bg-slate-800"
            >
              {muted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              aria-label="Media volume"
              onChange={(e) => setVolume(Number(e.target.value))}
              className="w-24 accent-blue-500"
            />
            {activeItem?.kind === 'video' && (
              <button
                type="button"
                aria-label="Fullscreen video"
                onClick={() => void videoRef.current?.requestFullscreen?.().catch(() => {})}
                className="p-1.5 rounded-lg hover:bg-slate-800"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
