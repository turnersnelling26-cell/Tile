// The chosen material, large enough to judge: tile laid in its grout, first drawn and a moment later as the 3D view lights it; what lies behind the tile in
// a wall cut back layer by layer; profiles as a cut through the edge of the tile.
import { useEffect, useMemo, useState } from 'react';
import { isTile, type Job, type Material } from '../core/job.ts';
import { usedBy } from '../core/library.ts';
import { sceneMark } from '../core/marks.ts';
import type { Catalog } from '../core/products.ts';
import { formatCut, formatLength } from '../core/units.ts';
import { patternWords } from '../core/words.ts';
import { FacePreview } from './FacePreview.tsx';
import { Laid, laidPaths } from './LaidPicture.tsx';
import { sampleOf, type Sample } from './likeness.ts';
import { KindArt, ProductArt } from './ProductArt.tsx';

const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
/** Waits for typing to stop. */
const SOON = 450;
function Lit({ sample }: { sample: Sample }) {
  const mark = sceneMark(sample.job), [made, setMade] = useState<{ mark: string; url: string } | null>(null), laid = useMemo(() => laidPaths(sample.job, sample.layer, sample.wide), [mark]), lit = made?.mark === mark;
  useEffect(() => {
    let on = true;
    const wait = setTimeout(() => void import('../view/quick.ts').then(q => q.quickPicture(sample.job)).then(url => { if (on) setMade({ mark, url }); }, () => { /* the drawing stays */ }), SOON);
    return () => { on = false; clearTimeout(wait); };
  }, [mark]);
  return <div className="lit" data-lit={lit || undefined}>{laid && <Laid {...laid} grout={sample.grout.color} detail={512} />}{lit && <img src={made.url} alt="" />}</div>;
}

const BACK = { board: '#d6cfc2', membrane: '#b9c0c6', mortar: '#aeb0ae', tile: '#eceae4', joint: '#c9c6be' };
/** A wall cut back: board, waterproofing, combed mortar, tile, and the bead where it meets the next wall. The chosen one is in its own color, the others step back. */
function CutBack({ m }: { m: Material }) {
  const own = m.type as string, on = { membrane: own === 'waterproofing', mortar: own === 'mortar', bead: own === 'sealant' }, soft = (k: boolean) => k ? 1 : 0.55;
  const word = (x: number, y: number, text: string, strong: boolean) => <text x={x} y={y} className={strong ? 'chosen-layer' : undefined}>{text}</text>;
  return <svg className="cut-back" viewBox="0 0 480 320" role="img" aria-label={`${m.name}, in a wall cut back layer by layer`}>
    <rect width="480" height="320" fill={BACK.board} opacity=".75" />{[40, 120, 200, 280].map(y => <circle key={y} cx="34" cy={y} r="4" fill="#9a958b" />)}
    <g opacity={soft(on.membrane)}><path d="M84 0H480V320H70Q92 240 80 160T84 0Z" fill={on.membrane ? m.color : BACK.membrane} /><path d="M84 0Q68 80 80 160T70 320" fill="none" stroke="#0003" strokeWidth="2" /></g>
    <g opacity={soft(on.mortar)}><path d="M186 0H480V320H176Q198 240 184 160T186 0Z" fill={on.mortar ? m.color : BACK.mortar} />{Array.from({ length: 27 }, (_, i) => <path key={i} d={`M${182 + (i % 3) * 3} ${6 + i * 12}H480`} stroke="#0000002e" strokeWidth="4.500" strokeLinecap="round" />)}{Array.from({ length: 27 }, (_, i) => <path key={i} d={`M${184 + (i % 3) * 3} ${2 + i * 12}H480`} stroke="#ffffff52" strokeWidth="2" />)}</g>
    <g><rect x="292" width="140" height="320" fill={BACK.joint} />{[-62, 45, 152, 259].map((y, r) => <rect key={y} x="292" y={y} width="136" height="103" fill={BACK.tile} stroke="#0000001f" opacity={r % 2 ? 1 : 0.96} />)}<path d="M292 0V320" stroke="#0004" strokeWidth="2.500" /></g>
    <rect x="428" width="9" height="320" fill={on.bead ? m.color : BACK.joint} stroke="#0002" /><rect x="437" width="43" height="320" fill="#d3d0c8" />{[45, 152, 259].map(y => <path key={y} d={`M437 ${y - 2}h43`} stroke="#b7b3a9" strokeWidth="3" />)}
    <g className="names"><rect y="290" width="480" height="30" />{word(12, 310, 'Wall', false)}{word(92, 310, 'Waterproofing', on.membrane)}{word(196, 310, 'Mortar', on.mortar)}{word(302, 310, 'Tile', false)}{on.bead && <><path d="M432 232 410 214" stroke="#1b1d20" strokeWidth="1.500" /><rect x="340" y="196" width="72" height="24" rx="4" />{word(349, 213, 'Sealant', true)}</>}</g>
  </svg>;
}

export function MaterialPicture({ m, job, catalog }: { m: Material; job: Job; catalog: Catalog | null }) {
  const sample = useMemo(() => sampleOf(job, m), [m, job.materials, job.layers]), units = job.units, product = m.product ? catalog?.products.find(p => p.id === m.product) : undefined, item = product && (product.items.find(i => i.sku === m.sku) ?? product.items[0]);
  const behind = m.type === 'mortar' || m.type === 'waterproofing' || m.type === 'sealant';
  if (!sample && !behind && !(product && item) && m.type !== 'strip') return null;
  const { layer, tile, grout } = sample ?? {};
  return <figure className="likeness" aria-label={`Picture of ${m.name}`}>
    {sample ? <Lit sample={sample} /> : behind ? <CutBack m={m} /> : product && item ? <ProductArt p={product} items={[{ ...item, color: m.color }]} /> : <KindArt kind={/\b(band|tape|membrane)\b/i.test(m.name) ? 'band' : /bullnose/i.test(m.name) ? 'tile-trim' : 'edge-profile'} name={m.name} color={m.color} />}
    <figcaption>
      {isTile(m) && <FacePreview m={m} />}
      <div>{layer && tile && grout && <p><b>{capital(patternWords(layer.pattern))}</b>, {isTile(m) ? `${sample!.mixed ? `with ${tile.name}, ` : ''}${grout.name}` : `${m.name} between ${tile.name}`}, {formatCut(layer.joint, units)} joint. {sample!.used ? 'As it is laid in this job.' : isTile(m) ? usedBy(job, m.id).length ? 'Shown laid by itself; in this job it is part of a drawing or border.' : 'Not laid in this job yet: shown the usual way.' : 'Not used in this job yet.'} About {formatLength(units === 'in' ? Math.round(sample!.wide / 25.4) * 25.4 : Math.round(sample!.wide / 10) * 10, units)} across.</p>}
        {behind && <p>Where it goes. The color is the one entered here.</p>}{!sample && !behind && <p>Its kind, in the color entered here. Not its exact shape or measure.</p>}
        <small>Our own likeness, not the maker’s picture. Choose from a real sample.</small></div>
    </figcaption>
  </figure>;
}
