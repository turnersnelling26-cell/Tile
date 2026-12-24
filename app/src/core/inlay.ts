// Runs the inlay engine on a layer's design, at the size it will really be cut, and puts the pieces on the surface.
import ClipperLib from 'clipper-lib';
import type { InlayLayer } from './job.ts';
import { offset, poly, rect, rotate, type Point, type Poly, type Ring } from './geometry.ts';
import { makeEngine, type EnginePiece, type Fixes } from './inlay-engine.js';
import { designSize, scaleDesign, type InlayDesign } from './inlayDesign.ts';
import { MM_PER_IN } from './units.ts';

const UNITS = 1000; // Clipper units per inch, as in the engine's own tools
/** The engine cuts seams with half planes 60 in long, so nothing may reach further than that from the middle. */
const REACH_IN = 60;

export type InlayPiece = { id: string; code: string; shape: Poly; /** Thinner than the shop's limit all over. */ thin: boolean };
type Cut = { pieces: { id: string; code: string; thin: boolean; rings: Ring[] }[]; fixes: Fixes };
export type Inlay = { pieces: InlayPiece[]; fixes: Fixes };

/** Engine units to millimetres, and y down to y up. The only place where the inlay project's directions are converted. */
const fromEngine = (p: { X: number; Y: number }): Point => [p.X / UNITS * MM_PER_IN, -p.Y / UNITS * MM_PER_IN];

// The engine takes about half a second for a detailed design, so its result is kept until something it depends on changes.
// Moving, turning or giving another stone does not.
const done = new WeakMap<InlayDesign, Map<string, Cut>>();
const KEEP = 6;

function cut({ design, scale, joint, minWidth, maxPiece }: InlayLayer): Cut {
  const kept = done.get(design) ?? new Map<string, Cut>(), key = [scale, joint, minWidth, maxPiece].join();
  done.set(design, kept);
  const before = kept.get(key);
  if (before) return before;
  const d = scaleDesign(design, scale), [w, h] = designSize(d);
  if ('circle' in d.canvas ? w / 2 > REACH_IN : Math.hypot(w, h) / 2 > REACH_IN) throw new Error(`This inlay is too big for the inlay engine: more than ${2 * REACH_IN} in (${Math.round(2 * REACH_IN * MM_PER_IN)} mm) corner to corner. Make it smaller, or split it into panels.`);
  const { pieces, fixes } = makeEngine(ClipperLib, UNITS, joint / MM_PER_IN).compose(d, minWidth / MM_PER_IN, maxPiece / MM_PER_IN);
  const result: Cut = { fixes, pieces: pieces.map((p: EnginePiece) => ({ id: p.id, code: p.s, thin: p.fragile, rings: p.ps.map(r => r.map(fromEngine)) })) };
  if (kept.size >= KEEP) kept.delete(kept.keys().next().value!);
  kept.set(key, result);
  return result;
}

/** The pieces of an inlay where they lie on the surface (mm, y up). */
export function placeInlay(layer: InlayLayer): Inlay {
  const { pieces, fixes } = cut(layer), [x, y] = layer.center;
  const at = (r: Ring): Ring => r.map(p => { const [a, b] = rotate(p, layer.rotationDeg); return [a + x, b + y]; });
  return { fixes, pieces: pieces.map(({ rings, ...p }) => ({ ...p, shape: { outer: at(rings[0]), holes: rings.slice(1).map(at) } })) };
}

/** The outside of an inlay without running the engine. */
export function inlayOutline({ design, scale, center: [x, y], rotationDeg }: InlayLayer): Ring {
  const [w, h] = designSize(design).map(n => n * scale * MM_PER_IN);
  const n = Math.max(28, Math.ceil(Math.PI * w / MM_PER_IN / .08)); // the corners the engine gives a circle
  const ring: Ring = 'circle' in design.canvas ? Array.from({ length: n }, (_, i): Point => [w / 2 * Math.cos(2 * Math.PI * i / n), w / 2 * Math.sin(2 * Math.PI * i / n)]) : rect(-w / 2, -h / 2, w, h);
  return ring.map(p => { const [a, b] = rotate(p, rotationDeg); return [a + x, b + y]; });
}

/** The area the pieces and the joints between them take up. The engine leaves half a joint at the rim. */
export const inlayArea = (layer: InlayLayer): Poly[] => offset([poly(inlayOutline(layer))], -layer.joint / 2);
