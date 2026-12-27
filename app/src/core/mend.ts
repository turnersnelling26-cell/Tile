// What the app draws better today than when a job was made, or what no longer fits after a size changed, and can put right in one press. It never does so by itself: the job may have been priced, approved or cut already.
import { misfits, refitted } from './artSize.ts';
import { plateSized } from './boxes.ts';
import { valveHoles } from './fixtures.ts';
import { hairTooLarge, tooLarge } from './checks.ts';
import type { InlayLayer, Job } from './job.ts';
import { layoutSurface } from './layout.ts';
import { fitSills, longSills } from './sides.ts';
import { FREE_WALL, thicken, thinWalls } from './stand.ts';
import { formatLength } from './units.ts';

export const MENDS = ['side-walls', 'sills', 'valve-holes', 'outlets', 'art', 'pieces'] as const;
export type MendKind = typeof MENDS[number];
export type Mend = { kind: MendKind; /** What is drawn now, and why that is worse. */ why: string; /** What the button does. */ does: string };
const names = (all: string[]) => [...new Set(all)].join(', ');

/** mm: joints are made wider by this much at a time, 1/64 in. */
const STEP = 25.4 / 64;
/** Inlays with pieces a hair larger than their stone, and how much smaller they have to be drawn. */
function hairs(job: Job): { layer: InlayLayer; surface: string; fits: number }[] {
  return job.surfaces.flatMap(s => {
    if (!job.layers.some(l => l.type === 'inlay' && l.surface === s.id)) return [];
    try { return layoutSurface(job, s.id).layers.flatMap(({ layer, pieces }) => { const big = layer.type === 'inlay' ? tooLarge(pieces) : []; return hairTooLarge(big) ? [{ layer: layer as InlayLayer, surface: s.name, fits: Math.min(...big.map(x => x.fits)) }] : []; }); }
    catch { return []; } // the job says elsewhere what cannot be laid out
  });
}

/** What could be put right here. Empty for a job that is up to date. */
export function mends(job: Job): Mend[] {
  const walls = thinWalls(job), sills = longSills(job), holes = valveHoles(job), plates = plateSized(job), art = misfits(job), large = hairs(job);
  return [
    ...walls.length ? [{ kind: 'side-walls' as const, why: `${names(walls.map(t => t.wall.name))}: drawn without thickness, so the floor outside is cut to the face of the tile inside.`, does: 'Give the wall its thickness' }] : [],
    ...sills.length ? [{ kind: 'sills' as const, why: `${names(sills.map(c => c.one.surface.name))}: runs on under the sides, so the wall tile below needs a notch at both ends. Between the sides, it is cut straight.`, does: 'Fit the sill between the sides' }] : [],
    ...holes.length ? [{ kind: 'valve-holes' as const, why: `${names(holes.map(h => `${h.opening.name} on ${h.surface.name}`))}: ${holes[0].square ? 'the hole is round, and the guard of this valve is square' : `the sheet of the valve behind it asks for a hole of ${formatLength(holes[0].d, job.units)}`}.`, does: holes[0].square ? 'Make the hole square' : 'Cut the hole to the valve' }] : [],
    ...plates.length ? [{ kind: 'outlets' as const, why: `${names(plates.map(p => `${p.opening.name} on ${p.surface.name}`))}: drawn as large as the cover plate, so the plate would not hide the cut in the tile.`, does: 'Cut to the box, under the plate' }] : [],
    ...art.length ? [{ kind: 'art' as const, why: `${names(art.map(m => `${m.layer.name} on ${m.surface.name}`))}: drawn to fit, and the size has changed since. It would be cut off at an edge or leave a strip bare.`, does: 'Draw it again for the new size' }] : [],
    ...large.length ? [{ kind: 'pieces' as const, why: `${names(large.map(h => `${h.layer.name} on ${h.surface}`))}: some pieces are a hair larger than one tile of their stone.`, does: 'Make them fit' }] : [],
  ];
}

