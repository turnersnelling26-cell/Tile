// Runs the inlay engine on a layer's design, at the size it will really be cut, and puts the pieces on the surface.
import ClipperLib from 'clipper-lib';
import type { InlayLayer } from './job.ts';
import { area, intersect, offset, poly, rect, rotate, sealed, subtract, tidy, type Point, type Poly, type Ring } from './geometry.ts';
import { makeEngine, type EnginePiece, type Fixes } from './inlay-engine.js';
import { designSize, scaleDesign, stretchDesign, type InlayDesign } from './inlayDesign.ts';
import { cutEach } from './tight.ts';
import { MM_PER_IN } from './units.ts';

const UNITS = 1000; // Clipper units per inch, as in the engine's own tools
/** The engine rounds tips to a little under the shop's limit, and only calls a piece too thin below this share of it. */
export const ENGINE_SLACK = 0.9;
const NOISE = 0.05; // mm: rounding leaves strips this narrow along edges that are fine
/** What is lost when an area is shrunk by half of `width` and grown back: every part narrower than that. Shrinking leaves tiny
 *  edges in some corners, which would grow back in a wrong direction, so they are taken out first.
 *  That can turn a long side by a hair, which leaves a strip along it no wider than the noise: not a part of the piece. */
export const narrowParts = (a: Poly[], width: number): Poly[] => subtract(a, offset(tidy(offset(a, -width / 2), NOISE), width / 2 + NOISE))
  .filter(p => offset([p], -NOISE).length);
/** Whether a piece is narrower than the shop's limit all over, or has a part that is, such as a spur that would snap. A part under 2 mm² is only the point of a corner. */
export const hasSpur = (shape: Poly, minWidth: number): boolean => !offset([shape], -minWidth * ENGINE_SLACK / 2).length || narrowParts([shape], minWidth * ENGINE_SLACK).some(p => area([p]) > 2);
/** The engine can leave a slit between two parts of one piece, a few hundredths of a millimetre wide. A machine would cut it, and stone would
 *  crack from it, so one narrower than this is filled. Pieces without one stay exactly as they came. */
const SLIT = 0.2;
const whole = (rings: Ring[]): Ring[] => { const shape = { outer: rings[0], holes: rings.slice(1) }, full = sealed(shape, SLIT); return area(subtract([full], [shape]).filter(p => area([p]) > 0.1)) ? [full.outer, ...full.holes] : rings; };
/** Smaller than this (mm²) is not a piece. */
const SPECK = 0.01;
/** Bigger drawings would keep the app busy for too long. */
const REACH_IN = 360;

export type InlayPiece = { id: string; code: string; shape: Poly; /** Thinner than the shop's limit all over. */ thin: boolean; /** It has a part thinner than that. */ weak: boolean; /** Cutting its panel off straight, after the shop rules, left it a part narrower than the shop's limit. */ trimmed: boolean };
type Cut = { pieces: { id: string; code: string; thin: boolean; weak: boolean; trimmed: boolean; rings: Ring[] }[]; fixes: Fixes };
type Shop = Pick<InlayLayer, 'joint' | 'minWidth' | 'maxPiece'>;
export type Inlay = { pieces: InlayPiece[]; fixes: Fixes };

/** Engine units to millimetres, and y down to y up. The only place where the inlay project's directions are converted. */
const fromEngine = (p: { X: number; Y: number }): Point => [p.X / UNITS * MM_PER_IN, -p.Y / UNITS * MM_PER_IN];

// The engine takes from half a second to several for a detailed design, so its result is kept until something it depends on changes.
// Moving, turning or giving another stone does not. It is kept by what is drawn and not by the object, so the same drawing read again is not cut again,
// and a program that runs beside the screen can do the cutting and hand it over (`recordCuts`, `keepCuts`).
const done = new Map<string, Cut>();
const KEEP = 160; // a border needs one for each length of side
const texts = new WeakMap<InlayDesign, string>();
/** What is drawn, as a text: the same drawing read again counts as the same. */
export const textOf = (d: InlayDesign): string => { let t = texts.get(d); if (t === undefined) texts.set(d, t = JSON.stringify([d.canvas, d.ground, d.parts, d.seams ?? null, d.sure ?? null])); return t; };
const keyOf = (design: InlayDesign, scale: number, { joint, minWidth, maxPiece }: Shop, stretch: number | null): string => [scale, joint, minWidth, maxPiece, stretch, textOf(design)].join();
const keep = (key: string, made: Cut) => { if (done.size >= KEEP) done.delete(done.keys().next().value!); done.set(key, made); };
/** What the engine worked out, to be handed from one program to another. */
export type Cuts = [string, Cut][];
let recorded: Cuts | null = null;
/** Runs something and returns every drawing that was cut for it, those known before too. */
export function recordCuts(run: () => void): Cuts { const mine: Cuts = recorded = []; try { run(); } finally { recorded = null; } return mine; }
export const keepCuts = (cuts: Cuts): void => { for (const [key, made] of cuts) keep(key, made); };
/** Whether the pieces of this drawing are known, so that placing it takes no time. */
export const isCut = (design: InlayDesign, scale: number, shop: Shop): boolean => done.has(keyOf(design, scale, shop, null));

