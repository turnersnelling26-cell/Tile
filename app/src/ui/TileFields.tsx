import { isTile, type FieldLayer, type Job, type Material, type Mix, type Pattern } from '../core/job.ts';
import { inColor, inSize } from '../core/companions.ts';
import { misfit, onlyFitting, OTHERS, othersOf, roleWords, sameFace } from '../core/mix.ts';
import { newMaterial } from '../core/starter.ts';
import { likeSheet } from '../core/sheets.ts';
import { Choice, NumberInput, Row } from './fields.tsx';
import { LookRow, Look } from './LookPick.tsx';

export const PATTERNS = [['grid', 'Grid'], ['running-bond', 'Running bond'], ['random-bond', 'Planks, uneven rows'], ['herringbone', 'Herringbone'], ['double-herringbone', 'Double herringbone'], ['chevron', 'Chevron'], ['basketweave', 'Basketweave'], ['basketweave-dot', 'Basketweave with dots'], ['hexagon', 'Hexagon'], ['picket', 'Picket'], ['diamond', 'Diamond'], ['cubes', 'Cubes (three diamonds)'], ['fish-scale', 'Fish scale'], ['lantern', 'Lantern (arabesque)'], ['triangle', 'Triangle'], ['round', 'Penny rounds'], ['pebble', 'Pebbles'], ['star-cross', 'Star and cross'], ['octagon-dot', 'Octagon and dot'],
  ['pinwheel', 'Pinwheel (two squares)'], ['windmill', 'Windmill'], ['four-sizes', 'Four sizes (Versailles)'], ['courses', 'Rows of different tile']] as const;
const MIXES = [['none', 'Nothing'], ['alternate', 'Every other tile'], ['spaced', 'Whole rows, or one in so many'], ['flowers', 'Flowers'], ['scatter', 'Scattered']] as const;

