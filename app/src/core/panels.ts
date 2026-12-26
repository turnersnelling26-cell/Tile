// Large porcelain panels ("slabs", gauged porcelain): which tile is one, where the seams go, which pieces are cut from which whole panel, how the veins meet, and what
// makers say about setting them. The panels themselves are field tile in a grid, so the drawing, the cuts and the 3D view need nothing of their own.
import { isWall } from './courses.ts';
import { bounds, poly, rect, subtract, type Box, type Point, type Poly, type Ring } from './geometry.ts';
import type { FieldLayer, Job, Material, Opening, Surface } from './job.ts';
import { layoutSurface, type Piece, type SurfaceLayout } from './layout.ts';
import { SAW } from './offcuts.ts';
import { roundOf } from './round.ts';
import { meetings } from './sides.ts';
import { crossed, isCeiling } from './surface.ts';
import { formatLength, inches, SQFT_MM2, tidy, type Units } from './units.ts';
import { plural } from './words.ts';

/** What was read, where, on 2026-12-26. Nothing else about panels is known to the app. */
export const PANEL_SOURCES = {
  size: { name: 'Stone World, Gauged porcelain tiles and gauged porcelain tile panels', url: 'https://www.stoneworld.com/articles/93360-gauged-porcelain-tiles-and-gauged-porcelain-tile-panels' },
  daltile: { name: 'Daltile, Panoramic Porcelain Surfaces brochure (PAN 1709)', url: 'https://digitalassets.daltile.com/content/dam/Daltile/website/resources/products/product-catalogs/PAN_Brochure_1709_Final.pdf' },
  shower: { name: 'Daltile, Panoramic shower wall sizes (9/24)', url: 'https://digitalassets.daltile.com/content/dam/Daltile/website/resources/products/product-brochures/PAN_ShowerWalls_ProgramFlyer.pdf' },
  crossville: { name: 'Crossville, Porcelain Tile Panels installation guide (LIT-GPTPII-22)', url: 'https://www.crossville.com/wp-content/uploads/2025/04/LIT-GPTPII-22_04-27-23-1.pdf' },
  creative: { name: 'Creative Materials, Gauged porcelain panel best practices (2025)', url: 'https://www.creativematerialscorp.com/wp-content/uploads/2025/06/Best-Practices-Installation-Guide_Gauged-Porcelain-Panels_2025v2-1.pdf' },
} as const;
type Source = keyof typeof PANEL_SOURCES;

/** mm²: gauged porcelain of a square metre and more is a panel or slab, smaller is tile (`size`). */
export const PANEL_AREA = 1e6;
/** Tile the size of a panel. Whether it is gauged porcelain only its maker's page says; whatever is this large is handled alike. */
export const isPanel = (m: Material): boolean => m.type === 'tile' && m.shape === 'rectangle' && !m.sheet && !m.clay && m.size[0] * m.size[1] >= PANEL_AREA - 1;
/** kg on a mm² for each mm of thickness: 2.92 lb on a square foot at 6 mm and 5.84 at 12 mm (`daltile`). */
const HEAVY = 2.92 * 0.45359237 / SQFT_MM2 / 6;
export const panelWeight = (m: Material, area: number): number => area * m.thickness * HEAVY;
/** Above this thickness (mm) a panel is lifted by three (`daltile`: two people for 6 mm, at least three for 12 mm). Between the two sizes: our own choice, the careful way. */
const THIN = 7;
export const peopleFor = (m: Material): number => m.thickness > THIN ? 3 : 2;
/** The narrowest joint (mm) any of the guides allows (`creative`), and the one that Daltile asks for on walls, 1/8 in (`shower`). */
export const LEAST_JOINT = inches(1 / 16), USUAL_JOINT = inches(1 / 8);
/** mm: a seam stays this far from a pipe, valve or outlet, 2 in, or what is left between them breaks. Our own choice. */
const CLEAR = inches(2);
/** The narrowest strip of a panel that is not worth another start (mm): 6 in. Our own choice. */
export const LEAST_STRIP = inches(6);

export type PanelRule = { what: string; says: string; from: Source };
/** What makers ask for, in our own words. Trowels are their own examples: the bag of the mortar and the guide of the panel in hand go first. */
export const PANEL_RULES: PanelRule[] = [
  { what: 'Flat wall', says: 'No more than 1/8 in out of flat in 10 ft, and 1/16 in in 2 ft, measured from the high spots.', from: 'daltile' },
  { what: 'Mortar', says: 'Polymer-modified thin-set that meets ANSI A118.15, on the wall and on the back of the panel.', from: 'creative' },
  { what: 'Trowel', says: 'Crossville names a Flow Ridge trowel for walls: 6 mm on the back of the panel and 10 mm on the wall. The ridges run the same way on both, straight across the long side.', from: 'crossville' },
  { what: 'Edges', says: 'Spread the mortar an inch wider than the panel, so that its edges are fully supported.', from: 'crossville' },
  { what: 'Coverage', says: 'At least 90 percent of the back in contact with mortar. In a shower ask the maker of the mortar whether it wants more.', from: 'daltile' },
  { what: 'Beating in', says: 'Work from the middle line out to the edges with a coated paddle or a vibrating pad. No wood block and mallet: they can crack the panel.', from: 'crossville' },
  { what: 'Leveling', says: 'Leveling clips along every seam: 2 in from each corner and about every 10 in.', from: 'crossville' },
  { what: 'Joints', says: 'Daltile asks for 1/8 in on shower walls. No guide that was read allows less than 1/16 in.', from: 'shower' },
  { what: 'Movement', says: 'Soft joints in every inside corner and wherever the panels meet something else; on long walls and floors one of 1/8 in every 20 ft.', from: 'crossville' },
  { what: 'Cut-outs', says: 'Drill a hole of 3/16 in or more at both ends of every cut line of an L, a U or a cut-out first. A saw cut that ends in a sharp inside corner can start a crack.', from: 'daltile' },
  { what: 'Cutting', says: 'Cut from the face, with the whole panel lying supported on a flat table. No hammer drill.', from: 'crossville' },
];
/** What to bring besides the tools for tile. */
export const PANEL_TOOLS = ['Frame with suction cups; test its hold on every panel before lifting', 'Flat cutting table as long as the panel', 'Score-and-snap rail cutter with separator', 'Diamond hole saws and a grinder with a porcelain blade', 'Two trowels: one for the wall, one for the back of the panel', 'Coated beating paddle or vibrating pad', 'Leveling clips and caps', 'Diamond hand pads, 60 to 400 grit, for cut edges'];

