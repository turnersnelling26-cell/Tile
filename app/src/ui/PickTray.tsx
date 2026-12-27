// Choosing tile, pattern and grout from pictures, under the drawing or the 3D view. What is pointed at is tried on there at once; a click lays it.
import { varied } from '../core/varied.ts';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { isTile, type FieldLayer, type Job, type Material, type Surface } from '../core/job.ts';
import { asMaterial, calledSize, findProducts, materialType, tileLook, tileSeries, useProduct } from '../core/products.ts';
import type { Item, Product } from '../core/catalog.ts';
import { tileLookOf } from '../core/looks.ts';
import { withPattern } from '../core/companions.ts';
import { comesAlong, isStandIn } from '../core/sheeted.ts';
import { othersOf } from '../core/mix.ts';
import { findGrouts, GROUT_MAKES, groutMake, isGroutLine, sealantToMatch, takesJoint, type GroutMake } from '../core/grouts.ts';
import { newField } from '../core/starter.ts';
import { faceWords, shapeFor } from '../core/tileShape.ts';
import { formatCut, formatLength } from '../core/units.ts';
import { money, perWords } from '../core/words.ts';
import { alikeLayers, colorGap, FAMILIES, familyOf, GROUT_LOOKS, groutLook, lab, shortName, usualPattern, wear, wearFirst, wornNow, type ColorFamily, type Worn } from '../core/wear.ts';
import { useCatalog } from './catalog.ts';
import { Choice } from './fields.tsx';
import { Icon } from './icons.tsx';
import { Laid, LaidPicture, laidPaths } from './LaidPicture.tsx';
import { jointWords, MOST, SideBySide, type Side } from './SideBySide.tsx';
import { PATTERNS } from './TileFields.tsx';

