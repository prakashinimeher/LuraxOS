import { useMemo, useState } from 'react';
import {
  Check,
  Cpu,
  Download,
  ExternalLink,
  HardDriveDownload,
  PackageCheck,
  Pin,
  Play,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { APP_CATALOG } from '../../core/ApplicationManager/appRegistry';
import { useOSStore } from '../../stores/useOSStore';
import { AppIcon } from '../../components/AppIcon';
import { createTextFile, putDownload, ROOT_FOLDER_IDS } from '../../core/FileSystem/vfsDb';
import { osEventBus } from '../../core/EventSystem/eventBus';
import type { AppDefinition, AppId } from '../../types/os';

interface RuntimePackage {
  id: string;
  name: string;
  version: string;
  sizeLabel: string;
  category: 'Runtimes & SDKs' | 'Linux & Windows';
  description: string;
  runnerLang: 'python' | 'java' | 'bash' | 'batch';
  sampleFileName: string;
  sampleCode: string;
}

const RUNTIME_PACKAGES: RuntimePackage[] = [
  {
    id: 'python',
    name: 'Python 3.12 Runtime (CPython WASM)',
    version: '3.12.4',
    sizeLabel: '18.5 MB',
    category: 'Runtimes & SDKs',
    description:
      'Execute .py scripts with Pyodide CPython WebAssembly or instant offline Python interpreter.',
    runnerLang: 'python',
    sampleFileName: 'hello_lurax.py',
    sampleCode: `def greet(name):\n    return f"Hello from Python 3.12 on {name}!"\n\nprint(greet("LuraxOS"))\nfor n in range(1, 6):\n    print(f"Square of {n} = {n * n}")\n`,
  },
  {
    id: 'java',
    name: 'Java OpenJDK 21 Sandbox',
    version: '21.0.4',
    sizeLabel: '14.2 MB',
    category: 'Runtimes & SDKs',
    description:
      'Compile and run core Java classes (.java), static methods, loops, and console programs inside Lurax App Runner.',
    runnerLang: 'java',
    sampleFileName: 'LuraxHello.java',
    sampleCode: `public class LuraxHello {\n  public static void main(String[] args) {\n    System.out.println("Java JDK 21 Sandbox Ready!");\n    for (int i = 1; i <= 5; i++) {\n      System.out.println("Count: " + i);\n    }\n  }\n}\n`,
  },
  {
    id: 'linux-utils',
    name: 'Linux Bash, CoreUtils & .desktop Tools',
    version: '5.2.26',
    sizeLabel: '4.8 MB',
    category: 'Linux & Windows',
    description:
      'Run .sh shell scripts, Freedesktop .desktop launchers, neofetch, grep, pipes, and apt/lpkg automation.',
    runnerLang: 'bash',
    sampleFileName: 'linux_status.sh',
    sampleCode: `#!/bin/bash\necho "=== Linux Subsystem Status ==="\nuname -a\nwhoami\npwd\nls\n`,
  },
  {
    id: 'wincompat',
    name: 'Windows Batch (.bat) & HTA App Layer',
    version: '10.0.22631',
    sizeLabel: '3.6 MB',
    category: 'Linux & Windows',
    description:
      'Run Windows .bat/.cmd scripts and interactive .hta HTML desktop applications directly inside LuraxOS.',
    runnerLang: 'batch',
    sampleFileName: 'windows_demo.bat',
    sampleCode: `@echo off\nset ENV=LuraxOS\necho Running Windows Batch Compat on %ENV%\nver\ndir\n`,
  },
];

interface SoftwareKit {
  id: string;
  name: string;
  fileName: string;
  sizeLabel: string;
  category: string;
  description: string;
  mimeType: string;
  content: string;
}

const SOFTWARE_KITS: SoftwareKit[] = [
  {
    id: 'kit-snake-game',
    name: 'Neon Snake Portable (Standalone HTML5 Game)',
    fileName: 'Lurax_Neon_Snake.html',
    sizeLabel: '11 KB',
    category: 'Games',
    description: 'Standalone playable arcade Snake game saved locally to Downloads. Double-click in Files -> Code Preview to play offline.',
    mimeType: 'text/html',
    content: `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Neon Snake</title><style>body{margin:0;background:#020617;color:#e2e8f0;font-family:system-ui;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh}canvas{border:2px solid #22d3ee;border-radius:12px;background:#0f172a}</style></head><body><h3>Neon Snake Portable — Score: <span id="s">0</span></h3><canvas id="c" width="320" height="320"></canvas><p style="font-size:12px;color:#94a3b8">Use Arrow keys</p><script>const ctx=c.getContext('2d');let snake=[{x:8,y:8}],dir={x:1,y:0},food={x:12,y:8},score=0;addEventListener('keydown',e=>{if(e.key==='ArrowUp'&&dir.y!==1)dir={x:0,y:-1};if(e.key==='ArrowDown'&&dir.y!==-1)dir={x:0,y:1};if(e.key==='ArrowLeft'&&dir.x!==1)dir={x:-1,y:0};if(e.key==='ArrowRight'&&dir.x!==-1)dir={x:1,y:0};});setInterval(()=>{const h={x:(snake[0].x+dir.x+16)%16,y:(snake[0].y+dir.y+16)%16};if(snake.some(p=>p.x===h.x&&p.y===h.y)){snake=[{x:8,y:8}];score=0;}else{snake.unshift(h);if(h.x===food.x&&h.y===food.y){score+=10;food={x:Math.floor(Math.random()*16),y:Math.floor(Math.random()*16)};}else snake.pop();}s.textContent=score;ctx.fillStyle='#0f172a';ctx.fillRect(0,0,320,320);ctx.fillStyle='#f43f5e';ctx.fillRect(food.x*20+2,food.y*20+2,16,16);ctx.fillStyle='#22d3ee';snake.forEach(p=>ctx.fillRect(p.x*20+2,p.y*20+2,16,16));},130);</script></body></html>`,
  },
  {
    id: 'kit-web-studio',
    name: 'Lurax HTML5 Mini-App Kit',
    fileName: 'Lurax_Web_Starter_Kit.html',
    sizeLabel: '14 KB',
    category: 'Developer',
    description: 'Standalone single-file HTML5 + CSS3 + JS interactive web app ready to run in Lurax App Runner or Code.',
    mimeType: 'text/html',
    content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><title>Lurax Web Starter Kit</title>
<style>body{font-family:system-ui;background:#0f172a;color:#f8fafc;display:grid;place-items:center;min-height:100vh;margin:0}
.box{padding:2rem;border-radius:1rem;background:#1e293b;border:1px solid #334155;max-width:460px;text-align:center}</style></head>
<body><div class="box"><h1>Lurax HTML5 Mini-App Kit</h1><p>Downloaded from Lurax Store. Open this file in Lurax App Runner or Code!</p></div></body>
</html>`,
  },
  {
    id: 'kit-markdown-pack',
    name: 'Productivity Templates Bundle',
    fileName: 'Lurax_Productivity_Templates.md',
    sizeLabel: '8 KB',
    category: 'Productivity',
    description: 'Ready-to-use sprint planning, daily standup, and project brief Markdown templates.',
    mimeType: 'text/markdown',
    content: `# LuraxOS Productivity Templates\n\n## Daily Plan\n- [ ] Top Priority\n- [ ] Deep Work Block\n- [ ] Inbox & Review\n\n## Project Brief\n### Goal\n### Milestones\n### Risks\n`,
  },
  {
    id: 'kit-shortcut-guide',
    name: 'LuraxOS Linux & Power Handbook',
    fileName: 'LuraxOS_Handbook.md',
    sizeLabel: '7 KB',
    category: 'Utilities',
    description: 'Offline reference manual covering window tiling, Linux Terminal pipes, Python/Java Runner, and Theme Studio.',
    mimeType: 'text/markdown',
    content: `# LuraxOS Power User Handbook\n\n- **Window Snapping**: Tile Left, Tile Right, or Pin Always-on-Top from any titlebar.\n- **App Runner**: Run .py, .java, .sh, .bat, .hta, and .desktop files.\n- **Terminal**: Supports pipes (|), redirection (>), neofetch, apt install, python, and java.\n`,
  },
];

export default function StoreApp() {
  const installedApps = useOSStore((s) => s.settings.installedApps);
  const installedPackages = useOSStore((s) => s.settings.installedPackages);
  const desktopIcons = useOSStore((s) => s.settings.desktopIcons);
  const pinnedApps = useOSStore((s) => s.settings.pinnedApps);
  const installApp = useOSStore((s) => s.installApp);
  const uninstallApp = useOSStore((s) => s.uninstallApp);
  const installPackage = useOSStore((s) => s.installPackage);
  const uninstallPackage = useOSStore((s) => s.uninstallPackage);
  const togglePinApp = useOSStore((s) => s.togglePinApp);
  const toggleDesktopShortcut = useOSStore((s) => s.toggleDesktopShortcut);
  const openApp = useOSStore((s) => s.openApp);
  const pushNotification = useOSStore((s) => s.pushNotification);

  const [category, setCategory] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [selectedApp, setSelectedApp] = useState<AppDefinition | null>(null);
  const [downloading, setDownloading] = useState<Record<string, number>>({});

  const categories = [
    'All',
    'Runtimes & SDKs',
    'Linux & Windows',
    'Games',
    'Developer',
    'System',
    'Productivity',
    'Media',
    'Utilities',
    'Internet',
    'Software Kits',
  ];

  const filteredApps = useMemo(() => {
    if (
      category === 'Software Kits' ||
      category === 'Runtimes & SDKs' ||
      category === 'Linux & Windows'
    ) {
      return [];
    }
    const q = search.trim().toLowerCase();
    return APP_CATALOG.filter((app) => {
      const catMatch = category === 'All' || app.category === category;
      const searchMatch =
        !q || app.name.toLowerCase().includes(q) || app.description.toLowerCase().includes(q);
      return catMatch && searchMatch;
    });
  }, [category, search]);

  const filteredRuntimes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return RUNTIME_PACKAGES.filter((pkg) => {
      const catMatch =
        category === 'All' || category === pkg.category || category === 'Developer';
      const qMatch =
        !q || pkg.name.toLowerCase().includes(q) || pkg.description.toLowerCase().includes(q);
      return catMatch && qMatch;
    });
  }, [category, search]);

  const filteredKits = useMemo(() => {
    if (category !== 'All' && category !== 'Software Kits' && category !== 'Games') return [];
    const q = search.trim().toLowerCase();
    return SOFTWARE_KITS.filter((k) => {
      const catMatch = category !== 'Games' || k.category === 'Games';
      const qMatch =
        !q || k.name.toLowerCase().includes(q) || k.description.toLowerCase().includes(q);
      return catMatch && qMatch;
    });
  }, [category, search]);

  const notInstalledOptional = useMemo(
    () => APP_CATALOG.filter((a) => a.isOptional && !installedApps.includes(a.id)),
    [installedApps]
  );

  const startAppDownload = (app: AppDefinition) => {
    if (downloading[app.id] !== undefined) return;
    setDownloading((prev) => ({ ...prev, [app.id]: 15 }));
    let pct = 15;
    const timer = window.setInterval(async () => {
      pct = Math.min(100, pct + 30);
      setDownloading((prev) => ({ ...prev, [app.id]: pct }));
      if (pct >= 100) {
        window.clearInterval(timer);
        installApp(app.id);
        await putDownload({
          id: `dl_store_${app.id}_${Date.now()}`,
          fileName: `${app.shortName}.luraxapp`,
          mimeType: 'application/x-lurax-package',
          size: 1024 * 180,
          source: 'Lurax Store',
          createdAt: Date.now(),
        });
        setDownloading((prev) => {
          const copy = { ...prev };
          delete copy[app.id];
          return copy;
        });
      }
    }, 90);
  };

  const startRuntimeInstall = (pkg: RuntimePackage) => {
    const dlKey = `pkg_${pkg.id}`;
    if (downloading[dlKey] !== undefined) return;
    setDownloading((prev) => ({ ...prev, [dlKey]: 18 }));
    let pct = 18;
    const timer = window.setInterval(async () => {
      pct = Math.min(100, pct + 28);
      setDownloading((prev) => ({ ...prev, [dlKey]: pct }));
      if (pct >= 100) {
        window.clearInterval(timer);
        installPackage(pkg.id);
        const saved = await createTextFile(
          ROOT_FOLDER_IDS.DOCUMENTS,
          pkg.sampleFileName,
          pkg.sampleCode
        );
        await putDownload({
          id: `dl_runtime_${pkg.id}_${Date.now()}`,
          fileName: pkg.sampleFileName,
          mimeType: 'text/plain',
          size: saved.size,
          source: 'Lurax Store Runtime',
          vfsId: saved.id,
          createdAt: Date.now(),
        });
        osEventBus.emit('vfs:changed', { reason: 'runtime-install' });
        pushNotification({
          title: `${pkg.name} ready`,
          message: `Installed runtime & saved starter file ${saved.name} to Documents.`,
          appId: 'runner',
          type: 'success',
        });
        setDownloading((prev) => {
          const copy = { ...prev };
          delete copy[dlKey];
          return copy;
        });
      }
    }, 95);
  };

  const handleInstallAll = () => {
    notInstalledOptional.forEach((app) => startAppDownload(app));
  };

  const handleDownloadSoftwareKit = async (kit: SoftwareKit) => {
    const saved = await createTextFile(ROOT_FOLDER_IDS.DOWNLOADS, kit.fileName, kit.content);
    await putDownload({
      id: `dl_kit_${kit.id}_${Date.now()}`,
      fileName: saved.name,
      mimeType: kit.mimeType,
      size: saved.size,
      source: 'Lurax Store',
      vfsId: saved.id,
      createdAt: Date.now(),
    });
    osEventBus.emit('vfs:changed', { reason: 'store-kit-download' });

    const blob = new Blob([kit.content], { type: kit.mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = kit.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);

    pushNotification({
      title: 'Software kit downloaded',
      message: `${saved.name} saved to your Downloads folder.`,
      appId: 'downloads',
      type: 'success',
    });
  };

  return (
    <div className="h-full flex flex-col bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-blue-500" />
            Lurax Store — Apps, Runtimes &amp; Games
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Install Python 3, Java JDK, Linux/Windows toolkits, arcade games, and software kits locally
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {notInstalledOptional.length > 0 && (
            <button
              type="button"
              onClick={handleInstallAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium"
            >
              <HardDriveDownload className="w-3.5 h-3.5" />
              Install All ({notInstalledOptional.length})
            </button>
          )}
          <div className="relative flex-1 sm:w-52">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search apps, Python, Java, games..."
              aria-label="Search store applications"
              className="w-full pl-8 pr-3 py-1.5 rounded-xl text-xs bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
            />
          </div>
        </div>
      </div>

      {/* Category Filter */}
      <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center md:flex-wrap gap-1.5 overflow-x-auto shrink-0">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              category === cat
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Catalog Body */}
      <div className="flex-1 flex min-h-0">
        <div className="flex-1 overflow-y-auto p-4 space-y-6">
          {/* External Runtimes & Cross-OS Software Packs */}
          {filteredRuntimes.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <Cpu className="w-4 h-4 text-emerald-500" />
                External Runtimes &amp; Cross-OS Compatibility Packs (Python, Java, Linux, Windows)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredRuntimes.map((pkg) => {
                  const installed = installedPackages.includes(pkg.id);
                  const progress = downloading[`pkg_${pkg.id}`];
                  return (
                    <div
                      key={pkg.id}
                      className="p-3.5 rounded-xl border border-emerald-500/25 bg-emerald-500/5 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold">{pkg.name}</span>
                          <span className="text-[10px] font-mono text-slate-400">
                            v{pkg.version} · {pkg.sizeLabel}
                          </span>
                        </div>
                        <div className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-0.5">
                          {pkg.category}
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1.5">
                          {pkg.description}
                        </p>
                      </div>

                      {progress !== undefined ? (
                        <div className="space-y-1">
                          <div className="flex justify-between text-[10px] text-emerald-500 font-medium">
                            <span>Installing runtime &amp; sample...</span>
                            <span>{progress}%</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 transition-all duration-100"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        </div>
                      ) : installed ? (
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              openApp('runner', {
                                language: pkg.runnerLang,
                                initialText: pkg.sampleCode,
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
                          >
                            <Play className="w-3.5 h-3.5" />
                            Launch in App Runner
                          </button>
                          <button
                            type="button"
                            onClick={() => uninstallPackage(pkg.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs text-rose-500 hover:bg-rose-500/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startRuntimeInstall(pkg)}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Download &amp; Install Runtime
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Built-in & Optional Apps */}
          {filteredApps.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredApps.map((app) => {
                const installed = installedApps.includes(app.id);
                const progress = downloading[app.id];
                const hasDesktop = desktopIcons.some((d) => d.appId === app.id);
                const isPinned = pinnedApps.includes(app.id);
                return (
                  <div
                    key={app.id}
                    className={`p-3.5 rounded-xl border flex flex-col justify-between gap-3 transition-colors ${
                      selectedApp?.id === app.id
                        ? 'border-blue-500 bg-blue-500/5'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedApp(app)}
                      className="flex items-start gap-3 text-left"
                    >
                      <AppIcon appId={app.id} size="md" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{app.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {app.category} · {app.downloadSizeLabel ?? '1.4 MB'}
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 mt-1">
                          {app.description}
                        </p>
                      </div>
                    </button>

                    <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800/70 space-y-2">
                      {progress !== undefined ? (
                        <div className="space-y-1">
                          <div className="flex justify-between text-[10px] text-blue-500 font-medium">
                            <span>Downloading package...</span>
                            <span>{progress}%</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-blue-600 transition-all duration-100"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        </div>
                      ) : installed ? (
                        <div className="flex items-center justify-between gap-1.5 flex-wrap">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openApp(app.id)}
                              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium"
                            >
                              <ExternalLink className="w-3 h-3" />
                              Open
                            </button>
                            <button
                              type="button"
                              title={hasDesktop ? 'Remove Desktop Shortcut' : 'Add to Desktop'}
                              onClick={() => toggleDesktopShortcut(app.id as AppId)}
                              className={`px-2 py-1 rounded-lg text-[11px] border ${
                                hasDesktop
                                  ? 'border-blue-500/40 text-blue-500 bg-blue-500/10'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-500'
                              }`}
                            >
                              {hasDesktop ? 'On Desktop' : '+ Desktop'}
                            </button>
                            <button
                              type="button"
                              title={isPinned ? 'Unpin from Taskbar' : 'Pin to Taskbar'}
                              onClick={() => togglePinApp(app.id)}
                              className={`p-1 rounded-lg ${
                                isPinned ? 'text-blue-500' : 'text-slate-400 hover:text-slate-600'
                              }`}
                            >
                              <Pin className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {app.isOptional ? (
                            <button
                              type="button"
                              onClick={() => uninstallApp(app.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs text-rose-500 hover:bg-rose-500/10"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-500">
                              <Check className="w-3 h-3" />
                              Core
                            </span>
                          )}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startAppDownload(app)}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Download &amp; Install
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Downloadable Offline Software Kits & Portable Games */}
          {filteredKits.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <PackageCheck className="w-4 h-4 text-indigo-500" />
                Offline Software Kits &amp; Portable Games (Saved to Downloads)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredKits.map((kit) => (
                  <div
                    key={kit.id}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold">{kit.name}</span>
                        <span className="text-[10px] font-mono text-slate-400">{kit.sizeLabel}</span>
                      </div>
                      <div className="text-[11px] text-blue-500 mt-0.5">{kit.category}</div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1.5">
                        {kit.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDownloadSoftwareKit(kit)}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 hover:opacity-90 text-white text-xs font-medium"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download Kit ({kit.fileName.split('.').pop()?.toUpperCase()})
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {selectedApp && (
          <aside className="hidden lg:flex flex-col w-64 shrink-0 border-l border-slate-200 dark:border-slate-800 p-4 space-y-4 bg-slate-50/50 dark:bg-slate-900/40">
            <div className="flex items-center gap-3">
              <AppIcon appId={selectedApp.id} size="lg" />
              <div>
                <div className="text-sm font-semibold">{selectedApp.name}</div>
                <div className="text-xs text-slate-500">{selectedApp.category}</div>
              </div>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {selectedApp.description}
            </p>
            <div className="text-[11px] text-slate-500 space-y-1">
              <div>Publisher: LuraxOS Verified</div>
              <div>Version: {selectedApp.version ?? '1.0.0'}</div>
              <div>Package Size: {selectedApp.downloadSizeLabel ?? '1.4 MB'}</div>
              <div>Type: {selectedApp.isOptional ? 'Optional Module' : 'Core System App'}</div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