/** How the faces of panels beside each other go together. */
export const VEIN_WAYS = { any: 'Any panel anywhere', same: 'All the same way', book: 'Book-matched', flow: 'Running on from panel to panel' } as const;
export type VeinWay = keyof typeof VEIN_WAYS;
export const veinsOf = (l: FieldLayer): VeinWay => l.panels?.veins ?? 'any';
/** What to settle with the seller for it, in words. */
export const VEIN_NOTES: Record<VeinWay, string> = {
  any: '',
  same: 'Panels of one face, all the same end up. Ask for panels of one face and one lot: a color often comes in two or more faces.',
  book: 'Every other panel is a mirror image. That takes the maker’s matched pair of faces, A and B: a panel cannot be turned into its mirror image. Ask whether this color comes book-matched, and order both faces.',
  flow: 'The veins run on from one panel to the next. That takes faces that the maker prints as one picture. Ask whether this color has them, and in which order they hang.',
};
/** Whether two panels beside each other on a wall mirror each other: a wall of one panel has nothing to match. */
const mirrored = (pieces: PanelPiece[]): boolean => pieces.some(p => p.face === 'B' && pieces.some(o => o.face === 'A' && o.layer === p.layer));
/** What to settle about the veins of a plan, in words. */
export const veinNotes = (plan: PanelPlan): string[] => plan.ways.map(w => w === 'book' && !mirrored(plan.panels.flatMap(p => p.pieces)) ? 'Book-matched is chosen, but no wall has two panels side by side, so nothing is mirrored here. One face is enough.' : VEIN_NOTES[w]).filter(Boolean);
const plain = (m: Material) => !m.veins.amount && !m.marks && !m.bumps;

/** Column and row of a whole panel on its surface, counted from the one at the start of the pattern: 0 there, below 0 to the left. */
function place(l: FieldLayer, whole: Ring): { col: number; row: number; box: Box } {
  const box = bounds([whole]), w = box.x1 - box.x0, h = box.y1 - box.y0, r = (l.rotationDeg % 360 + 360) % 360, from = [l.origin[0] - (r === 90 || r === 180 ? w : 0), l.origin[1] - (r === 180 || r === 270 ? h : 0)];
  return { box, col: Math.round((box.x0 - from[0]) / (w + l.joint)), row: Math.round((box.y0 - from[1]) / (h + l.joint)) };
}
const square = (l: FieldLayer) => l.rotationDeg % 90 === 0;

/** The number to give the panel at the start of the pattern, so that the one at the left end of the wall is the first. */
export function firstOf(job: Job, l: FieldLayer): number {
  if (l.panels || !square(l)) return l.panels?.first ?? 0;
  try { const own = layoutSurface(job, l.surface).layers.find(x => x.layer.id === l.id)?.pieces ?? []; return own.length ? Math.max(0, -Math.min(...own.map(p => place(l, p.whole).col))) : 0; } catch { return 0; }
}
/** Where a panel shows its face, for the 3D view and pictures: the way its long side runs (radians), the place on the slab (m), and whether it is the mirror image, with the width it is mirrored in (mm). Null where panels are drawn like any tile. */
export type FacePart = { turn: number; u: number; v: number; /** Lower left corner of the panel. */ from: Point; mirror: number | null };
export function facePart(l: FieldLayer, m: Material, whole: Ring): FacePart | null {
  const way = veinsOf(l); if (way === 'any' || !isPanel(m) || !square(l)) return null;
  const { box, col, row } = place(l, whole), n = col + (l.panels?.first ?? 0), w = box.x1 - box.x0, h = box.y1 - box.y0, turn = h > w ? Math.PI / 2 : 0, on = way === 'flow' ? [n * w, row * h] : [0, 0];
  const [x, y] = on, cos = Math.cos(turn), sin = Math.sin(turn);
  return { turn, u: 1 + (x * cos + y * sin) / 1000, v: 1 + (y * cos - x * sin) / 1000, from: [box.x0, box.y0], mirror: way === 'book' && n % 2 !== 0 ? w : null };
}

/** The same for whoever paints it: the way the slab runs on the surface, and from a point there (mm) to the slab (m). */
export function onSlab({ turn, u, v, from, mirror }: FacePart): { along: [number, number]; at: (p: Point) => Point } {
  const cos = Math.cos(turn), sin = Math.sin(turn);
  return { along: [mirror === null ? cos : -cos, sin], at: ([x, y]) => { const a = mirror === null ? x - from[0] : mirror - (x - from[0]), b = y - from[1]; return [u + (a * cos + b * sin) / 1000, v + (b * cos - a * sin) / 1000]; } };
}

/** The same for a flat drawing with y down, where the face of the slab is a picture in millimetres: the matrix of an SVG that lays that picture on the panel. */
export function slabMatrix(part: FacePart): [number, number, number, number, number, number] {
  const { at } = onSlab(part), f = (x: number, y: number): Point => { const [u, v] = at([x, -y]); return [u * 1000, -v * 1000]; }, o = f(0, 0), a = f(1, 0), b = f(0, 1), [m, n, p, q] = [a[0] - o[0], a[1] - o[1], b[0] - o[0], b[1] - o[1]], d = m * q - n * p;
  return [q / d, -n / d, -p / d, m / d, (p * o[1] - q * o[0]) / d, (n * o[0] - m * o[1]) / d];
}