export type Picking = 'tile' | 'pattern' | 'grout';
/** What is laid, in one word. Rows that do not move against each other are a grid, whatever they were set out as. */
export const laidName = (p: FieldLayer['pattern']) => patternName(p.type === 'running-bond' && !p.offset ? 'grid' : p.type);
export const patternName = (type: string) => PATTERNS.find(([t]) => t === type)?.[1].replace(/ \(.*/, '') ?? type;
const KINDS = [['tile', 'Tile'], ['pattern', 'Pattern'], ['grout', 'Grout']] as const;
/** Pictures shown before "Show more". */
const PAGE = 40;
/** The same for each look of grout, when every line is shown. */
const GROUT_PAGE = 24;
/** ms the pointer rests on a picture before it is tried on, so that crossing the tray does not lay ten tiles. */
const REST = 90;

type Offer = { /** Which of its product it is, counted from 0. */ nth?: number; key: string; m: Material; title: string; sub: string; /** What its source does not say, or says against it. */ note: string; bad: boolean; from: { p: Product; i: Item } | null };

/** What was marked to be put side by side, by job and kind. It outlasts the tray, so a client can walk to another wall in between. */
type Marked = { tile: Offer[]; pattern: string[]; grout: Offer[] };
const NONE: Marked = { tile: [], pattern: [], grout: [] }, marks = new Map<string, Marked>();
/** The same product, whether it is in the job already or still on the shelf. */
const one = (m: Material) => m.product ? `${m.product}/${m.sku ?? ''}/${m.name}` : m.id;

/** What the surfaces ask of a tile that this one is not known to give. */
function doubts(m: Material, on: Surface[]): { note: string; bad: boolean } {
  const asks = ([['floors', 'floors', on.some(s => s.type === 'floor')], ['wetAreas', 'wet areas', on.some(s => s.wet)], ['exterior', 'outdoors', on.some(s => s.outdoors)]] as const).filter(([, , asked]) => asked);
  const no: string[] = asks.filter(([k]) => m[k] === 'no').map(([, words]) => words), unsaid: string[] = asks.filter(([k]) => m[k] === 'unknown').map(([, words]) => words), pan = on.some(s => s.type === 'floor' && s.wet);
  if (pan && m.showerFloor === 'no') no.push('shower floors'); else if (pan && !no.length && !unsaid.length && m.product && m.showerFloor !== 'yes') unsaid.push('shower floors');
  return no.length ? { note: `Not for ${no.join(', ')}`, bad: true } : { note: unsaid.length ? `Not stated for ${unsaid.join(', ')}` : '', bad: false };
}

const patternNote = (l: ReturnType<typeof tileLookOf>) => l?.standIn && (l.motif ? 'The pattern is ours, of the same kind' : 'Its own pattern is not drawn');
/** A tile whose color is not known is drawn in a middle tone, and has to say so. */
const colorless = (i: Item, d: { note: string; bad: boolean }, p: Product) => { const more = [!i.color && 'Its color is not known: the one shown is a guess', patternNote(tileLookOf(p, i))].filter(Boolean); return more.length ? { ...d, note: [d.note, ...more].filter(Boolean).join('. ') } : d; };

export function PickTray({ job, surface, layer, what, onWhat, onTry, onUse }: {
  job: Job; surface: Surface; /** The field tile that is changed, or null where there is none yet. */ layer: FieldLayer | null; what: Picking; onWhat: (what: Picking | null) => void;
  /** Shows a job with the change in it, without keeping it; null puts the real one back. */ onTry: (job: Job | null) => void; onUse: (job: Job, words: string) => void;
}) {
  const kind = layer ? what : 'tile', { catalog, problem } = useCatalog(), units = job.units;
  const [text, setText] = useState(''), words = useDeferredValue(text), [family, setFamily] = useState<ColorFamily | ''>(''), [size, setSize] = useState(''), [tileMaker, setTileMaker] = useState(''), [series, setSeries] = useState(''), [style, setStyle] = useState(''), [finish, setFinish] = useState(''), [fits, setFits] = useState(true), [shown, setShown] = useState(PAGE), [line, setLine] = useState<string | null>(null) /* null: the line of the grout that is laid; '': every line */, [maker, setMaker] = useState(''), [make, setMake] = useState<GroutMake | ''>(''), [groutText, setGroutText] = useState(''), groutWords = useDeferredValue(groutText), [everywhere, setEverywhere] = useState(true), [wrong, setWrong] = useState('');
  const alike = useMemo(() => layer ? alikeLayers(job, layer, kind === 'grout' ? 'grout' : 'material') : [], [job.layers, layer, kind]);
  const ids = !layer ? [] : everywhere ? alike.map(l => l.id) : [layer.id], on = useMemo(() => layer && everywhere ? job.surfaces.filter(s => alike.some(l => l.surface === s.id)) : [surface], [job.surfaces, alike, everywhere, surface]);
  const names = [...new Set(alike.map(l => job.surfaces.find(s => s.id === l.surface)!.name))];

  const [marked, setMarked] = useState<Marked>(marks.get(job.id) ?? NONE), [beside, setBeside] = useState(false);
  useEffect(() => { marks.set(job.id, marked); }, [job.id, marked]);

  // Trying on, and laying.
  const wait = useRef(0), rest = () => { clearTimeout(wait.current); };
  const tryOn = (make: () => Worn) => { rest(); wait.current = window.setTimeout(() => { try { onTry(make().job); setWrong(''); } catch (e) { onTry(null); setWrong((e as Error).message); } }, REST); };
  const back = () => { rest(); wait.current = window.setTimeout(() => onTry(null), 2 * REST); }; // not at once: the pointer is often on its way to the next picture
  const use = (make: () => Worn & { /** What else was changed, as a sentence. */ also?: string }, name: string) => {
    rest();
    try {
      const made = make(), n = new Set(made.job.layers.filter(l => made.layers.includes(l.id)).map(l => l.surface)).size, first = made.job.layers.find((l): l is FieldLayer => l.id === made.layers[0] && l.type === 'field')!;
      setWrong('');
      onUse(made.job, `${name} on ${n === 1 ? job.surfaces.find(s => s.id === first.surface)!.name : `${n} surfaces`}${made.pattern ? `, now in ${patternName(made.pattern).toLowerCase()}` : ''}.${made.also ? ` ${made.also}.` : ''}${made.added.some(isStandIn) ? ` Made up here, to replace with real tile: ${made.added.filter(isStandIn).map(m => m.name).join(', ')}.` : ''}`);
    } catch (e) { onTry(null); setWrong((e as Error).message); }
  };
  useEffect(() => () => rest(), []);
  useEffect(() => { setShown(PAGE); setWrong(''); }, [words, family, size, tileMaker, series, style, finish, fits, kind, surface.id, line, maker, make, groutWords]);
  useEffect(() => { const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) { rest(); onWhat(null); } }; addEventListener('keydown', key); return () => removeEventListener('keydown', key); });

  const grouts = job.materials.filter(m => m.type === 'grout'), nearest = (color: string) => grouts.toSorted((a, b) => colorGap(a.color, color) - colorGap(b.color, color))[0];
  /** The job with a product of the catalog in it, and the material it became. */
  const taken = (o: Offer): { job: Job; m: Material } => { if (!o.from) return { job, m: o.m }; const { job: next, id } = useProduct(job, catalog!, o.from.p, o.from.i); return { job: next, m: next.materials.find(m => m.id === id)! }; };

  const sorted = useMemo((): Offer[] => {
    if (kind !== 'tile') return [];
    const like = (s: string) => words.toLowerCase().split(/\s+/).every(w => s.toLowerCase().includes(w));
    const mine = job.materials.filter(m => isTile(m) && !comesAlong(m) && like(`${m.maker} ${m.name}`)).map((m): Offer => ({ key: m.id, m, title: m.name, sub: m.product ? m.maker : m.maker || 'In this job', ...doubts(m, on), from: null })), had = new Set(job.materials.map(m => `${m.product}/${m.sku ?? ''}/${m.name}`));
    const real = !catalog ? [] : findProducts(catalog, { text: words, shelf: 'tile' }).filter(f => f.product.kind !== 'tile-trim').flatMap(({ product: p, items }) => items.flatMap((i, nth): Offer[] => {
      if (!materialType(p, i)) return [];
      const m = asMaterial(catalog, p, i, `try-${p.id}-${i.sku ?? i.name}`);
      return had.has(`${m.product}/${m.sku ?? ''}/${m.name}`) ? [] : [{ key: m.id, m, title: i.name, sub: `${p.maker} ${p.name}`, ...colorless(i, doubts(m, on), p), from: { p, i }, nth }];
    }));
    // What is here now, then what the job wears elsewhere or has as a real product, then the shelves, and last the stand-ins nobody uses.
    const worn = wornNow(job), first = mine.filter(o => o.m.product || worn.has(o.m.id)).sort((a, b) => Number(b.m.id === layer?.material) - Number(a.m.id === layer?.material));
    real.sort((a, b) => Number(a.note !== '') - Number(b.note !== '') || (words.trim() ? 0 : a.nth! - b.nth!)); // one of each to look round, or all of one when it is searched for
    const sure = real.filter(o => o.note === ''), looked = words.trim() ? real : [...varied(sure, o => [o.from!.i.color ? familyOf(o.m.color) : null, tileLook(o.from!.p), o.m.shape + Math.round(Math.log2(Math.max(...o.m.size))), o.m.maker, o.m.finish]), ...real.filter(o => o.note !== '')];
    return [...first, ...looked, ...mine.filter(o => !first.includes(o))];
  }, [kind, words, catalog, job.materials, on, layer?.material]);
  // Choosing a tile puts it among those of the job. The pictures stay where they are all the same, or the pointer would rest on another tile than the one just pressed. Other words or another surface sort anew.
  const places = useRef<{ of: string; at: Map<string, number> } | null>(null);
  const tiles = useMemo(() => {
    const of = [kind, words, surface.id, !!catalog].join('|'), known = (o: Offer) => `${o.m.product ?? ''}/${o.m.sku ?? ''}/${o.m.name}`, was = places.current?.of === of ? places.current.at : null, at = (o: Offer) => was!.get(known(o)) ?? was!.size;
    const list = was ? sorted.toSorted((a, b) => at(a) - at(b)) : sorted; places.current = { of, at: new Map(list.map((o, i) => [known(o), i])) }; return list;
  }, [sorted]);
  const sizeWords = (o: Offer) => (o.from && calledSize(o.from.i)) || faceWords(o.m, n => formatLength(n, units).replace(/ (in|mm)$/, '').replace('≈ ', '')).replace(' × ', ' x ');
  const sizes = useMemo(() => [...Map.groupBy(tiles, sizeWords)].sort((a, b) => b[1].length - a[1].length).map(([s, l]) => [s, `${s} (${l.length})`] as const), [tiles, units]);
  const looks = useMemo(() => [...new Set(tiles.flatMap(o => o.from ? tileLook(o.from.p) ?? [] : []))].sort(), [tiles]), tileMakers = useMemo(() => [...new Set(tiles.map(o => o.m.maker).filter(Boolean))].sort(), [tiles]), finishes = useMemo(() => [...new Set(tiles.map(o => o.m.finish))].sort(), [tiles]);
  const seriesList = useMemo(() => tileMaker ? [...new Set(tiles.flatMap(o => o.from && o.m.maker === tileMaker ? tileSeries(o.from.p) : []))].sort() : [], [tiles, tileMaker]);
  const offered = tiles.filter(o => (!tileMaker || o.m.maker === tileMaker) && (!series || o.from && tileSeries(o.from.p) === series) && (!style || o.from && tileLook(o.from.p) === style) && (!finish || o.m.finish === finish) && (!fits || !o.bad || o.m.id === layer?.material) && (!family || familyOf(o.m.color) === family && (!o.from || o.from.i.color !== null)) && (!size || sizeWords(o) === size)), hidden = tiles.filter(o => o.bad).length;
  const base = layer ?? newField('new', '', surface.id, '', nearest('#ffffff')?.id ?? '');
  const inPattern = (m: Material): FieldLayer => ({ ...base, material: m.id, mix: null, pattern: m.laidAs ? { type: 'grid' } /* TilePicture lays it */ : shapeFor(base.pattern.type) === m.shape && !othersOf(base.pattern).length ? base.pattern : usualPattern(m) === 'running-bond' ? { type: 'running-bond', offset: 0.5 } : { type: usualPattern(m) } as FieldLayer['pattern'], ...layer ? {} : { grout: nearest(m.color)?.id ?? '' } });

  const patterns = useMemo(() => kind !== 'pattern' || !layer ? [] : PATTERNS.flatMap(([type, name]) => {
    if (type === layer.pattern.type) return [{ type, name, job, layer, needs: 0 }];
    try { const made = wear(job, [layer.id], { pattern: type }, false), l = made.job.layers.find(l => l.id === layer.id) as FieldLayer; return [{ type, name, job: made.job, layer: l, needs: made.added.length + Number(l.material !== layer.material) }]; } catch { return []; }
  }).sort((a, b) => Number(a.needs > 0) - Number(b.needs > 0)), [kind, layer, job.materials]);

  const tile = layer && job.materials.find(m => m.id === layer.material)!, now = layer && job.materials.find(m => m.id === layer.grout)!;
  const lines = useMemo(() => !catalog || !layer ? [] : catalog.products.filter(isGroutLine).map(p => ({ p, ok: takesJoint(p, layer.joint) })), [catalog, layer?.joint]), makers = [...new Set(lines.map(x => x.p.maker))].sort();
  /** The line of the grout that is laid to begin with; every line when it is only a stand-in, or as soon as something is asked for that may be in any of them. */
  const chosenLine = lines.find(x => x.p.id === (line ?? (maker || make || groutText.trim() ? '' : now?.product))) ?? null, wide = !chosenLine;
  const groutFound = useMemo(() => kind !== 'grout' || !catalog || !layer ? [] : findGrouts(catalog, { text: groutWords, ...chosenLine ? { line: chosenLine.p.id } : { maker: maker || undefined, make: make || undefined } }), [kind, catalog, groutWords, chosenLine?.p, maker, make]);
  const groutOffers = useMemo((): Offer[] => {
    if (kind !== 'grout' || !tile || !catalog || !layer) return [];
    const had = new Set(grouts.map(m => `${m.product}/${m.name.split(', ').slice(0, 2)}`)), asked = !!(groutWords.trim() || maker || make);
    return [...asked ? [] : grouts.map((m): Offer => ({ key: m.id, m, title: m.product ? m.name.split(', ')[1] ?? m.name : m.name, sub: m.product ? `${m.name.split(', ')[0]}, ${m.maker}` : m.maker || 'In this job', note: '', bad: false, from: null })),
      ...groutFound.flatMap(({ p, i }): Offer[] => { const m = asMaterial(catalog, p, i, `try-${p.id}-${i.sku ?? i.name}`), title = i.name.split(', ')[0], bad = !takesJoint(p, layer.joint);
        return !asked && had.has(`${p.id}/${m.name.split(', ').slice(0, 2)}`) ? [] : [{ key: m.id, m, title, sub: chosenLine ? p.maker : `${p.name}, ${p.maker}`, note: bad ? `Not for a ${formatLength(layer.joint, units)} joint` : '', bad, from: { p, i } }]; })]
      .sort((a, b) => Number(a.bad) - Number(b.bad) || colorGap(a.m.color, tile.color) - colorGap(b.m.color, tile.color));
  }, [kind, tile, job.materials, groutFound, layer?.joint, units]);
  const pieces = useMemo(() => kind === 'grout' && layer ? laidPaths(job, layer) : null, [kind, layer, job.materials]);

  // Side by side. What is laid now stands beside a single one, because that is what it has to beat.
  const wearTile = (o: Offer) => { const t = taken(o); return layer ? wear(t.job, ids, { tile: t.m }) : wearFirst(t.job, surface.id, t.m, nearest(t.m.color)); };
  const wearPattern = (type: string): Worn => type === layer!.pattern.type ? { job, layers: ids, added: [], pattern: null } : wear(job, ids, { pattern: type as FieldLayer['pattern']['type'] });
  const wearGrout = (o: Offer) => { const t = taken(o), worn = wear(t.job, ids, { grout: t.m }), match = catalog ? sealantToMatch(worn.job, catalog, worn.layers) : null; return match?.sealant ? { ...worn, job: match.job, also: `The corners get ${match.sealant.maker} ${match.sealant.name} to match` } : worn; };
  const keyOf = (x: Offer | string) => typeof x === 'string' ? x : one(x.m), mine: (Offer | string)[] = marked[kind], isMarked = (key: string) => mine.some(x => keyOf(x) === key), full = mine.length >= MOST;
  const laidNow = kind === 'tile' ? tile && one(tile) : kind === 'grout' ? now && one(now) : layer?.pattern.type ?? null;
  const mark = (x: Offer | string) => setMarked({ ...marked, [kind]: isMarked(keyOf(x)) ? mine.filter(y => keyOf(y) !== keyOf(x)) : [...mine, x] });
  const nowAs = (): Offer | string | null => !layer ? null : kind === 'pattern' ? layer.pattern.type : ((m: Material): Offer => ({ key: m.id, m, title: m.product ? shortName(m) : m.name, sub: m.maker || 'In this job', ...kind === 'tile' ? doubts(m, on) : { note: '', bad: false }, from: null }))(kind === 'tile' ? tile! : now!);
  const lined = mine.length === 1 && laidNow && !isMarked(laidNow) ? [nowAs()!, ...mine] : mine;
  const priced = (m: Material) => m.price ? `${money(m.price.amount, job.currency)} per ${perWords(m)}` : 'Not known yet', long = (x: string) => x[0].toUpperCase() + x.slice(1);
  const sides = (): Side[] => lined.flatMap((x): Side[] => {
    const key = keyOf(x), base = { key, now: key === laidNow };
    try {
      if (typeof x === 'string') { const made = wear(job, [layer!.id], x === layer!.pattern.type ? {} : { pattern: x as FieldLayer['pattern']['type'] }, false), l = made.job.layers.find(l => l.id === layer!.id) as FieldLayer; return [{ ...base, title: patternName(x), sub: shortName(made.job.materials.find(m => m.id === l.material)!), note: made.added.length ? 'Needs tile of another size, made up for now' : '', bad: false, facts: [['Joint', jointWords(l, made.job)]], job: made.job, layer: l, worn: () => wearPattern(x).job }]; }
      const t = taken(x), about = { title: x.title, sub: x.sub, note: x.note, bad: x.bad };
      if (kind === 'grout') return [{ ...base, ...about, facts: [['Joint', formatCut(layer!.joint, units)], ['Price', priced(t.m)]], job: t.job, layer: { ...layer!, grout: t.m.id }, worn: () => wearGrout(x).job }];
      const shown = pictured(t.job, t.m, inPattern(t.m)); return [{ ...base, ...about, facts: [['Size', x.from && calledSize(x.from.i) || faceWords(t.m, n => formatLength(n, units))], ['Finish', long(t.m.finish)], ['Price', priced(t.m)], ['Laid', laidName(shown.layer.pattern)], ['Grout', jointWords(shown.layer, shown.job)]], ...shown, worn: () => wearTile(x).job }];
    } catch { return []; }
  });
  const useSide = (key: string) => { const x = lined.find(x => keyOf(x) === key)!; setBeside(false); if (typeof x === 'string') use(() => wearPattern(x), patternName(x)); else use(() => kind === 'grout' ? wearGrout(x) : wearTile(x), x.title); };
  const dots = (x: Offer | string) => <i key={keyOf(x)} style={{ background: typeof x === 'string' ? tile?.color : x.m.color }} />;

  const card = (x: Offer | string, key: string, picked: boolean, make: () => Worn & { also?: string }, name: string, picture: React.ReactNode, title: string, sub: string, note = '', bad = false) =>
    <li key={key}><button aria-pressed={picked} onPointerEnter={() => tryOn(make)} onPointerLeave={back} onFocus={e => { if (e.currentTarget.matches(':focus-visible')) tryOn(make); }} onBlur={back} onClick={() => use(make, name)}>
      {picture}<span><b title={title}>{title}</b>{sub && <small title={sub}>{sub}</small>}{note && <small className={bad ? 'problem' : 'caution'}>{note}</small>}</span></button>
      <button className="put-beside" aria-pressed={isMarked(keyOf(x))} aria-label={`Compare ${title}`} disabled={full && !isMarked(keyOf(x))} title={isMarked(keyOf(x)) ? 'Marked to compare. Press to take it away' : full ? `No more than ${MOST} fit side by side` : 'Mark it, to see it side by side with others'} onClick={() => mark(x)}><Icon name={isMarked(keyOf(x)) ? 'good' : 'plus'} /><span>Compare</span></button></li>;

  return <section className="picks" aria-label="Choose from pictures">
    <div className={`picks-bar ${kind}`}>
      <div className="tabs" role="group" aria-label="What to choose">{KINDS.map(([k, name]) => <button key={k} aria-pressed={kind === k} disabled={!layer && k !== 'tile'} onClick={() => { rest(); onWhat(k); }}>{name}</button>)}</div>
      {kind === 'tile' && <div className="sift">
        <input type="search" aria-label="Search tile" placeholder="Limestone, 3 x 6, a maker" value={text} onChange={e => setText(e.target.value)} />
        <div className="hues" role="group" aria-label="Color">{FAMILIES.map(([f, name, color]) => <button key={f} aria-label={name} title={name} aria-pressed={family === f} onClick={() => setFamily(family === f ? '' : f)}><i style={{ background: f === 'color' ? 'conic-gradient(#b5523b,#d8a53a,#5f8f5a,#4a7f9e,#7a5a92,#b5523b)' : color }} /></button>)}</div>
        <Choice label="Tile size" value={size} options={[['', 'Every size'], ...sizes]} onChange={setSize} />
        {looks.length > 1 && <Choice label="Look" value={style} options={[['', 'Every look'], ...looks.map(l => [l, l] as const)]} onChange={setStyle} />}
        <Choice label="Finish" value={finish} options={[['', 'Every finish'], ...finishes.map(f => [f, f[0].toUpperCase() + f.slice(1)] as const)]} onChange={setFinish} />
        {tileMakers.length > 1 && <Choice label="Tile maker" value={tileMaker} options={[['', 'Every maker'], ...tileMakers.map(m => [m, m] as const)]} onChange={m => { setTileMaker(m); setSeries(''); }} />}
        {(seriesList.length > 1 || series) && <Choice label="Series" value={series} options={[['', 'Every series'], ...[...new Set([...seriesList, ...series ? [series] : []])].map(s => [s, s] as const)]} onChange={setSeries} />}
        <label className="tick" title={`Hides tile whose source says no to what this surface needs: floor, wet area or outdoors${fits && hidden ? `. ${hidden} hidden now` : ''}`}><input type="checkbox" checked={fits} onChange={e => setFits(e.target.checked)} /> Only what suits</label></div>}
      {kind === 'grout' && lines.length > 0 && <div className="sift">
        <input type="search" aria-label="Search grout" placeholder="Warm gray, epoxy" title="A color, a maker, a number, or what it is: light, dark, warm, cool, sanded, epoxy" value={groutText} onChange={e => { setGroutText(e.target.value); setLine(null); }} />
        <Choice label="Grout maker" value={maker} options={[['', 'Every maker'], ...makers.map(m => [m, m] as const)]} onChange={m => { setMaker(m); setLine(null); }} />
        <div className="tabs" role="group" aria-label="Kind of grout">{GROUT_MAKES.map(([k, name]) => <button key={k} aria-pressed={make === k} onClick={() => { setMake(make === k ? '' : k); setLine(null); }}>{name}</button>)}</div>
        <Choice label="Grout line" value={chosenLine?.p.id ?? ''} options={[['', 'Every line'], ...lines.filter(({ p }) => p === chosenLine?.p || (!maker || p.maker === maker) && (!make || groutMake(p) === make)).map(({ p, ok }) => [p.id, `${maker ? '' : `${p.maker}: `}${p.name}${ok ? '' : ` (not for a ${formatLength(layer!.joint, units)} joint)`}`] as const)]} onChange={setLine} /></div>}
      <span className="gap" />
      {alike.length > 1 && <div className="tabs" role="group" aria-label="Where"><button aria-pressed={!everywhere} onClick={() => setEverywhere(false)} title={surface.name}>Only here</button><button aria-pressed={everywhere} title={names.join(', ')} onClick={() => setEverywhere(true)}>All {alike.length} with this {kind === 'grout' ? 'grout' : 'tile'}</button></div>}
      {mine.length ? <span className="marked"><button className="main" disabled={lined.length < 2} title={lined.length < 2 ? 'Mark one more to compare' : 'See them large, side by side'} onClick={() => { rest(); onTry(null); setBeside(true); }}><span>{lined.map(dots)}</span>{lined.length < 2 ? 'Mark one more' : lined.length > mine.length ? 'Compare with what is laid' : `Compare ${lined.length}`}</button><button className="bare" aria-label="Clear the marks" title="Take all marks away" onClick={() => setMarked({ ...marked, [kind]: [] })}>×</button></span> : <span className="marked hint"><Icon name="plus" />on a picture: compare side by side</span>}
      <button className="bare" aria-label="Close the pictures" title="Close (Esc)" onClick={() => { rest(); onWhat(null); }}>×</button>
    </div>
    {wrong && <p className="problem" role="alert">{wrong}</p>}
    <div className="picks-list" key={`${kind}/${surface.id}`}>
      {kind === 'tile' && <>
        <ul>{offered.slice(0, shown).map(o => card(o, o.key, o.m.id === layer?.material, () => wearTile(o), o.title,
          <TilePicture m={o.m} job={job} layer={inPattern(o.m)} />, o.title, o.sub, o.note, o.bad))}</ul>
        {!offered.length && <p className="empty">{problem ? `The catalog could not be read. ${problem}` : catalog ? 'Nothing here fits. Take away a filter, or add your own tile under Materials.' : 'Loading the catalog'}</p>}
        {offered.length > shown && <button onClick={() => setShown(shown + PAGE)}>Show more ({offered.length - shown})</button>}
        <p className="hint">Real products with their item numbers, after the tile of this job. Colors and patterns are our own likeness: check a real sample. Sheets in a maker’s own arrangement are not drawn; they are under Materials, to be counted by the sheet.</p></>}
      {kind === 'pattern' && [['With this tile', patterns.filter(p => !p.needs)], ['Needs tile of another size or shape. What the job does not have is made up for now, to replace with a real one', patterns.filter(p => p.needs)]].map(([title, list]) => (list as typeof patterns).length > 0 && <div key={title as string}><h3>{title as string}</h3>
        <ul>{(list as typeof patterns).map(p => card(p.type, p.type, p.type === layer!.pattern.type, () => wearPattern(p.type), patternName(p.type), <LaidPicture job={p.job} layer={p.layer} />, p.name, ''))}</ul></div>)}
      {kind === 'grout' && GROUT_LOOKS.map(([look, title]) => { const list = groutOffers.filter(o => groutLook(tile!.color, o.m.color) === look), room = Math.max(shown - PAGE + GROUT_PAGE, GROUT_PAGE); return list.length > 0 && <div key={look}><h3>{title}{wide ? ` (${list.length})` : ''}</h3><ul className="small">{(wide ? list.slice(0, room) : list).map(o =>
        card(o, o.key, o.m.id === layer!.grout, () => wearGrout(o), o.title, pieces ? <Laid {...pieces} grout={o.m.color} /> : <span className="laid" />, o.title, o.sub, o.note, o.bad))}</ul>
        {wide && list.length > room && <button onClick={() => setShown(shown + PAGE)}>Show more ({list.length - room})</button>}</div>; })}
      {kind === 'grout' && !groutOffers.length && <p className="empty">{problem ? `The catalog could not be read. ${problem}` : catalog ? <>No grout fits that. <button onClick={() => { setGroutText(''); setMaker(''); setMake(''); setLine(''); }}>Show every color</button></> : 'Loading the catalog'}</p>}
      {kind === 'grout' && groutOffers.length > 0 && <p className="hint">Nearest to the tile first. Colors on a screen are only close: hold a real sample to the tile.</p>}
    </div>
    {beside && lined.length > 1 && <SideBySide what={kind} sides={sides()} surface={surface} onUse={useSide} onDrop={key => setMarked({ ...marked, [kind]: mine.filter(x => keyOf(x) !== key) })} onClose={() => setBeside(false)} />}
  </section>;
}

