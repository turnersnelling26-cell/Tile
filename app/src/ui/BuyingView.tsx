import { useMemo } from 'react';
import type { Job } from '../core/job.ts';
import { jobTakeoff } from '../core/takeoff.ts';
import { formatArea } from '../core/units.ts';
import { money, Row, TextInput } from './fields.tsx';
import { perWords } from './MaterialsView.tsx';

const plural = (n: number, word: string) => `${n} ${n === 1 ? word : word === 'box' ? 'boxes' : word + 's'}`;

/** What to buy for the whole job, and what it costs at the prices the user entered. */
export function BuyingView({ job, onEdit }: { job: Job; onEdit: (patch: Partial<Job>) => void }) {
  const { items, total, unpriced, failed } = useMemo(() => jobTakeoff(job), [job.surfaces, job.materials, job.layers, job.rules]);
  if (!items.length && !failed.length) return <p className="empty">Lay some tile first. This list is counted from it.</p>;
  return <div className="buying">
    <h2>To buy for the whole job</h2>
    {failed.length > 0 && <p className="problem">Not counted, because {failed.length === 1 ? 'it has' : 'they have'} a problem to fix first: {failed.join(', ')}.</p>}
    <table>
      <thead><tr><th>Material</th><th>Used</th><th>With {job.rules.wastePercent}% waste</th><th>Buy</th><th>Price</th><th>Cost</th></tr></thead>
      <tbody>{items.map(({ material: m, layers, unit, used, need, packs, cost, notes }) => {
        const amount = (n: number) => unit === 'litres' ? `${n.toFixed(2)} litres` : unit === 'area' ? formatArea(n, job.units) : plural(n, 'tile');
        return <tr key={m.id + unit}>
          <td><b>{m.name}</b>{m.maker && <small>{m.maker}</small>}<small>{layers.join('; ')}</small>
            {!m.verified && <small className="caution">Not checked against the real product</small>}{notes.map(n => <small key={n} className="caution">{n}</small>)}</td>
          <td>{amount(used)}</td><td>{amount(need)}</td><td><b>{packs === null ? '' : plural(packs, m.pack.kind)}</b></td>
          <td>{m.price && `${money(m.price.amount, job.currency)} per ${perWords(m)}`}</td><td>{cost !== null && money(cost, job.currency)}</td></tr>;
      })}</tbody>
      <tfoot><tr><th colSpan={5}>{unpriced ? `Total so far, without ${plural(unpriced, 'item')} that ${unpriced === 1 ? 'has' : 'have'} no cost` : 'Total'}</th><td><b>{money(total, job.currency)}</b></td></tr></tfoot>
    </table>
    <Row label="Currency sign"><TextInput label="Currency" value={job.currency} onChange={c => { if (/^\S{1,4}$/.test(c)) onEdit({ currency: c }); }} /></Row>
    <p className="hint">Not counted yet: trim, mortar, sealant, waterproofing, tax, delivery and labor.</p>
    <p className="hint">Every cut tile is counted whole. Waste is added once per material, so this can be a tile or two under the surfaces added together. Grout is for full-depth joints.</p>
    {items.some(i => i.unit === 'area') && <p className="hint">Inlay: “used” is the finished stone. The next column is the rectangles the pieces are cut from, plus waste, with nothing added for the width of the cut.</p>}
    <p className="hint">Full packs are charged in full when you have entered what a pack holds. Prices by area include the joints. Prices are the ones you entered.</p>
  </div>;
}
