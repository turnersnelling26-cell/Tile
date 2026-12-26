// A picture or pattern on the face of the tile of one layer: bring it in, size it, say what no joint may cut, and let it run on round the corner.
import { useMemo, useRef, useState, type PointerEvent as Press } from 'react';
import { ART_LIMIT, newId, type Artwork, type FieldLayer, type Job, type Print } from '../core/job.ts';
import { bounds } from '../core/geometry.ts';
import { decorated, dpiOf, fitTiles, layersOf, movePrint, moveTile, newPrint, printFindings, printsOn, readArt, shapeOf, shiftFor, tidyPrints, together, unfold } from '../core/prints.ts';
import { laidPattern, laidSketch, layPattern, laySketch, patternOf } from '../core/patternLay.ts';
import { layMural, muralIn, outOfShape } from '../core/muralArtLay.ts';
import { MuralPicker } from './MuralPicker.tsx';
import { PatternPicker } from './PatternPicker.tsx';
import { choicesFor, methodFindings, methodOf } from '../core/decorPlace.ts';
import { linesOf, sheetLine, sheetsHtml, sheetStart, UNPROVEN_PRINT, type SheetAsk } from '../make/printFiles.ts';
import { inOwnKiln } from '../core/myKiln.ts';
import { KilnPart } from './KilnPart.tsx';
import { MakingPart } from './MakingPart.tsx';
import { PrintFiles, SparesRow } from './PrintFiles.tsx';
import { drawingOf } from '../make/printShop.ts';
import { PdfButton } from './PdfButtons.tsx';
import { print } from './print.ts';
import { formatLength, tidy } from '../core/units.ts';
import { plural } from '../core/words.ts';
import { Choice, LengthInput, NumberInput, Row, TextInput } from './fields.tsx';
import { artFile } from './PrintedTile.tsx';
import { hasStone, stoneBeside } from '../view/stoneFile.ts';
import './prints.css';

const KINDS = 'image/jpeg,image/png,image/webp,image/svg+xml';
const REPEATS = [['none', 'Once'], ['grid', 'Side by side'], ['mirror', 'Mirrored each time'], ['half-drop', 'Every other column half up']] as const;
/** A picture that is too large for a job is made smaller here, and one of a kind the app does not keep is turned into a JPEG. */
async function readFile(file: File): Promise<Pick<Artwork, 'kind' | 'data' | 'size'> & { smaller: boolean }> {
  const own = readArt(new Uint8Array(await file.arrayBuffer())); if (own && own.data.length <= ART_LIMIT) return { ...own, smaller: false };
  if (own?.kind === 'svg') throw new Error('This drawing is too large for a job. Save it as a JPEG picture instead.');
  const url = URL.createObjectURL(file), img = new Image();
  try {
    img.src = url; try { await img.decode(); } catch { throw new Error('This file cannot be read as a picture. Take a JPEG, PNG, WebP or SVG; a HEIC photo has to be saved as a JPEG first.'); }
    for (let scale = Math.min(1, 9000 / Math.max(img.naturalWidth, img.naturalHeight)); scale > 0.1; scale *= 0.8) {
      const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale); c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      const data = c.toDataURL('image/jpeg', 0.9); if (data.length <= ART_LIMIT && data.length > 100) return { kind: 'picture', data, size: [c.width, c.height], smaller: scale < 1 };
    }
    throw new Error('This picture could not be made small enough for a job.');
  } finally { URL.revokeObjectURL(url); }
}

