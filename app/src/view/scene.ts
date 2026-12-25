// Builds the one 3D scene that both the live view and the still pictures use, from the same pieces as the drawing.
// Nothing here needs a browser, so tests can measure it.
import { BufferGeometry, Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshPhysicalMaterial, RepeatWrapping, RGBAFormat, Scene, SRGBColorSpace } from 'three';
import { BARE, cutFrom, isShaped, type Job, type Layer, type Material, type Opening, type RoomLook, type Surface } from '../core/job.ts';
import { bounds, crossesItself, intersect, offset, poly, rect, subtract, union, type Point, type Poly } from '../core/geometry.ts';
import { layoutSurface, type Piece, type SurfaceLayout } from '../core/layout.ts';
import { endTrim, meetings, miters, reachOf, regionOf, trimsOf, type Outside } from '../core/sides.ts';
import { crossed, tileable, toRoom } from '../core/surface.ts';
import { toScene, type Look } from './camera.ts';
import { daylight, fixtures, windowGlow } from './light.ts';
import { BASE, besideFeet, CASING, lookOf, outdoors, shellOf, type Shell } from './shell.ts';
import { COARSE, grain, hash, hasDirection, randoms, slabOf, type Skin, type Slab } from './slab.ts';
import { edgeBelow, shapedSolids } from './shaped.ts';
import { solids, type Solid } from './solid.ts';
import { partsOf } from './things.ts';
import { backOf, holeId, sinksIn } from '../core/things.ts';

/** How shiny each finish is: 0 is a mirror, 1 is chalk. For pictures, not a measured value. */
const ROUGHNESS: Record<Material['finish'], number> = { gloss: 0.06, satin: 0.35, matte: 0.75, textured: 0.95 };
/** Tile edges are drawn this much rounded (mm), so they catch the light. */
const EASE = 0.8;
/** Grout also lies under the tile here, so flush grout is drawn this much lower (mm), or it would show through the faces. */
const FLUSH = 0.25;
const SHADES = 16;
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

