// The marble bathroom as the app drew it before 2026-12-25: no thickness for the wall beside the vanity, a sill that runs on under the sides of the niche, and a round hole for the valve.
import { readFileSync } from 'node:fs';
import { circle, roundOf } from '../src/core/round.ts';
import { readJob, type Edge, type Job } from '../src/core/job.ts';
import { inches } from '../src/core/units.ts';

export const now = (): Job => readJob(readFileSync(new URL('../samples/marble-bathroom.json', import.meta.url), 'utf8'));
export function older(): Job {
  const job = now(), edge = (id: string, side: number, change: Partial<Edge>) => (e: Edge, s: string): Edge => s === id && e.opening === null && e.side === side ? { ...e, ...change } : e;
  // Sides 2 and 4 of the sill meet the right and left side of the niche, whose foot is side 1.
  const sealant = job.surfaces.find(s => s.id === 'shower-niche-sill')!.edges.find(e => e.side === 1)!.sealant, turned = [edge('shower-niche-sill', 1, { against: false, sealant: null }), edge('shower-niche-sill', 3, { against: false, sealant: null })];
  return { ...job, surfaces: job.surfaces.map(s => {
    const edges = s.edges.map(e => turned.reduce((x, f) => f(x, s.id), e)), wide = inches(64.5);
    if (/niche-(left|right)$/.test(s.id)) return { ...s, edges: [...edges.filter(e => e.side !== 0), { opening: null, side: 0, sealant, strips: [], free: false, against: true, laps: null }] };
    if (s.id === 'bathroom-floor') return { ...s, edges: edges.filter(e => e.side !== 0), outline: s.outline.map(([x, y]) => [Math.abs(x - wide) < 1 ? inches(60) : x, y] as [number, number]) };
    return { ...s, edges, openings: s.openings.map(o => { const r = roundOf(o); return r?.square ? { ...o, outline: circle(r.at, r.d) } : o; }) };
  }) };
}
