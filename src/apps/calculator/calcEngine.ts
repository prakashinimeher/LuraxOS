export interface CalcHistoryEntry {
  id: string;
  expression: string;
  result: string;
  timestamp: number;
}

const SAFE_MATH_TOKENS = /^[0-9+\-*/().%\s^eE,a-zA-Z]+$/;

/**
 * Evaluates mathematical expressions safely using a recursive-descent parser
 * (no eval or Function constructor). Supports +, -, *, /, %, ^, parentheses,
 * and scientific functions: sin, cos, tan, asin, acos, atan, sqrt, cbrt, abs, ln, log, exp, fact, pi, e.
 */
export function evaluateExpression(rawInput: string, angleMode: 'deg' | 'rad' = 'deg'): string {
  const expr = rawInput
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, 'pi')
    .trim();

  if (!expr) return '0';
  if (!SAFE_MATH_TOKENS.test(expr)) {
    throw new Error('Invalid characters');
  }

  const tokens = tokenize(expr);
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const toRad = (val: number) => (angleMode === 'deg' ? (val * Math.PI) / 180 : val);
  const fromRad = (val: number) => (angleMode === 'deg' ? (val * 180) / Math.PI : val);

  function parseExpression(): number {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = consume();
      const right = parsePower();
      if (op === '*') left = left * right;
      else if (op === '/') {
        if (right === 0) throw new Error('Division by zero');
        left = left / right;
      } else {
        left = left % right;
      }
    }
    return left;
  }

  function parsePower(): number {
    const base = parseUnary();
    if (peek() === '^') {
      consume();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number {
    if (peek() === '+') {
      consume();
      return parseUnary();
    }
    if (peek() === '-') {
      consume();
      return -parseUnary();
    }
    return parsePostfix();
  }

  function parsePostfix(): number {
    let val = parsePrimary();
    while (peek() === '%') {
      consume();
      val = val / 100;
    }
    return val;
  }

  function parsePrimary(): number {
    const tok = peek();
    if (tok === undefined) throw new Error('Unexpected end of expression');

    if (tok === '(') {
      consume();
      const val = parseExpression();
      if (consume() !== ')') throw new Error('Missing closing parenthesis');
      return val;
    }

    if (/^\d+(\.\d+)?([eE][+-]?\d+)?$/.test(tok) || /^\.\d+$/.test(tok)) {
      consume();
      return Number(tok);
    }

    if (/^[a-zA-Z]+$/.test(tok)) {
      consume();
      const lower = tok.toLowerCase();
      if (lower === 'pi') return Math.PI;
      if (lower === 'e') return Math.E;

      if (peek() !== '(') throw new Error(`Expected '(' after ${tok}`);
      consume();
      const arg = parseExpression();
      if (consume() !== ')') throw new Error('Missing closing parenthesis');

      switch (lower) {
        case 'sin':
          return Math.sin(toRad(arg));
        case 'cos':
          return Math.cos(toRad(arg));
        case 'tan':
          return Math.tan(toRad(arg));
        case 'asin':
          return fromRad(Math.asin(arg));
        case 'acos':
          return fromRad(Math.acos(arg));
        case 'atan':
          return fromRad(Math.atan(arg));
        case 'sqrt':
          if (arg < 0) throw new Error('Invalid square root');
          return Math.sqrt(arg);
        case 'cbrt':
          return Math.cbrt(arg);
        case 'abs':
          return Math.abs(arg);
        case 'ln':
          if (arg <= 0) throw new Error('Invalid logarithm');
          return Math.log(arg);
        case 'log':
          if (arg <= 0) throw new Error('Invalid logarithm');
          return Math.log10(arg);
        case 'exp':
          return Math.exp(arg);
        case 'fact': {
          if (arg < 0 || !Number.isInteger(arg) || arg > 170) throw new Error('Invalid factorial');
          let r = 1;
          for (let i = 2; i <= arg; i++) r *= i;
          return r;
        }
        default:
          throw new Error(`Unknown function: ${tok}`);
      }
    }

    throw new Error(`Unexpected token: ${tok}`);
  }

  const result = parseExpression();
  if (pos < tokens.length) {
    throw new Error(`Unexpected token: ${tokens[pos]}`);
  }
  if (!Number.isFinite(result)) {
    throw new Error('Result undefined');
  }

  // Eliminate floating point artifacts like 0.1 + 0.2 = 0.30000000000000004
  const rounded = Math.abs(result) < 1e-12 ? 0 : Number(result.toPrecision(12));
  return String(rounded);
}

function tokenize(expr: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let num = '';
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        num += expr[i++];
      }
      if ((expr[i] === 'e' || expr[i] === 'E') && (/[0-9+-]/.test(expr[i + 1] ?? ''))) {
        num += expr[i++];
        if (expr[i] === '+' || expr[i] === '-') num += expr[i++];
        while (i < expr.length && /[0-9]/.test(expr[i])) num += expr[i++];
      }
      tokens.push(num);
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let id = '';
      while (i < expr.length && /[a-zA-Z]/.test(expr[i])) {
        id += expr[i++];
      }
      tokens.push(id);
      continue;
    }
    if ('+-*/^()%'.includes(ch)) {
      tokens.push(ch);
      i++;
      continue;
    }
    throw new Error(`Unsupported character: ${ch}`);
  }
  return tokens;
}
