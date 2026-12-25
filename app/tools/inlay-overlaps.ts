// Looks for a fault of the inlay engine in the designs of the library: ground laid over a piece, which two sheets of stone cannot both fill. Designs with `sure: 1` avoid it.
// Changes nothing. node tools/inlay-overlaps.ts [scale ...]      1 when left out, the size they are drawn at
import { readdirSync, readFileSync } from 'node:fs';
import { area, bounds, intersect } from '../src/core/geometry.ts';
import { placeInlay } from '../src/core/inlay.ts';
import { readDesigns } from '../src/core/inlayDesign.ts';
import { newInlay } from '../src/core/starter.ts';
import { MM_PER_IN } from '../src/core/units.ts';

const folder = new URL('../../inlay/designs/', import.meta.url), scales = process.argv.slice(2).map(Number).filter(n => n > 0);
let looked = 0, found = 0;
for (const batch of readdirSync(folder).filter(n => n.startsWith('batch-')).sort()) for (const design of readDesigns(readFileSync(new URL(`${batch}/candidates.json`, folder), 'utf8'))) for (const scale of scales.length ? scales : [1]) {
  const { pieces } = placeInlay({ ...newInlay('p', 'p', 's', design, [0, 0], [1e6, 1e6], [], '').layer, scale }), box = pieces.map(p => bounds([p.shape.outer])); looked++;
  let most = 0, sum = 0, which = '';
  pieces.forEach((p, i) => { for (let j = i + 1; j < pieces.length; j++) { const a = box[i], b = box[j]; if (a.x0 > b.x1 || b.x0 > a.x1 || a.y0 > b.y1 || b.y0 > a.y1) continue; const n = area(intersect([p.shape], [pieces[j].shape])) / MM_PER_IN ** 2; sum += n; if (n > most) { most = n; which = `${p.id} and ${pieces[j].id}`; } } });
  if (most > 0.01) { found++; console.log(`${batch} ${design.id} at ${scale}: ${sum.toFixed(2)} sq in lie double, the most ${most.toFixed(2)} (${which})`); }
}
console.log(`${looked} looked at, ${found} with stone that lies double.`);
