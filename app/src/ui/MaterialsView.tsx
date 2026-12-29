import { useEffect, useMemo, useState } from 'react';
import { cutFrom, isTile, plainLook, withoutMaterial, type Job, type Material } from '../core/job.ts';
import { faceWords, oneSize, type Shape } from '../core/tileShape.ts';
import { perSheet, sheetArea, sheetSize } from '../core/sheets.ts';
import { conflict, copyOf, editMaterial, hasSource, materialNotes, merge, put, readMaterials, same, standing, usedBy } from '../core/library.ts';
import { newsOf, type News } from '../core/news.ts';
import { coverageChoices, useProduct } from '../core/products.ts';
import { EDGES, SURFACE_IDS, SURFACES, surfaceOf } from '../core/finishes.ts';
import { averageOf, bearsMotif, isMotif, motifColors, MOTIFS, type MotifKind } from '../core/motifs.ts';
import { faceOf, LIKENESS, recolored, TILE_KINDS, USUAL_RELIEF } from '../core/looks.ts';
import { LOOKS, newMaterial } from '../core/starter.ts';
import { formatArea, formatLength, formatRun, type Units } from '../core/units.ts';
import { KIND_WORDS, money, perWords } from '../core/words.ts';
import { AreaInput, Choice, CountInput, DecimalInput, LengthInput, MaybeLengthInput, MoneyInput, NumberInput, Row, TextInput, VolumeInput } from './fields.tsx';
import { useCatalog } from './catalog.ts';
import { CatalogView } from './CatalogView.tsx';
import { FixturesView } from './FixturesView.tsx';
import { MaterialPicture } from './MaterialPicture.tsx';
import { openOf } from './open.ts';
import { UnprovenLine, UnprovenMark } from './Unproven.tsx';
import { download, openText } from './files.ts';
import { atHome, WEB } from './home.ts';
import { changeLibrary, forgetLibrary, libraryText, loadLibrary, onOthersChange, type Library } from './libraryStore.ts';

const KINDS = [['tile', 'Tile (ceramic, porcelain, cement)'], ['stone', 'Stone'], ['glass', 'Glass']] as const;
const SHAPES = [['rectangle', 'Rectangle'], ['hexagon', 'Hexagon'], ['picket', 'Picket'], ['diamond', 'Diamond'], ['fish-scale', 'Fish scale'], ['lantern', 'Lantern (arabesque)'], ['triangle', 'Triangle'], ['round', 'Round (penny)'], ['pebble', 'Pebbles'], ['star', 'Star, eight points'], ['cross', 'Cross, for between stars']] as const;
/** Our own pictures of each finish under the same lamp (tools/finish-pictures.ts). */
const FINISH_PICTURES = Object.fromEntries(Object.entries(import.meta.glob<string>('../assets/finishes/*.webp', { eager: true, import: 'default' })).map(([path, url]) => [path.split('/').at(-1)!.slice(0, -5), url]));
const SIDES = [['unknown', 'Not known'], ['rectified', EDGES.rectified.name], ['pressed', EDGES.pressed.name]] as const;
const ANSWERS = [['unknown', 'Not known'], ['yes', 'Suitable'], ['no', 'Not suitable']] as const;
type Packs = readonly (readonly [Material['pack']['kind'], string])[];
const TILE_PACKS: Packs = [['box', 'Box'], ['sheet', 'Sheet']], MIXED: Packs = [['bag', 'Bag'], ['pail', 'Pail'], ['box', 'Box']];
const PACKS: Record<Material['type'], Packs> = { tile: TILE_PACKS, stone: TILE_PACKS, glass: TILE_PACKS, set: [['sheet', 'Sheet'], ['box', 'Box']], grout: MIXED, mortar: MIXED, sealant: [['tube', 'Tube'], ['pail', 'Pail'], ['box', 'Box']],
  waterproofing: [['pail', 'Pail'], ['roll', 'Roll'], ['sheet', 'Sheet'], ['bag', 'Bag'], ['box', 'Box']], strip: [['piece', 'Single piece'], ['roll', 'Roll'], ['box', 'Box']] };