/** The picture with the parts that have to stay whole. Dragging over it marks one. */
function Spots({ art, crop, onChange }: { art: Artwork; crop: Print['crop']; onChange: (spots: Artwork['spots']) => void }) {
  const box = useRef<HTMLDivElement>(null), [from, setFrom] = useState<[number, number] | null>(null), [to, setTo] = useState<[number, number]>([0, 0]);
  const at = (e: Press): [number, number] => { const r = box.current!.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; };
  const rect = (b: [number, number, number, number]) => ({ left: `${b[0] * 100}%`, top: `${b[1] * 100}%`, width: `${b[2] * 100}%`, height: `${b[3] * 100}%` }), drawn = from && [Math.min(from[0], to[0]), Math.min(from[1], to[1]), Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1])] as [number, number, number, number];
  return <>
    <div className="print-face" ref={box} style={{ aspectRatio: `${art.size[0]} / ${art.size[1]}`, backgroundImage: `url(${artFile(art)})` }} role="img" aria-label={`${art.name}: drag a box over what no joint may cut`}
      onPointerDown={e => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); setFrom(at(e)); setTo(at(e)); }} onPointerMove={e => { if (from) setTo(at(e)); }} onPointerCancel={() => setFrom(null)}
      onPointerUp={() => { if (drawn && drawn[2] > 0.01 && drawn[3] > 0.01) onChange([...art.spots, { name: `Part ${art.spots.length + 1}`, box: drawn }]); setFrom(null); }}>
      {(crop[2] < 1 || crop[3] < 1) && <i className="crop" style={rect(crop)} />}{art.spots.map((s, i) => <i key={i} style={rect(s.box)}><b>{i + 1}</b></i>)}{drawn && <i style={rect(drawn)} />}</div>
    {art.spots.map((s, i) => <span key={i} className="order spot"><TextInput label={`Name of part ${i + 1}`} value={s.name} onChange={name => name.trim() && onChange(art.spots.map((x, k) => k === i ? { ...x, name } : x))} /><button aria-label={`Forget ${s.name}`} title="Not marked any more" onClick={() => onChange(art.spots.filter((_, k) => k !== i))}>×</button></span>)}
  </>;
}

