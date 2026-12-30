// A room for watching the AI design, made for a customer who looks on at a second screen: the 3D room large, what is being done now as a caption, and all steps so far.
// It opens what the AI works on by itself, goes to where something changes, lets the tile land there, and steps back. The same view plays a finished design again from its steps.
import { useEffect, useRef, useState } from 'react';
import { bounds } from '../core/geometry.ts';
import { approvalNow } from '../core/issue.ts';
import { readJob, type Job } from '../core/job.ts';
import { photo, straightOn, wholeRoom, type Look } from '../view/camera.ts';
import { LiveView } from '../view/live.ts';
import { lastStep, listJobs, openKept, pictureUrl, stepsOf, versionText, versionsOf, watch, type Step } from './home.ts';
import { Icon, Mark } from './icons.tsx';
import { ASIDE, useBefore, type Before } from './WatchBefore.tsx';
import WatchEnd, { FilmLength, PlayIt } from './WatchEnd.tsx';
import WatchMade from './WatchMade.tsx';
import { decisions, endOf, FINISHING, heardWhy, holdOf, type End } from './WatchStory.ts';
import './watch.css';

/** Milliseconds at normal speed: the way to a wall and back, the landing of its tile, and a moment to look at it. */
const GO = 1500, LAND = 2700, REST = 1300;
/** So long after its last sign the AI is taken to be at work, and a job counts as the present one. */
const BUSY = 90_000, QUIET = 40_000, RECENT = 15 * 60_000;
const SPEEDS = [1, 2, 4] as const;
const wait = (ms: number) => new Promise<void>(done => setTimeout(done, ms));
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Between the whole room and square on to what is touched, so that one sees where in the room one is. */
function towards(job: Job, ids: string[], aspect: number): Look {
  const whole = wholeRoom(job, aspect), on = job.surfaces.filter(s => ids.includes(s.id)), size = (s: Job['surfaces'][number]) => { const b = bounds([s.outline]); return (b.x1 - b.x0) * (b.y1 - b.y0); };
  const mix = (a: Look['from'], b: Look['from'], k: number) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k });
  if (!on.length) return whole;
  const main = on.reduce((a, b) => size(b) > size(a) ? b : a), big = on.filter(s => size(s) > size(main) / 3);
  // Round several walls, or for a wall and a floor at once, there is no better place than the entrance: one step nearer.
  if (big.length > 2 || new Set(big.map(s => s.type)).size > 1) return { ...whole, from: mix(whole.from, whole.to, 0.12) };
  const s = straightOn(main, aspect), to = mix(whole.to, s.to, 0.8);
  return { from: mix(mix(whole.from, s.from, 0.4), to, 0.12), to, fovDeg: whole.fovDeg + (s.fovDeg - whole.fovDeg) * 0.4 };
}

/** Where the room is seen from at the end: where a photographer would stand. */
const lastLook = (job: Job, aspect: number): Look => photo(job, 'front', aspect) ?? wholeRoom(job, aspect);

type Mode = { live: true } | { live: false; id: string; playing: boolean; ended: boolean };

