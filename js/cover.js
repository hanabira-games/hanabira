/* Hanabira · Titelbild: ein einzelnes Plättchen (Dorf, Fluss, Sakura-Wald) als eigenständige,
   detailreiche Szene. Unabhängig vom Spiel und seinen Regeln. Alles wird prozedural erzeugt.
   Parameter: ?title=1 Schriftzug, ?shot=1 feste Zeit (für Standbilder), ?t=Sekunden, ?cam=1..3 */
import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {TexturePass} from 'three/addons/postprocessing/TexturePass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {Water} from 'three/addons/objects/Water.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const Q=new URLSearchParams(location.search), SHOT=Q.has('shot'), V3=THREE.Vector3;
const TM=[performance.now()];// ?timing=1 zeigt, wie lange Laden, Aufbau und erstes Bild dauern
const OLD=Q.has('oldopt');// ?oldopt: Stand vor den Sparmaßnahmen, zum Vergleichen
const LOW=Q.get('q')==='low'||(Q.get('q')!=='high'&&matchMedia('(pointer:coarse)').matches);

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
/* Wellenhöhe einmal je Texel (kachelbar), Steigung aus den Nachbartexeln statt vier Rauschabfragen je Texel */
const hWg=new Float32Array(TS*TS);if(!OLD)for(let y=0;y<TS;y++)for(let x=0;x<TS;x++)hWg[y*TS+x]=hW(x/TS,y/TS);
const hWt=(x,y)=>hWg[((y+TS)%TS)*TS+(x+TS)%TS];
const tWaterN=dataTex(TS,(u,v,x,y)=>{const e=1/TS,hx=OLD?(hW(u+e,v)-hW(u-e,v)):hWt(x+1,y)-hWt(x-1,y),hy=OLD?(hW(u,v+e)-hW(u,v-e)):hWt(x,y+1)-hWt(x,y-1),k=TS*.09;const n=new V3(-hx*k,-hy*k,1).normalize();return[(n.x*.5+.5)*255,(n.y*.5+.5)*255,(n.z*.5+.5)*255]});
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

/* ---------- Welt: Sechseck, Fluss, Höhen ---------- */
const R=10, A=R*Math.sqrt(3)/2, WL=-.2; // Spitzen bei z=±R, Flusskanten bei x=±A
const zc=x=>-1.5*Math.sin(Math.PI*x/A)+.25*Math.sin(x*1.1+.6)*(1-Math.abs(x)/A);
const rw=x=>1.2+.22*Math.sin(x*.8+1)+.1*Math.sin(x*2.3);
const hexD=(x,z)=>Math.min(A-Math.abs(x),(R-Math.abs(x)/Math.sqrt(3)-Math.abs(z))*.8660254);
const PADS=[{x:-2.3,z:4.9,r:3,y:.72},{x:3.7,z:3.7,r:2.6,y:.62},{x:1,z:7.4,r:1.9,y:.58}];
const PATH=[[2.3,7.1],[4.4,6.2],[6.1,4.6],[6.3,2.6],[5.5,1.1]];
function pathD(x,z){let m=1e9;for(let i=0;i<PATH.length-1;i++){const[ax,az]=PATH[i],[bx,bz]=PATH[i+1],dx=bx-ax,dz=bz-az,t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1);m=Math.min(m,Math.hypot(x-ax-dx*t,z-az-dz*t))}return m}
function land(x,z){const s=z-zc(x),d=Math.abs(s),n=fbm(x*.35+7,z*.35+3,4),n2=fbm(x*1.3,z*1.3+9,3);let h;
  if(s<0)h=.42+sstep(1.2,8.5,d)*2.9+(n-.5)*1.1*sstep(1,5,d)+(n2-.5)*.25; else{h=.5+sstep(1.5,7,d)*.35+(n-.5)*.35+(n2-.5)*.12;
    for(const p of PADS){const k=sstep(p.r+1.3,p.r*.7,Math.hypot(x-p.x,z-p.z));h=mix(h,p.y,k)}}
  return h}
function heightX(x,z){const d=Math.abs(z-zc(x)),w=rw(x)+(fbm(x*1.7,z*1.7,2)-.5)*.5,t=sstep(w-.35,w+1.25,d),bed=-.95+.3*fbm(x*2,z*2+4,3)+.25*sstep(0,w,d);return mix(bed,land(x,z),t)}
/* Höhe über ein feines Raster (5 cm), das erst bei Bedarf gefüllt wird: Gras, Blüten und Gelände fragen dieselben Stellen
   rund eine Million Mal ab, das Rauschen dahinter muss so nur für die berührten Rasterpunkte gerechnet werden. */
const HG=.05,HN=481,HO=12,hgrid=new Float32Array(HN*HN).fill(NaN);
function hAt(i,j){const k=j*HN+i;let v=hgrid[k];if(v!==v)v=hgrid[k]=heightX(i*HG-HO,j*HG-HO);return v}
function height(x,z){if(OLD)return heightX(x,z);const u=(x+HO)/HG,v=(z+HO)/HG;if(!(u>=0&&v>=0&&u<HN-1&&v<HN-1))return heightX(x,z);const i=u|0,j=v|0,fu=u-i,fv=v-j,a=hAt(i,j),b=hAt(i+1,j),c=hAt(i,j+1),d=hAt(i+1,j+1);return(a+(b-a)*fu)*(1-fv)+(c+(d-c)*fu)*fv}
function normalAt(x,z,e=.05){return new V3(height(x-e,z)-height(x+e,z),2*e,height(x,z-e)-height(x,z+e)).normalize()}

const renderer=new THREE.WebGLRenderer({canvas:document.getElementById('c'),antialias:false,powerPreference:'high-performance'});
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=Q.get('tm')==='agx'?THREE.AgXToneMapping:Q.get('tm')==='aces'?THREE.ACESFilmicToneMapping:THREE.NeutralToneMapping;renderer.toneMappingExposure=+Q.get('exp')||1.0;
const scene=new THREE.Scene(), uTime={value:0};
const SUN=new V3(-.5,.42,.76).normalize(), uSun={value:SUN};

/* Himmel */
const skyMat=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms:{sun:uSun},
  vertexShader:`varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 vD;uniform vec3 sun;
    void main(){vec3 d=normalize(vD);float h=d.y;
      vec3 zen=vec3(.16,.28,.66),mid=vec3(.50,.58,.92),hor=vec3(1.0,.70,.58),low=vec3(.86,.66,.84),deep=vec3(.42,.52,.86);
      vec3 c=mix(hor,mid,smoothstep(.0,.26,h));c=mix(c,zen,smoothstep(.2,.95,h));c=mix(c,low,smoothstep(.0,-.16,h));c=mix(c,deep,smoothstep(-.12,-.6,h));
      float s=max(dot(d,sun),0.);c+=vec3(1.,.62,.38)*pow(s,6.)*.55+vec3(1.,.8,.6)*pow(s,40.)*1.2+vec3(1.,.93,.8)*smoothstep(.9992,.9997,s)*14.;
      float az=atan(d.z,d.x);c+=vec3(.9,.45,.6)*.10*smoothstep(.25,.0,abs(h-.08))*(.6+.4*sin(az*3.+1.));
      gl_FragColor=vec4(c,1.);}`});
const sky=new THREE.Mesh(new THREE.SphereGeometry(400,48,24),skyMat);scene.add(sky);
{const pm=new THREE.PMREMGenerator(renderer),es=new THREE.Scene();es.add(new THREE.Mesh(sky.geometry,skyMat));scene.environment=pm.fromScene(es,.02).texture;scene.environmentIntensity=.85}
scene.fog=new THREE.FogExp2(0xf0c4d2,.0078);

const sun=new THREE.DirectionalLight(0xffd9a8,4.6);sun.position.copy(SUN).multiplyScalar(40);sun.castShadow=true;
sun.shadow.mapSize.set(LOW?2048:4096,LOW?2048:4096);Object.assign(sun.shadow.camera,{left:-14,right:14,top:14,bottom:-14,near:5,far:80});sun.shadow.bias=-.0004;sun.shadow.normalBias=.035;sun.shadow.radius=2.5;scene.add(sun);if(!OLD)sun.shadow.autoUpdate=false;// Licht und Schattenwerfer stehen still: die Schattenkarte wird nur in den ersten Bildern gerechnet
scene.add(new THREE.HemisphereLight(0xc4d0ff,0xf3b6a0,.8));
const fill=new THREE.DirectionalLight(0xc9d0ff,.5);fill.position.set(14,9,-10);scene.add(fill);

/* Hilfen für Geometrie */
const BK={};let MX=new THREE.Matrix4();
function add(k,g){if(g.index)g=g.toNonIndexed();for(const n of Object.keys(g.attributes))if(n!=='position'&&n!=='normal'&&n!=='uv')g.deleteAttribute(n);g.applyMatrix4(MX);(BK[k]||(BK[k]=[])).push(g)}
function box(k,w,h,d,x,y,z,ry=0,rx=0,rz=0){const g=new THREE.BoxGeometry(w,h,d),uv=g.attributes.uv,S=[[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]];
  for(let f=0;f<6;f++)for(let i=0;i<4;i++){const j=f*4+i;uv.setXY(j,uv.getX(j)*S[f][0]*.5,uv.getY(j)*S[f][1]*.5)}
  if(rx||ry||rz)g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,ry,rz)));g.translate(x,y,z);add(k,g)}
