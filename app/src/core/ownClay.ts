// Painted or printed tile that the user also forms from their own clay (the material says so, with a fired shrinkage test): how large to form it, and what that means for picture and kiln.
import { growth } from '../make/clay.ts';
import type { Job, Material, Print } from './job.ts';
import { layersOf, together } from './prints.ts';

export type OwnClay = { material: Material; /** How many times larger wet: along the way the clay is rolled, and across. Null while the test is not measured. */ scale: [number, number] | null };
/** The tile of a print that is made from the user's own clay, each kind once. */
export const ownClay = (job: Job, p: Print): OwnClay[] => [...new Set(together(job, p).flatMap(q => layersOf(job, q)).map(l => l.material))].flatMap(id => { const m = job.materials.find(m => m.id === id); return m?.clay ? [{ material: m, scale: growth(m) }] : []; });
const mm = (n: number) => `${+n.toFixed(1)} mm`, percent = (n: number) => `${+(n * 100).toFixed(1)}%`;
/** What to form and to mind, in sentences; empty when no tile is made from own clay. In millimetres, as everywhere the app speaks of wet clay. */
export function clayWords(job: Job, p: Print): string[] {
  return ownClay(job, p).flatMap(({ material: m, scale }) => {
    if (!scale) return [`${m.name} is made from your own clay, and how much it shrinks is not measured yet: type the test under Materials. Until then the size to form it at is not known.`];
    const [w, h] = m.size, [along, across] = scale, thick = m.thickness * (along + across) / 2;
    return [`${m.name}, from your own clay: form it ${mm(w * along)} x ${mm(h * across)} and ${mm(thick)} thick, its width along the way you rolled the clay, so that it is ${mm(w)} x ${mm(h)} x ${mm(m.thickness)} after the last firing. By your own test it shrinks ${percent(1 - 1 / along)} along and ${percent(1 - 1 / across)} across; the thickness is taken from the middle of the two.`,
      `Sheets and files show the picture at its size after firing. For clay that has not shrunk yet, enlarge them to ${percent(along)}${Math.abs(along - across) < 5e-4 ? '' : ` along and ${percent(across)} across`}; on tile that was fired once, hold a sheet against one tile first.`,
      'Raw clay needs a firing of its own before the color, unless you paint and fire it once. Put every firing in the list. Tiles on a shelf are counted as large as they are wet, so a load is never planned too full.'];
  });
}
