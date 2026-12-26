// The files a print shop, a decal printer or a silk screener asks for: one for every different tile, films color by color, the color key and a list, saved as one ZIP.
import { useMemo, useRef, useState } from 'react';
import { newId, type Job, type Print } from '../core/job.ts';
import { together } from '../core/prints.ts';
import { areaSaid, canSvg, colorKey, DPIS, FILMS_SAY, FILMS_START, KEY_SAYS, noColors, rasters, shopFiles, shopLine, shopStart, tagPng, type Films, type Raster, type ShopAsk, type ShopFile } from '../make/printShop.ts';
import { UNPROVEN_PRINT, type Spares } from '../make/printFiles.ts';
import { zip } from '../make/zip.ts';
import { stoneBeside } from '../view/stoneFile.ts';
import { AreaInput, Choice, LengthInput, NumberInput, Row } from './fields.tsx';
import { colorStates, stateWords } from '../core/fired.ts';
import { inOwnKiln } from '../core/myKiln.ts';
import { download } from './files.ts';
import { useKiln } from './KilnPart.tsx';

/** Bytes in one ZIP before the next is begun: a mural at 600 dots per inch does not fit in the memory at once. */
const PART = 250e6;
/** One tile as a PNG, painted by the browser. */
async function paintPng(r: Raster, dpi: number, photos: Map<string, HTMLImageElement>): Promise<Uint8Array> {
  if (r.stone) { const { bytes, problem } = await stoneBeside({ stone: r.stone, px: r.px, dpi }); if (!bytes) throw new Error(problem ?? 'The tile could not be painted.'); return bytes; }
  const load = async (url: string) => { const im = new Image(); im.src = url; await im.decode(); return im; }, c = document.createElement('canvas'); [c.width, c.height] = r.px; const g = c.getContext('2d'); if (!g) throw new Error('This browser has no memory left for a picture that large. Take fewer dots per inch.');
  if (r.svg) { const url = URL.createObjectURL(new Blob([r.svg], { type: 'image/svg+xml' })); try { g.drawImage(await load(url), 0, 0, ...r.px); } finally { URL.revokeObjectURL(url); } }
  else { const im = photos.get(r.art.id) ?? await load(r.art.data); photos.set(r.art.id, im); g.imageSmoothingQuality = 'high'; for (const m of r.at) { g.setTransform(...m); g.drawImage(im, r.crop[0] * im.naturalWidth, r.crop[1] * im.naturalHeight, r.crop[2] * im.naturalWidth, r.crop[3] * im.naturalHeight, 0, -1, 1, 1); } }
  const blob = await new Promise<Blob | null>(done => c.toBlob(done, 'image/png')); c.width = c.height = 0; if (!blob) throw new Error('This browser has no memory left for a picture that large. Take fewer dots per inch.'); return tagPng(new Uint8Array(await blob.arrayBuffer()), dpi);
}
const jars = (v: number) => v < 0.01 ? '< 0.01' : v.toFixed(v < 10 ? 2 : 1);
type What = 'svg' | 'png' | 'films';
/** How many more tiles than needed, of each or of a hundred. */
export function SparesRow({ value, onChange, of }: { value: Spares; /** For a screen reader: what they are spares of. */ of: string; onChange: (s: Spares) => void }) {
  const percent = value.each === undefined;
  return <Row label="Spares"><span className="order spares"><NumberInput label={`Spares of the ${of}`} min={0} max={percent ? 200 : 100} value={value.each ?? value.percent ?? 0} onChange={v => onChange(percent ? { percent: v } : { each: Math.round(v) })} /><Choice label={`Spares of the ${of}, counted`} value={percent ? 'percent' : 'each'} options={[['percent', '%'], ['each', 'each']]} onChange={k => { const v = value.each ?? value.percent ?? 0; onChange(k === 'percent' ? { percent: v } : { each: Math.min(100, Math.round(v)) }); }} /></span></Row>;
}
export function PrintFiles({ job, p }: { job: Job; p: Print }) {
  const [open, setOpen] = useState(false); return <details className="shop-files" onToggle={e => setOpen(e.currentTarget.open)}><summary>Files for a print shop or silk screen</summary>{open && <Inside job={job} p={p} />}</details>;
}
function Inside({ job, p }: { job: Job; p: Print }) {
  const { my } = useKiln(), tested = useMemo(() => new Map(my && inOwnKiln(p) ? colorStates(job, p, my).map(s => [s.hex, stateWords(job, p, s)]) : []), [my, job, p]);
  const noSvg = canSvg(job, p), noFilms = useMemo(() => noColors(job, p), [job, p]), [what, setWhat] = useState<What>(noSvg ? 'png' : 'svg'), [dpi, setDpi] = useState<number>(300), [films, setFilms] = useState<Films>(FILMS_START), [more, setMore] = useState<Partial<ShopAsk>>({}), [state, setState] = useState<{ done: number; of: number } | { problem: string } | null>(null), stop = useRef(false);
  const now: What = what === 'svg' && noSvg ? 'png' : what, ask: ShopAsk = { ...shopStart(job, p), ...more, svg: now === 'svg', png: now === 'png' ? dpi : null, films: now === 'films' ? films : null }, key = useMemo(() => colorKey(job, p, ask.films?.order, ask.spares), [job, p, ask.films?.order, ask.spares]), busy = !!state && 'done' in state, stuck = now === 'films' && noFilms;
  const said = useMemo(() => { try { if (ask.png) rasters(job, p, ask); return { line: shopLine(job, p, ask), ok: true }; } catch (e) { return { line: (e as Error).message, ok: false }; } }, [job, p, now, dpi, films, more]), base = `${newId(job.name, [])}-${together(job, p)[0].id}-${now === 'png' ? `png-${dpi}` : now}${ask.mirror ? '-mirrored' : ''}`;
  const save = async () => {
    stop.current = false; setState({ done: 0, of: 0 });
    try {
      let part: ShopFile[] = shopFiles(job, p, ask), size = 0, count = 0; const list = ask.png ? rasters(job, p, ask) : [], photos = new Map<string, HTMLImageElement>(), out = (last: boolean) => { download(zip(part), `${base}${count || !last ? `-part-${count + 1}` : ''}.zip`, 'application/zip'); count++; part = []; size = 0; };
      for (const [i, r] of list.entries()) { setState({ done: i, of: list.length }); const data = await paintPng(r, dpi, photos); if (stop.current) return setState(null); if (size + data.length > PART && size) out(false); part.push({ name: r.name, data }); size += data.length; await new Promise(go => setTimeout(go)); }
      out(true); setState(null);
    } catch (e) { setState({ problem: (e as Error).message }); }
  };
  return <>
    <Row label="Make"><Choice label="Files to make" value={now} options={[...noSvg ? [] : [['svg', 'SVG drawings'] as [What, string]], ['png', 'PNG pictures'], ['films', 'Films by color']]} onChange={setWhat} /></Row>
    {now === 'png' && <Row label="Resolution"><Choice label="Dots per inch" value={String(dpi)} options={DPIS.map(d => [String(d), `${d} dots per inch`] as [string, string])} onChange={d => setDpi(+d)} /></Row>}
    {stuck ? <p className="caution">{noFilms}</p> : <>
    {now === 'films' && <>
      <Row label="Where colors meet"><Choice label="Where colors meet" value={films.way} options={[['knock-out', 'Knock-out'], ['overprint', 'Overprint']]} onChange={way => setFilms({ ...films, way })} /></Row>
      <Row label="Overlap"><NumberInput label="Overlap of the colors" unit=" mm" min={0} max={3} value={films.trap} onChange={trap => setFilms({ ...films, trap })} /></Row>
      <Row label="Printed first"><Choice label="Color printed first" value={films.order} options={[['drawn', 'As drawn'], ['light', 'Light first']]} onChange={order => setFilms({ ...films, order })} /></Row>
      <details><summary>What these three do</summary><ul><li>{FILMS_SAY['knock-out']}</li><li>{FILMS_SAY.overprint}</li><li>{FILMS_SAY.trap}</li><li>{FILMS_SAY.order}</li></ul></details></>}
    <Row label="Past the tile"><LengthInput label="Bleed of the files" units={job.units} min={0} max={25} value={ask.bleed} onChange={bleed => setMore({ ...more, bleed })} /></Row>
    <SparesRow of="files" value={ask.spares} onChange={spares => setMore({ ...more, spares })} />
    <label className="tick"><input type="checkbox" checked={ask.mirror} onChange={() => setMore({ ...more, mirror: !ask.mirror })} />Files mirrored, for transfers</label>
    {key && <><table className="color-key"><caption>Colors, for how much to buy</caption><thead><tr><th>Color</th><th>Share</th><th>In all</th>{ask.jar && <th>Jars</th>}</tr></thead><tbody>{key.colors.map(c => <tr key={c.hex}><td><div><i style={{ background: c.hex }} /><span>{c.no} {c.name}<small>{c.hex}{tested.has(c.hex) && `. ${tested.get(c.hex)}`}</small></span></div></td><td>{c.share < 0.001 ? '< 0.1' : (c.share * 100).toFixed(1)}%</td><td>{areaSaid(c.area, job.units).replace(/ \(.*/, '')}</td>{ask.jar && <td>{jars(c.area * key.withSpares / ask.jar)}</td>}</tr>)}</tbody></table>
      <Row label="One jar covers"><AreaInput label="One jar covers" units={job.units} value={ask.jar} onChange={jar => setMore({ ...more, jar })} /></Row>
      <p className="hint">{KEY_SAYS} {ask.jar ? `The jars are worked out from your number${key.withSpares > 1.0005 ? ', with the spares' : ''}.` : 'Type what one jar covers, from its label or your own test, to see how many you need.'}</p></>}
    <p className={said.ok ? 'hint' : 'caution'}>{said.line}</p>
    <span className="order"><button disabled={busy || !said.ok} aria-busy={busy} onClick={() => void save()}>{busy && 'of' in state && state.of ? `Painting tile ${state.done + 1} of ${state.of}` : busy ? 'Making the files' : 'Save the files (ZIP)'}</button>{busy && 'of' in state && state.of > 0 && <button onClick={() => { stop.current = true; }}>Stop</button>}</span>
    {state && 'problem' in state && <p className="problem" role="alert">{state.problem}</p>}
    <p className="caution">{UNPROVEN_PRINT} The shop’s own ceramic profile and a test tile decide the fired color.</p></>}
  </>;
}
