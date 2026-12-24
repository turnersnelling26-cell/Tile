// Turns the layers of a job into real pieces on a surface.
import type { Job, Layer, Material } from './job.ts';
import { area, bounds, intersect, offset, poly, ringArea, rotate, subtract, type Box, type Point, type Poly, type Ring } from './geometry.ts';
import { patternTiles } from './patterns.ts';
import { findSurface, tileable } from './surface.ts';

export type Piece = {
  /** The tile it is cut from. Two pieces share a tile when an opening splits it. */
  tile: string;
  /** The tile's full outline before cutting. */
  whole: Ring;
  shape: Poly;
  area: number;
  cut: boolean;
};
export type LayerPieces = { layer: Layer; material: Material; pieces: Piece[]; note: string | null; /** The area the pieces are cut to; what they leave bare is joint. */ room: Poly[];
  /** `room` and the joint between it and the layers above, which belongs to the lower layer: all that grout fills. */ grouted: Poly[] };
export type SurfaceLayout = {
  layers: LayerPieces[];
  /** Area to be tiled, outline minus openings (mm²). */ net: number;
  /** Area of all pieces (mm²). */ tiled: number;
};

const NOTHING = 0.01; // mm²: smaller than this is rounding, not a piece
export const MAX_TILES = 60000;

/** Whether an outline is clear of the edges of an area; false when unsure, which only costs time. */
function clearOfEdges(b: Box, edges: [Point, Point][]): boolean {
  for (const [p, q] of edges) {
    if (Math.max(p[0], q[0]) < b.x0 || Math.min(p[0], q[0]) > b.x1 || Math.max(p[1], q[1]) < b.y0 || Math.min(p[1], q[1]) > b.y1) continue;
    // Also clear when the whole box is on one side of a sloping edge.
    const side = (x: number, y: number) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
    const s = [side(b.x0, b.y0), side(b.x1, b.y0), side(b.x1, b.y1), side(b.x0, b.y1)];
    if (s.every(v => v > 0) || s.every(v => v < 0)) continue;
    return false;
  }
  return true;
}
function contains(rings: Ring[], [x, y]: Point): boolean {
  let inside = false;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Lays a pattern over an area and cuts it to fit. `cells` instead cuts the tile-plus-joint cells, for checking areas. */
export function cutToArea(layer: Layer, material: Material, room: Poly[], cells = false): { pieces: Piece[]; note: string | null } {
  if (!room.length) return { pieces: [], note: null };
  const rings = room.flatMap(p => [p.outer, ...p.holes]);
  // Look at the area from the pattern's side: undo its rotation and origin.
  const local = bounds(rings.map(r => r.map(p => {
    const [x, y] = rotate(p, -layer.rotationDeg, layer.origin);
    return [x - layer.origin[0], y - layer.origin[1]] as Point;
  })));
  const cell = (material.size[0] + layer.joint) * (material.size[1] + layer.joint);
  const estimate = (local.x1 - local.x0) * (local.y1 - local.y0) / cell;
  if (estimate > MAX_TILES) throw new Error(`This layout needs about ${Math.round(estimate)} tiles, more than the ${MAX_TILES} the app can draw. Check the tile size.`);
  const { tiles, note } = patternTiles(layer.pattern, material.size, layer.joint, local);
  const edges = rings.flatMap(r => r.map((p, i) => [p, r[(i + 1) % r.length]] as [Point, Point]));
  const pieces: Piece[] = [];
  for (const t of tiles) {
    const whole = (cells ? t.cell : t.ring).map(([x, y]) => rotate([x + layer.origin[0], y + layer.origin[1]], layer.rotationDeg, layer.origin));
    const full = ringArea(whole);
    if (clearOfEdges(bounds([whole]), edges)) {
      if (contains(rings, whole[0])) pieces.push({ tile: t.key, whole, shape: poly(whole), area: full, cut: false });
      continue;
    }
    for (const shape of intersect([poly(whole)], room)) {
      const a = area([shape]);
      if (a > NOTHING) pieces.push({ tile: t.key, whole, shape, area: a, cut: full - a > NOTHING * 10 });
    }
  }
  return { pieces, note };
}

/** The area each layer's pieces may cover, from the first layer to the last. Later layers win; earlier ones stop a joint away. */
export function layerAreas(job: Job, surfaceId: string): Map<Layer, { room: Poly[]; grouted: Poly[] }> {
  const base = tileable(findSurface(job, surfaceId)), above: Poly[][] = [];
  const result = new Map<Layer, { room: Poly[]; grouted: Poly[] }>();
  for (const layer of job.layers.filter(l => l.surface === surfaceId).reverse()) {
    let room = offset(layer.region ? intersect(base, [poly(layer.region)]) : base, -layer.edgeJoint), grouted = room;
    for (const other of above) { room = subtract(room, offset(other, layer.joint)); grouted = subtract(grouted, other); }
    above.push(room);
    result.set(layer, { room, grouted });
  }
  return new Map([...result].reverse());
}

export function layoutSurface(job: Job, surfaceId: string): SurfaceLayout {
  const layers = [...layerAreas(job, surfaceId)].map(([layer, { room, grouted }]) => {
    const material = job.materials.find(m => m.id === layer.material)!;
    return { layer, material, room, grouted, ...cutToArea(layer, material, room) };
  });
  return {
    layers, net: area(tileable(findSurface(job, surfaceId))),
    tiled: layers.reduce((s, l) => s + l.pieces.reduce((t, p) => t + p.area, 0), 0),
  };
}
