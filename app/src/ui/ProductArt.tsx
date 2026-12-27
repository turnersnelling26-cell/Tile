// A small drawing of a product, made from its kind, size and color. Makers' photos are theirs, so none are used.
import { cloneElement, useId, useMemo, type ReactElement } from 'react';
import { FIXTURES, lengthMm, type Item, type Product } from '../core/catalog.ts';
import { tileLookOf } from '../core/looks.ts';
import { patternTiles } from '../core/patterns.ts';
import { layingOf } from '../core/sheeted.ts';
import type { Pattern } from '../core/job.ts';
import { finishSaid } from '../core/finishes.ts';
import { coatOf } from '../view/face.ts';
import { castHex, glazeStep, isGlaze } from '../view/slab.ts';
import { FaceFills, MotifFills, ReliefShade, useFace } from './Face.tsx';

const W = 160, H = 100;
/** Lighter or darker, for the sides of things. */
const shade = (hex: string, by: number) => `#${[1, 3, 5].map(i => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 + by)))).toString(16).padStart(2, '0')).join('')}`;

function Laid({ p, items }: { p: Product; items: Item[] }) {
  const i = items[0], size = i.size?.map(s => lengthMm(s ?? i.size![0])) ?? [300, 300], look = useMemo(() => tileLookOf(p, i)!, [p, i]), color = look.color, spread = Math.max(0.02, look.variation / 100), id = useId(), face = useFace({ id: p.id, size: size as [number, number], finish: p.face || 'matte', ...look }, 256);
  const glazed = { color, variation: look.variation, finish: p.face || 'matte', type: p.body === 'glass' ? 'glass' as const : p.body === 'stone' ? 'stone' as const : 'tile' as const, surface: finishSaid(p).surface ?? undefined }, glaze = isGlaze(glazed);
  // Each tile in one of five tones, as far apart as its maker says the pieces are, and from one of five places on the slab.
  const tones = [color, shade(color, 0.8 * spread), shade(color, -0.8 * spread), shade(color, 0.35 * spread), shade(color, -0.4 * spread)], veil = [0, 0.8, -0.8, 0.35, -0.4].map(t => t * spread);
  const long = Math.max(...size), short = Math.min(...size), across = Math.min(150, Math.max(p.kind === 'mosaic' ? 16 : 34, long / 5)), k = across / long, gap = p.kind === 'mosaic' ? 1.6 : 1.3, out: ReactElement[] = [], deep: { tile: string; whole: [number, number][]; shape: { outer: [number, number][]; holes: [] } }[] = [], faces: { whole: [number, number][]; shape: { outer: [number, number][]; holes: [] }; cut: false }[] = [];
  const put = (n: number, el: ReactElement<{ fill?: string; opacity?: number }>) => {
    if (glaze) { const step = glazeStep(`${Math.floor(n / 100)}:${n % 100}`); out.push(cloneElement(el, { key: n, fill: face ? `url(#${id}-${n * 3 % 5}-0)` : castHex(glazed, step) })); if (face) out.push(cloneElement(el, { key: `${n} tone`, ...coatOf(glazed, step) })); return; }
    const t = (n * 7 + (n >> 2)) % 5; out.push(cloneElement(el, { key: n, fill: face ? `url(#${id}-${t}-0)` : tones[t] }));
    if (face && veil[t]) out.push(cloneElement(el, { key: `${n} tone`, fill: veil[t] > 0 ? '#fff' : '#000', opacity: Math.abs(veil[t]) }));
  };
  const laying = p.shape === 'other' ? layingOf(p, i) : null;
  if (laying) {
    // The pattern it is laid in, by the rules of the drawing.
    const { laidAs } = laying, big = Math.max(...laying.size), px = Math.min(110, Math.max(p.kind === 'mosaic' ? 24 : 50, big / 2.5)) / big, dot = laidAs?.other, type = laidAs?.pattern ?? laying.shape;
    const pattern = { type, ...dot ? { others: ['dot'] } : type === 'cubes' ? { others: ['', ''] } : {}, ...type === 'chevron' ? { angleDeg: 45 } : type === 'running-bond' ? { offset: 0.5 } : {} } as Pattern, joint = Math.max(gap, 3 * px) / px;
    patternTiles(pattern, laying.size, joint, { x0: 0, y0: 0, x1: W / px, y1: H / px }, dot ? [[dot.size, dot.size]] : [], undefined, laying.point).tiles.forEach((t, n) => {
      const el = <path d={`M${t.ring.map(([x, y]) => `${(x * px).toFixed(1)} ${(H - y * px).toFixed(1)}`).join('L')}Z`} />;
      if (t.role && dot?.color && dot.color !== color) out.push(cloneElement(el, { key: n, fill: dot.color })); else put(n, el);
    });
  } else if (p.shape === 'other') {
    put(0, <rect width={W} height={H} />); // how its pieces lie is not known: only its color and face
  } else if (p.shape === 'hexagon') {
    const r = Math.max(9, short * k / 2) / Math.cos(Math.PI / 6), dx = r * Math.sqrt(3) + gap, dy = r * 1.5 + gap;
    for (let row = 0, n = 0; row * dy < H + r; row++) for (let c = 0; c * dx < W + r; c++) { const x = c * dx + (row % 2 ? dx / 2 : 0), y = row * dy; if (look.motif) { const ring = [30, 90, 150, 210, 270, 330].map((a): [number, number] => [x + r * Math.cos(a * Math.PI / 180), -y + r * Math.sin(a * Math.PI / 180)]); faces.push({ whole: ring, shape: { outer: ring, holes: [] }, cut: false }); } put(n++, <path d={`M${[0, 1, 2, 3, 4, 5].map(a => `${(x + r * Math.sin(a * Math.PI / 3)).toFixed(1)} ${(y - r * Math.cos(a * Math.PI / 3)).toFixed(1)}`).join('L')}Z`} />); }
  } else {
    const w = long * k, h = Math.max(6, short * k), third = long / short > 4;
    for (let row = 0, n = 0; row * (h + gap) < H; row++) { const step = w + gap, from = short === long ? 0 : -((row * (third ? 1 / 3 : 1 / 2)) % 1) * step; for (let x = from; x < W; x += step) { const y = -row * (h + gap), ring: [number, number][] = [[x, y - h], [x + w, y - h], [x + w, y], [x, y]]; deep.push({ tile: `${row}/${n}`, whole: ring, shape: { outer: ring, holes: [] } }); if (look.motif) faces.push({ whole: ring, shape: { outer: ring, holes: [] }, cut: false }); put(n++ + row * 100, <rect x={x} y={row * (h + gap)} width={w} height={h}/>); } }
  }
  return <>{face && <FaceFills id={id} face={face} turns={[0]} k={k} />}<rect width={W} height={H} fill={shade(color, -0.22)} />{out}{look.motif && <MotifFills m={{ shape: p.shape === 'hexagon' ? 'hexagon' : 'rectangle', motif: look.motif }} pieces={faces} />}<ReliefShade m={{ bumps: look.bumps, thickness: 100, relief: { height: look.relief.height * k, spacing: look.relief.spacing * k } }} pieces={deep} px={0.7} />{p.face === 'gloss' && <path d="M0 0H70L20 100H0Z" fill="#fff" opacity=".13" />}</>;
}

