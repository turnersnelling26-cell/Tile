// The shapes of the things that stand in the room. They only make a picture readable: doors, handles and panels are drawn to our own taste.
import { Box3, BufferAttribute, BufferGeometry, CatmullRomCurve3, LatheGeometry, Matrix4, TubeGeometry, Vector2, Vector3 } from 'three';
import type { Thing } from '../core/job.ts';
import type { SinkIn } from '../core/things.ts';
import { bounds, poly, rect, subtract, type Box, union, type Poly, type Point, type Ring } from '../core/geometry.ts';
import { block as rounded, hollow, soft, towel } from './forms.ts';
import { hash, randoms } from './slab.ts';
import { solids } from './solid.ts';

/** `metal` is drawn like brushed steel, `dark` like black glass and `mirror` like one, whatever the color of the thing. `chrome` is metal in its color.
 *  `clear` lets most light through and mirrors the rest. */
export type Part = { name: string; geometry: BufferGeometry; metal?: boolean; chrome?: boolean; dark?: boolean; mirror?: boolean; clear?: boolean; /** Wood in the color of the thing, its grain along it. */ wood?: boolean;
  /** A color of its own instead of that of the thing, and how rough it is. */ tint?: string; rough?: number; /** Fired enamel or porcelain: white under a clear glaze. */ glazed?: boolean; /** The grain of its wood runs upright. */ upright?: boolean; /** The cut edge of a sheet of glass. */ edge?: boolean };
/** mm */
const RIM = 12, GAP = 3, RAIL = 57, FRONT = 20, TOE = 100, DOOR = 460;

/** A front with a sunken panel, or a flat one when it is too small for that. */
const front = (x: number, y: number, w: number, h: number, rail = RAIL): { frame: Poly; panel: Poly[] } => {
  const outer = rect(x, y, w, h), inner = rect(x + rail, y + rail, w - 2 * rail, h - 2 * rail);
  return w > 3 * rail && h > 3 * rail ? { frame: { outer, holes: [inner.reverse()] }, panel: [poly(rect(x + rail, y + rail, w - 2 * rail, h - 2 * rail))] } : { frame: poly(outer), panel: [] };
};

/** A solid standing up, from its plan: across, and out from the wall. `lean` moves a point of the plan with its height. */
const standing = (plan: Ring, holes: Ring[], low: number, high: number, ease = 0, lean?: (p: Point, z: number) => Point): BufferGeometry => {
  const flip = ([x, out]: Point): Point => [x, -out];
  return solids([{ shape: { outer: plan.map(flip), holes: holes.map(r => r.map(flip)) } }], low, high, ease, lean && ((p, z) => flip(lean(flip(p), z)))).applyMatrix4(new Matrix4().makeRotationX(-Math.PI / 2));
};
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

