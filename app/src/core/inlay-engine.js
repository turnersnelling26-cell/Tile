// Made from inlay/engine by tools/build-inlay-engine.ts. Do not edit: change the engine and run that again.
const MAT={
 crema:{n:'Crema Marfil',c:'#eee4d1',v:'#c9b28c',o:.45,f:.07},
 sodalite:{n:'Sodalite blue',c:'#3b5ca6',v:'#c9d6f2',o:.35,f:.5,sp:1},
 rosso:{n:'Rosso Levanto',c:'#7b2d26',v:'#d3a38f',o:.5,f:.08},
 bardiglio:{n:'Bardiglio',c:'#aeb5bd',v:'#eef1f4',o:.5,f:.07},
 onyx:{n:'Honey onyx',c:'#c98a45',v:'#f3cf98',o:.55,f:.09},
 giallo:{n:'Giallo Siena',c:'#e2ad3d',v:'#f6dd97',o:.45,f:.08},
 verde:{n:'Verde Guatemala',c:'#2f5a43',v:'#9cc7ab',o:.45,f:.08},
 sage:{n:'Green onyx',c:'#9fbb7e',v:'#e3f0cf',o:.45,f:.09},
 thassos:{n:'Thassos white',c:'#fafaf7',v:'#cfd2d4',o:.35,f:.08},
 emperador:{n:'Emperador dark',c:'#5a3d2c',v:'#c7a585',o:.45,f:.08},
 macaubas:{n:'Azul Macaubas',c:'#7fa8c8',v:'#e4eef5',o:.45,f:.06},
 rosa:{n:'Rosa Portogallo',c:'#d99d86',v:'#f3d3c4',o:.45,f:.08},
 terracotta:{n:'Rosso Verona',c:'#a8553a',v:'#d79574',o:.4,f:.08},
 travertine:{n:'Noce travertine',c:'#c8a77e',v:'#e6d2b3',o:.4,f:.12}};

Object.assign(MAT,{
 carrara:{n:'Carrara marble',c:'#e4e4e0',v:'#868d95',o:.55,f:.07},
 nero:{n:'Nero Marquina',c:'#1e1e20',v:'#e6e6e6',o:.5,f:.06},
 calacatta:{n:'Calacatta gold',c:'#f4f0e7',v:'#a5895a',o:.55,f:.05},
 ocean:{n:'Ocean blue quartzite',c:'#2d6f80',v:'#9fd0dc',o:.4,f:.07},
 coral:{n:'Coral onyx',c:'#d9714e',v:'#f5b89d',o:.45,f:.09},
 blush:{n:'Pink onyx',c:'#ecc3b6',v:'#fbe6df',o:.45,f:.09},
 jade:{n:'Jade onyx',c:'#b9d4b0',v:'#e9f3e4',o:.45,f:.09},
 lemon:{n:'Yellow onyx',c:'#ecd667',v:'#fbf0b9',o:.45,f:.09},
 charcoal:{n:'Charcoal porcelain',c:'#45474a',v:'#85888b',o:.3,f:.9,sp:1}});