function cyl(k,r0,r1,h,x,y,z,seg=14,rx=0,rz=0){const g=new THREE.CylinderGeometry(r0,r1,h,seg);if(rx||rz)g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,0,rz)));g.translate(x,y,z);add(k,g)}
function sph(k,r,x,y,z,sx=1,sy=1,sz=1){const R=r*Math.max(sx,sy,sz),g=OLD||R>=.35?new THREE.SphereGeometry(r,18,12):R<.08?new THREE.SphereGeometry(r,8,6):R<.16?new THREE.SphereGeometry(r,10,7):new THREE.SphereGeometry(r,14,9);g.scale(sx,sy,sz);g.translate(x,y,z);add(k,g)}
function tube(pts,rr,seg,vs=1){const n=pts.length,pos=[],nor=[],uv=[],idx=[],N=new V3(),B=new V3();let pt=null,len=0;
  for(let i=0;i<n;i++){const t=new V3().subVectors(pts[Math.min(i+1,n-1)],pts[Math.max(i-1,0)]).normalize();
    if(!pt){N.set(1,0,0);if(Math.abs(t.x)>.9)N.set(0,0,1);N.crossVectors(t,N).normalize()}else{const ax=new V3().crossVectors(pt,t),s=ax.length();if(s>1e-5){ax.normalize();N.applyAxisAngle(ax,Math.asin(Math.min(1,s)))}}
    B.crossVectors(t,N).normalize();pt=t;if(i)len+=pts[i].distanceTo(pts[i-1]);const r=typeof rr==='number'?rr:rr[i],p=pts[i];
    for(let j=0;j<=seg;j++){const a=j/seg*6.28318,c=Math.cos(a),s=Math.sin(a),nx=N.x*c+B.x*s,ny=N.y*c+B.y*s,nz=N.z*c+B.z*s;pos.push(p.x+nx*r,p.y+ny*r,p.z+nz*r);nor.push(nx,ny,nz);uv.push(j/seg*2,len*vs)}}
  for(let i=0;i<n-1;i++)for(let j=0;j<seg;j++){const a=i*(seg+1)+j,b=a+seg+1;idx.push(a,b,a+1,b,b+1,a+1)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);return g}
function std(o){return new THREE.MeshStandardMaterial(o)}
function rep(t,x,y){const c=t.clone();c.repeat.set(x,y);c.needsUpdate=true;return c}

/* ---------- Gelände ---------- */
const terrainMat=std({vertexColors:true,map:rep(tGrit,1,1),bumpMap:tGrit,bumpScale:1.6,roughness:.95});
{const n=LOW?90:170,pos=[],col=[],nor=[],uv=[],c=new THREE.Color(),cs=[];for(let i=0;i<6;i++){const a=Math.PI/6+i*Math.PI/3;cs.push([Math.cos(a)*R,Math.sin(a)*R])}
  const P=(x,z)=>{const y=height(x,z),nn=normalAt(x,z),s=z-zc(x),d=Math.abs(s),w=rw(x),k=fbm(x*.9+2,z*.9,3),k2=fbm(x*4,z*4+1,2);
    if(y<WL+.04)c.setRGB(.30,.27,.2).lerp(new THREE.Color(.1,.2,.2),sstep(WL,-.9,y));
    else if(d<w+.75)c.setRGB(.5,.44,.36).multiplyScalar(.75+.4*k2);
    else if(s<0)c.setRGB(.2,.3,.12).lerp(new THREE.Color(.36,.3,.2),k*.7).lerp(new THREE.Color(.85,.6,.66),.25*k2);
    else c.setRGB(.27,.4,.14).lerp(new THREE.Color(.42,.42,.18),k*.6);
    if(s>0&&pathD(x,z)<.5+.2*k2)c.lerp(new THREE.Color(.56,.46,.34),.85);
    if(nn.y<.8)c.lerp(new THREE.Color(.38,.33,.28),sstep(.8,.6,nn.y));
    pos.push(x,y,z);nor.push(nn.x,nn.y,nn.z);col.push(c.r,c.g,c.b);uv.push(x*.5,z*.5)};
  for(let s=0;s<6;s++){const[bx,bz]=cs[s],[cx,cz]=cs[(s+1)%6],seen=new Map(),/* jeder Gitterpunkt gehört zu bis zu 6 Dreiecken: nur einmal rechnen, danach kopieren */pt=(i,j)=>{const q=i*(n+2)+j,k=seen.get(q);if(k===undefined||OLD){seen.set(q,pos.length/3);P(bx*i/n+cx*j/n,bz*i/n+cz*j/n)}else{pos.push(pos[k*3],pos[k*3+1],pos[k*3+2]);nor.push(nor[k*3],nor[k*3+1],nor[k*3+2]);col.push(col[k*3],col[k*3+1],col[k*3+2]);uv.push(uv[k*2],uv[k*2+1])}};
    for(let i=0;i<n;i++)for(let j=0;j<n-i;j++){pt(i,j);pt(i,j+1);pt(i+1,j);if(j<n-i-1){pt(i+1,j);pt(i,j+1);pt(i+1,j+1)}}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  const m=new THREE.Mesh(g,terrainMat);m.receiveShadow=true;m.castShadow=true;scene.add(m);
  /* Rand und schwebender Fels darunter */
  const E=LOW?60:120,ring=[];for(let s=0;s<6;s++){const[bx,bz]=cs[s],[cx,cz]=cs[(s+1)%6];for(let i=0;i<E;i++)ring.push([mix(bx,cx,i/E),mix(bz,cz,i/E)])}
  const RN=ring.length,K=LOW?26:44,p2=[],c2=[],u2=[],i2=[];
  for(let k=0;k<=K+1;k++)for(let i=0;i<=RN;i++){const[x,z]=ring[i%RN],a=Math.atan2(z,x);let px=x,pz=z,py,cr;
    if(k===0){py=Math.max(height(x,z),WL-.02);cr=[.24,.36,.13]}
    else{const t=(k-1)/K,y0=Math.min(height(x,z)-.12,-.05),nz=fbm(Math.cos(a)*3+t*5+20,Math.sin(a)*3+t*5,4),n3=fbm(Math.cos(a)*9+t*14,Math.sin(a)*9+t*9+5,3);
      const sc=1-Math.pow(t,1.45)*.93+(nz-.5)*.34*sstep(.03,.3,t)+(n3-.5)*.1*sstep(.02,.2,t);py=mix(y0,-1.1,sstep(0,.08,t))-t*12.5-(nz-.5)*1.6*sstep(.05,.4,t);px=x*sc;pz=z*sc;
      const st=.5+.5*Math.sin(py*5+nz*6);const n4=fbm(Math.cos(a)*14+t*40,Math.sin(a)*14+t*31,3);cr=t<.035?[.3+.1*st,.2+.07*st,.13+.04*st]:[.36+.2*n4+.04*st,.33+.18*n4,.36+.17*n4];if(t>.02&&t<.3&&n4>.56+t)cr=[.24,.33,.15]}
    p2.push(px,py,pz);c2.push(cr[0],cr[1],cr[2]);u2.push(i/RN*14,py*.3)}
  for(let k=0;k<=K;k++)for(let i=0;i<RN;i++){const a=k*(RN+1)+i,b=a+RN+1;i2.push(a,a+1,b,b,a+1,b+1)}
  const g2=new THREE.BufferGeometry();g2.setAttribute('position',new THREE.Float32BufferAttribute(p2,3));g2.setAttribute('color',new THREE.Float32BufferAttribute(c2,3));g2.setAttribute('uv',new THREE.Float32BufferAttribute(u2,2));g2.setIndex(i2);g2.computeVertexNormals();
  const m2=new THREE.Mesh(g2,std({vertexColors:true,map:tNoise,bumpMap:tNoise,bumpScale:5,roughness:.92}));m2.castShadow=m2.receiveShadow=true;scene.add(m2)}

/* ---------- Wasser ---------- */
let water;{const sh=new THREE.Shape(),L=[],Rr=[],n=80;for(let i=0;i<=n;i++){const x=mix(-A,A,i/n),w=rw(x)+1.5;L.push([x,zc(x)-w]);Rr.push([x,zc(x)+w])}
  sh.moveTo(L[0][0],-L[0][1]);for(const p of L)sh.lineTo(p[0],-p[1]);for(const p of Rr.reverse())sh.lineTo(p[0],-p[1]);
  water=new Water(new THREE.ShapeGeometry(sh),{textureWidth:LOW?512:1024,textureHeight:LOW?512:1024,waterNormals:tWaterN,sunDirection:SUN.clone(),sunColor:0xffe2c0,waterColor:0x1f5a5c,distortionScale:.9,fog:true,alpha:.9});
  water.material.transparent=true;water.material.uniforms.size.value=14;water.rotation.x=-Math.PI/2;water.position.y=WL;scene.add(water);{const ob=water.onBeforeRender;water.onBeforeRender=function(...x){if(this.userData.skip)return;ob.apply(this,x)}}// Spiegelung nur jedes zweite Bild
  /* Wasserfälle an beiden Flussenden */
  const fm=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:{t:uTime,map:{value:tStreak}},
    vertexShader:`varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 vU;uniform float t;uniform sampler2D map;void main(){float a=texture2D(map,vec2(vU.x*1.5,vU.y*.55+t*.42)).a*.75+texture2D(map,vec2(vU.x*2.7+.3,vU.y*.9+t*.63)).a*.6;
      float e=smoothstep(0.,.14,vU.x)*smoothstep(1.,.86,vU.x);float br=smoothstep(.05,.9,vU.y);a=smoothstep(br*.45,br*.45+.55,a)*(1.-br*.35);e*=smoothstep(0.,.3*vU.y+.01,vU.x)*smoothstep(1.,1.-.3*vU.y-.01,vU.x);a=(a+.5*smoothstep(.1,0.,vU.y))*e*smoothstep(1.,.3,vU.y);gl_FragColor=vec4(vec3(1.15,1.22,1.34)*(.75+a*.5),clamp(a,0.,1.));}`});
  for(const sg of[-1,1]){const w=rw(sg*A)+.25,g=new THREE.PlaneGeometry(1,1,10,40),p=g.attributes.position;for(let i=0;i<p.count;i++){const u=p.getX(i)+.5,v=.5-p.getY(i);
      p.setXYZ(i,sg*(A+.02+.9*Math.pow(v,.55)+.25*v),WL+.01-13*Math.pow(v,1.7),zc(sg*A)+(u-.5)*2*w*(1+.12*v))}
    const m=new THREE.Mesh(g,fm);m.renderOrder=3;scene.add(m)}}