/** A cut through the edge of the tile with the profile in it, the way the trade tells them apart. The shape follows the family, not the measured product. */
function Section({ kind, name, color }: { kind: Product['kind']; name: string; color: string }) {
  const dark = shade(color, -0.42), edge = { fill: color, stroke: dark, strokeWidth: 1.2, strokeLinejoin: 'round' } as const, bed = 'var(--tone-d)';
  /** Tile on its mortar. */
  const tile = (x: number, w: number, y = 32) => <><rect x={x} y={y} width={w} height="26" fill="var(--tone-l)" stroke="var(--tone-d)" /><rect x={x} y={y + 26} width={w} height="9" fill={bed} opacity=".55" /></>;
  const leg = (x: number, w: number) => <path d={`M${x} 62h${w}v3H${x}Z`} {...edge} />;
  if (kind === 'movement-profile') return <>{tile(-2, 70)}{tile(92, 70)}{leg(30, 46)}{leg(84, 46)}<rect x="68" y="32" width="24" height="33" {...edge} /><rect x="73" y="31.5" width="14" height="25" rx="1" fill={shade(color, -0.2)} stroke={dark} /></>;
  if (kind === 'cove-profile') return <><rect x="112" y="-2" width="26" height="54" fill="var(--tone-l)" stroke="var(--tone-d)" /><rect x="138" y="-2" width="9" height="90" fill={bed} opacity=".55" />{tile(-2, 88, 52)}<path d="M86 52q26 0 26-26v26h26v3h-49v23H60v-3h26Z" {...edge} /></>;
  if (kind === 'transition-profile') return <>{tile(-2, 82)}{leg(34, 46)}<path d={/T\b|TMOP/.test(name.split(',')[0].replace('RENO-', '')) && !/TK/.test(name) ? 'M80 30h26v5h-9v30h-6V35H80Z' : 'M80 32h5l46 33H80Z'} {...edge} /><rect x={/TK|T\b/.test(name.split(',')[0]) ? 108 : 132} y={/T\b/.test(name.split(',')[0]) && !/TK/.test(name) ? 38 : 56} width="60" height="30" fill={bed} opacity=".4" /></>;
  if (kind === 'stair-profile') return <><path d="M-2 62h104v40H-2Z" fill={bed} opacity=".5" />{tile(-2, 78, 27)}<path d="M76 27h26q10 0 10 10v13h-6V38q0-4-5-4H82v31H48v-3h28Z" {...edge} />{[84, 90, 96].map(x => <path key={x} d={`M${x} 27v4`} stroke={dark} />)}<rect x="104" y="54" width="18" height="50" fill="var(--tone-l)" stroke="var(--tone-d)" /></>;
  if (kind === 'profile-part') return <><path d="M80 34 40 18v22l40 17Z" fill={color} stroke={dark} /><path d="M80 34l40-16v22L80 57Z" fill={shade(color, -0.16)} stroke={dark} /><path d="M80 34 40 18l40-13 40 13Z" fill={shade(color, 0.12)} stroke={dark} /><path d="M74 55h12v32H74Z" fill={shade(color, -0.08)} stroke={dark} /></>;
  if (kind === 'tile-trim') return <><path d="M20 24h94q20 0 20 22v20H20Z" fill={color} stroke={dark} /><rect x="20" y="66" width="114" height="8" fill={bed} opacity=".55" /></>;
  const head = /RONDEC/.test(name) ? 'M96 30q22 0 22 22v13h-4V52q0-17-18-17v30H58v-3h34V30Z' : /QUADEC|DESIGNLINE|INDEC|FINEC-SQ/.test(name) ? 'M92 30h24v35h-4V54H96v11H58v-3h34ZM96 34v16h16V34Z' : /JOLLY|FINEC/.test(name) ? 'M92 30h11l-7 6v29H58v-3h34Z' : /DECO/.test(name) ? 'M92 30h16v5h-6v30H58v-3h38V35h-4Z' : 'M92 30h4v35H58v-3h34Z';
  return <>{tile(-2, 91)}<path d={head} fillRule="evenodd" {...edge} /></>;
}

