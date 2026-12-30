// A bare page that turns a job into pictures for a program: the MCP server opens it in a browser of its own (server/eyes.ts), hands it a job and
// photographs what appears. It uses the same drawing, 3D view and realistic pictures as the app, so what an LLM sees is what the user sees.
import { prepSums } from '../core/prep.ts';
import { prepSvg } from '../install/prepSheet.ts';
import { heatOf, heatSvg } from '../install/heatSheet.ts';
import { useEffect, useRef, useState } from 'react';
import { narrowPieces } from '../core/checks.ts';
import { tryLayout } from '../core/findings.ts';
import { newId, readJob, type Job, type Picture, type Surface } from '../core/job.ts';
import { boardsOf, boardSvg } from '../install/boardSheet.ts';
import { nicheSvg, openedNiches, wetOf, wetSvg } from '../install/wetSheet.ts';
import { straightOn, wholeRoom, type Look } from '../view/camera.ts';
import { keptPicture } from '../view/keep.ts';
import type { Exposed } from '../view/develop.ts';
import { LiveView } from '../view/live.ts';
import { settled } from '../view/quick.ts';
import { QUALITY } from '../view/quality.ts';
import { renderStill } from '../view/still.ts';
import { facesDone } from './Face.tsx';
import { artFile } from './PrintedTile.tsx';
import { SurfaceView } from './SurfaceView.tsx';

export type Ask = { what: 'drawing' | 'boards' | 'waterproofing' | 'warming' | 'floor' | '3d' | 'picture'; /** A surface: its drawing, its backer board or waterproofing, or square on to it. */ surface?: string; /** A saved view. */ view?: string; look?: Look; width: number; height: number; /** Made as finely as a picture to show. */ fine?: boolean; /** With a view of a scan: the frame of the video on the left. */ before?: boolean; /** Hand back what the client's presentation keeps. */ keep?: boolean; /** Develop a picture like another one. */ as?: Exposed };
/** `jpeg` is a data URL; a drawing or 3D view is instead photographed off the page. */
export type Answer = { look?: Look; jpeg?: string; picture?: Picture; /** How a picture was developed. */ exposed?: Exposed; failed: string[] };
/** `data` is base64. */
export type ModelMade = { data: string; meshes: number; cameras: number; failed: string[] };
declare global { interface Window { shot?: (job: string, ask: Ask) => Promise<Answer>; model?: (job: string) => Promise<ModelMade> } }

