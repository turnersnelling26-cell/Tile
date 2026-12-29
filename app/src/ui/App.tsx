import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { Units } from '../core/units.ts';
import { ApproveView } from './ApproveView.tsx';
import { Editor } from './Editor.tsx';
import type { Opened } from './files.ts';
import { FilesView } from './WebParts.tsx';
import { GalleryView } from './GalleryView.tsx';
import { atHome, hear, openKept } from './home.ts';
import { RatingView } from './RatingView.tsx';
import { PlanView } from './PlanView.tsx';
import { ScanView } from './ScanView.tsx';
import { Start } from './Start.tsx';

const Watch = lazy(() => import('./Watch.tsx')), Shot = lazy(() => import('./Shot.tsx')), SHOT = location.hash === '#shot';

export function App() {
  const [home, setHome] = useState<boolean | null>(null), [open, setOpen] = useState<Opened | null>(null), [rating, setRating] = useState<Units | null>(null), [scanning, setScanning] = useState<Units | null>(null), [taking, setTaking] = useState<{ units: Units; name: string } | null>(null);
  const [offered, setOffered] = useState<{ id: string; name: string; approve: boolean } | null>(null), [asking, setAsking] = useState<Opened | null>(null), [problem, setProblem] = useState(''), busy = useRef(false);
  /** Watching the AI work: `#watch`, or `#watch=` and a job to see it made again. */
  const [watching, setWatching] = useState<{ replay: string | null } | null>(() => { const m = /^#watch(?:=([a-z0-9-]+))?$/.exec(location.hash); return m && { replay: m[1] ?? null }; }), watched = useRef(false); watched.current = watching !== null;
  /** The gallery stays where it was while a design of it is open, so that closing the design leads back. */
  const [hanging, setHanging] = useState(location.hash === '#gallery'), [toGallery, setToGallery] = useState(false), [filed, setFiled] = useState(() => /^#files=([a-z0-9-]+)$/.exec(location.hash)?.[1] ?? null);
  const gallery = () => { show(null); setRating(null); setToGallery(false); setHanging(true); window.history.replaceState(null, '', '#gallery'); };
  busy.current = open !== null || rating !== null || scanning !== null || taking !== null || asking !== null;
  const show = (o: Opened | null, /** Its designs, for the customer to look at. */ designs = false) => { setOffered(null); setProblem(''); setScanning(null); setTaking(null); setAsking(null); setOpen(o && designs ? { ...o, designs } : o); window.history.replaceState(null, '', o?.kept ? `#job=${o.kept.id}` : location.pathname); };
  /** The page to approve a job on. */
  const ask = (o: Opened) => { show(null); setRating(null); setAsking(o); window.history.replaceState(null, '', `#approve=${o.kept!.id}`); };
  useEffect(() => {
    if (SHOT) return;
    void (async () => {
      const is = await atHome(), [, page, id] = /^#(job|approve)=([a-z0-9-]+)$/.exec(location.hash) ?? [];
      if (is && id) await openKept(id).then(page === 'job' ? o => show(o) : ask, e => setProblem((e as Error).message));
      setHome(is);
    })();
  }, []);
  // Whoever drives the app through MCP can ask to show a job. It opens by itself only when no other work is on the screen.
  useEffect(() => home ? hear(t => {
    if (t.type === 'gallery') { if (watched.current) return; if (busy.current) setToGallery(true); else gallery(); return; }
    if (t.type !== 'show' || watched.current || location.hash === `#${t.approve ? 'approve' : 'job'}=${t.id}`) return;
    openKept(t.id).then(o => busy.current ? setOffered({ id: t.id, name: o.job.name, approve: !!t.approve }) : t.approve ? ask(o) : show(o)).catch(e => setProblem((e as Error).message));
  }) : undefined, [home]);

  if (SHOT) return <Suspense><Shot /></Suspense>;
  if (home === null) return null;
  if (home && watching) return <Suspense><Watch replay={watching.replay} onClose={() => { setWatching(null); show(null); }} /></Suspense>;
  if (home && filed) return <FilesView id={filed} onJob={() => { const id = filed; setFiled(null); openKept(id).then(o => show(o), e => { show(null); setProblem((e as Error).message); }); }} />;
  return <>
    {offered && <div className="offer" role="status"><span>{offered.approve ? <>The assistant asks you to approve <b>{offered.name}</b>.</> : <>The assistant is showing <b>{offered.name}</b>.</>}</span>
      <button className="main" onClick={() => openKept(offered.id).then(o => { setRating(null); if (offered.approve) ask(o); else show(o); }, e => setProblem((e as Error).message))}>{offered.approve ? 'Look at it' : 'Open it'}</button><button className="bare" onClick={() => setOffered(null)}>Not now</button></div>}
    {toGallery && <div className="offer" role="status"><span>The assistant is showing the <b>gallery</b>.</span><button className="main" onClick={gallery}>Open it</button><button className="bare" onClick={() => setToGallery(false)}>Not now</button></div>}
    {rating ? <RatingView units={rating} onClose={() => setRating(null)} />
      : asking?.kept ? <ApproveView key={asking.kept.id} opened={{ ...asking, kept: asking.kept }} onClose={() => show(null)} onOpen={() => openKept(asking.kept!.id).then(o => show(o), e => setProblem((e as Error).message))} />
      : open ? <Editor key={open.kept?.id ?? 'own'} opened={open} onClose={() => { if (hanging) gallery(); else show(null); }} onApprove={id => openKept(id).then(ask, e => setProblem((e as Error).message))} /> : scanning ? <ScanView units={scanning} onOpen={show} onClose={() => setScanning(null)} /> : taking ? <PlanView units={taking.units} title={taking.name} onOpen={show} onClose={() => setTaking(null)} /> : hanging ? <GalleryView home={home} onClose={() => { setHanging(false); show(null); }} onOpen={show} /> : <Start onGallery={gallery} onWatch={() => { window.history.replaceState(null, '', '#watch'); setWatching({ replay: null }); }} home={home} problem={problem} onOpen={show} onRate={setRating} onScan={setScanning} onPlan={(units, name) => setTaking({ units, name })} />}
  </>;
}
