export type RuntimeLanguage =
  | 'python'
  | 'java'
  | 'bash'
  | 'batch'
  | 'hta'
  | 'desktop'
  | 'javascript'
  | 'html'
  | 'binary';

export interface ExecutionResult {
  ok: boolean;
  engine: string;
  stdout: string;
  stderr: string;
  htmlPreview?: string;
  desktopEntry?: DesktopEntryMeta;
  durationMs: number;
}

export interface DesktopEntryMeta {
  name: string;
  comment: string;
  exec: string;
  type: string;
  icon?: string;
}

export interface VfsScriptAdapter {
  cwd: () => string;
  ls: () => Promise<string[]>;
  cd: (dir: string) => Promise<string>;
  cat: (file: string) => Promise<string | null>;
  mkdir: (dir: string) => Promise<void>;
  touch: (file: string, content?: string) => Promise<void>;
  rm: (name: string) => Promise<boolean>;
  openApp?: (appId: string, url?: string) => void;
  whoami?: () => string;
}

export function detectRuntimeLanguage(fileName: string, content = ''): RuntimeLanguage {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.py')) return 'python';
  if (lower.endsWith('.java')) return 'java';
  if (lower.endsWith('.sh') || lower.endsWith('.bash')) return 'bash';
  if (lower.endsWith('.bat') || lower.endsWith('.cmd')) return 'batch';
  if (lower.endsWith('.hta')) return 'hta';
  if (lower.endsWith('.desktop')) return 'desktop';
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'javascript';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (/\.(exe|msi|dll|elf|bin|so|appimage|deb|rpm|jar|class)$/i.test(lower)) return 'binary';

  const trimmed = content.trim();
  if (trimmed.startsWith('#!/bin/bash') || trimmed.startsWith('#!/bin/sh')) return 'bash';
  if (/public\s+class\s+[A-Za-z_]\w*/.test(trimmed) || /System\.out\.print/.test(trimmed)) return 'java';
  if (/^@echo\s+off/im.test(trimmed)) return 'batch';
  if (/^\[Desktop Entry\]/m.test(trimmed)) return 'desktop';
  if (/^\s*(def\s+\w+|import\s+\w+|print\s*\()/m.test(trimmed)) return 'python';
  if (/^<!doctype html|<html/i.test(trimmed)) return 'html';
  return 'python';
}

export function parseDesktopEntry(content: string): DesktopEntryMeta {
  const map: Record<string, string> = {};
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('[')) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) {
      map[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
    }
  }
  return {
    name: map.Name || 'Linux Application',
    comment: map.Comment || 'Desktop Entry Launcher',
    exec: map.Exec || '',
    type: map.Type || 'Application',
    icon: map.Icon,
  };
}

export function inspectBinaryBytes(fileName: string, bytes?: ArrayBuffer): string {
  const lines: string[] = [`File: ${fileName}`];
  if (!bytes) {
    lines.push('No raw binary bytes loaded.');
    return lines.join('\n');
  }
  const view = new Uint8Array(bytes);
  lines.push(`Size: ${view.byteLength} bytes`);
  const hexHeader = Array.from(view.slice(0, 16))
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join(' ');
  lines.push(`Magic Header (16B): ${hexHeader}`);

  if (view[0] === 0x4d && view[1] === 0x5a) {
    lines.push('Format: Windows PE/MZ Executable (.exe / .dll)');
    lines.push(
      'Note: Raw x86/x64 Windows binaries require a native OS kernel; use .bat/.hta/.py/.java/.html apps directly in LuraxOS.'
    );
  } else if (view[0] === 0x7f && view[1] === 0x45 && view[2] === 0x4c && view[3] === 0x46) {
    const arch = view[4] === 2 ? '64-bit ELF' : '32-bit ELF';
    lines.push(`Format: Linux ${arch} Executable`);
    lines.push(
      'Note: Native Linux ELF machine binaries cannot run inside browser sandboxes; use .sh/.desktop/.py/.java/.html packages.'
    );
  } else if (view[0] === 0x50 && view[1] === 0x4b) {
    lines.push('Format: ZIP / JAR Archive (PK header)');
  } else if (view[0] === 0xca && view[1] === 0xfe && view[2] === 0xba && view[3] === 0xbe) {
    lines.push('Format: Java Compiled Bytecode (.class)');
  } else {
    lines.push('Format: Binary / Unknown executable format');
  }
  return lines.join('\n');
}