export type Hole = { opening: Opening | null; kind: 'hole' | 'cut-out' | 'notch'; /** In the panel, from its lower left corner (mm). */ box: Box; /** Inside corners to drill first. */ corners: number };
export type PanelPiece = {
  surface: Surface; layer: FieldLayer; piece: Piece; /** Such as 2-1: panel 2, piece 1. */ label: string;
  /** Its outline as it lies in the whole panel, seen from the face with the panel on end (mm). */ shape: Poly; box: Box;
  /** Turned a quarter in the panel. */ quarter: boolean; /** Of a book-matched wall. */ face: 'A' | 'B' | null; kg: number; holes: Hole[];
  /** Middle of the piece on its surface, and the order of setting there. */ at: Point;
};
export type WholePanel = { number: number; face: 'A' | 'B' | null; pieces: PanelPiece[]; /** Share of it that is used. */ used: number };
export type PanelPlan = { material: Material; size: [number, number]; panels: WholePanel[]; /** Panels it takes when every piece is cut from a new one. */ single: number; /** Pieces keep their own place in the panel, because the veins have to meet. */ kept: boolean; ways: VeinWay[] };

const move = (p: Poly, f: (q: Point) => Point): Poly => ({ outer: p.outer.map(f), holes: p.holes.map(r => r.map(f)) });
const apart = (a: Box, b: Box) => a.x0 >= b.x1 + SAW - 0.1 || b.x0 >= a.x1 + SAW - 0.1 || a.y0 >= b.y1 + SAW - 0.1 || b.y0 >= a.y1 + SAW - 0.1;
/** A square hole, as for the guard of a valve, has corners to drill first like any cut-out. */
const isRound = (o: Opening): boolean => { const r = roundOf(o); return !!r && !r.square; };
/** An opening as wide and high as a firebox or window (mm): 20 in. A seam may run to it, because each panel is then cut round one corner of it. Our own choice. */
const GREAT = inches(20);
const isGreat = (o: Opening): boolean => { const b = bounds([o.outline]); return o.type !== 'niche' && b.x1 - b.x0 >= GREAT && b.y1 - b.y0 >= GREAT; };
/** Openings, holes and notches of a piece. A notch is an inside corner of its outline. */
function holesOf(s: Surface, to: (q: Point) => Point, shape: Poly, gap: number): Hole[] {
  const near = (b: Box) => s.openings.find(o => { const c = bounds([o.outline.map(to)]); return c.x0 >= b.x0 - 1 && c.x1 <= b.x1 + 1 && c.y0 >= b.y0 - 1 && c.y1 <= b.y1 + 1 || c.x0 < b.x1 && c.x1 > b.x0 && c.y0 < b.y1 && c.y1 > b.y0; }) ?? null;
  const inner = shape.holes.map((r): Hole => { const box = bounds([r]), opening = near(box), round = r.length > 8 || !!(opening && isRound(opening)); return { opening, kind: round ? 'hole' : 'cut-out', box, corners: round ? 0 : r.length }; });
  const all = bounds([shape.outer]), way = Math.sign(shape.outer.reduce((t, [x, y], i, r) => { const [u, v] = r[(i + 1) % r.length]; return t + x * v - u * y; }, 0));
  const bends = shape.outer.filter((b, i, r) => { const a = r.at(i - 1)!, c = r[(i + 1) % r.length], cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); return cross * way < -1; });
  // Each opening that reaches the edge of the piece is one notch.
  const notches = s.openings.flatMap((o): Hole[] => { const c = bounds([o.outline.map(to)]), on = bends.filter(([x, y]) => x > c.x0 - 30 && x < c.x1 + 30 && y > c.y0 - 30 && y < c.y1 + 30); if (!on.length) return [];
    // What is really missing there, which is what the saw follows: the tile of a niche or its sill makes it smaller than the opening.
    const w = { x0: Math.max(all.x0, c.x0 - gap - 30), y0: Math.max(all.y0, c.y0 - gap - 30), x1: Math.min(all.x1, c.x1 + gap + 30), y1: Math.min(all.y1, c.y1 + gap + 30) }, gone = w.x1 > w.x0 && w.y1 > w.y0 ? subtract([poly(rect(w.x0, w.y0, w.x1 - w.x0, w.y1 - w.y0))], [shape]).map(p => bounds([p.outer])).filter(b => b.x0 < c.x1 && b.x1 > c.x0 && b.y0 < c.y1 && b.y1 > c.y0) : [];
    if (!gone.length) return []; const box = { x0: Math.min(...gone.map(b => b.x0)), y0: Math.min(...gone.map(b => b.y0)), x1: Math.max(...gone.map(b => b.x1)), y1: Math.max(...gone.map(b => b.y1)) }; return box.x1 - box.x0 > 1 && box.y1 - box.y0 > 1 ? [{ opening: o, kind: 'notch', box, corners: isRound(o) ? 0 : on.filter((a, i) => !on.slice(0, i).some(b => Math.hypot(a[0] - b[0], a[1] - b[1]) < 20)).length /* a step of a few mm is one corner to the drill */ }] : []; });
  // An inside corner that no opening makes, as where a wall stands on a curb.
  const own = notches.map(n => n.box), rest = bends.filter(([x, y]) => !own.some(b => x > b.x0 - 1 && x < b.x1 + 1 && y > b.y0 - 1 && y < b.y1 + 1)).map(([x, y]): Hole => { const l = x - all.x0 < all.x1 - x, d = y - all.y0 < all.y1 - y; return { opening: null, kind: 'notch', box: { x0: l ? all.x0 : x, x1: l ? x : all.x1, y0: d ? all.y0 : y, y1: d ? y : all.y1 }, corners: 1 }; });
  return [...inner, ...notches, ...rest];
}

/** Sides of a piece that run on the slant, such as the foot of a wall over the fall of a pan: from where to where in the panel (mm). */
export const slants = (p: Pick<PanelPiece, 'shape'>): [Point, Point][] => p.shape.outer.flatMap((a, i, r): [Point, Point][] => { const b = r[(i + 1) % r.length], [x, y] = [Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])]; return r.length <= 10 && x > 1 && y > 1 && Math.hypot(x, y) > 50 ? [a[0] < b[0] ? [a, b] : [b, a]] : []; });

