import { useEffect, useState } from 'react';
import { cutFrom, plainLook, type Job, type Material } from '../core/job.ts';
import { conflict, copyOf, editMaterial, hasSource, materialNotes, merge, put, readMaterials, same, usedBy } from '../core/library.ts';
import { LOOKS, newMaterial } from '../core/starter.ts';
import { formatLength, type Units } from '../core/units.ts';
import { AreaInput, Choice, CountInput, LengthInput, money, MoneyInput, NumberInput, Row, TextInput, VolumeInput } from './fields.tsx';
import { FacePreview } from './FacePreview.tsx';
import { download, openText } from './files.ts';
import { changeLibrary, forgetLibrary, libraryText, loadLibrary, onOtherWindow } from './libraryStore.ts';

const KINDS = [['tile', 'Tile (ceramic, porcelain, cement)'], ['stone', 'Stone'], ['glass', 'Glass']] as const;
const SHAPES = [['rectangle', 'Rectangle'], ['hexagon', 'Hexagon']] as const;
const FINISHES = [['gloss', 'Gloss'], ['satin', 'Satin or honed'], ['matte', 'Matte'], ['textured', 'Textured']] as const;
const ANSWERS = [['unknown', 'Not known'], ['yes', 'Suitable'], ['no', 'Not suitable']] as const;
const TILE_PACKS = [['box', 'Box'], ['sheet', 'Sheet']] as const, GROUT_PACKS = [['bag', 'Bag'], ['pail', 'Pail'], ['box', 'Box']] as const;
const USES = [['wetAreas', 'Wet areas'], ['floors', 'Floors'], ['exterior', 'Outdoors']] as const;

const STARTS = { plain: { name: 'One flat color', look: plainLook() }, ...LOOKS };
type Start = keyof typeof STARTS;
const isLook = (m: Material, { look }: (typeof STARTS)[Start]) => JSON.stringify([m.veins, m.relief]) === JSON.stringify([look.veins, look.relief]);

/** Veins, clouds and relief, with a picture of one face. */
function Look({ m, units, set }: { m: Material; units: Units; set: (patch: Partial<Material>) => void }) {
  const { veins, relief } = m, marked = veins.amount > 0 || veins.clouds > 0;
  const start = !marked && !relief.height ? 'plain' : (Object.keys(STARTS) as Start[]).find(k => isLook(m, STARTS[k])) ?? 'own';
  const vein = (patch: Partial<Material['veins']>) => set({ veins: { ...veins, ...patch } }), bump = (patch: Partial<Material['relief']>) => set({ relief: { ...relief, ...patch } });
  return <>
    <h3>Markings and surface</h3>
    <FacePreview m={m} />
    <Row label="Start from"><Choice label="Look" value={start as Start | 'own'} options={[...(start === 'own' ? [['own', 'Your own settings'] as const] : []), ...(Object.keys(STARTS) as Start[]).map(k => [k, STARTS[k].name] as const)]}
      onChange={k => { if (k !== 'own') set(structuredClone(STARTS[k].look)); }} /></Row>
    <Row label="Veins"><NumberInput label="Veins" unit="%" min={0} max={100} value={veins.amount} onChange={amount => vein({ amount })} /></Row>
    <Row label="Clouds"><NumberInput label="Clouds" unit="%" min={0} max={100} value={veins.clouds} onChange={clouds => vein({ clouds })} /></Row>
    {marked && <>
      <Row label="Their color"><input type="color" aria-label="Marking color" value={veins.color} onChange={e => vein({ color: e.target.value })} /></Row>
      <Row label="About this far apart"><LengthInput label="Marking spacing" units={units} min={2} max={5000} value={veins.spacing} onChange={spacing => vein({ spacing })} /></Row></>}
    <Row label="Uneven by"><LengthInput label="Relief height" units={units} min={0} max={20} value={relief.height} onChange={height => bump({ height })} /></Row>
    {relief.height > 0 && <Row label="High points apart"><LengthInput label="Relief spacing" units={units} min={0.5} max={2000} value={relief.spacing} onChange={spacing => bump({ spacing })} /></Row>}
    <p className="hint">For the 3D view and pictures only, and different on every tile. The pattern is made up, not a picture of a product: match it by eye to a sample.
      “Uneven by” is from the lowest to the highest point of a face; with the Textured finish it breaks in steps like split stone. Cuts and grout still count the face as flat.</p>
  </>;
}

