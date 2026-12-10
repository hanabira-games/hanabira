/* Hanabira – flache 2D-Ansicht (Papier, gemalte Plättchen von oben).
   Kennt keine Spielregeln: liest alles über HB und meldet Eingaben über HB.tap/HB.rotate. */
(window.HBViews=window.HBViews||{})['2d']=function(HB,Art){
  const cv=document.getElementById('cv'),cx=cv.getContext('2d'),{SQ3,key}=HB,HS=46;
  let W=0,H=0,dpr=1,paper=null,paperDark=null,paperSnow=null,on=false,seed=null,looping=false,drawKey='',lastDraw=0,petK=1;
  const cam={x:0,y:0,z:1};
  /* Bilder der Plättchen, je Spiel zwischengespeichert */
  const CR=84,CW=Math.ceil(CR*2.8),imgCache=new Map();
  function tileImg(tile,rot){const sn=!!HB.settings.snow,k=tile.id+'_'+rot+(sn?'s':'');let c=imgCache.get(k);if(!c){c=document.createElement('canvas');c.width=c.height=CW;const g=c.getContext('2d');g.translate(CW/2,CW/2);Art.drawTile(g,tile,rot,CR*.97);if(sn)powder(g,tile.id);imgCache.set(k,c)}return c}
  /* Weihnachts-Modus: fleckiger Puderschnee über dem gemalten Plättchen; Wasser bleibt frei, die Farben scheinen durch */
  let snowMask=null;
  function noise2(W,s,seed){const n=Math.ceil(W/s)+2,v=new Float32Array(n*n);let a=seed;for(let i=0;i<v.length;i++){a=(a*16807)%2147483647;v[i]=a/2147483647}
    return(x,y)=>{x/=s;y/=s;const xi=x|0,yi=y|0,fx=x-xi,fy=y-yi,u=fx*fx*(3-2*fx),w=fy*fy*(3-2*fy),i=yi*n+xi;return v[i]+(v[i+1]-v[i])*u+(v[i+n]-v[i])*w+(v[i]-v[i+1]-v[i+n]+v[i+n+1])*u*w}}
  /* Schnee liegt in klaren Flecken mit Kante: helle, oben liegende Stellen (Kronen, Dächer) bekommen eher Schnee, Schatten und Wasser kaum;
     unter jedem Fleck ein feiner bläulicher Rand, dazu einzelne Glitzerpunkte */
  function powder(g,id){const M=CW*2;if(!snowMask){const a=noise2(M,22,7),b=noise2(M,7,13),c=noise2(M,2.2,29);snowMask=new Float32Array(M*M);
      for(let y=0;y<M;y++)for(let x=0;x<M;x++)snowMask[y*M+x]=a(x,y)*.45+b(x,y)*.35+c(x,y)*.2}
    const im=g.getImageData(0,0,CW,CW),d=im.data,hid=[...String(id)].reduce((h,ch)=>(h*31+ch.charCodeAt(0))>>>0,7),ox=(hid*37)%(CW-4),oy=(hid*61)%(CW-4);
    const cov=(x,y,l)=>{const n=snowMask[(y+oy)*M+x+ox]+(l-.55)*.3,u=Math.min(1,Math.max(0,(n-.555)/.05));return u*u*(3-2*u)};
    const src=new Uint8ClampedArray(d);let rs=hid||1;const rnd=()=>{rs=(rs*16807)%2147483647;return rs/2147483647};
    for(let y=0;y<CW;y++)for(let x=0;x<CW;x++){const i=(y*CW+x)*4;if(!d[i+3])continue;const r=src[i],gg=src[i+1],b=src[i+2],l=(r*.3+gg*.55+b*.15)/255,wat=Math.min(1,Math.max(0,(b-r-30)/50));
      const m=cov(x,y,l)*(1-wat*.9);
      if(m>.02){const s=m*.9;d[i]=r+(246-r)*s;d[i+1]=gg+(249-gg)*s;d[i+2]=b+(255-b)*s;if(rnd()<.012){d[i]=d[i+1]=d[i+2]=255}continue}
      // Schattenkante unter einem Schneefleck (Licht von oben links)
      if(x>1&&y>1&&!wat){const j=((y-2)*CW+x-2)*4,lj=(src[j]*.3+src[j+1]*.55+src[j+2]*.15)/255,e=cov(x-2,y-2,lj);if(e>.3){d[i]=r*.86+150*.14*e;d[i+1]=gg*.86+165*.14*e;d[i+2]=b*.86+200*.14*e}}}
    g.putImageData(im,0,0)}
  function makePaper(){const dark=HB.dark,sn=!!HB.settings.snow;paperDark=dark;paperSnow=sn;const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');let a=7;const r=()=>{a=(a*16807)%2147483647;return a/2147483647};
    g.fillStyle=dark?(sn?'#1d2030':'#211d2a'):sn?'#eef1f4':'#f3eadb';g.fillRect(0,0,256,256);
    for(let i=0;i<1400;i++){g.fillStyle=dark?`rgba(255,240,250,${r()*.04})`:`rgba(120,90,60,${r()*.05})`;g.fillRect(r()*256,r()*256,1+r()*2,1)}
    for(let i=0;i<40;i++){g.strokeStyle=dark?'rgba(255,230,240,.03)':'rgba(140,110,80,.06)';g.lineWidth=.6;g.beginPath();const x=r()*256,y=r()*256;g.moveTo(x,y);g.quadraticCurveTo(x+r()*20,y+r()*10,x+r()*30-10,y+r()*30-10);g.stroke()}
    paper=cx.createPattern(c,'repeat')}
  function resize(){dpr=Math.min(devicePixelRatio||1,2);W=innerWidth;H=innerHeight;cv.width=W*dpr;cv.height=H*dpr;makePaper()}
  addEventListener('resize',()=>{if(on)resize()});
  const w2s=(q,r)=>[cam.x+HS*SQ3*(q+r/2)*cam.z,cam.y+HS*1.5*r*cam.z];
  function s2h(sx,sy){const x=(sx-cam.x)/cam.z,y=(sy-cam.y)/cam.z;let q=(SQ3/3*x-y/3)/HS,r=(2/3*y)/HS,s=-q-r;let rq=Math.round(q),rr=Math.round(r),rs=Math.round(s);const dq=Math.abs(rq-q),dr=Math.abs(rr-r),ds=Math.abs(rs-s);if(dq>dr&&dq>ds)rq=-rr-rs;else if(dr>ds)rr=-rq-rs;return[rq,rr]}
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const petals=Array.from({length:reduce?0:16},()=>({x:Math.random()*innerWidth,y:Math.random()*innerHeight,v:.3+Math.random()*.5,a:Math.random()*6,s:3+Math.random()*3,w:Math.random()*6}));
  const MC={ok:'#4f9a5c',bad:'#c8423a',no:'#e3a948'};

  function frame(t){
    if(!on){looping=false;return}requestAnimationFrame(frame);
    /* nur neu zeichnen, wenn sich etwas geändert hat; mit Blütenblättern höchstens 30 Bilder/s */
    {const g=HB.G,c=g&&HB.curTile(),k=[cam.x,cam.y,cam.z,W,H,HB.rot,HB.sel,HB.hover,HB.dark,!!HB.settings.snow,g&&g.seed,g&&g.rev,g&&g.n,g&&g.placed&&g.placed.length,g&&HB.board.size,c&&c.id,g&&g.heartOn,g&&g.useStore,g&&g.turn,g&&HB.ghosts?HB.ghosts().map(e=>e.u+':'+e.q+','+e.r+','+e.rot+e.kind).join(';'):''].join('|'),pet=HB.settings.petals&&petals.length;
      if(k===drawKey&&t-lastDraw<(pet?30:500))return;drawKey=k;petK=Math.min(4,(t-lastDraw)/16.7);lastDraw=t}
    if(paperDark!==HB.dark||paperSnow!==!!HB.settings.snow)makePaper();
    cx.setTransform(dpr,0,0,dpr,0,0);cx.fillStyle=paper||'#f3eadb';cx.fillRect(0,0,W,H);
    const G=HB.G;
    if(G){
      if(G.seed!==seed){seed=G.seed;imgCache.clear()}
      const board=HB.board,sc=HS*cam.z/CR,cur=HB.curTile(),k=cam.z,dark=HB.dark;
      for(const[,[q,r]]of HB.slots){const[x,y]=w2s(q,r);if(x<-80||y<-80||x>W+80||y>H+80)continue;const ok=cur&&HB.check(q,r).ok;
        Art.hexPath(cx,HS*cam.z*.9,x,y);cx.fillStyle=ok?(dark?'rgba(226,120,154,.16)':'rgba(226,120,154,.12)'):'rgba(140,120,120,.06)';cx.fill();cx.setLineDash([4,5]);cx.strokeStyle=ok?'rgba(185,80,111,.55)':'rgba(140,120,120,.3)';cx.lineWidth=1.2;cx.stroke();cx.setLineDash([])}
      const list=[...board.values()].sort((a,b)=>a.r-b.r||a.q-b.q);
      for(const p of list){const[x,y]=w2s(p.q,p.r);if(x<-120||y<-120||x>W+120||y>H+140)continue;cx.drawImage(tileImg(p.tile,p.rot),x-CW/2*sc,y-CW/2*sc,CW*sc,CW*sc)}
      for(const m of HB.markers()){const[x,y]=w2s(m.q,m.r);
        if(m.type==='task')Art.badge(cx,x,y,k*1.1,m.t,m.txt);
        else if(m.type==='flag'&&Art.flagMark)Art.flagMark(cx,x-20*k,y-18*k,k*1.1,m.t);
        else if(m.type==='heart'&&Art.heartMark)Art.heartMark(cx,x+22*k,y-14*k,k*1.1);
        else if(m.type==='feat')m.ring.forEach((f,i)=>{const a=(-60*i)*Math.PI/180;cx.fillStyle=f?'#c8423a':'rgba(255,255,255,.75)';cx.strokeStyle='rgba(120,40,40,.5)';cx.lineWidth=1;cx.beginPath();cx.arc(x+Math.cos(a)*30*k,y+8*k+Math.sin(a)*30*k*.55,2.6*k,0,7);cx.fill();cx.stroke()})}
      const last=HB.lastPlaced();
      if(last){const[x,y]=w2s(last.q,last.r);Art.hexPath(cx,HS*cam.z*.97,x,y);cx.strokeStyle=last.color;cx.globalAlpha=.75;cx.lineWidth=2.5;cx.stroke();cx.globalAlpha=1}
      // Plättchen der Mitspieler: wer am Zug ist und Vorschläge (halbtransparent, Rand in Spielerfarbe)
      if(cur&&HB.ghosts)for(const gh of HB.ghosts()){if(gh.kind==='bubble')continue;const[x,y]=w2s(gh.q,gh.r);cx.globalAlpha=gh.kind==='active'?.7:.45;cx.drawImage(tileImg(cur,gh.rot),x-CW/2*sc,y-CW/2*sc-4*k,CW*sc,CW*sc);cx.globalAlpha=1;
        Art.hexPath(cx,HS*k*.95,x,y-4*k);cx.strokeStyle=gh.color;cx.lineWidth=3;cx.setLineDash(gh.kind==='active'?[]:[7,5]);cx.stroke();cx.setLineDash([])}
      const pv=HB.sel||HB.hover;
      if(cur&&pv&&HB.slots.has(key(pv[0],pv[1]))){const[x,y]=w2s(pv[0],pv[1]);const ev=HB.check(pv[0],pv[1]);
        // farbige Kanten der Nachbarn und des Plättchens: so sieht man beim Drehen sofort, was zusammenpasst
        const strip=(sx,sy,i,c)=>{const a0=(30-60*i)*Math.PI/180,a1=(-30-60*i)*Math.PI/180,rr=HS*k*.9,sh=.12;const p0=[sx+Math.cos(a0)*rr,sy+Math.sin(a0)*rr],p1=[sx+Math.cos(a1)*rr,sy+Math.sin(a1)*rr];
          cx.strokeStyle=Art.edgeCol(c);cx.lineWidth=4.2*k;cx.lineCap='round';cx.beginPath();cx.moveTo(p0[0]+(p1[0]-p0[0])*sh,p0[1]+(p1[1]-p0[1])*sh);cx.lineTo(p1[0]+(p0[0]-p1[0])*sh,p1[1]+(p0[1]-p1[1])*sh);cx.stroke()};
        for(const[dq,dr]of HB.DIRS){const n=board.get(key(pv[0]+dq,pv[1]+dr));if(!n)continue;const[nx,ny]=w2s(n.q,n.r);for(let i=0;i<6;i++)strip(nx,ny,i,n.tile.e[(i+n.rot)%6])}
        cx.globalAlpha=HB.sel?.95:.75;cx.drawImage(tileImg(cur,HB.rot),x-CW/2*sc,y-CW/2*sc-6*k,CW*sc,CW*sc);cx.globalAlpha=1;
        for(let i=0;i<6;i++)strip(x,y-6*k,i,cur.e[(i+HB.rot)%6]);
        if(!ev.ok){Art.hexPath(cx,HS*k,x,y-6*k);cx.fillStyle='rgba(200,66,58,.28)';cx.fill()}
        ev.marks.forEach((m,i)=>{if(!m)return;const a=(-60*i)*Math.PI/180;cx.fillStyle=MC[m];cx.strokeStyle='#fff';cx.lineWidth=1.5;cx.beginPath();cx.arc(x+Math.cos(a)*HS*k*.74,y-6*k+Math.sin(a)*HS*k*.74,4.5*k,0,7);cx.fill();cx.stroke()});
        if(ev.ok){const txt=HB.preview(pv[0],pv[1]);if(txt){cx.font='700 14px "Zen Maru Gothic",sans-serif';cx.textAlign='center';const tw=cx.measureText(txt).width+16;cx.fillStyle='rgba(251,246,238,.95)';cx.beginPath();cx.roundRect(x-tw/2,y-HS*k-34,tw,24,12);cx.fill();cx.fillStyle='#b9506f';cx.textBaseline='middle';cx.fillText(txt,x,y-HS*k-22)}}}
    }
    if(HB.settings.petals)for(const p of petals){p.y+=p.v*petK;p.x+=(Math.sin(t/1400+p.w)*.5+.2)*petK;p.a+=.02*petK;if(p.y>H+10){p.y=-10;p.x=Math.random()*W}if(p.x>W+10)p.x=-10;
      cx.save();cx.translate(p.x,p.y);if(paperSnow){cx.fillStyle='rgba(255,255,255,.95)';cx.strokeStyle='rgba(120,140,175,.45)';cx.lineWidth=1;cx.beginPath();cx.arc(0,0,p.s*.6,0,7);cx.fill();cx.stroke()}else{cx.rotate(p.a);cx.fillStyle='rgba(240,160,185,.75)';cx.beginPath();cx.ellipse(0,0,p.s,p.s*.55,0,0,7);cx.fill()}cx.restore()}
  }

  /* Eingabe: ziehen verschiebt, zwei Finger oder Mausrad zoomen */
  const ptr=new Map();let drag=null,pinch=null;
  function zoomAt(mx,my,z,base){z=Math.max(.35,Math.min(2.4,z));const b=base||{cx:cam.x,cy:cam.y,z:cam.z};cam.x=mx-(mx-b.cx)*z/b.z;cam.y=my-(my-b.cy)*z/b.z;cam.z=z}
  cv.addEventListener('pointerdown',e=>{cv.setPointerCapture(e.pointerId);ptr.set(e.pointerId,[e.clientX,e.clientY]);
    if(ptr.size===1)drag={x:e.clientX,y:e.clientY,cx:cam.x,cy:cam.y,moved:false,btn:e.button};
    else if(ptr.size===2){const[a,b]=[...ptr.values()];pinch={d:Math.hypot(a[0]-b[0],a[1]-b[1]),z:cam.z,mx:(a[0]+b[0])/2,my:(a[1]+b[1])/2,cx:cam.x,cy:cam.y};drag=null}});
  cv.addEventListener('pointermove',e=>{
    if(ptr.has(e.pointerId))ptr.set(e.pointerId,[e.clientX,e.clientY]);
    if(pinch&&ptr.size===2){const[a,b]=[...ptr.values()];const d=Math.hypot(a[0]-b[0],a[1]-b[1]);zoomAt(pinch.mx,pinch.my,pinch.z*d/pinch.d,pinch);const mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2;cam.x+=mx-pinch.mx;cam.y+=my-pinch.my;return}
    if(drag){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>7)drag.moved=true;if(drag.moved){cam.x=drag.cx+dx;cam.y=drag.cy+dy}}
    else if(e.pointerType==='mouse'&&HB.G){const h=s2h(e.clientX,e.clientY);HB.hover=HB.slots.has(key(h[0],h[1]))?h:null;cv.style.cursor=HB.hover?'pointer':'grab'}});
  const endPtr=e=>{const was=drag;ptr.delete(e.pointerId);if(ptr.size<2)pinch=null;
    if(was&&!was.moved&&ptr.size===0&&e.type==='pointerup'){if(was.btn===2)HB.rotate(1);else HB.tap(s2h(e.clientX,e.clientY),e.pointerType==='mouse')}
    drag=null};
  cv.addEventListener('pointerup',endPtr);cv.addEventListener('pointercancel',endPtr);
  cv.addEventListener('contextmenu',e=>e.preventDefault());
  cv.addEventListener('wheel',e=>{e.preventDefault();zoomAt(e.clientX,e.clientY,cam.z*Math.exp(-e.deltaY*.0015))},{passive:false});

  return{
    show(){on=true;cv.hidden=false;resize();if(!looping){looping=true;requestAnimationFrame(frame)}},
    hide(){on=false;cv.hidden=true},
    reset(){const w=innerWidth;cam.z=w<600?.8:1;cam.x=w/2;cam.y=innerHeight/2-40},
    _proj:(q,r)=>w2s(q,r),
    focus(q,r){cam.x=innerWidth/2-HS*SQ3*(q+r/2)*cam.z;cam.y=innerHeight/2-40-HS*1.5*r*cam.z}
  };
};
