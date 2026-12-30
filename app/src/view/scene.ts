// Builds the one 3D scene that both the live view and the still pictures use, from the same pieces as the drawing.
// Nothing here needs a browser, so tests can measure it.
import { plateOver } from '../core/boxes.ts';
import { capsOn } from '../core/caps.ts';
import { Box3, BufferAttribute, BufferGeometry, Color, DataTexture, type DirectionalLight, FrontSide, Frustum, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshPhysicalMaterial, RepeatWrapping, RGBAFormat, Scene, SRGBColorSpace, Vector3 } from 'three';
import { BARE, cutFrom, inlayOf, isShaped, type Job, type Layer, type Material, type Opening, type RoomLook, type Surface } from '../core/job.ts';
import { WET_BAND } from '../core/days.ts';
import { bounds, crossesItself, intersect, offset, poly, rect, subtract, union, type Point, type Poly } from '../core/geometry.ts';
import { layoutSurface, type Piece, type SurfaceLayout } from '../core/layout.ts';
import { SURFACES, surfaceOf, type Build } from '../core/finishes.ts';
import { madeGlass, madePanes, undrawn } from '../core/glassOrder.ts';
import { beside, beside as alongSide, edgeAt, endTrim, meetings, miters, reachOf, regionOf, sidesOf, trimsOf, type Outside } from '../core/sides.ts';
import { crossed, movementArea, tileable, toRoom, type Vec3 } from '../core/surface.ts';
import { toScene, type Look } from './camera.ts';
import { daylight, fixtures, openSky, paneLight, windowGlow, type OpenSky } from './light.ts';
import { BASE, besideFeet, CASING, doorless, doorRing, intoRoom, lookOf, outdoors, shellOf, wallId, type RoomBox, type Shell } from './shell.ts';
import { grow, hiddenOf, turf, yardOf, type Yard } from './yard.ts';
import { moodOf } from './moods.ts';
import { bodyUnder, footOf, type Foot } from './cut.ts';
import { motifOn } from '../core/motifs.ts';
import { facePart, onSlab } from '../core/panels.ts';
import { woodOf, type Wood } from '../core/woods.ts';
import { breathOf, COARSE, fineOf, grain, hash, isGlaze, lightCast, partOf, randoms, timber, toneOf, type Faced, type Skin, type Slab } from './slab.ts';
import { bareMetal, brushedLook, byHand, calm, clearFront, dress, edgeLook, firedClay, glazedLook, groutLook, handRim, handTip, isBrick, metalLook, rimOf, roughOf, sealantLook, sheetMetal, wandering } from './finish.ts';
import { coverOf, floorBeside, inTray, levelBeside, plateOf } from './grate.ts';
import { groundOf, pressedBy, pressedSolids } from './pressed.ts';
import { edgeBelow, shapedSolids } from './shaped.ts';
import { paintedOn, printedLook } from './printed.ts';
import { rises, solids, type Solid } from './solid.ts';
import { fitted, furniture, yardFurniture } from './stage.ts';
import { behindPrivacy, outlook, SKY } from './outlook.ts';
import { partsOf } from './things.ts';
import { backOf, holeId, onSurface, sinksIn } from '../core/things.ts';

/** Grout also lies under the tile here, so flush grout is drawn this much lower (mm), or it would show through the faces. */
const FLUSH = 0.25;
/** Up to this many pieces of a layer get uneven sides and hollow joints. */
const WANDER = 4000;
/** And up to this many pieces of glass are seen into: the joints between more would take too long to cut out. */
const CLEAR = 1500;
const within = ([x, y]: Point, { outer, holes }: Poly) => [outer, ...holes].reduce((yes, r) => { for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) yes = !yes; return yes; }, false);
/** Drawn thickness behind the tile (mm). Pictures only: the job does not record how the wall is built. */
const BEHIND: Record<Surface['type'], number> = { wall: 120, floor: 20, countertop: 30, panel: 12, other: 12 };
const NICHE = 90;

/** Pulls a point back to the bevel of a miter: at the face of the tile it may reach as far as the corner less half the gap, and less behind it. */
export function bevel(all: Outside[], face: number, gap: number, [x, y]: Point, z: number): Point {
  for (const { one: { a, b, length, inward: [u, v], opening }, from, length: run, over, slope, half } of all) {
    const past = (a[0] - x) * u + (a[1] - y) * v, along = ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / length, most = over - gap * half - (face - z) * slope;
    // Round an outer corner of the surface the tile runs on past the end of the side as well. Beside an opening it does not.
    const on = opening ? 0.01 : 2 * face;
    if (past > most && past < over + 1 && along > from - on && along < from + run + on) { x += (past - most) * u; y += (past - most) * v; }
  }
  return [x, y];
}

/** Tile set by hand is never quite level, and shiny tile shows it: each mirrors a little beside the next. One edge may stand this much higher than the other (mm), the 1/32 in often allowed
 *  between two tiles, and a small one leans no more than `STEEPEST`. For looks only: nothing is moved, and no check reads it. */
const BY_HAND = 0.8, STEEPEST = 0.006;
export function tipOf(seed: number, whole: Point[]): Point {
  const b = bounds([whole]), most = Math.min(STEEPEST, BY_HAND / Math.max(b.x1 - b.x0, b.y1 - b.y0, 1)), random = randoms(seed ^ 0x5bd1e995);
  return [(random() * 2 - 1) * most, (random() * 2 - 1) * most];
}

/** Stone cut to a drawing, whose veins can be asked to run one way. */
const isInlay = (l: Layer): boolean => !!inlayOf(l);
/** Each tile's own shade, and its own place on the slab: it is turned with the tile, then moved and turned a little more. */
function tileSolids(layer: Layer, m: Material, pieces: Piece[], slab: Slab, build: Build, flat: boolean, hand = false): Solid[] {
  const drawn = isInlay(layer), base = slab.color ? [1, 1, 1] : new Color(m.color).toArray(), most = slab.color ? 1 / slab.color.lightest : 1;
  const glaze = !drawn && isGlaze(m), brick = isBrick(m);
  return pieces.map(({ tile, whole, shape }) => {
    const seed = hash(`${layer.id}:${tile}`), cast = glaze ? lightCast(m, tile) : null, light = 1 + m.variation / 100 * toneOf(layer.id, tile);
    // Held back as a whole: only its strongest color cut off, a pale glaze would turn pink or green.
    const held = cast && slab.color ? Math.min(1, most / Math.max(...cast)) : 1;
    // Handmade glaze differs in tone too: some pieces warmer, some cooler.
    const warm = brick || build.rim && !build.micro && m.type !== 'glass' ? m.variation / (brick ? 260 : 250) * ((seed >>> 8) % 16 / 7.5 - 1) : 0, color = base.map((v, i) => Math.min(slab.color ? most : 1, v * (cast ? cast[i] * held : light * (1 + warm * (1 - i))))) as [number, number, number], rim = rimOf(color, hand ? handRim(build, seed, m.color) : build, m.color);
    const { turn, u, v } = partOf(m, layer.id, { tile, whole }, drawn), cos = Math.cos(turn), sin = Math.sin(turn), [x0, y0] = whole[0], face = layer.type === 'field' ? facePart(layer, m, whole) : null;
    return { shape, color, ...rim ? { rim } : {}, ...flat ? {} : { tip: hand ? handTip(seed) : tipOf(seed, whole) }, slab: face ? onSlab(face) : { along: [cos, sin], at: ([x, y]) => [u + ((x - x0) * cos + (y - y0) * sin) / 1000, v + ((y - y0) * cos - (x - x0) * sin) / 1000] } };
  });
}