// Marbles for flowing botanical work, in quiet families of one color, from calm to strongly veined. `look` is how strong the veins are, how cloudy the stone is
// (both in percent) and how far apart the veins lie (mm). `marks` is for stone that is drawn out in streaks or was crushed and healed. `run` is for grounds, whose veins all run one way; in the others they follow each piece. Our own likenesses of kinds of stone, not of any quarry's or maker's.
Object.assign(MAT,{
 snow:{n:'White marble, calm',c:'#f2f0ec',v:'#a5a09a',o:.35,f:.05,look:[52,0,140],marks:'broken'},
 paonazzo:{n:'White marble, strongly veined',c:'#f0ede7',v:'#5b5047',o:.6,f:.05,look:[100,0,120],marks:'broken'},
 alba:{n:'White marble, nearly plain',c:'#f4f2ee',v:'#aaa39b',o:.3,f:.05,look:[52,0,160],marks:'broken'},
 smoke:{n:'Smoke marble, dark veins',c:'#c6bdb3',v:'#352c26',o:.6,f:.05,look:[100,34,92],marks:'broken'},
 umber:{n:'Gray-brown marble',c:'#968b80',v:'#564b43',o:.6,f:.05,look:[80,40,100],marks:'broken'},
 slate:{n:'Deep blue-gray marble',c:'#6f7e89',v:'#3c4851',o:.5,f:.06,look:[74,50,60],marks:'broken'},
 ivory:{n:'Cream marble',c:'#ebe5d9',v:'#a28c70',o:.4,f:.05,look:[62,0,130],marks:'broken'},
 silver:{n:'Warm gray marble',c:'#cdc7bf',v:'#8c8276',o:.4,f:.05,look:[78,30,80],marks:'broken'},
 taupe:{n:'Taupe marble, veined',c:'#b7aea4',v:'#7d7168',o:.6,f:.05,look:[72,34,105],marks:'broken'},
 greige:{n:'Warm gray marble, strongly veined',c:'#d3cdc5',v:'#5e554e',o:.6,f:.05,look:[98,26,100],marks:'broken'},
 arabesco:{n:'White marble, bold gray veins',c:'#ece8e1',v:'#5c5148',o:.6,f:.05,look:[98,16,85]},
 dove:{n:'Light gray marble, veined',c:'#dedad3',v:'#7b7067',o:.5,f:.05,look:[90,24,92],marks:'broken'},
 bluestone:{n:'Blue-gray marble',c:'#93a0a8',v:'#5a6872',o:.5,f:.06,look:[72,55,42],marks:'broken'},
 mist:{n:'Gray-green marble',c:'#a0aaa5',v:'#717d78',o:.4,f:.06,look:[72,50,50],marks:'broken'},
 graphite:{n:'Dark gray marble',c:'#565d61',v:'#a9afb1',o:.4,f:.06,look:[60,46,60],marks:'broken'},
 honeyveined:{n:'Honey marble',c:'#cfae8b',v:'#8a6541',o:.45,f:.06,look:[66,34,90],marks:'broken'},
 blushveined:{n:'Blush marble, veined',c:'#ede1d9',v:'#86695c',o:.5,f:.05,look:[88,26,120],marks:'broken'},
 petal:{n:'White marble, striped',c:'#ebe4de',v:'#a8958b',o:.5,f:.08,look:[70,0,38],marks:'streaks'},
 rosato:{n:'Blush marble, striped',c:'#e8dbd3',v:'#ad9187',o:.5,f:.08,look:[72,0,36],marks:'streaks'},
 shell:{n:'Pearl marble, striped',c:'#d5ccc6',v:'#9b8c84',o:.5,f:.08,look:[70,0,40],marks:'streaks'},
 blush:{n:'Soft pink marble, striped',c:'#d9c6bd',v:'#a5887e',o:.5,f:.08,look:[70,0,40],marks:'streaks'},
 almond:{n:'Tan marble',c:'#ceb298',v:'#a27d5f',o:.45,f:.07,look:[66,0,45],marks:'streaks'},
 dustyrose:{n:'Rose marble',c:'#c7a197',v:'#94665d',o:.45,f:.07,look:[66,0,45],marks:'streaks'}});

export { MAT };

/** The engine for one joint width. CL is Clipper, SC its units per inch, and GI the joint between pieces in inches. */
export function makeEngine(CL, SC, GI) {
/* ===== geometry helpers ===== */
const P=pts=>{const p=pts.map(([x,y])=>({X:Math.round(x*SC),Y:Math.round(y*SC)}));if(!CL.Clipper.Orientation(p))p.reverse();return p};
const PFT=CL.PolyFillType.pftNonZero;
function op(type,subj,clip,tree){const c=new CL.Clipper();c.AddPaths(subj,CL.PolyType.ptSubject,true);if(clip&&clip.length)c.AddPaths(clip,CL.PolyType.ptClip,true);const out=tree?new CL.PolyTree():new CL.Paths();c.Execute(type,out,PFT,PFT);return tree?CL.JS.PolyTreeToExPolygons(out):out}
const inter=(a,b,t)=>op(CL.ClipType.ctIntersection,a,b,t),diff=(a,b,t)=>op(CL.ClipType.ctDifference,a,b,t),uni=(a,t)=>op(CL.ClipType.ctUnion,a,[],t);
function offs(paths,d,tree,jt){const co=new CL.ClipperOffset(2,6);co.AddPaths(paths,jt||CL.JoinType.jtRound,CL.EndType.etClosedPolygon);const out=tree?new CL.PolyTree():new CL.Paths();co.Execute(out,d*SC);return tree?CL.JS.PolyTreeToExPolygons(out):out}
function offOpen(path,d){const co=new CL.ClipperOffset(2,6);co.AddPath(path,CL.JoinType.jtRound,CL.EndType.etOpenRound);const out=new CL.Paths();co.Execute(out,d*SC);return out}
const exP=e=>[e.outer,...e.holes];
const areaP=ps=>ps.reduce((a,p)=>a+CL.Clipper.Area(p),0)/(SC*SC);
function bb(ps){let a=1e18,b=1e18,c=-1e18,d=-1e18;for(const p of ps)for(const q of p){if(q.X<a)a=q.X;if(q.Y<b)b=q.Y;if(q.X>c)c=q.X;if(q.Y>d)d=q.Y}return[a/SC,b/SC,c/SC,d/SC]}
const dOf=ps=>ps.map(p=>'M'+p.map(q=>(q.X/SC).toFixed(3)+' '+(q.Y/SC).toFixed(3)).join('L')+'Z').join('');
const thin=(ps,w)=>offs(ps,-w/2,0,CL.JoinType.jtMiter).length===0;
function inside(ps){const[x0,y0,x1,y1]=bb(ps);let lo=0,hi=Math.min(x1-x0,y1-y0)/2,best=null;for(let i=0;i<6;i++){const m=(lo+hi)/2,o=offs(ps,-m,0,CL.JoinType.jtMiter);if(o.length){best=o.reduce((a,b)=>Math.abs(CL.Clipper.Area(b))>Math.abs(CL.Clipper.Area(a))?b:a);lo=m}else hi=m}const p=best||ps[0];let x=0,y=0;for(const q of p){x+=q.X;y+=q.Y}return[x/p.length/SC,y/p.length/SC]}
const circ=(cx,cy,r)=>{const n=Math.max(28,Math.ceil(2*Math.PI*r/.08)),a=[];for(let i=0;i<n;i++){const t=2*Math.PI*i/n;a.push([cx+r*Math.cos(t),cy+r*Math.sin(t)])}return a};
// the least width of a ribbon and radius of a dot, with their joint. A little is added: bends and the flats of a circle are narrower, and must outlast the rounding in the shop rules
const ribW=()=>(ST.minW+GI)*1.02,dotR=()=>(ST.minW+GI)/2*1.04;
const D2R=Math.PI/180,pol=([r,t])=>[r*Math.cos(t*D2R),r*Math.sin(t*D2R)];
function cr(pts,closed,step=.07){const n=pts.length;if(n<3&&!closed){const o=[];const[a,b]=pts,m=Math.max(2,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/step));for(let k=0;k<=m;k++)o.push([a[0]+(b[0]-a[0])*k/m,a[1]+(b[1]-a[1])*k/m]);return o}
 const out=[],segs=closed?n:n-1;
 for(let i=0;i<segs;i++){const p0=pts[closed?(i-1+n)%n:Math.max(i-1,0)],p1=pts[i],p2=pts[(i+1)%n],p3=pts[closed?(i+2)%n:Math.min(i+2,n-1)];
  const m=Math.max(2,Math.ceil(Math.hypot(p2[0]-p1[0],p2[1]-p1[1])/step));
  for(let k=0;k<m;k++){const t=k/m,t2=t*t,t3=t2*t,f=(a,b,c,d)=>.5*(2*b+(-a+c)*t+(2*a-5*b+4*c-d)*t2+(-a+3*b-3*c+d)*t3);out.push([f(p0[0],p1[0],p2[0],p3[0]),f(p0[1],p1[1],p2[1],p3[1])])}}
 if(!closed)out.push(pts[n-1]);return out}

