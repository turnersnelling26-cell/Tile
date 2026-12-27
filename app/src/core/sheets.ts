// Small tile that comes mounted on sheets of mesh or paper: which tiles of a layout are on one sheet, and what is left of the sheets at the edges.
import { isTile, type FieldLayer, type Material } from './job.ts';
import { area, bounds, intersect, poly, rect, rotate, type Point, type Poly, type Ring } from './geometry.ts';
import type { Piece } from './layout.ts';
import { isMixed } from './mix.ts';
import { evenOffset } from './patterns.ts';
import { faceArea } from './tileShape.ts';

export type Sheet = NonNullable<Material['sheet']>;
export type LaidSheet = {
  /** Its outline on the surface, along the middle of the joints round it, before cutting. */ ring: Ring;
  pieces: Piece[]; /** Every tile of it is there and uncut. */ whole: boolean;
  /** Its lowest tile on the left, as the pattern lies; null when that is cut away. */ first: Piece | null;
};

/** By how much of a tile each row of the pattern moves, or null for patterns that sheets here do not come in. */
const shiftOf = (layer: Pick<FieldLayer, 'pattern'>): number | null => { const p = layer.pattern; return p.type === 'grid' || p.type === 'hexagon' ? 0 : p.type === 'running-bond' ? evenOffset(p.offset) % 1 : null; };
const close = (a: number, b: number) => { const d = Math.abs(a - b) % 1; return Math.min(d, 1 - d) < 0.005; };

/** The patterns that the sheets of a mosaic can come in by its shape, where its page names none: squares stand in rows or are moved by half, and the other shapes fit together one way only. */
const USUAL: Partial<Record<Material['shape'], string[]>> = { rectangle: ['grid', 'running-bond'], hexagon: ['hexagon'], round: ['round'], pebble: ['pebble'], picket: ['picket'], lantern: ['lantern'], 'fish-scale': ['fish-scale'], diamond: ['diamond', 'cubes'], star: ['star-cross'], cross: ['star-cross'] };
/** Of a mosaic whose sheet is not described: why it cannot stay on its sheets as it is laid. */
function otherWay(layer: FieldLayer, m: Material): string | null {
  if (!isTile(m) || m.pack.kind !== 'sheet' && !/\bmosaic\b/i.test(m.name)) return null; const own = m.laidAs ? [m.laidAs.pattern as string] : /\bstraight (?:joint|stack)|\bstacked\b/i.test(m.name) ? ['grid'] : USUAL[m.shape]; if (!own || own.includes(layer.pattern.type)) return null;
  return `${m.name} comes on sheets ${m.laidAs ? `as ${own[0].replaceAll('-', ' ')}` : `in ${m.shape === 'rectangle' ? 'plain rows' : 'the pattern of its shape'}`}, not as ${layer.pattern.type.replaceAll('-', ' ')}, so its tiles would have to be taken off the sheets and set one by one. Lay it without “pattern”, or take a mosaic that is sold in this one.`;
}

/** Why a layer cannot be laid in the sheets its tile comes on, so that it has to be taken off them and set tile by tile. */
export function whyLoose(layer: FieldLayer, m: Material): string | null {
  if (!m.sheet) return otherWay(layer, m);
  if (isMixed(layer)) return `${m.name} comes on sheets, but is laid together with other tile here. Its tiles have to be exchanged on the sheets, or taken off them and set one by one.`;
  const { up, offset } = m.sheet, shift = shiftOf(layer), hex = m.shape === 'hexagon';
  if (shift === null || (!hex && !close(shift, offset))) return `${m.name} comes on sheets in another pattern, so its tiles would have to be taken off the sheets and set one by one.`;
  // Otherwise the next sheet up would not have the same outline.
  if (!hex && !close(up * offset, 0) && !close(offset, 0.5)) return `${up} rows that each move by ${+(offset * 100).toFixed(1)}% do not come back to where they began, so sheets of ${m.name} do not fit into each other. Check how many rows a sheet has.`;
  return null;
}
/** What a layer has to be to lie in the sheets of a tile: the pattern and the joint they are made with. */
export const likeSheet = (m: Material): Partial<FieldLayer> => !m.sheet ? {} : {
  joint: m.sheet.joint, pattern: m.shape === 'hexagon' ? { type: 'hexagon' } : m.sheet.offset % 1 ? { type: 'running-bond', offset: m.sheet.offset } : { type: 'grid' },
};

/** Width and height of one row and of the space it takes, joints included. */
const step = (m: Material, joint: number): [number, number] => { const w = m.size[0] + joint; return [w, m.shape === 'hexagon' ? w * Math.sqrt(3) / 2 : m.size[1] + joint]; };
/** The area one sheet covers, with the joints round it (mm²). */
export const sheetArea = (m: Material): number => { const [w, h] = step(m, m.sheet!.joint); return m.sheet!.across * w * m.sheet!.up * h; };
/** Tiles on one sheet. */
export const perSheet = (m: Material): number => m.sheet!.across * m.sheet!.up;
/** The size of a sheet from the first tile to the last, at its widest. */
export function sheetSize(m: Material): [number, number] {
  const b = bounds([outline(m, m.sheet!.joint, m.shape === 'hexagon' ? 0.5 : m.sheet!.offset % 1, 0, 0)]);
  return [b.x1 - b.x0 - m.sheet!.joint, b.y1 - b.y0 - m.sheet!.joint];
}

