import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { newId, readJob, writeJob, type Job } from '../core/job.ts';
import { startedJob } from '../core/starter.ts';
import type { Units } from '../core/units.ts';
import herringbonePicture from '../assets/samples/herringbone-shower.webp';
import emeraldPicture from '../assets/samples/emerald-shower.webp';
import greenToWhitePicture from '../assets/samples/green-to-white-shower.webp';
import deepPicture from '../assets/samples/deep-water-shower.webp';
import whiteStarPicture from '../assets/samples/white-star-tub.webp';
import greenPicture from '../assets/samples/green-kitchen.webp';
import cubePicture from '../assets/samples/cube-kitchen.webp';
import curtainPicture from '../assets/samples/curtain-powder-room.webp';
import stringPicture from '../assets/samples/golden-string-bar.webp';
import ringsPicture from '../assets/samples/tree-ring-tub.webp';
import starPicture from '../assets/samples/star-entry.webp';
import backsplashPicture from '../assets/samples/kitchen-backsplash.webp';
import entrywayPicture from '../assets/samples/entryway.webp';
import hillCountryPicture from '../assets/samples/hill-country-shower.webp';
import cornerPicture from '../assets/samples/corner-shower.webp';
import paintedPicture from '../assets/samples/painted-kitchen.webp';
import marblePicture from '../assets/samples/marble-bathroom.webp';
import barPicture from '../assets/samples/restaurant-bar.webp';
import rosesPicture from '../assets/samples/rose-wall-bath.webp';
import muralPicture from '../assets/samples/mural-wall.webp';
import mosaicPicture from '../assets/samples/mosaic-panel.webp';
import showerPicture from '../assets/samples/walk-in-shower.webp';
import { CopiesPart } from './CopiesPart.tsx';
import { dropDraft, leftDrafts, type Draft } from './drafts.ts';
import { download, openJob, reopenJob, type Beginning, type Opened } from './files.ts';
import { Icon, Mark } from './icons.tsx';
import { useCards } from './cards.ts';
import { forgetJob, recentJobs, RENEWED, type Recent } from './recents.ts';
import { STANDS, standWords, type Stand } from '../core/answers.ts';
import { hear, keepNew, listJobs, openKept, removeKept, standOfKept, type Listed } from './home.ts';
import { SpaceArt, type SpaceKind } from './SpaceArt.tsx';
import { switchTheme } from './theme.ts';
import { TastePart } from './TastePart.tsx';
import { today } from './today.ts';
import { billsCsv } from '../core/billsList.ts';
import { AllJobsPart } from './ResultsAll.tsx';
import { CalendarPart } from './Calendar.tsx';
import { RoughPart } from './Rough.tsx';
import { SessionForm } from './SessionForm.tsx';
import { money } from '../core/words.ts';