/* ---------- Materialien für Bauten ---------- */
const MAT={
  wood:std({color:0x6a4a35,map:rep(tWood,1,1),bumpMap:tWood,bumpScale:1.2,roughness:.82}),
  woodL:std({color:0x9a7450,map:rep(tWood,1,1),bumpMap:tWood,bumpScale:1,roughness:.8}),
  woodD:std({color:0x3e2b21,map:rep(tWood,1,1),bumpMap:tWood,bumpScale:1.2,roughness:.75}),
  plaster:std({color:0xf1e7d6,map:tNoise,bumpMap:tGrit,bumpScale:.5,roughness:.96}),
  stone:std({color:0x8f8b86,map:tGrit,bumpMap:tGrit,bumpScale:3,roughness:.9}),
  tile:std({color:0x3c4658,map:rep(tTile,1,1),bumpMap:tTile,bumpScale:1.5,roughness:.42,metalness:.15}),
  thatch:std({color:0x8c7a58,map:rep(tThatch,1,1),bumpMap:tThatch,bumpScale:4,roughness:1}),
  paper:std({color:0xfff2dc,emissive:0xffb45e,emissiveIntensity:.85,roughness:.9}),
  paperD:std({color:0xefe4d0,emissive:0xffc98a,emissiveIntensity:.25,roughness:.9}),
  lamp:std({color:0xffd9a0,emissive:0xff9440,emissiveIntensity:1.8,roughness:.6}),
  red:std({color:0xb5382c,roughness:.6}),
  cloth:std({color:0x2c3f72,roughness:.95,side:THREE.DoubleSide}),
  rope:std({color:0xc9b48a,roughness:1}),
  moss:std({color:0x55702c,map:tGrit,bumpMap:tGrit,bumpScale:3,roughness:1}),
};
MAT.tile.side=MAT.thatch.side=THREE.DoubleSide;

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
function lantern(x,y,z,s=1){cyl('woodD',.008,.008,.25*s,x,y+.24*s,z,5);sph('lamp',.13*s,x,y,z,1,1.25,1);cyl('woodD',.07*s,.07*s,.035*s,x,y+.16*s,z,10);cyl('woodD',.06*s,.06*s,.035*s,x,y-.16*s,z,10);
  for(let i=0;i<8;i++){const a=i*.785;box('woodD',.008,.3*s,.008,x+Math.cos(a)*.125*s,y,z+Math.sin(a)*.125*s)}}
function house(o){const{w,d,h,x,z,ry=0,kind='tile'}=o,y=height(x,z)-.05;MX=new THREE.Matrix4().makeRotationY(ry).setPosition(x,y,z);const r=rng(o.seed||1);
  const f=.34,top=f+h;
  /* Sockel aus Bruchstein */
  box('stone',w+.5,.3,d+.5,0,.1,0);for(let i=0;i<46;i++){const a=r()*6.28,sx=(w/2+.27)*(r()<.5?-1:1),sz=(d/2+.27)*(r()<.5?-1:1),onx=r()<.5;sph('stone',.1+.07*r(),onx?mix(-w/2,w/2,r()):sx,.06+.16*r(),onx?sz:mix(-d/2,d/2,r()),1.2,.8,1.1)}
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
  MX=new THREE.Matrix4()}
house({w:4.4,d:3,h:2.05,x:-2.3,z:4.9,ry:.5,kind:'thatch',engawa:true,front:['W','d','d','W'],side:'wpW',seed:3,rh:2.1});
house({w:3.5,d:2.7,h:2.0,x:3.7,z:3.7,ry:.95,kind:'tile',front:['W','d','w'],side:'Wpw',noren:-.02,seed:5,chim:.9});
house({w:2.3,d:2,h:1.75,x:1,z:7.4,ry:.7,kind:'tile',front:['d','W'],side:'pWp',seed:8,rh:1,lx:.15});

/* Steinlaterne, Steg, Boot, Zaun, Trittsteine, Brennholz */
function toro(x,z,s=1){const y=height(x,z)-.03;MX=new THREE.Matrix4().makeScale(s,s,s).setPosition(x,y,z);cyl('stone',.2,.24,.1,0,.05,0,6);cyl('stone',.07,.09,.55,0,.37,0,8);cyl('stone',.2,.1,.08,0,.68,0,6);box('stone',.24,.22,.24,0,.83,0);box('lamp',.25,.12,.12,0,.83,0);box('lamp',.12,.12,.25,0,.83,0);
  cyl('stone',.04,.36,.16,0,1.02,0,6);sph('stone',.06,0,1.13,0);MX=new THREE.Matrix4()}
toro(4.55,1.5);toro(2.15,5.9,.9);toro(-5.2,2.9,.85);
{/* Bootssteg */const jx=5.4,z0=1.05,z1=-.85,jy=WL+.34;for(let z=z0;z>=z1;z-=.17)box('woodL',.95+.04*Math.sin(z*40),.045,.15,jx,jy+.01*Math.sin(z*90),z,.02*Math.sin(z*70));
  for(const sx of[-.42,.42])for(const z of[.85,0,-.8]){cyl('wood',.055,.06,1.5,jx+sx,jy-.45,z,8);cyl('rope',.062,.062,.06,jx+sx,jy+.2,z,8)}box('wood',.07,.07,1.9,jx-.42,jy-.06,.1);box('wood',.07,.07,1.9,jx+.42,jy-.06,.1);
  /* Boot */MX=new THREE.Matrix4().makeRotationY(1.35).setPosition(jx+1.05,WL+.17,-.75);const hull=new THREE.SphereGeometry(1,24,14,0,6.2832,Math.PI/2,Math.PI/2);hull.scale(1.25,.3,.36);add('wood',hull);
  const inn=new THREE.SphereGeometry(1,24,14,0,6.2832,Math.PI/2,Math.PI/2);inn.scale(1.17,.24,.3);inn.scale(1,-1,1);inn.translate(0,-.005,0);inn.scale(1,-1,1);add('woodLDS',inn);
  {/* Bootsboden über der Wasserlinie: verdeckt das Wasser im Rumpf */const d=new THREE.CircleGeometry(1,24);d.rotateX(-Math.PI/2);d.scale(1.25*.95,1,.36*.95);d.translate(0,-.085,0);add('woodL',d);for(let k=-3;k<=3;k++)box('wood',.012,.004,.66*Math.sqrt(1-(k*.3/1.19)**2),k*.3,-.083,0)}
  const rim=new THREE.TorusGeometry(1,.03,6,40);rim.rotateX(Math.PI/2);rim.scale(1.25,1,.36);add('woodD',rim);box('woodL',.1,.03,.6,.3,-.06,0);box('woodL',.1,.03,.5,-.5,-.06,0);cyl('woodL',.018,.018,1.6,.1,.03,.2,6,0,1.45);MX=new THREE.Matrix4()}
