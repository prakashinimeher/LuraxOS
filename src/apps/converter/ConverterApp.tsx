import { useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';

type TabKind = 'units' | 'data' | 'dev';

const LENGTH_FACTORS: Record<string, number> = {
  m: 1,
  km: 1000,
  cm: 0.01,
  mm: 0.001,
  mi: 1609.344,
  ft: 0.3048,
  in: 0.0254,
};

const DATA_FACTORS: Record<string, number> = {
  B: 1,
  KB: 1024,
  MB: 1024 ** 2,
  GB: 1024 ** 3,
  TB: 1024 ** 4,
};

export default function ConverterApp() {
  const [tab, setTab] = useState<TabKind>('units');
  const [val, setVal] = useState('10');
  const [fromUnit, setFromUnit] = useState('km');
  const [toUnit, setToUnit] = useState('mi');

  const [dataVal, setDataVal] = useState('2');
  const [fromData, setFromData] = useState('GB');
  const [toData, setToData] = useState('MB');

  const [rawText, setRawText] = useState('Hello LuraxOS!');
  const [hexColor, setHexColor] = useState('#3b82f6');

  const num = Number(val);
  const unitResult = Number.isFinite(num)
    ? ((num * LENGTH_FACTORS[fromUnit]) / LENGTH_FACTORS[toUnit]).toFixed(4)
    : '—';

  const dNum = Number(dataVal);
  const dataResult = Number.isFinite(dNum)
    ? ((dNum * DATA_FACTORS[fromData]) / DATA_FACTORS[toData]).toFixed(2)
    : '—';

  const rgb = (() => {
    const clean = hexColor.replace('#', '');
    if (clean.length !== 6) return 'rgb(0, 0, 0)';
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgb(${r}, ${g}, ${b})`;
  })();

  const base64Encoded = (() => {
    try {
      return btoa(unescape(encodeURIComponent(rawText)));
    } catch {
      return 'Invalid UTF-8';
    }
  })();

  return (
    <div className="h-full flex flex-col bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ArrowLeftRight className="w-4 h-4 text-blue-500" />
          <h2 className="text-sm font-semibold">Unit & Dev Converter</h2>
        </div>
        <div className="flex gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 text-xs">
          {(
            [
              { id: 'units', label: 'Length' },
              { id: 'data', label: 'Data Size' },
              { id: 'dev', label: 'Base64 & Color' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-2.5 py-1 rounded-md font-medium ${
                tab === t.id ? 'bg-white dark:bg-slate-800 shadow-sm' : 'text-slate-500'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-5 max-w-lg w-full mx-auto space-y-4">
        {tab === 'units' && (
          <div className="space-y-4 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-slate-500">Value</label>
                <input
                  type="number"
                  value={val}
                  onChange={(e) => setVal(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg text-sm font-mono bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-slate-500">From</label>
                <select
                  value={fromUnit}
                  onChange={(e) => setFromUnit(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg text-sm bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                >
                  {Object.keys(LENGTH_FACTORS).map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-slate-500">Convert To</label>
              <select
                value={toUnit}
                onChange={(e) => setToUnit(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              >
                {Object.keys(LENGTH_FACTORS).map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
            <div className="p-4 rounded-xl bg-blue-600/10 border border-blue-500/20 text-center">
              <div className="text-xs text-slate-500">Result</div>
              <div className="text-2xl font-mono font-semibold tabular-nums mt-1">
                {unitResult} {toUnit}
              </div>
            </div>
          </div>
        )}

        {tab === 'data' && (
          <div className="space-y-4 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                value={dataVal}
                onChange={(e) => setDataVal(e.target.value)}
                className="px-3 py-2 rounded-lg text-sm font-mono bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
              <select
                value={fromData}
                onChange={(e) => setFromData(e.target.value)}
                className="px-3 py-2 rounded-lg text-sm bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              >
                {Object.keys(DATA_FACTORS).map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
            <select
              value={toData}
              onChange={(e) => setToData(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
            >
              {Object.keys(DATA_FACTORS).map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
            <div className="p-4 rounded-xl bg-blue-600/10 border border-blue-500/20 text-center">
              <div className="text-2xl font-mono font-semibold tabular-nums">
                {dataResult} {toData}
              </div>
            </div>
          </div>
        )}

        {tab === 'dev' && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
              <label className="text-xs font-semibold">Text to Base64</label>
              <textarea
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                rows={3}
                className="w-full p-2.5 rounded-lg text-xs font-mono bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
              <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-900 text-xs font-mono break-all select-all">
                {base64Encoded}
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  aria-label="Pick color"
                  value={hexColor}
                  onChange={(e) => setHexColor(e.target.value)}
                  className="w-10 h-10 rounded cursor-pointer border-0"
                />
                <div className="text-xs font-mono">
                  <div className="font-semibold">{hexColor}</div>
                  <div className="text-slate-500">{rgb}</div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