/** Leaves in one mesh. Each is a thin body with two faces, so it is seen from both sides: from where it grows, which way, how long and wide (mm), and how far it hangs over. */
type Leaf = { at: Vector3; way: Vector3; long: number; wide: number; hang: number };
function leaves(all: Leaf[]): BufferGeometry {
  const at: number[] = [], index: number[] = [], STEPS = 6;
  for (const { at: from, way, long, wide, hang } of all) {
    const flat = new Vector3().crossVectors(way, new Vector3(0, 1, 0)); if (flat.lengthSq() < 1e-4) flat.set(1, 0, 0); flat.normalize();
    const up = new Vector3().crossVectors(flat, way).normalize();
    for (const face of [1, -1]) {
      const first = at.length / 3;
      for (let i = 0; i <= STEPS; i++) {
        const t = i / STEPS, half = wide / 2 * Math.sin(Math.PI * (0.03 + 0.94 * t ** 0.85)), mid = from.clone().addScaledVector(way, long * t).add(new Vector3(0, -hang * long * t * t, 0));
        for (const k of [-1, 0, 1]) { const p = mid.clone().addScaledVector(flat, k * half).addScaledVector(up, (k ? half * 0.28 : 0) + face * 0.6); at.push(p.x / 1000, p.y / 1000, p.z / 1000); }
        if (i) for (const k of [0, 1]) { const a = first + 3 * (i - 1) + k, b = a + 1, c = a + 3, d = a + 4; index.push(...face > 0 ? [a, b, d, a, d, c] : [a, d, b, a, c, d]); }
      }
    }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setIndex(index); g.computeVertexNormals(); return g;
}
/** A direction from how far round and how far up it points (radians). */
const towards = (round: number, up: number) => new Vector3(Math.cos(up) * Math.cos(round), Math.sin(up), Math.cos(up) * Math.sin(round));
/** Bottles of a bar in a row, as many as the width holds, no two neighbors alike: outlines as pairs of radius and height (mm), where the cap begins, and dark glass with a few of amber. */
const BOTTLES: { side: Point[]; cap: number }[] = [
  { side: [[0, 0], [35, 0], [38, 4], [38, 190], [34, 212], [17, 236], [14, 250], [14, 300], [0, 300]], cap: 262 },
  { side: [[0, 0], [44, 0], [48, 5], [48, 128], [40, 150], [18, 164], [16, 172], [16, 196], [0, 196]], cap: 176 },
  { side: [[0, 0], [30, 0], [33, 4], [33, 236], [28, 256], [15, 270], [14, 280], [14, 330], [0, 330]], cap: 300 },
  { side: [[0, 0], [38, 0], [42, 4], [42, 130], [38, 160], [24, 200], [15, 232], [14, 286], [0, 286]], cap: 256 },
  { side: [[0, 0], [30, 0], [40, 10], [52, 48], [50, 76], [34, 108], [17, 132], [15, 150], [15, 214], [0, 214]], cap: 186 },
];
const GLASS = ['#1c2d1e', '#5c2f12', '#2a1710', '#7a4c1c', '#14211c', '#40180d', '#59655c'], CAPS = ['#191817', '#a98247', '#6d4a2c'];
function bottleRow(w: number, h: number): Omit<Part, 'name'>[] {
  const n = Math.max(1, Math.min(40, Math.round(w / h * 330 / 112))), first = Math.floor(randoms(hash(`bar ${Math.round(w)} ${Math.round(h)}`))() * 35);
  return Array.from({ length: n }, (_, i) => {
    const k = first + i, { side, cap } = BOTTLES[k * 2 % 5], at: Spot = [i * 112 + 9 * Math.sin(k * 2.4), 0, 5 * Math.sin(k * 1.7)], neck = side.at(-2)![0];
    return [{ geometry: turned(side, at, 'up'), tint: GLASS[k * 3 % 7], rough: 0.08 }, { geometry: turned([[0, cap], [neck + 1.5, cap], [neck + 1.5, side.at(-1)![1] + 2], [0, side.at(-1)![1] + 2]], at, 'up'), tint: CAPS[k % 3], rough: 0.4 }];
  }).flat();
}

/** Shapes drawn at one size of their own (mm) and then stretched to the size entered. Null for those that are drawn at any size. */
export function drawn(kind: Thing['kind'], pick = 0, head: Thing['head'] = 'rain'): Omit<Part, 'name'>[] | null {
  const chrome = (...all: BufferGeometry[]) => all.map(geometry => ({ geometry, chrome: true })), own = (...all: BufferGeometry[]) => all.map(geometry => ({ geometry })), glazed = (...all: BufferGeometry[]) => all.map(geometry => ({ geometry, glazed: true })), slab = (r: Ring, low: number, high: number, ease = 1) => solids([{ shape: poly(r) }], low, high, ease);
  const steel = (...all: BufferGeometry[]) => all.map(geometry => ({ geometry, metal: true }));
  switch (kind) {
    case 'tub': return [...glazed(hollow(1524, 813, 508, 75, 110, 170, 34, 18, true)), ...chrome(turned(disc(30, 110, 114), [1300, 0, 406], 'up'))];
    case 'basin': return [...glazed(hollow(508, 406, 152, 24, 25, 110, 60, 8)), ...chrome(turned(disc(22, 25, 28), [254, 0, 203], 'up'))];
    case 'sink': return [{ geometry: hollow(762, 457, 229, 22, 6, 45, 25, 3), chrome: true }, { geometry: turned(disc(42, 6, 9), [381, 0, 228], 'up'), chrome: true }];
    case 'toilet': {
      // The bowl widens as it rises, at first slowly. Seat and lid lie on it with a dark line between.
      const swell = (z: number) => { const t = Math.max(0, Math.min(1, (z - 40) / 310)); return 0.62 + 0.38 * t * t * (3 - 2 * t); };
      return [...glazed(rounded([10, 180, 361, 531], 180, 0, 395, 10, { steps: 24, stands: true, lean: { about: [190, 400], at: swell } }), rounded([8, 215, 365, 496], 182, 398, 415, 6, { steps: 24, under: true }), rounded([8, 215, 365, 496], 182, 418, 437, 9, { steps: 24, under: true }),
        rounded([4, 0, 373, 188], 32, 380, 733, 3, { under: true }), rounded([0, 0, 381, 200], 34, 735, 762, 9, { under: true })), ...chrome(turned(disc(20, 762, 766), [190, 0, 100], 'up'))];
    }
    case 'faucet': return chrome(turned([[0, 0], [28, 0], [28, 6], [20, 12], [20, 95], [16, 100], [0, 100]], [38, 0, 28], 'up'),
      tube([[38, 95, 28], [38, 230, 28], [38, 285, 60], [38, 305, 105], [38, 285, 155], [38, 235, 185], [38, 190, 189]], 11), turned([[0, 180], [13, 180], [13, 200], [0, 200]], [38, 0, 189], 'up'), tube([[50, 62, 28], [75, 66, 28], [102, 84, 28]], 6));
    case 'shower-head': if (head === 'wall') {
      // The face looks 30 degrees out into the shower. Its middle is at `mid`; what belongs to the head is made upright and then tipped.
      const tip = (g: BufferGeometry) => g.rotateX(-Math.PI / 6).translate(0.076, 0.038, 0.215), dots = [[0, 1], [16, 6], [32, 12], [48, 18]].flatMap(([r, n]) => Array.from({ length: n }, (_, i): Point => [r * Math.cos(i / n * 2 * Math.PI), r * Math.sin(i / n * 2 * Math.PI)]));
      return [...chrome(turned(disc(30, 0, 8, 3), [76, 230, 0], 'out'), tube([[76, 230, 0], [76, 232, 50], [76, 219, 104], [76, 176, 145], [76, 118, 169]], 10.5), tip(turned([[0, 0], [72, 0], [76, 4], [76, 14], [70, 20], [34, 34], [20, 48], [17, 62], [21, 72], [21, 84], [15, 94], [0, 94]], [0, 0, 0], 'up'))),
        { geometry: tip(turned([[0, -1], [60, -1], [60, 1], [0, 1]], [0, 0, 0], 'up')), tint: '#c9cccd', rough: 0.4 }, ...dots.map(([x, z]) => ({ geometry: tip(turned([[0, -3], [2, -3], [2.6, 0], [0, 0]], [x, 0, z], 'up')), tint: '#56595b', rough: 0.7 }))];
    }
      return chrome(turned(disc(30, 0, 8, 3), [101.5, 230, 0], 'out'), tube([[101.5, 230, 0], [101.5, 231, 90], [101.5, 205, 220], [101.5, 120, 296], [101.5, 60, 304.5]], 10.5),
      turned([[0, 0], [98, 0], [101.5, 3], [101.5, 9], [96, 13], [30, 22], [18, 50], [16, 66], [0, 66]], [101.5, 0, 304.5], 'up'));
    case 'shower-valve': return chrome(turned(disc(89, 0, 7, 3), [89, 89, 0], 'out'), turned(disc(27, 7, 62, 4), [89, 89, 0], 'out'), slab(soft(80, 14, 18, 76, 8.9), 48, 76, 4));
    case 'diverter': return chrome(turned(disc(57, 0, 6, 3), [57, 57, 0], 'out'), turned(disc(19, 6, 50, 4), [57, 57, 0], 'out'), slab(soft(51, 14, 12, 52, 6), 38, 58, 3));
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
    // ---- Only to make a room look lived in ----
    case 'towel': return [...steel(tube([[12, 640, 58], [200, 640, 58], [400, 640, 58], [598, 640, 58]], 8), ...[12, 598].flatMap(x => [turned(disc(20, 0, 8, 2), [x, 640, 0], 'out'), turned(disc(8, 8, 60), [x, 640, 0], 'out')])),
      ...own(towel(95, 515, 636, 58, 0, 150))];
    case 'plant': {
      const random = randoms(hash('plant')), stems = [0, 1, 2, 3, 4].map(i => { const a = i * 2.5 + 0.4, lean = i ? 0.2 + 0.12 * random() : 0.02, top = 860 - i * 85; return { a, foot: new Vector3(18 * Math.cos(a), 250, 18 * Math.sin(a)), tip: new Vector3(Math.cos(a) * lean * top, top, Math.sin(a) * lean * top) }; });
      const grown = stems.flatMap(({ a, foot, tip }) => Array.from({ length: 11 }, (_, k): Leaf => { const t = 0.3 + 0.7 * k / 10; return { at: foot.clone().lerp(tip, t), way: towards(a + k * 2.4 + random() * 0.5, 0.75 - 0.35 * (1 - t) + random() * 0.3), long: 150 + 60 * random(), wide: 78 + 22 * random(), hang: 0.25 + 0.3 * random() }; }));
      return [...own(turned([[0, 0], [112, 0], [122, 8], [150, 255], [150, 268], [138, 268], [134, 240], [0, 240]], [0, 0, 0], 'up')), { geometry: turned([[0, 236], [135, 236], [130, 246], [0, 250]], [0, 0, 0], 'up'), tint: '#3a2d22', rough: 1 },
        ...stems.map(({ foot, tip }) => ({ geometry: tube([foot, foot.clone().lerp(tip, 0.5).add(new Vector3(6, 0, -5)), tip].map(v => v.toArray() as Spot), 5), tint: '#5d5236', rough: 0.9 })), { geometry: leaves(grown.filter((_, i) => i % 3)), tint: '#3f6238', rough: 0.42 }, { geometry: leaves(grown.filter((_, i) => i % 3 === 0)), tint: '#5a7c46', rough: 0.42 }];
    }
    case 'bench': return [slab(rect(0, 415, 1067, 42), 0, 356, 5), ...[45, 977].flatMap(x => [30, 281].map(z => slab(rect(x, 0, 45, 415), z, z + 45, 4))), ...[45, 977].map(x => slab(rect(x + 8, 330, 29, 60), 75, 281, 2)), slab(rect(90, 340, 887, 50), 165, 190, 2)].map(geometry => ({ geometry, wood: true }));
    case 'mat': return own(standing(soft(0, 0, 813, 508, 30), [], 0, 15, 7));
    // Three sets, so that two niches seldom hold the same.
    case 'bottles': if (pick === 1) return [
      { geometry: turned([[0, 0], [33, 0], [36, 5], [36, 104], [31, 116], [13, 122], [13, 132], [0, 132]], [36, 0, 36], 'up'), tint: '#d9d2c3', rough: 0.45 }, { geometry: turned([[0, 131], [15, 131], [15, 145], [5, 147], [5, 164], [0, 164]], [36, 0, 36], 'up'), tint: '#8d8a84', rough: 0.3 }, { geometry: slab(soft(29, 162, 40, 8, 4), 30, 42, 2), tint: '#8d8a84', rough: 0.3 },
      { geometry: turned([[0, 0], [23, 0], [25, 3], [25, 150], [20, 160], [0, 160]], [118, 0, 30], 'up'), tint: '#33473d', rough: 0.12 }, { geometry: turned([[0, 159], [14, 159], [14, 185], [12, 187], [0, 187]], [118, 0, 30], 'up'), tint: '#1f1f1e', rough: 0.4 },
      { geometry: rounded([158, 6, 71, 52], 16, 0, 9, 3), tint: '#a5a39c', rough: 0.6 }, { geometry: rounded([164, 11, 59, 42], 15, 9, 32, 9), tint: '#ece4d2', rough: 0.5 }];
    if (pick === 2) return [
      { geometry: turned([[0, 0], [25, 0], [27, 3], [27, 128], [22, 137], [0, 137]], [27, 0, 36], 'up'), tint: '#f1efe9', rough: 0.3 }, { geometry: turned([[0, 136], [17, 136], [17, 163], [15, 165], [0, 165]], [27, 0, 36], 'up'), tint: '#2b2b2a', rough: 0.4 },
      { geometry: turned([[0, 0], [28, 0], [31, 4], [31, 140], [26, 152], [12, 160], [12, 168], [0, 168]], [98, 0, 33], 'up'), tint: '#6e4a2a', rough: 0.1 }, { geometry: turned([[0, 167], [14, 167], [14, 185], [12, 187], [0, 187]], [98, 0, 33], 'up'), tint: '#1c1c1c', rough: 0.4 },
      { geometry: turned([[0, 0], [38, 0], [42, 5], [42, 44], [39, 48], [0, 48]], [187, 0, 42], 'up'), tint: '#c9b9a0', rough: 0.4 }, { geometry: turned([[0, 47], [42, 47], [42, 60], [40, 62], [0, 62]], [187, 0, 42], 'up'), tint: '#a98458', rough: 0.55 }];
    return [
      { geometry: turned([[0, 0], [31, 0], [34, 4], [34, 118], [30, 130], [12, 138], [12, 146], [0, 146]], [34, 0, 35], 'up') }, { geometry: turned([[0, 144], [15, 144], [15, 160], [6, 162], [6, 176], [0, 176]], [34, 0, 35], 'up'), tint: '#1c1c1c', rough: 0.4 }, { geometry: slab(soft(26, 174, 42, 9, 4), 28, 42, 2), tint: '#1c1c1c', rough: 0.4 },
      { geometry: turned([[0, 0], [28, 0], [31, 4], [31, 150], [27, 158], [0, 160]], [112, 0, 35], 'up'), tint: '#e9e3d6', rough: 0.5 }, { geometry: turned([[0, 158], [20, 158], [20, 184], [18, 187], [0, 187]], [112, 0, 35], 'up'), tint: '#b08d62', rough: 0.6 },
      { geometry: turned([[0, 0], [32, 0], [35, 4], [35, 62], [31, 66], [0, 66]], [194, 0, 35], 'up'), tint: '#51604f', rough: 0.35 }, { geometry: turned([[0, 65], [35, 65], [35, 80], [33, 82], [0, 82]], [194, 0, 35], 'up'), tint: '#c9c2b4', rough: 0.4 }];
    case 'vase': {
      const random = randoms(hash('vase')), stems = [0, 1, 2, 3, 4, 5].map(i => { const a = i * 1.9, lean = 0.1 + 0.3 * random(); return { a, tip: new Vector3(Math.cos(a) * lean * 330, 430 + 110 * random(), Math.sin(a) * lean * 330) }; }), foot = new Vector3(0, 150, 0);
      const grown = stems.flatMap(({ a, tip }) => Array.from({ length: 12 }, (_, k): Leaf => ({ at: foot.clone().lerp(tip, 0.42 + 0.58 * k / 11), way: towards(a + k * Math.PI + 0.7 * random(), 0.55 + 0.4 * random()), long: 34 + 14 * random(), wide: 24 + 6 * random(), hang: 0.2 })));
      return [...own(turned([[0, 0], [42, 0], [48, 4], [78, 55], [84, 95], [70, 145], [36, 185], [30, 205], [34, 225], [28, 225], [24, 205], [30, 180], [0, 150]], [0, 0, 0], 'up')), ...stems.map(({ tip }) => ({ geometry: tube([foot, foot.clone().lerp(tip, 0.5), tip].map(v => v.toArray() as Spot), 1.8), tint: '#6d6146', rough: 0.9 })), { geometry: leaves(grown), tint: '#8a9b7d', rough: 0.7 }];
    }
    case 'bowl': {
      const fruit = ([x, y, z]: Spot, r: number, tint: string) => ({ geometry: turned(Array.from({ length: 17 }, (_, i): Point => { const a = -Math.PI / 2 + i * Math.PI / 16; return [Math.max(0, r * Math.cos(a)), r * 0.94 * Math.sin(a)]; }), [x, y, z], 'up'), tint, rough: 0.45 });
      return [...own(turned([[0, 0], [55, 0], [58, 8], [105, 40], [142, 88], [152, 100], [146, 100], [100, 50], [50, 18], [0, 14]], [0, 0, 0], 'up')), fruit([-48, 68, 20], 37, '#d8a92f'), fruit([30, 66, 48], 36, '#dcb23a'), fruit([34, 70, -36], 38, '#cf9f28'), fruit([-26, 72, -54], 35, '#7f9a3c'), fruit([-4, 104, -2], 36, '#d8a92f')];
    }
    case 'washer': case 'dryer': {
      // A box on a dark foot, a control strip, and a round door with dark glass in a steel ring. Only a washer has a drawer for soap.
      const door = [343, 455, 790] as Spot;
      return [...own(slab(soft(0, 25, 686, 966, 16), 0, 790, 6)), ...kind === 'washer' ? [{ geometry: slab(soft(26, 880, 200, 84, 8), 788, 795, 2), tint: '#b9bec0', rough: 0.25 }] : [], { geometry: slab(rect(18, 0, 650, 26), 20, 750, 0), dark: true }, { geometry: slab(soft(kind === 'washer' ? 240 : 26, 880, kind === 'washer' ? 420 : 634, 84, 8), 788, 795, 2), dark: true },
        ...steel(turned([[176, 0], [240, 0], [240, 18], [226, 40], [184, 40], [176, 30], [176, 0]], door, 'out'), turned([[0, 0], [27, 0], [27, 24], [24, 28], [0, 28]], [kind === 'washer' ? 300 : 343, 922, 795], 'out')), { geometry: turned([[0, 4], [178, 4], [178, 22], [130, 40], [70, 47], [0, 48]], door, 'out'), dark: true }, ...steel(slab(soft(556, 415, 20, 80, 8), 800, 832, 4))];
    }
    case 'mud-bench': {
      // Two sides, a back of upright boards, a wooden seat with three open boxes under it, each with a basket, hooks, and three boxes over them.
      const W = 1524, D = 457, H = 1981, T = 22, third = (W - 4 * T) / 3, at = [0, 1, 2].map(i => T + i * (third + T)), boards = 12, wide = (W - 2 * T) / boards;
      return [...own(...[0, W - T].map(x => slab(rect(x, 0, T, H), 0, D, 2)), ...Array.from({ length: boards }, (_, i) => slab(rect(T + i * wide, 0, wide - 3, H - 5), 4, 16, 2)), slab(rect(T, 0, W - 2 * T, H - 5), 0, 5, 0), ...[[60, 380], [1640, H - T]].flatMap(([a, b]) => at.slice(1).map(x => slab(rect(x - T, a, T, b - a), 14, D - 12, 1))),
        slab(rect(T, 0, W - 2 * T, 62), 14, D - 30, 1), slab(rect(T, 1618, W - 2 * T, T), 14, D, 2), slab(rect(-12, H - T, W + 24, T), 0, D + 10, 3), slab(rect(T, 1440, W - 2 * T, 90), 14, 34, 3)),
        { geometry: slab(rect(T, 400, W - 2 * T, 45), 10, D + 14, 6), tint: '#9a7350', rough: 0.5 }, ...at.flatMap(x => Array.from({ length: 10 }, (_, i) => ({ geometry: slab(soft(x + 35 - i, 64 + i * 22, third - 70 + 2 * i, 22, 9, 4), 60, D - 40 + i, 7), tint: i === 9 ? '#6f5a40' : i % 2 ? '#a88f68' : '#98805b', rough: 0.95 }))),
        ...at.flatMap(x => [0.28, 0.72].map(k => x + third * k)).flatMap(x => steel(tube([[x, 1500, 34], [x, 1488, 62], [x, 1462, 78], [x, 1470, 96], [x, 1496, 100]], 6)))];
    }
    case 'patio-table': {
      // A round top on four legs, and a chair at each side turned to it.
      const up = (rings: Ring[], low: number, high: number, ease = 2) => solids(rings.map(r => ({ shape: poly(r) })), low, high, ease).applyMatrix4(new Matrix4().makeRotationX(-Math.PI / 2)), post = (x: number, y: number, s = 26): Ring => rect(x - s / 2, y - s / 2, s, s), iron = { tint: '#2f3231', rough: 0.45 }, pad = { tint: '#d6cfbf', rough: 0.95 };
      const chairs = [0, 1, 2, 3].flatMap(i => [
        { geometry: up([post(-225, 500), post(225, 500), post(-225, 930), post(225, 930)], 0, 395), ...iron }, { geometry: up([rect(-240, 485, 480, 460)], 395, 415), ...iron }, { geometry: up([soft(-222, 495, 444, 430, 40)], 415, 465, 14), ...pad },
        { geometry: up([post(-225, 930), post(225, 930)], 415, 850), ...iron }, { geometry: solids([540, 640, 740].map(y => ({ shape: poly(rect(-215, y, 430, 70)) })), -940, -922, 3), ...iron }].map(p => ({ ...p, geometry: p.geometry.applyMatrix4(new Matrix4().makeRotationY(i * Math.PI / 2 + Math.PI / 4)) })));
      return [{ geometry: turned([[0, 712], [545, 712], [555, 718], [555, 738], [549, 744], [0, 744]], [0, 0, 0], 'up'), wood: true }, { geometry: up([post(-270, -270, 45), post(270, -270, 45), post(-270, 270, 45), post(270, 270, 45)], 0, 690), ...iron }, { geometry: up([rect(-300, -300, 600, 600)], 680, 713), ...iron }, ...chairs];
    }
    case 'bar-stool': {
      // A round cushion on four legs that spread a little, with a ring for the feet.
      const iron = { tint: '#1f1f1e', rough: 0.4 }, ring = (r: number, y: number, by = 7) => turned(Array.from({ length: 13 }, (_, i): Point => { const a = i * Math.PI / 6 - Math.PI / 2; return [r + by * Math.cos(a), y + by * Math.sin(a)]; }), [0, 0, 0], 'up');
      return [...own(turned([[0, 700], [186, 700], [196, 710], [196, 742], [186, 756], [150, 762], [0, 762]], [0, 0, 0], 'up')), { geometry: turned([[0, 684], [176, 684], [176, 701], [0, 701]], [0, 0, 0], 'up'), ...iron }, { geometry: ring(178, 250), ...iron },
        ...[0, 1, 2, 3].map(i => { const a = (i + 0.5) * Math.PI / 2, at = (r: number, y: number): Spot => [r * Math.cos(a), y, r * Math.sin(a)]; return { geometry: tube([at(202, 0), at(172, 345), at(142, 690)], 10), ...iron }; })];
    }
    case 'planter': {
      const random = randoms(hash('planter')), mid = new Vector3(0, 590, 0), bush = Array.from({ length: 620 }, (): Leaf => { const way = towards(random() * 2 * Math.PI, Math.asin(random() * 1.75 - 0.75)); return { at: mid.clone().addScaledVector(way, 20 + 190 * random()), way: way.clone().add(new Vector3(random() - 0.5, random() * 0.5, random() - 0.5)).normalize(), long: 62 + 26 * random(), wide: 30 + 8 * random(), hang: 0.15 }; });
      return [...own(turned([[0, 0], [150, 0], [158, 8], [212, 380], [212, 400], [190, 400], [184, 360], [0, 360]], [0, 0, 0], 'up')), { geometry: turned([[0, 355], [186, 355], [180, 368], [0, 374]], [0, 0, 0], 'up'), tint: '#3a2d22', rough: 1 }, { geometry: tube([[0, 360, 0], [6, 470, 3], [0, 590, 0]], 12), tint: '#5d5236', rough: 0.9 },
        { geometry: leaves(bush.filter((_, i) => i % 3)), tint: '#456b3a', rough: 0.5 }, { geometry: leaves(bush.filter((_, i) => i % 3 === 0)), tint: '#5f8348', rough: 0.5 }];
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

const block = (name: string, shapes: Poly[], low: number, high: number, ease = 1, metal = false): Part => ({ name, geometry: solids(shapes.map(shape => ({ shape })), low, high, ease), metal });
const bar = (x: number, y: number, long: number, upright: boolean) => poly(upright ? rect(x - 5, y, 10, long) : rect(x - long / 2, y - 5, long, 10));
/** Doors and drawers over a body. Of `wood` they are joined as a cabinet maker does it: grain up the doors and stiles, along the rails and drawers, and no two boards alike. */
function cabinet(kind: 'wall-cabinets' | 'base-cabinets', w: number, d: number, h: number, sinks: SinkIn[], wood = false, seed = ''): Part[] {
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
    ...wood ? joined(fronts.map(f => bounds([f.frame.outer])), deep, d, seed) : [block('fronts', fronts.map(f => f.frame), deep, d, 1.5), block('panels', fronts.flatMap(f => f.panel), deep, deep + (d - deep) * 0.5, 0)], block('handles', bars, d + 18, d + 28, 2, true)].map(p => wood && !p.metal ? { ...p, wood: true, upright: true } : p);
}
/** Fronts made of boards: two stiles with rails between them round a panel, or one board where it is too low for that. Each is cut from another place of the wood and a little lighter or darker, and so is each front as a whole. `seed` keeps two cabinets from being twins. */
function joined(fronts: Box[], deep: number, d: number, seed: string): Part[] {
  const boards: { r: Ring; up: boolean; panel: boolean; tone: number }[] = fronts.flatMap(({ x0, y0, x1, y1 }, k) => {
    const w = x1 - x0, h = y1 - y0, tone = 0.94 + 0.11 * randoms(hash(`front ${seed}/${k}`))(), across = (y: number, high: number, x = x0, wide = w) => ({ r: rect(x, y, wide, high), up: false, panel: false, tone });
    if (w <= 3 * RAIL || h <= 3 * RAIL) return [across(y0, h)];
    return [...[x0, x1 - RAIL].map(x => ({ r: rect(x, y0, RAIL, h), up: true, panel: false, tone })), across(y0, RAIL, x0 + RAIL, w - 2 * RAIL), across(y1 - RAIL, RAIL, x0 + RAIL, w - 2 * RAIL), { r: rect(x0 + RAIL, y0 + RAIL, w - 2 * RAIL, h - 2 * RAIL), up: true, panel: true, tone }];
  });
  const cut = boards.map(({ r, up, panel, tone }, i) => { const random = randoms(hash(`board ${seed}/${i}`)), [u, v, light] = [random() * 8, random() * 8, tone * (0.96 + 0.08 * random())]; return { panel, solid: { shape: poly(r), color: [light, light, light] as [number, number, number], slab: { along: (up ? [0, 1] : [1, 0]) as Point, at: ([x, y]: Point): Point => up ? [u + y / 1000, v + x / 1000] : [u + x / 1000, v + y / 1000] } } }; });
  return [{ name: 'fronts', geometry: solids(cut.filter(c => !c.panel).map(c => c.solid), deep, d, 0.7) }, { name: 'panels', geometry: solids(cut.filter(c => c.panel).map(c => c.solid), deep, deep + (d - deep) * 0.5) }];
}

/** mm: how wide the edge of a sheet of glass is seen from the front. Its thickness is seen from the side. */
const EDGE = 2.5;
/** mm: a glass door is seldom wider than this in one piece. For pictures only. */
const WIDEST = 950;
/** mm: two sliding panes close an opening up to about this wide. Past it one door slides between fixed panes, no wider than a person can push. For pictures only: the glass shop decides. */
const TWO_SLIDE = 1900, SLIDES = 900;
/** In the thing's own directions: across, up, and out from the wall behind it. `sinks`: where sinks hang in base cabinets, or in a countertop. `wood`: cabinets joined of boards, not painted. */
export function partsOf({ kind, size: [w, d, h], end = 0, at, head }: Pick<Thing, 'kind' | 'size' | 'end'> & Partial<Pick<Thing, 'at' | 'head'>>, sinks: SinkIn[] = [], wood = kind === 'vanity'): Part[] {
  const seed = at ? [at.x, at.y, at.z].map(Math.round).join() : '';
  // Plain plates: the pattern a maker cuts into them is left out.
  if (kind === 'shelf' || kind === 'corner-shelf') { const both = Math.abs(w - d) < 1, plan: Ring = kind === 'shelf' ? rect(0, 0, w, d) : end > 0 ? [[0, 0], [w, 0], [w, end], ...both ? [[end, d]] as Ring : [], [0, d]] : [[0, 0], [w, 0], [0, d]]; return [{ name: 'plate', chrome: true, geometry: standing(plan, [], 0, h, Math.min(1, h / 4)) }]; }
  if (kind === 'vanity' && w >= 400 && d >= 300 && h >= 500) {
    // Doors and drawers of wood, a pale top, and a basin hung under a hole in it. The faucet stands above the size entered.
    const top = 30, wide = Math.min(460, w - 160), deep = Math.min(330, d - 170), from = (w - wide) / 2, near = d - 60 - deep, high = 140, sink: SinkIn = { from, to: from + wide, low: h - top - high, rim: top, near, far: near + deep };
    // The basin is wider than the hole, as one hung under a top is: its round corners must not leave gaps in the square ones of the hole.
    const past = 32, under: SinkIn = { ...sink, from: from - past, to: from + wide + past, near: near - past, far: near + deep + past };
    const stone = { tint: '#efece6', rough: 0.2 }, white = { tint: '#f8f8f5', rough: 0.07 }, tap = fitted(drawn('faucet')!, [82, 215, 150]);
    return [...cabinet('base-cabinets', w, d - 18, h - top, [under], wood, seed), ...partsOf({ kind: 'box', size: [w, d, top] }, [sink]).map(p => ({ ...p, name: 'top', ...stone, geometry: p.geometry.translate(0, (h - top) / 1000, 0) })),
      ...fitted([{ geometry: hollow(508, 406, 152, 14, 25, 120, 60, 5), glazed: true }], [wide + 2 * past, high, deep + 2 * past]).map((p, i) => ({ ...p, name: `basin-${i}`, ...white, geometry: p.geometry.translate((from - past) / 1000, (h - top - high) / 1000, (near - past) / 1000) })),
      ...tap.map((p, i) => ({ name: `handles-tap-${i}`, metal: true, geometry: p.geometry.translate((w / 2 - 33) / 1000, h / 1000, Math.max(10, near - 58) / 1000) }))];
  }
  if (kind === 'pendant') {
    // A dome of its own shape at the end of a cord, however long that is.
    const r = Math.min(w, d) / 2, high = Math.min(r * 1.05, h * 0.6), arc = (by: number, from: number, to: number) => Array.from({ length: 13 }, (_, i): Point => { const a = from + (to - from) * i / 12; return [Math.max(0, by * Math.cos(a)), high * 0.8 * by / r * Math.sin(a)]; }), all = Math.PI / 2;
    return fitted([{ geometry: turned([...arc(r * 0.97, all, 0), ...arc(r, 0, all)], [0, 0, 0], 'up') }, { geometry: turned([[0, high * 0.78], [r * 0.17, high * 0.78], [r * 0.17, high * 0.95], [r * 0.1, high], [0, high]], [0, 0, 0], 'up'), tint: '#b08a4a', rough: 0.3 },
      { geometry: turned([[0, high * 0.98], [Math.min(4, r / 10), high * 0.98], [Math.min(4, r / 10), h], [0, h]], [0, 0, 0], 'up'), tint: '#161615', rough: 0.6 }], [w, h, d]);
  }
  const shape = kind === 'bar-bottles' ? bottleRow(w, h) : drawn(kind, kind === 'bottles' && at ? hash([at.x, at.y, at.z].map(Math.round).join()) % 3 : 0, head);
  if (shape) return fitted(shape, [w, h, d]);
  if (kind === 'wall-cabinets' || kind === 'base-cabinets') return cabinet(kind, w, d, h, sinks, wood, seed);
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
    // Two panes that pass each other under a rail, each with a pull; in a wide opening one that slides between fixed glass.
    const rail = Math.min(26, h / 10), lap = Math.min(40, w / 10), sheet = Math.min(8, d / 4), out: Part[] = [block('rail', [poly(rect(0, h - rail, w, rail))], 0, d, Math.min(3, d / 4), true), block('guide', [poly(rect(0, 0, w, Math.min(14, h / 20)))], 0, d, Math.min(2, d / 4), true)];
    const pane = (k: string, x: number, wide: number, low: number, pulls: number[], moves: boolean) => {
      const rim = Math.min(EDGE, wide / 4, h / 4), foot = Math.min(16, h / 18), tall = h - foot - rail * 0.4, pane = rect(x + rim, foot + rim, wide - 2 * rim, tall - 2 * rim), long = Math.min(260, h / 5), front = low > d / 2;
      out.push({ ...block(`pane-${k}`, [poly(pane)], low + sheet * 0.3, low + sheet * 0.7, 0), clear: true }, { ...block(`rim-${k}`, [{ outer: rect(x, foot, wide, tall), holes: [[...pane].reverse()] }], low, low + sheet, 0), edge: true }, ...pulls.map((at, i) => block(`handles-pull-${k}${i ? `-${i}` : ''}`, [poly(rect(at - 9, h * 0.5 - long / 2, 18, long))], front ? d + 8 : -26, front ? d + 26 : -8, 8 /* nearly round: a flat face shows the whole window at once and glares */, true)),
        ...moves ? [x + wide * 0.2, x + wide * 0.8].map((q, i) => block(`handles-roller-${k}-${i}`, [poly(rect(q - 22, h - rail - 22, 44, 44))], low - 3, low + sheet + 3, 6, true)) : []);
    };
    if (w > TWO_SLIDE) {
      // The door hangs in front and laps both neighbors; fixed glass takes the rest, in panes of a like width.
      const door = Math.min(SLIDES, w / 3 + 2 * lap), side = (w - door) / 2 + lap, each = Math.ceil(side / (WIDEST * 1.4)), wide = side / each;
      for (let i = 0; i < each; i++) { pane(`fixed-left-${i}`, i * wide, wide - (i < each - 1 ? 3 : 0), d * 0.12, [], false); pane(`fixed-right-${i}`, w - side + i * wide, wide - (i < each - 1 ? 3 : 0), d * 0.12, [], false); }
      pane('front', (w - door) / 2, door, d * 0.72, [(w - door) / 2 + 70], true);
    } else { pane('front', 0, w / 2 + lap, d * 0.72, [70], true); pane('back', w / 2 - lap, w / 2 + lap, d * 0.12, [w - 70], true); }
    return out;
  }
  if (kind === 'glass-door' && w > WIDEST) {
    // Wider than a door is made: a fixed panel at the left, and the door hung on it. Where that panel would be wide too, one at each side.
    const door = Math.min(WIDEST * 0.8, w / 2), rest = w - door - 3, both = rest > WIDEST * 1.4, left = both ? (rest - 3) / 2 : rest, at = (parts: Part[], x: number, name = ''): Part[] => parts.map(p => ({ ...p, name: name + p.name, geometry: x ? p.geometry.translate(x / 1000, 0, 0) : p.geometry }));
    return [...at(partsOf({ kind: 'glass', size: [left, d, h] }), 0, 'panel-'), ...at(partsOf({ kind, size: [door, d, h] }), left + 3), ...both ? at(partsOf({ kind: 'glass', size: [left, d, h] }), w - left, 'panel-right-') : []];
  }
  if (kind === 'glass' || kind === 'glass-door') {
    // Its edges are what one sees of clear glass, so they are drawn solid.
    const rim = Math.min(EDGE, w / 4, h / 4), pane = rect(rim, rim, w - 2 * rim, h - 2 * rim);
    const glass = [{ ...block('pane', [poly(pane)], d * 0.4, d * 0.6, 0), clear: true }, { ...block('rim', [{ outer: rect(0, 0, w, h), holes: [[...pane].reverse()] }], 0, d, 0), edge: true }];
    if (kind === 'glass') return glass;
    // Hinges on the left, seen from the front, and a pull on both faces at the right.
    const plate = (y: number) => poly(rect(0, y - Math.min(45, h / 12), Math.min(55, w / 4), Math.min(90, h / 6))), x = w - Math.min(60, w / 6), long = Math.min(200, h / 5), up = Math.min(1000, h * 0.5) - long / 2, pull = poly(rect(x - 9, up, 18, long)), posts = [up + long * 0.1, up + long * 0.9 - 14].map(y => poly(rect(x - 7, y, 14, 14)));
    return [...glass, block('handles-hinges', [plate(h * 0.12), plate(h * 0.88)], -7, d + 7, 1.5, true), block('handles-front', [pull], d + 32, d + 50, 8, true), block('handles-back', [pull], -50, -32, 8, true), block('handles-posts', posts, -34, d + 34, 0, true)];
  }
  // A countertop is open where a sink hangs in it with its rim on top.
  const holes = sinks.filter(s => Math.abs(s.rim - h) < 30);
  if (holes.length) {
    const plan = subtract([poly(rect(0, -d, w, d))], union(holes.map(s => poly(rect(s.from + RIM, -s.far + RIM, s.to - s.from - 2 * RIM, s.far - s.near - 2 * RIM)))));
    return [{ name: 'box', geometry: solids(plan.map(shape => ({ shape })), 0, h, Math.min(1.5, h / 4)).applyMatrix4(new Matrix4().makeRotationX(-Math.PI / 2)) }];
  }
  return [block('box', [poly(rect(0, 0, w, h))], 0, d, Math.min(1.5, d / 4))];
}