type Per = NonNullable<Material['price']>['per'];
/** What a price can be for. Grout and sealant only go by the pack. */
const pers = (m: Material): readonly Per[] => isTile(m) ? ['sqft', 'm2', 'piece', 'pack'] : m.type === 'strip' ? m.pack.kind === 'box' ? ['pack', 'piece', 'ft', 'm'] : ['pack', 'ft', 'm'] : m.type === 'mortar' || m.type === 'waterproofing' || m.type === 'set' ? ['pack', 'sqft', 'm2'] : ['pack'];
const ADD = [['tile', 'Add a tile'], ['set', 'Add a tile set or sheet'], ['grout', 'Add a grout'], ['mortar', 'Add a mortar'], ['waterproofing', 'Add waterproofing'], ['sealant', 'Add a sealant'], ['strip', 'Add trim or band']] as const;
const USES = [['wetAreas', 'Wet areas'], ['floors', 'Floors'], ['exterior', 'Outdoors']] as const;

const STARTS = { plain: { name: 'One flat color', look: plainLook() }, ...LOOKS };
/** Made to go with the color and size of the tile, by the rules the catalog is drawn with. */
const MADE = (['travertine', 'limestone', 'stone', 'concrete', 'wood', 'cloth', 'terrazzo', 'speckled', 'brick', 'metal'] as const).map(kind => ({ key: `made-${kind}` as const, kind, name: kind === 'limestone' ? 'Fine-grained stone' : kind === 'stone' ? 'Stone, veins and clouds' : TILE_KINDS[kind] }));
type Start = keyof typeof STARTS | (typeof MADE)[number]['key'];
type LookOf = Pick<Material, 'veins' | 'relief' | 'marks' | 'bumps'>;
const lookFor = (m: Material, k: Start): LookOf => { const made = MADE.find(x => x.key === k); return made ? faceOf(made.kind, m.color, null, m.finish, Math.max(...m.size), m.variation) : STARTS[k as keyof typeof STARTS].look; };
const isLook = (m: Material, k: Start) => { const l = lookFor(m, k); return JSON.stringify([m.veins, m.relief, m.marks, m.bumps]) === JSON.stringify([l.veins, l.relief, l.marks, l.bumps]); };
const ALL_STARTS: (readonly [Start, string])[] = [...(Object.keys(STARTS) as (keyof typeof STARTS)[]).map(k => [k, STARTS[k].name] as const), ...MADE.map(x => [x.key, x.name] as const)];
const MARKS = [['veins', 'Veins'], ['layers', 'Layers'], ['chips', 'Chips or grains'], ['trowel', 'Trowel strokes'], ['wood', 'Wood grain'], ['cloth', 'Threads'], ['cleft', 'Split layers'], ['streaks', 'Fine streaks, as in marble'], ['broken', 'Broken veins, as in marble']] as const;
const BUMPS = [['uneven', 'Uneven, like stone or glaze'], ['flutes', 'Ribs'], ['waves', 'Waves'], ['bevel', 'Beveled edges'], ['cushion', 'Cushion edges'], ['pyramid', 'Pyramid'], ['ledger', 'Stacked stone (ledger)'], ['weave', 'Woven'], ['dots', 'Raised rounds'], ['grain', 'Brushed grain']] as const;

