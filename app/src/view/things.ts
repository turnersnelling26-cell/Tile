// The shapes of the things that stand in the room. They only make a picture readable: doors, handles and panels are drawn to our own taste.
import { Box3, CatmullRomCurve3, LatheGeometry, Matrix4, TubeGeometry, Vector2, Vector3, type BufferGeometry } from 'three';
import type { Thing } from '../core/job.ts';
import type { SinkIn } from '../core/things.ts';
import { poly, rect, subtract, union, type Poly, type Point, type Ring } from '../core/geometry.ts';
import { solids } from './solid.ts';

/** `metal` is drawn like brushed steel, `dark` like black glass and `mirror` like one, whatever the color of the thing. `chrome` is metal in its color.
 *  `clear` lets most light through and mirrors the rest. */
export type Part = { name: string; geometry: BufferGeometry; metal?: boolean; chrome?: boolean; dark?: boolean; mirror?: boolean; clear?: boolean; /** Wood in the color of the thing, its grain along it. */ wood?: boolean };
/** mm */
const RIM = 12, GAP = 3, RAIL = 57, FRONT = 20, TOE = 100, DOOR = 460;

/** A front with a sunken panel, or a flat one when it is too small for that. */
const front = (x: number, y: number, w: number, h: number, rail = RAIL): { frame: Poly; panel: Poly[] } => {
  const outer = rect(x, y, w, h), inner = rect(x + rail, y + rail, w - 2 * rail, h - 2 * rail);
  return w > 3 * rail && h > 3 * rail ? { frame: { outer, holes: [inner.reverse()] }, panel: [poly(rect(x + rail, y + rail, w - 2 * rail, h - 2 * rail))] } : { frame: poly(outer), panel: [] };
};

/** An outline with rounded corners. */
const soft = (x: number, y: number, w: number, h: number, r: number, steps = 10): Ring => ([[x + w - r, y + r, -90], [x + w - r, y + h - r, 0], [x + r, y + h - r, 90], [x + r, y + r, 180]] as const).flatMap(([cx, cy, from]) =>
  Array.from({ length: steps + 1 }, (_, i): Point => { const a = (from + i * 90 / steps) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }));
/** A solid standing up, from its plan: across, and out from the wall. `lean` moves a point of the plan with its height. */
const standing = (plan: Ring, holes: Ring[], low: number, high: number, ease = 0, lean?: (p: Point, z: number) => Point): BufferGeometry => {
  const flip = ([x, out]: Point): Point => [x, -out];
  return solids([{ shape: { outer: plan.map(flip), holes: holes.map(r => r.map(flip)) } }], low, high, ease, lean && ((p, z) => flip(lean(flip(p), z)))).applyMatrix4(new Matrix4().makeRotationX(-Math.PI / 2));
};
/** Grows a plan towards its full size as it rises. */
const flare = (cx: number, cy: number, low: number, high: number, foot: number) => ([x, y]: Point, z: number): Point => { const k = foot + (1 - foot) * Math.max(0, Math.min(1, (z - low) / (high - low))); return [cx + (x - cx) * k, cy + (y - cy) * k]; };
/** Turned about an axis through (x, y, out), from pairs of radius and distance along it. */
const turned = (profile: Point[], [x, y, out]: Spot, axis: 'up' | 'out'): BufferGeometry => {
  const g = new LatheGeometry(profile.map(([r, z]) => new Vector2(r / 1000, z / 1000)), 40); g.deleteAttribute('uv');
  if (axis === 'out') g.rotateX(Math.PI / 2);
  return g.translate(x / 1000, y / 1000, out / 1000);
};
const tube = (points: Spot[], radius: number): BufferGeometry => { const g = new TubeGeometry(new CatmullRomCurve3(points.map(p => new Vector3(...p).divideScalar(1000)), false, 'centripetal'), 48, radius / 1000, 20); g.deleteAttribute('uv'); return g; };
type Spot = [number, number, number];
/** A solid disc or bar for `turned`: closed at both ends, with its edges a little rounded. */
const disc = (r: number, from: number, to: number, ease = 1): Point[] => [[0, from], [r, from], [r, to - ease], [r - ease, to], [0, to]];

