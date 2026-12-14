import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  FileCode2,
  FolderOpen,
  MonitorCog,
  Play,
  PlusCircle,
  Save,
  Sparkles,
  Terminal,
  Upload,
} from 'lucide-react';
import type { AppComponentProps } from '../../core/ApplicationManager/appRegistry';
import { useOSStore } from '../../stores/useOSStore';
import {
  createFolder,
  createTextFile,
  deleteNodesRecursive,
  getAllNodes,
  getNodeById,
  ROOT_FOLDER_IDS,
  saveNodeContent,
} from '../../core/FileSystem/vfsDb';
import { buildBreadcrumbs } from '../../core/FileSystem/vfsLogic';
import { osEventBus } from '../../core/EventSystem/eventBus';
import {
  detectRuntimeLanguage,
  executeBashScript,
  executeBatchScript,
  executeJavaSubset,
  executePythonOffline,
  inspectBinaryBytes,
  loadPyodideRuntime,
  parseDesktopEntry,
  type DesktopEntryMeta,
  type RuntimeLanguage,
  type VfsScriptAdapter,
} from './runtimeEngine';

const TEMPLATES: Record<RuntimeLanguage, { fileName: string; code: string }> = {
  python: {
    fileName: 'hello_lurax.py',
    code: `# Python 3 Script (runs via CPython WASM or Offline Python Engine)\ndef fibonacci(n):\n    a, b = 0, 1\n    seq = []\n    for i in range(n):\n        seq.append(a)\n        a, b = b, a + b\n    return seq\n\nnums = fibonacci(8)\nprint("Fibonacci:", nums)\nprint(f"Sum of 8 terms = {sum(nums)}")\n`,
  },
  java: {
    fileName: 'Main.java',
    code: `public class Main {\n  static int factorial(int n) {\n    if (n <= 1) return 1;\n    return n * factorial(n - 1);\n  }\n\n  public static void main(String[] args) {\n    System.out.println("LuraxOS Java JDK 21 Sandbox");\n    for (int i = 1; i <= 6; i++) {\n      System.out.println("fact(" + i + ") = " + factorial(i));\n    }\n  }\n}\n`,
  },
  bash: {
    fileName: 'system_check.sh',
    code: `#!/bin/bash\n# Linux Bash Script connected to LuraxOS VFS\nHOST="lurax-desktop"\necho "Running Linux check on $HOST for $USER"\nuname -a\npwd\nls\ndate\n`,
  },
  batch: {
    fileName: 'toolkit.bat',
    code: `@echo off\nREM Windows Batch Script for LuraxOS Compat Layer\nset APP_NAME=LuraxToolkit\necho Launching %APP_NAME%...\nver\ndir\npause\n`,
  },
  hta: {
    fileName: 'widget.hta',
    code: `<!DOCTYPE html>\n<html>\n<head><title>Windows HTA Mini App</title>\n<style>body{font-family:system-ui;background:#0f172a;color:#e2e8f0;padding:24px;margin:0}button{background:#3b82f6;color:white;border:0;padding:8px 14px;border-radius:8px;cursor:pointer}</style>\n</head>\n<body>\n  <h2>Lurax Windows HTA App</h2>\n  <p id="msg">Interactive HTML Application running inside sandbox.</p>\n  <button onclick="document.getElementById('msg').textContent='Executed at ' + new Date().toLocaleTimeString()">Run Action</button>\n</body>\n</html>`,
  },
  desktop: {
    fileName: 'lurax_notes.desktop',
    code: `[Desktop Entry]\nType=Application\nName=Lurax Notes Quick Launch\nComment=Open Lurax Notes from Linux Desktop Entry\nExec=notes\nIcon=FileText\n`,
  },
  javascript: {
    fileName: 'script.js',
    code: `const items = [10, 25, 40, 85];\nconsole.log('Lurax JS Runner active');\nconsole.log('Total:', items.reduce((a, b) => a + b, 0));\n`,
  },
  html: {
    fileName: 'mini_app.html',
    code: `<!DOCTYPE html><html><body style="font-family:system-ui;padding:24px;background:#111827;color:#f8fafc"><h2>HTML5 App</h2><p>Running in Lurax App Runner sandbox.</p></body></html>`,
  },
  binary: {
    fileName: 'app.exe',
    code: '',
  },
};

