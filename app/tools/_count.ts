import { cutPlan, isWeak } from '../src/make/nest.ts'; import { entryway } from '../samples/entryway.ts'; import { mural } from '../samples/mural-wall.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { narrowPieces } from '../src/core/checks.ts';
import { inlayOf } from "../src/core/job.ts";
for (const j of [entryway(), mural()]) { const t=Date.now(); const {maps}=cutPlan(j); console.log(Date.now()-t,'ms'); for (const m of maps) { const w=m.pieces.filter(isWeak); console.log(m.layer.name, m.pieces.length, 'weak', w.length, w.map(p=>p.label+' '+p.piece.cut+' '+p.piece.thin).slice(0,20).join('; ')); }
 for (const s of j.surfaces) { const l=layoutSurface(j,s.id); console.log(s.id, narrowPieces(j,l).length, l.layers.map(x=>{const n=new Set(narrowPieces(j,l));return x.pieces.filter(p=>n.has(p)).length}), l.layers.map(l=>JSON.stringify(l.fixes))); } }
