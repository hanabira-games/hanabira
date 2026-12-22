/* Hanabira · Experiment „Atmosphäre-Modus“: mehrere Plättchen im Stil des Titelbilds, nahtlos aneinander,
   mit starkem LOD (Gras, Blüten, Details nach Kameraabstand). Unabhängig vom Spiel; die Bausteine stammen aus cover.js.
   Parameter: ?n=Anzahl Plättchen, ?q=low|high, ?shot=1, ?step=1, ?cam=az,el,d,x,z, ?nodof, ?nofog, ?grass=Halme je Plättchen */
import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {TexturePass} from 'three/addons/postprocessing/TexturePass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {Water} from 'three/addons/objects/Water.js';
import {mergeGeometries,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';

const Q=new URLSearchParams(location.search), STUDIO=Q.has('studio'), SHOT=Q.has('shot'), V3=THREE.Vector3, CTY=+Q.get('ty')||0;/* ty: Testansicht, Kameraziel anheben (z. B. Drache) */
let GAME=null;try{if(Q.has('game')&&parent!==window&&parent.HBAtmos)GAME=parent.HBAtmos.HB}catch(e){}
/* Stufe: m = Mobil (sparsamer Aufbau), s = Geschwindigkeit, q = Qualität; ohne Wahl Mobil auf Touch-Geräten, sonst Qualität */
const perfSel=()=>GAME?GAME.settings.aPerf||'':Q.get('perf')||'',wantLow=()=>{const v=perfSel();return v==='m'||(!v&&matchMedia('(pointer:coarse)').matches)};
const LOW=Q.get('q')==='low'||(Q.get('q')!=='high'&&wantLow());

/* ---------- Zufall und Rauschen ---------- */
function rng(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function h2(x,y,p){if(p){x=((x%p)+p)%p;y=((y%p)+p)%p}let n=Math.imul(x|0,374761393)+Math.imul(y|0,668265263);n=Math.imul(n^n>>>13,1274126177);return((n^n>>>16)>>>0)/4294967296}
function vnoise(x,y,p){const xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi,u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf);
  const a=h2(xi,yi,p),b=h2(xi+1,yi,p),c=h2(xi,yi+1,p),d=h2(xi+1,yi+1,p);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v}
function fbm(x,y,o=4,p=0){let s=0,a=.5,f=1;for(let i=0;i<o;i++){s+=a*vnoise(x*f+i*17.3,y*f+i*9.1,p?p*f:0);a*=.5;f*=2}return s/(1-Math.pow(.5,o))}
const sstep=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}, mix=(a,b,t)=>a+(b-a)*t, clamp=(x,a,b)=>Math.min(b,Math.max(a,x));

/* ---------- Texturen ---------- */
function dataTex(size,fn,{srgb=false,repeat=true}={}){const d=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){const c=fn(x/size,y/size,x,y),i=(y*size+x)*4;d[i]=c[0];d[i+1]=c[1];d[i+2]=c[2];d[i+3]=c[3]==null?255:c[3]}
  const t=new THREE.DataTexture(d,size,size,THREE.RGBAFormat);if(repeat)t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;
  t.generateMipmaps=true;t.anisotropy=8;if(srgb)t.colorSpace=THREE.SRGBColorSpace;t.needsUpdate=true;return t}
function canvasTex(size,draw,{fill=[255,225,235],srgb=true,repeat=false}={}){const c=document.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d');draw(g,size);
  const im=g.getImageData(0,0,size,size).data;return dataTex(size,(u,v,x,y)=>{const i=((size-1-y)*size+x)*4,a=im[i+3];return a<6?[fill[0],fill[1],fill[2],0]:[im[i],im[i+1],im[i+2],a]},{srgb,repeat})}
const TS=LOW?256:512;
const tNoise=dataTex(TS,(u,v)=>{const n=fbm(u*8,v*8,5,8),m=fbm(u*32+5,v*32,3,32),g=clamp(150+n*90+m*40-45,0,255);return[g,g,g]});
const tGrit=dataTex(TS,(u,v)=>{const n=fbm(u*24,v*24,4,24),s=Math.pow(vnoise(u*96,v*96,96),3),g=clamp(120+n*100+s*90,0,255);return[g,g,g]});
const hW=(u,v)=>fbm(u*6,v*6,4,6)+.35*fbm(u*18+3,v*18,3,18);
/* Wellenhöhe einmal je Texel vorrechnen und für die Steigung die Nachbarn nachschlagen (u±1/TS ist genau der Nachbartexel, die Textur ist kachelbar): viermal weniger hW-Aufrufe */
const tWaterN=(()=>{const H=new Float64Array(TS*TS);for(let y=0;y<TS;y++)for(let x=0;x<TS;x++)H[y*TS+x]=hW(x/TS,y/TS);const hv=(x,y)=>H[((y+TS)%TS)*TS+(x+TS)%TS];
  return dataTex(TS,(u,v,x,y)=>{const hx=(hv(x+1,y)-hv(x-1,y)),hy=(hv(x,y+1)-hv(x,y-1)),k=TS*.09;const n=new V3(-hx*k,-hy*k,1).normalize();return[(n.x*.5+.5)*255,(n.y*.5+.5)*255,(n.z*.5+.5)*255]})})();
const tWood=dataTex(TS,(u,v)=>{const pl=u*6,pi=Math.floor(pl),pf=pl-pi,gap=Math.min(pf,1-pf)<.03?.45:1,b=.72+.36*h2(pi,7,6),
  gr=fbm(u*60+pi*3.7,v*5,4,0),kn=Math.pow(vnoise(u*12+pi,v*3,0),6)*.5,g=clamp((b*(.62+.5*gr)-kn)*gap,0,1.2);return[g*200,g*200,g*200]});
const tThatch=dataTex(TS,(u,v)=>{const s=fbm(u*90,v*5,4,0),l=vnoise(u*3,v*14,0),band=.85+.15*Math.sin(v*40+fbm(u*6,v*2)*4),g=clamp((.45+.6*s)*(.8+.3*l)*band,0,1.2);return[g*210,g*210,g*210]});
const tTile=dataTex(TS,(u,v)=>{const r=(v*14)%1,sh=r<.1?.5:r<.2?.8:1,n=.85+.3*fbm(u*30,v*30,3,30);const g=clamp(sh*n,0,1.2);return[g*210,g*210,g*210]});
const tStreak=dataTex(256,(u,v)=>{const s=fbm(u*40,v*3,4,0),t=Math.pow(clamp(s*1.6-.25,0,1),1.6),g=t*255;return[255,255,255,g]},{});
const tPuff=dataTex(256,(u,v)=>{const dx=u-.5,dy=v-.5,r=Math.sqrt(dx*dx+dy*dy)*2,n=fbm(u*5+2,v*5,5),a=clamp((1-r)*2.3-(1-n)*1.5,0,1),k=clamp((v-.25)*1.6+(n-.5)*.8,0,1);
  return[mix(168,255,k),mix(160,248,k),mix(212,240,k),Math.pow(a,.9)*255]},{repeat:false});
function flower(g,x,y,r,rot,tone){g.save();g.translate(x,y);g.rotate(rot);for(let i=0;i<5;i++){g.rotate(Math.PI*2/5);const gr=g.createRadialGradient(0,-r*.2,r*.05,0,-r*.55,r*.75);
    gr.addColorStop(0,`rgb(${246-tone*20},${165-tone*30},${190-tone*20})`);gr.addColorStop(.4,`rgb(255,${228-tone*30},${238-tone*22})`);gr.addColorStop(1,`rgb(255,${248-tone*24},${251-tone*16})`);g.fillStyle=gr;
    g.beginPath();g.moveTo(0,0);g.bezierCurveTo(-r*.62,-r*.35,-r*.5,-r*1.02,-r*.1,-r*.98);g.lineTo(0,-r*.86);g.lineTo(r*.1,-r*.98);g.bezierCurveTo(r*.5,-r*1.02,r*.62,-r*.35,0,0);g.fill()}
  g.fillStyle='rgba(190,60,110,.9)';g.beginPath();g.arc(0,0,r*.12,0,7);g.fill();g.fillStyle='rgba(255,226,150,.95)';for(let i=0;i<7;i++){const a=i*.9;g.beginPath();g.arc(Math.cos(a)*r*.24,Math.sin(a)*r*.24,r*.035,0,7);g.fill()}g.restore()}
const tBlossom=canvasTex(512,(g,s)=>{const r=rng(11);for(let i=0;i<13;i++){const a=i*2.4,d=i?Math.sqrt(i/13)*s*.36:0;flower(g,s/2+Math.cos(a)*d,s/2+Math.sin(a)*d,s*(.115+.05*r()),r()*7,r()*.9)}});
const tPetal=canvasTex(64,(g,s)=>{const gr=g.createLinearGradient(0,s,0,0);gr.addColorStop(0,'#f7a9c4');gr.addColorStop(1,'#fff0f5');g.fillStyle=gr;g.beginPath();g.moveTo(s/2,s*.96);g.bezierCurveTo(s*.02,s*.6,s*.15,s*.05,s*.44,s*.06);g.lineTo(s/2,s*.16);g.lineTo(s*.56,s*.06);g.bezierCurveTo(s*.85,s*.05,s*.98,s*.6,s/2,s*.96);g.fill()});


/* ---------- Brett: Sechsecke mit sechs Kanten (S Sakura, R Reis, D Dorf, Z Zen, W Wasser, P Weg) ---------- */
const R=10,A=R*Math.sqrt(3)/2,WL=-.2;
const DIR=[0,1,2,3,4,5].map(i=>[Math.cos(i*Math.PI/3),Math.sin(i*Math.PI/3)]),NB=[[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]];
const TILES=new Map(),key=(q,r)=>q+','+r,TI={S:0,R:1,D:2,Z:3,W:4,P:4,M:4};
const hexDl=(x,z)=>Math.min(A-Math.abs(x),(R-Math.abs(x)/Math.sqrt(3)-Math.abs(z))*.8660254);
function addTile(q,r,e,id){const x=2*A*(q+r*.5),z=2*A*r*.8660254,rr=rng(id*977+13),ty=e.map(c=>TI[c]??4),cnt=[0,0,0,0,0];ty.forEach(i=>cnt[i]++);
  const t={q,r,e,id,x,z,ty,ct:cnt.indexOf(Math.max(...cnt)),riv:[],path:[],bridge:null,pond:null,pads:[],houses:[]};
  const we=[];e.forEach((c,i)=>{if(c==='W')we.push(i)});const mid=i=>[DIR[i][0]*A,DIR[i][1]*A],cx=(rr()-.5)*2.4,cz=(rr()-.5)*2.4;
  if(we.length===2){const a=mid(we[0]),b=mid(we[1]),p=[];for(let k=0;k<=24;k++){const s=k/24,u=1-s;p.push([u*u*a[0]+2*u*s*cx+s*s*b[0],u*u*a[1]+2*u*s*cz+s*s*b[1]])}t.riv.push(p)}
  else if(we.length){for(const i of we){const a=mid(i),p=[];for(let k=0;k<=12;k++){const s=k/12;p.push([mix(a[0],cx*.5,s),mix(a[1],cz*.5,s)])}t.riv.push(p)}t.pond={x:cx*.5,z:cz*.5,r:we.length===1?2.7:2}}
  /* Pfad: wie der Fluss von Kantenmitte zu Kantenmitte; wo er den Fluss kreuzt, steht eine Brücke */
  {const pe=[];e.forEach((c,i)=>{if(c==='P')pe.push(i)});const px=we.length?-cx*.5:(rr()-.5)*3,pz=we.length?-cz*.5:(rr()-.5)*3;
    if(pe.length===2){const a=mid(pe[0]),b=mid(pe[1]),p=[];for(let k=0;k<=24;k++){const s=k/24,u=1-s;p.push([u*u*a[0]+2*u*s*px+s*s*b[0],u*u*a[1]+2*u*s*pz+s*s*b[1]])}t.path.push(p)}
    else for(const i of pe){const a=mid(i),p=[];for(let k=0;k<=12;k++){const s=k/12;p.push([mix(a[0],px*.5,s),mix(a[1],pz*.5,s)])}t.path.push(p)}
    if(pe.length===1)t.pend=[px*.5,pz*.5];
    out:for(const a of t.path)for(const b of t.riv)for(let i=0;i<a.length-1;i++)for(let j=0;j<b.length-1;j++){const x1=a[i][0],z1=a[i][1],dx=a[i+1][0]-x1,dz=a[i+1][1]-z1,x3=b[j][0],z3=b[j][1],ex=b[j+1][0]-x3,ez=b[j+1][1]-z3,den=dx*ez-dz*ex;if(Math.abs(den)<1e-9)continue;
      const u=((x3-x1)*ez-(z3-z1)*ex)/den,v=((x3-x1)*dz-(z3-z1)*dx)/den;if(u<0||u>1||v<0||v>1)continue;const l=Math.hypot(dx,dz),sn=Math.abs(den)/(l*Math.hypot(ex,ez));t.bridge={lx:x1+dx*u,lz:z1+dz*u,dx:dx/l,dz:dz/l,len:Math.min(9,5.2/Math.max(.3,sn))};break out}}
  /* Häuser: in Dorf-Sektoren, mit Abstand zum Fluss, zur Mitte gewandt */
  const dd=[];e.forEach((c,i)=>{if(c==='D'){dd.push([i,5.6])}});if(t.ct===2&&cnt[2]>=3)dd.push([rr()*6,.6]);
  for(const[i,rad]of dd){if(t.houses.length>=4)break;const a=i*Math.PI/3+(rr()-.5)*.3,lx=Math.cos(a)*rad,lz=Math.sin(a)*rad;if(t.riv.length&&riverD(t,lx,lz)<3.6)continue;if(t.path.length&&polyD(t.path,lx,lz)<3)continue;
    if(t.houses.some(h=>Math.hypot(h.lx-lx,h.lz-lz)<6.2))continue;const k=rr(),v=k<.34?0:k<.72?1:2;t.houses.push({lx,lz,v,ry:Math.atan2(-lx,-lz)+(rr()-.5)*.9+(rad<2?rr()*6:0),seed:Math.floor(rr()*1e6)})}
  TILES.set(key(q,r),t);return t}
function polyD(list,lx,lz){let m=1e9;for(const p of list)for(let i=0;i<p.length-1;i++){const ax=p[i][0],az=p[i][1],dx=p[i+1][0]-ax,dz=p[i+1][1]-az,s=clamp(((lx-ax)*dx+(lz-az)*dz)/(dx*dx+dz*dz),0,1),d=Math.hypot(lx-ax-dx*s,lz-az-dz*s);if(d<m)m=d}return m}
function pads(t){for(const h of t.houses){const x=t.x+h.lx,z=t.z+h.lz;h.x=x;h.z=z;t.pads.push({x,z,r:h.v>=2?1.9:2.8,y:baseH(x,z)*.4+.47})}trails(t)}
/* Trampelpfade im Dorf: von Haustür zu Haustür, von dort zu jeder Dorfkante (der Nachbar läuft auf denselben Punkt zu, so geht der Pfad nahtlos weiter)
   und zu einem angrenzenden Gebiet, wo er im Gras ausläuft. Jeder Pfad ist eine Bézierkurve, deren Bogen den Häusern und dem Fluss ausweicht */
const NODORF=Q.has('nodorf');
function trails(t){t.trail=[];if(Q.has('notrail'))return;const H=t.houses,HW=[4.4,3.5,2.3,2],HD=[3,2.7,2,1.7],hr=h=>Math.max(HW[h.v],HD[h.v])*.5+.45,dEdge=[];t.e.forEach((c,i)=>{if(c==='D')dEdge.push(i)});
  if(!H.length&&dEdge.length<2)return;const r=rng(t.id*311+9),doors=H.map(h=>{const f=HD[h.v]*.5+.95;return[h.lx+Math.sin(h.ry)*f,h.lz+Math.cos(h.ry)*f]});
  const route=(a,b,w,fade)=>{const mx=(a[0]+b[0])/2,mz=(a[1]+b[1])/2,dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1,nx=-dz/l,nz=dx/l;let best=null,bs=-1e9;
    for(const k of[0,1.2,-1.2,2.4,-2.4,3.6,-3.6,5,-5]){const cx=mx+nx*k+(r()-.5)*.6,cz=mz+nz*k+(r()-.5)*.6,p=[];let cl=9,pen=0;
      for(let i=0;i<=16;i++){const s=i/16,u=1-s,x=u*u*a[0]+2*u*s*cx+s*s*b[0],z=u*u*a[1]+2*u*s*cz+s*s*b[1];p.push([x,z]);if(s<.08||s>.92)continue;
        for(const h of H)cl=Math.min(cl,Math.hypot(x-h.lx,z-h.lz)-hr(h));if(t.riv.length&&riverD(t,x,z)<2.3)pen+=2;if(hexDl(x,z)<.4&&s<.85)pen+=1}
      const sc=Math.min(cl,1.1)*4-Math.abs(k)*.18-pen;if(sc>bs){bs=sc;best=p}}
    let L=0;const cum=[0];for(let i=1;i<best.length;i++){L+=Math.hypot(best[i][0]-best[i-1][0],best[i][1]-best[i-1][1]);cum.push(L)}t.trail.push({p:best,cum,L,w,f:fade})};
  /* Häuser untereinander: kürzeste Verbindungen (Prim) */
  if(doors.length>1){const inT=[0];while(inT.length<doors.length){let bd=1e9,bi=-1,bj=-1;for(const i of inT)for(let j=0;j<doors.length;j++){if(inT.includes(j))continue;const d=Math.hypot(doors[i][0]-doors[j][0],doors[i][1]-doors[j][1]);if(d<bd){bd=d;bi=i;bj=j}}inT.push(bj);route(doors[bi],doors[bj],.74,false)}}
  /* zu jeder Dorfkante: ein fester Punkt auf der Kante, seitlich der Mitte (die Seite hängt nur von der Weltlage ab, beide Nachbarn wählen dieselbe) */
  const ePts=dEdge.map(i=>{const mx=DIR[i][0]*A,mz=DIR[i][1]*A;let tx=-DIR[i][1],tz=DIR[i][0];if(tx<-1e-6||(Math.abs(tx)<1e-6&&tz<0)){tx=-tx;tz=-tz}
    const wx=Math.round((t.x+mx)*2),wz=Math.round((t.z+mz)*2),sd=rng(wx*7919+wz*104729+3)()<.5?-1:1;return[mx+tx*2.5*sd+DIR[i][0]*.3,mz+tz*2.5*sd+DIR[i][1]*.3]});
  if(doors.length)for(const e of ePts){let bd=1e9,b=null;for(const d of doors){const dd=Math.hypot(d[0]-e[0],d[1]-e[1]);if(dd<bd){bd=dd;b=d}}route(b,e,.7,false)}
  else for(let i=1;i<ePts.length;i++)route(ePts[i-1],ePts[i],.7,false);
  /* hinaus in ein Nachbargebiet (Reisfeld, Wiese, Wald, Zengarten): läuft dort im Gras aus */
  if(doors.length){const pref={R:4,S:2,M:2,P:2,Z:1};let best=null,bs=-1e9;t.e.forEach((c,i)=>{if(!pref[c])return;const ex=DIR[i][0]*7.6,ez=DIR[i][1]*7.6;if(t.riv.length&&riverD(t,ex,ez)<3)return;let bd=1e9,b=null;for(const d of doors){const dd=Math.hypot(d[0]-ex,d[1]-ez);if(dd<bd){bd=dd;b=d}}const sc=pref[c]-bd*.25+r()*.5;if(sc>bs){bs=sc;best=[b,[ex,ez]]}});
    if(best)route(best[0],best[1],.62,true)}}
/* wie stark der Boden an einer Stelle Erde/Kies statt Gras ist (0 … 1): Pfade, Hofplatz um die Häuser, lichte Stellen im Dorf */
let ET=0;/* ET: Anteil Trampelpfad an dieser Stelle (heller, festgetretener Boden) */
/* Schnellwege mit gleichem Ergebnis: Pfade, deren Umriss weiter als 1.6 entfernt liegt, und Häuser außerhalb des größtmöglichen Radius
   werden übersprungen; das Rauschen n/n2 entsteht erst, wenn es gebraucht wird (fbm liefert Werte von 0 bis 1) */
function earthV(t,lx,lz,x,z,wD){ET=0;if(NODORF)return 0;let e=0,n=-1,n2=0;const N=()=>{if(n<0){n=fbm(x*.9+21,z*.9,2);n2=fbm(x*2.6-7,z*2.6,2)}};
  for(const tr of t.trail){const p=tr.p,bb=tr.bb||(tr.bb=p.reduce((b,q)=>[Math.min(b[0],q[0]),Math.min(b[1],q[1]),Math.max(b[2],q[0]),Math.max(b[3],q[1])],[1e9,1e9,-1e9,-1e9]));if(lx<bb[0]-1.65||lx>bb[2]+1.65||lz<bb[1]-1.65||lz>bb[3]+1.65)continue;let m=1e9,ms=0;for(let i=0;i<p.length-1;i++){const ax=p[i][0],az=p[i][1],dx=p[i+1][0]-ax,dz=p[i+1][1]-az,s=clamp(((lx-ax)*dx+(lz-az)*dz)/(dx*dx+dz*dz),0,1),d=Math.hypot(lx-ax-dx*s,lz-az-dz*s);if(d<m){m=d;ms=tr.cum[i]+s*(tr.cum[i+1]-tr.cum[i])}}
    if(m>1.6)continue;N();const w=tr.w*(.7+.4*n+.35*n2);let v=sstep(w,w*.3,m);if(tr.f)v*=sstep(tr.L,tr.L*.7,ms)*.9;if(v>e)e=v;if(v>ET)ET=v}
  for(const h of t.houses){if(Math.hypot(lx-h.lx,lz-h.lz)>=[2.2,1.75,1.15,1][h.v]+2.6)continue;N();const rr=[2.2,1.75,1.15,1][h.v]+.75+1.3*(n-.4)+.4*(n2-.5),d=Math.hypot(lx-h.lx,lz-h.lz);if(d<rr+.8){const v=sstep(rr+.8,rr-.5,d)*.85;if(v>e)e=v}}
  if(wD>.1){N();const v=sstep(.15,.85,wD)*(.5+.32*sstep(.4,.68,fbm(x*.4+11,z*.4-3,2))+.15*n2);if(v>e)e=v}
  return e}

function riverD(t,lx,lz){let m=1e9;for(const p of t.riv)for(let i=0;i<p.length-1;i++){const ax=p[i][0],az=p[i][1],dx=p[i+1][0]-ax,dz=p[i+1][1]-az,s=clamp(((lx-ax)*dx+(lz-az)*dz)/(dx*dx+dz*dz),0,1),d=Math.hypot(lx-ax-dx*s,lz-az-dz*s);if(d<m)m=d}
  if(t.pond)m=Math.min(m,Math.hypot(lx-t.pond.x,lz-t.pond.z)-(t.pond.r-1.2));if(t.bay)for(const b of t.bay){const ux=lx-b.x,uz=lz-b.z;m=Math.min(m,Math.hypot(ux,uz)-(b.r-1.2+.3*Math.sin(3*Math.atan2(uz,ux)+b.p)))}return m}
let lastT=null;
/* Untergrenze eines Abstandsfelds je Rasterzelle: exakter Wert in der Zellmitte minus halbe Zelldiagonale (Abstände zu Linien ändern sich höchstens so schnell wie der Weg).
   Liegt die Untergrenze über der Schwelle, die an einer Stelle zählt, entfällt die teure Rechnung, das Ergebnis bleibt gleich */
function lbG(f){const G=32,cw=2*A/G,ch=2*R/G,hd=Math.hypot(cw,ch)/2+1e-6,v=new Float64Array(G*G);for(let j=0;j<G;j++)for(let i=0;i<G;i++)v[j*G+i]=f(-A+(i+.5)*cw,-R+(j+.5)*ch)-hd;
  return(lx,lz)=>{let i=Math.floor((lx+A)/cw),j=Math.floor((lz+R)/ch);i=i<0?0:i>=G?G-1:i;j=j<0?0:j>=G?G-1:j;return v[j*G+i]}}
/* Punkte genau auf der Kante gehören zum zuletzt benutzten Plättchen. Ohne die kleine Toleranz fielen sie durch Rundungsfehler mal ins Nachbarfeld;
   war das noch leer, galt dort die Grundhöhe statt des Flussbetts, und Rand und Gelände ragten später als Splitter aus dem Fluss */
function tileAt(x,z){if(lastT&&hexDl(x-lastT.x,z-lastT.z)>=-1e-6)return lastT;const rf=z/(1.5*R),qf=x/(2*A)-rf/2,sf=-qf-rf;let q=Math.round(qf),r=Math.round(rf),s=Math.round(sf);
  const dq=Math.abs(q-qf),dr=Math.abs(r-rf),ds=Math.abs(s-sf);if(dq>dr&&dq>ds)q=-r-s;else if(dr>ds)r=-q-s;const t=TILES.get(key(q,r))||null;if(t)lastT=t;return t}
const WT=new Float32Array(5);
function weights(t,lx,lz,x,z){const r=Math.hypot(lx,lz),hd=hexDl(lx,lz),ang=Math.atan2(lz,lx)+(fbm(x*.3+5,z*.3,2)-.5)*.9*sstep(0,3,hd)*sstep(0,3,r);
  WT.fill(0);let sum=0;for(let i=0;i<6;i++){let da=((ang-i*1.0471976)%6.2831853+6.2831853)%6.2831853;if(da>3.1415927)da=6.2831853-da;const k=sstep(.66,.38,da);if(k>0){WT[t.ty[i]]+=k;sum+=k}}
  const wc=t.full?sstep(.8,2.1,hd):t.hill?sstep(8.3,6.3,r):t.cloud?sstep(5.2,3.8,r):sstep(3.2,1.2,r);for(let i=0;i<5;i++)WT[i]=WT[i]/sum*(1-wc)+(i===t.ct?wc:0);if(t.mead&&t.path.length){const m=sstep(3.7,2.3,polyD(t.path,lx,lz)+(fbm(x*.4,z*.4+3,2)-.5)*1.2);for(let i=0;i<5;i++)WT[i]=WT[i]*(1-m)+(i===4?m:0)}return WT}
function baseH(x,z){return .55+(fbm(x*.05+3,z*.05+7,3)-.5)*1.3+(fbm(x*.33,z*.33+2,3)-.5)*.22}
function paddyE(x,z){const u=(x*.94+z*.34)/2.7,v=(z*.94-x*.34)/2.7,fu=u-Math.floor(u),fv=v-Math.floor(v);return Math.min(fu,1-fu,fv,1-fv)*2.7}
function height(x,z){const t=tileAt(x,z),b=baseH(x,z);if(!t)return b;const lx=x-t.x,lz=z-t.z,hd=hexDl(lx,lz),bf=sstep(0,1.7,hd),w=weights(t,lx,lz,x,z),wS=w[0],wR=w[1],wD=w[2],wZ=w[3];let h=b;
  if(wS>0)h+=wS*bf*sstep(.8,5.5,hd)*fbm(x*.17+9,z*.17+1,3)*3.4;
  if(wD>0)h=mix(h,b*.4+.42,wD*bf);
  if(wZ>0)h=mix(h,.6,wZ*bf);
  if(wR>0)h=mix(h,mix(WL-.13,WL+.22,sstep(.34,.14,paddyE(x,z))),wR*sstep(.3,1.5,hd));
  if(t.hill){const r=Math.hypot(lx,lz);h+=4.6*sstep(7.7,1.6,r)*(.92+.16*fbm(x*.4,z*.4+2,2))}
  for(const p of t.pads){const k=sstep(p.r+1.3,p.r*.7,Math.hypot(x-p.x,z-p.z));if(k>0)h=mix(h,p.y,k)}
  /* Pfad: Erhebungen werden zum Weg hin auf ein Viertel abgesenkt, so entstehen Böschungen links und rechts statt einer Klippe quer über den Weg */
  if(t.path.length){const d=polyD(t.path,lx,lz);if(d<3&&h>b)h=mix(h,b+(h-b)*.25,sstep(3,1.15,d));if(d<1.6)h=mix(h,Math.max(h,WL+.32)-.04,sstep(1.6,.8,d))}
  if(t.riv.length){const d=riverD(t,lx,lz);if(d<3.4){const wv=1.2+(fbm(x*1.7,z*1.7,2)-.5)*.5,tt=sstep(wv-.35,wv+1.25,d),bed=-.95+.3*fbm(x*2,z*2+4,3)+.25*sstep(0,wv,d);h=mix(bed,h,tt)}}
  if(t.cloud){const r=Math.hypot(lx,lz);if(r<4.8){h+=3.6*Math.pow(sstep(4.8,.4,r),1.4)*(.8+.4*fbm(x*.8,z*.8+3,2));h=mix(h,4.3,sstep(2.1,1.05,r))}}
  return h}
function normalAt(x,z,e=.07){return new V3(height(x-e,z)-height(x+e,z),2*e,height(x,z-e)-height(x,z+e)).normalize()}
/* Probebrett: Mitte und sechs Nachbarn, alle Kanten passen zusammen */
/* ?tile=SSDDWW zeigt ein einzelnes Plättchen (Kanten im Uhrzeigersinn ab rechts), z. B. für Vorschaubilder */
if(!GAME&&Q.get('tile')){const t=addTile(0,0,Q.get('tile').toUpperCase().padEnd(6,'S').slice(0,6).split(''),+Q.get('id')||7);t.feat=Q.get('feat')||null;t.flag=Q.get('flag')||null;t.late=true;if(Q.get('cn')){t.cn=[...Q.get('cn')].map(c=>c==='1');t.cn.forEach((v,i)=>{if(v)addTile(NB[i][0],NB[i][1],[...'ZZZZZZ'],90+i)})}}
else if(!GAME&&Q.get('board')){/* ?board=q,r,KANTEN,id;… baut ein kleines Brett nach Wunsch (Testbilder) */for(const s of Q.get('board').split(';')){const[q,rr,e,id]=s.split(',');addTile(+q,+rr,e.toUpperCase().split(''),+id||7)}for(const t of TILES.values()){t.cn=NB.map(n=>TILES.has(key(t.q+n[0],t.r+n[1])));pads(t)}}
else if(!GAME){const C=['W','D','D','W','S','S'],s=['D','D','R','S','S','Z'],out=[['W','D','Z'],['D','D','R'],['R','R','R'],['W','S','R'],['S','S','S'],['Z','Z','S']];
  addTile(0,0,C,1);for(let i=0;i<6;i++){const e=[];e[(i+3)%6]=C[i];e[(i+2)%6]=s[i];e[(i+4)%6]=s[(i+5)%6];e[i]=out[i][0];e[(i+1)%6]=out[i][1];e[(i+5)%6]=out[i][2];addTile(NB[i][0],NB[i][1],e,2+i)}
  if(Q.get('n')){const n=+Q.get('n'),r=rng(5),L='SSRDDZ';let k=20;const cand=[];for(let q=-5;q<=5;q++)for(let rr=-5;rr<=5;rr++)if(Math.abs(q+rr)<=5)cand.push([q,rr]);const hd=c=>Math.max(Math.abs(c[0]),Math.abs(c[1]),Math.abs(c[0]+c[1]));cand.sort((a,b)=>hd(a)-hd(b));for(const[q,rr]of cand)if(TILES.size<n&&!TILES.has(key(q,rr))){const e=[];for(let i=0;i<6;i++){const nb=TILES.get(key(q+NB[i][0],rr+NB[i][1]));e[i]=nb?(nb.e[(i+3)%6]==='W'?'W':nb.e[(i+3)%6]):L[Math.floor(r()*6)]}addTile(q,rr,e,k++)}}
  for(const t of TILES.values())pads(t)}


const renderer=new THREE.WebGLRenderer({canvas:document.getElementById('c'),antialias:false,powerPreference:'high-performance'});
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=Q.get('tm')==='agx'?THREE.AgXToneMapping:Q.get('tm')==='aces'?THREE.ACESFilmicToneMapping:THREE.NeutralToneMapping;renderer.toneMappingExposure=+Q.get('exp')||1.0;
const scene=new THREE.Scene(), uTime={value:0};
const SUN=new V3(-.5,.42,.76).normalize(), uSun={value:SUN}, SUN0=SUN.clone();

/* ---------- Tageszeit: warme Lichtinseln um Fenster und Laternen ----------
   Statt vieler Punktlichter (teuer auf dem Handy) eine Draufsicht-Karte: R = Helligkeit, G = Höhe der Lichtquelle.
   Jedes beleuchtete Material liest sie einmal je Pixel und addiert warmes Licht. Die Uniform-Objekte werden von
   allen Materialien geteilt (clone() gibt sich selbst zurück), so genügt eine Änderung für die ganze Szene. */
const own=o=>{o.clone=()=>o;return o},PLS=512,poolD=new Uint8Array(PLS*PLS*4);
const poolTex=own(new THREE.DataTexture(poolD,PLS,PLS));poolTex.magFilter=poolTex.minFilter=THREE.LinearFilter;poolTex.needsUpdate=true;
const hbP=own(new THREE.Vector4(0,0,0,0)),hbC=own(new THREE.Vector3(1,.58,.26));
THREE.ShaderChunk.common+='\nvarying vec3 vHbW;';
THREE.ShaderChunk.project_vertex+='\n{vec4 hbw=vec4(transformed,1.);\n#ifdef USE_BATCHING\nhbw=batchingMatrix*hbw;\n#endif\n#ifdef USE_INSTANCING\nhbw=instanceMatrix*hbw;\n#endif\nvHbW=(modelMatrix*hbw).xyz;}';
THREE.ShaderChunk.lights_pars_begin='uniform sampler2D hbPool;uniform vec4 hbP;uniform vec3 hbC;\n'+THREE.ShaderChunk.lights_pars_begin;
THREE.ShaderChunk.lights_fragment_end+='\n#if defined( RE_IndirectDiffuse )\nif(hbP.w>0.){vec4 hp=texture2D(hbPool,(vHbW.xz-hbP.xy)*hbP.z);float hh=hp.g*40.-10.;reflectedLight.indirectDiffuse+=material.diffuseColor*hbC*(hp.r*hbP.w*(1.-smoothstep(hh+.4,hh+2.,vHbW.y)));}\n#endif';
for(const k of['standard','physical'])Object.assign(THREE.ShaderLib[k].uniforms,{hbPool:{value:poolTex},hbP:{value:hbP},hbC:{value:hbC}});
let LCUR=null,poolDirty=true;

/* Himmel */
/* Mondtextur: Mondmeere, Hochland, Krater nach Größenverteilung, Strahlenkrater (Tycho, Copernicus, Kepler).
   Das Zeichnen kostet spürbar Zeit (auf dem Handy über eine Sekunde), deshalb erst, wenn der Mond am Himmel steht, bei mitlaufender Uhr auch vorab nach dem Aufbau; bei Standard und fester Tageszeit ohne Mond nie. Bis dahin ein dunkles Pixel */
let moonTex=new THREE.DataTexture(new Uint8Array([0,0,0,255]),1,1);moonTex.needsUpdate=true;let moonOK=false;
function moonUse(){if(moonOK)return;moonOK=true;moonTex=drawMoon();skyMat.uniforms.moonT.value=moonTex}
const drawMoon=()=>{const N=512,c=document.createElement('canvas');c.width=c.height=N;const g=c.getContext('2d'),im=g.createImageData(N,N),d=im.data,r=rng(77);
  const MARE=[[-.42,.38,.3],[-.05,.5,.17],[.22,.42,.2],[.27,.12,.2],[.55,.28,.12],[-.62,-.02,.3],[-.48,-.4,.2],[-.12,-.28,.18],[.1,-.08,.14],[-.25,.05,.17],[.42,-.22,.1]];
  const L=new Float32Array(N*N);for(let j=0;j<N;j++)for(let i=0;i<N;i++){const x=i/N*2-1,y=1-j/N*2;const wx=x+(fbm(x*2+3,y*2,4)-.5)*.35,wy=y+(fbm(x*2,y*2+7,4)-.5)*.35;let m=0;for(const[mx,my,mr]of MARE){const dd=Math.hypot(wx-mx,wy-my)/(mr*1.25);m+=Math.max(0,1-dd*dd)}
    const n=fbm(x*3+11,y*3+5,5),n2=fbm(x*14,y*14,3),n3=fbm(x*7+2,y*7,4);const mare=sstep(.15,.4,m*.9+(n-.5)*.9+(n3-.5)*.35);L[j*N+i]=mix(.78+.16*(n2-.5),.54+.08*(n-.5)+.06*(n3-.5),mare)}
  const add=(cx,cy,rad,f)=>{const R0=Math.ceil(rad*2.2*N/2),px=(cx+1)/2*N,py=(1-cy)/2*N;for(let j=Math.max(0,py-R0|0);j<Math.min(N,py+R0);j++)for(let i=Math.max(0,px-R0|0);i<Math.min(N,px+R0);i++){const dd=Math.hypot(i-px,j-py)/(rad*N/2);f(j*N+i,dd,Math.atan2(j-py,i-px))}};
  for(let k=0;k<520;k++){const rad=.005+.06*Math.pow(r(),6),cx=r()*2-1,cy=r()*2-1;if(Math.hypot(cx,cy)>1)continue;const dep=.03+.05*r(),rim=.03+.07*r();
    add(cx,cy,rad,(q,dd)=>{if(dd<.8)L[q]*=1-dep*(1-dd/.8*.5);else if(dd<1.1)L[q]=Math.min(1.15,L[q]+rim*(1-Math.abs(dd-.95)/.15));else if(dd<1.6)L[q]+=.04*(1.6-dd)})}
  for(let k=0;k<380;k++){const rad=.004+.012*r(),cx=r()*2-1,cy=r()*2-1,a=.08+.2*r();add(cx,cy,rad,(q,dd)=>{L[q]+=a*Math.exp(-dd*dd*2.5)})}/* frische, helle Kraterchen */
  for(const[cx,cy,rad,len,n]of[[-.12,-.68,.03,.9,60],[-.33,.18,.026,.55,40],[-.55,.12,.016,.35,26]]){const rr=rng(n);const ang=[...Array(n)].map(()=>[rr()*6.283,.35+rr()*.65,.006+.012*rr()]);
    add(cx,cy,len,(q,dd,a)=>{if(dd>1)return;const D=dd*len;let v=0;for(const[aa,ll,w]of ang){let da=Math.abs(((a-aa)%6.283+9.425)%6.283-3.1416);v+=Math.max(0,1-da*D/(w*1.4+D*.02))*sstep(ll,ll*.2,dd)}L[q]+=Math.min(.14,v*.06)*sstep(rad/len,rad/len*2.5,dd)});
    add(cx,cy,rad,(q,dd)=>{L[q]=dd<.75?L[q]*.8+.12:dd<1.15?Math.min(1.2,L[q]+.3):L[q]})}
  for(let q=0;q<N*N;q++){const v=Math.round(clamp(L[q],0,1.2)/1.2*255);d[q*4]=v;d[q*4+1]=v;d[q*4+2]=Math.round(v*.97);d[q*4+3]=255}g.putImageData(im,0,0);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t};
const SKY={zen:own(new V3(.16,.28,.66)),mid:own(new V3(.50,.58,.92)),hor:own(new V3(1.0,.70,.58)),low:own(new V3(.86,.66,.84)),deep:own(new V3(.42,.52,.86)),k:own(new THREE.Vector4(1,0,0,0)),moon:own(new V3(0,1,0)),sunD:own(new V3().copy(SUN))};
const skyMat=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms:{sun:{value:SKY.sunD},zen:{value:SKY.zen},mid:{value:SKY.mid},hor:{value:SKY.hor},low:{value:SKY.low},deep:{value:SKY.deep},sk:{value:SKY.k},moon:{value:SKY.moon},t:uTime,win:{value:0},moonT:{value:moonTex},moonF:{value:1}},
  vertexShader:`varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 vD;uniform vec3 sun,zen,mid,hor,low,deep,moon;uniform vec4 sk;uniform float t,win,moonF;uniform sampler2D moonT;
    void main(){vec3 d=normalize(vD);float h=d.y;
      vec3 c=mix(hor,mid,smoothstep(.0,.26,h));c=mix(c,zen,smoothstep(.2,.95,h));c=mix(c,low,smoothstep(.0,-.16,h));c=mix(c,deep,smoothstep(-.12,-.6,h));
      float s=max(dot(d,sun),0.);c+=(vec3(1.,.62,.38)*pow(s,6.)*.55+vec3(1.,.8,.6)*pow(s,40.)*1.2)*sk.x+vec3(1.,.93,.8)*smoothstep(.9992,.9997,s)*14.*sk.y;
      float az=atan(d.z,d.x);c+=vec3(.9,.45,.6)*.10*smoothstep(.25,.0,abs(h-.08))*(.6+.4*sin(az*3.+1.))*sk.w;
      /* Nacht: Vollmond mit Hof und Sterne */
      if(sk.z>0.){float m=max(dot(d,moon),0.);
        /* scharfe Mondscheibe mit Mondmeeren, Kratern und Randverdunklung, nur ein schmaler Schimmer drumherum */
        vec3 mt=normalize(cross(moon,vec3(0.,1.,0.))+vec3(1e-4)),mb=cross(mt,moon);vec2 u=vec2(dot(d,mt),dot(d,mb))/.032;float r=length(u);
        /* Kantenglättung vor jeder Verzweigung berechnen: fwidth in einem if liefert auf echten GPUs Müll (gab einen gepunkteten Kreis) */
        float aa=min(fwidth(r),.2)*1.2+.002,disc=1.-smoothstep(1.-aa,1.+aa,r);
        /* Textur ohne Verzweigung lesen: Mip-Auswahl braucht gleichmäßige Ableitungen */
        vec3 mtx=texture2D(moonT,clamp(u*.5+.5,0.,1.)).rgb;c=mix(c,mtx*1.1*(1.-.12*r*r),disc*sk.z*moonF);
        c+=vec3(.55,.62,.85)*.2*exp(-1.9*max(r-1.,0.))*(1.-disc)*sk.z*moonF;
        c+=vec3(.35,.42,.7)*.05*smoothstep(.97,1.,m)*sk.z*moonF;
        vec3 q=floor(d*420.);float n=fract(sin(dot(q,vec3(12.9898,78.233,45.164)))*43758.5453);vec3 f=fract(d*420.)-.5;
        float st=step(.9965,n)*smoothstep(.25,.05,length(f))*smoothstep(.02,.25,h)*(.6+.4*sin(t*(1.+n*3.)+n*40.));c+=vec3(.85,.9,1.)*st*sk.z*(1.-smoothstep(.9,.995,m))*1.4;}
      c=mix(c,vec3(dot(c,vec3(.3,.55,.15)))*vec3(.9,.98,1.12),win*.5);
      gl_FragColor=vec4(c,1.);}`});
const sky=new THREE.Mesh(new THREE.SphereGeometry(400,48,24),skyMat);scene.add(sky);
const PM=new THREE.PMREMGenerator(renderer),envS=new THREE.Scene();envS.add(new THREE.Mesh(sky.geometry,skyMat));const envC=PM.fromScene(envS,.02);let envRT=envC;scene.environment=envC.texture;scene.environmentIntensity=.85;
scene.fog=new THREE.FogExp2(0xf0c4d2,.0062);

const sun=new THREE.DirectionalLight(0xffd9a8,4.6);sun.position.copy(SUN).multiplyScalar(40);sun.castShadow=true;
sun.shadow.mapSize.set(LOW?2048:4096,LOW?2048:4096);Object.assign(sun.shadow.camera,{left:-40,right:40,top:40,bottom:-40,near:10,far:240});sun.shadow.bias=-.0004;sun.shadow.normalBias=.035;sun.shadow.radius=2.5;scene.add(sun);scene.add(sun.target);
const hemi=new THREE.HemisphereLight(0xc4d0ff,0xf3b6a0,.8);scene.add(hemi);
const fill=new THREE.DirectionalLight(0xc9d0ff,.5);fill.position.set(14,9,-10);scene.add(fill);
/* Puderschnee (Weihnachts-Modus): nach oben zeigende Flächen werden fleckig weiß überpudert, Hänge und Unterseiten behalten ihre Farbe.
   Wird erst eingeschaltet, wenn der Schnee gewünscht ist; danach regelt nur noch die Stärke uSnow (0 = aus). */
const uSnow={value:0},uSnowK={value:1.1},uSnowE={value:1};
function snowify(m){if(!m||m.userData.snow!==undefined)return;m.userData.snow=0;
  if(!(m.isMeshStandardMaterial||m.isMeshLambertMaterial||m.isMeshPhongMaterial)||(m.transparent&&!m.userData.snowT)||m.userData.noSnow)return;
  m.userData.snow=1;const prev=m.onBeforeCompile,pk=m.customProgramCacheKey();
  m.onBeforeCompile=(sh,r)=>{prev.call(m,sh,r);sh.uniforms.uSnow=uSnow;sh.uniforms.uSnowK=uSnowK;sh.uniforms.uSnowE=uSnowE;
    sh.vertexShader='varying vec3 vSnP;\n'+sh.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvec4 snW=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nsnW=instanceMatrix*snW;\n#endif\nsnW=modelMatrix*snW;vSnP=snW.xyz;');
    sh.fragmentShader=`uniform float uSnow,uSnowK,uSnowE;varying vec3 vSnP;float snA=0.;
float snH(vec2 p){p=mod(p,289.);return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float snN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(snH(i),snH(i+vec2(1.,0.)),f.x),mix(snH(i+vec2(0.,1.)),snH(i+vec2(1.,1.)),f.x),f.y);}
`+sh.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
if(uSnow>0.){vec3 snN0=inverseTransformDirection(normal,viewMatrix);vec3 snG=normalize(cross(dFdx(vSnP),dFdy(vSnP)));if(dot(snG,cameraPosition-vSnP)<0.)snG=-snG;/* Flächennormale zur Kamera: auch bei verdrehten Normalen (Dächer) zählt die sichtbare Oberseite */
  float up=clamp(max(snN0.y,snG.y),0.,1.);vec2 sp=vSnP.xz*uSnowK+vec2(vSnP.y*uSnowK*.6);
float sn=snN(sp)*.6+snN(sp*3.3+5.7)*.4,wat=smoothstep(.12,.3,diffuseColor.b-diffuseColor.r);
float sv=smoothstep(.35,.85,up)*(.3+.7*smoothstep(.42,.72,sn+up*.1-.05))*(1.-wat*.85);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.93,.95,.99),sv*uSnow*.74);snA=sv*uSnow;}`).replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(.82,.88,1.)*snA*.3*uSnowE;')};
  m.customProgramCacheKey=()=>pk+'|snow';m.needsUpdate=true}
function snowAll(root){root.traverse(o=>{const ms=o.material;if(Array.isArray(ms))ms.forEach(snowify);else if(ms)snowify(ms)})}
let snowT=GAME?0:Q.has('snow')?1:0,snowOn=0;

/* Hilfen für Geometrie */
const BK={};let MX=new THREE.Matrix4(),LOMODE=0;/* 1: Teile nur für nah und mittel, 2: Teile nur für die Fernstufe */
/* lo: einfachere Fassung für die Ferne (null = in der Ferne weglassen, ohne Angabe = unverändert) */
/* REC: Liste, in die add() die Teile eines Hauses in Hauskoordinaten mitschreibt (Häuser-Cache, siehe house()) */
let REC=null;
/* Fell-Fins: Teile, die zwischen fur(L,…) entstehen, bekommen später Fransen der Länge L (siehe finGeo) */
let FURL=0,FURF=null,FURC=null,FURE=null,FURNS=false,LOWP=false;
/* LOWP: dieselben Bauanleitungen (hareN, foxN …) als Low-Poly-Fassung für die mittlere Distanz: wenige Segmente, kein Fell, winzige Details entfallen */
let LOWL=0;const LOWK=Q.has('lowk')?+Q.get('lowk'):.45;/* Low-Poly: Fellteile um ~halbe Fransenlänge aufblasen, damit der Umriss beim Wechsel zum Nah-Modell nicht springt */
const lowp=fn=>{LOWP=true;try{return fn()}finally{LOWP=false}};const FURS=[];
/* Fell-Modus (Testseite ?fur=): 0 glatt, 1 Fins an jeder Kante (fein), 2 vereinfachte Fins + Felltextur, 3 dazu 3 Shells, 4 dazu 6 Shells */
const FURMODE=Q.has('fur')?+Q.get('fur'):2,FURTEX=FURMODE>=2,FURB=!Q.has('noborder');
function add(k,g,lo){const tb=g.userData.tube;if(g.index)g=g.toNonIndexed();g.userData={};/* clone() teilt userData mit der Vorlage: ohne eigenes Objekt landeten alle Fernfassungen einer Steinform am selben Ort */for(const n of Object.keys(g.attributes))if(n!=='position'&&n!=='normal'&&n!=='uv')g.deleteAttribute(n);
  if(lo){if(lo.index)lo=lo.toNonIndexed();for(const n of Object.keys(lo.attributes))if(n!=='position'&&n!=='normal'&&n!=='uv')lo.deleteAttribute(n)}
  if(REC)REC.push([k,g.clone(),lo?lo.clone():lo,LOMODE]);
  g.applyMatrix4(MX);
  if(FURL){let gc=null;if(FURC){gc=FURC;gc.applyMatrix4(MX);FURC=null}let el=null;if(FURE){el={inv:FURE.m.clone().premultiply(MX).invert(),r:FURE.r};FURE=null}FURS.push({g:g.clone(),gc,k,L:FURL,f:FURF,tube:tb,el,ns:FURNS});if(FURTEX)return}/* mit Felltextur zeichnet furActor die Fläche selbst */
  if(LOMODE===1)g.userData.lf=null;else if(LOMODE===2)g.userData.only=1;
  if(lo!==undefined){if(lo)lo.applyMatrix4(MX);g.userData.lo=lo}
  if(LCUR&&LOMODE!==2&&(k==='paper'||k==='paperD'||k.slice(0,4)==='lamp')){g.computeBoundingBox();const c=g.boundingBox.getCenter(new V3());LCUR.push([c.x,c.y,c.z,k==='paperD'?.6:k==='paper'?1:1.2])}/* Lichtquelle für die Nacht merken */
  (BK[k]||(BK[k]=[])).push(g)}
function box(k,w,h,d,x,y,z,ry=0,rx=0,rz=0){const g=new THREE.BoxGeometry(w,h,d),uv=g.attributes.uv,S=[[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]];
  for(let f=0;f<6;f++)for(let i=0;i<4;i++){const j=f*4+i;uv.setXY(j,uv.getX(j)*S[f][0]*.5,uv.getY(j)*S[f][1]*.5)}
  if(rx||ry||rz)g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,ry,rz)));g.translate(x,y,z);add(k,g)}
function cyl(k,r0,r1,h,x,y,z,seg=14,rx=0,rz=0){if(LOWP){if(r0<.004&&r1<.004)return;seg=Math.max(4,Math.ceil(seg/3))}const g=new THREE.CylinderGeometry(r0,r1,h,seg);if(rx||rz)g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,0,rz)));g.translate(x,y,z);add(k,g)}
function sph(k,r,x,y,z,sx=1,sy=1,sz=1){const R=r*Math.max(sx,sy,sz),g=R<.08?new THREE.SphereGeometry(r,8,6):R<.16?new THREE.SphereGeometry(r,10,7):R<.35?new THREE.SphereGeometry(r,14,9):new THREE.SphereGeometry(r,18,12);g.scale(sx,sy,sz);g.translate(x,y,z);add(k,g)}
function tube(pts,rr,seg,vs=1){const n=pts.length,pos=[],nor=[],uv=[],idx=[],N=new V3(),B=new V3();let pt=null,len=0;
  for(let i=0;i<n;i++){const t=new V3().subVectors(pts[Math.min(i+1,n-1)],pts[Math.max(i-1,0)]).normalize();
    if(!pt){N.set(1,0,0);if(Math.abs(t.x)>.9)N.set(0,0,1);N.crossVectors(t,N).normalize()}else{const ax=new V3().crossVectors(pt,t),s=ax.length();if(s>1e-5){ax.normalize();N.applyAxisAngle(ax,Math.asin(Math.min(1,s)))}}
    B.crossVectors(t,N).normalize();pt=t;if(i)len+=pts[i].distanceTo(pts[i-1]);const r=typeof rr==='number'?rr:rr[i],p=pts[i];
    for(let j=0;j<=seg;j++){const a=j/seg*6.28318,c=Math.cos(a),s=Math.sin(a),nx=N.x*c+B.x*s,ny=N.y*c+B.y*s,nz=N.z*c+B.z*s;pos.push(p.x+nx*r,p.y+ny*r,p.z+nz*r);nor.push(nx,ny,nz);uv.push(j/seg*2,len*vs)}}
  for(let i=0;i<n-1;i++)for(let j=0;j<seg;j++){const a=i*(seg+1)+j,b=a+seg+1;idx.push(a,b,a+1,b,b+1,a+1)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.userData.tube=1;return g}
function std(o){return new THREE.MeshStandardMaterial(o)}
function rep(t,x,y){const c=t.clone();c.repeat.set(x,y);c.needsUpdate=true;return c}

function MXsave(){}

/* ---------- Materialien für Bauten ---------- */
const MAT={
  wood:std({color:0x6a4a35,map:rep(tWood,1,1),bumpMap:tWood,bumpScale:1.2,roughness:.82}),
  woodL:std({color:0x9a7450,map:rep(tWood,1,1),bumpMap:tWood,bumpScale:1,roughness:.8}),
  woodD:std({color:0x3e2b21,map:rep(tWood,1,1),bumpMap:tWood,bumpScale:1.2,roughness:.75}),
  plaster:std({color:0xf1e7d6,map:tNoise,bumpMap:tGrit,bumpScale:.5,roughness:.96}),
  stone:std({color:0x8f8b86,map:tGrit,bumpMap:tGrit,bumpScale:3,roughness:.9}),
  tile:std({color:0x3c4658,map:rep(tTile,1,1),bumpMap:tTile,bumpScale:1.5,roughness:.42,metalness:.15}),
  /* glattes Ferndach: die Ziegelrollen fehlen, also streut die Fläche selbst breiter (sonst spiegelt die ganze Dachseite auf einmal) */
  tileF:std({color:0x2e3645,map:rep(tTile,1,1),roughness:.8,metalness:.1}),
  thatch:std({color:0x8c7a58,map:rep(tThatch,1,1),bumpMap:tThatch,bumpScale:4,roughness:1}),
  paper:std({color:0xfff2dc,emissive:0xffb45e,emissiveIntensity:.85,roughness:.9}),
  paperD:std({color:0xefe4d0,emissive:0xffc98a,emissiveIntensity:.25,roughness:.9}),
  lamp:std({color:0xffd9a0,emissive:0xff9440,emissiveIntensity:1.8,roughness:.6}),
  red:std({color:0xb5382c,roughness:.6}),
  cloth:std({color:0x2c3f72,roughness:.95,side:THREE.DoubleSide}),
  rope:std({color:0xc9b48a,roughness:1}),
  pondW:std({color:0x1f4f55,roughness:.08,metalness:.35,envMapIntensity:1.4}),iris:std({color:0x6a4fc4,roughness:.8}),koiO:std({color:0xf0642a,roughness:.5}),
  moss:std({color:0x55702c,map:tGrit,bumpMap:tGrit,bumpScale:3,roughness:1}),
};
MAT.tile.side=MAT.thatch.side=THREE.DoubleSide;MAT.pondW.userData.noSnow=1;

MAT.plasterDS=MAT.plaster.clone();MAT.plasterDS.side=THREE.DoubleSide;MAT.woodLDS=MAT.woodL.clone();MAT.woodLDS.side=THREE.DoubleSide;MAT.tileEnd=std({color:0x566176,roughness:.4,metalness:.2});MAT.kimono=std({color:0xf4efe6,roughness:.8});MAT.obi=std({color:0x9c2f3a,roughness:.7});MAT.skin=std({color:0xf2cdb4,roughness:.7});MAT.hair=std({color:0x1c1414,roughness:.5});MAT.parasol=std({color:0xc8322c,roughness:.6,side:THREE.DoubleSide,emissive:0x5a0f0c,emissiveIntensity:.5});
MAT.rock=std({color:0x8b8780,map:tNoise,bumpMap:tNoise,bumpScale:6,roughness:.93});
MAT.rock.onBeforeCompile=sh=>{sh.vertexShader='varying vec3 vWN;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvWN=normalize(mat3(modelMatrix)*normal);');
  sh.fragmentShader='varying vec3 vWN;\n'+sh.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.2,.3,.1)*(.6+diffuseColor.g),smoothstep(.45,.85,vWN.y)*.8);')};

/* ---------- Häuser ---------- */
function roof(kind,w,d,y0,ovx,ovz,rh){const hz=d/2+ovz,L=w+2*ovx,m=14,th=kind==='thatch'?.32:.07,ex=kind==='thatch'?1.12:1.55;
  const prof=t=>[t*hz,y0+rh*Math.pow(1-Math.abs(t),ex)-(kind==='thatch'?.0:0)];
  const sh=new THREE.Shape();for(let j=-m;j<=m;j++){const[z,y]=prof(j/m);j===-m?sh.moveTo(z,y):sh.lineTo(z,y)}
  for(let j=m;j>=-m;j--){const t=j/m,[z,y]=prof(t);sh.lineTo(z*(1-th*.5/hz),y-th*(kind==='thatch'?(.55+.45*Math.abs(t)):1))}
  const g=new THREE.ExtrudeGeometry(sh,{depth:L,bevelEnabled:kind==='thatch',bevelThickness:.06,bevelSize:.05,bevelSegments:2,steps:kind==='thatch'?24:1});g.rotateY(Math.PI/2);g.translate(-L/2,0,0);
  const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*.6,uv.getY(i)*.6);add(kind==='thatch'?'thatch':'tile',g);
  const pts=sg=>{const a=[];for(let j=0;j<=m;j++){const[z,y]=prof(j/m);a.push([sg*z,y])}return a};
  if(kind==='tile'){for(const sg of[-1,1]){const pr=pts(sg);for(let x=-L/2+.09;x<=L/2-.05;x+=.2){add('tile',tube(pr.map(p=>new V3(x,p[1]+.035,p[0])),.058,6,2));const e=pr[m];sph('tileEnd',.066,x,e[1]+.035,e[0]+sg*.01,1,1,.5)}
      const e=pr[m];box('woodD',L,.09,.07,0,e[1]-.1,e[0]-sg*.05)}
    box('tile',L+.1,.14,.3,0,y0+rh+.05,0);box('tile',L+.16,.1,.2,0,y0+rh+.17,0);cyl('tile',.07,.07,L+.2,0,y0+rh+.27,0,10,0,Math.PI/2);
    for(const sx of[-1,1]){box('tile',.1,.34,.34,sx*(L/2+.06),y0+rh+.14,0);sph('tileEnd',.1,sx*(L/2+.1),y0+rh+.34,0,.6,1.2,1)}
  }else{cyl('thatch',.26,.26,L*.96,0,y0+rh+.02,0,14,0,Math.PI/2);for(let x=-L/2+.5;x<=L/2-.4;x+=.85){box('woodD',.09,.09,1.1,x,y0+rh+.12,.0,0,.9);box('woodD',.09,.09,1.1,x+.1,y0+rh+.12,0,0,-.9)}
    cyl('woodD',.05,.05,L,0,y0+rh+.36,0,8,0,Math.PI/2)}
  /* Giebel: Putzdreieck und Windbretter */
  for(const sx of[-1,1]){const gs=new THREE.Shape();gs.moveTo(-d/2,y0-.02);for(let j=-m;j<=m;j++){const[z,y]=prof(j/m);if(Math.abs(z)<=d/2)gs.lineTo(z,y-th-.03)}gs.lineTo(d/2,y0-.02);
    const gg=new THREE.ShapeGeometry(gs);gg.rotateY(Math.PI/2);gg.translate(sx*(w/2-.02),0,0);add('plasterDS',gg);
    for(const sg of[-1,1]){const pr=pts(sg);for(let j=0;j<m;j++){const a=pr[j],b=pr[j+1],len=Math.hypot(b[0]-a[0],b[1]-a[1]);box('woodD',.06,.16,len+.02,sx*(L/2-.03),(a[1]+b[1])/2-th-.06,(a[0]+b[0])/2,0,-Math.atan2(b[1]-a[1],b[0]-a[0]))}}
    box('woodD',.08,.34,.26,sx*(w/2+.0),y0+rh*.45,0);for(let i=-1;i<=1;i++)box('woodL',.1,.3,.03,sx*(w/2+.01),y0+rh*.45,i*.07)}
  /* Sparren unter der Traufe */
  for(const sg of[-1,1])for(let x=-L/2+.2;x<=L/2-.1;x+=.36){const a=prof(.62),b=prof(1);box('woodL',.06,.07,Math.hypot(b[0]-a[0],b[1]-a[1])+.05,x,(a[1]+b[1])/2-th-.07,sg*(a[0]+b[0])/2,0,-sg*Math.atan2(b[1]-a[1],b[0]-a[0]))}}
function shoji(x,y,z,w,h,ry,lit){const c=Math.cos(ry),s=Math.sin(ry),o=(dx,dz)=>[x+dx*c+dz*s,z-dx*s+dz*c];let p=o(0,0);box(lit?'paper':'paperD',w,h,.03,p[0],y,p[1],ry);
  const nx=Math.max(2,Math.round(w/.2)),ny=Math.max(2,Math.round(h/.26));for(let i=0;i<=nx;i++){p=o(-w/2+w*i/nx,.022);box('woodD',i%Math.ceil(nx/2)?.016:.04,h,.02,p[0],y,p[1],ry)}
  for(let j=0;j<=ny;j++){p=o(0,.022);box('woodD',w,(j===0||j===ny)?.04:.016,.02,p[0],y-h/2+h*j/ny,p[1],ry)}}
function lantern(x,y,z,s=1,lk='lamp'){cyl('woodD',.008,.008,.25*s,x,y+.24*s,z,5);sph(lk,.13*s,x,y,z,1,1.25,1);cyl('woodD',.07*s,.07*s,.035*s,x,y+.16*s,z,10);cyl('woodD',.06*s,.06*s,.035*s,x,y-.16*s,z,10);
  for(let i=0;i<8;i++){const a=i*.785;box('woodD',.008,.3*s,.008,x+Math.cos(a)*.125*s,y,z+Math.sin(a)*.125*s)}}
/* Häuser-Cache: ein Haus mit denselben Maßen wird nur einmal aus Einzelteilen gebaut. add() schreibt die Teile dabei in Hauskoordinaten mit,
   jedes weitere Haus legt Kopien davon gedreht an seinen Platz (gleiche Rechnung, gleiches Ergebnis). Nur die Bruchsteine am Sockel hängen vom seed ab und entstehen jedes Mal neu */
const HCACHE=new Map();
function houseStones(o){const{w,d}=o,r=rng(o.seed||1),rec=REC;REC=null;for(let i=0;i<46;i++){const a=r()*6.28,sx=(w/2+.27)*(r()<.5?-1:1),sz=(d/2+.27)*(r()<.5?-1:1),onx=r()<.5,g=new THREE.SphereGeometry(.1+.07*r(),7,5);g.scale(1.2,.8,1.1);g.rotateY(a);g.translate(onx?mix(-w/2,w/2,r()):sx,.06+.16*r(),onx?sz:mix(-d/2,d/2,r()));add('stone',g)}if(rec)rec.push(0);REC=rec}
function house(o){const{x,z,ry=0}=o,y=height(x,z)-.05;MX=new THREE.Matrix4().makeRotationY(ry).setPosition(x,y,z);
  const hk=JSON.stringify([o.w,o.d,o.h,o.kind,o.engawa,o.front,o.side,o.rh,o.noren,o.chim,o.lx]),hc=Q.has('nohcache')?null:HCACHE.get(hk);
  if(hc){for(const c of hc){if(c===0)houseStones(o);else{LOMODE=c[3];add(c[0],c[1].clone(),c[2]?c[2].clone():c[2])}}LOMODE=0;MX=new THREE.Matrix4();return}
  REC=[];houseParts(o,houseStones);HCACHE.set(hk,packRec(REC));REC=null}
/* Teile desselben Materials und derselben Stufe vorab zu einem Stück verschmelzen: später wird je Material ohnehin alles aneinandergehängt,
   die Reihenfolge je Material bleibt erhalten. Papier und Laternen bleiben einzeln, weil jedes Teil nachts eine eigene Lichtquelle setzt */
function packRec(L){const out=[],open={};for(const c of L){if(c===0){delete open.stone;out.push(0);continue}const[k,g,lo,lm]=c;
    if(lo!==undefined||k==='paper'||k==='paperD'||k.slice(0,4)==='lamp'){out.push(c);continue}
    const cur=open[k];if(cur&&cur[3]===lm){cur[1].push(g);continue}const run=[k,[g],undefined,lm];open[k]=run;out.push(run)}
  for(const c of out)if(c&&Array.isArray(c[1])){const l=c[1];c[1]=l.length>1?mergeGeometries(l):l[0];if(l.length>1)l.forEach(q=>q.dispose())}return out}
function houseParts(o,stones){const{w,d,h,kind='tile'}=o;LOMODE=1;
  const f=.34,top=f+h;
  /* Sockel aus Bruchstein */
  box('stone',w+.5,.3,d+.5,0,.1,0);stones(o);
  box('woodL',w+.12,.08,d+.12,0,f-.03,0);
  const bays=(len)=>Math.max(2,Math.round(len/1.05));
  const wall=(len,fx,fz,rot,front)=>{const n=bays(len);for(let i=0;i<=n;i++){const t=-len/2+len*i/n;box('wood',.13,h,.13,fx(t),f+h/2,fz(t))}
    for(let i=0;i<n;i++){const t=-len/2+len*(i+.5)/n,bw=len/n-.13,px=fx(t),pz=fz(t);
      const kind2=front?(o.front||[])[i]:(o.side||'')[i%3];
      if(kind2==='d'){/* Schiebetür */shoji(px,f+h*.46,pz,bw,h*.9,rot,true);box('wood',bw+.1,.07,.16,px,f+h*.93,pz,rot)}
      else if(kind2==='w'||kind2==='W'){box('plaster',bw,h*.3,.07,px,f+h*.85,pz,rot);box('woodD',bw,h*.34,.08,px,f+h*.17,pz,rot);shoji(px,f+h*.53,pz,bw,h*.38,rot,kind2==='W');box('wood',bw+.06,.05,.14,px,f+h*.33,pz,rot);box('wood',bw+.06,.05,.14,px,f+h*.73,pz,rot)}
      else{box('plaster',bw,h*.56,.07,px,f+h*.72,pz,rot);box('woodD',bw,h*.44,.08,px,f+h*.22,pz,rot);box('wood',bw+.06,.05,.12,px,f+h*.44,pz,rot)}}
    box('wood',rot?0.15:len+.15,.15,rot?len+.15:.15,fx(0),top-.03,fz(0))};
  wall(w,t=>t,()=>d/2,0,true);wall(w,t=>t,()=>-d/2,0,false);wall(d,()=>w/2,t=>t,Math.PI/2,false);wall(d,()=>-w/2,t=>t,Math.PI/2,false);
  box('woodD',w-.1,.05,d-.1,0,top-.12,0);
  /* Veranda */
  if(o.engawa){const ew=.78;box('woodL',w+.2,.07,ew,0,f-.06,d/2+ew/2);for(let i=0;i<Math.round(w/.16);i++)box('woodD',.012,.075,ew,-w/2+i*.16,f-.058,d/2+ew/2);
    for(let i=0;i<=3;i++){const px=-w/2+.05+(w-.1)*i/3;box('wood',.1,h+.02,.1,px,f+h/2-.05,d/2+ew-.06);box('stone',.2,.14,.2,px,.05,d/2+ew-.06)}
    box('wood',w+.1,.1,.1,0,top-.14,d/2+ew-.06);box('stone',.9,.16,.4,.2,.08,d/2+ew+.3)}
  roof(kind,w,d+(o.engawa?.5:0),top,kind==='thatch'?.5:.42,kind==='thatch'?.62:.5,o.rh||(kind==='thatch'?2:1.15));
  if(o.engawa){lantern(-w/2+.5,top-.5,d/2+.72);lantern(w/2-.5,top-.5,d/2+.72)}else lantern(.0+(o.lx||.8),top-.42,d/2+.28,.85);
  if(o.noren!=null){const nx=o.noren;for(let i=0;i<3;i++){const g=new THREE.PlaneGeometry(.27,.5,3,5),p=g.attributes.position;for(let k=0;k<p.count;k++)p.setZ(k,.03*Math.sin(p.getX(k)*14+i)+.02*(1-(p.getY(k)+.25)*2));g.translate(nx-.29+i*.29,f+h*.93-.3,d/2+.09);add('cloth',g)}
    cyl('woodD',.015,.015,.95,nx,f+h*.93-.04,d/2+.09,6,0,Math.PI/2)}
  if(o.chim){box('stone',.36,.9,.36,o.chim,top+(o.rh||1.15)*.62,-.2);box('stone',.46,.08,.46,o.chim,top+(o.rh||1.15)*.62+.47,-.2)}
  /* Fernstufe: Sockel, Wandkörper, helle Papierfelder und ein glattes Dach aus wenigen Flächen */
  LOMODE=2;{box('stone',w+.5,.34,d+.5,0,.1,0);box('woodD',w+.06,h*.44,d+.06,0,f+h*.22,0);box('plaster',w,h*.56,d,0,f+h*.72,0);/* Ständer zwischen den Feldern, Rähm und Brustriegel bleiben: ohne sie wirkt die Wand beim Stufenwechsel plötzlich kahl */
    {const nw=bays(w),nd=bays(d);for(const sz of[-1,1])for(let i=0;i<=nw;i++)box('wood',.14,h,.14,-w/2+w*i/nw,f+h/2,sz*d/2);for(const sx of[-1,1])for(let i=1;i<nd;i++)box('wood',.14,h,.14,sx*w/2,f+h/2,-d/2+d*i/nd);
      box('wood',w+.15,.15,d+.15,0,top-.03,0);box('wood',w+.1,.05,d+.1,0,f+h*.44,0)}
    const pan=(len,fx,fz,rot,front)=>{const n=bays(len);for(let i=0;i<n;i++){const t=-len/2+len*(i+.5)/n,bw=len/n-.13,k2=front?(o.front||[])[i]:(o.side||'')[i%3];const ph=k2==='d'?h*.9:k2==='w'||k2==='W'?h*.38:0,py=k2==='d'?f+h*.46:f+h*.53;if(!ph)continue;box(k2==='w'?'paperD':'paper',bw,ph,.06,fx(t),py,fz(t),rot);/* Sprossenkreuz: hält das Papierfeld so dunkel wie das feine Gitter der nahen Fassung */box('woodD',.05,ph,.08,fx(t),py,fz(t),rot);box('woodD',bw,.05,.08,fx(t),py,fz(t),rot)}};
    pan(w,t=>t,()=>d/2+.04,0,true);pan(w,t=>t,()=>-d/2-.04,0,false);pan(d,()=>w/2+.04,t=>t,Math.PI/2,false);pan(d,()=>-w/2-.04,t=>t,Math.PI/2,false);
    if(o.engawa)box('woodL',w+.2,.07,.78,0,f-.06,d/2+.39);if(o.chim)box('stone',.36,.9,.36,o.chim,top+(o.rh||1.15)*.62,-.2);
    roofLo(kind,w,d+(o.engawa?.5:0),top,kind==='thatch'?.5:.42,kind==='thatch'?.62:.5,o.rh||(kind==='thatch'?2:1.15))}
  LOMODE=0;MX=new THREE.Matrix4()}
function roofLo(kind,w,d,y0,ovx,ovz,rh){const hz=d/2+ovz,L=w+2*ovx,m=3,th=kind==='thatch'?.32:.1,ex=kind==='thatch'?1.12:1.55,prof=t=>[t*hz,y0+rh*Math.pow(1-Math.abs(t),ex)];
  const sh=new THREE.Shape();for(let j=-m;j<=m;j++){const[z,y]=prof(j/m);j===-m?sh.moveTo(z,y):sh.lineTo(z,y)}for(let j=m;j>=-m;j--){const t=j/m,[z,y]=prof(t);sh.lineTo(z*(1-th*.5/hz),y-th*(kind==='thatch'?(.55+.45*Math.abs(t)):1))}
  const g=new THREE.ExtrudeGeometry(sh,{depth:L,bevelEnabled:false,steps:1});g.rotateY(Math.PI/2);g.translate(-L/2,0,0);const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*.6,uv.getY(i)*.6);add(kind==='thatch'?'thatch':'tileF',g);
  if(kind==='tile')box('tileF',L+.12,.3,.3,0,y0+rh+.1,0);else{box('thatch',L*.96,.42,.5,0,y0+rh+.02,0);box('woodD',L,.08,.08,0,y0+rh+.36,0)}
  for(const sx of[-1,1]){const gs=new THREE.Shape();gs.moveTo(-d/2,y0-.02);for(let j=-m;j<=m;j++){const[z,y]=prof(j/m);if(Math.abs(z)<=d/2)gs.lineTo(z,y-th-.03)}gs.lineTo(d/2,y0-.02);const gg=new THREE.ShapeGeometry(gs);gg.rotateY(Math.PI/2);gg.translate(sx*(w/2-.02),0,0);add('plasterDS',gg)}}

function toro(x,z,s=1){const y=height(x,z)-.03;MX=new THREE.Matrix4().makeScale(s,s,s).setPosition(x,y,z);cyl('stone',.2,.24,.1,0,.05,0,6);cyl('stone',.07,.09,.55,0,.37,0,8);cyl('stone',.2,.1,.08,0,.68,0,6);box('stone',.24,.22,.24,0,.83,0);box('lamp',.25,.12,.12,0,.83,0);box('lamp',.12,.12,.25,0,.83,0);
  cyl('stone',.04,.36,.16,0,1.02,0,6);sph('stone',.06,0,1.13,0);MX=new THREE.Matrix4()}

const blossoms=[],barkG=[],barkM=[],barkF=[];
function sakura(x,z,H,seed,lean){const r=rng(seed),base=new V3(x,height(x,z)-.1,z),anc=[],MAXD=LOW?4:5;
  function grow(p,dir,len,rad,dp){const n=dp===0?7:5,pts=[p.clone()],rr=[rad*(dp===0?1.35:1)];let d=dir.clone(),q=p.clone();
    for(let i=1;i<=n;i++){d.x+=(r()-.5)*.34;d.z+=(r()-.5)*.34;d.y+=(r()-.5)*.22+(dp===0?.04:dp>=3?-.07:.01);d.normalize();q=q.clone().addScaledVector(d,len/n);pts.push(q);rr.push(rad*(1-.4*i/n));
      if(dp>=3)anc.push({p:q.clone(),dp})}
    barkG.push(tube(pts,rr,dp<2?9:dp<4?6:4,.6));
    /* Fernstufen: weniger Ringe und Segmente, feine Zweige entfallen */
    if(dp<=3){const ix=dp===0?[0,2,4,7]:[0,2,5];barkM.push(tube(ix.map(i=>pts[i]),ix.map(i=>rr[i]),dp<2?5:3,.6))}
    if(dp<=2){const ix=dp===0?[0,3,7]:[0,5];barkF.push(tube(ix.map(i=>pts[i]),ix.map(i=>rr[i]),dp===0?4:3,.6))}
    if(dp<MAXD){const k=dp===0?3:(r()<.45?3:2),a0=r()*6.28,u=new V3(1,0,0);if(Math.abs(d.x)>.8)u.set(0,0,1);u.cross(d).normalize();const v=new V3().crossVectors(d,u);
      for(let c=0;c<k;c++){const a=a0+c*6.28/k+(r()-.5)*.8,sp=dp===0?.7+.3*r():.42+.5*r(),nd=d.clone().multiplyScalar(Math.cos(sp)).addScaledVector(u,Math.cos(a)*Math.sin(sp)).addScaledVector(v,Math.sin(a)*Math.sin(sp));
        nd.y=nd.y*.75+(dp<2?.22:.06);nd.normalize();grow(q,nd,len*(.7+.14*r()),rad*.6*.82,dp+1)}}
    else for(let i=0;i<3;i++)anc.push({p:q.clone().add(new V3((r()-.5)*.3,(r()-.5)*.2,(r()-.5)*.3)),dp:6})}
  grow(base,new V3(lean?lean[0]:(r()-.5)*.3,1,lean?lean[1]:(r()-.5)*.3).normalize(),H*.3,.2*H/4.5,0);
  /* Wurzelansatz */for(let i=0;i<5;i++){const a=i*1.256+r(),l=.5*H/4.5;barkG.push(tube([base.clone().add(new V3(0,.35,0)),base.clone().add(new V3(Math.cos(a)*l*.5,.1,Math.sin(a)*l*.5)),base.clone().add(new V3(Math.cos(a)*l,-.12,Math.sin(a)*l))],[.13*H/4.5,.1*H/4.5,.03],6,.6))}
  const c=new V3();for(const a of anc)c.add(a.p);c.multiplyScalar(1/anc.length);let cr=0;for(const a of anc)cr=Math.max(cr,a.p.distanceTo(c));
  const per=LOW?6:13,tone=r();for(const a of anc)for(let i=0;i<per;i++){const o=new V3((r()-.5),(r()-.5)*.8,(r()-.5)).multiplyScalar((a.dp>=5?.42:.24)*H/4.5),p=a.p.clone().add(o);blossoms.push({p,c,cr,o:o.normalize(),s:(.13+.17*r())*(H/4.5+1)/2,t:r()*.6+tone*.4,u:r()*.5+tone*.5})}}

/* ---------- Materialien der Landschaft ---------- */
const terrainMat=std({vertexColors:true,map:rep(tGrit,1,1),bumpMap:tGrit,bumpScale:1.6,roughness:.95});
const uGD={value:new THREE.Vector2(30,85)};
terrainMat.onBeforeCompile=sh=>{sh.uniforms.uGD=uGD;sh.vertexShader='attribute float aZ,aR,aG;varying float vZ,vR,vG;varying vec3 vWP;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvZ=aZ;vR=aR;vG=aG;vWP=position;');
  sh.fragmentShader='uniform vec2 uGD;varying float vZ,vR,vG;varying vec3 vWP;\n'+sh.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n{float gt=vG*smoothstep(uGD.x,uGD.y,length(vViewPosition));vec2 gp=floor(vWP.xz*2.5);float gn=fract(sin(dot(gp,vec2(12.9898,78.233)))*43758.5453);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.46,.16)*(.86+.28*gn),gt*.92);}\nfloat rk=sin(vWP.x*16.+sin(vWP.z*.55)*2.6+sin(vWP.x*.4)*1.5);rk=mix(rk,sin(vR*17.-1.),smoothstep(1.75,1.5,vR));diffuseColor.rgb*=1.-vZ*.24*smoothstep(-.2,.8,rk);')};
const rockMat=std({vertexColors:true,map:tNoise,bumpMap:tNoise,bumpScale:5,roughness:.92});
const barkMat=std({color:0x3b2a25,map:tGrit,bumpMap:tThatch,bumpScale:5,roughness:.95});
const CM=new THREE.Color(1,.62,.18),C0=new THREE.Color(0xffffff),C1=new THREE.Color(0xffe4ec),C2=new THREE.Color(0xffc0d3);
const uLeaf={value:new THREE.Vector2(1,1)},uTint={value:new V3(1,1,1)},uCldSp={value:1e9};
function leafMat(o,{sway,back,glow}){const uS={value:1},m=std(o);m.userData.uS=uS;m.onBeforeCompile=sh=>{sh.uniforms.uTime=uTime;sh.uniforms.uSunW=uSun;sh.uniforms.uS=uS;sh.uniforms.uLeaf=uLeaf;
    sh.vertexShader='attribute vec3 aN;uniform float uTime,uS;\n'+sh.vertexShader.replace('#include <defaultnormal_vertex>','#include <defaultnormal_vertex>\ntransformedNormal=normalize(normalMatrix*aN);')
      .replace('#include <begin_vertex>',`#include <begin_vertex>\ntransformed*=uS;vec3 ip=instanceMatrix[3].xyz;transformed+=vec3(sin(uTime*1.1+ip.x*.7+ip.z*.5),sin(uTime*1.7+ip.x*1.3)*.5,cos(uTime*.9+ip.z*.8))*${sway.toFixed(3)};`);
    sh.fragmentShader='uniform vec3 uSunW;uniform vec2 uLeaf;\n'+sh.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(vNormal);')
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>\nvec3 sv=normalize((viewMatrix*vec4(uSunW,0.)).xyz);float bl=pow(max(dot(-normalize(vViewPosition),sv),0.),2.5);totalEmissiveRadiance+=diffuseColor.rgb*(bl*${back.toFixed(2)}*uLeaf.x+${glow.toFixed(2)}*uLeaf.y);`)};
  /* Schattenwurf mit derselben Vergrößerung: sonst werfen die in der Ferne ausgedünnten Blüten ihre Schatten in Originalgröße und der Baumschatten löst sich beim Herauszoomen auf */
  {const dm=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,map:o.map,alphaTest:o.alphaTest||0,side:THREE.DoubleSide});dm.onBeforeCompile=sh=>{sh.uniforms.uS=uS;sh.vertexShader='uniform float uS;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed*=uS;')};m.userData.dep=dm}return m}
function grassMat(){const uS={value:1},m=std({side:THREE.DoubleSide,roughness:.8,color:0xffffff});m.userData.uS=uS;m.onBeforeCompile=sh=>{sh.uniforms.uTime=uTime;sh.uniforms.uS=uS;
    sh.vertexShader='uniform float uTime,uS;varying float vH;\n'+sh.vertexShader.replace('#include <defaultnormal_vertex>','#include <defaultnormal_vertex>\ntransformedNormal=normalize(normalMatrix*vec3(0.,1.,0.));')
      .replace('#include <begin_vertex>',`#include <begin_vertex>\nvH=position.y;transformed.x*=uS;vec3 ip=instanceMatrix[3].xyz;float wv=sin(uTime*1.3+ip.x*.55+ip.z*.4)+.5*sin(uTime*2.9+ip.x*1.7-ip.z*1.1);transformed.z+=wv*.16*vH*vH;transformed.x+=wv*.05*vH*vH;`);
    sh.fragmentShader='varying float vH;\n'+sh.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(vNormal);').replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=mix(.38,1.25,vH);')};return m}
const bladeG=(()=>{const g=new THREE.PlaneGeometry(.055,1,1,3);g.translate(0,.5,0);const p=g.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i);p.setX(i,p.getX(i)*(1-y*.92));p.setZ(i,y*y*.28)}return g})();
const cloudG=new THREE.IcosahedronGeometry(1,2),cloudM=std({color:0xe9edf5,roughness:1,emissive:0x8e9cc6,emissiveIntensity:.3,transparent:true,depthWrite:false});cloudM.onBeforeCompile=sh=>{sh.uniforms.uTime=uTime;sh.vertexShader='uniform float uTime;varying float vCv;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvec3 ip=instanceMatrix[3].xyz;vCv=abs(dot(normalize(position),normalize(inverse(mat3(instanceMatrix))*(cameraPosition-(instanceMatrix*vec4(position,1.)).xyz))));float ph=ip.x*1.3+ip.z*.9;transformed*=1.+.06*sin(uTime*.3+ph);transformed.x+=.28*sin(uTime*.13+ph);transformed.z+=.22*sin(uTime*.1+ph*1.6);');sh.fragmentShader='varying float vCv;\n'+sh.fragmentShader.replace('#include <dithering_fragment>','#include <dithering_fragment>\nfloat cv=clamp(vCv,.001,1.);gl_FragColor.a*=.36*cv*cv*sqrt(cv);/* kein pow(): liefert auf manchen GPUs (D3D) NaN bei 0 und schwärzt über Bloom das ganze Bild */')};
const carpetG=new THREE.PlaneGeometry(.31,.31).rotateX(-Math.PI/2);
const bladeG4=(()=>{const g=new THREE.PlaneGeometry(.055,1,1,2);g.translate(0,.5,0);const p=g.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i);p.setX(i,p.getX(i)*(1-y*.92));p.setZ(i,y*y*.28)}return g})();let VEG=!Q.has('oldveg');
const riceG=(()=>{const gs=[];for(let i=0;i<5;i++){const g=bladeG.clone();g.scale(1.5,1,1);g.rotateX((i?.62:0));g.rotateY(i*1.256);gs.push(g)}return mergeGeometries(gs)})();
const quadG=new THREE.PlaneGeometry(1,1),petalG=(()=>{const g=new THREE.PlaneGeometry(.085,.085);g.rotateX(-Math.PI/2);return g})();
const rockOf=dt=>[0,1,2].map(k=>{const g=new THREE.IcosahedronGeometry(1,dt),p=g.attributes.position,o=k*31.7;for(let i=0;i<p.count;i++){const vx=p.getX(i),vy=p.getY(i),vz=p.getZ(i),s=.72+.5*fbm(vx*1.3+o,vy*1.3+vz*1.3,3)+.12*fbm(vx*5+o,vz*5+vy*3,2);p.setXYZ(i,vx*s,vy*s*.7,vz*s)}g.computeVertexNormals();return g}),rockG=rockOf(LOW?2:3),rockL=rockOf(1),rockF=rockOf(0);
const HOUSES=[{w:4.4,d:3,h:2.05,kind:'thatch',engawa:true,front:['W','d','d','W'],side:'wpW',rh:2.1},{w:3.5,d:2.7,h:2.0,kind:'tile',front:['W','d','w'],side:'Wpw',noren:-.02,chim:.9},{w:2.3,d:2,h:1.75,kind:'tile',front:['d','W'],side:'pWp',rh:1,lx:.15},{w:2,d:1.7,h:1.5,kind:'thatch',front:['d','W'],side:'pWp',rh:1.15}];
const tileObjs=[],M4=new THREE.Matrix4(),QT=new THREE.Quaternion(),EU=new THREE.Euler(),SC=new V3(),PS=new V3(),CL=new THREE.Color(),UP=new V3(0,1,0);
const stat={grass:0,bloss:0,ms:0},GA=new THREE.Color(.5,.52,.2),GB=new THREE.Color(.5,.54,.22),GD=new THREE.Color(.48,.46,.24);
/* Raster je Plättchen: Höhe und Anteile von Wald und Zen einmal berechnen, danach nur noch nachschlagen */
const GN=LOW?97:129;
function gridOf(t){const h=new Float32Array(GN*GN),s=new Float32Array(GN*GN),zz=new Float32Array(GN*GN),gr=new Float32Array(GN*GN),ge=new Float32Array(GN*GN),gt=new Float32Array(GN*GN),tl=!!(t.trail&&(t.trail.length||t.houses.length||t.e.includes('D')));for(let j=0;j<GN;j++)for(let i=0;i<GN;i++){const lx=-A+2*A*i/(GN-1),lz=-R+2*R*j/(GN-1),k=j*GN+i,x=t.x+lx,z=t.z+lz;h[k]=height(x,z);if(hexDl(lx,lz)>=-.2){const w=weights(t,lx,lz,x,z);s[k]=w[0];zz[k]=w[3];gr[k]=w[1];if(tl){ge[k]=earthV(t,lx,lz,x,z,w[2]);gt[k]=ET}}}t.ge=ge;t.gt=gt;t.gh=h;t.gs=s;t.gz=zz;t.gr=gr;lastT=t}
function gs(arr,lx,lz){const fx=clamp((lx+A)/(2*A),0,1)*(GN-1),fz=clamp((lz+R)/(2*R),0,1)*(GN-1),i=Math.min(GN-2,fx|0),j=Math.min(GN-2,fz|0),u=fx-i,v=fz-j,k=j*GN+i;return(arr[k]*(1-u)+arr[k+1]*u)*(1-v)+(arr[k+GN]*(1-u)+arr[k+GN+1]*u)*v}
/* Baumvorlagen: einmal wachsen lassen, dann gedreht und skaliert wiederverwenden */
const PROTO=[],PH=4.6;
function proto(i){if(!PROTO[i]){blossoms.length=0;barkG.length=barkM.length=barkF.length=0;const X=1e4+i*50,Z=1e4,y0=height(X,Z)-.1,off=new V3(X,y0,Z);sakura(X,Z,PH,900+i*7);const mk=l=>{const b=mergeGeometries(l.map(q=>q.toNonIndexed()));b.translate(-X,-y0,-Z);return b},bark=mk(barkG),barkLm=mk(barkM),barkLf=mk(barkF);
    PROTO[i]={bark,barkLm,barkLf,bl:blossoms.map(b=>({p:b.p.clone().sub(off),c:b.c.clone().sub(off),cr:b.cr,o:b.o,s:b.s,t:b.t,u:b.u}))};blossoms.length=0;barkG.length=barkM.length=barkF.length=0}return PROTO[i]}
/* feste Geometrie aller Plättchen wird am Ende je Material zu einem Netz verschmolzen */
const BATCH=[];
const KS={};
function keep(o,key,geo,mat,cast=true,lods){KS[key]=(KS[key]||0)+Math.round((geo.index?geo.index.count:geo.attributes.position.count)/3);const m=new THREE.Mesh(geo,mat);m.castShadow=cast;m.receiveShadow=true;o.g.add(m);o.tmp.push(m);o.st.push([key,geo,mat,cast,lods])}
/* Je Material ein BatchedMesh: jedes Plättchen ist darin ein eigener Eintrag mit bis zu drei Detailstufen.
   So bleibt es bei einem Zeichenaufruf je Material, und lod() wählt je Plättchen die Stufe nach Entfernung. */
const BM=new Map(),tris=g=>(g.index?g.index.count:g.attributes.position.count)/3;
/* Zeichenreihenfolge der Sammelobjekte (Rendertest ?order=): 0 = je Material von vorne nach hinten sortiert (Standard), 1 = unsortiert, 2 = sortiert und Gelände samt Rand zuletzt, damit Häuser, Bäume und Gras es schon verdecken */
let ORD=+Q.get('order')||0;function applyOrd(){for(const b of BATCH){b.sortObjects=ORD!==1;b.renderOrder=ORD===2&&(b.userData.k==='terrain'||b.userData.k==='rim')?1:0}}
function finalize(skip){const S={};for(const o of tileObjs){if(o===skip||!o.tmp.length||(GAME&&o.t.cloud))continue;for(const m of o.tmp)o.g.remove(m);o.tmp.length=0;o.lodR=o.lodR||[];o.L=0;
    for(const[k,g,mat,c,lods]of o.st){const gl=[g];if(lods)for(const q of lods)gl.push(q);(S[k]||(S[k]={mat,c,list:[]})).list.push([o,gl])}o.st.length=0}
  for(const k in S){const{mat,c,list}=S[k],idx=!!list[0][1][0].index;let nv=0,ni=0;for(const[,gl]of list)for(const q of new Set(gl))if(q){nv+=q.attributes.position.count;if(idx)ni+=q.index.count}
    let b=BM.get(k);
    if(!b){const grow=GAME?1.6:1;b=new THREE.BatchedMesh(GAME?Math.max(64,list.length*2):list.length,Math.ceil(nv*grow),Math.max(1,Math.ceil(ni*grow)),mat);b.castShadow=c;b.receiveShadow=true;b.frustumCulled=false;b.sortObjects=false;b.userData.u=[0,0,0];b.userData.k=k;scene.add(b);BM.set(k,b);BATCH.push(b);applyOrd()}
    const u=b.userData.u;if(u[0]+nv>b._maxVertexCount||u[1]+ni>b._maxIndexCount)b.setGeometrySize(Math.ceil((u[0]+nv)*1.5),Math.max(1,Math.ceil((u[1]+ni)*1.5)));if(u[2]+list.length>b._maxInstanceCount)b.setInstanceCount(Math.ceil((u[2]+list.length)*1.5));
    u[0]+=nv;u[1]+=ni;u[2]+=list.length;
    for(const[o,gl]of list){const seen=new Map(),ids=gl.map(q=>{if(!q)return-1;if(!seen.has(q))seen.set(q,b.addGeometry(q));return seen.get(q)}),inst=b.addInstance(ids[0]);o.lodR.push({b,inst,ids,cur:0,n:gl.map(q=>q?tris(q):0)});for(const q of gl)if(q)q.dispose()}}}
function compact(){}
function dropTile(o){o.dead=true;scene.remove(o.g);poolDirty=true;o.g.traverse(m=>{if(!m.isMesh)return;if(m.customDepthMaterial)m.customDepthMaterial.dispose();if(m.geometry!==bladeG&&m.geometry!==bladeG4&&m.geometry!==flowerG8&&m.geometry!==riceG&&m.geometry!==carpetG&&m.geometry!==cloudG&&m.geometry!==flowerG)m.geometry.dispose();if(m.isInstancedMesh){if(m.material!==flowerM&&m.material!==cloudM)m.material.dispose();m.dispose()}});
  stat.grass-=o.grassN||0;stat.bloss-=o.blN||0;tileObjs.splice(tileObjs.indexOf(o),1);if(TILES.get(key(o.t.q,o.t.r))===o.t)TILES.delete(key(o.t.q,o.t.r));lastT=null}
/* kleine Szenen: Banner, Torii am Waldpfad, Steg mit Gestalt oder Boot am Teich, Brunnen im Dorf, Schrein, Pagode, Teehaus */
MAT.orange=std({color:0xe86a1c,roughness:.6});MAT.beard=std({color:0xf7e6a8,roughness:.9});MAT.amber=std({color:0xf0a02c,roughness:.6});MAT.lampR=std({color:0xff6a55,emissive:0xe8281a,emissiveIntensity:1.5,roughness:.6});MAT.lampP=std({color:0xffa6c4,emissive:0xff4f8e,emissiveIntensity:1.3,roughness:.6});MAT.lampB=std({color:0x9fd0ff,emissive:0x3a8cf0,emissiveIntensity:1.3,roughness:.6});MAT.banS=std({color:0xe86a9a,roughness:.9,side:THREE.DoubleSide});MAT.banR=std({color:0xe3a948,roughness:.9,side:THREE.DoubleSide});MAT.banD=std({color:0xc8423a,roughness:.9,side:THREE.DoubleSide});
MAT.deer=std({color:0x9a6a45,roughness:.9});MAT.gold=std({color:0xe2b040,roughness:.45,metalness:.3,emissive:0x6a4a10,emissiveIntensity:.5});MAT.robe=std({color:0x3c3a44,roughness:.9});MAT.blanket=std({color:0xc8322c,roughness:.95});
const HERO={shrine:1,hokora:1,pagode:2,teehaus:3,matsuri:4,bauernhof:5,burgstadt:6,hirsch:7,gaertnerin:8,moench:9,burg:10,hanami:11,ernte:12,huegel:13,wolke:14};
function plan(t){if(t.feat==='bluetentunnel'&&t.riv.length&&!t.bridge){const p=t.riv[0],i=p.length>>1,dx=p[i+1][0]-p[i-1][0],dz=p[i+1][1]-p[i-1][1],l=Math.hypot(dx,dz);t.bridge={lx:p[i][0],lz:p[i][1],dx:-dz/l,dz:dx/l,len:6.4};t.tun=1}
  if(t.feat==='boot'&&t.riv.length===1&&!t.pond){const p=t.riv[0],i=p.length>>1,dx=p[i+1][0]-p[i-1][0],dz=p[i+1][1]-p[i-1][1],l=Math.hypot(dx,dz)||1,tx=dx/l,tz=dz/l,nx=-tz,nz=tx,B=(a,n,r,ph)=>({x:p[i][0]+tx*a+nx*n,z:p[i][1]+tz*a+nz*n,r,p:ph});t.bay=[B(-1.7,1,2.9,.6),B(1.3,1.9,2.7,2.1),B(2.9,.6,2.2,4),B(-.2,-.9,2.3,5)];t.bayN=[nx,nz,p[i][0]+tx*.9,p[i][1]+tz*.9]}
  if(t.feat==='pilger')t.mead=1;
  if(t.feat==='huegel'){t.hill=1;t.ct=4}{const fi=['hirsch','bauernhof','burgstadt'].indexOf(t.feat);if(fi>=0&&t.e.filter(c=>c==='Z').length===5){t.full=1;t.ct=fi}}if(t.feat==='wolke'){t.cloud=1;t.ct=4;if(!t.cn)t.cn=t.e.map(c=>c!=='Z')}
  const k=HERO[t.feat];if(!k)return;let best=[0,0],bs=-1;const sc=(lx,lz)=>Math.min(t.riv.length?riverD(t,lx,lz)-1.6:9,t.path.length?polyD(t.path,lx,lz):9,hexDl(lx,lz)-1);
  for(let i=-1;i<12;i++){const a=i*Math.PI/6,lx=i<0?0:Math.cos(a)*3.6,lz=i<0?0:Math.sin(a)*3.6,v=sc(lx,lz)+(i<0?1.5:0);if(v>bs){bs=v;best=[lx,lz]}}
  if(k===6||k>=13)best=[0,0];if(k===9&&t.path.length){const p=t.path[0],e=p[p.length-1];best=[e[0],e[1]]}
  t.hero={k,lx:best[0],lz:best[1],dir:Math.max(0,t.e.findIndex(c=>c!=='Z'))*Math.PI/3};t.houses=t.houses.filter(h=>Math.hypot(h.lx-best[0],h.lz-best[1])>(k===6?99:5));
  if(k===5){t.houses.push({lx:best[0],lz:best[1],v:0,ry:.3,seed:t.id*31+3});return}if(k===14)return;
  if(k===6)for(const da of[2.2,-2.2]){const a=t.hero.dir+da;t.houses.push({lx:Math.cos(a)*3.5,lz:Math.sin(a)*3.5,v:2,ry:Math.atan2(Math.cos(a),Math.sin(a)),seed:t.id*17+Math.round(da*10)})}
  if(k===10)for(const hh of t.houses)if(hh.v===0)hh.v=2;
  if(k===8)t.houses.push({lx:best[0]+1,lz:best[1]-5,v:3,ry:.12,seed:t.id*13+5});
  if(k===8)for(const[dx,dz,rr]of[[-3.7,-2.5,2.5],[3.5,-3.1,1],[-2.6,3.7,1.3]]){const px=t.x+best[0]+dx,pz=t.z+best[1]+dz;t.pads.push({x:px,z:pz,r:rr,y:baseH(px,pz)*.4+.5})}
  const x=t.x+best[0],z=t.z+best[1];t.pads.push({x,z,r:{1:1.9,6:8,7:2.2,8:2.4,9:3,10:3.1,12:3.7,13:2}[k]||2.6,y:k===13?5.15:baseH(x,z)*.4+.5})}
function toriiAt(s=1){for(const sx of[-1,1])cyl('red',.085*s,.11*s,2.3*s,sx*1.12*s,1.15*s,0,10);box('red',2.6*s,.13*s,.1*s,0,1.72*s,0);box('red',2.8*s,.13*s,.19*s,0,2.24*s,0);box('woodD',3.15*s,.13*s,.27*s,0,2.37*s,0);box('woodD',.2*s,.36*s,.07*s,0,1.98*s,0)}
function figure(){const pr=[[.0,0],[.17,0],[.16,.1],[.12,.45],[.1,.62],[.13,.78],[.11,.92],[.05,.98],[0,.98]].map(p=>new THREE.Vector2(p[0],p[1]));add('kimono',new THREE.LatheGeometry(pr,16));
  box('obi',.25,.1,.2,0,.6,0);sph('skin',.075,0,1.06,0);sph('hair',.082,0,1.085,-.012,1,.95,1);sph('hair',.04,0,1.16,-.03);
  cyl('woodD',.008,.008,.85,.1,1.05,.14,6,.18,0);const pc=new THREE.ConeGeometry(.52,.16,24,1,true);pc.translate(.1,1.47,.2);add('parasol',pc);sph('woodD',.02,.1,1.56,.2)}
function person(o={}){const s=o.s||1,pr=[[.0,0],[.17,0],[.16,.1],[.12,.45],[.1,.62],[.13,.78],[.11,.92],[.05,.98],[0,.98]].map(p=>new THREE.Vector2(p[0]*s,p[1]*s*(o.sit?.62:1))),H=o.sit?.62*s:s;add(o.mat||'kimono',new THREE.LatheGeometry(pr,14));
  box(o.obi||'obi',.25*s,.09*s,.2*s,0,.6*H,0);sph('skin',.075*s,0,1.06*H+(o.sit?.03:0),0);if(o.hat){const c=new THREE.ConeGeometry(.24*s,.13*s,16);c.translate(0,1.17*H+(o.sit?.05:0),0);add('thatch',c)}else{sph('hair',.082*s,0,1.085*H+(o.sit?.03:0),-.012,1,.95,1);sph('hair',.04*s,0,1.16*H+(o.sit?.03:0),-.03)}
  if(o.staff)cyl('wood',.014*s,.014*s,1.35*s,.2*s,.67*s,.08*s,6)}
function deer(s=1){sph('deer',.3*s,0,.66*s,0,1.5,.85,.75);cyl('deer',.07*s,.1*s,.46*s,.44*s,.93*s,0,8,0,-.55);sph('deer',.11*s,.6*s,1.14*s,0,1.45,.9,.8);for(const sx of[-.3,.3])for(const sz of[-.11,.11])cyl('deer',.033*s,.04*s,.62*s,sx*s,.31*s,sz*s,6);
  sph('kimono',.06*s,-.46*s,.76*s,0);for(const sz of[-1,1]){cyl('woodL',.012*s,.017*s,.34*s,.55*s,1.36*s,sz*.07*s,5,sz*.45,.15);cyl('woodL',.009*s,.012*s,.18*s,.6*s,1.46*s,sz*.16*s,5,sz*1.1,-.4)}}
function garden(x,z,live){const T=(dx,dz,ry=0)=>{MX=new THREE.Matrix4().makeRotationY(ry).setPosition(x+dx,height(x+dx,z+dz),z+dz)},rad=a=>1.75*(1+.2*Math.sin(2*a+1)+.1*Math.sin(3*a+.5));
  T(-3.7,-2.5);{const sh=new THREE.Shape(),N=40;for(let i=0;i<=N;i++){const a=i/N*6.2832,r=rad(a);i?sh.lineTo(Math.cos(a)*r*1.2,Math.sin(a)*r):sh.moveTo(r*1.2,0)}const g=new THREE.ShapeGeometry(sh,1);g.rotateX(-Math.PI/2);g.translate(0,.05,0);add('pondW',g);
    for(let i=0;i<26;i++){const a=i/26*6.2832,r=rad(a)+.08,w=.16+.07*Math.sin(i*2.3);sph('stone',w,Math.cos(a)*r*1.2,.06,-Math.sin(a)*r,1.3,.6,1)}
    if(!live)for(const[kx,kz,ka,c]of[[.3,.2,.6,'koiO'],[-.7,-.4,2.4,'plaster'],[.9,-.5,4,'koiO'],[-.2,.8,5.2,'red']]){const g=new THREE.SphereGeometry(.09,8,6);g.scale(2.4,.25,.8);g.rotateY(ka);g.translate(kx,.065,kz);add(c,g)}
    for(const[ix,iz]of[[-2.2,.9],[1.6,1.7],[2.4,-.9]])for(let k=0;k<7;k++){const ox=ix+Math.cos(k*2.4)*.22,oz=iz+Math.sin(k*2.4)*.22,h=.5+.12*(k%3);cyl('moss',.008,.03,h,ox,h/2,oz,4,(k%3-1)*.12,(k%2-.5)*.2);if(k%2===0)sph('iris',.065,ox,h+.03,oz,1,.8,1)}
    sph('stone',.34,-1.5,.1,-1.6,1.2,.9,1);sph('moss',.36,-1.5,.03,-1.6,1.5,.4,1.4)}
  T(3.5,-3.1);cyl('stone',.42,.5,.14,0,.07,0,6);cyl('stone',.13,.17,.75,0,.5,0,8);cyl('stone',.34,.2,.12,0,.93,0,6);box('lamp',.3,.3,.3,0,1.14,0);for(const sx of[-1,1])for(const sz of[-1,1])box('stone',.06,.32,.06,sx*.15,1.14,sz*.15);{const c=new THREE.ConeGeometry(.62,.32,6);c.translate(0,1.46,0);add('stone',c)}sph('stone',.1,0,1.68,0,1,1.3,1);sph('moss',.75,0,-.02,0,1.2,.16,1.2);
  T(-2.6,3.7);sph('moss',1.15,0,-.05,0,1.25,.22,1);sph('stone',.5,.1,.3,0,1.2,.85,.9);sph('moss',.42,.05,.52,-.05,1.15,.5,.85);sph('stone',.22,-.75,.12,.35,1.2,.7,1);
  for(const[dx,dz,r]of[[4.6,1.9,.5],[5.3,2.6,.38],[-5.6,.6,.45],[1.2,4.9,.42]]){T(dx,dz);sph('moss',r,0,r*.55,0,1.1,.85,1.1)}
  for(let i=0;i<6;i++){const f=i/5,dx=mix(-2,-.6,f)+Math.sin(i*1.9)*.18,dz=mix(-1.4,.9,f);T(dx,dz,i*.7);cyl('stone',.26,.28,.06,0,.03,0,7)}}
function bonsaiBig(){cyl('stone',.95,.8,.22,0,.11,0,6);box('woodD',1.5,.2,1,0,.32,0);box('moss',1.38,.05,.88,0,.43,0);sph('stone',.14,.45,.47,.2,1.2,.7,1);
  cyl('wood',.13,.2,.6,-.08,.72,0,7,0,.3);cyl('wood',.1,.13,.6,-.1,1.2,.03,7,.15,-.45);cyl('wood',.07,.1,.55,.12,1.62,.1,6,.1,-.2);cyl('wood',.05,.07,.6,-.42,1.22,-.05,6,0,1.15);cyl('wood',.045,.06,.5,.42,1.5,.12,6,0,-1.1);
  for(const[px,py,pz,r]of[[.2,2.02,.12,.5],[-.72,1.34,-.05,.42],[.72,1.6,.14,.38],[-.15,1.72,-.25,.34],[.45,1.86,-.2,.3]])sph('moss',r,px,py,pz,1.25,.5,1.1)}
function bonsai(){box('stone',.5,.45,.5,0,.22,0);box('woodD',.38,.12,.28,0,.51,0);cyl('wood',.03,.05,.32,.04,.72,0,6,0,-.35);sph('moss',.17,.1,.92,0,1.3,.6,1);sph('moss',.12,-.1,.82,.05,1.2,.6,1);sph('moss',.09,.2,.8,-.06,1.2,.6,1)}
function hasa(){for(const sx of[-1.1,1.1]){cyl('wood',.035,.04,1.5,sx,.7,.18,6,.24,0);cyl('wood',.035,.04,1.5,sx,.7,-.18,6,-.24,0)}cyl('wood',.03,.03,2.5,0,1.36,0,6,0,Math.PI/2);for(let i=0;i<9;i++){const x=-1+i*.25;box('thatch',.2,.75,.05,x,1.0,.1,0,.22,0);box('thatch',.2,.75,.05,x,1.0,-.1,0,-.22,0)}}
function boatDeck(){const d=new THREE.CircleGeometry(1,24);d.rotateX(-Math.PI/2);d.scale(1.25*.95,1,.36*.95);d.translate(0,-.085,0);add('woodL',d)}
function boat(){const hull=new THREE.SphereGeometry(1,20,12,0,6.2832,Math.PI/2,Math.PI/2);hull.scale(1.25,.3,.36);add('wood',hull);boatDeck();const rim=new THREE.TorusGeometry(1,.03,6,32);rim.rotateX(Math.PI/2);rim.scale(1.25,1,.36);add('woodD',rim);box('woodL',.1,.03,.6,.3,-.06,0);box('woodL',.1,.03,.5,-.5,-.06,0)}
function pyr2(k,w,hh,y,x,z){const g=new THREE.ConeGeometry(w*.7071,hh,4,1);g.rotateY(Math.PI/4);g.translate(x,y+hh/2,z);add(k,g)}
function pyr(k,w,hh,y){const g=new THREE.ConeGeometry(w*.7071,hh,4,1);g.rotateY(Math.PI/4);g.translate(0,y+hh/2,0);add(k,g)}
function tower(n,s){const g=new THREE.CylinderGeometry(1.45*s,1.95*s,1.3*s,4);g.rotateY(Math.PI/4);g.translate(0,.6*s,0);add('stone',g);let y=1.25*s;for(let i=0;i<n;i++){const w=2.3*s*(1-.2*i);box('plaster',w,.8*s,w,0,y+.4*s,0);box('woodD',w+.04,.08*s,w+.04,0,y+.12*s,0);box('paperD',w*.3,.3*s,w+.03,0,y+.5*s,0);pyr('tile',w*1.55,.55*s,y+.8*s);y+=1.08*s}
  for(const sx of[-1,1])sph('gold',.08*s,sx*.3*s,y+.34*s,0,1,1.6,.6)}
function details(t,r){const ok=(lx,lz,dr=2.6,dp=1.6)=>hexDl(lx,lz)>1.2&&(!t.riv.length||riverD(t,lx,lz)>dr)&&(!t.path.length||polyD(t.path,lx,lz)>dp)&&!t.pads.some(p=>Math.hypot(t.x+lx-p.x,t.z+lz-p.z)<p.r+.7);
  const at=(x,z,ry,y)=>{MX=new THREE.Matrix4().makeRotationY(ry).setPosition(x,y??height(x,z)-.03,z)};
  if(t.pend&&!t.feat)toro(t.x+t.pend[0]*1.25,t.z+t.pend[1]*1.25,1.5);// Pfadende: der Weg endet an einer Steinlaterne
  if(t.flag&&MAT['ban'+t.flag])for(let k=0;k<150;k++){const sp=k<45?5:9;let lx=(r()-.5)*sp,lz=(r()-.5)*sp;
    if(t.fj&&t.fj.length&&k<110){const fj=t.fj,j=k<50?fj[fj.length>>1]:fj[k%fj.length],a=j*Math.PI/3+(r()-.5)*(k<50?.5:.9),d=3.4+r()*3.2;lx=Math.cos(a)*d;lz=Math.sin(a)*d;if(weights(t,lx,lz,t.x+lx,t.z+lz)['SRDZ'.indexOf(t.flag)]<.6)continue}
    if(!ok(lx,lz))continue;if(t.feat==='dorftor'&&t.path.length){const gp=t.path[0],gc=gp[gp.length>>1];if(Math.hypot(lx-gc[0],lz-gc[1])<5.6)continue}t.flagP=[t.x+lx,t.z+lz];at(t.x+lx,t.z+lz,.5);cyl('woodD',.07,.09,6.2,0,3.1,0,8);box('woodD',1.5,.08,.08,.68,5.9,0);box('ban'+t.flag,1.25,4,.03,.72,3.85,0);box('kimono',1.25,.3,.035,.72,5.3,0);sph('gold',.13,0,6.25,0);break}
  if(t.path.length&&t.ty.filter(v=>v===0).length>=2){const p=t.path[0];for(const f of[.3,.7,.5]){const i=Math.max(1,Math.floor(f*(p.length-1))),lx=p[i][0],lz=p[i][1];if(hexDl(lx,lz)<2.6||(t.riv.length&&riverD(t,lx,lz)<3.6))continue;at(t.x+lx,t.z+lz,Math.atan2(p[i+1][0]-p[i-1][0],p[i+1][1]-p[i-1][1]));toriiAt(1);break}}
  if(t.pond){const pd=t.pond,a=t.e.indexOf('W')*Math.PI/3+Math.PI+(r()-.5)*.9,ca=Math.cos(a),sa=Math.sin(a),L=pd.r+.4,bx=t.x+pd.x+ca*(pd.r+.7),bz=t.z+pd.z+sa*(pd.r+.7),ry=Math.atan2(-ca,-sa),jy=WL+.34;at(bx,bz,ry,0);
    for(let z=-.3;z<=L;z+=.17)box('woodL',.95+.04*Math.sin(z*40),.045,.15,0,jy+.01*Math.sin(z*90),z,.02*Math.sin(z*70));for(const sx of[-.42,.42]){for(let z=.2;z<=L;z+=1.05){cyl('wood',.055,.06,1.5,sx,jy-.45,z,8);cyl('rope',.062,.062,.06,sx,jy+.2,z,8)}box('wood',.07,.07,L+.3,sx,jy-.06,L/2-.15)}
    if(r()<.6){MX=new THREE.Matrix4().makeRotationY(ry+2.6).setPosition(bx-ca*(L-.5),jy+.03,bz-sa*(L-.5));figure()}
    else{MX=new THREE.Matrix4().makeRotationY(ry+1.3).setPosition(bx-ca*(L-.9)-sa*1.1,WL+.17,bz-sa*(L-.9)+ca*1.1);const hull=new THREE.SphereGeometry(1,20,12,0,6.2832,Math.PI/2,Math.PI/2);hull.scale(1.25,.3,.36);add('wood',hull);boatDeck();const rim=new THREE.TorusGeometry(1,.03,6,32);rim.rotateX(Math.PI/2);rim.scale(1.25,1,.36);add('woodD',rim);box('woodL',.1,.03,.6,.3,-.06,0);box('woodL',.1,.03,.5,-.5,-.06,0)}}
  if(t.houses.length&&t.ty.filter(v=>v===2).length>=3)for(let k=0;k<40;k++){const h=t.houses[0],a=r()*6.28,lx=h.lx+Math.cos(a)*4.1,lz=h.lz+Math.sin(a)*4.1;if(!ok(lx,lz)||weights(t,lx,lz,t.x+lx,t.z+lz)[2]<.6)continue;at(t.x+lx,t.z+lz,r()*6);
    cyl('stone',.42,.47,.5,0,.25,0,12);cyl('woodD',.36,.36,.02,0,.47,0,12);for(const sx of[-.52,.52])cyl('wood',.05,.05,1.5,sx,.75,0,6);box('wood',1.3,.06,.06,0,1.42,0);box('woodD',1.45,.05,.62,0,1.6,.24,0,.5,0);box('woodD',1.45,.05,.62,0,1.6,-.24,0,-.5,0);cyl('rope',.012,.012,.75,0,1.03,0,5);cyl('woodL',.09,.08,.14,0,.62,0,8);break}
  /* Sonderplättchen ohne festen Platz: Steg über das Reisfeld, Dorftor, Pilgerzug, Fischerboot, Glücksdrache, Hof, Bonsai */
  if(t.feat==='steg'&&t.path.length)for(const p of t.path){let acc=0;for(let i=1;i<p.length;i++){const ax=p[i-1][0],az=p[i-1][1],dx=p[i][0]-ax,dz=p[i][1]-az,l=Math.hypot(dx,dz),ry=Math.atan2(dx,dz);for(let u=acc;u<l;u+=.3){const lx=ax+dx*u/l,lz=az+dz*u/l;if(hexDl(lx,lz)<.6)continue;at(t.x+lx,t.z+lz,ry,height(t.x+lx,t.z+lz)+.16);box('woodL',1.5,.06,.24,0,0,0);if(Math.round(u/.3)%5===0&&i%2)for(const sx of[-.72,.72]){cyl('woodD',.045,.05,.8,sx,.2,0,6);}}acc=(.3-(l-acc)%.3)%.3}}
  if(t.feat==='dorftor'&&t.path.length){const p=t.path[0],i=p.length>>1,gx=t.x+p[i][0],gz=t.z+p[i][1],S=1.32;MX=new THREE.Matrix4().makeRotationY(Math.atan2(p[i+1][0]-p[i-1][0],p[i+1][1]-p[i-1][1])).scale(new THREE.Vector3(S,S,S)).setPosition(gx,height(gx,gz)-.03,gz);
    for(const sx of[-1,1]){for(const sz of[-.55,.55]){cyl('red',.15,.17,2.9,sx*1.3,1.45,sz,10);cyl('stone',.24,.28,.22,sx*1.3,.1,sz,8);cyl('gold',.165,.165,.1,sx*1.3,2.5,sz,10)}
      box('stone',1.5,.5,.8,sx*2.25,.2,0);box('plaster',1.4,1.5,.4,sx*2.25,1.15,0);box('woodD',1.44,.1,.44,sx*2.25,1.45,0);box('tile',1.7,.1,.75,sx*2.25,2.02,.3,0,.5,0);box('tile',1.7,.1,.75,sx*2.25,2.02,-.3,0,-.5,0);box('woodD',1.75,.1,.12,sx*2.25,2.22,0);
}
    for(const sz of[-.55,.55])box('woodD',3.3,.24,.26,0,2.82,sz);box('woodD',.26,.2,1.5,-1.3,2.98,0);box('woodD',.26,.2,1.5,1.3,2.98,0);
    box('tile',4.7,.1,1.6,0,3.22,.64,0,.42,0);box('tile',4.7,.1,1.6,0,3.22,-.64,0,-.42,0);for(const sx of[-1,1])box('tileEnd',.1,.12,2.9,sx*2.36,3.2,0);
    box('plaster',2.5,.95,1.15,0,3.95,0);box('woodD',2.56,.08,1.2,0,3.5,0);box('paperD',1.7,.4,1.18,0,4,0);for(const sx of[-1,0,1])box('woodD',.07,.95,1.2,sx*1.2,3.95,0);
    for(const sz of[-.78,.78]){box('red',3,.06,.06,0,3.82,sz);for(let j=-3;j<=3;j++)box('red',.05,.34,.05,j*.48,3.66,sz)}
    box('tile',3.8,.1,1.35,0,4.72,.52,0,.5,0);box('tile',3.8,.1,1.35,0,4.72,-.52,0,-.5,0);box('woodD',3.9,.13,.16,0,5.08,0);for(const sx of[-1,1]){sph('gold',.13,sx*1.85,5.26,0,.7,1.5,.6);box('plaster',.06,.5,.9,sx*1.86,4.6,0)}
    box('banD',1.3,.55,.04,0,2.42,.7);sph('gold',.12,0,2.42,.73,1,1,.3);for(const sx of[-1,1]){lantern(sx*.95,2.25,.75,.85);lantern(sx*.95,2.25,-.75,.85)}}
  if(t.feat==='pilger'&&t.path.length){const p=t.path[0],cl=[0];for(let i=1;i<p.length;i++)cl.push(cl[i-1]+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]));const L=cl[cl.length-1],N=9;
    for(let k=0;k<N;k++){if(k===4)continue;const car=k===3||k===5,d=car?L/2+(k-4)*1.02:L/2+(k-(N-1)/2)*.68+(r()-.5)*.2;let i=1;while(i<p.length-1&&cl[i]<d)i++;const f=(d-cl[i-1])/(cl[i]-cl[i-1]||1),dx=p[i][0]-p[i-1][0],dz=p[i][1]-p[i-1][1],l=Math.hypot(dx,dz)||1,sd=car?0:(k%2?1:-1)*(.22+.18*r()),lx=p[i-1][0]+dx*f-dz/l*sd,lz=p[i-1][1]+dz*f+dx/l*sd,sc=car?.92:k===2?.66:.86+.14*r();
      at(t.x+lx,t.z+lz,Math.atan2(dx,dz)+(car?0:(r()-.5)*.3));person({mat:car?'plaster':k%3===1?'rope':'plaster',obi:car?'banD':'woodL',hat:1,staff:!car&&k%4!==3,s:sc});if(k%3===0&&!car)box('rope',.3*sc,.34*sc,.14*sc,0,.72*sc,-.17*sc);
      if(k===5){/* Sänfte mit Schrein-Truhe zwischen den beiden Trägern */MX.multiply(new THREE.Matrix4().makeTranslation(0,0,-1.02));for(const sx of[-.24,.24])cyl('woodD',.03,.03,2.5,sx,.82,0,6,Math.PI/2,0);box('woodD',.72,.05,.95,0,.86,0);
        box('red',.56,.4,.76,0,1.09,0);for(const dz2 of[-.26,.26])box('gold',.58,.42,.05,0,1.09,dz2);box('gold',.12,.12,.02,0,1.12,.39);box('woodD',.62,.06,.82,0,1.31,0);for(const sx of[-1,1])for(const sz of[-1,1])cyl('red',.022,.022,.5,sx*.32,1.13,sz*.43,6);
        {const g=new THREE.ConeGeometry(.62,.3,4);g.rotateY(Math.PI/4);g.scale(1,1,1.25);g.translate(0,1.52,0);add('tile',g)}sph('gold',.06,0,1.7,0);for(const sx of[-1,1])box('banD',.02,.22,.3,sx*.37,1.2,0)}}}
  if(t.bayN){const[nx,nz,bx,bz]=t.bayN;let f=2;while(f<8&&height(t.x+bx+nx*f,t.z+bz+nz*f)<WL+.05)f+=.15;const jx=t.x+bx+nx*(f-.8),jz=t.z+bz+nz*(f-.8);MX=new THREE.Matrix4().makeRotationY(Math.atan2(-nz,nx)).setPosition(jx,WL+.3,jz);box('woodL',2.3,.06,.7,0,0,0);for(let k=0;k<6;k++)box('woodD',.03,.07,.72,-1.05+k*.42,0,0);for(const sx of[-1,-.2])for(const sz of[-.32,.32])cyl('woodD',.05,.05,.9,sx,-.25,sz,6);cyl('woodD',.06,.06,.5,-1.05,.2,.32,6);cyl('rope',.075,.075,.08,-1.05,.3,.32,8)}
  if(t.feat==='boot'&&t.riv.length){const p=t.riv[0],i=p.length>>1;MX=new THREE.Matrix4().makeRotationY(Math.atan2(-(p[i+1][1]-p[i-1][1]),p[i+1][0]-p[i-1][0])).setPosition(t.x+p[i][0],WL+.26,t.z+p[i][1]);const B=MX.clone();MX=B.clone().scale(new THREE.Vector3(1.65,1.6,1.6));boat();MX=B.clone();const dy=-.13;
    for(const px of[-1.25,-.35])for(const pz of[-.36,.36])cyl('woodD',.03,.03,.78,px,dy+.39,pz,6);for(const sd of[-1,1])box('thatch',1.2,.05,.52,-.8,dy+.9,sd*.22,0,sd*.5,0);box('woodD',1.24,.04,.06,-.8,dy+1.02,0);box('blanket',.7,.04,.5,-.8,dy+.03,0);
    cyl('thatch',.17,.14,.24,.25,dy+.12,.14,10);cyl('thatch',.14,.12,.2,.55,dy+.1,-.16,10);for(let k=0;k<4;k++)sph('#b9c4cc',.05,.25+(k%2)*.08-.04,dy+.25,.1+(k>1?.09:0),1.8,.6,.8);cyl('woodD',.022,.022,1.2,-1.72,dy+.6,0,6);box('lamp',.16,.18,.16,-1.72,dy+1.25,0);box('woodD',.22,.03,.22,-1.72,dy+1.36,0);
    cyl('woodL',.016,.012,2.6,1.75,dy+.95,-.2,5,0,-1.15);cyl('#d8d8d0',.004,.004,.75,2.92,dy+1.1,-.2,4);MX=B.clone().multiply(new THREE.Matrix4().makeTranslation(1.05,dy,-.05));person({mat:'cloth',hat:1,s:.9});MX=B.clone().multiply(new THREE.Matrix4().makeTranslation(-.75,dy+.02,.05));person({mat:'kimono',sit:1,s:.85})}
  if(t.tun){const p=t.riv[0],i=5;MX=new THREE.Matrix4().makeRotationY(Math.atan2(-(p[i+1][1]-p[i-1][1]),p[i+1][0]-p[i-1][0])).setPosition(t.x+p[i][0],WL+.17,t.z+p[i][1]);boat();lantern(.9,.75,0,.8);MX.multiply(new THREE.Matrix4().makeTranslation(-.3,-.1,0));person({sit:1})}
  if(t.feat==='drache'){/* Glücksdrache als Pappmaché-Tanzdrache: kantige Trommelsegmente, großer Kopf mit offenem Maul, Hörnern, Mähne und Bart */
    const M0=new THREE.Matrix4().makeRotationY(.6).setPosition(t.x,baseH(t.x,t.z)+9.5,t.z),Y1=new V3(0,1,0),N=17,P=u=>new V3((u-.5)*9.4,Math.sin(u*9)*.9,Math.sin(u*5.5)*1.8);MX=M0;
    const flat=g=>{g=g.index?g.toNonIndexed():g;g.computeVertexNormals();return g};
    const lim=(k,g,b,d,len,f=1)=>{d=d.clone().normalize();g.translate(0,len/2,0);g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y1,d));g.translate(b.x,b.y,b.z);add(k,f?flat(g):g)};// Teil von b aus in Richtung d
    const fin=(k,r0,len,b,d,th=.3,tw=0)=>{const g=new THREE.ConeGeometry(r0,len,3);g.scale(1,1,th);if(tw)g.rotateY(tw);lim(k,g,b,d,len)};
    const C=['red','orange','amber'],rad=u=>.22+.3*Math.sin(Math.min(1,u*1.5+.08)*Math.PI*.5);
    for(let i=0;i<N;i++){const u0=i/N,u1=(i+1)/N,a=P(u0),b=P(u1),d=b.clone().sub(a),len=d.length(),rr=rad((u0+u1)/2)*(.94+r()*.12);
      const g=new THREE.CylinderGeometry(rr*(1.02+r()*.06),rr*.9,len*1.06,8,1);g.rotateY(r()*3);g.rotateZ((r()-.5)*.12);lim(C[i%3],g,a,d,len);// Trommelsegment, leicht schief wie Pappmaché
      {const g2=new THREE.CylinderGeometry(rr*.78,rr*.72,len*1.08,6,1);g2.translate(0,0,0);const o=new V3(0,-rr*.32,0);lim('gold',g2,a.clone().add(o),d,len)}// heller Bauch
      const m=a.clone().add(b).multiplyScalar(.5),up=new V3(0,1,0),bk=d.clone().normalize().multiplyScalar(-.55);if(i>0)fin(i%2?'amber':'red',rr*.55,rr*1.25,m.clone().add(new V3(0,rr*.82,0)),up.clone().add(bk))}// Rückenzacke
    {const a=P(0),d=P(0).sub(P(.05)).normalize();for(const[s,k]of[[-1,'amber'],[0,'red'],[1,'orange']])fin(k,.22,.95,a,d.clone().add(new V3(0,.45*s+.2,.5*s)),.25)}// Schwanzflamme
    /* Kopf: aus Querschnitten gezogene Pappmaché-Form (Schädel mit Stirnwulst und aufgestülpter Schnauze, eigener Unterkiefer), dahinter ein Blattkragen */
    const e=P(1),te=P(1).sub(P(.96)),HS=1.3,HM=M0.clone().multiply(new THREE.Matrix4().makeTranslation(e.x+.3,e.y+.08,e.z)).multiply(new THREE.Matrix4().makeRotationY(Math.atan2(-te.z,te.x))).multiply(new THREE.Matrix4().makeRotationZ(.14)).multiply(new THREE.Matrix4().makeScale(HS,HS,HS)),JM=HM.clone().multiply(new THREE.Matrix4().makeTranslation(-.1,-.1,0)).multiply(new THREE.Matrix4().makeRotationZ(-.46));
    MX=HM;t.dHead=new V3(.5,.2,0).applyMatrix4(MX).toArray();
    const loft=(k,S,n=10,p=.75)=>{const R=S.map(([x,w,yT,yB])=>{const a=[];for(let j=0;j<n;j++){const th=j/n*6.2832,c=Math.cos(th),s=Math.sin(th);a.push(new V3(x,(yT+yB)/2+(yT-yB)/2*Math.sign(s)*Math.pow(Math.abs(s),p),w*Math.sign(c)*Math.pow(Math.abs(c),p)))}return a}),v=[],T=(a,b,c)=>v.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z),L=S.length-1;
      for(let i=0;i<L;i++)for(let j=0;j<n;j++){const a=R[i][j],b=R[i+1][j],c=R[i+1][(j+1)%n],d=R[i][(j+1)%n];T(a,b,c);T(a,c,d)}
      const c0=new V3(S[0][0],(S[0][2]+S[0][3])/2,0),c1=new V3(S[L][0],(S[L][2]+S[L][3])/2,0);for(let j=0;j<n;j++){T(c0,R[0][j],R[0][(j+1)%n]);T(c1,R[L][(j+1)%n],R[L][j])}
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(v.length/3*2),2));g.computeVertexNormals();add(k,g)};
    const leaf=(k,b,d,len,wid,th=.22,n=new V3(1,0,0))=>{const g=new THREE.OctahedronGeometry(1,0),p=g.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i);p.setXYZ(i,p.getX(i)*wid,(y>0?y*.7:y*.3)*len+len*.3,p.getZ(i)*wid*th)}d=d.clone().normalize();const nn=n.clone().addScaledVector(d,-n.dot(d)).normalize(),w=new V3().crossVectors(d,nn);g.applyMatrix4(new THREE.Matrix4().makeBasis(w,d,nn).setPosition(b));add(k,flat(g))};
    const at=(S,x,c)=>{let i=0;while(i<S.length-2&&S[i+1][0]<x)i++;const f=Math.max(0,Math.min(1,(x-S[i][0])/(S[i+1][0]-S[i][0])));return S[i][c]+(S[i+1][c]-S[i][c])*f},tooth=(x,y,z,l,up)=>fin('kimono',l*.36,l,new V3(x,y,z),new V3(.12,up,0),1);
    const SK=[[-.6,.44,.5,-.3],[-.32,.56,.74,-.2],[0,.6,.86,-.06],[.28,.52,.66,0],[.58,.38,.42,.05],[.98,.35,.4,.1],[1.3,.41,.52,.17],[1.52,.27,.44,.26]],JW=[[-.05,.4,.02,-.24],[.5,.39,0,-.24],[1,.31,.02,-.19],[1.3,.19,.07,-.07]];
    for(let j=0;j<11;j++){const a=(j-5)/5*2.5,c=Math.cos(a),s=Math.sin(a);leaf(j%2?'orange':'red',new V3(-.5,.2+c*.36,s*.42),new V3(-.5,c,s),.98,.3)}// Kragen, vordere Reihe
    for(let j=0;j<10;j++){const a=(j-4.5)/5*2.5,c=Math.cos(a),s=Math.sin(a);leaf('amber',new V3(-.72,.18+c*.34,s*.4),new V3(-.75,c,s),.8,.27)}// hintere Reihe
    loft('amber',SK);loft('red',SK.slice(3).map(([x,w,,yB])=>[x,w*1.04,yB+.03,yB-.06]));// Schädel, rote Lippe
    for(const s of[-1,1]){sph('kimono',.2,.2,.58,s*.46);sph('hair',.1,.345,.6,s*.56);sph('kimono',.03,.41,.66,s*.6);{const g=new THREE.IcosahedronGeometry(.25,0);g.scale(1.1,.5,1);g.rotateX(-s*.35);g.translate(.14,.75,s*.42);add('red',flat(g))}// Auge, Brauenwulst
      {const g=new THREE.IcosahedronGeometry(.15,0);g.translate(1.4,.5,s*.19);add('orange',flat(g))}sph('hair',.04,1.52,.52,s*.2);// Nüstern
      const h0=new V3(-.12,.72,s*.26),d1=new V3(-.45,1,s*.35).normalize(),h1=h0.clone().addScaledVector(d1,.62);lim('gold',new THREE.CylinderGeometry(.065,.1,.66,6),h0,d1,.66);lim('gold',new THREE.CylinderGeometry(.025,.065,.6,6),h1,new V3(-1,.5,s*.25),.6);lim('gold',new THREE.CylinderGeometry(.02,.05,.36,5),h1,new V3(.35,1,s*.3),.36);// Geweih
      leaf('amber',new V3(-.22,.42,s*.5),new V3(-.5,.45,s),.72,.2,.3,new V3(.3,1,0));leaf('red',new V3(-.22,.42,s*.53),new V3(-.5,.45,s),.5,.11,.3,new V3(.3,1,0));// Ohr
      const w0=new V3(1.22,.3,s*.38),dw=new V3(.55,.15,s).normalize(),w1=w0.clone().addScaledVector(dw,.6);lim('gold',new THREE.CylinderGeometry(.02,.032,.62,5),w0,dw,.62);lim('gold',new THREE.CylinderGeometry(.008,.02,.7,5),w1,new V3(-.45,-.35,s*.7),.7);// Barteln
      for(let j=0;j<5;j++){const x=.5+j*.2;tooth(x,at(SK,x,3)-.04,s*at(SK,x,1)*.84,j===4?.3:.17,-1)}}
    {const g=new THREE.IcosahedronGeometry(.34,0);g.scale(1.3,.8,1);g.translate(.15,-.02,0);add('obi',flat(g))}// Rachen
    MX=JM;loft('amber',JW);loft('red',JW.map(([x,w,yT])=>[x,w*1.04,yT+.06,yT-.03]));loft('red',[[.15,.17,.1,.03],[.6,.2,.12,.05],[.95,.15,.2,.1],[1.12,.08,.3,.24]],8);sph('gold',.16,.78,.3,0);// Unterkiefer, Lippe, Zunge, Perle
    for(const s of[-1,1]){for(let j=0;j<4;j++){const x=.42+j*.22;tooth(x,at(JW,x,2)+.05,s*at(JW,x,1)*.84,j===3?.26:.16,1)}
      for(let j=0;j<6;j++){const x=.02+j*.2;leaf(j%2?'beard':'amber',new V3(x,at(JW,x,3)+.04,s*at(JW,x,1)*.55),new V3(-.55,-1,s*.2),.3+(j%3)*.09,.07,.5,new V3(0,0,1))}}
    for(let j=0;j<3;j++)leaf(j===1?'beard':'amber',new V3(1.1,-.06,(j-1)*.09),new V3(-.3,-1,(j-1)*.2),.6-Math.abs(j-1)*.14,.085,.5,new V3(0,0,1))}// Bart
  if(t.feat==='bauernhof'&&t.hero){const h=t.hero;at(t.x+h.lx+3.6,t.z+h.lz+2.2,.9);hasa();at(t.x+h.lx-3.4,t.z+h.lz+2.6,-.5);hasa()}
  if(t.bonsai)for(let k=0;k<60;k++){const lx=(r()-.5)*2*A,lz=(r()-.5)*2*R;if(!ok(lx,lz)||hexDl(lx,lz)<2||weights(t,lx,lz,t.x+lx,t.z+lz)[3]<.8)continue;at(t.x+lx,t.z+lz,r()*6);bonsai();break}
  if(t.hero&&t.hero.k!==5){const h=t.hero,x=t.x+h.lx,z=t.z+h.lz,ry=(r()-.5)*.8;h.ry=ry;at(x,z,ry);
    if(h.k===2){box('stone',3,.3,3,0,.1,0);let y=.25;for(let i=0;i<3;i++){const s=1-.2*i;box('plaster',1.5*s,.85,1.5*s,0,y+.42,0);for(const sx of[-1,1])for(const sz of[-1,1])cyl('red',.07,.07,.85,sx*.78*s,y+.42,sz*.78*s,8);box('red',1.7*s,.1,1.7*s,0,y+.86,0);pyr('tile',3.1*s,.6,y+.88);y+=1.25}cyl('woodD',.03,.06,1.4,0,y+.5,0,8);for(let i=0;i<4;i++)cyl('lamp',.11-.015*i,.11-.015*i,.03,0,y+.3+i*.2,0,10)}
    else if(h.k===4){const B=MX.clone(),LC=['lampR','lamp','lampP','lamp','lampB','lamp'];box('wood',3.6,.5,2.6,0,.25,0);for(let i=0;i<9;i++)box(i%2?'banD':'kimono',.4,.4,.03,-1.6+i*.4,.26,1.31);for(const sx of[-1,1])for(const sz of[-1,1])cyl('red',.08,.08,2,sx*1.6,1.5,sz*1.1,8);box('banD',3.2,1.7,.04,0,1.45,-1.1);box('kimono',3.2,.35,.05,0,2.35,-1.08);box('woodD',3.9,.1,3,0,2.55,0);pyr('tile',4.3,.9,2.6);sph('gold',.09,0,3.55,0);
      cyl('red',.32,.32,.4,-1.1,1.0,-.6,16,Math.PI/2,0);cyl('kimono',.3,.3,.42,-1.1,1.0,-.6,16,Math.PI/2,0);box('wood',.56,.5,.4,-1.1,.72,-.6);
      for(let i=0;i<7;i++)lantern(-1.5+i*.5,2.3-.12*Math.sin(i/6*Math.PI),1.2,.7,LC[i%6]);for(const sx of[-1,1]){for(let i=0;i<3;i++)lantern(sx*1.78,2.25,-.7+i*.7,.6,LC[(i*2+(sx>0?0:2))%6]);
        cyl('woodD',.045,.055,3.4,sx*2.5,1.1,3,6);for(let i=1;i<6;i++){const f=i/6;lantern(mix(sx*1.75,sx*2.5,f),mix(2.5,2.7,f)-.42*Math.sin(f*Math.PI),mix(1.35,3,f),.62,LC[(i+(sx>0?1:4))%6])}}
      for(let i=1;i<8;i++){const f=i/8;lantern(mix(-2.5,2.5,f),2.7-.55*Math.sin(f*Math.PI),3,.62,LC[(i+2)%6])}
      if(t.lite)for(const[dx,dz,m,a]of DANCE){MX=B.clone().multiply(new THREE.Matrix4().makeRotationY(a).setPosition(dx,.5,dz));dancer(m)}
      MX=new THREE.Matrix4().makeRotationY(ry+.4+Math.PI).setPosition(x+1.5,height(x+1.5,z+3.6),z+3.6);person({mat:'cloth'});MX=new THREE.Matrix4().makeRotationY(ry-.5+Math.PI).setPosition(x-.9,height(x-.9,z+3.9),z+3.9);person({s:.8});MX=new THREE.Matrix4().makeRotationY(ry+Math.PI).setPosition(x+.3,height(x+.3,z+4.3),z+4.3);person({mat:'banR',s:.62})}
    else if(h.k===6){const RW=5.5,gi=Math.round(h.dir/(Math.PI/3));MX=new THREE.Matrix4().setPosition(x,height(x,z)-.03,z);tower(3,1);
      for(let i=0;i<6;i++){const a=i*Math.PI/3,cx=Math.cos(a)*RW,cz=Math.sin(a)*RW,L=RW*1.155,ph=-(a+Math.PI/2);if(i===gi){for(const sd of[-1,1]){const ox=-Math.sin(a)*sd,oz=Math.cos(a)*sd;box('stone',L*.32,.5,.5,cx+ox*L*.34,.1,cz+oz*L*.34,ph);box('plaster',L*.32,1.15,.32,cx+ox*L*.34,.9,cz+oz*L*.34,ph);box('tile',L*.32+.1,.12,.6,cx+ox*L*.34,1.52,cz+oz*L*.34,ph);cyl('woodD',.13,.13,2.3,cx+ox*1.0,1.1,cz+oz*1.0,8)}box('woodD',2.5,.16,.3,cx,2.2,cz,ph);box('tile',3,.1,1,cx,2.45,cz,ph);continue}
        box('stone',L,.5,.5,cx,.1,cz,ph);box('plaster',L,1.15,.32,cx,.9,cz,ph);box('tile',L+.1,.12,.6,cx,1.52,cz,ph)}
      {const a=gi*Math.PI/3,ca=Math.cos(a),sa=Math.sin(a);for(const sd of[-1,1]){const gx=x+ca*(RW+.75)-sa*sd*1.75,gz=z+sa*(RW+.75)+ca*sd*1.75;MX=new THREE.Matrix4().makeRotationY(Math.PI/2-a-sd*.25).setPosition(gx,height(gx,gz)-.02,gz);person({mat:'banD',hat:1,staff:1,obi:'woodD'});cyl('stone',.002,.03,.16,.2,1.42,.08,5)}MX=new THREE.Matrix4().setPosition(x,height(x,z)-.03,z)}
      for(let i=0;i<6;i++){if(i===gi||(i+5)%6===gi)continue;const a=Math.PI/6+i*Math.PI/3,cx=Math.cos(a)*RW*1.155,cz=Math.sin(a)*RW*1.155;box('plaster',.8,1.5,.8,cx,1.05,cz,-a);const g=new THREE.ConeGeometry(.85,.5,4);g.rotateY(Math.PI/4-a);g.translate(cx,2.05,cz);add('tile',g)}}
    else if(h.k===7){if(t.lite)for(const[dx,dz,a,sc]of[[0,0,.25-h.dir,1],[1.3,.7,-.6-h.dir,.82],[-.9,1.1,.5-h.dir,.6]]){MX=new THREE.Matrix4().makeRotationY(a).setPosition(x+dx,height(x+dx,z+dz)-.02,z+dz);deer(sc)}}
    else if(h.k===8){person({mat:'cloth',hat:1});for(const[dx,dz]of[[-1,.8],[.3,-1.2]]){MX=new THREE.Matrix4().makeRotationY(dx*3).setPosition(x+dx,height(x+dx,z+dz)-.03,z+dz);bonsai()}MX=new THREE.Matrix4().makeRotationY(ry+.5).setPosition(x+1.7,height(x+1.7,z+.5)-.03,z+.5);bonsaiBig();garden(x,z,!t.lite)}
    else if(h.k===9){const pp=t.path.length?t.path[0]:null,n=pp?pp.length:0;let fx=0,fz=1;if(n>1){fx=pp[n-1][0]-pp[n-2][0];fz=pp[n-1][1]-pp[n-2][1];const l=Math.hypot(fx,fz)||1;fx/=l;fz/=l}
      const sx=x+fx*1.6,sz=z+fz*1.6,mx=x-fx*1.1,mz=z-fz*1.1;MX=new THREE.Matrix4().makeRotationY(Math.atan2(-fx,-fz)).scale(new THREE.Vector3(1.4,1.4,1.4)).setPosition(sx,height(sx,sz)-.05,sz);
      box('stone',2.1,.24,1.9,0,.12,0);box('stone',1.5,.22,1.4,0,.35,0);cyl('stone',.56,.46,.2,0,.56,0,12);cyl('stone',.44,.3,1.15,0,1.23,0,12);sph('stone',.36,0,1.78,0,1,.7,.85);sph('stone',.27,0,2.14,0);for(const e of[-1,1])sph('stone',.06,e*.27,2.1,0,.5,1.5,.8);
      {const c=new THREE.ConeGeometry(.5,.24,16);c.translate(0,2.42,0);add('thatch',c)}box('red',.5,.4,.06,0,1.62,.36,0,-.12);sph('stone',.1,0,1.4,.42,1,1.3,1);cyl('woodD',.022,.022,2.3,.5,1.6,.12,6);for(let i=0;i<3;i++)cyl('gold',.07-.012*i,.07-.012*i,.03,.5,2.62+i*.09,.12,8);
      for(const e of[-1,1]){cyl('stone',.09,.13,.75,e*1.35,.4,.55,8);box('stone',.4,.07,.4,e*1.35,.8,.55);box('lamp',.26,.26,.26,e*1.35,.96,.55);box('stone',.5,.09,.5,e*1.35,1.13,.55);sph('stone',.07,e*1.35,1.22,.55)}
      for(let i=0;i<5;i++)sph(i%2?'red':'gold',.06,-.36+i*.18,.52,.6);cyl('stone',.14,.11,.14,0,.53,.86,8);
      MX=new THREE.Matrix4().makeRotationY(Math.atan2(fx,fz)).setPosition(mx,height(mx,mz)-.02,mz);person({mat:'robe',hat:1,staff:1,obi:'woodD'})}
    else if(h.k===10){box('stone',4.7,.3,4.7,0,.02,0);box('stone',1.3,.14,.9,0,.05,2.7);box('stone',1.1,.14,.5,0,.19,2.5);tower(3,1.05);for(const sx of[-1,1]){cyl('woodD',.04,.05,3.3,sx*2.05,1.7,2.05,6);box('banD',.55,1.6,.03,sx*2.05+.31,2.45,2.05);sph('gold',.07,sx*2.05,3.4,2.05);cyl('stone',.2,.24,.5,sx*.95,.4,2.6,6);box('lamp',.24,.22,.24,sx*.95,.76,2.6);pyr2('stone',.5,.2,.87,sx*.95,2.6)}}
    else if(h.k===13){box('stone',2.7,.24,2.7,0,.1,0);for(const sx of[-1,1])for(const sz of[-1,1])cyl('red',.085,.085,1.75,sx*1.05,1.08,sz*1.05,8);box('woodD',2.5,.1,2.5,0,1.98,0);box('red',2.3,.08,.08,0,.75,-1.05);box('red',.08,.08,2.3,-1.05,.75,0);pyr('tile',3.5,.95,2.02);sph('gold',.1,0,3.02,0);box('wood',1.3,.1,.42,0,.5,-.5);
      MX=new THREE.Matrix4().makeRotationY(ry+.6).setPosition(x+.5,height(x,z)+.2,z+.6);person({mat:'cloth'});
      for(const[a,rad]of[[1.9,3.1],[5,3.6]]){const px=x+Math.cos(a)*rad,pz=z+Math.sin(a)*rad;MX=new THREE.Matrix4().setPosition(px,height(px,pz)-.03,pz);cyl('stone',.22,.26,.14,0,.07,0,8);cyl('stone',.1,.13,.6,0,.44,0,10);box('stone',.42,.08,.42,0,.78,0);box('lamp',.24,.22,.24,0,.93,0);pyr('stone',.6,.24,1.04)}
      for(let i=0;i<9;i++){const u=i/8,a=.2+u*1.5,rad=7.4-u*5,px=x+Math.cos(a)*rad,pz=z+Math.sin(a)*rad;MX=new THREE.Matrix4().makeRotationY(a*3).setPosition(px,height(px,pz)-.02,pz);cyl('stone',.3,.34,.1,0,.03,0,7)}}
    else if(h.k===14){box('stone',1.75,.2,1.55,0,.06,-.15);box('plaster',1.3,.8,1.05,0,.56,-.15);box('woodD',.3,.5,.04,0,.42,.39);pyr('red',2.15,.7,.96);sph('gold',.07,0,1.7,0);
      MX=new THREE.Matrix4().makeRotationY(ry).setPosition(x+Math.sin(ry)*1.05,height(x,z)-.03,z+Math.cos(ry)*1.05);toriiAt(.42);
      for(const[a,rad,sc]of[[2.2,1.5,.5],[4.1,1.7,.38]]){const px=x+Math.cos(a)*rad,pz=z+Math.sin(a)*rad;MX=new THREE.Matrix4().setPosition(px,height(px,pz)-.05,pz);cyl('woodD',.05*sc*2,.08*sc*2,1.6*sc,0,.8*sc,0,6);sph('moss',.75*sc,0,1.7*sc,0,1.3,.5,1.3);sph('moss',.5*sc,.1,2.2*sc,0,1.2,.5,1.2)}}
    else if(h.k===11){box('blanket',2.2,.03,1.6,0,.05,0);MX=new THREE.Matrix4().makeRotationY(ry+.8).setPosition(x-.5,height(x,z),z-.1);person({sit:1});MX=new THREE.Matrix4().makeRotationY(ry-1.2).setPosition(x+.5,height(x,z),z+.2);person({sit:1,mat:'cloth'});
      at(x,z,ry);box('woodD',.3,.12,.3,0,.12,.45);for(const sx of[-1.6,1.6]){cyl('woodD',.03,.03,2,sx,1,-1,6);lantern(sx,1.75,-1,.8)}}
    else if(h.k===12){const B=MX.clone(),L=(dx,dz,a=0)=>{MX=B.clone().multiply(new THREE.Matrix4().makeRotationY(a).setPosition(dx,0,dz))};
      box('wood',1.5,.5,1.5,0,.25,0);box('woodD',1.6,.06,1.6,0,.52,0);for(const sx of[-1,1])for(const sz of[-1,1])cyl('red',.05,.05,.5,sx*.7,.25,sz*.7,6);cyl('woodD',.05,.06,3.1,0,2.05,-.55,8);sph('gold',.09,0,3.62,-.55);
      for(const sx of[-1,1]){box('woodD',.06,.5,.5,sx*.26,.8,.1);}cyl('red',.3,.3,.46,0,1.12,.1,16,0,Math.PI/2);for(const sx of[-1,1])cyl('plaster',.28,.28,.02,sx*.24,1.12,.1,16,0,Math.PI/2);
      for(let k=0;k<4;k++){const a=k*Math.PI/2+.785,px=Math.cos(a)*3.3,pz=Math.sin(a)*3.3;cyl('woodD',.04,.05,2.3,px,1.15,pz,6);for(let i=1;i<6;i++){const f=i/6;lantern(mix(0,px,f),mix(3.5,2.25,f)-.45*Math.sin(f*Math.PI),mix(-.55,pz,f),.75)}}
      for(const[bx,by,bz]of[[-.5,.22,0],[0,.22,0],[.5,.22,0],[-.25,.6,0],[.25,.6,0],[0,.98,0]]){cyl('thatch',.22,.22,.62,-2.6+bx,by,2.3+bz,10,Math.PI/2,0);for(const e of[-.2,.2])cyl('rope',.228,.228,.04,-2.6+bx,by,2.3+bz+e,10,Math.PI/2,0)}
      L(0,.72,Math.PI);MX.multiply(new THREE.Matrix4().makeTranslation(0,.55,0));person({mat:'banD',s:.9});
      const DC=['kimono','cloth','banR','banS','plaster','banD','robe','rope'];for(let k=0;k<8;k++){const a=k*Math.PI/4+.3;L(Math.cos(a)*2.15,Math.sin(a)*2.15,-a+(k%2?.25:-.2));person({mat:DC[k],hat:k%3===0,s:.82+.12*((k*7)%3)/2})}
      MX=new THREE.Matrix4().makeRotationY(ry+1.2).setPosition(x+4.2,height(x+4.2,z+2.4)-.03,z+2.4);hasa();MX=new THREE.Matrix4().makeRotationY(ry-.4).setPosition(x-4.3,height(x-4.3,z-1.6)-.03,z-1.6);hasa()}
    else if(h.k===3){box('wood',3.4,.35,2.6,0,.2,0);for(const sx of[-1,1])for(const sz of[-1,1])cyl('woodD',.08,.08,1.7,sx*1.5,1.2,sz*1.1,8);box('plaster',3,1.5,.08,0,1.15,-1.1);box('paper',1.1,1.1,.05,0,1.05,-1.04);pyr('thatch',4.4,1.3,2.05);box('woodL',1,.12,.5,0,.1,1.55);for(const sx of[-1.5,0,1.5])lantern(sx,1.72,1.18,.9)}
    else{const hk=t.feat==='hokora',S=hk?.9:1.22,TD=hk?2.5:3.3;MX.scale(new THREE.Vector3(S,S,S));
      box('stone',2.3,.22,2.1,0,.08,0);box('stone',1.9,.2,1.7,0,.28,0);box('stone',1,.12,.45,0,.05,1.25);box('stone',.9,.12,.4,0,.2,1.02);
      for(const sx of[-1,1])for(const sz of[-1,1])cyl('red',.06,.065,1,sx*.66,.88,sz*.56,8);box('wood',1.1,.9,.9,0,.83,0);box('paper',.56,.6,.03,0,.8,.46);box('woodD',.03,.6,.04,0,.8,.47);for(const sx of[-1,1])box('gold',.05,.05,.02,sx*.07,.8,.49);
      box('red',1.5,.09,1.3,0,1.32,0);pyr('tile',2.15,.42,1.36);box('red',.72,.24,.62,0,1.76,0);box('paper',.4,.14,.64,0,1.76,0);pyr('tile',1.45,.62,1.88);cyl('gold',.02,.03,.3,0,2.62,0,6);sph('gold',.07,0,2.8,0);
      for(const[cx,cz]of[[-1,-1],[1,-1],[-1,1],[1,1]])sph('gold',.05,cx*1.05,1.4,cz*1.05);
      cyl('rope',.05,.05,1.25,0,1.2,.6,8,0,Math.PI/2);for(const sx of[-.4,0,.4])box('kimono',.1,.22,.02,sx,1.05,.61);cyl('banD',.022,.022,.5,0,.95,.63,5);sph('gold',.05,0,1.2,.66);
      box('woodD',.52,.3,.3,0,.53,.72);for(let j=-2;j<=2;j++)box('wood',.03,.02,.28,j*.1,.69,.72);for(const sx of[-1,1])lantern(sx*.92,1.1,.8,.55);
      {const tx=x+Math.sin(ry)*TD,tz=z+Math.cos(ry)*TD;MX=new THREE.Matrix4().makeRotationY(ry).setPosition(tx,height(tx,tz)-.03,tz);toriiAt(hk?.72:1.08);if(!hk){box('woodD',.5,.34,.06,0,2.02,.03);box('gold',.4,.24,.07,0,2.02,.035);for(const sx of[-1,1])cyl('woodD',.14,.15,.3,sx*1.21,.15,0,10)}}
      for(const sd of hk?[1]:[-1,1])toro(x+Math.cos(ry)*1.5*sd+Math.sin(ry)*(TD-1.2),z-Math.sin(ry)*1.5*sd+Math.cos(ry)*(TD-1.2),.8)}}
  MX=new THREE.Matrix4()}
/* rote Bogenbrücke, wo der Pfad den Fluss kreuzt */

/* ---------- Kleine Überraschungen: selten, je Plättchen höchstens eine, erst aus der Nähe sichtbar ---------- */
const actM=std({vertexColors:true,roughness:.85,side:THREE.DoubleSide}),koiM=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.34,depthWrite:false}),flyM=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
function actor(fn,mat){const old={};for(const k in BK){old[k]=BK[k];delete BK[k]}const sm=MX,lc=LCUR;LCUR=null;MX=new THREE.Matrix4();fn();LCUR=lc;const gs=[];
  for(const k in BK){const c=MAT[k]?MAT[k].color:new THREE.Color(k);for(const g of BK[k]){const n=g.attributes.position.count,a=new Float32Array(n*3);for(let i=0;i<n;i++){a[i*3]=c.r;a[i*3+1]=c.g;a[i*3+2]=c.b}g.setAttribute('color',new THREE.BufferAttribute(a,3));gs.push(g)}delete BK[k]}
  Object.assign(BK,old);MX=sm;const m=new THREE.Mesh(gs.length?mergeGeometries(gs):new THREE.BufferGeometry(),mat||actM);m.receiveShadow=!mat;m.rotation.order='YXZ';return m}
const CW_='#f3f2ec',CK_='#26262a';
function craneM(){sph(CW_,.2,0,.62,0,.85,.75,1.45);sph(CK_,.11,0,.64,-.3,.9,.6,1.3);for(const sx of[-.05,.05])cyl(CK_,.012,.012,.52,sx,.26,0,5);cyl(CW_,.028,.04,.5,0,.95,.24,6,.45,0);sph(CW_,.055,0,1.2,.36);sph('#c23b2e',.032,0,1.245,.35);cyl('#c9a24a',.004,.018,.2,0,1.19,.49,5,Math.PI/2,0)}
function craneFly(){sph(CW_,.16,0,0,0,.8,.7,2.2);cyl(CW_,.025,.03,.6,0,.02,.6,5,Math.PI/2,0);sph(CW_,.05,0,.03,.92);sph('#c23b2e',.028,0,.07,.9);cyl(CK_,.01,.01,.55,0,-.02,-.6,4,Math.PI/2,0)}
function wingM(){box(CW_,.95,.02,.34,.5,0,0);box(CK_,.32,.022,.3,1.05,0,-.03)}
const fput=(G,m,x,z,ry,y)=>{m.position.set(x,y??height(x,z)-.02,z);m.rotation.y=ry||0;G.add(m);return m};
/* Nahfassungen der Tiere: ist die Kamera ganz nah (unter rund 16 Einheiten, bei Geschwindigkeit/Mobil 12), zeigt sich ein fein gebautes Modell,
   sonst das bisherige für die mittlere Distanz. Die Fern-Momentaufnahme (fxSnap) nimmt immer das mittlere. */
const NEARD=Q.has('neard')?+Q.get('neard'):16,nearV=new V3();let SNAPPING=false;
function nearSw(g,mid,near){if(SNAPPING){mid.visible=true;near.visible=false;return false}g.getWorldPosition(nearV);const k=opt.fast||LOW?.75:1,d=nearV.distanceTo(camera.position),on=d<NEARD*k+(near.visible?1:-1);if(on!==near.visible){near.visible=on;mid.visible=!on}return on}
function ell(k,r,x,y,z,sx=1,sy=1,sz=1,rx=0,ry=0,rz=0){const R=r*Math.max(sx,sy,sz);if(LOWP&&R<.008)return;if(LOWL){sx+=LOWL/r;sy+=LOWL/r;sz+=LOWL/r}const g=LOWP?(R<.03?new THREE.SphereGeometry(r,5,3):new THREE.SphereGeometry(r,7,5)):R<.02?new THREE.SphereGeometry(r,10,7):R<.05?new THREE.SphereGeometry(r,14,10):new THREE.SphereGeometry(r,20,14);const T=new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,ry,rz,'YXZ')).premultiply(new THREE.Matrix4().makeTranslation(x,y,z)).multiply(new THREE.Matrix4().makeScale(sx,sy,sz));g.applyMatrix4(T);
  /* vereinfachte Fins: grobe Hilfskugel mit wenigen Kanten */if(FURL&&FURTEX){const c=new THREE.SphereGeometry(r,R<.05?8:11,R<.05?6:8);c.applyMatrix4(T);FURC=c.toNonIndexed()}if(FURL&&FURTEX)FURE={m:T,r};add(k,g)}
/* Hase nah: Körper aus Hinterteil, Rumpf und Brust, lange Hinterläufe, Vorderpfoten, Kopf mit Schnauze, Augen mit Glanzpunkt, Schnurrhaare, Blume (Schwanz) */
function hareN(C,B){const Bk=[0,-.15,-1],Dn=[0,-1,-.3];
  fur(.016,Bk,()=>{ell(C,.1,0,.118,-.03,.96,1,1.45,.12);ell(C,.07,0,.128,.085,.95,1,1.1);for(const sx of[-1,1])ell(C,.062,sx*.06,.095,-.065,.62,1,1.25)});
  fur(.02,Dn,()=>ell(B,.058,0,.095,.08,.8,.72,1.25));
  for(const sx of[-1,1]){fur(.008,[0,0,1],()=>ell(C,.026,sx*.058,.02,.0,.75,.55,2.7));ell(B,.017,sx*.058,.012,.06,.9,.5,1.4);
    fur(.007,Dn,()=>cyl(C,.018,.014,.09,sx*.036,.05,.13,8));ell(B,.018,sx*.036,.01,.142,1,.65,1.35)}
  fur(.011,[0,.15,-1],()=>{ell(C,.062,0,.22,.155,.88,.92,1.12,-.25);ell(C,.036,0,.198,.205,1,.9,1)});fur(.012,Dn,()=>ell(B,.024,0,.186,.213,1,.68,.85));ell('#c9867c',.009,0,.206,.238,1.25,.8,.8);
  cyl('#3a2a24',.0025,.0025,.022,0,.185,.236,4);
  for(const sx of[-1,1]){ell('#1d1612',.015,sx*.043,.232,.18,.75,1,1.05);ell('#ffffff',.0045,sx*.051,.239,.19);fur(.012,[sx*.5,-.5,-.6],()=>ell(B,.014,sx*.022,.19,.2,.9,.8,1));
    for(let i=0;i<3;i++)cyl(C,.001,.0006,.065,sx*.058,.192-i*.006,.214-i*.006,3,0,Math.PI/2+sx*(i-1)*.14)}
  /* Blume: besonders flauschig */fur(.026,null,()=>ell(B,.036,0,.155,-.152,1,1,.85))}
function hareEar(C,In,tip){fur(.007,[0,1,0],()=>ell(C,.03,0,.082,0,1,2.75,.38));ell(In,.021,0,.084,.007,1,2.7,.22);if(tip)ell(CK_,.011,0,.157,0,1.3,1.5,.5)}
/* ---- Fell mit Fins: an jeder Kante der Fellteile steht ein schmaler Streifen nach außen, mit einer Haar-Textur mit Alpha.
   Sichtbar nur dort, wo die Fläche zur Kamera hin kippt (Umriss), daher wirkt der Rand fransig, die Fläche bleibt ruhig. */
function fur(L,flow,fn){if(LOWP){const a=LOWL;LOWL=L*LOWK;try{return fn()}finally{LOWL=a}}if(!FURMODE)return fn();const a=FURL,b=FURF;FURL=L;FURF=flow||null;fn();FURL=a;FURF=b}
let FURT=null,FURM=null;
function furTex(){if(FURT)return FURT;const W=256,H=128,c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d'),r=rng(4711);
  for(let i=0;i<760;i++){const px=r()*W,h=H*(.35+.65*Math.pow(r(),.6)),bend=(r()-.5)*14,w=.8+r()*1.6,v=Math.floor(170+85*r());
    for(const o of[-W,0,W]){const gr=x.createLinearGradient(0,H,0,H-h);gr.addColorStop(0,`rgba(${v},${v},${v},1)`);gr.addColorStop(.7,`rgba(${v},${v},${v},.85)`);gr.addColorStop(1,`rgba(${v},${v},${v},0)`);
      x.strokeStyle=gr;x.lineWidth=w;x.beginPath();x.moveTo(px+o,H);x.quadraticCurveTo(px+o+bend*.3,H-h*.5,px+o+bend,H-h);x.stroke()}}
  FURT=new THREE.CanvasTexture(c);FURT.wrapS=THREE.RepeatWrapping;FURT.colorSpace=THREE.SRGBColorSpace;FURT.anisotropy=4;return FURT}
function furMat(){if(FURM)return FURM;const m=std({vertexColors:true,roughness:.92,map:furTex(),alphaTest:.42,side:THREE.DoubleSide,alphaToCoverage:true});
  m.onBeforeCompile=sh=>{sh.vertexShader='attribute vec3 fn,pn;varying vec3 vFn,vPn;varying float vFv;\n'+sh.vertexShader.replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nvFn=normalize(normalMatrix*fn);vPn=normalize(normalMatrix*pn);vFv=uv.y;');
    sh.fragmentShader='varying vec3 vFn,vPn;varying float vFv;\n'+sh.fragmentShader.replace('#include <alphatest_fragment>','{float sil=1.-abs(dot(normalize(vFn),normalize(vViewPosition)));/* nur am Umriss; der Ansatz am Körper löst sich auf, damit keine Kante zur Fläche entsteht */vec3 vd=normalize(vViewPosition);/* von der Kante her gesehene Fins (nur ein Strich auf der Fläche) verschwinden: sonst zeichnen ihre Ansätze das Kantennetz nach */diffuseColor.a*=smoothstep(.3,.62,sil)*smoothstep(.3,.7,abs(dot(normalize(vPn),vd)))*smoothstep(.0,.35,vFv+.12*sil);\n#ifdef FINDBG\ndiffuseColor.a=1.;\n#endif\n}\n#include <alphatest_fragment>')
      .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(vNormal);').replace('#include <dithering_fragment>','#include <dithering_fragment>\n#ifdef FINDBG\n{float sl=1.-abs(dot(normalize(vFn),normalize(vViewPosition)));gl_FragColor=vec4(sl,sl,sl,1.);}\n#endif')};
  if(Q.has('finred'))m.defines={FINDBG:1};m.customProgramCacheKey=()=>'furfin';FURM=m;return m}
const FTW=.045,_fq=new V3(),_fm=new V3();/* Breite einer Texturkachel in Welteinheiten */
function finGeo(parts){const els=parts.filter(p=>p.el),hid=(p,self)=>{for(const e of els){if(e===self)continue;_fq.copy(p).applyMatrix4(e.el.inv);if(_fq.length()<e.el.r*.99)return true}return false},P=[],N=[],F=[],C=[],U=[],PN=[],r=rng(99);const a=new V3(),b=new V3(),na=new V3(),nb=new V3(),fl=new V3(),e1=new V3(),e2=new V3(),fnv=new V3();
  for(const pt of parts){let g=(pt.gc||pt.g).clone();if(!g.attributes.normal)g.computeVertexNormals();for(const k of Object.keys(g.attributes))if(k!=='position'&&k!=='normal')g.deleteAttribute(k);g=mergeVertices(g,1e-4);/* Normalen der Vorlage behalten: Röhren sind andersherum gewickelt */
    const pos=g.attributes.position,nor=g.attributes.normal,ix=g.index.array,col=MAT[pt.k]?MAT[pt.k].color:new THREE.Color(pt.k),ed=new Map();
    for(let t=0;t<ix.length;t+=3){a.fromBufferAttribute(pos,ix[t]);e1.fromBufferAttribute(pos,ix[t+1]).sub(a);e2.fromBufferAttribute(pos,ix[t+2]).sub(a);fnv.crossVectors(e1,e2);if(fnv.lengthSq()<1e-14)continue;fnv.normalize();na.fromBufferAttribute(nor,ix[t]);if(fnv.dot(na)<0)fnv.negate();
      for(let j=0;j<3;j++){const i0=ix[t+j],i1=ix[t+(j+1)%3],k=i0<i1?i0*1048576+i1:i1*1048576+i0;let q=ed.get(k);if(!q){q=[i0,i1,0,0,0];ed.set(k,q)}q[2]+=fnv.x;q[3]+=fnv.y;q[4]+=fnv.z}}
    if(pt.f)fl.set(...pt.f);else fl.set(0,0,0);
    for(const q of ed.values()){a.fromBufferAttribute(pos,q[0]);b.fromBufferAttribute(pos,q[1]);const len=a.distanceTo(b);if(len<1e-5)continue;if(hid(_fm.addVectors(a,b).multiplyScalar(.5),pt))continue;/* Kanten im Inneren eines anderen Fellteils (Nähte zwischen Kugeln) bekommen keine Fins */na.fromBufferAttribute(nor,q[0]);nb.fromBufferAttribute(nor,q[1]);fnv.set(q[2],q[3],q[4]).normalize();
      const L=pt.L*(.75+.5*r()),da=na.clone().addScaledVector(fl,.9).normalize().multiplyScalar(L),db=nb.clone().addScaledVector(fl,.9).normalize().multiplyScalar(L),u0=r(),u1=u0+len/FTW;
      /* Fuß etwas unter der Fläche, Ausblenden nach den Eckpunkt-Normalen: benachbarte Fins gehen stufenlos ineinander über */const sa=na.clone().multiplyScalar(-L*.3),sb=nb.clone().multiplyScalar(-L*.3),v=[[a.clone().add(sa),na,u0,0],[b.clone().add(sb),nb,u1,0],[b.clone().add(db),nb,u1,1],[a.clone().add(da),na,u0,1]];
      const pn=new V3().subVectors(b,a).cross(da).normalize();for(const i of[0,1,2,0,2,3]){const w=v[i];P.push(w[0].x,w[0].y,w[0].z);N.push(w[1].x,w[1].y,w[1].z);F.push(w[1].x,w[1].y,w[1].z);PN.push(pn.x,pn.y,pn.z);const s=w[3]?1.12:1.02;C.push(col.r*s,col.g*s,col.b*s);U.push(w[2],w[3])}}
    g.dispose()}
  const G=new THREE.BufferGeometry();G.setAttribute('position',new THREE.Float32BufferAttribute(P,3));G.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));G.setAttribute('fn',new THREE.Float32BufferAttribute(F,3));G.setAttribute('pn',new THREE.Float32BufferAttribute(PN,3));G.setAttribute('color',new THREE.Float32BufferAttribute(C,3));G.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));return G}
/* Shells ergänzen die Fins auf der Fläche: einige leicht aufgeblähte Schichten, in denen nur noch die Haarspitzen stehen bleiben
   (Haarzellen aus der Lage auf der Grundfläche, dreiseitig projiziert). FSH = Zahl der Schichten. */
const FSH=Q.has('shells')?+Q.get('shells'):FURMODE===3?3:FURMODE===4?6:0;let SHM=null;
function shellMat(){if(SHM)return SHM;const m=std({vertexColors:true,roughness:.92,alphaTest:.5,side:THREE.DoubleSide});
  m.onBeforeCompile=sh=>{sh.vertexShader='attribute vec3 bp;attribute float hh;varying vec3 vBp,vBn;varying float vH;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvBp=bp;vBn=normal;vH=hh;');
    sh.fragmentShader=`varying vec3 vBp,vBn;varying float vH;
float shH(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
`+sh.fragmentShader.replace('#include <alphatest_fragment>',`{vec3 an=abs(vBn);vec2 q=an.x>an.y&&an.x>an.z?vBp.yz:an.y>an.z?vBp.xz:vBp.xy;q*=380.;vec2 ci=floor(q),f=fract(q)-.5;float r=shH(ci),hl=.45+.55*r;
  vec2 o=vec2(shH(ci+3.1),shH(ci+7.7))-.5;float d=length(f-o*.35);diffuseColor.a=(vH<hl&&d<.5*(1.-vH/hl)+.06)?1.:0.;diffuseColor.rgb*=mix(.62,1.08,vH)*(.85+.3*r);}
#include <alphatest_fragment>`)};
  m.customProgramCacheKey=()=>'furshell';SHM=m;return m}
function shellGeo(parts){const out=[];for(const pt of parts){const g=pt.g,pos=g.attributes.position,nor=g.attributes.normal,n=pos.count,col=MAT[pt.k]?MAT[pt.k].color:new THREE.Color(pt.k);
    const P=new Float32Array(n*3*FSH),N=new Float32Array(n*3*FSH),B=new Float32Array(n*3*FSH),H=new Float32Array(n*FSH),C=new Float32Array(n*3*FSH);
    for(let l=0;l<FSH;l++){const h=(l+1)/FSH,L=pt.L*.85*h;for(let i=0;i<n;i++){const j=(l*n+i)*3,nx=nor.getX(i),ny=nor.getY(i),nz=nor.getZ(i),x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
      P[j]=x+nx*L;P[j+1]=y+ny*L;P[j+2]=z+nz*L;N[j]=nx;N[j+1]=ny;N[j+2]=nz;B[j]=x;B[j+1]=y;B[j+2]=z;H[l*n+i]=h;C[j]=col.r;C[j+1]=col.g;C[j+2]=col.b}}
    const G=new THREE.BufferGeometry();G.setAttribute('position',new THREE.BufferAttribute(P,3));G.setAttribute('normal',new THREE.BufferAttribute(N,3));G.setAttribute('bp',new THREE.BufferAttribute(B,3));G.setAttribute('hh',new THREE.BufferAttribute(H,1));G.setAttribute('color',new THREE.BufferAttribute(C,3));out.push(G)}
  return mergeGeometries(out)}
/* Felltextur auf der Fläche: feine Strähnen in Wuchsrichtung, als Rauschen im Shader (dreiseitig projiziert, Röhren nach ihrer Länge) */
let SFM=null;
function surfMat(){if(SFM)return SFM;const m=std({vertexColors:true,roughness:.9,side:THREE.DoubleSide});
  m.onBeforeCompile=sh=>{sh.vertexShader='attribute vec3 fl;attribute vec2 uv2s;attribute float fm;varying vec3 vSp,vSn,vFl;varying vec2 vUs;varying float vFm;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvSp=position;vSn=normal;vFl=fl;vUs=uv2s;vFm=fm;');
    sh.fragmentShader=`varying vec3 vSp,vSn,vFl;varying vec2 vUs;varying float vFm;
float fH(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float fN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(fH(i),fH(i+vec2(1.,0.)),f.x),mix(fH(i+vec2(0.,1.)),fH(i+vec2(1.,1.)),f.x),f.y);}
float fS(vec2 a){/* a.x quer, a.y längs zur Wuchsrichtung */return fN(vec2(a.x*620.,a.y*70.))*.55+fN(vec2(a.x*1400.,a.y*160.)+7.3)*.3+fN(vec2(a.x*160.,a.y*22.)+3.1)*.15;}
float fP(vec2 c,vec2 f){float l=length(f);vec2 d=l>1e-3?f/l:vec2(0.,1.);return fS(vec2(dot(c,vec2(d.y,-d.x)),dot(c,d)));}
`+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
{float n;if(vFm>.5)n=fS(vec2(vUs.x*.16,vUs.y));else{vec3 w=pow(abs(normalize(vSn)),vec3(4.));w/=w.x+w.y+w.z;n=fP(vSp.zy,vFl.zy)*w.x+fP(vSp.xz,vFl.xz)*w.y+fP(vSp.xy,vFl.xy)*w.z;}
  diffuseColor.rgb*=mix(.66,1.14,n);}`)};
  m.customProgramCacheKey=()=>'fursurf';SFM=m;return m}
function surfGeo(parts){const out=[];for(const pt of parts){const g=pt.g.clone(),n=g.attributes.position.count,col=MAT[pt.k]?MAT[pt.k].color:new THREE.Color(pt.k),C=new Float32Array(n*3),Fl=new Float32Array(n*3),M=new Float32Array(n),U=new Float32Array(n*2);
    const f=pt.f||[0,0,0],tubeUV=!pt.f&&g.attributes.uv,uv=g.attributes.uv;for(let i=0;i<n;i++){C[i*3]=col.r;C[i*3+1]=col.g;C[i*3+2]=col.b;Fl[i*3]=f[0];Fl[i*3+1]=f[1];Fl[i*3+2]=f[2];M[i]=tubeUV&&pt.tube?1:0;if(uv){U[i*2]=uv.getX(i);U[i*2+1]=uv.getY(i)}}
    for(const k of Object.keys(g.attributes))if(k!=='position'&&k!=='normal')g.deleteAttribute(k);g.setAttribute('color',new THREE.BufferAttribute(C,3));g.setAttribute('fl',new THREE.BufferAttribute(Fl,3));g.setAttribute('fm',new THREE.BufferAttribute(M,1));g.setAttribute('uv2s',new THREE.BufferAttribute(U,2));out.push(g)}
  return mergeGeometries(out)}
/* Grenzfransen: wo ein Fellteil aus einem andersfarbigen auftaucht (Latz aus der Brust, Wangen aus dem Kopf) oder wo eine Röhre endet
   (Farbwechsel der Lute), liegt ein flacher Streifen mit der Haar-Textur auf der Nachbarfläche: die Haare fallen fransig hinüber. */
let BDM=null;
function borderMat(){if(BDM)return BDM;BDM=std({vertexColors:true,roughness:.92,map:furTex(),alphaTest:.42,side:THREE.DoubleSide,alphaToCoverage:true,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});return BDM}
function borderGeo(parts){const P=[],N=[],C=[],U=[],r=rng(321),a=new V3(),b=new V3(),c=new V3(),q=new V3(),t=new V3(),nn=new V3();
  const els=parts.filter(p=>p.el),inO=(p,k)=>{for(const e of els){if(e.k===k)continue;q.copy(p).applyMatrix4(e.el.inv);if(q.length()<e.el.r)return true}return false};
  const strip=(p0,p1,n0,n1,d,L,col)=>{const len=p0.distanceTo(p1);if(len<1e-5)return;const u0=r(),u1=u0+len/FTW,l=L*(.8+.4*r()),lift=L*.12;
    const v=[[p0,n0,u0,0],[p1,n1,u1,0],[p1.clone().addScaledVector(d,l).addScaledVector(n1,lift),n1,u1,1],[p0.clone().addScaledVector(d,l).addScaledVector(n0,lift),n0,u0,1]];
    for(const i of[0,1,2,0,2,3]){const w=v[i];P.push(w[0].x,w[0].y,w[0].z);N.push(w[1].x,w[1].y,w[1].z);C.push(col.r,col.g,col.b);U.push(w[2],w[3])}};
  for(const pt of parts){let g=pt.g.clone();for(const k of Object.keys(g.attributes))if(k!=='position'&&k!=='normal')g.deleteAttribute(k);g=mergeVertices(g,1e-4);
    const pos=g.attributes.position,nor=g.attributes.normal,ix=g.index.array,col=MAT[pt.k]?MAT[pt.k].color:new THREE.Color(pt.k),L=pt.L*1.7,V=i=>new V3().fromBufferAttribute(pos,i),Nn=i=>new V3().fromBufferAttribute(nor,i);
    /* 1. Auftauchen aus einem andersfarbigen Teil */
    const ins=new Uint8Array(pos.count);for(let i=0;i<pos.count;i++)ins[i]=inO(a.fromBufferAttribute(pos,i),pt.k)?1:0;
    const cross=(i,j)=>{a.fromBufferAttribute(pos,i);b.fromBufferAttribute(pos,j);let lo=0,hi=1;const ai=ins[i];for(let s=0;s<6;s++){const m=(lo+hi)/2;c.lerpVectors(a,b,m);if((inO(c,pt.k)?1:0)===ai)lo=m;else hi=m}const m=(lo+hi)/2;return[c.lerpVectors(a,b,m).clone(),Nn(i).lerp(Nn(j),m).normalize()]};
    for(let f=0;f<ix.length;f+=3){const v=[ix[f],ix[f+1],ix[f+2]],s=ins[v[0]]+ins[v[1]]+ins[v[2]];if(s===0||s===3)continue;
      const odd=v.find(i=>ins[i]!==(s===1?0:1)),o=v.filter(i=>i!==odd),[p0,n0]=cross(odd,o[0]),[p1,n1]=cross(odd,o[1]);
      /* Richtung: vom sichtbaren Teil hin zur verdeckten Seite, entlang der Fläche */const inV=s===1?V(odd):V(o[0]).add(V(o[1])).multiplyScalar(.5);t.addVectors(p0,p1).multiplyScalar(.5);nn.addVectors(n0,n1).normalize();
      const d=inV.sub(t);d.addScaledVector(nn,-d.dot(nn)).normalize();strip(p0,p1,n0,n1,d,L,col)}
    /* 2. offene Röhrenenden */
    if(pt.tube&&!pt.ns){const cnt=new Map();for(let f=0;f<ix.length;f+=3)for(let j=0;j<3;j++){const i0=ix[f+j],i1=ix[f+(j+1)%3],k=i0<i1?i0*1048576+i1:i1*1048576+i0,e=cnt.get(k);if(e)e[0]++;else cnt.set(k,[1,i0,i1,ix[f+(j+2)%3]])}
      for(const e of cnt.values()){if(e[0]!==1)continue;const p0=V(e[1]),p1=V(e[2]),n0=Nn(e[1]),n1=Nn(e[2]);t.addVectors(p0,p1).multiplyScalar(.5);const d=t.clone().sub(V(e[3]));nn.addVectors(n0,n1).normalize();d.addScaledVector(nn,-d.dot(nn)).normalize();strip(p0,p1,n0,n1,d,L*.45,col)}}
    g.dispose()}
  if(!P.length)return null;const G=new THREE.BufferGeometry();G.setAttribute('position',new THREE.Float32BufferAttribute(P,3));G.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));G.setAttribute('color',new THREE.Float32BufferAttribute(C,3));G.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));return G}
function furActor(fn){FURS.length=0;const m=actor(fn);if(FURS.length){if(FURTEX){const sf=new THREE.Mesh(surfGeo(FURS),surfMat());sf.receiveShadow=true;m.add(sf);const bg=FURB?borderGeo(FURS):null;if(bg){const bm=new THREE.Mesh(bg,borderMat());bm.receiveShadow=true;m.add(bm)}}if(!Q.has('nofins')){const f=new THREE.Mesh(finGeo(FURS),furMat());f.receiveShadow=true;m.add(f)}if(FSH>0){const sm=new THREE.Mesh(shellGeo(FURS),shellMat());sm.receiveShadow=true;m.add(sm)}}FURS.length=0;return m}
/* Fuchs nah, sitzend, nach Foto im Anime-Stil: schmaler Kopf mit langer Schnauze, große Ohren (schwarz außen, hell innen),
   flache Mandelaugen statt Kugeln, weiße Wangenkrause und Latz mit Fransen, schwarze Läufe, dunkle Lute mit heller Spitze */
const _q=new THREE.Quaternion(),_up=new V3(0,1,0);
/* Franse: flacher Zacken (4-seitiger Kegel), Fuß in p, Spitze in Richtung d */
function tuft(k,p,d,len,w,flat=.45){const g=new THREE.ConeGeometry(w,len,4);g.scale(1,1,flat);g.translate(0,len/2,0);const v=new V3(...d).normalize();g.applyQuaternion(_q.setFromUnitVectors(_up,v));g.translate(p[0],p[1],p[2]);add(k,g)}
/* flache Scheibe auf einer Oberfläche: dünne Achse entlang n */
function disc(k,r,c,n,off,sx,sy,rz=0){const v=new V3(...n).normalize();ell(k,r,c[0]+v.x*off,c[1]+v.y*off,c[2]+v.z*off,sx,sy,.18,-Math.asin(v.y),Math.atan2(v.x,v.z),rz)}
/* Loft: Ringe [z, cy, rx, ry] entlang der Achse +z, nur der Bogen a0..a1 (Ellipse x=rx·cos a, y=cy+ry·sin a), als zusammenhängende Fläche.
   Zwei Bögen mit gleichen Ringen schließen nahtlos aneinander (z. B. oben rot, unten weiß). */
function loft(k,rings,a0,a1,sa=10,sub=3){if(LOWP){sa=Math.max(3,Math.ceil(sa/3.5));sub=1}const R=[];for(let i=0;i<rings.length-1;i++)for(let j=0;j<sub;j++){const f=j/sub,s=f*f*(3-2*f),A=rings[i],B=rings[i+1];R.push(A.map((v,m)=>v+(B[m]-v)*(m===0?f:s)))}R.push(rings[rings.length-1]);
  const pos=[],nor=[],uv=[],idx=[];let len=0;for(let i=0;i<R.length;i++){const[z,cy,rx,ry]=R[i],P=R[Math.max(0,i-1)],N=R[Math.min(R.length-1,i+1)],dz=Math.max(1e-4,N[0]-P[0]),drx=(N[2]-P[2])/dz,dry=(N[3]-P[3])/dz,dcy=(N[1]-P[1])/dz;if(i)len+=Math.hypot(z-R[i-1][0],cy-R[i-1][1]);
    for(let j=0;j<=sa;j++){const a=a0+(a1-a0)*j/sa,c=Math.cos(a),sn=Math.sin(a),x=rx*c,y=cy+ry*sn;const nx=c/Math.max(rx,1e-4),ny=sn/Math.max(ry,1e-4),nz=-(nx*drx*c+ny*(dcy+dry*sn));const l=Math.hypot(nx,ny,nz)||1;
      pos.push(x,y,z);nor.push(nx/l,ny/l,nz/l);uv.push((a-a0)/6.283*2,len)}}
  for(let i=0;i<R.length-1;i++)for(let j=0;j<sa;j++){const a=i*(sa+1)+j,b=a+sa+1;idx.push(a,a+1,b,b,a+1,b+1)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.userData.tube=1;add(k,g)}
function foxN(F,W){const K=CK_,B=[0,-.25,-1],Dn=[0,-1,-.2];
  fur(.022,B,()=>{for(const sx of[-1,1])ell(F,.085,sx*.07,.09,-.05,.72,1,1.2);ell(F,.105,0,.2,-.03,.9,1.2,1.05,.3);ell(F,.075,0,.32,.04,.88,1.1,.95,.4);ell(F,.055,0,.4,.085,.9,1,.9,.3)});
  for(const sx of[-1,1]){ell(K,.02,sx*.095,.012,.04,1,.55,1.9);fur(.01,Dn,()=>{cyl(F,.022,.018,.12,sx*.04,.25,.07,10);cyl(K,.019,.016,.19,sx*.04,.1,.08,10)});ell(K,.021,sx*.04,.012,.098,1,.6,1.5)}
  /* heller Latz vom Kinn bis zur Brust */
  fur(.03,Dn,()=>{ell(W,.068,0,.3,.085,.78,1.3,.62,.35);ell(W,.05,0,.39,.12,.8,1,.7,.3)});
  /* Kopf: flacher Schädel, schmale lange Schnauze, leicht abwärts */
  fur(.013,[0,.1,-1],()=>{ell(F,.072,0,.455,.11,1.08,.84,1.1);ell(F,.05,0,.475,.085,1.1,.8,1)});
  /* Schnauze als eine zusammenhängende Fläche vom Schädel bis zur Nase: oben rot, unten der weiße Unterkiefer, nahtlos */
  {const S=[[.07,.452,.058,.056],[.13,.446,.052,.046],[.18,.436,.041,.034],[.23,.426,.03,.024],[.265,.42,.021,.017],[.292,.416,.013,.011],[.304,.415,.004,.004]],lo=-Math.PI/2;
    fur(.007,[0,0,-1],()=>{loft(F,S,lo+1.3,lo+2*Math.PI-1.3,14);loft(W,S,lo-1.3,lo+1.3,8)})}
  ell(K,.0125,0,.418,.299,1.2,.85,.95);cyl(K,.0015,.0015,.026,0,.402,.28,4,.3,0);
  for(const sx of[-1,1]){/* weiße Wangen, Fell fällt nach hinten unten */fur(.03,[sx*.6,-.6,-.8],()=>ell(W,.03,sx*.04,.418,.155,.62,.55,1.3));
    /* Auge: schmaler dunkler Rand, bernsteinfarbene Iris, senkrechte Pupille, Glanz */
    const c=[0,.465,.11],n=[sx*.62,.28,.74],L=Math.hypot(...n),R=.074,e=[c[0]+n[0]/L*R*1.02,c[1]+n[1]/L*R*.86,c[2]+n[2]/L*R*1.06];
    disc(K,.014,e,n,0,1.5,.66,sx*.3);disc('#c98a24',.0115,e,n,.003,1.3,.62,sx*.3);disc('#1a120c',.006,e,n,.0055,.4,1,0);disc('#fff',.0024,[e[0]+sx*.002,e[1]+.003,e[2]],n,.0075,1,1);
    for(let i=0;i<3;i++)cyl('#e6dccb',.0008,.0005,.06,sx*.048,.405-i*.005,.285-i*.012,3,0,Math.PI/2+sx*(i-1)*.12);
    /* große Ohren: schwarz außen, hell innen; Fins geben dem Rand und dem Ohrinneren Haare */
    fur(.01,null,()=>{const o=new THREE.ConeGeometry(.058,.158,4,3);o.rotateY(Math.PI/4);o.scale(1,1,.3);o.rotateZ(-sx*.28);o.translate(sx*.058,.575,.085);add(K,o)});
    fur(.022,[0,1,.3],()=>{const n2=new THREE.ConeGeometry(.042,.118,4,3);n2.rotateY(Math.PI/4);n2.scale(1,1,.22);n2.rotateZ(-sx*.28);n2.translate(sx*.055,.56,.094);add('#efe2c8',n2)})}}
/* buschige Lute, im Ursprung am Rumpf angesetzt, legt sich seitlich um die Pfoten: rot, zur Mitte dunkel, cremefarbene Spitze; lange Fins */
function foxTail(F,W){const pts=[[0,0,0],[0,-.05,-.1],[.07,-.06,-.18],[.17,-.055,-.17],[.24,-.06,-.07],[.25,-.07,.05],[.21,-.08,.15]],N=LOWP?8:24,rr=[];
  const rf=u=>.018+.058*Math.sin(Math.min(1,u*1.25)*Math.PI*.82);for(let i=0;i<N;i++){const u=i/(N-1);rr.push(u<.8?rf(u):rf(.8)*Math.sqrt(Math.max(0,1-Math.pow((u-.8)/.2,2)))+.004)}/* volle, runde Spitze */
  const c=new THREE.CatmullRomCurve3(pts.map(p=>new V3(...p))),P=c.getPoints(N-1),c1=Math.round(N*9/24),c2=Math.round(N*19/24);
  /* tube() wickelt die Dreiecke nach innen; für die beidseitig beleuchtete Fläche umdrehen, sonst wirkt die Röhre von außen hohl und dunkel */const T=(p,r)=>{const g=tube(p,LOWL?r.map(v=>v+LOWL):r,LOWP?5:12),ix=g.index.array;for(let i=0;i<ix.length;i+=3){const t=ix[i+1];ix[i+1]=ix[i+2];ix[i+2]=t}return g};
  fur(.045,null,()=>{add(F,T(P.slice(0,c1+1),rr.slice(0,c1+1)));FURNS=true;add('#5b3524',T(P.slice(c1,c2+1),rr.slice(c1,c2+1)));FURNS=false;/* weiße Spitze minimal dicker, damit sie den dunklen Teil überdeckt */add('#eadcc0',T(P.slice(c2),rr.slice(c2).map(v=>v*1.07)));ell('#eadcc0',.016,P[N-1].x,P[N-1].y,P[N-1].z)})}
function spotter(t,o,q){const tr=o.trees||[],near=(l,lx,lz,f)=>l.some(p=>Math.hypot(p[0]-t.x-lx,p[1]-t.z-lz)<(f||p[2]));
  const free=(lx,lz,rr=.9)=>hexDl(lx,lz)>1.8&&(!t.riv.length||riverD(t,lx,lz)>3)&&(!t.path.length||polyD(t.path,lx,lz)>1.5)&&!t.pads.some(p=>Math.hypot(t.x+lx-p.x,t.z+lz-p.z)<p.r+rr)&&!(t.zr||[]).some(z=>Math.hypot(z[0]-lx,z[1]-lz)<1.3)&&!near(tr,lx,lz,1.2)&&!near(t.keep||[],lx,lz);
  const spot=(pred,n=90,cx=0,cz=0,sp=1)=>{for(let i=0;i<n;i++){const lx=cx+(q()-.5)*2*A*sp,lz=cz+(q()-.5)*2*R*sp;if(hexDl(lx,lz)>1.8&&pred(lx,lz,t.x+lx,t.z+lz))return[lx,lz]}return null};
  const paddy=(lx,lz,x,z)=>{const y=height(x,z);return y<WL-.04&&y>WL-.3&&weights(t,lx,lz,x,z)[1]>.6&&(!t.riv.length||riverD(t,lx,lz)>3.4)&&(!t.path.length||polyD(t.path,lx,lz)>2)};return{free,spot,paddy}}
const keepOut=(t,x,z,r)=>(t.keep||(t.keep=[])).push([x,z,r]);
/* zufällige Kleinigkeiten beim Bauen eines Plättchens */
function fun(t,o){const q=rng(t.id*193+71),G=new THREE.Group(),acts=[],c=[],{free,spot,paddy}=spotter(t,o,q),put=(m,x,z,ry,y)=>fput(G,m,x,z,ry,y);
  if(t.pond)c.push('koi','koi','koi','koi');if(t.ty.includes(1))c.push('crane','crane');if(t.houses.length)c.push('cat','nobori');c.push('fly');
  const fk=Q.get('fun');if(!fk&&q()>(t.pond?.85:.33))return;let kind=c.includes(fk)?fk:c[Math.floor(q()*c.length)];const dup=k=>NB.some(n=>{const u=TILES.get(key(t.q+n[0],t.r+n[1]));return u&&u.fun===k});if(dup(kind))kind='fly';if(dup(kind))return;
  if(kind==='koi'){const P=t.pond,n=1+(q()<.5?1:0);for(let i=0;i<n;i++){const col=['#ff6a1c','#f4ede2','#e23b22'][Math.floor(q()*3)],m=actor(()=>{sph(col,.1,0,0,0,.6,.2,1.7);sph(col==='#f4ede2'?'#ff6a1c':'#fff6ea',.07,0,.012,.05,.55,.2,.9);const g=new THREE.ConeGeometry(.08,.16,4);g.rotateX(Math.PI/2);g.scale(1,.2,1);g.translate(0,0,-.22);add(col,g)},koiM);m.renderOrder=2;G.add(m);
      const rad=P.r*(.28+.25*q()),dir=q()<.5?1:-1,ph=q()*6.28,sp=.16+.1*q();acts.push(tt=>{const a=ph+tt*sp*dir,rr=rad*(1+.18*Math.sin(tt*.11+ph));m.position.set(t.x+P.x+Math.cos(a)*rr,WL+.015,t.z+P.z+Math.sin(a)*rr*.8);m.rotation.y=Math.atan2(-Math.sin(a)*dir,Math.cos(a)*.8*dir)+.28*Math.sin(tt*4.5+ph)})}}
  else if(kind==='crane'){const p=spot(paddy);if(!p)return;
    const n=1+(q()<.45?1:0);for(let i=0;i<n;i++){const x=t.x+p[0]+i*(.8+q()),z=t.z+p[1]+i*(q()-.5)*1.6,y=height(x,z);if(i&&(y>WL-.04||y<WL-.3))continue;const m=put(actor(craneM),x,z,q()*6.28,y),ph=q()*6.28,ry=m.rotation.y;if(i)m.scale.setScalar(.88);
      acts.push(tt=>{m.rotation.x=.62*Math.pow(Math.max(0,Math.sin(tt*.27+ph)),12);m.rotation.y=ry+.5*Math.sin(tt*.05+ph)})}keepOut(t,t.x+p[0],t.z+p[1],2.5)}
  else if(kind==='cat'||kind==='nobori'){const h=t.houses[Math.floor(q()*t.houses.length)],p=spot((lx,lz)=>free(lx,lz,kind==='cat'?.35:.6)&&Math.hypot(lx-h.lx,lz-h.lz)<4.6,60,h.lx,h.lz,.3);if(!p)return;const x=t.x+p[0],z=t.z+p[1],ph=q()*6;
    if(kind==='cat'){const C=['#d9a05b','#2b2b2e','#efe9df','#9a9a9a'][Math.floor(q()*4)],m=put(actor(()=>{sph(C,.15,0,.15,0,.9,1,1.15);sph(C,.1,0,.36,.1);for(const sx of[-1,1]){const g=new THREE.ConeGeometry(.035,.08,4);g.translate(sx*.055,.46,.1);add(C,g)}}),x,z,q()*6.28),tail=actor(()=>cyl(C,.02,.026,.36,0,.18,0,5));tail.position.set(0,.05,-.16);tail.rotation.x=-1;m.add(tail);const ry=m.rotation.y;
      acts.push(tt=>{tail.rotation.z=.6*Math.sin(tt*1.4+ph)*sstep(.1,.8,Math.sin(tt*.19+ph));m.rotation.y=ry+.6*sstep(.75,.95,Math.sin(tt*.07+ph))});keepOut(t,x,z,1)}
    else{const wd=q()*6.28,y0=height(x,z);put(actor(()=>{cyl('woodD',.035,.05,3.6,0,1.8,0,6);sph('gold',.07,0,3.63,0)}),x,z,0,y0-.03);
      ['#2b2b2e','#c8423a','#3b6fb0'].forEach((col,i)=>{const m=put(actor(()=>{const g=new THREE.CylinderGeometry(.15-.02*i,.05,1-.12*i,8,1,true);g.rotateZ(Math.PI/2);g.translate(.52-.06*i,0,0);add(col,g);sph('#fff6ea',.04,.1,.05,.1);sph('#fff6ea',.04,.1,.05,-.1)}),x,z,wd,y0+3.3-.48*i);acts.push(tt=>{m.rotation.y=wd+.3*Math.sin(tt*.9+i*.8+ph);m.rotation.z=-.22+.14*Math.sin(tt*2.1+i*1.7+ph)})});keepOut(t,x,z,3)}}
  else{const p=spot((lx,lz,x,z)=>free(lx,lz,.6)&&height(x,z)>WL+.25&&weights(t,lx,lz,x,z)[3]<.3);if(!p)return;const x=t.x+p[0],z=t.z+p[1],y0=height(x,z),n=2+(q()<.5?1:0);keepOut(t,x,z,2.6);
    for(let i=0;i<n;i++){const g=new THREE.PlaneGeometry(.2,.14),col=new THREE.Color(['#fff3a0','#ffb7d5','#bfe0ff','#ffffff'][Math.floor(q()*4)]),a=new Float32Array(12);for(let k=0;k<4;k++){a[k*3]=col.r;a[k*3+1]=col.g;a[k*3+2]=col.b}g.setAttribute('color',new THREE.BufferAttribute(a,3));g.rotateX(-1.1);
      const m=new THREE.Mesh(g,flyM),ph=q()*6.28,rr=.5+.7*q(),sp=.35+.3*q();m.position.set(x,y0,z);G.add(m);acts.push(tt=>{const a=ph+tt*sp;m.position.set(x+Math.cos(a)*rr,y0+.55+.22*Math.sin(tt*1.3+ph),z+Math.sin(a*1.31)*rr);m.rotation.y=-a;m.scale.x=.2+.8*Math.abs(Math.sin(tt*11+ph))})}}
  if(!acts.length)return;t.fun=kind;if(fk){const m=G.children[0];window.__funP=[m.position.x,m.position.z]}G.visible=false;o.g.add(G);o.fx.push({kind,G,acts})}

/* Sika-Hirsche: Bock, Kuh und Kitz als bewegte Figuren */
function deerA(s,stag){const g=new THREE.Group(),SP='#f3e6d2',BE='#dcbb93',body=actor(()=>{sph('deer',.3,0,.68,0,1.5,.85,.78);sph('deer',.24,.3,.72,0,1,1,.8);sph(BE,.22,0,.58,0,1.6,.6,.62);sph(SP,.13,-.43,.72,0,.55,1,.95);
    for(let i=0;i<9;i++){const u=-.32+(i%5)*.15+(i>4?.07:0),sz=(i>4?-1:1)*(.1+.04*(i%2));sph(SP,.03,u,.9-.03*Math.abs(u)*3,sz,1.2,.5,1)}
    for(const sx of[-.3,.32])for(const sz of[-.1,.1]){cyl('deer',.05,.065,.3,sx,.47,sz,6);cyl('deer',.032,.042,.36,sx+(sx<0?-.02:0),.17,sz,6);cyl(CK_,.032,.03,.05,sx+(sx<0?-.02:0),.025,sz,6)}}),
  neck=actor(()=>{cyl('deer',.075,.115,.5,.12,.2,0,8,0,-.5);sph('deer',.115,.27,.46,0,1.25,.95,.85);sph(BE,.07,.4,.42,0,1.3,.85,.8);sph(CK_,.03,.48,.42,0);for(const sz of[-1,1]){sph('deer',.05,.2,.56,sz*.115,.45,1.1,.8);sph(CK_,.016,.31,.5,sz*.085);
      if(stag){cyl('woodL',.014,.022,.36,.2,.74,sz*.1,5,sz*.35,.12);cyl('woodL',.009,.013,.2,.27,.8,sz*.17,5,sz*.5,-.75);cyl('woodL',.008,.012,.17,.14,.93,sz*.19,5,sz*.9,.5);cyl('woodL',.008,.011,.15,.2,.98,sz*.15,5,sz*.2,-.5)}}}),
  tail=actor(()=>{sph(SP,.05,-.03,-.04,0,.8,1.5,.9);sph(CK_,.02,-.05,-.1,0)});neck.position.set(.36,.82,0);tail.position.set(-.47,.8,0);g.add(body,neck,tail);g.scale.setScalar(s);return{g,neck,tail}}
function deerLife(t,o){const h=t.hero,x=t.x+h.lx,z=t.z+h.lz,q=rng(t.id*77+5),G=new THREE.Group(),acts=[];
  const ca=Math.cos(h.dir),sa=Math.sin(h.dir);for(const[i,[df,dl,da,sc]]of[[.3,-.5,.25,1],[-.5,1.2,-.6,.84],[.9,.9,.5,.58]].entries()){const d=deerA(sc,i===0),ph=q()*6.28,px=x+df*ca-dl*sa,pz=z+df*sa+dl*ca,a=-h.dir+da;fput(G,d.g,px,pz,a,height(px,pz)-.02);
    acts.push(i===0?tt=>{const l=sstep(.1,.7,Math.sin(tt*.07+ph));d.neck.rotation.y=.7*l*Math.sin(tt*.21+ph);d.neck.rotation.z=.12*l;d.tail.rotation.z=.5*Math.pow(Math.max(0,Math.sin(tt*.9+ph)),8)}
      :i===1?tt=>{const gr=sstep(-.2,.35,Math.sin(tt*.09+ph));d.neck.rotation.z=-1.25*gr+.05*gr*Math.sin(tt*5);d.neck.position.y=.82-.1*gr;d.tail.rotation.z=.5*Math.pow(Math.max(0,Math.sin(tt*1.1+ph)),8)}
      :tt=>{const c=tt/11+ph,k=Math.floor(c),f=c-k,mv=Math.min(1,f/.2),an=(k+mv*mv*(3-2*mv))*.8,rr=.75,fx=px+Math.cos(an)*rr,fz=pz+Math.sin(an)*rr;d.g.position.set(fx,height(fx,fz)-.02+(mv<1?.1*Math.abs(Math.sin(mv*Math.PI*4)):0),fz);d.g.rotation.y=-(an+Math.PI/2);d.neck.rotation.y=mv<1?0:.6*Math.sin(tt*.4+ph);d.tail.rotation.z=.6*Math.pow(Math.max(0,Math.sin(tt*1.7+ph)),4)})}
  G.visible=false;o.g.add(G);o.fx.push({kind:'deer',G,acts})}
/* Matsuri-Bühne: Tänzerinnen im Kimono; Bonsai-Garten: Kois ziehen langsam durch den Teich */
const DANCE=[[-.55,.45,'banS',.3],[.35,.55,'kimono',-.2],[1.2,.3,'banR',-.5],[-.1,-.35,'cloth',.1],[.85,-.4,'banS',-.3]];
function dancer(m){const S=.86,tr=m==='banS'||m==='banR'?'kimono':'banD';person({mat:m,obi:m==='banS'?'kimono':'obi',s:S});box('banD',.2*S,.14*S,.1*S,0,.6*S,-.13*S);
  /* Arme setzen an den Schultern an, daran hängen die langen Furisode-Ärmel */
  const poly=(k,P,d)=>{const sh=new THREE.Shape();P.forEach((p,i)=>i?sh.lineTo(p[0],p[1]):sh.moveTo(p[0],p[1]));const g=new THREE.ExtrudeGeometry(sh,{depth:d,bevelEnabled:false});g.translate(0,0,-d/2);g.scale(S,S,1);add(k,g)};
  for(const[sd,lift]of[[1,.13],[-1,-.05]]){const sx=sd*.115,sy=.83,hx=sd*.45,hy=.83+lift,dx=hx-sx,dy=hy-sy,L=Math.hypot(dx,dy);
    cyl(m,.036*S,.055*S,L*S,(sx+hx)/2*S,(sy+hy)/2*S,0,6,0,Math.atan2(-dx,dy));sph('skin',.03*S,(hx+sd*.025)*S,(hy+dy/L*.025)*S,0);sph(m,.062*S,sx*S,sy*S,0);
    const A=[sx+sd*.03,sy+.035],B=[hx-sd*.01,hy+.04],C=[hx-sd*.02,hy-.52],D=[sx+sd*.09,sy-.47];poly(m,[A,B,C,[C[0]-sd*.05,C[1]-.03],D],.05);
    poly(tr,[[C[0]+sd*.002,C[1]+.12],[C[0]+sd*.002,C[1]-.002],[C[0]-sd*.05,C[1]-.034],[D[0]-sd*.002,D[1]-.002],[D[0]-sd*.002,D[1]+.11]],.056)}
  cyl('gold',.085*S,.085*S,.012,.5*S,1.04*S,.02,10,Math.PI/2,0)}
function stageLife(t,o){const h=t.hero,x=t.x+h.lx,z=t.z+h.lz,ry=h.ry||0,c=Math.cos(ry),sn=Math.sin(ry),y=height(x,z)-.03+.5,G=new THREE.Group(),acts=[];
  DANCE.forEach(([dx,dz,mt,a],i)=>{const m=actor(()=>dancer(mt)),ph=i*1.3;G.add(m);acts.push(tt=>{const u=dx+.16*Math.sin(tt*.55+ph),w=dz+.07*Math.sin(tt*1.1+ph);m.position.set(x+u*c+w*sn,y+.035*Math.abs(Math.sin(tt*1.1+ph)),z-u*sn+w*c);m.rotation.y=ry+a+.55*Math.sin(tt*.55+ph);m.rotation.z=.07*Math.sin(tt*1.1+ph)})});
  G.visible=false;o.g.add(G);o.fx.push({kind:'dance',G,acts})}
function koiLife(t,o){const h=t.hero,px=t.x+h.lx-3.7,pz=t.z+h.lz-2.5,y=height(px,pz)+.062,G=new THREE.Group(),acts=[];
  [['#f0642a','#fff6ea',.95,1,0,.085],['#f4ede2','#f0642a',.55,-1,2.1,.11],['#e23b22','#fff6ea',1.2,-1,4,.07],['#f0a02a','#f4ede2',.8,1,5.3,.095]].forEach(([col,c2,rad,dir,ph,sp])=>{
    const m=actor(()=>{sph(col,.1,0,0,0,.6,.2,1.9);sph(c2,.07,0,.012,.05,.55,.2,.9);const g=new THREE.ConeGeometry(.08,.17,4);g.rotateX(Math.PI/2);g.scale(1,.2,1);g.translate(0,0,-.25);add(col,g)});m.receiveShadow=false;G.add(m);
    acts.push(tt=>{const a=ph+tt*sp*dir,rr=rad*(1+.15*Math.sin(tt*.07+ph));m.position.set(px+Math.cos(a)*rr*1.15+.1,y,pz+Math.sin(a)*rr*.8);m.rotation.y=Math.atan2(-Math.sin(a)*dir*1.15,Math.cos(a)*.8*dir)+.22*Math.sin(tt*2.2+ph)})});
  G.visible=false;o.g.add(G);o.fx.push({kind:'gkoi',G,acts})}
/* ---------- Leben, das mit den Gebieten wächst: je größer ein Reisfeld, Dorf, Wald, Fluss oder Pfad, desto mehr ist los ---------- */
const MK={
  farm(t,o,q){const{spot,paddy}=spotter(t,o,q),p=spot(paddy,140);if(!p)return null;const G=new THREE.Group(),acts=[],n=2+(q()<.5?1:0);let k=0;
    for(let i=0;i<40&&k<n;i++){const lx=p[0]+(k?(q()-.5)*4.4:0),lz=p[1]+(k?(q()-.5)*4.4:0),x=t.x+lx,z=t.z+lz;if(hexDl(lx,lz)<1.5||!paddy(lx,lz,x,z))continue;
      const g=new THREE.Group(),up=actor(()=>{cyl(k%2?'#6b7f9c':'cloth',.1,.12,.46,0,.23,0,8);sph('skin',.075,0,.54,0);const h=new THREE.ConeGeometry(.28,.13,12);h.translate(0,.65,0);add('thatch',h);for(const sx of[-1,1])cyl('skin',.028,.028,.42,sx*.13,.24,.13,5,.7,0)});
      up.position.y=.46;g.add(actor(()=>{for(const sx of[-1,1])cyl('#39465e',.045,.05,.5,sx*.07,.25,0,6)}),up);fput(G,g,x,z,q()*6.28,height(x,z));const ph=q()*6.28,sp=.7+.3*q(),ry=g.rotation.y;k++;
      acts.push(tt=>{up.rotation.x=.78+.42*Math.sin(tt*sp+ph);g.rotation.y=ry+.5*Math.sin(tt*.06+ph)})}
    if(k<2)return null;keepOut(t,t.x+p[0],t.z+p[1],3);return{G,acts}},
  scare(t,o,q){const{spot,paddy}=spotter(t,o,q),p=spot(paddy,140);if(!p)return null;const G=new THREE.Group(),x=t.x+p[0],z=t.z+p[1],y=height(x,z),ph=q()*6.28,ry=q()*6.28;
    const m=fput(G,actor(()=>{cyl('woodD',.035,.04,1.9,0,.95,0,6);cyl('woodD',.028,.028,1.5,0,1.42,0,6,0,Math.PI/2);box(q()<.5?'#a8452f':'#4b5f86',.62,.75,.1,0,1.2,0);for(const sx of[-1,1])box('#d9c38a',.16,.2,.08,sx*.68,1.38,0);sph('#e6d6a8',.15,0,1.74,0);const h=new THREE.ConeGeometry(.33,.16,12);h.translate(0,1.9,0);add('thatch',h)}),x,z,ry,y);
    const cr=actor(()=>{sph(CK_,.075,0,.07,0,.85,.8,1.5);sph(CK_,.05,0,.14,.09);cyl('#55565c',.004,.014,.07,0,.13,.16,4,Math.PI/2,0);box(CK_,.06,.012,.12,0,.07,-.13)}),w1=actor(()=>box(CK_,.16,.012,.1,.1,0,0)),w2=actor(()=>box(CK_,.16,.012,.1,-.1,0,0));w1.position.set(.03,.1,0);w2.position.set(-.03,.1,0);cr.add(w1,w2);cr.position.set(.6,1.46,0);m.add(cr);
    keepOut(t,x,z,2.5);return{G,acts:[tt=>{m.rotation.z=.035*Math.sin(tt*.8+ph);const f=sstep(.93,.99,Math.sin(tt*.21+ph)),fl=f*Math.sin(tt*30);w1.rotation.z=.2+.9*fl;w2.rotation.z=-.2-.9*fl;w1.scale.x=w2.scale.x=.25+.75*f;cr.position.y=1.46+.12*f;cr.rotation.y=1.2*Math.sin(tt*.13+ph)+.25*Math.sin(tt*1.7)}]}},
  market(t,o,q){if(t.houses.length<2)return null;const{free,spot}=spotter(t,o,q);let cx=0,cz=0;for(const h of t.houses){cx+=h.lx;cz+=h.lz}cx/=t.houses.length;cz/=t.houses.length;const p=spot((lx,lz)=>free(lx,lz,1.7),90,cx,cz,.42);if(!p)return null;
    const G=new THREE.Group(),x=t.x+p[0],z=t.z+p[1],ry=q()*6.28,y=height(x,z)-.03,ca=Math.cos(ry),sa=Math.sin(ry),roof=q()<.5?'cloth':'red';
    fput(G,actor(()=>{for(const sx of[-.9,.9])for(const sz of[-.55,.45])cyl('woodD',.04,.04,sz<0?1.75:1.5,sx,sz<0?.87:.75,sz,6);box(roof,2.1,.05,1.35,0,1.66,-.05,0,.24,0);box('woodL',1.8,.5,.6,0,.3,-.1);
      for(let i=0;i<6;i++)sph(['#f0932b','#d94f3a','#8ab04a'][i%3],.085,-.65+i*.26,.63,-.1+(i%2)*.14);box('wood',.42,.26,.42,1.25,.13,.45);sph('#8ab04a',.1,1.2,.34,.4);sph('#8ab04a',.1,1.33,.33,.52)}),x,z,ry,y);
    const W=(ox,oz)=>[x+ox*ca+oz*sa,z-ox*sa+oz*ca],s1=W(0,-.72),s2=W(.25,1),ph=q()*6,a=fput(G,actor(()=>person({mat:'cloth',hat:1})),s1[0],s1[1],ry,y),b=fput(G,actor(()=>person({s:.92})),s2[0],s2[1],ry+Math.PI,y);
    keepOut(t,x,z,2.4);return{G,acts:[tt=>{a.rotation.x=.14*Math.pow(Math.max(0,Math.sin(tt*.5+ph)),3);a.rotation.y=ry+.12*Math.sin(tt*.23);b.rotation.y=ry+Math.PI+.3*Math.sin(tt*.31+ph);b.rotation.z=.035*Math.sin(tt*.8)}]}},
  /* Dorfbewohner: je eine Figur vor oder zwischen den Häusern; sie schlendert zwischen zwei Punkten, fegt oder steht und schaut sich um */
  folk(t,o,q){if(!t.houses.length)return null;const{free,spot}=spotter(t,o,q),h=t.houses[Math.floor(q()*t.houses.length)],okD=(lx,lz)=>weights(t,lx,lz,t.x+lx,t.z+lz)[2]>.5&&t.houses.every(h2=>{const H=HOUSES[h2.v]||HOUSES[0],c=Math.cos(h2.ry),sn=Math.sin(h2.ry),ax=lx-h2.lx,az=lz-h2.lz,u=ax*c-az*sn,v=ax*sn+az*c;return Math.abs(u)>H.w/2+1.25||Math.abs(v)>H.d/2+1.25}),p=spot((lx,lz)=>free(lx,lz,.8)&&okD(lx,lz)&&Math.hypot(lx-h.lx,lz-h.lz)<5.8,140,h.lx,h.lz,.42);if(!p)return null;
    const G=new THREE.Group(),x=t.x+p[0],z=t.z+p[1],ph=q()*6,look=Math.atan2(h.lx-p[0],h.lz-p[1]),k=q(),mats=['kimono','cloth','robe'],mat=mats[Math.floor(q()*3)],hat=q()<.35,sz=.9+q()*.14;
    let p2=null;if(k<.55)for(let i=0;i<30&&!p2;i++){const a=q()*6.283,d=2.4+q()*2.6,lx=p[0]+Math.cos(a)*d,lz=p[1]+Math.sin(a)*d;let ok=true;for(let j=1;j<=6&&ok;j++){const f=j/6,ax=mix(p[0],lx,f),az=mix(p[1],lz,f);ok=free(ax,az,.55)&&okD(ax,az)}if(ok)p2=[lx,lz]}
    if(p2){const m=actor(()=>person({mat,hat,s:sz}));G.add(m);const dx=p2[0]-p[0],dz=p2[1]-p[1],L=Math.hypot(dx,dz),sp=.42+q()*.12,tw=L/sp,pa=4+q()*5,T=2*(tw+pa),ry=Math.atan2(dx,dz);keepOut(t,x,z,.9);keepOut(t,t.x+p2[0],t.z+p2[1],.9);
      return{G,acts:[tt=>{const c=(tt+ph*7)%T,back=c>=T/2,u=Math.min(1,(back?c-T/2:c)/tw),f=back?1-u:u,px=x+dx*f,pz=z+dz*f,mv=u<1;m.position.set(px,height(px,pz)-.03+(mv?.025*Math.abs(Math.sin(tt*5.2+ph)):0),pz);m.rotation.y=mv?ry+(back?Math.PI:0):ry+(back?0:Math.PI)+.5*Math.sin(tt*.3+ph);m.rotation.z=mv?.03*Math.sin(tt*5.2+ph):0}]}}
    const y=height(x,z)-.03;keepOut(t,x,z,1.1);
    if(k<.8){const g=new THREE.Group(),m=actor(()=>{person({mat,hat:1,s:sz});cyl('woodD',.016,.016,1.05,.2,.55,.16,5,-.5,0);box('thatch',.26,.22,.1,.2,.13,.43)});g.add(m);g.position.set(x,y,z);g.rotation.y=look+1.2;G.add(g);
      return{G,acts:[tt=>{const s=Math.sin(tt*1.7+ph);m.rotation.y=.28*s;m.rotation.x=.05+.03*s;g.rotation.y=look+1.2+.6*Math.sin(tt*.06+ph)}]}}
    const m=fput(G,actor(()=>person({mat,hat,s:sz})),x,z,look+Math.PI,y);return{G,acts:[tt=>{m.rotation.y=look+Math.PI+.7*Math.sin(tt*.21+ph);m.rotation.x=.12*Math.pow(Math.max(0,Math.sin(tt*.33+ph)),6)}]}},
  folk2(t,o,q){return MK.folk(t,o,q)},
  cart(t,o,q){if(!t.houses.length)return null;const{free,spot}=spotter(t,o,q),h=t.houses[Math.floor(q()*t.houses.length)],p=spot((lx,lz)=>free(lx,lz,1)&&Math.hypot(lx-h.lx,lz-h.lz)<5.5,80,h.lx,h.lz,.35);if(!p)return null;
    const G=new THREE.Group(),x=t.x+p[0],z=t.z+p[1],ry=q()*6.28,y=height(x,z)-.03,ca=Math.cos(ry),sa=Math.sin(ry),ph=q()*6;
    fput(G,actor(()=>{box('wood',.62,.26,.95,0,.44,0);cyl('woodD',.24,.24,.07,0,.24,.42,12,0,Math.PI/2);for(const sx of[-1,1]){cyl('woodD',.02,.02,.85,sx*.26,.46,-.8,5,Math.PI/2,0);cyl('woodD',.025,.025,.3,sx*.24,.15,-.38,5)}
      for(let i=0;i<7;i++)sph(['#f0932b','#d94f3a','#8ab04a','#e8d27a'][i%4],.09,(i%3-1)*.17,.63+(i>4?.1:0),-.3+Math.floor(i/3)*.27)}),x,z,ry,y);
    const m=fput(G,actor(()=>person({mat:'robe',hat:1})),x-sa*1.25+ca*.2,z-ca*1.25-sa*.2,ry,y);keepOut(t,x,z,1.8);return{G,acts:[tt=>{m.rotation.y=ry+.25*Math.sin(tt*.27+ph);m.rotation.x=.1*Math.pow(Math.max(0,Math.sin(tt*.4+ph)),4)}]}},
  rake(t,o,q){const{free,spot}=spotter(t,o,q),p=spot((lx,lz,x,z)=>free(lx,lz,1.5)&&!(t.zr||[]).some(v=>Math.hypot(v[0]-lx,v[1]-lz)<2.5+v[2])&&hexDl(lx,lz)>2.8&&weights(t,lx,lz,x,z)[3]>.85,140);if(!p)return null;
    const G=new THREE.Group(),x=t.x+p[0],z=t.z+p[1],ph=q()*6.28,ry=q()*6.28,g=new THREE.Group(),up=actor(()=>person({mat:'robe',hat:1,obi:'woodD'}));
    const limb=(k,r,a,b)=>{const d=new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]),c=new THREE.CylinderGeometry(r*.85,r,d.length(),6);c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.clone().normalize()));c.translate((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);add(k,c)};
    const ar=actor(()=>{limb('robe',.045,[.13,0,0],[.03,-.2,.26]);limb('robe',.045,[-.13,0,0],[-.03,-.3,.37]);sph('skin',.035,.03,-.21,.27);sph('skin',.035,-.03,-.31,.38)});ar.position.set(0,.84,.04);
    const rk=actor(()=>{cyl('woodL',.016,.016,1.75,0,0,.3,5,Math.PI/2,0);box('woodL',.5,.035,.05,0,0,1.17);for(let i=0;i<6;i++)box('woodL',.022,.1,.03,-.22+i*.088,-.05,1.17)});rk.position.set(0,.63,.31);rk.rotation.x=.56;g.add(up,ar,rk);fput(G,g,x,z,ry,height(x,z)-.02);keepOut(t,x,z,2);
    return{G,acts:[tt=>{const w=Math.sin(tt*.55+ph)*(1-Math.pow(Math.max(0,Math.sin(tt*.05+ph)),8));rk.position.z=.31+.09*w;rk.position.y=.63-.03*w;ar.rotation.x=-.27*w;up.rotation.x=.06+.04*w;g.rotation.y=ry+.7*Math.sin(tt*.021+ph)}]}},
  zazen(t,o,q){const{free,spot}=spotter(t,o,q),p=spot((lx,lz,x,z)=>free(lx,lz,1.4)&&hexDl(lx,lz)>2.8&&weights(t,lx,lz,x,z)[3]>.85,140);if(!p)return null;
    const G=new THREE.Group(),x=t.x+p[0],z=t.z+p[1],ph=q()*6.28,ry=q()*6.28,y=height(x,z);fput(G,actor(()=>{sph('stone',.42,0,.05,0,1.15,.3,1);for(let i=0;i<3;i++)sph('stone',.11-.025*i,.62,.07+i*.13,.25,1,.6,1)}),x,z,ry,y);
    const m=fput(G,actor(()=>person({mat:'robe',sit:1,obi:'woodD'})),x,z,ry,y+.14);keepOut(t,x,z,2);
    return{G,acts:[tt=>{m.scale.y=1+.012*Math.sin(tt*.7+ph);m.rotation.x=.1*Math.pow(Math.max(0,Math.sin(tt*.045+ph)),12)}]}},
  hare(t,o,q){if(t.ty.filter(v=>v===0).length<2)return null;const{free,spot}=spotter(t,o,q),p=spot((lx,lz,x,z)=>free(lx,lz,1.6)&&hexDl(lx,lz)>2.6&&weights(t,lx,lz,x,z)[0]>.6);if(!p)return null;
    const G=new THREE.Group(),x=t.x+p[0],z=t.z+p[1],br=q()<.5,C=br?'#b89a7a':'#e9e2d6',B=br?'#efe3cf':'#f8f4ee',In=br?'#d9a99a':'#efb9b0',ph=q()*6,rr=.7,m=new THREE.Group(),m0=lowp(()=>{const a=actor(()=>hareN(C,B));for(const sx of[-1,1]){const e=actor(()=>hareEar(C,In,br));e.position.set(sx*.026,.265,.135);e.rotation.set(-.42,0,-sx*.2);a.add(e)}return a});/* mittlere Distanz: dieselbe Form als Low-Poly */
    /* Nahfassung mit beweglichen Ohren */const mN=furActor(()=>hareN(C,B)),ears=[-1,1].map(sx=>{const e=furActor(()=>hareEar(C,In,br));e.position.set(sx*.026,.265,.135);e.rotation.set(-.42,0,-sx*.2);mN.add(e);return e});mN.visible=false;m.add(m0,mN);m.scale.setScalar(1.2);G.add(m);keepOut(t,x,z,1.6);
    return{G,acts:[tt=>{if(nearSw(m,m0,mN)){const tw=Math.pow(Math.max(0,Math.sin(tt*.9+ph)),14);ears.forEach((e,i)=>{e.rotation.x=-.42+.3*tw*(i?1:-.4)+.05*Math.sin(tt*.5+i);e.rotation.z=(i?-1:1)*(.2+.12*tw)})}const c=STUDIO?ph:tt/8.8+ph,k=Math.floor(c),f=STUDIO?.9:c-k,mv=Math.min(1,f/.114),a=(k+mv*mv*(3-2*mv))*.95,px=x+Math.cos(a)*rr,pz=z+Math.sin(a)*rr;m.position.set(px,height(px,pz)-.01+(mv<1?.16*Math.abs(Math.sin(mv*Math.PI*3)):0),pz);m.rotation.y=-a+(mv<1?0:.5*Math.sin(tt*.3+ph))}]}},
  fox(t,o,q){if(t.ty.filter(v=>v===0).length<2)return null;const{free,spot}=spotter(t,o,q),p=spot((lx,lz,x,z)=>free(lx,lz,1.2)&&weights(t,lx,lz,x,z)[0]>.6);if(!p)return null;
    const G=new THREE.Group(),x=t.x+p[0],z=t.z+p[1],F='#cf6a2e',Wt='#f3ece0',ph=q()*6,m=fput(G,new THREE.Group(),x,z,q()*6.28),/* mittlere Distanz: dieselbe Form als Low-Poly */m0=lowp(()=>actor(()=>foxN(F,Wt))),tail=lowp(()=>actor(()=>foxTail(F,Wt)));tail.position.set(0,.12,-.1);m0.add(tail);
      /* Nahfassung: die Lute schwingt nur sanft, weil sie um die Pfoten liegt */const mN=furActor(()=>foxN(F,Wt)),tN=furActor(()=>foxTail(F,Wt));tN.position.set(0,.12,-.1);mN.add(tN);mN.visible=false;m.add(m0,mN);
      const ry=m.rotation.y;keepOut(t,x,z,1.5);return{G,acts:[tt=>{nearSw(m,m0,mN);tail.rotation.y=tN.rotation.y=.12*Math.sin(tt*.7+ph);m.rotation.y=ry+.7*sstep(.7,.95,Math.sin(tt*.09+ph))}]}},
  duck(t,o,q){if(t.riv.length!==1||t.pond||t.riv[0].length<24)return null;const p=t.riv[0],G=new THREE.Group(),acts=[],ph=q()*6.28;
    [0,1].forEach(i=>{const m=actor(()=>{const B=i?'#8a6a4a':'#9a968c';sph(B,.13,0,.07,0,.85,.7,1.45);sph('#fff6ea',.05,0,.1,-.17);sph(i?'#8a6a4a':'#2f6b4a',.065,0,.2,.13);box('#e0b030',.05,.022,.09,0,.19,.21)});G.add(m);
      acts.push(tt=>{const tq=tt-i*3.1,u=5+14*(.5+.5*Math.sin(tq*.045+ph)),k=Math.min(p.length-2,Math.floor(u)),f=u-k,dir=Math.cos(tq*.045+ph)>=0?1:-1,tx=p[k+1][0]-p[k][0],tz=p[k+1][1]-p[k][1],l=Math.hypot(tx,tz),sd=(i?.3:-.25)+.12*Math.sin(tq*.21+i);
        m.position.set(t.x+mix(p[k][0],p[k+1][0],f)-tz/l*sd,WL+.03+.012*Math.sin(tt*2.2+i),t.z+mix(p[k][1],p[k+1][1],f)+tx/l*sd);m.rotation.y=Math.atan2(tx*dir,tz*dir)+.12*Math.sin(tt*.9+i);m.rotation.x=.9*Math.pow(Math.max(0,Math.sin(tt*.13+i*2.4+ph)),30)})});return{G,acts}},
  boat(t,o,q){if(t.riv.length!==1||t.pond||t.bridge||t.riv[0].length<24)return null;const p=t.riv[0],i=q()<.5?8:16,tx=p[i+1][0]-p[i-1][0],tz=p[i+1][1]-p[i-1][1],l=Math.hypot(tx,tz),sd=q()<.5?1:-1,nx=-tz/l*sd,nz=tx/l*sd,px=t.x+p[i][0],pz=t.z+p[i][1];
    if(t.path.length&&polyD(t.path,p[i][0]+nx*2.5,p[i][1]+nz*2.5)<1.6)return null;if(t.pads.some(h=>Math.hypot(px+nx*2.6-h.x,pz+nz*2.6-h.z)<h.r+.6))return null;
    const G=new THREE.Group(),ph=q()*6,ry=Math.atan2(-tz,tx);fput(G,actor(()=>{box('wood',.75,.07,1.9,0,0,0);for(const sz of[-.85,-.1,.65])for(const sx of[-1,1])cyl('woodD',.045,.05,.75,sx*.33,-.3,sz,6)}),px+nx*1.5,pz+nz*1.5,Math.atan2(nx,nz),WL+.24);
    const b=fput(G,actor(()=>{boat();MX=new THREE.Matrix4().makeTranslation(-.3,-.1,0);person({mat:'cloth',hat:1,sit:1,staff:1})}),px+nx*.1,pz+nz*.1,ry,WL+.17);b.scale.setScalar(.8);keepOut(t,px+nx*2.2,pz+nz*2.2,1.5);
    return{G,acts:[tt=>{b.rotation.z=.045*Math.sin(tt*.8+ph);b.position.y=WL+.17+.02*Math.sin(tt*1.1+ph)}]}}};
/* MULTI: so viele Plättchen des Gebiets bekommen das Tier (Hasen verteilt, damit man eher einen entdeckt) */
const MULTI={hare:3,folk:2,folk2:3},SHARE={folk:1,folk2:1},RULES=[['R',4,'farm'],['R',8,'scare'],['D',4,'market'],['D',8,'cart'],['D',4,'folk'],['D',8,'folk2'],['S',4,'hare'],['S',8,'fox'],['W',4,'duck'],['W',8,'boat'],['Z',4,'rake'],['Z',8,'zazen']],lifeG=new THREE.Group(),walkers=[];scene.add(lifeG);let lifeDirty=true;
function comps(c){const seen=new Set(),out=[];for(const t of TILES.values()){if(!t.e.includes(c)||seen.has(t)||t.lite)continue;const cm=[],st=[t];seen.add(t);while(st.length){const u=st.pop();cm.push(u);for(let j=0;j<6;j++){if(u.e[j]!==c)continue;const n=TILES.get(key(u.q+NB[j][0],u.r+NB[j][1]));if(n&&!n.lite&&!seen.has(n)&&n.e[(j+3)%6]===c){seen.add(n);st.push(n)}}}out.push(cm)}return out}
const hsK=(id,k)=>{let h=id*2654435761+k.charCodeAt(0)*97+k.length*13;h^=h>>>15;h=Math.imul(h,2246822519);h^=h>>>13;return h>>>0};
function life(){const om=new Map(tileObjs.map(o=>[o.t,o])),want=new Map(),fk=Q.get('life');
  for(const[c,min,kind]of RULES)for(const cm of comps(c)){if(cm.length<(fk?1:min)||(fk&&fk!=='1'&&fk!==kind))continue;const cand=cm.filter(t=>om.has(t)&&!t.hero&&!t.cloud&&!t.hill&&!t.tun),hosts=[],nH=MULTI[kind]||1;cand.sort((a,b)=>hsK(a.id,kind)-hsK(b.id,kind)||a.id-b.id);
    /* Gastgeber hängt nur vom Gebiet ab, nicht von der Baureihenfolge: so sehen alle Spieler dasselbe */
    for(const t of cand){const o=om.get(t);if(hosts.length>=nH)break;if(want.has(o)&&!(SHARE[kind]&&[...want.get(o)].every(k2=>SHARE[k2])))continue;if(o.fx.some(f=>f.kind===kind)){hosts.push(t);continue}const f=MK[kind](t,o,rng(t.id*311+kind.length*17));if(f){f.kind=kind;f.area=1;f.G.visible=false;o.g.add(f.G);o.fx.push(f);hosts.push(t)}}
    for(const host of hosts){const o=om.get(host);want.set(o,(want.get(o)||new Set()).add(kind))}}
  for(const o of tileObjs)for(let i=o.fx.length-1;i>=0;i--){const f=o.fx[i];if(f.area&&!(want.get(o)&&want.get(o).has(f.kind))){o.g.remove(f.G);f.G.traverse(m=>{if(m.geometry)m.geometry.dispose()});o.fx.splice(i,1)}}
  /* Wandermönche: ab 4 Pfadplättchen einer, ab 8 ein zweiter; sie laufen den Pfad hin und her */
  for(const w of walkers){lifeG.remove(w.m);w.m.geometry.dispose()}walkers.length=0;
  for(const cm of comps('P')){if(cm.length<(fk?2:4))continue;const set=new Set(cm),nbP=t=>{const r=[];for(let j=0;j<6;j++){if(t.e[j]!=='P')continue;const n=TILES.get(key(t.q+NB[j][0],t.r+NB[j][1]));if(n&&set.has(n)&&n.e[(j+3)%6]==='P')r.push([j,n])}return r};
    const ends=cm.filter(t=>nbP(t).length===1).sort((a,b)=>a.id-b.id),pts=[],used=new Set();let prev=null,cur=ends[0]||cm.slice().sort((a,b)=>a.id-b.id)[0];
    while(cur&&!used.has(cur)){used.add(cur);const ns=nbP(cur),ie=prev?ns.find(x=>x[1]===prev):null,nx=ns.find(x=>x[1]!==prev&&!used.has(x[1])),pe=[];cur.e.forEach((c,i)=>{if(c==='P')pe.push(i)});const ein=ie?ie[0]:-1,eout=nx?nx[0]:-1;let seg=[];
      if(pe.length===2&&cur.path.length===1){seg=cur.path[0].slice();if(ein===pe[1]||(ein<0&&eout===pe[0]))seg.reverse()}
      else{const leg=e=>cur.path[pe.indexOf(e)];if(ein>=0&&leg(ein))seg=leg(ein).slice();if(eout>=0&&leg(eout))seg=seg.concat(leg(eout).slice().reverse())}
      for(const p of seg)pts.push([cur.x+p[0],cur.z+p[1]]);prev=cur;cur=nx?nx[1]:null}
    if(pts.length<12)continue;const cum=[0];for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));const L=cum[cum.length-1],n=cm.length>=8?2:1,sid=(ends[0]||cm[0]).id;
    for(let i=0;i<n;i++){const m=actor(()=>person(i?{mat:'kimono',hat:1,staff:1,s:.92}:{mat:'robe',hat:1,staff:1,obi:'woodD'}));m.visible=false;lifeG.add(m);walkers.push({m,pts,cum,L,off:(sid*7.3)%L+i*L*.9,sp:.5+.08*i,k:0})}}}
function walkY(x,z){const t=tileAt(x,z);let y=height(x,z);if(t&&t.bridge){const b=t.bridge,hl=b.len/2,bx=t.x+b.lx,bz=t.z+b.lz;if(b.y0===undefined)b.y0=Math.max(height(bx+b.dx*hl,bz+b.dz*hl),height(bx-b.dx*hl,bz-b.dz*hl))-.02;const s=((x-bx)*b.dx+(z-bz)*b.dz)/hl;if(Math.abs(s)<1.2&&Math.abs((x-bx)*b.dz-(z-bz)*b.dx)<1.2)y=Math.max(y,b.y0+.8*(1-Math.min(1,s*s))+.05)}return y}
function lifeTick(tt){if(lifeDirty&&!building&&!queue.length){lifeDirty=false;try{life()}catch(e){console.error('life',e)}}
  for(const w of walkers){const M=1.2,span=Math.max(.1,w.L-2*M);let d=(tt*w.sp+w.off)%(2*span),dir=1;if(d>span){d=2*span-d;dir=-1}d+=M;let k=w.k;if(k>=w.cum.length-1||w.cum[k]>d)k=0;while(k<w.cum.length-2&&w.cum[k+1]<d)k++;w.k=k;
    const a=w.pts[k],b=w.pts[k+1],f=(d-w.cum[k])/Math.max(1e-6,w.cum[k+1]-w.cum[k]),x=mix(a[0],b[0],f),z=mix(a[1],b[1],f);if(cp.set(x,1,z).distanceTo(camera.position)>100){w.m.visible=false;continue}
    w.m.visible=true;w.m.position.set(x,walkY(x,z)-.02+.025*Math.abs(Math.sin(tt*5+w.off)),z);w.m.rotation.y=Math.atan2((b[0]-a[0])*dir,(b[1]-a[1])*dir);w.m.rotation.z=.03*Math.sin(tt*5+w.off)}}
/* Kraniche, die ab und zu über die Landschaft ziehen */
const flock=(()=>{const G=new THREE.Group(),bs=[];for(let i=0;i<5;i++){const b=new THREE.Group(),w1=actor(wingM),w2=actor(wingM);w2.scale.x=-1;b.add(actor(craneFly),w1,w2);const k=Math.ceil(i/2),sd=i%2?1:-1;b.position.set(sd*k*1.6,k*.15,-k*1.8);b.userData={w1,w2,ph:i*.7};G.add(b);bs.push(b)}G.visible=false;scene.add(G);return{G,bs}})();
function flockTick(tt){const per=150,n=Math.floor(tt/per),u=(tt-n*per)/45;if(u>1||SHOT||(GAME&&!TILES.size)){flock.G.visible=false;return}flock.G.visible=true;const a=n*2.4+.6,dx=Math.sin(a),dz=Math.cos(a),L=BR+70,s=(u*2-1)*L,off=((n%3)-1)*Math.min(14,BR*.3);
  flock.G.position.set(dx*s-dz*off,15+1.5*Math.sin(tt*.2),dz*s+dx*off);flock.G.rotation.y=a;for(const b of flock.bs){const f=Math.sin(tt*3.2+b.userData.ph)*.55;b.userData.w1.rotation.z=f;b.userData.w2.rotation.z=-f}}
function bridge(t){const b=t.bridge,x=t.x+b.lx,z=t.z+b.lz,hl=b.len/2,y0=Math.max(height(x+b.dx*hl,z+b.dz*hl),height(x-b.dx*hl,z-b.dz*hl))-.02,ah=.8,N=12,W=1.3,yy=s=>ah*(1-s*s);
  MX=new THREE.Matrix4().makeRotationY(Math.atan2(-b.dz,b.dx)).setPosition(x,y0,z);
  for(let i=0;i<N;i++){const s0=-1+2*i/N,s1=s0+2/N,sm=(s0+s1)/2,ym=(yy(s0)+yy(s1))/2,sl=Math.atan2(yy(s1)-yy(s0),(s1-s0)*hl),L=Math.hypot((s1-s0)*hl,yy(s1)-yy(s0))+.04;
    box('woodL',L,.08,W,sm*hl,ym,0,0,0,sl);for(const sd of[-1,1]){box('red',L,.075,.075,sm*hl,ym+.52,sd*W/2,0,0,sl);box('red',L,.05,.05,sm*hl,ym+.28,sd*W/2,0,0,sl);box('red',L,.16,.06,sm*hl,ym-.08,sd*(W/2-.02),0,0,sl)}}
  for(let i=0;i<=6;i++){const s=-1+i/3,end=i===0||i===6;for(const sd of[-1,1]){cyl('red',.06,.06,end?.86:.6,s*hl,yy(s)+(end?.4:.28),sd*W/2,8);if(end)sph('woodD',.09,s*hl,yy(s)+.9,sd*W/2,1,1.25,1)}}
  for(const s of[-.42,.42])for(const sd of[-1,1])cyl('woodD',.075,.085,1.9,s*hl,yy(s)-.95,sd*W*.4,8);
  MX=new THREE.Matrix4()}

function buildTile(t){const T0=performance.now(),g=new THREE.Group(),r=rng(t.id*7919+5),o={t,g,grass:null,bl:null,pet:null,tmp:[],st:[],fx:[],lights:[]},BS=new THREE.Sphere(new V3(t.x,2,t.z),R+7);lastT=t;LCUR=o.lights;poolDirty=true;gridOf(t);const rLB=t.riv.length&&!t.bay?lbG((lx,lz)=>riverD(t,lx,lz)):null,pLB=t.path.length?lbG((lx,lz)=>polyD(t.path,lx,lz)):null;
  /* Steine im Zengarten vorab festlegen: um sie herum zieht der Rechen Kreise */
  t.zr=[];{const q=rng(t.id*53+1);if(t.ty.includes(3))for(let i=0;i<70&&t.zr.length<5;i++){const lx=(q()-.5)*2*A,lz=(q()-.5)*2*R;if(hexDl(lx,lz)<2.2||weights(t,lx,lz,t.x+lx,t.z+lz)[3]<.8||(t.path.length&&polyD(t.path,lx,lz)<2.4)||(t.riv.length&&riverD(t,lx,lz)<3.2)||t.pads.some(p=>Math.hypot(p.x-t.x-lx,p.z-t.z-lz)<p.r+1.5)||t.zr.some(o=>Math.hypot(o[0]-lx,o[1]-lz)<2.6))continue;t.zr.push([lx,lz,.35+.55*q()*q()])}}
  /* Gelände */
  {const n=LOW?40:72,pos=[],col=[],nor=[],uv=[],az=[],ar=[],ag=[],idx=[],c=new THREE.Color(),c2=new THREE.Color();
    const NN=new V3(),P=(lx,lz)=>{const x=t.x+lx,z=t.z+lz,y=height(x,z),nn=NN.set(y-height(x+.09,z),.09,y-height(x,z+.09)).normalize(),w=weights(t,lx,lz,x,z),wS=w[0],wR=w[1],wD=w[2],wZ=w[3],wM=w[4],k=fbm(x*.9+2,z*.9,3),k2=fbm(x*4,z*4+1,2),d=t.riv.length?(rLB&&rLB(lx,lz)>=2.6?9:riverD(t,lx,lz)):9,dp=t.path.length?(pLB(lx,lz)>=1.15?9:polyD(t.path,lx,lz)):9;
      if(y<WL+.03){if(d<2.6)c.setRGB(.30,.27,.2).lerp(c2.setRGB(.1,.2,.2),sstep(WL,-.9,y));else c.setRGB(.25,.2,.13)}
      else if(d<2.05)c.setRGB(.5,.44,.36).multiplyScalar(.75+.4*k2);
      else{c.setRGB(0,0,0);c2.setRGB(.2,.3,.12).lerp(CL.setRGB(.36,.3,.2),k*.7).lerp(CL.setRGB(.85,.6,.66),.25*k2);c.r+=c2.r*wS;c.g+=c2.g*wS;c.b+=c2.b*wS;
        c2.setRGB(.3,.4,.15).lerp(CL.setRGB(.5,.42,.3),.35+.4*k);c.r+=c2.r*wD;c.g+=c2.g*wD;c.b+=c2.b*wD;
        c2.setRGB(.43,.33,.2).lerp(CL.setRGB(.33,.36,.15),k2*.4);c.r+=c2.r*wR;c.g+=c2.g*wR;c.b+=c2.b*wR;
        c2.setRGB(.83,.79,.68).multiplyScalar(.9+.15*k2);c.r+=c2.r*wZ;c.g+=c2.g*wZ;c.b+=c2.b*wZ;
        c2.setRGB(.27,.4,.14).lerp(CL.setRGB(.42,.42,.18),k*.6);c.r+=c2.r*wM;c.g+=c2.g*wM;c.b+=c2.b*wM}
      if(t.cloud){const rr=Math.hypot(lx,lz);if(rr<4.8){c.lerp(c2.setRGB(.58,.54,.52).multiplyScalar(.75+.5*k2),sstep(4.8,3.6,rr));c.lerp(c2.setRGB(.3,.43,.17),sstep(1.9,1.2,rr))}}
      const ev=t.ge?gs(t.ge,lx,lz):0;if(ev>.01&&y>WL+.03&&d>=2.05){const et=gs(t.gt,lx,lz);c2.setRGB(.5,.41,.29).lerp(CL.setRGB(.62,.57,.49),sstep(.5,.78,k2)*.8).lerp(CL.setRGB(.68,.59,.45),et*.75).multiplyScalar(.88+.24*k);c.lerp(c2,Math.min(1,ev*1.3))}
      if(dp<1.1&&y>WL+.03&&d>=2.05)c.lerp(c2.setRGB(.62,.52,.37).multiplyScalar(.8+.4*k2),sstep(1.1,.7,dp));
      if(nn.y<.8)c.lerp(c2.setRGB(.38,.33,.28),sstep(.8,.6,nn.y));
      pos.push(x,y,z);nor.push(nn.x,nn.y,nn.z);col.push(c.r,c.g,c.b);uv.push(x*.5,z*.5);az.push(y>WL&&dp>1.1?wZ*sstep(.75,.95,nn.y):0);
      /* wo Gras wächst: dort nimmt der Boden in der Ferne dessen Grün an */{let g=y>WL+.1?(1-clamp(wZ*1.6,0,1))*sstep(.7,1.15,dp)*sstep(1.75,2.4,d):0;if(g>0)for(const p of t.pads){const pd=Math.hypot(x-p.x,z-p.z);if(pd<p.r*.9)g*=sstep(p.r*.7,p.r*.9,pd)}if(t.cloud){const rr=Math.hypot(lx,lz);if(rr<4.7&&rr>1.6)g=0}g*=1-Math.min(1,ev*1.15);ag.push(g)}{let m=3;for(const o of t.zr){const dd=Math.hypot(lx-o[0],lz-o[1])-o[2]*.8;if(dd<m)m=dd}ar.push(m)}};
    for(let s=0;s<6;s++){const a0=Math.PI/6+s*Math.PI/3,a1=a0+Math.PI/3,bx=Math.cos(a0)*R,bz=Math.sin(a0)*R,cx=Math.cos(a1)*R,cz=Math.sin(a1)*R,base=pos.length/3,id=(i,j)=>base+i*(n+1)-i*(i-1)/2+j;
      for(let i=0;i<=n;i++)for(let j=0;j<=n-i;j++)P(bx*i/n+cx*j/n,bz*i/n+cz*j/n);
      for(let i=0;i<n;i++)for(let j=0;j<n-i;j++){idx.push(id(i,j),id(i,j+1),id(i+1,j));if(j<n-i-1)idx.push(id(i+1,j),id(i,j+1),id(i+1,j+1))}}
    /* drei Stufen aus denselben Punkten: jede nimmt nur jeden st-ten Punkt. Ein kurzer Saum nach unten (leicht nach innen) schließt Ritzen zwischen Nachbarn verschiedener Stufe */
    const V1=(n+1)*(n+2)/2,sub=st=>{const m=n/st,P2=[],N2=[],C2=[],U2=[],Z2=[],R2=[],G2=[],I2=[],cp=(q,dy,sh)=>{const x=pos[q*3],z=pos[q*3+2];P2.push(x+(t.x-x)*sh,pos[q*3+1]-dy,z+(t.z-z)*sh);N2.push(nor[q*3],nor[q*3+1],nor[q*3+2]);C2.push(col[q*3],col[q*3+1],col[q*3+2]);U2.push(uv[q*2],uv[q*2+1]);Z2.push(az[q]);R2.push(ar[q]);G2.push(ag[q])};
      for(let s=0;s<6;s++){const b0=s*V1,src=(i,j)=>b0+i*(n+1)-i*(i-1)/2+j,base=P2.length/3,id=(i,j)=>base+i*(m+1)-i*(i-1)/2+j;
        for(let i=0;i<=m;i++)for(let j=0;j<=m-i;j++)cp(src(i*st,j*st),0,0);
        for(let i=0;i<m;i++)for(let j=0;j<m-i;j++){I2.push(id(i,j),id(i,j+1),id(i+1,j));if(j<m-i-1)I2.push(id(i+1,j),id(i,j+1),id(i+1,j+1))}
        const sk=P2.length/3;for(let i=0;i<=m;i++)cp(src(i*st,(m-i)*st),.9,.02);
        for(let i=0;i<m;i++){const a=id(i,m-i),b=id(i+1,m-i-1),c=sk+i,d=sk+i+1;I2.push(a,b,c,b,d,c,a,c,b,b,c,d)}}
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P2,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N2,3));g.setAttribute('color',new THREE.Float32BufferAttribute(C2,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U2,2));g.setAttribute('aZ',new THREE.Float32BufferAttribute(Z2,1));g.setAttribute('aR',new THREE.Float32BufferAttribute(R2,1));g.setAttribute('aG',new THREE.Float32BufferAttribute(G2,1));g.setIndex(I2);return g};
    /* Reisfelder behalten in der Ferne die mittlere Stufe, sonst verschwimmen die Dämme */
    {const md=sub(LOW?2:3);keep(o,'terrain',sub(1),terrainMat,true,[md,t.e.includes('R')?md:sub(LOW?4:6)])}}
  /* Rand an offenen Kanten und Fels darunter */
  {const rimG=(E,K)=>{const p2=[],c2=[],u2=[],i2=[],ring=[];for(let s=0;s<6;s++){const a0=-Math.PI/6+s*Math.PI/3,a1=a0+Math.PI/3;for(let i=0;i<E;i++)ring.push([mix(Math.cos(a0),Math.cos(a1),i/E)*R,mix(Math.sin(a0),Math.sin(a1),i/E)*R,s])}
    const RN=ring.length,open=[0,1,2,3,4,5].map(i=>!!GAME||!TILES.has(key(t.q+NB[i][0],t.r+NB[i][1])));
    for(let k=0;k<=K+1;k++)for(let i=0;i<=RN;i++){const[lx,lz]=ring[i%RN],x=t.x+lx,z=t.z+lz,a=Math.atan2(lz,lx);let px=x,pz=z,py,cr;
      if(k===0){py=Math.max(height(x,z),WL-.02);cr=[.24,.36,.13]}
      else{const tt=(k-1)/K,y0=Math.min(height(x,z)-.12,-.05),nz=fbm(x*.13+tt*5+20,z*.13+tt*5,3),n3=fbm(x*.4+tt*14,z*.4+tt*9+5,3),n4=fbm(x*.7+tt*40,z*.7+tt*31,3);
        const sc=1-Math.pow(tt,1.45)*.9+(nz-.5)*.3*sstep(.03,.3,tt)+(n3-.5)*.1*sstep(.02,.2,tt);py=mix(y0,-1.1,sstep(0,.08,tt))-tt*(9+3*((t.id*37)%5)/4)-(nz-.5)*1.6*sstep(.05,.4,tt);px=t.x+lx*sc;pz=t.z+lz*sc;
        const st=.5+.5*Math.sin(py*5+nz*6);cr=tt<.035?[.3+.1*st,.2+.07*st,.13+.04*st]:[.36+.2*n4+.04*st,.33+.18*n4,.36+.17*n4];if(tt>.02&&tt<.3&&n4>.56+tt)cr=[.24,.33,.15]}
      p2.push(px,py,pz);c2.push(cr[0],cr[1],cr[2]);u2.push(i/RN*14,py*.3)}
    for(let k=0;k<=K;k++)for(let i=0;i<RN;i++){if(k===0&&!open[ring[i][2]])continue;const a=k*(RN+1)+i,b=a+RN+1;i2.push(a,a+1,b,b,a+1,b+1)}
    const g2=new THREE.BufferGeometry();g2.setAttribute('position',new THREE.Float32BufferAttribute(p2,3));g2.setAttribute('color',new THREE.Float32BufferAttribute(c2,3));g2.setAttribute('uv',new THREE.Float32BufferAttribute(u2,2));g2.setIndex(i2);g2.computeVertexNormals();return g2};
    keep(o,'rim',LOW?rimG(14,12):rimG(26,20),rockMat,true,[rimG(10,8),rimG(5,5)]);}
  /* Dorf */
  for(const k in BK)delete BK[k];
  for(const h of t.houses)house({...HOUSES[h.v],x:h.x,z:h.z,ry:h.ry,seed:h.seed});
  for(const p of t.path){let acc=0;for(let i=1;i<p.length;i++){acc+=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);if(acc<.7)continue;acc=0;const lx=p[i][0]+(r()-.5)*.3,lz=p[i][1]+(r()-.5)*.3;if(hexDl(lx,lz)<.3||(t.riv.length&&riverD(t,lx,lz)<2.3))continue;
      const x=t.x+lx,z=t.z+lz;EU.set(0,r()*6,0);QT.setFromEuler(EU);SC.set(.36+.14*r(),.08,.3+.1*r());PS.set(x,height(x,z)-.01,z);M4.compose(PS,QT,SC);MX=M4.clone();add('stone',rockG[i%3].clone(),rockF[i%3].clone())}}MX=new THREE.Matrix4();
  if(t.bridge)bridge(t);
  details(t,rng(t.id*131+7));if(!t.lite&&t.hero){const hk=t.hero.k;if(hk===7)deerLife(t,o);else if(hk===4)stageLife(t,o);else if(hk===8)koiLife(t,o)}if(!t.lite&&!t.hero&&!t.cloud&&!t.hill&&!t.tun&&!Q.has('nofun'))fun(t,o);
  if(t.houses.length&&!(t.hero&&t.hero.k===8)){const h=t.houses[0];toro(h.x+Math.sin(h.ry)*3.1+1,h.z+Math.cos(h.ry)*3.1,.95)}
  /* Felsen: Flussufer, Zengarten, Wald */
  {const rk=[];const put=(x,z,s)=>{if(tileAt(x,z)!==t||(t.path.length&&polyD(t.path,x-t.x,z-t.z)<1.3))return;rk.push([x,height(x,z)-.05*s,z,s,r()*6,Math.floor(r()*3)])};
    for(const p of t.riv)for(let i=0;i<(LOW?10:22);i++){const q=p[Math.floor(r()*(p.length-1))],nx=p[1][1]-p[0][1],sd=r()<.5?-1:1,a=r()*6.28,dd=1.25+(r()-.3)*.9;put(t.x+q[0]+Math.cos(a)*dd,t.z+q[1]+Math.sin(a)*dd,.14+.3*r()*r())}
    for(let i=0;i<60;i++){const lx=(r()-.5)*2*A,lz=(r()-.5)*2*R;if(hexDl(lx,lz)<1)continue;const w=weights(t,lx,lz,t.x+lx,t.z+lz),wZ=w[3],wS=w[0];if(wZ>.7){}else if(wS>.7&&r()<.25)put(t.x+lx,t.z+lz,.2+.5*r()*r())}
    for(const o of t.zr)put(t.x+o[0],t.z+o[1],o[2]);
    for(const q of rk){EU.set(0,q[4],0);QT.setFromEuler(EU);SC.setScalar(q[3]);PS.set(q[0],q[1],q[2]);M4.compose(PS,QT,SC);MX=M4.clone();add('rock',rockG[q[5]].clone(),rockL[q[5]].clone());MX=new THREE.Matrix4()}
    for(const q of rk)if(q[3]>.55&&TILES.get(key(t.q,t.r)).e.includes('Z')&&r()<.5){toro(q[0]+1.2,q[2]+.6,.9);break}}
  for(const k in BK){const L=BK[k],mg=l=>l.length>1?mergeGeometries(l):l.length?l[0].clone():null,hi=L.filter(q=>!q.userData.only);let lods;/* Schlüssel, den es nur in der Fernstufe gibt (Ferndach): nah ein entartetes Dreieck als Platzhalter */if(!hi.length){const q=L[0],g=new THREE.BufferGeometry();for(const n in q.attributes){const at=q.attributes[n],ar=at.array.slice(0,3*at.itemSize);if(n==='position')for(let i=3;i<9;i++)ar[i]=ar[i%3];g.setAttribute(n,new THREE.BufferAttribute(ar,at.itemSize))}hi.push(g)}
    const hg=hi.length>1?mergeGeometries(hi):hi[0];
    if(L.some(q=>q.userData.lo!==undefined||q.userData.lf!==undefined||q.userData.only)){const anyLo=hi.some(q=>q.userData.lo!==undefined),md=anyLo?mg(hi.map(q=>q.userData.lo===undefined?q:q.userData.lo).filter(q=>q)):hg,
        fr=mg(L.map(q=>q.userData.only?q:q.userData.lf!==undefined?q.userData.lf:q.userData.lo!==undefined?q.userData.lo:q).filter(q=>q));lods=[md,fr]}
    keep(o,'b_'+k,hg,MAT[k],k!=='paper'&&k.slice(0,4)!=='lamp',lods);delete BK[k]}
  /* Sakura */
  {const pl=[];let tries=0;const hk=t.hero?t.hero.k:0,thin=hk===1||hk===2||hk===11,maxT=Math.round((LOW?8:14)*(hk===1?.4:thin?.5:t.tun?.55:hk===7?1.5:1)),padM=thin?3.2:hk===7?2:1.5,gd=hk===7?[Math.cos(t.hero.dir),Math.sin(t.hero.dir)]:null;while(pl.length<maxT&&tries++<500){const lx=(r()-.5)*2*A,lz=(r()-.5)*2*R;if(hexDl(lx,lz)<1.5)continue;const x=t.x+lx,z=t.z+lz;if(weights(t,lx,lz,x,z)[0]<.62)continue;if(t.riv.length&&riverD(t,lx,lz)<(t.tun?3.7:2.5))continue;if(t.tun&&Math.hypot(lx-t.bridge.lx,lz-t.bridge.lz)<4.6)continue;if(t.path.length&&polyD(t.path,lx,lz)<1.8)continue;if(tries<400&&gs(t.gt,lx,lz)>.3)continue;
      if(gd){const ux=lx-t.hero.lx,uz=lz-t.hero.lz,f=ux*gd[0]+uz*gd[1];if(f>0&&Math.abs(uz*gd[0]-ux*gd[1])<2.9+f*.1)continue}if(pl.some(p=>Math.hypot(p[0]-x,p[1]-z)<(hk===7?2:2.7))||t.pads.some(p=>Math.hypot(p.x-x,p.z-z)<p.r+padM)||(t.keep&&t.keep.some(p=>Math.hypot(p[0]-x,p[1]-z)<p[2])))continue;pl.push([x,z,hk===7?2.7+1.3*r():3.6+2.4*r()])}
    if(t.e.includes('D')&&!t.e.includes('S')&&r()<.8){const h=t.houses[0];if(h){/* Baum beim Haus: liegt die Stelle auf einem Pfad, rückt er seitlich weiter; findet sich kein Platz neben dem Pfad, bleibt er stehen (auch auf Erde) */let tx=h.x+Math.cos(h.ry)*3.6,tz=h.z-Math.sin(h.ry)*3.6;const free=(x,z)=>hexDl(x-t.x,z-t.z)>1.5&&gs(t.gt,x-t.x,z-t.z)<.25&&!t.houses.some(o=>o!==h&&Math.hypot(o.x-x,o.z-z)<3.4)&&!(t.riv.length&&riverD(t,x-t.x,z-t.z)<2.5);
      if(!free(tx,tz))search:for(const rr of[3.6,4.3,5])for(let k=1;k<12;k++){const a=-h.ry+(k&1?1:-1)*Math.ceil(k/2)*.45,x=h.x+Math.cos(a)*rr,z=h.z+Math.sin(a)*rr;if(free(x,z)){tx=x;tz=z;break search}}pl.push([tx,tz,3.4+r()])}}
    if(t.ty.includes(3))for(let k=0;k<80;k++){const lx=(r()-.5)*2*A,lz=(r()-.5)*2*R;if(hexDl(lx,lz)<2.4||(t.feat==='pilger'&&(Math.hypot(lx,lz)<5.4||polyD(t.path,lx,lz)<3.4))||weights(t,lx,lz,t.x+lx,t.z+lz)[3]<.85||(t.riv.length&&riverD(t,lx,lz)<2.6)||(t.path.length&&polyD(t.path,lx,lz)<1.8)||t.pads.some(p=>Math.hypot(p.x-t.x-lx,p.z-t.z-lz)<p.r+1.5))continue;pl.push([t.x+lx,t.z+lz,2.5+r(),1]);break}
    if(t.tun){const p=t.riv[0];for(const[i,sd]of[[6,-1],[18,1],[7,1],[17,-1]]){const dx=p[i+1][0]-p[i-1][0],dz=p[i+1][1]-p[i-1][1],l=Math.hypot(dx,dz);pl.push([t.x+p[i][0]-dz/l*3*sd,t.z+p[i][1]+dx/l*3*sd,4.2+.6*r()])}}
    if(t.hill)for(const a of[.7,2.9,4.6])pl.push([t.x+Math.cos(a)*5.2,t.z+Math.sin(a)*5.2,3+r()]);
    if(gd)for(const sd of[-1,1]){const f=6.7+.4*r(),w=2.35+.3*r();pl.push([t.x+t.hero.lx+gd[0]*f-gd[1]*w*sd,t.z+t.hero.lz+gd[1]*f+gd[0]*w*sd,2.3+.4*r()])}
    const BL=[],BG=[],BGm=[],BGf=[],TQ=new THREE.Quaternion();pl.forEach(p=>{if(tileAt(p[0],p[1])!==t)return;const pr=proto(Math.floor(r()*(LOW?5:8))),sc=p[2]/PH;TQ.setFromAxisAngle(UP,r()*6.283);PS.set(p[0],height(p[0],p[1])-.1,p[1]);SC.setScalar(sc);M4.compose(PS,TQ,SC);BG.push(pr.bark.clone().applyMatrix4(M4));BGm.push(pr.barkLm.clone().applyMatrix4(M4));BGf.push(pr.barkLf.clone().applyMatrix4(M4));
      for(const b of pr.bl)BL.push({p:b.p.clone().applyMatrix4(M4),c:b.c.clone().applyMatrix4(M4),cr:b.cr*sc,o:b.o.clone().applyQuaternion(TQ),s:b.s*(sc+1)/2,t:b.t,u:b.u,m:p[3]})});o.trees=pl;lastT=t;
    if(BG.length){const mg=l=>l.length>1?mergeGeometries(l):l[0];keep(o,'bark',mg(BG),barkMat,true,[mg(BGm),mg(BGf)])}
    const blossoms=BL,n=blossoms.length;if(n){for(let i=n-1;i>0;i--){const j=Math.floor(r()*(i+1)),tmp=blossoms[i];blossoms[i]=blossoms[j];blossoms[j]=tmp}
      {const out=[],inn=[];for(const b of blossoms)(b.p.distanceTo(b.c)/b.cr<.4?inn:out).push(b);o.blK=out.length;let k=0;for(const b of out)blossoms[k++]=b;for(const b of inn)blossoms[k++]=b}
      const bg=quadG.clone(),aN=new Float32Array(n*3),mat=leafMat({map:tBlossom,alphaTest:.42,side:THREE.DoubleSide,roughness:.85,color:0xffffff,envMapIntensity:.6},{sway:.012,back:.6,glow:.1});bg.setAttribute('aN',new THREE.InstancedBufferAttribute(aN,3));
      /* Blüten wachsen nach Bedarf (siehe grow()): erst so viele, wie der Abstand zeigt, der Rest später. Eigene Zufallsfolge, damit das Erzeugen pausieren kann */
      const im=new THREE.InstancedMesh(bg,mat,n),rB=rng(t.id*7919+311);colA(im,n);o.blTot=n;o.blN=0;
      o.blMore=lim=>{const i0=o.blN;let i=i0;lim=Math.min(lim,n);for(;i<lim;i++){const b=blossoms[i],nn=b.p.clone().sub(b.c),dist=nn.length()/b.cr;nn.normalize().multiplyScalar(.6).addScaledVector(b.o,.55);nn.y+=.3;nn.normalize();aN[i*3]=nn.x;aN[i*3+1]=nn.y;aN[i*3+2]=nn.z;
        EU.set(rB()*6.28,rB()*6.28,rB()*6.28);QT.setFromEuler(EU);SC.setScalar(b.s);M4.compose(b.p,QT,SC);im.setMatrixAt(i,M4);if(b.m)CL.setRGB(1,.34,.16).lerp(C0,.12*b.t).lerp(CM,b.u*.6);else CL.copy(C0).lerp(C1,b.t).lerp(C2,b.u*b.u*.55);CL.multiplyScalar(mix(.6,1.05,sstep(.25,1.,dist+(.5+.5*nn.y)*.3)));im.setColorAt(i,CL)}
        if(i>i0){o.blN=i;stat.bloss+=i-i0;upR(im,i0,i,bg.attributes.aN);shDirty=Math.max(shDirty,1)}if(i>=n){o.blMore=null;blossoms.length=0}};
      im.count=0;im.castShadow=true;im.customDepthMaterial=mat.userData.dep;im.boundingSphere=BS;g.add(im);o.bl=im}}
  /* Gras, Reis, Blumen, Blütenblätter */
  {const N=t.lite?(LOW?12000:30000):LOW?22000:(+Q.get('grass')||110000),mat=grassMat(),im=new THREE.InstancedMesh(VEG?bladeG4:bladeG,mat,N),rice=[],fl=[],tr=o.trees||[],late=[],rG=rng(t.id*7919+733);let i=0,guard=0,bare=0;colA(im,N);
    /* Gras wächst wie die Blüten nach Bedarf: grassMore(lim) setzt Halme, bis lim Halme ohne Baumschatten stehen oder das Plättchen voll ist.
       Halme unter Baumkronen sammeln sich in late und kommen am Ende hinter die übrigen (in der Ferne zeigt die Auswahl so die freien zuerst) */
    o.grassN=o.grassK=0;o.gTot=N;o.gEst=()=>{const s=i+late.length/2+bare;return s>200?N*i/s:N*.9};
    o.grassMore=lim=>{const r=rG,i0=i;
    while(i<lim&&i+late.length/2+bare<N&&guard++<N*3){const lx=(r()-.5)*2*A,lz=(r()-.5)*2*R;if(hexDl(lx,lz)<.05)continue;const x=t.x+lx,z=t.z+lz,y=gs(t.gh,lx,lz);if(y<WL+.1)continue;const wS=gs(t.gs,lx,lz),wZ=gs(t.gz,lx,lz);
      if(wZ>.35&&r()<wZ*1.3)continue;if(t.cloud&&Math.hypot(lx,lz)<4.7&&Math.hypot(lx,lz)>1.6)continue;if(y<WL+.4&&gs(t.gr,lx,lz)>.5&&r()<.9)continue;if(t.path.length){if(pLB(lx,lz)>=1.05)r();else if(polyD(t.path,lx,lz)<.8+.25*r())continue}if(wS>.5&&r()<.25)continue;const d=t.riv.length?(rLB&&rLB(lx,lz)>=3?9:riverD(t,lx,lz)):9;if(d<1.75)continue;let inH=false;for(const p of t.pads)if(Math.hypot(x-p.x,z-p.z)<p.r*.78)inH=true;if(inH)continue;
      /* Dorf: auf Pfaden und Hofplatz bleibt der Boden frei; der Platz zählt mit, das Gras wandert nicht anderswohin */const ev=gs(t.ge,lx,lz);if(ev>.02&&r()<ev*1.12){bare++;continue}
      const k=fbm(x*.8+4,z*.8,3),near=sstep(3,1.8,d),hgt=((wS>.5?.2+.22*r():.24+.3*r())*(.7+.7*k)+near*.35*r())*(1-.55*ev);EU.set((r()-.5)*.5,r()*6.28,(r()-.5)*.5);QT.setFromEuler(EU);SC.set(1+r(),hgt,1);PS.set(x,y-.02,z);M4.compose(PS,QT,SC);
      if(wS>.5)CL.setRGB(.26,.42,.13).lerp(GA,k*.6+r()*.2);else CL.setRGB(.27,.46,.15).lerp(GB,k*.55+r()*.25);CL.multiplyScalar(.8+.3*r());if(ev>.02)CL.lerp(GD,ev*.6);
      if(r()<.012)fl.push([x,y+hgt*.9,z,r()]);let cv=false;for(const p of tr)if(Math.hypot(x-p[0],z-p[1])<p[2]*.42){cv=true;break}
      if(cv&&((i+late.length/2)%20)<11)late.push(M4.clone(),CL.clone());else{im.setMatrixAt(i,M4);im.setColorAt(i,CL);i++}}
    if(i>i0){upR(im,i0,i);stat.grass+=i-i0;o.grassN=o.grassK=i}
    if(i+late.length/2+bare>=N||guard>=N*3){/* fertig: Halme unter den Kronen anhängen, Blumen setzen */const k0=i;o.grassK=i;for(let k=0;k<late.length;k+=2){im.setMatrixAt(i,late[k]);im.setColorAt(i,late[k+1]);i++}late.length=0;
      if(i>k0){upR(im,k0,i);stat.grass+=i-k0}o.grassN=i;o.grassMore=null;o.gEst=null;
      if(fl.length){const fm=new THREE.InstancedMesh(VEG?flowerG8:flowerG,flowerM,fl.length);fl.forEach((f,k)=>{M4.makeTranslation(f[0],f[1],f[2]);fm.setMatrixAt(k,M4);CL.set(f[3]<.45?0xfffbe8:f[3]<.75?0xffe36b:0xd9a7ff);fm.setColorAt(k,CL)});fm.boundingSphere=BS;fm.layers.set(1);g.add(fm);o.fl=fm;fl.length=0}
      growFree(o)}};
    im.count=0;im.receiveShadow=true;im.boundingSphere=BS;im.layers.set(1);g.add(im);o.grass=im;
    if(t.e.includes('R')){for(let lx=-A;lx<A;lx+=.3)for(let lz=-R;lz<R;lz+=.3){const jx=lx+(r()-.5)*.08,jz=lz+(r()-.5)*.08;if(hexDl(jx,jz)<.6)continue;const x=t.x+jx,z=t.z+jz;if(weights(t,jx,jz,x,z)[1]<.5)continue;const y=height(x,z);if(y>WL-.04||y<WL-.3)continue;if(t.riv.length&&riverD(t,jx,jz)<2.9)continue;rice.push([x,y,z,t.x+lx,t.z+lz])}
      if(rice.length){const rm=grassMat(),ri=new THREE.InstancedMesh(riceG,rm,rice.length);rice.forEach((p,k)=>{EU.set(0,r()*6.28,0);QT.setFromEuler(EU);SC.set(1.35,.4+.14*r(),1.35);PS.set(p[0],p[1],p[2]);M4.compose(PS,QT,SC);ri.setMatrixAt(k,M4);CL.setRGB(.66,.8,.2).multiplyScalar(.85+.3*r());ri.setColorAt(k,CL)});ri.boundingSphere=BS;ri.receiveShadow=true;ri.layers.set(1);g.add(ri);o.rice=ri;
        const cm=std({color:0xffffff,roughness:.9,transparent:true,opacity:0,depthWrite:false});cm.userData.snowT=1;const ci=new THREE.InstancedMesh(carpetG,cm,rice.length);rice.forEach((p,k)=>{M4.makeTranslation(p[3],WL+.05,p[4]);ci.setMatrixAt(k,M4);CL.setRGB(.5,.66,.17).multiplyScalar(.82+.3*fbm(p[3]*1.3,p[4]*1.3,2)+.08*r());ci.setColorAt(k,CL)});ci.boundingSphere=BS;ci.receiveShadow=true;ci.layers.set(1);ci.visible=false;ci.renderOrder=2;g.add(ci);o.riceF=ci}}
    if(t.cloud){const nR=LOW?11:18,n0=LOW?90:150,n=n0+6*nR,cm=new THREE.InstancedMesh(cloudG,cloudM,n),ap=hexDl(0,0);let k=0,gd=0;
      /* dichter, tiefer Saum an jeder freien Kante: von der Seite sieht man nicht unter den Schleier */
      for(let j=0;j<6;j++){if(t.cn[j])continue;for(let i=0;i<nR;i++){const dl=((i+.5)/nR-.5)*1.0472+(r()-.5)*.05,th=j*1.0471976+dl,hd=-.25+1.9*r()*r(),rr=(ap-hd)/Math.cos(dl),sc=1.7+1.5*r();PS.set(t.x+Math.cos(th)*rr,.3+1.5*r()*(.35+.65*Math.min(1,Math.max(0,hd))),t.z+Math.sin(th)*rr);EU.set(0,r()*6.28,0);QT.setFromEuler(EU);SC.set(sc*(1+.4*r()),.55+.45*r(),sc*(1+.4*r()));M4.compose(PS,QT,SC);cm.setMatrixAt(k++,M4)}}
      const kR=k;while(k<kR+n0&&gd++<3000){const lx=(r()-.5)*2*A,lz=(r()-.5)*2*R,rr=Math.hypot(lx,lz),hd=hexDl(lx,lz);if(hd<.3)continue;
        const j=((Math.round(Math.atan2(lz,lx)/1.0471976)%6)+6)%6,op=t.cn[j]?sstep(2.3,.5,hd):0;if(r()<op*.93)continue;const y=.7+2.9*r()*(1-.6*op);if(rr<2.3&&y>2.6)continue;
        const sc=(2+2.6*r())*(1-.45*op)*(hd<2?.7:1);PS.set(t.x+lx,y,t.z+lz);EU.set(0,r()*6.28,0);QT.setFromEuler(EU);SC.set(sc*(1+.6*r()),.38+.5*r(),sc*(1+.6*r()));M4.compose(PS,QT,SC);cm.setMatrixAt(k++,M4)}cm.count=k;cm.renderOrder=3;cm.boundingSphere=BS;g.add(cm);o.cloud=cm}
    if(o.trees.length){const PN=Math.min(LOW?5000:22000,o.trees.length*2600),pg=petalG.clone(),pa=new Float32Array(PN*3),pmat=leafMat({map:tPetal,alphaTest:.5,side:THREE.DoubleSide,roughness:.7},{sway:0,back:.3,glow:0});pg.setAttribute('aN',new THREE.InstancedBufferAttribute(pa,3));
      const pm=new THREE.InstancedMesh(pg,pmat,PN),rP=rng(t.id*7919+977);colA(pm,PN);let j=0,pgd=0;o.petTot=PN;o.petN=0;
      o.petMore=lim=>{const r=rP,j0=j;lim=Math.min(lim,PN);while(j<lim&&pgd++<PN*4){const tr=o.trees[Math.floor(r()*o.trees.length)],a=r()*6.28,dd=Math.sqrt(r())*4.2,x=tr[0]+Math.cos(a)*dd,z=tr[1]+Math.sin(a)*dd,tt=tileAt(x,z);if(!tt)continue;const h=tt===t?gs(t.gh,x-t.x,z-t.z):height(x,z),inW=h<WL;if(inW&&r()<.75)continue;
        EU.set((r()-.5)*(inW?.05:.9),r()*6.28,(r()-.5)*(inW?.05:.9));QT.setFromEuler(EU);SC.setScalar(.7+.9*r());PS.set(x,inW?WL+.012:h+.03+.1*r(),z);M4.compose(PS,QT,SC);pm.setMatrixAt(j,M4);pa[j*3+1]=1;CL.set(0xffe3ec).lerp(C2,r()*.7);pm.setColorAt(j,CL);j++}
        if(j>j0){o.petN=j;upR(pm,j0,j,pg.attributes.aN)}if(j>=PN||pgd>=PN*4){o.petTot=j;o.petMore=null;growFree(o)}};
      pm.count=0;pm.receiveShadow=true;pm.boundingSphere=BS;pm.layers.set(1);g.add(pm);o.pet=pm}}
  scene.add(g);tileObjs.push(o);
  /* erster Schub: was der jetzige Blick zeigt (mit Reserve); Standbilder, Vorschauplättchen und ?nogrow bauen alles sofort */
  if(SHOT||t.lite||NOGROW)growAll(o);else{const d=cp.set(t.x,1,t.z).distanceTo(camera.position);growTo(o,want(o,d,1.4),1e9);GROW.push(o)}lastT=t;stat.ms+=performance.now()-T0}
/* ---------- Nachwachsen: Gras, Blüten und Blütenblätter entstehen in Schüben ----------
   want() rechnet wie lod(), wie viele davon in Abstand d zu sehen sind. grow() füllt jedes Bild zuerst Fehlbestände (die Kamera ist näher gekommen),
   dann in der Ruhe das nächstgelegene unfertige Plättchen, jeweils mit einem kleinen Zeitbudget, damit das Bild flüssig bleibt */
const NOGROW=Q.has('nogrow')||Q.has('step'),GROW=[];
const colA=(im,n)=>(im.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(n*3).fill(1),3)).array;
function upR(im,a,b,extra){im.instanceMatrix.addUpdateRange(a*16,(b-a)*16);im.instanceMatrix.needsUpdate=true;if(im.instanceColor){im.instanceColor.addUpdateRange(a*3,(b-a)*3);im.instanceColor.needsUpdate=true}if(extra){extra.addUpdateRange(a*3,(b-a)*3);extra.needsUpdate=true}}
function growFree(o){if(!o.grassMore&&!o.petMore){const t=o.t;t.gh=t.gs=t.gz=t.gr=t.ge=t.gt=null}}
const gF=d=>clamp((opt.fast?210:VEG?520:900)/(d*d),.03,opt.fast?.5:1),
  bF=(o,d)=>{const nb=VEG?o.blK:o.blTot,fF=clamp(BLF*o.trees.length/nb,.008,.07);return Math.max(fF,mix(clamp((opt.fast?1300:VEG?2600:3600)/(d*d),.07,opt.fast?.7:1),fF,sstep(110*lodK,200*lodK,d)))},
  pF=d=>clamp((opt.fast?700:1600)/(d*d),0,opt.fast?.5:1);
function want(o,d,k=1){const w={g:0,b:0,p:0};if(o.grassMore&&d<(opt.fast?125:170))w.g=Math.ceil(o.gEst()*gF(d)*k)+1;if(o.blMore)w.b=Math.ceil((VEG?o.blK:o.blTot)*bF(o,d)*k)+1;if(o.petMore&&pF(d)>.04)w.p=Math.ceil(o.petTot*pF(d)*k)+1;return w}
function growTo(o,w,until){const C=1500;while(performance.now()<until){let busy=false;
    if(o.grassMore&&o.grassK<w.g){o.grassMore(Math.min(w.g,o.grassK+C));busy=true}
    if(o.blMore&&o.blN<w.b){o.blMore(Math.min(w.b,o.blN+C));busy=true}
    if(o.petMore&&o.petN<w.p){o.petMore(Math.min(w.p,o.petN+C));busy=true}
    if(!busy)return true}return false}
function growAll(o){growTo(o,{g:1e9,b:1e9,p:1e9},1e18)}
let growLast=0;
function grow(){const now=performance.now(),fi=growLast?Math.min(250,now-growLast):16;growLast=now;if(!GROW.length)return;for(let i=GROW.length-1;i>=0;i--){const o=GROW[i];if(o.dead||(!o.grassMore&&!o.blMore&&!o.petMore))GROW.splice(i,1)}if(!GROW.length)return;
  const t0=performance.now(),idle=!building&&!queue.length,dist=o=>cp.set(o.t.x,1,o.t.z).distanceTo(camera.position);
  /* Fehlbestand: sichtbar wären mehr, als schon stehen. Mit Reserve nachlegen, Budget größer, damit Heranzoomen nicht kahl wirkt */
  const lack=GROW.map(o=>[o,dist(o)]).sort((a,b)=>a[1]-b[1]);const B1=t0+(LOW?14:20);
  for(const[o,d]of lack){const w=want(o,d,1),gap=(o.grassMore&&o.grassK<w.g)||(o.blMore&&o.blN<w.b)||(o.petMore&&o.petN<w.p);if(gap&&!growTo(o,want(o,d,1.4),B1))return}
  if(!idle)return;
  /* Ruhe: nächstes unfertiges Plättchen weiter auffüllen; bei gedrosselter Bildrate (Ruhe, 30 Bilder/s) ist zwischen den Bildern mehr Zeit frei */const B2=t0+clamp(fi*.25,LOW?3:5,25);for(const[o]of lack){if(!growTo(o,{g:1e9,b:1e9,p:1e9},B2))return}}

const flowerG=new THREE.SphereGeometry(.035,6,4),flowerG8=new THREE.SphereGeometry(.04,4,2),flowerM=std({roughness:.6});

/* ---------- Wasser: eine spiegelnde Ebene unter allen Plättchen mit Fluss oder Reisfeld ---------- */
let water=null,fallM=null;const fallG=new THREE.Group();scene.add(fallG);
function syncWater(){const gs=[];for(const t of TILES.values()){if(!t.e.includes('W')&&!t.e.includes('R'))continue;const sh=new THREE.Shape();for(let i=0;i<6;i++){const a=Math.PI/6+i*Math.PI/3,x=t.x+Math.cos(a)*R,z=t.z+Math.sin(a)*R;i?sh.lineTo(x,-z):sh.moveTo(x,-z)}gs.push(new THREE.ShapeGeometry(sh))}
  for(const m of[...fallG.children]){fallG.remove(m);m.geometry.dispose()}
  if(!gs.length){if(water)water.visible=false;return}
  if(water){water.geometry.dispose();water.geometry=mergeGeometries(gs);water.visible=true}else{water=new Water(mergeGeometries(gs),{textureWidth:LOW?512:1024,textureHeight:LOW?512:1024,waterNormals:tWaterN,sunDirection:SUN.clone(),sunColor:0xffe2c0,waterColor:0x1f5a5c,distortionScale:.9,fog:true,alpha:.9});
  {const ob=water.onBeforeRender;water.onBeforeRender=function(...a){if(this.userData.skip)return;ob.apply(this,a)}}water.material.transparent=true;water.material.uniforms.size.value=14;water.rotation.x=-Math.PI/2;water.position.y=WL;scene.add(water)}
  const fm=fallM||(fallM=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:{t:uTime,map:{value:tStreak},tint:uTint},
    vertexShader:`varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 vU;uniform float t;uniform vec3 tint;uniform sampler2D map;void main(){float a=texture2D(map,vec2(vU.x*1.5,vU.y*.55+t*.42)).a*.75+texture2D(map,vec2(vU.x*2.7+.3,vU.y*.9+t*.63)).a*.6;
      float e=smoothstep(0.,.14,vU.x)*smoothstep(1.,.86,vU.x);float br=smoothstep(.05,.9,vU.y);a=smoothstep(br*.45,br*.45+.55,a)*(1.-br*.35);e*=smoothstep(0.,.3*vU.y+.01,vU.x)*smoothstep(1.,1.-.3*vU.y-.01,vU.x);a=(a+.5*smoothstep(.1,0.,vU.y))*e*smoothstep(1.,.3,vU.y);gl_FragColor=vec4(vec3(1.15,1.22,1.34)*tint*(.75+a*.5),clamp(a,0.,1.));}`}));
  const falls=[];for(const t of TILES.values())for(let i=0;i<6;i++)if(t.e[i]==='W'&&!TILES.has(key(t.q+NB[i][0],t.r+NB[i][1])))falls.push([t.x+DIR[i][0]*A,t.z+DIR[i][1]*A,i*Math.PI/3]);
  for(const[fx,fz,fa]of falls){const g=new THREE.PlaneGeometry(1,1,10,40),p=g.attributes.position,ca=Math.cos(fa),sa=Math.sin(fa);for(let i=0;i<p.count;i++){const u=p.getX(i)+.5,v=.5-p.getY(i),out=.02+.9*Math.pow(v,.55)+.25*v,side=(u-.5)*2*1.45*(1+.12*v);
      p.setXYZ(i,fx+ca*out-sa*side,WL+.01-13*Math.pow(v,1.7),fz+sa*out+ca*side)}const m=new THREE.Mesh(g,fm);m.renderOrder=3;fallG.add(m)}}


let mountM=null;
/* ---------- Ferne: Wolkenmeer, Berg, fallende Blüten, Rauch, Glühwürmchen ---------- */
{const CLD=[],r=rng(4),mk=(x,y,z,s,o,c)=>{CLD.push([x,y,z,s*(1.3+.6*r()),s*.62,o,c.r,c.g,c.b,r()*.6-.3])};
  for(let i=0;i<(Q.has('noclouds')?0:170);i++){const a=r()*6.28,d=10+Math.pow(r(),.8)*260,cl=fbm(Math.cos(a)*d*.02+3,Math.sin(a)*d*.02,3);if(cl<.45)continue;mk(Math.cos(a)*d,-34-r()*10-d*.04,Math.sin(a)*d,16+r()*20+d*.08,.35+.45*r(),new THREE.Color().setHSL(.96+.06*r(),.75,.86+.1*r()))}
  for(let i=0;i<10;i++){const a=r()*6.28,d=5+r()*8;mk(Math.cos(a)*d,-13.5-r()*3.5,Math.sin(a)*d,6+r()*6,.4,new THREE.Color(1,.93,.94))}
  for(let k=0;k<7;k++){const a=2.2+k*.62+r()*.3,d=120+r()*60,bx=Math.cos(a)*d,bz=Math.sin(a)*d;for(let i=0;i<9;i++)mk(bx+(r()-.5)*46,4+r()*20-Math.abs(i-4)*1.5,bz+(r()-.5)*46,26+r()*26,.75,new THREE.Color().setHSL(.03+.05*r(),.8,.88))}
  for(let k=0;k<16;k++){const a=3.0+(r()-.5)*2.2,d=150+r()*130,bx=31+Math.cos(a)*d,bz=15+Math.sin(a)*d,by=-12+r()*30;for(let i=0;i<7;i++)mk(bx+(r()-.5)*50,by+r()*9-Math.abs(i-3)*1.2,bz+(r()-.5)*50,22+r()*22,.85,new THREE.Color(1,.96,.95))}
  /* alle Wolken in einem einzigen Zeichenaufruf, von fern nach nah sortiert */
  {CLD.sort((a,b)=>Math.hypot(b[0],b[2])-Math.hypot(a[0],a[2]));const n=CLD.length,g=new THREE.PlaneGeometry(1,1),a0=new Float32Array(n*4),a1=new Float32Array(n*3),a2=new Float32Array(n*3);CLD.forEach((c,i)=>{a0.set([c[0],c[1],c[2],c[9]],i*4);a1.set([c[3],c[4],c[5]],i*3);a2.set([c[6],c[7],c[8]],i*3)});
    g.setAttribute('a0',new THREE.InstancedBufferAttribute(a0,4));g.setAttribute('a1',new THREE.InstancedBufferAttribute(a1,3));g.setAttribute('a2',new THREE.InstancedBufferAttribute(a2,3));
    /* Zwei Durchgänge: Wolken hinter dem Blickziel zuerst, Wolken davor erst nach den übrigen durchsichtigen Flächen (Reisteppich, Koi, Wasserfälle). Sonst scheinen diese durch den Dunst davor, weil die Wolken keine Tiefe schreiben. */
    for(const ps of[0,1]){const m=new THREE.InstancedMesh(g,new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{map:{value:tPuff},tint:uTint,uSp:uCldSp,uPs:{value:ps}},
      vertexShader:`uniform float uSp,uPs;attribute vec4 a0;attribute vec3 a1,a2;varying vec2 vU;varying vec4 vC;void main(){vU=uv;vC=vec4(a2,a1.z);float c=cos(a0.w),s=sin(a0.w);vec2 p=position.xy*a1.xy;p=vec2(p.x*c-p.y*s,p.x*s+p.y*c);vec4 mv=viewMatrix*vec4(a0.xyz,1.);float fr=(-mv.z<uSp&&dot(a0.xz,a0.xz)>3600.)?1.:0.;mv.xy+=p;gl_Position=fr==uPs?projectionMatrix*mv:vec4(2.,2.,2.,1.);}`,
      fragmentShader:`uniform sampler2D map;uniform vec3 tint;varying vec2 vU;varying vec4 vC;void main(){vec4 t=texture2D(map,vU);gl_FragColor=vec4(t.rgb*vC.rgb*tint,t.a*vC.a);}`}),n);m.frustumCulled=false;m.renderOrder=ps?3.5:-1;m.layers.set(1);scene.add(m)}}
  /* ferner Berg */const mg=new THREE.ConeGeometry(78,62,64,24,true),mp=mg.attributes.position,mc=[];for(let i=0;i<mp.count;i++){const y=mp.getY(i),t=(y+31)/62,a=Math.atan2(mp.getZ(i),mp.getX(i)),k=1+.35*Math.pow(1-t,2.2)+(fbm(Math.cos(a)*4+t*3,Math.sin(a)*4,3)-.5)*.16*(1-t);mp.setX(i,mp.getX(i)*k);mp.setZ(i,mp.getZ(i)*k);
    const sn=sstep(.6,.72,t+(fbm(a*6,t*4,3)-.5)*.2);mc.push(mix(.55,1.05,sn),mix(.56,.98,sn),mix(.8,1.02,sn))}mg.setAttribute('color',new THREE.Float32BufferAttribute(mc,3));
  const mm=new THREE.Mesh(mg,new THREE.MeshBasicMaterial({vertexColors:true,fog:false,transparent:true,opacity:.62}));mountM=mm.material;mm.position.set(-250,2,-60);mm.renderOrder=-2;scene.add(mm)}

let petals;{const n=LOW?300:700,g=new THREE.PlaneGeometry(.075,.075),a=new Float32Array(n*4),b=new Float32Array(n*3),r=rng(12);for(let i=0;i<n;i++){a.set([mix(-13,13,r()),r(),mix(-13,13,r()),r()*6.28],i*4);b.set([.5+r(),.4+r()*.8,r()],i*3)}
  g.setAttribute('a0',new THREE.InstancedBufferAttribute(a,4));g.setAttribute('a1',new THREE.InstancedBufferAttribute(b,3));
  petals=new THREE.InstancedMesh(g,new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{t:uTime,map:{value:tPetal},sun:uSun,ctr:{value:new THREE.Vector3()},snow:{value:0},tint:uTint},
    vertexShader:`attribute vec4 a0;attribute vec3 a1;uniform float t,snow;uniform vec3 ctr;varying vec2 vU;varying float vL;
      void main(){vU=uv;float life=fract(a0.y+t*.035*a1.x);float y=mix(11.,-9.,life);float ph=a0.w+t*a1.y;vec3 c=vec3(a0.x+sin(ph*.7)*1.2+t*.25*a1.x,y,a0.z+cos(ph*.5)*1.+life*4.);c.x=mod(c.x+13.,26.)-13.;c.xz+=ctr.xz;c.y+=ctr.y;
        float r1=ph*2.3,r2=ph*1.7;vec3 p=vec3(position.xy,0.);p.yz=mat2(cos(r1),-sin(r1),sin(r1),cos(r1))*p.yz;p.xz=mat2(cos(r2),-sin(r2),sin(r2),cos(r2))*p.xz;
        vL=.75+.45*abs(sin(r1));gl_Position=projectionMatrix*viewMatrix*vec4(c+p*(.7+a1.z)*(1.+snow*.3),1.);}`,
    fragmentShader:`uniform sampler2D map;uniform float snow;uniform vec3 tint;varying vec2 vU;varying float vL;void main(){if(snow>.5){float d=length(vU-.5)*2.;if(d>1.)discard;gl_FragColor=vec4(vec3(.93,.96,1.)*(1.25-.35*d)*(.85+.25*vL)*tint,1.);return;}vec4 c=texture2D(map,vU);if(c.a<.5)discard;gl_FragColor=vec4(pow(c.rgb,vec3(2.2))*vL*1.5*tint,1.);}`}),n);petals.frustumCulled=false;scene.add(petals)}

/* ---------- Kamera wie im 3D-Modus: ziehen verschiebt; rechte Taste/Umschalt dreht und neigt; zwei Finger zoomen, drehen und neigen ---------- */
const camera=new THREE.PerspectiveCamera(30,1,.5,900);camera.layers.enable(1);
const camT=new V3(0,1.5,0),orb={az:.95,el:.42,d:62,taz:.95,tel:.42,td:62,tx:0,tz:0,last:-1e9};
if(Q.get('cam')){const c=Q.get('cam').split(',').map(Number);orb.az=orb.taz=c[0];orb.el=orb.tel=c[1];orb.d=orb.td=c[2];orb.tx=c[3]||0;orb.tz=c[4]||0;camT.x=orb.tx;camT.z=orb.tz;if(CTY)camT.y=CTY+2}
let reloading=false,BR=30,resK=1,dofMax=6,fastWas=Q.has('fast')||Q.get('perf')==='s';const COARSE=matchMedia('(pointer:coarse)').matches;
{const cv=renderer.domElement,pts=new Map();let pinch=0,pc=null;cv.style.touchAction='none';cv.style.cursor='grab';cv.addEventListener('contextmenu',e=>e.preventDefault());
  const zoom=f=>{orb.td=clamp(orb.td*f,STUDIO?1.1:4.5,GAME?260:190);orb.last=performance.now()};
  /* Ziehen wie im 3D-Modus: der Punkt der Landschaft unter dem Finger bleibt unter dem Finger, und die Kamera folgt sofort statt nachzugleiten */
  const pRay=new THREE.Raycaster(),pPl=new THREE.Plane(new V3(0,1,0),0),pH=new V3(),pN=new THREE.Vector2();
  const gAt=(x,y)=>{const r=cv.getBoundingClientRect();pN.set((x-r.left)/r.width*2-1,-(y-r.top)/r.height*2+1);pRay.setFromCamera(pN,camera);if(pRay.ray.direction.y>-.04)return null;pPl.constant=-camT.y;return pRay.ray.intersectPlane(pPl,pH)?[pH.x,pH.z]:null};
  const grab=(x0,y0,x1,y1)=>{camera.updateMatrixWorld();const a=gAt(x0,y0),b=gAt(x1,y1);if(!a||!b){pan(x1-x0,y1-y0);return}
    let mx=a[0]-b[0],mz=a[1]-b[1];const L=Math.hypot(mx,mz),mxL=orb.d*1.5;if(L>mxL){mx*=mxL/L;mz*=mxL/L}
    const nx=clamp(orb.tx+mx,-BR,BR),nz=clamp(orb.tz+mz,-BR,BR),sx=nx-camT.x,sz=nz-camT.z;orb.tx=camT.x=nx;orb.tz=camT.z=nz;camera.position.x+=sx;camera.position.z+=sz;orb.last=performance.now()};
  const pan=(dx,dz)=>{const s=orb.d*.54/Math.max(300,cv.clientHeight||innerHeight);dz/=Math.max(.35,Math.sin(orb.el));const ca=Math.cos(orb.az),sa=Math.sin(orb.az);orb.tx=clamp(orb.tx-(dx*ca+dz*sa)*s,-BR,BR);orb.tz=clamp(orb.tz-(-dx*sa+dz*ca)*s,-BR,BR);orb.last=performance.now()};
  cv.addEventListener('pointerdown',e=>{pts.set(e.pointerId,[e.clientX,e.clientY,e.button===2||e.shiftKey,e.clientX,e.clientY,e.button,pts.size>0]);if(pts.size>1)for(const q of pts.values())q[6]=true;try{cv.setPointerCapture(e.pointerId)}catch(_){}cv.style.cursor='grabbing';pinch=0;pc=null});
  cv.addEventListener('pointermove',e=>{const p=pts.get(e.pointerId);if(!p){if(gfx&&e.pointerType==='mouse')gfx.hover(e);return}let x0=p[0],y0=p[1];const was=p[6];p[0]=e.clientX;p[1]=e.clientY;if(Math.hypot(p[0]-p[3],p[1]-p[4])>7)p[6]=true;if(GAME&&!p[6])return;if(GAME&&!was){x0=p[3];y0=p[4]}/* die ersten Pixel bis zur Ziehschwelle nicht verschlucken */const dx=p[0]-x0,dy=p[1]-y0;orb.last=performance.now();
    if(pts.size===1){if(p[2]){orb.taz-=dx*.006;orb.tel=clamp(orb.tel+dy*.004,.06,1.35)}else grab(x0,y0,p[0],p[1])}
    else if(pts.size===2){const[a,b]=[...pts.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]),cy=(a[1]+b[1])/2,an=Math.atan2(b[1]-a[1],b[0]-a[0]);
      /* wie im 3D-Modus: auseinander/zusammen zoomt, Drehen der Finger dreht die Landschaft mit; zusätzlich neigt Wischen mit zwei Fingern nach oben/unten den Blick */
      if(pinch)zoom(pinch/d);pinch=d;if(!pc)pc={an,taz:orb.taz,cy};else{let da=an-pc.an;da=Math.atan2(Math.sin(da),Math.cos(da));if(Math.abs(da)>.12||pc.rot){pc.rot=true;orb.taz=pc.taz+da}orb.tel=clamp(orb.tel+(cy-pc.cy)*.004,.06,1.35);pc.cy=cy}}});
  const up=e=>{const p=pts.get(e.pointerId);if(gfx&&p&&!p[6]&&pts.size===1&&e.type==='pointerup')gfx.tap(e,p[5]);pts.delete(e.pointerId);pinch=0;pc=null;if(!pts.size)cv.style.cursor='grab'};cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
  cv.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(e.deltaY*.0012))},{passive:false});
  addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(GAME){try{parent.dispatchEvent(new KeyboardEvent('keydown',{key:e.key}))}catch(_){}if(k==='c')center()}if(k==='q')orb.taz+=Math.PI/6;else if(k==='w')orb.taz-=Math.PI/6;else if(k==='arrowleft')orb.taz-=.12;else if(k==='arrowright')orb.taz+=.12;else if(k==='arrowup')orb.tel=clamp(orb.tel+.06,.06,1.35);else if(k==='arrowdown')orb.tel=clamp(orb.tel-.06,.06,1.35);
    else if(k==='+'||k==='=')zoom(.88);else if(k==='-')zoom(1.14);else if(k==='w')pan(0,60);else if(k==='s')pan(0,-60);else if(k==='a')pan(60,0);else if(k==='d')pan(-60,0);else return;orb.last=performance.now()})}
window.__orb=orb;
function center(){const P=[];for(const t of TILES.values())P.push([t.x,t.z]);if(GAME&&GAME.G)for(const[,[q,r]]of GAME.slots)P.push([2*A*(q+r*.5),1.5*R*r]);if(!P.length)P.push([0,0]);
  let a=1e9,b=-1e9,c=1e9,d=-1e9;for(const[x,z]of P){a=Math.min(a,x);b=Math.max(b,x);c=Math.min(c,z);d=Math.max(d,z)}const mx=(a+b)/2,mz=(c+d)/2;let rad=0;for(const[x,z]of P)rad=Math.max(rad,Math.hypot(x-mx,z-mz));rad+=R;
  const vf=camera.fov*Math.PI/360,hf=Math.atan(Math.tan(vf)*camera.aspect);orb.tx=mx;orb.tz=mz;orb.td=clamp(rad/Math.tan(Math.min(vf,hf))*1.02,40,GAME?260:190);orb.tel=Math.max(orb.tel,.62);orb.last=performance.now()}
if(GAME){orb.az=orb.taz=.3;orb.el=orb.tel=.72}

/* ---------- Spiel: freie Felder, Vorschau des aktuellen Plättchens, Marken; Eingaben gehen an HB zurück ---------- */
let gfx=null;
if(GAME){const Art=parent.HBAtmos.Art,Y=.7,hexX=(q,r)=>2*A*(q+r*.5),hexZ=r=>1.5*R*r,flat=g=>{g.rotateX(-Math.PI/2);return g},bm=o=>new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,fog:false,forceSinglePass:true/* flache Flächen: einmal zeichnen reicht */,...o});
  const MAXS=400,slotR=new THREE.InstancedMesh(flat(new THREE.RingGeometry(R*.84,R*.93,6,1,Math.PI/6)),bm({opacity:.8,side:THREE.DoubleSide}),MAXS),slotP=new THREE.InstancedMesh(flat(new THREE.CircleGeometry(R*.84,6,Math.PI/6)),bm({opacity:.2,color:0xfff3df,side:THREE.DoubleSide}),MAXS);
  for(const m of[slotR,slotP]){m.count=0;m.frustumCulled=false;m.layers.set(1);m.renderOrder=4;scene.add(m)}
  const gc=document.createElement('canvas');gc.width=gc.height=256;const gx=gc.getContext('2d'),gt=new THREE.CanvasTexture(gc);gt.colorSpace=THREE.SRGBColorSpace;gt.anisotropy=4;
  const ghost=new THREE.Group(),plate=new THREE.Mesh(flat(new THREE.CircleGeometry(R*.97,6,Math.PI/6)),bm({map:gt,opacity:.97,side:THREE.DoubleSide,depthTest:false}));plate.layers.set(2);plate.renderOrder=6;ghost.add(plate);ghost.visible=false;scene.add(ghost);
  /* farbige Kantenstreifen: zeigen die Landschaft jeder Kante, drehen sich mit dem Plättchen */
  const PAL={S:'#f378aa',R:'#e8c428',D:'#cd553c',Z:'#ebe1c3',W:'#3c96e6',P:'#966a3c'},strips=[0,1,2,3,4,5].map(i=>{const a=-i*Math.PI/3,g=flat(new THREE.PlaneGeometry(R*.97,1.1));g.rotateY(-a-Math.PI/2);g.translate(Math.cos(a)*(A*.97-.55),.03,Math.sin(a)*(A*.97-.55));
    const m=new THREE.Mesh(g,bm({opacity:.95,side:THREE.DoubleSide,depthTest:false,toneMapped:false}));m.layers.set(2);m.renderOrder=6.5;ghost.add(m);return m});
  /* derselbe Kantenrand um alle Nachbarn der gewählten Position, damit passende Kanten sofort auffallen */
  const nbS=new THREE.InstancedMesh(flat(new THREE.PlaneGeometry(R*.97,1.1)),bm({opacity:.95,side:THREE.DoubleSide,depthTest:false,toneMapped:false}),36);nbS.count=0;nbS.frustumCulled=false;nbS.layers.set(2);nbS.renderOrder=5.5;scene.add(nbS);
  function nbEdges(q,r){let n=0;GAME.DIRS.forEach(([dq,dr])=>{const p=GAME.board.get(key(q+dq,r+dr));if(!p)return;const x=hexX(p.q,p.r),z=hexZ(p.r);for(let d=0;d<6;d++){const a=-d*Math.PI/3;M4.makeRotationY(-a-Math.PI/2).setPosition(x+Math.cos(a)*(A*.97-.55),1.1,z+Math.sin(a)*(A*.97-.55));nbS.setMatrixAt(n,M4);nbS.setColorAt(n,CC.set(ecol(p.tile.e[(d+p.rot)%6])));n++}});
    nbS.count=n;nbS.instanceMatrix.needsUpdate=true;if(nbS.instanceColor)nbS.instanceColor.needsUpdate=true}
  /* Vorschau aus dem 3D-Modell: das Plättchen wird abseits des Bretts gebaut, einmal senkrecht von oben gerendert und wieder entfernt */
  const PV=new Map(),pcam=new THREE.OrthographicCamera(-R*.97,R*.97,R*.97,-R*.97,1,120);pcam.up.set(0,0,-1);pcam.layers.enable(1);let pvWait=0;
  const pvMat=std({color:0x2c7f8a,roughness:.25,metalness:.1}),outP=new OutputPass(),outRT=new THREE.WebGLRenderTarget(256,256);outP.renderToScreen=false;
  const ecol=c=>c==='Z'?PAL.Z:(Art.TASKCOL&&Art.TASKCOL[c])||PAL[c]||'#ffffff';let miniK='';
  /* Stapelbild im Spiel: gerendertes Plättchen, gedreht, mit farbigen Kanten */
  function mini(cur,rot,tx){const mc=parent.document.getElementById('curA'),cv=tx&&tx.userData.cv,k=cur&&cv?GAME.G.seed+':'+cur.id+':'+rot:'';if(k===miniK)return;miniK=k;parent.document.body.classList.toggle('vatm3',!!k);if(!k||!mc)return;
    const g=mc.getContext('2d'),W=mc.width,Rr=W*.42,Aa=Rr*.866;g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,W,W);g.translate(W/2,W/2);g.save();g.rotate(rot*Math.PI/3);g.beginPath();for(let i=0;i<6;i++){const a=Math.PI/6+i*Math.PI/3;g.lineTo(Math.cos(a)*Rr,Math.sin(a)*Rr)}g.closePath();g.save();g.clip();g.drawImage(cv,-Rr,-Rr,2*Rr,2*Rr);g.restore();
    g.lineWidth=Rr*.11;g.lineCap='butt';for(let i=0;i<6;i++){const a=-i*Math.PI/3,a0=a-Math.PI/6,a1=a+Math.PI/6,q=Rr-g.lineWidth*.55;g.strokeStyle=ecol(cur.e[i]);g.beginPath();g.moveTo(Math.cos(a0)*q,Math.sin(a0)*q);g.lineTo(Math.cos(a1)*q,Math.sin(a1)*q);g.stroke()}g.restore();
    if(cur.wish&&Art.badge)Art.badge(g,0,0,Rr/46,cur.wish.t,String(cur.wish.n))}
  function pvTex(tile){const k=GAME.G.seed+':'+tile.id;if(PV.has(k))return PV.get(k);if(building||queue.length||performance.now()<pvWait)return null;
    const e=[];for(let j=0;j<6;j++)e[j]=tile.e[(6-j)%6];const t=addTile(400,-200,e,tile.look??tile.id);t.feat=tile.feat||(tile.shrine?'shrine':null);t.flag=tile.flag;if(tile.fe)t.fj=tile.fe.map(k=>(6-k)%6);t.bonsai=tile.bonsai;t.lite=true;plan(t);pads(t);buildTile(t);const o=tileObjs[tileObjs.length-1];
    if(e.includes('W')||e.includes('R')){const w=new THREE.Mesh(flat(new THREE.CircleGeometry(R,6,Math.PI/6)),pvMat);w.position.set(t.x,WL,t.z);o.g.add(w)}
    if(o.grass){o.grass.count=o.grassN;o.grass.visible=true;o.grass.material.userData.uS.value=1.6}if(o.bl){o.bl.count=o.blN;o.bl.material.userData.uS.value=1}if(o.pet){o.pet.count=o.petN;o.pet.visible=true}if(o.rice){o.rice.visible=true;o.riceF.visible=false}
    const rt=new THREE.WebGLRenderTarget(384,384,{type:THREE.HalfFloatType,samples:4});pcam.position.set(t.x,60,t.z);pcam.lookAt(t.x,0,t.z);pcam.updateMatrixWorld();
    const fd=scene.fog.density,pt=renderer.getRenderTarget();const oc=renderer.getClearColor(new THREE.Color()),oa=renderer.getClearAlpha();scene.fog.density=0;renderer.setRenderTarget(rt);renderer.setClearColor(0x6b8f3a,1);renderer.clear();const th=TOD.h;if(th!=null)applyTod(null);renderer.render(scene,pcam);if(th!=null)applyTod(th);renderer.setRenderTarget(pt);renderer.setClearColor(oc,oa);scene.fog.density=fd;
    dropTile(o);PV.set(k,rt.texture);rt.texture.userData.rt=rt;
    /* dasselbe Bild für den Stapel: mit Tonwertkurve in 8 Bit umrechnen und in eine Zeichenfläche lesen */
    try{const S=256;outRT.setSize(S,S);outP.render(renderer,outRT,rt);renderer.setRenderTarget(pt);const buf=new Uint8Array(S*S*4);renderer.readRenderTargetPixels(outRT,0,0,S,S,buf);const cv=document.createElement('canvas');cv.width=cv.height=S;const id=new ImageData(S,S);for(let y=0;y<S;y++)id.data.set(buf.subarray((S-1-y)*S*4,(S-y)*S*4),y*S*4);for(let i=3;i<id.data.length;i+=4)id.data[i]=255;cv.getContext('2d').putImageData(id,0,0);rt.texture.userData.cv=cv}catch(e){}if(PV.size>6){const f=PV.keys().next().value;PV.get(f).userData.rt.dispose();PV.delete(f)}pvWait=performance.now()+250;return rt.texture}
  const MC={ok:0x4f9a5c,bad:0xd8463c,no:0xe3a948},marks=[0,1,2,3,4,5].map(()=>{const m=new THREE.Mesh(new THREE.SphereGeometry(.42,14,10),new THREE.MeshBasicMaterial({fog:false,toneMapped:false}));m.visible=false;m.layers.set(2);m.renderOrder=7;scene.add(m);return m});
  const ring=new THREE.Mesh(new THREE.BufferGeometry(),bm({opacity:.9,side:THREE.DoubleSide,depthTest:false}));ring.visible=false;ring.layers.set(1);ring.renderOrder=5;ring.frustumCulled=false;scene.add(ring);
  const lantG=new THREE.Group();scene.add(lantG);
  const lb=document.getElementById('lbl'),pe=document.createElement('div');pe.className='pts3 lb3';pe.hidden=true;lb.after(pe);const labels=[],V=new V3(),CC=new THREE.Color();
  const ray=new THREE.Raycaster(),gp=new THREE.Plane(new V3(0,1,0),-Y),hit=new V3(),nd=new THREE.Vector2();
  const pick=(sx,sy)=>{nd.set(sx/innerWidth*2-1,-(sy/innerHeight)*2+1);ray.setFromCamera(nd,camera);if(!ray.ray.intersectPlane(gp,hit))return null;const rf=hit.z/(1.5*R),qf=hit.x/(2*A)-rf/2,sf=-qf-rf;let q=Math.round(qf),r=Math.round(rf),s=Math.round(sf);
    const dq=Math.abs(q-qf),dr=Math.abs(r-rf),ds=Math.abs(s-sf);if(dq>dr&&dq>ds)q=-r-s;else if(dr>ds)r=-q-s;return[q,r]};
  const put=(el,x,y,z)=>{V.set(x,y,z).project(camera);if(V.z>1){if(el._s!==''){el._s='';el.style.display='none'}return}const s=`translate(${((V.x+1)/2*innerWidth).toFixed(1)}px,${((1-V.y)/2*innerHeight).toFixed(1)}px) translate(-50%,-100%)`;if(el._s!==s){el._s=s;el.style.display='';el.style.transform=s}};
  let skey='',gk='',gY=1.3,ringK='',curK='',gAng=0;
  function slots(){const cur=GAME.curTile();let i=0,j=0;for(const[,[q,r]]of GAME.slots){if(i>=MAXS)break;const x=hexX(q,r),z=hexZ(r),ok=cur&&GAME.check(q,r).ok;M4.makeTranslation(x,Y,z);slotR.setMatrixAt(i,M4);slotR.setColorAt(i,CC.set(ok?0xfff6dc:0xb98aa0));i++;if(ok){slotP.setMatrixAt(j++,M4)}}
    slotR.count=i;slotP.count=j;slotR.instanceMatrix.needsUpdate=slotP.instanceMatrix.needsUpdate=true;if(slotR.instanceColor)slotR.instanceColor.needsUpdate=true;
    lb.textContent='';labels.length=0;lantG.clear();const mk=(d,q,r,y)=>{lb.append(d);labels.push([d,hexX(q,r),y,hexZ(r)])};
    const SPECNM=m=>{const p=GAME.board.get(key(m.q,m.r)),sp=p&&GAME.specOf&&GAME.specOf(p.tile);return sp?sp.name:''};
    const lnk=(d,k,nm)=>{if(k&&GAME.specInfo){d.classList.add('lnk');d.onclick=()=>GAME.specInfo(k);d.title=nm+': antippen für Infos'}};// Schild eines Sonderplättchens führt zu dessen Infos
    for(const m of GAME.markers())if(m.type==='flag'){const p=GAME.board.get(key(m.q,m.r));if(!p)continue;const d=document.createElement('div'),A=GAME.area;d.className='lb3 flag3'+(GAME.areaOn(m.q,m.r)?' on':'');d.textContent='⚑';d.style.background=ecol(m.t);d.title='Antippen: Gebiet dieses Banners zeigen';d.onclick=()=>GAME.flagTap(m.q,m.r);mk(d,p.q,p.r,8.2);labels[labels.length-1][4]=key(p.q,p.r)}// Banner nur, wo es das eine Schild des Plättchens ist
    for(const m of GAME.markers()){const d=document.createElement('div');
      if(m.type==='task'){d.className='lb3 wish3';d.textContent=m.txt;if(Art.iconURL){const im=new Image();im.src=Art.iconURL(m.t);im.alt='';d.prepend(im)}d.style.borderColor=(Art.TASKCOL||Art.DARKER)[m.t];d.title='Antippen: Gebiet dieses Auftrags zeigen';d.classList.add('lnk');{const A=GAME.area;if(GAME.areaOn(m.q,m.r))d.classList.add('on')}d.onclick=()=>GAME.areaTap(m.q,m.r,m.t);mk(d,m.q,m.r,6.5)}
      else if(m.type==='spec'){if(!GAME.specBtn)continue;const sb=document.createElement('button');sb.type='button';GAME.specBtn(sb,m);sb.classList.add('lb3');sb.onclick=()=>GAME.specInfo(m.k);mk(sb,m.q,m.r,8.2)}// Sonderplättchen: Zeichen antippen öffnet die Infos
      else if(m.type==='heart'){if(!Art.lantern3)continue;const L=Art.lantern3(THREE),x=hexX(m.q,m.r),z=hexZ(m.r);L.scale.setScalar(4.2);L.position.set(x,8.5,z);L.userData.ph=x*.17+z*.09;L.rotation.y=L.userData.ph;lantG.add(L);// Himmelslaterne schwebt über dem Plättchen, darunter ihre Punkte (+X zählt mit jeder passenden Nachbarkante hoch)
        const lk=m.q+','+m.r;d.className='lb3 lan3 lnk';d.textContent='+'+(m.n||0);d.title='Antippen: passende Kanten zeigen';d.onclick=()=>GAME.lanTap(m.q,m.r);if(lanN.has(lk)&&m.n>lanN.get(lk))d.classList.add('pop');lanN.set(lk,m.n||0);lb.append(d);labels.push([d,hexX(m.q,m.r)+6.8,4.2,hexZ(m.r)+1])}
      else if(m.type==='feat'){d.className='lb3 feat3';d.innerHTML=Art.ringSVG?Art.ringSVG(m.ring):'';if(m.k)lnk(d,m.k,SPECNM(m));mk(d,m.q,m.r,8.2)}}
    areaSync()}
  /* angetipptes Banner: Außenrand aller Plättchen des Gebiets, jede Kante in ihrer echten Farbe */
  const lanN=new Map(),arS=new THREE.InstancedMesh(flat(new THREE.PlaneGeometry(R*1.02,2)),bm({opacity:.95,side:THREE.DoubleSide,depthTest:false,toneMapped:false}),600);arS.count=0;arS.frustumCulled=false;arS.layers.set(2);arS.renderOrder=5.4;scene.add(arS);
  function areaSync(){const AR=GAME.area;let n=0;if(AR&&AR.rim)for(const e of AR.rim){if(n>=600)break;const x=hexX(e.q,e.r),z=hexZ(e.r),a=-e.i*Math.PI/3;M4.makeRotationY(-a-Math.PI/2).setPosition(x+Math.cos(a)*(A*.97-.65),1.1,z+Math.sin(a)*(A*.97-.65));arS.setMatrixAt(n,M4);arS.setColorAt(n,CC.set(ecol(e.c)));n++}
    arS.count=n;arS.instanceMatrix.needsUpdate=true;if(arS.instanceColor)arS.instanceColor.needsUpdate=true;orb.last=performance.now()}
  function lastRing(){const l=GAME.lastPlaced(),t=l&&TILES.get(key(l.q,l.r)),k=l&&t&&t.built?l.q+','+l.r+l.color:'';if(k===ringK)return;ringK=k;ring.visible=!!k;if(!k)return;const pos=[],idx=[],N=96;
    for(let i=0;i<=N;i++){const s=(i%N)/N*6,c=Math.floor(s),f=s-c,a0=Math.PI/6+c*Math.PI/3,a1=a0+Math.PI/3,lx=mix(Math.cos(a0),Math.cos(a1),f)*R,lz=mix(Math.sin(a0),Math.sin(a1),f)*R;for(const sc of[.9,.97]){const x=t.x+lx*sc,z=t.z+lz*sc;pos.push(x,Math.max(height(x,z),WL)+.5,z)}if(i<N)idx.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2)}
    ring.geometry.dispose();const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);ring.geometry=g;ring.material.color.set(l.color)}
  /* Mitspieler: Plättchen dessen, der am Zug ist, und Vorschläge der anderen, halb durchsichtig mit Ring in Spielerfarbe */
  const oth=[],othRing=flat(cornerBand(THREE,R*.88,R*1.04,Math.PI/6,.26));let othK='';
  function others(cur,t){const gs=cur&&GAME.ghosts?GAME.ghosts().filter(g=>g.kind!=='bubble'):[];
    while(oth.length<gs.length){const g=new THREE.Group(),pl=new THREE.Mesh(plate.geometry,bm({opacity:.7,side:THREE.DoubleSide,depthTest:false})),st=strips.map(m=>{const x=new THREE.Mesh(m.geometry,bm({opacity:.8,side:THREE.DoubleSide,depthTest:false,toneMapped:false}));x.layers.set(2);x.renderOrder=5.7;g.add(x);return x}),
      rg=new THREE.Mesh(othRing,bm({opacity:.95,side:THREE.DoubleSide,depthTest:false,toneMapped:false}));pl.layers.set(2);pl.renderOrder=5.6;rg.layers.set(2);rg.renderOrder=5.8;rg.position.y=.05;g.add(pl,rg);scene.add(g);oth.push({g,pl,st,rg})}
    let k='';oth.forEach((o,i)=>{const gh=gs[i];o.g.visible=!!gh;if(!gh)return;k+=gh.u+gh.q+','+gh.r+','+gh.rot+gh.kind+';';const act=gh.kind==='active',mp=plate.material.map;if(o.pl.material.map!==mp){o.pl.material.map=mp;o.pl.material.toneMapped=plate.material.toneMapped;o.pl.material.needsUpdate=true}
      o.pl.material.opacity=act?.8:.5;o.st.forEach((x,j)=>{x.material.color.set(ecol(cur.e[j]));x.material.opacity=act?.85:.55});o.rg.material.color.set(gh.color);o.g.position.set(hexX(gh.q,gh.r),(act?1.05:.8)+Math.sin(t*2.2+i)*.06,hexZ(gh.r));o.g.rotation.y=-gh.rot*Math.PI/3});
    if(k!==othK){othK=k;orb.last=performance.now()}}
  gfx={pick,over:()=>ghost.visible||arS.count>0||oth.some(o=>o.g.visible),
    tap(e,btn){if(!GAME.G)return;if(btn===2)GAME.rotate(1);else if(GAME.iconTap&&GAME.iconTap(e.clientX,e.clientY,document))return;else GAME.tap(pick(e.clientX,e.clientY),e.pointerType==='mouse')},
    hover(e){if(!GAME.G)return;const h=pick(e.clientX,e.clientY);GAME.hover=h&&GAME.slots.has(key(h[0],h[1]))?h:null;renderer.domElement.style.cursor=GAME.hover||(GAME.iconAt&&GAME.iconAt(e.clientX,e.clientY,document))?'pointer':'grab'},
    proj(q,r){V.set(hexX(q,r),1,hexZ(r)).project(camera);return[(V.x+1)/2*innerWidth,(1-V.y)/2*innerHeight]},
    focus(q,r){orb.tx=hexX(q,r);orb.tz=hexZ(r);if(orb.td>110)orb.td=90;orb.last=performance.now()},
    frame(t){const G=GAME.G;if(!G){mini(null);oth.forEach(o=>o.g.visible=false);nbS.count=0;slotR.count=slotP.count=0;ghost.visible=ring.visible=false;marks.forEach(m=>m.visible=false);pe.hidden=true;if(skey){lb.textContent='';labels.length=0;skey=ringK=''}return}
      if(lantG.children.length){const ts=performance.now()/1000;for(const L of lantG.children){const u=L.userData;L.position.y=8.5+Math.sin(ts*1.2+u.ph)*.35;L.rotation.y=u.ph+ts*.15}}
      const cur=GAME.curTile(),rot=GAME.rot,sk=gkey+'|'+rot+'|'+(cur?cur.id:'-')+'|'+G.done+'|'+GAME.slots.size+'|'+GAME.areaRev;if(sk!==skey){skey=sk;slots();gk=''}lastRing();
      const pv=GAME.sel||GAME.hover,show=!!(cur&&pv&&GAME.slots.has(key(pv[0],pv[1])));ghost.visible=show;if(!show){marks.forEach(m=>m.visible=false);pe.hidden=true;gk='';nbS.count=0}
      if(cur&&ready){const ck=G.seed+':'+cur.id,tx=pvTex(cur);if(ck!==curK){curK=ck;gx.setTransform(1,0,0,1,0,0);gx.clearRect(0,0,256,256);gx.translate(128,128);Art.drawTile(gx,cur,0,124);gt.needsUpdate=true;strips.forEach((m,i)=>m.material.color.set(ecol(cur.e[i])))}
        const mp=tx||gt;if(plate.material.map!==mp){plate.material.map=mp;plate.material.toneMapped=!!tx;plate.material.needsUpdate=true}mini(cur,rot,tx)}else mini(null)
      others(ready?cur:null,t);
      if(show){const x=hexX(pv[0],pv[1]),z=hexZ(pv[1]),k=sk+'|'+pv;gY=(GAME.sel?1.7:1.2)+Math.sin(t*2.2)*.12;ghost.position.set(x,gY,z);
        {const tg=-rot*Math.PI/3,tgt=tg+2*Math.PI*Math.round((gAng-tg)/(2*Math.PI));gAng+=(tgt-gAng)*.3;ghost.rotation.y=gAng}
        if(k!==gk){gk=k;nbEdges(pv[0],pv[1]);const ev=GAME.check(pv[0],pv[1]);plate.material.color.set(ev.ok?0xffffff:0xffb0a8);ghost.userData.ev=ev;
          const ptx=ev.ok?GAME.preview(pv[0],pv[1]):'';pe.textContent=ptx;pe.hidden=!ptx}
        const ev=ghost.userData.ev;ev.marks.forEach((m,i)=>{const s=marks[i];s.visible=!!m;if(!m)return;const a=-i*Math.PI/3;s.material.color.set(MC[m]);s.position.set(x+Math.cos(a)*7.9,gY+.5,z+Math.sin(a)*7.9)});
        if(!pe.hidden)put(pe,x,gY+2.2,z)}
      for(const l of labels){if(l[4]){const tt=TILES.get(l[4]);if(tt&&tt.flagP){l[1]=tt.flagP[0];l[3]=tt.flagP[1];l[4]=0}}put(l[0],l[1],l[2],l[3])}}};
  document.body.classList.add('game')}
const setVeg=v=>{v=!!v;if(v===VEG)return;VEG=v;for(const o of tileObjs){if(o.grass)o.grass.geometry=v?bladeG4:bladeG;if(o.fl)o.fl.geometry=v?flowerG8:flowerG}};
window.__atmos={noTrees(g){DBGH=g?2:1},furStat(){const r={near:0,surf:0,border:0,fin:0,shell:0};scene.traverse(m=>{if(!m.isMesh||!m.geometry.attributes.position)return;let v=true;for(let o=m;o;o=o.parent)if(!o.visible)v=false;if(!v)return;const n=tris(m.geometry);if(m.material===FURM)r.fin+=n;else if(m.material===SHM)r.shell+=n;else if(m.material===SFM)r.surf+=n;else if(m.material===BDM)r.border+=n;else if(m.material===actM)r.near+=n});return r},todShot:cv=>todShot(cv),tod:()=>({h:TOD.h,e:TOD.e}),h:height,bh:baseH,tiles:()=>[...TILES.values()],focus:(q,r)=>{if(gfx)gfx.focus(q,r)},veg:setVeg,ks:()=>KS,dbg:()=>tileObjs.map(o=>(o.lodR||[]).map(q=>{const k=[...BM].find(e=>e[1]===q.b)[0],bb=new THREE.Box3();q.b.getBoundingBoxAt(q.cur<0?q.ids.find(i=>i>=0):q.cur,bb);return[k,q.ids.join('/'),q.cur,q.n.join('/'),bb.min.toArray().map(v=>+v.toFixed(2)).join(','),bb.max.toArray().map(v=>+v.toFixed(2)).join(',')]})),lodStat:()=>{const r={n:[0,0,0],terrain:0,rim:0,bark:0,models:0,bloss:0,trees:0};for(const o of tileObjs){if(o.bl){r.bloss+=o.bl.count*2;r.trees+=o.trees.length}if(o.fxFar){r.fx=(r.fx||0)+o.fxTris;r.fxOn=(r.fxOn||0)+(o.fxFar.visible?1:0)}if(!o.lodR||!o.lodR.length)continue;r.n[o.L||0]++;for(const q of o.lodR){const k=[...BM].find(e=>e[1]===q.b)[0],i=q.cur<0?-1:q.ids.indexOf(q.cur);r[k==='terrain'||k==='rim'||k==='bark'?k:'models']+=i<0?0:q.n[i]}}return r},statI:()=>{const r=[];scene.traverse(m=>{if(!m.isInstancedMesh||!m.visible)return;const g=m.geometry,n=Math.round((g.index?g.index.count:g.attributes.position.count)/3);r.push([m.count,n,m.count*n])});return r.sort((a,b)=>b[2]-a[2])},stat:()=>{const r={model:0,actor:0,other:0,inst:0,by:{}},mk=new Map(Object.entries(MAT).map(([k,v])=>[v,k]));scene.traverse(m=>{if(!m.isMesh)return;const g=m.geometry,n=Math.round((g.index?g.index.count:g.attributes.position.count)/3);if(m.isInstancedMesh){r.inst+=n*m.count;return}const k=mk.get(m.material);if(k){r.model+=n;r.by[k]=(r.by[k]||0)+n}else if(m.material===actM)r.actor+=n;else r.other+=n});return r},walkers,time:()=>uTime.value,fx:()=>[...tileObjs.flatMap(o=>o.fx.map(f=>{const m=f.G.children[0];return[f.kind,m.position.x,m.position.z,m.rotation.y]})),...walkers.map(w=>['monk',w.m.position.x,w.m.position.z])],center,proj:(q,r)=>gfx?gfx.proj(q,r):[0,0],busy:()=>building||queue.length>0,n:()=>[TILES.size,tileObjs.length,BATCH.length],orb,snap(){orb.az=orb.taz;orb.el=orb.tel;orb.d=orb.td;camT.x=orb.tx;camT.z=orb.tz}};

/* ---------- Nachbearbeitung ---------- */
let sceneRT,composer,copy,dof,rays,bloom,grade;const fsVert=`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const DofShader={uniforms:{tDiffuse:{value:null},tDepth:{value:null},res:{value:new THREE.Vector2()},near:{value:1},far:{value:900},focus:{value:28},range:{value:9},maxblur:{value:9}},vertexShader:fsVert,
  fragmentShader:`#define TAPS ${COARSE?30:56}
uniform sampler2D tDiffuse,tDepth;uniform vec2 res;uniform float near,far,focus,range,maxblur;varying vec2 vUv;
    float lin(float d){float z=d*2.-1.;return 2.*near*far/(far+near-z*(far-near));}
    float coc(float d){float x=(d-focus)/range;return clamp(abs(x)*(x<0.?1.5:1.)-.12,0.,x<0.?1.:2.4)*maxblur;}
    void main(){float d=lin(texture2D(tDepth,vUv).x),c=coc(d);vec3 s=texture2D(tDiffuse,vUv).rgb;float w=1.;
      /* Himmelskugel (Mond, Sterne) bleibt scharf: ein Ausschnitt um den Mond ergab sichtbare Ringe */
      if(d>far*.42){gl_FragColor=vec4(s,1.);return;}
      for(int i=1;i<TAPS;i++){float fi=float(i),r=sqrt(fi/float(TAPS)),a=fi*2.39996;vec2 o=vec2(cos(a),sin(a))*r;vec2 uv=vUv+o*max(c,maxblur*.35)/res;float ds=lin(texture2D(tDepth,uv).x),cs=coc(ds);
        float rr=r*max(c,maxblur*.35);float k=ds>d?step(rr,c+.5):smoothstep(rr-.75,rr+.75,cs);vec3 q=texture2D(tDiffuse,uv).rgb;k*=1.+dot(q,vec3(.33))*.35;s+=q*k;w+=k;}
      gl_FragColor=vec4(s/w,1.);}`};
const RayShader={uniforms:{tDiffuse:{value:null},sun:{value:new THREE.Vector2(.5,.5)},amt:{value:.5}},vertexShader:fsVert,
  fragmentShader:`uniform sampler2D tDiffuse;uniform vec2 sun;uniform float amt;varying vec2 vUv;
    void main(){vec3 c=texture2D(tDiffuse,vUv).rgb;vec2 d=(sun-vUv)/44.;vec2 p=vUv;vec3 acc=vec3(0.);float w=1.;float j=fract(sin(dot(vUv,vec2(12.9898,78.233)))*43758.5453);p+=d*j;
      for(int i=0;i<44;i++){p+=d;vec2 q=clamp(p,0.,1.);vec3 s=texture2D(tDiffuse,q).rgb;float l=max(dot(s,vec3(.3,.5,.2))-1.7,0.);acc+=min(s,vec3(6.))*min(l,1.)*w;w*=.955;}
      gl_FragColor=vec4(c+acc/44.*amt*vec3(1.,.82,.66),1.);}`};
/* Tonwerte, Farbraum und Farbstimmung in einem Durchgang: OutputPass liefert die passenden Einstellungen (defines), hier steht nur der Shader */
const GRADE=`precision highp float;uniform sampler2D tDiffuse;uniform float t;
#include <tonemapping_pars_fragment>
#include <colorspace_pars_fragment>
varying vec2 vUv;
    vec3 px(vec2 p){vec4 c=texture2D(tDiffuse,p);
#ifdef ACES_FILMIC_TONE_MAPPING
      c.rgb=ACESFilmicToneMapping(c.rgb);
#elif defined(AGX_TONE_MAPPING)
      c.rgb=AgXToneMapping(c.rgb);
#else
      c.rgb=NeutralToneMapping(c.rgb);
#endif
#ifdef SRGB_TRANSFER
      c=sRGBTransferOETF(c);
#endif
      return c.rgb;}
    void main(){vec2 u=vUv-.5;float r2=dot(u,u);vec3 c;c.r=px(vUv+u*r2*.006).r;c.g=px(vUv).g;c.b=px(vUv-u*r2*.006).b;
      float l=dot(c,vec3(.299,.587,.114));c=mix(vec3(l),c,1.12);
      c=mix(c,c*c*(3.-2.*c),.32);
      c+=vec3(.022,.004,.05)*(1.-smoothstep(0.,.45,l));c*=mix(vec3(1.),vec3(1.05,1.0,.95),smoothstep(.45,1.,l));
      c*=1.-smoothstep(.16,.72,r2)*.42;
      float n=fract(sin(dot(vUv*vec2(1731.3,917.7)+fract(t)*31.,vec2(12.9898,78.233)))*43758.5453);c+=(n-.5)*.018;
      gl_FragColor=vec4(c,1.);}`;
/* Der erste aktive Durchgang liest die Szene direkt; die Kopie (copy) braucht es nur, wenn Unschärfe und Strahlen beide aus sind, denn das Leuchten malt in sein Eingangsbild */
const fromScene=p=>{const r=p.render;p.src=false;p.render=function(ren,w,rd,...a){r.call(this,ren,w,this.src?sceneRT:rd,...a)};return p};
function resize(){const w=innerWidth,h=innerHeight,pr=Math.min(devicePixelRatio||1,COARSE?1.5:2)*(+Q.get('ss')||1)*resK*(fastWas?.8:1);renderer.setPixelRatio(pr);renderer.setSize(w,h,false);camera.aspect=w/h;
  camera.fov=(+Q.get('fov'))||(w/h<1?50:w/h<1.5?38:32);camera.updateProjectionMatrix();const W=Math.round(w*pr),H=Math.round(h*pr);
  if(sceneRT){sceneRT.dispose();composer.dispose()}
  sceneRT=new THREE.WebGLRenderTarget(W,H,{type:THREE.HalfFloatType,samples:Q.has('nomsaa')?0:COARSE||LOW||fastWas?2:4,depthTexture:new THREE.DepthTexture(W,H)});
  composer=new EffectComposer(renderer,new THREE.WebGLRenderTarget(W,H,{type:THREE.HalfFloatType}));composer.setPixelRatio(1);composer.setSize(W,H);
  copy=new TexturePass(sceneRT.texture);composer.addPass(copy);
  dof=fromScene(new ShaderPass(DofShader));dof.uniforms.tDepth.value=sceneRT.depthTexture;dof.uniforms.res.value.set(W,H);dofMax=H/1080*(+Q.get('blur')||6.5);composer.addPass(dof);
  rays=fromScene(new ShaderPass(RayShader));composer.addPass(rays);
  bloom=new UnrealBloomPass(new THREE.Vector2(W,H),.3,.8,1.0);composer.addPass(bloom);
  grade=new OutputPass();grade.uniforms.t=uTime;grade.material.fragmentShader=GRADE;composer.addPass(grade);}
addEventListener('resize',resize);resize();


/* ---------- Tageszeit: Sonne, Mond, Himmel und Lichter nach der Uhrzeit ----------
   Sonnenbahn wie im Frühling (Aufgang 6:15, Untergang 20:00), der Vollmond steht der Sonne gegenüber.
   Alle Farben hängen an der Sonnenhöhe; der bisherige Look ist der Stützpunkt bei 24,8° (etwa 17:50 Uhr). */
const TK=[[-30,'night'],[-12,'night'],[-5,'blue'],[0,'hor'],[6,'gold'],[24.8,'classic'],[52,'noon']];
const PAL={
  night:{z:[.012,.02,.065],m:[.03,.05,.14],o:[.07,.10,.22],l:[.03,.04,.09],d:[.02,.03,.07],hs:0x3c5494,hg:0x141a28,hi:.42,fc:0x5068b0,fi:.16,fog:0x1a2238,env:.4,exp:1.3,lamp:3.4,pool:1,bloom:.62,tint:[.12,.15,.27],sc:0xffb070,si:0},
  blue:{z:[.05,.07,.22],m:[.13,.16,.38],o:[.42,.30,.45],l:[.20,.16,.30],d:[.10,.12,.26],hs:0x5a70b8,hg:0x3a3048,hi:.45,fc:0x7088d0,fi:.25,fog:0x4a5078,env:.5,exp:1.2,lamp:2.9,pool:.85,bloom:.55,tint:[.34,.36,.54],sc:0xff8a4a,si:0},
  hor:{z:[.12,.14,.40],m:[.42,.34,.62],o:[1.0,.45,.28],l:[.55,.32,.46],d:[.25,.25,.50],hs:0x8890d0,hg:0xc07a70,hi:.52,fc:0x9aa8ff,fi:.3,fog:0xb88a98,env:.62,exp:1.08,lamp:2.0,pool:.4,bloom:.45,tint:[.82,.64,.64],sc:0xff8a4a,si:2.4},
  gold:{z:[.18,.24,.56],m:[.62,.55,.82],o:[1.0,.56,.36],l:[.82,.52,.64],d:[.38,.40,.72],hs:0xb4b8f0,hg:0xf0a888,hi:.66,fc:0xb8c0ff,fi:.4,fog:0xeeb0a8,env:.75,exp:1.02,lamp:1.3,pool:.1,bloom:.35,tint:[1,.86,.82],sc:0xffb27a,si:3.9},
  classic:{z:[.16,.28,.66],m:[.50,.58,.92],o:[1.0,.70,.58],l:[.86,.66,.84],d:[.42,.52,.86],hs:0xc4d0ff,hg:0xf3b6a0,hi:.8,fc:0xc9d0ff,fi:.5,fog:0xf0c4d2,env:.85,exp:1,lamp:1,pool:0,bloom:.3,tint:[1,1,1],sc:0xffd9a8,si:4.6},
  noon:{z:[.10,.30,.74],m:[.40,.62,.96],o:[.86,.88,.95],l:[.80,.78,.88],d:[.42,.55,.88],hs:0xd0e0ff,hg:0xe8d0b0,hi:.9,fc:0xd0dcff,fi:.45,fog:0xd8dff0,env:.9,exp:.97,lamp:1,pool:0,bloom:.26,tint:[1,1,1],sc:0xfff0dc,si:4.9}};
for(const k in PAL){const p=PAL[k];for(const f of['hs','hg','fc','fog','sc'])p[f]=new THREE.Color(p[f]);for(const f of['z','m','o','l','d','tint'])p[f]=new V3(...p[f])}
const palAt=e=>{let i=0;while(i<TK.length-2&&e>TK[i+1][0])i++;const a=PAL[TK[i][1]],b=PAL[TK[i+1][1]],u=clamp((e-TK[i][0])/(TK[i+1][0]-TK[i][0]),0,1),o={};
  for(const f in a)o[f]=a[f].isColor?a[f].clone().lerp(b[f],u):a[f].isVector3?a[f].clone().lerp(b[f],u):mix(a[f],b[f],u);return o};
function sunAt(h){h=((h%24)+24)%24;const u=h<6.25?h+24:h;const e=u<=20?52*Math.sin(Math.PI*(u-6.25)/13.75):-40*Math.sin(Math.PI*(u-20)/10.25),az=(123.3+(u-17.8)*15)*Math.PI/180,er=e*Math.PI/180;
  return{e,d:new V3(Math.cos(er)*Math.cos(az),Math.sin(er),Math.cos(er)*Math.sin(az))}}
const MOONC=new THREE.Color(0x9db4ff),EXP0=+Q.get('exp')||1,WC0=new THREE.Color(0x1f5a5c),TOD={h:undefined,e:24.8,night:0,envE:null,envT:0};
function applyTod(h,quick){if(h===TOD.h&&!TOD.force)return;if(TOD.force&&TOD.envE!==null)TOD.envE=-999;TOD.force=0;const classic=h==null;let e=24.8,sd=SUN0.clone();if(!classic){const s=sunAt(h);e=s.e;sd=s.d}TOD.h=h;TOD.e=e;const P=palAt(e);
  const fs=sstep(-2,5,e),fm=classic?0:sstep(-3,-12,e),day=sstep(-4,10,e);TOD.night=1-day;
  /* Schlüssellicht: tagsüber die Sonne, nachts der Mond (gegenüber, nie flacher als 25°, damit die Schatten nicht endlos werden) */
  const kd=e>-2.5?sd.clone().setY(Math.max(sd.y,.035)).normalize():(()=>{const m=sd.clone().negate(),me=Math.max(Math.asin(clamp(m.y,-1,1)),25*Math.PI/180),hl=Math.hypot(m.x,m.z)||1;return new V3(m.x/hl*Math.cos(me),Math.sin(me),m.z/hl*Math.cos(me))})();
  if(kd.angleTo(SUN)>.003){SUN.copy(kd);sun.position.copy(SUN).multiplyScalar(110).add(sun.target.position);sun.shadow.needsUpdate=true;shDirty=Math.max(shDirty||0,1)}
  {const ws=P.si*fs,wm=.75*fm,wt=Math.max(ws+wm,1e-4);sun.color.copy(P.sc).multiplyScalar(ws/wt).add(MOONC.clone().multiplyScalar(wm/wt));sun.intensity=ws+wm}
  hemi.color.copy(P.hs);hemi.groundColor.copy(P.hg);hemi.intensity=P.hi;fill.color.copy(P.fc);fill.intensity=P.fi;scene.fog.color.copy(P.fog);
  /* Weihnachts-Modus: Licht und Dunst kühler, Helligkeit der Tageszeit bleibt (nachts also kein heller Winterhimmel) */
  {const w=uSnow.value;if(w>0){const lu=(r,g,b)=>.2126*r+.7152*g+.0722*b,to=(c,r,g,b,k)=>{const f=lu(c.r,c.g,c.b)/lu(r,g,b);c.lerp(new THREE.Color(r*f,g*f,b*f),k)};to(sun.color,1,.94,.88,w*fs);to(hemi.color,.85,.89,1,w);to(hemi.groundColor,.86,.9,1,w);to(scene.fog.color,.9,.94,1,w)}}renderer.toneMappingExposure=EXP0*P.exp;scene.environmentIntensity=P.env;
  SKY.zen.copy(P.z);SKY.mid.copy(P.m);SKY.hor.copy(P.o);SKY.low.copy(P.l);SKY.deep.copy(P.d);SKY.sunD.copy(sd);/* flache Mondbahn: der höchste Punkt liegt beim tiefsten Blickwinkel (3,4° nach unten) auf halber Höhe des sichtbaren Himmels, also je nach Bildformat bei 6 bis 11°; knapp über dem Horizont wird der Mond ausgeblendet */{const pk=clamp((camera.fov/2-3.4)*.5,5,12),em=pk*(-e/40)*Math.PI/180,hz=Math.hypot(sd.x,sd.z)||1;SKY.moon.set(-sd.x/hz*Math.cos(em),Math.sin(em),-sd.z/hz*Math.cos(em));skyMat.uniforms.moonF.value=sstep(.6,3,em*180/Math.PI)}SKY.k.set(classic?1:sstep(-6,2,e),classic?1:sstep(-1.5,1,e),fm,classic?1:sstep(-8,4,e));if(fm>0&&skyMat.uniforms.moonF.value>0)moonUse();
  /* Lampen und Papierfenster leuchten mit der Dämmerung stärker, nachts brennt auch hinter den übrigen Fenstern Licht */
  const lk=P.lamp;MAT.lamp.emissiveIntensity=1.8*lk;MAT.paper.emissiveIntensity=.85*(1+(lk-1)*.75);MAT.paperD.emissiveIntensity=.25+P.pool*1.25;MAT.paperD.emissive.setHex(0xffc98a);
  if(MAT.lampR){MAT.lampR.emissiveIntensity=1.5*lk;MAT.lampP.emissiveIntensity=1.3*lk;MAT.lampB.emissiveIntensity=1.3*lk}const dk=.25+.75*day;uSnowE.value=mix(.03,1,day);if(MAT.gold)MAT.gold.emissiveIntensity=.5*dk;MAT.parasol.emissiveIntensity=.5*dk;cloudM.emissiveIntensity=.3*dk;
  hbP.w=P.pool*1.35;if(hbP.w>0&&poolDirty)rebuildPool();uLeaf.value.set(classic?1:fs+fm*.08,classic?1:mix(.1,1,day));uTint.value.copy(P.tint);if(mountM)mountM.color.setRGB(P.tint.x,P.tint.y,P.tint.z);
  if(water){const u=water.material.uniforms;u.sunDirection.value.copy(SUN);u.sunColor.value.setHex(0xffe2c0).multiplyScalar(fs).add(MOONC.clone().multiplyScalar(fm*.7));u.waterColor.value.copy(WC0).multiply(new THREE.Color(P.tint.x,P.tint.y,P.tint.z))}
  TOD.bloom=P.bloom;TOD.ray=classic?1:sstep(-1,4,e);
  /* Umgebungslicht aus dem aktuellen Himmel neu rechnen, aber nur bei merklicher Änderung */
  if(classic){scene.environment=envC.texture}else{const now=performance.now();if(TOD.envE===null||(Math.abs(e-TOD.envE)>1.5&&(!quick||now-TOD.envT>300))){TOD.envE=e;TOD.envT=now;if(envRT!==envC)envRT.dispose();envRT=PM.fromScene(envS,.02)}scene.environment=envRT.texture}}
/* Draufsicht-Karte der Lichtinseln neu zeichnen (nur wenn sich Plättchen ändern und es dunkel genug ist) */
const pcI=document.createElement('canvas'),pcH=document.createElement('canvas');pcI.width=pcI.height=pcH.width=pcH.height=PLS;
function rebuildPool(){poolDirty=false;const G=new Map();let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9;
  for(const o of tileObjs){if(o.t.lite)continue;x0=Math.min(x0,o.t.x);x1=Math.max(x1,o.t.x);z0=Math.min(z0,o.t.z);z1=Math.max(z1,o.t.z);
    for(const l of o.lights){const k=Math.round(l[0]/.8)+','+Math.round(l[2]/.8),q=G.get(k);if(!q)G.set(k,l.slice());else{q[3]=Math.max(q[3],l[3]);q[1]=Math.max(q[1],l[1])}}}
  if(x0>x1){poolD.fill(0);poolTex.needsUpdate=true;return}const M=R+6;x0-=M;z0-=M;const size=Math.max(x1+M-x0,z1+M-z0),sc=PLS/size;
  const gi=pcI.getContext('2d'),gh=pcH.getContext('2d');gi.globalCompositeOperation=gh.globalCompositeOperation='source-over';gi.fillStyle=gh.fillStyle='#000';gi.fillRect(0,0,PLS,PLS);gh.fillRect(0,0,PLS,PLS);gi.globalCompositeOperation='lighter';gh.globalCompositeOperation='lighten';
  for(const[x,y,z,w]of G.values()){const px=(x-x0)*sc,pz=(z-z0)*sc,r=(2+1.7*w)*sc,a=Math.min(1,.38*w),gr=gi.createRadialGradient(px,pz,0,px,pz,r);
    gr.addColorStop(0,`rgba(255,255,255,${a})`);gr.addColorStop(.2,`rgba(255,255,255,${a*.55})`);gr.addColorStop(.5,`rgba(255,255,255,${a*.17})`);gr.addColorStop(1,'rgba(255,255,255,0)');gi.fillStyle=gr;gi.fillRect(px-r,pz-r,2*r,2*r);
    const hv=Math.round(clamp((y+10)/40,0,1)*255);gh.fillStyle=`rgb(${hv},${hv},${hv})`;gh.beginPath();gh.arc(px,pz,r,0,6.2832);gh.fill()}
  const di=gi.getImageData(0,0,PLS,PLS).data,dh=gh.getImageData(0,0,PLS,PLS).data;for(let i=0;i<PLS*PLS*4;i+=4){poolD[i]=di[i];poolD[i+1]=dh[i];poolD[i+2]=0;poolD[i+3]=255}poolTex.needsUpdate=true;hbP.x=x0;hbP.y=z0;hbP.z=1/size}
/* gewählte Stunde: im Spiel aus den Einstellungen, sonst ?tod=echt|Stunde oder die Leiste oben links */
function todHour(){let m,hh;if(GAME){m=GAME.settings.aTodM;hh=GAME.settings.aTodH}else{m=todUI.m;hh=todUI.h}
  if(m==='echt'){const d=new Date();return d.getHours()+d.getMinutes()/60+d.getSeconds()/3600}if(m==='schnell')return(Date.now()/150000)%24;if(m==='wahl')return+(hh??22);return null}
const todUI={m:Q.get('tod')==='echt'?'echt':Q.get('tod')==='schnell'?'schnell':Q.has('tod')?'wahl':'',h:+Q.get('tod')||22};
function todTick(){if(poolDirty&&hbP.w>0&&!building&&!queue.length)rebuildPool();let h=todHour();if(!TOD.force&&h!=null&&TOD.h!=null&&Math.abs(h-TOD.h)<.004)return;if(h!=null)h=Math.round(h*400)/400;applyTod(h,true)}
/* kleine Vorschau für die Einstellungen: aktueller Blick mit der gewählten Beleuchtung, ohne Nachbearbeitung */
let pvRT=null,pvOut=null,pvOP=null,pvMS=COARSE?0:2;
function todShot(cv){try{todTick();if(poolDirty&&hbP.w>0)rebuildPool();const W=cv.width,H=cv.height;
  if(!pvRT||pvRT.width!==W||pvRT.height!==H||pvRT.samples!==pvMS){if(pvRT){pvRT.dispose();pvOut.dispose()}pvRT=new THREE.WebGLRenderTarget(W,H,{type:THREE.HalfFloatType,samples:pvMS});pvOut=new THREE.WebGLRenderTarget(W,H);pvOP=pvOP||new OutputPass()}
  sun.target.position.copy(camT);sun.position.copy(SUN).multiplyScalar(110).add(camT);sun.shadow.needsUpdate=true;const oa=camera.aspect,pt=renderer.getRenderTarget();camera.aspect=W/H;camera.updateProjectionMatrix();
  if(water)water.userData.skip=false;renderer.setRenderTarget(pvRT);renderer.render(scene,camera);pvOP.render(renderer,pvOut,pvRT);const buf=new Uint8Array(W*H*4);renderer.readRenderTargetPixels(pvOut,0,0,W,H,buf);renderer.setRenderTarget(pt);camera.aspect=oa;camera.updateProjectionMatrix();
  /* leeres Bild (manche Geräte können Halbfloat mit Kantenglättung nicht auslesen): einmal ohne Kantenglättung wiederholen */
  let sum=0;for(let i=0;i<buf.length;i+=97)sum+=buf[i];if(!sum&&pvMS){pvMS=0;return todShot(cv)}
  /* Bilddaten im Fenster der Zeichenfläche anlegen: Safari nimmt kein ImageData aus einem anderen Rahmen */
  const g=cv.getContext('2d'),id=g.createImageData(W,H);for(let y=0;y<H;y++)id.data.set(buf.subarray((H-1-y)*W*4,(H-y)*W*4),y*W*4);for(let i=3;i<id.data.length;i+=4)id.data[i]=255;g.putImageData(id,0,0);return sum>0}catch(e){console.warn('Vorschau',e);return false}}

/* ---------- Schalter und Ablauf ---------- */
const $=id=>document.getElementById(id),opt={dof:!Q.has('nodof'),fog:!Q.has('nofog'),auto:!Q.has('noauto'),fast:Q.has('fast')||Q.get('perf')==='s'};/* fast = Stufe „Geschwindigkeit“ */
{const m=$('oTod'),hs=$('oTodH');if(m){m.value=todUI.m;hs.value=todUI.h;hs.hidden=todUI.m!=='wahl';m.onchange=()=>{todUI.m=m.value;hs.hidden=m.value!=='wahl'};hs.oninput=()=>{todUI.h=+hs.value}}}
{const d=$('oDof'),f=$('oFog');if(d){if(opt.fast&&!Q.has('dof'))opt.dof=false;d.checked=opt.dof;d.onchange=()=>opt.dof=d.checked}if(f){f.checked=opt.fog;f.onchange=()=>opt.fog=f.checked}{const s=$('oPerf');if(s){s.value=LOW?'m':opt.fast?'s':'q';s.onchange=()=>{const v=s.value;if((v==='m')!==LOW){const u=new URL(location.href);u.searchParams.delete('q');u.searchParams.delete('fast');u.searchParams.set('perf',v);location.replace(u)}else{opt.fast=v==='s';const d=$('oDof');if(d){opt.dof=!opt.fast;d.checked=opt.dof}}}}}{const o=$('oOrd');if(o){o.value=String(ORD);o.onchange=()=>{ORD=+o.value;applyOrd()}}}const a=$('oAuto');if(a){a.checked=opt.auto;a.onchange=()=>{opt.auto=a.checked;if(!opt.auto&&resK<1){resK=1;resize()}}}}
let shDirty=4,shX=1e9,shZ=1e9,shS=0,slow=0,fast=0;renderer.info.autoReset=false;sun.shadow.autoUpdate=false;
const clock=new THREE.Clock(),T0=+Q.get('t')||0,sv=new V3(),cp=new V3();let frames=0,built=0,fpsT=performance.now(),fpsN=0,ready=false;
const queue=[...TILES.values()].sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z));let building=false,qTotal=queue.length,qDone=0,gkey='-',firstSync=true;if(queue.length)BR=Math.max(...queue.map(t=>Math.hypot(t.x,t.z)))+R;
function loadMsg(txt){const l=$('load');if(txt){l.style.display='';l.classList.remove('done');l.textContent=txt}else if(!l.classList.contains('done')){l.classList.add('done');setTimeout(()=>{if(l.classList.contains('done'))l.style.display='none'},1500)}}
function step(){if(queue.length){const t=queue.shift();qDone++;if(TILES.get(key(t.q,t.r))===t){if(t.late){t.late=false;plan(t);pads(t)}buildTile(t);t.built=true}if(qTotal>1)loadMsg(`Die Landschaft erblüht … ${qDone} von ${qTotal}`);shDirty=2;setTimeout(step,0)}
  else{building=false;qTotal=qDone=0;lifeDirty=true;if(!GAME)finalize();else if(tileObjs.filter(o=>o.tmp.length&&!o.t.cloud).length>3){finalize(tileObjs[tileObjs.length-1]);if(BATCH.length>45)compact()}syncWater();shDirty=4;ready=true;loadMsg('');/* mitlaufende Uhr (echt/schnell): Mond vorab zeichnen, damit die Nacht später nicht ruckelt. Feste Zeit oder Standard (Nachmittag): nur wenn applyTod() ihn wirklich braucht */if(!moonOK){const m=GAME?GAME.settings.aTodM:todUI.m;if(m==='echt'||m==='schnell')setTimeout(moonUse,400)}}}
function kick(){if(!building){building=true;setTimeout(step,GAME?0:30)}}
/* Spielstand abgleichen: neue Plättchen bauen, zurückgenommene entfernen; bei einer neuen Runde alles neu */
function gsync(){const G=GAME.G,B=G?GAME.board:null,k=G?G.seed+':'+B.size+':'+(G.rev||0)+':'+G.placed.length:'';if(k===gkey)return;gkey=k;orb.last=performance.now();lifeDirty=true;
  const sig=p=>G.seed+':'+p.tile.id+':'+p.rot+(p.tile.feat==='wolke'?p.tile.e.join('')+NB.map(n=>B.has(key(p.q+n[0],p.r+n[1]))?1:0).join(''):''),gone=[];for(const[kk,t]of TILES){const p=B&&B.get(kk);if(!p||sig(p)!==t.sig)gone.push(t)}
  const of=t=>tileObjs.find(o=>o.t===t);
  if(gone.some(t=>{const o=of(t);return o&&!o.tmp.length})){for(const o of[...tileObjs])dropTile(o);for(const m of BATCH){scene.remove(m);m.dispose()}BATCH.length=0;BM.clear();TILES.clear();queue.length=0;qTotal=qDone=0}
  else for(const t of gone){const o=of(t);if(o)dropTile(o);else TILES.delete(key(t.q,t.r))}
  lastT=null;const fresh=[];
  if(B)for(const p of B.values()){const kk=key(p.q,p.r);if(TILES.has(kk))continue;const e=[];for(let j=0;j<6;j++)e[j]=p.tile.e[((6-j)%6+p.rot)%6];const t=addTile(p.q,p.r,e,p.tile.look??p.tile.id);t.sig=sig(p);t.cn=NB.map(n=>B.has(key(p.q+n[0],p.r+n[1])));t.feat=p.tile.feat||(p.tile.shrine?'shrine':null);t.flag=p.tile.flag;if(p.tile.fe)t.fj=p.tile.fe.map(k=>(6-((k-p.rot+6)%6))%6);t.bonsai=p.tile.bonsai;plan(t);pads(t);fresh.push(t)}
  fresh.sort((a,b)=>Math.hypot(a.x-camT.x,a.z-camT.z)-Math.hypot(b.x-camT.x,b.z-camT.z));queue.push(...fresh);qTotal+=fresh.length;
  BR=R*3;for(const t of TILES.values())BR=Math.max(BR,Math.hypot(t.x,t.z)+2.5*R);if(firstSync||!TILES.size||TILES.size===fresh.length){firstSync=false;center();orb.d=orb.td;camT.x=orb.tx;camT.z=orb.tz}kick()}
if(!GAME)kick();
/* Figuren, Tiere und Stände bewegen sich nur in der Nähe. Für die Ferne gibt es je Plättchen eine starre Momentaufnahme
   in einem einzigen Netz, damit sie beim Heranzoomen nicht plötzlich auftauchen. */
function fxSnap(o,tt){if(o.fxFar){o.g.remove(o.fxFar);o.fxFar.geometry.dispose();o.fxFar=null}const gs=[];SNAPPING=true;
  for(const f of o.fx){for(const a of f.acts)try{a(tt)}catch(e){}f.G.updateMatrixWorld(true);const walk=n=>{if(n!==f.G&&!n.visible)return;if(n.isMesh&&!n.isInstancedMesh&&n.geometry.attributes.color&&n.geometry.attributes.normal){let g=n.geometry.index?n.geometry.toNonIndexed():n.geometry.clone();for(const k of Object.keys(g.attributes))if(k!=='position'&&k!=='normal'&&k!=='color')g.deleteAttribute(k);g.applyMatrix4(n.matrixWorld);gs.push(g)}for(const c of n.children)walk(c)};walk(f.G)}
  if(gs.length){const m=new THREE.Mesh(gs.length>1?mergeGeometries(gs):gs[0],actM);m.receiveShadow=true;m.visible=false;o.g.add(m);o.fxFar=m;o.fxTris=tris(m.geometry);for(const g of gs)if(g!==m.geometry)g.dispose()}SNAPPING=false}
/* DBGH: nur für Testbilder (__atmos.noTrees): Bäume, Blütenblätter und auf Wunsch Gras ausblenden */let DBGH=0;const LODF=Q.has('lod')?+Q.get('lod'):-1,BLF=+Q.get('blf')||110;let lodK=1;
function lod(){const tt=uTime.value;flockTick(tt);lifeTick(tt);try{grow()}catch(e){console.error('grow',e)}lodK=opt.fast||LOW?.8:1;if(opt.fast)uGD.value.set(19,55);else uGD.value.set(30,85);for(const o of tileObjs){const d=cp.set(o.t.x,1,o.t.z).distanceTo(camera.position);
    if(o.lodR&&o.lodR.length){/* kleine Hysterese, damit ein Plättchen an der Grenze nicht hin und her springt */const h=o.L===undefined?0:o.L,d1=75*lodK,d2=135*lodK,L=LODF>=0?LODF:d>(h>=2?d2-8:d2+8)?2:d>(h>=1?d1-5:d1+5)?1:0;
      if(L!==o.L||o.lodN!==o.lodR.length){o.L=L;o.lodN=o.lodR.length;for(const q of o.lodR){const id=q.ids[Math.min(L,q.ids.length-1)];if(id<0){if(q.cur!==-1){q.b.setVisibleAt(q.inst,false);q.cur=-1}}else if(id!==q.cur){if(q.cur===-1)q.b.setVisibleAt(q.inst,true);q.b.setGeometryIdAt(q.inst,id);q.cur=id}}}}{const v=d<85;if(o.fx.length)for(const f of o.fx){f.G.visible=v;if(v)for(const a of f.acts)a(tt)}
      let sg=0;for(const f of o.fx)sg=(sg*31+f.G.id)|0;if(sg!==(o.fxSig||0)){o.fxSig=sg;fxSnap(o,tt)}if(o.fxFar)o.fxFar.visible=!v&&d<340}

    if(o.grass){const gl=opt.fast,f=clamp((gl?210:VEG?520:900)/(d*d),.03,gl?.5:1);{const gb=o.grassMore?(VEG?o.gEst():o.gTot):(VEG?o.grassK:o.grassN);o.grass.count=Math.min(o.grassN,Math.max(1,Math.floor(gb*f)))}o.grass.material.userData.uS.value=Math.min(3.2,1/Math.sqrt(f));o.grass.visible=d<(gl?125:170);if(o.fl)o.fl.visible=d<70;if(o.rice){o.rice.visible=d<125;o.rice.material.userData.uS.value=clamp(d/40,1,1.5);const f=sstep(38,95,d);o.riceF.visible=f>.01;o.riceF.material.opacity=f}}
    if(o.bl){/* in der Ferne bleibt je Baum nur eine Handvoll großer Blütenflächen (rund 110) auf dem groben Astwerk */const nb=VEG?o.blK:o.blTot,fF=clamp(BLF*o.trees.length/nb,.008,.07),f=Math.max(fF,mix(clamp((opt.fast?1300:VEG?2600:3600)/(d*d),.07,opt.fast?.7:1),fF,sstep(110*lodK,200*lodK,d)));o.bl.count=Math.min(o.blN,Math.max(1,Math.floor(nb*f)));o.bl.material.userData.uS.value=Math.min(9,1/Math.sqrt(f))*(VEG?1.05:1)}
    if(o.pet){const f=clamp((opt.fast?700:1600)/(d*d),0,opt.fast?.5:1);o.pet.visible=f>.05;o.pet.count=Math.min(o.petN,Math.max(1,Math.floor(o.petTot*f)));o.pet.material.userData.uS.value=Math.min(2,1/Math.sqrt(Math.max(f,.05)))}
    if(DBGH){if(o.bl)o.bl.visible=false;if(o.pet)o.pet.visible=false;if(DBGH>1&&o.grass){o.grass.visible=false;if(o.fl)o.fl.visible=false}}}
  if(DBGH)for(const[k,b]of BM)if(k==='bark')b.visible=false}
function frame(){if(GAME){gsync();opt.fog=GAME.settings.aFog!==false;snowT=GAME.settings.snow?1:0;{const pf=GAME.settings.aPerf;opt.fast=pf==='s'||(!pf&&!LOW&&!!GAME.settings.aPerfAuto);opt.dof=opt.fast?GAME.settings.aDofS===true:GAME.settings.aDof!==false;if(wantLow()!==LOW&&!reloading){reloading=true;location.reload()}}}
  if(opt.fast!==fastWas){fastWas=opt.fast;needRes=true}
  /* Weihnachts-Modus: Schnee langsam aufziehen lassen; neue Teile der Szene bekommen den Puder nach */
  if(snowT&&(!snowOn||frames%40===0||scene.children.length!==snowOn)){snowAll(scene);snowOn=scene.children.length}
  if(uSnow.value!==snowT){uSnow.value=SHOT||Q.has('step')?snowT:clamp(uSnow.value+(snowT?.02:-.02),0,1);const w=uSnow.value;
    skyMat.uniforms.win.value=w;petals.material.uniforms.snow.value=w>.5?1:0;TOD.force=1}/* Winterfarben mischt applyTod() über die Farben der Tageszeit */
  todTick();bloom.strength=TOD.bloom;
const t=SHOT?T0:Q.has('step')?T0+frames*.07:T0+clock.getElapsedTime();uTime.value=t;if(water)water.material.uniforms.time.value=t*.35;
  /* Nachgleiten nach Zeit statt pro Bild: bei niedriger Bildrate (schwache Grafik, Drosselung) hinkt die Kamera sonst lange hinterher; 9/s entspricht dem bisherigen Gefühl bei 30 und 60 Bildern/s */
  const camNow=performance.now(),camDt=Math.min(.25,Math.max(0,(camNow-(frame.camT||camNow))/1000));frame.camT=camNow;const lk=SHOT||Q.has('step')?.14:1-Math.exp(-9*(camDt||1/60));orb.az+=(orb.taz-orb.az)*lk;orb.el+=(orb.tel-orb.el)*lk;orb.d+=(orb.td-orb.d)*lk;camT.x+=(orb.tx-camT.x)*lk;camT.z+=(orb.tz-camT.z)*lk;
  const idle=SHOT?0:sstep(2500,7000,performance.now()-orb.last),a=orb.az+Math.sin(t*.07)*.05*idle,el=orb.el,ce=Math.cos(el);{const th=tileAt(camT.x,camT.z)?Math.max(height(camT.x,camT.z),WL):0;camT.y+=(th+1.2+CTY-camT.y)*.08}
  camera.position.set(camT.x+Math.sin(a)*ce*orb.d,camT.y+Math.sin(el)*orb.d,camT.z+Math.cos(a)*ce*orb.d);{const cx=camera.position.x,cz=camera.position.z;if(tileAt(cx,cz))camera.position.y=Math.max(camera.position.y,Math.max(height(cx,cz),WL)+1.1)}camera.lookAt(camT);
  sky.position.copy(camera.position);petals.material.uniforms.ctr.value.copy(camT);
  /* Schatten nur neu rechnen, wenn sich der Ausschnitt merklich ändert oder gerade gebaut wird */
  {const sh=clamp(orb.d*.7,18,105),sc=sun.shadow.camera;if(!ready||Math.abs(sh-shS)>shS*.12||Math.hypot(camT.x-shX,camT.z-shZ)>shS*.18)shDirty=Math.max(shDirty,1);
    if(shDirty>0){shDirty--;shS=sh;shX=camT.x;shZ=camT.z;sun.target.position.copy(camT);sun.position.copy(SUN).multiplyScalar(110).add(camT);sc.left=sc.bottom=-sh;sc.right=sc.top=sh;sc.near=10;sc.far=240;sc.updateProjectionMatrix();sun.shadow.needsUpdate=true}}
  if(water)water.userData.skip=!SHOT&&frames>3&&(opt.fast?frames%(orb.d>120?8:4)!==0:orb.d>120?frames%6!==0:(frames&1)===1);
  const fd=Math.max(3,camera.position.distanceTo(camT)-.5);const near=sstep(120,45,orb.d);dof.enabled=opt.dof&&near>.03;dof.uniforms.maxblur.value=dofMax*near;dof.uniforms.focus.value=fd;dof.uniforms.range.value=fd*.55;dof.uniforms.near.value=camera.near;dof.uniforms.far.value=camera.far;
  scene.fog.density=opt.fog?.0062*clamp(50/orb.d,.3,1):.0009;
  uCldSp.value=camera.position.distanceTo(camT);  lod();if(gfx)gfx.frame(t);
  sv.copy(SUN).multiplyScalar(300).add(camera.position).project(camera);rays.uniforms.sun.value.set(sv.x*.5+.5,sv.y*.5+.5);cp.set(0,0,-1).applyQuaternion(camera.quaternion);
  /* Sonnenstrahlen entstehen nur aus hellem Himmel: liegt auch der obere Bildrand unter dem Horizont (oder ist es Nacht), entfällt der teure Durchgang */
  {const top=cp.y+Math.sqrt(Math.max(0,1-cp.y*cp.y))*Math.tan(camera.fov*Math.PI/360),am=.5*TOD.ray*sstep(.1,.5,cp.dot(SUN))*sstep(-.08,-.02,top);rays.uniforms.amt.value=am;rays.enabled=am>.002;
    copy.enabled=!dof.enabled&&!rays.enabled;dof.src=dof.enabled;rays.src=rays.enabled&&!dof.enabled}
  renderer.info.reset();renderer.setRenderTarget(sceneRT);renderer.render(scene,camera);renderer.setRenderTarget(null);const tris=renderer.info.render.triangles,calls=renderer.info.render.calls;composer.render();
  /* Vorschau des Plättchens erst nach der Nachbearbeitung zeichnen, damit sie scharf bleibt */
  if(gfx&&gfx.over()){const ac=renderer.autoClear;renderer.autoClear=false;renderer.clearDepth();camera.layers.set(2);renderer.render(scene,camera);camera.layers.set(0);camera.layers.enable(1);renderer.autoClear=ac}
  frames++;fpsN++;const now=performance.now();if(now-fpsT>700){const fps=fpsN*1000/(now-fpsT),s=$('stat');if(s)s.textContent=`${(tris/1e6).toFixed(2)} Mio. Dreiecke · ${calls} Zeichenaufrufe · ${Math.round(fps)} Bilder/s · Auflösung ${Math.round(resK*(opt.fast?.8:1)*100)} %${LOW?' · Mobil':opt.fast?' · Geschwindigkeit':' · Qualität'}`;fpsT=now;fpsN=0;
    /* Im Spiel ohne feste Wahl: bleibt die Bildrate rund 10 s unter 25, auf „Geschwindigkeit“ zurückschalten */
    if(GAME&&GAME.perfAuto&&!LOW&&!GAME.settings.aPerf&&!GAME.settings.aPerfAuto&&ready&&!SHOT&&!Q.has('step')&&!building&&!queue.length&&!paused&&!(curCap&&curCap<30)&&document.visibilityState==='visible'&&fps<25){if(++lowN>=14){lowN=0;GAME.perfAuto()}}else lowN=0;
    /* Auflösung folgt der Bildrate: unter 34 Bildern/s schrittweise senken, über 52 wieder anheben */
    if(curCap&&curCap<30)slow=fast=0;/* gedrosselt (Ruhe, Dialog): die niedrige Bildrate ist gewollt und kein Grund, die Auflösung zu senken */
    else if(ready&&!SHOT&&!Q.has('step')&&opt.auto){const cp30=capFps()>0;if(fps<(cp30?24:34)){fast=0;if(++slow>=2&&resK>.55){resK=Math.max(.55,resK*.85);slow=0;needRes=true}}else if(fps>(cp30?28.5:52)){slow=0;if(++fast>=4&&resK<1){resK=Math.min(1,resK/.9);fast=0;needRes=true}}else slow=fast=0}}
  window.__info={tris,calls,ms:Math.round(stat.ms),n:frames};if(ready&&!window.__ready&&frames>2)window.__ready=true;
  if(!(SHOT||Q.has('step'))||!window.__ready)requestAnimationFrame(loop)}
/* Bildrate begrenzen (spart Akku): im Spiel über die Einstellung, sonst mit ?fps=30 */
function capFps(){if(SHOT||Q.has('step'))return 0;if(GAME){/* Qualität läuft immer unbegrenzt, die anderen Stufen begrenzen, solange das Häkchen nicht abgewählt ist */if(!LOW&&!opt.fast)return 0;return GAME.settings.aCap===false?0:30}return+Q.get('fps')||0}
/* Ruhe sparen: bei offenem Dialog oder Startbild fast stehen, ohne Eingabe nach 15 s auf 20 und nach 60 s auf 12 Bilder/s */
let lastF=0,pChk=0,paused=false,curCap=0,needRes=false,capT=0,lowN=0;addEventListener('pointerdown',()=>{orb.last=performance.now()},true);addEventListener('pointermove',()=>{orb.last=performance.now()},true);
/* Ruhemodus des Spiels (Tab verborgen oder 2 Minuten ohne Eingabe): gar nicht mehr zeichnen, bis HB wieder weckt */
let looping=true;const asleep=()=>{try{return!!(GAME&&ready&&!building&&!queue.length&&!SHOT&&!Q.has('step')&&parent.HBidle&&parent.HBidle.sleeping())}catch(e){return false}};
function wake(){if(looping)return;looping=true;lastF=0;fpsT=performance.now();fpsN=0;slow=fast=lowN=0;pChk=0;requestAnimationFrame(loop)}
function loop(now){if(asleep()){looping=false;return}let cap=capFps();if(GAME&&ready&&!SHOT&&!Q.has('step')){if(now-pChk>400){pChk=now;try{paused=!!parent.document.querySelector('.ov:not([hidden]),#start:not([hidden])')}catch(e){paused=false}}
    if(paused)cap=2;else if(cap&&!building&&!queue.length){const idle=now-orb.last;if(idle>60000)cap=12;else if(idle>15000)cap=20}}
  if(cap!==curCap){curCap=cap;capT=now;fpsT=now;fpsN=0}
  if(cap&&now-lastF<1000/cap-3){requestAnimationFrame(loop);return}lastF=now;if(needRes){needRes=false;resize()}/* Größe erst unmittelbar vor dem Zeichnen ändern: sonst bleibt die geleerte Fläche bis zum nächsten Bild schwarz */frame()}
requestAnimationFrame(loop);
window.__cover={scene,camera,renderer,frame,stat};
if(window.__atmos)window.__atmos.wake=wake;
/* Eingaben im Rahmen erreichen das Spiel nicht von selbst: an den Ruhemodus weitergeben */
if(GAME)for(const e of['pointerdown','pointermove','wheel','keydown','touchstart'])addEventListener(e,()=>{try{parent.HBidle&&parent.HBidle.wake()}catch(_){}},{capture:true,passive:true});
/* Testseite fuchs.html (?studio): nur ein Plättchen mit dem Fuchs, Bäume ausgeblendet, Kamera nah am Tier, Fell-Modus umschaltbar */
if(STUDIO){const top=document.getElementById('uiTop'),box=document.createElement('div');
  box.innerHTML='<b>Fell-Test</b><br><label>Tier <select id="oTier"><option value="fox">Fuchs</option><option value="hare">Hase</option></select></label><label>Fell <select id="oFur"><option value="0">glatt</option><option value="1">Fins an allen Kanten</option><option value="2">vereinfachte Fins + Felltextur</option><option value="3">… + 3 Shells</option><option value="4">… + 6 Shells</option></select></label><label><input type="checkbox" id="oGr"> Gras</label><small id="oFS"></small>';
  if(top){top.innerHTML='';top.appendChild(box)}const sel=document.getElementById('oFur'),gr=document.getElementById('oGr'),ti=document.getElementById('oTier'),KIND=Q.get('life')||'fox';sel.value=String(FURMODE);ti.value=KIND;ti.onchange=()=>{const u=new URL(location.href);u.searchParams.set('life',ti.value);location.replace(u)};
  sel.onchange=()=>{const u=new URL(location.href);u.searchParams.set('fur',sel.value);location.replace(u)};gr.checked=Q.has('gras');DBGH=gr.checked?1:2;gr.onchange=()=>{DBGH=gr.checked?1:2};
  const fs=document.getElementById('oFS');let placed=false;
  setInterval(()=>{const A=window.__atmos;if(!A||A.busy())return;if(!placed){const f=A.fx().find(f=>f[0]===KIND);if(!f)return;placed=true;const o=A.orb;o.tx=f[1];o.tz=f[2];o.td=2.2;o.tel=.2;o.taz=f[3]+.7;A.snap()}
    const r=A.furStat(),k=v=>(v/1000).toFixed(1).replace('.',',')+' Tsd.';fs.textContent='Dreiecke '+(KIND==='hare'?'Hase':'Fuchs')+': Grundform '+k(r.near)+(r.surf?' · Felltextur-Fläche '+k(r.surf):'')+(r.border?' · Grenzfransen '+k(r.border):'')+(r.fin?' · Fins '+k(r.fin):'')+(r.shell?' · Shells '+k(r.shell):'')+' (nah unter 16 Einheiten)'},600)}
/* Eckmarken statt Ring (Mitspieler-Plättchen): Band zwischen zwei Sechsecken, nur ein Stück an jeder Ecke, damit die Kantenfarben frei bleiben */
function cornerBand(T,r0,r1,start,f){const v=[],P=(r,i)=>{const a=start+i*Math.PI/3;return[Math.cos(a)*r,Math.sin(a)*r]},L=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  for(let i=0;i<6;i++){const o0=P(r1,i),o1=P(r1,i+1),i0=P(r0,i),i1=P(r0,i+1);for(const[t0,t1]of[[0,f],[1-f,1]]){const A=L(i0,i1,t0),B=L(o0,o1,t0),C=L(o0,o1,t1),D=L(i0,i1,t1);v.push(...A,0,...B,0,...C,0,...A,0,...C,0,...D,0)}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.computeVertexNormals();return g}