/** What to start from: its drawing, its name, what comes next, and what the editor opens with. */
const SPACES: [art: SpaceKind, name: string, words: string, begin: Beginning][] = [
  ['shower', 'Shower', 'Pan, drain, bench, niches', 'shower'], ['backsplash', 'Backsplash', 'Counter, range, outlets', 'backsplash'],
  ['room', 'Entryway or room', 'Floor, with or without walls', 'room'], ['mural', 'Mural panel', 'Panel, column or island', 'block'],
  ['fireplace', 'Fireplace', 'Surround, hearth, mantel', 'fireplace'], ['tub', 'Tub surround', 'Three walls and a niche', 'tub'],
  ['steps', 'Steps', 'Treads, risers, landing', 'steps'], ['patio', 'Patio', 'Outdoors, with its fall', 'patio'], ['draw', 'Another shape', 'Draw its outline', 'draw'],
];
/** The sample jobs are only read when one is opened, so that they do not hold up the start page. */
const FILES = import.meta.glob<string>('../../samples/*.json', { query: '?raw', import: 'default' });
/** Whole rooms of tile one can buy, each made from one idea. */
const ROOMS = [
  { file: 'emerald-shower', picture: emeraldPicture, name: 'Emerald shower', button: 'emerald shower', words: 'Hand-cut emerald zellige, pale marble, solid brass. Riad Tile New Wave, 2 x 6' },
  { file: 'white-star-tub', picture: whiteStarPicture, name: 'White star tub', button: 'white star tub', words: 'White star and cross drawn by clay grout, a clay floor, brass. Marazzi Constellaire' },
  { file: 'green-to-white-shower', picture: greenToWhitePicture, name: 'Green to white shower', button: 'green to white shower', words: 'Deep green thins through sage into warm white, higher by the bench. Daltile Remedy, 2 x 10' },
  { file: 'green-kitchen', picture: greenPicture, name: 'Green kitchen', button: 'green kitchen', words: 'One green glaze in small pickets, white oak and brass. Daltile Miramo, 2 x 5' },
  { file: 'deep-water-shower', picture: deepPicture, name: 'Deep water shower', button: 'deep water shower', words: 'Navy rises to cream in one inch mosaic, tone by tone. Daltile Keystones' },
  { file: 'herringbone-shower', picture: herringbonePicture, name: 'Petrol shower', button: 'petrol herringbone shower', words: 'One glaze, one pattern, brass. Marazzi Zellige Neo, 3 x 12' },
];
const SAMPLES = [
  { file: 'hill-country-shower', picture: hillCountryPicture, name: 'Hill Country shower', button: 'Hill Country shower', words: 'Real tile, bronze fixtures and glass, all with item numbers' },
  { file: 'marble-bathroom', picture: marblePicture, name: 'Marble bathroom', button: 'marble bathroom', words: 'Calacatta look walls, a black and white floor, black fixtures, all with item numbers' },
  { file: 'painted-kitchen', picture: paintedPicture, name: 'Painted kitchen', button: 'painted kitchen', words: 'A lemon tree painted on tile for your own kiln, with firings, days and cost' },
  { file: 'corner-shower', picture: cornerPicture, name: 'Corner shower', button: 'corner shower', words: 'Stone fronds that open from the corner over the drain, with curb and niche to match' },
  { file: 'restaurant-bar', picture: barPicture, name: 'Restaurant bar', button: 'restaurant bar', words: 'Green glaze in herringbone, a bar front of whole tile' },
  { file: 'rose-wall-bath', picture: rosesPicture, name: 'Rose wall bath', button: 'rose wall bath', words: 'Opus sectile roses in veined marble, floor to ceiling behind the tub' },
  { file: 'mural-wall', picture: muralPicture, name: 'Mural wall', button: 'mural wall', words: 'Magnolia and moon in waterjet stone, framed by a border' },
  { file: 'walk-in-shower', picture: showerPicture, name: 'Walk-in shower', button: 'walk-in shower', words: 'Sloped pan, linear drain, bench, niche' },
  { file: 'entryway', picture: entrywayPicture, name: 'Entryway floor', button: 'entryway floor', words: 'Octagons, vine border, medallion' },
  { file: 'kitchen-backsplash', picture: backsplashPicture, name: 'Kitchen backsplash', button: 'kitchen backsplash', words: 'Brick bond, herringbone panel, outlets' },
  { file: 'mosaic-panel', picture: mosaicPicture, name: 'Mosaic panel', button: 'mosaic panel', words: 'Cut stone chips in shaded colors' },
  { file: 'golden-string-bar', picture: stringPicture, name: 'Whisky bar', button: 'whisky bar', words: 'Seven strings swing in gold on black, from fine to bold. Daltile Color Wheel penny rounds' },
  { file: 'cube-kitchen', picture: cubePicture, name: 'Cube kitchen', button: 'cube kitchen', words: 'Blue cubes turn white along one sweep, toward the window. Daltile Color Wheel, 2 x 3' },
  { file: 'star-entry', picture: starPicture, name: 'Entry of stars', button: 'entry of stars', words: 'A carpet of clay stars in an ochre frame. Marazzi Constellaire star and cross' },
  { file: 'curtain-powder-room', picture: curtainPicture, name: 'Powder room', button: 'curtain powder room', words: 'A curtain of ochre lines parts round the mirror. Marazzi Cotto Revival, 1 x 6' },
  { file: 'tree-ring-tub', picture: ringsPicture, name: 'Tree ring tub', button: 'tree ring tub', words: 'The rings of an old tree, one of them a dry year. Daltile hexagons, 1 in' },
];
const day = (at: string) => new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** `home`: jobs are kept in the jobs folder by themselves, and listed here. Without it they are files the user picks. */
export function Start({ home, problem, onOpen, onRate, onScan, onPlan, onWatch }: { /** Follow the AI as it designs. */ onWatch: () => void; home: boolean; problem: string; /** `designs`: opens on the page its designs are shown to the customer on. */ onOpen: (o: Opened, designs?: boolean) => void; onRate: (units: Units) => void; onScan: (units: Units) => void; onPlan: (units: Units, name: string) => void }) {
  const [name, setName] = useState(''), [units, setUnits] = useState<Units>('in'), [error, setError] = useState(problem), [asking, setAsking] = useState(false);
  const [drafts, setDrafts] = useState<Draft[]>([]), look = () => leftDrafts().then(setDrafts, () => setDrafts([]));
  const [recent, setRecent] = useState<Recent[]>([]), looks = useRef(0), lookBack = () => { const n = ++looks.current, show = (r: Recent[]) => { if (n === looks.current) setRecent(r); }; recentJobs().then(show, () => show([])); }; // only the newest look counts
  const [jobs, setJobs] = useState<Listed[]>([]), lookHome = () => { if (home) listJobs().then(setJobs, e => setError((e as Error).message)); };
  useEffect(() => { look(); lookBack(); lookHome(); return home ? hear(lookHome) : undefined; }, []);
  useEffect(() => { addEventListener(RENEWED, lookBack); return () => removeEventListener(RENEWED, lookBack); }, []);
  useEffect(() => { if (problem) setError(problem); }, [problem]);
  const own = home ? { kept: null } : {};
  const begin = (title: string, how?: Beginning) => onOpen({ job: startedJob(newId(title, []), title, units), file: null, saved: false, begin: how, ...own });
  /** A name that nobody typed is numbered from the second on. */
  const free = (title: string) => { const had = new Set([...jobs, ...recent, ...drafts].map(x => x.name.toLowerCase())); let n = 1, name = title; while (had.has(name.toLowerCase())) name = `${title} ${++n}`; return name; };
  const resume = async (d: Draft) => {
    try {
      const job = readJob(d.text), there = home && d.kept ? await openKept(d.kept.id).catch(() => null) : null;
      onOpen({ job, file: home ? null : d.file, saved: false, draft: d.key, ...own, ...there ? { kept: there.kept, was: there.job } : {} });
    } catch (e) { setError(`That work could not be opened, and was left as it is. ${(e as Error).message}`); }
  };
  const keep = async (id: Promise<string>, designs = false) => { try { onOpen(await openKept(await id), designs); } catch (e) { setError((e as Error).message); lookHome(); } };
  const open = async () => {
    try {
      const o = await openJob();
      // The folder gets a copy; the file stays as it is.
      if (o && home) await keep(keepNew(writeJob(o.job)).then(k => k.id)); else if (o) onOpen(o);
    } catch (e) { setError(`That file could not be opened. ${(e as Error).message}`); }
  };
  const again = async (r: Recent) => {
    try { const o = await reopenJob(r.handle); if (o && home) { await keep(keepNew(writeJob(o.job)).then(k => k.id)); void forgetJob(r.key); } else if (o) onOpen(o); } catch (e) { setError((e as Error).name === 'NotFoundError' ? `${r.file} is not where it was. If you moved it, use “Open a job file”.` : `${r.file} could not be opened. ${(e as Error).message}`); }
  };
  const sample = async (file: string) => { try { onOpen({ job: readJob(await FILES[`../../samples/${file}.json`]()), file: null, saved: false, ...own }); } catch (e) { setError(`That sample could not be opened. ${(e as Error).message}`); } };
  const card = (s: typeof ROOMS[number]) => <button key={s.name} className="card" aria-label={`Open the ${s.button} sample`} onClick={() => void sample(s.file)}><img src={s.picture} alt="" /><span><b>{s.name}</b><small>{s.words}</small></span></button>;
  /** Six designs are laid: kept like any new job, then shown. */
  const laid = (job: Job) => { if (home) void keep(keepNew(writeJob(job)).then(k => k.id), true).finally(() => setAsking(false)); else onOpen({ job, file: null, saved: false }, true); };
  return <main className="start">
    {asking && <SessionForm units={units} name={title => name.trim() || free(title)} onDone={laid} onBegin={(title, how) => begin(name.trim() || free(title), how)} onClose={() => setAsking(false)} />}
    <div className="hero"><TiledWall />
    <header><Mark /><b>Tile</b><span>Tile and stonework studio</span>
      <button onClick={() => onRate(units)}>Rate the designs</button><button onClick={open}><Icon name="file" />Open a job file</button>
      <button className="bare theme" aria-label="Light or dark" title="Light or dark" onClick={switchTheme}><Icon name="light" /><Icon name="dark" /></button></header>
    {error && <p className="problem" role="alert">{error}</p>}
    {drafts.length > 0 && <section aria-label="Work that was not saved" className="unsaved"><h2>Not saved the last time</h2>
      <ul>{drafts.map(d => <li key={d.key} className="draft"><span>{d.name}<small>changed {new Date(d.at).toLocaleString()}</small></span>
        <button className="main" onClick={() => resume(d)}>Continue</button><button onClick={() => download(d.text, 'unsaved-job.json')}>Save a copy</button>
        <button onClick={() => { if (confirm(`Remove the unsaved work on ${d.name}?`)) dropDraft(d.key).then(look, look); }}>Remove</button></li>)}</ul></section>}
    <section aria-label="Start a job">
      <div className="heading"><div><h1>What are you tiling?</h1><p>From the first measurement to the last cut: drawn, priced, ordered and set.</p></div>
        <div className="ways"><button className="six" onClick={() => setAsking(true)}><Icon name="ideas" />Six designs for a customer</button>
        <form onSubmit={e => { e.preventDefault(); if (name.trim()) begin(name.trim()); }}>
          <input aria-label="Job name" placeholder="Job name (optional)" value={name} onChange={e => setName(e.target.value)} />
          <select aria-label="Units" value={units} onChange={e => setUnits(e.target.value as Units)}><option value="in">inches</option><option value="mm">millimetres</option></select>
          {name.trim() && <button className="main">Create job</button>}
        </form></div></div>
      <div className="spaces">{SPACES.map(([art, title, words, how]) => <button key={art} className="card" onClick={() => begin(name.trim() || free(title), how)}><SpaceArt kind={art} /><b>{title}</b><small>{words}</small></button>)}</div>
    </section></div>
      {home && <section aria-label="Start from what is there" className="ways-in"><button className="card scan-in" onClick={() => onScan(units)}><Icon name="scan" /><span><b>Scan a room</b><small>Renovating? Start from a phone video of the shower, tub or room that is there</small></span></button>
        <button className="card scan-in" onClick={() => onPlan(units, name.trim())}><Icon name="plan" /><span><b>Start from a floor plan</b><small>Take the rooms off a PDF or picture from the architect or builder</small></span></button>
        <button className="card scan-in" onClick={onWatch}><Icon name="ideas" /><span><b>Watch the AI work</b><small>For a second screen: follow a design as it is made, step by step</small></span></button>
        <RoughPart units={units} onOpen={id => void keep(Promise.resolve(id))} /></section>}
    {jobs.length > 0 && <Jobs jobs={jobs} onOpen={id => void keep(Promise.resolve(id))} onRemove={j => { if (confirm(`Take ${j.name} off this list? Its folder moves to “removed” in the jobs folder, so it can be put back.`)) removeKept(j.id).then(lookHome, e => setError((e as Error).message)); }} />}
    {jobs.length > 0 && <AllJobsPart onOpen={id => void keep(Promise.resolve(id))} beside={<CalendarPart onOpen={id => void keep(Promise.resolve(id))} />} />}
    <Coming jobs={jobs} onOpen={id => void keep(Promise.resolve(id))} />
    <Owed jobs={jobs} onOpen={id => void keep(Promise.resolve(id))} />
    {home && <CopiesPart any={jobs.length > 0} />}
    {home && <TastePart jobs={jobs} />}
    {recent.length > 0 && <section aria-label="Recent jobs"><h2>{home ? 'Files opened before' : 'Recent'}</h2>
      <ul className="recent">{recent.map(r => <li key={r.key}>
        <button className="card" onClick={() => again(r)}><Shown picture={r.picture} /><b>{r.name}</b><small>{r.file}, {day(r.at)}</small></button>
        <button className="bare forget" aria-label={`Take ${r.name} off this list`} title="Take off this list. The file stays." onClick={() => forgetJob(r.key).then(lookBack, lookBack)}>×</button></li>)}</ul></section>}
    <section aria-label="Rooms from real tile"><div className="heading"><h2>Rooms from tile you can buy</h2><p>Open one to see its tile, every cut and what to buy.</p></div>
      <div className="samples rooms">{ROOMS.map(card)}</div></section>
    <section aria-label="Samples"><h2>More finished samples to explore</h2><div className="samples">{SAMPLES.map(card)}</div></section>
  </main>;
}