function Thing({ kind, name, color }: { kind: Product['kind']; name: string; color: string }) {
  const dark = shade(color, -0.25), light = shade(color, 0.18), line = { fill: 'none', stroke: 'var(--soft)', strokeWidth: 1.4 } as const;
  switch (kind) {
    case 'mortar': case 'epoxy-mortar': case 'leveler': return <><path d="M52 22q28-7 56 0l5 62q-33 8-66 0Z" fill={color} /><path d="M52 22q28-7 56 0l1 9q-29-6-58 0Z" fill={dark} /><rect x="61" y="45" width="38" height="20" rx="2" fill={light} /></>;
    case 'grout': case 'epoxy-grout': return <><rect width={W} height={H} fill={color} />{[[-32, 2], [35, 2], [102, 2], [2, 36], [69, 36], [136, 36], [-32, 70], [35, 70], [102, 70]].map(([x, y], i) => <rect key={i} x={x} y={y} width="59" height="26" rx="1.5" fill="var(--paper)" stroke={dark} strokeWidth=".5" />)}</>;
    case 'sealant': return <><path d="M75 12h10l3 22h-16Z" fill={dark} /><rect x="64" y="34" width="32" height="56" rx="2" fill={color} /><rect x="64" y="48" width="32" height="20" fill={light} /></>;
    case 'waterproof-liquid': case 'primer': case 'sealer': case 'cleaner': return <><path d="M50 34h60l-6 54H56Z" fill={color} /><ellipse cx="80" cy="34" rx="30" ry="7" fill={light} /><path d="M50 34q30-46 60 0" {...line} /></>;
    case 'waterproof-sheet': case 'uncoupling': case 'band': case 'heat': return <><path d="M44 34h72v44H44Z" fill={color} />{kind === 'uncoupling' || kind === 'heat' ? [0, 1, 2, 3].flatMap(r => [0, 1, 2, 3, 4, 5].map(c => <rect key={`${r}${c}`} x={50 + c * 11} y={38 + r * 10} width="7" height="6" rx="1" fill={dark} />)) : null}<ellipse cx="44" cy="34" rx="11" ry="13" fill={light} /><path d="M38 34a6 7 0 1 1 6 7a3 3.5 0 1 1 1-6" {...line} /><path d="M44 21h72v13H44" fill={light} opacity=".6" /></>;
    case 'board': case 'kit': case 'tray': case 'bench': case 'curb': case 'niche': return kind === 'niche' ? <><rect x="46" y="14" width="68" height="72" fill={color} /><rect x="56" y="23" width="48" height="54" fill={dark} /><path d="M56 53h48" stroke={light} strokeWidth="4" /></> : kind === 'tray' || kind === 'kit' ? <><path d="M22 58 80 30l58 28-58 28Z" fill={color} /><path d="M22 58 80 60 138 58M80 30v56" stroke={dark} strokeWidth="1" fill="none" /><circle cx="80" cy="60" r="6" fill={dark} /></> : <><path d="M28 60 100 34l34 12-72 28Z" fill={light} /><path d="M28 60v12l34 14V74Z" fill={dark} /><path d="M62 74v12l72-28V46Z" fill={color} /></>;
    case 'drain': case 'grate': return <><rect x="46" y="16" width="68" height="68" rx="3" fill={color} stroke={dark} />{[0, 1, 2, 3].flatMap(r => [0, 1, 2, 3].map(c => <rect key={`${r}${c}`} x={55 + c * 13.5} y={25 + r * 13.5} width="9" height="9" rx="1.5" fill={dark} />))}</>;
    case 'corner': case 'seal': case 'fastener': return kind === 'corner' ? <><path d="M80 48 36 26v44l44 22Z" fill={color} /><path d="M80 48l44-22v44L80 92Z" fill={dark} /><path d="M80 48 36 26 80 8l44 18Z" fill={light} /></> : <><rect x="44" y="14" width="72" height="72" rx="4" fill={color} /><circle cx="80" cy="50" r="17" fill={light} stroke={dark} strokeWidth="3" /><circle cx="80" cy="50" r="9" fill="var(--paper)" stroke={dark} /></>;
    case 'edge-profile': case 'transition-profile': case 'movement-profile': case 'cove-profile': case 'stair-profile': case 'profile-part': case 'tile-trim': return <Section kind={kind} name={name} color={color} />;
    case 'trowel': return <><path d="M30 38h100v22H30Z" fill={color} />{[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => <rect key={i} x={31 + i * 10} y="60" width="5" height="9" fill={color} />)}<path d="M58 30h44" stroke={dark} strokeWidth="9" strokeLinecap="round" /></>;
    case 'heat-control': return <><rect x="52" y="12" width="56" height="76" rx="6" fill={color} stroke={dark} /><rect x="59" y="22" width="42" height="34" rx="2" fill={dark} /><circle cx="80" cy="71" r="6" fill={dark} /></>;
    case 'spacer': return /wedge/i.test(name) ? <path d="M34 70h92V36Z" fill={color} stroke={dark} strokeWidth="1.5" /> : /horseshoe/i.test(name) ? <path d="M52 86V46a28 28 0 0 1 56 0v40H92V46a12 12 0 0 0-24 0v40Z" fill={color} stroke={dark} strokeWidth="1.5" />
      : <path d={/^T\b/.test(name) ? 'M42 32h76v14H87v40H73V46H42Z' : 'M73 14h14v29h29v14H87v29H73V57H44V43h29Z'} fill={color} stroke={dark} strokeWidth="1.5" />;
    case 'leveling': return /wedge/i.test(name) ? <><path d="M26 72h108v-7L92 40H26Z" fill={color} stroke={dark} strokeWidth="1.5" /><path d="M42 62h64" stroke={dark} strokeWidth="5" strokeLinecap="round" /></>
      : /cap/i.test(name) ? <><path d="M46 70q0-40 34-40t34 40Z" fill={color} stroke={dark} strokeWidth="1.5" /><rect x="40" y="70" width="80" height="8" rx="2" fill={color} stroke={dark} strokeWidth="1.5" /><path d="M66 30h28v-8H66Z" fill={dark} /></>
      : <><path d="M58 78V26q0-8 8-8h28q8 0 8 8v52h-9V44H67v34Z" fill={color} stroke={dark} strokeWidth="1.5" /><rect x="42" y="78" width="76" height="7" rx="1.5" fill={color} stroke={dark} strokeWidth="1.5" /></>;
    case 'bit': return <><path d="M74 12h12v26H74Z" fill={dark} /><path d="M60 38h40v44H60Z" fill={color} stroke={dark} strokeWidth="1.5" /><path d="M60 74h40v10H60Z" fill={dark} /></>;
    case 'tool': return <><path d="M52 44V34q0-8 8-8h40q8 0 8 8v10" fill="none" stroke={dark} strokeWidth="6" /><rect x="36" y="42" width="88" height="42" rx="4" fill={color} stroke={dark} strokeWidth="1.5" /><path d="M36 58h88" stroke={dark} strokeWidth="2" /><rect x="72" y="53" width="16" height="11" rx="2" fill={dark} /></>;
    default: return <><circle cx="80" cy="50" r="32" fill={color} stroke={dark} strokeWidth="2" /><circle cx="80" cy="50" r="6" fill={dark} /></>;
  }
}

