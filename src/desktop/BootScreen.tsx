import { useEffect } from 'react';
import { LogIn, Power, User } from 'lucide-react';
import { LuraxLogo } from '../components/AppIcon';
import { useOSStore } from '../stores/useOSStore';
import { isFirebaseConfigured, signInWithGoogle } from '../services/firebase/firebaseClient';
import { soundService } from '../services/notifications/soundService';

export function BootScreen() {
  const bootPhase = useOSStore((s) => s.bootPhase);
  const setBootPhase = useOSStore((s) => s.setBootPhase);
  const settings = useOSStore((s) => s.settings);

  useEffect(() => {
    if (bootPhase !== 'booting') return;
    const timer = window.setTimeout(() => {
      soundService.playTone('startup', settings.soundEnabled, settings.soundVolume);
      setBootPhase('ready');
    }, 750);
    return () => window.clearTimeout(timer);
  }, [bootPhase, setBootPhase, settings.soundEnabled, settings.soundVolume]);

  if (bootPhase === 'ready') return null;

  if (bootPhase === 'signed-out') {
    return (
      <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-slate-950 text-slate-100 p-6">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-35"
          style={{ backgroundImage: `url(${settings.wallpaper})` }}
          aria-hidden="true"
        />
        <div className="relative z-10 w-full max-w-sm rounded-2xl border border-white/15 bg-slate-900/85 backdrop-blur-xl p-8 text-center shadow-2xl">
          <div className="flex justify-center mb-4">
            <LuraxLogo className="w-14 h-14" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-white">LuraxOS</h1>
          <p className="text-xs text-slate-400 mt-1 mb-6">Your World. Your Workspace. Your OS.</p>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => setBootPhase('ready')}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors"
            >
              <User className="w-4 h-4" />
              Continue Workspace
            </button>
            {isFirebaseConfigured && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await signInWithGoogle();
                    setBootPhase('ready');
                  } catch {
                    setBootPhase('ready');
                  }
                }}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-slate-200 text-sm font-medium transition-colors"
              >
                <LogIn className="w-4 h-4" />
                Sign in with Google
              </button>
            )}
            <button
              type="button"
              onClick={() => useOSStore.getState().restartOS()}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs text-slate-400 hover:text-slate-200 transition-colors"
            >
              <Power className="w-3.5 h-3.5" />
              Restart System
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-slate-950 text-slate-100 select-none"
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-col items-center gap-5">
        <LuraxLogo className="w-16 h-16" />
        <div className="text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-white">LuraxOS</h1>
          <p className="text-xs text-slate-400 mt-1">
            {bootPhase === 'restarting' ? 'Restarting LuraxOS...' : 'Starting LuraxOS...'}
          </p>
        </div>
        <div className="w-40 h-1 rounded-full bg-slate-800 overflow-hidden mt-1">
          <div
            className="h-full rounded-full animate-pulse"
            style={{
              width: '65%',
              background: 'linear-gradient(90deg, #38bdf8, #3b82f6, #7c3aed)',
            }}
          />
        </div>
      </div>
      <p className="absolute bottom-6 text-xs text-slate-500">LuraxOS 0.1.0 · Yashowant Meher</p>
    </div>
  );
}