function fence(pts){for(let i=0;i<pts.length-1;i++){const[ax,az]=pts[i],[bx,bz]=pts[i+1],len=Math.hypot(bx-ax,bz-az),n=Math.round(len/.5),ry=-Math.atan2(bz-az,bx-ax);
    for(let k=0;k<=n;k++){const x=mix(ax,bx,k/n),z=mix(az,bz,k/n);cyl('wood',.035,.04,.62,x,height(x,z)+.27,z,6)}
    for(let k=0;k<n;k++){const x0=mix(ax,bx,k/n),z0=mix(az,bz,k/n),x1=mix(ax,bx,(k+1)/n),z1=mix(az,bz,(k+1)/n),y0=height(x0,z0),y1=height(x1,z1);for(const hh of[.25,.48])box('woodL',len/n+.04,.035,.025,(x0+x1)/2,(y0+y1)/2+hh,(z0+z1)/2,ry,0,Math.atan2(y1-y0,len/n)*0)}}}
fence([[-6.6,3.4],[-5.6,5.2],[-4.4,7]]);
{const r=rng(21);for(let i=0;i<PATH.length-1;i++){const[ax,az]=PATH[i],[bx,bz]=PATH[i+1],n=Math.round(Math.hypot(bx-ax,bz-az)/.42);for(let k=0;k<n;k++){const x=mix(ax,bx,k/n)+(r()-.5)*.16,z=mix(az,bz,k/n)+(r()-.5)*.1;sph('stone',.17+.05*r(),x,height(x,z)-.02,z,1.1,.28,.9+.3*r())}}
  /* Brennholz an der Hauswand */MX=new THREE.Matrix4().makeRotationY(.95).setPosition(1.75,height(1.75,2.7),2.7);for(let j=0;j<4;j++)for(let i=0;i<7-j%2;i++)cyl(j%2?'woodL':'wood',.07,.07,.5,-.5+i*.15+(j%2)*.07,.08+j*.13,0,7,Math.PI/2);MX=new THREE.Matrix4();
  /* Fass und Eimer */cyl('woodL',.2,.17,.42,-4.55,height(-4.5,3.6)+.2,3.6,14);cyl('woodD',.205,.205,.03,-4.55,height(-4.5,3.6)+.3,3.6,14);cyl('woodD',.19,.19,.03,-4.55,height(-4.5,3.6)+.1,3.6,14)}

/* Gestalt mit Schirm am Steg */
{const x=5.38,z=-.5,y=WL+.37;MX=new THREE.Matrix4().makeRotationY(2.9).setPosition(x,y,z);
  const pr=[[.0,0],[.17,0],[.16,.1],[.12,.45],[.1,.62],[.13,.78],[.11,.92],[.05,.98],[0,.98]].map(p=>new THREE.Vector2(p[0],p[1]));add('kimono',new THREE.LatheGeometry(pr,20));
  box('obi',.25,.1,.2,0,.6,0);sph('skin',.075,0,1.06,0);sph('hair',.082,0,1.085,-.012,1,.95,1);sph('hair',.04,0,1.16,-.03);
  for(const sx of[-1,1]){const g=tube([new V3(sx*.12,.86,0),new V3(sx*.17,.7,.05),new V3(sx*.1,.62,.14)],[.05,.055,.06],8);add('kimono',g)}
  cyl('woodD',.008,.008,.85,.1,1.05,.14,6,.18,0);const pc=new THREE.ConeGeometry(.52,.16,28,1,true);pc.translate(.1,1.47,.2);pc.rotateX(.0);add('parasol',pc);sph('woodD',.02,.1,1.56,.2);
  for(let i=0;i<14;i++){const a=i/14*6.283;add('woodD',tube([new V3(.1,1.545,.2),new V3(.1+Math.cos(a)*.52,1.392,.2+Math.sin(a)*.52)],.004,4))}
  MX=new THREE.Matrix4()}
/* Felsen */
{const r=rng(5),mk=(x,z,s,sy=.7)=>{const g=new THREE.IcosahedronGeometry(1,4),p=g.attributes.position,o=r()*50;for(let i=0;i<p.count;i++){const vx=p.getX(i),vy=p.getY(i),vz=p.getZ(i),k=.72+.5*fbm(vx*1.3+o,vy*1.3+vz*1.3,3)+.12*fbm(vx*5+o,vz*5+vy*3,2);p.setXYZ(i,vx*k,vy*k*sy,vz*k)}
    g.computeVertexNormals();g.scale(s,s,s);g.rotateY(r()*6);g.translate(x,height(x,z)-.05*s,z);add('rock',g)};
  for(let i=0;i<70;i++){const x=mix(-A+.4,A-.4,r()),sd=r()<.5?-1:1,z=zc(x)+sd*(rw(x)+(r()-.35)*.9);if(hexD(x,z)<.35||Math.hypot(x-5.6,z+.2)<1.7)continue;mk(x,z,.14+.3*r()*r())}
  for(let i=0;i<9;i++){const x=mix(-A+1,A-1,r());if(Math.abs(x-5.8)<1.8)continue;mk(x,zc(x)+(r()-.5)*1.2,.2+.22*r(),.9)}
  for(let i=0;i<26;i++){const x=mix(-A,A,r()),z=-mix(2.5,9.5,r());if(hexD(x,z)<.5||z>zc(x)-2)continue;mk(x,z,.2+.5*r()*r())}
  mk(-7.4,-2.2,.9);mk(6.9,-3.4,.75);mk(-A+.5,zc(-A)+1.7,.5);mk(A-.5,zc(A)-1.6,.55);mk(A-.45,zc(A)+1.75,.45)}