/** Tile laid as it would be, with the others that a pattern of its maker asks for. */
function pictured(job: Job, m: Material, layer: FieldLayer): { job: Job; layer: FieldLayer } {
  const made = m.laidAs && withPattern(job, layer, m.laidAs.pattern);
  return made ? { layer: made.layer, job: { ...job, materials: [...job.materials, ...made.added] } } : { layer, job };
}

/** Tile that is not in the job yet, laid as it would be. */
function TilePicture({ m, job, layer }: { m: Material; job: Job; layer: FieldLayer }) {
  const with_ = useMemo(() => job.materials.includes(m) ? job : { ...job, materials: [...job.materials, m] }, [job.materials, m]), key = JSON.stringify([layer.pattern, layer.grout, layer.joint, layer.rotationDeg]);
  const steady = useMemo(() => pictured(with_, m, layer), [m, key, with_]);
  return <LaidPicture job={steady.job} layer={steady.layer} />;
}

/** Every tile of a layer, from dark to light: a composed wall has many. */
function tilesOf(job: Job, l: FieldLayer): Material[] {
  const ids = new Set([l.material, ...l.swaps.map(s => s.material), ...!l.mix ? [] : l.mix.type === 'scatter' ? l.mix.shares.map(s => s.material) : [l.mix.material, ...l.mix.type === 'flowers' && l.mix.middle ? [l.mix.middle] : []]]);
  return job.materials.filter(m => ids.has(m.id)).sort((a, b) => lab(a.color)[0] - lab(b.color)[0]);
}
/** What a surface wears now, with a button for each part of it. */
export function Wearing({ job, layer, picking, onPick }: { job: Job; layer: FieldLayer | null; picking: Picking | null; onPick: (what: Picking | null) => void }) {
  const tiles = useMemo(() => layer ? tilesOf(job, layer) : [], [job.materials, layer]), colors = [...new Set(tiles.map(m => m.color))], many = colors.length > 1;
  if (!layer) return <button className="main" aria-pressed={picking === 'tile'} onClick={() => onPick(picking ? null : 'tile')}>Choose tile</button>;
  const tile = job.materials.find(m => m.id === layer.material)!, grout = job.materials.find(m => m.id === layer.grout)!;
  const part = (k: Picking, name: string, says: string, dot?: string) => <button key={k} aria-label={`Choose ${name.toLowerCase()} from pictures`} title={k === 'tile' && many ? tiles.map(shortName).join('; ') : says} aria-pressed={picking === k} onClick={() => onPick(picking === k ? null : k)}>{k === 'tile' && many ? <i style={{ width: Math.min(56, colors.length * 11), background: `linear-gradient(90deg, ${colors.map((c, n) => `${c} ${n * 100 / colors.length}% ${(n + 1) * 100 / colors.length}%`).join(', ')})` }} /> : dot && <i style={{ background: dot }} />}<span><small>{name}</small>{says}</span><Icon name="up" /></button>;
  return <>{part('tile', 'Tile', many ? `${shortName(tile).split(', ')[0]}, ${colors.length} colors` : shortName(tile), tile.color)}{part('pattern', 'Pattern', laidName(layer.pattern))}{part('grout', 'Grout', grout.product ? grout.name.split(', ').find(x => x.startsWith('#')) ?? grout.name : grout.name, grout.color)}</>;
}
