// A bare page that turns a job into pictures for a program: the MCP server opens it in a browser of its own (server/eyes.ts), hands it a job and
// photographs what appears. It uses the same drawing, 3D view and realistic pictures as the app, so what an LLM sees is what the user sees.
import { useEffect, useRef, useState } from 'react';
import { narrowPieces } from '../core/checks.ts';
import { tryLayout } from '../core/findings.ts';
import { newId, readJob, type Job, type Picture, type Surface } from '../core/job.ts';
import { straightOn, wholeRoom, type Look } from '../view/camera.ts';
import { keptPicture } from '../view/keep.ts';
import { LiveView } from '../view/live.ts';
import { QUALITY } from '../view/quality.ts';
import { renderStill } from '../view/still.ts';
import { SurfaceView } from './SurfaceView.tsx';

export type Ask = { what: 'drawing' | '3d' | 'picture'; /** A surface: its drawing, or square on to it. */ surface?: string; /** A saved view. */ view?: string; look?: Look; width: number; height: number; /** Hand back what the client's presentation keeps. */ keep?: boolean };
/** `jpeg` is a data URL; a drawing or 3D view is instead photographed off the page. */
export type Answer = { look?: Look; jpeg?: string; picture?: Picture; failed: string[] };
declare global { interface Window { shot?: (job: string, ask: Ask) => Promise<Answer> } }

const settled = async (canvas: HTMLCanvasElement) => {
  // Drawn at least once, and then not again for a while: textures come after the first frame.
  for (let last = '', still = 0, i = 0; i < 600 && still < 5; i++) { await new Promise(d => setTimeout(d, 60)); const now = canvas.dataset.drawn ?? ''; still = now && now === last ? still + 1 : 0; last = now; }
  if (!canvas.dataset.drawn) throw new Error('The 3D view did not start in this browser.');
};

export default function Shot() {
  const [drawn, setDrawn] = useState<{ job: Job; surface: Surface; key: number } | null>(null), [size, setSize] = useState<[number, number]>([800, 600]), box = useRef<HTMLDivElement>(null), live = useRef<LiveView | null>(null);
  useEffect(() => {
    document.documentElement.dataset.theme = 'light';
    window.shot = async (text, ask) => {
      const job = readJob(text), surface = job.surfaces.find(s => s.id === ask.surface), aspect = ask.width / ask.height, view = job.views.find(v => v.id === ask.view);
      live.current?.close(); live.current = null; box.current!.replaceChildren();
      setSize([ask.width, ask.height]);
      if (ask.what === 'drawing') { setDrawn({ job, surface: surface!, key: Date.now() }); await new Promise(d => setTimeout(d, 250)); return { failed: [] }; }
      setDrawn(null);
      const look: Look = ask.look ?? view ?? (surface ? straightOn(surface, aspect) : wholeRoom(job, aspect)), canvas = document.createElement('canvas');
      if (ask.what === '3d') {
        canvas.className = 'live'; Object.assign(canvas.style, { width: `${ask.width}px`, height: `${ask.height}px`, display: 'block' });
        box.current!.append(canvas);
        let wrong: Error | null = null;
        live.current = new LiveView(canvas, e => { wrong = e; });
        const failed = live.current.show(job, true);
        live.current.look(look);
        await settled(canvas);
        if (wrong) throw wrong;
        return { look, failed };
      }
      box.current!.append(canvas);
      const png = (await renderStill(job, look, { width: ask.width, height: ask.height, ...QUALITY.clean }, true, canvas, () => {}, new AbortController().signal))!;
      const name = view?.name ?? surface?.name ?? `Picture ${job.pictures.length + 1}`, picture = await keptPicture(job, png, { id: newId(name, job.pictures.map(p => p.id)), name, look, surroundings: true });
      box.current!.replaceChildren();
      return { look, jpeg: picture.jpeg, ...ask.keep ? { picture } : {}, failed: [] };
    };
    return () => { delete window.shot; };
  }, []);
  const layout = drawn && tryLayout(drawn.job, drawn.surface).layout, none = () => {};
  return <div id="shot" style={{ width: size[0], height: size[1], overflow: 'hidden' }}>
    <div ref={box} style={drawn ? { display: 'none' } : undefined} />
    {drawn && <div className="shot-drawing" style={{ width: size[0], height: size[1], display: 'grid' }}><SurfaceView key={drawn.key} surface={drawn.surface} layout={layout} narrow={layout ? narrowPieces(drawn.job, layout) : []} job={drawn.job} tracing={false} painting={null} moving={false} onMoving={() => {}} onStart={() => {}} onRunOn={() => {}} onMeet={() => {}}
      onTile={none} onOutline={none} onOpening={none} onInlay={none} onDrawn={none} /></div>}
  </div>;
}
