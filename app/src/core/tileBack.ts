// Puts back the tile that some surfaces had in an earlier version, while all the rest of the job stays: “keep the wall, but give me the floor of before”.
import { covers } from './compose.ts';
import { newId, type Job, type Layer, type Recipe } from './job.ts';

const nameList = (all: string[]): string => all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`;
/** Every value of a layer or recipe that names a material, given another name. Its own id, its surface and its words are left alone. */
function renamed<T>(x: T, to: ReadonlyMap<string, string>, key = ''): T {
  if (typeof x === 'string') return (/^(id|surface|surfaces|along|name|where|tone|turn)$/.test(key) ? x : to.get(x) ?? x) as T;
  if (Array.isArray(x)) return x.map(v => renamed(v, to, key)) as T;
  return x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, renamed(v, to, k)])) as T : x;
}
/** Material ids that a layer or recipe names. */
function names(x: unknown, out: Set<string>, key = ''): Set<string> {
  if (typeof x === 'string') { if (!/^(id|surface|surfaces|along|name|where|tone|turn)$/.test(key)) out.add(x); } else if (Array.isArray(x)) for (const v of x) names(v, out, key); else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) names(v, out, k);
  return out;
}
/** The job with the layers those surfaces had in `old`. Sizes, openings, trim, fixtures and build-up stay as they are now. Throws, in words for whoever asked, where that cannot be done. */
export function tileBack(now: Job, old: Job, ids: string[]): { job: Job; said: string[] } {
  const wanted = new Set(ids), said: string[] = [];
  for (const id of wanted) { if (!now.surfaces.some(s => s.id === id)) throw new Error(`There is no surface “${id}” in the job now. There is: ${now.surfaces.map(s => s.id).join(', ')}.`); if (!old.surfaces.some(s => s.id === id)) throw new Error(`“${id}” was not there yet in that version. Take a later one, or lay its tile anew.`); }
  const on = (job: Job) => job.layers.filter(l => wanted.has(l.surface)), painted = [now, old].some(job => job.prints?.some(p => p.layers.some(id => on(job).some(l => l.id === id)))); if (painted) throw new Error('A picture is painted on the tile there, now or in that version. Go back to the whole version instead, without “surfaces”.');
  const before = on(old); if (JSON.stringify(before) === JSON.stringify(on(now)) && [...names(before, new Set())].every(id => JSON.stringify(old.materials.find(m => m.id === id)) === JSON.stringify(now.materials.find(m => m.id === id)))) throw new Error(`The tile on ${nameList([...wanted])} is the same in that version, so nothing was put back.`);
  const recipes = old.composed ?? [], whole = recipes.filter(r => covers(r).every(id => wanted.has(id))), part = recipes.filter(r => !whole.includes(r) && covers(r).some(id => wanted.has(id)));
  // A material that is gone comes back; one that was changed since comes back beside the one of now, for other surfaces use that.
  const materials = [...now.materials], to = new Map<string, string>(), used = names([before, whole], new Set());
  for (const m of old.materials) {
    if (!used.has(m.id)) continue; const here = materials.find(x => x.id === m.id);
    if (!here) materials.push(m);
    else if (JSON.stringify(here) !== JSON.stringify(m)) { const same = materials.find(x => JSON.stringify({ ...x, id: '' }) === JSON.stringify({ ...m, id: '' })), id = same?.id ?? newId(m.id, materials.map(x => x.id)); to.set(m.id, id); if (!same) materials.push({ ...m, id }); }
  }
  const rest = now.layers.filter(l => !wanted.has(l.surface)), taken = rest.map(l => l.id), back = before.map((l): Layer => { const id = taken.includes(l.id) ? newId(l.id, taken) : l.id; taken.push(id); return { ...renamed(l, to), id }; });
  const kept = (now.composed ?? []).flatMap((r): Recipe[] => { const surfaces = r.surfaces.filter(id => !wanted.has(id)), { along, ...more } = r, beside = along?.filter(id => !wanted.has(id)); return !surfaces.length ? [] : [{ ...more, surfaces, ...beside?.length ? { along: beside } : {} }]; }), composed = [...kept, ...whole.map(r => renamed(r, to))];
  const { composed: _, ...bare } = now;
  if (part.length) said.push(`What was composed there in one picture with ${nameList([...new Set(part.flatMap(covers))].filter(id => !wanted.has(id)))} came back tile by tile, but without its recipe: name those surfaces too, or compose it anew to change it.`);
  const resized = [...wanted].filter(id => { const of = (j: Job) => { const s = j.surfaces.find(s => s.id === id)!; return JSON.stringify([s.outline, s.openings.map(o => o.outline)]); }; return of(now) !== of(old); }); if (resized.length) said.push(`${nameList(resized)}: size or openings were changed since that version and stay as they are now, so look at the cuts.`);
  if (now.build && before.length) said.push('Run build_up without choices: mortar, trowel and trim may be others under this tile.');
  return { job: { ...bare, materials, layers: [...rest, ...back], ...composed.length ? { composed } : {} } as Job, said };
}