/** The wall behind the start of the page: large dark tile in a third bond, no two quite alike, with a few laid in glaze blue. Made by rule, so it is the same every time. */
const WALL = Array.from({ length: 9 }, (_, r) => Array.from({ length: 17 }, (_, c) => { const n = (r * 7919 + c * 104729 + r * c * 31) % 97; return { x: c * 120 - (r % 3) * 40, y: r * 60, shade: 11 + n % 7 * 1.3, blue: r && c > 8 && n % 11 === 3 ? 0.35 + n % 4 * 0.12 : 0, mark: r > 0 && c > 9 && n % 23 === 5 }; })).flat();
const TiledWall = () => <svg className="tiled-wall" viewBox="0 0 1920 540" preserveAspectRatio="xMaxYMin slice" aria-hidden="true">{WALL.map(t => <g key={`${t.x} ${t.y}`} transform={`translate(${t.x} ${t.y})`}><rect width="118" height="58" fill={`hsl(220 6% ${t.shade}%)`} />{t.blue > 0 && <rect width="118" height="58" fill="#2f55d4" opacity={t.blue} />}{t.mark && <path d="M59 5 107 29 59 53 11 29z" fill="#c9d4f3" opacity=".16" />}</g>)}</svg>;

/** So many are shown at first. */
const FEW = 8;
/** The jobs of the folder, newest first, and found by name or client once there are many. */
function Jobs({ jobs, onOpen, onRemove }: { jobs: Listed[]; onOpen: (id: string) => void; onRemove: (j: Listed) => void }) {
  const [find, setFind] = useState(''), [all, setAll] = useState(false), [only, setOnly] = useState<Stand['state'] | null>(null), stand = useStands(jobs), words = find.trim().toLowerCase(), now = today();
  const count = new Map((Object.keys(STANDS) as Stand['state'][]).map(k => [k, jobs.filter(j => stand(j)?.state === k).length])), pick = only && count.get(only) ? only : null;
  const found = jobs.filter(j => `${j.name} ${j.client}`.toLowerCase().includes(words) && (!pick || stand(j)?.state === pick)), shown = all || words || pick ? found : found.slice(0, FEW), picture = useCards(shown);
  return <section aria-label="Your jobs"><div className="heading"><h2>Your jobs</h2>{jobs.length > FEW && <input type="search" aria-label="Find a job" placeholder="Find by name or client" value={find} onChange={e => setFind(e.target.value)} />}</div>
    {[...count.values()].some(n => n > 0) && <div className="stands" role="group" aria-label="Where they stand"><button aria-pressed={!pick} onClick={() => setOnly(null)}>All <b>{jobs.length}</b></button>
      {[...count].filter(([, n]) => n > 0).map(([k, n]) => <button key={k} className={k} aria-pressed={pick === k} onClick={() => setOnly(pick === k ? null : k)}><i />{STANDS[k]} <b>{n}</b></button>)}</div>}
    {!found.length && <p>No job or client has “{find.trim()}” in its name.</p>}
    <ul className="recent">{shown.map(j => { const url = picture(j), s = stand(j); return <li key={j.id}>
      <button className="card" disabled={!!j.problem} title={j.problem} onClick={() => onOpen(j.id)}>{url ? <img src={url} alt="" /> : <span className="none"><Mark /></span>}<b>{j.name}</b><small>{j.problem ? 'Cannot be opened' : [j.client, day(j.at)].filter(Boolean).join(', ')}</small>{s && <small className={`stand ${s.state}`}><i />{standWords(s, now)}</small>}</button>
      <button className="bare forget" aria-label={`Take ${j.name} off this list`} title="Take off this list" onClick={() => onRemove(j)}>×</button></li>; })}</ul>
    {shown.length < found.length && <button onClick={() => setAll(true)}>Show all {found.length}</button>}</section>;
}

