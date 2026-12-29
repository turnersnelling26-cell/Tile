// Lets a phone in the same Wi-Fi send one video (server/phone.ts): a code to point the camera at, what is arriving, and a way to close it again.
import { useEffect, useMemo, useState } from 'react';
import { qr, qrPath } from '../core/qr.ts';
import type { Units } from '../core/units.ts';
import { letPhone, type PhoneState } from './home.ts';

const time = (at: string) => new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

export function PhonePart({ state, units, onState, onFail }: { state: PhoneState; units: Units; onState: (s: PhoneState) => void; onFail: (e: unknown) => void }) {
  const code = useMemo(() => state.url ? qr(state.url) : null, [state.url]), [slow, setSlow] = useState(false), n = (code?.length ?? 0) + 8;
  // Nobody came for a while: the reasons why are then opened by themselves.
  useEffect(() => { setSlow(false); if (state.seen) return; const t = setTimeout(() => setSlow(true), 60_000); return () => clearTimeout(t); }, [state.url, state.seen]);
  const go = (open: boolean, address?: string) => letPhone(open, units, address).then(onState, onFail);
  if (state.coming) return <div className="phone" aria-label="From your phone"><h2>The video is on its way</h2><progress aria-label="How much has arrived" max={1} value={state.coming.share} /><p role="status">{Math.round(state.coming.share * 100)}% of {state.coming.name} is here. Leave the page open on the phone.</p><button onClick={() => go(false)}>Stop it</button></div>;
  return <div className="phone" aria-label="From your phone">
    <h2>{state.seen ? 'Your phone is connected' : 'Point your phone’s camera at this'}</h2>
    <div className="code">{code && <svg viewBox={`-4 -4 ${n} ${n}`} role="img" aria-label="Code with the address for your phone" shapeRendering="crispEdges"><rect x={-4} y={-4} width={n} height={n} fill="#fff" /><path d={qrPath(code)} fill="#000" /></svg>}
      <div>{state.seen ? <p role="status">Film, then choose the video on the phone. It appears here by itself.</p> : <ol><li>The phone has to be in <b>the same Wi‑Fi</b> as this PC. Use your own, not a guest or public one.</li><li>Open the camera, point it at the code and tap the link.</li><li>The page there shows how to film and sends the video.</li></ol>}
        <p className="address">Or type this on the phone: <b>{state.url.replace('http://', '')}</b></p>
        <p className="hint">For one video only. It closes by itself when the video is here, or at {time(state.until)}. Nothing else of this PC can be reached through it.</p>
        <button onClick={() => go(false)}>Close it</button></div></div>
    {!state.seen && <details open={slow || undefined}><summary>The page does not open on the phone</summary><ul>
      <li>The first time, Windows asks whether <b>Node.js</b> may be reached from the network. That is Ceramic Studio: allow it, also for public networks if yours is marked that way.</li>
      <li>If you said no before: Windows Security, Firewall, Allow an app, then tick Node.js.</li>
      <li>Switch off mobile data and any VPN on the phone for a moment.</li>
      {state.others.map(a => <li key={a.address}>This PC is also connected by {a.name}. <button onClick={() => go(true, a.address)}>Use {a.address}</button></li>)}
      <li>A cable always works: copy the video to this PC and choose it here.</li></ul></details>}
  </div>;
}
