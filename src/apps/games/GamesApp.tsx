import { useCallback, useEffect, useRef, useState } from 'react';
import { Bomb, Flag, Gamepad2, RotateCcw, Trophy } from 'lucide-react';

type GameTab = '2048' | 'snake' | 'minesweeper' | 'breaker';

// ============================================================================
// 1. 2048
// ============================================================================
function createEmpty2048(): number[][] {
  return Array.from({ length: 4 }, () => [0, 0, 0, 0]);
}

function addRandomTile(board: number[][]): number[][] {
  const copy = board.map((r) => [...r]);
  const empty: [number, number][] = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (copy[r][c] === 0) empty.push([r, c]);
    }
  }
  if (empty.length === 0) return copy;
  const [rr, cc] = empty[Math.floor(Math.random() * empty.length)];
  copy[rr][cc] = Math.random() < 0.9 ? 2 : 4;
  return copy;
}

function slideRowLeft(row: number[]): { next: number[]; gained: number } {
  const nonZero = row.filter((n) => n !== 0);
  const merged: number[] = [];
  let gained = 0;
  for (let i = 0; i < nonZero.length; i++) {
    if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
      const val = nonZero[i] * 2;
      merged.push(val);
      gained += val;
      i++;
    } else {
      merged.push(nonZero[i]);
    }
  }
  while (merged.length < 4) merged.push(0);
  return { next: merged, gained };
}

function rotateCW(b: number[][]): number[][] {
  return b[0].map((_, c) => b.map((row) => row[c]).reverse());
}

