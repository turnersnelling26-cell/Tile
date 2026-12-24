// Choosing tile, pattern and grout from pictures, under the drawing or the 3D view. What is pointed at is tried on there at once; a click lays it.
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { isTile, type FieldLayer, type Job, type Material, type Surface } from '../core/job.ts';
import { asMaterial, calledSize, findProducts, materialType, useProduct } from '../core/products.ts';
import type { Item, Product } from '../core/catalog.ts';
import { othersOf } from '../core/mix.ts';
import { newField } from '../core/starter.ts';
import { faceWords, shapeFor } from '../core/tileShape.ts';
import { formatLength } from '../core/units.ts';
import { alikeLayers, colorGap, FAMILIES, familyOf, GROUT_LOOKS, groutLook, shortName, usualPattern, wear, wearFirst, wornNow, type ColorFamily, type Worn } from '../core/wear.ts';
import { useCatalog } from './catalog.ts';
import { Choice } from './fields.tsx';
import { Icon } from './icons.tsx';
import { Laid, LaidPicture, laidPaths } from './LaidPicture.tsx';
import { PATTERNS } from './TileFields.tsx';

export type Picking = 'tile' | 'pattern' | 'grout';
export const patternName = (type: string) => PATTERNS.find(([t]) => t === type)?.[1].replace(/ \(.*/, '') ?? type;
const KINDS = [['tile', 'Tile'], ['pattern', 'Pattern'], ['grout', 'Grout']] as const;
/** Pictures shown before "Show more". */
const PAGE = 40;
/** ms the pointer rests on a picture before it is tried on, so that crossing the tray does not lay ten tiles. */
const REST = 90;

type Offer = { /** Which of its product it is, counted from 0. */ nth?: number; key: string; m: Material; title: string; sub: string; /** What its source does not say, or says against it. */ note: string; bad: boolean; from: { p: Product; i: Item } | null };

/** What the surfaces ask of a tile that this one is not known to give. */
function doubts(m: Material, on: Surface[]): { note: string; bad: boolean } {
  const asks = ([['floors', 'floors', on.some(s => s.type === 'floor')], ['wetAreas', 'wet areas', on.some(s => s.wet)], ['exterior', 'outdoors', on.some(s => s.outdoors)]] as const).filter(([, , asked]) => asked);
  const no: string[] = asks.filter(([k]) => m[k] === 'no').map(([, words]) => words), unsaid: string[] = asks.filter(([k]) => m[k] === 'unknown').map(([, words]) => words), pan = on.some(s => s.type === 'floor' && s.wet);
  if (pan && m.showerFloor === 'no') no.push('shower floors'); else if (pan && !no.length && !unsaid.length && m.product && m.showerFloor !== 'yes') unsaid.push('shower floors');
  return no.length ? { note: `Not for ${no.join(', ')}`, bad: true } : { note: unsaid.length ? `Not stated for ${unsaid.join(', ')}` : '', bad: false };
}

export function PickTray({ job, surface, layer, what, onWhat, onTry, onUse }: {
  job: Job; surface: Surface; /** The field tile that is changed, or null where there is none yet. */ layer: FieldLayer | null; what: Picking; onWhat: (what: Picking | null) => void;
  /** Shows a job with the change in it, without keeping it; null puts the real one back. */ onTry: (job: Job | null) => void; onUse: (job: Job, words: string) => void;
}) {
  const kind = layer ? what : 'tile', { catalog, problem } = useCatalog(), units = job.units;
  const [text, setText] = useState(''), words = useDeferredValue(text), [family, setFamily] = useState<ColorFamily | ''>(''), [size, setSize] = useState(''), [fits, setFits] = useState(true), [shown, setShown] = useState(PAGE), [line, setLine] = useState(''), [everywhere, setEverywhere] = useState(true), [wrong, setWrong] = useState('');
  const alike = useMemo(() => layer ? alikeLayers(job, layer, kind === 'grout' ? 'grout' : 'material') : [], [job.layers, layer, kind]);
  const ids = !layer ? [] : everywhere ? alike.map(l => l.id) : [layer.id], on = useMemo(() => layer && everywhere ? job.surfaces.filter(s => alike.some(l => l.surface === s.id)) : [surface], [job.surfaces, alike, everywhere, surface]);
  const names = [...new Set(alike.map(l => job.surfaces.find(s => s.id === l.surface)!.name))];

  // Trying on, and laying.
  const wait = useRef(0), rest = () => { clearTimeout(wait.current); };
  const tryOn = (make: () => Worn) => { rest(); wait.current = window.setTimeout(() => { try { onTry(make().job); setWrong(''); } catch (e) { onTry(null); setWrong((e as Error).message); } }, REST); };
  const back = () => { rest(); wait.current = window.setTimeout(() => onTry(null), 2 * REST); }; // not at once: the pointer is often on its way to the next picture
  const use = (make: () => Worn, name: string) => {
    rest();
    try {
      const made = make(), n = new Set(made.job.layers.filter(l => made.layers.includes(l.id)).map(l => l.surface)).size, first = made.job.layers.find((l): l is FieldLayer => l.id === made.layers[0] && l.type === 'field')!;
      setWrong('');
      onUse(made.job, `${name} on ${n === 1 ? job.surfaces.find(s => s.id === first.surface)!.name : `${n} surfaces`}${made.pattern ? `, now in ${patternName(made.pattern).toLowerCase()}` : ''}.${made.added.length ? ` Made as stand-ins, to replace with real tile: ${made.added.map(m => m.name).join(', ')}.` : ''}`);
    } catch (e) { onTry(null); setWrong((e as Error).message); }
  };
  useEffect(() => () => rest(), []);
  useEffect(() => { setShown(PAGE); setWrong(''); }, [words, family, size, fits, kind, surface.id]);
  useEffect(() => { const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { rest(); onWhat(null); } }; addEventListener('keydown', key); return () => removeEventListener('keydown', key); });

  const grouts = job.materials.filter(m => m.type === 'grout'), nearest = (color: string) => grouts.toSorted((a, b) => colorGap(a.color, color) - colorGap(b.color, color))[0];
  /** The job with a product of the catalog in it, and the material it became. */
  const taken = (o: Offer): { job: Job; m: Material } => { if (!o.from) return { job, m: o.m }; const { job: next, id } = useProduct(job, catalog!, o.from.p, o.from.i); return { job: next, m: next.materials.find(m => m.id === id)! }; };

  const tiles = useMemo((): Offer[] => {
    if (kind !== 'tile') return [];
    const like = (s: string) => words.toLowerCase().split(/\s+/).every(w => s.toLowerCase().includes(w));
    const mine = job.materials.filter(m => isTile(m) && like(`${m.maker} ${m.name}`)).map((m): Offer => ({ key: m.id, m, title: m.name, sub: m.product ? m.maker : m.maker || 'In this job', ...doubts(m, on), from: null })), had = new Set(job.materials.map(m => `${m.product}/${m.sku ?? ''}/${m.name}`));
    const real = !catalog ? [] : findProducts(catalog, { text: words, shelf: 'tile' }).filter(f => f.product.kind !== 'tile-trim').flatMap(({ product: p, items }) => items.flatMap((i, nth): Offer[] => {
      if (!materialType(p, i)) return [];
      const m = asMaterial(catalog, p, i, `try-${p.id}-${i.sku ?? i.name}`);
      return had.has(`${m.product}/${m.sku ?? ''}/${m.name}`) ? [] : [{ key: m.id, m, title: i.name, sub: `${p.maker} ${p.name}`, ...doubts(m, on), from: { p, i }, nth }];
    }));
    // What is here now, then what the job wears elsewhere or has as a real product, then the shelves, and last the stand-ins nobody uses.
    const worn = wornNow(job), first = mine.filter(o => o.m.product || worn.has(o.m.id)).sort((a, b) => Number(b.m.id === layer?.material) - Number(a.m.id === layer?.material));
    return [...first, ...real.sort((a, b) => Number(a.note !== '') - Number(b.note !== '') || (words.trim() ? 0 : a.nth! - b.nth!)) /* one of each to look round, or all of one when it is searched for */, ...mine.filter(o => !first.includes(o))];
  }, [kind, words, catalog, job.materials, on, layer?.material]);
  const sizeWords = (o: Offer) => (o.from && calledSize(o.from.i)) || faceWords(o.m, n => formatLength(n, units).replace(/ (in|mm)$/, '').replace('≈ ', '')).replace(' × ', ' x ');
  const sizes = useMemo(() => [...Map.groupBy(tiles, sizeWords)].sort((a, b) => b[1].length - a[1].length).map(([s, l]) => [s, `${s} (${l.length})`] as const), [tiles, units]);
  const offered = tiles.filter(o => (!fits || !o.bad || o.m.id === layer?.material) && (!family || familyOf(o.m.color) === family) && (!size || sizeWords(o) === size)), hidden = tiles.filter(o => o.bad).length;
  const base = layer ?? newField('new', '', surface.id, '', nearest('#ffffff')?.id ?? '');
  const inPattern = (m: Material): FieldLayer => ({ ...base, material: m.id, mix: null, pattern: shapeFor(base.pattern.type) === m.shape && !othersOf(base.pattern).length ? base.pattern : usualPattern(m) === 'running-bond' ? { type: 'running-bond', offset: 0.5 } : { type: usualPattern(m) } as FieldLayer['pattern'], ...layer ? {} : { grout: nearest(m.color)?.id ?? '' } });

  const patterns = useMemo(() => kind !== 'pattern' || !layer ? [] : PATTERNS.flatMap(([type, name]) => {
    if (type === layer.pattern.type) return [{ type, name, job, layer, needs: 0 }];
    try { const made = wear(job, [layer.id], { pattern: type }, false), l = made.job.layers.find(l => l.id === layer.id) as FieldLayer; return [{ type, name, job: made.job, layer: l, needs: made.added.length + Number(l.material !== layer.material) }]; } catch { return []; }
  }).sort((a, b) => Number(a.needs > 0) - Number(b.needs > 0)), [kind, layer, job.materials]);

  const tile = layer && job.materials.find(m => m.id === layer.material)!, now = layer && job.materials.find(m => m.id === layer.grout)!;
  const lines = useMemo(() => !catalog || !layer ? [] : catalog.products.filter(p => (p.kind === 'grout' || p.kind === 'epoxy-grout') && p.items.some(i => i.color)).map(p => ({ p, ok: !p.joint || [asMaterial(catalog, p, p.items.find(i => i.color)!, 'x')].every(m => !m.joints || layer.joint >= m.joints[0] - 0.1 && layer.joint <= m.joints[1] + 0.1) })), [catalog, layer?.joint]);
  const chosenLine = lines.find(x => x.p.id === line) ?? lines.find(x => x.p.id === now?.product) ?? lines.find(x => x.ok) ?? null;
  const groutOffers = useMemo((): Offer[] => {
    if (kind !== 'grout' || !tile) return [];
    const had = new Set(grouts.map(m => `${m.product}/${m.name}`)), p = chosenLine?.p, seen = new Set<string>();
    return [...grouts.map((m): Offer => ({ key: m.id, m, title: m.name, sub: m.maker || 'In this job', note: '', bad: false, from: null })),
      ...!p || !catalog ? [] : p.items.flatMap((i): Offer[] => { const m = i.color ? asMaterial(catalog, p, i, `try-${p.id}-${i.sku ?? i.name}`) : null, title = i.name.split(', ')[0]; if (!m || had.has(`${m.product}/${m.name}`) || seen.has(title)) return []; seen.add(title); return [{ key: m.id, m, title, sub: p.maker, note: '', bad: false, from: { p, i } }]; })]
      .sort((a, b) => colorGap(a.m.color, tile.color) - colorGap(b.m.color, tile.color));
  }, [kind, tile, job.materials, chosenLine?.p, catalog]);
  const pieces = useMemo(() => kind === 'grout' && layer ? laidPaths(job, layer) : null, [kind, layer, job.materials]);

  const card = (key: string, picked: boolean, make: () => Worn, name: string, picture: React.ReactNode, title: string, sub: string, note = '', bad = false) =>
    <li key={key}><button aria-pressed={picked} onPointerEnter={() => tryOn(make)} onPointerLeave={back} onFocus={e => { if (e.currentTarget.matches(':focus-visible')) tryOn(make); }} onBlur={back} onClick={() => use(make, name)}>
      {picture}<span><b title={title}>{title}</b>{sub && <small title={sub}>{sub}</small>}{note && <small className={bad ? 'problem' : 'caution'}>{note}</small>}</span></button></li>;

  return <section className="picks" aria-label="Choose from pictures">
    <div className="picks-bar">
      <div className="tabs" role="group" aria-label="What to choose">{KINDS.map(([k, name]) => <button key={k} aria-pressed={kind === k} disabled={!layer && k !== 'tile'} onClick={() => { rest(); onWhat(k); }}>{name}</button>)}</div>
      {kind === 'tile' && <>
        <input type="search" aria-label="Search tile" placeholder="Limestone, 3 x 6, a maker" value={text} onChange={e => setText(e.target.value)} />
        <div className="hues" role="group" aria-label="Color">{FAMILIES.map(([f, name, color]) => <button key={f} aria-label={name} title={name} aria-pressed={family === f} onClick={() => setFamily(family === f ? '' : f)}><i style={{ background: f === 'color' ? 'conic-gradient(#b5523b,#d8a53a,#5f8f5a,#4a7f9e,#7a5a92,#b5523b)' : color }} /></button>)}</div>
        <Choice label="Tile size" value={size} options={[['', 'Every size'], ...sizes]} onChange={setSize} />
        <label className="tick" title="Hides tile whose source says no to what this surface needs: floor, wet area or outdoors"><input type="checkbox" checked={fits} onChange={e => setFits(e.target.checked)} /> Only what suits{fits && hidden ? ` (${hidden} hidden)` : ''}</label></>}
      {kind === 'grout' && chosenLine && <Choice label="Grout line" value={chosenLine.p.id} options={lines.map(({ p, ok }) => [p.id, `${p.maker}: ${p.name}${ok ? '' : ` (not for a ${formatLength(layer!.joint, units)} joint)`}`] as const)} onChange={setLine} />}
      <span className="gap" />
      {alike.length > 1 && <div className="tabs" role="group" aria-label="Where"><button aria-pressed={!everywhere} onClick={() => setEverywhere(false)} title={surface.name}>Only here</button><button aria-pressed={everywhere} title={names.join(', ')} onClick={() => setEverywhere(true)}>All {alike.length} with this {kind === 'grout' ? 'grout' : 'tile'}</button></div>}
      <button className="bare" aria-label="Close the pictures" title="Close (Esc)" onClick={() => { rest(); onWhat(null); }}>×</button>
    </div>
    {wrong && <p className="problem" role="alert">{wrong}</p>}
    <div className="picks-list" key={`${kind}/${surface.id}`}>
      {kind === 'tile' && <>
        <ul>{offered.slice(0, shown).map(o => card(o.key, o.m.id === layer?.material, () => { const t = taken(o); return layer ? wear(t.job, ids, { tile: t.m }) : wearFirst(t.job, surface.id, t.m, nearest(t.m.color)); }, o.title,
          <TilePicture m={o.m} job={job} layer={inPattern(o.m)} />, o.title, o.sub, o.note, o.bad))}</ul>
        {!offered.length && <p className="empty">{problem ? `The catalog could not be read. ${problem}` : catalog ? 'Nothing here fits. Take away a filter, or add your own tile under Materials.' : 'Loading the catalog'}</p>}
        {offered.length > shown && <button onClick={() => setShown(shown + PAGE)}>Show more ({offered.length - shown})</button>}
        <p className="hint">Real products with their item numbers, after the tile of this job. Drawings and colors are ours: judge color from a real sample. Penny rounds and pebbles cannot be drawn yet; they are under Materials.</p></>}
      {kind === 'pattern' && [['With this tile', patterns.filter(p => !p.needs)], ['Needs tile of another size or shape. What the job does not have is made as a stand-in, to replace with a real one', patterns.filter(p => p.needs)]].map(([title, list]) => (list as typeof patterns).length > 0 && <div key={title as string}><h3>{title as string}</h3>
        <ul>{(list as typeof patterns).map(p => card(p.type, p.type === layer!.pattern.type, () => p.type === layer!.pattern.type ? { job, layers: ids, added: [], pattern: null } : wear(job, ids, { pattern: p.type }), patternName(p.type), <LaidPicture job={p.job} layer={p.layer} />, p.name, ''))}</ul></div>)}
      {kind === 'grout' && GROUT_LOOKS.map(([look, title]) => { const list = groutOffers.filter(o => groutLook(tile!.color, o.m.color) === look); return list.length > 0 && <div key={look}><h3>{title}</h3><ul className="small">{list.map(o =>
        card(o.key, o.m.id === layer!.grout, () => { const t = taken(o); return wear(t.job, ids, { grout: t.m }); }, o.title, pieces ? <Laid {...pieces} grout={o.m.color} /> : <span className="laid" />, o.title, o.sub))}</ul></div>; })}
    </div>
  </section>;
}