export function PrintPart({ job, layer, onEdit }: { job: Job; layer: FieldLayer; onEdit: (patch: Partial<Job>) => void }) {
  const input = useRef<HTMLInputElement>(null), into = useRef<string | null>(null), [message, setMessage] = useState(''), [busy, setBusy] = useState(false), all = printsOn(job, layer.id), units = job.units;
  const put = (next: Job) => { const t = tidyPrints(next); onEdit({ prints: t.prints, artworks: t.artworks, ...next.layers === job.layers ? {} : { layers: next.layers }, ...next.offer === job.offer ? {} : { offer: next.offer } }); };
  const bring = async (file: File | undefined) => {
    if (!file) return; setBusy(true); setMessage('');
    try {
      const { smaller, ...read } = await readFile(file), name = file.name.replace(/\.[^.]*$/, '') || 'Picture', art: Artwork = { id: newId(name, (job.artworks ?? []).map(a => a.id)), name, ...read, source: '', spots: [] }, next = { ...job, artworks: [...job.artworks ?? [], art] }, old = job.prints?.find(p => p.id === into.current);
      if (old) { const size: [number, number] = [old.size[0], old.size[0] / shapeOf(art, [0, 0, 1, 1])]; put({ ...next, prints: job.prints!.map(p => p === old ? { ...p, art: art.id, name: art.name, crop: [0, 0, 1, 1], size } : p) }); }
      else put({ ...next, prints: [...job.prints ?? [], newPrint(next, art, [layer.id], newId(name, (job.prints ?? []).map(p => p.id)))] });
      setMessage([job.artworks?.some(a => !a.pattern) ? '' : 'Use only a picture you made or may use.', smaller ? 'The picture was made smaller, so that every version of the job can be kept.' : ''].filter(Boolean).join(' '));
    } catch (e) { setMessage((e as Error).message); }
    setBusy(false);
  };
  const laid = useMemo(() => laidPattern(job, layer.id), [job.prints, job.artworks, layer.id]), [picking, setPicking] = useState(false), [mural, setMural] = useState<Print | 'new' | null>(null);
  /** A tile the user drew lies whole on every tile, in place of a pattern that was there; the way it is made stays. */
  const drawnTile = (svg: string, turns: number[][], name: string) => {
    setPicking(false); const laid = laySketch(job, layer.id, svg, turns, name); if (!laid) { setMessage('This drawing could not be read.'); return; } put(laid.job);
    const [w, h] = job.materials.find(m => m.id === layer.material)!.size; setMessage(Math.abs(w - h) > 1 ? `It is drawn on a square, and this tile is ${formatLength(w, units)} x ${formatLength(h, units)}: it is pulled out of shape. Choose a square tile for this surface.` : '');
  };
  const choose = (id: string | null) => { into.current = id; input.current!.click(); };
  return <div className="prints">
    <input ref={input} type="file" accept={KINDS} aria-label="Picture for the tile" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; void bring(f); }} />
    {all.filter(p => together(job, p)[0] === p).map(p => <PrintFields key={p.id} job={job} p={p} layer={layer} units={units} onArt={() => choose(p.id)} onMural={() => setMural(p)} onPut={put} />)}
    <div className="print-start"><button title="Pictures of our own to paint or print across the tile" onClick={() => setMural('new')}>Murals</button>
      <button aria-label={laid ? 'Change the pattern' : 'Tile patterns'} title="A painted or printed pattern on every tile" onClick={() => setPicking(true)}>{laid ? 'Change the pattern' : 'Patterns'}</button>
      <button disabled={busy} aria-label={all.length ? 'Another picture on this tile' : 'Picture on the tile'} title="Your own picture on the tile: painted, printed or fired on; nothing is cut for it" onClick={() => choose(null)}>{busy ? 'Reading…' : 'Your picture'}</button></div>
    {mural && <MuralPicker job={job} layer={layer} old={mural === 'new' ? null : mural} onClose={() => setMural(null)} onLay={next => { setMural(null); setMessage(''); put(next); }} />}
    {picking && <PatternPicker drawn={laidSketch(job, layer.id)} start={laid?.ask ?? null} border={laid?.border ?? false} onClose={() => setPicking(false)} onDraw={drawnTile} onPick={(ask, border) => { setPicking(false); try { const { job: next, said } = layPattern(job, layer.id, ask, border); put(next); setMessage(said.join(' ')); } catch (e) { setMessage((e as Error).message); } }} />}
    {message && <p className="hint" role="status">{message}</p>}
  </div>;

}

/** How the tile is to be made: only what suits the place, and why the rest is left out. */
function Ways({ job, p, onChange }: { job: Job; p: Print; onChange: (method: string | null) => void }) {
  const all = useMemo(() => choicesFor(job, p), [p, job.layers, job.surfaces, job.materials, job.things]), found = useMemo(() => methodFindings(job).filter(f => f.print === p.id), [p, job.layers, job.surfaces, job.materials, job.things]), m = methodOf(p), out = all.filter(c => c.verdict.ok === 'no' && c.method !== m), offered = all.filter(c => !out.includes(c));
  return <>
    <Row label="Made by"><Choice label="How the tile is made" value={m?.id ?? ''} options={[['', 'Not chosen yet'], ...offered.map(c => [c.method.id, `${c.method.name}${c.verdict.ok === 'yes' ? '' : c.verdict.ok === 'care' ? ' (with care)' : c.verdict.ok === 'unknown' ? ' (not known here)' : ' (not for this place)'}`] as [string, string])]} onChange={id => onChange(id || null)} /></Row>
    {m && <p className="hint">{m.short} {m.blank}</p>}
    {m && found.map((f, i) => <p key={i} className={f.firm ? 'problem' : 'caution'}>{f.text}{f.source && <> <a href={f.source} target="_blank" rel="noreferrer">Source</a></>}</p>)}
    {m && <details><summary>What it stands, and where that is written</summary><ul>{m.limits.map((l, i) => <li key={i}>{l.says}{l.source && <> <a href={l.source} target="_blank" rel="noreferrer">Source</a></>}</li>)}</ul></details>}
    {out.length > 0 && <details><summary>Not offered here: {out.length}</summary><ul>{out.map(c => <li key={c.method.id}><b>{c.method.name}.</b> {c.verdict.why}</li>)}</ul></details>}
  </>;
}