function Game2048() {
  const [board, setBoard] = useState<number[][]>(() =>
    addRandomTile(addRandomTile(createEmpty2048()))
  );
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => Number(localStorage.getItem('lurax_2048_best') || '0'));

  const reset = () => {
    setBoard(addRandomTile(addRandomTile(createEmpty2048())));
    setScore(0);
  };

  const move = useCallback((dir: 'left' | 'right' | 'up' | 'down') => {
    setBoard((prev) => {
      let cur = prev.map((r) => [...r]);
      const rotations = dir === 'left' ? 0 : dir === 'down' ? 1 : dir === 'right' ? 2 : 3;
      for (let i = 0; i < rotations; i++) cur = rotateCW(cur);

      let totalGained = 0;
      const slid = cur.map((row) => {
        const { next, gained } = slideRowLeft(row);
        totalGained += gained;
        return next;
      });

      let restored = slid;
      for (let i = 0; i < (4 - rotations) % 4; i++) restored = rotateCW(restored);

      if (JSON.stringify(restored) === JSON.stringify(prev)) return prev;

      if (totalGained > 0) {
        setScore((s) => {
          const ns = s + totalGained;
          setBest((b) => {
            const nb = Math.max(b, ns);
            localStorage.setItem('lurax_2048_best', String(nb));
            return nb;
          });
          return ns;
        });
      }
      return addRandomTile(restored);
    });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        move('left');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        move('right');
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        move('up');
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        move('down');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [move]);

  const tileColor = (v: number) => {
    switch (v) {
      case 0:
        return 'bg-slate-800/60 text-transparent';
      case 2:
        return 'bg-slate-200 text-slate-900';
      case 4:
        return 'bg-amber-100 text-slate-900';
      case 8:
        return 'bg-orange-400 text-white';
      case 16:
        return 'bg-orange-500 text-white';
      case 32:
        return 'bg-rose-500 text-white';
      case 64:
        return 'bg-rose-600 text-white';
      default:
        return 'bg-indigo-500 text-white';
    }
  };

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      <div className="w-full max-w-xs flex items-center justify-between text-xs tabular-nums">
        <div className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800">
          Score: <strong>{score}</strong>
        </div>
        <div className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 inline-flex items-center gap-1">
          <Trophy className="w-3.5 h-3.5 text-amber-400" />
          <strong>{best}</strong>
        </div>
        <button
          type="button"
          aria-label="Restart 2048"
          onClick={reset}
          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-4 gap-2 p-2.5 rounded-2xl bg-slate-900 border border-slate-800 w-full max-w-xs aspect-square">
        {board.flat().map((cell, idx) => (
          <div
            key={idx}
            className={`rounded-xl flex items-center justify-center text-lg font-bold font-mono tabular-nums transition-colors ${tileColor(
              cell
            )}`}
          >
            {cell || ''}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-1.5 w-36 text-xs">
        <div />
        <button type="button" onClick={() => move('up')} className="py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 font-semibold">↑</button>
        <div />
        <button type="button" onClick={() => move('left')} className="py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 font-semibold">←</button>
        <button type="button" onClick={() => move('down')} className="py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 font-semibold">↓</button>
        <button type="button" onClick={() => move('right')} className="py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 font-semibold">→</button>
      </div>
    </div>
  );
}

// ============================================================================
// 2. Snake Neon
// ============================================================================
function GameSnake() {
  const GRID = 16;
  const [snake, setSnake] = useState<{ x: number; y: number }[]>([
    { x: 8, y: 8 },
    { x: 7, y: 8 },
  ]);
  const dirRef = useRef({ x: 1, y: 0 });
  const [food, setFood] = useState({ x: 12, y: 8 });
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => Number(localStorage.getItem('lurax_snake_best') || '0'));
  const [gameOver, setGameOver] = useState(false);

  const reset = () => {
    setSnake([
      { x: 8, y: 8 },
      { x: 7, y: 8 },
    ]);
    dirRef.current = { x: 1, y: 0 };
    setFood({ x: 12, y: 8 });
    setScore(0);
    setGameOver(false);
  };

  const setDir = (dx: number, dy: number) => {
    if (dirRef.current.x === -dx && dirRef.current.y === -dy) return;
    dirRef.current = { x: dx, y: dy };
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setDir(0, -1);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setDir(0, 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setDir(-1, 0);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setDir(1, 0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (gameOver) return;
    const id = window.setInterval(() => {
      setSnake((prev) => {
        const d = dirRef.current;
        const head = {
          x: (prev[0].x + d.x + GRID) % GRID,
          y: (prev[0].y + d.y + GRID) % GRID,
        };
        if (prev.some((p) => p.x === head.x && p.y === head.y)) {
          setGameOver(true);
          return prev;
        }
        const next = [head, ...prev];
        if (head.x === food.x && head.y === food.y) {
          setScore((s) => {
            const ns = s + 10;
            setBest((b) => {
              const nb = Math.max(b, ns);
              localStorage.setItem('lurax_snake_best', String(nb));
              return nb;
            });
            return ns;
          });
          setFood({
            x: Math.floor(Math.random() * GRID),
            y: Math.floor(Math.random() * GRID),
          });
        } else {
          next.pop();
        }
        return next;
      });
    }, 135);
    return () => window.clearInterval(id);
  }, [food, gameOver]);

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      <div className="w-full max-w-xs flex items-center justify-between text-xs tabular-nums">
        <div className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800">
          Score: <strong>{score}</strong>
        </div>
        <div className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 inline-flex items-center gap-1">
          <Trophy className="w-3.5 h-3.5 text-cyan-400" />
          <strong>{best}</strong>
        </div>
        <button type="button" onClick={reset} className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700">
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      <div className="relative w-full max-w-[300px] aspect-square rounded-2xl bg-slate-900 border border-slate-800 p-2 grid grid-cols-16 gap-0.5">
        {Array.from({ length: GRID * GRID }).map((_, idx) => {
          const x = idx % GRID;
          const y = Math.floor(idx / GRID);
          const isHead = snake[0]?.x === x && snake[0]?.y === y;
          const isBody = snake.slice(1).some((s) => s.x === x && s.y === y);
          const isFood = food.x === x && food.y === y;
          return (
            <div
              key={idx}
              className={`rounded-xs ${
                isHead
                  ? 'bg-cyan-300'
                  : isBody
                  ? 'bg-cyan-500/80'
                  : isFood
                  ? 'bg-rose-500 rounded-full'
                  : 'bg-slate-800/40'
              }`}
            />
          );
        })}
        {gameOver && (
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-xs rounded-2xl flex flex-col items-center justify-center gap-2">
            <span className="text-sm font-bold text-rose-400">Game Over</span>
            <button
              type="button"
              onClick={reset}
              className="px-4 py-1.5 rounded-xl bg-cyan-600 text-white text-xs font-semibold"
            >
              Play Again
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 gap-1.5 w-36 text-xs">
        <div />
        <button type="button" onClick={() => setDir(0, -1)} className="py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 font-semibold">↑</button>
        <div />
        <button type="button" onClick={() => setDir(-1, 0)} className="py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 font-semibold">←</button>
        <button type="button" onClick={() => setDir(0, 1)} className="py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 font-semibold">↓</button>
        <button type="button" onClick={() => setDir(1, 0)} className="py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 font-semibold">→</button>
      </div>
    </div>
  );
}

// ============================================================================
// 3. Minesweeper Classic (8x8, 10 mines)
// ============================================================================
interface MineCell {
  mine: boolean;
  revealed: boolean;
  flagged: boolean;
  adj: number;
}

function createMineBoard(): MineCell[][] {
  const SIZE = 8;
  const MINES = 10;
  const board: MineCell[][] = Array.from({ length: SIZE }, () =>
    Array.from({ length: SIZE }, () => ({ mine: false, revealed: false, flagged: false, adj: 0 }))
  );
  let placed = 0;
  while (placed < MINES) {
    const r = Math.floor(Math.random() * SIZE);
    const c = Math.floor(Math.random() * SIZE);
    if (!board[r][c].mine) {
      board[r][c].mine = true;
      placed++;
    }
  }
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (board[r][c].mine) continue;
      let count = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (board[r + dr]?.[c + dc]?.mine) count++;
        }
      }
      board[r][c].adj = count;
    }
  }
  return board;
}

