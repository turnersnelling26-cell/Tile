// render.js file.json [ids...] -> out/<id>.png   (flat stone colors, joints as dark grout lines, fragile in red)
const fs=require('fs');global.ClipperLib=require('/home/claude/vendor/package/clipper.js');
const CL=ClipperLib,SC=1000,KERF=.035,GI=.03125;
eval(fs.readFileSync(__dirname+'/materials.js','utf8').replace('const MAT=','global.MAT='));eval(fs.readFileSync(__dirname+'/engine.js','utf8'));
const {execSync}=require('child_process');fs.mkdirSync(__dirname+'/out',{recursive:true});
const D=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),ids=process.argv.slice(3);
for(const d of D){if(ids.length&&!ids.includes(d.id))continue;
 const t=Date.now(),r=compose(d,.25,12);const C=d.canvas.circle,W=C?2*C:d.canvas.rect[0],H=C?W:d.canvas.rect[1],x0=-W/2,y0=-H/2;
 const path=ps=>ps.map(p=>'M'+p.map(q=>(q.X/SC).toFixed(2)+','+(q.Y/SC).toFixed(2)).join('L')+'Z').join('');
 let svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0-.5} ${y0-.5} ${W+1} ${H+1}" width="900" height="${Math.round(900*H/W)}"><rect x="${x0-.5}" y="${y0-.5}" width="${W+1}" height="${H+1}" fill="#333"/>`;
 for(const p of r.pieces){const m=MAT[d.stones[p.s]]||{c:'#f0f'};svg+=`<path d="${path(p.ps)}" fill="${m.c}" fill-rule="evenodd" stroke="${p.fragile?'#e00':'none'}" stroke-width="${p.fragile?.08:0}"/>`}
 svg+='</svg>';fs.writeFileSync(__dirname+'/out/'+d.id+'.svg',svg);execSync(`rsvg-convert ${__dirname}/out/${d.id}.svg -o ${__dirname}/out/${d.id}.png`);
 console.log(d.id.padEnd(16),r.pieces.length,'pcs',Date.now()-t+'ms','fragile',r.pieces.filter(p=>p.fragile).length,'seams',r.fixes.seams,'merged',r.fixes.merged)}
