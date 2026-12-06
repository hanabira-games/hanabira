/* Hanabira – 3D-Ansicht mit three.js: dicke Hex-Plättchen, lückenlos zu einer Landschaft gelegt,
   kleine Körper für Bäume, Häuser, Torii usw., weiches Licht. Kennt keine Spielregeln:
   liest alles über HB (Zustand, Prüfungen, Marker) und meldet Eingaben über HB.tap/HB.rotate. */
import*as T from'../vendor/three/three.module.js';
function init3d(T,HB,Art){
  const $=id=>document.getElementById(id),{SQ3,DIRS,key}=HB,el=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e};
  const rng=seed=>{let a=seed>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}};
  const hs=s=>{let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0};
  let G=null,on=false;
  const glc=$('gl'),coarse=matchMedia('(pointer:coarse)').matches;let R;
  try{R=new T.WebGLRenderer({canvas:glc,antialias:true,alpha:true,powerPreference:'high-performance'})}catch(e){return null}
  R.setPixelRatio(Math.min(devicePixelRatio||1,coarse?1.6:2));R.shadowMap.enabled=true;R.shadowMap.type=T.PCFShadowMap;
  R.toneMapping=T.NeutralToneMapping;R.toneMappingExposure=1.05;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,1,.1,300);
  const hemi=new T.HemisphereLight('#fff5f7','#c9a3a8',1.9),sun=new T.DirectionalLight('#fff0dc',2.4);
  sun.castShadow=true;const SM=coarse?1024:2048;sun.shadow.mapSize.set(SM,SM);sun.shadow.bias=-.0004;sun.shadow.normalBias=.025;sun.shadow.radius=3;
  scene.add(hemi,sun,sun.target);
  const ground=new T.Mesh(new T.PlaneGeometry(600,600).rotateX(-Math.PI/2),new T.ShadowMaterial({color:'#6a2f45',opacity:.14}));ground.receiveShadow=true;ground.position.y=-.001;scene.add(ground);
  const C=c=>new T.Color(c),aniso=Math.min(8,R.capabilities.getMaxAnisotropy());

  /* Grundformen */
  const HR=1,TH=.2,CAP=HR,TX=256; // Radius 1 = Abstand der Felder: Plättchen liegen lückenlos aneinander
  const shp=new T.Shape();for(let k=0;k<6;k++){const a=(30-60*k)*Math.PI/180,x=Math.cos(a)*CAP,y=-Math.sin(a)*CAP;k?shp.lineTo(x,y):shp.moveTo(x,y)}shp.closePath();
  const tileGeo=new T.ExtrudeGeometry(shp,{depth:TH,bevelEnabled:false,curveSegments:1});
  {const p=tileGeo.attributes.position,uv=tileGeo.attributes.uv;for(let i=0;i<p.count;i++)uv.setXY(i,.5+p.getX(i)/2,.5+p.getY(i)/2)}
  tileGeo.rotateX(-Math.PI/2);
  const sideMat=new T.MeshLambertMaterial({color:'#f1e4d0'}),propMat=new T.MeshLambertMaterial({vertexColors:true});
  const ni=g=>{const x=g.index?g.toNonIndexed():g;x.deleteAttribute('uv');x.computeVertexNormals();return x};
  const roofShape=new T.Shape();roofShape.moveTo(-.5,0);roofShape.lineTo(.5,0);roofShape.lineTo(0,1);roofShape.closePath();
  const G3={cyl:ni(new T.CylinderGeometry(.5,.5,1,6).translate(0,.5,0)),trunk:ni(new T.CylinderGeometry(.35,.5,1,5).translate(0,.5,0)),
    blob:ni(new T.IcosahedronGeometry(1,0)),box:ni(new T.BoxGeometry(1,1,1).translate(0,.5,0)),pyr:ni(new T.ConeGeometry(.7072,1,4,1).rotateY(Math.PI/4).translate(0,.5,0)),
    gable:ni(new T.ExtrudeGeometry(roofShape,{depth:1,bevelEnabled:false}).translate(0,0,-.5)),stone:ni(new T.DodecahedronGeometry(1,0)),disc:ni(new T.CylinderGeometry(1,1,1,12).translate(0,.5,0)),
    ball:ni(new T.IcosahedronGeometry(1,1))};
  const M4=new T.Matrix4(),Q=new T.Quaternion(),E3=new T.Euler(),V=new T.Vector3(),S3=new T.Vector3();
  const mat=(x,y,z,sx,sy,sz,ry=0,rx=0,rz=0)=>{E3.set(rx,ry,rz);Q.setFromEuler(E3);return M4.clone().compose(V.set(x,y,z),Q,S3.set(sx,sy,sz))};
  function merge(parts){let n=0;for(const p of parts)n+=p[0].attributes.position.count;
    const pos=new Float32Array(n*3),nor=new Float32Array(n*3),col=new Float32Array(n*3);let o=0;const nm=new T.Matrix3();
    for(const[g,c,m]of parts){const P=g.attributes.position,N=g.attributes.normal;nm.getNormalMatrix(m);
      for(let i=0;i<P.count;i++,o++){V.fromBufferAttribute(P,i).applyMatrix4(m);pos.set([V.x,V.y,V.z],o*3);V.fromBufferAttribute(N,i).applyMatrix3(nm).normalize();nor.set([V.x,V.y,V.z],o*3);col.set([c.r,c.g,c.b],o*3)}}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(nor,3));g.setAttribute('color',new T.BufferAttribute(col,3));return g}
  const PINK=['#f7c9d6','#f1a7bf','#ec8fae','#fbe2ea','#f4b8ca'].map(C),ROOF=['#4b5368','#5a5f74','#40485c'].map(C);
  const cl={trunk:C('#6b4a3f'),wall:C('#f6efe2'),wood:C('#6b4a3f'),thatch:C('#9a7650'),red:C('#c8423a'),black:C('#2f2a2e'),stone:C('#a19d97'),stoneD:C('#8b8a86'),moss:C('#7f9a55'),light:C('#ffd877'),gravel:C('#e4dccb'),blue:C('#3f5a8a'),lamp:C('#e0533f'),tea:C('#7a5a3a'),white:C('#fff6f8'),pstone:C('#ece5d3'),bush:['#8fb86a','#a5c77a','#7aa65c'].map(C),reed:C('#5f8a4a'),lily:C('#5f9a4e'),koi:C('#ee8a3c'),pine:C('#4f7a4a'),rice:C('#7fa046'),riceD:C('#6a8f3a'),grain:C('#e6cf7a')};
  function props(parts,o){const r=rng(hs(o.s||o.t)),x=o.x,z=o.y,y=TH+(o.dy||0);
    if(o.t==='bush'){const n=2+Math.floor(r()*2);for(let i=0;i<n;i++){const rr=.035+r()*.03;parts.push([G3.blob,r()<.3?PINK[Math.floor(r()*5)]:cl.bush[Math.floor(r()*3)],mat(x+(r()-.5)*.07,y+rr*.6,z+(r()-.5)*.07,rr,rr*.8,rr,r()*3,r()*3)])}return}
    if(o.t==='tuft'){for(let i=0;i<4;i++)parts.push([G3.pyr,cl.bush[i%3],mat(x+(r()-.5)*.04,y,z+(r()-.5)*.04,.012,.04+r()*.03,.012,r()*3,(r()-.5)*.6,(r()-.5)*.6)]);if(r()<.5)parts.push([G3.blob,r()<.5?cl.white:PINK[1],mat(x+(r()-.5)*.05,y+.03,z+(r()-.5)*.05,.011,.011,.011)]);return}
    if(o.t==='reed'){for(let i=0;i<4;i++){const h=.09+r()*.07,px=x+(r()-.5)*.04,pz=z+(r()-.5)*.04;parts.push([G3.pyr,cl.reed,mat(px,y-.01,pz,.009,h,.009,0,(r()-.5)*.3,(r()-.5)*.3)]);if(i<2)parts.push([G3.cyl,cl.trunk,mat(px,y-.01+h*.72,pz,.012,.03,.012)])}return}
    if(o.t==='lily'){const wy=TH-.034,a=r()*7;parts.push([G3.disc,cl.lily,mat(x,wy,z,.03+r()*.012,.003,.03+r()*.012,a)]);if(r()<.5){parts.push([G3.blob,PINK[1],mat(x,wy+.012,z,.014,.01,.014,a)]);parts.push([G3.blob,cl.white,mat(x,wy+.018,z,.007,.007,.007)])}return}
    if(o.t==='koi'){const wy=TH-.05,a=r()*7,c=r()<.6?cl.koi:cl.white;parts.push([G3.blob,c,mat(x,wy,z,.034,.008,.012,a)]);parts.push([G3.blob,r()<.5?cl.koi:cl.white,mat(x-Math.cos(a)*.034,wy,z+Math.sin(a)*.034,.014,.006,.012,a)]);return}
    if(o.t==='pine'){parts.push([G3.trunk,cl.trunk,mat(x,y,z,.03,.16,.03,0,.25,.1)]);for(const[dx,dy,dz,rr]of[[.02,.15,.03,.06],[-.05,.12,-.01,.045],[.06,.2,.05,.04],[.0,.22,.0,.035]])parts.push([G3.blob,cl.pine,mat(x+dx,y+dy,z+dz,rr,rr*.45,rr,r()*3)]);return}
    if(o.t==='well'){parts.push([G3.disc,cl.stone,mat(x,y,z,.04,.035,.04)]);parts.push([G3.disc,cl.black,mat(x,y+.031,z,.028,.006,.028)]);for(const sx of[-.036,.036])parts.push([G3.cyl,cl.wood,mat(x+sx,y,z,.008,.1,.008)]);parts.push([G3.gable,cl.thatch,mat(x,y+.095,z,.07,.035,.11,Math.PI/2)]);return}
    if(o.t==='stone'){parts.push([G3.ball,cl.moss,mat(x,y-.012,z,.1+r()*.03,.03,.08+r()*.02,r()*3)]);parts.push([G3.stone,cl.stoneD,mat(x+.05,y+.02,z+.03,.03,.05+r()*.03,.028,r()*3)]);parts.push([G3.stone,cl.stone,mat(x-.055,y+.008,z-.02,.026,.016,.03,r()*3)])}
    if(o.t==='pstone'){const b=o.big?1.35:1;parts.push([G3.stone,cl.pstone,mat(x,y+.006,z,.062*b,.022*b,.044*b,r()*3)]);return}
    if(o.t==='rice'){for(let i=0;i<5;i++){const a=r()*7,d=r()*.03;parts.push([G3.pyr,i%2?cl.rice:cl.riceD,mat(x+Math.cos(a)*d,y,z+Math.sin(a)*d,.014,.07+r()*.04,.014,r()*3,(r()-.5)*.5,(r()-.5)*.5)])}
      parts.push([G3.blob,cl.grain,mat(x+(r()-.5)*.03,y+.085,z+(r()-.5)*.03,.012,.018,.012)]);return}
    if(o.t==='tree'){const s=.85+r()*.35,lean=(r()-.5)*.25;parts.push([G3.trunk,cl.trunk,mat(x,y,z,.045*s,.17*s,.045*s,0,lean*.5,lean)]);
      const n=4+Math.floor(r()*3);for(let i=0;i<n;i++){const a=r()*7,d=r()*.06*s,rr=(.055+r()*.04)*s;parts.push([G3.blob,PINK[Math.floor(r()*PINK.length)],mat(x+Math.cos(a)*d+lean*.08,y+(.18+r()*.08)*s,z+Math.sin(a)*d,rr,rr*.85,rr,r()*3,r()*3)])}
      if(r()<.6)parts.push([G3.blob,PINK[3],mat(x+(r()-.5)*.12,y+.005,z+(r()-.5)*.12,.03,.006,.03)])}
    else if(o.t==='house'){const s=1+r()*.3,w=.19*s,d=.13*s,h=.08*s,ry=Math.atan2(z,x)+Math.PI/2+(r()<.5?0:Math.PI/2),th=r()<.3,two=!th&&r()<.22,rc=ROOF[Math.floor(r()*3)];
      const loc=(lx,lz)=>[x+lx*Math.cos(-ry)-lz*Math.sin(-ry),z+lx*Math.sin(-ry)+lz*Math.cos(-ry)];
      parts.push([G3.box,cl.stone,mat(x,y-.02,z,w*1.22,.032,d*1.3,ry)]); // Steinsockel
      parts.push([G3.box,cl.wood,mat(x,y+.012,z,w*1.14,.008,d*1.22,ry)]); // umlaufende Veranda
      const storey=(y0,f)=>{parts.push([G3.box,cl.wall,mat(x,y0,z,w*f,h,d*f,ry)]);parts.push([G3.box,cl.wood,mat(x,y0,z,w*f*1.015,h*.3,d*f*1.02,ry)]);parts.push([G3.box,cl.wood,mat(x,y0+h*.9,z,w*f*1.02,h*.1,d*f*1.03,ry)]);
        for(const sx of[-.5,0,.5]){const[px,pz]=loc(sx*w*f,d*f/2+.001);parts.push([G3.box,cl.wood,mat(px,y0,pz,.008,h,.006,ry)])}
        for(const sx of[-.25,.25]){const[px,pz]=loc(sx*w*f,d*f/2+.002);parts.push([G3.box,cl.light,mat(px,y0+h*.32,pz,w*f*.36,h*.52,.004,ry)])}
        if(th){parts.push([G3.pyr,cl.thatch,mat(x,y0+h,z,w*f*1.45,h*1.5,d*f*1.7,ry)]);parts.push([G3.box,cl.wood,mat(x,y0+h*2.32,z,w*f*.5,.012,.02,ry)])}
        else{parts.push([G3.box,rc,mat(x,y0+h,z,w*f*1.42,h*.12,d*f*1.75,ry)]);parts.push([G3.gable,rc,mat(x,y0+h*1.1,z,d*f*1.45,h*.95,w*f*1.22,ry+Math.PI/2)]);parts.push([G3.box,cl.stone,mat(x,y0+h*2.02,z,w*f*1.24,.012,.016,ry)])}};
      storey(y+.012,1);if(two)storey(y+.012+h*1.12,.62)}
    else if(o.t==='banner'){const fc=C({S:'#e2789a',R:'#e3ad3c',D:'#c8423a'}[o.c]||'#e2789a');parts.push([G3.cyl,cl.black,mat(x,y,z,.012,.36,.012)]);parts.push([G3.box,cl.black,mat(x+.05,y+.355,z,.11,.008,.008)]);
      parts.push([G3.box,fc,mat(x+.05,y+.17,z,.095,.18,.01)]);parts.push([G3.ball,cl.white,mat(x+.05,y+.29,z+.006,.018,.018,.006)])}
    else if(o.t==='heart'){parts.push([G3.disc,cl.gravel,mat(0,y-.004,0,.3,.008,.3)]);parts.push([G3.cyl,cl.stone,mat(0,y,0,.09,.1,.09)]);
      const hy=y+.3;parts.push([G3.box,cl.red,mat(0,hy-.105,0,.15,.15,.07,0,0,Math.PI/4)]);for(const sx of[-.075,.075])parts.push([G3.ball,cl.red,mat(sx,hy+.055,0,.088,.088,.045)])}
    else if(o.t==='drache'){const gold=C('#d9a23a'),n=11;
      for(let i=0;i<n;i++){const u=i/(n-1),px=-.42+u*.78,pz=Math.sin(u*Math.PI*2.2)*.16,py=y+.07+Math.abs(Math.sin(u*Math.PI*2.2+1))*.11+u*.06,rr=.05+Math.sin(u*Math.PI)*.035;
        parts.push([G3.ball,i%3===1?cl.red:gold,mat(px,py,pz,rr,rr,rr)]);if(i%2===0&&i>0&&i<n-1)parts.push([G3.pyr,cl.red,mat(px,py+rr*.8,pz,.035,.06,.035)])}
      parts.push([G3.ball,cl.red,mat(.44,y+.26,-.1,.085,.07,.07)]);parts.push([G3.box,cl.red,mat(.53,y+.21,-.1,.09,.045,.07)]);
      for(const sz of[-.14,-.06]){parts.push([G3.ball,cl.white,mat(.47,y+.3,sz+.0,.018,.018,.018)]);parts.push([G3.pyr,cl.light,mat(.4,y+.31,sz,.022,.09,.022,0,0,.5)])}
      parts.push([G3.pyr,PINK[2],mat(-.5,y+.06,0,.07,.1,.03,0,0,1.2)])}
    else if(o.t==='stone'){parts.push([G3.disc,cl.gravel,mat(x,y-.004,z,.1,.006,.1)]);parts.push([G3.stone,cl.stone,mat(x,y+.025,z,.055,.04,.045,r()*3,.2)]);
      parts.push([G3.stone,cl.stoneD,mat(x+.05,y+.012,z+.03,.028,.022,.025,r()*3)]);parts.push([G3.blob,cl.moss,mat(x-.04,y+.004,z+.04,.035,.012,.03)])}
    else if(o.t==='lantern'){parts.push([G3.box,cl.stone,mat(x,y,z,.055,.018,.055)]);parts.push([G3.cyl,cl.stone,mat(x,y+.018,z,.022,.06,.022)]);
      parts.push([G3.box,cl.light,mat(x,y+.078,z,.042,.035,.042)]);parts.push([G3.pyr,cl.stoneD,mat(x,y+.113,z,.075,.035,.075)])}
    else if(o.t==='shrine'){parts.push([G3.disc,cl.gravel,mat(0,y-.004,.02,.3,.006,.22)]);
      for(const sx of[-.13,.13])parts.push([G3.cyl,cl.red,mat(sx,y,0,.028,.3,.028)]);
      parts.push([G3.box,cl.red,mat(0,y+.22,0,.34,.025,.025)]);parts.push([G3.box,cl.red,mat(0,y+.27,0,.36,.025,.03)]);
      parts.push([G3.box,cl.black,mat(0,y+.295,0,.42,.025,.045,0,0,0)]);parts.push([G3.box,cl.black,mat(-.2,y+.3,0,.05,.025,.045,0,0,.35)]);parts.push([G3.box,cl.black,mat(.2,y+.3,0,.05,.025,.045,0,0,-.35)]);
      props(parts,{t:'lantern',x:.24,y:.12,s:'sl'})}
    else if(o.t==='pagode'){parts.push([G3.disc,cl.gravel,mat(0,y-.004,0,.26,.006,.26)]);let yy=y;
      for(let i=0;i<3;i++){const w=.17-i*.035;parts.push([G3.box,cl.red,mat(0,yy,0,w,.07,w)]);parts.push([G3.pyr,cl.black,mat(0,yy+.065,0,w*1.9,.05,w*1.9)]);yy+=.09}
      parts.push([G3.cyl,cl.black,mat(0,yy-.02,0,.012,.1,.012)])}
    else if(o.t==='teehaus'){parts.push([G3.disc,cl.gravel,mat(0,y-.004,0,.3,.006,.26)]);parts.push([G3.box,cl.wall,mat(0,y,0,.32,.11,.22)]);
      parts.push([G3.box,cl.blue,mat(0,y+.07,.111,.12,.035,.004)]);parts.push([G3.box,cl.wood,mat(0,y,.111,.05,.065,.004)]);
      parts.push([G3.pyr,cl.tea,mat(0,y+.11,0,.46,.11,.34)]);parts.push([G3.ball,cl.lamp,mat(.19,y+.07,.13,.022,.028,.022)])}
    else if(o.t==='matsuri'){parts.push([G3.box,cl.tea,mat(0,y,0,.42,.05,.26)]);for(const sx of[-.19,.19])parts.push([G3.cyl,cl.red,mat(sx,y+.05,-.1,.022,.22,.022)]);
      parts.push([G3.box,cl.black,mat(0,y+.27,-.1,.48,.025,.05)]);for(let i=0;i<5;i++)parts.push([G3.ball,i%2?cl.white:cl.lamp,mat(-.14+i*.07,y+.22,-.1,.022,.03,.022)]);
      parts.push([G3.ball,cl.blue,mat(0,y+.1,.02,.05,.05,.05)])}
    else if(o.t==='steg'){for(let i=-3;i<=3;i++)parts.push([G3.box,cl.wood,mat(i*.065,y,0,.045,.02,.16)]);for(const sz of[-.085,.085])parts.push([G3.box,cl.trunk,mat(0,y+.02,sz,.46,.015,.012)])}
    else if(['hanami','ernte','burg','pilger','boot'].includes(o.t)){const fc=C({hanami:'#e2789a',ernte:'#e3ad3c',burg:'#c8423a',pilger:'#8ea56c',boot:'#5d97b5'}[o.t]);
      if(o.t==='hanami'){parts.push([G3.box,fc,mat(-.03,y,0,.2,.006,.14)]);parts.push([G3.box,cl.black,mat(-.03,y+.006,0,.06,.03,.05)])}
      else if(o.t==='ernte'){for(const[sx,sz]of[[-.12,0],[0,.06],[.11,-.03]])parts.push([G3.pyr,C('#e3ad3c'),mat(sx,y,sz,.08,.14,.08)])}
      else if(o.t==='burg'){parts.push([G3.box,cl.stone,mat(0,y,0,.24,.07,.24)]);let yy=y+.07;for(let i=0;i<3;i++){const w=.17-i*.04;parts.push([G3.box,cl.wall,mat(0,yy,0,w,.07,w)]);parts.push([G3.pyr,ROOF[0],mat(0,yy+.06,0,w*1.8,.05,w*1.8)]);yy+=.09}}
      else if(o.t==='pilger'){for(const sx of[-.1,0,.1]){parts.push([G3.cyl,cl.wall,mat(sx,y,sx*.4,.04,.1,.04)]);parts.push([G3.pyr,C('#c9a66b'),mat(sx,y+.1,sx*.4,.1,.04,.1)])}}
      else{parts.push([G3.box,cl.wood,mat(0,y,0,.3,.04,.1)]);parts.push([G3.box,cl.wall,mat(0,y+.04,0,.1,.07,.08)]);parts.push([G3.pyr,ROOF[0],mat(0,y+.11,0,.16,.05,.12)])}
      parts.push([G3.cyl,cl.wood,mat(.22,y,.2,.012,.16,.012)]);parts.push([G3.box,cl.black,mat(.22,y+.16,.2,.13,.07,.012)]);parts.push([G3.box,fc,mat(.22,y+.18,.207,.06,.03,.004)])}
  }
  /* Plättchen: Boden als Textur (gleiche Malerei wie 2D), Objekte als 3D-Formen */
  const texCache=new Map();
  /* Wasser liegt tiefer: die Oberseite wird als feines Netz gebaut und dort abgesenkt, wo die Malerei Wasser zeigt (Maske aus js/art.js). */
  const MS=112,NS=coarse?16:22,waterGeo=new T.ShapeGeometry(shp).rotateX(-Math.PI/2).translate(0,TH-.036,0),waterMat=new T.MeshPhongMaterial({color:'#7cc0dc',transparent:true,opacity:.5,shininess:120,specular:'#ffffff',depthWrite:false});
  function relief(tile,terr){const c=document.createElement('canvas');c.width=c.height=MS;const g=c.getContext('2d',{willReadFrequently:true});g.translate(MS/2,MS/2);g.scale(1.04,1.04);
    const water=Art.drawTile(g,tile,0,CAP*MS/2,'height',terr);
    const d=g.getImageData(0,0,MS,MS).data,px=(i,j)=>d[(Math.max(0,Math.min(MS-1,j))*MS+Math.max(0,Math.min(MS-1,i)))*4]/255;
    const m=(x,z)=>{const fx=(.5+x/2)*MS-.5,fz=(.5+z/2)*MS-.5,i=Math.floor(fx),j=Math.floor(fz),u=fx-i,v=fz-j;return px(i,j)*(1-u)*(1-v)+px(i+1,j)*u*(1-v)+px(i,j+1)*(1-u)*v+px(i+1,j+1)*u*v};
    const C30=Math.cos(Math.PI/6)*CAP,fall=(x,z)=>{let d=0;for(let k=0;k<6;k++){if(terr&&tile.e[k]==='R')continue;const a=-k*Math.PI/3;d=Math.max(d,Math.cos(a)*x+Math.sin(a)*z)}const f=Math.max(0,Math.min(1,(C30-d)/.22));return f*f*(3-2*f)};
    const H=(x,z)=>{const v=m(x,z)*255/127-128/127;return TH+(v>0?v*.16*fall(x,z):v*.118)},pos=[],uv=[],idx=[],map=new Map();
    const vtx=(x,z)=>{const kk=Math.round(x*1e4)+','+Math.round(z*1e4);let i=map.get(kk);if(i==null){i=pos.length/3;pos.push(x,H(x,z),z);uv.push(.5+x/2,.5-z/2);map.set(kk,i)}return i};
    const cor=k=>{const a=(30-60*k)*Math.PI/180;return[Math.cos(a)*CAP,Math.sin(a)*CAP]};
    const tri=(a,b,c)=>{const ux=pos[b*3]-pos[a*3],uz=pos[b*3+2]-pos[a*3+2],vx=pos[c*3]-pos[a*3],vz=pos[c*3+2]-pos[a*3+2];if(uz*vx-ux*vz<0)idx.push(a,c,b);else idx.push(a,b,c)};
    for(let k=0;k<6;k++){const A=cor(k),B=cor(k+1),P=(i,j)=>{const f=i/NS,t=i?j/i:0;return vtx(f*(A[0]+(B[0]-A[0])*t),f*(A[1]+(B[1]-A[1])*t))};
      for(let i=0;i<NS;i++)for(let j=0;j<=i;j++){tri(P(i,j),P(i+1,j),P(i+1,j+1));if(j<i)tri(P(i,j),P(i+1,j+1),P(i,j+1))}}
    const nTop=idx.length;
    for(let k=0;k<6;k++){const A=cor(k),B=cor(k+1);for(let j=0;j<NS;j++){const p=t=>[A[0]+(B[0]-A[0])*t,A[1]+(B[1]-A[1])*t],a=p(j/NS),b=p((j+1)/NS),i=pos.length/3;
      pos.push(a[0],H(a[0],a[1]),a[1],b[0],H(b[0],b[1]),b[1],b[0],0,b[1],a[0],0,a[1]);uv.push(0,0,0,0,0,0,0,0);
      const nx=a[0]+b[0],nz=a[1]+b[1],ex=b[0]-a[0],ez=b[1]-a[1];if(ez*nx-ex*nz>0)idx.push(i,i+1,i+2,i,i+2,i+3);else idx.push(i,i+2,i+1,i,i+3,i+2)}}
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.addGroup(0,nTop,0);geo.addGroup(nTop,idx.length-nTop,1);geo.computeVertexNormals();
    return{geo,H,water}}
  const PHI=.38,TW=.235; // Reisterrassen: überall dieselbe Richtung und Breite
  function tileLook(tile,pos){const wr=pos&&tile.e.includes('R'),kk=wr?tile.id+'|'+pos.q+'|'+pos.r+'|'+pos.rot:tile.id;let L=texCache.get(kk);if(L)return L;
    let terr;if(wr){const[cx,cz]=hx(pos.q,pos.r);terr={ang:PHI-pos.rot*Math.PI/3,c:-Math.sin(PHI)*cx+Math.cos(PHI)*cz,w:TW,s:1.04}}
    const c=document.createElement('canvas');c.width=c.height=TX;const g=c.getContext('2d');g.translate(TX/2,TX/2);const Rp=CAP*TX/2;
    g.save();g.scale(1.04,1.04);const objs=Art.drawTile(g,tile,0,Rp,true,terr);g.restore(); /* etwas größer malen: keine Naht am Rand */const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=aniso;tex.wrapS=tex.wrapT=T.ClampToEdgeWrapping;
    const rl=relief(tile,terr),parts=[];let bump=null;
    {const c2=document.createElement('canvas');c2.width=c2.height=TX;const g2=c2.getContext('2d');g2.translate(TX/2,TX/2);g2.scale(1.04,1.04);if(Art.drawTile(g2,tile,0,Rp,'bump')){bump=new T.CanvasTexture(c2);bump.anisotropy=aniso;bump.wrapS=bump.wrapT=T.ClampToEdgeWrapping}}for(const o of objs){const x=o.x*1.04/Rp*CAP,y=o.y*1.04/Rp*CAP;props(parts,{...o,x,y,dy:Math.max(rl.H(x,y)-TH,-.034)})}
    L={mat:new T.MeshLambertMaterial(bump?{map:tex,bumpMap:bump,bumpScale:4}:{map:tex}),geo:parts.length?merge(parts):null,tex,bump,top:rl.geo,water:rl.water};texCache.set(kk,L);return L}
  function tileGroup(tile,pos){const L=tileLook(tile,pos),g=new T.Group(),b=new T.Mesh(L.top,[L.mat,sideMat]);b.castShadow=b.receiveShadow=true;g.add(b);
    if(L.water){const w=new T.Mesh(waterGeo,waterMat);w.receiveShadow=true;g.add(w)}
    if(L.geo){const p=new T.Mesh(L.geo,propMat);p.castShadow=true;p.receiveShadow=true;g.add(p)}return g}
  const hx=(q,r)=>[SQ3*(q+r/2),1.5*r];
  function w2h(x,z){let q=SQ3/3*x-z/3,r=2/3*z,s=-q-r;let rq=Math.round(q),rr=Math.round(r),rs=Math.round(s);const dq=Math.abs(rq-q),dr=Math.abs(rr-r),ds=Math.abs(rs-s);if(dq>dr&&dq>ds)rq=-rr-rs;else if(dr>ds)rr=-rq-rs;return[rq,rr]}

  /* Freie Felder, Vorschau, Markierungen */
  const slotGeo=new T.CylinderGeometry(.86,.86,.02,6).translate(0,.01,0),slotMesh=new T.InstancedMesh(slotGeo,new T.MeshLambertMaterial({transparent:true,opacity:.75}),600);
  const okRing=new T.InstancedMesh(new T.RingGeometry(.74,.8,6,1).rotateX(-Math.PI/2).rotateY(Math.PI/6),new T.MeshBasicMaterial({color:'#e2789a',transparent:true,opacity:.6,depthWrite:false}),600);okRing.count=0;scene.add(okRing);
  slotMesh.receiveShadow=true;slotMesh.count=0;scene.add(slotMesh);
  const boardG=new T.Group();scene.add(boardG);
  const ring=new T.Mesh(new T.RingGeometry(.84,.95,6,1).rotateX(-Math.PI/2).rotateY(Math.PI/6),new T.MeshBasicMaterial({color:'#e2789a',transparent:true,opacity:.85,depthWrite:false}));ring.visible=false;scene.add(ring);
  const ghost=new T.Group();scene.add(ghost);let ghostId=null,gAng=0;
  const badPlate=new T.Mesh(new T.CylinderGeometry(.92,.92,.02,6),new T.MeshBasicMaterial({color:'#c8423a',transparent:true,opacity:.35,depthWrite:false}));badPlate.visible=false;scene.add(badPlate);
  const markG=new T.SphereGeometry(.075,12,8),marks=[0,1,2,3,4,5].map(()=>{const m=new T.Mesh(markG,new T.MeshLambertMaterial({color:'#4f9a5c',emissive:'#222'}));m.visible=false;scene.add(m);return m});
  const MC={ok:'#4f9a5c',bad:'#c8423a',no:'#e3a948'};
  /* Blütenblätter */
  const reduceM=matchMedia('(prefers-reduced-motion: reduce)').matches,NP=reduceM?0:(coarse?28:45);
  const petalM=new T.InstancedMesh(new T.PlaneGeometry(.09,.055),new T.MeshLambertMaterial({color:'#f8c3d3',side:T.DoubleSide,transparent:true,opacity:.9}),Math.max(1,NP));petalM.count=NP;scene.add(petalM);
  const pet=Array.from({length:NP},()=>({x:(Math.random()-.5)*30,y:Math.random()*10,z:(Math.random()-.5)*30,v:.004+Math.random()*.006,a:Math.random()*6,w:Math.random()*6}));
  /* Beschriftungen */
  const lbBox=$('lbl3'),labels=[];
  function clearLabels(){labels.length=0;lbBox.textContent=''}
  function addLabel(node,x,y,z){lbBox.append(node);labels.push({node,p:new T.Vector3(x,y,z)})}
  const ptsEl=el('div','lb3 pts3');ptsEl.hidden=true;lbBox.after(ptsEl);

  /* Kamera */
  const cam3={tx:0,tz:0,dist:coarse?12:9.5,yaw:0};let tgtMin=[-6,-6],tgtMax=[6,6];
  const pitch=()=>.78+.32*Math.max(0,Math.min(1,(cam3.dist-6)/30));
  function placeCam(){const p=pitch(),d=cam3.dist;camera.position.set(cam3.tx+Math.sin(cam3.yaw)*Math.cos(p)*d,Math.sin(p)*d,cam3.tz+Math.cos(cam3.yaw)*Math.cos(p)*d);camera.lookAt(cam3.tx,0,cam3.tz);camera.updateMatrixWorld()}
  const ray=new T.Raycaster(),ndc=new T.Vector2(),gp=new T.Plane(new T.Vector3(0,1,0),-TH*.5),hit=new T.Vector3();
  function setRay(sx,sy){ndc.set(sx/innerWidth*2-1,-(sy/innerHeight)*2+1);ray.setFromCamera(ndc,camera)}
  function groundAt(sx,sy){setRay(sx,sy);return ray.ray.intersectPlane(gp,hit)?[hit.x,hit.z]:null}
  function pick(sx,sy){setRay(sx,sy);if(ghost.visible&&ray.intersectObject(ghost,true).length)return ghost.userData.h;const g=ray.ray.intersectPlane(gp,hit);return g?w2h(hit.x,hit.z):null}
  function clampT(){cam3.tx=Math.max(tgtMin[0],Math.min(tgtMax[0],cam3.tx));cam3.tz=Math.max(tgtMin[1],Math.min(tgtMax[1],cam3.tz))}
  // Mitte und Abstand so wählen, dass die ganze Landschaft zu sehen ist
  function center(){let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9,n=0;for(const p of HB.board.values()){const[x,z]=hx(p.q,p.r);x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z);n++}
    if(!n){x0=x1=z0=z1=0}const base=coarse?12:9.5,asp=innerWidth/innerHeight,need=Math.max((x1-x0+4)/Math.min(1,asp)*1.15,(z1-z0+4)*1.6);
    cam3.tx=(x0+x1)/2;cam3.tz=(z0+z1)/2+.6;cam3.yaw=0;cam3.dist=Math.max(base,Math.min(40,need))}

  /* Abgleich mit dem Spielzustand */
  const tiles=new Map();let seed=null,bkey='',skey='',drops=[];
  function clearBoard(){for(const g of tiles.values())boardG.remove(g);tiles.clear();for(const L of texCache.values()){L.tex.dispose();L.bump&&L.bump.dispose();L.mat.dispose();L.geo&&L.geo.dispose();L.top.dispose()}texCache.clear();clearLabels();slotMesh.count=0;okRing.count=0;ring.visible=false;ghost.clear();ghostId=null}
  function syncBoard(){
    if(G.seed!==seed){clearBoard();seed=G.seed;center()}
    const fresh=tiles.size>0;let mnx=0,mxx=0,mnz=0,mxz=0;
    for(const p of HB.board.values()){const k=key(p.q,p.r),[x,z]=hx(p.q,p.r);mnx=Math.min(mnx,x);mxx=Math.max(mxx,x);mnz=Math.min(mnz,z);mxz=Math.max(mxz,z);
      if(tiles.has(k))continue;const g=tileGroup(p.tile,p);g.position.set(x,0,z);g.rotation.y=-p.rot*Math.PI/3;boardG.add(g);tiles.set(k,g);
      if(fresh&&!reduceM){g.position.y=.5;drops.push({g,t0:performance.now()})}}
    tgtMin=[mnx-3,mnz-3];tgtMax=[mxx+3,mxz+3];
    const last=HB.lastPlaced();
    if(last){const[x,z]=hx(last.q,last.r);ring.position.set(x,TH+.004,z);ring.material.color.set(last.color);ring.visible=true}else ring.visible=false;
    clearLabels();
    for(const m of HB.markers()){const[x,z]=hx(m.q,m.r);
      if(m.type==='task'){const d=el('div','lb3 wish3',m.txt);if(Art.iconURL){const im=new Image();im.src=Art.iconURL(m.t);im.alt='';im.style.cssText='width:16px;height:16px;border-radius:50%;vertical-align:-4px;margin-right:4px';d.prepend(im)}d.style.borderColor=(Art.TASKCOL||Art.DARKER)[m.t];d.title=m.title;addLabel(d,x,TH+.55,z)}
      else if(m.type==='feat'){const d=el('div','lb3 feat3');for(const f of m.ring){const i=el('i');if(f)i.className='on';d.append(i)}addLabel(d,x,TH+.62,z)}}
  }
  function syncSlots(){const cur=HB.curTile(),dark=HB.dark;let i=0,j=0;const c1=C(dark?'#5a4658':'#fffaf6'),c2=C(dark?'#3a2c40':'#efd0da');
    for(const[,[q,r]]of HB.slots){if(i>=600)break;const[x,z]=hx(q,r),ok=cur&&HB.check(q,r).ok;M4.makeTranslation(x,0,z);slotMesh.setMatrixAt(i,M4);slotMesh.setColorAt(i,ok?c1:c2);i++;if(ok){M4.makeTranslation(x,.024,z);okRing.setMatrixAt(j++,M4)}}
    slotMesh.count=i;okRing.count=j;okRing.instanceMatrix.needsUpdate=true;slotMesh.instanceMatrix.needsUpdate=true;if(slotMesh.instanceColor)slotMesh.instanceColor.needsUpdate=true}
  function syncGhost(t){
    const cur=HB.curTile(),pv=HB.sel||HB.hover,rot=HB.rot;
    if(cur&&ghostId!==G.seed+':'+cur.id){ghost.clear();ghost.add(tileGroup(cur));ghostId=G.seed+':'+cur.id}
    const show=!!(cur&&pv&&HB.slots.has(key(pv[0],pv[1])));ghost.visible=show;badPlate.visible=false;marks.forEach(m=>m.visible=false);ptsEl.hidden=true;
    if(!show)return;const[x,z]=hx(pv[0],pv[1]),ev=HB.check(pv[0],pv[1]),lift=(HB.sel?.34:.26)+(reduceM?0:Math.sin(t/420)*.025);
    ghost.userData.h=pv;ghost.position.set(x,lift,z);
    const tg=-rot*Math.PI/3,tgt=tg+2*Math.PI*Math.round((gAng-tg)/(2*Math.PI));gAng+=(tgt-gAng)*(reduceM?1:.25);ghost.rotation.y=gAng;
    if(!ev.ok){badPlate.position.set(x,.02,z);badPlate.visible=true}
    ev.marks.forEach((m,i)=>{if(!m)return;const a=-60*i*Math.PI/180,s=marks[i];s.material.color.set(MC[m]);s.position.set(x+Math.cos(a)*.78,lift+TH+.06,z+Math.sin(a)*.78);s.visible=true});
    const ptx=ev.ok?HB.preview(pv[0],pv[1]):'';if(ptx){ptsEl.textContent=ptx;ptsEl.hidden=false;V.set(x,lift+TH+.55,z).project(camera);ptsEl.style.transform=`translate(${(V.x+1)/2*innerWidth}px,${(1-V.y)/2*innerHeight}px) translate(-50%,-100%)`}
  }

  /* Vorrat: aktuelles Plättchen auf dem Stapel, in 3D */
  const mc=$('cur3');let M=null;
  try{const r2=new T.WebGLRenderer({canvas:mc,antialias:true,alpha:true});r2.setPixelRatio(Math.min(devicePixelRatio||1,2));r2.toneMapping=T.NeutralToneMapping;
    const s2=new T.Scene(),c2=new T.PerspectiveCamera(30,1,.1,50);c2.position.set(0,3.3,3.1);c2.lookAt(0,-.32,0);
    const l2=new T.DirectionalLight('#fff0dc',2.4);l2.position.set(-2,5,3);s2.add(new T.HemisphereLight('#fff5f7','#c9a3a8',1.9),l2);
    const stack=new T.Group(),top=new T.Group();s2.add(stack,top);const plain=new T.MeshLambertMaterial({color:'#e9dcc6'});
    M={r2,s2,c2,stack,top,plain,key:'',ang:0}}catch(e){M=null}
  function drawMini(){if(!M)return;const cur=G?HB.curTile():null,left=G?HB.stackLeft():0,rot=HB.rot,w=mc.clientWidth|0,h=mc.clientHeight|0;if(!w)return;
    const k=(cur?G.seed+':'+cur.id:'-')+'|'+Math.min(5,Math.max(0,left-1))+'|'+w;
    if(k!==M.key){M.key=k;M.r2.setSize(w,h,false);M.top.clear();M.stack.clear();
      if(cur){M.top.add(tileGroup(cur));const n=Math.min(5,left-1);for(let i=0;i<n;i++){const b=new T.Mesh(tileGeo,[M.plain,sideMat]);b.position.y=-(i+1)*(TH+.025);b.rotation.y=i%2?.08:-.05;M.stack.add(b)}}}
    const tg=-rot*Math.PI/3,tgt=tg+2*Math.PI*Math.round((M.ang-tg)/(2*Math.PI));const moving=Math.abs(tgt-M.ang)>.002;
    if(!moving&&M.drawn===k+rot)return;M.ang+=(tgt-M.ang)*(reduceM?1:.25);M.top.rotation.y=M.ang;M.r2.render(M.s2,M.c2);M.drawn=moving?'':k+rot}

  /* Licht passend zum Hell-/Dunkelmodus */
  let litDark=null;
  function light(){const dark=HB.dark;litDark=dark;hemi.color.set(dark?'#cdbbe0':'#fff5f7');hemi.groundColor.set(dark?'#3a2c40':'#c9a3a8');hemi.intensity=dark?1.25:1.9;sun.color.set(dark?'#ffd2b0':'#fff0dc');sun.intensity=dark?1.5:2.4;ground.material.opacity=dark?.25:.14;sideMat.color.set(dark?'#d8c7b4':'#f1e4d0');bkey=skey=''}

  function resize(){R.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();force=true}
  glc.addEventListener('webglcontextrestored',()=>{force=true;bkey=skey=''});
  addEventListener('resize',()=>{if(on)resize()});

  /* Zeichnet nur, wenn sich etwas geändert hat. Reine Zierde (Blütenblätter, schwebendes Plättchen) läuft mit
     halber Bildrate, Schatten werden nur bei echten Änderungen neu berechnet. Das schont Akku und schwache Geräte. */
  sun.shadow.autoUpdate=false;
  let lastCamK='',lastGhostK='',lastDraw=0,force=true,quality=2,slowN=0,lastT=0,looping=false;
  function lowerQuality(){quality--;slowN=0;if(quality===1)R.setPixelRatio(1);else if(quality===0){R.shadowMap.enabled=false;sun.castShadow=false;propMat.needsUpdate=true;sideMat.needsUpdate=true;for(const L of texCache.values())L.mat.needsUpdate=true}force=true}
  function loop(t){if(!on){looping=false;return}requestAnimationFrame(loop);G=HB.G;const dtRaw=t-lastT;lastT=t;
    if(!G){if(seed!==null){clearBoard();seed=null;bkey=skey='';force=true}if(force){force=false;placeCam();R.render(scene,camera)}return}
    let dirty=force;force=false;
    if(litDark!==HB.dark){light();dirty=true}
    const bk=G.seed+'|'+G.placed.length+'|'+(G.rev||0)+'|'+G.taskDone.length+'|'+G.taskFail.length+'|'+G.blessed.length;if(bk!==bkey){bkey=bk;syncBoard();skey='';dirty=true}
    const cur=HB.curTile(),sk=bk+'|'+HB.rot+'|'+(cur?cur.id:'-')+'|'+G.done+'|'+HB.dark;if(sk!==skey){skey=sk;syncSlots();dirty=true}
    clampT();placeCam();
    const camK=cam3.tx.toFixed(3)+','+cam3.tz.toFixed(3)+','+cam3.dist.toFixed(3)+','+cam3.yaw.toFixed(4)+','+innerWidth+'x'+innerHeight;if(camK!==lastCamK){lastCamK=camK;dirty=true}
    const now=performance.now();if(drops.length)dirty=true;
    drops=drops.filter(d=>{const f=Math.min(1,(now-d.t0)/320);d.g.position.y=.5*(1-f)*(1-f)-(f>.85?Math.sin((f-.85)/.15*Math.PI)*.02:0);if(f>=1)d.g.position.y=0;return f<1});
    const gAng0=gAng;syncGhost(t);
    const ghostK=ghost.visible?ghost.position.x+','+ghost.position.z+','+!!HB.sel+','+(cur?cur.id:''):'';if(ghostK!==lastGhostK||Math.abs(gAng-gAng0)>1e-4){lastGhostK=ghostK;dirty=true}
    const petalsOn=NP>0&&!!HB.settings.petals;if(petalM.visible!==petalsOn){petalM.visible=petalsOn;dirty=true}
    const ambient=(petalsOn||(ghost.visible&&!reduceM))&&!document.querySelector('.ov:not([hidden])');
    if(!dirty&&!(ambient&&t-lastDraw>=30)){drawMini();return}
    // läuft es beim Ziehen dauerhaft zäh, Qualität senken: erst Auflösung, dann Schatten
    if(ptr.size>0&&dirty&&quality>0){if(dtRaw>42&&dtRaw<400)slowN++;else if(dtRaw<28)slowN=Math.max(0,slowN-1);if(slowN>45)lowerQuality()}
    const dt=Math.min(4,(t-lastDraw)/16.7)||1;lastDraw=t;
    if(dirty&&R.shadowMap.enabled){const sd=Math.max(7,Math.min(34,cam3.dist*.95));sun.position.set(cam3.tx-sd*.55,sd*1.3,cam3.tz+sd*.35);sun.target.position.set(cam3.tx,0,cam3.tz);
      const sc=sun.shadow.camera;if(sc.right!==sd){sc.left=sc.bottom=-sd;sc.right=sc.top=sd;sc.near=.5;sc.far=sd*4;sc.updateProjectionMatrix()}sun.shadow.needsUpdate=true}
    if(petalsOn){for(let i=0;i<NP;i++){const q=pet[i];q.y-=q.v*(1+cam3.dist/12)*dt;q.x+=(Math.sin(t/1400+q.w)*.004+.003)*dt;q.a+=.02*dt;
      const sp=cam3.dist*1.1;if(q.y<0||Math.abs(q.x-cam3.tx)>sp||Math.abs(q.z-cam3.tz)>sp){q.y=cam3.dist*.45*(.4+Math.random()*.6);q.x=cam3.tx+(Math.random()-.5)*2*sp;q.z=cam3.tz+(Math.random()-.5)*2*sp}
      E3.set(q.a,q.a*.7,q.w);Q.setFromEuler(E3);M4.compose(V.set(q.x,q.y,q.z),Q,S3.set(1,1,1));petalM.setMatrixAt(i,M4)}
      petalM.instanceMatrix.needsUpdate=true}
    R.render(scene,camera);
    if(dirty)for(const l of labels){V.copy(l.p).project(camera);const vis=V.z<1&&Math.abs(V.x)<1.1&&Math.abs(V.y)<1.1;l.node.style.display=vis?'':'none';if(vis)l.node.style.transform=`translate(${(V.x+1)/2*innerWidth}px,${(1-V.y)/2*innerHeight}px) translate(-50%,-50%)`}
    drawMini();
  }

  /* Eingabe: ziehen verschiebt, zwei Finger zoomen und drehen, Rechtsklick dreht das Plättchen */
  const ptr=new Map();let drag=null,pinch=null;
  glc.addEventListener('pointerdown',e=>{glc.setPointerCapture(e.pointerId);ptr.set(e.pointerId,[e.clientX,e.clientY]);
    if(ptr.size===1)drag={x:e.clientX,y:e.clientY,g:groundAt(e.clientX,e.clientY),moved:false,btn:e.button,yaw:cam3.yaw};
    else if(ptr.size===2){const[a,b]=[...ptr.values()],mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2;pinch={d:Math.hypot(a[0]-b[0],a[1]-b[1]),an:Math.atan2(b[1]-a[1],b[0]-a[0]),dist:cam3.dist,yaw:cam3.yaw,g:groundAt(mx,my)};drag=null}});
  glc.addEventListener('pointermove',e=>{
    if(ptr.has(e.pointerId))ptr.set(e.pointerId,[e.clientX,e.clientY]);
    if(pinch&&ptr.size===2){const[a,b]=[...ptr.values()],mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2,d=Math.hypot(a[0]-b[0],a[1]-b[1]),an=Math.atan2(b[1]-a[1],b[0]-a[0]);
      cam3.dist=Math.max(5,Math.min(40,pinch.dist*pinch.d/Math.max(20,d)));let da=an-pinch.an;da=Math.atan2(Math.sin(da),Math.cos(da));if(Math.abs(da)>.12||pinch.rot){pinch.rot=true;cam3.yaw=pinch.yaw-da}
      placeCam();const g=groundAt(mx,my);if(g&&pinch.g){cam3.tx+=pinch.g[0]-g[0];cam3.tz+=pinch.g[1]-g[1]}return}
    if(drag){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>7)drag.moved=true;
      if(drag.moved){if(drag.btn===2||e.shiftKey){cam3.yaw=drag.yaw-dx*.006}else{placeCam();const g=groundAt(e.clientX,e.clientY);if(g&&drag.g){cam3.tx+=drag.g[0]-g[0];cam3.tz+=drag.g[1]-g[1]}}}}
    else if(e.pointerType==='mouse'&&HB.G){const h=pick(e.clientX,e.clientY);HB.hover=h&&HB.slots.has(key(h[0],h[1]))?h:null;glc.style.cursor=HB.hover?'pointer':'grab'}});
  const endPtr=e=>{const was=drag;ptr.delete(e.pointerId);if(ptr.size<2)pinch=null;
    if(was&&!was.moved&&ptr.size===0&&e.type==='pointerup'){if(was.btn===2)HB.rotate(1);else HB.tap(pick(e.clientX,e.clientY),e.pointerType==='mouse')}
    drag=null};
  glc.addEventListener('pointerup',endPtr);glc.addEventListener('pointercancel',endPtr);glc.addEventListener('contextmenu',e=>e.preventDefault());
  glc.addEventListener('wheel',e=>{e.preventDefault();const g0=groundAt(e.clientX,e.clientY);cam3.dist=Math.max(5,Math.min(40,cam3.dist*Math.exp(e.deltaY*.0012)));placeCam();const g1=groundAt(e.clientX,e.clientY);if(g0&&g1){cam3.tx+=g0[0]-g1[0];cam3.tz+=g0[1]-g1[1]}},{passive:false});
  addEventListener('keydown',e=>{if(!on||!HB.G||e.target.tagName==='INPUT')return;if(e.key==='q'||e.key==='Q')cam3.yaw+=Math.PI/6;if(e.key==='w'||e.key==='W')cam3.yaw-=Math.PI/6;if(e.key==='c'||e.key==='C')center()});

  return{
    show(){on=true;force=true;glc.hidden=false;document.body.classList.add('v3');resize();if(!looping){looping=true;requestAnimationFrame(loop)}},
    hide(){on=false;glc.hidden=true;document.body.classList.remove('v3');lbBox.textContent='';labels.length=0;ptsEl.hidden=true;bkey=skey=''},
    reset(){center()},
    info:()=>({calls:R.info.render.calls,tris:R.info.render.triangles,tex:R.info.memory.textures,geo:R.info.memory.geometries,quality}),
    _proj(q,r){const[x,z]=hx(q,r);V.set(x,TH,z).project(camera);return[(V.x+1)/2*innerWidth,(1-V.y)/2*innerHeight]}
  };
}

(window.HBViews=window.HBViews||{})['3d']=(HB,Art)=>{try{return init3d(T,HB,Art)}catch(e){console.warn('3D nicht verfügbar',e);return null}};
dispatchEvent(new Event('hb-view'));