/** Each tile's own shade, and its own place on the slab: it is turned with the tile, then moved and turned a little more. */
function tileSolids(layer: Layer, m: Material, pieces: Piece[], slab: Slab): Solid[] {
  const straight = hasDirection(m), base = slab.color ? [1, 1, 1] : new Color(m.color).toArray(), most = slab.color ? 1 / slab.color.lightest : 1;
  return pieces.map(({ tile, whole, shape }) => {
    const seed = hash(`${layer.id}:${tile}`), light = 1 + m.variation / 100 * (seed % SHADES / (SHADES - 1) * 2 - 1);
    const color = base.map(v => Math.min(slab.color ? most : 1, v * light)) as Solid['color'];
    if (!slab.color && !slab.relief) return { shape, color };
    // The long side is the tile's own direction, so an upright herringbone tile is the flat one stood on end.
    const sides = whole.map((p, i) => { const q = whole[(i + 1) % whole.length]; return [q[0] - p[0], q[1] - p[1]] as Point; });
    const long = sides.reduce((a, s) => Math.hypot(...s) > Math.hypot(...a) + 0.01 ? s : a), random = randoms(seed);
    const turn = Math.atan2(long[1], long[0]) + (random() - 0.5) * (straight ? 0 : 1.2) + (random() < 0.5 ? Math.PI : 0), cos = Math.cos(turn), sin = Math.sin(turn);
    const [x0, y0] = whole[0], u = random() * 8, v = random() * 8;
    return { shape, color, slab: { along: [cos, sin], at: ([x, y]) => [u + ((x - x0) * cos + (y - y0) * sin) / 1000, v + ((y - y0) * cos - (x - x0) * sin) / 1000] } };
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
/** What the camera sees where the job ends. */
/** How far below the ceiling a light hangs at least (mm). */
const HANGS = 25;
const BACKDROP = '#e4e4e2', TRIM = '#f3f1ec';
const plain = (color: string, roughness: number) => new MeshPhysicalMaterial({ color, roughness });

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

/** Stand-ins for what fills an opening. Doors stay open; windows get a bright pane. */
function filling(o: Opening, face: number): { low: number; high: number; color: string; roughness: number } | null {
  switch (o.type) {
    case 'outlet': return { low: 0, high: face + 3, color: '#f4f3ef', roughness: 0.3 };
    case 'drain': return { low: 0, high: Math.max(face, 1), color: '#8f9396', roughness: 0.25 };
    case 'fixture': return { low: 0, high: face + 5, color: '#1b1c1e', roughness: 0.15 };
    case 'pipe': return { low: 0, high: 0.5, color: '#2b2c2d', roughness: 0.9 }; // the dark of the hole, which a fitting covers
    case 'obstacle': return { low: 0, high: face + 5, color: '#a9adab', roughness: 0.6 };
    case 'niche': return { low: -NICHE - 5, high: -NICHE, color: '#d5d3cc', roughness: 0.7 };
    default: return null;
  }
}

/** Boards or slabs of the floor of the room: how large, how much they differ (percent), the gap between them, and how far each row moves on. */
const FLOORS: Record<RoomLook['floor'], { size: Point; color: string; dark: string | null; gap: number; vary: number; roughness: number; under: string }> = {
  oak: { size: [1800, 165], color: '#c9ab84', dark: '#94714a', gap: 1.5, vary: 9, roughness: 0.5, under: '#5d4831' },
  walnut: { size: [1800, 140], color: '#80604a', dark: '#46301f', gap: 1.5, vary: 12, roughness: 0.45, under: '#2b1e14' },
  concrete: { size: [1e5, 1e5], color: '#b3b0aa', dark: null, gap: 0, vary: 0, roughness: 0.6, under: '#8d8a84' },
  stone: { size: [900, 450], color: '#c3beb4', dark: null, gap: 3, vary: 4, roughness: 0.5, under: '#a39e94' },
};
/** The room round the job: its own walls with window, door and baseboards, the floor and the ceiling. Names begin with `room-` and the side. */
function furnish(shell: Shell, look: RoomLook, put: (name: string, g: BufferGeometry, m: MeshPhysicalMaterial, at?: Matrix4) => void, textures: DataTexture[], level: (z: number, turnDeg: number) => Matrix4, glow: Color, slabPixels: number) {
  const flat = (shapes: Poly[]) => shapes.map(shape => ({ shape })), ring = (r: { x0: number; y0: number; x1: number; y1: number }, by: number) => rect(r.x0 - by, r.y0 - by, r.x1 - r.x0 + 2 * by, r.y1 - r.y0 + 2 * by);
  const trim = () => plain(TRIM, 0.45);
  for (const { name, surface, shapes, baseboards, window, door } of shell.walls) {
    const at = placement(surface), id = `room-${name}`;
    put(`${id}/wall`, solids(flat(shapes), -BEHIND.wall, 0), plain(look.paint, 0.85), at);
    put(`${id}/base`, solids(flat(baseboards.map(([from, to]) => poly(rect(from, 0, to - from, BASE.high)))), 0, BASE.deep, 3), trim(), at);
    if (window) {
      const b = bounds([window]), mid = (b.x0 + b.x1) / 2, rail = 38, half = (b.y0 + b.y1) / 2;
      put(`${id}/casing`, solids(flat(subtract([poly(ring(b, CASING.wide))], [poly(window)])), 0, CASING.deep, 3), trim(), at);
      // Two sashes that slide, with a stool below: the window most houses have.
      const panes = [rect(b.x0 + rail, b.y0 + rail, b.x1 - b.x0 - 2 * rail, half - b.y0 - 1.5 * rail), rect(b.x0 + rail, half + rail / 2, b.x1 - b.x0 - 2 * rail, b.y1 - half - 1.5 * rail)];
      put(`${id}/sash`, solids(flat(subtract([poly(window)], panes.map(poly))), -70, -35, 2), trim(), at);
      put(`${id}/stool`, solids(flat([poly(rect(b.x0 - CASING.wide - 15, b.y0 - 22, b.x1 - b.x0 + 2 * CASING.wide + 30, 22))]), -35, 45, 3), trim(), at);
      put(`${id}/pane`, solids(flat([poly(rect(b.x0, b.y0, 2 * (mid - b.x0), b.y1 - b.y0))]), -62, -58), new MeshPhysicalMaterial({ color: '#000', roughness: 0.1, emissive: glow }), at);
    }
    if (door) {
      const b = bounds([door]), out = placement({ ...surface, place: { ...surface.place } }).multiply(new Matrix4().makeTranslation(b.x0 / 1000, 0, 0.002));
      put(`${id}/door-casing`, solids(flat(subtract([poly(rect(b.x0 - CASING.wide, 0, b.x1 - b.x0 + 2 * CASING.wide, b.y1 + CASING.wide))], [poly(rect(b.x0, -1, b.x1 - b.x0, b.y1 + 1))])), 0, CASING.deep, 3), trim(), at);
      for (const part of partsOf({ kind: 'door', size: [b.x1 - b.x0, 12, b.y1 - b.y0], color: TRIM, finish: 'satin' } as Job['things'][number], [])) put(`${id}/door-${part.name}`, part.geometry, part.metal ? new MeshPhysicalMaterial({ color: '#55585a', roughness: 0.35, metalness: 1 }) : trim(), out);
    }
  }
  const { box, held, recess, ceiling, turnDeg } = shell, all = { x0: Math.min(box.p0, held.p0), x1: Math.max(box.p1, held.p1), y0: Math.min(box.q0, held.q0), y1: Math.max(box.q1, held.q1) };
  put('room-ceiling/plaster', solids(flat([poly(ring(recess ? all : { x0: box.p0, x1: box.p1, y0: box.q0, y1: box.q1 }, BEHIND.wall))]), 0, 40), plain('#f4f2ee', 0.95), level(ceiling, turnDeg));

  const f = FLOORS[look.floor], b = bounds(shell.floor.map(p => p.outer)), at = level(0, turnDeg), items: Solid[] = [];
  if (!shell.floor.length) return;
  const skin = f.dark ? grain(f.color, f.dark, Math.min(slabPixels, COARSE)) : null, material = new MeshPhysicalMaterial({ vertexColors: true, roughness: f.roughness }), base = skin ? [1, 1, 1] : new Color(f.color).toArray();
  if (skin) textures.push(material.map = skinTexture(skin, true));
  const [length, width] = f.size;
  for (let row = 0, y = b.y0; y < b.y1; y += width, row++) for (let x = b.x0 - (row * 0.37 % 1) * length; x < b.x1; x += length) {
    const random = randoms(hash(`floor:${row}:${Math.round(x)}`)), light = 1 + f.vary / 100 * (random() * 2 - 1), color = base.map(v => v * light) as Solid['color'], u = random() * 8, v = random() * 8;
    for (const shape of intersect([poly(rect(x, y, length - f.gap, width - f.gap))], shell.floor)) items.push({ shape, color, ...skin ? { slab: { along: [1, 0] as Point, at: ([px, py]: Point): Point => [u + (px - x) / 1000, v + (py - y) / 1000] } } : {} });
  }
  put('room-floor/boards', solids(items, -18, 0, f.gap ? 0.8 : 0), material, at);
  if (f.gap) put('room-floor/under', solids(flat(shell.floor), -22, -2.5), plain(f.under, 0.9), at);
}

export type Built = { scene: Scene; layouts: Map<string, SurfaceLayout>; /** Surfaces that could not be laid out; the drawing says why. */ failed: string[]; dispose: () => void };

/** Every mesh is named `surface/layer/part` (`surface/layer/tile/material` for all but the main tile of a field) or `surface/part`. `slabPixels` sets how sharp veins and relief are. */
export function buildScene(job: Job, surroundings = true, slabPixels = COARSE): Built {
  const scene = new Scene(), layouts = new Map<string, SurfaceLayout>(), failed: string[] = [], textures: DataTexture[] = [];
  const put = (name: string, geometry: BufferGeometry, material: MeshPhysicalMaterial, matrix?: Matrix4) => {
    if (!geometry.index?.count) { geometry.dispose(); material.dispose(); return; }
    const mesh = new Mesh(geometry, material);
    mesh.name = name;
    if (matrix) { mesh.matrixAutoUpdate = false; mesh.matrix.copy(matrix); }
    scene.add(mesh);
  };
  const shell = surroundings ? shellOf(job) : null, look = lookOf(job), met = meetings(job), flat = (shapes: Poly[]) => shapes.map(shape => ({ shape }));

  for (const s of job.surfaces) {
    if ([s, ...s.openings].some(o => crossesItself(o.outline))) { failed.push(s.name); continue; }
    const at = placement(s), base = tileable(s);
    let layout: SurfaceLayout | null = null, face = 0;
    try {
      if (crossed(job, s)) throw new Error('crossed');
      layout = layoutSurface(job, s.id); layouts.set(s.id, layout);
    } catch { failed.push(s.name); }
    put(`${s.id}/bare`, solids(flat(base), -BEHIND[s.type], 0), plain(s.color, 0.7), at);

    const grouted: Poly[] = [], bevels = miters(job, s, met);
    const leaning = (gap: number) => bevels.length ? (p: Point, z: number) => bevel(bevels, face, gap, p, z) : undefined;
    for (const { layer, depth, pieces, grouted: filled } of layout?.layers ?? []) {
      face = Math.max(face, layer.bed + depth);
      const find = (id: string) => job.materials.find(x => x.id === id)!, grout = find(layer.grout), all = cutFrom(layer).map(find);
      for (const m of all) {
        const own = pieces.filter(p => p.material === m), slab = slabOf(m, slabPixels);
        const look = new MeshPhysicalMaterial({ vertexColors: true, roughness: ROUGHNESS[m.finish] });
        if (slab.color) textures.push(look.map = skinTexture(slab.color, true));
        if (slab.relief) { textures.push(look.normalMap = skinTexture(slab.relief, false)); look.normalScale.setScalar(slab.relief.steepest); }
        const cut = tileSolids(layer, m, own, slab), deep = layer.type === 'field' && isShaped(m);
        put(`${s.id}/${layer.id}/tile${layer.type === 'field' && m.id === layer.material ? '' : `/${m.id}`}`, deep ? shapedSolids(m, cut.map((c, i) => ({ ...c, whole: own[i].whole, seed: own[i].tile })), layer.bed, layer.bed + m.thickness, leaning(layer.edgeJoint))
          : solids(cut, layer.bed, layer.bed + m.thickness, Math.min(EASE, m.thickness / 4), leaning(layer.edgeJoint)), look, at);
      }
      const bed = layer.bed, level = bed + Math.max(0.1, Math.min(...all.map(m => m.thickness - (layer.type === 'field' ? edgeBelow(m) : 0))) - Math.max(layer.groutRecess, FLUSH));
      put(`${s.id}/${layer.id}/grout`, solids(flat(filled), bed, level, 0, leaning(layer.edgeJoint)), plain(grout.color, 0.95), at);
      // The gap at the edges takes sealant, drawn in the grout's color.
      const region = regionOf(job, layer), own = region ? intersect(base, region) : base;
      // Where tile laps over the next, the gap before its trim lies past the bare edge.
      const reach = layer.type === 'field' && s.edges.some(e => e.laps !== null) ? union([...own, ...reachOf(job, layer, met, 0)]) : own;
      const ends = endTrim(job, layer), strip = layer.type === 'field' ? job.materials.find(m => m.id === layer.trim?.strip) : undefined;
      if (ends.length) put(`${s.id}/${layer.id}/trim`, solids(flat(subtract(ends, grouted)), 0, bed + Math.max(...all.map(m => m.thickness)), 0.3), plain(strip?.color ?? '#b9bcbd', strip ? ROUGHNESS[strip.finish] : 0.4), at);
      const above = layout!.layers.slice(layout!.layers.findIndex(l => l.layer === layer) + 1).flatMap(l => l.grouted);
      // Grown by a hair first, so no sliver is left along the edge of the grout.
      const gap = subtract(subtract(reach, offset(filled, 0.005)), [...offset(above, 0.005), ...offset(grouted, 0.005), ...ends]);
      put(`${s.id}/${layer.id}/edge`, solids(flat(gap), bed, level, 0, leaning(0)), plain(grout.color, 0.6), at);
      if (bed) put(`${s.id}/${layer.id}/mortar`, solids(flat([...filled, ...gap]), 0, bed, 0, leaning(0)), plain('#a3a19b', 0.95), at);
      grouted.push(...filled);
    }
    for (const t of layout ? trimsOf(job, s) : []) {
      const m = job.materials.find(x => x.id === t.material);
      put(`${s.id}/trim-${t.side.opening?.id ?? 'edge'}-${t.side.side}`, solids(flat(t.shapes), 0, face, 0.3), plain(m?.color ?? '#b9bcbd', m ? ROUGHNESS[m.finish] : 0.4), at);
    }
    for (const o of s.openings) {
      // A sink drawn in its hole takes the place of the stand-in.
      const deep = insideOf(job, s, o), stand = job.things.some(t => t.kind === 'sink' && holeId(t) === o.id) ? null : filling(o, face), hole = flat(intersect([poly(o.outline)], [poly(s.outline)])), name = `${s.id}/opening-${o.id}`;
      // With a real inside, a niche needs no stand-in, and a firebox or a pane stands at the back of it.
      const f = !stand || deep === null || o.type === 'drain' ? stand : o.type === 'niche' ? null : { ...stand, low: -deep - 10, high: -deep }, pane = deep ? -deep - 5 : -BEHIND[s.type] + 10;
      if (f) put(name, solids(hole, f.low, f.high, 1), plain(f.color, f.roughness), at);
      if (o.type === 'window') put(name, solids(hole, pane, pane + 5), new MeshPhysicalMaterial({ color: '#000', roughness: 0.1, emissive: windowGlow(job.lighting) }), at);
    }
    const painted = shell?.beside.get(s.id);
    if (painted) {
      put(`${s.id}/plain-wall`, solids(flat(painted), -BEHIND.wall, 0), plain(s.color === BARE || job.layers.some(l => l.surface === s.id) ? look.paint : s.color, 0.85), at); // a painted wall of the job has its own color
      const foot = -s.place.z;
      put(`${s.id}/plain-base`, solids(flat(besideFeet(job, s, painted).map(([from, to]) => poly(rect(from, foot, to - from, BASE.high)))), 0, BASE.deep, 3), plain(TRIM, 0.45), at);
    }
  }
  if (surroundings && job.surfaces.length) {
    const corners = job.surfaces.flatMap(s => s.outline.map(p => toRoom(s, p))), b = bounds([corners.map(([x, y]) => [x, y] as Point)]);
    const low = Math.min(0, ...corners.map(p => p[2])) - 25; // under a tiled floor and its drawn thickness
    const level = (z: number, turnDeg: number): Matrix4 => placement({ ...job.surfaces[0], place: { x: 0, y: 0, z, turnDeg, tiltDeg: 0 } }), wide = shell ? 60 : 12000;
    // Under all of it, so nothing is seen through a gap; out of doors, the ground.
    put('floor', solids(flat([poly(rect(b.x0 - wide, b.y0 - wide, b.x1 - b.x0 + 2 * wide, b.y1 - b.y0 + 2 * wide))]), -10, 0), plain(outdoors(job) ? '#a7a294' : '#9b948a', 0.9), level(low, 0));
    // A lamp at the ceiling is seen as a flat light set in it.
    if (shell) for (const l of job.lighting.lamps) if (shell.ceiling - l.at.z < 90) put('room-ceiling/lamp', solids(flat([poly(rect(-l.size[0] / 2, -l.size[1] / 2, l.size[0], l.size[1]))]), 4, Math.max(HANGS, shell.ceiling - l.at.z) + 1), new MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.6, emissive: '#fff6e8', emissiveIntensity: 0.9 }), placement({ ...job.surfaces[0], place: { ...l.at, z: Math.min(l.at.z, shell.ceiling - HANGS), turnDeg: l.turnDeg, tiltDeg: 0 } }));
    if (shell) furnish(shell, look, put, textures, level, windowGlow(job.lighting), slabPixels);
  }

  for (const t of job.things) {
    const at = placement(backOf(t));
    for (const { name, geometry, metal, chrome, dark, mirror, clear } of partsOf(t, t.kind === 'base-cabinets' || t.kind === 'box' ? sinksIn(t, job.things) : [])) put(`thing:${t.id}/${name}`, geometry, metal ? new MeshPhysicalMaterial({ color: t.metal ?? '#8d9092', roughness: 0.3, metalness: 1 })
      : chrome ? new MeshPhysicalMaterial({ color: t.color, roughness: t.finish === 'gloss' ? 0.08 : ROUGHNESS[t.finish], metalness: 1 }) : mirror ? new MeshPhysicalMaterial({ color: '#eef1f1', roughness: 0.01, metalness: 1 }) : dark ? plain('#0d0e10', 0.08)
      : clear ? new MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.01, metalness: 1, opacity: 0.1, transparent: true }) : plain(t.color, ROUGHNESS[t.finish]), at);
  }

  const sky = daylight(job.lighting);
  textures.push(sky);
  // What is past the walls is an even studio grey, not the daylight picture: seen directly, that is a dark void with a bright spot.
  scene.environment = sky;
  scene.background = new Color(BACKDROP);
  for (const light of fixtures(job.lighting)) {
    if (shell) light.position.y = Math.min(light.position.y, (shell.ceiling - HANGS) / 1000); // above the ceiling it would light nothing
    scene.add(light);
  }
  scene.userData.shell = shell;
  scene.updateMatrixWorld(true);
  return {
    scene, layouts, failed,
    dispose: () => {
      scene.traverse(o => { if (o instanceof Mesh) { o.geometry.dispose(); o.material.dispose(); } });
      for (const t of textures) t.dispose();
    },
  };
}

