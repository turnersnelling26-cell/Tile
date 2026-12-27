// What goes with the tile that is open in the catalog: floor, niche, trim, grout, metal and similar tile, each in our own likeness with its reason, and in the job with one press. The judgment is in core/goesWith.ts.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Item, Product } from '../core/catalog.ts';
import { FAMILIES, FAMILY_COLORS } from '../core/fixtures.ts';
import { AT, type At, type Role } from '../core/goesWith.ts';
import type { Job } from '../core/job.ts';
import { asMaterial, calledSize, itemName, tileSeries, useProduct, type Catalog } from '../core/products.ts';
import type { Answer, Ask, Ref, Round } from './GoesWithWorker.ts';
import { Laid, laidPaths } from './LaidPicture.tsx';
import { sampleOf } from './likeness.ts';
import { ProductArt } from './ProductArt.tsx';
import './goes-with.css';

const GROUPS: { name: string; roles: Role[] }[] = [{ name: 'Floor', roles: ['floor', 'pan'] }, { name: 'Niche and accent', roles: ['niche', 'wall', 'curb'] }, { name: 'Trim', roles: ['trim', 'edge'] }, { name: 'Grout', roles: ['grout'] }];
const PLACE: Record<Role, string> = { pan: 'Shower floor', floor: 'Bathroom floor', niche: 'Niche', curb: 'Curb', wall: 'Quiet second wall', trim: 'Trim', edge: 'Metal edge', grout: 'Grout' };
const OUTDOORS: Partial<Record<Role, string>> = { floor: 'Beside it on the ground', wall: 'Wall outdoors' };
const cap = (s: string) => s && s[0].toUpperCase() + s.slice(1);
/** Only what the answer is made of: the rest of the catalog would be copied for nothing. */
const NEEDED = ['tile', 'mosaic', 'tile-trim', 'edge-profile', 'grout'];
const mix = (p: string, q: string, by: number) => '#' + [1, 3, 5].map(i => Math.round(parseInt(p.slice(i, i + 2), 16) * (1 - by) + parseInt(q.slice(i, i + 2), 16) * by).toString(16).padStart(2, '0')).join('');

/** Kept while the app is open, so that a tile opened again answers at once. */
let worker: Worker | null = null, sent: Catalog | null = null, asked = 0;
const had = new Map<string, Round>();
function ask(catalog: Catalog, lead: Ref, at: At | null, done: (a: Answer) => void): () => void {
  const n = ++asked, w = worker ??= new Worker(new URL('./GoesWithWorker.ts', import.meta.url), { type: 'module' });
  const hear = ({ data }: MessageEvent<Answer>) => { if (data.n === n) done(data); }, broke = (e: ErrorEvent) => { worker = sent = null; done({ n, failed: e.message || 'It could not be worked out.' }); };
  w.addEventListener('message', hear); w.addEventListener('error', broke);
  w.postMessage({ n, lead, at, ...sent !== catalog && { catalog: { ...catalog, products: catalog.products.filter(p => NEEDED.includes(p.kind)) } } } satisfies Ask); sent = catalog;
  return () => { w.removeEventListener('message', hear); w.removeEventListener('error', broke); };
}

/** Laid in its grout, as the pickers show it. */
function Tiled({ catalog, job, p, i, grout }: { catalog: Catalog; job: Job; p: Product; i: Item; grout?: string }) {
  const m = useMemo(() => { try { return asMaterial(catalog, p, i, 'shown'); } catch { return null; } }, [catalog, p, i]);
  const laid = useMemo(() => { const s = m && sampleOf({ ...job, layers: [] }, m); return s && laidPaths(s.job, s.layer); }, [m]);
  return laid && m ? <Laid {...laid} grout={grout ?? mix(m.color, '#b7aea7', 0.45)} /> : <ProductArt p={p} items={[i]} />;
}
/** Grout in its joints, between the tile it is for: alone no color of grout can be judged. */
const Joints = ({ tile, grout }: { tile: string; grout: string }) => <svg className="laid" viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="160" height="100" fill={grout} />{[[-38, 0], [44, 0], [126, 0], [-79, 1], [3, 1], [85, 1]].map(([x, r]) => <rect key={`${x}/${r}`} x={x} y={r ? 54 : -30} width="76" height="78" rx="1" fill={tile} />)}</svg>;