/** Tile that is not in the job yet, laid as it would be. */
function TilePicture({ m, job, layer }: { m: Material; job: Job; layer: FieldLayer }) {
  const with_ = useMemo(() => job.materials.includes(m) ? job : { ...job, materials: [...job.materials, m] }, [job.materials, m]), key = JSON.stringify([layer.pattern, layer.grout, layer.joint, layer.rotationDeg]);
  const steady = useMemo(() => layer, [m, key]);
  return <LaidPicture job={with_} layer={steady} />;
}

/** What a surface wears now, with a button for each part of it. */
export function Wearing({ job, layer, picking, onPick }: { job: Job; layer: FieldLayer | null; picking: Picking | null; onPick: (what: Picking | null) => void }) {
  if (!layer) return <button className="main" aria-pressed={picking === 'tile'} onClick={() => onPick(picking ? null : 'tile')}>Choose tile</button>;
  const tile = job.materials.find(m => m.id === layer.material)!, grout = job.materials.find(m => m.id === layer.grout)!;
  const part = (k: Picking, name: string, says: string, dot?: string) => <button key={k} aria-label={`Choose ${name.toLowerCase()} from pictures`} title={says} aria-pressed={picking === k} onClick={() => onPick(picking === k ? null : k)}>{dot && <i style={{ background: dot }} />}<span><small>{name}</small>{says}</span><Icon name="up" /></button>;
  return <>{part('tile', 'Tile', shortName(tile), tile.color)}{part('pattern', 'Pattern', patternName(layer.pattern.type))}{part('grout', 'Grout', grout.product ? grout.name.split(', ').find(x => x.startsWith('#')) ?? grout.name : grout.name, grout.color)}</>;
}
