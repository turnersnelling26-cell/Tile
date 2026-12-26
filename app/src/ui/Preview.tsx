import { useEffect, useRef, useState } from 'react';
import type { Job } from '../core/job.ts';
import { wholeRoom, type Look } from '../view/camera.ts';
import { LiveView } from '../view/live.ts';

/** A space in 3D: bare surfaces while their measurements are typed, or with their tile to look round in. The camera follows the size until the user turns the view. */
export default function Preview({ job, laid = false }: { job: Job; /** With its tile. */ laid?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null), live = useRef<LiveView | null>(null), aimed = useRef<Look | null>(null), [problem, setProblem] = useState('');
  const whole = () => { const v = live.current!, l = wholeRoom(job, v.aspect), back = (k: 'x' | 'y' | 'z') => l.to[k] + (l.from[k] - l.to[k]) * 1.2; // room for a wall that comes forward
    v.look({ ...l, from: { x: back('x'), y: back('y'), z: back('z') } }); aimed.current = v.current(); };
  useEffect(() => {
    const view = live.current = new LiveView(canvas.current!, e => setProblem(`The 3D view could not start. ${e.message}`));
    return () => { view.close(); live.current = null; };
  }, []);
  useEffect(() => {
    const v = live.current!, now = v.current(), was = aimed.current;
    void v.show(job, laid);
    if (!was || (['from', 'to'] as const).every(k => (['x', 'y', 'z'] as const).every(a => Math.abs(now[k][a] - was[k][a]) < 1))) whole();
  }, [job]);
  return <div className="room">
    <canvas ref={canvas} className="live" aria-label="3D preview" />
    {!problem && <p className="loading">Building the 3D view</p>}
    <div className="views"><button onClick={whole}>Whole space</button></div>
    {problem && <p className="problem note" role="alert">{problem}</p>}
  </div>;
}