/** Where each job stands with its client. The server leaves those open that it has not laid out yet; they are asked for one after the other. */
function useStands(jobs: Listed[]): (j: Listed) => Stand | null {
  const [known, setKnown] = useState<ReadonlyMap<string, Stand | null>>(new Map());
  useEffect(() => {
    let on = true;
    void (async () => { for (const j of jobs) if (j.stand === undefined && !j.problem) { const s = await standOfKept(j.id).catch(() => null); if (!on) return; setKnown(m => new Map(m).set(j.id, s)); } })();
    return () => { on = false; };
  }, [jobs]);
  return j => j.stand === undefined ? known.get(j.id) ?? null : j.stand;
}

/** What suppliers still have to bring, over all jobs: what is late first, then by the day it is needed. */
function Coming({ jobs, onOpen }: { jobs: Listed[]; onOpen: (id: string) => void }) {
  const now = today(), all = jobs.flatMap(j => j.coming.map(o => ({ ...o, job: j, late: o.need !== null && o.need < now }))).sort((a, b) => (a.need ?? '9999').localeCompare(b.need ?? '9999')), late = all.filter(o => o.late).length; if (!all.length) return null;
  return <section aria-label="Still to come from suppliers" className="owed to-come"><h2>Still to come from suppliers{late > 0 && <span className="late">{late} late</span>}</h2>
    <ul>{all.map(o => <li key={`${o.job.id} ${o.number}`}><button className="bare" onClick={() => onOpen(o.job.id)}><b>{o.to}</b><small>{o.job.name}: {o.what}{o.lines > 1 ? ` and ${o.lines - 1} more` : ''}</small></button><span className={o.late ? 'late' : ''}>{o.need === null ? 'no day set' : `${o.late ? 'was needed' : 'needed'} ${o.need}`}</span><b>{o.sent ? 'On its way' : 'Not sent'}</b></li>)}</ul></section>;
}