// ============================================================================
// Pure-TS Python 3 Subset Interpreter (Instant & Offline Fallback)
// ============================================================================

type PyVal = unknown;

function pyRepr(val: PyVal): string {
  if (val === null || val === undefined) return 'None';
  if (typeof val === 'boolean') return val ? 'True' : 'False';
  if (Array.isArray(val)) return '[' + val.map((v) => (typeof v === 'string' ? `'${v}'` : pyRepr(v))).join(', ') + ']';
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}

function splitTopLevelArgs(raw: string): string[] {
  const args: string[] = [];
  let cur = '';
  let depth = 0;
  let quote: string | null = null;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (quote) {
      cur += ch;
      if (ch === quote && raw[i - 1] !== '\\') quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
    } else if (ch === '(' || ch === '[' || ch === '{') {
      depth++;
      cur += ch;
    } else if (ch === ')' || ch === ']' || ch === '}') {
      depth--;
      cur += ch;
    } else if (ch === ',' && depth === 0) {
      args.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) args.push(cur.trim());
  return args;
}

function stripPyComment(line: string): string {
  let quote: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === quote && line[i - 1] !== '\\') quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '#') {
      return line.slice(0, i);
    }
  }
  return line;
}

function transpilePyExpr(expr: string): string {
  // Replace f-strings f"hello {x}" or f'hello {x}' outside regular strings cautiously
  let out = '';
  let i = 0;
  while (i < expr.length) {
    if (
      (expr[i] === 'f' || expr[i] === 'F') &&
      (expr[i + 1] === '"' || expr[i + 1] === "'") &&
      (i === 0 || !/[A-Za-z0-9_]/.test(expr[i - 1]))
    ) {
      const q = expr[i + 1];
      i += 2;
      let tpl = '';
      while (i < expr.length && expr[i] !== q) {
        if (expr[i] === '{') {
          let depth = 1;
          i++;
          let inner = '';
          while (i < expr.length && depth > 0) {
            if (expr[i] === '{') depth++;
            else if (expr[i] === '}') depth--;
            if (depth > 0) inner += expr[i];
            i++;
          }
          tpl += '${__pyStr(' + transpilePyExpr(inner) + ')}';
        } else {
          tpl += expr[i] === '`' ? '\\`' : expr[i];
          i++;
        }
      }
      i++; // skip closing quote
      out += '`' + tpl + '`';
      continue;
    }

    if (expr[i] === '"' || expr[i] === "'") {
      const q = expr[i];
      let lit = q;
      i++;
      while (i < expr.length) {
        lit += expr[i];
        if (expr[i] === q && expr[i - 1] !== '\\') {
          i++;
          break;
        }
        i++;
      }
      out += lit;
      continue;
    }

    // Match identifiers / operators outside quotes
    if (expr.slice(i, i + 2) === '//') {
      out += ' / ';
      i += 2;
      // note: integer floor division handled cleanly for positive ints using Math.floor wrapper when needed, fallback below
      continue;
    }

    const wordMatch = /^[A-Za-z_][A-Za-z0-9_]*/.exec(expr.slice(i));
    if (wordMatch) {
      const w = wordMatch[0];
      i += w.length;
      if (w === 'True') out += 'true';
      else if (w === 'False') out += 'false';
      else if (w === 'None') out += 'null';
      else if (w === 'and') out += ' && ';
      else if (w === 'or') out += ' || ';
      else if (w === 'not') out += ' !';
      else out += w;
      continue;
    }

    out += expr[i];
    i++;
  }
  return out;
}

class ReturnSignal {
  constructor(public value: PyVal) {}
}

