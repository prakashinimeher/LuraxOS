import type { VfsNode } from '../../types/os';

export interface TerminalColorScheme {
  bg: string;
  fg: string;
  label: string;
}

const DOS_COLORS: Record<string, string> = {
  '0': '#020617', // Black / Deep slate
  '1': '#1e3a8a', // Blue
  '2': '#15803d', // Green
  '3': '#0e7490', // Aqua
  '4': '#991b1b', // Red
  '5': '#6b21a8', // Purple
  '6': '#a16207', // Yellow/Brown
  '7': '#e2e8f0', // White
  '8': '#475569', // Gray
  '9': '#60a5fa', // Light Blue
  a: '#4ade80', // Light Green
  b: '#22d3ee', // Light Aqua
  c: '#f87171', // Light Red
  d: '#c084fc', // Light Purple
  e: '#facc15', // Light Yellow
  f: '#f8fafc', // Bright White
};

export function parseDosColorAttr(code?: string): TerminalColorScheme | null {
  const raw = (code ?? '').trim().toLowerCase();
  if (!raw || raw === 'reset' || raw === 'default') {
    return { bg: '#020617', fg: '#e2e8f0', label: 'Default (07)' };
  }
  if (raw.length === 1 && DOS_COLORS[raw]) {
    return { bg: '#020617', fg: DOS_COLORS[raw], label: `0${raw.toUpperCase()}` };
  }
  if (raw.length === 2 && DOS_COLORS[raw[0]] && DOS_COLORS[raw[1]] && raw[0] !== raw[1]) {
    return {
      bg: DOS_COLORS[raw[0]],
      fg: DOS_COLORS[raw[1]],
      label: raw.toUpperCase(),
    };
  }
  return null;
}

export function renderVfsTree(nodes: VfsNode[], rootId: string, rootLabel = '.'): string {
  const lines: string[] = [rootLabel];
  const walk = (parentId: string, prefix: string) => {
    const children = nodes
      .filter((n) => n.parentId === parentId)
      .sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'folder' ? -1 : 1));
    children.forEach((child, idx) => {
      const isLast = idx === children.length - 1;
      const connector = isLast ? '└── ' : '├── ';
      lines.push(`${prefix}${connector}${child.name}${child.kind === 'folder' ? '/' : ''}`);
      if (child.kind === 'folder') {
        walk(child.id, `${prefix}${isLast ? '    ' : '│   '}`);
      }
    });
  };
  walk(rootId, '');
  return lines.join('\n');
}

export function renderDosDirRecursive(
  nodes: VfsNode[],
  rootId: string,
  rootPath: string
): { output: string; fileCount: number; dirCount: number; totalBytes: number } {
  const sections: string[] = [];
  let fileCount = 0;
  let dirCount = 0;
  let totalBytes = 0;

  const visit = (folderId: string, label: string) => {
    const children = nodes
      .filter((n) => n.parentId === folderId)
      .sort((a, b) => a.name.localeCompare(b.name));
    sections.push(` Directory of ${label}\n`);
    for (const c of children) {
      const dt = new Date(c.updatedAt).toISOString().slice(0, 16).replace('T', '  ');
      if (c.kind === 'folder') {
        dirCount++;
        sections.push(`${dt}    <DIR>          ${c.name}`);
      } else {
        fileCount++;
        totalBytes += c.size;
        sections.push(`${dt}    ${String(c.size).padStart(14, ' ')} ${c.name}`);
      }
    }
    sections.push('');
    for (const sub of children.filter((c) => c.kind === 'folder')) {
      visit(sub.id, `${label}\\${sub.name}`);
    }
  };

  visit(rootId, rootPath);
  sections.push(
    `     Total Files Listed:\n               ${fileCount} File(s)    ${totalBytes.toLocaleString()} bytes\n               ${dirCount} Dir(s)`
  );
  return { output: sections.join('\n'), fileCount, dirCount, totalBytes };
}

