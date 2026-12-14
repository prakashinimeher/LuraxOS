import { useCallback, useEffect, useState } from 'react';
import { Delete, History, Trash2 } from 'lucide-react';
import { evaluateExpression, type CalcHistoryEntry } from './calcEngine';

export default function CalculatorApp() {
  const [expression, setExpression] = useState('');
  const [display, setDisplay] = useState('0');
  const [error, setError] = useState<string | null>(null);
  const [scientific, setScientific] = useState(false);
  const [angleMode, setAngleMode] = useState<'deg' | 'rad'>('deg');
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<CalcHistoryEntry[]>([]);

  const append = useCallback((token: string) => {
    setError(null);
    setExpression((prev) => {
      const next = prev + token;
      setDisplay(next);
      return next;
    });
  }, []);

  const clearAll = useCallback(() => {
    setExpression('');
    setDisplay('0');
    setError(null);
  }, []);

  const backspace = useCallback(() => {
    setError(null);
    setExpression((prev) => {
      const next = prev.slice(0, -1);
      setDisplay(next || '0');
      return next;
    });
  }, []);

  const compute = useCallback(() => {
    if (!expression.trim()) return;
    try {
      const res = evaluateExpression(expression, angleMode);
      setHistory((prev) => [
        { id: `${Date.now()}`, expression, result: res, timestamp: Date.now() },
        ...prev.slice(0, 29),
      ]);
      setDisplay(res);
      setExpression(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    }
  }, [expression, angleMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (/^[0-9+\-*/().%^]$/.test(e.key)) {
        append(e.key);
      } else if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        compute();
      } else if (e.key === 'Backspace') {
        backspace();
      } else if (e.key === 'Escape') {
        clearAll();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [append, backspace, clearAll, compute]);

  const toggleSign = () => {
    if (!expression) return;
    if (expression.startsWith('-')) {
      const next = expression.slice(1);
      setExpression(next);
      setDisplay(next || '0');
    } else {
      const next = `-${expression}`;
      setExpression(next);
      setDisplay(next);
    }
  };

  const sciButtons = [
    { label: 'sin', val: 'sin(' },
    { label: 'cos', val: 'cos(' },
    { label: 'tan', val: 'tan(' },
    { label: '√', val: 'sqrt(' },
    { label: 'ln', val: 'ln(' },
    { label: 'log', val: 'log(' },
    { label: 'xʸ', val: '^' },
    { label: 'π', val: 'pi' },
    { label: 'e', val: 'e' },
    { label: 'n!', val: 'fact(' },
  ];

  const mainButtons = [
    { label: 'C', action: clearAll, style: 'muted' },
    { label: '(', action: () => append('('), style: 'muted' },
    { label: ')', action: () => append(')'), style: 'muted' },
    { label: '÷', action: () => append('/'), style: 'op' },
    { label: '7', action: () => append('7'), style: 'num' },
    { label: '8', action: () => append('8'), style: 'num' },
    { label: '9', action: () => append('9'), style: 'num' },
    { label: '×', action: () => append('*'), style: 'op' },
    { label: '4', action: () => append('4'), style: 'num' },
    { label: '5', action: () => append('5'), style: 'num' },
    { label: '6', action: () => append('6'), style: 'num' },
    { label: '−', action: () => append('-'), style: 'op' },
    { label: '1', action: () => append('1'), style: 'num' },
    { label: '2', action: () => append('2'), style: 'num' },
    { label: '3', action: () => append('3'), style: 'num' },
    { label: '+', action: () => append('+'), style: 'op' },
    { label: '±', action: toggleSign, style: 'num' },
    { label: '0', action: () => append('0'), style: 'num' },
    { label: '.', action: () => append('.'), style: 'num' },
    { label: '=', action: compute, style: 'eq' },
  ];

  return (
    <div className="h-full flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-3 gap-2.5">
      {/* Top Mode Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-200/80 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setScientific(false)}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              !scientific
                ? 'bg-white dark:bg-slate-800 shadow-sm'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            Standard
          </button>
          <button
            type="button"
            onClick={() => setScientific(true)}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              scientific
                ? 'bg-white dark:bg-slate-800 shadow-sm'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            Scientific
          </button>
        </div>

        <div className="flex items-center gap-1">
          {scientific && (
            <button
              type="button"
              onClick={() => setAngleMode((m) => (m === 'deg' ? 'rad' : 'deg'))}
              className="px-2 py-1 rounded-lg text-[11px] font-mono font-semibold bg-slate-200/80 dark:bg-slate-900"
            >
              {angleMode.toUpperCase()}
            </button>
          )}
          <button
            type="button"
            aria-label="Toggle Calculation History"
            onClick={() => setShowHistory((v) => !v)}
            className={`p-1.5 rounded-lg ${
              showHistory ? 'bg-blue-600/15 text-blue-500' : 'hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
          >
            <History className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Display */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 text-right">
        <div className="text-xs text-slate-400 font-mono truncate min-h-[16px]">
          {expression || ' '}
        </div>
        <div
          data-testid="calc-display"
          className="text-2xl sm:text-3xl font-mono font-semibold tabular-nums truncate mt-1"
        >
          {error ?? display}
        </div>
      </div>

      {showHistory ? (
        <div className="flex-1 flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="font-semibold">History</span>
            {history.length > 0 && (
              <button
                type="button"
                onClick={() => setHistory([])}
                className="text-rose-500 inline-flex items-center gap-1"
              >
                <Trash2 className="w-3 h-3" />
                Clear
              </button>
            )}
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {history.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">No calculations yet.</p>
            ) : (
              history.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setExpression(item.result);
                    setDisplay(item.result);
                    setShowHistory(false);
                  }}
                  className="w-full text-right p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <div className="text-[11px] text-slate-400 font-mono">{item.expression} =</div>
                  <div className="text-sm font-mono font-semibold tabular-nums">{item.result}</div>
                </button>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col gap-1.5 min-h-0">
          {/* Percent & Backspace Row */}
          <div className="grid grid-cols-5 gap-1.5">
            {scientific ? (
              sciButtons.slice(0, 5).map((b) => (
                <button
                  key={b.label}
                  type="button"
                  onClick={() => append(b.val)}
                  className="py-1.5 rounded-lg text-xs font-mono font-medium bg-slate-200/70 dark:bg-slate-800 hover:bg-slate-300/70 dark:hover:bg-slate-700"
                >
                  {b.label}
                </button>
              ))
            ) : null}
          </div>

          {scientific && (
            <div className="grid grid-cols-5 gap-1.5">
              {sciButtons.slice(5).map((b) => (
                <button
                  key={b.label}
                  type="button"
                  onClick={() => append(b.val)}
                  className="py-1.5 rounded-lg text-xs font-mono font-medium bg-slate-200/70 dark:bg-slate-800 hover:bg-slate-300/70 dark:hover:bg-slate-700"
                >
                  {b.label}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={() => append('%')}
              className="py-2 rounded-lg text-xs font-semibold bg-slate-200/70 dark:bg-slate-800 hover:bg-slate-300/70 dark:hover:bg-slate-700"
            >
              %
            </button>
            <button
              type="button"
              aria-label="Backspace"
              onClick={backspace}
              className="col-span-3 py-2 rounded-lg text-xs font-semibold bg-slate-200/70 dark:bg-slate-800 hover:bg-slate-300/70 dark:hover:bg-slate-700 flex items-center justify-center gap-1"
            >
              <Delete className="w-4 h-4" />
              Backspace
            </button>
          </div>

          {/* Main Keypad */}
          <div className="flex-1 grid grid-cols-4 gap-1.5">
            {mainButtons.map((btn) => (
              <button
                key={btn.label}
                type="button"
                onClick={btn.action}
                className={`rounded-xl text-sm font-semibold transition-colors ${
                  btn.style === 'eq'
                    ? 'bg-blue-600 hover:bg-blue-500 text-white'
                    : btn.style === 'op'
                    ? 'bg-blue-600/15 text-blue-600 dark:text-blue-400 hover:bg-blue-600/25'
                    : btn.style === 'muted'
                    ? 'bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300/80 dark:hover:bg-slate-700'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
