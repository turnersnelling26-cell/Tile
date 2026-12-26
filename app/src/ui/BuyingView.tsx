import { PaperActions } from './PdfButtons.tsx';
import { useMemo, useState } from 'react';
import { newId, type Job, type Part } from '../core/job.ts';
import { amountOf, haveWord, isHalf, jobTakeoff, sumOf } from '../core/takeoff.ts';
import { buyingCsv, leftOut } from '../install/buying.ts';
import { lateNow } from '../install/late.ts';
import { buyingHtml } from '../install/package.ts';
import { grouped, madeBy, money, perWords, plural } from '../core/words.ts';
import { listPrices, takePrices, type Priced } from '../core/products.ts';
import { useCatalog } from './catalog.ts';
import { spacingGaps } from '../core/spacing.ts';
import { BehindPart } from './BehindPart.tsx';
import { TapePart } from './TapePart.tsx';
import { SpacingPart } from './SpacingPart.tsx';
import { SupplyLine, SupplyPart } from './SupplyPart.tsx';
import { openOf, OPEN_WORDS } from './open.ts';
import { UnprovenLine, UnprovenMark } from './Unproven.tsx';
import { MoneyInput, NumberInput, Row, TextInput } from './fields.tsx';
import { download } from './files.ts';

/** What a material is for, each name once: "Marble 12 x 24 on Shower (back wall, left wall), Entry" instead of the space and the tile again for every surface. */
function whereUsed(job: Job, layers: string[]): string {
  const known = new Set(job.surfaces.map(s => s.name)), split = layers.map(l => { const s = [...known].find(n => l === n || l.startsWith(`${n}: `)); return s === undefined ? [l, null] as const : [l.slice(s.length + 2), s] as const; });
  return [...Map.groupBy(split, ([tile]) => tile)].map(([tile, all]) => {
    const names = new Set(all.flatMap(([, s]) => s ?? [])), on = grouped(job.surfaces).flatMap(g => { const here = g.items.filter(x => names.has(x.item.name)); return !here.length ? [] : g.title ? `${g.title} (${here.map(x => x.short[0].toLowerCase() + x.short.slice(1)).join('; ')})` : here.map(x => x.item.name).join(', '); }).join(', ');
    return tile && on ? `${tile} on ${on}` : tile || on;
  }).join('. ');
}
/** What to buy for the whole job, and what it costs at the prices the user entered. */
export function BuyingView({ job, onEdit }: { job: Job; onEdit: (patch: Partial<Job>) => void }) {
  const [checking, setChecking] = useState(false);
  const list = useMemo(() => jobTakeoff(job), [job.surfaces, job.materials, job.layers, job.stock, job.onHand, job.parts, job.rules, job.units]), { items, parts, failed, gaps, undecided } = list, sum = sumOf(list);
  if (!items.length && !failed.length && !parts.length) return <p className="empty">Lay some tile first. This list is counted from it.</p>;
  const loose = spacingGaps(job);
  // What goes for three lines or more is said once, over the table.
  const again = [...Map.groupBy(items.flatMap(p => [...new Set(p.notes)].map(n => [n, p.material.name] as const)), ([n]) => n)].filter(([, of]) => of.length > 2).map(([n, of]) => [n, of.map(x => x[1])] as const), said = new Set(again.map(([n]) => n));
  const put = (material: string, count: number) => onEdit({ onHand: [...job.onHand.filter(x => x.material !== material), ...count ? [{ material, count }] : []] });
  const change = (p: Part, patch: Partial<Part>) => onEdit({ parts: job.parts.some(x => x.id === p.id) ? job.parts.map(x => x.id === p.id ? { ...x, ...patch } : x) : [...job.parts, { ...p, ...patch }] }); // the other half of a grout is only kept once it has a price
  const { catalog } = useCatalog(), offer = useMemo(() => catalog?.own?.size ? listPrices(job, catalog) : null, [job.materials, job.parts, job.currency, catalog]), take = (some: Priced[]) => { const next = takePrices(job, some); onEdit({ materials: next.materials, parts: next.parts }); };
  return <div className="buying">
    <TapePart job={job} onEdit={onEdit} />
    <BehindPart job={job} onEdit={onEdit} />
    <h2>To buy for the whole job</h2>
    <div className="actions"><PaperActions job={job} html={() => buyingHtml(job, new Date().toLocaleDateString('en-US', { dateStyle: 'long' }), lateNow(job, catalog))} what="list" file="buying-list" />
      <button onClick={() => download(buyingCsv(job, lateNow(job, catalog)), `${newId(job.name, [])}-buying-list.csv`, 'text/csv')}>Save for a spreadsheet (CSV)</button></div>
    <SupplyLine job={job} list={list} />
    {failed.length > 0 && <p className="problem">Not counted, because {failed.length === 1 ? 'it has' : 'they have'} a problem to fix first: {failed.join(', ')}.</p>}
    {undecided && <p className="hint">{undecided} Choose it under Setting.</p>}
    {gaps.map(g => <p key={g} className="caution">{g} {loose.includes(g) ? 'Choose other clips below, or change the joint.' : 'Choose it under Setting.'}</p>)}
    {offer && (offer.empty.length > 0 || offer.other.length > 0) && <section className="from-lists" aria-label="Prices from your lists">
      {offer.empty.length > 0 && <p><span>Your price lists have {plural(offer.empty.length, 'price')} this job lacks.</span><button className="main" onClick={() => take(offer.empty)}>Fill {offer.empty.length === 1 ? 'it' : 'them'} in</button></p>}
      {offer.other.length > 0 && <details><summary>{plural(offer.other.length, 'price')} here {offer.other.length === 1 ? 'is' : 'are'} not as in your list</summary><ul>{offer.other.map(o => <li key={`${o.part} ${o.id}`}><span><b>{o.name}</b><small>{o.was} here, {o.now} in {o.from}</small></span><button onClick={() => take([o])}>Use the list</button></li>)}</ul></details>}
    </section>}
    <UnprovenLine of={items.map(i => i.material)} open={checking} onOpen={setChecking} how="Compare size, item number and what a pack holds with the box or the data sheet, then tick the line." />
    {again.length > 0 && <ul className="again" aria-label="For several lines">{again.map(([n, of]) => <li key={n}><b>{of.length === items.length ? 'Every line' : of.length > 4 ? plural(of.length, 'line') : of.join(', ')}:</b> {n}</li>)}</ul>}
    <table>
      <thead><tr><th>Material</th><th>Used</th><th>With {job.rules.wastePercent}% waste</th><th>On hand</th><th>Buy</th><th>Price</th><th>Cost</th></tr></thead>
      <tbody>{items.map(p => {
        const { material: m, layers, unit, packs, cost, notes } = p;
        return <tr key={m.id + unit}>
          <td className="swatched"><i style={{ background: m.color }} aria-hidden="true" /><b>{m.name}</b>{openOf(m) && <UnprovenMark of={m} />}{madeBy(m) && <small>{madeBy(m)}</small>}<small>{whereUsed(job, layers)}</small>
            {checking && openOf(m) && (openOf(m) === 'stand-in' ? <small className="caution">{OPEN_WORDS['stand-in']}</small> : <label className="tick checked-now"><input type="checkbox" aria-label={`I checked ${m.name} against the real product`} checked={false} onChange={() => onEdit({ materials: job.materials.map(x => x.id === m.id ? { ...x, verified: true } : x) })} /> I checked this</label>)}{m.packFor && <small>Coverage for: {m.packFor}</small>}{notes.filter(n => !said.has(n)).map(n => <small key={n} className={/^With offcuts used/.test(n) ? undefined : 'caution'}>{n}</small>)}</td>
          <td>{amountOf(p, 'used', job.units)}</td><td>{amountOf(p, 'need', job.units)}</td>
          <td className="have">{p.have !== null && <><NumberInput label={`On hand: ${m.name}`} min={0} max={1e6} value={p.have} onChange={n => put(m.id, n)} /><small>{haveWord(p)}</small></>}</td><td>{p.shared ? <small>{p.shared}</small> : <b>{packs === null ? '' : plural(packs, m.pack.kind)}</b>}</td>
          <td>{m.price && `${money(m.price.amount, job.currency)} per ${perWords(m)}`}</td><td>{cost !== null && money(cost, job.currency)}</td></tr>;
      })}{parts.map(({ part: p, cost, shared }) => <tr key={`part/${p.id}`}>
        <td><b>{p.name}</b>{madeBy(p) && <small>{madeBy(p)}</small>}{p.note && <small>{p.note}</small>}{!isHalf(p) && <button className="bare remove" aria-label={`Remove ${p.name}`} onClick={() => onEdit({ parts: job.parts.filter(x => x.id !== p.id) })}>Remove</button>}</td>
        <td colSpan={2}><small>{shared ? `${shared}. Counted from the drawing` : isHalf(p) && p.role !== 'ledger-corner' ? 'Follows the grout' : isHalf(p) ? 'Counted from the drawing' : p.counts ? 'Counted from the drawing' : 'Bought by the piece'}</small></td><td /><td className="have">{isHalf(p) ? <small>{plural(p.count, p.unit)}</small> : !shared && <><NumberInput label={`How many: ${p.name}`} min={0} max={1e6} value={p.count} onChange={count => change(p, { count, counts: undefined })} /><small>{plural(p.count, p.unit).replace(/^\S+ /, '')}</small></>}</td>
        <td className="have"><MoneyInput label={`Price: ${p.name}`} currency={job.currency} value={p.price} onChange={price => change(p, { price })} /><small>per {p.unit}</small></td><td>{cost !== null && money(cost, job.currency)}</td></tr>)}</tbody>
      <tfoot><tr><th colSpan={6}>{sum.label}</th><td>{sum.amount !== null && <b>{money(sum.amount, job.currency)}</b>}</td></tr></tfoot>
    </table>
    <SupplyPart job={job} list={list} onEdit={onEdit} />
    <SpacingPart job={job} onEdit={onEdit} />
    <Row label="Currency sign"><TextInput label="Currency" value={job.currency} onChange={c => { if (/^\S{1,4}$/.test(c)) onEdit({ currency: c }); }} /></Row>
    <p className="hint">{leftOut(job)}</p>
    <p className="hint">Every cut tile is counted whole. Waste is added once per material, so this can be a tile or two under the surfaces added together. Grout and sealant are for joints filled to the back of the tile. Mortar is for the tile and its joints; waterproofing for the surface, without overlaps or what goes up the next one.</p>
    {items.some(i => i.unit === 'stone') && <p className="hint">Inlay: “used” is the finished stone. The next column is whole tiles or slabs to buy, as arranged under Cutting, where you can enter stone you already have. A tile or slab is paid for whole, however little of it is used.</p>}
    <p className="hint">“On hand” is what you have already, in whole tiles, sheets, pieces, bags or tubes. It is taken off after the waste is added.</p>
    <p className="hint">Full packs are charged in full when you have entered what a pack holds. Prices by area include the joints. Prices are the ones you entered.</p>
  </div>;
}