/** Puts pieces into whole panels, the largest first, each into the first panel with room for it. */
type Loose = Omit<PanelPiece, 'label'> & { alike: boolean; /** Where veins run on: which panel of the run it comes from. Two places of the run are never one panel. */ run: string };
function pack(list: Loose[], [W, H]: [number, number], order: (p: Loose) => number): Omit<PanelPiece, 'label'>[][] {
  const open: { face: PanelPiece['face']; run: string | null; on: Omit<PanelPiece, 'label'>[] }[] = [];
  for (const { alike, run, ...p } of list.toSorted((a, b) => Number(a.alike) - Number(b.alike) || order(b) - order(a))) { // what has to keep its place comes first
    const put = (on: Omit<PanelPiece, 'label'>[]): Omit<PanelPiece, 'label'> | null => {
      if (!alike) return on.every(o => apart(o.box, p.box)) ? p : null;
      const w = p.box.x1 - p.box.x0, h = p.box.y1 - p.box.y0;
      for (const quarter of plain(p.piece.material) ? [false, true] : [false]) {
        const [a, b] = quarter ? [h, w] : [w, h]; if (a > W + 0.5 || b > H + 0.5) continue;
        for (const y of [0, ...on.map(o => o.box.y1 + SAW)].sort((i, j) => i - j)) for (const x of [0, ...on.map(o => o.box.x1 + SAW)].sort((i, j) => i - j)) {
          const box = { x0: x, y0: y, x1: x + a, y1: y + b }; if (box.x1 > W + 0.5 || box.y1 > H + 0.5 || !on.every(o => apart(o.box, box))) continue;
          const to = ([u, v]: Point): Point => quarter ? [x + (p.box.y1 - v), y + (u - p.box.x0)] : [x + u - p.box.x0, y + v - p.box.y0], turn = (h: Hole): Hole => ({ ...h, box: bounds([[to([h.box.x0, h.box.y0]), to([h.box.x1, h.box.y1])]]) });
          return { ...p, quarter: p.quarter !== quarter, shape: move(p.shape, to), box, holes: p.holes.map(turn) };
        }
      }
      return null;
    };
    const into = open.map(o => (o.face === p.face && (o.run ?? run) === run) || alike ? { o, at: put(o.on) } : null).find(x => x?.at);
    if (into) { into.o.on.push(into.at!); if (!alike) into.o.run ??= run; } else open.push({ face: p.face, run: alike ? null : run, on: [put([]) ?? p] });
  }
  return open.map(o => o.on);
}

/** Every panel of the job, one plan for each material. Pieces of different walls share a panel where they fit. */
export function panelPlans(job: Job, laid: (s: Surface) => SurfaceLayout | null = s => { try { return layoutSurface(job, s.id); } catch { return null; } }): PanelPlan[] {
  const large = job.materials.filter(isPanel); if (!large.length) return [];
  const by = new Map<Material, Loose[]>(), single = new Map<Material, number>(), ways = new Map<Material, Set<VeinWay>>();
  for (const surface of job.surfaces) {
    if (crossed(job, surface) || !job.layers.some(l => l.surface === surface.id && l.type === 'field' && !l.soldAs)) continue;
    for (const { layer, pieces } of laid(surface)?.layers ?? []) {
      if (layer.type !== 'field' || layer.soldAs) continue;
      const own = pieces.filter(p => isPanel(p.material) && p.whole.length === 4), way = veinsOf(layer); if (!own.length) continue;
      const column = (p: Piece) => square(layer) ? place(layer, p.whole).col : 0, alone = way === 'book' && own.every(p => column(p) === column(own[0])); // nothing beside it to mirror, so its pieces come from anywhere
      for (const m of new Set(own.map(p => p.material))) { single.set(m, (single.get(m) ?? 0) + new Set(own.filter(p => p.material === m).map(p => p.tile)).size); ways.set(m, (ways.get(m) ?? new Set()).add(way)); }
      for (const piece of own) {
        const [o, a, , d] = piece.whole, w = Math.hypot(a[0] - o[0], a[1] - o[1]), h = Math.hypot(d[0] - o[0], d[1] - o[1]), on = (p: Point, q: Point, l: number) => ((p[0] - o[0]) * (q[0] - o[0]) + (p[1] - o[1]) * (q[1] - o[1])) / l, to = (p: Point): Point => w > h ? [h - on(p, d, h), on(p, a, w)] : [on(p, a, w), on(p, d, h)];
        const shape = move(piece.shape, to), at = bounds([piece.shape.outer]), n = column(piece) + (layer.panels?.first ?? 0);
        by.set(piece.material, [...by.get(piece.material) ?? [], { surface, layer, piece, shape, box: bounds([shape.outer]), quarter: false, alike: way === 'any' || alone, run: way === 'flow' ? `${n}/${square(layer) ? place(layer, piece.whole).row : 0}` : '', face: way === 'book' ? n % 2 ? 'B' : 'A' : null, kg: panelWeight(piece.material, piece.area), holes: holesOf(surface, to, shape, layer.edgeJoint), at: [(at.x0 + at.x1) / 2, (at.y0 + at.y1) / 2] }]);
      }
    }
  }
  return [...by].map(([material, found]): PanelPlan => {
    const list = found.toSorted((a, b) => a.surface === b.surface ? Math.round((a.at[1] - b.at[1]) / 50) || a.at[0] - b.at[0] : 0);
    const size: [number, number] = [Math.min(...material.size), Math.max(...material.size)], tries = [(p: Loose) => p.piece.area, (p: Loose) => p.box.y1 - p.box.y0, (p: Loose) => p.box.x1 - p.box.x0].map(o => pack(list, size, o)), best = tries.reduce((a, b) => b.length < a.length ? b : a);
    // Numbered by surface as the job has them, then from the left and from below.
    const first = (on: Omit<PanelPiece, 'label'>[]) => Math.min(...on.map(p => list.findIndex(x => x.piece === p.piece)));
    return { material, size, single: single.get(material)!, kept: list.some(p => !p.alike), ways: [...ways.get(material)!], panels: best.toSorted((a, b) => first(a) - first(b)).map((on, i) => ({ number: i + 1, face: on.find(p => p.face)?.face ?? null, used: on.reduce((t, p) => t + p.piece.area, 0) / (size[0] * size[1]), pieces: on.toSorted((a, b) => a.box.x0 - b.box.x0 || a.box.y0 - b.box.y0).map((p, j) => ({ ...p, label: `${i + 1}-${j + 1}` })) })) };
  });
}
/** The number a piece on a surface has on the panel sheet, such as 2-1. Null for what is no large panel. */
export function panelLabels(job: Job, plans = panelPlans(job)): (surface: string, piece: Piece) => string | null {
  const all = plans.flatMap(p => p.panels.flatMap(w => w.pieces));
  return (surface, piece) => { if (!isPanel(piece.material)) return null; const b = bounds([piece.shape.outer]), x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2; return all.find(p => p.surface.id === surface && p.piece.material.id === piece.material.id && Math.hypot(p.at[0] - x, p.at[1] - y) < 0.5)?.label ?? null; };
}
/** The pieces of a plan in the order they are set: surface by surface, from below and from the left. */
export const settingOrder = (job: Job, plan: PanelPlan): PanelPiece[] => plan.panels.flatMap(p => p.pieces).toSorted((a, b) => job.surfaces.indexOf(a.surface) - job.surfaces.indexOf(b.surface) || Math.round((a.at[1] - b.at[1]) / 50) || a.at[0] - b.at[0]);
/** How many of them to order: with the waste of the job, rounded up. */
export const panelsToOrder = (job: Job, plan: PanelPlan): number => Math.ceil(+(plan.panels.length * (1 + job.rules.wastePercent / 100)).toFixed(6));
export const pounds = (kg: number, u: Units): string => u === 'in' ? `${Math.round(kg / 0.45359237)} lb` : `${Math.round(kg)} kg`;
/** Which faces a book-matched plan takes, for whoever orders. */
export function planFaces(p: PanelPlan): string { const [a, b] = ['A', 'B'].map(f => p.panels.filter(x => x.face === f).length); return a && b ? ` ${a} of face A and ${b} of face B. A spare takes the place of a panel of its own face only.` : ''; }
/** A plan in one sentence. */
export function planLine(job: Job, p: PanelPlan): string {
  const n = p.panels.length, spare = panelsToOrder(job, p) - n, a = p.panels.filter(x => x.face === 'A').length, b = p.panels.filter(x => x.face === 'B').length;
  return `${plural(n, 'whole panel')} of ${formatLength(p.size[0], job.units)} × ${formatLength(p.size[1], job.units)} for ${plural(p.panels.flatMap(x => x.pieces).length, 'piece')}${p.single > n ? `, where a new panel for every piece would take ${p.single}` : ''}.${a && b ? ` ${a} of face A and ${b} of face B.` : ''} ${spare && a && b ? `With the waste of the job ${n + spare}, so ${plural(spare, 'spare')}. A spare takes the place of a panel of its own face only.` : spare ? `With the waste of the job ${n + spare}, so ${plural(spare, 'spare')}.` : 'No spare is counted.'}`;
}