/* ===== part builders: each returns [{ps (clipper paths), s}] in local coordinates ===== */
let ST;
function expandPath(p,polar){const out=[];for(const it of p){
  if(Array.isArray(it)){out.push(polar?pol(it):it);continue}
  const[c0,r1,sweep]=it.sp,c=polar?pol(c0):c0,prev=out[out.length-1],pp=out[out.length-2]||prev;
  const vx=prev[0]-c[0],vy=prev[1]-c[1],r0=Math.hypot(vx,vy),a0=Math.atan2(vy,vx),dx=prev[0]-pp[0],dy=prev[1]-pp[1],dir=(dx*-vy+dy*vx)>=0?1:-1;
  const sw=sweep*D2R,n=Math.ceil(sweep/5);for(let k=1;k<=n;k++){const f=k/n,a=a0+dir*sw*f,r=r0+(r1-r0)*f;out.push([c[0]+r*Math.cos(a),c[1]+r*Math.sin(a)])}}
 return out}
function rib(e){
 const raw=expandPath(e.p,e.polar),pts=cr(raw,false),w=Array.isArray(e.w)?e.w:[e.w,e.w];
 const L=[0];for(let i=1;i<pts.length;i++)L.push(L[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
 const tot=L[L.length-1]||1,parts=[];let i=0;
 while(i<pts.length-1){let j=i+1;while(j<pts.length-1&&L[j]-L[i]<.35)j++;
  const t=(L[i]+L[j])/2/tot;let ww=w[0]+(w[1]-w[0])*t;if(ww<ribW()){ww=ribW();ST.thick++}
  parts.push(...offOpen(P(pts.slice(i,j+1)).map(q=>q),ww/2));i=j}
 if(e.bead){const end=pts[pts.length-1];parts.push(P(circ(end[0],end[1],Math.max(e.bead,dotR()))))}
 return[{ps:uni(parts),s:e.s}]}
function leafPolys(b,e,w,bend,lobes,deep){
 const dx=e[0]-b[0],dy=e[1]-b[1],len=Math.hypot(dx,dy),ux=dx/len,uy=dy/len,nx=-uy,ny=ux,cx=(b[0]+e[0])/2+nx*bend*len,cy=(b[1]+e[1])/2+ny*bend*len,N=70,ax=[],L=[],R=[];
 for(let k=0;k<=N;k++){const t=k/N,x=(1-t)*(1-t)*b[0]+2*(1-t)*t*cx+t*t*e[0],y=(1-t)*(1-t)*b[1]+2*(1-t)*t*cy+t*t*e[1];
  const tx=2*(1-t)*(cx-b[0])+2*t*(e[0]-cx),ty=2*(1-t)*(cy-b[1])+2*t*(e[1]-cy),tl=Math.hypot(tx,ty)||1,qx=-ty/tl,qy=tx/tl;
  let h=w/2*Math.pow(Math.sin(Math.PI*Math.pow(t,.78)),1.25)*1.12;if(lobes)h*=1-deep*(1-Math.abs(Math.cos(Math.PI*lobes*t)));
  ax.push([x,y]);L.push([x+qx*h,y+qy*h]);R.push([x-qx*h,y-qy*h])}
 return{ax,L,R}}
function leaf(e){const b=e.polar?pol(e.b):e.b,t=e.polar?pol(e.e):e.e,{ax,L,R}=leafPolys(b,t,e.w,e.bend||0,e.lobes||0,e.deep||0);
 if(e.s2&&e.s2!==e.s)return[{ps:uni([P([...ax,...L.slice().reverse()])]),s:e.s},{ps:uni([P([...ax,...R.slice().reverse()])]),s:e.s2}];
 return[{ps:uni([P([...L,...R.slice().reverse()])]),s:e.s}]}
function petal(c,a,r0,r1,w,s,s2){const d=[Math.cos(a),Math.sin(a)],q=[-d[1],d[0]],m=(r0+r1)/2,A=(r1-r0)/2,B=w/2,N=40,L=[],Rr=[];
 for(let k=0;k<=N;k++){const t=-Math.PI/2+Math.PI*k/N,x=A*Math.sin(t)*1,y=B*Math.cos(t)*Math.pow(Math.cos(t*.5),.2);L.push([c[0]+d[0]*(m+x)+q[0]*y,c[1]+d[1]*(m+x)+q[1]*y]);Rr.push([c[0]+d[0]*(m+x)-q[0]*y,c[1]+d[1]*(m+x)-q[1]*y])}
 if(s2&&s2!==s){const ax=[[c[0]+d[0]*(m-A),c[1]+d[1]*(m-A)],[c[0]+d[0]*(m+A),c[1]+d[1]*(m+A)]];return[{ps:uni([P([...L])]),s},{ps:uni([P([...Rr])]),s:s2}]}
 return[{ps:uni([P([...L,...Rr.slice().reverse()])]),s}]}
function flower(e){const c0=e.polar?pol(e.c):e.c,n0=e.n;if(e.pet==='round'){const c=c0,out=[],cr0=e.cr||e.r*.25;
 for(let i=0;i<n0;i++){const a=((e.rot||0)+i*360/n0)*D2R;out.push(...petal(c,a,cr0*.3,e.r,e.w,e.s,e.s2))}
 if(e.inner)for(let i=0;i<n0;i++){const a=((e.rot||0)+(i+.5)*360/n0)*D2R;out.push(...petal(c,a,cr0*.3,e.r*.68,e.w*.8,e.inner))}
 if(e.center)out.push({ps:[P(circ(c[0],c[1],cr0))],s:e.center});return out}
 return flower0(e)}
function flower0(e){const c=e.polar?pol(e.c):e.c,out=[],n=e.n,cr0=e.cr||e.r*.25;
 for(let i=0;i<n;i++){const a=(e.rot||0)+i*360/n,d=[Math.cos(a*D2R),Math.sin(a*D2R)];out.push(...leaf({b:[c[0]+d[0]*cr0*.5,c[1]+d[1]*cr0*.5],e:[c[0]+d[0]*e.r,c[1]+d[1]*e.r],w:e.w,s:e.s,s2:e.s2}))}
 if(e.inner)for(let i=0;i<n;i++){const a=(e.rot||0)+(i+.5)*360/n,d=[Math.cos(a*D2R),Math.sin(a*D2R)];out.push(...leaf({b:[c[0]+d[0]*cr0*.5,c[1]+d[1]*cr0*.5],e:[c[0]+d[0]*e.r*.66,c[1]+d[1]*e.r*.66],w:e.w*.72,s:e.inner}))}
 if(e.center)out.push({ps:[P(circ(c[0],c[1],cr0))],s:e.center});return out}
function blob(e){const c=e.polar?pol(e.c):e.c,r=(e.rot||0)*D2R,n=12,pts=[];let h=(e.seed||7)*9301;
 for(let i=0;i<n;i++){h=(h*9301+49297)%233280;const a=2*Math.PI*i/n,k=1+(e.wob||.04)*(h/233280-.5)*2,x=e.rx*k*Math.cos(a),y=e.ry*k*Math.sin(a);pts.push([c[0]+x*Math.cos(r)-y*Math.sin(r),c[1]+x*Math.sin(r)+y*Math.cos(r)])}
 return[{ps:uni([P(cr(pts,true))]),s:e.s}]}
function build(e){switch(e.t){
 case'rib':return rib(e);case'leaf':return leaf(e);case'flower':return flower(e);case'blob':return blob(e);
 case'shape':{const p=e.p.map(q=>e.polar?pol(q):q);let ps=uni([P(e.smooth?cr(p,true):p)]);if(e.holes)ps=diff(ps,e.holes.map(h=>P(h)));return[{ps,s:e.s}]}
 case'disc':{const c=e.polar?pol(e.c):e.c;return[{ps:[P(circ(c[0],c[1],Math.max(e.r,dotR())))],s:e.s}]}
 case'ring':return[{ps:diff([P(circ(e.c[0],e.c[1],e.r1))],[P(circ(e.c[0],e.c[1],e.r0))]),s:e.s}];
 default:return[]}}
/* transforms: 2x3 matrices */
const mul=(A,B)=>[A[0]*B[0]+A[2]*B[1],A[1]*B[0]+A[3]*B[1],A[0]*B[2]+A[2]*B[3],A[1]*B[2]+A[3]*B[3],A[0]*B[4]+A[2]*B[5]+A[4],A[1]*B[4]+A[3]*B[5]+A[5]];
const rotM=d=>{const a=d*D2R;return[Math.cos(a),Math.sin(a),-Math.sin(a),Math.cos(a),0,0]},I=[1,0,0,1,0,0];
function tf(ps,M){if(M===I)return ps;const o=ps.map(p=>p.map(q=>({X:Math.round(M[0]*q.X+M[2]*q.Y+M[4]*SC),Y:Math.round(M[1]*q.X+M[3]*q.Y+M[5]*SC)})));if(M[0]*M[3]-M[1]*M[2]<0)o.forEach(p=>p.reverse());return o}
function flatten(parts,M,out){for(const e of parts){
 if(e.t==='radial'){for(let i=0;i<e.n;i++){const R=mul(M,rotM(i*360/e.n));if(e.items)flatten(e.items,R,out);if(e.half){flatten(e.half,R,out);flatten(e.half,mul(R,[1,0,0,-1,0,0]),out)}}}
 else if(e.t==='mirror'){flatten(e.items,M,out);flatten(e.items,mul(M,e.axis==='x'?[-1,0,0,1,0,0]:[1,0,0,-1,0,0]),out)}
 else if(e.t==='group'){let G=[e.sc||1,0,0,e.sc||1,(e.at||[0,0])[0],(e.at||[0,0])[1]];if(e.rot)G=mul(G,rotM(e.rot));flatten(e.items,mul(M,G),out)}
 else for(const r of build(e))out.push({ps:tf(CL.JS.Lighten(r.ps,6),M),s:r.s,merge:e.merge})}return out}

/* ===== the rule engine ===== */
function compose(d,minW,maxP){
 ST={minW,thick:0};
 const R=d.canvas.circle,canvas=R?[P(circ(0,0,R))]:[P([[-d.canvas.rect[0]/2,-d.canvas.rect[1]/2],[d.canvas.rect[0]/2,-d.canvas.rect[1]/2],[d.canvas.rect[0]/2,d.canvas.rect[1]/2],[-d.canvas.rect[0]/2,d.canvas.rect[1]/2]])],layers=flatten(d.parts,I,[]);
 const vis={},visL=[],covL=[];const cb=bb(canvas);
 const inCanvas=b=>R?[[b[0],b[1]],[b[2],b[1]],[b[0],b[3]],[b[2],b[3]]].every(([x,y])=>Math.hypot(x,y)<=R-.01):(b[0]>=cb[0]&&b[1]>=cb[1]&&b[2]<=cb[2]&&b[3]<=cb[3]);
 for(let k=layers.length-1;k>=0;k--){let sh=layers[k].ps;if(!sh.length)continue;let b=bb(sh);if(b[2]<cb[0]||b[0]>cb[2]||b[3]<cb[1]||b[1]>cb[3])continue;if(!inCanvas(b)){sh=inter(sh,canvas);if(!sh.length)continue;b=bb(sh)}
  const near=[];for(const c of covL)if(!(c.b[0]>b[2]||c.b[2]<b[0]||c.b[1]>b[3]||c.b[3]<b[1]))near.push(...c.ps);
  const v=near.length?diff(sh,near):sh;if(v.length)visL.push({s:layers[k].s,ps:v,m:layers[k].merge});covL.push({ps:sh,b})}
 const cov=uni(covL.flatMap(c=>c.ps));
 vis[d.ground]=[...(vis[d.ground]||[]),...diff(canvas,cov)];
 const raw=[];for(const s in vis)uni(vis[s],true).forEach(e=>raw.push({ps:exP(e),s}));
 // each part keeps its own pieces (a joint between neighbours); parts marked merge:1 fuse with touching parts of the same stone; merge:'key' fuses only parts sharing that key
 const mg={};for(const v of visL){if(v.m){const k=v.s+'|'+(v.m===1||v.m===true?'':v.m);(mg[k]=mg[k]||[]).push(...v.ps);continue}uni(v.ps,true).forEach(e=>raw.push({ps:exP(e),s:v.s}))}
 for(const k in mg){const s=k.split('|')[0];uni(mg[k],true).forEach(e=>raw.push({ps:exP(e),s}))}
 // what is left of a shape without the parts too thin to cut; square corners stay square
 const r=(minW+GI)/2*.99,ro=r*.93,MIT=CL.JoinType.jtMiter,// shrinking leaves tiny edges in some corners, which would grow back in a wrong direction
  tidy=p=>{const c=CL.Clipper.CleanPolygon(p,3);return CL.Clipper.Area(c)/CL.Clipper.Area(p)>.9?c:p},open=(ps,h=ro)=>offs(offs(ps,-h,0,MIT).map(tidy),h,0,MIT),fuse=ps=>offs(offs(ps,.008),-.008); // not uni: Clipper can hang on shapes that share edges
 // rule: a bit too thin to be a piece joins a neighbour, but only the part of it that does not stick out as a thin tongue. The rest
 // is offered to the other neighbours. What nobody can take is returned: it stays open and is filled with grout.
 const TINY=2e-3; // sq in: smaller bits are left to the grout
 function share(pieces,bits){
  const m=4*r,queue=[...bits],left=[],apart=(a,b)=>a[0]>b[2]||a[2]<b[0]||a[1]>b[3]||a[3]<b[1];
  for(const p of pieces){p.b=bb(p.ps);p.more=[]}
  const passes=(ps,h)=>{const[x0,y0,x1,y1]=h.map(v=>v*SC);for(const q of ps)for(let i=0,j=q.length-1;i<q.length;j=i++){const a=q[i],b=q[j];if((a.X>x0||b.X>x0)&&(a.X<x1||b.X<x1)&&(a.Y>y0||b.Y>y0)&&(a.Y<y1||b.Y<y1))return true}return false};
  // In a floor of hundreds of cells the bits hang together at their corners in one net across the whole floor, and every piece touches it. Then each piece
  // is only shown the part of the net near it, and what was found for a piece is kept until something close to it changes. Without that one floor took a minute.
  // Only with sure:1, so that designs judged as they are keep every corner.
  const around=b=>[b[0]-m,b[1]-m,b[2]+m,b[3]+m],square=w=>[P([[w[0],w[1]],[w[2],w[1]],[w[2],w[3]],[w[0],w[3]]])],within=(a,b)=>a[0]>=b[0]&&a[1]>=b[1]&&a[2]<=b[2]&&a[3]<=b[3];
  while(queue.length){const f=queue.pop(),fa=areaP(f);if(fa<TINY){left.push(f);continue}
   const net=d.sure&&f.reduce((n,q)=>n+q.length,0)>60,kept=f.kept||new Map(),halo=net?null:offs(f,.02,0,MIT),b=bb(f),h=halo?bb(halo):[b[0]-.02,b[1]-.02,b[2]+.02,b[3]+.02],near=[],w=around(h),box=square(w);
   for(const p of pieces){if(apart(p.b,h))continue;
    const was=kept.get(p);if(was&&was.grown===p.more.length){if(was.a>0)near.push(was);continue}
    if(!p.more.length&&!passes(p.ps,h))continue;
    const mine=around(p.b);if(net&&!passes(f,mine))continue;
    const part=net&&!within(b,mine)?inter(f,square(mine)):f;if(!part.length)continue;
    const here=[...inter(p.ps,box),...p.more.flatMap(e=>apart(e.b,w)?[]:inter(e,box))],a=areaP(inter(halo||offs(part,.02,0,MIT),here)),e={a,p,here,part,grown:p.more.length};if(net)kept.set(p,e);if(a>0)near.push(e)}
   // the one it touches most is tried first; one that only touches a corner has to wait for the second try
   near.sort((x,y)=>y.a-x.a);let best=null,gain=[],ga=TINY/2;
   for(const e of near){if(e.a<near[0].a*.1&&!f.again)break;
    if(!e.g){const sound=uni(open(fuse([...e.here,...e.part])),true).map(exP).filter(c=>areaP(inter(c,e.here))>.001).flat();e.g=sound.length?inter(sound,e.part):[];e.n=areaP(e.g)}
    if(e.n>ga*1.03){best=e.p;gain=e.g;ga=e.n;if(e.n>fa*.97)break}}
   // a bigger bit is tried once more at the end, when its neighbours have grown
   if(!best){if(fa>.005&&!f.again){f.again=true;delete f.kept;queue.unshift(f)}else left.push(f);continue}
   const n=gain.b=bb(gain),o=best.b;best.more.push(gain);best.b=[Math.min(n[0],o[0]),Math.min(n[1],o[1]),Math.max(n[2],o[2]),Math.max(n[3],o[3])];
   // Clipper can return a shape unchanged when all of it is taken away: hence a little more is taken, and the rest must really be smaller
   if(fa-ga<TINY/2)continue;const rest=diff(f,offs(gain,.002),true).map(exP);if(areaP(rest.flat())>=fa-ga/2){left.push(...rest);continue}
   if(net){const far=[...kept.values()].filter(e=>apart(around(e.p.b),n));rest.forEach((q,i)=>{q.kept=new Map(far.filter(e=>rest.every((x,j)=>j===i||!passes(x,around(e.p.b)))).map(e=>[e.p,e]))})}
   queue.push(...rest)}
  for(const p of pieces){if(p.more.length){p.ps=fuse([...p.ps,...p.more.flat()]);p.ok=false}delete p.more}
  return left}
 // rule: round fragile tips and necks (opening) on every motif piece
 let tips=0,dropped=0;const removed=[];let pieces=[];
 for(const p of raw){if(p.s===d.ground)continue;const op1=offs(offs(p.ps,-r),r);const lost=diff(p.ps,op1);const la=areaP(lost);if(la>.004){tips++;removed.push(...lost)}
  uni(op1,true).forEach(e=>{const ps=exP(e);if(areaP(ps)<.05){dropped++;removed.push(...ps);return}pieces.push({ps,s:p.s})})}
 // ground fills the rest; what is too thin of it goes to the neighbours, as far as they stay sound
 // Clipper can lose a whole piece when it joins hundreds that share edges, and the ground would then be laid over it. A design that asks for it with sure:1
 // has its pieces taken off in a few rounds of pieces that lie apart and share no edge, and is looked at afterwards: a piece that still
 // has ground on it is taken off once more by itself, and if that does not help all of them are, one by one, which is slow. Only with sure:1, because it moves edges a little in designs that were judged as they are.
 let bare;if(!d.sure)bare=diff(canvas,uni(pieces.flatMap(p=>p.ps)),true).map(exP);
 else{const rounds=[],off=(a,b)=>a[0]>b[2]+.01||a[2]<b[0]-.01||a[1]>b[3]+.01||a[3]<b[1]-.01;for(const p of pieces){const b=bb(p.ps),g=rounds.find(g=>g.every(q=>off(q.b,b)));g?g.push({b,ps:p.ps}):rounds.push([{b,ps:p.ps}])}
  const sets=rounds.map(g=>g.flatMap(q=>q.ps));let rest=canvas;for(const g of sets)rest=diff(rest,g);
  // rounding alone leaves a hair along every edge, so each piece is judged by itself
  // ... and against the ground in its own part of the floor only: held against all of it, each piece costs as much as the whole floor
  const T=12,cr0=(x,y,X,Y)=>[P([[x,y],[X,y],[X,Y],[x,Y]])],under=()=>{const out=new Set(),[x0,y0,x1,y1]=bb(canvas),got=new Map();
   for(let y=y0;y<y1;y+=T){const row=inter(rest,cr0(x0-1,y,x1+1,y+T));for(let x=x0;x<x1;x+=T){const t=inter(row,cr0(x,y,x+T,y+T));if(!t.length)continue;
    for(const g of rounds)for(const q of g){if(q.b[0]>=x+T||q.b[2]<=x||q.b[1]>=y+T||q.b[3]<=y)continue;const a=(got.get(q)||0)+areaP(inter(t,q.ps));got.set(q,a);if(a>.004)out.add(q)}}}
   return[...out]};let lost=under();
  if(lost.length){for(const q of lost)rest=diff(rest,q.ps);lost=under()}
  if(lost.length){rest=canvas;for(const p of pieces)rest=diff(rest,p.ps)}
  bare=uni(rest,true).map(exP)}
 let ground=bare.map(ps=>({ps,s:d.ground}));let merged=0;const absorbed=[],keep=[],bits=[];
 for(const g of ground){if(areaP(g.ps)<=.15||thin(g.ps,minW)){bits.push(g.ps);continue}
  let op2=open(g.ps);
  // a crumb can grow back past its own outline, over the piece beside it: such a crumb is no piece, and the neighbours share it
  const over=!d.sure?[]:uni(op2,true).map(exP).filter(c=>areaP(c)<.5&&areaP(diff(c,g.ps))>TINY);if(over.length)op2=diff(op2,over.flat());
  uni(op2,true).forEach(e=>keep.push({ps:exP(e),s:d.ground}));diff(g.ps,op2,true).forEach(e=>bits.push(exP(e)))}
 for(const b of bits)if(areaP(b)>.02){merged++;absorbed.push(...b)}
 pieces=[...keep,...pieces];let gaps=share(pieces,bits);
 // rule: split pieces bigger than the handling limit with seams
 let seams=0;const big=ps=>{const[a,b,c,e]=bb(ps);return Math.max(c-a,e-b)>maxP};
 // a seam has to reach right across, and a big ground has to be halved more often. Up to 120 in corner to corner this changes nothing
 const reach=Math.max(60,Math.hypot(cb[2]-cb[0],cb[3]-cb[1])),most=6+Math.ceil(2*Math.log2(Math.max(1,reach/120)));
 function cut(ps,depth){if(!big(ps)||depth>most)return[ps];const[a,b,c,e]=bb(ps),mx=(a+c)/2,my=(b+e)/2;let ang;
  if(d.seams==='radial'){const m=Math.hypot(mx,my);ang=m<1?0:Math.atan2(my,mx)}else ang=(c-a)>(e-b)?Math.PI/2:0;
  const ux=Math.cos(ang),uy=Math.sin(ang),nx=-uy,ny=ux,F=reach;
  const tryCut=sh=>{const ox=(d.seams==='radial'?0:mx)+nx*sh,oy=(d.seams==='radial'?0:my)+ny*sh;
   const h1=P([[ox-ux*F,oy-uy*F],[ox+ux*F,oy+uy*F],[ox+ux*F+nx*F,oy+uy*F+ny*F],[ox-ux*F+nx*F,oy-uy*F+ny*F]]),h2=P([[ox-ux*F,oy-uy*F],[ox+ux*F,oy+uy*F],[ox+ux*F-nx*F,oy+uy*F-ny*F],[ox-ux*F-nx*F,oy-uy*F-ny*F]]);
   return[...inter(ps,[h1],true),...inter(ps,[h2],true)].map(exP)};
  // seams 'clear', for murals: a seam also keeps off the leaves and petals it would only graze: the thin ground left between them would be a flat bump on the leaf
  let parts=null,least=1e9;const roomy=d.seams==='clear';
  for(const sh of d.seams==='radial'?[0]:roomy?[0,.6,-.6,1.2,-1.2,1.9,-1.9,2.7,-2.7,3.4,-3.4]:[0,.6,-.6,1.2,-1.2,1.9,-1.9,2.7,-2.7]){const c=tryCut(sh);if(c.length<2)continue;
   if(c.every(q=>areaP(q)>.35&&!thin(q,minW*1.2))){if(!roomy){parts=c;break}const bump=c.reduce((n,q)=>n+areaP(diff(q,open(q))),0);if(bump<least){least=bump;parts=c}if(bump<.02)break}else if(!parts)parts=c}
  if(!parts||parts.length<2)return[ps];
  // any sliver a seam still leaves goes back to the biggest neighbouring part
  const good=parts.filter(q=>areaP(q)>.35&&!thin(q,minW*1.2)),bad=parts.filter(q=>!good.includes(q));
  if(good.length&&bad.length){for(const q of bad){const halo=offs(q,.05,0,CL.JoinType.jtMiter);let bi=0,ba=-1;good.forEach((g,i)=>{const a=areaP(inter(halo,g));if(a>ba){ba=a;bi=i}});good[bi]=uni([...good[bi],...q])}parts=good}
  if(parts.length<2)return[ps];seams++;return parts.flatMap(q=>cut(q,depth+1))}
 pieces=pieces.flatMap(p=>cut(p.ps,0).map(ps=>({ps,s:p.s})));
 // a seam that meets an edge at a sharp angle leaves a point: the piece beside it takes that
 for(let k=0;k<6;k++){const points=[];pieces=pieces.flatMap(p=>{if(p.ok)return[p];const o=open(p.ps),l=diff(p.ps,o,true).map(exP).filter(b=>areaP(b)>TINY);if(!l.length){p.ok=true;return[p]}const parts=uni(diff(p.ps,l.flat()),true).map(exP);points.push(...l);return parts.map(ps=>({ps,s:p.s}))});
  if(!points.length)break;gaps.push(...share(pieces,points))}
 // rule: open every joint to 1/32 in
 const fin=[];for(const p of pieces)offs(p.ps,-GI/2,true,CL.JoinType.jtMiter).forEach(e=>{let ps=CL.JS.Lighten(exP(e),4);if(areaP(ps)<.03)return;
  // a last sharp point the size of a joint is blunted; anything bigger stays and is reported
  const tips=diff(ps,open(ps,minW*.46),true).map(exP).filter(b=>{const a=areaP(b);return a>TINY&&a<.01});if(tips.length){const cut=uni(diff(ps,tips.flat()),true).map(exP);if(cut.length===1)ps=cut[0]}
  fin.push({ps,s:p.s,area:areaP(ps),fragile:thin(ps,minW*.9)})});
 fin.forEach(p=>{if(p.area>1.2)p.lp=inside(p.ps);else{const b=bb(p.ps);p.lp=[(b[0]+b[2])/2,(b[1]+b[3])/2]}p.rr=Math.hypot(...p.lp);p.t=(Math.atan2(p.lp[1],p.lp[0])+2*Math.PI)%(2*Math.PI)});
 fin.sort((a,b)=>Math.round(a.rr*2)-Math.round(b.rr*2)||a.t-b.t);fin.forEach((p,i)=>p.id='P'+String(i+1).padStart(3,'0'));
 // spots nobody could take that show as more than a joint: over 1/8 in across
 const spots=gaps.length?offs(offs(gaps.flat(),-.0625),.0625,true).length:0;
 return{raw,pieces:fin,fixes:{thick:ST.thick,tips,dropped,merged,seams,spots},gaps:uni(gaps.flat()),removed:uni(removed),absorbed:uni(absorbed),layers:layers.length}}

function filt(id,m,seed){const band=m.sp?'0 0 0 0 0 0 0 0 .9 0':'0 0 0 0 0 0 0 0 0 0 .95 0 0 0 0 0 0 0 0 0 0';
 return`<filter id="f-${id}" filterUnits="userSpaceOnUse" x="-16" y="-16" width="32" height="32" color-interpolation-filters="sRGB"><feTurbulence type="${m.sp?'turbulence':'fractalNoise'}" baseFrequency="${(m.sp?m.f:m.f*2.4).toFixed(3)} ${(m.sp?m.f*1.6:m.f*1.6).toFixed(3)}" numOctaves="${m.sp?2:4}" seed="${seed}" result="t"/><feColorMatrix in="t" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0"/><feComponentTransfer result="b"><feFuncA type="table" tableValues="${band}"/></feComponentTransfer><feFlood flood-color="${m.v}" flood-opacity="${m.o}"/><feComposite in2="b" operator="in"/><feComposite in2="SourceAlpha" operator="in" result="vm"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="vm"/></feMerge></filter>`}



/** The shapes of some parts as they are drawn, before any shop rule, the lowest first. */
const draw = parts => { ST = { minW: .02 - GI, thick: 0 }; return flatten(parts, I, []); };
return { compose, draw };
}
