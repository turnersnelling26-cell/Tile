import { PaperActions } from './PdfButtons.tsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { newId, WORK_UNITS, type Job, type Labor, type Offer, type WorkOf } from '../core/job.ts';
import { amountOfWork, learn, noUsual, PER_WORDS, priceOf, startOffer, usualUnit, workIn, WORK_WORDS, type Usual } from '../core/price.ts';
import { agreedOf } from '../core/orders.ts';
import { money, plural } from '../core/words.ts';
import { changeChoice, designs } from '../core/choices.ts';
import { offered, proposalHtml } from '../share/proposal.ts';
import { Choice, MoneyInput, NumberInput, Row, TextInput, Words } from './fields.tsx';
import { BehindPart, useBehind } from './BehindPart.tsx';
import { useCatalog } from './catalog.ts';
import { lateNow } from '../install/late.ts';
import { usual } from './usual.ts';
import { useShots } from './shots.ts';
import { todayWords } from './today.ts';
import { onScreen, Sides, type Side } from './narrow.tsx';

/** What the job costs the client, worked out beside the proposal that says so. */
export function EstimateView({ job, onEdit, onBuying, onChoices, onResult }: { job: Job; onEdit: (patch: Partial<Job>) => void; onBuying: () => void; /** To the designs side by side. */ onChoices: () => void; /** To what the job really took. */ onResult: () => void }) {
  const design = [job.surfaces, job.materials, job.layers, job.stock, job.onHand, job.parts, job.rules, job.units, job.tearout];
  const work = useMemo(() => workIn(job), design), several = !!job.choices, price = useMemo(() => priceOf(job, work), [...design, job.offer, job.currency, job.choices]);
  // The drawings of every design take a while; rates and words change often, and change none of them.
  const drawn = useMemo(() => offered(job), [...design, job.choices, job.openChoice, job.pictures, job.lighting, job.things, job.views]), shots = useShots(several ? drawn : []), list = drawn.find(d => d.open)?.list ?? drawn[0].list;
  const offers = useMemo(() => drawn.map(d => { const j = { ...d.job, offer: job.offer, currency: job.currency }; return { ...d, job: j, price: d.open ? price : priceOf(j), picture: d.picture ?? shots.of[d.id] }; }), [drawn, price, Object.keys(shots.of).join(), shots.of[drawn[0].id]]);
  const late = !!useBehind(job), { catalog } = useCatalog(), html = useMemo(() => onScreen(proposalHtml(job, todayWords(), offers, late)), [job, offers, late]);
  const now = several ? designs(job).find(d => d.open)! : null, own = job.choices?.find(c => c.id === job.openChoice)?.lines ?? [], setOwn = (lines: typeof own) => onEdit(changeChoice(job, job.openChoice!, { lines }));
  const agreed = useMemo(() => agreedOf(job), [job.approvals, job.orders]);
  const [known, setKnown] = useState<Usual>(noUsual), [said, setSaid] = useState('');
  useEffect(() => { const read = () => void usual.read().then(setKnown, e => setSaid(`Your usual rates could not be read. ${(e as Error).message}`)); read(); return usual.hear(read); }, []);
  const { offer } = job, set = (patch: Partial<Offer>) => onEdit({ offer: { ...offer, ...patch } }), cash = (n: number) => n < 0 ? `−${money(-n, job.currency)}` : money(n, job.currency);
  const setLabor = (l: Labor, patch: Partial<Labor>) => set({ labor: offer.labor.map(x => x === l ? { ...x, ...patch } : x) });
  const add = (of: WorkOf) => { const text = of === 'typed' ? 'Other work' : WORK_WORDS[of]; set({ labor: [...offer.labor, { id: newId(text, offer.labor.map(l => l.id)), text, of, count: 1, per: usualUnit(of, job.units), rate: null, optional: false }] }); };
  const keep = () => void usual.change(was => learn(was, offer)).then(now => { setKnown(now); setSaid('Kept. The next estimate starts with these rates and conditions.'); }, e => setSaid(`Not kept. ${(e as Error).message}`));
  const materials = price.lines[0], [side, setSide] = useState<Side>('own'), part = useRef<HTMLDivElement>(null);
  // What the total is made of. A discount is told, but cannot be a part of the bar.
  const unrated = offer.labor.filter(l => l.rate === null), labor = offer.labor.reduce((n, l) => l.rate === null || l.optional ? n : n + Math.round(amountOfWork(l, work) * l.rate * 100) / 100, 0), goods = offer.materials ? materials.amount : 0;
  const made = ([['Materials', goods], ['Labor', labor], ['Extras', Math.round((price.subtotal - goods - labor) * 100) / 100], ['Tax', price.tax]] as const).filter(x => Math.abs(x[1]) >= 0.005);
  const nextRate = () => { const l = unrated.find(l => !l.optional) ?? unrated[0], field = part.current?.querySelector<HTMLInputElement>(`[data-rate="${l.id}"] input[aria-label^="Rate:"]`); field?.scrollIntoView({ block: 'center' }); field?.focus(); };
  if (!list.length) return <p className="empty">Lay some tile first. The estimate counts from it.</p>;
  return <div className={`estimate see-${side}`}>
    <Sides side={side} own="Your numbers" paper="The proposal" onSide={setSide} />
    <section aria-label="Estimate">
      <div className="form" ref={part}>
        <BehindPart job={job} onEdit={onEdit} />
        {now && <p className="of-designs">These numbers are for <b>{now.letter}. {now.name}</b>. Your rates count for every design. <button className="bare link" onClick={onChoices}>Compare them</button></p>}
        {!offer.labor.length && <div className="begin"><h3>Start with what is in the drawing</h3><p>The areas, trim, niches and holes are counted for you. You enter what you charge, once: your rates can be kept for the next job.</p>
          <button className="main" onClick={() => onEdit({ offer: startOffer(job, known) })}>Start the estimate</button></div>}
        <h2>Materials</h2>
        <label className="tick"><input type="checkbox" checked={offer.materials} onChange={e => set({ materials: e.target.checked })} /> Include what is on the buying list</label>
        {offer.materials && <div className="worth"><span><small>They cost you</small><b>{cash(price.cost)}</b></span><i>+</i><label><small>You add</small><NumberInput label="Added to materials" unit="%" min={-100} max={1000} value={offer.markupPercent} onChange={markupPercent => set({ markupPercent })} /></label><i>=</i><span><small>To the client</small><b>{cash(materials.amount)}</b></span><button className="bare link" onClick={onBuying}>Buying list</button></div>}
        {offer.materials && price.missing.some(m => !m.endsWith('(no rate)')) && <details className="missing"><summary className="caution">No cost yet for {plural(price.missing.filter(m => !m.endsWith('(no rate)')).length, 'thing')}. Enter prices under Materials or on the buying list.</summary><ul>{price.missing.filter(m => !m.endsWith('(no rate)')).map((m, i) => <li key={i}>{m}</li>)}</ul></details>}
        {price.gaps.map(g => <p key={g} className="caution">{g}</p>)}

        <h2>Labor and extras</h2>
        {(offer.labor.length > 0 || offer.lines.length > 0) && <div className="work-line titles"><span>Work</span><span>How much</span><span>Unit</span><span>Your rate</span><span>Amount</span><span title="Offered beside the price, not in it">Option</span><span /></div>}
        {offer.labor.map(l => {
          const n = amountOfWork(l, work);
          return <div key={l.id} data-rate={l.id} className={`work-line${l.optional ? ' extra' : ''}${l.rate === null ? ' unrated' : ''}`} title={l.of === 'typed' ? undefined : `Counted in the drawing: ${WORK_WORDS[l.of].toLowerCase()}`}>
            <TextInput label={`Work: ${l.text}`} value={l.text} onChange={text => setLabor(l, { text })} />
            {l.of === 'typed' ? <NumberInput label={`How much: ${l.text}`} min={0} max={1e6} value={l.count} onChange={count => setLabor(l, { count })} /> : <span className="number">{n}</span>}
            {WORK_UNITS[l.of].length > 1 ? <Choice label={`Unit: ${l.text}`} value={l.per} options={WORK_UNITS[l.of].map(u => [u, PER_WORDS[u]] as const)} onChange={per => setLabor(l, { per })} /> : <span>{PER_WORDS[l.per]}{n === 1 ? '' : 's'}</span>}
            <MoneyInput label={`Rate: ${l.text}`} currency={job.currency} value={l.rate} onChange={rate => setLabor(l, { rate })} />
            <b>{l.rate === null ? 'no rate' : cash(Math.round(n * l.rate * 100) / 100)}</b>
            <label className="opt"><input type="checkbox" aria-label={`Option: ${l.text}`} checked={l.optional} onChange={e => setLabor(l, { optional: e.target.checked })} /><span>Option</span></label>
            <button className="bare" aria-label={`Remove ${l.text}`} onClick={() => set({ labor: offer.labor.filter(x => x !== l) })}>×</button></div>;
        })}
        {offer.lines.map(l => {
          const put = (patch: Partial<typeof l>) => set({ lines: offer.lines.map(x => x === l ? { ...x, ...patch } : x) });
          return <div key={l.id} className={l.optional ? 'work-line extra' : 'work-line'}><TextInput label="Price line" value={l.text} onChange={text => put({ text })} /><span /><span /><span />
            <NumberInput label={`Amount for ${l.text}`} min={-1e8} max={1e8} value={l.amount} onChange={amount => put({ amount })} />
            <label className="opt"><input type="checkbox" aria-label={`Option: ${l.text}`} checked={l.optional} onChange={e => put({ optional: e.target.checked })} /><span>Option</span></label>
            <button className="bare" aria-label={`Remove ${l.text}`} onClick={() => set({ lines: offer.lines.filter(x => x !== l) })}>×</button></div>;
        })}
        {own.map(l => <div key={l.id} className="work-line" title={`Only in the price of ${now!.letter}. ${now!.name}`}><TextInput label="Line of this design" value={l.text} onChange={text => setOwn(own.map(x => x === l ? { ...x, text } : x))} /><span className="only">only {now!.letter}</span><span /><span />
          <NumberInput label={`Amount for ${l.text}`} min={-1e8} max={1e8} value={l.amount} onChange={amount => setOwn(own.map(x => x === l ? { ...x, amount } : x))} /><span />
          <button className="bare" aria-label={`Remove ${l.text}`} onClick={() => setOwn(own.filter(x => x !== l))}>×</button></div>)}
        <div className="adding"><select aria-label="Add work" value="" onChange={e => add(e.target.value as WorkOf)}><option value="" disabled>Add work</option>{(Object.keys(WORK_WORDS) as WorkOf[]).map(k => <option key={k} value={k}>{WORK_WORDS[k]}</option>)}</select>
          <button onClick={() => set({ lines: [...offer.lines, { id: newId('line', offer.lines.map(l => l.id)), text: 'Other', amount: 0, optional: false }] })}>Add an amount</button>{now && <button title="Such as more labor for its pattern. The other designs do not have it" onClick={() => setOwn([...own, { id: newId('line', own.map(l => l.id)), text: 'Extra work', amount: 0 }])}>Add an amount only to {now.letter}</button>}</div>
        <p className="hint">Areas include the joints and leave out openings; waste is only in the materials. An option stands beside the price, for the client to add.</p>

        <h2>Tax and payment</h2>
        <div className="pair"><Row label="Tax"><NumberInput label="Tax" unit="%" min={0} max={100} value={offer.taxPercent} onChange={taxPercent => set({ taxPercent })} /></Row>
          <Row label="On"><Choice label="Tax on" value={offer.taxOn} options={[['materials', 'Materials'], ['everything', 'Everything']]} onChange={taxOn => set({ taxOn })} /></Row>
          <Row label="Due when agreed"><NumberInput label="Due when agreed" unit="%" min={0} max={100} value={offer.depositPercent} onChange={depositPercent => set({ depositPercent })} /></Row>
          <Row label="Good for, days"><NumberInput label="Good for, days" min={0} max={1000} value={offer.validDays} onChange={validDays => set({ validDays })} /></Row></div>
        <label className="tick"><input type="checkbox" checked={offer.itemized} onChange={e => set({ itemized: e.target.checked })} /> The client sees every line, not only the total</label>
        <p className="hint">What is taxed differs from place to place. Ask your accountant.</p>

        <h2>On the proposal</h2>
        <label className="long">Your business<Words label="Your business" value={offer.from} placeholder={'Name\nAddress, phone, license number'} onChange={from => set({ from })} /></label>
        <label className="long">Not included<Words label="Not included" value={offer.excludes} placeholder="Plumbing, glass, painting, repair of framing found damaged" onChange={excludes => set({ excludes })} /></label>
        <label className="long">Conditions<Words label="Conditions" value={offer.terms} placeholder="How extra work is agreed, when the rest is due" onChange={terms => set({ terms })} /></label>
        <button onClick={keep}>Keep as my usual rates and conditions</button> <span role="status">{said}</span>
      </div>
      <div className="total">
        <span className="sum">Total{now && ` of ${now.letter}`}</span><span className="sum">{cash(price.total)}</span>
        {price.total > 0 && made.length > 1 && <div className="made"><div aria-hidden="true">{made.filter(x => x[1] > 0).map(([what, n]) => <i key={what} data-part={what} style={{ flexGrow: n }} />)}</div>
          <ul aria-label="What the total is made of">{made.map(([what, n]) => <li key={what}><i data-part={what} />{what} <b>{cash(n)}</b></li>)}</ul></div>}
        {agreed && agreed.total !== null && <><span>Agreed with the client{agreed.added ? ', with change orders' : ''}</span><span>{cash(agreed.total)}</span>{Math.abs(agreed.total - price.total) >= 0.005 && <span className="caution">What is different becomes a change order, under Client.</span>}</>}
        {price.missing.length > 0 && <span className="caution">Without {price.missing.length} {price.missing.length === 1 ? 'thing' : 'things'} that {price.missing.length === 1 ? 'has' : 'have'} no price yet{unrated.length > 0 && <> <button className="bare link" onClick={nextRate}>Enter the next rate</button></>}</span>}
        <span className="actions"><PaperActions job={job} html={() => proposalHtml(job, todayWords(), offers, !!lateNow(job, catalog))} what="proposal" file="proposal" />{!several && <button onClick={onChoices}>Offer a second design</button>}<button className="bare" onClick={onResult}>How it really went</button></span>
      </div>
    </section>
    <iframe title="Proposal" srcDoc={html} sandbox="allow-same-origin" />
  </div>;
}
