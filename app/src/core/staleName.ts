// A design is called after what was laid when it got its name. When its tile is replaced, the name and the note for the customer can go on promising a tile, a pattern or a color that is no longer there.
import { colorSaid } from './looks.ts';
import type { FieldLayer, Job, Material } from './job.ts';
import { tilesOf } from './mix.ts';
import { colorGap } from './wear.ts';

/** Differences of color in CIE Lab: a word is taken to mean a tile that is nearer than the first, and to mean none any more when the nearest one left is further by the second. Our own choice. */
const MEANS = 24, FURTHER = 10;
/** Words of tile names and patterns that say nothing of one design. */
const BARE = new Set(['tile', 'tiles', 'wall', 'walls', 'floor', 'field', 'matte', 'glossy', 'gloss', 'mosaic', 'handcrafted', 'made', 'hand', 'running', 'bond', 'grid', 'random', 'with', 'square', 'inch', 'your', 'from']);
const words = (s: string): string[] => (s.toLowerCase().match(/[a-zà-ÿ]{4,}|red/g) ?? []).filter(w => !BARE.has(w)), stem = (w: string) => w.replace(/s$/, '');
const fields = (job: Job) => job.layers.filter((l): l is FieldLayer => l.type === 'field'), laid = (job: Job): Material[] => [...new Set(fields(job).flatMap(tilesOf))].flatMap(id => job.materials.find(m => m.id === id) ?? []);

/** What the name or the note of the open design still says though this change took it away, in words with the way to mend it. Null when nothing is wrong, or the same change gave it another name. */
export function staleName(was: Job, now: Job): string | null {
  const id = now.openChoice, own = now.choices?.find(c => c.id === id), old = was.choices?.find(c => c.id === id); if (!own || !old || was.openChoice !== id) return null;
  const left = laid(now), gone = laid(was).filter(m => !left.some(x => x.name === m.name)), shapes = (job: Job) => new Set(fields(job).flatMap(l => words(l.pattern.type)).map(stem)), still = shapes(now), lost = new Set([...shapes(was)].filter(w => !still.has(w)));
  if (!left.length || !gone.length && !lost.size) return null;
  const has = new Set(left.flatMap(m => words(m.name)).map(stem)), names = new Set(gone.flatMap(m => words(m.name)).map(stem).filter(w => !has.has(w))), near = (list: Material[], hex: string) => Math.min(Infinity, ...list.map(m => colorGap(m.color, hex)));
  const told = (w: string): boolean => {
    if (has.has(stem(w)) || still.has(stem(w))) return false; if (names.has(stem(w)) || lost.has(stem(w))) return true;
    const hex = colorSaid(w)?.color; if (!hex) return false; const before = near(gone, hex); return before < MEANS && near(left, hex) > before + FURTHER;
  };
  const said = (['name', 'note'] as const).flatMap(k => { const found = own[k] === old[k] ? [...new Set(words(own[k]).filter(told))] : []; return found.length ? [{ k, found }] : []; }); if (!said.length) return null;
  const quoted = (k: 'name' | 'note') => `${k} “${own[k].length > 90 ? `${own[k].slice(0, 88).trimEnd()}…` : own[k]}”`;
  return `THE CUSTOMER READS WHAT IS GONE: the ${said.map(s => `${quoted(s.k)} still says ${s.found.join(', ')}`).join('; the ')}. Give this design new words: choices with "change": [{"choice": "${own.id}", ${said.map(s => `"${s.k}": "…"`).join(', ')}}].`;
}