export type SeamWay = 'fewest' | 'middle' | 'niche' | 'corner';
export const SEAM_WAYS: Record<SeamWay, string> = { fewest: 'Fewest panels', middle: 'Seam in the middle', niche: 'Seam at the side of a niche', corner: 'Running on round the corner from the left' };
export type Seams = { patch: Pick<FieldLayer, 'origin' | 'rotationDeg' | 'pattern'> & { panels?: FieldLayer['panels'] }; /** Whole panels, if each piece takes a new one. */ panels: number; /** Narrowest strip (mm). */ least: number; /** Niches a seam runs through, and pipes it runs too close to. */ through: string[]; /** Large openings a seam runs to, such as a firebox. */ met: string[]; /** Large openings beside which a panel keeps only a narrow leg. */ legs: string[]; /** Upright and level seams, from the left and from below (mm on the surface). */ at: [number[], number[]] };

/** Whether an upright seam lies so near the side of an opening that the panel keeps only a slim leg there. */
const slimBeside = (b: Box, seams: number[], j: number): boolean => seams.some(s => b.x0 - (s + j) > 1 && b.x0 - (s + j) < LEAST_STRIP || s - b.x1 > 1 && s - b.x1 < LEAST_STRIP);

/** What the panels of a layer can cover: from edge to edge as they are laid now. */
function roomOf(job: Job, l: FieldLayer): Box | null {
  try { const own = layoutSurface(job, l.surface).layers.find(x => x.layer.id === l.id); return own?.grouted.length ? bounds(own.grouted.map(p => p.outer)) : null; } catch { return null; }
}
/** Where the tile really ends round an opening: over the ends of the tile inside a niche, for one. The opening itself where it lies at the edge. */
function holeOf(grouted: Poly[], o: Opening): Box {
  const own = bounds([o.outline]); return grouted.flatMap(p => p.holes.map(r => bounds([r]))).find(b => b.x0 < own.x1 && b.x1 > own.x0 && b.y0 < own.y1 && b.y1 > own.y0) ?? own;
}
const groutedOf = (job: Job, l: FieldLayer): Poly[] => { try { return layoutSurface(job, l.surface).layers.find(x => x.layer.id === l.id)?.grouted ?? []; } catch { return []; } };
/** The wall at the left of this one, round an inside corner, with panels of the same material: its layer. */
export function fromLeft(job: Job, l: FieldLayer): FieldLayer | null {
  const own = job.surfaces.find(s => s.id === l.surface)!, b = bounds([own.outline]);
  for (const m of meetings(job)) for (const [here, there] of [[m.one, m.other], [m.other, m.one]]) {
    if (m.corner !== 'inside' || here.surface !== own || here.opening || there.opening || !isWall(there.surface) || Math.max(here.a[0], here.b[0]) > b.x0 + 60) continue;
    const c = bounds([there.surface.outline]); if (Math.min(there.a[0], there.b[0]) < c.x1 - 60) continue;
    const next = job.layers.find((x): x is FieldLayer => x.type === 'field' && x.surface === there.surface.id && x.material === l.material && !x.region); if (next) return next;
  }
  return null;
}
/** Where the seams of a surface go. Tries panels upright and on their side, from each end, from the middle, and at the sides of openings, and takes the start without a strip under `strip`, then with the fewest panels, then with no seam through a niche or valve.
 *  Null when it cannot be had, such as a seam at a niche on a wall without one. */