export function runTextTransform(
  cmd: 'sort' | 'uniq' | 'sed' | 'awk' | 'tr' | 'cut',
  args: string[],
  text: string
): string {
  const lines = text.split(/\r?\n/);

  if (cmd === 'sort') {
    const reverse = args.includes('-r');
    const numeric = args.includes('-n');
    const sorted = [...lines].sort((a, b) =>
      numeric ? Number(a) - Number(b) : a.localeCompare(b)
    );
    return (reverse ? sorted.reverse() : sorted).join('\n');
  }

  if (cmd === 'uniq') {
    const out: string[] = [];
    for (const l of lines) {
      if (out.length === 0 || out[out.length - 1] !== l) out.push(l);
    }
    return out.join('\n');
  }

  if (cmd === 'sed') {
    const expr = args[0] ?? '';
    const m = /^s(.)(.*?)\1(.*?)\1([gim]*)$/.exec(expr);
    if (!m) return text;
    const flags = m[4].includes('g') ? m[4] : `${m[4]}`;
    const re = new RegExp(m[2], flags);
    return lines.map((l) => l.replace(re, m[3])).join('\n');
  }

  if (cmd === 'awk') {
    const prog = args.join(' ');
    const colMatch = /\$(\d+)/g;
    const cols: number[] = [];
    let m: RegExpExecArray | null;
    while ((m = colMatch.exec(prog)) !== null) {
      cols.push(Number(m[1]));
    }
    if (cols.length === 0) return text;
    return lines
      .map((l) => {
        const fields = l.trim().split(/\s+/);
        return cols.map((c) => (c === 0 ? l : fields[c - 1] ?? '')).join(' ');
      })
      .join('\n');
  }

  if (cmd === 'tr') {
    const [from = '', to = ''] = args;
    if (from === 'a-z' && to === 'A-Z') return text.toUpperCase();
    if (from === 'A-Z' && to === 'a-z') return text.toLowerCase();
    let res = text;
    for (let i = 0; i < from.length; i++) {
      res = res.split(from[i]).join(to[i] ?? '');
    }
    return res;
  }

  // cut -d<delim> -f<field>
  const dArg = args.find((a) => a.startsWith('-d'))?.slice(2) || '\t';
  const fRaw = args.find((a) => a.startsWith('-f'))?.slice(2) || '1';
  const fIdx = Math.max(1, Number(fRaw) || 1) - 1;
  return lines.map((l) => l.split(dArg)[fIdx] ?? '').join('\n');
}

export function diffTextLines(a: string, b: string): string {
  const la = a.split(/\r?\n/);
  const lb = b.split(/\r?\n/);
  const max = Math.max(la.length, lb.length);
  const out: string[] = [];
  for (let i = 0; i < max; i++) {
    if (la[i] !== lb[i]) {
      if (la[i] !== undefined) out.push(`< ${i + 1}: ${la[i]}`);
      if (lb[i] !== undefined) out.push(`> ${i + 1}: ${lb[i]}`);
    }
  }
  return out.length ? out.join('\n') : '(files are identical)';
}

export function formatHexDump(text: string, maxBytes = 512): string {
  const bytes = new TextEncoder().encode(text).slice(0, maxBytes);
  const rows: string[] = [];
  for (let i = 0; i < bytes.length; i += 16) {
    const slice = bytes.slice(i, i + 16);
    const hex = Array.from(slice)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join(' ')
      .padEnd(47, ' ');
    const ascii = Array.from(slice)
      .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'))
      .join('');
    rows.push(`${i.toString(16).padStart(8, '0')}:  ${hex}  |${ascii}|`);
  }
  return rows.join('\n') || '(empty)';
}

export function primeFactors(n: number): number[] {
  if (!Number.isFinite(n) || n < 2 || n > 1e12) return [];
  let val = Math.floor(n);
  const out: number[] = [];
  let d = 2;
  while (d * d <= val) {
    while (val % d === 0) {
      out.push(d);
      val /= d;
    }
    d++;
  }
  if (val > 1) out.push(val);
  return out;
}

export function renderCalendarMonth(date = new Date()): string {
  const year = date.getFullYear();
  const month = date.getMonth();
  const title = date.toLocaleString('en-US', { month: 'long', year: 'numeric' });
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const rows: string[] = [`     ${title}`, 'Su Mo Tu We Th Fr Sa'];
  let line = '   '.repeat(firstDay);
  for (let d = 1; d <= daysInMonth; d++) {
    line += String(d).padStart(2, ' ') + ' ';
    if ((firstDay + d) % 7 === 0 || d === daysInMonth) {
      rows.push(line.trimEnd());
      line = '';
    }
  }
  return rows.join('\n');
}
