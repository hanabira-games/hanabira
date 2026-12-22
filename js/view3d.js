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
  const hemi=new T.HemisphereLight('#eaf1ff','#e7b9a6',1.35),sun=new T.DirectionalLight('#ffe3bd',3.1);scene.fog=new T.Fog('#f6dde2',20,90);
  sun.castShadow=true;const SM=coarse?2048:4096;sun.shadow.mapSize.set(SM,SM);sun.shadow.bias=-.0004;sun.shadow.normalBias=.025;sun.shadow.radius=4;
  scene.add(hemi,sun,sun.target);
  const ground=new T.Mesh(new T.PlaneGeometry(600,600).rotateX(-Math.PI/2),new T.ShadowMaterial({color:'#6a2f45',opacity:.14}));ground.receiveShadow=true;ground.position.y=-.001;scene.add(ground);
  const C=c=>new T.Color(c),aniso=Math.min(8,R.capabilities.getMaxAnisotropy());

  /* Grundformen */
  const HR=1,TH=.2,CAP=HR,TX=coarse?384:512; // Radius 1 = Abstand der Felder: Plättchen liegen lückenlos aneinander
  const shp=new T.Shape();for(let k=0;k<6;k++){const a=(30-60*k)*Math.PI/180,x=Math.cos(a)*CAP,y=-Math.sin(a)*CAP;k?shp.lineTo(x,y):shp.moveTo(x,y)}shp.closePath();
  const tileGeo=new T.ExtrudeGeometry(shp,{depth:TH,bevelEnabled:false,curveSegments:1});
  {const p=tileGeo.attributes.position,uv=tileGeo.attributes.uv;for(let i=0;i<p.count;i++)uv.setXY(i,.5+p.getX(i)/2,.5+p.getY(i)/2)}
  tileGeo.rotateX(-Math.PI/2);
  const sideTex=(()=>{const c=document.createElement('canvas');c.width=512;c.height=128;const g=c.getContext('2d'),r=rng(77),gr=g.createLinearGradient(0,0,0,128);
    gr.addColorStop(0,'#8c7a55');gr.addColorStop(.1,'#a98862');gr.addColorStop(.45,'#c9a67c');gr.addColorStop(1,'#e2c9a4');g.fillStyle=gr;g.fillRect(0,0,512,128);
    for(let i=0;i<7;i++){g.strokeStyle=`rgba(110,80,55,${.12+r()*.16})`;g.lineWidth=1+r()*2.5;g.beginPath();const y=14+i*16+r()*8;for(let x=0;x<=512;x+=32)g.lineTo(x,y+Math.sin(x/512*Math.PI*2*(1+i%3))*4);g.stroke()}
    for(let i=0;i<160;i++){g.fillStyle=r()<.5?'rgba(255,245,225,.35)':'rgba(90,65,45,.3)';g.beginPath();g.ellipse(r()*512,10+r()*118,1+r()*3.5,1+r()*2,r()*3,0,7);g.fill()}
    g.fillStyle='rgba(95,120,60,.55)';for(let x=0;x<512;x+=3){g.fillRect(x,0,3,3+r()*5)}
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=T.RepeatWrapping;t.anisotropy=aniso;return t})();
  const sideMat=new T.MeshLambertMaterial({color:'#ffffff',map:sideTex}),sidePlain=new T.MeshLambertMaterial({color:'#e9d6b8'}),propMat=new T.MeshLambertMaterial({vertexColors:true});
  /* Wind: Ecken mit Gewicht sw (Bäume, Reis, Schilf, Fahnen) wiegen sich, je höher über dem Boden desto mehr */
  const uTime={value:0};
  propMat.onBeforeCompile=sh=>{sh.uniforms.uTime=uTime;sh.vertexShader='attribute float sw;uniform float uTime;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    if(sw>0.){float hh=max(0.,transformed.y-.2);vec4 wp=modelMatrix*vec4(transformed,1.);float ph=uTime*1.5+wp.x*.7+wp.z*.9;transformed.x+=sw*hh*(sin(ph)*.16+sin(ph*2.3+1.)*.05);transformed.z+=sw*hh*cos(ph*.83)*.09;}`)};
  /* Puderschnee (Weihnachts-Modus): nach oben zeigende Flächen werden fleckig weiß überpudert, Hänge und Unterseiten behalten ihre Farbe.
     Wird erst eingeschaltet, wenn der Schnee gewünscht ist; danach regelt nur noch die Stärke uSnow (0 = aus). */
  const uSnow={value:0},uSnowK={value:5};
  function snowify(m){if(!m||m.userData.snow!==undefined)return;m.userData.snow=0;
    if(!(m.isMeshStandardMaterial||m.isMeshLambertMaterial||m.isMeshPhongMaterial)||(m.transparent&&!m.userData.snowT)||m.userData.noSnow)return;
    m.userData.snow=1;const prev=m.onBeforeCompile,pk=m.customProgramCacheKey();
    m.onBeforeCompile=(sh,r)=>{prev.call(m,sh,r);sh.uniforms.uSnow=uSnow;sh.uniforms.uSnowK=uSnowK;
      sh.vertexShader='varying vec3 vSnP;\n'+sh.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvec4 snW=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nsnW=instanceMatrix*snW;\n#endif\nsnW=modelMatrix*snW;vSnP=snW.xyz;');
      sh.fragmentShader=`uniform float uSnow,uSnowK;varying vec3 vSnP;float snA=0.;
float snH(vec2 p){p=mod(p,289.);return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float snN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(snH(i),snH(i+vec2(1.,0.)),f.x),mix(snH(i+vec2(0.,1.)),snH(i+vec2(1.,1.)),f.x),f.y);}
`+sh.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
if(uSnow>0.){vec3 snN0=inverseTransformDirection(normal,viewMatrix);vec3 snG=normalize(cross(dFdx(vSnP),dFdy(vSnP)));if(dot(snG,cameraPosition-vSnP)<0.)snG=-snG;/* Flächennormale zur Kamera: auch bei verdrehten Normalen (Dächer) zählt die sichtbare Oberseite */
  float up=clamp(max(snN0.y,snG.y),0.,1.);vec2 sp=vSnP.xz*uSnowK+vec2(vSnP.y*uSnowK*.6);
  float sn=snN(sp)*.6+snN(sp*3.3+5.7)*.4,wat=smoothstep(.12,.3,diffuseColor.b-diffuseColor.r);
  float sv=smoothstep(.35,.85,up)*(.3+.7*smoothstep(.42,.72,sn+up*.1-.05))*(1.-wat*.85);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.93,.95,.99),sv*uSnow*.74);snA=sv*uSnow;}`).replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(.82,.88,1.)*snA*.08;')};
    m.customProgramCacheKey=()=>pk+'|snow';m.needsUpdate=true}
  function snowAll(root){root.traverse(o=>{const ms=o.material;if(Array.isArray(ms))ms.forEach(snowify);else if(ms)snowify(ms)})}
  const smokeMat=new T.MeshLambertMaterial({color:'#ffffff',transparent:true,opacity:.55,depthWrite:false});
  const ni=g=>{const x=g.index?g.toNonIndexed():g;x.deleteAttribute('uv');x.computeVertexNormals();return x};
  const roofShape=new T.Shape();roofShape.moveTo(-.5,0);roofShape.lineTo(.5,0);roofShape.lineTo(0,1);roofShape.closePath();
  const G3={cyl:ni(new T.CylinderGeometry(.5,.5,1,6).translate(0,.5,0)),trunk:ni(new T.CylinderGeometry(.35,.5,1,5).translate(0,.5,0)),
    blob:ni(new T.IcosahedronGeometry(1,0)),box:ni(new T.BoxGeometry(1,1,1).translate(0,.5,0)),pyr:ni(new T.ConeGeometry(.7072,1,4,1).rotateY(Math.PI/4).translate(0,.5,0)),
    gable:ni(new T.ExtrudeGeometry(roofShape,{depth:1,bevelEnabled:false}).translate(0,0,-.5)),stone:ni(new T.DodecahedronGeometry(1,0)),disc:ni(new T.CylinderGeometry(1,1,1,12).translate(0,.5,0)),
    ball:ni(new T.IcosahedronGeometry(1,1))};
  const M4=new T.Matrix4(),Q=new T.Quaternion(),E3=new T.Euler(),V=new T.Vector3(),S3=new T.Vector3();
  const mat=(x,y,z,sx,sy,sz,ry=0,rx=0,rz=0)=>{E3.set(rx,ry,rz);Q.setFromEuler(E3);return M4.clone().compose(V.set(x,y,z),Q,S3.set(sx,sy,sz))};
  function merge(parts){let n=0;for(const p of parts)n+=p[0].attributes.position.count;
    const pos=new Float32Array(n*3),nor=new Float32Array(n*3),col=new Float32Array(n*3),sw=new Float32Array(n);let o=0;const nm=new T.Matrix3();
    for(const[g,c,m,w]of parts){const P=g.attributes.position,N=g.attributes.normal;nm.getNormalMatrix(m);
      for(let i=0;i<P.count;i++,o++){V.fromBufferAttribute(P,i).applyMatrix4(m);pos.set([V.x,V.y,V.z],o*3);V.fromBufferAttribute(N,i).applyMatrix3(nm).normalize();nor.set([V.x,V.y,V.z],o*3);col.set([c.r,c.g,c.b],o*3);sw[o]=w||0}}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(nor,3));g.setAttribute('color',new T.BufferAttribute(col,3));g.setAttribute('sw',new T.BufferAttribute(sw,1));return g}
  const PINK=['#f7c9d6','#f1a7bf','#ec8fae','#fbe2ea','#f4b8ca'].map(C),ROOF=['#4b5368','#5a5f74','#40485c'].map(C);
  const cl={trunk:C('#6b4a3f'),wall:C('#f6efe2'),wood:C('#6b4a3f'),thatch:C('#9a7650'),red:C('#c8423a'),black:C('#2f2a2e'),stone:C('#a19d97'),stoneD:C('#8b8a86'),moss:C('#7f9a55'),light:C('#ffd877'),gravel:C('#e4dccb'),blue:C('#3f5a8a'),lamp:C('#e0533f'),tea:C('#7a5a3a'),white:C('#fff6f8'),pstone:C('#ece5d3'),bush:['#8fb86a','#a5c77a','#7aa65c'].map(C),reed:C('#5f8a4a'),lily:C('#5f9a4e'),koi:C('#ee8a3c'),pine:C('#4f7a4a'),gold:C('#d9a23a'),skin:C('#f0d2b0'),straw:C('#d8bd7a'),pinkc:C('#e2789a'),dark:C('#3a3f52'),rice:C('#7fa046'),riceD:C('#6a8f3a'),grain:C('#e6cf7a')};
  const HERO=new Set(['shrine','pagode','teehaus','matsuri','steg','hanami','ernte','burg','pilger','boot','moench','bridge','burgstadt','hirsch','dorftor','gaertnerin','bauernhof','hokora','bluetentunnel','huegel','wolke']),i3=v=>Math.round(v*100)%2;
  function props(parts,o){const r=rng(hs(o.s||o.t)),x=o.x,z=o.y,y=TH+(o.dy||0);
    if(o.t==='bush'){const n=2+Math.floor(r()*2);for(let i=0;i<n;i++){const rr=.035+r()*.03;parts.push([G3.blob,r()<.3?PINK[Math.floor(r()*5)]:cl.bush[Math.floor(r()*3)],mat(x+(r()-.5)*.07,y+rr*.6,z+(r()-.5)*.07,rr,rr*.8,rr,r()*3,r()*3)])}return}
    if(o.t==='tuft'){for(let i=0;i<4;i++)parts.push([G3.pyr,cl.bush[i%3],mat(x+(r()-.5)*.04,y,z+(r()-.5)*.04,.012,.04+r()*.03,.012,r()*3,(r()-.5)*.6,(r()-.5)*.6)]);if(r()<.5)parts.push([G3.blob,r()<.5?cl.white:PINK[1],mat(x+(r()-.5)*.05,y+.03,z+(r()-.5)*.05,.011,.011,.011)]);return}
    if(o.t==='reed'){for(let i=0;i<4;i++){const h=.09+r()*.07,px=x+(r()-.5)*.04,pz=z+(r()-.5)*.04;parts.push([G3.pyr,cl.reed,mat(px,y-.01,pz,.009,h,.009,0,(r()-.5)*.3,(r()-.5)*.3)]);if(i<2)parts.push([G3.cyl,cl.trunk,mat(px,y-.01+h*.72,pz,.012,.03,.012)])}return}
    if(o.t==='lily'){const wy=TH-.034,a=r()*7;parts.push([G3.disc,cl.lily,mat(x,wy,z,.03+r()*.012,.003,.03+r()*.012,a)]);if(r()<.5){parts.push([G3.blob,PINK[1],mat(x,wy+.012,z,.014,.01,.014,a)]);parts.push([G3.blob,cl.white,mat(x,wy+.018,z,.007,.007,.007)])}return}
    if(o.t==='koi'){const wy=TH-.04,a=r()*7,c=r()<.6?cl.koi:cl.white,c2=c===cl.koi?cl.white:cl.koi;parts.push([G3.blob,c,mat(x,wy,z,.042,.01,.016,a)]);parts.push([G3.blob,c2,mat(x+Math.cos(a)*.012,wy+.004,z-Math.sin(a)*.012,.014,.006,.01,a)]);parts.push([G3.pyr,c,mat(x-Math.cos(a)*.048,wy,z+Math.sin(a)*.048,.026,.006,.02,a,0,Math.PI/2)]);return}
    if(o.t==='pine'){parts.push([G3.trunk,cl.trunk,mat(x,y,z,.03,.16,.03,0,.25,.1)]);for(const[dx,dy,dz,rr]of[[.02,.15,.03,.06],[-.05,.12,-.01,.045],[.06,.2,.05,.04],[.0,.22,.0,.035]])parts.push([G3.blob,cl.pine,mat(x+dx,y+dy,z+dz,rr,rr*.45,rr,r()*3)]);return}
    if(o.t==='well'){parts.push([G3.disc,cl.stone,mat(x,y,z,.04,.035,.04)]);parts.push([G3.disc,cl.black,mat(x,y+.031,z,.028,.006,.028)]);for(const sx of[-.036,.036])parts.push([G3.cyl,cl.wood,mat(x+sx,y,z,.008,.1,.008)]);parts.push([G3.gable,cl.thatch,mat(x,y+.095,z,.07,.035,.11,Math.PI/2)]);return}
    if(o.t==='stone'){parts.push([G3.ball,cl.moss,mat(x,y-.012,z,.1+r()*.03,.03,.08+r()*.02,r()*3)]);parts.push([G3.stone,cl.stoneD,mat(x+.05,y+.02,z+.03,.03,.05+r()*.03,.028,r()*3)]);parts.push([G3.stone,cl.stone,mat(x-.055,y+.008,z-.02,.026,.016,.03,r()*3)])}
    if(o.t==='curio'){const k=o.k,B=(g,c,lx,ly,lz,sx,sy,sz,ry=0,rx=0,rz=0,w)=>parts.push([g,c,mat(x+lx,y+ly,z+lz,sx,sy,sz,ry,rx,rz),w]);
      if(k==='jizo'){const n=1+Math.floor(r()*3);for(let i=0;i<n;i++){const lx=(i-(n-1)/2)*.06;B(G3.cyl,cl.stone,lx,0,0,.036,.07,.03);B(G3.ball,cl.stone,lx,.085,0,.02,.02,.02);B(G3.box,cl.red,lx,.045,.014,.034,.022,.006);B(G3.box,cl.stoneD,lx,-.004,0,.05,.01,.045)}}
      else if(k==='mushroom'){for(let i=0;i<4;i++){const lx=(r()-.5)*.1,lz=(r()-.5)*.1,h=.018+r()*.02;B(G3.cyl,cl.white,lx,0,lz,.008,h,.008);B(G3.ball,i%2?cl.red:cl.thatch,lx,h,lz,.017,.01,.017)}B(G3.stone,cl.thatch,.02,.005,-.03,.07,.018,.025,r()*3)}
      else if(k==='picnic'){B(G3.box,i3(x)?cl.pinkc:cl.blue,0,.002,0,.14,.005,.1,r()*3);B(G3.box,cl.thatch,.02,.007,0,.035,.025,.028);B(G3.cyl,cl.white,-.03,.007,.02,.012,.02,.012);B(G3.ball,PINK[1],-.035,.012,-.02,.012,.008,.012)}
      else if(k==='bench'){const a=r()*3;B(G3.box,cl.wood,0,.03,0,.12,.01,.04,a);B(G3.box,cl.wood,0,0,0,.1,.03,.012,a);B(G3.cyl,cl.wood,.08,0,.06,.008,.16,.008);B(G3.ball,cl.lamp,.08,.15,.06,.02,.026,.02)}
      else if(k==='stall'){const a=Math.atan2(z,x)+Math.PI/2;const L=(lx,lz)=>[lx*Math.cos(a)+lz*Math.sin(a),-lx*Math.sin(a)+lz*Math.cos(a)],Bq=(g,c,lx,ly,lz,sx,sy,sz)=>{const[px,pz]=L(lx,lz);B(g,c,px,ly,pz,sx,sy,sz,a)};
        Bq(G3.box,cl.wood,0,0,0,.16,.05,.08);for(const sx of[-.075,.075])for(const sz of[-.035,.035])Bq(G3.cyl,cl.wood,sx,0,sz,.008,.13,.008);for(let i=0;i<5;i++)Bq(G3.box,i%2?cl.white:cl.red,-.08+i*.04,.125,0,.04,.008,.12);
        for(let i=0;i<4;i++)Bq(G3.ball,[cl.koi,cl.red,cl.grain,cl.lily][i],-.055+i*.037,.055,.01,.014,.012,.014);Bq(G3.box,cl.straw,.12,0,.02,.04,.03,.04)}
      else if(k==='laundry'){const a=r()*3,ca=Math.cos(a),sa=Math.sin(a);for(const f of[-1,1])B(G3.cyl,cl.wood,f*.11*ca,0,-f*.11*sa,.009,.15,.009);B(G3.box,cl.wood,0,.14,0,.22,.005,.005,a);
        for(let i=0;i<4;i++){const u=-.075+i*.05;B(G3.box,[cl.white,cl.blue,cl.pinkc,cl.white][i],u*ca,.075,-u*sa,.04,.062,.004,a,0,0,.45)}}
      else if(k==='koinobori'){B(G3.cyl,cl.wood,0,0,0,.012,.5,.012);B(G3.ball,cl.gold,0,.5,0,.014,.014,.014);[cl.black,cl.red,cl.blue].forEach((c,i)=>{const yy=.42-i*.075,l=.13-i*.02;B(G3.blob,c,l*.55,yy,0,l*.55,.022,.016,0,0,-.12,.55);B(G3.ball,cl.white,.03,yy+.004,0,.012,.012,.017,0,0,0,.55);B(G3.pyr,c,l*1.1,yy-.008,0,.03,.045,.012,0,0,Math.PI/2,.55)})}
      else if(k==='cart'){const a=r()*3;B(G3.box,cl.wood,0,.035,0,.13,.012,.08,a);B(G3.box,cl.grain,0,.047,0,.1,.04,.06,a);for(const f of[-1,1])B(G3.disc,cl.tea,f*.045*Math.sin(a),.035,f*.045*Math.cos(a),.035,.01,.035,a,Math.PI/2)}
      else if(k==='scarecrow'){B(G3.cyl,cl.wood,0,0,0,.01,.2,.01);B(G3.box,cl.wood,0,.12,0,.16,.01,.01,r()*3,0,0,.3);B(G3.box,cl.blue,0,.07,0,.05,.06,.02,0,0,0,.3);B(G3.ball,cl.skin,0,.165,0,.022,.022,.022,0,0,0,.3);B(G3.pyr,cl.straw,0,.178,0,.085,.03,.085,0,0,0,.3)}
      else if(k==='fountain'){B(G3.stone,cl.stoneD,0,.02,0,.06,.035,.05,r()*3);B(G3.disc,cl.lily,0,.05,0,.03,.004,.03);B(G3.disc,C('#7cc0dc'),0,.052,0,.024,.004,.024);for(const f of[-1,1])B(G3.cyl,cl.reed,.07,0,f*.02,.01,.11,.01);B(G3.cyl,C('#8fb86a'),.03,.09,0,.014,.11,.014,0,0,1.25);B(G3.cyl,C('#8fb86a'),.1,0,-.05,.012,.2,.012);B(G3.cyl,C('#7aa65c'),.12,0,-.07,.012,.26,.012,0,0,0,.25)}
      else if(k==='toro'){B(G3.box,cl.stoneD,0,0,0,.07,.02,.07);B(G3.cyl,cl.stone,0,.02,0,.028,.08,.028);B(G3.box,cl.stone,0,.1,0,.06,.012,.06);B(G3.box,cl.light,0,.112,0,.04,.035,.04);B(G3.pyr,cl.stoneD,0,.147,0,.1,.04,.1);B(G3.ball,cl.stone,0,.19,0,.012,.014,.012)}
      else if(k==='signpost'){B(G3.cyl,cl.wood,0,0,0,.01,.15,.01);B(G3.box,cl.thatch,.03,.12,0,.08,.025,.008,r());B(G3.box,cl.thatch,-.025,.09,0,.07,.022,.008,r()+2)}
      return}
    if(o.t==='pstone'){const b=o.big?1.35:1;parts.push([G3.stone,cl.pstone,mat(x,y+.006,z,.062*b,.022*b,.044*b,r()*3)]);return}
    if(o.t==='rice'){for(let i=0;i<5;i++){const a=r()*7,d=r()*.03;parts.push([G3.pyr,i%2?cl.rice:cl.riceD,mat(x+Math.cos(a)*d,y,z+Math.sin(a)*d,.014,.07+r()*.04,.014,r()*3,(r()-.5)*.5,(r()-.5)*.5)])}
      parts.push([G3.blob,cl.grain,mat(x+(r()-.5)*.03,y+.085,z+(r()-.5)*.03,.012,.018,.012)]);return}
    if(o.t==='tree'){const big=r()<.18,s=(.85+r()*.35)*(big?1.45:1),lean=(r()-.5)*.3,th=.2*s;parts.push([G3.trunk,cl.trunk,mat(x,y,z,.05*s,th,.05*s,0,lean*.5,lean)]);
      const ba=r()*7;for(let i=0;i<2;i++){const a=ba+i*2.6;parts.push([G3.trunk,cl.trunk,mat(x-lean*.12,y+th*.68,z,.02*s,.085*s,.02*s,-a,0,.7)])}
      const n=7+Math.floor(r()*4),cx=x-lean*th*.9,cy=y+th;for(let i=0;i<n;i++){const a=r()*7,d=Math.sqrt(r())*.1*s,up=r(),rr=(.05+r()*.04)*s*(1-up*.3);
        parts.push([G3.blob,PINK[up>.7?3:Math.floor(r()*PINK.length)],mat(cx+Math.cos(a)*d,cy+(.0+up*.11)*s,z+Math.sin(a)*d,rr,rr*.8,rr,r()*3,r()*3)])}
      for(let i=0;i<3;i++)parts.push([G3.blob,PINK[(i+3)%5],mat(x+(r()-.5)*.26*s,y+.004,z+(r()-.5)*.26*s,.022,.004,.016,r()*3)])}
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
    else if(o.t==='banner'){const fc=C({S:'#e2789a',R:'#e3ad3c',D:'#c8423a'}[o.c]||'#e2789a');const S=1.5;parts.push([G3.cyl,cl.black,mat(x,y,z,.014*S,.36*S,.014*S)]);parts.push([G3.box,cl.black,mat(x+.05*S,y+.355*S,z,.11*S,.008*S,.008*S)]);
      parts.push([G3.box,fc,mat(x+.05*S,y+.17*S,z,.095*S,.18*S,.01*S)]);parts.push([G3.ball,cl.white,mat(x+.05*S,y+.29*S,z+.006*S,.018*S,.018*S,.006*S)])}
    else if(o.t==='heart'){parts.push([G3.disc,cl.gravel,mat(0,y-.004,0,.3,.008,.3)]);parts.push([G3.cyl,cl.stone,mat(0,y,0,.09,.1,.09)]);
      const hy=y+.3;parts.push([G3.box,cl.red,mat(0,hy-.105,0,.15,.15,.07,0,0,Math.PI/4)]);for(const sx of[-.075,.075])parts.push([G3.ball,cl.red,mat(sx,hy+.055,0,.088,.088,.045)])}
    else if(o.t==='drache'){/* Pappmaché-Tanzdrache: kantige Segmente, großer Kopf mit offenem Maul, Hörnern, Augen, Mähne und Bart */
      const gold=C('#d9a23a'),orange=C('#e86a1c'),n=11,P=u=>[-.52+u*.66,y+.07+Math.abs(Math.sin(u*Math.PI*2.2+1))*.11+u*.08,Math.sin(u*Math.PI*2.2)*.16];
      for(let i=0;i<n;i++){const u=i/(n-1),[px,py,pz]=P(u),rr=.045+Math.sin(Math.min(1,u*1.3)*Math.PI*.6)*.04,[qx,,qz]=P(Math.min(1,u+.05)),[ax,,az]=P(Math.max(0,u-.05)),ry=-Math.atan2(qz-az,qx-ax);
        parts.push([G3.blob,[cl.red,orange,gold][i%3],mat(px,py,pz,rr*1.3,rr,rr,ry)]);parts.push([G3.blob,gold,mat(px,py-rr*.4,pz,rr*1.05,rr*.7,rr*.85,ry)]);
        if(i>0&&i<n-1)parts.push([G3.pyr,i%2?gold:cl.red,mat(px,py+rr*.75,pz,.03,.07,.012,ry,0,.45)])}
      for(const s of[-1,0,1])parts.push([G3.pyr,s?orange:cl.red,mat(-.54,P(0)[1],P(0)[2],.035,.1,.012,0,s*.6,1.6)]);// Schwanzflamme
      /* Kopf wie im Atmosphäre-Modus: aus Querschnitten gezogene, geschlossene Form (Schädel mit Schnauze, eigener Unterkiefer), dahinter ein Blattkragen */
      const[hx,hy,hz]=P(1),[bx,,bz]=P(.94),amber=C('#f0a02c'),beard=C('#f7e6a8'),maw=C('#8a2630'),X4=()=>new T.Matrix4(),V3=(a,b,c)=>new T.Vector3(a,b,c),hs=.135;
      const HM=X4().makeTranslation(hx+.035,hy+.03,hz).multiply(X4().makeRotationY(-Math.atan2(hz-bz,hx-bx))).multiply(X4().makeRotationZ(.14)).multiply(X4().makeScale(hs,hs,hs)),JM=HM.clone().multiply(X4().makeTranslation(-.1,-.1,0)).multiply(X4().makeRotationZ(-.46));
      const loft=(S,n=10,p=.75)=>{const R=S.map(([x,w,yT,yB])=>{const a=[];for(let j=0;j<n;j++){const th=j/n*6.2832,c=Math.cos(th),s=Math.sin(th);a.push([x,(yT+yB)/2+(yT-yB)/2*Math.sign(s)*Math.pow(Math.abs(s),p),w*Math.sign(c)*Math.pow(Math.abs(c),p)])}return a}),v=[],Tr=(a,b,c)=>v.push(...a,...b,...c),L=S.length-1;
        for(let i=0;i<L;i++)for(let j=0;j<n;j++){const a=R[i][j],b=R[i+1][j],c=R[i+1][(j+1)%n],d=R[i][(j+1)%n];Tr(a,b,c);Tr(a,c,d)}
        const c0=[S[0][0],(S[0][2]+S[0][3])/2,0],c1=[S[L][0],(S[L][2]+S[L][3])/2,0];for(let j=0;j<n;j++){Tr(c0,R[0][j],R[0][(j+1)%n]);Tr(c1,R[L][(j+1)%n],R[L][j])}
        const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.computeVertexNormals();return g};
      const leafG=(()=>{const g=new T.OctahedronGeometry(1,0),p=g.attributes.position;for(let i=0;i<p.count;i++){const yy=p.getY(i);p.setY(i,(yy>0?yy*.7:yy*.3)+.3)}return ni(g)})();
      /* dir: Grundkörper (Fuß im Ursprung, Höhe 1 nach oben) von b aus in Richtung d legen; n = Richtung der flachen Seite */
      const dir=(M,g,c,b,d,len,wid,th=1,n=V3(1,0,0))=>{d=d.clone().normalize();if(Math.abs(n.dot(d))>.95)n=V3(0,0,1);const nn=n.clone().addScaledVector(d,-n.dot(d)).normalize(),w=new T.Vector3().crossVectors(d,nn);parts.push([g,c,M.clone().multiply(X4().makeBasis(w.multiplyScalar(wid),d.multiplyScalar(len),nn.multiplyScalar(wid*th)).setPosition(b))])};
      const put=(M,g,c,x,yy,z,sx,sy=sx,sz=sx,rx=0)=>parts.push([g,c,M.clone().multiply(mat(x,yy,z,sx,sy,sz,0,rx))]),at=(S,x,c)=>{let i=0;while(i<S.length-2&&S[i+1][0]<x)i++;const f=Math.max(0,Math.min(1,(x-S[i][0])/(S[i+1][0]-S[i][0])));return S[i][c]+(S[i+1][c]-S[i][c])*f};
      const SK=[[-.6,.44,.5,-.3],[-.32,.56,.74,-.2],[0,.6,.86,-.06],[.28,.52,.66,0],[.58,.38,.42,.05],[.98,.35,.4,.1],[1.3,.41,.52,.17],[1.52,.27,.44,.26]],JW=[[-.05,.4,.02,-.24],[.5,.39,0,-.24],[1,.31,.02,-.19],[1.3,.19,.07,-.07]],I4=X4();
      for(let j=0;j<9;j++){const a=(j-4)/4*2.4,c=Math.cos(a),s=Math.sin(a);dir(HM,leafG,j%2?orange:cl.red,V3(-.5,.2+c*.36,s*.42),V3(-.5,c,s),1,.34,.25)}// Kragen
      for(let j=0;j<8;j++){const a=(j-3.5)/4*2.4,c=Math.cos(a),s=Math.sin(a);dir(HM,leafG,amber,V3(-.72,.18+c*.34,s*.4),V3(-.75,c,s),.82,.3,.25)}
      parts.push([loft(SK),amber,HM]);parts.push([loft(SK.slice(3).map(([x,w,,yB])=>[x,w*1.04,yB+.03,yB-.06])),cl.red,HM]);put(HM,G3.blob,maw,.15,-.02,0,.44,.27,.34);// Schädel, rote Lippe, Rachen
      for(const s of[-1,1]){put(HM,G3.ball,cl.white,.2,.58,s*.46,.21);put(HM,G3.ball,cl.black,.35,.6,s*.56,.1);put(HM,G3.blob,cl.red,.14,.76,s*.42,.28,.12,.25,-s*.35);// Auge, Brauenwulst
        put(HM,G3.blob,orange,1.4,.5,s*.19,.15);// Nüstern
        const h0=V3(-.12,.72,s*.26),d1=V3(-.45,1,s*.35).normalize(),h1=h0.clone().addScaledVector(d1,.6);dir(HM,G3.cyl,gold,h0,d1,.66,.17);dir(HM,G3.pyr,gold,h1,V3(-1,.5,s*.25),.62,.13);dir(HM,G3.pyr,gold,h1,V3(.35,1,s*.3),.38,.1);// Geweih
        dir(HM,leafG,amber,V3(-.22,.42,s*.5),V3(-.5,.45,s),.72,.2,.3,V3(.3,1,0));// Ohr
        const w0=V3(1.22,.3,s*.38),dw=V3(.55,.15,s).normalize(),w1=w0.clone().addScaledVector(dw,.6);dir(HM,G3.cyl,gold,w0,dw,.62,.055);dir(HM,G3.pyr,gold,w1,V3(-.45,-.35,s*.7),.7,.05);// Barteln
        for(let j=0;j<4;j++){const x=.55+j*.25;dir(HM,G3.pyr,cl.white,V3(x,at(SK,x,3)-.04,s*at(SK,x,1)*.84),V3(.12,-1,0),j===3?.32:.2,j===3?.13:.1)}
        for(let j=0;j<3;j++){const x=.45+j*.28;dir(JM,G3.pyr,cl.white,V3(x,at(JW,x,2)+.05,s*at(JW,x,1)*.84),V3(.12,1,0),j===2?.28:.18,j===2?.12:.1)}
        for(let j=0;j<4;j++){const x=.05+j*.3;dir(JM,leafG,j%2?beard:amber,V3(x,at(JW,x,3)+.04,s*at(JW,x,1)*.55),V3(-.55,-1,s*.2),.36+(j%2)*.12,.09,.5,V3(0,0,1))}}
      parts.push([loft(JW),amber,JM]);parts.push([loft(JW.map(([x,w,yT])=>[x,w*1.04,yT+.06,yT-.03])),cl.red,JM]);parts.push([loft([[.15,.17,.1,.03],[.6,.2,.12,.05],[.95,.15,.2,.1],[1.12,.08,.3,.24]],8),cl.red,JM]);put(JM,G3.ball,cl.light,.78,.3,0,.16);// Unterkiefer, Lippe, Zunge, Perle
      for(let j=0;j<3;j++)dir(JM,leafG,j===1?beard:amber,V3(1.1,-.06,(j-1)*.09),V3(-.3,-1,(j-1)*.2),.6-Math.abs(j-1)*.14,.1,.5,V3(0,0,1))}// Bart
    else if(o.t==='stone'){parts.push([G3.disc,cl.gravel,mat(x,y-.004,z,.1,.006,.1)]);parts.push([G3.stone,cl.stone,mat(x,y+.025,z,.055,.04,.045,r()*3,.2)]);
      parts.push([G3.stone,cl.stoneD,mat(x+.05,y+.012,z+.03,.028,.022,.025,r()*3)]);parts.push([G3.blob,cl.moss,mat(x-.04,y+.004,z+.04,.035,.012,.03)])}
    else if(o.t==='bonsai'){if(!o.nd)parts.push([G3.disc,cl.gravel,mat(x,y-.004,z,.2,.006,.2)]);parts.push([G3.box,C('#8a5a3c'),mat(x,y,z,.11,.045,.08)]);parts.push([G3.trunk,cl.trunk,mat(x,y+.045,z,.026,.1,.026,0,.5,.35)]);
      for(const[dx,dy,dz,rr]of[[-.045,.12,0,.055],[.045,.16,.02,.05],[0,.19,-.02,.04]])parts.push([G3.blob,cl.pine,mat(x+dx,y+dy,z+dz,rr,rr*.5,rr,r()*3)])}
    else if(o.t==='lantern'){parts.push([G3.box,cl.stone,mat(x,y,z,.055,.018,.055)]);parts.push([G3.cyl,cl.stone,mat(x,y+.018,z,.022,.06,.022)]);
      parts.push([G3.box,cl.light,mat(x,y+.078,z,.042,.035,.042)]);parts.push([G3.pyr,cl.stoneD,mat(x,y+.113,z,.075,.035,.075)])}
    else if(HERO.has(o.t)){const ry=(o.a||0),cr=Math.cos(ry),sr=Math.sin(ry),P2=(lx,lz)=>[lx*cr+lz*sr,-lx*sr+lz*cr];
      const B=(g,c,lx,ly,lz,sx,sy,sz,r2=0,rx=0,rz=0)=>{const[px,pz]=P2(lx,lz);parts.push([g,c,mat(px,y+ly,pz,sx,sy,sz,ry+r2,rx,rz)])};
      const person=(lx,lz,c,hat)=>{B(G3.cyl,c,lx,0,lz,.034,.06,.034);B(G3.ball,cl.skin,lx,.075,lz,.017,.017,.017);if(hat)B(G3.pyr,cl.straw,lx,.085,lz,.06,.022,.06)};
      const sign=fc=>{B(G3.cyl,cl.wood,.3,0,.26,.012,.16,.012);B(G3.box,cl.black,.3,.16,.26,.13,.07,.012);B(G3.box,fc,.3,.18,.267,.06,.03,.004)};
      if(o.t==='shrine'){B(G3.disc,cl.gravel,0,-.004,.02,.34,.006,.3);B(G3.box,cl.stone,0,0,.16,.3,.014,.07);B(G3.box,cl.stone,0,0,.22,.34,.008,.06);
        for(const sx of[-.14,.14]){B(G3.cyl,cl.red,sx,0,.06,.03,.32,.03);B(G3.box,cl.black,sx,0,.06,.045,.02,.045)}
        B(G3.box,cl.red,0,.235,.06,.36,.024,.024);B(G3.box,cl.red,0,.29,.06,.38,.026,.032);B(G3.box,cl.black,0,.316,.06,.46,.024,.05);B(G3.box,cl.black,-.22,.322,.06,.06,.024,.05,0,0,.35);B(G3.box,cl.black,.22,.322,.06,.06,.024,.05,0,0,-.35);
        B(G3.box,cl.white,0,.2,.06,.3,.012,.012);for(const sx of[-.08,0,.08])B(G3.box,cl.white,sx,.165,.06,.022,.035,.004);
        B(G3.box,cl.stoneD,0,0,-.22,.3,.02,.24);B(G3.box,cl.stone,0,.02,-.22,.25,.02,.2);B(G3.box,cl.stone,0,0,-.085,.12,.02,.05);B(G3.box,cl.wall,0,.04,-.22,.16,.11,.13);for(const sx of[-.09,.09])for(const sz of[-.295,-.145])B(G3.cyl,cl.red,sx,.04,sz,.016,.11,.016);
        B(G3.box,cl.wood,0,.04,-.153,.07,.085,.004);B(G3.box,cl.gold,0,.04,-.15,.006,.085,.004);B(G3.box,cl.white,0,.135,-.14,.17,.01,.01);for(const sx of[-.05,0,.05])B(G3.box,cl.white,sx,.108,-.139,.016,.028,.003);
        B(G3.box,cl.red,0,.15,-.22,.2,.012,.17);B(G3.pyr,cl.dark,0,.162,-.22,.3,.055,.27);B(G3.box,cl.red,0,.21,-.22,.09,.03,.08);B(G3.pyr,cl.dark,0,.24,-.22,.19,.075,.17);B(G3.ball,cl.gold,0,.318,-.22,.013,.018,.013);
        B(G3.box,cl.wood,0,.04,-.12,.07,.035,.035);for(const sx of[-.17,.17]){B(G3.box,cl.stone,sx,0,-.09,.05,.016,.05);B(G3.cyl,cl.stone,sx,.016,-.09,.02,.05,.02);B(G3.box,cl.light,sx,.066,-.09,.036,.03,.036);B(G3.pyr,cl.stoneD,sx,.096,-.09,.066,.03,.066)}
        for(const sx of[-.24,.24])props(parts,{t:'lantern',x:P2(sx,.16)[0],y:P2(sx,.16)[1],dy:o.dy,s:'sl'+sx})}
      else if(o.t==='huegel'){B(G3.ball,cl.bush[1],0,-.07,0,.47,.22,.43);B(G3.ball,cl.bush[0],.02,.0,-.01,.3,.17,.27);
        for(const sx of[-.08,.08])for(const sz of[-.07,.07])B(G3.cyl,cl.red,sx,.15,sz,.014,.13,.014);B(G3.box,cl.wood,0,.19,0,.14,.014,.06);B(G3.pyr,cl.dark,0,.28,0,.26,.08,.24);B(G3.ball,cl.gold,0,.36,0,.014,.014,.014);
        props(parts,{t:'lantern',x:P2(-.28,.12)[0],y:P2(-.28,.12)[1],dy:(o.dy||0)+.04,s:'hg'})}
      else if(o.t==='wolke'){B(G3.box,cl.stone,.02,0,-.06,.2,.02,.14);B(G3.box,cl.wall,.02,.02,-.06,.17,.09,.12);B(G3.box,cl.wood,.02,.02,.002,.04,.06,.004);B(G3.pyr,cl.red,.02,.11,-.06,.24,.08,.18);
        const rw=rng(hs('wk'+o.x+o.y));for(let i=0;i<6;i++){const a=i*Math.PI/3+Math.PI/6,b2=a+Math.PI/3;for(let t=0;t<5;t++){const u=t/5,x=(Math.cos(a)*(1-u)+Math.cos(b2)*u)*.88,z=(Math.sin(a)*(1-u)+Math.sin(b2)*u)*.88,s2=.13+rw()*.07;B(G3.ball,cl.white,x,-.04+rw()*.06,z,s2*1.4,s2*(.7+rw()*.4),s2*1.4)}}
        for(let i=0;i<34;i++){const a=i/34*Math.PI*2+rw()*.3,d=.55+rw()*.2,s2=.07+rw()*.09;B(G3.ball,i%5?cl.white:cl.gravel,Math.cos(a)*d,rw()*.12,Math.sin(a)*d,s2*(1.2+rw()*.6),s2*(.7+rw()*.4),s2*(1.2+rw()*.6))}}
      else if(o.t==='hokora'){B(G3.disc,cl.gravel,0,-.004,0,.3,.006,.26);B(G3.box,cl.stone,-.04,0,-.03,.28,.04,.22);B(G3.box,cl.wood,-.04,.04,-.03,.19,.15,.15);B(G3.box,cl.black,-.04,.06,.046,.1,.1,.004);B(G3.box,cl.red,-.04,.09,.05,.06,.025,.004);B(G3.ball,cl.light,-.04,.075,.05,.012,.012,.012);
        B(G3.box,cl.dark,-.04,.19,-.03,.25,.014,.21);B(G3.gable,cl.dark,-.04,.2,-.03,.21,.08,.25,Math.PI/2);for(const sx of[-.13,.05])B(G3.cyl,cl.wood,sx,.04,.04,.012,.15,.012);
        B(G3.cyl,cl.stone,.17,0,.1,.045,.09,.045);B(G3.ball,cl.stone,.17,.115,.1,.036,.036,.036);B(G3.box,cl.red,.17,.07,.142,.07,.04,.006);B(G3.cyl,cl.stone,.17,0,.1,.06,.012,.06);
        props(parts,{t:'lantern',x:P2(-.22,.14)[0],y:P2(-.22,.14)[1],dy:o.dy,s:'hk'})}
      else if(o.t==='pagode'){B(G3.disc,cl.gravel,0,-.004,0,.32,.006,.32);B(G3.box,cl.stone,0,0,0,.34,.03,.34);B(G3.box,cl.stone,0,0,.19,.12,.015,.06);let yy=.03;
        for(let i=0;i<3;i++){const w=.2-i*.042,hh=.13;B(G3.box,cl.red,0,yy,0,w,hh,w);B(G3.box,cl.wall,0,yy+hh*.25,w/2+.001,w*.5,hh*.45,.004);B(G3.box,cl.wood,0,yy+hh-.015,0,w*1.04,.012,w*1.04);for(const sx of[-.5,.5])B(G3.box,cl.wood,sx*w,yy,w/2+.002,.014,hh,.004);// drei Stockwerke wie in 2D und Atmosphäre, rote Wände sichtbar
          B(G3.box,cl.dark,0,yy+hh,0,w*1.34,.01,w*1.34);B(G3.pyr,cl.dark,0,yy+hh+.008,0,w*1.3,.035,w*1.3);for(const[cx,cz]of[[-1,-1],[1,-1],[-1,1],[1,1]])B(G3.ball,cl.gold,cx*w*.66,yy+hh+.002,cz*w*.66,.009,.009,.009);yy+=hh+.035}
        B(G3.cyl,cl.gold,0,yy-.02,0,.012,.13,.012);for(let i=0;i<3;i++)B(G3.disc,cl.gold,0,yy+.02+i*.025,0,.02-i*.004,.006,.02-i*.004);B(G3.ball,cl.gold,0,yy+.11,0,.012,.016,.012)}
      else if(o.t==='teehaus'){B(G3.disc,cl.gravel,0,-.004,0,.36,.006,.32);B(G3.box,cl.stone,0,0,-.03,.4,.022,.3);B(G3.box,cl.wood,0,.022,-.03,.38,.008,.28);B(G3.box,cl.wall,0,.03,-.05,.3,.1,.19);B(G3.box,cl.wood,0,.03,-.05,.305,.03,.195);
        for(const sx of[-.1,0,.1])B(G3.box,cl.light,sx,.065,.046,.075,.06,.004);for(const sx of[-.15,-.05,.05,.15])B(G3.box,cl.wood,sx,.03,.047,.008,.1,.006);
        for(const sx of[-.07,0,.07])B(G3.box,cl.blue,sx,.085,.1,.06,.04,.004);B(G3.box,cl.wood,0,.125,.1,.24,.008,.008);
        B(G3.box,cl.thatch,0,.13,-.05,.44,.014,.33);B(G3.pyr,cl.tea,0,.14,-.05,.5,.13,.38);B(G3.box,cl.wood,0,.262,-.05,.16,.012,.022);
        B(G3.box,cl.red,.2,.03,.16,.14,.012,.06);for(const sx of[.145,.255])B(G3.box,cl.wood,sx,0,.16,.012,.03,.05);B(G3.cyl,cl.wood,.27,0,.22,.01,.2,.01);B(G3.pyr,cl.red,.27,.19,.22,.2,.035,.2);
        B(G3.ball,cl.lamp,-.17,.09,.1,.02,.026,.02);B(G3.cyl,cl.tea,-.2,.03,.16,.035,.03,.035);B(G3.ball,cl.white,-.2,.065,.16,.014,.008,.014)}
      else if(o.t==='matsuri'){B(G3.box,cl.tea,0,0,-.04,.46,.06,.28);for(let i=0;i<8;i++)B(G3.box,i%2?cl.red:cl.white,-.2125+i*.0607,0,.101,.0607,.058,.004);
        for(const[sx,sz]of[[-.21,-.16],[.21,-.16],[-.21,.08],[.21,.08]])B(G3.cyl,cl.red,sx,.06,sz,.02,.2,.02);B(G3.box,cl.dark,0,.26,-.04,.52,.012,.34);B(G3.gable,cl.dark,0,.27,-.04,.32,.08,.5,Math.PI/2);B(G3.box,cl.gold,0,.345,-.04,.5,.01,.014);
        B(G3.box,cl.pinkc,0,.2,-.17,.4,.07,.006);for(let i=0;i<7;i++)B(G3.ball,i%2?cl.white:cl.lamp,-.18+i*.06,.215-Math.sin(i/6*Math.PI)*.02,.085,.018,.024,.018);
        B(G3.box,cl.wood,0,.06,-.06,.09,.05,.06);B(G3.cyl,cl.tea,0,.16,-.06,.11,.09,.11,0,Math.PI/2);B(G3.disc,cl.white,0,.16,-.014,.05,.004,.05,0,Math.PI/2);
        person(-.12,0,cl.blue);person(.13,.02,cl.red);
        for(const sx of[-.34,.34]){B(G3.cyl,cl.wood,sx,0,.2,.01,.2,.01);B(G3.ball,cl.lamp,sx,.17,.2,.022,.03,.022)}}
      else if(o.t==='steg'){const deck=C('#b08a5c');for(let i=-11;i<=11;i++){B(G3.box,deck,i*.052,.026,0,.046,.012,.15+(i%3?0:.012));if(i%4===0)for(const sz of[-.078,.078])B(G3.cyl,cl.wood,i*.052,-.02,sz,.016,.07,.016)}
        for(const sz of[-.06,.06])B(G3.box,cl.wood,0,.014,sz,1.17,.012,.014)}
      else if(o.t==='bridge'){const A=.09,H=i=>Math.cos(i/4*1.45)*A,deck=C('#8a4a36');for(let i=-4;i<=4;i++)B(G3.box,deck,i*.062,.02+H(i),0,.064,.016,.17,0,0,Math.atan(-Math.sin(i/4*1.45)*A*1.45/.248));
        for(const sz of[-.08,.08]){for(const i of[-4,-2,0,2,4])B(G3.cyl,cl.red,i*.062,.02+H(i),sz,.014,.06,.014);for(let i=-4;i<4;i++){const y0=H(i),y1=H(i+1);B(G3.box,cl.red,(i+.5)*.062,.075+(y0+y1)/2,sz,.066,.012,.012,0,0,Math.atan2(y1-y0,.062))}
          for(const i of[-4,4])B(G3.ball,cl.gold,i*.062,.09+H(i),sz,.013,.015,.013)}
        for(const sx of[-.25,.25])for(const sz of[-.08,.08])B(G3.cyl,cl.red,sx,-.04,sz,.016,.07,.016)}
      else if(o.t==='hanami'){B(G3.box,cl.pinkc,-.06,.002,.02,.26,.006,.18,.2);B(G3.box,cl.blue,.2,.002,-.1,.16,.006,.12,-.3);B(G3.box,cl.white,.2,.004,-.1,.1,.006,.02,-.3);
        B(G3.box,cl.black,-.06,.008,.02,.06,.025,.045,.2);B(G3.box,cl.red,-.06,.033,.02,.062,.006,.047,.2);B(G3.cyl,cl.white,.02,.008,.07,.016,.03,.016);for(const[sx,sz]of[[-.01,.1],[.05,.09]])B(G3.cyl,cl.white,sx,.008,sz,.012,.01,.012);
        person(-.15,-.03,cl.pinkc);person(-.1,.09,cl.blue);person(.02,-.04,cl.white);person(.2,-.06,cl.red);
        B(G3.cyl,cl.wood,-.2,0,.1,.01,.24,.01);B(G3.pyr,cl.red,-.2,.225,.1,.26,.04,.26);B(G3.ball,cl.gold,-.2,.265,.1,.008,.008,.008);
        for(const sx of[-.3,.32])B(G3.cyl,cl.wood,sx,0,-.22,.01,.24,.01);for(let i=0;i<7;i++)B(G3.ball,i%2?cl.white:PINK[1],-.3+i*.103,.22-Math.sin(i/6*Math.PI)*.045,-.22,.02,.026,.02);
        for(const[sx,sz]of[[.1,.14],[.16,.2],[.05,.22]])B(G3.ball,i3(sx)?PINK[0]:PINK[2],sx,.02,sz,.012,.016,.012);sign(C('#e2789a'))}
      else if(o.t==='ernte'){B(G3.disc,C('#e2d0a0'),0,-.004,.02,.36,.006,.3);
        {const sz=-.3;for(const sx of[-.2,.02]){B(G3.cyl,cl.wood,sx-.03,0,sz,.012,.17,.012,0,0,-.28);B(G3.cyl,cl.wood,sx+.03,0,sz,.012,.17,.012,0,0,.28)}B(G3.box,cl.wood,-.09,.15,sz,.3,.012,.012);for(let i=0;i<5;i++){B(G3.box,i%2?cl.grain:cl.straw,-.19+i*.05,.065,sz,.042,.09,.03);B(G3.box,cl.straw,-.19+i*.05,.145,sz,.03,.02,.04)}}
        B(G3.box,cl.tea,0,0,0,.15,.035,.13);for(const[sx,sz]of[[-.065,-.055],[.065,-.055],[-.065,.055],[.065,.055]])B(G3.cyl,cl.red,sx,0,sz,.012,.04,.012);B(G3.box,cl.wood,0,.035,0,.07,.03,.05);B(G3.cyl,cl.red,0,.11,-.035,.09,.07,.09,0,Math.PI/2);for(const sz of[-.036,.036])B(G3.disc,cl.white,0,.11,sz,.038,.003,.038,0,Math.PI/2);
        B(G3.cyl,cl.wood,0,.035,-.055,.012,.3,.012);B(G3.ball,cl.gold,0,.34,-.055,.014,.014,.014);person(.07,.0,cl.red);
        for(const[px,pz]of[[-.29,-.16],[.29,-.16],[-.29,.2],[.29,.2]]){B(G3.cyl,cl.wood,px,0,pz,.01,.2,.01);for(let i=1;i<5;i++){const f=i/5;B(G3.ball,[cl.lamp,cl.white,C('#f2a03c')][i%3],px*f,.33-.13*f-.05*Math.sin(f*Math.PI),-.055+(pz+.055)*f,.017,.023,.017)}}
        [cl.blue,cl.pinkc,cl.white,cl.red,cl.gold,C('#5d7f9b'),cl.pinkc,cl.blue].forEach((c,i)=>{const a=i*Math.PI/4+.3;person(Math.cos(a)*.2,.02+Math.sin(a)*.17,c,i%3===0)});
        for(const[bx,by]of[[-.045,0],[0,0],[.045,0],[-.022,.036],[.022,.036],[0,.072]]){B(G3.cyl,cl.straw,.25+bx,.021+by,-.02,.042,.07,.042,0,Math.PI/2);B(G3.cyl,cl.tea,.25+bx,.021+by,.006,.044,.008,.044,0,Math.PI/2)}
        sign(C('#e3ad3c'))}
      else if(o.t==='hirsch'){// Sika-Hirsch, schaut zur Waldkante (lokal +z)
        const fur=C('#a8673f'),sp=cl.white,ant=C('#d8c7a8');for(const[lx,lz]of[[-.035,-.06],[.035,-.06],[-.035,.06],[.035,.06]])B(G3.cyl,cl.wood,lx,0,lz,.016,.1,.016);
        B(G3.blob,fur,0,.12,0,.09,.065,.17);for(const[lx,lz]of[[-.04,-.03],[.04,0],[-.035,.04],[.04,.06],[0,-.06]])B(G3.ball,sp,lx,.15,lz,.012,.012,.012);B(G3.ball,sp,0,.13,-.085,.025,.03,.012);
        B(G3.box,fur,0,.18,.09,.04,.1,.04,0,-.5);B(G3.blob,fur,0,.25,.13,.045,.04,.07);B(G3.ball,cl.black,0,.245,.18,.012,.012,.012);
        for(const sd of[-1,1]){B(G3.cyl,ant,sd*.02,.27,.12,.006,.09,.006,0,0,sd*.35);B(G3.cyl,ant,sd*.045,.33,.12,.005,.05,.005,0,.4,sd*.9);B(G3.box,fur,sd*.045,.26,.12,.03,.012,.018)}}
      else if(o.t==='dorftor'){// Torhaus über dem Pfad (Pfad entlang lokal x)
        for(const sz of[-1,1]){B(G3.box,cl.stone,0,0,sz*.13,.18,.07,.11);B(G3.box,cl.wall,0,.07,sz*.13,.17,.06,.1);for(const sx of[-1,1])B(G3.cyl,cl.red,sx*.075,.0,sz*.075,.018,.2,.018)}
        B(G3.box,cl.wood,0,.13,0,.2,.016,.38);B(G3.box,cl.dark,0,.146,0,.3,.01,.46);B(G3.pyr,cl.dark,0,.152,0,.29,.04,.45);
        B(G3.box,cl.wall,0,.17,0,.15,.07,.26);for(const sz of[-.07,0,.07])B(G3.box,cl.black,.076,.19,sz,.004,.022,.03);B(G3.box,cl.dark,0,.24,0,.24,.01,.36);B(G3.pyr,cl.dark,0,.246,0,.23,.07,.35);for(const sz of[-.15,.15])B(G3.ball,cl.gold,0,.255,sz,.012,.018,.012)}
      else if(o.t==='gaertnerin'){B(G3.box,cl.stone,-.14,0,-.1,.2,.02,.16);B(G3.box,cl.wall,-.14,.02,-.1,.17,.1,.13);B(G3.box,cl.wood,-.14,.02,-.033,.05,.07,.006);B(G3.pyr,cl.thatch,-.14,.12,-.1,.25,.09,.2);
        B(G3.box,cl.wood,.13,.06,.06,.2,.014,.09);for(const sx of[.05,.21])B(G3.box,cl.wood,sx,0,.06,.012,.06,.07);props(parts,{t:'bonsai',x:P2(.13,.06)[0],y:P2(.13,.06)[1],dy:(o.dy||0)+.074,s:'gb',nd:1});
        B(G3.disc,cl.stone,.16,-.003,-.19,.15,.008,.11);B(G3.disc,C('#3f7f86'),.16,-.001,-.19,.13,.008,.092);for(let i=0;i<10;i++){const a=i*.63;B(G3.stone,i%2?cl.stone:cl.stoneD,.16+Math.cos(a)*.14,.004,-.19+Math.sin(a)*.1,.02,.012,.017,a)}B(G3.disc,cl.lily,.22,.007,-.22,.02,.002,.02);
        for(const[kx,kz,ka,c]of[[.12,-.17,.4,cl.koi],[.19,-.21,2.6,cl.white]]){B(G3.blob,c,kx,.009,kz,.03,.004,.012,ka)}
        person(-.02,.14,cl.blue,true)}
      else if(o.t==='bauernhof'){B(G3.box,cl.stone,0,0,0,.38,.022,.24);B(G3.box,cl.wall,0,.022,0,.34,.09,.2);for(const sx of[-.17,-.06,.06,.17])B(G3.box,cl.wood,sx,.022,.101,.012,.09,.004);B(G3.box,cl.light,0,.04,.102,.07,.05,.004);
        B(G3.box,cl.thatch,0,.112,0,.42,.02,.28);B(G3.pyr,cl.thatch,0,.12,0,.44,.2,.3);B(G3.box,cl.tea,0,.3,0,.16,.02,.05);
        for(const[sx,sz]of[[.26,.14],[.3,.06]])B(G3.pyr,cl.grain,sx,0,sz,.05,.11,.05);person(-.26,.12,cl.tea,true)}
      else if(o.t==='burgstadt'){// Burgstadt: Steinmauer mit Ecktürmen und Tor, Stadthäuser, Burg mit 3 Stockwerken
        const Ap=.6,SL=2*Ap/Math.sqrt(3);
        for(let i=0;i<6;i++){const f=i*Math.PI/3,sf=Math.sin(f),cf=Math.cos(f),gate=i===0,seg=(c,lx,len)=>B(G3.box,c[0],Ap*sf+lx*cf,c[1],Ap*cf-lx*sf,len,c[2],c[3],f);
          for(const[lx,len]of gate?[[-SL*.33,SL*.34],[SL*.33,SL*.34]]:[[0,SL]]){seg([cl.stone,0,.06,.07],lx,len);seg([cl.wall,.06,.045,.03],lx,len);seg([cl.dark,.105,.014,.05],lx,len)}
          if(gate){B(G3.box,cl.stone,Ap*sf+.1*cf,0,Ap*cf-.1*sf,.05,.07,.09,f);B(G3.box,cl.stone,Ap*sf-.1*cf,0,Ap*cf+.1*sf,.05,.07,.09,f);B(G3.box,cl.wood,Ap*sf,.07,Ap*cf,.26,.06,.08,f);B(G3.box,cl.dark,Ap*sf,.13,Ap*cf,.3,.012,.12,f);B(G3.gable,cl.dark,Ap*sf,.14,Ap*cf,.11,.05,.3,f+Math.PI/2)}
          const cr2=Ap/Math.cos(Math.PI/6),fa=f+Math.PI/6,tx=cr2*Math.sin(fa),tz=cr2*Math.cos(fa);
          B(G3.box,cl.stone,tx,0,tz,.11,.08,.11,fa);B(G3.box,cl.wall,tx,.08,tz,.085,.07,.085,fa);B(G3.box,cl.black,tx,.105,tz,.088,.018,.02,fa);B(G3.box,cl.dark,tx,.15,tz,.14,.01,.14,fa);B(G3.pyr,cl.dark,tx,.158,tz,.13,.05,.13,fa)}
        for(let i=0;i<10;i++){const f=(i+.5)*Math.PI/5+.1,rr=i%2?.43:.38;if(Math.abs(Math.sin(f/2))<.2)continue;const hx2=rr*Math.sin(f),hz2=rr*Math.cos(f),w=.1+(i%3)*.015,rc=ROOF[i%3];// kleine Stadthäuser
          B(G3.box,cl.stone,hx2,0,hz2,w*1.1,.02,.08,f);B(G3.box,cl.wall,hx2,.02,hz2,w,.055,.065,f);B(G3.box,cl.wood,hx2,.02,hz2,w*1.01,.016,.066,f);B(G3.box,rc,hx2,.075,hz2,w*1.25,.008,.09,f);B(G3.gable,rc,hx2,.08,hz2,.085,.045,w*1.15,f+Math.PI/2)}
        B(G3.box,cl.stoneD,0,0,0,.3,.06,.3);B(G3.box,cl.stone,0,.06,0,.27,.06,.27);B(G3.box,cl.stone,0,.12,0,.24,.05,.24);let yy=.17;
        for(let i=0;i<3;i++){const w=.2-i*.045;B(G3.box,cl.wall,0,yy,0,w,.07,w);B(G3.box,cl.dark,0,yy+.047,0,w*1.01,.008,w*1.01);for(const sx of[-.28,0,.28])for(const f of[1,-1])B(G3.box,cl.black,sx*w,yy+.02,f*(w/2+.001),.02,.02,.004);
          B(G3.box,cl.dark,0,yy+.07,0,w*1.5,.01,w*1.5);if(i<2){B(G3.pyr,cl.dark,0,yy+.078,0,w*1.45,.042,w*1.45);B(G3.gable,cl.dark,0,yy+.078,w*.5,w*.3,.042,w*.5,0)}else{B(G3.gable,cl.dark,0,yy+.078,0,w*1.3,.07,w*1.4,Math.PI/2);for(const sx of[-.08,.08])B(G3.ball,cl.gold,sx,yy+.158,0,.013,.019,.008)}yy+=.108}}
      else if(o.t==='burg'){B(G3.box,cl.stoneD,0,0,0,.4,.05,.4);B(G3.box,cl.stone,0,.05,0,.35,.05,.35);B(G3.box,cl.stone,0,.1,0,.31,.04,.31);let yy=.14;
        for(let i=0;i<3;i++){const w=.26-i*.06;B(G3.box,cl.wall,0,yy,0,w,.075,w);B(G3.box,cl.dark,0,yy+.05,0,w*1.01,.008,w*1.01);for(const sx of[-.28,0,.28])for(const f of[1,-1])B(G3.box,cl.black,sx*w,yy+.022,f*(w/2+.001),.022,.022,.004);
          B(G3.box,cl.dark,0,yy+.075,0,w*1.5,.01,w*1.5);if(i<2){B(G3.pyr,cl.dark,0,yy+.083,0,w*1.45,.045,w*1.45);B(G3.gable,cl.dark,0,yy+.083,w*.5,w*.3,.045,w*.5,0)}else{B(G3.gable,cl.dark,0,yy+.083,0,w*1.3,.075,w*1.4,Math.PI/2);for(const sx of[-.09,.09])B(G3.ball,cl.gold,sx,yy+.168,0,.014,.02,.008)}yy+=.115}
        B(G3.box,cl.wood,0,.14,.131,.05,.05,.004);B(G3.box,cl.stone,0,0,.25,.1,.03,.12);B(G3.box,cl.stone,0,.03,.22,.1,.03,.07);
        for(const sx of[-.24,.24]){B(G3.cyl,cl.wood,sx,0,.27,.01,.26,.01);B(G3.box,cl.red,sx+.03,.14,.27,.05,.11,.006)}sign(C('#c8423a'))}
      else if(o.t==='moench'){{const K=1.35,J=(g,c,lx,ly,lz,sx,sy,sz)=>B(g,c,-.13+lx*K,.025+ly*K,-.1+lz*K,sx*K,sy*K,sz*K);B(G3.box,cl.stoneD,-.13,-.04,-.1,.34,.065,.3);
          J(G3.box,cl.stone,0,0,0,.2,.022,.17);J(G3.box,cl.stoneD,0,.022,0,.15,.02,.12);J(G3.cyl,cl.stone,0,.042,0,.085,.02,.085);J(G3.cyl,cl.stone,0,.062,0,.066,.1,.066);J(G3.ball,cl.stone,0,.195,0,.036,.036,.036);J(G3.pyr,cl.straw,0,.217,0,.11,.03,.11);J(G3.box,cl.red,0,.105,.035,.045,.04,.006);
          for(const sx of[-.095,.095]){J(G3.box,cl.stone,sx,0,.075,.04,.014,.04);J(G3.cyl,cl.stone,sx,.014,.075,.016,.04,.016);J(G3.box,cl.light,sx,.054,.075,.03,.026,.03);J(G3.pyr,cl.stoneD,sx,.08,.075,.056,.026,.056)}for(let i=0;i<3;i++)J(G3.ball,i%2?cl.gold:cl.lamp,-.03+i*.03,.006,.1,.009,.009,.009)}
        B(G3.cyl,C('#b5523b'),.12,0,.06,.04,.09,.04);B(G3.ball,cl.skin,.12,.105,.06,.02,.02,.02);B(G3.pyr,cl.straw,.12,.118,.06,.08,.028,.08);B(G3.cyl,cl.wood,.17,0,.07,.006,.17,.006);B(G3.ball,cl.light,.17,.175,.07,.012,.012,.012)}
      else if(o.t==='pilger'){const cs=[cl.white,cl.white,cl.white,cl.white,cl.white];[-.3,-.2,.2,.3,.39].forEach((lx,i)=>{const lz=(i%2?.02:-.02);person(lx,lz,cs[i],true);B(G3.cyl,cl.wood,lx+.03,0,lz+.03,.006,.11,.006)});
        B(G3.box,cl.red,-.3,.11,.035,.006,.07,.045);B(G3.cyl,cl.wood,-.3,0,.035,.006,.19,.006);
        for(const sz of[-.045,.045])B(G3.box,cl.wood,0,.07,sz,.26,.01,.01);for(const[lx,lz]of[[-.1,-.06],[.1,-.06],[-.1,.06],[.1,.06]])person(lx,lz,cl.blue);
        B(G3.box,cl.black,0,.08,0,.1,.012,.1);B(G3.box,cl.red,0,.092,0,.075,.06,.075);B(G3.box,cl.gold,0,.11,.038,.03,.03,.003);B(G3.pyr,cl.black,0,.152,0,.15,.05,.15);B(G3.ball,cl.gold,0,.2,0,.014,.02,.014);
        for(const[cx,cz]of[[-1,-1],[1,-1],[-1,1],[1,1]])B(G3.ball,cl.gold,cx*.065,.152,cz*.065,.009,.009,.009);sign(C('#8ea56c'))}
      else if(o.t==='boot'){const wy=-.03;B(G3.box,cl.wood,0,wy,0,.3,.035,.11);B(G3.box,cl.thatch,0,wy+.03,0,.3,.008,.09);for(const f of[1,-1]){B(G3.pyr,cl.wood,f*.19,wy+.045,0,.11,.12,.045,0,0,-f*Math.PI/2);B(G3.box,cl.tea,0,wy+.02,f*.058,.31,.03,.008)}
        B(G3.box,cl.wall,-.05,wy+.035,0,.1,.05,.085);B(G3.box,cl.dark,-.05,wy+.085,0,.13,.008,.1);B(G3.gable,cl.thatch,-.05,wy+.09,0,.1,.03,.13,Math.PI/2);
        person(.08,0,cl.blue,true);B(G3.cyl,cl.wood,.11,wy+.09,.03,.005,.24,.005,0,.2,-1.05);B(G3.cyl,cl.white,.31,wy+.01,.085,.002,.14,.002);
        B(G3.cyl,cl.wood,.16,wy+.035,0,.006,.1,.006);B(G3.ball,cl.lamp,.16,wy+.13,0,.018,.024,.018);B(G3.box,cl.straw,-.13,wy+.035,0,.04,.03,.05);B(G3.blob,cl.koi,-.13,wy+.07,0,.018,.008,.012);sign(C('#5d97b5'))}
    }
  }
  /* Belebung: kleine bewegte Figuren je Plättchen. Die Formen werden einmal gebaut und geteilt. */
  const actGeo={},AG=(k,f)=>actGeo[k]||(actGeo[k]=(()=>{const p=[];f((g,c,x,y,z,sx,sy,sz,ry=0,rx=0,rz=0)=>p.push([g,c,mat(x,y,z,sx,sy,sz,ry,rx,rz)]));return merge(p)})());
  const ROBE=[cl.blue,cl.red,cl.pinkc,cl.white,C('#5a7d5a'),C('#d98a3a'),C('#7a5ea8')];
  const ACT={
    person:i=>AG('person'+i%7,B=>{const c=ROBE[i%7];B(G3.cyl,c,0,0,0,.03,.052,.03);B(G3.box,c,0,.028,0,.014,.02,.046);B(G3.ball,cl.skin,0,.066,0,.016,.016,.016);if(i%2===0)B(G3.pyr,cl.straw,0,.077,0,.058,.02,.058);else B(G3.ball,cl.black,-.004,.072,0,.015,.012,.015);if(i%3===0)B(G3.box,cl.thatch,-.02,.03,0,.016,.03,.03)}),
    monk:()=>AG('monk',B=>{B(G3.cyl,C('#d98a3a'),0,0,0,.032,.056,.032);B(G3.ball,cl.skin,0,.07,0,.017,.017,.017);B(G3.cyl,cl.wood,.035,.0,0,.006,.12,.006,0,0,-.9);B(G3.box,cl.wood,.13,.002,0,.008,.006,.05)}),
    rabbit:i=>AG('rabbit'+i%2,B=>{const c=i%2?cl.thatch:cl.white;B(G3.blob,c,0,.016,0,.022,.016,.015);B(G3.blob,c,.02,.03,0,.012,.011,.01);for(const f of[-1,1])B(G3.box,c,.018,.036,f*.005,.005,.02,.004,0,0,.2);B(G3.ball,cl.white,-.022,.018,0,.007,.007,.007)}),
    koi:i=>AG('koi'+i%3,B=>{const c=[cl.koi,cl.white,cl.red][i%3];B(G3.blob,c,0,0,0,.034,.008,.012);B(G3.blob,i%3===1?cl.koi:cl.white,.008,.003,0,.014,.007,.01);B(G3.blob,c,-.036,0,0,.014,.005,.013);B(G3.blob,c,.012,0,.012,.008,.003,.008);B(G3.blob,c,.012,0,-.012,.008,.003,.008)}),
    duck:()=>AG('duck',B=>{B(G3.blob,cl.white,0,.012,0,.026,.014,.017);B(G3.ball,C('#3f7a55'),.022,.03,0,.011,.011,.011);B(G3.pyr,cl.koi,.036,.026,0,.01,.012,.006,0,0,-Math.PI/2);B(G3.blob,cl.thatch,-.02,.016,0,.012,.008,.01)}),
    fly:i=>AG('fly'+i%3,B=>{const c=[PINK[1],cl.grain,cl.white][i%3];for(const f of[-1,1])B(G3.box,c,0,-.0005,f*.009,.016,.001,.018);B(G3.box,cl.black,0,-.001,0,.02,.002,.003)}),
    crane:()=>AG('crane',B=>{for(const f of[-1,1])B(G3.cyl,cl.black,0,0,f*.008,.004,.06,.004);B(G3.blob,cl.white,0,.072,0,.032,.02,.018);B(G3.blob,cl.black,-.03,.07,0,.014,.01,.012);B(G3.cyl,cl.white,.022,.075,0,.008,.06,.008,0,0,-.35);B(G3.ball,cl.white,.045,.135,0,.011,.011,.011);B(G3.ball,cl.red,.045,.144,0,.007,.005,.007);B(G3.pyr,cl.black,.058,.132,0,.008,.03,.006,0,0,-Math.PI/2)}),
    deer:()=>AG('deer',B=>{const c=C('#b98a5e');for(const[lx,lz]of[[-.025,-.009],[-.025,.009],[.025,-.009],[.025,.009]])B(G3.cyl,c,lx,0,lz,.007,.05,.007);B(G3.blob,c,0,.062,0,.04,.02,.017);B(G3.cyl,c,.034,.064,0,.012,.045,.012,0,0,-.5);B(G3.blob,c,.062,.108,0,.018,.011,.01);for(const f of[-1,1])B(G3.box,cl.wall,.05,.12,f*.007,.004,.022,.004,0,f*.4,0);B(G3.ball,cl.white,-.04,.07,0,.008,.008,.008);for(let i=0;i<3;i++)B(G3.ball,cl.white,-.015+i*.015,.08,.012,.004,.004,.004)}),
    puff:()=>actGeo.puff||(actGeo.puff=G3.ball)
  };
  const frac=v=>v-Math.floor(v);
  // Bewegungen: bekommen die Figur m und liefern eine Funktion der Zeit t (Sekunden)
  const MOVE={
    walk:(m,a)=>{const P=a.pts,seg=[];let L=0;for(let i=1;i<P.length;i++){const d=Math.hypot(P[i][0]-P[i-1][0],P[i][2]-P[i-1][2]);seg.push(d);L+=d}
      return t=>{let u=(t*a.sp/Math.max(.05,L)+a.ph)%2;const back=u>1;if(back)u=2-u;let d=u*L,i=0;while(i<seg.length-1&&d>seg[i]){d-=seg[i];i++}const f=seg[i]?Math.min(1,d/seg[i]):0,p=P[i],q=P[i+1];
        m.position.set(p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f+Math.abs(Math.sin(t*9+a.ph*9))*.006,p[2]+(q[2]-p[2])*f);m.rotation.y=-Math.atan2(q[2]-p[2],q[0]-p[0])+(back?Math.PI:0)}},
    hop:(m,a)=>t=>{const T0=1.5,k=t/T0+a.ph*7,n=Math.floor(k),f=frac(k),P=a.pts,p=P[n%P.length],q=P[(n+1)%P.length],g=Math.min(1,f/.42);
      m.position.set(p[0]+(q[0]-p[0])*g,p[1]+(q[1]-p[1])*g+Math.sin(g*Math.PI)*.05,p[2]+(q[2]-p[2])*g);m.rotation.y=-Math.atan2(q[2]-p[2],q[0]-p[0]);m.rotation.z=g<1?Math.sin(g*Math.PI)*.35:0},
    swim:(m,a)=>t=>{const an=t*a.sp+a.ph*6.3,jp=frac(t*.11+a.ph),j=a.jump&&jp<.05?Math.sin(jp/.05*Math.PI):0;
      m.position.set(a.c[0]+Math.cos(an)*a.r,a.c[1]+Math.sin(t*2.2+a.ph*9)*.003+j*.06,a.c[2]+Math.sin(an)*a.r);m.rotation.y=-(an+Math.PI/2*Math.sign(a.sp))+Math.sin(t*7+a.ph*5)*.3;m.rotation.z=j*.9},
    flutter:(m,a)=>t=>{const x=Math.sin(t*.6+a.ph*6)*.13+Math.sin(t*1.7)*.03,z=Math.cos(t*.45+a.ph*4)*.12;m.position.set(a.c[0]+x,a.c[1]+.07+Math.sin(t*1.3+a.ph)*.03,a.c[2]+z);m.rotation.y=t*.8+a.ph;m.scale.set(1,1,.25+.75*Math.abs(Math.sin(t*13+a.ph*9)))},
    nod:(m,a)=>{m.position.set(a.c[0],a.c[1],a.c[2]);return t=>{m.rotation.y=a.ph*6+Math.sin(t*.25+a.ph*8)*.9;m.rotation.z=Math.max(0,Math.sin(t*.7+a.ph*5))*-(a.tilt||.12)}},
    puff:(m,a)=>t=>{const f=frac(t*.22+a.ph),s=.012+.03*Math.sin(f*Math.PI);m.position.set(a.c[0]+f*.06,a.c[1]+f*.24,a.c[2]+Math.sin(f*5+a.ph*9)*.012);m.scale.setScalar(s)}
  };
  function addActors(g,L){if(!L.actors.length)return;g.userData.act=L.actors.map(a=>{const m=new T.Mesh(ACT[a.g](a.i||0),a.g==='puff'?smokeMat:propMat);m.castShadow=a.g!=='puff'&&a.g!=='fly'&&a.g!=='koi';g.add(m);const f=MOVE[a.m](m,a);f(uTime.value);return f})}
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
      const ha=H(a[0],a[1]),hb=H(b[0],b[1]),u0=(k+j/NS)*.5,u1=(k+(j+1)/NS)*.5;pos.push(a[0],ha,a[1],b[0],hb,b[1],b[0],0,b[1],a[0],0,a[1]);uv.push(u0,1-(TH-ha)*2.5,u1,1-(TH-hb)*2.5,u1,.5,u0,.5);
      const nx=a[0]+b[0],nz=a[1]+b[1],ex=b[0]-a[0],ez=b[1]-a[1];if(ez*nx-ex*nz>0)idx.push(i,i+1,i+2,i,i+2,i+3);else idx.push(i,i+2,i+1,i,i+3,i+2)}}
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.addGroup(0,nTop,0);geo.addGroup(nTop,idx.length-nTop,1);geo.computeVertexNormals();
    return{geo,H,water}}
  const SWAY={tree:.07,bush:.12,rice:1,tuft:1,reed:.9,pine:.04};let grainC=null;
  const grain=()=>{if(grainC)return grainC;const c=grainC=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d'),im=g.createImageData(256,256),r=rng(4711);
    for(let i=0;i<256*256;i++){const v=118+Math.floor(r()*44)-(r()<.04?40:0);im.data.set([v,v,v,255],i*4)}g.putImageData(im,0,0);
    for(let i=0;i<60;i++){g.fillStyle=r()<.5?'rgba(255,255,255,.06)':'rgba(0,0,0,.05)';g.beginPath();g.ellipse(r()*256,r()*256,10+r()*30,6+r()*18,r()*3,0,7);g.fill()}return c};
  // Wasser glitzert: ein Wellenbild wandert langsam über die Wasserfläche
  {const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d'),r=rng(99);g.fillStyle='#808080';g.fillRect(0,0,128,128);
    for(let i=0;i<70;i++){const x=r()*128,y=r()*128,w=6+r()*16;for(const[dx,dy]of[[0,0],[128,0],[-128,0],[0,128],[0,-128]]){g.strokeStyle=r()<.5?'rgba(255,255,255,.5)':'rgba(0,0,0,.4)';g.lineWidth=1+r()*1.5;g.beginPath();g.ellipse(x+dx,y+dy,w,w*.28,0,Math.PI,Math.PI*2);g.stroke()}}
    const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(2.2,2.2);waterMat.bumpMap=t;waterMat.bumpScale=2.5;waterMat.opacity=.58}
  /* Kraniche ziehen ab und zu über die Landschaft */
  const birdG=new T.Group(),birds=[];scene.add(birdG);
  {const body=merge([[G3.blob,cl.white,mat(0,0,0,.07,.016,.02)],[G3.blob,cl.white,mat(.08,.008,0,.035,.008,.008)],[G3.ball,cl.red,mat(.115,.012,0,.008,.007,.008)],[G3.blob,cl.black,mat(-.075,0,0,.03,.008,.014)]]),wing=merge([[G3.box,cl.white,mat(0,-.002,.07,.05,.004,.14)],[G3.box,cl.black,mat(0,-.002,.14,.04,.004,.05)]]);
    for(let i=0;i<5;i++){const b=new T.Group(),w1=new T.Mesh(wing,propMat),w2=new T.Mesh(wing,propMat);w2.scale.z=-1;b.add(new T.Mesh(body,propMat),w1,w2);const k=Math.ceil(i/2),sd=i%2?1:-1;b.position.set(-k*.28,(i%3)*.03,sd*k*.24);birdG.add(b);birds.push([w1,w2,i])}}
  const PHI=.38,TW=.235; // Reisterrassen: überall dieselbe Richtung und Breite
  function tileLook(tile,pos){const wr=pos&&tile.e.includes('R'),kk=wr?tile.id+'|'+pos.q+'|'+pos.r+'|'+pos.rot:tile.id;let L=texCache.get(kk);if(L)return L;
    let terr;if(wr){const[cx,cz]=hx(pos.q,pos.r);terr={ang:PHI-pos.rot*Math.PI/3,c:-Math.sin(PHI)*cx+Math.cos(PHI)*cz,w:TW,s:1.04}}
    const c=document.createElement('canvas');c.width=c.height=TX;const g=c.getContext('2d');g.translate(TX/2,TX/2);const Rp=CAP*TX/2;
    g.save();g.scale(1.04,1.04);const objs=Art.drawTile(g,tile,0,Rp,true,terr);g.restore(); /* etwas größer malen: keine Naht am Rand */const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=aniso;tex.wrapS=tex.wrapT=T.ClampToEdgeWrapping;
    const rl=relief(tile,terr),parts=[];let bump=null;
    {const c2=document.createElement('canvas');c2.width=c2.height=TX;const g2=c2.getContext('2d');g2.translate(TX/2,TX/2);g2.scale(1.04,1.04);if(Art.drawTile(g2,tile,0,Rp,'bump')){bump=new T.CanvasTexture(c2);bump.anisotropy=aniso;bump.wrapS=bump.wrapT=T.ClampToEdgeWrapping}}const hero=objs.find(o=>HERO.has(o.t)||o.t==='heart'||o.t==='drache'),keep=new Set(['banner','pstone','tuft','lily','koi','reed']),clr=hero&&(hero.t==='steg'||hero.t==='bridge'||hero.t==='pilger'||hero.t==='boot')?.2:hero&&hero.t==='burgstadt'?.7:.36;
    // feine Körnung über die Malerei: wirkt wie Aquarellpapier und macht die Fläche lebendiger
    g.save();g.globalCompositeOperation='soft-light';g.globalAlpha=.5;g.drawImage(grain(),-TX/2,-TX/2,TX,TX);g.restore();
    const rc=rng(hs((tile.look??tile.id)+'dio')),actors=[],pick=a=>a[Math.floor(rc()*a.length)],Hy=(x,z)=>Math.max(rl.H(x,z),TH-.034),houses=[],trees=[],stones={},seen={};let nCur=0;
    for(const o of objs){const x=o.x*1.04/Rp*CAP,y=o.y*1.04/Rp*CAP;if(hero&&o!==hero&&!keep.has(o.t)&&Math.hypot(x,y)<clr)continue;
      let oo={...o,x,y,dy:Math.max(rl.H(x,y)-TH,-.034)};const sid=String(o.s||''),first=!seen[o.t];seen[o.t]=1;
      // individuelle Kleinigkeiten: ein Teil der Büsche, Brunnen, Grasbüschel usw. wird zu etwas Besonderem
      if(nCur<3){let k=null;
        if(o.t==='bush'&&rc()<.3)k=pick(['jizo','mushroom','picnic','bench','deer','rabbit']);
        else if((o.t==='well'||o.t==='lantern')&&sid.includes('dw')&&rc()<.75)k=pick(['stall','laundry','koinobori','cart','stall']);
        else if(o.t==='rice'&&sid.includes('rx')&&rc()<.16)k=pick(['scarecrow','crane','crane']);
        else if(o.t==='pine'&&rc()<.6)k=pick(['fountain','toro']);
        else if(o.t==='tuft'&&rc()<.14)k=pick(['signpost','jizo','bench','toro']);
        if(k){nCur++;if(k==='deer'||k==='crane')actors.push({g:k,m:'nod',c:[x,Hy(x,y),y],ph:rc(),tilt:k==='deer'?.22:.1});
          else if(k==='rabbit')actors.push({g:'rabbit',i:Math.floor(rc()*2),m:'hop',ph:rc(),pts:[0,1,2,3,4].map(i=>{const a=i*2.5+rc(),d=.07+rc()*.08,px=x+Math.cos(a)*d,pz=y+Math.sin(a)*d;return[px,Hy(px,pz),pz]})});
          else oo={...oo,t:'curio',k};
          if(k==='deer'||k==='crane'||k==='rabbit')continue}}
      if(o.t==='koi'){actors.push({g:'koi',i:Math.floor(rc()*3),m:'swim',c:[x,TH-.047,y],r:.03+rc()*.03,sp:(rc()<.5?-1:1)*(.5+rc()*.5),ph:rc(),jump:rc()<.6});continue}
      if(o.t==='lily'&&rc()<.18)actors.push({g:'duck',m:'swim',c:[x,TH-.036,y],r:.04+rc()*.03,sp:(rc()<.5?-1:1)*(.18+rc()*.15),ph:rc()});
      if(o.t==='house'){houses.push([x,y]);const ga=rc()*6.3;for(let j=0;j<2;j++){const a=ga+j*2.4+rc(),d=.17+rc()*.05,px=x+Math.cos(a)*d,pz=y+Math.sin(a)*d;if(Math.hypot(px,pz)<.9){const n1=parts.length;props(parts,{t:rc()<.25?'pine':rc()<.5?'tuft':'bush',x:px,y:pz,dy:Math.max(rl.H(px,pz)-TH,-.034),s:tile.id+'g'+houses.length+j});for(let i=n1;i<parts.length;i++)parts[i][3]=.3}}}if(o.t==='tree')trees.push([x,y]);
      if(o.t==='pstone'&&!o.big){const e=sid.slice(sid.indexOf('ps')+2,-1);(stones[e]=stones[e]||[]).push([x,Hy(x,y)+.02,y])}
      const n0=parts.length;props(parts,oo);const w=SWAY[oo.t];if(w)for(let i=n0;i<parts.length;i++)if(parts[i][3]==null)parts[i][3]=w;
      if(oo.t==='banner')for(let i=n0+2;i<parts.length;i++)parts[i][3]=.45}
    // Dorfbewohner gehen zwischen den Häusern hin und her, aus manchen Dächern steigt Rauch
    for(let i=0;i+1<houses.length&&i<4;i+=2){const a=houses[i],b=houses[i+1],mx=(a[0]+b[0])/2*.8,mz=(a[1]+b[1])/2*.8,P=[[a[0]*.86,a[1]*.86],[mx,mz],[b[0]*.86,b[1]*.86]];actors.push({g:'person',i:Math.floor(rc()*7),m:'walk',sp:.035+rc()*.03,ph:rc(),pts:P.map(([px,pz])=>[px,Hy(px,pz),pz])})}
    if(houses.length===1){const a=houses[0];actors.push({g:'person',i:Math.floor(rc()*7),m:'walk',sp:.03+rc()*.02,ph:rc(),pts:[[a[0]*.8,a[1]*.8],[a[0]*.45,a[1]*.45]].map(([px,pz])=>[px,Hy(px,pz),pz])})}
    houses.forEach((h,i)=>{if(rc()<.4&&i<3)for(let j=0;j<3;j++)actors.push({g:'puff',m:'puff',c:[h[0],Hy(h[0],h[1])+.2,h[1]],ph:rc()*.1+j/3})});
    // Wanderer auf dem Pfad, Schmetterlinge im Hain, Mönch im Zengarten
    const sk=Object.keys(stones);if(sk.length&&rc()<.45){const P=sk.length>1?[...stones[sk[0]],...stones[sk[1]].slice().reverse()]:stones[sk[0]];if(P.length>2)actors.push({g:'person',i:Math.floor(rc()*7),m:'walk',sp:.04+rc()*.02,ph:rc(),pts:P})}
    if(trees.length>1&&rc()<.7){const a=trees[Math.floor(rc()*trees.length)];actors.push({g:'fly',i:Math.floor(rc()*3),m:'flutter',c:[a[0]*.8,Hy(a[0],a[1])+.05,a[1]*.8],ph:rc()})}
    if(!hero&&tile.e.filter(t=>t==='Z').length>=4&&rc()<.5){const a=rc()*6,P=[[Math.cos(a)*.3,Math.sin(a)*.3],[-Math.cos(a)*.3,-Math.sin(a)*.3]];actors.push({g:'monk',m:'walk',sp:.018,ph:rc(),pts:P.map(([px,pz])=>[px,Hy(px,pz),pz])})}
    if(hero&&(hero.t==='matsuri'||hero.t==='hanami'))for(let j=0;j<2;j++){const a=rc()*6,b=a+1.5+rc();actors.push({g:'person',i:Math.floor(rc()*7),m:'walk',sp:.03,ph:rc(),pts:[[Math.cos(a)*.42,Math.sin(a)*.42],[Math.cos(b)*.42,Math.sin(b)*.42]].map(([px,pz])=>[px,Hy(px,pz),pz])})}
    L={mat:new T.MeshLambertMaterial(bump?{map:tex,bumpMap:bump,bumpScale:4}:{map:tex}),geo:parts.length?merge(parts):null,tex,bump,top:rl.geo,water:rl.water,actors};texCache.set(kk,L);return L}
  function tileGroup(tile,pos){const L=tileLook(tile,pos),g=new T.Group(),b=new T.Mesh(L.top,[L.mat,sideMat]);b.castShadow=b.receiveShadow=true;g.add(b);
    if(L.water){const w=new T.Mesh(waterGeo,waterMat);w.receiveShadow=true;g.add(w)}
    if(L.geo){const p=new T.Mesh(L.geo,propMat);p.castShadow=true;p.receiveShadow=true;g.add(p)}addActors(g,L);return g}
  const hx=(q,r)=>[SQ3*(q+r/2),1.5*r];
  function w2h(x,z){let q=SQ3/3*x-z/3,r=2/3*z,s=-q-r;let rq=Math.round(q),rr=Math.round(r),rs=Math.round(s);const dq=Math.abs(rq-q),dr=Math.abs(rr-r),ds=Math.abs(rs-s);if(dq>dr&&dq>ds)rq=-rr-rs;else if(dr>ds)rr=-rq-rs;return[rq,rr]}

  /* Freie Felder, Vorschau, Markierungen */
  const slotGeo=new T.CylinderGeometry(.86,.86,.02,6).translate(0,.01,0),slotMesh=new T.InstancedMesh(slotGeo,new T.MeshLambertMaterial({transparent:true,opacity:.75}),600);
  const okRing=new T.InstancedMesh(new T.RingGeometry(.74,.8,6,1).rotateX(-Math.PI/2).rotateY(Math.PI/6),new T.MeshBasicMaterial({color:'#e2789a',transparent:true,opacity:.6,depthWrite:false}),600);okRing.count=0;scene.add(okRing);
  slotMesh.receiveShadow=true;slotMesh.count=0;scene.add(slotMesh);
  const boardG=new T.Group();scene.add(boardG);const lantG=new T.Group();scene.add(lantG);
  const ring=new T.Mesh(new T.RingGeometry(.935,.995,6,1).rotateX(-Math.PI/2).rotateY(Math.PI/6),new T.MeshBasicMaterial({color:'#e2789a',transparent:true,opacity:.8,depthWrite:false,depthTest:false}));ring.visible=false;ring.renderOrder=10;scene.add(ring);
  const ghost=new T.Group();scene.add(ghost);let ghostId=null,gAng=0;
  const badPlate=new T.Mesh(new T.CylinderGeometry(.92,.92,.02,6),new T.MeshBasicMaterial({color:'#c8423a',transparent:true,opacity:.35,depthWrite:false}));badPlate.visible=false;scene.add(badPlate);
  const markG=new T.SphereGeometry(.075,12,8),marks=[0,1,2,3,4,5].map(()=>{const m=new T.Mesh(markG,new T.MeshLambertMaterial({color:'#4f9a5c',emissive:'#222'}));m.material.userData.noSnow=1;m.visible=false;scene.add(m);return m});
  const MC={ok:'#4f9a5c',bad:'#c8423a',no:'#e3a948'};
  // farbige Kanten beim Ausrichten: am Vorschau-Plättchen (dreht mit) und an allen Nachbarn
  const stripGeo=new T.PlaneGeometry(.86,.075).rotateX(-Math.PI/2),stripMat=()=>new T.MeshBasicMaterial({depthTest:false,transparent:true,opacity:.95,toneMapped:false});
  const gStrips=new T.Group();for(let j=0;j<6;j++){const m=new T.Mesh(stripGeo,stripMat()),a=-j*Math.PI/3;m.position.set(Math.cos(a)*.79,TH+.03,Math.sin(a)*.79);m.rotation.y=-a-Math.PI/2;m.renderOrder=11;gStrips.add(m)}
  const nbS=new T.InstancedMesh(stripGeo,stripMat(),36);nbS.count=0;nbS.renderOrder=11;nbS.frustumCulled=false;scene.add(nbS);let nbK='';
  function nbEdges(q,r){const k2=q+','+r+':'+HB.board.size;if(k2===nbK)return;nbK=k2;let n=0;for(const[dq,dr]of HB.DIRS){const p=HB.board.get(key(q+dq,r+dr));if(!p)continue;const[x,z]=hx(p.q,p.r);
    for(let i=0;i<6;i++){const a=-i*Math.PI/3;E3.set(0,-a-Math.PI/2,0);Q.setFromEuler(E3);V.set(x+Math.cos(a)*.79,TH+.03,z+Math.sin(a)*.79);S3.set(1,1,1);M4.compose(V,Q,S3);nbS.setMatrixAt(n,M4);nbS.setColorAt(n,C(Art.edgeCol(p.tile.e[(i+p.rot)%6])));n++}}
    nbS.count=n;nbS.instanceMatrix.needsUpdate=true;if(nbS.instanceColor)nbS.instanceColor.needsUpdate=true}
  /* Blütenblätter */
  const reduceM=matchMedia('(prefers-reduced-motion: reduce)').matches,NP=reduceM?0:(coarse?28:45);
  const petalM=new T.InstancedMesh(new T.PlaneGeometry(.09,.055),new T.MeshLambertMaterial({color:'#f8c3d3',side:T.DoubleSide,transparent:true,opacity:.9}),Math.max(1,NP));petalM.count=NP;scene.add(petalM);
  const pet=Array.from({length:NP},()=>({x:(Math.random()-.5)*30,y:Math.random()*10,z:(Math.random()-.5)*30,v:.004+Math.random()*.006,a:Math.random()*6,w:Math.random()*6}));
  /* Beschriftungen */
  const lbBox=$('lbl3'),labels=[];
  function clearLabels(){labels.length=0;lbBox.textContent=''}
  const lnk=(d,m)=>{if(m.k&&HB.specInfo){d.classList.add('lnk');d.onclick=()=>HB.specInfo(m.k)}};// Schild eines Sonderplättchens führt zu dessen Infos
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
  // angetipptes Banner: Außenrand aller Plättchen des Gebiets, jede Kante in ihrer echten Farbe
  const lanN=new Map(),arS=new T.InstancedMesh(new T.PlaneGeometry(1.02,.1).rotateX(-Math.PI/2),stripMat(),600);arS.count=0;arS.renderOrder=11;arS.frustumCulled=false;scene.add(arS);
  function areaSync(){const A=HB.area;let n=0;if(A&&A.rim)for(const e of A.rim){if(n>=600)break;const[x,z]=hx(e.q,e.r),a=-e.i*Math.PI/3;E3.set(0,-a-Math.PI/2,0);Q.setFromEuler(E3);V.set(x+Math.cos(a)*.82,TH+.035,z+Math.sin(a)*.82);S3.set(1,1,1);M4.compose(V,Q,S3);arS.setMatrixAt(n,M4);arS.setColorAt(n,C(Art.edgeCol(e.c)));n++}
    arS.count=n;arS.instanceMatrix.needsUpdate=true;if(arS.instanceColor)arS.instanceColor.needsUpdate=true}
  function syncBoard(){
    if(G.seed!==seed){clearBoard();seed=G.seed;center()}
    // Zug zurückgenommen oder Feld neu belegt: Plättchen entfernen, die so nicht mehr auf dem Brett liegen (sonst bleibt ein altes Plättchen oder eine alte Drehung stehen)
    const B=HB.board,sig=p=>p.tile.id+':'+p.rot;for(const[k,g]of tiles){const p=B.get(k);if(!p||sig(p)!==g.userData.sig){boardG.remove(g);tiles.delete(k);const i=drops.findIndex(d=>d.g===g);if(i>=0)drops.splice(i,1)}}
    const fresh=tiles.size>0;let mnx=0,mxx=0,mnz=0,mxz=0;
    for(const p of B.values()){const k=key(p.q,p.r),[x,z]=hx(p.q,p.r);mnx=Math.min(mnx,x);mxx=Math.max(mxx,x);mnz=Math.min(mnz,z);mxz=Math.max(mxz,z);
      if(tiles.has(k))continue;const g=tileGroup(p.tile,p);g.userData.sig=sig(p);g.position.set(x,0,z);g.rotation.y=-p.rot*Math.PI/3;boardG.add(g);tiles.set(k,g);
      if(fresh&&!reduceM){g.position.y=.5;drops.push({g,t0:performance.now()})}}
    tgtMin=[mnx-3,mnz-3];tgtMax=[mxx+3,mxz+3];
    const last=HB.lastPlaced();
    if(last){const[x,z]=hx(last.q,last.r);ring.position.set(x,TH+.02,z);ring.material.color.set(last.color);ring.visible=true}else ring.visible=false;
    clearLabels();lantG.clear();
    for(const m of HB.markers()){const[x,z]=hx(m.q,m.r);
      if(m.type==='task'){const d=el('div','lb3 wish3',m.txt);if(Art.iconURL){const im=new Image();im.src=Art.iconURL(m.t);im.alt='';im.style.cssText='width:16px;height:16px;border-radius:50%;vertical-align:-4px;margin-right:4px';d.prepend(im)}d.style.borderColor=(Art.TASKCOL||Art.DARKER)[m.t];d.title='Antippen: Gebiet dieses Auftrags zeigen';d.classList.add('lnk');{const A=HB.area;if(HB.areaOn(m.q,m.r))d.classList.add('on')}d.onclick=()=>HB.areaTap(m.q,m.r,m.t);addLabel(d,x,TH+.55,z)}
      else if(m.type==='flag'){const d=el('div','lb3 flag3','⚑'),A=HB.area;d.style.background=(Art.TASKCOL||{})[m.t]||'#e0648c';d.title='Antippen: Gebiet dieses Banners zeigen';if(HB.areaOn(m.q,m.r))d.classList.add('on');d.onclick=()=>HB.flagTap(m.q,m.r);addLabel(d,x-.28,TH+.75,z)}// Banner antippen zeigt sein Gebiet
      else if(m.type==='spec'&&HB.specBtn){const d=el('button');d.type='button';HB.specBtn(d,m);d.classList.add('lb3');d.onclick=()=>HB.specInfo(m.k);addLabel(d,x+.3,TH+.75,z)}
      else if(m.type==='heart'&&Art.lantern3){const L=Art.lantern3(T),y0=TH+.62;L.scale.setScalar(.36);L.position.set(x,y0,z);L.userData.y0=y0;L.userData.ph=x*1.7+z*.9;L.rotation.y=L.userData.ph;lantG.add(L);// Himmelslaterne schwebt über dem Plättchen, darunter ihre Punkte (+X zählt mit jeder passenden Nachbarkante hoch)
        const lk=m.q+','+m.r,d=el('div','lb3 lan3 lnk','+'+(m.n||0));d.title='Antippen: passende Kanten zeigen';d.onclick=()=>HB.lanTap(m.q,m.r);if(lanN.has(lk)&&m.n>lanN.get(lk))d.classList.add('pop');lanN.set(lk,m.n||0);addLabel(d,x+.5,TH+.42,z+.1)}
      else if(m.type==='feat'){const d=el('div','lb3 feat3');d.innerHTML=Art.ringSVG?Art.ringSVG(m.ring):'';if(m.title)d.title=m.title;lnk(d,m);addLabel(d,x+.3,TH+.75,z)}}
    areaSync()
  }
  function syncSlots(){const cur=HB.curTile(),dark=HB.dark;let i=0,j=0;const c1=C(dark?'#5a4658':'#fffaf6'),c2=C(dark?'#3a2c40':'#efd0da');
    for(const[,[q,r]]of HB.slots){if(i>=600)break;const[x,z]=hx(q,r),ok=cur&&HB.check(q,r).ok;M4.makeTranslation(x,0,z);slotMesh.setMatrixAt(i,M4);slotMesh.setColorAt(i,ok?c1:c2);i++;if(ok){M4.makeTranslation(x,.024,z);okRing.setMatrixAt(j++,M4)}}
    slotMesh.count=i;okRing.count=j;okRing.instanceMatrix.needsUpdate=true;slotMesh.instanceMatrix.needsUpdate=true;if(slotMesh.instanceColor)slotMesh.instanceColor.needsUpdate=true}
  // Plättchen der Mitspieler: halbtransparente Kopien des aktuellen Plättchens mit Rand in Spielerfarbe
  const others=[];let othId='',lastOthK='';
  function syncOthers(){const cur=HB.curTile(),gs=cur&&HB.ghosts?HB.ghosts().filter(g=>g.kind!=='bubble'):[],id=cur?G.seed+':'+cur.id:'';
    if(id!==othId){for(const o of others)scene.remove(o.g);others.length=0;othId=id}
    while(others.length<gs.length&&cur){const g=tileGroup(cur);const tr=x=>{const w=x===waterMat;x=x.clone();x.transparent=true;x.depthWrite=!w;return x};g.traverse(m=>{if(m.material){if(m.material===waterMat)m.renderOrder=1;m.material=Array.isArray(m.material)?m.material.map(tr):tr(m.material);m.castShadow=false}});// Boden schreibt Tiefe und das Wasser kommt danach: sonst scheint die Wasserfläche (liegt über das ganze Feld knapp unter dem Boden) durch den halbdurchsichtigen Boden und das Plättchen wirkt überflutet
      const rim=new T.Mesh(cornerBand(T,.84,.96,0,.26).rotateX(-Math.PI/2).rotateY(Math.PI/6),new T.MeshBasicMaterial({transparent:true,opacity:.95,depthTest:false,side:T.DoubleSide}));rim.position.y=TH+.03;rim.renderOrder=12;g.add(rim);scene.add(g);others.push({g,rim})}
    others.forEach((o,i)=>{const gh=gs[i];o.g.visible=!!gh;if(!gh)return;const[x,z]=hx(gh.q,gh.r);o.g.position.set(x,gh.kind==='active'?.22:.14,z);o.g.rotation.y=-gh.rot*Math.PI/3;o.rim.material.color.set(gh.color);
      const op=gh.kind==='active'?.75:.45;o.g.traverse(m=>{if(m.material&&m!==o.rim)for(const x of[].concat(m.material))x.opacity=op})});
    return gs.length}
  function syncGhost(t){
    const cur=HB.curTile(),pv=HB.sel||HB.hover,rot=HB.rot;
    if(cur&&ghostId!==G.seed+':'+cur.id){ghost.clear();ghost.add(tileGroup(cur),gStrips);gStrips.children.forEach((m,j)=>m.material.color.set(Art.edgeCol(cur.e[j])));ghostId=G.seed+':'+cur.id}
    const show=!!(cur&&pv&&HB.slots.has(key(pv[0],pv[1])));ghost.visible=show;nbS.visible=show;badPlate.visible=false;marks.forEach(m=>m.visible=false);ptsEl.hidden=true;
    if(!show)return;const[x,z]=hx(pv[0],pv[1]),ev=HB.check(pv[0],pv[1]),lift=(HB.sel?.34:.26)+(reduceM?0:Math.sin(t/420)*.025);
    ghost.userData.h=pv;ghost.position.set(x,lift,z);nbEdges(pv[0],pv[1]);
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
      if(cur){M.top.add(tileGroup(cur));const n=Math.min(5,left-1);for(let i=0;i<n;i++){const b=new T.Mesh(tileGeo,[M.plain,sidePlain]);b.position.y=-(i+1)*(TH+.025);b.rotation.y=i%2?.08:-.05;M.stack.add(b)}}}
    const tg=-rot*Math.PI/3,tgt=tg+2*Math.PI*Math.round((M.ang-tg)/(2*Math.PI));const moving=Math.abs(tgt-M.ang)>.002;
    if(!moving&&M.drawn===k+rot)return;M.ang+=(tgt-M.ang)*(reduceM?1:.25);M.top.rotation.y=M.ang;M.r2.render(M.s2,M.c2);M.drawn=moving?'':k+rot}

  /* Licht passend zum Hell-/Dunkelmodus */
  let litDark=null,litSnow=null;
  function light(){const dark=HB.dark,sn=!!HB.settings.snow;litDark=dark;litSnow=sn;if(sn)snowAll(scene);uSnow.value=sn?1:0;petalM.material.color.set(sn?'#ffffff':'#f8c3d3');petalM.material.emissive.set(sn?'#8a96b0':'#000000');
    hemi.color.set(dark?(sn?'#b4bfe8':'#b9b4e6'):sn?'#eef4ff':'#eaf1ff');hemi.groundColor.set(dark?(sn?'#2c3042':'#3a2c40'):sn?'#c9d2e4':'#e7b9a6');hemi.intensity=dark?1.05:1.35;sun.color.set(dark?(sn?'#d8dcff':'#ffc79a'):sn?'#fff4e6':'#ffe3bd');sun.intensity=dark?1.7:sn?2.8:3.1;scene.fog.color.set(dark?(sn?'#232836':'#2b2130'):sn?'#e8eef6':'#f6dde2');ground.material.opacity=dark?.25:.14;sideMat.color.set(dark?'#c9b9aa':'#ffffff');bkey=skey=''}

  function resize(){R.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();force=true}
  glc.addEventListener('webglcontextrestored',()=>{force=true;bkey=skey=''});
  addEventListener('resize',()=>{if(on)resize()});

  /* Zeichnet nur, wenn sich etwas geändert hat. Reine Zierde (Blütenblätter, schwebendes Plättchen) läuft mit
     halber Bildrate, Schatten werden nur bei echten Änderungen neu berechnet. Das schont Akku und schwache Geräte. */
  sun.shadow.autoUpdate=false;
  let lastCamK='',lastGhostK='',lastDraw=0,force=true,quality=2,slowN=0,slowA=0,lastT=0,looping=false,shC=null,shOld=false;// shC: Kamera beim letzten Schattenbild, shOld: Schatten beim Ziehen bewusst nicht erneuert
  function lowerQuality(){quality--;slowN=0;if(quality===1)R.setPixelRatio(1);else if(quality===0){R.shadowMap.enabled=false;sun.castShadow=false;propMat.needsUpdate=true;sideMat.needsUpdate=true;for(const L of texCache.values())L.mat.needsUpdate=true}force=true}
  const calm=ms=>window.HBidle?HBidle.pace(ms):ms;// ohne Eingabe seltener zeichnen
  function loop(t){if(!on||(window.HBidle&&HBidle.sleeping())){looping=false;return}requestAnimationFrame(loop);G=HB.G;const dtRaw=t-lastT;lastT=t;
    if(!G){if(seed!==null){clearBoard();seed=null;bkey=skey='';force=true}if(force){force=false;placeCam();R.render(scene,camera)}return}
    let dirty=force,camOnly=false;force=false;
    if(litDark!==HB.dark||litSnow!==!!HB.settings.snow){light();dirty=true}
    const bk=G.seed+'|'+G.placed.length+'|'+(G.rev||0)+'|'+G.taskDone.length+'|'+G.taskFail.length+'|'+G.blessed.length+'|'+HB.areaRev;if(bk!==bkey){bkey=bk;syncBoard();skey='';dirty=true}
    if(litSnow&&dirty)snowAll(scene);
    const cur=HB.curTile(),sk=bk+'|'+HB.rot+'|'+(cur?cur.id:'-')+'|'+G.done+'|'+HB.dark;if(sk!==skey){skey=sk;syncSlots();dirty=true}
    clampT();placeCam();
    const camK=cam3.tx.toFixed(3)+','+cam3.tz.toFixed(3)+','+cam3.dist.toFixed(3)+','+cam3.yaw.toFixed(4)+','+innerWidth+'x'+innerHeight;if(camK!==lastCamK){lastCamK=camK;camOnly=!dirty;dirty=true}else if(shOld&&ptr.size===0)dirty=true;// nach dem Ziehen einmal genau nachrechnen
    const now=performance.now();if(drops.length){dirty=true;camOnly=false}
    drops=drops.filter(d=>{const f=Math.min(1,(now-d.t0)/320);d.g.position.y=.5*(1-f)*(1-f)-(f>.85?Math.sin((f-.85)/.15*Math.PI)*.02:0);if(f>=1)d.g.position.y=0;return f<1});
    const gAng0=gAng;syncGhost(t);
    {const gs=HB.ghosts?HB.ghosts():[],ok=gs.map(g=>g.kind+g.q+','+g.r+','+g.rot+g.color).join('|')+(cur?cur.id:'');if(ok!==lastOthK){lastOthK=ok;syncOthers();dirty=true;camOnly=false}}
    const ghostK=ghost.visible?ghost.position.x+','+ghost.position.z+','+!!HB.sel+','+(cur?cur.id:''):'';if(ghostK!==lastGhostK||Math.abs(gAng-gAng0)>1e-4){lastGhostK=ghostK;dirty=true;camOnly=false}
    const petalsOn=NP>0&&!!HB.settings.petals;if(petalM.visible!==petalsOn){petalM.visible=petalsOn;dirty=true;camOnly=false}
    const animOn=!reduceM&&HB.settings.anim!==false&&quality>0;
    const ambient=(animOn||petalsOn||(ghost.visible&&!reduceM))&&!document.querySelector('.ov:not([hidden])');
    if(!dirty&&!(ambient&&t-lastDraw>=(coarse?calm(30):animOn?15:30))){drawMini();return}
    if(animOn){uTime.value=t/1000;const ts=uTime.value;for(const g of tiles.values()){const A=g.userData.act;if(A)for(let i=0;i<A.length;i++)A[i](ts)}scene.fog.near=cam3.dist*1.6;scene.fog.far=cam3.dist*5;
      waterMat.bumpMap.offset.set(ts*.035,ts*.022);for(const L of lantG.children){const u=L.userData;L.position.y=u.y0+Math.sin(ts*1.2+u.ph)*.035;L.rotation.y=u.ph+ts*.15}
      const bc=frac(ts/38),bx=(bc*2-1)*(cam3.dist*1.3+6);birdG.visible=bc<.75;birdG.position.set(cam3.tx+bx*1.33,2.1+Math.sin(ts*.4)*.15,cam3.tz-1+bx*.35);birdG.rotation.y=-.26;
      for(const[w1,w2,i]of birds){const f=Math.sin(ts*5.5+i*1.3)*.55;w1.rotation.x=-f;w2.rotation.x=f}}else if(birdG.visible){birdG.visible=false}
    // läuft die belebte Landschaft dauerhaft zäh, Qualität senken (zuletzt Schatten und Bewegung aus)
    if(animOn&&!dirty&&ptr.size===0&&!HB.settings.keepq){if(dtRaw>48&&dtRaw<400)slowA++;else slowA=Math.max(0,slowA-2);if(slowA>120){slowA=0;lowerQuality()}}
    // läuft es beim Ziehen dauerhaft zäh, Qualität senken: erst Auflösung, dann Schatten
    if(ptr.size>0&&dirty&&quality>0){if(dtRaw>42&&dtRaw<400)slowN++;else if(dtRaw<28)slowN=Math.max(0,slowN-1);if(slowN>45)lowerQuality()}
    const dt=Math.min(6,(t-lastDraw)/16.7)||1;lastDraw=t;
    /* Bewegt sich nur die Kamera, reicht das vorhandene Schattenbild, bis sich der Ausschnitt merklich verschiebt (es ist größer als das Bild) */
    if(dirty)shOld=!!(camOnly&&shC&&Math.hypot(cam3.tx-shC.x,cam3.tz-shC.z)<shC.sd*.15&&Math.abs(cam3.dist-shC.d)<shC.d*.12);
    if(dirty&&!shOld&&R.shadowMap.enabled){const sd=Math.max(7,Math.min(34,cam3.dist*.95));shC={x:cam3.tx,z:cam3.tz,d:cam3.dist,sd};sun.position.set(cam3.tx-sd*.85,sd*.95,cam3.tz+sd*.5);sun.target.position.set(cam3.tx,0,cam3.tz);
      const sc=sun.shadow.camera;if(sc.right!==sd){sc.left=sc.bottom=-sd;sc.right=sc.top=sd;sc.near=.5;sc.far=sd*4;sc.updateProjectionMatrix()}sun.shadow.needsUpdate=true}
    if(petalsOn){for(let i=0;i<NP;i++){const q=pet[i];q.y-=q.v*(1+cam3.dist/12)*dt;q.x+=(Math.sin(t/1400+q.w)*.004+.003)*dt;q.a+=.02*dt;
      const sp=cam3.dist*1.1;if(q.y<0||Math.abs(q.x-cam3.tx)>sp||Math.abs(q.z-cam3.tz)>sp){q.y=cam3.dist*.45*(.4+Math.random()*.6);q.x=cam3.tx+(Math.random()-.5)*2*sp;q.z=cam3.tz+(Math.random()-.5)*2*sp}
      E3.set(q.a,q.a*.7,q.w);Q.setFromEuler(E3);M4.compose(V.set(q.x,q.y,q.z),Q,litSnow?S3.set(.75,1,1.2):S3.set(1,1,1));petalM.setMatrixAt(i,M4)}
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
      cam3.dist=Math.max(5,Math.min(40,pinch.dist*pinch.d/Math.max(20,d)));let da=an-pinch.an;da=Math.atan2(Math.sin(da),Math.cos(da));if(Math.abs(da)>.12||pinch.rot){pinch.rot=true;cam3.yaw=pinch.yaw+da}
      placeCam();const g=groundAt(mx,my);if(g&&pinch.g){cam3.tx+=pinch.g[0]-g[0];cam3.tz+=pinch.g[1]-g[1]}return}
    if(drag){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>7)drag.moved=true;
      if(drag.moved){if(drag.btn===2||e.shiftKey){cam3.yaw=drag.yaw-dx*.006}else{placeCam();const g=groundAt(e.clientX,e.clientY);if(g&&drag.g){cam3.tx+=drag.g[0]-g[0];cam3.tz+=drag.g[1]-g[1]}}}}
    else if(e.pointerType==='mouse'&&HB.G){const h=pick(e.clientX,e.clientY);HB.hover=h&&HB.slots.has(key(h[0],h[1]))?h:null;glc.style.cursor=HB.hover||(HB.iconAt&&HB.iconAt(e.clientX,e.clientY))?'pointer':'grab'}});
  const endPtr=e=>{const was=drag;ptr.delete(e.pointerId);if(ptr.size<2)pinch=null;
    if(was&&!was.moved&&ptr.size===0&&e.type==='pointerup'){if(was.btn===2)HB.rotate(1);else if(!(HB.iconTap&&HB.iconTap(e.clientX,e.clientY)))HB.tap(pick(e.clientX,e.clientY),e.pointerType==='mouse')}
    drag=null};
  glc.addEventListener('pointerup',endPtr);glc.addEventListener('pointercancel',endPtr);glc.addEventListener('contextmenu',e=>e.preventDefault());
  glc.addEventListener('wheel',e=>{e.preventDefault();const g0=groundAt(e.clientX,e.clientY);cam3.dist=Math.max(5,Math.min(40,cam3.dist*Math.exp(e.deltaY*.0012)));placeCam();const g1=groundAt(e.clientX,e.clientY);if(g0&&g1){cam3.tx+=g0[0]-g1[0];cam3.tz+=g0[1]-g1[1]}},{passive:false});
  addEventListener('keydown',e=>{if(!on||!HB.G||e.target.tagName==='INPUT')return;if(e.key==='q'||e.key==='Q')cam3.yaw+=Math.PI/6;if(e.key==='w'||e.key==='W')cam3.yaw-=Math.PI/6;if(e.key==='c'||e.key==='C')center()});

  return{
    show(){on=true;force=true;glc.hidden=false;document.body.classList.add('v3');resize();if(!looping){looping=true;requestAnimationFrame(loop)}},
    _wake(){if(on&&!looping){looping=true;force=true;lastT=performance.now();slowA=slowN=0;requestAnimationFrame(loop)}},
    hide(){on=false;glc.hidden=true;document.body.classList.remove('v3');lbBox.textContent='';labels.length=0;ptsEl.hidden=true;bkey=skey=''},
    reset(){center()},
    focus(q,r){const[x,z]=hx(q,r);cam3.tx=x;cam3.tz=z+.6;clampT();placeCam();force=true},
    info:()=>({calls:R.info.render.calls,tris:R.info.render.triangles,tex:R.info.memory.textures,geo:R.info.memory.geometries,quality}),
    _proj(q,r){const[x,z]=hx(q,r);V.set(x,TH,z).project(camera);return[(V.x+1)/2*innerWidth,(1-V.y)/2*innerHeight]}
  };
}

(window.HBViews=window.HBViews||{})['3d']=(HB,Art)=>{try{return init3d(T,HB,Art)}catch(e){console.warn('3D nicht verfügbar',e);return null}};
dispatchEvent(new Event('hb-view'));
/* Eckmarken statt Ring (Mitspieler-Plättchen): Band zwischen zwei Sechsecken, nur ein Stück an jeder Ecke, damit die Kantenfarben frei bleiben */
function cornerBand(T,r0,r1,start,f){const v=[],P=(r,i)=>{const a=start+i*Math.PI/3;return[Math.cos(a)*r,Math.sin(a)*r]},L=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  for(let i=0;i<6;i++){const o0=P(r1,i),o1=P(r1,i+1),i0=P(r0,i),i1=P(r0,i+1);for(const[t0,t1]of[[0,f],[1-f,1]]){const A=L(i0,i1,t0),B=L(o0,o1,t0),C=L(o0,o1,t1),D=L(i0,i1,t1);v.push(...A,0,...B,0,...C,0,...A,0,...C,0,...D,0)}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.computeVertexNormals();return g}