export const perWords = (m: Material, per = m.price?.per): string => ({ piece: 'piece', pack: m.pack.kind, sqft: 'sq ft', m2: 'm²' })[per ?? 'pack'];
function describe(m: Material, units: Units, currency: string): string {
  const length = (mm: number) => formatLength(mm, units, false);
  const size = m.type === 'grout' ? 'Grout' : m.shape === 'hexagon' ? `${length(m.size[0])} hexagon` : `${length(m.size[0])} × ${length(m.size[1])}`;
  return m.price ? `${size}, ${money(m.price.amount, currency)} per ${perWords(m)}` : size;
}

/** The job's materials and the user's library side by side, with the chosen material to edit. */
export function MaterialsView({ job, onEdit }: { job: Job; onEdit: (patch: Partial<Job>) => void }) {
  const [id, setId] = useState((job.layers[0] && cutFrom(job.layers[0])[0]) ?? job.materials[0]?.id ?? ''), [library, setLibrary] = useState(loadLibrary), [message, setMessage] = useState('');
  useEffect(() => onOtherWindow(() => setLibrary(loadLibrary())), []);
  const units = job.units, m = job.materials.find(x => x.id === id), kept = library.materials.find(x => x.id === id);

  const store = (change: (list: Material[]) => Material[], done = '') => {
    try { setLibrary(changeLibrary(change)); setMessage(done); } catch (e) { setMessage(`The library was not changed. ${(e as Error).message}`); }
  };
  const setJobMaterial = (next: Material) => {
    const why = conflict(job, next);
    setMessage(why ?? '');
    if (!why) { onEdit({ materials: put(job.materials, next) }); setId(next.id); }
  };
  const set = (patch: Partial<Material>) => setJobMaterial(editMaterial(m!, patch));
  const remove = () => { onEdit({ materials: job.materials.filter(x => x !== m) }); setId(''); setMessage(''); };
  const read = async () => {
    try {
      const file = await openText();
      if (!file) return;
      const found = readMaterials(file.text), before = loadLibrary().materials.length;
      const after = changeLibrary(list => merge(list, found));
      setLibrary(after);
      setMessage(`${after.materials.length - before} of the file's ${found.length} materials were added. The rest were already in your library.`);
    } catch (e) { setMessage(`Nothing was added. ${(e as Error).message}`); }
  };

  const item = (x: Material, action: React.ReactNode = null, chosen = false) => <li key={x.id}>
    <button className="material" aria-pressed={chosen} disabled={action !== null} onClick={() => { setId(x.id); setMessage(''); }}>
      <i style={{ background: x.color }} /><span>{x.name}<small>{describe(x, units, job.currency)}</small>{!x.verified && <small className="caution">Not checked</small>}</span></button>{action}</li>;

  return <div className="materials">
    <section aria-label="Material lists">
      <h2>In this job</h2>
      <ul>{[...job.materials.filter(x => x.type !== 'grout'), ...job.materials.filter(x => x.type === 'grout')].map(x => item(x, null, x === m))}</ul>
      <button onClick={() => setJobMaterial(newMaterial('tile'))}>Add a tile</button> <button onClick={() => setJobMaterial(newMaterial('grout'))}>Add a grout</button>
      <h2>Your library</h2>
      {library.problem ? <>
        <p className="problem" role="alert">{library.problem}</p>
        <button onClick={() => { download(libraryText(), 'tile-materials-unreadable.json'); if (confirm('A copy is being downloaded. Start a new, empty library?')) setLibrary(forgetLibrary()); }}>Save a copy and start again</button>
      </> : <>
        <p className="hint">Materials to use in other jobs. Kept in this browser on this PC, so save it to a file as a backup.</p>
        <ul aria-label="Library">{library.materials.map(x => {
          const mine = job.materials.find(y => y.id === x.id);
          return item(x, <span className="actions">
            {!mine ? <button onClick={() => setJobMaterial(x)}>Add to job</button> : same(mine, x) ? <em>In this job</em>
              : <><button onClick={() => setJobMaterial(x)} title={`Replaces “${mine.name}”`}>Update the job</button><button onClick={() => setJobMaterial(copyOf(x))}>Add as new</button></>}
            <button aria-label={`Remove ${x.name} from the library`} onClick={() => { if (confirm(`Remove “${x.name}” from your library? Jobs that use it keep their copy.`)) store(list => list.filter(y => y.id !== x.id)); }}>×</button></span>);
        })}</ul>
        <button onClick={read}>Add from a file</button> <button disabled={!library.materials.length} onClick={() => download(libraryText(), 'tile-materials.json')}>Save to a file</button>
      </>}
    </section>
    <section aria-label="Material">
      {message && <p role="alert" className="caution">{message}</p>}
      {!m ? <p className="hint">Choose a material to see or change it.</p> : <>
        <h2>{m.name}</h2>
        <Row label="Name"><TextInput label="Material name" value={m.name} onChange={name => set({ name })} /></Row>
        <Row label="Brand, product"><TextInput label="Brand and product" optional placeholder="not entered" value={m.maker} onChange={maker => set({ maker })} /></Row>
        {m.type !== 'grout' && <>
          <Row label="Kind"><Choice label="Material kind" value={m.type} options={KINDS} onChange={type => set({ type })} /></Row>
          <Row label="Shape"><Choice label="Shape" value={m.shape as 'rectangle' | 'hexagon'} options={SHAPES} onChange={shape => set({ shape })} /></Row>
          {m.shape === 'hexagon' ? <Row label="Across the flats"><LengthInput label="Across the flats" units={units} min={3} max={5000} value={m.size[0]} onChange={n => set({ size: [n, n] })} /></Row> : <>
            <Row label="Width"><LengthInput label="Tile width" units={units} min={3} max={5000} value={m.size[0]} onChange={n => set({ size: [n, m.size[1]] })} /></Row>
            <Row label="Height"><LengthInput label="Tile height" units={units} min={3} max={5000} value={m.size[1]} onChange={n => set({ size: [m.size[0], n] })} /></Row></>}
          <Row label="Thickness"><LengthInput label="Thickness" units={units} min={0.5} max={300} value={m.thickness} onChange={thickness => set({ thickness })} /></Row>
          <p className="hint">Use measured sizes, not the name on the box: a “3 x 6” tile is often a little smaller.</p>
        </>}
        <Row label="Color"><input type="color" aria-label="Color" value={m.color} onChange={e => set({ color: e.target.value })} /></Row>
        {m.type !== 'grout' && <>
          <Row label="Finish"><Choice label="Finish" value={m.finish} options={FINISHES} onChange={finish => set({ finish })} /></Row>
          <Row label="Shade variation"><NumberInput label="Shade variation" unit="%" min={0} max={100} value={m.variation} onChange={variation => set({ variation })} /></Row>
          <p className="hint">How much lighter or darker one tile is than the next, in the 3D view and pictures.</p>
          <Look m={m} units={units} set={set} />
        </>}
        <h3>Where it can be used</h3>
        {USES.filter(([k]) => k !== 'floors' || m.type !== 'grout').map(([k, words]) => <Row key={k} label={words}><Choice label={words} value={m[k]} options={ANSWERS} onChange={v => set({ [k]: v })} /></Row>)}
        <p className="hint">Copy this from the maker's data sheet. The app only compares it with where you use the material.</p>
        <h3>How it is sold</h3>
        <Row label="Comes in a"><Choice label="Pack" value={m.pack.kind} options={m.type === 'grout' ? GROUT_PACKS : TILE_PACKS as readonly (readonly [Material['pack']['kind'], string])[]} onChange={kind => set({ pack: { ...m.pack, kind } })} /></Row>
        {m.type === 'grout' ? <Row label={`One ${m.pack.kind} makes`}><VolumeInput label="Pack makes" value={m.pack.litres} onChange={litres => set({ pack: { ...m.pack, litres } })} /></Row> : <>
          <Row label={`Pieces in a ${m.pack.kind}`}><CountInput label="Pieces in a pack" value={m.pack.pieces} onChange={pieces => set({ pack: { ...m.pack, pieces } })} /></Row>
          <Row label={`One ${m.pack.kind} covers`}><AreaInput label="Pack covers" units={units} value={m.pack.area} onChange={area => set({ pack: { ...m.pack, area } })} /></Row></>}
        <Row label="Price"><MoneyInput label="Price" currency={job.currency} value={m.price?.amount ?? null}
          onChange={amount => set({ price: amount === null ? null : { amount, per: m.price?.per ?? (m.type === 'grout' ? 'pack' : units === 'in' ? 'sqft' : 'm2') } })} /></Row>
        {m.price && m.type !== 'grout' && <Row label="Price is for"><Choice label="Price is for" value={m.price.per} onChange={per => set({ price: { ...m.price!, per } })}
          options={(['sqft', 'm2', 'piece', 'pack'] as const).map(per => [per, `one ${perWords(m, per)}`] as const)} /></Row>}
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
      </>}
    </section>
  </div>;
}