/* ---------- Sakura-Bäume ---------- */
const blossoms=[],barkG=[];
function sakura(x,z,H,seed,lean){const r=rng(seed),base=new V3(x,height(x,z)-.1,z),anc=[],MAXD=LOW?4:5;
  function grow(p,dir,len,rad,dp){const n=dp===0?7:5,pts=[p.clone()],rr=[rad*(dp===0?1.35:1)];let d=dir.clone(),q=p.clone();
    for(let i=1;i<=n;i++){d.x+=(r()-.5)*.34;d.z+=(r()-.5)*.34;d.y+=(r()-.5)*.22+(dp===0?.04:dp>=3?-.07:.01);d.normalize();q=q.clone().addScaledVector(d,len/n);pts.push(q);rr.push(rad*(1-.4*i/n));
      if(dp>=3)anc.push({p:q.clone(),dp})}
    barkG.push(tube(pts,rr,dp<2?9:dp<4?6:4,.6));
    if(dp<MAXD){const k=dp===0?3:(r()<.45?3:2),a0=r()*6.28,u=new V3(1,0,0);if(Math.abs(d.x)>.8)u.set(0,0,1);u.cross(d).normalize();const v=new V3().crossVectors(d,u);
      for(let c=0;c<k;c++){const a=a0+c*6.28/k+(r()-.5)*.8,sp=dp===0?.7+.3*r():.42+.5*r(),nd=d.clone().multiplyScalar(Math.cos(sp)).addScaledVector(u,Math.cos(a)*Math.sin(sp)).addScaledVector(v,Math.sin(a)*Math.sin(sp));
        nd.y=nd.y*.75+(dp<2?.22:.06);nd.normalize();grow(q,nd,len*(.7+.14*r()),rad*.6*.82,dp+1)}}
    else for(let i=0;i<3;i++)anc.push({p:q.clone().add(new V3((r()-.5)*.3,(r()-.5)*.2,(r()-.5)*.3)),dp:6})}
  grow(base,new V3(lean?lean[0]:(r()-.5)*.3,1,lean?lean[1]:(r()-.5)*.3).normalize(),H*.3,.2*H/4.5,0);
  /* Wurzelansatz */for(let i=0;i<5;i++){const a=i*1.256+r(),l=.5*H/4.5;barkG.push(tube([base.clone().add(new V3(0,.35,0)),base.clone().add(new V3(Math.cos(a)*l*.5,.1,Math.sin(a)*l*.5)),base.clone().add(new V3(Math.cos(a)*l,-.12,Math.sin(a)*l))],[.13*H/4.5,.1*H/4.5,.03],6,.6))}
  const c=new V3();for(const a of anc)c.add(a.p);c.multiplyScalar(1/anc.length);let cr=0;for(const a of anc)cr=Math.max(cr,a.p.distanceTo(c));
  const per=LOW?6:13,tone=r();for(const a of anc)for(let i=0;i<per;i++){const o=new V3((r()-.5),(r()-.5)*.8,(r()-.5)).multiplyScalar((a.dp>=5?.42:.24)*H/4.5),p=a.p.clone().add(o);blossoms.push({p,c,cr,o:o.normalize(),s:(.13+.17*r())*(H/4.5+1)/2,t:r()*.6+tone*.4,u:r()*.5+tone*.5})}}
{const r=rng(77),pl=[];let tries=0;while(pl.length<(LOW?12:17)&&tries++<4000){const x=mix(-A,A,r()),z=mix(-R,1,r());if(hexD(x,z)<1.1||z>zc(x)-rw(x)-1.1)continue;if(pl.some(p=>Math.hypot(p[0]-x,p[1]-z)<2.5))continue;pl.push([x,z,3.8+2.4*r()])}
  pl.forEach((p,i)=>sakura(p[0],p[1],p[2],100+i));
  sakura(-6.3,3.3,3.9,302,[.1,-.2]);sakura(-1.2,-1.0,4.9,303,[.15,.45])}
{const g=mergeGeometries(barkG.map(g=>g.toNonIndexed())),m=new THREE.Mesh(g,std({color:0x3b2a25,map:tGrit,bumpMap:tThatch,bumpScale:5,roughness:.95}));m.castShadow=m.receiveShadow=true;scene.add(m)}
function patchLeaf(mat,{sway=0,back=1.2,glow=0}){mat.onBeforeCompile=sh=>{sh.uniforms.uTime=uTime;sh.uniforms.uSunW=uSun;
    sh.vertexShader='attribute vec3 aN;uniform float uTime;\n'+sh.vertexShader.replace('#include <defaultnormal_vertex>','#include <defaultnormal_vertex>\ntransformedNormal=normalize(normalMatrix*aN);')
      .replace('#include <begin_vertex>',`#include <begin_vertex>\n#ifdef USE_INSTANCING\nvec3 ip=instanceMatrix[3].xyz;transformed+=vec3(sin(uTime*1.1+ip.x*.7+ip.z*.5),sin(uTime*1.7+ip.x*1.3)*.5,cos(uTime*.9+ip.z*.8))*${sway.toFixed(3)};\n#endif`);
    sh.fragmentShader='uniform vec3 uSunW;\n'+sh.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(vNormal);')
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>\nvec3 sv=normalize((viewMatrix*vec4(uSunW,0.)).xyz);float bl=pow(max(dot(-normalize(vViewPosition),sv),0.),2.5);totalEmissiveRadiance+=diffuseColor.rgb*(bl*${back.toFixed(2)}+${glow.toFixed(2)});`)}}
{const n=blossoms.length,g=new THREE.PlaneGeometry(1,1),aN=new Float32Array(n*3),mat=std({map:tBlossom,alphaTest:.42,side:THREE.DoubleSide,roughness:.85,color:0xffffff,envMapIntensity:.6});patchLeaf(mat,{sway:.012,back:.6,glow:.1});
  g.setAttribute('aN',new THREE.InstancedBufferAttribute(aN,3));const im=new THREE.InstancedMesh(g,mat,n),M=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),sc=new V3(),col=new THREE.Color(),r=rng(9);
  const c0=new THREE.Color(0xffffff),c1=new THREE.Color(0xffe4ec),c2=new THREE.Color(0xffc0d3);
  blossoms.forEach((b,i)=>{const nn=b.p.clone().sub(b.c);const dist=nn.length()/b.cr;nn.normalize().multiplyScalar(.6).addScaledVector(b.o,.55);nn.y+=.3;nn.normalize();aN.set([nn.x,nn.y,nn.z],i*3);
    e.set(r()*6.28,r()*6.28,r()*6.28);q.setFromEuler(e);sc.setScalar(b.s);M.compose(b.p,q,sc);im.setMatrixAt(i,M);
    col.copy(c0).lerp(c1,b.t).lerp(c2,b.u*b.u*.55).multiplyScalar(mix(.6,1.05,sstep(.25,1.,dist+(.5+.5*nn.y)*.3)));im.setColorAt(i,col)});
  im.castShadow=true;im.receiveShadow=false;im.frustumCulled=false;scene.add(im)}

/* ---------- Gras, Blumen, Blütenteppich ---------- */
{const N=LOW?60000:260000,g=new THREE.PlaneGeometry(.055,1,1,OLD?3:2);g.translate(0,.5,0);const p=g.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i);p.setX(i,p.getX(i)*(1-y*.92));p.setZ(i,y*y*.28)}
  const aN=new Float32Array(N*3),mat=std({side:THREE.DoubleSide,roughness:.8,color:0xffffff});
  mat.onBeforeCompile=sh=>{sh.uniforms.uTime=uTime;sh.vertexShader='attribute vec3 aN;uniform float uTime;varying float vH;\n'+sh.vertexShader.replace('#include <defaultnormal_vertex>','#include <defaultnormal_vertex>\ntransformedNormal=normalize(normalMatrix*aN);')
      .replace('#include <begin_vertex>',`#include <begin_vertex>\nvH=position.y;vec3 ip=instanceMatrix[3].xyz;float wv=sin(uTime*1.3+ip.x*.55+ip.z*.4)+.5*sin(uTime*2.9+ip.x*1.7-ip.z*1.1);transformed.z+=wv*.16*vH*vH;transformed.x+=wv*.05*vH*vH;`);
    sh.fragmentShader='varying float vH;\n'+sh.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(vNormal);').replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=mix(.38,1.25,vH);')};
  g.setAttribute('aN',new THREE.InstancedBufferAttribute(aN,3));const im=new THREE.InstancedMesh(g,mat,N),M=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),sc=new V3(),pos=new V3(),col=new THREE.Color(),r=rng(31);
  const fl=[];let i=0,guard=0;while(i<N&&guard++<N*6){const x=mix(-A,A,r()),z=mix(-R,R,r());if(hexD(x,z)<.06)continue;const s=z-zc(x),d=Math.abs(s),w=rw(x);if(d<w+.42)continue;
    if(s>0){if(pathD(x,z)<.42)continue;let inH=false;for(const h of[[-2.3,4.9,2.55,2.15],[3.7,3.7,2.15,1.95],[1,7.4,1.45,1.3]])if(Math.abs(x-h[0])<h[2]&&Math.abs(z-h[1])<h[3]&&Math.hypot(x-h[0],z-h[1])<h[2]*1.05)inH=true;if(inH)continue}
    else if(r()<.25)continue;const y=height(x,z);if(y<WL+.1)continue;const nn=normalAt(x,z,.1),k=fbm(x*.8+4,z*.8,3),near=sstep(w+1.6,w+.45,d);
    const hgt=(s<0?.2+.22*r():.24+.3*r())*(.7+.7*k)+near*.35*r();e.set((r()-.5)*.5,r()*6.28,(r()-.5)*.5);q.setFromEuler(e);sc.set(1+r(),hgt,1);pos.set(x,y-.02,z);M.compose(pos,q,sc);im.setMatrixAt(i,M);aN.set([nn.x,nn.y,nn.z],i*3);
    if(s<0)col.setRGB(.26,.42,.13).lerp(new THREE.Color(.5,.52,.2),k*.6+r()*.2);else col.setRGB(.27,.46,.15).lerp(new THREE.Color(.5,.54,.22),k*.55+r()*.25);col.multiplyScalar(.8+.3*r());im.setColorAt(i,col);
    if(r()<.012)fl.push([x,y+hgt*.9,z,r()]);i++}
  im.count=i;im.receiveShadow=true;im.frustumCulled=false;scene.add(im);
  /* Wiesenblumen */const fg=new THREE.SphereGeometry(.035,6,4),fm=new THREE.InstancedMesh(fg,std({roughness:.6}),fl.length);fl.forEach((f,k)=>{M.makeTranslation(f[0],f[1],f[2]);fm.setMatrixAt(k,M);col.set(f[3]<.45?0xfffbe8:f[3]<.75?0xffe36b:0xd9a7ff);fm.setColorAt(k,col)});scene.add(fm);
  /* liegende und treibende Blütenblätter */
  const PN=LOW?12000:46000,pg=new THREE.PlaneGeometry(.085,.085);pg.rotateX(-Math.PI/2);const pa=new Float32Array(PN*3),pmat=std({map:tPetal,alphaTest:.5,side:THREE.DoubleSide,roughness:.7});patchLeaf(pmat,{sway:0,back:.3});pg.setAttribute('aN',new THREE.InstancedBufferAttribute(pa,3));
  const pm=new THREE.InstancedMesh(pg,pmat,PN);let j=0;guard=0;while(j<PN&&guard++<PN*8){const x=mix(-A,A,r()),z=mix(-R,R,r());if(hexD(x,z)<.08)continue;const s=z-zc(x),d=Math.abs(s),inW=d<rw(x)-.1;
    if(!inW&&s>0&&r()<.72&&Math.hypot(x+6.3,z-3.3)>2.2)continue;if(inW&&r()<.9)continue;let y=inW?WL+.012:height(x,z)+.03+(d>rw(x)+.5?.12*r():0);if(!inW&&y<WL)continue;
    e.set((r()-.5)*(inW?.05:.9),r()*6.28,(r()-.5)*(inW?.05:.9));q.setFromEuler(e);sc.setScalar(.7+.9*r());pos.set(x,y,z);M.compose(pos,q,sc);pm.setMatrixAt(j,M);pa.set([0,1,0],j*3);col.set(0xffe3ec).lerp(new THREE.Color(0xf7a3bf),r()*.7);pm.setColorAt(j,col);j++}
  pm.count=j;pm.receiveShadow=true;pm.frustumCulled=false;scene.add(pm)}

