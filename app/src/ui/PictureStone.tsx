// A picture of the user's own beside what it would be in cut stone. How many stones and how much detail are set with two sliders, and the stone follows. The
// work is done beside the screen (artWorker.ts); the picture itself is not kept in the job, only the drawing made from it.
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { MAT } from '../core/inlay-engine.js';
import type { InlayDesign } from '../core/inlayDesign.ts';
import { DETAILS, LEAST_SIDE, MOST_SIDE, STONES_FROM, STONES_TO, type Pixels } from '../core/pictureStone.ts';
import { readArt } from '../core/prints.ts';
import { inches, type Units } from '../core/units.ts';
import { plural } from '../core/words.ts';
import { drawStone, type InStone, type StoneAnswer, type StoneAsk } from './artWorker.ts';
import { LengthInput } from './fields.tsx';
import './picture-stone.css';

type Brought = { src: string; pixels: Pixels; name: string };
/** The board has far fewer cells than this, so more pixels add nothing. */
const LONG = 1600;
async function bring(file: File): Promise<Brought> {
  const read = readArt(new Uint8Array(await file.arrayBuffer())); if (!read) throw new Error(`${file.name} is not a picture this app takes. Save it as PNG, JPEG, WebP or SVG first.`);
  const src = read.kind === 'svg' ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(read.data)}` : read.data, image = new Image(); image.src = src;
  try { await image.decode(); } catch { throw new Error(`${file.name} could not be opened. Save it again as PNG and try that.`); }
  const [w, h] = read.size, k = read.kind === 'svg' ? LONG / Math.max(w, h) : Math.min(1, LONG / Math.max(w, h)), width = Math.max(1, Math.round(w * k)), height = Math.max(1, Math.round(h * k));
  const pen = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d', { willReadFrequently: true })!; pen.fillStyle = '#ffffff'; pen.fillRect(0, 0, width, height); pen.imageSmoothingQuality = 'high'; pen.drawImage(image, 0, 0, width, height);
  return { src, pixels: { width, height, data: pen.getImageData(0, 0, width, height).data }, name: file.name.replace(/\.[^.]+$/, '') };
}

/** Only the last question counts. One still being worked on for an earlier setting is given up. */
function useStone(ask: StoneAsk | null): { now: InStone | null; busy: boolean } {
  const [done, setDone] = useState<StoneAnswer | null>(null), worker = useRef<Worker | null>(null), alone = useRef(false);
  useEffect(() => () => worker.current?.terminate(), []);
  useEffect(() => {
    if (!ask) return; let here = true, asked = false; const end = (a: StoneAnswer) => { if (here && a.key === ask.key) { asked = false; setDone(a); } };
    const self = () => { alone.current = true; worker.current?.terminate(); worker.current = null; setTimeout(() => { if (here) end({ key: ask.key, ...drawStone(ask) }); }, 50); };
    // Not for every step of a slider that is being moved.
    const wait = setTimeout(() => {
      if (alone.current) return self();
      try { const w = worker.current ??= new Worker(new URL('./artWorker.ts', import.meta.url), { type: 'module' }); w.onmessage = (e: MessageEvent<StoneAnswer>) => end(e.data); w.onerror = () => { if (here) self(); }; asked = true; w.postMessage(ask); } catch { self(); }
    }, 120);
    return () => { here = false; clearTimeout(wait); if (asked) { worker.current?.terminate(); worker.current = null; } };
  }, [ask?.key]);
  return { now: done, busy: !!ask && done?.key !== ask.key };
}

/** What the button to it shows: one flower, half as it was drawn and half in stone. */
export function OwnFace() {
  const petals = [0, 72, 144, 216, 288], petal = 'M0 -5C-15 -14 -13 -33 0 -40C13 -33 15 -14 0 -5Z';
  return <svg viewBox="0 0 168 100" aria-hidden="true">
    <rect width="84" height="100" fill="#f4efe6" /><g transform="translate(42 52)">{petals.map(a => <path key={a} d={petal} transform={`rotate(${a})`} fill="#c8566a" />)}<circle r="9" fill="#e7b23c" /></g>
    <g stroke="#6b6764" strokeWidth="1"><rect x="84" width="84" height="100" fill={MAT.ivory.c} stroke="none" /><path fill="none" d="M126 0V12M168 38L164 40M151 85L160 100M101 85L92 100M84 38L88 40" /><g transform="translate(126 52)">{petals.map((a, i) => <path key={a} d={petal} transform={`rotate(${a})`} fill={i % 2 ? MAT.rosso.c : MAT.dustyrose.c} />)}<circle r="9" fill={MAT.giallo.c} /></g></g>
    <path d="M84 0V100" stroke="#fff" strokeWidth="3" /></svg>;
}

export function PictureStone({ fill, units, as, show, onPick }: { /** The free place on the surface, in inches. */ fill: [number, number]; units: Units; as: 'inlay' | 'mosaic'; show: (d: InlayDesign) => ReactNode; onPick: (d: InlayDesign) => void }) {
  const [picture, setPicture] = useState<Brought | null>(null), [stones, setStones] = useState(6), [detail, setDetail] = useState(1), [width, setWidth] = useState(0), [error, setError] = useState(''), [over, setOver] = useState(false), [reading, setReading] = useState(false), pick = useRef<HTMLInputElement>(null), turn = useRef(0);
  const shape = picture ? picture.pixels.width / picture.pixels.height : 1, most = Math.min(MOST_SIDE, MOST_SIDE * shape), least = Math.max(LEAST_SIDE, LEAST_SIDE * shape);
  const take = async (file?: File) => {
    if (!file) return; setError(''); setReading(true);
    try { const p = await bring(file), s = p.pixels.width / p.pixels.height; turn.current++; setPicture(p); setWidth(Math.max(LEAST_SIDE, LEAST_SIDE * s, Math.min(MOST_SIDE, MOST_SIDE * s, inches(fill[0]), inches(fill[1]) * s))); } catch (e) { setError((e as Error).message); } finally { setReading(false); }
  };
  const { now, busy } = useStone(picture && { key: [turn.current, stones, detail, width.toFixed(2)].join(), pixels: picture.pixels, ask: { width, height: width / shape, stones, detail: DETAILS[detail], name: picture.name } }), made = picture ? now?.made ?? null : null, wrong = picture && !busy ? now?.problem : '';
  const drop = { onDragOver: (e: DragEvent) => { e.preventDefault(); setOver(true); }, onDragLeave: () => setOver(false), onDrop: (e: DragEvent) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files[0]); } };
  const file = <input ref={pick} type="file" hidden aria-label="Your picture" accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg" onChange={e => { void take(e.target.files?.[0]); e.target.value = ''; }} />;
  if (!picture) return <div className="own-start" data-over={over || undefined} {...drop}>{file}<OwnFace />
    <button className="main" disabled={reading} onClick={() => pick.current!.click()}>{reading ? 'Opening the picture' : 'Choose a picture'}</button><small>or drop it here. PNG, JPEG, WebP or SVG.</small>
    {error && <p className="problem" role="alert">{error}</p>}
    <p>Best is a flat drawing: clear areas of color, no shadows, no fine lettering. A photo has too many small parts for stone. Use only a picture that is yours to use.</p></div>;
  return <div className="own-body" data-over={over || undefined} {...drop}>{file}
    <figure><figcaption>Your picture</figcaption><img src={picture.src} alt={`Your picture: ${picture.name}`} /></figure>
    <figure aria-busy={busy} aria-label="In stone"><figcaption>In stone</figcaption>{made && show(made.design)}{busy && <p className="cutting-note" role="status">{made ? 'Drawing again…' : 'Laying it in stone…'}</p>}</figure>
    <section aria-label="How it is made">
      <label>How many stones <span className="own-now" aria-hidden="true">{stones}</span><input type="range" aria-label="How many stones" min={STONES_FROM} max={STONES_TO} value={stones} onChange={e => setStones(Number(e.target.value))} /></label>
      <label>How much detail <span className="own-now" aria-hidden="true">{['Large pieces', 'Medium', 'Fine'][detail]}</span><input type="range" aria-label="How much detail" aria-valuetext={['Large pieces', 'Medium', 'Fine'][detail]} min={0} max={2} value={detail} onChange={e => setDetail(Number(e.target.value))} /></label>
      <div className="art-size"><label>Width<LengthInput label="Picture width" units={units} min={least} max={most} value={width} onChange={setWidth} /></label><label>Height<LengthInput label="Picture height" units={units} min={least / shape} max={most / shape} value={width / shape} onChange={mm => setWidth(mm * shape)} /></label></div>
      {(error || wrong) && <p className="problem" role="alert">{error || wrong}</p>}
      {made && !busy && <>
        {made.verdict !== 'good' && <p className="own-warn"><b>{made.verdict === 'unfit' ? 'This is not a picture for stone.' : 'Soft shading or fine detail.'}</b> {made.verdict === 'unfit' ? 'It is a photo or has too many small parts, and little of it can be recognized. Have it drawn flat first, or print it on tile as it is.' : 'Shading becomes steps of single stones, and small parts are left out. Look closely before you show it.'}</p>}
        <p className="hint">{plural(made.pieces, 'piece')} of {plural(made.stones.length, 'stone')}{as === 'mosaic' ? ' as drawn, laid in chips' : ''}. {made.widened ? 'Thin lines were made as wide as stone has to be. ' : ''}Pieces that are too weak are marked on the drawing once it is laid.</p>
        <ul className="own-stones">{made.stones.map(s => <li key={s.stone}><i style={{ background: s.from }} title="In your picture" /><i style={{ background: MAT[s.stone].c }} title="The stone" />{MAT[s.stone].n}<small>{s.share < 0.01 ? 'under 1' : Math.round(s.share * 100)}%</small></li>)}</ul><p className="hint">Each stone can be changed afterwards.</p></>}
      <button className="main" disabled={busy || !made} onClick={() => onPick(made!.design)}>{made?.verdict === 'unfit' ? 'Lay it anyway' : 'Lay it'}</button>
      <button onClick={() => pick.current!.click()}>Another picture</button>
    </section></div>;
}
