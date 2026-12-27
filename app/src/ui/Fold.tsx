import { useState, type ReactNode } from 'react';
import { type Job, type Layer, type Surface } from '../core/job.ts';
import { formatCut, formatLength } from '../core/units.ts';
import { plural } from '../core/words.ts';

/** What can be folded under "All settings", each remembered by itself: who opens it for a border need not see it for every tile. */
export const KINDS = ['field', 'border', 'inlay', 'mosaic', 'surface', 'limits'] as const;
export type Kind = typeof KINDS[number];
const KEY = 'tile-all-settings';
const read = (): Kind[] => { try { const v = localStorage.getItem(KEY); return v === '1' ? [...KINDS] : KINDS.filter(k => v?.split(',').includes(k)); } catch { return []; } };
/** Which are open, and a way to open or close one. */
export function useFolds(): [Kind[], (kind: Kind, on: boolean) => void] {
  const [open, setOpen] = useState(read);
  return [open, (kind, on) => { const next = KINDS.filter(k => k === kind ? on : open.includes(k)); setOpen(next); try { localStorage.setItem(KEY, next.join() || '0'); } catch { /* only remembered less long */ } }];
}

/** What is not needed on most jobs. Folded it says in one line what is set in it; with something wrong in it, it stands open. */
export const Fold = ({ title = 'All settings', says, wrong = false, open, onOpen, children }: { title?: string; says: string; wrong?: boolean; open: boolean; onOpen: (open: boolean) => void; children: ReactNode }) =>
  <details className="fine" open={open || wrong} onToggle={e => { if (e.currentTarget === e.target && !wrong && e.currentTarget.open !== open) onOpen(e.currentTarget.open); }}>
    <summary><span>{title}</span><small title={says}>{says}</small></summary>{children}</details>;

/** From -180 up to and with 180, as a person would say it; null when it is not turned. */
const turn = (deg: number): string | null => { const n = Math.round((((deg % 360) + 540) % 360 - 180) * 10) / 10; return n ? `turned ${Math.abs(n) === 180 ? 180 : n}°` : null; };
const line = (parts: (string | false | null | undefined)[]) => { const s = parts.filter(Boolean).join(', '); return s && s[0].toUpperCase() + s.slice(1); };
/** What is set in the folded part of a layer. */
export function layerSays(l: Layer, job: Job): string {
  const joint = `${formatLength(l.joint, job.units)} joint`, turned = 'rotationDeg' in l && turn(l.rotationDeg);
  if (l.type === 'border') { const { fill, strip } = l, cut = fill.type === 'tile' ? !fill.corner : fill.miter;
    return line([joint, !strip && (cut ? 'mitered corners' : 'square corner blocks'), strip?.span && 'part of the way', fill.type === 'tile' && fill.across && 'tile across the band', fill.type === 'tile' && fill.offset > 0 && `offset ${Math.round(fill.offset * 100)}%`]); }
  if (l.type === 'field') return line([joint, l.region && 'part of the surface', turned, l.mix && 'other tile mixed in', l.swaps.length > 0 && `${plural(l.swaps.length, 'tile')} changed`]);
  const middle = `middle at ${formatCut(l.center[0], job.units, false)}, ${formatCut(l.center[1], job.units)}`;
  return line(l.type === 'inlay' ? [joint, middle, turned] : [joint, turned, l.shades.length > 0 && `${plural(l.shades.length, 'stone')} shaded`, l.rows === null ? 'background follows the drawing' : 'background in straight rows']);
}
/** The same for a wall or floor. */
export const surfaceSays = (s: Surface, /** % */ fall: number | null): string => { const { tiltDeg, turnDeg } = s.place, upright = s.type !== 'floor' && s.type !== 'countertop';
  return line([plural(s.outline.length, 'corner'), Math.abs(tiltDeg - 90) < 0.05 ? 'plumb' : Math.abs(tiltDeg) < 0.05 ? 'level' : fall ? `slopes ${fall.toFixed(1)}%` : `${upright ? 'tilt' : 'slope'} ${Math.round(tiltDeg * 10) / 10}°`, turn(turnDeg)]); };