/** A block with a hollow, for a tub, a basin or a sink. */
function hollow(w: number, d: number, h: number, rim: number, floor: number, round: number, edge: number): BufferGeometry[] {
  const plan = soft(0, 0, w, d, edge), inner = soft(rim, rim, w - 2 * rim, d - 2 * rim, round, 14), slope = flare(w / 2, d / 2, floor, h, 0.86), inside = ([x, y]: Point) => x > rim - 0.01 && y > rim - 0.01 && x < w - rim + 0.01 && y < d - rim + 0.01;
  return [standing(plan, [], 0, floor), standing(plan, [inner], floor, h, 4, (p, z) => inside(p) ? slope(p, z) : p)];
}

/** Shapes drawn at one size of their own (mm) and then stretched to the size entered. Null for those that are drawn at any size. */
export function drawn(kind: Thing['kind']): Omit<Part, 'name'>[] | null {
  const chrome = (...all: BufferGeometry[]) => all.map(geometry => ({ geometry, chrome: true })), own = (...all: BufferGeometry[]) => all.map(geometry => ({ geometry })), slab = (r: Ring, low: number, high: number, ease = 1) => solids([{ shape: poly(r) }], low, high, ease);
  switch (kind) {
    case 'tub': return [...own(...hollow(1524, 813, 508, 75, 110, 170, 30)), ...chrome(turned(disc(30, 110, 114), [1300, 0, 406], 'up'))];
    case 'basin': return [...own(...hollow(508, 406, 152, 24, 25, 110, 60)), ...chrome(turned(disc(22, 25, 28), [254, 0, 203], 'up'))];
    case 'sink': return [...hollow(762, 457, 229, 22, 6, 45, 25).map(geometry => ({ geometry, chrome: true })), { geometry: turned(disc(42, 6, 9), [381, 0, 228], 'up'), chrome: true }];
    case 'toilet': {
      const bowl = soft(10, 180, 361, 531, 180, 24), seat = soft(8, 215, 365, 496, 182, 24);
      return [...own(standing(bowl, [], 0, 395, 6, flare(190, 400, 60, 340, 0.62)), standing(seat, [], 397, 415, 5), standing(seat, [], 417, 436, 8), standing(soft(0, 0, 381, 190, 25), [], 380, 735, 3), standing(soft(0, 0, 381, 200, 28), [], 735, 762, 6)), ...chrome(turned(disc(20, 762, 766), [190, 0, 100], 'up'))];
    }
    case 'faucet': return chrome(turned([[0, 0], [28, 0], [28, 6], [20, 12], [20, 95], [16, 100], [0, 100]], [38, 0, 28], 'up'),
      tube([[38, 95, 28], [38, 230, 28], [38, 285, 60], [38, 305, 105], [38, 285, 155], [38, 235, 185], [38, 190, 189]], 11), turned([[0, 180], [13, 180], [13, 200], [0, 200]], [38, 0, 189], 'up'), tube([[50, 62, 28], [75, 66, 28], [102, 84, 28]], 6));
    case 'shower-head': return chrome(turned(disc(30, 0, 8, 3), [101.5, 230, 0], 'out'), tube([[101.5, 230, 0], [101.5, 231, 90], [101.5, 205, 220], [101.5, 120, 296], [101.5, 60, 304.5]], 10.5),
      turned([[0, 0], [98, 0], [101.5, 3], [101.5, 9], [96, 13], [30, 22], [18, 50], [16, 66], [0, 66]], [101.5, 0, 304.5], 'up'));
    case 'shower-valve': return chrome(turned(disc(89, 0, 7, 3), [89, 89, 0], 'out'), turned(disc(27, 7, 62, 4), [89, 89, 0], 'out'), slab(soft(80, 14, 18, 76, 8.9), 48, 76, 4));
    case 'tub-spout': return chrome(turned([[0, 0], [31, 0], [31, 6], [27, 10], [26, 140], [20, 150], [0, 152]], [31, 45, 0], 'out'), turned(disc(17, 0, 40), [31, 0, 126], 'up'));
    case 'towel-bar': return chrome(...[19, 591].flatMap(x => [turned(disc(19, 0, 8, 2), [x, 19, 0], 'out'), turned(disc(9, 8, 62), [x, 19, 0], 'out')]), tube([[19, 19, 62], [200, 19, 62], [400, 19, 62], [591, 19, 62]], 8));
    // The hose hangs from the elbow under the bar, and turns up again to the head.
    case 'hand-shower': return chrome(turned(disc(30, 0, 8, 3), [75, 130, 0], 'out'), turned(disc(13, 8, 45, 4), [75, 130, 0], 'out'), tube([[75, 126, 34], [77, 80, 36], [100, 24, 40], [128, 30, 55], [138, 110, 75], [128, 400, 95], [92, 600, 105], [76, 660, 108]], 7),
      ...[205, 830].flatMap(y => [turned(disc(20, 0, 8, 2), [75, y, 0], 'out'), turned(disc(10, 8, 56), [75, y, 0], 'out')]), tube([[75, 190, 56], [75, 400, 56], [75, 620, 56], [75, 850, 56]], 10), turned(disc(17, 700, 745, 3), [75, 0, 56], 'up'), turned(disc(12, 0, 50, 3), [75, 722, 56], 'out'),
      tube([[75, 655, 108], [75, 700, 106], [75, 760, 112], [75, 800, 122]], 11.5), turned([[0, 0], [48, 0], [51, 3], [51, 12], [40, 22], [14, 30], [0, 30]], [0, 0, 0], 'up').rotateX(-1.95).translate(0.075, 0.806, 0.145));
    case 'range': {
      const knobs = [110, 220, 330, 432, 542, 652].map(x => turned(disc(20, 632, 660, 3), [x, 840, 0], 'out'));
      return [...own(slab(rect(0, 90, 762, 814), 0, 600), slab(rect(4, 250, 754, 520), 600, 625, 2), slab(rect(4, 96, 754, 148), 600, 625, 2), slab(rect(4, 780, 754, 120), 600, 632, 2)), { geometry: slab(rect(20, 0, 722, 90), 0, 560, 0), dark: true }, { geometry: slab(rect(110, 330, 542, 300), 625, 627, 0.5), dark: true },
        { geometry: slab(rect(0, 904, 762, 10), 0, 640, 1), dark: true }, ...[...knobs, tube([[70, 715, 650], [250, 715, 650], [500, 715, 650], [692, 715, 650]], 9), ...[90, 672].map(x => turned(disc(7, 625, 650), [x, 715, 0], 'out')), tube([[70, 205, 650], [250, 205, 650], [500, 205, 650], [692, 205, 650]], 9), ...[90, 672].map(x => turned(disc(7, 625, 650), [x, 205, 0], 'out'))].map(geometry => ({ geometry, metal: true }))];
    }
    default: return null;
  }
}
/** Stretches parts so that together they fill a box from zero (mm). */
function fitted(parts: Omit<Part, 'name'>[], size: Spot): Part[] {
  const all = new Box3(); for (const { geometry: g } of parts) { g.computeBoundingBox(); all.union(g.boundingBox!); }
  const by = all.getSize(new Vector3()), put = new Matrix4().makeScale(...size.map((n, i) => n / 1000 / by.getComponent(i)) as Spot).multiply(new Matrix4().makeTranslation(all.min.clone().negate()));
  return parts.map((p, i) => ({ ...p, name: `part-${i + 1}`, geometry: p.geometry.applyMatrix4(put) }));
}

