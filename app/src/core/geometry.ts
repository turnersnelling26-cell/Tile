// Polygon work in millimetres, on top of Clipper (the same library the inlay engine uses).
import ClipperLib from 'clipper-lib';

export type Point = [number, number];
export type Ring = Point[];
export type Poly = { outer: Ring; holes: Ring[] };
type Path = { X: number; Y: number }[];

const SCALE = 1000; // Clipper works in whole numbers: 1 micron steps. Finer would make it slow on surfaces over 5 m.
const C = ClipperLib as any; // the package has no types

const toPath = (r: Ring): Path => {
  const p = r.map(([x, y]) => ({ X: Math.round(x * SCALE), Y: Math.round(y * SCALE) }));
  return C.Clipper.Orientation(p) ? p : p.reverse();
};
const toRing = (p: Path): Ring => p.map(q => [q.X / SCALE, q.Y / SCALE]);
const toPaths = (polys: Poly[]): Path[] => polys.flatMap(p => [toPath(p.outer), ...p.holes.map(h => toPath(h).reverse())]);

function run(type: number, subject: Path[], clip: Path[]): Poly[] {
  const c = new C.Clipper(), tree = new C.PolyTree(), fill = C.PolyFillType.pftNonZero;
  c.AddPaths(subject, C.PolyType.ptSubject, true);
  if (clip.length) c.AddPaths(clip, C.PolyType.ptClip, true);
  c.Execute(type, tree, fill, fill);
  return C.JS.PolyTreeToExPolygons(tree).map((e: { outer: Path; holes: Path[] }) => ({ outer: toRing(e.outer), holes: e.holes.map(toRing) }));
}

export const poly = (outer: Ring): Poly => ({ outer, holes: [] });
export const rect = (x: number, y: number, w: number, h: number): Ring => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
export const intersect = (a: Poly[], b: Poly[]): Poly[] => a.length && b.length ? run(C.ClipType.ctIntersection, toPaths(a), toPaths(b)) : [];
export const subtract = (a: Poly[], b: Poly[]): Poly[] => !b.length || !a.length ? a : run(C.ClipType.ctDifference, toPaths(a), toPaths(b));
export const union = (a: Poly[]): Poly[] => a.length ? run(C.ClipType.ctUnion, toPaths(a), []) : [];

/** Grows (or, with a negative distance, shrinks) an area, keeping square corners square. */
export function offset(a: Poly[], distance: number): Poly[] {
  if (!distance || !a.length) return a;
  const co = new C.ClipperOffset(4, 2.5), tree = new C.PolyTree();
  co.AddPaths(toPaths(a), C.JoinType.jtMiter, C.EndType.etClosedPolygon);
  co.Execute(tree, distance * SCALE);
  return C.JS.PolyTreeToExPolygons(tree).map((e: { outer: Path; holes: Path[] }) => ({ outer: toRing(e.outer), holes: e.holes.map(toRing) }));
}

/** Fills slits up to `width` wide. Sharp corners stay as they are. */
export const sealed = (shape: Poly, width: number): Poly => { const out = offset(offset([shape], width / 2), -width / 2); return out.length === 1 ? out[0] : shape; };

/** Everything within `distance` of an outline, to 0.005 mm. */
export function halo(r: Ring, distance: number): Ring {
  if (!distance) return r;
  const co = new C.ClipperOffset(2, 0.005 * SCALE), out: Path[] = [];
  co.AddPath(toPath(r), C.JoinType.jtRound, C.EndType.etClosedPolygon);
  co.Execute(out, distance * SCALE);
  return out.map(toRing).reduce((a, b) => ringArea(b) > ringArea(a) ? b : a); // the largest is the outside
}

/** Takes out corners that make no difference of more than `distance`. A ring so small that this would change it stays as it is. */
export const tidy = (a: Poly[], distance: number): Poly[] => {
  const clean = (r: Ring): Ring => { const c = toRing(C.Clipper.CleanPolygon(toPath(r), distance * SCALE)); return ringArea(c) > 0.9 * ringArea(r) ? c : r; };
  return a.map(p => ({ outer: clean(p.outer), holes: p.holes.map(clean) }));
};

/** Leaves out points of an open line that change it by less than `distance`. Its ends stay. */
export function fewerPoints(line: Ring, distance: number): Ring {
  const keep = new Set([0, line.length - 1]), walk = (i: number, j: number) => {
    const p = line[i], q = line[j], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    let most = distance, at = -1;
    for (let k = i + 1; k < j; k++) {
      const r = line[k], off = len < 1e-9 ? Math.hypot(r[0] - p[0], r[1] - p[1]) : Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) / len;
      if (off > most) { most = off; at = k; }
    }
    if (at >= 0) { keep.add(at); walk(i, at); walk(at, j); }
  };
  walk(0, line.length - 1);
  return [...keep].sort((a, b) => a - b).map(i => line[i]);
}
/** The same for a closed outline. */
export function simplify(r: Ring, distance: number): Ring {
  if (r.length < 5) return r;
  const far = (from: number) => r.reduce((best, p, i) => Math.hypot(p[0] - r[from][0], p[1] - r[from][1]) > Math.hypot(r[best][0] - r[from][0], r[best][1] - r[from][1]) ? i : best, from);
  const a = far(0), b = far(a), low = Math.min(a, b), ring = [...r.slice(low), ...r.slice(0, low), r[low]], mid = Math.abs(a - b); // two halves, between corners far apart
  const out = [...fewerPoints(ring.slice(0, mid + 1), distance).slice(0, -1), ...fewerPoints(ring.slice(mid), distance).slice(0, -1)];
  return out.length < 3 ? r : out;
}