export function planSeams(job: Job, l: FieldLayer, how: SeamWay = 'fewest', opts: { strip?: number; stand?: 'upright' | 'lying' } = {}): Seams | null {
  const m = job.materials.find(x => x.id === l.material)!, room = roomOf(job, l), surface = job.surfaces.find(s => s.id === l.surface)!, strip = opts.strip ?? LEAST_STRIP; if (!room) return null;
  const j = l.joint, grouted = groutedOf(job, l), holes = surface.openings.filter(o => o.type !== 'door' || o.outline.some(p => p[1] > room.y0 + 1)).map(o => ({ o, b: holeOf(grouted, o), great: isGreat(o), pipe: !['niche', 'window', 'door'].includes(o.type) && !isGreat(o) })), sidesAt = (list: typeof holes, a: 'x0' | 'y0', z: 'x1' | 'y1') => list.flatMap(({ b, pipe }) => pipe ? [b[a] - CLEAR - j / 2, b[z] + CLEAR + j / 2] : [b[a], b[z]]);
  const uprightNow = m.size[1] >= m.size[0] ? 0 : 90, left = how === 'corner' ? fromLeft(job, l) : null; if (how === 'corner' && !left) return null;
  const ways = left ? [Math.abs(left.rotationDeg % 180)] : opts.stand ? [opts.stand === 'upright' ? uprightNow : 90 - uprightNow] : [uprightNow, 90 - uprightNow], found: (Seams & { rank: number[] })[] = [];
  for (const turn of ways) {
    const [w, h] = turn ? [m.size[1], m.size[0]] : m.size, W = w + j, H = h + j;
    // Seams (their left or lower edge) for a start; a cut follows only where a panel ends inside the room.
    const cutsOf = (from: number, to: number, start: number, step: number, size: number) => { const out: number[] = []; for (let s = start + size - Math.ceil((start + size - from) / step) * step; s < to - 0.5; s += step) if (s > from + 0.5) out.push(s); return out; };
    const strips = (from: number, to: number, seams: number[]) => [from - j, ...seams].map((s, i) => (seams[i] ?? to) - s - j);
    const starts = (from: number, to: number, size: number, step: number, sides: number[]): { at: number; name: string }[] => [{ at: from, name: 'end' }, { at: to - size, name: 'end' }, { at: (from + to - size) / 2, name: 'panel' }, { at: (from + to + j) / 2, name: 'joint' }, { at: from + strip + j, name: 'strip' }, { at: to - strip, name: 'strip' }, ...sides.map(at => ({ at: at + j / 2, name: 'side' }))].map(x => ({ ...x, at: x.at - Math.floor((x.at - from) / step) * step }));
    const niches = holes.filter(x => x.o.type === 'niche'), sideX = sidesAt(how === 'niche' ? niches : holes, 'x0', 'x1');
    let xs = starts(room.x0, room.x1, w, W, sideX), ys = starts(room.y0, room.y1, h, H, sidesAt(holes, 'y0', 'y1'));
    if (how === 'middle') xs = xs.filter(x => x.name === 'joint'); if (how === 'niche') { if (!niches.length) return null; xs = xs.filter(x => x.name === 'side'); }
    let first: number | undefined;
    if (left) {
      const end = roomOf(job, left); if (!end) return null;
      // The rest of the panel that ends the wall at the left starts this one, less what the saw takes.
      const shown = end.x1 - left.origin[0] + (turn && left.rotationDeg % 360 !== 0 ? (left.rotationDeg % 360 === 90 || left.rotationDeg % 360 === -270 ? w : 0) : 0), n = Math.floor(shown / W + 1e-6), into = shown - n * W, rest = w - into - SAW;
      if (rest > 1) { xs = [{ at: room.x0 - into - SAW, name: 'corner' }]; first = n + (left.panels?.first ?? 0); } else { xs = [{ at: room.x0, name: 'corner' }]; first = n + 1 + (left.panels?.first ?? 0); }
      ys = [{ at: left.origin[1], name: 'end' }]; // level with the wall before it: both count from the same floor
    }
    for (const x of xs) for (const y of ys) {
      const across = cutsOf(room.x0, room.x1, x.at, W, w), up = cutsOf(room.y0, room.y1, y.at, H, h), least = Math.min(...strips(room.x0, room.x1, across), ...strips(room.y0, room.y1, up)), panels = (across.length + 1) * (up.length + 1);
      const inside = (s: number, a: number, b: number, pipe: boolean) => pipe ? s + j > a - CLEAR + 1 && s < b + CLEAR - 1 : s + j > a + 1 && s < b - 1 && !(Math.abs(s + j / 2 - a) < j + 1 || Math.abs(s + j / 2 - b) < j + 1), through = holes.filter(({ b, pipe }) => across.some(s => inside(s, b.x0, b.x1, pipe)) || up.some(s => inside(s, b.y0, b.y1, pipe))), met = through.filter(x => x.great).map(x => x.o.name), hurt = through.filter(x => !x.great).map(x => x.o.name), legs = holes.filter(x => x.great && slimBeside(x.b, across, j)).map(x => x.o.name), great = holes.some(x => x.great);
      const uneven = (from: number, to: number, seams: number[]) => { const s = strips(from, to, seams); return Math.abs(s[0] - s.at(-1)!); };
      // A turned grid starts at the lower right corner of its first panel.
      const origin: Point = [tidy(x.at + (turn ? w : 0)), tidy(y.at)], col = x.at > room.x0 + 0.5 ? 1 : 0;
      found.push({ patch: { origin, rotationDeg: turn, pattern: { type: 'grid' }, ...l.panels || first !== undefined ? { panels: { veins: veinsOf(l), first: first ?? col } } : {} }, panels, least, through: hurt, met, legs, at: [across.map(s => s - room.x0), up.map(s => s - room.y0)],
        rank: [least < strip && panels > 1 ? 1 : 0, panels, hurt.length, legs.length, great && uneven(room.x0, room.x1, across) > 1 ? 1 : 0, turn === uprightNow ? 0 : 1, up.length ? Math.round((room.y1 - up.at(-1)!) / 10) : 0, /* the higher a level seam lies, the less it is seen: our own choice */ Math.round(uneven(room.x0, room.x1, across))] });
    }
  }
  found.sort((a, b) => { const i = a.rank.findIndex((v, k) => v !== b.rank[k]); return i < 0 ? 0 : a.rank[i] - b.rank[i]; });
  if (!found.length) return null; const { rank: _, ...best } = found[0]; return best;
}
/** Seams in words, as they are measured on the wall. */
export function seamWords(s: Pick<Seams, 'at'>, u: Units): string {
  const list = (a: number[]) => a.map(x => formatLength(x, u)).join(', ');
  return [s.at[0].length ? `${plural(s.at[0].length, 'upright seam')}, ${list(s.at[0])} from the left` : 'no upright seam', s.at[1].length ? `${plural(s.at[1].length, 'level seam')}, ${list(s.at[1])} from the bottom` : 'no level seam'].join('; ');
}