/** The outline of a sheet in the pattern's own coordinates, along the middle of the joints round it: straight, stepped, or along the hexagons.
 *  The first side runs up. */
function outline(m: Material, joint: number, shift: number, R: number, C: number): Ring {
  const { across, up } = m.sheet!, [W, H] = step(m, joint), left: Ring = [], right: Ring = [], below: Ring = [], above: Ring = [];
  const start = (r: number) => (((r * shift) % 1) + 1) % 1 * W + C * across * W;
  if (m.shape === 'hexagon') {
    const side = W / Math.sqrt(3);
    for (let r = R * up; r < (R + 1) * up; r++) {
      const x = start(r) - W / 2, y = r * H; // hexagons are placed by their middle
      left.push([x, y - side / 2], [x, y + side / 2]); right.push([x + across * W, y - side / 2], [x + across * W, y + side / 2]);
      for (let c = 0; c < across; c++) {
        const mid = x + (c + 0.5) * W;
        if (r === R * up) { if (c) below.push([mid - W / 2, y - side / 2]); below.push([mid, y - side]); }
        if (r === (R + 1) * up - 1) { if (c) above.push([mid - W / 2, y + side / 2]); above.push([mid, y + side]); }
      }
    }
    return [...right, ...above.reverse(), ...left.reverse(), ...below];
  }
  if (!shift) return ((q: Ring) => [...q.slice(1), q[0]])(rect(C * across * W - joint / 2, R * up * H - joint / 2, across * W, up * H));
  for (let r = R * up; r < (R + 1) * up; r++) {
    const x = start(r) - joint / 2, y = r * H - joint / 2;
    left.push([x, y], [x, y + H]); right.push([x + across * W, y], [x + across * W, y + H]);
  }
  return [...right, ...left.reverse()];
}

/** Puts the tiles of a layer together in their sheets. Null when it is not laid in sheets. */
export function laidSheets(layer: FieldLayer, m: Material, pieces: Piece[]): LaidSheet[] | null {
  if (!m.sheet || whyLoose(layer, m)) return null;
  const { across, up } = m.sheet, shift = m.shape === 'hexagon' ? 0.5 : shiftOf(layer)!, at = (p: Piece) => p.tile.split(':').map(Number);
  return [...Map.groupBy(pieces, p => { const [r, c] = at(p); return `${Math.floor(r / up)}:${Math.floor(c / across)}`; })].map(([key, own]) => {
    const [R, C] = key.split(':').map(Number);
    return {
      pieces: own, whole: own.length === across * up && !own.some(p => p.cut), first: own.find(p => { const [r, c] = at(p); return r === R * up && c === C * across; }) ?? null,
      ring: outline(m, layer.joint, shift, R, C).map(([x, y]): Point => rotate([x + layer.origin[0], y + layer.origin[1]], layer.rotationDeg, layer.origin)),
    };
  });
}

/** The outlines of the sheets as far as there is tile, to draw. */
export const sheetLines = (sheets: LaidSheet[], room: Poly[]): Poly[] => sheets.flatMap(s => s.whole ? [poly(s.ring)] : intersect([poly(s.ring)], room));

/** Sheets that are cut alike: how many, what is left of each (its width and height as the pattern lies), and which sides are cut. */
export type SheetCut = { count: number; size: [number, number]; sides: ('left' | 'right' | 'bottom' | 'top')[]; /** An opening, or other tile, takes a piece out of it. */ notched: boolean };
export function sheetCuts(layer: FieldLayer, sheets: LaidSheet[]): SheetCut[] {
  const back = (r: Ring): Ring => r.map(p => rotate(p, -layer.rotationDeg, layer.origin)), found = new Map<string, SheetCut>();
  for (const s of sheets) if (!s.whole) {
    const full = bounds([back(s.ring)]), now = bounds(s.pieces.map(p => back(p.shape.outer))), half = layer.joint * (s.pieces[0].material.shape === 'hexagon' ? 1 / Math.sqrt(3) : 0.5) + 0.05; // the points of hexagons stand further from the middle of the joint
    const sides = ([['left', now.x0 - full.x0], ['right', full.x1 - now.x1], ['bottom', now.y0 - full.y0], ['top', full.y1 - now.y1]] as const).filter(([, d]) => d > half).map(([k]) => k);
    // What a straight cut would leave: all of the sheet that lies in the box round what is there.
    const m = s.pieces[0].material, [W, H] = step(m, layer.joint), box = area(intersect([poly(back(s.ring))], [poly(rect(now.x0, now.y0, now.x1 - now.x0, now.y1 - now.y0))]));
    const notched = box - s.pieces.reduce((n, p) => n + p.area, 0) * W * H / faceArea(m) > 0.75 * W * H;
    const size: [number, number] = [now.x1 - now.x0, now.y1 - now.y0], key = [Math.round(size[0] * 2), Math.round(size[1] * 2), ...sides, notched].join(), same = found.get(key);
    if (same) same.count++; else found.set(key, { count: 1, size, sides, notched });
  }
  return [...found.values()].sort((a, b) => Number(a.notched) - Number(b.notched) || b.count - a.count || b.size[0] * b.size[1] - a.size[0] * a.size[1]);
}