/* ---------- Bauten zusammenfügen ---------- */
MAT.plasterDS=MAT.plaster.clone();MAT.plasterDS.side=THREE.DoubleSide;MAT.woodLDS=MAT.woodL.clone();MAT.woodLDS.side=THREE.DoubleSide;MAT.tileEnd=std({color:0x566176,roughness:.4,metalness:.2});MAT.kimono=std({color:0xf4efe6,roughness:.8});MAT.obi=std({color:0x9c2f3a,roughness:.7});MAT.skin=std({color:0xf2cdb4,roughness:.7});MAT.hair=std({color:0x1c1414,roughness:.5});MAT.parasol=std({color:0xc8322c,roughness:.6,side:THREE.DoubleSide,emissive:0x5a0f0c,emissiveIntensity:.5});
MAT.rock=std({color:0x8b8780,map:tNoise,bumpMap:tNoise,bumpScale:6,roughness:.93});
MAT.rock.onBeforeCompile=sh=>{sh.vertexShader='varying vec3 vWN;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvWN=normalize(mat3(modelMatrix)*normal);');
  sh.fragmentShader='varying vec3 vWN;\n'+sh.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.2,.3,.1)*(.6+diffuseColor.g),smoothstep(.45,.85,vWN.y)*.8);')};
for(const k in BK){const m=new THREE.Mesh(mergeGeometries(BK[k]),MAT[k]);m.castShadow=k!=='paper'&&k!=='lamp';m.receiveShadow=true;scene.add(m)}
for(const p of[[-2.2,1.9,7.1,7],[3.3,1.75,5.3,6],[1.2,1.55,8.7,4],[-.35,1.1,2.55,2.5],[5.4,.6,.2,2]]){const l=new THREE.PointLight(0xffa860,p[3]*.45,7,2);l.position.set(p[0],p[1],p[2]);scene.add(l)}

/* ---------- Ferne: Wolkenmeer, Berg, fallende Blüten, Rauch, Glühwürmchen ---------- */
{const r=rng(4),mk=(x,y,z,s,o,c)=>{const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tPuff,color:c,opacity:o,depthWrite:false,fog:false,rotation:r()*.6-.3}));sp.position.set(x,y,z);sp.scale.set(s*(1.3+.6*r()),s*.62,1);sp.renderOrder=-1;scene.add(sp)};
  for(let i=0;i<(Q.has('noclouds')?0:170);i++){const a=r()*6.28,d=10+Math.pow(r(),.8)*260,cl=fbm(Math.cos(a)*d*.02+3,Math.sin(a)*d*.02,3);if(cl<.45)continue;mk(Math.cos(a)*d,-34-r()*10-d*.04,Math.sin(a)*d,16+r()*20+d*.08,.35+.45*r(),new THREE.Color().setHSL(.96+.06*r(),.75,.86+.1*r()))}
  for(let i=0;i<10;i++){const a=r()*6.28,d=5+r()*8;mk(Math.cos(a)*d,-13.5-r()*3.5,Math.sin(a)*d,6+r()*6,.4,new THREE.Color(1,.93,.94))}
  for(const sg of[-1,1])for(let i=0;i<7;i++)mk(sg*(A+1.3+r()*.8),WL-11-r()*3,zc(sg*A)+(r()-.5)*3,2.5+r()*2.5,.22,new THREE.Color(1,.97,.98));
  for(let k=0;k<7;k++){const a=2.2+k*.62+r()*.3,d=120+r()*60,bx=Math.cos(a)*d,bz=Math.sin(a)*d;for(let i=0;i<9;i++)mk(bx+(r()-.5)*46,4+r()*20-Math.abs(i-4)*1.5,bz+(r()-.5)*46,26+r()*26,.75,new THREE.Color().setHSL(.03+.05*r(),.8,.88))}
  for(let k=0;k<16;k++){const a=3.0+(r()-.5)*2.2,d=150+r()*130,bx=31+Math.cos(a)*d,bz=15+Math.sin(a)*d,by=-12+r()*30;for(let i=0;i<7;i++)mk(bx+(r()-.5)*50,by+r()*9-Math.abs(i-3)*1.2,bz+(r()-.5)*50,22+r()*22,.85,new THREE.Color(1,.96,.95))}
  /* ferner Berg */const mg=new THREE.ConeGeometry(78,62,64,24,true),mp=mg.attributes.position,mc=[];for(let i=0;i<mp.count;i++){const y=mp.getY(i),t=(y+31)/62,a=Math.atan2(mp.getZ(i),mp.getX(i)),k=1+.35*Math.pow(1-t,2.2)+(fbm(Math.cos(a)*4+t*3,Math.sin(a)*4,3)-.5)*.16*(1-t);mp.setX(i,mp.getX(i)*k);mp.setZ(i,mp.getZ(i)*k);
    const sn=sstep(.6,.72,t+(fbm(a*6,t*4,3)-.5)*.2);mc.push(mix(.55,1.05,sn),mix(.56,.98,sn),mix(.8,1.02,sn))}mg.setAttribute('color',new THREE.Float32BufferAttribute(mc,3));
  const mm=new THREE.Mesh(mg,new THREE.MeshBasicMaterial({vertexColors:true,fog:false,transparent:true,opacity:.62}));mm.position.set(-250,2,-60);mm.renderOrder=-2;scene.add(mm)}
/* ferne schwebende Plättchen und Kraniche */
const birds=[];{const r=rng(61),rockM=std({color:0x8a7f86,map:tNoise,bumpMap:tNoise,bumpScale:6,roughness:.95}),grassM=std({color:0x5d8a34,roughness:1}),blM=std({color:0xffd3e0,roughness:.9,emissive:0xffb0c8,emissiveIntensity:.12}),trM=std({color:0x3b2a25,roughness:1});
  for(const[x,y,z,sc,ry]of[[-52,9,-40,.85,.4],[-34,-10,50,1,1.3],[-110,-16,36,1.3,.9],[-80,0,-100,1.4,2.2],[6,12,-92,1.1,.2]]){const g=new THREE.Group();
    const top=new THREE.Mesh(new THREE.CylinderGeometry(R,R*.96,1,6,1),grassM);top.position.y=-.5;g.add(top);
    const rg=new THREE.ConeGeometry(R*.97,11,6,8),rp=rg.attributes.position;for(let i=0;i<rp.count;i++){const yy=rp.getY(i),k=1+(fbm(rp.getX(i)*.4+x,rp.getZ(i)*.4+yy*.5,3)-.5)*.5*(yy<5?1:0);rp.setX(i,rp.getX(i)*k);rp.setZ(i,rp.getZ(i)*k)}rg.computeVertexNormals();const rk=new THREE.Mesh(rg,rockM);rk.rotation.x=Math.PI;rk.position.y=-6.5;g.add(rk);
    const nt=4+Math.floor(r()*4);for(let i=0;i<nt;i++){const a=r()*6.28,d=r()*6.5,tx=Math.cos(a)*d,tz=Math.sin(a)*d,h=3+r()*2;const t=new THREE.Mesh(new THREE.CylinderGeometry(.12,.22,h*.6,6),trM);t.position.set(tx,h*.3,tz);g.add(t);
      for(let k=0;k<7;k++){const b=new THREE.Mesh(new THREE.IcosahedronGeometry(.9+r()*.9,2),blM);b.position.set(tx+(r()-.5)*2.6,h*.62+r()*1.6,tz+(r()-.5)*2.6);b.scale.y=.75;g.add(b)}}
    if(r()<.7){const hs=new THREE.Mesh(new THREE.BoxGeometry(2.6,1.4,2),std({color:0xe9dfcf}));hs.position.set(-3,.7,2);g.add(hs);const rf=new THREE.Mesh(new THREE.ConeGeometry(2.4,1.3,4),std({color:0x3c4658}));rf.rotation.y=.785;rf.scale.z=.8;rf.position.set(-3,2.05,2);g.add(rf)}
    if(!OLD){/* je Material ein Netz statt bis zu 60 Einzelteile pro Insel */const by=new Map();for(const m of[...g.children]){m.updateMatrix();let q=m.geometry;if(q.index)q=q.toNonIndexed();q.applyMatrix4(m.matrix);if(!by.has(m.material))by.set(m.material,[]);by.get(m.material).push(q);g.remove(m)}for(const[mat,L]of by)g.add(new THREE.Mesh(mergeGeometries(L),mat))}
    g.position.set(x,y,z);g.scale.setScalar(sc);g.rotation.y=ry;g.userData={y,ph:r()*6};g.traverse(o=>{o.castShadow=false});scene.add(g);birds.push({isl:g})}
  const bg=new THREE.BufferGeometry();bg.setAttribute('position',new THREE.Float32BufferAttribute([0,0,.25, -1.1,0,0, 0,0,-.25, 0,0,.25, 0,0,-.25, 1.1,0,0, 0,-.02,.7, -.08,0,0, .08,0,0],3));bg.setAttribute('w',new THREE.Float32BufferAttribute([0,1,0,0,0,1,0,0,0],1));
  const bm=new THREE.ShaderMaterial({side:THREE.DoubleSide,fog:false,uniforms:{t:uTime},vertexShader:`attribute float w;uniform float t;varying float vW;void main(){vW=w;vec3 p=position;vec3 ip=instanceMatrix[3].xyz;p.y+=w*sin(t*5.+ip.x*.3)*.55;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);}`,
    fragmentShader:`varying float vW;void main(){gl_FragColor=vec4(mix(vec3(1.5,1.42,1.4),vec3(.12,.1,.14),smoothstep(.72,.8,vW)),1.);}`});
  const fl=new THREE.InstancedMesh(bg,bm,9),M=new THREE.Matrix4();for(let i=0;i<9;i++){const k=Math.ceil(i/2)*(i%2?1:-1);M.makeRotationY(-.75).setPosition(-30+Math.abs(k)*2.6+k*.3,10.5-Math.abs(k)*.25,14+k*2.4);fl.setMatrixAt(i,M)}fl.frustumCulled=false;scene.add(fl);birds.fl=fl}