function skinTexture({ px, world, data }: Skin, isColor: boolean): DataTexture {
  const t = new DataTexture(data, px, px, RGBAFormat);
  if (isColor) t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.setScalar(1000 / world);
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
/** Slabs that are painted beside the screen: which are there, and whom to tell when another one is. What is told answers whether the scene is now as if it had been
 *  built with that slab; if not, it has to be built again. */
export type Later = { had: (m: Faced, px: number) => Slab | null; need: (m: Faced, px: number, put: (slab: Slab) => boolean) => void };
/** Colors are held back to what a picture can show with the lightest spot of its slab, which is not known while a stand-in is there. */
function holdBack(g: BufferGeometry, most: number, exact: boolean): boolean {
  const color = g.getAttribute('color') as BufferAttribute | undefined, all = color?.array as Float32Array | undefined; if (!all?.some(v => v > Math.fround(most))) return true;
  if (!exact) return false;
  for (let i = 0; i < all.length; i++) all[i] = Math.min(all[i], most);
  color!.needsUpdate = true; return true;
}
/** How far the grout under the tile stays back from its outer side (mm): enough for the depth of the live view, too little to see. */
const BACK = 0.1;
/** The gaps of a surface in the color of what fills them: each movement joint, and each side with its own sealant. The rest has the color `other`. */
function sealed(job: Job, s: Surface, joint: number, gap: Poly[], other: string): Solid[] {
  const out: Solid[] = [], tint = (color: string) => new Color(color).toArray() as Solid['color'], fill = (id: string | null | undefined, strip: Poly[]) => { const m = id ? job.materials.find(m => m.id === id) : undefined; if (!m || !gap.length) return; const own = intersect(gap, strip); if (own.length) { gap = subtract(gap, strip); out.push(...own.map(shape => ({ shape, color: tint(m.color) }))); } };
  for (const j of s.movementJoints) fill(j.profile ?? j.sealant, movementArea({ ...s, movementJoints: [j] }));
  // Where tile stops against that of the next surface, the gap lies as far in as that is thick.
  for (const side of sidesOf(s)) { const e = edgeAt(side); fill(e.sealant, [beside(side, -2, joint + (e.against ? 40 : 1))]); }
  return [...out, ...gap.map(shape => ({ shape, color: tint(other) }))];
}
/** What the camera sees where the job ends. */
/** How far below the ceiling a light hangs at least (mm). */
const HANGS = 25;
const CONCRETE = '#aaa69d', BACKDROP = '#e4e4e2', /** Nothing is laid yet: what is to be tiled in a new space, in the glaze blue of the pictures of spaces, so that it stands out from the paint. */ BOARD = '#a3bfd0', TRIM = '#f3f1ec';
const plain = (color: string, roughness: number) => new MeshPhysicalMaterial({ color, roughness });

/** Mortar, and the cut through a wall. */
const MORTAR = '#a3a19b', SECTION = '#9b968e';
/** Names of what is only seen where the wall called that is left out. */
export const CUT = 'cut:';

/** Places a mesh made in the surface's own directions into the room. */
export function placement(s: Surface): Matrix4 {
  const o = toScene(toRoom(s, [0, 0])), along = (p: Point, out: number) => toScene(toRoom(s, p, out)).sub(o).normalize();
  return new Matrix4().makeBasis(along([1000, 0], 0), along([0, 1000], 0), along([0, 0], 1000)).setPosition(o);
}

/** How deep the real inside of an opening goes (mm): the surfaces of the job that lie behind it. Null when it has none. */
const insideOf = (job: Job, s: Surface, o: Opening): number | null => {
  const from = toRoom(s, [0, 0]), axes = [toRoom(s, [1, 0]), toRoom(s, [0, 1]), toRoom(s, [0, 0], 1)], b = bounds([o.outline]);
  let deep: number | null = null;
  for (const x of job.surfaces) {
    if (x === s) continue;
    const points = x.outline.map(p => axes.map(a => toRoom(x, p).reduce((t, c, i) => t + (c - from[i]) * (a[i] - from[i]), 0)));
    if (points.every(([u, v, out]) => u > b.x0 - 1 && u < b.x1 + 1 && v > b.y0 - 1 && v < b.y1 + 1 && out < 1)) deep = Math.max(deep ?? 0, ...points.map(p => -p[2]));
  }
  return deep;
};

/** Whether a mantel hangs in the opening that was left for it. */
const covers = (s: Surface, o: Opening, t: Job['things'][number]): boolean => { const b = bounds([o.outline]), [x, y, off] = onSurface(s, toRoom(backOf(t), [t.size[0] / 2, t.size[2] / 2])); return Math.abs(off) < 50 && x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1; };
/** The opening of a fireplace, as the form names it, and how deep it is drawn (mm), our own starting value. */
const FIREBRICK = 3; /** (mm) */
const isFirebox = (o: Opening) => o.type === 'fixture' && /^firebox/.test(o.id), FIREBOX = 450;
/** Stand-ins for what fills an opening. Doors stay open; windows get a bright pane. */
function filling(o: Opening, face: number): { low: number; high: number; color: string; roughness: number } | null {
  switch (o.type) {
    case 'outlet': return { low: Math.max(0, face - 0.5), high: face + 5.5, /* the plate, which lies on the tile */ color: o.cover?.color ?? '#f4f3ef', roughness: 0.3 };
    case 'drain': return { low: 0, high: 0.5, color: '#1a1b1c', roughness: 0.9 }; // what one sees down into, under its cover
    case 'fixture': return { low: 0, high: face + 5, color: '#1b1c1e', roughness: 0.15 };
    case 'pipe': return { low: 0, high: 0.5, color: '#2b2c2d', roughness: 0.9 }; // the dark of the hole, which a fitting covers
    case 'obstacle': return { low: 0, high: face + 5, color: '#a9adab', roughness: 0.6 };
    case 'niche': return { low: -NICHE - 5, high: -NICHE, color: '#d5d3cc', roughness: 0.7 };
    default: return null;
  }
}

/** Glass with the view outside spread over it once. */
const seenThrough = (shapes: Poly[], b: { x0: number; x1: number; y0: number; y1: number }): Solid[] => shapes.map(shape => ({ shape, slab: { along: [1, 0], at: ([x, y]: Point): Point => [(x - b.x0) / (b.x1 - b.x0), (y - b.y0) / (b.y1 - b.y0)] } }));

/** Boards or slabs of the floor of the room: how large, how much they differ (percent), the gap between them, and how far each row moves on. */
/** How much a side room shines by itself, as a share of its paint. */
const SIDE_ROOM = 0.08, /** And the ceiling of a house. */ CEILING_LIGHT = 0.2;
const FLOORS: Record<RoomLook['floor'], { size: Point; color: string; dark: string | null; gap: number; vary: number; roughness: number; under: string }> = {
  oak: { size: [1800, 165], color: '#c9ab84', dark: '#94714a', gap: 1.5, vary: 9, roughness: 0.5, under: '#5d4831' },
  walnut: { size: [1800, 140], color: '#80604a', dark: '#46301f', gap: 1.5, vary: 12, roughness: 0.45, under: '#2b1e14' },
  concrete: { size: [1e5, 1e5], color: '#b3b0aa', dark: null, gap: 0, vary: 0, roughness: 0.6, under: '#8d8a84' },
  stone: { size: [900, 450], color: '#c3beb4', dark: null, gap: 3, vary: 4, roughness: 0.5, under: '#a39e94' },
};
/** The room round the job: its own walls with window, door and baseboards, the floor and the ceiling. Names begin with `room-` and the side. */
function furnish(shell: Shell, look: RoomLook, put: (name: string, g: BufferGeometry, m: MeshPhysicalMaterial, at?: Matrix4) => void, textures: DataTexture[], level: (z: number, turnDeg: number) => Matrix4, pane: () => MeshPhysicalMaterial, slabPixels: number, light: Job['lighting']) {
  const flat = (shapes: Poly[]) => shapes.map(shape => ({ shape })), ring = (r: { x0: number; y0: number; x1: number; y1: number }, by: number) => rect(r.x0 - by, r.y0 - by, r.x1 - r.x0 + 2 * by, r.y1 - r.y0 + 2 * by);
  const trim = () => plain(TRIM, 0.45);
  const by = Math.min(1, light.daylight / 600); // by day only: in the evening the lamps of the job light it
  for (const w of shell.walls) {
    const { surface, shapes, baseboards, window, door: first, more, open, through = [], thick = BEHIND.wall, lit } = w, at = placement(surface), id = wallId(w), room = id, paint = plain(look.paint, 0.85);
    // The light of the rooms one looks into through a doorway is not drawn, so they get a little of their own.
    if (lit) { paint.emissive = new Color(look.paint); paint.emissiveIntensity = SIDE_ROOM * by; }
    put(`${id}/wall`, solids(flat(shapes), -thick, 0), paint, at);
    put(`${id}/base`, solids(flat(baseboards.map(([from, to]) => poly(rect(from, 0, to - from, BASE.high)))), 0, BASE.deep, 3), trim(), at);
    if (window) {
      const b = bounds([window]), mid = (b.x0 + b.x1) / 2, rail = 38, half = (b.y0 + b.y1) / 2;
      put(`${id}/casing`, solids(flat(subtract([poly(ring(b, CASING.wide))], [poly(window)])), 0, CASING.deep, 3), trim(), at);
      // Two sashes that slide, with a stool below: the window most houses have.
      const panes = [rect(b.x0 + rail, b.y0 + rail, b.x1 - b.x0 - 2 * rail, half - b.y0 - 1.5 * rail), rect(b.x0 + rail, half + rail / 2, b.x1 - b.x0 - 2 * rail, b.y1 - half - 1.5 * rail)];
      put(`${id}/sash`, solids(flat(subtract([poly(window)], panes.map(poly))), -70, -35, 2), trim(), at);
      put(`${id}/stool`, solids(flat([poly(rect(b.x0 - CASING.wide - 15, b.y0 - 22, b.x1 - b.x0 + 2 * CASING.wide + 30, 22))]), -35, 45, 3), trim(), at);
      put(`${id}/pane`, solids(seenThrough([poly(rect(b.x0, b.y0, 2 * (mid - b.x0), b.y1 - b.y0))], b), -62, -58), pane(), at);
    }
    for (const [i, door] of [...first ? [first] : [], ...more].entries()) {
      const b = bounds([door]), id = `${room}${i ? w.id ? `/${i + 1}` : `-${i + 1}` : ''}`, out = placement({ ...surface, place: { ...surface.place } }).multiply(new Matrix4().makeTranslation(b.x0 / 1000, 0, 0.002));
      // In a house a doorway can fill the end of a hall: the casing ends at the walls beside it.
      const end = w.id ? bounds([surface.outline]) : { x0: -Infinity, x1: Infinity }, c0 = Math.max(end.x0, b.x0 - CASING.wide), c1 = Math.min(end.x1, b.x1 + CASING.wide);
      put(`${id}/door-casing`, solids(flat(subtract([poly(rect(c0, 0, c1 - c0, b.y1 + CASING.wide))], [poly(rect(b.x0, -1, b.x1 - b.x0, b.y1 + 1))])), 0, CASING.deep, 3), trim(), at);
      if (through.includes(door)) { put(`${id}/jambs`, solids(flat([rect(b.x0, 0, 18, b.y1), rect(b.x1 - 18, 0, 18, b.y1), rect(b.x0 + 18, b.y1 - 18, b.x1 - b.x0 - 36, 18)].map(r => poly(r))), -thick, 1), trim(), at); continue; }
      const way = open.find(o => o.ring === door);
      if (way) {
        // An opening without a door: lined through the wall, and past it a plain lit hall whose floor goes on, so one does not look into the dark.
        const piece = shapes.map(p => bounds([p.outer])).find(p => p.x0 < b.x0 + 1 && p.x1 > b.x1 - 1) ?? b; // it keeps out of a shower beside it
        const hall = { x0: Math.min(b.x0, Math.max(b.x0 - 500, piece.x0 + 150)), x1: Math.max(b.x1, Math.min(b.x1 + 500, piece.x1 - 150)), deep: 1800, high: b.y1 + 300 }, back = -BEHIND.wall, end = back - hall.deep, slab = (key: string, r: ReturnType<typeof rect>, from: number, to: number, color: string, glows: number) => { const m = plain(color, 0.9); m.emissive = new Color(color); m.emissiveIntensity = glows; put(`${id}/past-${key}`, solids(flat([poly(r)]), from, to), m, at); };
        put(`${id}/jambs`, solids(flat([rect(b.x0, 0, 18, b.y1), rect(b.x1 - 18, 0, 18, b.y1), rect(b.x0, b.y1 - 18, b.x1 - b.x0, 18)].map(r => poly(r))), back, 1), trim(), at);
        slab('floor', rect(hall.x0, -12, hall.x1 - hall.x0, 12), end, 0, way.floor ?? FLOORS[look.floor].color, 0.08);
        slab('wall', rect(hall.x0, 0, hall.x1 - hall.x0, hall.high), end - 10, end, look.paint, 0.2);
        for (const [key, x] of [['left', hall.x0 - 10], ['right', hall.x1]] as const) slab(key, rect(x, 0, 10, hall.high), end, back, look.paint, 0.18);
        slab('ceiling', rect(hall.x0, hall.high, hall.x1 - hall.x0, 10), end, back, look.paint, 0.18);
        continue;
      }
      for (const part of partsOf({ kind: 'door', size: [b.x1 - b.x0, 12, b.y1 - b.y0], color: TRIM, finish: 'satin' } as Job['things'][number], [])) put(`${id}/door-${part.name}`, part.geometry, part.metal ? new MeshPhysicalMaterial({ color: '#55585a', roughness: 0.35, metalness: 1 }) : trim(), out);
    }
  }
  const { box, held, recess, ceiling, turnDeg } = shell, all = { x0: Math.min(box.p0, held.p0), x1: Math.max(box.p1, held.p1), y0: Math.min(box.q0, held.q0), y1: Math.max(box.q1, held.q1) };
  // Rooms as large as those of a house stay dark by the light of the windows that are drawn: while the job has no lamps, the ceiling gives some.
  const plaster = plain('#f4f2ee', 0.95); if (shell.house && !light.lamps.length) { plaster.emissive = new Color('#fffaf4'); plaster.emissiveIntensity = CEILING_LIGHT * by; }
  put('room-ceiling/plaster', solids(flat([poly(ring(recess ? all : { x0: box.p0, x1: box.p1, y0: box.q0, y1: box.q1 }, BEHIND.wall))]), 0, 40), plaster, level(ceiling, turnDeg));

  const f = FLOORS[look.floor], every = [...shell.floor, ...shell.plain.map(p => poly(p.ring))], at = level(0, turnDeg);
  if (!every.length) return;
  const b = bounds(every.map(p => p.outer)), skin = f.dark ? grain(f.color, f.dark, Math.min(slabPixels, COARSE)) : null, map = skin && skinTexture(skin, true), base = skin ? [1, 1, 1] : new Color(f.color).toArray();
  if (map) textures.push(map);
  const [length, width] = f.size;
  // The boards run on under all of it, whichever part of the job a piece of floor belongs to.
  const cover = (name: string, area: Poly[]) => { if (!area.length) return; const items: Solid[] = [];
  for (let row = 0, y = b.y0; y < b.y1; y += width, row++) for (let x = b.x0 - (row * 0.37 % 1) * length; x < b.x1; x += length) {
    const random = randoms(hash(`floor:${row}:${Math.round(x)}`)), light = 1 + f.vary / 100 * (random() * 2 - 1), color = base.map(v => v * light) as Solid['color'], u = random() * 8, v = random() * 8;
    for (const shape of intersect([poly(rect(x, y, length - f.gap, width - f.gap))], area)) items.push({ shape, color, ...skin ? { slab: { along: [1, 0] as Point, at: ([px, py]: Point): Point => [u + (px - x) / 1000, v + (py - y) / 1000] } } : {} });
  }
  put(`${name}boards`, solids(items, -18, 0, f.gap ? 0.8 : 0), new MeshPhysicalMaterial({ vertexColors: true, roughness: f.roughness, map }), at);
  if (f.gap) put(`${name}under`, solids(flat(area), -22, -2.5), plain(f.under, 0.9), at); };
  cover('room-floor/', shell.floor);
  for (const p of shell.plain) cover(`${p.id}/bare-`, [poly(p.ring)]);
}

/** The windows of the room and of the job: the middle of each and a point a metre into the room from there (mm), and its size in metres. */
type Pane = { /** The mesh that shows it. */ name: string; at: { from: Vec3; out: Vec3 }; wide: number; high: number };
function panesOf(job: Job, shell: Shell | null): Pane[] {
  if (!shell) return [];
  const of = (name: string, s: Surface, r: Point[]): Pane => { const b = bounds([r]), mid: Point = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]; return { name, at: { from: toRoom(s, mid), out: toRoom(s, mid, 1000) }, wide: (b.x1 - b.x0) / 1000, high: (b.y1 - b.y0) / 1000 }; };
  return [...shell.walls.flatMap(w => w.window ? [of(`${wallId(w)}/pane`, w.surface, w.window)] : []), ...job.surfaces.flatMap(s => s.openings.filter(o => o.type === 'window').map(o => of(`${s.id}/opening-${o.id}`, s, o.outline)))];
}
/** Walls, floor and ceiling of the room round the job (m²). */
const insideOfRoom = ({ box, ceiling }: Shell): number => { const [w, d, h] = [box.p1 - box.p0, box.q1 - box.q0, ceiling].map(v => v / 1000); return 2 * (w * d + w * h + d * h); };

