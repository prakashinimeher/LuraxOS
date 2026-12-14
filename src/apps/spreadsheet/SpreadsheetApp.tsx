import { useState } from 'react';
import { Download, FolderPlus, Table } from 'lucide-react';
import { createTextFile, ROOT_FOLDER_IDS } from '../../core/FileSystem/vfsDb';
import { osEventBus } from '../../core/EventSystem/eventBus';
import { useOSStore } from '../../stores/useOSStore';

const COLS = ['A', 'B', 'C', 'D', 'E', 'F'];
const ROWS = 14;

function evalCellValue(
  raw: string,
  grid: Record<string, string>,
  visited = new Set<string>()
): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('=')) return raw;
  const expr = trimmed.slice(1).trim().toUpperCase();

  const sumMatch = /^SUM\(([A-F]\d+):([A-F]\d+)\)$/.exec(expr);
  if (sumMatch) {
    const startCol = COLS.indexOf(sumMatch[1][0]);
    const startRow = Number(sumMatch[1].slice(1));
    const endCol = COLS.indexOf(sumMatch[2][0]);
    const endRow = Number(sumMatch[2].slice(1));
    let total = 0;
    for (let r = Math.min(startRow, endRow); r <= Math.max(startRow, endRow); r++) {
      for (let c = Math.min(startCol, endCol); c <= Math.max(startCol, endCol); c++) {
        const key = `${COLS[c]}${r}`;
        if (visited.has(key)) continue;
        visited.add(key);
        const n = Number(evalCellValue(grid[key] ?? '0', grid, visited));
        if (Number.isFinite(n)) total += n;
      }
    }
    return String(total);
  }

  // Replace simple cell references like A1 with numeric values
  const replaced = expr.replace(/[A-F]\d+/g, (ref) => {
    if (visited.has(ref)) return '0';
    visited.add(ref);
    const v = Number(evalCellValue(grid[ref] ?? '0', grid, visited));
    return Number.isFinite(v) ? String(v) : '0';
  });

  if (!/^[0-9+\-*/().\s]+$/.test(replaced)) return '#ERR';
  try {
    const out = Function(`"use strict"; return (${replaced});`)() as unknown;
    return typeof out === 'number' && Number.isFinite(out) ? String(Number(out.toFixed(4))) : '#ERR';
  } catch {
    return '#ERR';
  }
}

export default function SpreadsheetApp() {
  const pushNotification = useOSStore((s) => s.pushNotification);
  const [grid, setGrid] = useState<Record<string, string>>({
    A1: 'Item',
    B1: 'Cost',
    A2: 'Storage',
    B2: '45',
    A3: 'Domain',
    B3: '15',
    A4: 'Total',
    B4: '=SUM(B2:B3)',
  });
  const [activeCell, setActiveCell] = useState('A1');

  const toCsv = () => {
    const lines: string[] = [];
    for (let r = 1; r <= ROWS; r++) {
      lines.push(
        COLS.map((c) => {
          const val = evalCellValue(grid[`${c}${r}`] ?? '', grid);
          return `"${val.replace(/"/g, '""')}"`;
        }).join(',')
      );
    }
    return lines.join('\n');
  };

  const handleSaveCsv = async () => {
    const csv = toCsv();
    const saved = await createTextFile(
      ROOT_FOLDER_IDS.DOCUMENTS,
      `Sheet_${new Date().toISOString().slice(11, 19).replace(/:/g, '-')}.csv`,
      csv
    );
    osEventBus.emit('vfs:changed', { reason: 'sheet-save' });
    pushNotification({
      title: 'Spreadsheet saved',
      message: `Saved ${saved.name} in Documents.`,
      appId: 'files',
      type: 'success',
    });
  };

  const handleDownloadCsv = () => {
    const blob = new Blob([toCsv()], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lurax-sheet-${Date.now()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="h-full flex flex-col bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 flex-1 min-w-[180px]">
          <Table className="w-4 h-4 text-emerald-500 shrink-0" />
          <span className="font-mono font-semibold w-8">{activeCell}</span>
          <input
            type="text"
            aria-label="Formula bar"
            value={grid[activeCell] ?? ''}
            onChange={(e) => setGrid((g) => ({ ...g, [activeCell]: e.target.value }))}
            placeholder="Value or formula (e.g. =SUM(B2:B3))"
            className="flex-1 px-2.5 py-1 rounded-lg font-mono bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
          />
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleSaveCsv}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            Save CSV
          </button>
          <button
            type="button"
            aria-label="Download CSV"
            onClick={handleDownloadCsv}
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
          >
            <Download className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-slate-100 dark:bg-slate-900 text-slate-500">
              <th className="w-10 border border-slate-200 dark:border-slate-800 py-1.5" />
              {COLS.map((c) => (
                <th
                  key={c}
                  className="min-w-[90px] border border-slate-200 dark:border-slate-800 py-1.5 font-semibold"
                >
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: ROWS }).map((_, rIdx) => {
              const r = rIdx + 1;
              return (
                <tr key={r}>
                  <td className="border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-center text-slate-400 font-mono">
                    {r}
                  </td>
                  {COLS.map((c) => {
                    const key = `${c}${r}`;
                    const isFocused = activeCell === key;
                    const display = isFocused
                      ? grid[key] ?? ''
                      : evalCellValue(grid[key] ?? '', grid);
                    return (
                      <td
                        key={key}
                        className={`border border-slate-200 dark:border-slate-800 p-0 ${
                          isFocused ? 'ring-2 ring-inset ring-blue-500' : ''
                        }`}
                      >
                        <input
                          type="text"
                          value={display}
                          aria-label={`Cell ${key}`}
                          onFocus={() => setActiveCell(key)}
                          onChange={(e) =>
                            setGrid((g) => ({ ...g, [key]: e.target.value }))
                          }
                          className="w-full px-2 py-1.5 bg-transparent outline-none font-mono"
                        />
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