/** Veins, clouds and relief. */
function Look({ m, units, set }: { m: Material; units: Units; set: (patch: Partial<Material>) => void }) {
  const { veins, relief } = m, marked = veins.amount > 0 || veins.clouds > 0;
  const start = !marked && !relief.height ? 'plain' : ALL_STARTS.find(([k]) => isLook(m, k))?.[0] ?? 'own';
  const vein = (patch: Partial<Material['veins']>) => set({ veins: { ...veins, ...patch } }), bump = (patch: Partial<Material['relief']>) => set({ relief: { ...relief, ...patch } });
  const wear = (motif: Material['motif']) => set(motif ? { motif, color: averageOf(motif, m) } : { motif: undefined, color: m.motif?.colors[0] ?? m.color });
  return <>
    {bearsMotif(m) && <><h3>Pattern on its face</h3>
    <Row label="Pattern"><Choice label="Pattern on its face" value={m.motif && isMotif(m.motif.kind) ? m.motif.kind : 'none'} options={[['none', 'None'], ...Object.entries(MOTIFS).map(([k, x]) => [k as MotifKind, x.name[0].toUpperCase() + x.name.slice(1)] as const)]}
      onChange={k => wear(k === 'none' ? undefined : { kind: k, colors: m.motif?.colors ?? motifColors(k, m, [m.color], null).colors })} /></Row>
    {m.motif && <Row label="Its colors">{m.motif.colors.map((c, i) => <input key={i} type="color" aria-label={i ? `Pattern color ${i}` : 'Ground color'} value={c} onChange={e => wear({ kind: m.motif!.kind, colors: m.motif!.colors.map((x, n) => n === i ? e.target.value : x) })} />)}</Row>}
    {m.motif && <p className="hint">Our own drawing of that kind, not the maker’s. Compare it with a sample.</p>}</>}
    <h3>Markings and surface</h3>
    <Row label="Start from"><Choice label="Look" value={start as Start | 'own'} options={[...(start === 'own' ? [['own', 'Your own settings'] as const] : []), ...ALL_STARTS]}
      onChange={k => { if (k !== 'own') set({ marks: undefined, bumps: undefined, ...structuredClone(lookFor(m, k)) }); }} /></Row>
    {veins.amount > 0 && <Row label="Markings are"><Choice label="Kind of markings" value={m.marks ?? 'veins'} options={MARKS} onChange={k => set({ marks: k === 'veins' ? undefined : k })} /></Row>}
    <Row label={m.marks ? 'How strong' : 'Veins'}><NumberInput label="Veins" unit="%" min={0} max={100} value={veins.amount} onChange={amount => vein({ amount })} /></Row>
    <Row label="Clouds"><NumberInput label="Clouds" unit="%" min={0} max={100} value={veins.clouds} onChange={clouds => vein({ clouds })} /></Row>
    {marked && <>
      <Row label="Their color"><input type="color" aria-label="Marking color" value={veins.color} onChange={e => vein({ color: e.target.value })} /></Row>
      <Row label="About this far apart"><LengthInput label="Marking spacing" units={units} min={2} max={5000} value={veins.spacing} onChange={spacing => vein({ spacing })} /></Row></>}
    <Row label="Uneven by"><LengthInput label="Relief height" units={units} min={0} max={40} value={relief.height} onChange={height => bump({ height })} /></Row>
    {relief.height > 0 && <Row label="The relief is"><Choice label="Kind of relief" value={m.bumps ?? 'uneven'} options={BUMPS} onChange={k => set({ bumps: k === 'uneven' ? undefined : k, relief: USUAL_RELIEF[k] })} /></Row>}
    {relief.height > 0 && <Row label="High points apart"><LengthInput label="Relief spacing" units={units} min={0.5} max={2000} value={relief.spacing} onChange={spacing => bump({ spacing })} /></Row>}
    <p className="hint">For the 3D view and pictures only, and different on every tile. {m.product ? `${LIKENESS} Put it right here and press “Save to library”: every size of this color is then drawn your way in new jobs.` : 'The pattern is made up, not a picture of a product: match it by eye to a sample.'}
      “Uneven by” is from the lowest to the highest point of a face; with a structured or natural finish it breaks in steps like split stone. Ribs, waves, beveled and cushion edges, pyramids and stacked stone stand out at their true depth, and a cut shows their profile; “Thickness” is then their highest point. Cuts, mortar and grout still count the face as flat.</p>
  </>;
}

const GRAINS = [['any', 'Any way'], ['level', 'Level, or left to right'], ['upright', 'Upright, or bottom to top'], ['drawn', 'Along each piece, as drawn']] as const;

/** What a fired test tile says about how much the clay shrinks. */
function Clay({ clay, set }: { clay: NonNullable<Material['clay']>; set: (clay: NonNullable<Material['clay']>) => void }) {
  const lost = (n: number | null) => n === null ? '' : `${((1 - n / clay.mark) * 100).toFixed(1)}%`;
  return <>
    <Row label="Line on the wet clay"><LengthInput label="Line on the wet clay" units="mm" min={10} max={1000} value={clay.mark} onChange={mark => set({ mark, along: null, across: null })} /></Row>
    <Row label="After firing, along"><MaybeLengthInput label="After firing, along" units="mm" value={clay.along} onChange={along => set({ ...clay, along })} /></Row>
    <Row label="After firing, across"><MaybeLengthInput label="After firing, across" units="mm" value={clay.across} onChange={across => set({ ...clay, across })} /></Row>
    {clay.along !== null && clay.across !== null && <p className="hint">It shrinks {lost(clay.along)} along and {lost(clay.across)} across.</p>}
    <p className="hint">These are in millimetres in every job, because a 32nd of an inch would be too coarse. Roll a test slab, draw this line on it twice, once the way you rolled and once across, then dry, glaze and fire it as you will the tiles, and measure both. A machine cuts stiffer clay than a cutter does, so draw the lines at the stage you will cut at.
      Pieces of an inlay or a drawn border in this tile are then found under Cutting, with files for cutters. The width and height above count only where it is laid as whole tile; the thickness is the finished one.</p>
  </>;
}

