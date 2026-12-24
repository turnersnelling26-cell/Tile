// Where an installer measures from: layout lines with a mark at both ends, the first tile, and the sizes to check on site.
import { bounds, type Point, type Ring } from '../core/geometry.ts';
import type { FieldLayer, Surface } from '../core/job.ts';
import { contains, type LayerPieces, type Piece } from '../core/layout.ts';
import type { LaidSheet } from '../core/sheets.ts';

/** A point on the edge of the surface: this far (mm) from one corner, towards the next. Corners count from 1, as in the app's list. */
export type Mark = { at: Point; from: number; towards: number; distance: number };
/** A straight line across the surface, to snap between two marks. */
export type Guide = { a: Mark; b: Mark };
export type SetOut = {
  /** The tile to lay first, and the point on it where the two lines cross: its corner, or the middle of a hexagon.
   *  Null where no tile keeps such a point, so there is nothing to snap lines through. */ first: Piece; at: Point | null;
  /** `at` is the lower left corner of a tile that lies straight. */ lowerLeft: boolean;
  /** Along the tile's bottom, and up its left side. Null where the line would run along the edge of the surface itself. */ lines: [Guide | null, Guide | null];
  /** It is in the lowest row of whole tiles on a wall. */ lowest: boolean;
  /** For tile on sheets: the whole sheet to lay first. `first` is then its lowest tile on the left. */ sheet: LaidSheet | null;
};

const markOn = (r: Ring, i: number, at: Point): Mark => {
  const n = r.length, j = (i + 1) % n, a = Math.hypot(at[0] - r[i][0], at[1] - r[i][1]), b = Math.hypot(at[0] - r[j][0], at[1] - r[j][1]);
  return a <= b ? { at, from: i + 1, towards: j + 1, distance: a } : { at, from: j + 1, towards: i + 1, distance: b }; // the shorter measurement is the safer one
};

/** The line through a point at an angle, as far as the edge of the surface on both sides. Openings do not stop it. */
export function guide(outline: Ring, [x, y]: Point, deg: number): Guide | null {
  const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180), hits: { t: number; edge: number }[] = [];
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % outline.length], dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy), det = c * dy - s * dx;
    if (Math.abs(det) < 1e-9 * len) return; // runs along it
    const t = ((p[0] - x) * dy - (p[1] - y) * dx) / det, u = ((p[0] - x) * s - (p[1] - y) * c) / det;
    if (u > -1e-9 && u < 1 + 1e-9) hits.push({ t, edge: i });
  });
  hits.sort((a, b) => a.t - b.t);
  for (let i = 0; i + 1 < hits.length; i++) {
    const [a, b] = [hits[i], hits[i + 1]], m = (a.t + b.t) / 2;
    if (b.t - a.t < 0.01 || a.t > 0.01 || b.t < -0.01 || !contains([outline], [x + c * m, y + s * m])) continue;
    // Along an edge there is nothing to draw. A hair to each side tells.
    if (!contains([outline], [x + c * m - s * 0.01, y + s * m + c * 0.01]) || !contains([outline], [x + c * m + s * 0.01, y + s * m - c * 0.01])) return null;
    return { a: markOn(outline, a.edge, [x + c * a.t, y + s * a.t]), b: markOn(outline, b.edge, [x + c * b.t, y + s * b.t]) };
  }
  return null;
}

const mid = (r: Ring): Point => { const b = bounds([r]); return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]; };
/** The first tile of a field: on a wall, in the lowest row of whole tiles, nearest its middle; otherwise the whole tile nearest the middle.
 *  Null when nothing is laid. */