/** mm²: on anything smaller, such as the sides of a niche, nobody follows a vein round: half a square metre. Our own choice. */
const SEEN = 0.5e6;
export type PanelWish = { seams?: SeamWay; veins?: VeinWay; strip?: number; stand?: 'upright' | 'lying' };
const LEG_WORDS = (names: string[], u: Units) => `beside ${names.join(', ')} a panel keeps only a leg narrower than ${formatLength(LEAST_STRIP, u)}, which breaks easily in cutting and lifting. Choose other seams.`;
const LEVEL_WAY = 'To have none, let the tile end where one panel ends (“top”: “one_panel” in the tool “panels”), or choose a longer panel.';
/** Lets the tile of these walls end at the height that one panel reaches on every one of them, level all round, so that no wall takes a level seam. The wall above stays as it is, without tile. Walls that end lower already keep their height. */
export function endAtPanel(job: Job, ids: string[], stand: 'upright' | 'lying' = 'upright'): { job: Job; said: string[]; /** How far the wall that loses most comes down (mm). */ down: number; /** Why it cannot be had. */ problem: string | null } {
  const u = job.units, len = (n: number) => formatLength(n, u), none = (problem: string) => ({ job, said: [], down: 0, problem }), walls: { s: Surface; l: FieldLayer; top: number; reach: number; edge: number }[] = [];
  for (const l of job.layers) {
    if (l.type !== 'field' || !ids.includes(l.id) || l.region) continue;
    const s = job.surfaces.find(x => x.id === l.surface)!, room = roomOf(job, l), b = bounds([s.outline]); if (!isWall(s) || !room || (b.x1 - b.x0) * (b.y1 - b.y0) <= SEEN) continue;
    const m = job.materials.find(x => x.id === l.material)!, size = stand === 'upright' ? Math.max(...m.size) : Math.min(...m.size); walls.push({ s, l, top: s.place.z + b.y1, reach: s.place.z + room.y0 + size + (b.y1 - room.y1), edge: b.y1 });
  }
  if (!walls.length) return none('None of these is a wall in large panels.');
  if (job.surfaces.some(s => isCeiling(s) && job.layers.some(l => l.surface === s.id) && walls.some(w => w.s.wet === s.wet))) return none('The ceiling is tiled too, and the walls have to reach it.');
  const level = Math.floor(Math.min(...walls.map(w => w.reach)) * 100) / 100, cut = walls.filter(w => w.top > level + 0.01); if (!cut.length) return { job, said: ['Every wall ends within the height of one panel already.'], down: 0, problem: null };
  const said: string[] = [], down = new Map<string, Surface>();
  for (const { s, edge, top } of cut) {
    const to = edge - (top - level), high = s.outline.filter(p => p[1] > to), flat = high.every(p => Math.abs(p[1] - edge) < 0.5);
    if (!flat) return none(`${s.name} does not end level at the top, so its tile cannot be ended at one height.`);
    const over = s.openings.filter(o => bounds([o.outline]).y1 > to - inches(1)); if (over.length) return none(`${s.name}: ${over.map(o => o.name).join(', ')} would reach over the end of the tile, which would lie ${len(to - bounds([s.outline]).y0)} above the foot of the wall.`);
    down.set(s.id, { ...s, outline: s.outline.map(([x, y]): Point => [x, y > to ? tidy(to) : y]) }); said.push(`${s.name}: the tile ends ${top - level < inches(1 / 16) ? 'less than 1/16 in' : len(top - level)} lower than it did.`);
  }
  return { job: { ...job, surfaces: job.surfaces.map(s => down.get(s.id) ?? s) }, down: Math.max(...cut.map(w => w.top)) - level, problem: null, said: [...said, ...Math.max(...cut.map(w => w.top)) - level < inches(1 / 16) ? [] : ['The strip of wall above is without tile: the edge there shows. Finish it with a trim, and the wall above with paint, or with a molding where the strip is narrow.']] };
}
/** Plans the seams of panel layers, wall by wall from the left, and sets how their veins go. What could not be had is said, and that wall takes the fewest panels. */
export function withPanels(job: Job, ids: string[], wish: PanelWish): { job: Job; said: string[] } {
  const said: string[] = [], at = (j: Job, id: string) => j.layers.find(l => l.id === id) as FieldLayer, left = new Set(ids); let next = job;
  while (left.size) {
    const id = [...left].find(i => { const l = fromLeft(next, at(next, i)); return !l || !left.has(l.id); }) ?? [...left][0]; left.delete(id);
    const l = at(next, id), s = next.surfaces.find(x => x.id === l.surface)!, large = isWall(s) && Math.abs(bounds([s.outline]).x1 - bounds([s.outline]).x0) * (bounds([s.outline]).y1 - bounds([s.outline]).y0) > SEEN, veins = !large ? undefined : wish.veins ?? l.panels?.veins;
    const how = wish.seams && !large ? 'fewest' : wish.seams, ready: FieldLayer = { ...l, pattern: { type: 'grid' }, ...veins ? { panels: { veins, first: firstOf(next, l) } } : {} }; let patch: Partial<FieldLayer> = {};
    if (how) {
      const own = large ? wish : { ...wish, stand: undefined } /* a curb or niche takes its strips as they come */, asked = planSeams(next, ready, how, own), made = asked ?? (how === 'fewest' ? null : planSeams(next, ready, 'fewest', own));
      if (!asked && large) said.push(how === 'niche' ? `${s.name} has no niche, so it takes the fewest panels.` : how === 'corner' ? `${s.name} has no wall with the same panels at its left, so the run starts there.` : `${s.name}: no such start was found.`);
      if (made) { patch = large ? made.patch : { origin: made.patch.origin, rotationDeg: made.patch.rotationDeg };
        const long = Math.max(...next.materials.find(m => m.id === l.material)!.size), high = roomOf(next, ready); if (large && made.at[1].length && high && high.y1 - high.y0 > long) said.push(`${s.name} is ${formatLength(high.y1 - high.y0, next.units)} high to tile and the panel ${formatLength(long, next.units)} long, so it takes a level seam. ${LEVEL_WAY}`);
        if (made.met.length) said.push(`${s.name}: a seam runs to ${made.met.join(', ')}, so each of the panels beside it is cut round one corner.`); if (made.legs.length) said.push(`${s.name}: ${LEG_WORDS(made.legs, next.units)}`);
        if (made.through.length) said.push(`${s.name}: a seam runs through ${made.through.join(', ')}, or within ${formatLength(CLEAR, next.units)} of it.`); if (made.least < (wish.strip ?? LEAST_STRIP) && large && made.panels > 1) said.push(`${s.name}: its narrowest strip is ${formatLength(made.least, next.units)}.`); }
    }
    next = { ...next, layers: next.layers.map(x => x.id === id ? { ...ready, ...patch } : x) };
  }
  return { job: next, said };
}