/** The pattern of field tile, the tiles it is made of, what is mixed in, and single tiles changed by hand. */
export function TileFields({ layer: l, about, job, listed, painting, onPattern, onChange, onPaint }: {
  layer: FieldLayer; /** What to know when buying tile for this pattern. */ about?: string; job: Job; listed: (m: Material) => readonly [string, string]; /** The material that clicked tiles are changed to, while that is on. */ painting: string | null;
  onPattern: (type: Pattern['type']) => void; /** `added` are new materials for the job. */ onChange: (patch: Partial<FieldLayer>, added?: Material[]) => void; onPaint: (material: string | null) => void;
}) {
  const find = (id: string) => job.materials.find(m => m.id === id)!, { pattern: p, mix } = l, main = find(l.material), others = othersOf(p), tiles = job.materials.filter(isTile);
  /** Changes the tiles; what is mixed in but no longer fits goes. */
  const set = (patch: Partial<FieldLayer>) => onChange(onlyFitting({ ...l, ...patch }, find));
  const fitting = (patch: (id: string) => Partial<FieldLayer>) => tiles.filter(m => misfit(onlyFitting({ ...l, ...patch(m.id) }, find), find) === null).map(listed);
  const inRole = (i: number, id: string): Partial<FieldLayer> => ({ pattern: { ...p, others: others.map((o, k) => k === i ? id : o) } as Pattern });
  const alike = tiles.filter(m => m !== main && sameFace(m, main)), swappable = tiles.filter(m => [main, ...others.map(find)].some(x => sameFace(m, x)));
  const [least, most] = OTHERS[p.type] ?? [0, 0], shares = mix?.type === 'scatter' ? mix.shares : [];
  /** Another color to mix in: one the job has already and that is not used here yet, or a new one. */
  const another = (used: string[]): [string, Material[]] => { const m = alike.find(x => !used.includes(x.id)); if (m) return [m.id, []]; const made = inColor(main, job.materials); return [made.id, [made]]; };
  const setMix = (type: typeof MIXES[number][0]) => {
    if (type === 'none') { onChange({ mix: null }); return; }
    const [first, added] = mix && mix.type !== 'scatter' ? [mix.material, []] : shares.length ? [shares[0].material, []] : another([]);
    onChange({ mix: type === 'alternate' ? { type, material: first } : type === 'flowers' ? { type, material: first, middle: null, apart: 4 } : type === 'spaced' ? { type, material: first, across: 1, up: 3, first: [0, 1] } : { type, shares: [{ material: first, percent: 25 }], seed: 1 } }, added);
  };
  const count = (label: string, value: number, put: (n: number) => Partial<Mix>, min = 1) => <Row label={label}><NumberInput label={label} min={min} max={1000} value={value} onChange={n => onChange({ mix: { ...mix, ...put(Math.round(n)) } as Mix })} /></Row>;
  const setShares = (next: typeof shares, added: Material[] = []) => onChange({ mix: next.length ? { type: 'scatter', shares: next, seed: mix?.type === 'scatter' ? mix.seed : 1 } : null }, added);
  const left = 100 - shares.reduce((t, s) => t + s.percent, 0);
  const newColor = (use: (id: string) => Partial<FieldLayer>) => { const made = inColor(main, job.materials); onChange(use(made.id), [made]); };

  return <>
    <Row label="Pattern"><Choice label="Pattern" value={p.type} options={PATTERNS} onChange={onPattern} /></Row>
    {(p.type === 'running-bond' || p.type === 'courses') && <Row label="Row offset"><NumberInput label="Row offset" min={0} max={100} unit="%" value={p.offset * 100} onChange={n => onChange({ pattern: { ...p, offset: n / 100 } })} /></Row>}
    {p.type === 'random-bond' && <>
      <Row label="Rows move at least"><NumberInput label="Rows move at least" min={0} max={p.most * 100} unit="%" value={p.least * 100} onChange={n => onChange({ pattern: { ...p, least: n / 100 } })} /></Row>
      <Row label="and at most"><NumberInput label="Rows move at most" min={p.least * 100} max={50} unit="%" value={p.most * 100} onChange={n => onChange({ pattern: { ...p, most: n / 100 } })} /></Row>
      <button onClick={() => onChange({ pattern: { ...p, seed: (p.seed + 1) % 1e6 } })}>Move the rows another way</button></>}
    {p.type === 'chevron' && <Row label="Angle of the ends"><NumberInput label="Angle of the ends" min={15} max={65} unit="°" value={p.angleDeg} onChange={angleDeg => onChange({ pattern: { ...p, angleDeg } })} /></Row>}
    <LookRow label={p.type === 'courses' ? 'Row 1' : p.type === 'cubes' ? 'Top of the cube' : p.type === 'star-cross' ? 'Star' : others.length ? 'Main tile' : 'Tile'} name="Tile" job={job} value={l.material} options={fitting(material => ({ material }))} onChange={material => set({ material, ...others.length ? {} : likeSheet(find(material)) })} />
    {others.map((id, i) => <LookRow key={i} label={roleWords(p)[i]} job={job} value={id} options={fitting(m => inRole(i, m))} onChange={m => set(inRole(i, m))} like={find(id)} onTake={(m, added) => onChange(inRole(i, m), added)} />)}
    {p.type === 'courses' && <span className="order">
      <button disabled={others.length >= most} onClick={() => onChange({ pattern: { ...p, others: [...others, others.at(-1)!] } })}>Add a row</button>
      <button disabled={others.length >= most} onClick={() => { const [w, h] = find(others.at(-1)!).size, made = inSize(main, [w, h * 1.5], job.units); onChange({ pattern: { ...p, others: [...others, made.id] } }, [made]); }}>Add a row of a new size</button>
      <button disabled={others.length <= least} onClick={() => set({ pattern: { ...p, others: others.slice(0, -1) } })}>Remove the last row</button></span>}
    {about && <p className="hint">{about}</p>}
    <Row label="Mixed in"><Choice label="Mixed in" value={mix?.type ?? 'none'} options={MIXES.filter(([t]) => t !== 'flowers' || p.type === 'hexagon')} onChange={setMix} /></Row>
    {mix && mix.type !== 'scatter' && <>
      <LookRow label={mix.type === 'flowers' ? 'Petals' : 'Mixed-in tile'} name="Mixed-in tile" job={job} value={mix.material} options={alike.map(listed)} onChange={material => onChange({ mix: { ...mix, material } })} like={main} onTake={(material, added) => onChange({ mix: { ...mix, material } }, added)} />
      {mix.type === 'flowers' && <>
        <LookRow label="Middle" name="Middle of the flowers" job={job} before={<Look m={main} />} value={mix.middle ?? 'main'} options={[['main', 'The main tile'], ...alike.map(listed), ['new', 'A new color']]} onChange={v => {
          if (v !== 'new') { onChange({ mix: { ...mix, middle: v === 'main' ? null : v } }); return; }
          const made = inColor(main, job.materials); onChange({ mix: { ...mix, middle: made.id } }, [made]);
        }} like={main} onTake={(middle, added) => onChange({ mix: { ...mix, middle } }, added)} />
        {count('Tiles from middle to middle', mix.apart, apart => ({ apart }), 3)}
        <p className="hint">At 3 the flowers touch; at 4 one row of the main tile runs between them. One has its middle where the pattern starts.</p></>}
      {mix.type === 'spaced' && <>
        {count('One in, across', mix.across, across => ({ across }))}{count('One in, up', mix.up, up => ({ up }))}
        {count('First one, across', mix.first[0], n => ({ first: [n, mix.first[1]] }), -1000)}{count('First one, up', mix.first[1], n => ({ first: [mix.first[0], n] }), -1000)}
        <p className="hint">1 across makes whole rows. Counted from where the pattern starts.</p></>}
      <button onClick={() => newColor(material => ({ mix: { ...mix, material } }))}>New color to mix in</button></>}
    {mix?.type === 'scatter' && <>
      {shares.map((s, i) => <div key={i} className="area">
        <LookRow label={`Mixed in ${i + 1}`} job={job} value={s.material} options={alike.filter(m => m.id === s.material || !shares.some(x => x.material === m.id)).map(listed)} onChange={material => setShares(shares.map(x => x === s ? { ...s, material } : x))} like={main} onTake={(material, added) => setShares(shares.map(x => x === s ? { ...s, material } : x), added)} />
        <Row label="Share"><NumberInput label={`Share ${i + 1}`} min={0} max={s.percent + left} unit="%" value={s.percent} onChange={percent => setShares(shares.map(x => x === s ? { ...s, percent } : x))} /></Row>
        <button className="remove" onClick={() => setShares(shares.filter(x => x !== s))}>Remove</button></div>)}
      <span className="order"><button disabled={left < 1} onClick={() => { const [material, added] = another(shares.map(s => s.material)); setShares([...shares, { material, percent: Math.min(25, left) }], added); }}>Add a color</button>
        <button onClick={() => onChange({ mix: { ...mix, seed: (mix.seed + 1) % 1e6 } })}>Scatter again</button></span>
      <p className="hint">Shares are about right on a large area. The buying list counts the tiles really drawn.</p></>}
    <Row label="Bought as"><Choice label="Bought as" value={l.soldAs ?? 'single'} options={[['single', 'Each tile by itself'], ...job.materials.filter(m => m.type === 'set').map(listed), ['new', 'Add a new set or sheet']]} onChange={v => {
      if (v !== 'new') { onChange({ soldAs: v === 'single' ? null : v }); return; }
      const made = { ...newMaterial('set'), name: `${main.name}, ${PATTERNS.find(([t]) => t === p.type)![1].replace(/ \(.*/, '').toLowerCase()} set`, color: main.color };
      onChange({ soldAs: made.id }, [made]);
    }} /></Row>
    {l.soldAs && <p className="hint">Counted by what one {find(l.soldAs).pack.kind} covers. Enter that and its price under Materials.</p>}
    <details className="singles" open={painting !== null || l.swaps.length > 0 || !!l.turns?.length}><summary>Single tiles{l.swaps.length ? `: ${l.swaps.length} changed` : ''}</summary>
      {swappable.length > 1 && painting !== null && <LookRow label="Change to" job={job} value={painting} options={swappable.map(listed)} onChange={onPaint} like={main} onTake={(m, added) => { onChange({}, added); onPaint(m); }} />}
      <button aria-pressed={painting !== null} onClick={() => {
        if (painting !== null) { onPaint(null); return; }
        const last = l.swaps.at(-1)?.material ?? swappable.find(m => m !== main)?.id;
        if (last) { onPaint(last); return; }
        const made = inColor(main, job.materials);
        onChange({}, [made]); onPaint(made.id);
      }}>Click tiles to change them</button>
      {painting !== null && <p className="hint">Click a tile in the drawing. Click it again to put it back.</p>}
      {l.swaps.length > 0 && <button className="remove" onClick={() => onChange({ swaps: [] })}>Put all back</button>}
      {!!l.turns?.length && <><p className="hint">{l.turns.length} {l.turns.length === 1 ? 'tile is' : 'tiles are'} turned.</p><button className="remove" onClick={() => onChange({ turns: undefined })}>Turn all back</button></>}
    </details>
  </>;
}