/** Stands with its back against a wall, or in an opening of it: within 150 mm of its face, and somewhere along it. */
function against(s: Surface, t: Job['things'][number]): boolean {
  const o = toRoom(s, [0, 0]), axes = [toRoom(s, [1, 0]), toRoom(s, [0, 1]), toRoom(s, [0, 0], 1)], back = backOf(t), b = bounds([s.outline]);
  const [p, q] = [[0, 0], [t.size[0], 0]].map(c => axes.map(a => toRoom(back, c as Point).reduce((sum, v, i) => sum + (v - o[i]) * (a[i] - o[i]), 0)));
  return [p, q].every(c => Math.abs(c[2]) < 150) && Math.min(p[0], q[0]) < b.x1 && Math.max(p[0], q[0]) > b.x0;
}

/** Leaves out the walls that are seen from behind, with what stands against them, so a room with walls all round can be looked into from outside. */
export function openTowards(scene: Scene, job: Job, { x, y, z }: Look['from']): void {
  const hidden = job.surfaces.filter(s => {
    const o = toRoom(s, s.outline[0]), n = toRoom(s, s.outline[0], 1);
    return s.type === 'wall' && [x, y, z].reduce((t, v, i) => t + (v - o[i]) * (n[i] - o[i]), 0) < -BEHIND.wall;
  });
  const eye = [x, y, z], shell = scene.userData.shell as Shell | null, past = (s: Surface) => { const o = toRoom(s, [0, 0]), n = toRoom(s, [0, 0], 1); return eye.reduce((t, v, i) => t + (v - o[i]) * (n[i] - o[i]), 0) < 0; };
  const behind = new Set([...shell ? [...shell.walls.filter(w => past(w.surface)).map(w => `room-${w.name}`), ...z > shell.ceiling ? ['room-ceiling'] : []] : [], ...hidden.map(s => s.id), ...job.things.filter(t => hidden.some(s => against(s, t))).map(t => `thing:${t.id}`)]);
  for (const o of scene.children) if (o instanceof Mesh) o.visible = !behind.has(o.name.split('/')[0]);
}