let petals;{const n=LOW?300:700,g=new THREE.PlaneGeometry(.075,.075),a=new Float32Array(n*4),b=new Float32Array(n*3),r=rng(12);for(let i=0;i<n;i++){a.set([mix(-13,13,r()),r(),mix(-13,13,r()),r()*6.28],i*4);b.set([.5+r(),.4+r()*.8,r()],i*3)}
  g.setAttribute('a0',new THREE.InstancedBufferAttribute(a,4));g.setAttribute('a1',new THREE.InstancedBufferAttribute(b,3));
  petals=new THREE.InstancedMesh(g,new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{t:uTime,map:{value:tPetal},sun:uSun},
    vertexShader:`attribute vec4 a0;attribute vec3 a1;uniform float t;varying vec2 vU;varying float vL;
      void main(){vU=uv;float life=fract(a0.y+t*.035*a1.x);float y=mix(11.,-9.,life);float ph=a0.w+t*a1.y;vec3 c=vec3(a0.x+sin(ph*.7)*1.2+t*.25*a1.x,y,a0.z+cos(ph*.5)*1.+life*4.);c.x=mod(c.x+13.,26.)-13.;
        float r1=ph*2.3,r2=ph*1.7;vec3 p=vec3(position.xy,0.);p.yz=mat2(cos(r1),-sin(r1),sin(r1),cos(r1))*p.yz;p.xz=mat2(cos(r2),-sin(r2),sin(r2),cos(r2))*p.xz;
        vL=.75+.45*abs(sin(r1));gl_Position=projectionMatrix*viewMatrix*vec4(c+p*(.7+a1.z),1.);}`,
    fragmentShader:`uniform sampler2D map;varying vec2 vU;varying float vL;void main(){vec4 c=texture2D(map,vU);if(c.a<.5)discard;gl_FragColor=vec4(pow(c.rgb,vec3(2.2))*vL*1.5,1.);}`}),n);petals.frustumCulled=false;scene.add(petals)}
