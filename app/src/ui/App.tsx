import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { Units } from '../core/units.ts';
import { Editor } from './Editor.tsx';
import type { Opened } from './files.ts';
import { atHome, hear, openKept } from './home.ts';
import { RatingView } from './RatingView.tsx';
import { PlanView } from './PlanView.tsx';
import { ScanView } from './ScanView.tsx';
import { Start } from './Start.tsx';

const Shot = lazy(() => import('./Shot.tsx')), SHOT = location.hash === '#shot';

export function App() {
  const [home, setHome] = useState<boolean | null>(null), [open, setOpen] = useState<Opened | null>(null), [rating, setRating] = useState<Units | null>(null), [scanning, setScanning] = useState<Units | null>(null), [taking, setTaking] = useState<{ units: Units; name: string } | null>(null);
  const [offered, setOffered] = useState<{ id: string; name: string } | null>(null), [problem, setProblem] = useState(''), busy = useRef(false);
  busy.current = open !== null || rating !== null || scanning !== null || taking !== null;
  const show = (o: Opened | null) => { setOffered(null); setProblem(''); setScanning(null); setTaking(null); setOpen(o); window.history.replaceState(null, '', o?.kept ? `#job=${o.kept.id}` : location.pathname); };
  useEffect(() => {
    if (SHOT) return;
    void (async () => {
      const is = await atHome(), id = /^#job=([a-z0-9-]+)$/.exec(location.hash)?.[1];
      if (is && id) await openKept(id).then(show, e => setProblem((e as Error).message));
      setHome(is);
    })();
  }, []);
  // Whoever drives the app through MCP can ask to show a job. It opens by itself only when no other work is on the screen.
  useEffect(() => home ? hear(t => {
    if (t.type !== 'show' || location.hash === `#job=${t.id}`) return;
    openKept(t.id).then(o => busy.current ? setOffered({ id: t.id, name: o.job.name }) : show(o)).catch(e => setProblem((e as Error).message));
  }) : undefined, [home]);

  if (SHOT) return <Suspense><Shot /></Suspense>;
  if (home === null) return null;
  return <>
    {offered && <div className="offer" role="status"><span>The assistant is showing <b>{offered.name}</b>.</span>
      <button className="main" onClick={() => openKept(offered.id).then(o => { setRating(null); show(o); }, e => setProblem((e as Error).message))}>Open it</button><button className="bare" onClick={() => setOffered(null)}>Not now</button></div>}
    {rating ? <RatingView units={rating} onClose={() => setRating(null)} />
      : open ? <Editor key={open.kept?.id ?? 'own'} opened={open} onClose={() => show(null)} /> : scanning ? <ScanView units={scanning} onOpen={show} onClose={() => setScanning(null)} /> : taking ? <PlanView units={taking.units} title={taking.name} onOpen={show} onClose={() => setTaking(null)} /> : <Start home={home} problem={problem} onOpen={show} onRate={setRating} onScan={setScanning} onPlan={(units, name) => setTaking({ units, name })} />}
  </>;
}
