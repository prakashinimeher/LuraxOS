import { useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BootScreen } from './desktop/BootScreen';
import { DesktopEnvironment } from './desktop/Desktop/DesktopEnvironment';
import { auth, isFirebaseConfigured } from './services/firebase/firebaseClient';
import { ensureSeededVfs } from './core/FileSystem/vfsDb';
import { runFullCloudSync } from './services/synchronization/syncService';
import { useOSStore } from './stores/useOSStore';

export default function App() {
  const setAuthState = useOSStore((s) => s.setAuthState);
  const setSyncState = useOSStore((s) => s.setSyncState);
  const updateSettings = useOSStore((s) => s.updateSettings);
  const setOnline = useOSStore((s) => s.setOnline);

  useEffect(() => {
    void ensureSeededVfs();
  }, []);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => {
      setOnline(false);
      setSyncState('offline');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [setOnline, setSyncState]);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthState(true, null);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      if (!fbUser) {
        setAuthState(true, null);
        setSyncState('local');
        return;
      }

      setAuthState(true, {
        uid: fbUser.uid,
        displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Lurax User',
        email: fbUser.email,
        photoURL: fbUser.photoURL,
        emailVerified: fbUser.emailVerified,
      });

      const currentSettings = useOSStore.getState().settings;
      if (
        !currentSettings.localOnlyMode &&
        currentSettings.wifiEnabled &&
        navigator.onLine &&
        fbUser.emailVerified
      ) {
        setSyncState('syncing');
        void runFullCloudSync(currentSettings)
          .then((cloudPrefs) => {
            if (cloudPrefs) {
              updateSettings(cloudPrefs, false);
            }
            setSyncState('synced');
          })
          .catch((err) => {
            setSyncState('error', err instanceof Error ? err.message : 'Cloud sync error');
          });
      } else {
        setSyncState('local');
      }
    });

    return unsubscribe;
  }, [setAuthState, setSyncState, updateSettings]);

  return (
    <ErrorBoundary appName="LuraxOS">
      <div className="w-full h-full overflow-hidden">
        <BootScreen />
        <DesktopEnvironment />
      </div>
    </ErrorBoundary>
  );
}
