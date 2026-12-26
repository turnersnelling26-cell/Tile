// Other stones for a design that is laid already: "the flowers white, the ground darker", without drawing it again.
import { ArtError } from './artShelf.ts';
import { borderStones } from './borderDesign.ts';
import { MAT } from './inlay-engine.js';
import { stoneCodes } from './inlayDesign.ts';
import { cutFrom, isDrawing, isTile, type InlayLayer, type Job, type Layer, type Material } from './job.ts';
import { inlayStone } from './starter.ts';

type Used = { /** Letters of the drawing cut from it. */ codes: string[]; /** Its name in the drawing. */ stone: string; material: Material; ground: boolean };
/** The drawings a layer repeats, with the stone it takes for every letter. Null for tile. */
function artOf(l: Layer): { stones: InlayLayer['stones']; names: Map<string, string>; ground: string } | null {
  if (isDrawing(l)) return { stones: l.stones, names: new Map(stoneCodes(l.design).map(c => [c, l.design.stones[c]])), ground: l.design.stones[l.design.ground] };
  if (l.type === 'border' && l.fill.type === 'inlay') { const d = l.fill.design; return { stones: l.fill.stones, names: borderStones(d), ground: d.repeat.stones[d.repeat.ground] }; }
  return null;
}
/** What a design is cut from: letters of one stone and one material together, the ground first. */
export function stonesUsed(job: Job, l: Layer): Used[] {
  const art = artOf(l); if (!art) return [];
  const all = [...Map.groupBy(art.stones, s => `${art.names.get(s.code)}/${s.material}`).values()].map(of => ({ codes: of.map(s => s.code), stone: art.names.get(of[0].code)!, material: job.materials.find(m => m.id === of[0].material)!, ground: art.names.get(of[0].code) === art.ground }));
  return all.sort((a, b) => Number(b.ground) - Number(a.ground));
}
const plain = (s: string) => s.trim().toLowerCase();
/** The line an LLM reads to know what it can change. */
export const stoneWords = (job: Job, l: Layer): string => `Cut from: ${stonesUsed(job, l).map(u => `${u.stone} (${u.material.name}${u.ground ? ', the ground' : ''})`).join(', ')}. Change any of them with “stones”.`;

/** Swaps stones by the name they have now. What takes their place is a stone the drawings know, or a tile or stone of the job. */
export function restone(job: Job, id: string, swaps: Record<string, string>): { job: Job; said: string[] } {
  const layer = job.layers.find(l => l.id === id), used = layer ? stonesUsed(job, layer) : [], said: string[] = [];
  if (!layer || !used.length) throw new ArtError(`“${id}” is not an inlay, mosaic or drawn border.`);
  const names = Object.keys(MAT), from = new Map<string, { name: string | null; material: Material }>(), fresh: Material[] = [];
  for (const [was, now] of Object.entries(swaps)) {
    const hit = used.filter(u => plain(was) === 'ground' ? u.ground : [u.stone, u.material.name, u.material.id].some(x => plain(x) === plain(was)) || u.codes.includes(was.trim()));
    if (!hit.length) throw new ArtError(`Nothing in ${layer.name} is cut from “${was}”. It uses ${used.map(u => `${u.stone} (${u.material.name}${u.ground ? ', ground' : ''})`).join(', ')}.`);
    const name = names.find(n => plain(n) === plain(now) || plain(MAT[n].n) === plain(now)) ?? null, own = name ? undefined : job.materials.find(m => m.id === now.trim() && isTile(m));
    if (!name && !own) throw new ArtError(`There is no stone called “${now}”. The stones are ${names.map(n => `${n} (${MAT[n].n})`).join(', ')}, or the id of a tile or stone of this job.`);
    const material = own ?? inlayStone(name!, [...job.materials, ...fresh]); if (!job.materials.includes(material) && !fresh.includes(material)) fresh.push(material);
    // A single letter changes alone; a stone changes wherever it is used.
    for (const u of hit) for (const c of u.codes.includes(was.trim()) && u.stone !== was.trim() ? [was.trim()] : u.codes) from.set(c, { name, material });
    said.push(`${hit.map(u => u.material.name).join(' and ')}: now ${material.name}.`);
  }
  const rename = (stones: Record<string, string>) => Object.fromEntries(Object.entries(stones).map(([c, n]) => [c, from.get(c)?.name ?? n])), put = (list: InlayLayer['stones']) => list.map(s => from.has(s.code) ? { ...s, material: from.get(s.code)!.material.id } : s);
  const next: Layer = isDrawing(layer) ? { ...layer, design: { ...layer.design, stones: rename(layer.design.stones) }, stones: put(layer.stones), ...layer.type === 'mosaic' ? { shades: layer.shades.filter(s => !from.has(s.code)) } : {} } as Layer
    : layer.type === 'border' && layer.fill.type === 'inlay' ? { ...layer, fill: { ...layer.fill, stones: put(layer.fill.stones), design: (d => ({ ...d, repeat: { ...d.repeat, stones: rename(d.repeat.stones) }, corner: d.corner && { ...d.corner, stones: rename(d.corner.stones) }, turn: d.turn && { ...d.turn, stones: rename(d.turn.stones) } }))(layer.fill.design) } } : layer;
  const layers = job.layers.map(l => l === layer ? next : l), left = new Set(layers.flatMap(cutFrom)), gone = new Set(used.map(u => u.material.id));
  // Stand-in stones nobody put a price or a product to go with their last piece.
  const out = { ...job, layers, materials: [...job.materials.filter(m => !gone.has(m.id) || left.has(m.id) || !m.id.startsWith('stone-') || m.price || m.product || job.stock.some(x => x.material === m.id) || job.onHand.some(x => x.material === m.id)), ...fresh] };
  const after = stonesUsed(out, next), ground = after.find(u => u.ground), old = new Set(used.filter(u => u.ground).flatMap(u => u.codes));
  if (ground && after.some(u => u.material.id === ground.material.id && u.codes.some(c => !old.has(c)))) said.push('Part of the drawing now has the stone of its ground, so only the joints show it there.');
  else if (ground) for (const u of after) if (!u.ground && apart(u.material.color, ground.material.color) < 40) said.push(`${u.material.name} is close in color to the ground (${ground.material.name}): from across a room that part may not stand out.`);
  return { job: out, said };
}
const apart = (a: string, b: string) => Math.hypot(...[1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)));