/** Positive when the ring runs anticlockwise (y up). */
export function signedArea(r: Ring): number {
  let s = 0;
  for (let i = 0, n = r.length; i < n; i++) { const p = r[i], q = r[i + 1 < n ? i + 1 : 0]; s += p[0] * q[1] - p[1] * q[0]; } // asked for millions of times
  return s / 2;
}
export const ringArea = (r: Ring): number => Math.abs(signedArea(r));
export const area = (polys: Poly[]): number =>
  polys.reduce((s, p) => s + ringArea(p.outer) - p.holes.reduce((h, r) => h + ringArea(r), 0), 0);

export type Box = { x0: number; y0: number; x1: number; y1: number };
export function bounds(rings: Ring[]): Box {
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const r of rings) for (const [x, y] of r) {
    if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x;
    if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y;
  }
  return b;
}

export function rotate([x, y]: Point, deg: number, about: Point = [0, 0]): Point {
  // Exact for quarter turns, so a layout turned by 90 degrees has no rounding noise.
  const quarter = ((deg / 90) % 4 + 4) % 4;
  const [c, s] = Number.isInteger(quarter) ? [[1, 0], [0, 1], [-1, 0], [0, -1]][quarter] : [Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180)];
  const dx = x - about[0], dy = y - about[1];
  return [about[0] + dx * c - dy * s, about[1] + dx * s + dy * c];
}

/** The outline without its hollows, as a string round it would run. */
export function hullOf(r: Ring): Ring {
  const pts = [...r].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (list: Ring) => list.reduce<Ring>((h, p) => {
    while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop();
    return h.push(p), h;
  }, []).slice(0, -1);
  return [...half(pts), ...half(pts.reverse())];
}
/** The smallest rectangle, turned any way, that a shape fits in. It starts along its long side. */
export function smallestRect(r: Ring): Ring {
  const hull = hullOf(r);
  let best: Ring = hull, least = Infinity;
  hull.forEach((p, i) => { // one side of it always lies along an edge of the hull
    const q = hull[(i + 1) % hull.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (!len) return;
    const c = (q[0] - p[0]) / len, s = (q[1] - p[1]) / len, b = bounds([hull.map(([x, y]) => [x * c + y * s, y * c - x * s])]);
    const w = b.x1 - b.x0, h = b.y1 - b.y0;
    if (w * h >= least) return;
    least = w * h;
    const corners = rect(b.x0, b.y0, w, h);
    best = (w >= h ? corners : [...corners.slice(1), corners[0]]).map(([x, y]) => [x * c - y * s, x * s + y * c]);
  });
  return best;
}
/** Long side, then short side, of a rectangle in any position. */
export const sides = ([a, b, c]: Ring): [number, number] => {
  const p = Math.hypot(b[0] - a[0], b[1] - a[1]), q = Math.hypot(c[0] - b[0], c[1] - b[1]);
  return [Math.max(p, q), Math.min(p, q)];
};

const cross = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
const onSegment = (a: Point, b: Point, p: Point) =>
  Math.min(a[0], b[0]) <= p[0] && p[0] <= Math.max(a[0], b[0]) && Math.min(a[1], b[1]) <= p[1] && p[1] <= Math.max(a[1], b[1]);
function touches(a: Point, b: Point, c: Point, d: Point): boolean {
  const d1 = Math.sign(cross(c, d, a)), d2 = Math.sign(cross(c, d, b)), d3 = Math.sign(cross(a, b, c)), d4 = Math.sign(cross(a, b, d));
  if (d1 !== d2 && d3 !== d4) return true;
  return (d1 === 0 && onSegment(c, d, a)) || (d2 === 0 && onSegment(c, d, b)) || (d3 === 0 && onSegment(a, b, c)) || (d4 === 0 && onSegment(a, b, d));
}

/** True when the outline crosses or touches itself, so its inside is not one clear area. */
export function crossesItself(r: Ring): boolean {
  const n = r.length;
  for (let i = 0; i < n; i++) {
    const a = r[i], b = r[(i + 1) % n];
    if (a[0] === b[0] && a[1] === b[1]) return true;
    // The next edge shares a corner: it is only wrong when it folds straight back.
    const c = r[(i + 2) % n];
    if (cross(a, b, c) === 0 && (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) < 0) return true;
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (touches(a, b, r[j], r[(j + 1) % n])) return true;
    }
  }
  return false;
}

/** The area a round pen of this width covers along open lines. */
export function penned(lines: Ring[], width: number): Poly[] {
  const co = new C.ClipperOffset(2, 0.02 * SCALE), tree = new C.PolyTree();
  co.AddPaths(lines.map(r => r.map(([x, y]) => ({ X: Math.round(x * SCALE), Y: Math.round(y * SCALE) }))), C.JoinType.jtRound, C.EndType.etOpenRound);
  co.Execute(tree, width / 2 * SCALE);
  return C.JS.PolyTreeToExPolygons(tree).map((e: { outer: Path; holes: Path[] }) => ({ outer: toRing(e.outer), holes: e.holes.map(toRing) }));
}