export type Built = { scene: Scene; layouts: Map<string, SurfaceLayout>; /** Surfaces that could not be laid out; the drawing says why. */ failed: string[]; dispose: () => void };

/** How far the colors of a pattern stand over the face of a tile (mm): enough to be told apart from it at the far end of a room, too little to see. */
const PLATE = 0.06;
/** Every mesh is named `surface/layer/part` (`surface/layer/tile/material` for all but the main tile of a field) or `surface/part`. `slabPixels` sets how sharp veins and relief are. */
export function buildScene(job: Job, surroundings = true, slabPixels = COARSE): Built {
  for (const steps = sceneSteps(job, surroundings, slabPixels);;) { const { done, value } = steps.next(); if (done) return value; }
}
/** What each kind of ordered glass is drawn as. */
const GLASS_OF: Record<string, Job['things'][number]['kind']> = { fixed: 'glass', door: 'glass-door', slider: 'glass-slider' };
/** The job as it is seen: a ready door of the catalog goes where glass of another kind was ordered from a shop since, with all its sizes. What somebody drew by hand stays. */
function asOrdered(job: Job): Job {
  if (!job.glass?.length || !job.things.some(t => t.part && Object.values(GLASS_OF).includes(t.kind))) return job;
  const gone = new Set(madeGlass(job).filter(o => o.typed?.use && o.use && GLASS_OF[o.use] && o.there.length && o.there.every(t => t.part && t.kind !== GLASS_OF[o.use!]) && !undrawn({ ...o, there: [] })).flatMap(o => o.there));
  return gone.size ? { ...job, things: job.things.filter(t => !gone.has(t)) } : job;
}
/** The same bit by bit, so that a screen can go on between the steps. With `later` nothing is painted that takes long: stand-ins are put on, and what they stand in for is asked for. */
export function* sceneSteps(job: Job, surroundings: boolean, slabPixels: number, later?: Later): Generator<undefined, Built, undefined> {
  job = asOrdered(job);
  // One picture on the graphics card for each skin, however many tiles wear it.
  const skins = new Map<Uint8Array, DataTexture>(), texture = (s: Skin, isColor: boolean): DataTexture => { let t = skins.get(s.data); if (!t) skins.set(s.data, t = skinTexture(s, isColor)); return t; };
  const scene = new Scene(), layouts = new Map<string, SurfaceLayout>(), failed: string[] = [], textures: DataTexture[] = [];
  const put = (name: string, geometry: BufferGeometry, material: MeshPhysicalMaterial, matrix?: Matrix4) => {
    if (!geometry.index?.count) { geometry.dispose(); material.dispose(); return; }
    const mesh = new Mesh(geometry, material);
    mesh.name = name; mesh.visible = !name.startsWith(CUT);
    if (matrix) { mesh.matrixAutoUpdate = false; mesh.matrix.copy(matrix); }
    scene.add(mesh);
  };
  const yard = surroundings ? yardOf(job) : null, mood = moodOf(job), soft = !yard && mood === 'even', over: OpenSky = mood === 'even' ? 'even' : mood === 'evening' ? 'low' : 'sun', shell = surroundings ? shellOf(job) : null, around = lookOf(job), met = meetings(job), flat = (shapes: Poly[]) => shapes.map(shape => ({ shape }));

  const panes = panesOf(job, shell), only = !!job.lighting.throughWindow && panes.length > 0;
  const glow = windowGlow(job.lighting, only ? { room: insideOfRoom(shell!), panes: panes.reduce((t, p) => t + p.wide * p.high, 0) } : undefined);

  // What one sees of a window is as bright as a camera set for the room shows it. Where daylight comes in there, lamps in the panes give the light itself (`windows` below).
  const seen = windowGlow(job.lighting), grey = seen.r * 0.2126 + seen.g * 0.7152 + seen.b * 0.0722, paneLook = (glass?: Opening['glass']) => { const map = texture(glass === 'privacy' ? behindPrivacy() : outlook(), true); textures.push(map); return new MeshPhysicalMaterial({ color: '#000', roughness: 0.1, emissive: seen.clone().lerp(new Color(grey, grey, grey), 0.75).multiplyScalar(SKY) /* set for lamplight, a camera shows the day blue, and the eye does not */, emissiveMap: map }); };

  const plan = new Matrix4().copy(placement({ ...job.surfaces[0], place: { x: 0, y: 0, z: 0, turnDeg: 0, tiltDeg: 0 } }));
  /** The foot of a wall, hidden until the wall is left out (`openTowards`). */
  const cut = (id: string, foot: Foot | null) => { if (!foot) return; put(`${CUT}${id}/foot`, solids(flat(foot.shapes), foot.from - 22, foot.to), plain(SECTION, 0.9), plan); };

  yield;
  // Painted once and then kept, each in a step of its own.
  if (job.layers.length) for (const kind of ['sand', 'cement'] as const) { fineOf(kind); yield; }
  for (const m of new Set(job.layers.flatMap(l => cutFrom(l)))) { const x = job.materials.find(x => x.id === m), build = x && SURFACES[surfaceOf(x)]; if (build) { breathOf(build.vary); if (build.micro) { fineOf(build.micro); yield; } } }

  for (const s of job.surfaces) {
    yield;
    if ([s, ...s.openings].some(o => crossesItself(o.outline))) { failed.push(s.name); continue; }
    const at = placement(s), base = tileable(s);
    let layout: SurfaceLayout | null = null, face = 0;
    try {
      if (crossed(job, s)) throw new Error('crossed');
      layout = layoutSurface(job, s.id); layouts.set(s.id, layout);
    } catch { failed.push(s.name); }
    yield;
    const bare = s.color === BARE && (yard || shell) && !job.layers.length ? BOARD : s.color;
    if (!shell?.plain.some(p => p.id === s.id)) put(`${s.id}/bare`, solids(flat(base), -BEHIND[s.type], 0), plain(bare === BARE && yard ? CONCRETE : bare, 0.7), at);

    // A curb or bench is solid, which shows at its end where the wall there is left out. Its body goes straight down, although its top slopes.
    const body = crossed(job, s) ? null : bodyUnder(s, met), fall = Math.tan(s.place.tiltDeg * Math.PI / 180);
    if (body) put(`${s.id}/core`, solids(flat(offset(base, 0.3)), -body * Math.cos(s.place.tiltDeg * Math.PI / 180), -1, 0, ([x, y], z) => [x, y + z * fall]), plain(layout?.layers.length ? MORTAR : bare, 0.95), at);

    const grouted: Poly[] = [], bevels = miters(job, s, met);
    const leaning = (gap: number) => bevels.length ? (p: Point, z: number) => bevel(bevels, face, gap, p, z) : undefined;
    // A drain that is tiled over has the tile of the floor in its tray. Only drawn: what is bought and cut is counted elsewhere.
    const trays = layout ? s.openings.filter(o => o.type === 'drain' && coverOf(job, o).kind === 'tile').flatMap(o => { const t = inTray(job, s, o); return t ? [{ o, t }] : []; }) : [];
    const drawn = [...(layout?.layers ?? []).map(l => { const own = trays.filter(({ t }) => t.layer.id === l.layer.id); return own.length ? { ...l, pieces: [...l.pieces, ...own.flatMap(({ t }) => t.pieces)], grouted: [...l.grouted, ...own.flatMap(({ t }) => t.grouted)] } : l; }), ...trays.map(({ t }) => t).filter(t => !layout!.layers.some(l => l.layer.id === t.layer.id))];
    for (const { layer, depth, pieces: every, grouted: filled } of drawn) {
      // Tile that something is painted or printed on has a mesh of its own, with the picture as it was painted for this layer (printed.ts). Without a browser it stays plain.
      const print = layer.type === 'field' && job.prints ? paintedOn(job, layer.id) : null, pieces = print ? every.filter(p => !print.tiles.has(p.tile)) : every;
      face = Math.max(face, layer.bed + depth);
      const find = (id: string) => job.materials.find(x => x.id === id)!, grout = find(layer.grout), all = cutFrom(layer).map(find);
      let sunk = 0; const seen: Poly[] = [];
      for (const m of all) {
        const own = pieces.filter(p => p.material === m), hand = layer.type === 'field' && !m.motif && byHand(m), up = print ? 0 : pressedBy(m) /* a pattern that stands out: the face lies that much lower */, ground = m.motif ? { ...m, color: m.motif.colors[0] } : up ? groundOf(m) : firedClay(m), { build, slab, look, ease, under: deepest, waits } = dress(ground, slabPixels, textures, texture, later?.had, hand);
        const cut = tileSolids(layer, ground, own, slab, build, !!around.flat, hand), deep = layer.type === 'field' && isShaped(m), under = own.length < CLEAR ? deepest : 0, top = layer.bed + m.thickness - up, round = Math.min(ease, m.thickness / 4), id = `${s.id}/${layer.id}/tile${layer.type === 'field' && m.id === layer.material ? '' : `/${m.id}`}`;
        // On a floor of small mosaic a wandering side is less than a pixel, and there are thousands.
        const uneven = build.name === SURFACES.handmade.name || isBrick(ground);
        if ((hand || uneven) && !deep && layer.type === 'field' && (hand || own.length < WANDER)) cut.forEach((c, i) => { c.shape = wandering(c.shape, own[i].whole, own[i].tile, hand || !isBrick(ground) ? undefined : 1.3, hand || isBrick(ground), own.length < WANDER); });
        const tiles = deep ? shapedSolids(m, cut.map((c, i) => ({ ...c, whole: own[i].whole, seed: own[i].tile, turn: own[i].turn })), layer.bed, top, leaning(layer.edgeJoint)) : solids(cut, layer.bed, top - under, under ? 0.3 : round, leaning(layer.edgeJoint));
        put(id, tiles, look, at);
        if (waits && later && own.length) later.need(waits.m, slabPixels, slab => { waits.wear(slab); return !slab.color || holdBack(tiles, 1 / slab.color.lightest, !build.rim); });
        if (under) { sunk = Math.max(sunk, under); seen.push(...own.map(p => p.shape)); }
        if (under) put(`${id}-front`, solids(cut.map(({ shape, tip }) => ({ shape, tip })), top - under + 0.02, top, round, leaning(layer.edgeJoint)), clearFront(), at);
        if (up) { const face = look.clone(); face.vertexColors = true; if (m.motif) face.map = null; put(`${id}/raised`, pressedSolids(m, own.map((p, i) => ({ ...p, color: cut[i].color, slab: cut[i].slab })), top, round, leaning(layer.edgeJoint)), face, at); yield; }
        else if (m.motif && !deep) {
          // The colors of a pattern on the face, as thin as a glaze and clear of the eased edge: each is a flat plate a hair above the ground.
          const plates = own.flatMap((p, i): Solid[] => { const inner = offset([p.shape], -Math.max(0.05, round)), t = 1 + m.variation / 100 * toneOf(layer.id, p.tile), tone = isGlaze(ground) ? lightCast(ground, p.tile) : [t, t, t]; return (motifOn(m, { ...p, shape: inner.length === 1 ? inner[0] : p.shape, cut: true }) ?? []).map(({ color, shape }) => ({ shape, color: new Color(color).toArray().map((v, i) => Math.min(1, v * tone[i])) as Solid['color'], tip: cut[i].tip, ...cut[i].slab ? { slab: cut[i].slab } : {} })); });
          const face = look.clone(); face.map = null; face.vertexColors = true; face.color.set('#ffffff'); face.polygonOffset = true; face.polygonOffsetFactor = -1; face.polygonOffsetUnits = -1;
          put(`${id}/motif`, solids(plates, top - 0.05, top + PLATE, 0, leaning(layer.edgeJoint)), face, at); yield;
        }
        yield;
        const shown = print && every.filter(p => p.material === m && print.tiles.has(p.tile));
        if (shown?.length) {
          const face = printedLook(look, print!, textures), solid = tileSolids(layer, m, shown, slab, build, !!around.flat).map((c, i) => { const t = 1 + m.variation / 100 * toneOf(layer.id, shown[i].tile); return { ...c, rim: undefined, color: (isGlaze(m) ? lightCast(m, shown[i].tile) : [t, t, t]).map(v => Math.min(1, v)) as [number, number, number], slab: { along: [1, 0] as Point, at: ([x, y]: Point): Point => [x / 1000, y / 1000] } }; });
          if (hand) calm(face, build);
          put(`${id}/printed`, deep ? shapedSolids(m, solid.map((c, i) => ({ ...c, whole: shown[i].whole, seed: shown[i].tile, turn: shown[i].turn })), layer.bed, top, leaning(layer.edgeJoint)) : solids(solid, layer.bed, top, round, leaning(layer.edgeJoint)), face, at);
          yield;
        }
      }
      const bed = layer.bed, level = bed + Math.max(0.1, Math.min(...all.map(m => m.thickness - (layer.type === 'field' ? edgeBelow(m) + (print ? 0 : pressedBy(m)) : 0))) - Math.max(layer.groutRecess, FLUSH));
      const joint = 'joint' in layer ? layer.joint : 2, filler = () => groutLook(grout, joint, textures, texture), laid = (shapes: Poly[]): Solid[] => shapes.map(shape => ({ shape, slab: { along: [1, 0], at: ([x, y]: Point): Point => [x / 1000, y / 1000] } }));
      // Grout is drawn under the tile as well, except where one sees into the tile: there it stands only in the joints.
      const net = sunk ? subtract(filled, seen) : filled; if (sunk) put(`${s.id}/${layer.id}/bed`, solids(laid(filled), bed, Math.max(bed + 0.1, level - sunk - 0.5), 0, leaning(layer.edgeJoint)), filler(), at);
      // A hair back from the outer side of the tile: in one plane with it, a tile that ends in the open showed its side in the color of the grout, in places.
      put(`${s.id}/${layer.id}/grout`, solids(laid(offset(net, -BACK)), bed, level, 0, leaning(layer.edgeJoint)), filler(), at);
      yield;
      // Struck with a float, a joint is a little hollow: it rises to the tile on both sides.
      const rise = Math.min(joint * 0.1, Math.max(layer.groutRecess, FLUSH) - 0.05), beside = layer.type === 'field' && joint >= 1 && every.length < WANDER ? every.map(p => p.shape) : [];
      if (beside.length) { const areas = filled.map(p => ({ p, b: bounds([p.outer]) })); put(`${s.id}/${layer.id}/hollow`, rises(beside, level + 0.01, level + 0.01 + rise, joint * 0.42, q => areas.some(({ p, b }) => q[0] > b.x0 && q[0] < b.x1 && q[1] > b.y0 && q[1] < b.y1 && within(q, p)), leaning(layer.edgeJoint)), filler(), at); }
      yield;
      // The gap at the edges and the movement joints take sealant, or a profile. Where none is chosen yet they have the grout's color.
      const region = regionOf(job, layer), own = region ? intersect(base, region) : base;
      // Where tile laps over the next, the gap before its trim lies past the bare edge.
      const reach = layer.type === 'field' && s.edges.some(e => e.laps !== null) ? union([...own, ...reachOf(job, layer, met, 0)]) : own;
      const ends = endTrim(job, layer), strip = layer.type === 'field' ? job.materials.find(m => m.id === layer.trim?.strip) : undefined;
      if (ends.length) put(`${s.id}/${layer.id}/trim`, solids(flat(subtract(ends, grouted)), 0, bed + Math.max(...all.map(m => m.thickness)), 0.3), plain(strip?.color ?? '#b9bcbd', strip ? roughOf(strip.finish) : 0.4), at);
      const above = layout!.layers.slice(layout!.layers.findIndex(l => l.layer === layer) + 1).flatMap(l => l.grouted);
      // Grown by a hair first, so no sliver is left along the edge of the grout.
      const gap = subtract(subtract(reach, offset(filled, 0.005)), [...offset(above, 0.005), ...offset(grouted, 0.005), ...ends]);
      // Tile that ends in the open with a trim chosen for that edge: the trim fills the gap there.
      const ended = layer.type !== 'field' || layer.trim ? [] : sidesOf(s).flatMap(x => { const e = edgeAt(x), strip = e.free && e.laps === null ? job.materials.find(m => e.strips.includes(m.id) && m.type === 'strip' && !WET_BAND.test(m.name)) : undefined, there = strip ? intersect(gap, [alongSide(x, 0, layer.edgeJoint + 0.01)]) : []; return strip && there.length ? [{ x, m: strip, shapes: there }] : []; });
      for (const { x, m, shapes } of ended) put(`${s.id}/${layer.id}/end-${x.opening?.id ?? 'edge'}-${x.side}`, solids(flat(shapes), 0, level, 0.3), plain(m.color, roughOf(m.finish)), at);
      put(`${s.id}/${layer.id}/edge`, solids(sealed(job, s, layer.edgeJoint, ended.length ? subtract(gap, ended.flatMap(e => e.shapes)) : gap, grout.color), bed, level, 0, leaning(0)), sealantLook(null), at);
      if (bed) put(`${s.id}/${layer.id}/mortar`, solids(flat([...filled, ...gap]), 0, bed, 0, leaning(0)), plain(shell && s.type === 'wall' ? around.paint : MORTAR, 0.95), at); // where wall tile ends, its side is caulked and painted: in the shade, bare mortar was a black line
      grouted.push(...filled);
    }
    for (const c of layout ? capsOn(job, s) : []) put(`${s.id}/cap-${c.side.opening?.id ?? 'edge'}-${c.side.side}`, solids(flat(c.shapes), 0, Math.max(face, c.material.thickness) + 0.5, 1.5), plain(c.color, roughOf(c.finish)), at);
    for (const t of layout ? trimsOf(job, s) : []) {
      const m = job.materials.find(x => x.id === t.material);
      put(`${s.id}/trim-${t.side.opening?.id ?? 'edge'}-${t.side.side}`, solids(flat(t.shapes), 0, face, 0.3), plain(m?.color ?? '#b9bcbd', m ? roughOf(m.finish) : 0.4), at);
    }
    for (const o of s.openings) {
      // A sink drawn in its hole takes the place of the stand-in.
      const deep = insideOf(job, s, o), mantel = o.type === 'obstacle' ? job.things.find(t => t.kind === 'mantel' && covers(s, o, t)) : undefined, stand = mantel || job.things.some(t => t.kind === 'sink' && holeId(t) === o.id) ? null : filling(o, face), p = plateOver(o), hole = flat(intersect([poly(o.type === 'outlet' ? [[p.x0, p.y0], [p.x1, p.y0], [p.x1, p.y1], [p.x0, p.y1]] : o.outline)], [poly(s.outline)])), name = `${s.id}/opening-${o.id}`;
      // With a real inside, a niche needs no stand-in, and a firebox or a pane stands at the back of it.
      const f = !stand || deep === null || o.type === 'drain' ? stand : o.type === 'niche' ? null : { ...stand, low: -deep - 10, high: -deep }, pane = deep ? -deep - 5 : -BEHIND[s.type] + 10;
      // The beam of a mantel is a little shorter than its shelf: a board behind it fills the place left free in the tile.
      if (o.type === 'door' && shell && !deep && !doorless(job, s, o)) {
        // The door in its casing, all of it inside the place left free in the tile.
        const d = bounds([doorRing(s, o)]), at = placement(s).multiply(new Matrix4().makeTranslation(d.x0 / 1000, d.y0 / 1000, 0.001));
        for (const part of partsOf({ kind: 'door', size: [d.x1 - d.x0, Math.max(CASING.deep, face + 6), d.y1 - d.y0], color: TRIM, finish: 'satin' } as Job['things'][number], [])) put(part.name === 'leaf' ? name : `${name}/${part.name}`, part.geometry, part.metal ? new MeshPhysicalMaterial({ color: '#55585a', roughness: 0.35, metalness: 1 }) : plain(TRIM, 0.45), at);
        continue;
      }
      if (mantel) put(name, solids(hole, 0, face, 1), plain(mantel.color, 0.6), at);
      if (o.type === 'drain' && !trays.some(t => t.o === o)) {
        const { kind, color } = coverOf(job, o), beside = face ? null : floorBeside(job, s), level = Math.max(face, beside ? levelBeside(job, beside) : 0, 2);
        put(`${name}/cover`, solids(flat(plateOf(o.outline, kind === 'tile' ? 'plate' : kind)), level - 2, level, 0.3), brushedLook(color), at);
      }
      if (f && deep === null && isFirebox(o)) {
        // One looks into it: dark walls on all sides, and a back. The lining laps the raw edge of the wall by a hair. Where the inside is tiled, the dark begins at the back of the tile.
        const to = -FIREBOX, ring = o.outline, wall = subtract(offset([poly(ring)], 40), offset([poly(ring)], -4)), soot = () => plain('#3a332d', 0.95);
        put(`${name}/sides`, solids(flat(wall), to, 2), soot(), at); put(name, solids(flat([poly(ring)]), to - 20, to), plain('#2a2521', 0.95), at);
      } else if (f) put(name, solids(hole, f.low, f.high, 1), o.type === 'outlet' && o.cover?.metal ? brushedLook(f.color) : plain(f.color, f.roughness), at);
      // Sides and top of a firebox can be tiled, but nobody tiles the floor one burns on: that is firebrick, out to the face of the tile.
      if (f && deep !== null && isFirebox(o)) { const b = bounds([o.outline]); put(`${name}/floor`, solids(flat([poly(rect(b.x0, b.y0, b.x1 - b.x0, FIREBRICK))]), -deep, 0), plain('#6d625a', 0.95), at); }
      if (o.type === 'window' && o.glass) {
        // A window of its own at the back of the recess: a frame, which the lining of the recess covers a part of, and two sashes one behind the other that slide.
        const b = bounds([o.outline]), hid = deep ? 24 : 0, inner = rect(b.x0 + hid + 26, b.y0 + hid + 26, b.x1 - b.x0 - 2 * hid - 52, b.y1 - b.y0 - 2 * hid - 52), i = bounds([inner]), half = (i.y0 + i.y1) / 2, rail = 36, vinyl = () => plain('#f6f6f3', 0.35), back = pane - 40;
        const sash = (y0: number, y1: number): Poly => ({ outer: rect(i.x0, y0, i.x1 - i.x0, y1 - y0), holes: [[...rect(i.x0 + rail, y0 + rail, i.x1 - i.x0 - 2 * rail, y1 - y0 - 2 * rail)].reverse()] });
        put(`${name}/frame`, solids(flat(subtract(hole.map(h => h.shape), [poly(inner)])), back, pane + 6, 2), vinyl(), at);
        put(`${name}/sash-low`, solids(flat([sash(i.y0, half + rail / 2)]), back + 20, pane, 2), vinyl(), at); put(`${name}/sash-high`, solids(flat([sash(half - rail / 2, i.y1)]), back, back + 20, 2), vinyl(), at);
        put(`${name}/lock`, solids(flat([poly(rect((i.x0 + i.x1) / 2 - 28, half - 8, 56, 16))]), pane, pane + 9, 3), vinyl(), at);
        put(name, solids(seenThrough([poly(inner)], b), back + 5, back + 9), paneLook(o.glass), at);
      } else if (o.type === 'window') put(name, solids(seenThrough(hole.map(h => h.shape), bounds([o.outline])), pane, pane + 5), paneLook(), at);
    }
    const painted = shell?.beside.get(s.id), foot = surroundings && s.type === 'wall' && !crossed(job, s) ? footOf(job, s, base, painted ?? [], s.openings.filter(o => o.type === 'door').map(o => o.outline), !!shell, BEHIND.wall) : null;
    cut(s.id, foot);
    if (foot && layout?.layers.length) put(`${CUT}${s.id}/tile`, solids(flat(foot.tiled), 0, face), plain(job.materials.find(m => m.id === cutFrom(layout!.layers[0].layer)[0])!.color, 0.5), at);
    if (painted) {
      put(`${s.id}/plain-wall`, solids(flat(painted), -BEHIND.wall, 0), plain(s.color === BARE || job.layers.some(l => l.surface === s.id) ? around.paint : s.color, 0.85), at); // a painted wall of the job has its own color
      const foot = -s.place.z;
      put(`${s.id}/plain-base`, solids(flat(besideFeet(job, s, painted).map(([from, to]) => poly(rect(from, foot, to - from, BASE.high)))), 0, BASE.deep, 3), plain(TRIM, 0.45), at);
    }
  }
  if (surroundings && job.surfaces.length) {
    const corners = job.surfaces.flatMap(s => s.outline.map(p => toRoom(s, p))), b = bounds([corners.map(([x, y]) => [x, y] as Point)]);
    const low = Math.min(0, ...corners.map(p => p[2])) - 25; // under a tiled floor and its drawn thickness
    const level = (z: number, turnDeg: number): Matrix4 => placement({ ...job.surfaces[0], place: { x: 0, y: 0, z, turnDeg, tiltDeg: 0 } }), wide = shell ? 60 : 12000;
    // Under all of it, so nothing is seen through a gap; out of doors, the ground.
    if (yard) {
      yield; const map = texture(turf(COARSE), true); textures.push(map);
      yield; grow(yard, put, level, placement, map, over === 'low' ? job.lighting.daylightFromDeg : null); yield;
      // What a floor lies on, down to the ground. It keeps behind the faces of steps, which stand in front of it.
      for (const s of job.surfaces) if (s.type === 'floor' && Math.cos(s.place.tiltDeg * Math.PI / 180) > 0.7) put(`${s.id}/slab`, solids(flat(offset([poly(s.outline)], -14)), yard.ground - 60 - Math.max(...s.outline.map(p => toRoom(s, p)[2])), -BEHIND.floor), plain(CONCRETE, 0.95), placement(s));
    } else if (shell?.house) put('floor', solids(flat(shell.house.rooms.flatMap(r => offset([poly(r.ring)], BEHIND.wall))), -10, 0), plain('#9b948a', 0.9), level(low, shell.turnDeg)); // under the rooms and their walls only
    else put('floor', solids(flat([poly(rect(b.x0 - wide, b.y0 - wide, b.x1 - b.x0 + 2 * wide, b.y1 - b.y0 + 2 * wide))]), -10, 0), plain(outdoors(job) ? '#a7a294' : '#9b948a', 0.9), level(low, 0));
    // A lamp at the ceiling is seen as a flat light set in it.
    if (shell) for (const l of job.lighting.lamps) if (l.beam && shell.ceiling - l.at.z < 90) {
      // A round light set in the ceiling: a white ring, and the lens a little up in it.
      const at = placement({ ...job.surfaces[0], place: { ...l.at, z: shell.ceiling, turnDeg: 0, tiltDeg: 0 } }), r = l.size[0] / 2, disc = (by: number): Point[] => Array.from({ length: 40 }, (_, i) => [Math.cos(i * Math.PI / 20) * by, Math.sin(i * Math.PI / 20) * by]);
      put('room-ceiling/ring', solids(flat([{ outer: disc(r + 18), holes: [disc(r)] }]), -4, 0.5, 1.5), plain('#f6f5f2', 0.5), at);
      put('room-ceiling/lens', solids(flat([poly(disc(r))]), -1.5, 0.5), new MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.6, emissive: '#fff1dc', emissiveIntensity: 4 }), at);
    } else if (!l.beam && !soft && shell.ceiling - l.at.z < 90) put('room-ceiling/lamp', solids(flat([poly(rect(-l.size[0] / 2, -l.size[1] / 2, l.size[0], l.size[1]))]), 4, Math.max(HANGS, shell.ceiling - l.at.z) + 1), new MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.6, emissive: '#fff6e8', emissiveIntensity: 0.9 }), placement({ ...job.surfaces[0], place: { ...l.at, z: Math.min(l.at.z, shell.ceiling - HANGS), turnDeg: l.turnDeg, tiltDeg: 0 } }));
    for (const w of shell?.walls ?? []) cut(wallId(w), footOf(job, w.surface, [], [], [...w.door ? [w.door] : [], ...w.more], true, BEHIND.wall));
    if (shell) { const f = FLOORS[around.floor]; yield; if (f.dark) { grain(f.color, f.dark, Math.min(slabPixels, COARSE)); yield; } furnish(shell, around, put, textures, level, paneLook, slabPixels, job.lighting); yield; }
  }

  /** Wood at its true size, with its grain across the thing on every side of it, or up it. */
  const wooden = (g: BufferGeometry, wood: Wood, roughness: number, upright = false) => {
    // Boards that were cut one by one know already where they come from.
    if (!g.getAttribute('uv')) { const { array: p } = g.getAttribute('position'), { array: n } = g.getAttribute('normal'), uv = new Float32Array(p.length / 3 * 2);
    for (let i = 0; i < p.length / 3; i++) { const [x, y, z] = [p[3 * i], p[3 * i + 1], p[3 * i + 2]], end = Math.abs(n[3 * i]) > 0.8; uv[2 * i] = upright ? y : end ? z : x; uv[2 * i + 1] = upright ? end ? z : x : Math.abs(n[3 * i + 1]) > 0.8 ? z + 0.7 : y; }
    g.setAttribute('uv', new BufferAttribute(uv, 2)); }
    const map = texture(timber(wood, slabPixels), true); textures.push(map);
    return new MeshPhysicalMaterial({ map, roughness, vertexColors: !!g.getAttribute('color') });
  };
  const stood = [...madePanes(job), ...shell?.house ? [] : !shell ? yard && around.furnished ? yardFurniture(job, yard) : [] : around.furnished ? furniture(job, shell) : fitted(job, shell)];
  for (const t of [...job.things, ...stood]) {
    yield;
    const at = placement(backOf(t)), made = woodOf(t);
    for (const { name, geometry, metal, chrome, dark, mirror, clear, wood, tint, rough, glazed, upright, edge } of partsOf(t, t.kind === 'base-cabinets' || t.kind === 'box' ? sinksIn(t, job.things) : [], !!made)) put(`thing:${t.id}/${name}`, geometry, metal ? metalLook(t.metal ?? '#8d9092', 0.3)
      : chrome ? metalLook(t.color, t.finish === 'gloss' ? 0.08 : roughOf(t.finish)) : glazed && (tint || t.finish === 'gloss') ? glazedLook(tint ?? t.color) : edge ? edgeLook(t.color) : mirror ? new MeshPhysicalMaterial({ name: 'mirror', color: '#eef1f1', roughness: 0.01, metalness: 1 }) : dark ? plain('#0d0e10', 0.08)
      : clear ? new MeshPhysicalMaterial({ name: 'pane', color: '#ffffff', roughness: 0.01, metalness: 1, opacity: 0.045, transparent: true }) : (wood || !tint && (t.kind === 'box' || t.kind === 'hood' || t.kind === 'door')) && made ? wooden(geometry, made, Math.max(0.3, roughOf(t.finish)), upright ?? (t.kind !== 'box' && !wood)) : !tint && (t.kind === 'hood' || t.kind === 'range') && bareMetal(t.color, t.finish) ? sheetMetal(t.color) : plain(tint ?? t.color, rough ?? roughOf(t.finish)), at);
  }

  const open = yard ? openSky(job.lighting, over) : null, sky = open?.around ?? daylight(job.lighting, soft);
  textures.push(sky);
  // What is past the walls is an even studio grey, not the daylight picture: seen directly, that is a dark void with a bright spot.
  scene.environment = sky;
  scene.background = open?.seen ?? new Color(BACKDROP);
  if (open) { textures.push(open.seen); if (open.sun) { scene.add(open.sun, open.sun.target); shadeFrom(open.sun, scene, yard!.held, yard!.turnDeg); } }
  for (const light of fixtures(job.lighting)) {
    if (shell) light.position.y = Math.min(light.position.y, (shell.ceiling - ('isSpotLight' in light ? 6 : HANGS)) / 1000); // above the ceiling it would light nothing
    scene.add(light);
  }
  scene.userData.soft = soft; scene.userData.yard = yard; scene.userData.shell = shell; scene.userData.stood = stood;
  // Read by the live view, which has to be told that a window lights the room, and by pictures, which can work it out.
  scene.userData.windows = only ? panes.map(({ name, at, wide, high }) => { const l = paneLight(glow, wide, high), o = toScene(at.from), out = toScene(at.out).sub(o); l.position.copy(o).addScaledVector(out, 0.06); l.lookAt(new Vector3().copy(l.position).add(out)); l.userData.pane = name; return l; }) : [];
  scene.updateMatrixWorld(true);
  return {
    scene, layouts, failed,
    dispose: () => {
      scene.traverse(o => { if (o instanceof Mesh) { o.geometry.dispose(); o.material.dispose(); } });
      for (const t of textures) t.dispose();
    },
  };
}