export default function Shot() {
  const [drawn, setDrawn] = useState<{ job: Job; surface: Surface; key: number; boards?: string } | null>(null), [size, setSize] = useState<[number, number]>([800, 600]), box = useRef<HTMLDivElement>(null), live = useRef<LiveView | null>(null);
  useEffect(() => {
    document.documentElement.dataset.theme = 'light';
    window.shot = async (text, ask) => {
      const job = readJob(text), surface = job.surfaces.find(s => s.id === ask.surface), aspect = ask.width / ask.height, view = job.views.find(v => v.id === ask.view);
      live.current?.close(); live.current = null; box.current!.replaceChildren();
      setSize([ask.width, ask.height]);
      if (ask.what === 'drawing') { setDrawn({ job, surface: surface!, key: Date.now() }); await new Promise(d => setTimeout(d, 250)); await facesDone(); await Promise.all((job.artworks ?? []).map(async a => { const i = new Image(); i.src = artFile(a); await i.decode().catch(() => {}); })); await new Promise(d => setTimeout(d, 60)); return { failed: [] }; }
      if (ask.what === 'boards') { const face = boardsOf(job).flatMap(p => p.surfaces).find(x => x.surface === surface); if (!face) throw new Error('This surface has no backer board.'); setDrawn({ job, surface: surface!, key: Date.now(), boards: boardSvg(job, face) }); await new Promise(d => setTimeout(d, 150)); return { failed: [] }; }
      if (ask.what === 'floor') { const sum = prepSums(job).find(p => p.surface === surface); if (!sum) throw new Error('Nothing was entered for this floor.'); setDrawn({ job, surface: surface!, key: Date.now(), boards: prepSvg(job, sum) }); await new Promise(d => setTimeout(d, 150)); return { failed: [] }; }
      if (ask.what === 'warming') { const plan = heatOf(job).find(p => p.surface === surface); if (!plan) throw new Error('This floor is not warmed.'); setDrawn({ job, surface: surface!, key: Date.now(), boards: heatSvg(job, plan) }); await new Promise(d => setTimeout(d, 150)); return { failed: [] }; }
      if (ask.what === 'waterproofing') { const plan = wetOf(job), x = plan.faces.find(f => f.face.surfaces.includes(surface!)); if (!x) throw new Error('This surface has no waterproofing.'); setDrawn({ job, surface: surface!, key: Date.now(), boards: ((n) => n ? nicheSvg(job, plan, n) : wetSvg(job, plan, x.face))(openedNiches(job, plan).find(n => n.parts.some(p => p.face === x.face))) }); await new Promise(d => setTimeout(d, 150)); return { failed: [] }; }
      setDrawn(null);
      const look: Look = ask.look ?? view ?? (surface ? straightOn(surface, aspect) : wholeRoom(job, aspect)), canvas = document.createElement('canvas');
      if (ask.what === '3d') {
        canvas.className = 'live'; const half = ask.before && view?.before ? Math.floor(ask.width / 2) : 0;
        Object.assign(canvas.style, { position: 'absolute', left: `${half}px`, top: '0', width: `${ask.width - half}px`, height: `${ask.height}px`, display: 'block' });
        // Both are as high as the window, and a view is measured by its height, so they show the same room at the same size.
        if (half) { const old = Object.assign(new Image(), { src: view!.before! }); Object.assign(old.style, { position: 'absolute', left: '0', top: '0', width: `${half}px`, height: `${ask.height}px`, objectFit: 'cover' }); await old.decode(); box.current!.append(old); }
        box.current!.append(canvas);
        let wrong: Error | null = null;
        live.current = new LiveView(canvas, e => { wrong = e; }, true);
        live.current.look(look);
        const failed = await live.current.show(job, true) ?? [];
        await settled(canvas);
        if (wrong) throw wrong;
        return { look, failed };
      }
      box.current!.append(canvas);
      let exposed: Exposed | undefined;
      const png = (await renderStill(job, look, { width: ask.width, height: ask.height, ...QUALITY[ask.fine ? 'fine' : 'clean'], as: ask.as, told: e => { exposed = e; } }, true, canvas, () => {}, new AbortController().signal))!;
      const name = view?.name ?? surface?.name ?? `Picture ${job.pictures.length + 1}`, picture = await keptPicture(job, png, { id: newId(name, job.pictures.map(p => p.id)), name, look, surroundings: true });
      box.current!.replaceChildren();
      return { look, jpeg: picture.jpeg, exposed, ...ask.keep ? { picture } : {}, failed: [] };
    };
    window.model = async text => {
      const { modelOf } = await import('../view/glb.ts'), { data, ...rest } = await modelOf(readJob(text)), b = new Uint8Array(data); let s = '';
      for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
      return { ...rest, data: btoa(s) };
    };
    return () => { delete window.shot; delete window.model; };
  }, []);
  const layout = drawn && !drawn.boards ? tryLayout(drawn.job, drawn.surface).layout : null, none = () => {};
  return <div id="shot" style={{ width: size[0], height: size[1], overflow: 'hidden' }}>
    <div ref={box} style={drawn ? { display: 'none' } : undefined} />
    {drawn?.boards && <div className="shot-boards" style={{ width: size[0], height: size[1] }} dangerouslySetInnerHTML={{ __html: drawn.boards }} />}
    {drawn && !drawn.boards && <div className="shot-drawing" style={{ width: size[0], height: size[1], display: 'grid' }}><SurfaceView key={drawn.key} surface={drawn.surface} layout={layout} narrow={layout ? narrowPieces(drawn.job, layout) : []} job={drawn.job} tracing={false} painting={null} adding={null} onAdding={none} onPlace={none} picked={null} onPick={none} onLayer={none} onSize={none} moving={false} onMoving={() => {}} onStart={() => {}} onRunOn={() => {}} onMeet={() => {}} onLargest={() => {}}
      onTile={none} onOutline={none} onOpening={none} onInlay={none} onDrawn={none} /></div>}
  </div>;
}