const smoke=[];{const r=rng(2);for(let i=0;i<14;i++){const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tPuff,color:0xeadfe6,opacity:.3,depthWrite:false}));sp.userData={o:i/14,x:(r()-.5)*.2};scene.add(sp);smoke.push(sp)}}
const SMK=new V3(3.7+.9*Math.cos(.95)-.2*Math.sin(.95),height(3.7,3.7)+3.7,3.7-.9*Math.sin(.95)-.2*Math.cos(.95));
let flies;{const n=90,p=new Float32Array(n*3),s=new Float32Array(n),r=rng(8);for(let i=0;i<n;i++){const x=mix(-8,8,r()),z=zc(x)+mix(-3,5.5,r());p.set([x,Math.max(height(x,z),WL)+.3+r()*1.6,z],i*3);s[i]=r()*6.28}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('ph',new THREE.BufferAttribute(s,1));
  flies=new THREE.Points(g,new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{t:uTime,px:{value:1}},
    vertexShader:`attribute float ph;uniform float t,px;varying float vA;void main(){vec3 p=position+vec3(sin(t*.5+ph)*.5,sin(t*.8+ph*2.)*.25,cos(t*.4+ph*1.3)*.5);vA=.5+.5*sin(t*1.6+ph*5.);vec4 mv=modelViewMatrix*vec4(p,1.);gl_PointSize=px*26./-mv.z;gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`varying float vA;void main(){float d=length(gl_PointCoord-.5)*2.;float a=pow(max(0.,1.-d),2.2)*vA;gl_FragColor=vec4(vec3(1.,.82,.45)*3.*a,a);}`}));scene.add(flies)}

/* ---------- Kamera ---------- */
const camera=new THREE.PerspectiveCamera(27,1,1,900);
const CAMS={1:{p:[32,11.5,12],t:[0,3.4,.3]},2:{p:[7.5,3.4,13.2],t:[.6,1.5,2.4]},3:{p:[-17,7,20],t:[0,.6,.5]},4:{p:[19,13,30],t:[0,-2.2,0]}},CAM=CAMS[Q.get('cam')||1]||CAMS[1];if(Q.get('cp'))CAM.p=Q.get('cp').split(',').map(Number);if(Q.get('ct'))CAM.t=Q.get('ct').split(',').map(Number);
const camT=new V3(...CAM.t),camP=new V3(...CAM.p);
/* Kamera frei drehen (ziehen) und zoomen (Mausrad, zwei Finger); ohne Eingabe wiegt sie sich leicht */
const orb={az:0,el:0,d:1,taz:0,tel:0,td:1,last:-1e9};{const o=camP.clone().sub(camT);orb.d=orb.td=o.length();orb.az=orb.taz=Math.atan2(o.x,o.z);orb.el=orb.tel=Math.asin(o.y/orb.d)}
{const cv=renderer.domElement,pts=new Map();let pinch=0;cv.style.touchAction='none';cv.style.cursor='grab';
  const zoom=f=>{orb.td=clamp(orb.td*f,7,75);orb.last=performance.now()};
  cv.addEventListener('pointerdown',e=>{pts.set(e.pointerId,[e.clientX,e.clientY]);try{cv.setPointerCapture(e.pointerId)}catch(_){}cv.style.cursor='grabbing';pinch=0});
  cv.addEventListener('pointermove',e=>{const p=pts.get(e.pointerId);if(!p)return;const dx=e.clientX-p[0],dy=e.clientY-p[1];p[0]=e.clientX;p[1]=e.clientY;orb.last=performance.now();
    if(pts.size===1){orb.taz-=dx*.006;orb.tel=clamp(orb.tel+dy*.004,.08,1.25)}
    else if(pts.size===2){const[a,b]=[...pts.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch)zoom(pinch/d);pinch=d}});
  const up=e=>{pts.delete(e.pointerId);pinch=0;if(!pts.size)cv.style.cursor='grab'};cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
  cv.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(e.deltaY*.0012))},{passive:false});
  addEventListener('keydown',e=>{const k=e.key;if(k==='ArrowLeft')orb.taz-=.12;else if(k==='ArrowRight')orb.taz+=.12;else if(k==='ArrowUp')orb.tel=clamp(orb.tel+.06,.08,1.25);else if(k==='ArrowDown')orb.tel=clamp(orb.tel-.06,.08,1.25);else if(k==='+'||k==='=')zoom(.88);else if(k==='-')zoom(1.14);else return;orb.last=performance.now()})}
window.__orb=orb;

/* ---------- Nachbearbeitung ---------- */
let sceneRT,composer,dof,rays,bloom,grade;const fsVert=`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const DofShader={uniforms:{tDiffuse:{value:null},tDepth:{value:null},res:{value:new THREE.Vector2()},near:{value:1},far:{value:900},focus:{value:28},range:{value:9},maxblur:{value:9}},vertexShader:fsVert,
  fragmentShader:`uniform sampler2D tDiffuse,tDepth;uniform vec2 res;uniform float near,far,focus,range,maxblur;varying vec2 vUv;
    float lin(float d){float z=d*2.-1.;return 2.*near*far/(far+near-z*(far-near));}
    float coc(float d){float x=(d-focus)/range;return clamp(abs(x)*(x<0.?1.5:1.)-.12,0.,x<0.?1.:2.4)*maxblur;}
    void main(){float d=lin(texture2D(tDepth,vUv).x),c=coc(d);vec3 s=texture2D(tDiffuse,vUv).rgb;float w=1.;
      for(int i=1;i<56;i++){float fi=float(i),r=sqrt(fi/56.),a=fi*2.39996;vec2 o=vec2(cos(a),sin(a))*r;vec2 uv=vUv+o*max(c,maxblur*.35)/res;float ds=lin(texture2D(tDepth,uv).x),cs=coc(ds);
        float rr=r*max(c,maxblur*.35);float k=ds>d?step(rr,c+.5):smoothstep(rr-.75,rr+.75,cs);vec3 q=texture2D(tDiffuse,uv).rgb;k*=1.+dot(q,vec3(.33))*.35;s+=q*k;w+=k;}
      gl_FragColor=vec4(s/w,1.);}`};
const RayShader={uniforms:{tDiffuse:{value:null},sun:{value:new THREE.Vector2(.5,.5)},amt:{value:.5}},vertexShader:fsVert,
  fragmentShader:`uniform sampler2D tDiffuse;uniform vec2 sun;uniform float amt;varying vec2 vUv;
    void main(){vec3 c=texture2D(tDiffuse,vUv).rgb;vec2 d=(sun-vUv)/44.;vec2 p=vUv;vec3 acc=vec3(0.);float w=1.;float j=fract(sin(dot(vUv,vec2(12.9898,78.233)))*43758.5453);p+=d*j;
      for(int i=0;i<44;i++){p+=d;vec2 q=clamp(p,0.,1.);vec3 s=texture2D(tDiffuse,q).rgb;float l=max(dot(s,vec3(.3,.5,.2))-1.7,0.);acc+=min(s,vec3(6.))*min(l,1.)*w;w*=.955;}
      gl_FragColor=vec4(c+acc/44.*amt*vec3(1.,.82,.66),1.);}`};
const GradeShader={uniforms:{tDiffuse:{value:null},t:uTime},vertexShader:fsVert,
  fragmentShader:`uniform sampler2D tDiffuse;uniform float t;varying vec2 vUv;
    void main(){vec2 u=vUv-.5;float r2=dot(u,u);vec3 c;c.r=texture2D(tDiffuse,vUv+u*r2*.006).r;c.g=texture2D(tDiffuse,vUv).g;c.b=texture2D(tDiffuse,vUv-u*r2*.006).b;
      float l=dot(c,vec3(.299,.587,.114));c=mix(vec3(l),c,1.12);
      c=mix(c,c*c*(3.-2.*c),.32);
      c+=vec3(.022,.004,.05)*(1.-smoothstep(0.,.45,l));c*=mix(vec3(1.),vec3(1.05,1.0,.95),smoothstep(.45,1.,l));
      c*=1.-smoothstep(.16,.72,r2)*.42;
      float n=fract(sin(dot(vUv*vec2(1731.3,917.7)+fract(t)*31.,vec2(12.9898,78.233)))*43758.5453);c+=(n-.5)*.018;
      gl_FragColor=vec4(c,1.);}`};
function resize(){const w=innerWidth,h=innerHeight,pr=Math.min(devicePixelRatio||1,matchMedia('(pointer:coarse)').matches?1.5:2)*(+Q.get('ss')||1);renderer.setPixelRatio(pr);renderer.setSize(w,h,false);camera.aspect=w/h;
  camera.fov=(+Q.get('fov'))||(w/h<1?52:w/h<1.5?38:32);camera.updateProjectionMatrix();const W=Math.round(w*pr),H=Math.round(h*pr);
  if(sceneRT){sceneRT.dispose();composer.dispose()}
  sceneRT=new THREE.WebGLRenderTarget(W,H,{type:THREE.HalfFloatType,samples:Q.has('nomsaa')?0:!OLD&&matchMedia('(pointer:coarse)').matches?2:4,depthTexture:new THREE.DepthTexture(W,H)});
  composer=new EffectComposer(renderer,new THREE.WebGLRenderTarget(W,H,{type:THREE.HalfFloatType}));composer.setPixelRatio(1);composer.setSize(W,H);
  composer.addPass(new TexturePass(sceneRT.texture));
  dof=new ShaderPass(DofShader);dof.uniforms.tDepth.value=sceneRT.depthTexture;dof.uniforms.res.value.set(W,H);dof.uniforms.maxblur.value=H/1080*(+Q.get('blur')||6.5);composer.addPass(dof);
  rays=new ShaderPass(RayShader);composer.addPass(rays);
  bloom=new UnrealBloomPass(new THREE.Vector2(W,H),.3,.8,1.0);composer.addPass(bloom);
  composer.addPass(new OutputPass());grade=new ShaderPass(GradeShader);composer.addPass(grade);flies.material.uniforms.px.value=H/1080*pr/pr}
addEventListener('resize',resize);resize();
if(Q.has('title'))document.getElementById('title').hidden=false;

const clock=new THREE.Clock(),T0=+Q.get('t')||0,sv=new V3();let frames=0;
const CAP=!SHOT&&!Q.has('step')&&matchMedia('(pointer:coarse)').matches;let lastF=0;
/* Als Startbild im Spiel: im Ruhemodus des Spiels (Tab verborgen, 2 Minuten ohne Eingabe) nicht mehr zeichnen */
const IDL=(()=>{try{return parent!==window&&parent.HBidle||null}catch(e){return null}})();let looping=true;
if(IDL){const wk=()=>{if(!looping){looping=true;requestAnimationFrame(frame)}};parent.addEventListener('hb-wake',wk);addEventListener('pagehide',()=>{try{parent.removeEventListener('hb-wake',wk)}catch(e){}});for(const e of['pointerdown','pointermove','wheel','keydown','touchstart'])addEventListener(e,()=>IDL.wake(),{capture:true,passive:true})}
function frame(now){if(IDL&&frames>3&&IDL.sleeping()){looping=false;return}if(CAP&&frames>3&&now-lastF<(IDL&&IDL.pace?IDL.pace(30,true):30)){requestAnimationFrame(frame);return}lastF=now;const t=SHOT?T0:Q.has('step')?T0+frames*.07:T0+clock.getElapsedTime();uTime.value=t;water.material.uniforms.time.value=t*.35;
  orb.az+=(orb.taz-orb.az)*.14;orb.el+=(orb.tel-orb.el)*.14;orb.d+=(orb.td-orb.d)*.14;const idle=SHOT?0:sstep(1500,5000,performance.now()-orb.last),a=orb.az+Math.sin(t*.07)*.07*idle,el=orb.el+Math.sin(t*.11)*.008*idle,ce=Math.cos(el);
  camera.position.set(camT.x+Math.sin(a)*ce*orb.d,camT.y+Math.sin(el)*orb.d,camT.z+Math.cos(a)*ce*orb.d);{const cx=camera.position.x,cz=camera.position.z;if(hexD(cx,cz)>-1.5)camera.position.y=Math.max(camera.position.y,Math.max(height(cx,cz),WL)+1.1)}camera.lookAt(camT);
  const fd=Math.max(4,camera.position.distanceTo(camT)-1);dof.uniforms.focus.value=fd;dof.uniforms.range.value=fd*.5;dof.uniforms.near.value=camera.near;dof.uniforms.far.value=camera.far;
  for(const b of birds){const g=b.isl;g.position.y=g.userData.y+Math.sin(t*.25+g.userData.ph)*.6}if(!SHOT)birds.fl.position.set(((t*.9)%90)-20,0,((t*.5)%50)-10);
  smoke.forEach(s=>{const k=(s.userData.o+t*.045)%1;s.position.set(SMK.x+k*k*2.2+Math.sin(k*9+s.userData.o*20)*.12,SMK.y+k*3.6,SMK.z+k*.9+s.userData.x);const sc=.35+k*1.9;s.scale.set(sc,sc,1);s.material.opacity=.34*Math.sin(Math.min(1,k*5)*1.57)*(1-k)});
  sv.copy(SUN).multiplyScalar(300).add(camera.position).project(camera);const front=sv.z<1;rays.uniforms.sun.value.set(sv.x*.5+.5,sv.y*.5+.5);rays.uniforms.amt.value=front?(+Q.get('rays')||.5):0;
  if(!OLD){if(frames<4)sun.shadow.needsUpdate=true;water.userData.skip=frames>3&&frames%2===1}
  renderer.setRenderTarget(sceneRT);renderer.render(scene,camera);renderer.setRenderTarget(null);composer.render();
  if(frames===0){renderer.getContext().finish();TM[2]=performance.now()}
  if(++frames===2){document.getElementById('load').classList.add('done');window.__ready=true;
    if(Q.has('timing')){const s=x=>(x/1000).toFixed(1).replace('.',',')+' s',d=document.createElement('div');d.style.cssText='position:fixed;left:8px;right:8px;bottom:8px;z-index:9;padding:8px 10px;border-radius:10px;background:rgba(30,20,35,.78);color:#fff;font:13px/1.5 system-ui,sans-serif';
      d.textContent='Skripte laden und auswerten: '+s(TM[0])+' · Szene aufbauen: '+s(TM[1]-TM[0])+' · erstes Bild (Shader, Grafikspeicher): '+s(TM[2]-TM[1])+' · gesamt bis sichtbar: '+s(performance.now())+' · Qualität: '+(LOW?'Handy':'hoch');document.body.append(d)}}
  if(!(SHOT||Q.has('step'))||frames<3)requestAnimationFrame(frame)}
TM[1]=performance.now();requestAnimationFrame(frame);
window.__cover={scene,camera,renderer,frame};