/** Sets the shadows of the sun for the live view: sharp round the job, and none past the garden. Leaves of grass cast none, being thinner than the shadow map can tell. */
function shadeFrom(sun: DirectionalLight, scene: Scene, held: RoomBox, turnDeg: number): void {
  const [x, y] = intoRoom(turnDeg).from([(held.p0 + held.p1) / 2, (held.q0 + held.q1) / 2]), mid = toScene([x, y, 0]), far = Math.min(14, Math.hypot(held.p1 - held.p0, held.q1 - held.q0) / 2000 + 5);
  sun.position.multiplyScalar(30).add(mid); sun.target.position.copy(mid);
  sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -far, right: far, top: far, bottom: -far, near: 1, far: 70 }); sun.shadow.mapSize.set(4096, 4096); sun.shadow.normalBias = 0.012; sun.shadow.bias = -0.0002;
  for (const o of scene.children) if (o instanceof Mesh) { o.receiveShadow = true; o.castShadow = !/blades|^room/.test(o.name) && !(o.material as MeshPhysicalMaterial).transparent; }
}

/** Stands with its back against a wall, or in an opening of it: within 150 mm of its face, and somewhere along it. */
function against(s: Surface, t: Job['things'][number]): boolean {
  const o = toRoom(s, [0, 0]), axes = [toRoom(s, [1, 0]), toRoom(s, [0, 1]), toRoom(s, [0, 0], 1)], back = backOf(t), b = bounds([s.outline]);
  const [p, q] = [[0, 0], [t.size[0], 0]].map(c => axes.map(a => toRoom(back, c as Point).reduce((sum, v, i) => sum + (v - o[i]) * (a[i] - o[i]), 0)));
  return [p, q].every(c => Math.abs(c[2]) < 150) && Math.min(p[0], q[0]) < b.x1 && Math.max(p[0], q[0]) > b.x0;
}