/** The job with those put right. `thick`: of the side walls, with the boards on both sides (mm). Tile keeps its place, so the cuts beside what changed are other ones. */
export function mended(job: Job, kinds: readonly MendKind[], thick = FREE_WALL): { job: Job; notes: string[] } {
  const notes: string[] = [], there = mends(job).filter(m => kinds.includes(m.kind)), is = (k: MendKind) => there.some(m => m.kind === k); let now = job;
  if (is('side-walls')) { now = thicken(now, thick); const left = thinWalls(now), done = thinWalls(job).filter(t => !left.some(l => l.wall.id === t.wall.id && l.floor.id === t.floor.id));
    if (done.length) notes.push(`${names(done.map(t => t.floor.name))} now ends ${formatLength(thick, job.units)} from the face inside ${names(done.map(t => t.wall.name))}. Look for the best start of its tile again.`);
    if (left.length) notes.push(`${names(left.map(t => t.floor.name))} would be cut in two by ${names(left.map(t => t.wall.name))}. Draw that floor by hand.`); }
  if (is('sills')) { notes.push(`Between their sides now: ${names(longSills(now).map(c => c.one.surface.name))}. The wall tile round the opening is cut straight.`); now = { ...now, surfaces: fitSills(now) }; }
  if (is('valve-holes')) { const holes = valveHoles(now); notes.push(`${holes[0].square ? 'Square' : `${formatLength(holes[0].d, job.units)} wide`} now: ${names(holes.map(h => h.opening.name))}, on the wall, its board and the cut list.`);
    now = { ...now, surfaces: now.surfaces.map(s => ({ ...s, openings: s.openings.map(o => { const h = holes.find(x => x.surface.id === s.id && x.opening.id === o.id); return h ? { ...o, outline: h.outline } : o; }) })) }; }
  if (is('outlets')) { const plates = plateSized(now); notes.push(`Drawn as the box now, smaller than its plate on every side: ${names(plates.map(p => p.opening.name))}. Measure the real box before the tile is cut.`);
    now = { ...now, surfaces: now.surfaces.map(s => ({ ...s, openings: s.openings.map(o => { const p = plates.find(x => x.surface.id === s.id && x.opening.id === o.id); return p ? { ...o, outline: p.outline } : o; }) })) }; }
  if (is('art')) { const r = refitted(now); now = r.job; notes.push(...r.notes); }
  if (is('pieces')) for (const { layer, surface } of hairs(now)) {
    const was = now, put = (patch: Partial<InlayLayer>): Job => ({ ...was, layers: was.layers.map(l => l.id === layer.id ? { ...layer, ...patch } : l) }), fits = (j: Job) => !hairs(j).some(h => h.layer.id === layer.id), weak = (j: Job) => layoutSurface(j, layer.surface).layers.find(l => l.layer.id === layer.id)!.pieces.filter(p => p.thin || p.weak).length, had = weak(was);
    // A wider joint first: the outline stays, and with it the tile that is cut round it.
    const wider = [1, 2, 3].map(n => (Math.floor(layer.joint / STEP + 0.001) + n) * STEP).find(joint => { const j = put({ joint }); return fits(j) && weak(j) <= had; });
    if (wider) { now = put({ joint: wider }); notes.push(`${layer.name} on ${surface}: its joint is ${formatLength(wider, job.units)} wide now instead of ${formatLength(layer.joint, job.units)}, and every piece fits its stone. Its outline is as before.`); continue; }
    // Joints do not shrink with the drawing, and seams can fall elsewhere, so it takes a second try now and then.
    let next = was; for (let round = 0; round < 6; round++) { const h = hairs(next).find(x => x.layer.id === layer.id); if (!h) break; next = put({ scale: h.layer.scale * h.fits * 0.9995 }); }
    if (!fits(next)) { notes.push(`${layer.name} on ${surface}: neither a wider joint nor a drawing a little smaller makes them fit. Use a larger stone, or seams: a smaller longest piece.`); continue; }
    now = next; notes.push(`${layer.name} on ${surface} is drawn ${((1 - (now.layers.find(l => l.id === layer.id) as InlayLayer).scale / layer.scale) * 100).toFixed(1)}% smaller, and every piece fits its stone. Look at the cuts of the tile round it.`);
  }
  return { job: now, notes };
}
