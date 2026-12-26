// Drawings made for the size of a wall or floor, after that size changed: a pan of another depth, a wall measured again on site. Such a drawing would be cut off at an edge or leave a strip
// bare there, and it is cut to order, so it is drawn again for the new size: the same design, in the way and the stones it has now.
import { fillOf, MADE_ART, madeArt, waysOf } from './artShelf.ts';
import { CENTER_ART, centerArt, centerFloor, type Face } from './centerArt.ts';
import { drainFloor, floorArt } from './floorArt.ts';
import { bounds, type Point } from './geometry.ts';
import type { InlayDesign } from './inlayDesign.ts';
import { isDrawing, type InlayLayer, type Job, type Material, type MosaicLayer, type Surface } from './job.ts';
import { inlayStone } from './starter.ts';
import { formatLength, inches } from './units.ts';

type Drawn = InlayLayer | MosaicLayer;
/** A drawing that no longer fits. Sizes in inches, as drawn; `center` on the surface (mm). */
export type Misfit = { layer: Drawn; surface: Surface; from: [number, number]; to: [number, number]; center: Point; /** All four slopes round a drain, which are drawn together. */ faces: Face[] | null };

/** Inches: a difference that no joint takes up; and how far a wall may be from its drawing before that was meant to be a panel in it. Our own. */
const SAME = 0.06, BOTH = 3, ONE = 6;
const FLOORS = new Set(['river-stones', 'shoreline', 'ridges']);

/** The drawings of a job that were made for another size than their wall or floor has now. */
export function misfits(job: Job): Misfit[] {
  const out: Misfit[] = [];
  for (const layer of job.layers) {
    if (!isDrawing(layer) || layer.rotationDeg || Math.abs(layer.scale - 1) > 1e-6 || !('rect' in layer.design.canvas)) continue;
    const surface = job.surfaces.find(s => s.id === layer.surface)!, id = layer.design.id, from = layer.design.canvas.rect, floor = FLOORS.has(id), rule = CENTER_ART.find(r => r.id === id);
    if (!floor && !rule && !MADE_ART.some(g => g.id === id)) continue;
    let to: [number, number], center: Point, faces: Face[] | null = null;
    if (rule) {
      faces = centerFloor(job, surface); const own = faces?.find(f => f.surface.id === surface.id); if (!own) continue;
      const b = bounds([own.ring]); to = [(b.x1 - b.x0) / inches(1), (b.y1 - b.y0) / inches(1)]; center = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
    } else {
      const pan = drainFloor(job, surface), b = bounds([surface.outline]); if (floor && !pan) continue;
      to = fillOf(surface, pan); center = pan?.center ?? [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
    }
    const off = to.map((n, i) => Math.abs(n - from[i])), most = Math.max(...off), least = Math.min(...off), away = Math.max(...center.map((n, i) => Math.abs(n - layer.center[i]) - inches(off[i]) / 2));
    // A floor drawn for its pan always takes all of it. On a wall the same design can be a panel, on purpose smaller than the wall.
    if (most <= SAME || !floor && !rule && (away > 1 || !(least <= SAME && most <= ONE || most <= BOTH))) continue;
    out.push({ layer, surface, from: [...from], to, center, faces });
  }
  return out;
}

const size = (job: Job, s: [number, number]) => s.map(n => formatLength(inches(n), job.units).replace('≈ ', '')).join(' x ');
/** What is wrong with a surface because of it. */
export const misfitWords = (job: Job, s: Surface): string[] => misfits(job).filter(m => m.surface.id === s.id).map(m => `${m.layer.name} was drawn for ${size(job, m.from)}, and there is room for ${size(job, m.to)} now: it would be cut off or leave a strip bare. “Draw it again” under Setting fits it.`);

const letter = (code: string) => code.replace(/\d+$/, '');
/** The new drawing in the stones the old one has now. Pieces of one stone have letters such as O1 to O4, and how many there are changes with the size. */
function dressed(old: Drawn, fresh: InlayDesign, center: Point, materials: Material[]): { layer: Drawn; added: Material[] } {
  const has = new Map(old.stones.map(s => [s.code, s.material])), base = new Map(old.stones.map(s => [letter(s.code), s])), added: Material[] = [], stones: Record<string, string> = {}, cut: Drawn['stones'] = [];
  for (const [code, name] of Object.entries(fresh.stones)) {
    const like = has.has(code) ? { code, material: has.get(code)! } : base.get(letter(code));
    if (like) { stones[code] = old.design.stones[like.code] ?? name; cut.push({ ...like, code }); continue; }
    const m = inlayStone(name, [...materials, ...added]); if (!materials.includes(m) && !added.includes(m)) added.push(m);
    stones[code] = name; cut.push({ code, material: m.id } as Drawn['stones'][number]);
  }
  const next = { ...old, design: { ...fresh, stones }, center, stones: cut } as Drawn;
  return { layer: next.type === 'mosaic' ? { ...next, shades: next.shades.filter(s => s.code in stones) } : next, added };
}
/** The number of the way a drawing was made in. Older drawings do not say it. */
const wayOf = (d: InlayDesign): number | null => { const n = /^Way (\d+)$/.exec(d.request ?? '')?.[1]; return n ? +n : null; };

/** The job with every such drawing made again for the room there is now. */
export function refitted(job: Job): { job: Job; notes: string[] } {
  const all = misfits(job), notes: string[] = [], done = new Set<string>(); let now = job;
  const put = (old: Drawn, fresh: InlayDesign, center: Point) => { const { layer, added } = dressed(old, fresh, center, now.materials); now = { ...now, layers: now.layers.map(l => l.id === old.id ? layer : l), materials: [...now.materials, ...added] }; done.add(old.id); };
  for (const m of all) {
    if (done.has(m.layer.id)) continue;
    const id = m.layer.design.id, words = `${m.layer.name} on ${m.surface.name}`;
    try {
      if (m.faces) {
        const drawn = centerArt(CENTER_ART.find(r => r.id === id)!, m.faces);
        for (const d of drawn) { const old = now.layers.find((l): l is Drawn => isDrawing(l) && l.surface === d.surface.id && l.design.id === id); if (old) put(old, d.design, d.center); }
        notes.push(`${words.replace(/, [^,]* on .*/, '')}: drawn again on ${drawn.length} slopes.`); continue;
      }
      const fresh = FLOORS.has(id) ? floorArt(m.to.map(inches) as [number, number]).find(d => d.id === id)! : (() => {
        const g = MADE_ART.find(x => x.id === id)!, said = wayOf(m.layer.design), ways = waysOf(g);
        if (said === null && ways > 1 && JSON.stringify(madeArt(id, ...m.from).parts) !== JSON.stringify(m.layer.design.parts)) notes.push(`${m.layer.name}: this drawing is older than the app’s present one, or was changed by hand, so it may look different now.`);
        return madeArt(id, ...m.to, Math.min(said ?? 1, ways));
      })();
      put(m.layer, fresh, m.center); notes.push(`${words}: drawn again for ${size(job, m.to)}. Look for thin pieces before it is cut.`);
    } catch (e) { notes.push(`${words}: not drawn again. ${(e as Error).message}`); }
  }
  return { job: now, notes };
}