/** What clients still have to pay, over all jobs: what is late first, then by the day it is due. */
function Owed({ jobs, onOpen }: { jobs: Listed[]; onOpen: (id: string) => void }) {
  const now = today(), all = jobs.flatMap(j => j.owed.map(o => ({ ...o, job: j, late: o.due !== null && o.due < now }))).sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999')), sums = (list: typeof all) => [...Map.groupBy(list, o => o.currency)].map(([c, own]) => money(Math.round(own.reduce((n, o) => n + o.amount, 0) * 100) / 100, c)).join(' and '), late = all.filter(o => o.late);
  const [problem, setProblem] = useState(''), billed = jobs.filter(j => j.invoices.length); if (!billed.length) return null;
  // Read one after the other: a folder of hundreds of jobs would otherwise be asked for at once.
  const save = async () => { setProblem(''); try { const read = []; for (const j of billed) read.push((await openKept(j.id)).job); download(billsCsv(read, now), `invoices-${now}.csv`, 'text/csv'); } catch (e) { setProblem(`The list could not be made. ${(e as Error).message}`); } };
  return <section aria-label={all.length ? 'Not paid yet' : 'Invoices'} className="owed"><h2>{all.length ? `Not paid yet: ${sums(all)}` : 'All invoices are paid'}{late.length > 0 && <span className="late">{sums(late)} of it late</span>}</h2>
    <ul>{all.map(o => <li key={`${o.job.id} ${o.invoice}`}><button className="bare" onClick={() => onOpen(o.job.id)}><b>{o.job.name}</b><small>{[o.job.client, `invoice ${o.invoice}`].filter(Boolean).join(', ')}</small></button><span className={o.late ? 'late' : ''}>{o.due === null ? 'no day set' : `${o.late ? 'was due' : 'due'} ${o.due}`}</span><b>{money(o.amount, o.currency)}</b></li>)}</ul>
    <p><button onClick={() => void save()}>All invoices for the bookkeeper (CSV)</button></p>{problem && <p className="problem" role="alert">{problem}</p>}</section>;
}

function Shown({ picture }: { picture: Blob | null }): ReactNode {
  const url = useMemo(() => picture && URL.createObjectURL(picture), [picture]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return url ? <img src={url} alt="" /> : <span className="none"><Mark /></span>;
}