/** Fixtures from the front or side, in the color of the finish, with a soft light across the metal. */
function Fixture({ kind, name, color }: { kind: Product['kind']; name: string; color: string }) {
  const id = useId(), dark = shade(color, -0.35), metal = `url(#${id})`, m = { fill: metal, stroke: dark, strokeWidth: 0.8, strokeLinejoin: 'round' } as const, tube = (d: string, w: number) => <><path d={d} fill="none" stroke={dark} strokeWidth={w + 1.4} strokeLinecap="round" strokeLinejoin="round" /><path d={d} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" /><path d={d} fill="none" stroke={shade(color, 0.45)} strokeWidth={w / 4} strokeLinecap="round" strokeLinejoin="round" opacity=".7" /></>;
  const wall = <path d="M0 0H160V100H0Z" fill="var(--tone-l)" opacity=".35" />, square = /square|trinsic|modern/i.test(name), plate = (x: number, y: number, r: number) => square ? <rect x={x - r} y={y - r} width={2 * r} height={2 * r} rx="5" {...m} /> : <circle cx={x} cy={y} r={r} {...m} />;
  const head = (x: number, y: number, r: number) => <><path d={`M${x - r} ${y}q0-${r * 0.45} ${r}-${r * 0.6}q${r} ${r * 0.15} ${r} ${r * 0.6}Z`} {...m} /><rect x={x - r - 1} y={y} width={2 * r + 2} height="4.5" rx="2" {...m} />{[-0.6, -0.2, 0.2, 0.6].map(k => <path key={k} d={`M${x + r * k} ${y + 9}l${k * 5} 13`} stroke="#8fb0bd" strokeWidth="1.2" strokeDasharray="4 3" opacity=".8" />)}</>;
  const handle = (x: number, y: number) => <><circle cx={x} cy={y} r="9" {...m} /><path d={`M${x - 3.4} ${y}l1 25q2.400 3 4.800 0l1-25Z`} {...m} /></>;
  const body = () => { switch (kind) {
    case 'valve-trim': return <>{plate(80, 47, 34)}{handle(80, 47)}</>;
    case 'shower-set': return <>{plate(112, 58, 24)}{handle(112, 58)}{tube('M14 16h30q12 0 12 12', 5)}<circle cx="13" cy="16" r="8" {...m} />{head(56, 38, 23)}</>;
    case 'valve': return <>{tube('M80 8V92M34 52H126', 9)}<rect x="60" y="33" width="40" height="38" rx="5" {...m} /><circle cx="80" cy="52" r="11" {...m} /><circle cx="80" cy="52" r="5" fill={dark} />{[[74, 4], [74, 88]].map(([x, y]) => <rect key={y} x={x} y={y} width="12" height="8" {...m} />)}{[30, 122].map(x => <rect key={x} x={x} y="46" width="8" height="12" {...m} />)}</>;
    case 'shower-head': return <>{tube('M80 6v28', 6)}{head(80, 52, 38)}</>;
    case 'shower-arm': return <><circle cx="34" cy="34" r="20" {...m} />{tube('M34 34H92q16 0 24 14l12 22', 9)}</>;
    case 'hand-shower': return <>{tube('M58 10V90', 5)}<path d="M96 88C120 96 126 40 104 44S60 70 66 34" fill="none" stroke={dark} strokeWidth="2.400" strokeDasharray="2.400 1.600" />{[14, 86].map(y => <circle key={y} cx="58" cy={y} r="6" {...m} />)}<path d="M62 48 88 24l6 6-26 24Z" {...m} /><ellipse cx="97" cy="22" rx="17" ry="9" transform="rotate(42 97 22)" {...m} /></>;
    case 'hand-shower-part': return <><circle cx="80" cy="42" r="24" {...m} /><circle cx="80" cy="42" r="10" {...m} /><path d="M73 48h14v26H73Z" {...m} />{[78, 83, 88].map(y => <path key={y} d={`M74 ${y}h12`} stroke={dark} strokeWidth="2.400" />)}</>;
    case 'tub-spout': return <><path d="M36 30h12v36H36Z" {...m} /><path d="M48 34h58q20 0 20 22v14h-20V60H48Z" {...m} /><path d="M88 24h7v10h-7Z" {...m} /></>;
    case 'faucet': case 'kitchen-faucet': { const tall = kind === 'kitchen-faucet'; return <>{tube(tall ? 'M66 84V36q0-26 22-26t22 26v14' : 'M66 84V46q0-20 20-20t18 18v5', tall ? 8 : 9)}<rect x="52" y="83" width="28" height="6" rx="2" {...m} />{tall ? <><path d="M105 46h10l2 16h-14Z" {...m} /><path d="M70 64h20l3 5H70Z" {...m} /></> : /widespread|two|2.handle/i.test(name) ? [28, 118].map(x => <g key={x}><rect x={x - 8} y="83" width="16" height="6" rx="2" {...m} /><path d={`M${x - 4} 83v-14h8v14Z`} {...m} /><path d={`M${x - 14} 63h28v6h-28Z`} {...m} /></g>) : <path d="M63 40l-20-9 2-5 22 9Z" {...m} />}<path d="M20 89.500h122" stroke="var(--line)" strokeWidth="2" /></>; }
    case 'shower-door': return <><path d="M34 6h92v86H34Z" fill="#b9d2cc" opacity=".42" stroke="#7fa396" strokeWidth="1.500" />{/slid|bypass/i.test(name) ? <>{tube('M28 12H132', 4)}<path d="M82 14v78" stroke="#7fa396" strokeWidth="1.500" /></> : /panel|screen|walk/i.test(name) ? null : [20, 74].map(y => <rect key={y} x="30" y={y} width="12" height="9" rx="1" {...m} />)}{/fixed|screen/i.test(name) ? null : tube(/slid|bypass/i.test(name) ? 'M90 40v24' : 'M116 38v24', 3.500)}<path d="M50 80 96 18M62 84 100 32" stroke="#fff" strokeWidth="2" opacity=".6" /></>;
    case 'tub': return <><path d="M16 38h128l-5 38q-1 8-10 8H31q-9 0-10-8Z" {...m} /><rect x="10" y="32" width="140" height="8" rx="4" {...m} /></>;
    case 'toilet': return <><rect x="38" y="12" width="26" height="42" rx="3" {...m} /><path d="M58 50h60q6 0 5 7-3 17-26 21l2 13H60V54Z" {...m} /><rect x="56" y="46" width="68" height="6" rx="3" {...m} /></>;
    case 'basin': return <><ellipse cx="80" cy="50" rx="56" ry="32" {...m} /><ellipse cx="80" cy="52" rx="46" ry="24" fill={shade(color, -0.1)} /><circle cx="80" cy="56" r="4" fill={dark} /></>;
    case 'sink': return <><rect x="20" y="16" width="120" height="68" rx="8" {...m} /><rect x="27" y="23" width="106" height="54" rx="6" fill={shade(color, -0.18)} /><circle cx="80" cy="50" r="6" fill={dark} /></>;
    default: return /hook/i.test(name) ? <><circle cx="80" cy="34" r="17" {...m} />{tube('M80 34v34q0 12 12 12t12-12', 6)}</> : /paper|tissue/i.test(name) ? <><circle cx="42" cy="32" r="13" {...m} /><rect x="58" y="26" width="64" height="44" rx="4" fill="#f6f5f1" stroke="var(--line)" />{tube('M42 32v16H128', 5)}</> : <>{tube('M26 48H134', 7)}{[26, 134].map(x => <circle key={x} cx={x} cy="48" r="13" {...m} />)}</>;
  } };
  return <><defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={shade(color, 0.3)} /><stop offset=".45" stopColor={color} /><stop offset="1" stopColor={shade(color, -0.22)} /></linearGradient></defs>{wall}{body()}</>;
}

const NEUTRAL: Partial<Record<Product['kind'], string>> = { 'waterproof-sheet': '#f08a3c', band: '#f08a3c', corner: '#f08a3c', seal: '#f08a3c', uncoupling: '#e8833a', board: '#e59a5c', drain: '#aeb4b8', grate: '#aeb4b8', trowel: '#aeb4b8' };
/** Something of a kind, for a material that is not from the catalog. */
export const KindArt = ({ kind, name, color }: { kind: Product['kind']; name: string; color: string }) => <svg className="drawn" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true"><Thing kind={kind} name={name} color={color} /></svg>;
/** Orange is one maker's color, so the membranes of others are drawn grey. */
export function ProductArt({ p, items }: { p: Product; items: Item[] }) {
  const tile = p.kind === 'tile' || p.kind === 'mosaic', own = items[0].color ?? (p.maker === 'Schluter' ? NEUTRAL[p.kind] : undefined) ?? '#b4b9bc';
  return <svg className="drawn" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">{tile ? <Laid p={p} items={items} /> : FIXTURES.includes(p.kind) ? <Fixture kind={p.kind} name={p.name} color={own} /> : <Thing kind={p.kind} name={p.name} color={own} />}</svg>;
}