const PAPERS_IN = [['8.5x11', 'Letter, 8 1/2 x 11 in'], ['11x17', 'Tabloid, 11 x 17 in'], ['13x19', '13 x 19 in'], ['210x297', 'A4'], ['297x420', 'A3']] as const, sizeOf = (v: string): [number, number] => { const [a, b] = v.split('x').map(Number); return a < 100 ? [a * 25.4, b * 25.4] : [a, b]; };
/** The tiles at true size, for a decal printer, a print shop or a brush. */
function Make({ job, p, art, name }: { job: Job; p: Print; art: Artwork; /** Where several stand under each other. */ name: string }) {
  const [paper, setPaper] = useState<string>(job.units === 'in' ? '8.5x11' : '210x297'), [ask, setAsk] = useState<Partial<SheetAsk>>({}), [open, setOpen] = useState(false), full: SheetAsk = { ...sheetStart(job, p), ...ask, paper: sizeOf(paper) }, traced = linesOf(art, 1) !== null, [busy, setBusy] = useState(false),
    /* Every tile of printed stone is painted for itself, which takes up to a minute: beside the screen. */ sheets = async () => { if (!hasStone(art) || full.lines) return sheetsHtml(job, p, full); const r = await stoneBeside({ job, print: p, ask: full }); if (!r.html) throw new Error(r.problem ?? 'The tiles could not be painted.'); return r.html; }, tick = (label: string, on: boolean, patch: Partial<SheetAsk>) => <label className="tick"><input type="checkbox" checked={on} onChange={() => setAsk({ ...ask, ...patch })} />{label}</label>;
  return <details onToggle={e => setOpen(e.currentTarget.open)}><summary>Sheets to make the tiles from{name && `: ${name}`}</summary>{open && <>
    <Row label="Paper or film"><Choice label="Paper or film" value={paper} options={PAPERS_IN as unknown as [string, string][]} onChange={setPaper} /></Row>
    <Row label="Past the tile"><LengthInput label="Picture past the tile" units={job.units} min={0} max={25} value={full.bleed} onChange={bleed => setAsk({ ...ask, bleed })} /></Row>
    {tick('Mirrored, for transfers', full.mirror, { mirror: !full.mirror })}{traced && tick('Only outlines, to trace and paint', full.lines, { lines: !full.lines })}{tick('Every different tile once', !full.all, { all: !full.all })}{!hasStone(art) && !full.lines && typeof drawingOf(art) !== 'string' && tick('Color key and test tile at the end', !!full.key, { key: !full.key })}
    {full.all && <SparesRow of="sheets" value={full.spares ?? {}} onChange={spares => setAsk({ ...ask, spares })} />}
    <p className="hint">{sheetLine(job, p, full)}</p>
    <span className="order"><PdfButton html={sheets} name={`${newId(job.name, [])}-${p.id}-tiles`} text="Sheets as PDF" /><button disabled={busy} aria-busy={busy} onClick={async () => { setBusy(true); try { print(await sheets()); } finally { setBusy(false); } }}>{busy ? 'Painting the tiles' : 'Print the sheets'}</button></span>
    <p className="caution">{UNPROVEN_PRINT}</p></>}
  </details>;
}