/** A curb, sill or niche that took one panel and grew or shrank when its corners were decided, so that a sliver came beside the panel: planned again. Whatever still lies well stays. */
export function panelsAgain(job: Job): Job {
  let next = job;
  for (const l of job.layers) {
    if (l.type !== 'field' || l.region || l.pattern.type !== 'grid' || !isPanel(job.materials.find(m => m.id === l.material)!)) continue;
    let own: Piece[]; try { own = layoutSurface(next, l.surface).layers.find(x => x.layer.id === l.id)?.pieces ?? []; } catch { continue; }
    const least = Math.min(...own.map(p => { const b = bounds([p.shape.outer]); return Math.min(b.x1 - b.x0, b.y1 - b.y0); })); if (own.length < 2 || least >= Math.min(LEAST_STRIP, job.rules.minPiece * 3)) continue;
    const now = next.layers.find(x => x.id === l.id) as FieldLayer, s = planSeams(next, now); if (s && s.panels < own.length) next = { ...next, layers: next.layers.map(x => x === now ? { ...now, ...s.patch } : x) };
  }
  return next;
}

/** Whether a surface has rows at all: panels from its foot to its top have no level seam that could miss the one round the corner. */
export const withoutRows = (layout: SurfaceLayout | null): boolean => !!layout?.layers.length && layout.layers.every(({ layer: l, pieces }) => l.type === 'field' && pieces.length > 0 && pieces.every(p => isPanel(p.material)) && new Set(pieces.map(p => Math.round(bounds([p.whole]).y0))).size === 1);

/** What is wrong with the panels of a surface, in words for the user. */
export function panelProblems(job: Job, surface: Surface, layout: SurfaceLayout | null): string[] {
  const len = (n: number) => formatLength(n, job.units);
  return (layout?.layers ?? []).flatMap(({ layer: l, pieces, grouted }) => {
    const m = l.type === 'field' ? job.materials.find(x => x.id === l.material) : undefined; if (l.type !== 'field' || !m || !isPanel(m) || !pieces.length) return [];
    const out: string[] = [], by = Map.groupBy(surface.openings.filter(o => o.type !== 'door').flatMap(o => { const b = holeOf(grouted, o), beside = pieces.filter(p => { const c = bounds([p.shape.outer]); return c.x0 < b.x1 + l.joint + 1 && c.x1 > b.x0 - l.joint - 1 && c.y0 < b.y1 + l.joint + 1 && c.y1 > b.y0 - l.joint - 1; });
      const seam = beside.some(p => { const c = bounds([p.whole]); return c.x1 > b.x0 + 2 * l.joint + 1 && c.x1 < b.x1 - 2 * l.joint - 1 || c.y1 > b.y0 + 2 * l.joint + 1 && c.y1 < b.y1 - 2 * l.joint - 1; }); return seam ? [o] : []; }).filter(o => !isGreat(o)), o => o.type === 'niche' ? 'niche' : 'other');
    for (const list of by.values()) out.push(`${l.name}: a seam between panels runs through ${list.map(o => o.name).join(', ')}. Move the seam to one side of it, or cut it out of one panel: plan the seams again under Large panels.`);
    const ends = [...new Set(pieces.flatMap(p => { const b = bounds([p.whole]); return [b.x1, b.x0 - l.joint]; }).map(x => Math.round(x * 10) / 10))], legs = surface.openings.filter(o => isGreat(o) && slimBeside(bounds([o.outline]), ends.filter(x => pieces.some(p => { const b = bounds([p.shape.outer]), c = bounds([o.outline]); return Math.abs(b.x1 - x) < 1 && b.y0 < c.y1 && b.y1 > c.y0; })), l.joint));
    if (legs.length) out.push(`${l.name}: ${LEG_WORDS(legs.map(o => o.name), job.units)}`);
    if (l.pattern.type !== 'grid') out.push(`${l.name}: panels this large are laid seam over seam. Choose the grid pattern, or plan the seams under Large panels.`);
    if (l.joint < LEAST_JOINT - 0.05) out.push(`${l.name}: the joint is ${len(l.joint)}. Makers’ guides for large panels ask for at least ${len(LEAST_JOINT)}, and Daltile for ${len(USUAL_JOINT)} on shower walls.`);
    if (m.floors === 'no' && surface.type === 'floor') out.push(`${l.name}: ${m.name} is not for floors.`);
    const strip = Math.min(...pieces.map(p => { const b = bounds([p.shape.outer]); return Math.min(b.x1 - b.x0, b.y1 - b.y0); }));
    if (strip < Math.min(LEAST_STRIP, job.rules.minPiece * 3) - 0.05 && pieces.length > 1 && strip >= job.rules.minPiece) out.push(`${l.name}: a strip of a panel is only ${len(strip)} wide. Plan the seams again under Large panels, or say that it may be so.`);
    return out;
  });
}