/** Whether any of a mesh is in the picture. By its triangles and not only by its box: the wall behind a camera that looks down a little has a box that seems to reach into the view,
 *  and left standing it would shut all daylight out of a room without a window. */
export function inPicture(mesh: Mesh, seen: Frustum): boolean {
  mesh.updateMatrixWorld();
  if (!seen.intersectsBox(new Box3().setFromObject(mesh))) return false;
  const at = mesh.geometry.getAttribute('position'), index = mesh.geometry.index!, corner = (i: number) => new Vector3().fromBufferAttribute(at as BufferAttribute, index.getX(i)).applyMatrix4(mesh.matrixWorld);
  for (let i = 0; i < index.count; i += 3) {
    let part = [corner(i), corner(i + 1), corner(i + 2)];
    // What is left of the triangle inside each side of the view.
    for (const plane of seen.planes) {
      const far = part.map(p => plane.distanceToPoint(p));
      part = part.flatMap((p, k) => { const n = (k + 1) % part.length, cut = far[k] >= 0 !== far[n] >= 0 ? [p.clone().lerp(part[n], far[k] / (far[k] - far[n]))] : []; return far[k] >= 0 ? [p, ...cut] : cut; });
      if (!part.length) break;
    }
    if (part.length) return true;
  }
  return false;
}
/** What of a wall that is left out faces the room, or of the ceiling: seen from behind it is not there, but a mirror and the light in the room still meet it. Null for what has no such side. For pictures: the path tracer passes the back of a face that has only a front. */
export function innerFace(mesh: Mesh<BufferGeometry, MeshPhysicalMaterial>): Mesh<BufferGeometry, MeshPhysicalMaterial> | null {
  const g = mesh.geometry, n = g.getAttribute('normal'), index = g.index!, way = mesh.name.startsWith('room-ceiling') ? -1 : 1, own: number[] = [];
  for (let i = 0; i < index.count; i += 3) { const t = [0, 1, 2].map(k => index.getX(i + k)); if (t.every(k => n.getZ(k) * way > 0.9)) own.push(...t); }
  if (!own.length) return null;
  const face = new Mesh(g.clone().setIndex(own), mesh.material.clone()); face.name = `inner:${mesh.name}`; face.material.side = FrontSide; face.matrixAutoUpdate = false; face.matrix.copy(mesh.matrix); face.updateMatrixWorld(true); return face;
}
/** Whether the room still closes round the camera: nothing is left out but walls that stand inside it. Then no light gets in but through its windows. */
export function closedIn(scene: Scene): boolean {
  const shell = scene.userData.shell as Shell | null;
  return scene.children.every(o => { const id = o.name.split('/')[0]; return o.visible || id.startsWith(CUT) || !!shell && !shell.recess && !id.startsWith('room-') && shell.beside.has(id) && !shell.outer.has(id); });
}
/** Leaves out the walls that are seen from behind, with what stands against them, so a room with walls all round can be looked into from outside. */
export function openTowards(scene: Scene, job: Job, { x, y, z }: Look['from']): void {
  const hidden = job.surfaces.filter(s => {
    const o = toRoom(s, s.outline[0]), n = toRoom(s, s.outline[0], 1);
    return s.type === 'wall' && [x, y, z].reduce((t, v, i) => t + (v - o[i]) * (n[i] - o[i]), 0) < -BEHIND.wall;
  });
  const eye = [x, y, z], shell = scene.userData.shell as Shell | null, past = (s: Surface) => { const o = toRoom(s, [0, 0]), n = toRoom(s, [0, 0], 1); return eye.reduce((t, v, i) => t + (v - o[i]) * (n[i] - o[i]), 0) < 0; };
  const behind = new Set([...shell ? [...shell.walls.filter(w => past(w.surface)).map(wallId), ...z > shell.ceiling ? ['room-ceiling'] : []] : [], ...hidden.map(s => s.id), ...[...job.things, ...scene.userData.stood as Job['things']].filter(t => [...hidden, ...shell?.walls.filter(w => past(w.surface)).map(w => w.surface) ?? []].some(s => against(s, t))).map(t => `thing:${t.id}`)]);
  // Out of doors: a fence one stands behind, and the house when one stands past its front.
  const yard = scene.userData.yard as Yard | null; if (yard) for (const id of hiddenOf(yard, [x, y])) behind.add(id);
  // From over a house, the halls drawn past its openings would lie about it like boxes.
  const above = !!shell?.house && z > shell.ceiling;
  for (const o of scene.children) if (o instanceof Mesh) { const id = o.name.split('/')[0]; o.visible = id.startsWith(CUT) ? behind.has(id.slice(CUT.length)) : !behind.has(id) && !(above && o.name.includes('/past-')); }
}
