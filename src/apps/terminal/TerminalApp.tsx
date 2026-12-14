import React, { useEffect, useRef, useState } from 'react';
import {
  copyNodes,
  createFolder,
  createTextFile,
  deleteNodesRecursive,
  getAllNodes,
  moveNodes,
  renameNode,
  ROOT_FOLDER_IDS,
  saveNodeContent,
} from '../../core/FileSystem/vfsDb';
import { buildBreadcrumbs, collectDescendantIds, formatBytes } from '../../core/FileSystem/vfsLogic';
import { osEventBus } from '../../core/EventSystem/eventBus';
import { useOSStore } from '../../stores/useOSStore';
import { APP_CATALOG } from '../../core/ApplicationManager/appRegistry';
import { evaluateExpression } from '../calculator/calcEngine';
import {
  executeBashScript,
  executeBatchScript,
  executeJavaSubset,
  executePythonOffline,
  type VfsScriptAdapter,
} from '../runner/runtimeEngine';
import {
  diffTextLines,
  formatHexDump,
  parseDosColorAttr,
  primeFactors,
  renderCalendarMonth,
  renderDosDirRecursive,
  renderVfsTree,
  runTextTransform,
  type TerminalColorScheme,
} from './terminalLogic';
import { getLocalNetworkSnapshot } from '../../services/network/localNetworkInfo';
import { downloadUrlToVfs } from '../../services/browser/browserDownloadService';
import type { AppId, VfsNode } from '../../types/os';

interface TermLine {
  id: string;
  text: string;
  kind: 'cmd' | 'out' | 'err' | 'accent';
}

const KNOWN_COMMANDS = [
  'help', 'man', 'which', 'clear', 'cls', 'color', 'ver', 'ls', 'll', 'la', 'dir', 'tree',
  'pwd', 'cd', 'cat', 'type', 'head', 'tail', 'grep', 'find', 'wc', 'sort', 'uniq', 'diff',
  'sed', 'awk', 'tr', 'cut', 'mkdir', 'md', 'touch', 'cp', 'copy', 'mv', 'move', 'ren',
  'rm', 'del', 'chmod', 'chown', 'stat', 'du', 'df', 'tar', 'zip', 'unzip', 'base64',
  'sha256sum', 'xxd', 'hexdump', 'echo', 'env', 'export', 'alias', 'history', 'calc',
  'factor', 'seq', 'cal', 'date', 'open', 'python', 'python3', 'java', 'bash', 'sh', 'bat',
  'apt', 'lpkg', 'neofetch', 'uname', 'whoami', 'hostname', 'uptime', 'free', 'top', 'htop',
  'ps', 'tasklist', 'kill', 'taskkill', 'systeminfo', 'ip', 'ifconfig', 'ipconfig', 'netstat',
  'nslookup', 'dig', 'ping', 'curl', 'wget',
];

const MAN_PAGES: Record<string, string> = {
  dir: 'DIR [/S] — Lists directory contents. Use "dir /s" or "dir/s" for recursive listing.',
  color: 'COLOR [attr] — Changes terminal colors (e.g. "color a", "color 0a", "color 1f", "color reset").',
  ip: 'IP / IFCONFIG / IPCONFIG — Displays real local client IP, WebRTC local candidate, Wi-Fi adapter & DNS.',
  nslookup: 'NSLOOKUP <domain> — Queries real public DNS A/AAAA records for a hostname.',
  wget: 'WGET <https://url> — Downloads a web file or script directly into your current VFS folder.',
  sha256sum: 'SHA256SUM <file|text> — Computes SHA-256 checksum via Web Crypto.',
  xxd: 'XXD <file> — Renders hexadecimal + ASCII dump of a file.',
  chmod: 'CHMOD <mode> <file> — Updates POSIX permission bits (e.g. chmod 755 script.sh).',
};