export function setOut(surface: Surface, { layer, pieces, sheets }: LayerPieces): SetOut | null {
  if (!pieces.length) return null;
  const { rotationDeg, pattern } = layer as FieldLayer, starts = new Map((sheets ?? []).flatMap(s => s.whole ? [[s.first!, s] as const] : [])), whole = starts.size ? [...starts.keys()] : pieces.filter(p => !p.cut), list = whole.length ? whole : pieces;
  const c = mid(pieces.flatMap(p => p.shape.outer)), lowest = whole.length > 0 && Math.abs(surface.place.tiltDeg) >= 45 && rotationDeg % 90 === 0 && pattern.type !== 'herringbone';
  const low = Math.min(...list.map(p => bounds([p.whole]).y0)), row = lowest ? list.filter(p => bounds([p.whole]).y0 < low + 1) : list;
  const far = (p: Piece) => { const [x, y] = mid(starts.get(p)?.ring ?? p.whole); return Math.hypot(x - c[0], y - c[1]); };
  const near = (from: Piece[]) => from.reduce((best, p) => far(p) < far(best) - 0.01 ? p : best);
  /** Points of a tile that lines can go through, the best first. A cut tile may have lost some of them. */
  const points = (p: Piece): Point[] => p.whole.length === 6 ? [mid(p.whole)].filter(q => contains([p.shape.outer], q))
    : p.whole.filter(q => !p.cut || p.shape.outer.some(v => Math.hypot(v[0] - q[0], v[1] - q[1]) < 0.05));
  const usable = row.filter(p => points(p).length), first = near(usable.length ? usable : row), at = points(first)[0] ?? null;
  return { first, at, lowest, sheet: starts.get(first) ?? null, lowerLeft: rotationDeg === 0 && at === first.whole[0], lines: at ? [guide(surface.outline, at, rotationDeg), guide(surface.outline, at, rotationDeg + 90)] : [null, null] };
}

export type Check = { what: string; size: number };
/** What to measure on the real surface before anything is cut: every side, and the two diagonals of a four-sided one. */
export function siteChecks({ outline: r }: Surface): Check[] {
  const d = (i: number, j: number) => Math.hypot(r[i][0] - r[j][0], r[i][1] - r[j][1]);
  const sides = r.map((_, i): Check => ({ what: `Corner ${i + 1} to ${(i + 1) % r.length + 1}`, size: d(i, (i + 1) % r.length) }));
  return r.length === 4 ? [...sides, { what: 'Diagonal 1 to 3', size: d(0, 2) }, { what: 'Diagonal 2 to 4', size: d(1, 3) }] : sides;
}

/** Every size that can be entered as measured on site: those to check first, then where each opening is and how big. `check` is what a
 *  measurement is filed under. */
export function siteSizes(surface: Surface): (Check & { check: string })[] {
  const n = surface.outline.length, outer = siteChecks(surface).map((c, i) => ({ ...c, check: i < n ? `side ${i + 1}` : `diagonal ${i - n + 1}` }));
  return [...outer, ...surface.openings.flatMap(o => {
    const p = placed(surface, o.outline);
    return ([['left', 'from the left', p.left], ['bottom', 'from the bottom', p.bottom], ['width', 'width', p.width], ['height', 'height', p.height]] as const)
      .flatMap(([key, words, size]) => size === null ? [] : [{ check: `${o.id} ${key}`, what: `${o.name}, ${words}`, size }]);
  })];
}

/** How far a box is from the edge of the surface, level from the middle of its left side and straight down from the middle of its
 *  bottom, the way a tape is held. Null where it touches or passes the edge. */
export function placed(surface: Surface, ring: Ring): { left: number | null; bottom: number | null; width: number; height: number } {
  const b = bounds([ring]), [cx, cy] = mid(ring);
  const back = (p: Point, deg: number, pick: (m: Mark) => number): number | null => {
    if (!contains([surface.outline], p)) return null;
    const g = guide(surface.outline, p, deg);
    return g && Math.abs(pick(g.a)) > 0.01 ? pick(g.a) : null;
  };
  return { left: back([b.x0, cy], 0, m => b.x0 - m.at[0]), bottom: back([cx, b.y0], 90, m => b.y0 - m.at[1]), width: b.x1 - b.x0, height: b.y1 - b.y0 };
}

/** The places along the bottom (0) or the left (1) of a drawing that get a running dimension: corners and sides of openings. */
export function stations(surface: Surface, axis: 0 | 1): number[] {
  const all = [surface.outline, ...surface.openings.map(o => o.outline)].flatMap(r => r.map(p => p[axis])), low = Math.min(...surface.outline.map(p => p[axis])), high = Math.max(...surface.outline.map(p => p[axis]));
  return all.filter(v => v >= low && v <= high).sort((a, b) => a - b).filter((v, i, list) => i === 0 || v - list[i - 1] > 0.5).map(v => v - low);
}
