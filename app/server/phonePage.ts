// The one page a phone gets (phone.ts): how to film, and a button to send, in English or Spanish as the phone is set. Plain HTML in one piece, because nothing else is given out to the network.
import type { Units } from '../src/core/units.ts';
import { PHONE_SPANISH } from './phoneSpanish.ts';

/** The way to walk, from above: a shower with its three walls, and the phone going from one side to the other and back. */
const PATH = `<svg viewBox="0 0 320 190" role="img" aria-label="Seen from above: walk from one side of the shower to the other and back, with the phone turned to the walls">
<path class="wall" d="M40 128V22H280V128"/><path class="tile" d="M46 128V28H274V128"/><path class="see" d="M84 142 48 30 196 30zM236 142 272 30 124 30z"/>
<path class="go" d="M84 150C130 172 190 172 236 150"/><path class="tip" d="M226 146 238 149 231 160M94 146 82 149 89 160"/>
<g class="dev"><rect x="76" y="138" width="16" height="9" rx="2"/><rect x="228" y="138" width="16" height="9" rx="2"/></g><text x="160" y="184">about 20 seconds, there and back</text></svg>`;

export const phonePage = (nonce: string, units: Units): string => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Ceramic Studio: send a video</title><link rel="icon" href="data:,">
<style nonce="${nonce}">
:root{color-scheme:light dark;--back:#f0f1f2;--paper:#fff;--ink:#1b1d20;--soft:#5b6066;--line:#dcdee1;--accent:#2748b8;--on:#fff;--tint:#e5eafa;--bad:#b3261e;--good:#2a6e48}
@media(prefers-color-scheme:dark){:root{--back:#1c1d1f;--paper:#242628;--ink:#e8e9eb;--soft:#a3a8ae;--line:#36393d;--accent:#93abff;--on:#0f1733;--tint:#2b3557;--bad:#ff9a8f;--good:#7fcf9f}}
*{box-sizing:border-box}body{margin:0;background:var(--back);color:var(--ink);font:17px/1.45 system-ui,sans-serif;-webkit-text-size-adjust:100%}
main{max-width:560px;margin:auto;padding:20px 18px calc(32px + env(safe-area-inset-bottom))}h1{font-size:25px;line-height:1.2;margin:4px 0 14px}h2{font-size:18px;margin:0 0 6px}
section{background:var(--paper);border-radius:14px;padding:16px 18px;margin:0 0 14px}p{margin:6px 0}ol{margin:0;padding-left:22px}li{margin:8px 0}small,.soft{color:var(--soft);font-size:15px}
svg{display:block;width:100%;height:auto;margin:2px 0 8px}.wall{fill:none;stroke:var(--ink);stroke-width:6}.tile{fill:none;stroke:var(--accent);stroke-width:4;stroke-dasharray:9 2}.see{fill:var(--accent);opacity:.13}.go,.tip{fill:none;stroke:var(--accent);stroke-width:3;stroke-linecap:round;stroke-linejoin:round}.dev{fill:var(--ink)}text{fill:var(--soft);font:14px system-ui,sans-serif;text-anchor:middle}
button,.pick{display:flex;align-items:center;justify-content:center;width:100%;min-height:56px;border-radius:12px;border:1px solid var(--accent);background:none;color:var(--accent);font:600 18px system-ui,sans-serif;margin:10px 0 0;padding:8px 14px;text-align:center;cursor:pointer}
.main{background:var(--accent);color:var(--on)}button:disabled{opacity:.45}input[type=file]{position:absolute;width:1px;height:1px;opacity:0}input[type=file]:focus-visible+.pick{outline:3px solid var(--ink);outline-offset:2px}
input[type=text]{width:100%;min-height:52px;font:inherit;font-size:19px;color:inherit;background:var(--back);border:1px solid var(--line);border-radius:10px;padding:8px 12px;margin-top:6px}
progress{width:100%;height:14px;accent-color:var(--accent)}.bad{color:var(--bad);font-weight:600}.good{color:var(--good);font-weight:600}#tongue{width:auto;min-height:44px;margin:0 0 6px auto;font-size:16px;border-color:var(--line)}[hidden]{display:none!important}
</style></head><body><main>
<button id="tongue"></button>
<h1>Film the shower, tub or room</h1>
<div id="ask">
<section aria-label="How to film">${PATH}<ol><li><b>Lights on, glass door open.</b> Stand where you see all of it.</li><li><b>Walk slowly sideways</b>, phone turned to the walls. Turning on one spot measures nothing.</li><li><b>Get every corner in</b>, from the floor to the top of the tile, and end where you began.</li></ol></section>
<section><h2>One size, if you have a tape</h2><p class="soft">The width between the side walls, tile to tile. A video alone does not know how large anything is.</p>
<label for="width"><small>Width${units === 'mm' ? ' in mm' : ' in inches, or feet and inches'}</small></label><input type="text" id="width" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${units === 'mm' ? '1525' : '5&#39; 0 1/2&quot;'}"><p id="read" role="status"></p></section>
<section><h2>Send it to the PC</h2><p class="soft">Best: film with your camera app first, then come back here and choose the video. It stays on your phone as well.</p>
<input type="file" id="album" accept="video/*,.mp4,.mov,.m4v,.3gp,.webm,.mkv,.obj,.ply"><label class="pick main" for="album">Choose the video</label>
<input type="file" id="camera" accept="video/*" capture="environment"><label class="pick" for="camera">Film it now</label>
<p id="wrong" class="bad" role="alert" hidden></p></section></div>
<section id="going" hidden><h2 id="what">Sending</h2><progress id="bar" max="1" value="0" aria-label="How much is sent"></progress><p id="how" role="status"></p><p class="soft">Keep this page open and the screen on.</p><button id="stop">Stop</button></section>
<section id="done" hidden><h2 class="good">The PC has it.</h2><p>It is being read now, which takes 1 to 3 minutes. Go on at the PC. You can close this page: the connection is closed.</p></section>
</main><script nonce="${nonce}">
const $=id=>document.getElementById(id),show=id=>{for(const x of['ask','going','done'])$(x).hidden=x!==id;scrollTo(0,0)},here=location.pathname.replace(/\\/$/,'')
const ES=${JSON.stringify(PHONE_SPANISH).replace(/</g, '\\u003c')},open=Object.keys(ES).filter(k=>k.includes('*')).map(k=>[new RegExp('^'+k.split('*').map(p=>p.replace(/[.?+()]/g,'\\$&')).join('(.+?)')+'$'),ES[k]])
let spanish=/^es/i.test(navigator.language||''),check=0
const tr=w=>{if(!spanish)return w;if(ES[w])return ES[w];for(const[r,t]of open){const m=r.exec(w);if(m){let i=0;return t.replace(/[*]/g,()=>m[++i])}}return w}
// Every text of the page with its English words, so that it can go there and back.
const texts=[],labels=[],now={};{const w=document.createTreeWalker(document.querySelector('main'),4);while(w.nextNode())if(w.currentNode.data.trim()&&!w.currentNode.parentNode.closest('#tongue'))texts.push([w.currentNode,w.currentNode.data])}
for(const e of document.querySelectorAll('[aria-label]'))labels.push([e,e.getAttribute('aria-label')])
const put=(id,w)=>{now[id]=w;$(id).textContent=tr(w)},title=document.title
const tongue=()=>{document.documentElement.lang=spanish?'es':'en';document.title=tr(title);for(const[n,w]of texts)n.data=w.replace(w.trim(),()=>tr(w.trim()));for(const[e,w]of labels)e.setAttribute('aria-label',tr(w));for(const id in now)$(id).textContent=tr(now[id]);$('tongue').textContent=spanish?'English':'Español';$('tongue').lang=spanish?'en':'es'}
$('tongue').onclick=()=>{spanish=!spanish;tongue()};tongue()
$('width').oninput=()=>{clearTimeout(check);const t=$('width').value.trim(),p=$('read');if(!t){put('read','');return}
check=setTimeout(async()=>{try{const a=await fetch(here+'/size?width='+encodeURIComponent(t)),j=await a.json();if($('width').value.trim()!==t)return;p.className=a.ok?'good':'bad';put('read',a.ok?'Read as '+j.words:j.error)}catch{p.className='bad';put('read','The PC does not answer. Is it still showing the code?')}},350)}
const fail=words=>{show('ask');put('wrong',words);$('wrong').hidden=false;$('wrong').scrollIntoView({block:'center'})}
const send=file=>{if(!file)return;$('wrong').hidden=true;const x=new XMLHttpRequest(),mb=n=>(n/1e6).toFixed(n<1e7?1:0)+' MB'
x.open('POST',here+'/film?name='+encodeURIComponent(file.name||'')+'&width='+encodeURIComponent($('width').value.trim()));if(file.type)x.setRequestHeader('Content-Type',file.type)
x.upload.onprogress=e=>{$('bar').value=e.loaded/(e.total||1);put('how',mb(e.loaded)+' of '+mb(e.total))}
x.onload=()=>{if(x.status===201)return show('done');let w='The PC answered '+x.status+'.';try{w=JSON.parse(x.responseText).error||w}catch{}fail(w)}
x.onerror=()=>fail('The connection broke off. Check that the phone is in the same Wi-Fi and the PC still shows the code, then send it again.');x.onabort=()=>show('ask')
$('stop').onclick=()=>x.abort();put('how','Starting');$('bar').value=0;show('going');x.send(file)}
for(const id of['album','camera'])$(id).onchange=e=>{const f=e.target.files[0];send(f);e.target.value=''}
</script></body></html>`;