/** mm: a glass door is seldom wider than this in one piece. For pictures only. */
const WIDEST = 950;
/** In the thing's own directions: across, up, and out from the wall behind it. `sinks`: where sinks hang in base cabinets, or in a countertop. */
export function partsOf({ kind, size: [w, d, h] }: Pick<Thing, 'kind' | 'size'>, sinks: SinkIn[] = []): Part[] {
  const shape = drawn(kind);
  if (shape) return fitted(shape, [w, h, d]);
  const block = (name: string, shapes: Poly[], low: number, high: number, ease = 1, metal = false): Part => ({ name, geometry: solids(shapes.map(shape => ({ shape })), low, high, ease), metal });
  const bar = (x: number, y: number, long: number, upright: boolean) => poly(upright ? rect(x - 5, y, 10, long) : rect(x - long / 2, y - 5, long, 10));
  if (kind === 'wall-cabinets' || kind === 'base-cabinets') {
    const base = kind === 'base-cabinets', foot = base && h > 3 * TOE ? TOE : 0, deep = Math.max(d - FRONT, d / 2), count = Math.max(1, Math.round(w / DOOR)), wide = w / count, drawer = base && h > 600 ? 160 : 0;
    const fronts = [], bars: Poly[] = [];
    for (let i = 0; i < count; i++) {
      const x = i * wide + GAP / 2, y = foot + GAP / 2, high = h - foot - drawer - GAP, one = wide - GAP;
      fronts.push(front(x, y, one, high));
      if (drawer) { fronts.push(front(x, h - drawer + GAP / 2, one, drawer - GAP)); bars.push(bar(x + one / 2, h - drawer / 2, Math.min(140, one / 2), false)); }
      // Doors open in pairs from the middle; a last one alone has its handle at the right.
      const long = Math.min(140, high / 3), side = i % 2 === 1 ? x + RAIL / 2 : x + one - RAIL / 2;
      bars.push(bar(side, base ? y + high - RAIL - long : y + RAIL, long, true));
    }
    return [block('body', subtract([poly(rect(0, foot, w, h - foot))], union(sinks.map(s => poly(rect(s.from, Math.max(foot + 20, s.low), s.to - s.from, h + 1))))), 0, deep), ...foot ? [block('foot', [poly(rect(0, 0, w, foot))], 0, Math.max(deep - 60, deep / 2), 0)] : [],
      block('fronts', fronts.map(f => f.frame), deep, d, 1.5), block('panels', fronts.flatMap(f => f.panel), deep, deep + (d - deep) * 0.5, 0), block('handles', bars, d + 18, d + 28, 2, true)];
  }
  if (kind === 'mantel') {
    // A shelf on a beam that is a little shorter and less deep; a thin one is a plain board.
    const board = h > 90 ? 32 : h, step = h > 90 ? Math.min(35, d / 5, w / 20) : 0, solid = (name: string, y: number, high: number, by: number): Part => ({ name, geometry: solids([{ shape: poly(rect(by, y, w - 2 * by, high)) }], 0, d - by, 4), wood: true });
    return [solid('shelf', h - board, board, 0), ...step ? [solid('beam', 0, h - board, step)] : []];
  }
  if (kind === 'hood') {
    // A straight lip, a front that slopes back, and the duct cover above it.
    const lip = Math.min(60, h / 4), slope = Math.min(h - lip, Math.max(h * 0.3, 120)), duct = Math.min(w, 300), back = Math.min(d, 280);
    const canopy = solids([{ shape: poly(rect(0, lip, w, slope)) }], 0, d, 0, ([x, y]: Point, out) => [x, y > lip + slope / 2 && out > d / 2 ? lip + 0.5 : y]);
    canopy.computeVertexNormals();
    return [block('lip', [poly(rect(0, 0, w, lip))], 0, d), { name: 'canopy', geometry: canopy, metal: false }, ...h - lip - slope > 1 ? [block('duct', [poly(rect((w - duct) / 2, lip, duct, h - lip))], 0, back)] : []];
  }
  if (kind === 'door') {
    const casing = Math.min(70, w / 6, h / 4), leaf = w - 2 * casing, tall = h - casing, split = tall * 0.45, stile = Math.min(110, leaf / 5, tall / 12);
    const low = rect(casing + stile, stile * 1.6, leaf - 2 * stile, split - stile * 1.6), high = rect(casing + stile, split + stile, leaf - 2 * stile, tall - split - 2 * stile);
    return [block('casing', [poly([[0, 0], [casing, 0], [casing, tall], [w - casing, tall], [w - casing, 0], [w, 0], [w, h], [0, h]])], 0, d, 2),
      block('leaf', [{ outer: rect(casing, 0, leaf, tall), holes: [low, high].map(r => [...r].reverse()) }], 0, d * 0.6, 1), block('panels', [poly(low), poly(high)], 0, d * 0.25, 0),
      block('handles', [bar(w - casing - stile / 2 - 30, split + stile / 2, 110, false)], d * 0.6 + 40, d * 0.6 + 52, 3, true), block('rose', [bar(w - casing - stile / 2, split + stile / 2 - 25, 50, true)], d * 0.6, d * 0.6 + 40, 0, true)];
  }
  if (kind === 'mirror') {
    const rim = Math.min(12, w / 4, h / 4), pane = rect(rim, rim, w - 2 * rim, h - 2 * rim);
    return [{ ...block('pane', [poly(pane)], 0, d * 0.7, 0), mirror: true }, block('rim', [{ outer: rect(0, 0, w, h), holes: [[...pane].reverse()] }], 0, d, 1)];
  }
  if (kind === 'glass-slider') {
    // Two panes that pass each other under a rail, each with a pull.
    const rail = Math.min(26, h / 10), lap = Math.min(40, w / 10), sheet = Math.min(8, d / 4), out: Part[] = [block('rail', [poly(rect(0, h - rail, w, rail))], 0, d, Math.min(3, d / 4), true), block('guide', [poly(rect(0, 0, w, Math.min(14, h / 20)))], 0, d, Math.min(2, d / 4), true)];
    for (const [k, x, wide, low] of [['front', 0, w / 2 + lap, d * 0.72], ['back', w / 2 - lap, w / 2 + lap, d * 0.12]] as const) {
      const rim = Math.min(5, wide / 4, h / 4), foot = Math.min(16, h / 18), tall = h - foot - rail * 0.4, pane = rect(x + rim, foot + rim, wide - 2 * rim, tall - 2 * rim), at = k === 'front' ? x + 70 : x + wide - 70, long = Math.min(260, h / 5);
      out.push({ ...block(`pane-${k}`, [poly(pane)], low + sheet * 0.3, low + sheet * 0.7, 0), clear: true }, block(`rim-${k}`, [{ outer: rect(x, foot, wide, tall), holes: [[...pane].reverse()] }], low, low + sheet, 0), block(`handles-pull-${k}`, [poly(rect(at - 9, h * 0.5 - long / 2, 18, long))], k === 'front' ? d + 8 : -26, k === 'front' ? d + 26 : -8, 4, true),
        ...[x + wide * 0.2, x + wide * 0.8].map((q, i) => block(`handles-roller-${k}-${i}`, [poly(rect(q - 22, h - rail - 22, 44, 44))], low - 3, low + sheet + 3, 6, true)));
    }
    return out;
  }
  if (kind === 'glass-door' && w > WIDEST) {
    // Wider than a door is made: a fixed panel at the left, and the door hung on it.
    const door = Math.min(WIDEST * 0.8, w / 2);
    return [...partsOf({ kind: 'glass', size: [w - door - 3, d, h] }).map(p => ({ ...p, name: `panel-${p.name}` })), ...partsOf({ kind, size: [door, d, h] }).map(p => ({ ...p, geometry: p.geometry.translate((w - door) / 1000, 0, 0) }))];
  }
  if (kind === 'glass' || kind === 'glass-door') {
    // Its edges are what one sees of clear glass, so they are drawn solid.
    const rim = Math.min(5, w / 4, h / 4), pane = rect(rim, rim, w - 2 * rim, h - 2 * rim);
    const glass = [{ ...block('pane', [poly(pane)], d * 0.4, d * 0.6, 0), clear: true }, block('rim', [{ outer: rect(0, 0, w, h), holes: [[...pane].reverse()] }], 0, d, 0)];
    if (kind === 'glass') return glass;
    // Hinges on the left, seen from the front, and a pull on both faces at the right.
    const plate = (y: number) => poly(rect(0, y - Math.min(45, h / 12), Math.min(55, w / 4), Math.min(90, h / 6))), x = w - Math.min(60, w / 6), long = Math.min(200, h / 5), up = Math.min(1000, h * 0.5) - long / 2, pull = poly(rect(x - 9, up, 18, long)), posts = [up + long * 0.1, up + long * 0.9 - 14].map(y => poly(rect(x - 7, y, 14, 14)));
    return [...glass, block('handles-hinges', [plate(h * 0.12), plate(h * 0.88)], -7, d + 7, 1.5, true), block('handles-front', [pull], d + 32, d + 50, 4, true), block('handles-back', [pull], -50, -32, 4, true), block('handles-posts', posts, -34, d + 34, 0, true)];
  }
  // A countertop is open where a sink hangs in it with its rim on top.
  const holes = sinks.filter(s => Math.abs(s.rim - h) < 30);
  if (holes.length) {
    const plan = subtract([poly(rect(0, -d, w, d))], union(holes.map(s => poly(rect(s.from + RIM, -s.far + RIM, s.to - s.from - 2 * RIM, s.far - s.near - 2 * RIM)))));
    return [{ name: 'box', geometry: solids(plan.map(shape => ({ shape })), 0, h, Math.min(1.5, h / 4)).applyMatrix4(new Matrix4().makeRotationX(-Math.PI / 2)) }];
  }
  return [block('box', [poly(rect(0, 0, w, h))], 0, d, Math.min(1.5, d / 4))];
}
