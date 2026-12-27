// Small sums an AI writes to say where a color goes: "smooth(60, 0, dist(48, 70)) + 0.1 * noise(x / 9, y / 9)". Only what stands here can be called; nothing is run as code.

export type Value = number;
export type Scope = { /** What a name stands for at the tile that is looked at. */ names: Record<string, Value>; /** What can be called with a shape: its name is the first thing in the brackets. */ shaped: Record<string, (shape: string) => Value>;
  /** The same names as they are `n` tiles away, once for each side on which a tile has a neighbor. What `contour` looks at. */ beside?: (n: number) => Scope[] };
export type Formula = (s: Scope) => Value;
export class FormulaError extends Error {}

const hash = (i: number, j: number, seed: number) => { let h = Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) + Math.imul(seed | 0, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
/** Soft hills between 0 and 1, about one to each unit. */
export function noise(x: number, y: number, seed = 0): number {
  const i = Math.floor(x), j = Math.floor(y), [u, v] = [x - i, y - j].map(t => t * t * (3 - 2 * t)), at = (a: number, b: number) => hash(i + a, j + b, seed);
  return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
}
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** How many things each takes, at least and at most. */
const CALLS: Record<string, [number, number, (...a: number[]) => number]> = {
  sin: [1, 1, Math.sin], cos: [1, 1, Math.cos], abs: [1, 1, Math.abs], sqrt: [1, 1, v => Math.sqrt(Math.max(0, v))], floor: [1, 1, Math.floor], round: [1, 1, Math.round], exp: [1, 1, Math.exp], sign: [1, 1, Math.sign],
  atan2: [2, 2, Math.atan2], pow: [2, 2, (a, b) => Number.isInteger(b) ? a ** b : Math.sign(a) * Math.abs(a) ** b /* a root of something below 0 keeps its sign instead of stopping the picture */], min: [2, 9, Math.min], max: [2, 9, Math.max], mod: [2, 2, (a, b) => b ? ((a % b) + b) % b : 0], clamp: [1, 3, clamp],
  mix: [3, 3, (a, b, t) => a + (b - a) * t], smooth: [3, 3, (a, b, v) => { const t = a === b ? Number(v >= a) : clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }],
  noise: [2, 3, (x, y, s = 0) => noise(x, y, s)], cloud: [2, 3, (x, y, s = 0) => (noise(x, y, s) * 4 + noise(2 * x + 5, 2 * y, s + 1) * 2 + noise(4 * x, 4 * y + 9, s + 2)) / 7],
};
export const CALL_NAMES = Object.keys(CALLS);

/** So wide a line may be, in tiles. */
const WIDEST = 20;
/** Whether a line on which `f` is a whole number of steps passes a tile: it lies on or above the line, and a neighbor below it. The tiles that border on others in this way hang together, however steep or
 *  flat `f` is, and only the upper side of the line is taken, so it is one tile wide. The hair that is added keeps a line whole that runs exactly through the middles of a row. */
const contour = (f: Formula, step: Formula, wide: Formula | null): Formula => s => {
  const by = Math.abs(step(s)); if (!by || !s.beside) return 0;
  const level = (at: Scope) => Math.floor(f(at) / by + 1e-6), own = level(s), n = wide ? clamp(Math.round(wide(s)) || 1, 1, WIDEST) : 1;
  for (let i = 1; i <= n; i++) if (s.beside(i).some(at => level(at) < own)) return 1;
  return 0;
};

/** Reads a formula once; what it gives back is asked for every tile. `names` and `shapes` are all it may speak of. */
export function readFormula(text: string, names: readonly string[], shapes: readonly string[], shaped: readonly string[]): Formula {
  if (text.length > 2000) throw new FormulaError('A formula may have 2000 characters at most.');
  const parts = text.match(/\d+\.?\d*(?:e-?\d+)?|\.\d+|[A-Za-z_]\w*|&&|\|\||[<>=!]=|[-+*/%^<>()?:,!]|\S/g) ?? []; let at = 0, deep = 0, lines = false;
  const fail = (why: string): never => { throw new FormulaError(`“${text}”: ${why}`); }, next = () => parts[at], take = (p: string) => next() === p && (at++, true), need = (p: string) => { if (!take(p)) fail(`${p} is missing ${next() ? `before ${next()}` : 'at the end'}.`); };
  const two = (below: () => Formula, does: Record<string, (a: number, b: number) => number>) => (): Formula => { let l = below(); while (next() !== undefined && Object.hasOwn(does, next())) { const f = does[parts[at++]], a = l, b = below(); l = s => f(a(s), b(s)); } return l; };
  const one = (): Formula => {
    const p = parts[at++]; if (p === undefined) return fail('it stops too early.');
    if (/^[\d.]/.test(p)) { const v = Number(p); return Number.isFinite(v) ? () => v : fail(`${p} is no number.`); }
    if (p === '(') { const e = whole(); need(')'); return e; }
    if (!/^[A-Za-z_]/.test(p)) return fail(`${p} is not understood.`);
    if (!take('(')) return p === 'pi' ? () => Math.PI : names.includes(p) ? s => s.names[p] : fail(`there is no “${p}”. There is: ${[...names, 'pi'].join(', ')}.`);
    if (shaped.includes(p)) { const of = parts[at++] ?? ''; if (!shapes.includes(of)) fail(`there is no shape “${of}”.${shapes.length ? ` There is: ${shapes.join(', ')}.` : ''}`); need(')'); return s => s.shaped[p](of); }
    const line = p === 'contour'; if (line) { if (lines) fail('a contour cannot stand inside another.'); lines = true; }
    const given: Formula[] = []; if (!take(')')) { do given.push(whole()); while (take(',')); need(')'); }
    if (p === 'dist') { if (given.length !== 2) fail('dist takes 2 things: across and up.'); return s => Math.hypot(s.names.x - given[0](s), s.names.y - given[1](s)); }
    if (line) { lines = false; if (given.length < 2 || given.length > 3) fail('contour takes 2 to 3 things: a formula, the step from line to line, and how many tiles wide.'); return contour(given[0], given[1], given[2] ?? null); }
    if (!Object.hasOwn(CALLS, p)) fail(`there is no “${p}(”. There is: ${[...CALL_NAMES, 'dist', 'contour', ...shaped].join(', ')}.`);
    const [least, most, f] = CALLS[p]; if (given.length < least || given.length > most) fail(`${p} takes ${least === most ? least : `${least} to ${most}`} things.`);
    return s => f(...given.map(g => g(s)));
  };
  const sign = (): Formula => { if (take('-')) { const a = sign(); return s => -a(s); } if (take('+')) return sign(); if (take('!')) { const a = sign(); return s => a(s) ? 0 : 1; } const a = one(); if (!take('^')) return a; const b = sign(); return s => a(s) ** b(s); };
  const times = two(sign, { '*': (a, b) => a * b, '/': (a, b) => b ? a / b : 0, '%': (a, b) => b ? a % b : 0 }), sum = two(times, { '+': (a, b) => a + b, '-': (a, b) => a - b });
  const than = two(sum, { '<': (a, b) => +(a < b), '>': (a, b) => +(a > b), '<=': (a, b) => +(a <= b), '>=': (a, b) => +(a >= b), '==': (a, b) => +(Math.abs(a - b) < 1e-9), '!=': (a, b) => +(Math.abs(a - b) >= 1e-9) });
  const both = two(than, { '&&': (a, b) => +(!!a && !!b) }), any = two(both, { '||': (a, b) => +(!!a || !!b) });
  function whole(): Formula { if (++deep > 60) fail('it has too many brackets.'); const c = any(); let out = c; if (take('?')) { const a = whole(); need(':'); const b = whole(); out = s => c(s) ? a(s) : b(s); } deep--; return out; }
  const done = whole(); if (at < parts.length) fail(`${next()} is one too many.`); return done;
}