function PrintFields({ job, p, layer, units, onArt, onMural, onPut }: { job: Job; p: Print; layer: FieldLayer; units: Job['units']; onArt: () => void; onMural: () => void; onPut: (job: Job) => void }) {
  const art = job.artworks!.find(a => a.id === p.art)!, own = layersOf(job, p), first = own[0], surface = job.surfaces.find(s => s.id === first.surface)!, b = bounds([surface.outline]), shape = shapeOf(art, p.crop), dpi = dpiOf(job, p);
  const ours = muralIn(art), group = together(job, p), all = (patch: Partial<Print>) => onPut({ ...job, prints: job.prints!.map(x => group.includes(x) ? { ...x, ...patch } : x) });
  const set = (patch: Partial<Print>) => onPut({ ...job, prints: job.prints!.map(x => x === p ? { ...x, ...patch } : x) }), across = p.lies === 'across';
  const sized = (size: [number, number]) => set({ size, at: [tidy(p.at[0] + (p.size[0] - size[0]) / 2), tidy(p.at[1] + (p.size[1] - size[1]) / 2)] });
  const found = useMemo(() => { try { return { list: printFindings(job).filter(f => f.print === p.id), shift: shiftFor(job, p), fit: fitTiles(job, p), tiles: own.reduce((t, l) => t + decorated(job, p, l).length, 0) }; } catch (e) { return { list: [{ text: (e as Error).message, kind: 'off' }], shift: null, fit: null, tiles: 0 }; } }, [job.prints, job.artworks, job.layers, job.surfaces, job.materials]);
  // Walls that meet one the picture lies on already, end to end.
  const beside = job.layers.filter((l): l is FieldLayer => l.type === 'field' && !p.layers.includes(l.id) && own.some(o => unfold(job.surfaces.find(s => s.id === o.surface)!, job.surfaces.find(s => s.id === l.surface)!) !== null)), nameOf = (l: FieldLayer) => job.surfaces.find(s => s.id === l.surface)!.name;
  return <section className="print" aria-label={`Picture on the tile: ${p.name}`}>
    <h3>{p.name}</h3>
    {art.from ? <p className="hint">{plural(found.tiles, 'piece')} of tile. Size, stones and drawing are those of the cut design: choose “Cut stone” above to change them, then print it again.</p> : art.pattern ? <p className="hint">{plural(found.tiles, 'tile')}{group.length > 1 && ` in the field, ${plural(group.slice(1).reduce((t, q) => t + decorated(job, q, layer).length, 0), 'tile')} in its border`}, drawn by this app{(patternOf(art.pattern.id)?.ways ?? 1) > 1 ? `, drawing ${art.pattern.way + 1}` : ''}. Colors, other drawings and the border are under “Change the pattern”.</p> : <>
    <Spots art={art} crop={p.crop} onChange={spots => onPut({ ...job, artworks: job.artworks!.map(a => a === art ? { ...a, spots } : a) })} />
    <p className="hint">{art.spots.length ? 'Marked parts are kept off joints and cuts.' : 'Drag a box over a face, an eye or lettering: the app then says when a joint cuts it.'} {plural(found.tiles, 'piece')} of tile{dpi === null ? '' : `, ${Math.round(dpi)} dots per inch`}.</p></>}
    {found.list.map((f, i) => <p key={i} className={f.kind === 'coarse' || f.kind === 'stretched' || f.kind === 'hidden' ? 'caution' : 'problem'}>{f.text}</p>)}
    {ours && across && outOfShape(job, p) && <span className="order"><button className="primary" onClick={() => onPut(layMural(job, p.layers, ours, { size: p.size, at: p.at, whole: false }, p).job)}>Draw it anew for this size</button></span>}
    {found.shift && <span className="order"><button className="primary" onClick={() => onPut(movePrint(job, p.id, found.shift!.by))}>Move the picture</button><button onClick={() => onPut(moveTile(job, p.id, found.shift!.by))}>Move the tile</button></span>}
    {!art.pattern && !art.from && <Row label="Lies"><Choice label="How the picture lies" value={p.lies} options={[['across', 'Across the tiles'], ['each', 'Whole on every tile']]} onChange={lies => set({ lies })} /></Row>}
    {across && !art.from && <>
      <Row label="Width"><LengthInput label="Width of the picture" units={units} min={10} value={p.size[0]} onChange={w => sized([w, w / shape])} /></Row>
      <Row label="Height"><LengthInput label="Height of the picture" units={units} min={10} value={p.size[1]} onChange={h => sized([h * shape, h])} /></Row>
      <Row label="From the left"><LengthInput label="Picture from the left" units={units} value={p.at[0] - b.x0} onChange={x => set({ at: [b.x0 + x, p.at[1]] })} /></Row>
      <Row label="Above the foot"><LengthInput label="Picture above the foot" units={units} value={p.at[1] - b.y0} onChange={y => set({ at: [p.at[0], b.y0 + y] })} /></Row>
      <Row label="Turned"><NumberInput label="Picture turned" unit="°" value={p.turnDeg} onChange={turnDeg => set({ turnDeg })} /></Row>
      <span className="order"><button onClick={() => { const { at, size, crop } = newPrint(job, art, p.layers, p.id); set({ at, size, crop, turnDeg: 0 }); }}>All of it</button><button onClick={() => { const { at, size, crop } = newPrint(job, art, p.layers, p.id, undefined, true); set({ at, size, crop, turnDeg: 0 }); }}>Fill the tile</button>{found.fit && <button title={`${found.fit.tiles} tiles in place of ${found.fit.was}`} onClick={() => set(found.fit!.print)}>End at whole tiles</button>}</span>
      <Row label="Goes on"><Choice label="How the picture goes on" value={p.repeat} options={REPEATS} onChange={repeat => set({ repeat })} /></Row>
      <Row label="At the joints"><Choice label="At the joints" value={p.joints} options={[['hide', 'Grout hides a strip of it'], ['spread', 'Nothing is lost']]} onChange={joints => set({ joints })} /></Row></>}
    {!across && !art.pattern && <Row label="Turned"><Choice label="How the tiles are turned" value={JSON.stringify(p.turns)} options={[['[[0]]', 'All one way'], ['[[0,1],[3,2]]', 'Four make a circle'], ['[[0,2]]', 'Every other one upside down'], ...['[[0]]', '[[0,1],[3,2]]', '[[0,2]]'].includes(JSON.stringify(p.turns)) ? [] : [[JSON.stringify(p.turns), 'As set by the program'] as const]]} onChange={t => set({ turns: JSON.parse(t) })} /></Row>}
    {across && !art.from && first.id === layer.id && beside.map(l => <label key={l.id} className="tick"><input type="checkbox" checked={false} onChange={() => set({ layers: [...p.layers, l.id] })} />Runs on over {nameOf(l)}</label>)}
    {across && !art.from && own.slice(1).map(l => <label key={l.id} className="tick"><input type="checkbox" checked onChange={() => set({ layers: p.layers.filter(x => x !== l.id) })} />Runs on over {nameOf(l)}</label>)}
    <Ways job={job} p={p} onChange={method => all({ method })} />
    {found.tiles > 0 && inOwnKiln(p) && <KilnPart job={job} p={p} onFirings={firings => all({ firings })} onEstimate={offer => onPut({ ...job, offer })} />}
    {found.tiles > 0 && <MakingPart job={job} p={p} onPut={onPut} />}
    {found.tiles > 0 && group.map(q => <Make key={q.id} job={job} p={q} art={job.artworks!.find(a => a.id === q.art)!} name={group.length > 1 ? q.name : ''} />)}
    {found.tiles > 0 && <PrintFiles job={job} p={p} />}
    {!art.from && <span className="order">{ours ? <button onClick={onMural}>Change the mural</button> : !art.pattern && <button onClick={onArt}>Change the picture</button>}<button className="remove" onClick={() => onPut({ ...job, prints: job.prints!.filter(x => !group.includes(x)) })}>Take it off</button></span>}
    {!art.pattern && !art.from && <p className="hint">{formatLength(across ? p.size[0] : first ? job.materials.find(m => m.id === first.material)!.size[0] : 0, units)} wide. The tile is cut and bought as before.</p>}
  </section>;
}
