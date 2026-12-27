// What the room before the eyes is made of just now: its tile, grout and metal, by the names a customer hears in a shop. Beside the steps in Watch.tsx.
import { familyOf, type Family } from '../core/fixtures.ts';
import { cutFrom, type Job, type Material } from '../core/job.ts';
import { shopName } from './WatchStory.ts';

const METAL: Record<Family, [string, string]> = { chrome: ['Chrome', '#c9ced2'], nickel: ['Nickel', '#b3aa9c'], brass: ['Brass', '#b98f45'], bronze: ['Dark bronze', '#4a3a2d'], black: ['Black metal', '#1a1b1c'], white: ['White metal', '#f2f2f0'] };
/** At most so many kinds of tile, the one on most walls first. The same color in two sizes is one. */
const MOST = 6;
/** A catalog name says series, finish, color and size, or product, number and color for a grout. */
export function shortName(m: Material): [string, string] {
  const p = m.name.split(', '); if (m.type === 'grout') { const c = p.find(x => /^#/.test(x)); return [c ? c.replace(/^#\S+\s+/, '') : p[0].replace(/ grout$/i, ''), 'Grout']; }
  const { series, color } = shopName(m); return color ? [color, series] : [series, ''];
}
export function madeOf(job: Job): { name: string; of: string; color: string }[] {
  const uses = new Map<string, number>(), grouts = new Map<string, number>(), add = (to: Map<string, number>, id: string | null | undefined, n = 1) => { if (id) to.set(id, (to.get(id) ?? 0) + n); };
  for (const l of job.layers) { for (const id of cutFrom(l)) add(uses, id, l.type === 'field' && l.material === id ? 5 : 1); if ('grout' in l) add(grouts, l.grout); }
  const most = (of: Map<string, number>, n: number) => [...of].sort((a, b) => b[1] - a[1]).map(([id]) => job.materials.find(m => m.id === id)).filter(m => m !== undefined).filter((m, i, all) => all.findIndex(x => shortName(x).join() === shortName(m).join()) === i).slice(0, n).map(m => { const [name, of] = shortName(m); return { name, of, color: m.color }; });
  const fits = job.things.length ? job.parts.map(p => familyOf(p.name)).find(f => f !== null) : null;
  return [...most(uses, MOST), ...most(grouts, 2), ...fits ? [{ name: METAL[fits][0], of: 'Fittings', color: METAL[fits][1] }] : []];
}
export default function WatchMade({ job }: { job: Job | null }) {
  const all = job ? madeOf(job) : []; if (!all.length) return null;
  return <section className="made" aria-label="What it is made of"><h2>Made of</h2><ul>{all.map((m, i) => <li key={`${m.of} ${m.name} ${i}`}><i style={{ background: m.color }} /><b>{m.name}</b>{m.of && <small>{m.of}</small>}</li>)}</ul></section>;
}