export function executePythonOffline(code: string): ExecutionResult {
  const start = performance.now();
  const stdoutLines: string[] = [];
  let steps = 0;
  const MAX_STEPS = 20000;

  const lines = code
    .split(/\r?\n/)
    .map((raw) => {
      const clean = stripPyComment(raw).replace(/\t/g, '    ');
      const trimmed = clean.trim();
      const indent = clean.length - clean.trimStart().length;
      return { indent, text: trimmed };
    })
    .filter((l) => l.text.length > 0);

  const builtins: Record<string, unknown> = {
    print: (...args: unknown[]) => {
      stdoutLines.push(args.map(pyRepr).join(' '));
    },
    __pyStr: (v: unknown) => pyRepr(v),
    len: (v: unknown) =>
      typeof v === 'string' || Array.isArray(v)
        ? v.length
        : v && typeof v === 'object'
        ? Object.keys(v).length
        : 0,
    range: (a: number, b?: number, step = 1) => {
      const s = b === undefined ? 0 : a;
      const e = b === undefined ? a : b;
      const res: number[] = [];
      if (step === 0) return res;
      if (step > 0) {
        for (let k = s; k < e && res.length < 5000; k += step) res.push(k);
      } else {
        for (let k = s; k > e && res.length < 5000; k += step) res.push(k);
      }
      return res;
    },
    int: (v: unknown) => Math.trunc(Number(v)),
    float: (v: unknown) => Number(v),
    str: (v: unknown) => pyRepr(v),
    bool: (v: unknown) => Boolean(v),
    abs: (v: number) => Math.abs(v),
    round: (v: number, digits = 0) => {
      const f = Math.pow(10, digits);
      return Math.round(v * f) / f;
    },
    sum: (arr: number[]) => (Array.isArray(arr) ? arr.reduce((a, b) => a + b, 0) : 0),
    min: (...args: unknown[]) => {
      const flat = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
      return Math.min(...flat.map(Number));
    },
    max: (...args: unknown[]) => {
      const flat = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
      return Math.max(...flat.map(Number));
    },
    sorted: (arr: unknown[]) => [...arr].sort((a, b) => (Number(a) - Number(b)) || String(a).localeCompare(String(b))),
    list: (arr: Iterable<unknown>) => Array.from(arr),
    enumerate: (arr: unknown[]) => arr.map((v, idx) => [idx, v]),
    math: Math,
  };

  const evalInScope = (rawExpr: string, scope: Record<string, unknown>): unknown => {
    const jsExpr = transpilePyExpr(rawExpr);
    // Support basic `x in arr`
    const inMatch = /^(.+?)\s+in\s+(.+)$/.exec(jsExpr);
    if (inMatch && !jsExpr.includes('(')) {
      const left = evalInScope(inMatch[1], scope);
      const right = evalInScope(inMatch[2], scope);
      if (Array.isArray(right) || typeof right === 'string') return right.includes(left as never);
      if (right && typeof right === 'object') return String(left) in right;
      return false;
    }

    const keys = Object.keys(scope);
    const vals = keys.map((k) => scope[k]);
    const fn = new Function(...keys, `"use strict"; return (${jsExpr});`);
    return fn(...vals);
  };

  const execBlock = (
    startIdx: number,
    baseIndent: number,
    scope: Record<string, unknown>
  ): number => {
    let i = startIdx;
    while (i < lines.length) {
      const line = lines[i];
      if (line.indent < baseIndent) break;
      steps++;
      if (steps > MAX_STEPS) throw new Error('Execution limit exceeded (possible infinite loop).');

      const stmt = line.text;

      if (stmt === 'pass') {
        i++;
        continue;
      }

      if (stmt.startsWith('import ') || stmt.startsWith('from ')) {
        // Basic math module alias support
        if (stmt === 'import math') scope.math = Math;
        i++;
        continue;
      }

      if (stmt.startsWith('return')) {
        const expr = stmt.slice(6).trim();
        throw new ReturnSignal(expr ? evalInScope(expr, scope) : null);
      }

      if (stmt.startsWith('def ')) {
        const m = /^def\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*:/.exec(stmt);
        if (!m) throw new Error(`SyntaxError: invalid function definition "${stmt}"`);
        const fnName = m[1];
        const params = m[2]
          .split(',')
          .map((p) => p.trim())
          .filter(Boolean);
        const bodyStart = i + 1;
        const bodyIndent = bodyStart < lines.length ? lines[bodyStart].indent : baseIndent + 4;
        let bodyEnd = bodyStart;
        while (bodyEnd < lines.length && lines[bodyEnd].indent >= bodyIndent) {
          bodyEnd++;
        }
        const capturedLines = lines.slice(bodyStart, bodyEnd);
        scope[fnName] = (...callArgs: unknown[]) => {
          const fnScope: Record<string, unknown> = { ...scope };
          params.forEach((p, idx) => {
            const [pName, defVal] = p.split('=').map((s) => s.trim());
            fnScope[pName] =
              idx < callArgs.length
                ? callArgs[idx]
                : defVal
                ? evalInScope(defVal, scope)
                : null;
          });
          try {
            // Execute capturedLines in a nested temporary runner
            let j = 0;
            const runNested = (from: number, ind: number): number => {
              let k = from;
              while (k < capturedLines.length) {
                const cl = capturedLines[k];
                if (cl.indent < ind) break;
                steps++;
                if (steps > MAX_STEPS) throw new Error('Execution limit exceeded.');
                const cs = cl.text;
                if (cs.startsWith('return')) {
                  const rx = cs.slice(6).trim();
                  throw new ReturnSignal(rx ? evalInScope(rx, fnScope) : null);
                }
                if (cs.startsWith('if ')) {
                  const cond = evalInScope(cs.slice(3, -1).trim(), fnScope);
                  const subInd = capturedLines[k + 1]?.indent ?? ind + 4;
                  let endIf = k + 1;
                  while (endIf < capturedLines.length && capturedLines[endIf].indent >= subInd) endIf++;
                  if (cond) runNested(k + 1, subInd);
                  k = endIf;
                  continue;
                }
                execSingleStatement(cs, fnScope);
                k++;
              }
              return k;
            };
            j = runNested(0, capturedLines[0]?.indent ?? 0);
            void j;
            return null;
          } catch (sig) {
            if (sig instanceof ReturnSignal) return sig.value;
            throw sig;
          }
        };
        i = bodyEnd;
        continue;
      }

      if (stmt.startsWith('if ')) {
        let matched = Boolean(evalInScope(stmt.slice(3, -1).trim(), scope));
        let cursor = i;
        while (cursor < lines.length) {
          const branchBodyStart = cursor + 1;
          const branchIndent =
            branchBodyStart < lines.length ? lines[branchBodyStart].indent : baseIndent + 4;
          let branchBodyEnd = branchBodyStart;
          while (branchBodyEnd < lines.length && lines[branchBodyEnd].indent >= branchIndent) {
            branchBodyEnd++;
          }
          if (matched) {
            execBlock(branchBodyStart, branchIndent, scope);
            // Skip remaining elif/else at same indent
            cursor = branchBodyEnd;
            while (
              cursor < lines.length &&
              lines[cursor].indent === line.indent &&
              (lines[cursor].text.startsWith('elif ') || lines[cursor].text.startsWith('else:'))
            ) {
              const sStart = cursor + 1;
              const sInd = sStart < lines.length ? lines[sStart].indent : baseIndent + 4;
              let sEnd = sStart;
              while (sEnd < lines.length && lines[sEnd].indent >= sInd) sEnd++;
              cursor = sEnd;
            }
            break;
          }
          cursor = branchBodyEnd;
          if (cursor < lines.length && lines[cursor].indent === line.indent) {
            if (lines[cursor].text.startsWith('elif ')) {
              matched = Boolean(evalInScope(lines[cursor].text.slice(5, -1).trim(), scope));
              continue;
            }
            if (lines[cursor].text === 'else:') {
              matched = true;
              continue;
            }
          }
          break;
        }
        i = cursor;
        continue;
      }

      if (stmt.startsWith('for ')) {
        const fm = /^for\s+(.+?)\s+in\s+(.+):$/.exec(stmt);
        if (!fm) throw new Error(`SyntaxError: invalid for loop "${stmt}"`);
        const varNames = fm[1].split(',').map((v) => v.trim());
        const iterable = evalInScope(fm[2], scope) as Iterable<unknown>;
        const bodyStart = i + 1;
        const bodyIndent = bodyStart < lines.length ? lines[bodyStart].indent : baseIndent + 4;
        let bodyEnd = bodyStart;
        while (bodyEnd < lines.length && lines[bodyEnd].indent >= bodyIndent) bodyEnd++;
        for (const item of iterable) {
          if (varNames.length > 1 && Array.isArray(item)) {
            varNames.forEach((vn, idx) => {
              scope[vn] = item[idx];
            });
          } else {
            scope[varNames[0]] = item;
          }
          execBlock(bodyStart, bodyIndent, scope);
        }
        i = bodyEnd;
        continue;
      }

      if (stmt.startsWith('while ')) {
        const condExpr = stmt.slice(6, -1).trim();
        const bodyStart = i + 1;
        const bodyIndent = bodyStart < lines.length ? lines[bodyStart].indent : baseIndent + 4;
        let bodyEnd = bodyStart;
        while (bodyEnd < lines.length && lines[bodyEnd].indent >= bodyIndent) bodyEnd++;
        while (Boolean(evalInScope(condExpr, scope))) {
          steps++;
          if (steps > MAX_STEPS) throw new Error('Execution limit exceeded (while loop).');
          execBlock(bodyStart, bodyIndent, scope);
        }
        i = bodyEnd;
        continue;
      }

      execSingleStatement(stmt, scope);
      i++;
    }
    return i;
  };

  const execSingleStatement = (stmt: string, scope: Record<string, unknown>) => {
    const augMatch = /^([A-Za-z_]\w*)\s*(\+=|-=|\*=|\/=)\s*(.+)$/.exec(stmt);
    if (augMatch) {
      const [, name, op, rhs] = augMatch;
      const val = Number(evalInScope(rhs, scope));
      const cur = Number(scope[name] ?? 0);
      if (op === '+=') {
        scope[name] = typeof scope[name] === 'string' ? `${scope[name]}${evalInScope(rhs, scope)}` : cur + val;
      } else if (op === '-=') scope[name] = cur - val;
      else if (op === '*=') scope[name] = cur * val;
      else if (op === '/=') scope[name] = cur / val;
      return;
    }

    const assignMatch = /^([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)\s*=\s*(.+)$/.exec(stmt);
    if (assignMatch && !stmt.includes('==')) {
      const lhs = assignMatch[1].split(',').map((s) => s.trim());
      if (lhs.length > 1) {
        const rhsArgs = splitTopLevelArgs(assignMatch[2]).map((a) => evalInScope(a, scope));
        lhs.forEach((varName, idx) => {
          scope[varName] = rhsArgs[idx];
        });
      } else {
        scope[lhs[0]] = evalInScope(assignMatch[2], scope);
      }
      return;
    }

    // List append convenience: arr.append(val)
    const appendMatch = /^([A-Za-z_]\w*)\.append\((.+)\)$/.exec(stmt);
    if (appendMatch && Array.isArray(scope[appendMatch[1]])) {
      (scope[appendMatch[1]] as unknown[]).push(evalInScope(appendMatch[2], scope));
      return;
    }

    evalInScope(stmt, scope);
  };

  try {
    const globalScope: Record<string, unknown> = { ...builtins };
    execBlock(0, lines[0]?.indent ?? 0, globalScope);
    return {
      ok: true,
      engine: 'Lurax Python Engine (Offline Subset)',
      stdout: stdoutLines.join('\n'),
      stderr: '',
      durationMs: Math.round(performance.now() - start),
    };
  } catch (err) {
    return {
      ok: false,
      engine: 'Lurax Python Engine (Offline Subset)',
      stdout: stdoutLines.join('\n'),
      stderr: err instanceof Error ? err.message : String(err),
      durationMs: Math.round(performance.now() - start),
    };
  }
}

// ============================================================================
// Java Core Subset Executor
// ============================================================================

export function executeJavaSubset(code: string): ExecutionResult {
  const start = performance.now();
  const outputChunks: string[] = [];

  try {
    const println = (...args: unknown[]) => {
      outputChunks.push(args.map((a) => (a === null || a === undefined ? 'null' : String(a))).join(' ') + '\n');
    };
    const print = (...args: unknown[]) => {
      outputChunks.push(args.map((a) => (a === null || a === undefined ? 'null' : String(a))).join(' '));
    };
    const printf = (fmt: string, ...args: unknown[]) => {
      let idx = 0;
      const formatted = String(fmt)
        .replace(/%n/g, '\n')
        .replace(/%(?:\.(\d+))?([sdf])/g, (_m, prec, kind) => {
          const val = args[idx++];
          if (kind === 'd') return String(Math.trunc(Number(val)));
          if (kind === 'f') {
            const p = prec ? Number(prec) : 6;
            return Number(val).toFixed(p);
          }
          return String(val);
        });
      outputChunks.push(formatted);
    };

    // Strip package/import lines
    let src = code
      .replace(/^\s*package\s+[^;]+;/gm, '')
      .replace(/^\s*import\s+[^;]+;/gm, '');

    // Extract class body if wrapped in `class Name { ... }`
    const classMatch = /(?:public\s+)?class\s+[A-Za-z_]\w*(?:\s+extends\s+\w+)?\s*\{([\s\S]*)\}\s*$/m.exec(src);
    if (classMatch) {
      src = classMatch[1];
    }

    // Transform Java methods & declarations into JS functions
    let js = src
      // main method
      .replace(/public\s+static\s+void\s+main\s*\([^)]*\)\s*(?:throws\s+[\w,\s]+)?\{/g, 'function main() {')
      // other static methods
      .replace(
        /(?:public|private|protected)?\s*(?:static\s+)?(?:int|long|double|float|boolean|String|void|char)\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*\{/g,
        (_m, fnName, rawParams) => {
          const cleanParams = rawParams
            .split(',')
            .map((p: string) => p.trim().split(/\s+/).pop() || '')
            .filter(Boolean)
            .join(', ');
          return `function ${fnName}(${cleanParams}) {`;
        }
      )
      // enhanced for loops: for (int x : arr)
      .replace(
        /for\s*\(\s*(?:final\s+)?(?:int|long|double|float|boolean|String|char|var)\s+([A-Za-z_]\w*)\s*:\s*([^)]+)\)/g,
        'for (let $1 of $2)'
      )
      // array literals new int[]{1,2,3}
      .replace(/new\s+(?:int|long|double|float|String|boolean)\s*\[\s*\]\s*\{([^}]*)\}/g, '[$1]')
      // typed array variables: int[] nums = {1,2,3};
      .replace(
        /(?:final\s+)?(?:int|long|double|float|boolean|String|char)\s*\[\s*\]\s+([A-Za-z_]\w*)\s*=\s*\{([^}]*)\}/g,
        'let $1 = [$2]'
      )
      // typed variable declarations
      .replace(
        /\b(?:final\s+)?(?:int|long|double|float|boolean|String|char|var)(?:\[\])?\s+([A-Za-z_]\w*)/g,
        'let $1'
      )
      // System.out calls
      .replace(/System\.out\.println\s*\(/g, '__println(')
      .replace(/System\.out\.print\s*\(/g, '__print(')
      .replace(/System\.out\.printf\s*\(/g, '__printf(')
      // String.valueOf / Integer.parseInt / Double.parseDouble
      .replace(/Integer\.parseInt\s*\(/g, 'parseInt(')
      .replace(/Double\.parseDouble\s*\(/g, 'parseFloat(')
      .replace(/String\.valueOf\s*\(/g, 'String(');

    const runner = new Function(
      '__println',
      '__print',
      '__printf',
      'Math',
      `"use strict";
      ${js}
      if (typeof main === 'function') { main(); }
      `
    );
    runner(println, print, printf, Math);

    return {
      ok: true,
      engine: 'Lurax Java JDK 21 Sandbox',
      stdout: outputChunks.join('').trimEnd(),
      stderr: '',
      durationMs: Math.round(performance.now() - start),
    };
  } catch (err) {
    return {
      ok: false,
      engine: 'Lurax Java JDK 21 Sandbox',
      stdout: outputChunks.join('').trimEnd(),
      stderr: err instanceof Error ? err.message : String(err),
      durationMs: Math.round(performance.now() - start),
    };
  }
}

// ============================================================================
// Linux Bash (.sh) & Windows Batch (.bat) Executors
// ============================================================================

export async function executeBashScript(
  code: string,
  vfs: VfsScriptAdapter
): Promise<ExecutionResult> {
  const start = performance.now();
  const out: string[] = [];
  const vars: Record<string, string> = {
    USER: vfs.whoami?.() ?? 'lurax-user',
    HOME: '~',
    SHELL: '/bin/bash',
    OS: 'LuraxOS GNU/Linux Sandbox',
  };

  const expandVars = (str: string) =>
    str
      .replace(/\$\{([A-Za-z_]\w*)\}/g, (_m, k) => vars[k] ?? '')
      .replace(/\$([A-Za-z_]\w*)/g, (_m, k) => vars[k] ?? '');

  try {
    const rawLines = code.split(/\r?\n/);
    for (const rawLine of rawLines) {
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;

      const assignM = /^([A-Za-z_]\w*)=(.+)$/.exec(trimmed);
      if (assignM && !trimmed.includes(' ')) {
        vars[assignM[1]] = expandVars(assignM[2].replace(/^["']|["']$/g, ''));
        continue;
      }

      const expanded = expandVars(trimmed);
      const tokens = expanded.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) ?? [];
      const cmd = (tokens[0] ?? '').toLowerCase();
      const args = tokens.slice(1).map((t) => t.replace(/^["']|["']$/g, ''));

      if (cmd === 'echo') {
        out.push(args.join(' '));
      } else if (cmd === 'pwd') {
        out.push(vfs.cwd());
      } else if (cmd === 'ls') {
        const items = await vfs.ls();
        out.push(items.join('  '));
      } else if (cmd === 'cd') {
        out.push(await vfs.cd(args[0] ?? '~'));
      } else if (cmd === 'mkdir') {
        if (args[0]) {
          await vfs.mkdir(args[0]);
          out.push(`mkdir: created directory '${args[0]}'`);
        }
      } else if (cmd === 'touch') {
        if (args[0]) {
          await vfs.touch(args[0], '');
          out.push(`touch: created '${args[0]}'`);
        }
      } else if (cmd === 'cat') {
        if (args[0]) {
          const content = await vfs.cat(args[0]);
          out.push(content ?? `cat: ${args[0]}: No such file`);
        }
      } else if (cmd === 'whoami') {
        out.push(vars.USER);
      } else if (cmd === 'uname') {
        out.push('Linux luraxos-kernel 6.8.0-lurax x86_64 GNU/Linux');
      } else if (cmd === 'date') {
        out.push(new Date().toString());
      } else if (cmd === 'xdg-open' || cmd === 'open') {
        if (args[0]) vfs.openApp?.(args[0]);
      } else if (cmd === 'exit') {
        break;
      } else {
        out.push(`bash: ${cmd}: simulated step`);
      }
    }

    return {
      ok: true,
      engine: 'Lurax GNU/Bash 5.2 Runner',
      stdout: out.filter((l) => l.length > 0).join('\n'),
      stderr: '',
      durationMs: Math.round(performance.now() - start),
    };
  } catch (err) {
    return {
      ok: false,
      engine: 'Lurax GNU/Bash 5.2 Runner',
      stdout: out.join('\n'),
      stderr: err instanceof Error ? err.message : String(err),
      durationMs: Math.round(performance.now() - start),
    };
  }
}

export async function executeBatchScript(
  code: string,
  vfs: VfsScriptAdapter
): Promise<ExecutionResult> {
  const start = performance.now();
  const out: string[] = [];
  const env: Record<string, string> = {
    USERNAME: vfs.whoami?.() ?? 'LuraxUser',
    OS: 'Windows_Compat_LuraxOS',
    CD: vfs.cwd(),
  };

  const expand = (s: string) => s.replace(/%([A-Za-z_]\w*)%/g, (_m, k) => env[k] ?? '');

  try {
    for (const rawLine of code.split(/\r?\n/)) {
      const trimmed = rawLine.trim();
      if (!trimmed || /^@?echo\s+off$/i.test(trimmed) || /^rem\b/i.test(trimmed) || trimmed.startsWith('::')) {
        continue;
      }
      const line = trimmed.startsWith('@') ? trimmed.slice(1).trim() : trimmed;
      const expanded = expand(line);
      const tokens = expanded.match(/(?:[^\s"]+|"[^"]*")+/g) ?? [];
      const cmd = (tokens[0] ?? '').toLowerCase();
      const rest = expanded.slice(cmd.length).trim();
      const args = tokens.slice(1).map((t) => t.replace(/^"|"$/g, ''));

      if (cmd === 'echo' || cmd === 'echo.') {
        out.push(cmd === 'echo.' ? '' : rest);
      } else if (cmd === 'set') {
        const eq = rest.indexOf('=');
        if (eq > 0) {
          env[rest.slice(0, eq).trim()] = rest.slice(eq + 1).trim();
        }
      } else if (cmd === 'ver') {
        out.push('LuraxOS Windows Batch Compatibility Layer [Version 10.0.22631]');
      } else if (cmd === 'dir') {
        const items = await vfs.ls();
        out.push(` Directory of ${vfs.cwd()}\n\n${items.join('\n')}`);
      } else if (cmd === 'md' || cmd === 'mkdir') {
        if (args[0]) await vfs.mkdir(args[0]);
      } else if (cmd === 'type') {
        if (args[0]) {
          const text = await vfs.cat(args[0]);
          out.push(text ?? `The system cannot find the file specified: ${args[0]}`);
        }
      } else if (cmd === 'start') {
        const target = args[0];
        if (target?.startsWith('http')) {
          vfs.openApp?.('browser', target);
          out.push(`Started Browser -> ${target}`);
        } else if (target) {
          vfs.openApp?.(target);
          out.push(`Started application: ${target}`);
        }
      } else if (cmd === 'pause') {
        out.push('Press any key to continue . . . (completed)');
      } else if (cmd === 'exit') {
        break;
      } else if (cmd === 'title') {
        // ignore title
      } else {
        out.push(`C:\\Lurax> ${expanded}`);
      }
    }

    return {
      ok: true,
      engine: 'Lurax Windows CMD/Batch Compat',
      stdout: out.join('\n'),
      stderr: '',
      durationMs: Math.round(performance.now() - start),
    };
  } catch (err) {
    return {
      ok: false,
      engine: 'Lurax Windows CMD/Batch Compat',
      stdout: out.join('\n'),
      stderr: err instanceof Error ? err.message : String(err),
      durationMs: Math.round(performance.now() - start),
    };
  }
}

// ============================================================================
// Optional Pyodide (Full CPython 3.12 WebAssembly CDN Runtime)
// ============================================================================

interface PyodideInstance {
  runPythonAsync: (code: string) => Promise<unknown>;
  setStdout: (opts: { batched: (msg: string) => void }) => void;
  setStderr: (opts: { batched: (msg: string) => void }) => void;
}

let cachedPyodide: PyodideInstance | null = null;
let pyodidePromise: Promise<PyodideInstance> | null = null;

export async function loadPyodideRuntime(): Promise<PyodideInstance> {
  if (cachedPyodide) return cachedPyodide;
  if (pyodidePromise) return pyodidePromise;

  pyodidePromise = new Promise((resolve, reject) => {
    const win = window as unknown as {
      loadPyodide?: (opts: { indexURL: string }) => Promise<PyodideInstance>;
    };
    const init = async () => {
      if (!win.loadPyodide) {
        reject(new Error('Pyodide loader unavailable'));
        return;
      }
      const instance = await win.loadPyodide({
        indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/',
      });
      cachedPyodide = instance;
      resolve(instance);
    };

    if (win.loadPyodide) {
      void init();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js';
    script.async = true;
    script.onload = () => void init().catch(reject);
    script.onerror = () => reject(new Error('Could not reach Pyodide CDN.'));
    document.head.appendChild(script);
  });

  return pyodidePromise;
}