/** Cuts a drawing. A `panel` is one section of a border: it can be stretched, and what touches its sides is cut off straight there. */
function cut(design: InlayDesign, scale: number, { joint, minWidth, maxPiece }: Shop, panel: { stretch: number } | null): Cut {
  const key = keyOf(design, scale, { joint, minWidth, maxPiece }, panel?.stretch ?? null), before = done.get(key);
  if (before) { done.delete(key); done.set(key, before); recorded?.push([key, before]); return before; } // the one used last is dropped last
  const d = stretchDesign(scaleDesign(design, scale), panel?.stretch ?? 1), [w, h] = designSize(d);
  // The engine rounds every corner, also where a line only runs on into the next panel. So a panel is worked out with some
  // drawing to spare all round, and then trimmed.
  const spare = panel ? 2 * minWidth / MM_PER_IN : 0, W = w + 2 * spare, H = h + 2 * spare;
  if ('circle' in d.canvas ? w / 2 > REACH_IN : Math.hypot(W, H) / 2 > REACH_IN) throw new Error(`This inlay is too big for the inlay engine: more than ${2 * REACH_IN} in (${Math.round(2 * REACH_IN * MM_PER_IN)} mm) corner to corner. Make it smaller, or split it into panels.`);
  const { pieces, fixes } = (panel ? null : cutEach(d, UNITS, joint / MM_PER_IN, minWidth / MM_PER_IN, maxPiece / MM_PER_IN)) ?? makeEngine(ClipperLib, UNITS, joint / MM_PER_IN).compose(panel ? { ...d, canvas: { rect: [W, H] } } : d, minWidth / MM_PER_IN, maxPiece / MM_PER_IN + 2 * spare);
  let result: Cut['pieces'] = pieces.map((p: EnginePiece) => ({ id: p.id, code: p.s, thin: p.fragile, weak: false, trimmed: false, rings: whole(p.ps.map(r => r.map(fromEngine))) }));
  if (panel) {
    const limit = minWidth * ENGINE_SLACK, mm = [w * MM_PER_IN - joint, h * MM_PER_IN - joint], edge = [poly(rect(-mm[0] / 2, -mm[1] / 2, mm[0], mm[1]))];
    result = result.flatMap(p => {
      const all = [{ outer: p.rings[0], holes: p.rings.slice(1) }], size = area(all), before = narrowParts(all, limit);
      return intersect(all, edge).filter(s => area([s]) > SPECK).map(s => ({ ...p, rings: [s.outer, ...s.holes], trimmed: size - area([s]) > 0.5 && area(subtract(narrowParts([s], limit), offset(before, 0.1))) > 1, thin: !offset([s], -limit / 2).length }));
    }).map((p, i) => ({ ...p, id: 'P' + String(i + 1).padStart(3, '0') }));
  }
  for (const p of result) p.weak = p.thin || hasSpur({ outer: p.rings[0], holes: p.rings.slice(1) }, minWidth);
  const made = { pieces: result, fixes };
  keep(key, made); recorded?.push([key, made]);
  return made;
}

const place = ({ pieces, fixes }: Cut, [x, y]: Point, deg: number): Inlay => {
  const at = (r: Ring): Ring => r.map(p => { const [a, b] = rotate(p, deg); return [a + x, b + y]; });
  return { fixes, pieces: pieces.map(({ rings, ...p }) => ({ ...p, shape: { outer: at(rings[0]), holes: rings.slice(1).map(at) } })) };
};
/** The pieces of an inlay where they lie on the surface (mm, y up). */
export const placeInlay = (layer: InlayLayer): Inlay => place(cut(layer.design, layer.scale, layer, null), layer.center, layer.rotationDeg);
/** One section of a border, with its middle at `center`. */
export const placePanel = (design: InlayDesign, scale: number, stretch: number, shop: Shop, center: Point, deg: number): Inlay => place(cut(design, scale, shop, { stretch }), center, deg);

/** The parts of a drawing by stone, for a mosaic: none much narrower than `width`, a joint apart, and none split. Its middle is at 0, 0. */
export const drawnAreas = (design: InlayDesign, scale: number, joint: number, width: number): { code: string; shape: Poly }[] =>
  cut(design, scale, { joint, minWidth: width, maxPiece: 1e6 }, null).pieces.map(p => ({ code: p.code, shape: { outer: p.rings[0], holes: p.rings.slice(1) } }));

/** A drawing and where it lies: an inlay or a mosaic. */
type Drawn = Pick<InlayLayer, 'design' | 'scale' | 'center' | 'rotationDeg' | 'joint'>;
/** The outside of an inlay without running the engine. */
export function inlayOutline({ design, scale, center: [x, y], rotationDeg }: Drawn): Ring {
  const [w, h] = designSize(design).map(n => n * scale * MM_PER_IN);
  const n = Math.max(28, Math.ceil(Math.PI * w / MM_PER_IN / .08)); // the corners the engine gives a circle
  const ring: Ring = 'circle' in design.canvas ? Array.from({ length: n }, (_, i): Point => [w / 2 * Math.cos(2 * Math.PI * i / n), w / 2 * Math.sin(2 * Math.PI * i / n)]) : rect(-w / 2, -h / 2, w, h);
  return ring.map(p => { const [a, b] = rotate(p, rotationDeg); return [a + x, b + y]; });
}

/** The area the pieces and the joints between them take up. The engine leaves half a joint at the rim. */
export const inlayArea = (layer: Drawn): Poly[] => offset([poly(inlayOutline(layer))], -layer.joint / 2);