/** About a square foot of a small tile, to correct: counted across and up at its size, with 1/8 in joints. An even number of rows fits any way of laying them. */
const newSheet = (m: Material): NonNullable<Material['sheet']> => { const joint = 3.175, n = (size: number) => Math.max(1, Math.round(304.8 / (size + joint))); return { across: Math.max(2, n(m.size[0])), up: Math.max(2, 2 * Math.round(n(m.shape === 'hexagon' ? m.size[0] * Math.sqrt(3) / 2 : m.size[1]) / 2)), joint, offset: 0 }; };

function describe(m: Material, units: Units, currency: string): string {
  const length = (mm: number) => formatLength(mm, units, false);
  const size = m.type === 'strip' ? `${KIND_WORDS.strip}, ${formatRun(m.size[0], units)} long` : !isTile(m) ? KIND_WORDS[m.type] : faceWords(m, length);
  return m.price ? `${size}, ${money(m.price.amount, currency)} per ${perWords(m)}` : size;
}

/** The job's materials and the user's library side by side, with the chosen material to edit. */
export function MaterialsView({ job, fixtures, onFixtures, onEdit }: { job: Job; /** Choosing fixtures is open. */ fixtures: boolean; onFixtures: () => void; onEdit: (patch: Partial<Job>) => void }) {
  const [id, setId] = useState((job.layers[0] && cutFrom(job.layers[0])[0]) ?? job.materials[0]?.id ?? ''), [library, setLibrary] = useState<Library>({ materials: [], problem: '' }), [home, setHome] = useState(false), [only, setOnly] = useState(false), [message, setMessage] = useState(''), [shop, setShop] = useState<{ replace: Material | null } | null>(null);
  useEffect(() => { let here = true; const load = () => void loadLibrary().then(l => { if (here) setLibrary(l); }), stop = onOthersChange(load); load(); void atHome().then(h => { if (here) setHome(h); }); return () => { here = false; stop(); }; }, []);
  const units = job.units, m = job.materials.find(x => x.id === id), kept = library.materials.find(x => x.id === id);

  const store = async (change: (list: Material[]) => Material[], done = '') => {
    try { setLibrary(await changeLibrary(change)); setMessage(done); } catch (e) { setMessage(`The library was not changed. ${(e as Error).message}`); }
  };
  const setJobMaterial = (next: Material) => {
    const why = conflict(job, next);
    setMessage(why ?? '');
    if (!why) { onEdit({ materials: put(job.materials, next) }); setId(next.id); }
  };
  const set = (patch: Partial<Material>) => setJobMaterial(editMaterial(m!, patch)), sheet = (patch: Partial<NonNullable<Material['sheet']>>) => { const next = { ...m!.sheet!, ...patch }; if (next.across * next.up > 1) set({ sheet: next }); else setMessage('A sheet holds more than one tile.'); };
  const remove = () => { onEdit(withoutMaterial(job, m!.id)); setId(''); setMessage(''); };
  const read = async () => {
    try {
      const file = await openText();
      if (!file) return;
      const found = readMaterials(file.text), before = (await loadLibrary()).materials.length;
      const after = await changeLibrary(list => merge(list, found));
      setLibrary(after);
      setMessage(`${after.materials.length - before} of the file's ${found.length} materials were added. The rest were already in your library.`);
    } catch (e) { setMessage(`Nothing was added. ${(e as Error).message}`); }
  };

  const { catalog } = useCatalog(), news = useMemo(() => new Map(catalog ? newsOf(job, catalog).map(n => [n.id, n] as const) : []), [catalog, job.materials, job.parts]);

  if (fixtures) return <FixturesView job={job} onEdit={onEdit} onClose={onFixtures} />;
  if (shop) return <CatalogView job={job} replace={shop.replace} onEdit={onEdit} onClose={chosen => { setShop(null); if (chosen) { setId(chosen); setMessage(''); } }} />;

  const swap = (n: News, at: News['instead'][number]) => { try { const p = catalog!.products.find(p => p.id === at.product)!, i = p.items.find(i => (i.sku ?? i.name) === at.item)!, had = job.materials.find(x => x.id === n.id)!; onEdit({ materials: useProduct(job, catalog!, p, i, { replace: n.id, coverage: had.packFor && coverageChoices(p, i).some(c => c.how === had.packFor) ? had.packFor : undefined }).job.materials }); setMessage(''); } catch (e) { setMessage((e as Error).message); } };
  const item = (x: Material, action: React.ReactNode = null, chosen = false) => <li key={x.id}>
    <button className="material" aria-pressed={chosen} disabled={action !== null} onClick={() => { setId(x.id); setMessage(''); }}>
      <i style={{ background: x.color }} /><span>{x.name}{action === null && (openOf(x) === 'own' || openOf(x) === 'catalog') && <UnprovenMark of={x} />}<small>{describe(x, units, job.currency)}</small>{x.sku && <small>{x.maker}, item {x.sku}</small>}{action === null && openOf(x) === 'stand-in' && used.includes(x) && <small className="caution">Stand-in</small>}{action === null && news.has(x.id) && <small className="caution">{news.get(x.id)!.what === 'gone' ? 'Perhaps discontinued' : 'Changed since you chose it'}</small>}</span></button>{action}</li>;

  // What the drawing uses comes first; the stand-ins every job starts with would otherwise push it out of sight.
  const drawn = JSON.stringify([job.surfaces, job.layers]), all = [...job.materials.filter(isTile), ...job.materials.filter(x => !isTile(x))], [used, spare] = [true, false].map(on => all.filter(x => drawn.includes(`"${x.id}"`) === on)), shown = only && used.some(openOf) ? used.filter(openOf) : used;

  return <div className="materials">
    <section aria-label="Material lists">
      <button className="main shop" onClick={() => setShop({ replace: null })}>Find real products</button>
      <button className="shop" onClick={onFixtures}>{job.parts.some(p => p.fixture) ? 'Change the fixtures' : 'Choose fixtures and glass'}</button>
      <h2>In this job</h2>
      <UnprovenLine of={used} open={only} onOpen={setOnly} how="Compare each with the box or the data sheet, then tick it at the end of its form." />
      {used.length > 0 ? <ul>{shown.map(x => item(x, null, x === m))}</ul> : <p className="hint">Nothing is laid yet.</p>}
      {spare.length > 0 && <><h2>At hand, not used yet</h2>{spare.every(x => openOf(x) === 'stand-in') && <p className="hint">Stand-ins to start from, not products you can order.</p>}<ul>{spare.map(x => item(x, null, x === m))}</ul></>}
      <div className="actions">{ADD.map(([type, words]) => <button key={type} onClick={() => setJobMaterial(newMaterial(type))}>{words}</button>)}</div>
      <h2>Your library</h2>
      {library.problem ? <>
        <p className="problem" role="alert">{library.problem}</p>
        <button onClick={async () => { download(await libraryText(), 'tile-materials-unreadable.json'); if (confirm('A copy is being downloaded. Start a new, empty library?')) setLibrary(await forgetLibrary()); }}>Save a copy and start again</button>
      </> : <>
        <p className="hint">Materials to use in other jobs. {home ? WEB ? 'Shared by everybody in the company, and seen by the assistants.' : 'Kept in the jobs folder on this PC, where every window and the assistant see it.' : 'Kept in this browser on this PC, so save it to a file as a backup.'}</p>
        <ul aria-label="Library">{library.materials.map(x => {
          const mine = job.materials.find(y => y.id === x.id);
          return item(x, <span className="actions">
            {!mine ? <button onClick={() => setJobMaterial(x)}>Add to job</button> : same(mine, x) ? <em>In this job</em>
              : <><button onClick={() => setJobMaterial(x)} title={`Replaces “${mine.name}”`}>Update the job</button><button onClick={() => setJobMaterial(copyOf(x))}>Add as new</button></>}
            <button aria-label={`Remove ${x.name} from the library`} onClick={() => { if (confirm(`Remove “${x.name}” from your library? Jobs that use it keep their copy.`)) store(list => list.filter(y => y.id !== x.id)); }}>×</button></span>);
        })}</ul>
        <button onClick={read}>Add from a file</button> <button disabled={!library.materials.length} onClick={async () => download(await libraryText(), 'tile-materials.json')}>Save to a file</button>
      </>}
    </section>
    <section aria-label="Material">
      {message && <p role="alert" className="caution">{message}</p>}
      {!m ? <p className="hint">Choose a material to see or change it.</p> : <div className="material-page"><MaterialPicture m={m} job={job} catalog={catalog} /><div className="material-form">
        <h2>{m.name}</h2>
        {!hasSource(m) && <p className="standin">This is a stand-in, not a product you can order. <button onClick={() => setShop({ replace: m })}>Choose a real product</button></p>}
        {news.has(m.id) && <p className="standin">{news.get(m.id)!.says} {news.get(m.id)!.instead.map(x => <button key={`${x.product}/${x.item}`} onClick={() => swap(news.get(m.id)!, x)}>{news.get(m.id)!.what === 'gone' ? `Use ${x.name}` : 'Take it as it is now'}</button>)}</p>}
        {!m.verified && m.product && <p className="hint">{standing(m)}.</p>}
        <Row label="Name"><TextInput label="Material name" value={m.name} onChange={name => set({ name })} /></Row>
        <Row label="Brand, product"><TextInput label="Brand and product" optional placeholder="not entered" value={m.maker} onChange={maker => set({ maker })} /></Row>
        <Row label="Item number"><TextInput label="Item number" optional placeholder="not entered" value={m.sku ?? ''} onChange={sku => set({ sku })} /></Row>
        {m.type === 'strip' && <>
          <Row label="Length of one"><LengthInput label="Strip length" units={units} min={10} max={1e6} value={m.size[0]} onChange={n => set({ size: [n, m.size[1]] })} /></Row>
          <Row label="Width"><LengthInput label="Strip width" units={units} min={0.5} max={2000} value={m.size[1]} onChange={n => set({ size: [m.size[0], n] })} /></Row>
          <p className="hint">Anything sold by length: metal trim, bullnose, a movement profile, waterproofing band for corners.</p>
        </>}
        {isTile(m) && <>
          <Row label="Kind"><Choice label="Material kind" value={m.type as (typeof KINDS)[number][0]} options={KINDS} onChange={type => set({ type })} /></Row>
          <Row label="Shape"><Choice label="Shape" value={m.shape as Shape} options={SHAPES} onChange={shape => set({ shape })} /></Row>
          {oneSize(m.shape) ? <Row label={m.shape === 'hexagon' ? 'Across the flats' : m.shape === 'fish-scale' ? 'Width' : m.shape === 'round' ? 'Across' : m.shape === 'pebble' ? 'About across' : 'Point to point'}><LengthInput label={m.shape === 'hexagon' ? 'Across the flats' : 'Tile width'} units={units} min={3} max={5000} value={m.size[0]} onChange={n => set({ size: [n, n] })} /></Row> : <>
            <Row label={m.shape === 'triangle' ? 'Base' : 'Width'}><LengthInput label="Tile width" units={units} min={3} max={5000} value={m.size[0]} onChange={n => set({ size: [n, m.size[1]] })} /></Row>
            <Row label={m.shape === 'picket' ? 'Point to point' : 'Height'}><LengthInput label="Tile height" units={units} min={3} max={5000} value={m.size[1]} onChange={n => set({ size: [m.size[0], n] })} /></Row></>}
          {m.shape === 'picket' && <><Row label="Length of a point"><LengthInput label="Length of a point" units={units} min={0.5} max={m.size[1] * 0.49} value={m.point} onChange={point => set({ point })} /></Row>
            <p className="hint">How much of the length each pointed end takes up: half of what is left when the straight side is taken off the whole length.</p></>}
          {(m.shape === 'diamond' || m.shape === 'lantern') && <p className="hint">Measure from corner to corner, both ways.</p>}
          {m.shape === 'fish-scale' && <p className="hint">The top is drawn as a half round of this width, and the hollows below so that they follow the scales of the next row.</p>}
          {m.shape === 'pebble' && <p className="hint">About how large the stones are. They are drawn by a rule of our own, each one different, not as they lie on the real sheet.</p>}
          {m.shape === 'triangle' && <p className="hint">The two sides beside the base are taken to be equally long. A square cut from corner to corner is a triangle half as high as its base.</p>}
          <Row label="Thickness"><LengthInput label="Thickness" units={units} min={0.5} max={300} value={m.thickness} onChange={thickness => set({ thickness })} /></Row>
          <p className="hint">Use measured sizes, not the name on the box: a “3 x 6” tile is often a little smaller.</p>
          <Row label="Sizes differ by up to"><MaybeLengthInput label="Difference in size" units={units} value={m.spread.size} onChange={size => set({ spread: { ...m.spread, size } })} /></Row>
          <Row label="Out of flat by up to"><MaybeLengthInput label="Out of flat" units={units} value={m.spread.bow} onChange={bow => set({ spread: { ...m.spread, bow } })} /></Row>
          <p className="hint">From the data sheet, or measured: compare the longest and shortest of ten tiles, and lay a straight edge along their sides. The app uses them to check joints and level edges.</p>
          {m.laidAs ? <p className="hint">Made for one pattern: {m.laidAs.pattern.replace('-', ' ')}. Laying it takes that pattern{m.laidAs.other ? ', and the small tile that comes on the same sheet' : ''}.</p> : m.shape !== 'rectangle' && m.shape !== 'hexagon' ? <p className="hint">If it comes on sheets, add a tile set for the sheet and choose it at “Bought as” in the layer.</p> :
          <label className="tick"><input type="checkbox" checked={m.sheet !== null} onChange={e => set({ sheet: e.target.checked ? newSheet(m) : null })} /> Small tile that comes mounted on sheets</label>}
          {m.sheet && <>
            <Row label="Tiles across"><NumberInput label="Tiles across a sheet" min={1} max={500} value={m.sheet.across} onChange={n => sheet({ across: Math.round(n) })} /></Row>
            <Row label="Rows"><NumberInput label="Rows on a sheet" min={1} max={500} value={m.sheet.up} onChange={n => sheet({ up: Math.round(n) })} /></Row>
            <Row label="Joint on the sheet"><LengthInput label="Joint on the sheet" units={units} min={0} max={20} value={m.sheet.joint} onChange={joint => sheet({ joint })} /></Row>
            {m.shape === 'rectangle' && <Row label="Each row moves by"><NumberInput label="Row offset on the sheet" unit="%" min={0} max={100} value={m.sheet.offset * 100} onChange={n => sheet({ offset: n / 100 })} /></Row>}
            <p className="hint">One sheet holds {perSheet(m)} tiles, is {sheetSize(m).map(n => formatLength(n, units)).join(' × ')} and covers {formatArea(sheetArea(m), units)} with its joints. Compare that with a real one. It is counted and priced by the sheet.</p></>}
        </>}
        {isTile(m) && m.shape === 'rectangle' && !m.clay && <><Row label="In an inlay, veins run"><Choice label="Direction in an inlay" value={m.grain} options={GRAINS} onChange={grain => set({ grain })} /></Row>
          {m.grain !== 'any' && <p className="hint">{m.grain === 'drawn' ? 'The veins follow the length of each piece, a little to one side or the other, as in a petal. ' : ''}Its pieces are then only turned right round on the slab, which takes more stone. The veins are taken to run along the long side of a tile or slab, or along the width you entered when it is square. The drawing and the 3D view show the way they run, not the veins of your own slab.</p>}</>}
        {m.type === 'tile' && m.shape === 'rectangle' && <>
          <label className="tick"><input type="checkbox" checked={m.clay !== null} onChange={e => set({ clay: e.target.checked ? { mark: 100, along: null, across: null } : null })} /> I make this tile myself, from clay</label>
          {m.clay && <Clay clay={m.clay} set={clay => { if (Object.values({ a: clay.along, b: clay.across }).some(n => n !== null && (n > clay.mark || n < clay.mark / 2))) setMessage('Clay shrinks, but not to less than half: check the lengths after firing.'); else set({ clay }); }} />}</>}
        <Row label="Color"><input type="color" aria-label="Color" value={m.color} onChange={e => set(m.product && isTile(m) ? recolored(m, e.target.value) : { color: e.target.value })} /></Row>
        {isTile(m) && <>
          <div className="finishes" role="group" aria-label="Finish"><span>Finish</span>{SURFACE_IDS.map(k => <button key={k} aria-pressed={surfaceOf(m) === k} title={SURFACES[k].about} onClick={() => set({ surface: k })}><img src={FINISH_PICTURES[k]} alt="" />{SURFACES[k].name}</button>)}</div>
          <p className="hint">{SURFACES[surfaceOf(m)].about}.{m.finishWords ? ` Its maker says “${m.finishWords}”.` : ''} Decides how it shines in 3D and pictures.</p>
          <Row label="Sides"><Choice label="Sides" value={m.edge ?? 'unknown'} options={SIDES} onChange={k => set({ edge: k === 'unknown' ? undefined : k })} /></Row>
          <Row label="Shade variation"><NumberInput label="Shade variation" unit="%" min={0} max={100} value={m.variation} onChange={variation => set({ variation })} /></Row>
          <p className="hint">How much lighter or darker one tile is than the next, in the 3D view and pictures.</p>
          <Look m={m} units={units} set={set} />
        </>}
        {m.type === 'set' && <p className="hint">For tile that is sold together: a sheet of octagons with their dots, a box of four sizes, herringbone on mesh. Choose it at “Bought as” in the layer it is for. The tiles in it stay materials of their own, for their size, look and use; only what a sheet or box covers and costs is entered here.</p>}
        {m.type !== 'set' && <><h3>Where it can be used</h3>
        {USES.filter(([k]) => k !== 'floors' || isTile(m)).map(([k, words]) => <Row key={k} label={words}><Choice label={words} value={m[k]} options={ANSWERS} onChange={v => set({ [k]: v })} /></Row>)}
        {isTile(m) && <Row label="Wet DCOF"><DecimalInput label="Wet DCOF" min={0} max={2} value={m.dcof} onChange={dcof => set({ dcof })} /></Row>}
        <p className="hint">Copy this from the maker's data sheet. The app only compares it with where you use the material.</p></>}
        <h3>How it is sold</h3>
        <Row label="Comes in a"><Choice label="Pack" value={m.pack.kind} options={PACKS[m.type]} onChange={kind => set({ pack: { ...m.pack, kind }, ...(m.type === 'strip' && m.price?.per === 'piece' ? { price: { ...m.price, per: 'pack' } } : {}) })} /></Row>
        {m.type === 'grout' || m.type === 'sealant' ? <Row label={`One ${m.pack.kind} ${m.type === 'grout' ? 'makes' : 'holds'}`}><VolumeInput label={m.type === 'grout' ? 'Pack makes' : 'Pack holds'} value={m.pack.litres} onChange={litres => set({ pack: { ...m.pack, litres } })} /></Row> : m.type === 'strip' && m.pack.kind !== 'box' ? null : <>
          {(isTile(m) || m.type === 'strip') && !(m.sheet && m.pack.kind === 'sheet') && <Row label={`${m.sheet ? 'Sheets' : 'Pieces'} in a ${m.pack.kind}`}><CountInput label="Pieces in a pack" value={m.pack.pieces} onChange={pieces => set({ pack: { ...m.pack, pieces } })} /></Row>}
          {m.type !== 'strip' && !(m.sheet && m.pack.kind === 'sheet') && <Row label={`One ${m.pack.kind} covers`}><AreaInput label="Pack covers" units={units} value={m.pack.area} onChange={area => set({ pack: { ...m.pack, area } })} /></Row>}
          {m.type === 'mortar' && <p className="hint">Use the coverage the data sheet gives for the trowel you will use, and less if you also butter the backs.</p>}
          {m.type === 'waterproofing' && <p className="hint">For liquids, use the coverage with all the coats the maker asks for.</p>}</>}
        {m.packFor && <p className="hint">Coverage for: {m.packFor}.</p>}
        {(m.type === 'grout' || m.type === 'sealant') && m.joints && <p className="hint">For joints of {formatLength(m.joints[0], units)} to {formatLength(m.joints[1], units)}.</p>}
        <Row label="Price"><MoneyInput label="Price" currency={job.currency} value={m.price?.amount ?? null}
          onChange={amount => set({ price: amount === null ? null : { amount, per: m.price?.per ?? (!isTile(m) ? 'pack' : units === 'in' ? 'sqft' : 'm2') } })} /></Row>
        {m.price && pers(m).length > 1 && <Row label="Price is for"><Choice label="Price is for" value={m.price.per} onChange={per => set({ price: { ...m.price!, per } })}
          options={pers(m).map(per => [per, `one ${perWords(m, per)}`] as const)} /></Row>}
        <h3>Source</h3>
        <Row label="Values from"><TextInput label="Source" optional placeholder="data sheet, or measured by" value={m.source} onChange={source => set({ source })} /></Row>
        <label className="tick"><input type="checkbox" checked={m.verified} disabled={!hasSource(m)} onChange={e => set({ verified: e.target.checked })} /> I checked these values against the real product</label>
        <p className="hint">Changing the size, finish, use or pack clears this, so it gets checked again.</p>
        {materialNotes(m, units).map(n => <p key={n} className="caution">{n}</p>)}
        <div className="actions">
          {!kept ? <button onClick={() => store(list => put(list, m), 'Saved to your library.')}>Save to library</button> : same(kept, m) ? <em>Saved in your library</em>
            : <><button onClick={() => store(list => put(list, m), 'Your library was updated.')}>Replace “{kept.name}” in the library</button>
              <button onClick={() => store(list => put(list, copyOf(m)), 'Saved to your library as a new material.')}>Save as new in the library</button></>}
          <button onClick={() => setJobMaterial(copyOf(m, `${m.name} copy`))}>Duplicate</button>
          <button className="remove" disabled={usedBy(job, m.id).length > 0} onClick={remove}>Remove from job</button>
        </div>
        {usedBy(job, m.id).length > 0 && <p className="hint">Used by {usedBy(job, m.id).map(l => l.name).join(', ')}.</p>}
      </div></div>}
    </section>
  </div>;
}