export default function Watch({ replay, onClose }: { /** The job to play again, or null to follow the AI. */ replay: string | null; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), view = useRef<LiveView | null>(null), page = useRef<HTMLElement>(null), list = useRef<HTMLOListElement>(null);
  const [mode, setMode] = useState<Mode>(replay ? { live: false, id: replay, playing: true, ended: false } : { live: true }), [name, setName] = useState(''), [steps, setSteps] = useState<Step[]>([]), [at, setAt] = useState<number | null>(null);
  const [caption, setCaption] = useState<{ words: string; why?: string; asked?: string } | null>(null), [doing, setDoing] = useState(''), [busy, setBusy] = useState(false), [quiet, setQuiet] = useState(false), [seen, setSeen] = useState(false), [problem, setProblem] = useState('');
  const [room, setRoom] = useState<Job | null>(null), [free, setFree] = useState(false), [speed, setSpeed] = useState<number>(1), [picking, setPicking] = useState(false), [elsewhere, setElsewhere] = useState(false);
  const [end, setEnd] = useState<End | null>(null), [every, setEvery] = useState<Step[]>([]), [short, setShort] = useState(true), [before, setBefore] = useState<Before | null>(null), compare = useBefore(before);
  // What the running film reads while it runs, so that a press counts at once.
  const now = useRef({ free, speed, playing: true, live: !replay }), turn = useRef(0), shown = useRef<string | null>(null), job = useRef<Job | null>(null), current = useRef<string | null>(null), next = useRef<Step | null>(null), running = useRef(false), sign = useRef(0);
  /** The AI has handed over what is on screen; what it is busy with; whether the end is shown; and whether somebody put it away. */
  const handed = useRef(false), /** The job of a yes that came while a step was still being shown: its turn is after that. */ yes = useRef<string | null>(null), tool = useRef(''), /** Steps that came while the list of their job was still on its way: it may be from before them. */ late = useRef<Step[]>([]), ended = useRef(false), away = useRef(false);
  now.current.free = free; now.current.speed = speed; now.current.live = mode.live; now.current.playing = mode.live || mode.playing;

  /** The closing view, as a cut in a film: dark for a moment, then the room large with what there is to say about it. */
  const close = async (how: End) => {
    const mine = turn.current, v = view.current; if (ended.current || !v || !job.current) return; ended.current = true; setBefore(null);
    if (!still()) { setSeen(false); await wait(300); } if (turn.current !== mine || !ended.current) { setSeen(true); return; }
    setEnd(how); setCaption(null); setSeen(true); // the canvas has its new size now, and its observer looks at the room anew
  };
  /** Work goes on, or somebody wants to see the steps. */
  const open = () => { if (!ended.current) return; ended.current = false; setEnd(null); };

  /** One step before the eyes: to the place, the change, a moment, and back. */
  const play = async (j: Job, id: string, step: Step | null, mine: number, hurry: () => boolean, /** Milliseconds to look at it. */ hold = REST) => {
    if (ended.current) { open(); await wait(60); if (turn.current !== mine) return; } // the room gets its place back first
    setBefore(null); job.current = j; setRoom(j); const v = view.current; if (!v || !j.surfaces.length) { if (shown.current !== id) { shown.current = null; setSeen(false); } return; }
    const first = shown.current !== id, pace = now.current.speed, calm = still(), follow = () => !now.current.free && turn.current === mine;
    // The room before a change that was asked for, from where it will be seen after it.
    let was = ''; if (step?.asked && !first && !now.current.free) { const at = v.current(); v.look(wholeRoom(j, v.aspect)); was = v.capture(); v.look(at); }
    const wide = canvas.current!.clientWidth;
    if (first) { setSeen(false); await wait(calm ? 0 : 250); if (turn.current !== mine) return; v.look(wholeRoom(j, v.aspect)); }
    else if (step && follow()) { const to = towards(j, step.surfaces, v.aspect); if (calm) v.look(to); else v.glide(to, GO / pace); }
    const built = v.show(j, true, step && !calm ? { order: step.arrives, ms: LAND / pace, surfaces: step.surfaces } : undefined, first);
    shown.current = id; await v.appeared(); if (turn.current !== mine) return;
    setSeen(true); await built.catch(e => setProblem(`This step could not be shown. ${(e as Error).message}`)); if (turn.current !== mine) return;
    await v.landed(); await wait((was ? REST : hold) / pace);
    if (follow() && (was || !hurry())) { const to = wholeRoom(j, v.aspect); if (calm) v.look(to); else { v.glide(to, GO / pace); await wait(GO / pace); }
      if (was && follow() && canvas.current?.clientWidth === wide) { setBefore({ n: step!.n, picture: was }); await wait(Math.max(hold / pace, calm ? 0 : ASIDE + 600)); } }
  };

  // Live: steps can come faster than they are shown. Then the newest is shown, with every surface touched since.
  const follow = async () => {
    if (running.current) return; running.current = true;
    const mine = turn.current;
    try {
      while (next.current && turn.current === mine) {
        const s = next.current, id = current.current!; next.current = null;
        const o = await openKept(id); if (turn.current !== mine) break;
        setName(o.job.name); setCaption(s); setAt(s.n);
        await play(o.job, id, s, mine, () => next.current !== null);
      }
    } catch (e) { setProblem((e as Error).message); }
    finally { if (turn.current === mine) { running.current = false; const id = yes.current; yes.current = null; if (id && id === current.current) void agreed(id); } }
  };
  /** Turns to a job as it is now. */
  const turnTo = async (id: string, quiet = false) => {
    const mine = ++turn.current; running.current = false; next.current = yes.current = null; current.current = id; late.current = []; open(); handed.current = away.current = false; setProblem('');
    try {
      const [o, list] = await Promise.all([openKept(id), stepsOf(id)]); if (turn.current !== mine) return;
      const all = [...list.filter(s => !late.current.some(l => l.n === s.n)), ...late.current], s = all.at(-1) ?? null; setName(o.job.name); setSteps(all); setAt(s?.n ?? null); if (!quiet) setCaption(s);
      running.current = true; await play(o.job, id, null, mine, () => next.current !== null);
      if (turn.current === mine) { running.current = false; void follow(); }
    } catch (e) { if (turn.current === mine) { running.current = false; setProblem((e as Error).message); } }
  };
  /** The job was saved, perhaps with the client’s yes to what is on screen: that is the end everybody waited for. Anything new after it goes on as before. */
  const agreed = async (id: string) => {
    const mine = turn.current, o = await openKept(id).catch(() => null); if (!o || turn.current !== mine || !now.current.live || now.current.free || approvalNow(o.job)?.role !== 'client') return;
    if (running.current) { yes.current = id; return; } if (!shown.current) return;
    job.current = o.job; setRoom(o.job); if (ended.current) setEnd('approved'); else await close('approved');
  };
  const goLive = () => { turn.current++; open(); away.current = false; running.current = false; now.current.live = true; setMode({ live: true }); setElsewhere(false); setFree(false); window.history.replaceState(null, '', '#watch'); void lastStep().then(l => { if (l && Date.now() - Date.parse(l.at) < RECENT) { sign.current = Math.max(sign.current, Date.parse(l.at)); void turnTo(l.id); } else rest(); }, e => setProblem((e as Error).message)); };
  const rest = () => { open(); setBefore(null); shown.current = current.current = null; setSeen(false); setSteps([]); setRoom(null); setCaption(null); setName(''); setAt(null); };

  /** Plays the steps of a job from one of them on. */
  const film = async (id: string, from = 0, few = short) => {
    const mine = ++turn.current; open(); setShort(few); running.current = false; now.current.live = false; setPicking(false); setProblem(''); setFree(false);
    setMode({ live: false, id, playing: true, ended: false }); window.history.replaceState(null, '', `#watch=${id}`);
    try {
      const [all, there] = await Promise.all([stepsOf(id), versionsOf(id)]), old = new Set(there.map(v => v.version)); if (turn.current !== mine) return;
      // Only the newest versions of a job are kept, so an old design begins where they begin.
      const kept = all.filter((s, i) => s.version ? old.has(s.version) : i === all.length - 1), has = few ? decisions(kept) : kept; setEvery(kept); if (!has.length) { setProblem('No steps are kept of this design.'); return; }
      if (current.current !== id || from === 0) rest(); current.current = id; setSteps(has);
      for (let i = from; i < has.length; i++) {
        const s = has[i], j = s.version ? await versionText(id, s.version).then(readJob, () => null) : (await openKept(id)).job; if (turn.current !== mine) return; if (!j) continue;
        setName(j.name); setAt(s.n); setCaption(s);
        // Between two decisions lie steps that are not shown. “Before” is the room just before the wish, so it has to be there.
        const near = kept[kept.indexOf(s) - 1]; if (s.asked && near?.version && near !== has[i - 1] && shown.current === id) { const b = await versionText(id, near.version).then(readJob, () => null); if (turn.current !== mine) return; if (b?.surfaces.length) { await view.current?.show(b, true); if (turn.current !== mine) return; } }
        await play(j, id, s, mine, () => i < has.length - 1 && has[i + 1].surfaces.length > 0, has.length < kept.length ? holdOf(s) : REST); if (!j.surfaces.length) await wait(REST / now.current.speed);
        while (turn.current === mine && !now.current.playing) await wait(120);
        if (turn.current !== mine) return;
      }
      setMode({ live: false, id, playing: false, ended: true }); if (job.current?.layers.length && !now.current.free) await close('film');
    } catch (e) { if (turn.current === mine) setProblem((e as Error).message); }
  };

  useEffect(() => {
    view.current = new LiveView(canvas.current!, e => setProblem(`The 3D view could not start. ${e.message}`));
    if (replay) void film(replay); else goLive();
    const said = (words: string) => { const { why, asked } = heardWhy(words); setCaption({ words: why, asked }); };
    const stop = watch(t => {
      if (t.type === 'doing' || t.type === 'step' || t.type === 'why') { sign.current = Date.now(); setBusy(true); setQuiet(false); }
      if (t.type === 'doing') { setDoing(t.words); tool.current = t.words; if (t.words === FINISHING && t.id === current.current) handed.current = true; return; }
      if (t.type === 'job' && t.id === current.current) { void agreed(t.id); return; }
      if (t.type !== 'step' && t.type !== 'why' && t.type !== 'show') { if (t.type === 'removed' && t.id === current.current && now.current.live) { turn.current++; rest(); } return; }
      if (!now.current.live) { setElsewhere(true); return; }
      // The AI may try something in a job of its own: what is on screen stays until there is a room to see in the other.
      if (t.type !== 'show' && current.current && t.id !== current.current && !(t.type === 'step' && t.step.surfaces.length)) return;
      if (t.type === 'show') { if (!t.approve && t.id !== current.current) void turnTo(t.id).then(() => { handed.current = true; }); else if (t.id === current.current) handed.current = true; sign.current = Date.now(); return; }
      if (t.id !== current.current) { void turnTo(t.id).then(() => { if (t.type === 'why') said(t.words); }); return; }
      // Steps are shown one after the other, so what is handed over meanwhile must not be forgotten when one of them is played.
      handed.current = away.current = false;
      if (t.type === 'why') { open(); said(t.words); }
      if (t.type === 'step') {
        late.current = [...late.current.filter(s => s.n !== t.step.n), t.step];
        setSteps(all => [...all.filter(s => s.n !== t.step.n), t.step]);
        next.current = { ...t.step, asked: t.step.asked ?? next.current?.asked, surfaces: [...new Set([...next.current?.surfaces ?? [], ...t.step.surfaces])] }; void follow();
      }
    });
    const clock = setInterval(() => { setQuiet(Date.now() - sign.current > QUIET); if (Date.now() - sign.current > BUSY) { setBusy(false); setDoing(''); tool.current = ''; }
      if (now.current.live && !running.current && !now.current.free && !away.current && shown.current) { const how = endOf({ handed: handed.current, busy: tool.current !== '', since: Date.now() - sign.current, laid: !!job.current?.layers.length }); if (how) void close(how); } }, 2000);
    // A room that was fitted to a wide window is cut off in a narrow one.
    const size = new ResizeObserver(() => { const v = view.current; setBefore(null); if (v && job.current && shown.current && !now.current.free && !running.current) v.look((ended.current ? lastLook : wholeRoom)(job.current, v.aspect)); }); size.observe(canvas.current!);
    return () => { turn.current++; stop(); clearInterval(clock); size.disconnect(); view.current?.close(); view.current = null; };
  }, []);
  useEffect(() => { list.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', behavior: still() ? 'auto' : 'smooth' }); }, [at, steps.length]);

  const back = () => { setFree(false); now.current.free = false; const v = view.current; if (v && job.current) { const to = (ended.current ? lastLook : wholeRoom)(job.current, v.aspect); if (still()) v.look(to); else v.glide(to, GO); } };
  /** From the end back to the steps. */
  const toSteps = () => { away.current = true; open(); const s = steps.at(-1); if (s) { setCaption(s); setAt(s.n); } };
  const empty = !name, atWork = mode.live && busy;
  return <main className="watch" ref={page} data-seen={seen || undefined} data-end={end ?? undefined}>
    <header><Mark /><b>{name || 'Ceramic Studio'}</b>
      <span className={`state${atWork ? ' on' : ''}`} role="status">{end === 'approved' ? 'Approved' : end === 'done' && !doing ? 'Ready to look at' : mode.live ? atWork ? <><i />{doing || (quiet ? 'Thinking, or done for now' : 'Thinking about the next step')}</> : empty ? '' : 'Resting' : 'Replay'}</span>
      {elsewhere && !mode.live && <button className="main" onClick={goLive}>The AI is at work: watch it live</button>}
      <button onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); else void page.current?.requestFullscreen?.().catch(() => {}); }}><Icon name="fit" /><span>Full screen</span></button>
      <button onClick={onClose}>Close</button></header>
    <div className="scene">
      <canvas ref={canvas} aria-label="The room in 3D" onPointerDown={() => { if (shown.current) { setFree(true); now.current.free = true; } }} onWheel={() => { if (shown.current) { view.current?.look(view.current.current()); setFree(true); now.current.free = true; } }} />
      {!empty && !seen && !ended.current && <p className="coming">{job.current?.surfaces.length ? 'The room is being built' : 'An empty sheet. The room comes first.'}</p>}
      {!free && compare.over}
      {empty && <Waiting picking={picking} onPick={setPicking} onPlay={id => void film(id)} />}
      {!empty && <div className="hands">{!free && compare.button}
        {free ? <button className="main" onClick={back}>{end ? 'Back to the picture' : mode.live ? 'Follow again' : 'Back to the film'}</button> : <button onClick={() => { view.current?.look(view.current.current()); setFree(true); }}><Icon name="round" />Look round freely</button>}
      </div>}
    </div>
    {!empty && !end && <div className="caption" aria-live="polite">{caption && <div key={caption.words}>{caption.asked && <em>You asked for: {caption.asked}</em>}<p>{caption.words}</p>{caption.why && <small>{caption.why}</small>}</div>}{problem && <p className="problem" role="alert">{problem}</p>}</div>}
    {(empty || end) && problem && <p className="problem" role="alert">{problem}</p>}
    {end && room && <WatchEnd job={room} steps={mode.live ? steps : every} how={end}>
      {mode.live ? <>{steps.length > 1 && <PlayIt onPlay={() => void film(current.current!)} />}<button onClick={toSteps}>Back to the steps</button></>
        : <><button className="main" onClick={() => void film(mode.id)}>Play again</button>{every.length > steps.length && <button onClick={() => void film(mode.id, 0, false)}>Play all {every.length} steps</button>}<button onClick={goLive}>Live</button></>}</WatchEnd>}
    {!empty && !end && <aside aria-label="Steps"><h2>{mode.live ? 'So far' : 'How it was made'}<span>{steps.length}</span></h2>
      <ol ref={list}>{steps.map((s, i) => <li key={s.n} aria-current={s.n === at || undefined}>{mode.live ? <Line s={s} /> : <button className="bare" title="Go on from here" onClick={() => void film(mode.id, i)}><Line s={s} /></button>}</li>)}</ol>
      {!mode.live && decisions(every).length < every.length && <FilmLength short={short} all={every.length} onShort={on => void film(mode.id, 0, on)} />}
      <WatchMade job={room} />
      <div className="film">{mode.live ? !busy && steps.length > 1 && <button onClick={() => void film(current.current!)}><Icon name="history" />Play it from the start</button> : <>
        {mode.ended ? <button className="main" onClick={() => void film(mode.id)}>Play again</button> : <button className="main" onClick={() => setMode({ ...mode, playing: !mode.playing })}>{mode.playing ? 'Pause' : 'Go on'}</button>}
        <span role="group" aria-label="Speed">{SPEEDS.map(s => <button key={s} aria-pressed={speed === s} onClick={() => setSpeed(s)}>{s}×</button>)}</span>
        <button onClick={goLive}>Live</button></>}</div></aside>}
  </main>;
}
const Line = ({ s }: { s: Step }) => <span><time dateTime={s.at}>{new Date(s.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</time>{s.asked && <em>You asked for: {s.asked}</em>}<b>{s.words}</b>{s.why && <small>{s.why}</small>}</span>;

/** Upright tile in five glazes that lay themselves, dark at the foot and light at the top. Made by rule, so it is the same every time. */
const GLAZE = ['#12313c', '#1d4a55', '#34707a', '#6d9fa2', '#b9cfca'];
const WALL = Array.from({ length: 9 }, (_, r) => Array.from({ length: 34 }, (_, c) => { const n = (r * 7919 + c * 104729 + r * c * 31) % 97, tone = Math.max(0, Math.min(4, Math.round((r + n / 97 * 2.4 - 1.2) * 0.55))); return { x: c * 40, y: 900 - (r + 1) * 120 + (c % 2) * 60, tone, late: r * 0.5 + n / 97 * 0.9 }; })).flat();
type Made = { id: string; name: string; steps: number; picture: string | null | undefined; day: string };
/** A customer may be looking on, so the names of other people’s jobs are only shown when they are asked for. */
function Waiting({ picking, onPick, onPlay }: { picking: boolean; onPick: (on: boolean) => void; onPlay: (id: string) => void }) {
  const [made, setMade] = useState<Made[] | null>(null), [named, setNamed] = useState(false);
  useEffect(() => {
    if (!picking) return; let on = true;
    // One after the other: a folder of hundreds of jobs would otherwise be asked for at once.
    void (async () => { const out: Made[] = []; for (const j of (await listJobs().catch(() => [])).slice(0, 40)) { const n = await stepsOf(j.id).catch(() => []); if (!on) return; if (n.length > 1) out.push({ id: j.id, name: j.name, steps: n.length, picture: pictureUrl(j), day: new Date(n.at(-1)!.at).toLocaleDateString(undefined, { month: 'long', day: 'numeric' }) }); } setMade(out); })();
    return () => { on = false; };
  }, [picking]);
  return <section className="waiting" aria-label="Waiting">
    <svg viewBox="0 0 1360 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">{WALL.map(t => <rect key={`${t.x} ${t.y}`} x={t.x + 1} y={t.y + 1} width="38" height="118" rx="1.500" fill={GLAZE[t.tone]} style={{ animationDelay: `${t.late.toFixed(2)}s` }} />)}</svg>
    <div><h1>The wall is ready.</h1><p>As soon as the AI begins to design, the room opens here by itself and you can follow every step.</p>
      {!picking ? <button onClick={() => onPick(true)}><Icon name="history" />See how a design was made</button> : made === null ? <p>Looking for designs</p> : made.length ? <><ul>{made.map(j => <li key={j.id}><button onClick={() => onPlay(j.id)}>{j.picture ? <img src={j.picture} alt="" /> : <i />}<b>{named ? j.name : `Design of ${j.day}`}</b><small>{j.steps} steps</small></button></li>)}</ul>{!named && <button className="bare" onClick={() => setNamed(true)}>Show the names of the jobs</button>}</> : <p>No design with steps is kept yet. They are kept from the first design the AI makes.</p>}</div>
  </section>;
}