export function GoesWith({ catalog, job, p, i, onEdit, onOpen, onClose }: { catalog: Catalog; job: Job; p: Product; i: Item; onEdit: (patch: Partial<Job>) => void; /** Opens another tile, and what goes with that. */ onOpen: (p: Product, i: Item) => void; onClose: () => void }) {
  const lead: Ref = { p: p.id, n: p.items.indexOf(i) }, own = `${lead.p}/${lead.n}`, [at, setAt] = useState<At | null>(null), key = `${own}/${at ?? ''}`, [got, setGot] = useState<{ key: string; round: Round } | null>(null), [failed, setFailed] = useState(''), [drawn, setDrawn] = useState(0), [message, setMessage] = useState(''), top = useRef<HTMLHeadingElement>(null);
  const round = got && got.key.startsWith(`${own}/`) ? got.round : null, busy = got?.key !== key;
  useEffect(() => { setAt(null); setMessage(''); setDrawn(0); top.current?.focus(); top.current?.closest('.goes')?.scrollTo(0, 0); }, [own]);
  useEffect(() => { had.clear(); }, [catalog]);
  useEffect(() => {
    const kept = had.get(key); setFailed(''); if (kept) { setGot({ key, round: kept }); return; }
    return ask(catalog, lead, at, a => { if ('failed' in a) return setFailed(a.failed); had.set(key, a.round); setGot({ key, round: a.round }); });
  }, [catalog, key]);
  // The pictures come one after the other, so that the page answers from the first moment.
  useEffect(() => { if (!round || drawn > 24) return; const t = setTimeout(() => setDrawn(drawn + 1), 12); return () => clearTimeout(t); }, [round, drawn]);
  const find = (r: Ref) => { const p = catalog.products.find(p => p.id === r.p); return p && p.items[r.n] ? { p, i: p.items[r.n] } : null; };
  const inJob = (p: Product, i: Item) => job.materials.some(m => m.product === p.id && (m.sku ?? '') === (i.sku ?? '') && m.name === itemName(p, i)) || job.parts.some(x => x.product === p.id && x.sku === (i.sku ?? ''));
  const add = (p: Product, i: Item) => { try { const made = useProduct(job, catalog, p, i); onEdit({ materials: made.job.materials, parts: made.job.parts }); setMessage(`${tileSeries(p)}, ${i.name} is in this job.`); } catch (e) { setMessage((e as Error).message); } };
  const nameOf = (p: Product, i: Item) => p.kind === 'grout' ? i.name.split(', ')[0] : p.kind === 'edge-profile' ? `${tileSeries(p)}, ${i.name.split(', ')[0].replace(/ anodized aluminum/i, '')}` : [...new Set([tileSeries(p), i.name.split(', ')[0]])].join(', '), sizeOf = (p: Product, i: Item) => p.kind === 'edge-profile' ? i.name.split(', ')[1] ?? '' : p.kind === 'grout' ? tileSeries(p) : calledSize(i) ?? i.name.split(', ').slice(1).join(', ');
  const put = (p: Product, i: Item, main = false) => inJob(p, i) ? <span className="in" aria-label={`${nameOf(p, i)} is in this job`}>In this job</span> : <button className={main ? 'main' : undefined} aria-label={`Add ${nameOf(p, i)} to this job`} onClick={() => add(p, i)}>{main ? 'Add to this job' : 'Add'}</button>;
  let nth = 0;
  const card = (r: Ref & { color: string | null; guessed: boolean; why: string }, label: string) => {
    const x = find(r); if (!x) return null; const tile = x.p.kind === 'tile' || x.p.kind === 'mosaic', ready = nth++ < drawn, name = nameOf(x.p, x.i);
    const picture = !ready ? <span className="laid" /> : tile ? <Tiled catalog={catalog} job={job} {...x} /> : x.p.kind === 'grout' ? <Joints tile={round!.color} grout={r.color ?? '#b7aea7'} /> : <ProductArt p={x.p} items={[x.p.kind === 'tile-trim' ? { ...x.i, color: x.i.color ?? round!.color } : x.i]} />;
    return <li key={`${label}/${r.p}/${r.n}`}>
      {tile ? <button className="picture" aria-label={`${name}: see what goes with it`} title="See what goes with this one" onClick={() => onOpen(x.p, x.i)}>{picture}</button> : <div className="picture">{picture}</div>}
      <div className="words"><small>{label}</small><b>{name}</b><small>{[x.p.maker.replace('Custom Building Products', 'Custom'), sizeOf(x.p, x.i)].filter(Boolean).join(' · ')}</small><p>{cap(r.why)}{/[.!]$/.test(r.why) ? '' : '.'}{r.guessed && ' Its color is guessed from its name.'}</p></div>
      {put(x.p, x.i)}
    </li>;
  };
  const place = (r: Role) => (round?.at === 'outdoors' && OUTDOORS[r]) || ((round?.at === 'floor' || round?.at === 'shower floor') && r === 'wall' ? 'Wall tile' : PLACE[r]), groups = round ? GROUPS.map(g => ({ ...g, name: g.name === 'Niche and accent' && (round.at === 'wall' || round.at === 'floor' || round.at === 'shower floor' || round.at === 'outdoors') ? 'Walls' : g.name, all: g.roles.flatMap(r => round.mates.filter(m => m.role === r)) })) : [];
  const warn = round?.warnings[0]?.startsWith('NOT FOR') ? [cap(round.warnings[0].toLowerCase()), ...round.warnings.slice(1)] : round?.warnings ?? [];
  return <section className="goes" aria-label="What goes with it" aria-busy={busy && !failed}>
    <button className="bare" onClick={onClose}>← All tile</button>
    <header><div className="picture"><Tiled catalog={catalog} job={job} p={p} i={i} /></div>
      <div><small>What goes with it</small><h2 tabIndex={-1} ref={top}>{nameOf(p, i)}</h2><p>{[p.maker, sizeOf(p, i)].filter(Boolean).join(' · ')}</p>
        {round && round.may.length > 1 && <div className="where" role="group" aria-label="Where it goes">{round.may.map(k => <button key={k} aria-pressed={round.at === k} onClick={() => setAt(k)}>{cap(AT[k])}</button>)}</div>}
        {put(p, i, true)}</div></header>
    <p role="status" className="hint">{message || (busy && !failed ? 'Looking through the catalog …' : '')}</p>
    {failed && <p className="problem" role="alert">{failed}</p>}
    {round && <>
      {round.mates.some(m => m.other) && <p className="hint">Cards marked “second set” belong together: another direction for the whole room.</p>}
      {groups.filter(g => g.all.length).map(g => <section key={g.name} aria-label={g.name}><h3>{g.name}</h3><ul>{g.all.map(m => card(m, m.other ? `${place(m.role)}, second set` : place(m.role)))}</ul></section>)}
      <section aria-label="Metal"><h3>Metal</h3><ul className="metals">{round.metals.map((m, n) => <li key={m.family}><i style={{ background: FAMILY_COLORS[m.family] }} /><div className="words"><small>{n ? 'Or' : 'First'}</small><b>{FAMILIES[m.family]}</b><p>{cap(m.why)}.</p></div></li>)}</ul></section>
      {round.similar.length > 0 && <section aria-label="Similar tile"><h3>Similar tile</h3><ul>{round.similar.map(s => card(s, ''))}</ul></section>}
      {(warn.length > 0 || round.none.length > 0) && <section aria-label="Good to know"><h3>Good to know</h3><ul className="notes">{[...warn, ...round.none].map(w => <li key={w}>{w.replace(/\{"product".*\}/, 'it is sold as a product of its own')}</li>)}</ul></section>}
      <p className="hint">Our own judgment, drawn in our own likeness. Hold real samples together before ordering.</p>
    </>}
  </section>;
}