export default function TerminalApp() {
  const openApp = useOSStore((s) => s.openApp);
  const closeWindow = useOSStore((s) => s.closeWindow);
  const windows = useOSStore((s) => s.windows);
  const settings = useOSStore((s) => s.settings);
  const installApp = useOSStore((s) => s.installApp);
  const uninstallApp = useOSStore((s) => s.uninstallApp);
  const installPackage = useOSStore((s) => s.installPackage);
  const uninstallPackage = useOSStore((s) => s.uninstallPackage);
  const user = useOSStore((s) => s.user);
  const isOnline = useOSStore((s) => s.isOnline);

  const [bootTime] = useState(() => Date.now());
  const [cwdId, setCwdId] = useState<string>(ROOT_FOLDER_IDS.HOME);
  const [cwdPath, setCwdPath] = useState<string>('~');
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [histIdx, setHistIdx] = useState(-1);
  const [termColor, setTermColor] = useState<TerminalColorScheme>({
    bg: '#020617',
    fg: '#e2e8f0',
    label: 'Default',
  });
  const [envVars, setEnvVars] = useState<Record<string, string>>({
    SHELL: '/bin/bash',
    TERM: 'xterm-256color',
    HOME: '/Home',
    PATH: '/usr/local/bin:/usr/bin:/bin',
    LANG: 'en_US.UTF-8',
  });
  const [aliases, setAliases] = useState<Record<string, string>>({
    ll: 'ls -l',
    cls: 'clear',
  });
  const [posixModes, setPosixModes] = useState<Record<string, string>>({});
  const [posixOwners, setPosixOwners] = useState<Record<string, string>>({});

  const [lines, setLines] = useState<TermLine[]>([
    {
      id: 'init-1',
      text: 'LuraxOS GNU/Linux + CMD Shell v2.5 — Full POSIX & DOS commands, real IP/DNS, pipes (|), > redirection, python3, java, bash.',
      kind: 'accent',
    },
    {
      id: 'init-2',
      text: 'Type "help", "neofetch", "ipconfig", "dir /s", or "color a" to try.',
      kind: 'out',
    },
  ]);

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [lines]);

  const appendLine = (text: string, kind: TermLine['kind'] = 'out') => {
    if (!text) return;
    setLines((prev) => [...prev, { id: `${Date.now()}_${Math.random()}`, text, kind }]);
  };

  const makeScriptAdapter = (activeCwdId: string): VfsScriptAdapter => {
    const cur = activeCwdId;
    return {
      cwd: () => cwdPath,
      ls: async () => {
        const all = await getAllNodes();
        return all
          .filter((n) => n.parentId === cur)
          .map((n) => (n.kind === 'folder' ? `${n.name}/` : n.name));
      },
      cd: async (dir) => dir,
      cat: async (name) => {
        const all = await getAllNodes();
        const found = all.find(
          (n) => n.parentId === cur && n.kind === 'file' && n.name.toLowerCase() === name.toLowerCase()
        );
        return found?.content ?? null;
      },
      mkdir: async (name) => {
        await createFolder(cur, name);
        osEventBus.emit('vfs:changed', { reason: 'terminal-bash-mkdir' });
      },
      touch: async (name, content = '') => {
        await createTextFile(cur, name, content);
        osEventBus.emit('vfs:changed', { reason: 'terminal-bash-touch' });
      },
      rm: async (name) => {
        const all = await getAllNodes();
        const t = all.find((n) => n.parentId === cur && n.name === name && !n.systemLocked);
        if (!t) return false;
        await deleteNodesRecursive([t.id]);
        osEventBus.emit('vfs:changed', { reason: 'terminal-bash-rm' });
        return true;
      },
      openApp: (id, url) => {
        if (url) openApp('browser', { url });
        else openApp(id as AppId);
      },
      whoami: () => user?.displayName ?? 'lurax',
    };
  };

  const executeSingleCommand = async (
    rawSeg: string,
    stdin: string | null,
    allNodes: VfsNode[]
  ): Promise<{ output: string; isError?: boolean; clear?: boolean }> => {
    let normalizedSeg = rawSeg.trim().replace(/^dir\/([a-z]+)/i, 'dir /$1');
    const firstWord = (normalizedSeg.split(/\s+/)[0] ?? '').toLowerCase();
    if (aliases[firstWord] && firstWord !== 'll' && firstWord !== 'cls') {
      normalizedSeg = `${aliases[firstWord]} ${normalizedSeg.slice(firstWord.length)}`.trim();
    }

    const parts = normalizedSeg.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) ?? [];
    const cmd = (parts[0] ?? '').toLowerCase();
    const args = parts.slice(1).map((a) => a.replace(/^["']|["']$/g, ''));
    const curChildren = allNodes.filter((n) => n.parentId === cwdId);

    const findChild = (name?: string, kind?: 'file' | 'folder') => {
      if (!name) return undefined;
      return curChildren.find(
        (n) => (!kind || n.kind === kind) && n.name.toLowerCase() === name.toLowerCase()
      );
    };

    const readTextSource = (argName?: string): string | null => {
      if (stdin !== null && !argName) return stdin;
      if (!argName) return null;
      return findChild(argName, 'file')?.content ?? null;
    };

    switch (cmd) {
      case 'help':
        return {
          output: [
            'LuraxOS Linux + DOS Command Suite:',
            '  Files:     ls, ll, la, dir [/s], tree, pwd, cd, cat/type, head, tail, grep, find, wc, stat, du',
            '  File Ops:  mkdir/md, touch, cp/copy, mv/move/ren, rm/del, chmod, chown, tar, zip, unzip',
            '  Filters:   sort, uniq, diff, sed, awk, tr, cut, base64, sha256sum, xxd/hexdump',
            '  Shell:     color <0a|a|1f|reset>, clear/cls, env, export K=V, alias K=V, history, man <cmd>, which',
            '  System:    neofetch, uname -a, ver, systeminfo, whoami, hostname, uptime, free, top/htop, df, ps/tasklist, kill/taskkill',
            '  Network:   ip/ifconfig/ipconfig, netstat, nslookup/dig <domain>, ping <host>, curl <url>, wget <url>',
            '  Runners:   python3 <file|-c "code">, java <file>, bash <file>, bat <file>, apt/lpkg, open <app>, calc, factor, cal, seq',
          ].join('\n'),
        };

      case 'man': {
        const topic = (args[0] ?? '').toLowerCase();
        if (!topic) return { output: 'Usage: man <command>', isError: true };
        return {
          output: MAN_PAGES[topic] || `${topic.toUpperCase()}(1) — Built-in LuraxOS command. Run "help" for usage.`,
        };
      }

      case 'which':
        if (!args[0]) return { output: 'Usage: which <cmd>', isError: true };
        return {
          output: KNOWN_COMMANDS.includes(args[0].toLowerCase())
            ? `/usr/bin/${args[0].toLowerCase()}`
            : `${args[0]} not found`,
          isError: !KNOWN_COMMANDS.includes(args[0].toLowerCase()),
        };

      case 'clear':
      case 'cls':
        return { output: '', clear: true };

      case 'color': {
        const scheme = parseDosColorAttr(args[0]);
        if (!scheme) {
          return {
            output: 'Invalid color attribute. Try: color a, color 0a, color 0b, color 0e, color 1f, color f0, or color reset.',
            isError: true,
          };
        }
        setTermColor(scheme);
        return { output: `Terminal color set to ${scheme.label}` };
      }

      case 'ver':
        return { output: 'LuraxOS Shell [Version 0.1.0.2500] (Web Kernel 6.8.0-lurax)' };

      case 'pwd': {
        const crumbs = buildBreadcrumbs(allNodes, cwdId);
        return { output: '/' + crumbs.map((c) => c.name).join('/') };
      }

      case 'dir': {
        const recursive = args.some((a) => a.toLowerCase() === '/s' || a.toLowerCase() === '-s');
        const crumbs = buildBreadcrumbs(allNodes, cwdId);
        const winPath = 'C:\\' + crumbs.map((c) => c.name).join('\\');
        if (recursive) {
          return { output: renderDosDirRecursive(allNodes, cwdId, winPath).output };
        }
        const rows = curChildren.map((c) => {
          const dt = new Date(c.updatedAt).toISOString().slice(0, 16).replace('T', '  ');
          return c.kind === 'folder'
            ? `${dt}    <DIR>          ${c.name}`
            : `${dt}    ${String(c.size).padStart(14, ' ')} ${c.name}`;
        });
        return {
          output: [` Directory of ${winPath}\n`, ...(rows.length ? rows : ['(empty)'])].join('\n'),
        };
      }

      case 'tree': {
        const target = args[0] ? findChild(args[0], 'folder') : undefined;
        if (args[0] && !target) return { output: `tree: directory not found: ${args[0]}`, isError: true };
        return { output: renderVfsTree(allNodes, target ? target.id : cwdId, target?.name || cwdPath) };
      }

      case 'ls':
      case 'll':
      case 'la': {
        if (curChildren.length === 0) return { output: '(empty directory)' };
        if (cmd === 'll' || args.includes('-l') || args.includes('-la')) {
          return {
            output: curChildren
              .map((c) => {
                const defaultPerm = c.kind === 'folder' ? 'drwxr-xr-x' : '-rw-r--r--';
                const perm = posixModes[c.id] || defaultPerm;
                const owner = posixOwners[c.id] || 'lurax';
                const size = c.kind === 'folder' ? '   4096' : String(c.size).padStart(7, ' ');
                const dt = new Date(c.updatedAt).toISOString().slice(0, 16).replace('T', ' ');
                return `${perm}  ${owner.padEnd(8)}  ${size}  ${dt}  ${c.kind === 'folder' ? `${c.name}/` : c.name}`;
              })
              .join('\n'),
          };
        }
        return {
          output: curChildren.map((c) => (c.kind === 'folder' ? `${c.name}/` : c.name)).join('   '),
        };
      }

      case 'cd': {
        const target = args[0] ?? '~';
        if (target === '~' || target === '/') {
          setCwdId(ROOT_FOLDER_IDS.HOME);
          setCwdPath('~');
          return { output: '' };
        }
        if (target === '..') {
          const cur = allNodes.find((n) => n.id === cwdId);
          if (cur?.parentId) {
            setCwdId(cur.parentId);
            const crumbs = buildBreadcrumbs(allNodes, cur.parentId);
            setCwdPath(crumbs.length <= 1 ? '~' : '~/' + crumbs.slice(1).map((c) => c.name).join('/'));
          }
          return { output: '' };
        }
        const match = findChild(target, 'folder');
        if (!match) return { output: `cd: no such directory: ${target}`, isError: true };
        setCwdId(match.id);
        const crumbs = buildBreadcrumbs(allNodes, match.id);
        setCwdPath('~/' + crumbs.slice(1).map((c) => c.name).join('/'));
        return { output: '' };
      }

      case 'cat':
      case 'type': {
        if (stdin !== null && !args[0]) return { output: stdin };
        const file = findChild(args[0], 'file');
        if (!file) return { output: `${cmd}: file not found: ${args[0] ?? ''}`, isError: true };
        if (file.content === undefined) return { output: `${cmd}: binary file (${file.mimeType})`, isError: true };
        return { output: file.content };
      }

      case 'head':
      case 'tail': {
        const n = Number(args.find((a) => /^\d+$/.test(a)) ?? 10);
        const fileArg = args.find((a) => !/^\d+$/.test(a) && !a.startsWith('-'));
        const text = readTextSource(fileArg);
        if (text === null) return { output: `${cmd}: file not found`, isError: true };
        const allLines = text.split(/\r?\n/);
        return { output: (cmd === 'head' ? allLines.slice(0, n) : allLines.slice(-n)).join('\n') };
      }

      case 'grep': {
        const pattern = args[0];
        if (!pattern) return { output: 'Usage: grep <pattern> [file]', isError: true };
        const source = readTextSource(args[1]);
        if (source === null) return { output: `grep: no input for ${args[1]}`, isError: true };
        const re = new RegExp(pattern, 'i');
        return { output: source.split(/\r?\n/).filter((l) => re.test(l)).join('\n') || '(no matches)' };
      }

      case 'sort':
      case 'uniq':
      case 'sed':
      case 'awk':
      case 'tr':
      case 'cut': {
        const maybeFile = args[args.length - 1];
        const hasFileArg = args.length > 0 && findChild(maybeFile, 'file');
        const text = hasFileArg ? hasFileArg.content ?? '' : stdin;
        if (text === null) return { output: `Usage: <cmd> | ${cmd} ... OR ${cmd} ... <file>`, isError: true };
        const cmdArgs = hasFileArg ? args.slice(0, -1) : args;
        return { output: runTextTransform(cmd, cmdArgs, text) };
      }

      case 'diff': {
        const f1 = findChild(args[0], 'file');
        const f2 = findChild(args[1], 'file');
        if (!f1 || !f2) return { output: 'Usage: diff <file1> <file2>', isError: true };
        return { output: diffTextLines(f1.content ?? '', f2.content ?? '') };
      }

      case 'base64': {
        const decode = args.includes('-d');
        const rawArg = args.filter((a) => a !== '-d').join(' ');
        const file = rawArg ? findChild(rawArg, 'file') : undefined;
        const src = file ? file.content ?? '' : stdin ?? rawArg;
        if (!src) return { output: 'Usage: base64 [-d] <text|file>', isError: true };
        try {
          if (decode) {
            return { output: decodeURIComponent(escape(atob(src.trim()))) };
          }
          return { output: btoa(unescape(encodeURIComponent(src))) };
        } catch {
          return { output: 'base64: invalid input', isError: true };
        }
      }

      case 'sha256sum': {
        const rawArg = args.join(' ');
        const file = rawArg ? findChild(rawArg, 'file') : undefined;
        const src = file ? file.content ?? '' : stdin ?? rawArg;
        if (!src) return { output: 'Usage: sha256sum <file|text>', isError: true };
        const bytes = new TextEncoder().encode(src);
        const digest = await crypto.subtle.digest('SHA-256', bytes);
        const hex = Array.from(new Uint8Array(digest))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
        return { output: `${hex}  ${file?.name || '-'}` };
      }

      case 'xxd':
      case 'hexdump': {
        const file = args[0] ? findChild(args[0], 'file') : undefined;
        const text = file ? file.content ?? '' : stdin;
        if (text === null) return { output: `Usage: ${cmd} <file>`, isError: true };
        return { output: formatHexDump(text) };
      }

      case 'find': {
        const q = (args[0] ?? '').toLowerCase();
        const matches = allNodes
          .filter((n) => n.parentId !== null && (!q || n.name.toLowerCase().includes(q)))
          .slice(0, 40)
          .map((n) => {
            const crumbs = buildBreadcrumbs(allNodes, n.id);
            return '/' + crumbs.map((c) => c.name).join('/') + (n.kind === 'folder' ? '/' : '');
          });
        return { output: matches.join('\n') || '(no files found)' };
      }

      case 'wc': {
        const text = readTextSource(args[0]);
        if (text === null) return { output: 'wc: file not found', isError: true };
        const lineCount = text.split(/\r?\n/).length;
        const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
        return { output: `  ${lineCount} lines   ${wordCount} words   ${text.length} chars` };
      }

      case 'stat': {
        const node = findChild(args[0]);
        if (!node) return { output: `stat: cannot stat '${args[0] ?? ''}': No such file`, isError: true };
        return {
          output: [
            `  File: ${node.name}`,
            `  Type: ${node.kind} (${node.mimeType})`,
            `  Size: ${node.size} bytes`,
            `Access: ${posixModes[node.id] || (node.kind === 'folder' ? 'drwxr-xr-x' : '-rw-r--r--')}`,
            `Modify: ${new Date(node.updatedAt).toISOString()}`,
          ].join('\n'),
        };
      }

      case 'du': {
        const rows = curChildren.map((c) => {
          if (c.kind === 'file') return `${formatBytes(c.size).padEnd(10)} ${c.name}`;
          const ids = new Set(collectDescendantIds(allNodes, c.id));
          const sum = allNodes.filter((n) => ids.has(n.id)).reduce((acc, n) => acc + n.size, 0);
          return `${formatBytes(sum).padEnd(10)} ${c.name}/`;
        });
        return { output: rows.join('\n') || '0 B  .' };
      }

      case 'chmod': {
        const [mode, targetName] = args;
        const target = findChild(targetName);
        if (!mode || !target) return { output: 'Usage: chmod <mode|755|+x> <file>', isError: true };
        const label = mode.includes('x') || mode.startsWith('7') ? '-rwxr-xr-x' : '-rw-r--r--';
        setPosixModes((prev) => ({ ...prev, [target.id]: label }));
        return { output: `Updated mode of '${target.name}' to ${label}` };
      }

      case 'chown': {
        const [owner, targetName] = args;
        const target = findChild(targetName);
        if (!owner || !target) return { output: 'Usage: chown <user> <file>', isError: true };
        setPosixOwners((prev) => ({ ...prev, [target.id]: owner }));
        return { output: `Changed ownership of '${target.name}' to ${owner}` };
      }

      case 'tar':
      case 'zip': {
        const outName = args[0] || 'archive.lpkg.json';
        const srcArgs = args.slice(1);
        const filesToPack = (srcArgs.length
          ? curChildren.filter((c) => c.kind === 'file' && srcArgs.includes(c.name))
          : curChildren.filter((c) => c.kind === 'file')
        ).map((f) => ({ name: f.name, content: f.content ?? '' }));
        if (filesToPack.length === 0) return { output: `${cmd}: no text files to archive`, isError: true };
        const bundle = JSON.stringify({ format: 'lurax-archive-v1', files: filesToPack }, null, 2);
        const created = await createTextFile(cwdId, outName.endsWith('.json') ? outName : `${outName}.json`, bundle);
        osEventBus.emit('vfs:changed', { reason: 'terminal-archive' });
        return { output: `Archived ${filesToPack.length} file(s) -> ${created.name}` };
      }

      case 'unzip': {
        const archive = findChild(args[0], 'file');
        if (!archive?.content) return { output: 'Usage: unzip <archive.json>', isError: true };
        try {
          const parsed = JSON.parse(archive.content) as { files?: { name: string; content: string }[] };
          if (!Array.isArray(parsed.files)) throw new Error('Invalid archive');
          for (const f of parsed.files) {
            await createTextFile(cwdId, f.name, f.content);
          }
          osEventBus.emit('vfs:changed', { reason: 'terminal-unzip' });
          return { output: `Extracted ${parsed.files.length} file(s) into ${cwdPath}` };
        } catch {
          return { output: 'unzip: unreadable Lurax archive', isError: true };
        }
      }

      case 'mkdir':
      case 'md': {
        if (!args[0]) return { output: `Usage: ${cmd} <folder>`, isError: true };
        const created = await createFolder(cwdId, args[0]);
        osEventBus.emit('vfs:changed', { reason: 'terminal-mkdir' });
        return { output: `Created directory '${created.name}'` };
      }

      case 'touch': {
        if (!args[0]) return { output: 'Usage: touch <filename>', isError: true };
        const created = await createTextFile(cwdId, args[0], '');
        osEventBus.emit('vfs:changed', { reason: 'terminal-touch' });
        return { output: `Created file '${created.name}'` };
      }

      case 'cp':
      case 'copy': {
        const [srcName, dstName] = args;
        const src = findChild(srcName);
        if (!src || !dstName) return { output: `Usage: ${cmd} <source> <destFolder|newName>`, isError: true };
        const dstFolder = findChild(dstName, 'folder');
        if (dstFolder) await copyNodes([src.id], dstFolder.id);
        else if (src.kind === 'file') await createTextFile(cwdId, dstName, src.content ?? '');
        osEventBus.emit('vfs:changed', { reason: 'terminal-cp' });
        return { output: `Copied ${src.name} -> ${dstName}` };
      }

      case 'mv':
      case 'move':
      case 'ren': {
        const [srcName, dstName] = args;
        const src = findChild(srcName);
        if (!src || !dstName || src.systemLocked) {
          return { output: `Usage: ${cmd} <source> <destFolder|newName>`, isError: true };
        }
        const dstFolder = findChild(dstName, 'folder');
        if (dstFolder) await moveNodes([src.id], dstFolder.id);
        else await renameNode(src.id, dstName);
        osEventBus.emit('vfs:changed', { reason: 'terminal-mv' });
        return { output: `Moved ${src.name} -> ${dstName}` };
      }

      case 'rm':
      case 'del': {
        const target = findChild(args[0]);
        if (!target) return { output: `${cmd}: not found: ${args[0] ?? ''}`, isError: true };
        if (target.systemLocked) return { output: `${cmd}: protected system folder: ${target.name}`, isError: true };
        await deleteNodesRecursive([target.id]);
        osEventBus.emit('vfs:changed', { reason: 'terminal-rm' });
        return { output: `Removed ${target.name}` };
      }

      case 'echo': {
        const expanded = args.join(' ').replace(/\$([A-Z_][A-Z0-9_]*)/g, (_, k) =>
          k === 'USER' ? user?.displayName || 'lurax' : envVars[k] ?? ''
        );
        return { output: expanded };
      }

      case 'env':
        return {
          output: Object.entries({ ...envVars, USER: user?.displayName || 'lurax', PWD: cwdPath })
            .map(([k, v]) => `${k}=${v}`)
            .join('\n'),
        };

      case 'export': {
        const eq = args.join(' ').indexOf('=');
        if (eq <= 0) return { output: 'Usage: export KEY=VALUE', isError: true };
        const rawExpr = args.join(' ');
        const k = rawExpr.slice(0, eq).trim().toUpperCase();
        const v = rawExpr.slice(eq + 1).trim();
        setEnvVars((prev) => ({ ...prev, [k]: v }));
        return { output: `${k}=${v}` };
      }

      case 'alias': {
        const joined = args.join(' ');
        if (!joined) {
          return { output: Object.entries(aliases).map(([k, v]) => `alias ${k}='${v}'`).join('\n') };
        }
        const eq = joined.indexOf('=');
        if (eq <= 0) return { output: 'Usage: alias name=command', isError: true };
        const k = joined.slice(0, eq).trim().toLowerCase();
        const v = joined.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
        setAliases((prev) => ({ ...prev, [k]: v }));
        return { output: `alias ${k}='${v}'` };
      }

      case 'history':
        return {
          output: [...history].reverse().map((h, i) => `${String(i + 1).padStart(4)}  ${h}`).join('\n') || '(empty)',
        };

      case 'calc':
        try {
          return { output: evaluateExpression(args.join(' ')) };
        } catch (err) {
          return { output: err instanceof Error ? err.message : 'Invalid math', isError: true };
        }

      case 'factor': {
        const num = Number(args[0]);
        const f = primeFactors(num);
        if (!f.length) return { output: 'Usage: factor <integer >= 2>', isError: true };
        return { output: `${Math.floor(num)}: ${f.join(' ')}` };
      }

      case 'seq': {
        const start = args.length >= 2 ? Number(args[0]) : 1;
        const end = args.length >= 2 ? Number(args[1]) : Number(args[0] || 10);
        if (!Number.isFinite(start) || !Number.isFinite(end) || Math.abs(end - start) > 200) {
          return { output: 'Usage: seq [start] <end> (max 200 steps)', isError: true };
        }
        const step = start <= end ? 1 : -1;
        const out: number[] = [];
        for (let i = start; step > 0 ? i <= end : i >= end; i += step) out.push(i);
        return { output: out.join('\n') };
      }

      case 'cal':
        return { output: renderCalendarMonth() };

      case 'python':
      case 'python3': {
        if (args[0] === '-c' && args[1]) {
          const res = executePythonOffline(args.slice(1).join(' '));
          return { output: res.stderr || res.stdout || '(done)', isError: !res.ok };
        }
        const file = findChild(args[0], 'file');
        if (!file) return { output: `python3: file not found: ${args[0] ?? ''}`, isError: true };
        const res = executePythonOffline(file.content ?? '');
        return { output: res.stderr || res.stdout || '(done)', isError: !res.ok };
      }

      case 'java': {
        const file = findChild(args[0], 'file');
        if (!file) return { output: `java: file not found: ${args[0] ?? ''}`, isError: true };
        const res = executeJavaSubset(file.content ?? '');
        return { output: res.stderr || res.stdout || '(done)', isError: !res.ok };
      }

      case 'bash':
      case 'sh': {
        const file = findChild(args[0], 'file');
        if (!file) return { output: `bash: file not found: ${args[0] ?? ''}`, isError: true };
        const res = await executeBashScript(file.content ?? '', makeScriptAdapter(cwdId));
        return { output: res.stderr || res.stdout || '(done)', isError: !res.ok };
      }

      case 'bat': {
        const file = findChild(args[0], 'file');
        if (!file) return { output: `bat: file not found: ${args[0] ?? ''}`, isError: true };
        const res = await executeBatchScript(file.content ?? '', makeScriptAdapter(cwdId));
        return { output: res.stderr || res.stdout || '(done)', isError: !res.ok };
      }

      case 'apt':
      case 'lpkg': {
        const sub = (args[0] ?? 'list').toLowerCase();
        const pkg = (args[1] ?? '').toLowerCase();
        if (sub === 'list') {
          return {
            output: [
              `Installed Runtimes: ${settings.installedPackages.join(', ')}`,
              `Installed Apps (${settings.installedApps.length}): ${settings.installedApps.join(', ')}`,
            ].join('\n'),
          };
        }
        if (sub === 'install' && pkg) {
          if (['python', 'java', 'linux-utils', 'wincompat', 'bash'].includes(pkg)) {
            installPackage(pkg);
            return { output: `Installed runtime package '${pkg}'.` };
          }
          const appMatch = APP_CATALOG.find((a) => a.id === pkg);
          if (appMatch) {
            installApp(appMatch.id);
            return { output: `Installed app '${appMatch.name}'.` };
          }
          return { output: `E: Unable to locate package '${pkg}'`, isError: true };
        }
        if (sub === 'remove' && pkg) {
          if (settings.installedPackages.includes(pkg)) {
            uninstallPackage(pkg);
            return { output: `Removed package '${pkg}'.` };
          }
          const appMatch = APP_CATALOG.find((a) => a.id === pkg && a.isOptional);
          if (appMatch) {
            uninstallApp(appMatch.id);
            return { output: `Uninstalled app '${appMatch.name}'.` };
          }
          return { output: `Cannot remove '${pkg}'.`, isError: true };
        }
        return { output: 'Usage: apt [list | install <pkg> | remove <pkg>]' };
      }

      case 'neofetch': {
        const mins = Math.floor((Date.now() - bootTime) / 60000);
        const secs = Math.floor(((Date.now() - bootTime) % 60000) / 1000);
        return {
          output: [
            `    __                       ${user?.displayName || 'lurax'}@luraxos`,
            `   / /  __ _________ ___ __  -------------------------`,
            `  / /__/ // / __/ _ \`/\\ \\ /  OS: LuraxOS 0.1.0 (Web Kernel)`,
            ` /____/\\_,_/_/  \\_,_//_\\_\\   Creator: Yashowant Meher`,
            `                             Kernel: Browser Sandbox 6.8.0-lurax`,
            `                             Uptime: ${mins}m ${secs}s`,
            `                             Packages: ${settings.installedPackages.length} SDKs, ${settings.installedApps.length} Apps`,
            `                             Resolution: ${window.innerWidth}x${window.innerHeight}`,
            `                             Theme: ${settings.theme} (${settings.accentColor})`,
            `                             Network: ${isOnline ? settings.wifiSsid : 'Offline'}`,
          ].join('\n'),
        };
      }

      case 'systeminfo': {
        const net = await getLocalNetworkSnapshot();
        return {
          output: [
            `Host Name:                 luraxos-desktop`,
            `OS Name:                   LuraxOS Web Operating System`,
            `OS Version:                0.1.0 Build 2500`,
            `Processor(s):              ${navigator.hardwareConcurrency || 4} Logical Threads`,
            `Network Card:              ${settings.wifiSsid} (${isOnline ? 'Connected' : 'Disconnected'})`,
            `IP Address(es):            ${net.clientIp}${net.localIp ? `, ${net.localIp}` : ''}`,
            `Connection Profile:        ${net.effectiveType}${net.downlinkMbps ? ` (~${net.downlinkMbps} Mbps)` : ''}`,
          ].join('\n'),
        };
      }

      case 'ip':
      case 'ifconfig':
      case 'ipconfig': {
        const net = await getLocalNetworkSnapshot();
        if (cmd === 'ipconfig') {
          return {
            output: [
              `LuraxOS IP Configuration\n`,
              `Wireless LAN adapter ${settings.wifiSsid}:`,
              `   Media State . . . . . . : ${isOnline ? 'Connected' : 'Media disconnected'}`,
              `   IPv4 Client Address . . . : ${net.clientIp}`,
              ...(net.localIp ? [`   Local Host Candidate  . . : ${net.localIp}`] : []),
              `   Default Gateway . . . . . : ${net.gateway}`,
              `   DNS Servers . . . . . . . : ${net.dnsServers.join(', ')}`,
              `   Link Speed / RTT  . . . . : ${net.downlinkMbps ?? 'N/A'} Mbps / ${net.rttMs ?? 'N/A'} ms (${net.effectiveType})`,
            ].join('\n'),
          };
        }
        return {
          output: [
            `1: lo: <LOOPBACK,UP> mtu 65536`,
            `    inet 127.0.0.1/8 scope host lo`,
            `2: wlan0 (${settings.wifiSsid}): <${isOnline ? 'BROADCAST,MULTICAST,UP' : 'DOWN'}>`,
            `    inet ${net.clientIp}  gateway ${net.gateway}`,
            ...(net.localIp ? [`    inet ${net.localIp} (local interface)`] : []),
            `    dns ${net.dnsServers.join(' ')}  link ${net.downlinkMbps ?? 'N/A'} Mbps`,
          ].join('\n'),
        };
      }

      case 'netstat':
        return {
          output: [
            `Active Local LuraxOS Connections:`,
            `Proto  Local Address           Foreign Address         State`,
            `tcp    127.0.0.1:3000          0.0.0.0:*               LISTEN (LuraxOS Core)`,
            `ipc    vfs://indexeddb         local://storage         ESTABLISHED`,
            ...windows.map((w, i) => `ipc    app://${w.appId.padEnd(15)} window://${String(i + 1).padEnd(13)} ACTIVE`),
          ].join('\n'),
        };

      case 'nslookup':
      case 'dig': {
        const host = args.find((a) => !a.startsWith('-'));
        if (!host) return { output: `Usage: ${cmd} <domain.com>`, isError: true };
        if (!isOnline) return { output: `${cmd}: network offline`, isError: true };
        try {
          const res = await fetch(`/api/network/dns?host=${encodeURIComponent(host)}`);
          const data = (await res.json()) as { host?: string; ipv4?: string[]; ipv6?: string[]; error?: string };
          if (!res.ok) return { output: `${cmd}: ${data.error || 'lookup failed'}`, isError: true };
          return {
            output: [
              `Name:    ${data.host}`,
              ...(data.ipv4?.length ? data.ipv4.map((ip) => `Address: ${ip} (A)`) : []),
              ...(data.ipv6?.length ? data.ipv6.map((ip) => `Address: ${ip} (AAAA)`) : []),
            ].join('\n'),
          };
        } catch {
          return { output: `${cmd}: DNS query failed`, isError: true };
        }
      }

      case 'uname':
        return {
          output: args.includes('-a')
            ? 'Linux luraxos 6.8.0-lurax-wasm #1 SMP PREEMPT x86_64 GNU/Linux'
            : 'Linux',
        };

      case 'whoami':
        return { output: user ? `${user.displayName}` : 'lurax-local' };

      case 'hostname':
        return { output: 'luraxos-desktop' };

      case 'uptime': {
        const upSec = Math.floor((Date.now() - bootTime) / 1000);
        return { output: ` ${new Date().toLocaleTimeString()} up ${upSec}s,  1 user,  windows active: ${windows.length}` };
      }

      case 'free': {
        const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory || 8;
        return {
          output: `               total        used        free\nMem:          ${mem * 1024}Mi      ${Math.round(
            mem * 320
          )}Mi      ${Math.round(mem * 704)}Mi`,
        };
      }

      case 'top':
      case 'htop': {
        const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory || 8;
        return {
          output: [
            `top - ${new Date().toLocaleTimeString()} up ${Math.floor((Date.now() - bootTime) / 1000)}s, Tasks: ${windows.length + 3} total`,
            `Threads: ${navigator.hardwareConcurrency || 4} cores | Mem: ${mem} GB | Net: ${isOnline ? settings.wifiSsid : 'OFF'}`,
            `PID                    APP             STATE      TITLE`,
            ...windows.map((w) => `${w.id.slice(0, 20).padEnd(22)} ${w.appId.padEnd(15)} ${w.isMinimized ? 'SLEEP     ' : 'RUN       '} ${w.title}`),
          ].join('\n'),
        };
      }

      case 'df': {
        if (navigator.storage?.estimate) {
          const est = await navigator.storage.estimate();
          return {
            output: `Filesystem      Size      Used     Avail Mounted on\nindexeddb-vfs   ${formatBytes(
              est.quota ?? 0
            ).padEnd(8)}  ${formatBytes(est.usage ?? 0).padEnd(8)}  local  /home`,
          };
        }
        return { output: 'Filesystem: indexeddb-vfs mounted on /home' };
      }

      case 'ps':
      case 'tasklist':
        if (windows.length === 0) return { output: 'PID   APP             TITLE\n(no active windows)' };
        return {
          output: [
            'PID                    APP             TITLE',
            ...windows.map((w) => `${w.id.slice(0, 20).padEnd(22)} ${w.appId.padEnd(15)} ${w.title}`),
          ].join('\n'),
        };

      case 'kill':
      case 'taskkill': {
        const target = args[0];
        const win = windows.find((w) => w.id === target || w.id.startsWith(target || '') || w.appId === target);
        if (!win) return { output: `${cmd}: process not found (${target ?? ''})`, isError: true };
        closeWindow(win.id);
        return { output: `Terminated ${win.title} (${win.id})` };
      }

      case 'ping': {
        if (!isOnline) return { output: 'ping: Wi-Fi is disabled.', isError: true };
        const t0 = performance.now();
        try {
          const res = await fetch('/api/network/ping');
          const ms = Math.max(1, Math.round(performance.now() - t0));
          return {
            output: res.ok
              ? `64 bytes from ${args[0] || 'lurax-gateway'}: icmp_seq=1 ttl=64 time=${ms} ms`
              : `ping: status ${res.status}`,
          };
        } catch {
          return { output: 'ping: host unreachable', isError: true };
        }
      }

      case 'curl': {
        const url = args[0];
        if (!url) return { output: 'Usage: curl <https://url>', isError: true };
        if (!isOnline) return { output: 'curl: network offline', isError: true };
        try {
          const res = await fetch(`/api/browser/fetch?url=${encodeURIComponent(url)}`);
          const data = (await res.json()) as { title?: string; textBlocks?: string[]; error?: string };
          if (!res.ok) return { output: `curl: ${data.error || res.status}`, isError: true };
          return { output: `# ${data.title || url}\n${(data.textBlocks || []).slice(0, 4).join('\n\n')}` };
        } catch {
          return { output: 'curl: failed to fetch URL', isError: true };
        }
      }

      case 'wget': {
        const url = args[0];
        if (!url) return { output: 'Usage: wget <https://url>', isError: true };
        if (!isOnline) return { output: 'wget: network offline', isError: true };
        try {
          const { node, recommendedApp } = await downloadUrlToVfs(url, cwdId, 'Terminal wget');
          return {
            output: `Saved '${node.name}' (${formatBytes(node.size)}) to ${cwdPath}. Run with: open ${recommendedApp}`,
          };
        } catch (err) {
          return { output: `wget: ${err instanceof Error ? err.message : 'download failed'}`, isError: true };
        }
      }

      case 'open': {
        const targetApp = (args[0] ?? '').toLowerCase();
        const found = APP_CATALOG.find(
          (a) => a.id === targetApp || a.shortName.toLowerCase() === targetApp
        );
        if (!found) {
          return {
            output: `Unknown app "${targetApp}". Available: ${APP_CATALOG.map((a) => a.id).join(', ')}`,
            isError: true,
          };
        }
        openApp(found.id as AppId);
        return { output: `Launched ${found.name}` };
      }

      case 'date':
        return { output: new Date().toString() };

      default:
        return {
          output: `Command not found: ${cmd}. Type "help" for available commands.`,
          isError: true,
        };
    }
  };

  const runCommand = async (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    appendLine(`${cwdPath} $ ${trimmed}`, 'cmd');
    setHistory((prev) => [trimmed, ...prev.slice(0, 49)]);
    setHistIdx(-1);

    let cmdPipeline = trimmed;
    let redirectMode: 'overwrite' | 'append' | null = null;
    let redirectFile: string | null = null;
    const redirMatch = /^(.*?)\s*(>>|>)\s*([^\s">]+)\s*$/.exec(trimmed);
    if (redirMatch) {
      cmdPipeline = redirMatch[1].trim();
      redirectMode = redirMatch[2] === '>>' ? 'append' : 'overwrite';
      redirectFile = redirMatch[3];
    }

    const segments = cmdPipeline.split('|').map((s) => s.trim()).filter(Boolean);
    let pipeBuffer: string | null = null;
    let lastError = false;

    for (const seg of segments) {
      const allNodes = await getAllNodes();
      const res = await executeSingleCommand(seg, pipeBuffer, allNodes);
      if (res.clear) {
        setLines([]);
        return;
      }
      pipeBuffer = res.output;
      lastError = Boolean(res.isError);
    }

    if (redirectFile && redirectMode && !lastError) {
      const allNodes = await getAllNodes();
      const existing = allNodes.find(
        (n) => n.parentId === cwdId && n.kind === 'file' && n.name === redirectFile
      );
      const nextText =
        redirectMode === 'append' && existing?.content
          ? `${existing.content}\n${pipeBuffer ?? ''}`
          : pipeBuffer ?? '';
      if (existing) {
        await saveNodeContent(existing.id, nextText);
      } else {
        await createTextFile(cwdId, redirectFile, nextText);
      }
      osEventBus.emit('vfs:changed', { reason: 'terminal-redirect' });
      appendLine(`Wrote output to ${redirectFile}`);
      return;
    }

    if (pipeBuffer) {
      appendLine(pipeBuffer, lastError ? 'err' : 'out');
    }
  };

  const handleTabComplete = async () => {
    const tokens = input.split(/\s+/);
    const last = tokens[tokens.length - 1] ?? '';
    if (tokens.length <= 1) {
      const match = KNOWN_COMMANDS.find((c) => c.startsWith(last.toLowerCase()));
      if (match) setInput(match + ' ');
      return;
    }
    const all = await getAllNodes();
    const matchNode = all.find(
      (n) => n.parentId === cwdId && n.name.toLowerCase().startsWith(last.toLowerCase())
    );
    if (matchNode) {
      tokens[tokens.length - 1] = matchNode.name;
      setInput(tokens.join(' '));
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      void handleTabComplete();
      return;
    }
    if (e.key === 'Enter') {
      const cmd = input;
      setInput('');
      void runCommand(cmd);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (history.length > 0) {
        const nextIdx = Math.min(history.length - 1, histIdx + 1);
        setHistIdx(nextIdx);
        setInput(history[nextIdx]);
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (histIdx > 0) {
        const nextIdx = histIdx - 1;
        setHistIdx(nextIdx);
        setInput(history[nextIdx]);
      } else {
        setHistIdx(-1);
        setInput('');
      }
    }
  };

  return (
    <div
      data-testid="terminal-screen"
      onClick={() => inputRef.current?.focus()}
      style={{ backgroundColor: termColor.bg, color: termColor.fg }}
      className="h-full flex flex-col font-mono text-xs p-3.5 overflow-y-auto cursor-text transition-colors duration-200"
    >
      <div className="space-y-1.5 flex-1">
        {lines.map((l) => (
          <pre
            key={l.id}
            style={l.kind === 'out' ? { color: termColor.fg } : undefined}
            className={`whitespace-pre-wrap break-words leading-relaxed ${
              l.kind === 'cmd'
                ? 'text-cyan-400 font-semibold'
                : l.kind === 'err'
                ? 'text-rose-400'
                : l.kind === 'accent'
                ? 'text-emerald-400'
                : ''
            }`}
          >
            {l.text}
          </pre>
        ))}

        <div className="flex items-center gap-2 pt-1">
          <span className="text-emerald-400 font-semibold shrink-0">
            lurax@os:{cwdPath}$
          </span>
          <input
            ref={inputRef}
            type="text"
            autoFocus
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            style={{ color: termColor.fg }}
            aria-label="Terminal command input"
            className="flex-1 bg-transparent border-none outline-none"
          />
        </div>
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
