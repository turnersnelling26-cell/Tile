// Names a change in a few plain words, for Undo and the list of earlier versions: "Tile on Back wall", "Grout", "Size of Shower floor". `changes.ts` says the same change
// in full, with what it was before.
import { describeChanges } from './changes.ts';
import { bounds } from './geometry.ts';
import type { Job, Layer, Surface } from './job.ts';

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
const listed = (w: string[]) => w.length < 2 ? w.join('') : `${w.slice(0, -1).join(', ')} and ${w.at(-1)}`;
const FIELD_WORDS: Record<string, string> = { material: 'Tile', mix: 'Mix of tile', soldAs: 'Tile', swaps: 'Single tiles', turns: 'Turned tiles', kept: 'Edge along tiles', pattern: 'Pattern', grout: 'Grout', mortar: 'Mortar', bed: 'Mortar', joint: 'Grout joints', edgeJoint: 'Edge gap', trim: 'Trim', groutRecess: 'Grout', origin: 'Place of the tile', rotationDeg: 'Turn of the tile', region: 'Area of the tile' };
const DRAWN_WORDS: Record<string, string> = { center: 'Place', scale: 'Size', rotationDeg: 'Turn', grout: 'Grout', mortar: 'Mortar', bed: 'Mortar', stones: 'Stones', shades: 'Stones', design: 'Drawing', region: 'Area', inset: 'Place', width: 'Width', fill: 'Tile or drawing', strip: 'Place' };
const SURFACE_WORDS: Record<string, string> = { outline: 'Size', place: 'Place', edges: 'Edges', movementJoints: 'Movement joints', waterproofing: 'Waterproofing', substrate: 'What is behind the tile', openings: 'Openings', color: 'Bare color', name: 'Name' };
const JOB_WORDS: [keyof Job, string][] = [['access', 'Accessible bathroom'], ['stock', 'Stone on hand'], ['onHand', 'Tile on hand'], ['build', 'Build-up behind the tile'], ['parts', 'Products'], ['heat', 'Floor warming'], ['prep', 'Floor under the tile'], ['entry', 'Entrance without a curb'], ['stairs', 'Steps'], ['tearout', 'Taking out the old'], ['glass', 'Glass made to measure'], ['things', 'Things in the room'], ['lighting', 'Light'], ['room', 'Room around the job'], ['views', 'Views'], ['pictures', 'Pictures'], ['plan', 'Work plan'],
  ['offer', 'Estimate and proposal'], ['orders', 'Change orders'], ['bills', 'Invoices'], ['supply', 'Orders to suppliers'], ['spent', 'Hours and receipts'], ['approvals', 'Approval'], ['site', 'Site record'], ['scans', 'Sizes from a scan'], ['clay', 'Tiles made in clay'], ['rules', 'Limits'], ['client', 'Client'], ['notes', 'Notes'], ['name', 'Job name'], ['units', 'Units'], ['currency', 'Currency']];
const KIND: Record<Layer['type'], string> = { field: 'Tile', border: 'Border', inlay: 'Inlay', mosaic: 'Mosaic' };

/** What was done between two states of a job, most telling first; empty where nothing differs that has a name. */
export function changeParts(before: Job, after: Job): string[] {
  if (!same([before.choices?.map(c => c.id), before.openChoice], [after.choices?.map(c => c.id), after.openChoice])) return [(after.choices?.length ?? 0) > (before.choices?.length ?? 0) ? 'Another design added' : (after.choices?.length ?? 0) < (before.choices?.length ?? 0) ? 'Design taken out' : 'Another design opened'];
  // The same thing done on several surfaces is said once, with all of them.
  const on = new Map<string, string[]>(), say = (what: string, where = '') => { const all = on.get(what) ?? []; on.set(what, where && !all.includes(where) ? [...all, where] : all); };
  const name = (job: Job, id: string) => job.surfaces.find(s => s.id === id)?.name ?? '', by = <T extends { id: string }>(all: T[]) => new Map(all.map(x => [x.id, x])), were = by<Surface>(before.surfaces), are = by<Surface>(after.surfaces);
  for (const s of after.surfaces) if (!were.has(s.id)) say('Added', s.name);
  for (const s of before.surfaces) if (!are.has(s.id)) say('Removed', s.name);
  const was = by<Layer>(before.layers), now = by<Layer>(after.layers);
  for (const l of after.layers) {
    const old = was.get(l.id), where = name(after, l.surface);
    if (!old) { if (were.has(l.surface)) say(KIND[l.type], where); continue; }
    if (old === l || same(old, l)) continue;
    if (l.type === 'field') for (const k of Object.keys(FIELD_WORDS)) { if (!same((old as never)[k], (l as never)[k])) say(FIELD_WORDS[k], where); }
    else for (const k of Object.keys(DRAWN_WORDS)) if (!same((old as never)[k], (l as never)[k])) say(`${DRAWN_WORDS[k]} of ${l.name}`);
  }
  for (const l of before.layers) if (!now.has(l.id) && are.has(l.surface) && !after.layers.some(x => x.surface === l.surface && !was.has(x.id))) say(`${KIND[l.type]} removed`, name(before, l.surface));
  for (const s of after.surfaces) {
    const old = were.get(s.id); if (!old || old === s) continue;
    for (const k of Object.keys(SURFACE_WORDS)) if (!same((old as never)[k], (s as never)[k])) {
      if (k !== 'openings') { say(SURFACE_WORDS[k], s.name); continue; }
      for (const o of s.openings) { const x = old.openings.find(y => y.id === o.id); if (!x) say(`${o.name} added`, s.name); else if (!same(x, o)) { const [a, b] = [x, o].map(y => bounds([y.outline])); say(`${o.name} ${Math.abs(a.x1 - a.x0 - b.x1 + b.x0) + Math.abs(a.y1 - a.y0 - b.y1 + b.y0) < 0.1 && !same(x.outline, o.outline) ? 'moved' : 'changed'}`, s.name); } }
      for (const o of old.openings) if (!s.openings.some(y => y.id === o.id)) say(`${o.name} removed`, s.name);
    }
  }
  // A material that only came along with its tile is not worth a word of its own.
  for (const m of after.materials) { const x = before.materials.find(y => y.id === m.id); if (x && !same(x, m)) say(`Details of ${m.name}`); }
  for (const [k, words] of JOB_WORDS) if (!same(before[k], after[k])) say(words);
  const few = (w: string[]) => w.length > 3 ? `${w.length} surfaces` : listed(w);
  const out = [...on].map(([what, where]) => !where.length ? what : what === 'Added' || what === 'Removed' ? `${few(where)} ${what.toLowerCase()}` : `${what} on ${few(where)}`.replace(/^(Size|Place|Name|Bare color|Edges) on /, '$1 of '));
  if (out.length) return out;
  const [full] = describeChanges(before, after); return full ? [full.length > 60 ? full.split(':')[0] : full] : [];
}
/** The same in one short line. */
export function changeWords(before: Job, after: Job): string {
  const all = changeParts(before, after); if (all.length < 3) return listed(all.map((w, i) => i && !/^[A-Z]{2}/.test(w) ? w[0].toLowerCase() + w.slice(1) : w));
  return `${all[0]}, and ${all.length - 1} more changes`;
}
