const fs=require('fs');global.ClipperLib=require('/home/claude/vendor/package/clipper.js');const CL=ClipperLib,SC=1000,KERF=.035,GI=.03125;
eval(fs.readFileSync(__dirname+'/materials.js','utf8').replace('const MAT=','global.MAT='));eval(fs.readFileSync(__dirname+'/engine.js','utf8'));
for(const f of process.argv.slice(2)){const D=JSON.parse(fs.readFileSync(f,'utf8'));let n=0,small=0,frag=0;for(const d of D){const r=compose(d,.25,12);for(const p of r.pieces){n++;const a=Math.abs(p.ps.reduce((s,q)=>s+CL.Clipper.Area(q),0))/1e6;if(a<.5)small++;if(p.fragile)frag++}}
console.log(f,'designs',D.length,'pieces',n,'under 0.5 sq in',small,(100*small/n).toFixed(1)+'%','fragile',frag,(100*frag/n).toFixed(1)+'%')}