function GameMinesweeper() {
  const [board, setBoard] = useState<MineCell[][]>(() => createMineBoard());
  const [flagMode, setFlagMode] = useState(false);
  const [status, setStatus] = useState<'playing' | 'won' | 'lost'>('playing');

  const reset = () => {
    setBoard(createMineBoard());
    setStatus('playing');
  };

  const reveal = (r: number, c: number) => {
    if (status !== 'playing') return;
    const next = board.map((row) => row.map((cell) => ({ ...cell })));
    const target = next[r][c];

    if (flagMode) {
      if (!target.revealed) target.flagged = !target.flagged;
      setBoard(next);
      return;
    }
    if (target.flagged || target.revealed) return;

    if (target.mine) {
      for (const row of next) for (const cell of row) if (cell.mine) cell.revealed = true;
      setBoard(next);
      setStatus('lost');
      return;
    }

    const flood = (rr: number, cc: number) => {
      const cell = next[rr]?.[cc];
      if (!cell || cell.revealed || cell.flagged || cell.mine) return;
      cell.revealed = true;
      if (cell.adj === 0) {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) flood(rr + dr, cc + dc);
        }
      }
    };
    flood(r, c);

    const safeHidden = next.flat().filter((cell) => !cell.mine && !cell.revealed).length;
    if (safeHidden === 0) setStatus('won');
    setBoard(next);
  };

  const flagsUsed = board.flat().filter((c) => c.flagged).length;

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      <div className="w-full max-w-xs flex items-center justify-between text-xs">
        <div className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 inline-flex items-center gap-1.5">
          <Bomb className="w-3.5 h-3.5 text-rose-400" />
          <span>{10 - flagsUsed} left</span>
        </div>
        <button
          type="button"
          onClick={() => setFlagMode((v) => !v)}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border ${
            flagMode ? 'bg-amber-600 border-amber-500 text-white' : 'bg-slate-900 border-slate-800'
          }`}
        >
          <Flag className="w-3.5 h-3.5" />
          {flagMode ? 'Flag On' : 'Dig Mode'}
        </button>
        <button type="button" onClick={reset} className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700">
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-8 gap-1 p-2.5 rounded-2xl bg-slate-900 border border-slate-800 w-full max-w-xs aspect-square">
        {board.map((row, r) =>
          row.map((cell, c) => (
            <button
              key={`${r}-${c}`}
              type="button"
              onClick={() => reveal(r, c)}
              onContextMenu={(e) => {
                e.preventDefault();
                if (status !== 'playing' || cell.revealed) return;
                setBoard((prev) =>
                  prev.map((rw, ri) =>
                    rw.map((cl, ci) => (ri === r && ci === c ? { ...cl, flagged: !cl.flagged } : cl))
                  )
                );
              }}
              className={`rounded-md text-xs font-bold font-mono flex items-center justify-center ${
                cell.revealed
                  ? cell.mine
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-800/70 text-cyan-300'
                  : 'bg-slate-700 hover:bg-slate-600'
              }`}
            >
              {cell.revealed
                ? cell.mine
                  ? '💣'
                  : cell.adj > 0
                  ? cell.adj
                  : ''
                : cell.flagged
                ? '🚩'
                : ''}
            </button>
          ))
        )}
      </div>

      {status !== 'playing' && (
        <div className="text-xs font-semibold text-emerald-400">
          {status === 'won' ? 'Victory! All mines cleared.' : 'Boom! Click reset to try again.'}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 4. Brick Breaker
// ============================================================================
function GameBreaker() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const [status, setStatus] = useState<'playing' | 'won' | 'lost'>('playing');
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 320;
    const H = 260;
    let paddleX = W / 2 - 34;
    let ballX = W / 2;
    let ballY = H - 36;
    let vx = 2.4;
    let vy = -2.4;
    const bricks: { x: number; y: number; alive: boolean; color: string }[] = [];
    const colors = ['#f43f5e', '#f97316', '#eab308', '#22d3ee'];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 6; c++) {
        bricks.push({ x: 14 + c * 50, y: 20 + r * 20, alive: true, color: colors[r] });
      }
    }

    const onMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      paddleX = Math.max(0, Math.min(W - 68, ((e.clientX - rect.left) / rect.width) * W - 34));
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') paddleX = Math.max(0, paddleX - 18);
      if (e.key === 'ArrowRight') paddleX = Math.min(W - 68, paddleX + 18);
    };
    canvas.addEventListener('mousemove', onMouseMove);
    window.addEventListener('keydown', onKey);

    let raf = 0;
    let localScore = 0;
    let alive = true;

    const tick = () => {
      if (!alive) return;
      ballX += vx;
      ballY += vy;
      if (ballX < 6 || ballX > W - 6) vx = -vx;
      if (ballY < 6) vy = -vy;

      if (ballY > H - 22 && ballY < H - 10 && ballX >= paddleX && ballX <= paddleX + 68) {
        vy = -Math.abs(vy);
        vx += (ballX - (paddleX + 34)) * 0.04;
      }

      if (ballY > H + 10) {
        alive = false;
        setStatus('lost');
        return;
      }

      for (const b of bricks) {
        if (!b.alive) continue;
        if (ballX > b.x && ballX < b.x + 44 && ballY > b.y && ballY < b.y + 14) {
          b.alive = false;
          vy = -vy;
          localScore += 10;
          setScore(localScore);
        }
      }

      if (bricks.every((b) => !b.alive)) {
        alive = false;
        setStatus('won');
        return;
      }

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, W, H);

      for (const b of bricks) {
        if (!b.alive) continue;
        ctx.fillStyle = b.color;
        ctx.fillRect(b.x, b.y, 44, 13);
      }
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(paddleX, H - 18, 68, 8);
      ctx.beginPath();
      ctx.arc(ballX, ballY, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      canvas.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('keydown', onKey);
    };
  }, [nonce]);

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      <div className="w-full max-w-xs flex items-center justify-between text-xs">
        <div className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800">
          Score: <strong>{score}</strong>
        </div>
        <button
          type="button"
          onClick={() => {
            setScore(0);
            setStatus('playing');
            setNonce((n) => n + 1);
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Restart
        </button>
      </div>
      <canvas
        ref={canvasRef}
        width={320}
        height={260}
        className="rounded-2xl border border-slate-800 w-full max-w-xs bg-slate-900"
      />
      <div className="text-[11px] text-slate-400">
        {status === 'playing'
          ? 'Move mouse or use Left/Right arrows'
          : status === 'won'
          ? 'Stage cleared!'
          : 'Ball missed! Click Restart.'}
      </div>
    </div>
  );
}

// ============================================================================
// Arcade Shell
// ============================================================================
export default function GamesApp() {
  const [game, setGame] = useState<GameTab>('2048');

  const tabs: { id: GameTab; label: string }[] = [
    { id: '2048', label: '2048' },
    { id: 'snake', label: 'Snake Neon' },
    { id: 'minesweeper', label: 'Minesweeper' },
    { id: 'breaker', label: 'Brick Breaker' },
  ];

  return (
    <div className="h-full flex flex-col bg-slate-950 text-slate-100">
      <div className="px-4 py-2.5 border-b border-slate-800 bg-slate-900/90 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Gamepad2 className="w-4 h-4 text-orange-400" />
          <span className="text-xs font-bold">Lurax Arcade</span>
        </div>
        <div className="flex items-center gap-1 overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setGame(t.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                game === t.id
                  ? 'bg-orange-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto flex items-center justify-center p-4">
        {game === '2048' && <Game2048 />}
        {game === 'snake' && <GameSnake />}
        {game === 'minesweeper' && <GameMinesweeper />}
        {game === 'breaker' && <GameBreaker />}
      </div>
    </div>
  );
}