export default function RunnerApp({ payload }: AppComponentProps) {
  const installedPackages = useOSStore((s) => s.settings.installedPackages);
  const isOnline = useOSStore((s) => s.isOnline);
  const openApp = useOSStore((s) => s.openApp);
  const addCustomDesktopLink = useOSStore((s) => s.addCustomDesktopLink);
  const pushNotification = useOSStore((s) => s.pushNotification);
  const user = useOSStore((s) => s.user);

  const initialLang = (payload?.language as RuntimeLanguage) || 'python';
  const [language, setLanguage] = useState<RuntimeLanguage>(initialLang);
  const [fileName, setFileName] = useState(TEMPLATES[initialLang].fileName);
  const [code, setCode] = useState(payload?.initialText ?? TEMPLATES[initialLang].code);
  const [activeFileId, setActiveFileId] = useState<string | null>(payload?.fileId ?? null);
  const [binaryBuffer, setBinaryBuffer] = useState<ArrayBuffer | undefined>(undefined);

  const [usePyodide, setUsePyodide] = useState(true);
  const [running, setRunning] = useState(false);
  const [engineLabel, setEngineLabel] = useState('Ready');
  const [stdout, setStdout] = useState('');
  const [stderr, setStderr] = useState('');
  const [htmlPreview, setHtmlPreview] = useState<string | null>(null);
  const [desktopMeta, setDesktopMeta] = useState<DesktopEntryMeta | null>(null);
  const [durationMs, setDurationMs] = useState<number | null>(null);

  const uploadRef = useRef<HTMLInputElement>(null);

  const loadFromVfsId = useCallback(async (fileId: string) => {
    const node = await getNodeById(fileId);
    if (!node) return;
    const detected = detectRuntimeLanguage(node.name, node.content ?? '');
    setActiveFileId(node.id);
    setFileName(node.name);
    setLanguage(detected);
    if (detected === 'binary' && node.blobData) {
      setBinaryBuffer(node.blobData);
      setCode('');
      setStdout(inspectBinaryBytes(node.name, node.blobData));
      setEngineLabel('Binary Header Inspector');
    } else {
      setBinaryBuffer(undefined);
      setCode(node.content ?? '');
    }
  }, []);

  useEffect(() => {
    if (payload?.fileId) {
      void loadFromVfsId(payload.fileId);
    } else if (payload?.language) {
      const lang = payload.language as RuntimeLanguage;
      if (TEMPLATES[lang]) {
        setLanguage(lang);
        setFileName(TEMPLATES[lang].fileName);
        setCode(payload.initialText ?? TEMPLATES[lang].code);
      }
    }
  }, [payload?.fileId, payload?.language, payload?.initialText, loadFromVfsId]);

  const buildVfsAdapter = useCallback((): VfsScriptAdapter => {
    let curId: string = ROOT_FOLDER_IDS.HOME;
    return {
      cwd: () => '~',
      ls: async () => {
        const all = await getAllNodes();
        return all
          .filter((n) => n.parentId === curId)
          .map((n) => (n.kind === 'folder' ? `${n.name}/` : n.name));
      },
      cd: async (dir) => {
        const all = await getAllNodes();
        if (dir === '~' || dir === '/') {
          curId = ROOT_FOLDER_IDS.HOME;
          return '~';
        }
        const match = all.find(
          (n) => n.parentId === curId && n.kind === 'folder' && n.name.toLowerCase() === dir.toLowerCase()
        );
        if (match) curId = match.id;
        const crumbs = buildBreadcrumbs(all, curId);
        return crumbs.length <= 1 ? '~' : '~/' + crumbs.slice(1).map((c) => c.name).join('/');
      },
      cat: async (name) => {
        const all = await getAllNodes();
        const f = all.find(
          (n) => n.parentId === curId && n.kind === 'file' && n.name.toLowerCase() === name.toLowerCase()
        );
        return f?.content ?? null;
      },
      mkdir: async (name) => {
        await createFolder(curId, name);
        osEventBus.emit('vfs:changed', { reason: 'runner-mkdir' });
      },
      touch: async (name, content = '') => {
        await createTextFile(curId, name, content);
        osEventBus.emit('vfs:changed', { reason: 'runner-touch' });
      },
      rm: async (name) => {
        const all = await getAllNodes();
        const t = all.find((n) => n.parentId === curId && n.name === name && !n.systemLocked);
        if (!t) return false;
        await deleteNodesRecursive([t.id]);
        osEventBus.emit('vfs:changed', { reason: 'runner-rm' });
        return true;
      },
      openApp: (appId, url) => {
        if (url) openApp('browser', { url });
        else openApp(appId as never);
      },
      whoami: () => user?.displayName ?? 'lurax-user',
    };
  }, [openApp, user]);

  const handleRun = async () => {
    setRunning(true);
    setStderr('');
    setHtmlPreview(null);
    setDesktopMeta(null);

    try {
      if (language === 'binary') {
        setEngineLabel('Binary ELF/PE Header Inspector');
        setStdout(inspectBinaryBytes(fileName, binaryBuffer));
        setDurationMs(1);
        return;
      }

      if (language === 'hta' || language === 'html') {
        setEngineLabel(language === 'hta' ? 'Windows HTA Sandbox Frame' : 'HTML5 Web App Frame');
        setHtmlPreview(code);
        setStdout('Rendered inside sandboxed app frame.');
        setDurationMs(2);
        return;
      }

      if (language === 'desktop') {
        const meta = parseDesktopEntry(code);
        setDesktopMeta(meta);
        setEngineLabel('Linux Freedesktop .desktop Parser');
        setStdout(`Parsed entry: ${meta.name}\nExec: ${meta.exec}\nComment: ${meta.comment}`);
        setDurationMs(1);
        return;
      }

      if (language === 'javascript') {
        const t0 = performance.now();
        const logs: string[] = [];
        const mockConsole = {
          log: (...a: unknown[]) => logs.push(a.map(String).join(' ')),
          error: (...a: unknown[]) => logs.push('ERROR: ' + a.map(String).join(' ')),
        };
        const fn = new Function('console', `"use strict";\n${code}`);
        fn(mockConsole);
        setEngineLabel('V8 Browser JS Runtime');
        setStdout(logs.join('\n'));
        setDurationMs(Math.round(performance.now() - t0));
        return;
      }

      if (language === 'java') {
        const res = executeJavaSubset(code);
        setEngineLabel(res.engine);
        setStdout(res.stdout);
        setStderr(res.stderr);
        setDurationMs(res.durationMs);
        return;
      }

      if (language === 'bash') {
        const res = await executeBashScript(code, buildVfsAdapter());
        setEngineLabel(res.engine);
        setStdout(res.stdout);
        setStderr(res.stderr);
        setDurationMs(res.durationMs);
        return;
      }

      if (language === 'batch') {
        const res = await executeBatchScript(code, buildVfsAdapter());
        setEngineLabel(res.engine);
        setStdout(res.stdout);
        setStderr(res.stderr);
        setDurationMs(res.durationMs);
        return;
      }

      // Python 3: try Pyodide WASM when online & enabled, otherwise instant offline engine
      if (language === 'python') {
        if (usePyodide && isOnline && installedPackages.includes('python')) {
          try {
            const t0 = performance.now();
            setEngineLabel('Loading CPython 3.12 WebAssembly...');
            const pyodide = await loadPyodideRuntime();
            const outLines: string[] = [];
            const errLines: string[] = [];
            pyodide.setStdout({ batched: (m) => outLines.push(m) });
            pyodide.setStderr({ batched: (m) => errLines.push(m) });
            await pyodide.runPythonAsync(code);
            setEngineLabel('CPython 3.12 (Pyodide WebAssembly)');
            setStdout(outLines.join('\n'));
            setStderr(errLines.join('\n'));
            setDurationMs(Math.round(performance.now() - t0));
            return;
          } catch {
            // Fall back smoothly to offline engine
          }
        }
        const res = executePythonOffline(code);
        setEngineLabel(res.engine);
        setStdout(res.stdout);
        setStderr(res.stderr);
        setDurationMs(res.durationMs);
      }
    } catch (err) {
      setStderr(err instanceof Error ? err.message : String(err));
    } finally {
      setRunning(false);
    }
  };

  const handleSaveToVfs = async () => {
    if (activeFileId) {
      await saveNodeContent(activeFileId, code);
      osEventBus.emit('vfs:changed', { reason: 'runner-save' });
      pushNotification({
        title: 'Program saved',
        message: `Updated ${fileName} on this computer.`,
        appId: 'runner',
        type: 'success',
      });
      return;
    }
    const created = await createTextFile(ROOT_FOLDER_IDS.DOCUMENTS, fileName, code);
    setActiveFileId(created.id);
    osEventBus.emit('vfs:changed', { reason: 'runner-create' });
    pushNotification({
      title: 'Saved to Documents',
      message: `Saved ${created.name} locally.`,
      appId: 'files',
      type: 'success',
    });
  };

  const handleUploadExternalFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const detected = detectRuntimeLanguage(file.name);
    setFileName(file.name);
    setLanguage(detected);
    setActiveFileId(null);
    if (detected === 'binary') {
      const buf = await file.arrayBuffer();
      setBinaryBuffer(buf);
      setCode('');
      setStdout(inspectBinaryBytes(file.name, buf));
      setEngineLabel('Binary Header Inspector');
    } else {
      const text = await file.text();
      setBinaryBuffer(undefined);
      setCode(text);
    }
    e.target.value = '';
  };

  const switchLanguage = (lang: RuntimeLanguage) => {
    setLanguage(lang);
    setFileName(TEMPLATES[lang].fileName);
    setCode(TEMPLATES[lang].code);
    setActiveFileId(null);
    setBinaryBuffer(undefined);
    setStdout('');
    setStderr('');
    setHtmlPreview(null);
    setDesktopMeta(null);
  };

  return (
    <div className="h-full flex flex-col bg-slate-950 text-slate-100">
      {/* Top Toolbar */}
      <div className="px-3 py-2 border-b border-slate-800 bg-slate-900/90 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <MonitorCog className="w-4 h-4 text-emerald-400" />
          <select
            aria-label="Runtime environment"
            value={language}
            onChange={(e) => switchLanguage(e.target.value as RuntimeLanguage)}
            className="px-2.5 py-1.5 rounded-lg text-xs bg-slate-800 border border-slate-700 font-medium"
          >
            <option value="python">Python 3 (.py)</option>
            <option value="java">Java JDK 21 (.java)</option>
            <option value="bash">Linux Bash (.sh)</option>
            <option value="batch">Windows Batch (.bat)</option>
            <option value="hta">Windows HTA (.hta)</option>
            <option value="desktop">Linux Launcher (.desktop)</option>
            <option value="javascript">JavaScript (.js)</option>
            <option value="html">HTML5 App (.html)</option>
            <option value="binary">Binary Inspector (.exe / ELF)</option>
          </select>

          <input
            type="text"
            value={fileName}
            onChange={(e) => setFileName(e.target.value)}
            aria-label="Script file name"
            className="w-36 sm:w-44 px-2.5 py-1 rounded-lg text-xs font-mono bg-slate-950 border border-slate-700"
          />

          {language === 'python' && (
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={usePyodide}
                onChange={(e) => setUsePyodide(e.target.checked)}
                className="accent-emerald-500"
              />
              Full CPython WASM
            </label>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => uploadRef.current?.click()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs bg-slate-800 hover:bg-slate-700"
          >
            <Upload className="w-3.5 h-3.5" />
            Load External
          </button>
          <input
            ref={uploadRef}
            type="file"
            accept=".py,.java,.sh,.bat,.cmd,.hta,.desktop,.js,.html,.exe,.elf,.bin,.jar"
            onChange={(e) => void handleUploadExternalFile(e)}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => void handleSaveToVfs()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs bg-slate-800 hover:bg-slate-700"
          >
            <Save className="w-3.5 h-3.5" />
            Save
          </button>

          <button
            type="button"
            onClick={() => openApp('store')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs bg-slate-800 hover:bg-slate-700 text-violet-300"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Runtimes
          </button>

          <button
            type="button"
            disabled={running}
            onClick={() => void handleRun()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            {running ? 'Running...' : 'Run App'}
          </button>
        </div>
      </div>

      {/* Main Split: Editor + Execution Console */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row">
        <div className="flex-1 min-h-0 flex flex-col border-b md:border-b-0 md:border-r border-slate-800">
          <div className="px-3 py-1.5 bg-slate-900/50 border-b border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
            <span className="flex items-center gap-1.5">
              <FileCode2 className="w-3.5 h-3.5 text-blue-400" />
              Source / Manifest
            </span>
            <span className="font-mono">
              Installed SDKs: {installedPackages.join(', ')}
            </span>
          </div>
          {language === 'binary' ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3 text-xs text-slate-400">
              <FolderOpen className="w-10 h-10 text-amber-400 opacity-80" />
              <p className="max-w-sm">
                Drop or load a Windows <code className="text-slate-200">.exe</code>, Linux ELF binary, or <code className="text-slate-200">.jar</code> to inspect its magic headers, architecture, and byte signature, or switch to Python/Java/Bash/Batch/HTA above to execute live programs.
              </p>
              <button
                type="button"
                onClick={() => uploadRef.current?.click()}
                className="px-4 py-2 rounded-xl bg-blue-600 text-white font-medium"
              >
                Inspect Binary File
              </button>
            </div>
          ) : (
            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              aria-label="Program source editor"
              className="flex-1 w-full p-3.5 bg-slate-950 text-slate-100 font-mono text-xs leading-relaxed resize-none focus:outline-none"
            />
          )}
        </div>

        <div className="h-56 md:h-auto md:w-[46%] flex flex-col min-h-0 bg-slate-950">
          <div className="px-3 py-1.5 bg-slate-900/50 border-b border-slate-800 flex items-center justify-between text-[11px]">
            <span className="flex items-center gap-1.5 text-slate-300 font-medium">
              <Terminal className="w-3.5 h-3.5 text-emerald-400" />
              {engineLabel}
            </span>
            {durationMs !== null && (
              <span className="text-slate-400 font-mono tabular-nums">{durationMs} ms</span>
            )}
          </div>

          {htmlPreview ? (
            <iframe
              title="App Runner Sandbox"
              sandbox="allow-scripts"
              srcDoc={htmlPreview}
              className="flex-1 w-full bg-white border-0"
            />
          ) : (
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3 font-mono text-xs">
              {desktopMeta && (
                <div className="p-3 rounded-xl border border-slate-800 bg-slate-900 space-y-2 font-sans">
                  <div className="text-sm font-semibold">{desktopMeta.name}</div>
                  <div className="text-xs text-slate-400">{desktopMeta.comment}</div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (desktopMeta.exec) openApp(desktopMeta.exec as never);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium"
                    >
                      Launch Exec ({desktopMeta.exec || 'app'})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        addCustomDesktopLink({
                          label: desktopMeta.name,
                          appId: (desktopMeta.exec as never) || 'runner',
                        });
                        pushNotification({
                          title: 'Desktop shortcut added',
                          message: `Pinned "${desktopMeta.name}" to your Desktop.`,
                          appId: 'runner',
                          type: 'success',
                        });
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      Pin to Desktop
                    </button>
                  </div>
                </div>
              )}

              {stdout && (
                <pre className="whitespace-pre-wrap text-emerald-300 leading-relaxed">{stdout}</pre>
              )}
              {stderr && (
                <pre className="whitespace-pre-wrap text-rose-400 leading-relaxed">{stderr}</pre>
              )}
              {!stdout && !stderr && !desktopMeta && (
                <div className="text-slate-500">
                  Click &ldquo;Run App&rdquo; to execute your program inside LuraxOS.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
