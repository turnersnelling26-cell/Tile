// What a drawing becomes when it is cut, while it is still being drawn: the pieces of an inlay, a mosaic or one panel of a border, in the drawing's own
// inches with y down.
import { borderScale } from './border.ts';
import type { Point, Ring } from './geometry.ts';
import { placeInlay, placePanel } from './inlay.ts';
import type { InlayDesign } from './inlayDesign.ts';
import type { BorderLayer, InlayLayer, MosaicLayer } from './job.ts';
import { layMosaic } from './mosaic.ts';
import { newInlay, newMosaic } from './starter.ts';
import { MM_PER_IN } from './units.ts';

/** The layer a drawing is in, or the kind of layer to be made of it. */
export type Laid = InlayLayer | MosaicLayer | BorderLayer | 'inlay' | 'mosaic';
export type TrialPiece = { stone: string; rings: Ring[]; /** Narrower than the shop's limit somewhere. */ weak: boolean };

export function piecesOf(of: Laid, design: InlayDesign): TrialPiece[] {
  // A new one is laid with the values it starts with.
  const l = typeof of === 'string' ? (of === 'inlay' ? newInlay : newMosaic)('new', '', '', design, [0, 0], [Infinity, Infinity], [], '').layer : of.type === 'border' ? of : { ...of, design, center: [0, 0] as Point, rotationDeg: 0 };
  const scale = l.type === 'border' ? borderScale(l) : l.scale, back = (r: Ring): Ring => r.map(([x, y]): Point => [x / scale / MM_PER_IN, -y / scale / MM_PER_IN]);
  if (l.type === 'mosaic') return layMosaic(l, null).map(c => ({ stone: c.code, rings: [back(c.ring)], weak: false }));
  if (l.type === 'border' && l.fill.type !== 'inlay') return [];
  const { pieces } = l.type === 'inlay' ? placeInlay(l) : placePanel(design, scale, 1, { joint: l.joint, minWidth: (l.fill as { minWidth: number }).minWidth, maxPiece: (l.fill as { maxPiece: number }).maxPiece }, [0, 0], 0);
  return pieces.map(p => ({ stone: p.code, rings: [p.shape.outer, ...p.shape.holes].map(back), weak: p.thin || p.weak }));
}
