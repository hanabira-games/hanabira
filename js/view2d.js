/* Hanabira – flache 2D-Ansicht (Papier, gemalte Plättchen von oben).
   Kennt keine Spielregeln: liest alles über HB und meldet Eingaben über HB.tap/HB.rotate. */
(window.HBViews=window.HBViews||{})['2d']=function(HB,Art){
  const cv=document.getElementById('cv'),cx=cv.getContext('2d'),{SQ3,key}=HB,HS=46;
  let W=0,H=0,dpr=1,paper=null,paperDark=null,paperSnow=null,on=false,seed=null,looping=false,drawKey='',lastDraw=0,petK=1;
  const cam={x:0,y:0,z:1};
  /* Bilder der Plättchen, je Spiel zwischengespeichert */
  const CR=84,CW=Math.ceil(CR*2.8),imgCache=new Map();
  function tileImg(tile,rot){const sn=!!HB.settings.snow,k=tile.id+'_'+rot+(sn?'s':'');let c=imgCache.get(k);if(!c){c=document.createElement('canvas');c.width=c.height=CW;const g=c.getContext('2d');g.translate(CW/2,CW/2);if(Art.setSnow)Art.setSnow(sn);try{Art.drawTile(g,tile,rot,CR*.97)}finally{if(Art.setSnow)Art.setSnow(false)}imgCache.set(k,c)}return c}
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
  /* Sonderplättchen-Zeichen: runde Marke wie die Banner, antippen öffnet die Infos (spHits = Trefferflächen in Bildschirmpunkten) */
  const spHits=[];
  function spec(x,y,k,m){const it=m.g==='i';cx.save();cx.font=it?`italic 800 ${15*k}px Georgia,serif`:`700 ${12*k}px system-ui,sans-serif`;const h=22*k,w=Math.max(h,cx.measureText(m.g).width+10*k);
    cx.shadowColor='rgba(80,40,50,.35)';cx.shadowBlur=6*k;cx.shadowOffsetY=2*k;cx.fillStyle=m.c;cx.beginPath();cx.roundRect(x-w/2,y-h/2,w,h,h/2);cx.fill();cx.shadowColor='transparent';
    cx.strokeStyle='#fff';cx.lineWidth=2*k;cx.stroke();cx.fillStyle='#fff';cx.textAlign='center';cx.textBaseline='middle';cx.fillText(m.g,x,y+(it?1:.5)*k);cx.restore();
    spHits.push({x,y,r:Math.max(w,h)/2+8,k:m.k})}
  function lanChip(x,y,k,t){cx.save();cx.font=`800 ${11*k}px system-ui,sans-serif`;const h=17*k,w=Math.max(h,cx.measureText(t).width+10*k),gr=cx.createLinearGradient(0,y-h/2,0,y+h/2);gr.addColorStop(0,'#f0a13a');gr.addColorStop(1,'#d8572f');
    cx.shadowColor='rgba(80,40,50,.3)';cx.shadowBlur=5*k;cx.shadowOffsetY=1.5*k;cx.fillStyle=gr;cx.beginPath();cx.roundRect(x-w/2,y-h/2,w,h,h/2);cx.fill();cx.shadowColor='transparent';cx.strokeStyle='#fff';cx.lineWidth=1.6*k;cx.stroke();cx.fillStyle='#fff';cx.textAlign='center';cx.textBaseline='middle';cx.fillText(t,x,y+.5*k);cx.restore()}
  const spAt=(sx,sy)=>{for(let i=spHits.length-1;i>=0;i--){const h=spHits[i];if(Math.hypot(sx-h.x,sy-h.y)<h.r)return h}return null};

  /* Blütenblätter auf eigener Ebene: das Brett darunter muss für sie nicht neu gemalt werden */
  const pc=document.createElement('canvas'),px=pc.getContext('2d'),coarse=matchMedia('(pointer:coarse)').matches;pc.hidden=true;pc.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none';cv.after(pc);let petT=0;
  function drawPetals(t){petK=Math.min(6,(t-petT)/16.7);petT=t;
    if(pc.hidden||pc.width!==cv.width||pc.height!==cv.height){pc.hidden=false;pc.width=cv.width;pc.height=cv.height}
    px.setTransform(dpr,0,0,dpr,0,0);for(const p of petals)px.clearRect(p.x-9,p.y-9,18,18);
    for(const p of petals){p.y+=p.v*petK;p.x+=(Math.sin(t/1400+p.w)*.5+.2)*petK;p.a+=.02*petK;if(p.y>H+10){p.y=-10;p.x=Math.random()*W}if(p.x>W+10)p.x=-10;
      px.save();px.translate(p.x,p.y);if(paperSnow){px.fillStyle='rgba(255,255,255,.95)';px.strokeStyle='rgba(120,140,175,.45)';px.lineWidth=1;px.beginPath();px.arc(0,0,p.s*.6,0,7);px.fill();px.stroke()}else{px.rotate(p.a);px.fillStyle='rgba(240,160,185,.75)';px.beginPath();px.ellipse(0,0,p.s,p.s*.55,0,0,7);px.fill()}px.restore()}
  }
  function frame(t){
    if(!on||(window.HBidle&&HBidle.sleeping())){looping=false;return}requestAnimationFrame(frame);
    /* Blütenblätter höchstens 30 Bilder/s, hinter Dialogen gar nicht; das Brett nur, wenn sich etwas geändert hat */
    if(HB.settings.petals&&petals.length){if(t-petT>=(coarse&&window.HBidle?HBidle.pace(30):30)&&!document.querySelector('.ov:not([hidden])'))drawPetals(t)}else if(!pc.hidden)pc.hidden=true;
    {const g=HB.G,c=g&&HB.curTile(),k=[cam.x,cam.y,cam.z,W,H,HB.rot,HB.sel,HB.hover,HB.dark,!!HB.settings.snow,g&&g.seed,g&&g.rev,g&&g.n,g&&g.placed&&g.placed.length,g&&HB.board.size,c&&c.id,g&&g.heartOn,HB.areaRev,g&&g.useStore,g&&g.turn,g&&HB.ghosts?HB.ghosts().map(e=>e.u+':'+e.q+','+e.r+','+e.rot+e.kind).join(';'):''].join('|');
      if(k===drawKey&&t-lastDraw<500)return;drawKey=k;lastDraw=t}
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
      // angetipptes Banner: Außenrand aller Plättchen des Gebiets, jede Kante in ihrer echten Farbe
      {const A=HB.area;if(A&&A.rim){cx.save();cx.lineCap='round';const rr=HS*k*.93;for(const e of A.rim){const[sx,sy]=w2s(e.q,e.r),a0=(30-60*e.i)*Math.PI/180,a1=(-30-60*e.i)*Math.PI/180;cx.beginPath();cx.moveTo(sx+Math.cos(a0)*rr,sy+Math.sin(a0)*rr);cx.lineTo(sx+Math.cos(a1)*rr,sy+Math.sin(a1)*rr);
        cx.strokeStyle='rgba(60,30,40,.4)';cx.lineWidth=7*k;cx.stroke();cx.strokeStyle=Art.edgeCol(e.c);cx.lineWidth=4.5*k;cx.stroke()}cx.restore()}}
      // farbige Kanten der Nachbarn und des Plättchens: so sieht man beim Drehen sofort, was zusammenpasst.
      // Die Nachbarkanten kommen vor die Zeichen, damit Fahnen, Aufträge und Laternen darüber liegen.
      const pv=HB.sel||HB.hover,pvOn=!!(cur&&pv&&HB.slots.has(key(pv[0],pv[1])));
      const strip=(sx,sy,i,c)=>{const a0=(30-60*i)*Math.PI/180,a1=(-30-60*i)*Math.PI/180,rr=HS*k*.9,sh=.12;const p0=[sx+Math.cos(a0)*rr,sy+Math.sin(a0)*rr],p1=[sx+Math.cos(a1)*rr,sy+Math.sin(a1)*rr];
        cx.strokeStyle=Art.edgeCol(c);cx.lineWidth=4.2*k;cx.lineCap='round';cx.beginPath();cx.moveTo(p0[0]+(p1[0]-p0[0])*sh,p0[1]+(p1[1]-p0[1])*sh);cx.lineTo(p1[0]+(p0[0]-p1[0])*sh,p1[1]+(p0[1]-p1[1])*sh);cx.stroke()};
      if(pvOn)for(const[dq,dr]of HB.DIRS){const n=board.get(key(pv[0]+dq,pv[1]+dr));if(!n)continue;const[nx,ny]=w2s(n.q,n.r);for(let i=0;i<6;i++)strip(nx,ny,i,n.tile.e[(i+n.rot)%6])}
      spHits.length=0;
      for(const m of HB.markers()){const[x,y]=w2s(m.q,m.r);
        if(m.type==='spec'){spec(x+20*k,y-14*k,k*1.1,m);continue}
        if(m.type==='task'){const q=m.q,r=m.r,t=m.t;spHits.push({x,y,r:26*k,fn:()=>HB.areaTap(q,r,t)})}else if(m.type==='flag'){const q=m.q,r=m.r;spHits.push({x:x-20*k,y:y-28*k,r:16*k,fn:()=>HB.flagTap(q,r)})}else if(m.k&&m.type==='feat')spHits.push({x:x+20*k,y:y-14*k,r:18*k,k:m.k});// Schilder von Sonderplättchen führen zu den Infos, Banner zeigen ihr Gebiet
        if(m.type==='task')Art.badge(cx,x,y,k*1.1,m.t,m.txt);
        else if(m.type==='flag'&&Art.flagMark){if(HB.areaOn(m.q,m.r)){cx.beginPath();cx.arc(x-20*k,y-26*k,17*k,0,7);cx.fillStyle='rgba(255,255,255,.85)';cx.fill()}Art.flagMark(cx,x-20*k,y-18*k,k*1.1,m.t)}// ausgewählte Banner (alle im Gebiet) mit hellem Hof
        else if(m.type==='heart'&&Art.lanternMark){Art.lanternMark(cx,x+22*k,y-16*k,k*1.1);lanChip(x+36*k,y-2*k,k,'+'+(m.n||0));const q=m.q,r=m.r;spHits.push({x:x+30*k,y:y-8*k,r:20*k,fn:()=>HB.lanTap(q,r)})}// Himmelslaterne mit hochzählendem +X
        else if(m.type==='feat'&&Art.ringMark)Art.ringMark(cx,x+20*k,y-14*k,k*1.05,m.ring)}
      const last=HB.lastPlaced();
      if(last){const[x,y]=w2s(last.q,last.r);Art.hexPath(cx,HS*cam.z*.97,x,y);cx.strokeStyle=last.color;cx.globalAlpha=.75;cx.lineWidth=2.5;cx.stroke();cx.globalAlpha=1}
      // Plättchen der Mitspieler: wer am Zug ist und Vorschläge (halbtransparent, Rand in Spielerfarbe)
      if(cur&&HB.ghosts)for(const gh of HB.ghosts()){if(gh.kind==='bubble')continue;const[x,y]=w2s(gh.q,gh.r);cx.globalAlpha=gh.kind==='active'?.7:.45;cx.drawImage(tileImg(cur,gh.rot),x-CW/2*sc,y-CW/2*sc-4*k,CW*sc,CW*sc);cx.globalAlpha=1;
        // nur Eckmarken in Spielerfarbe: die farbigen Kanten des Plättchens bleiben frei
        {const R=HS*k*.95,f=gh.kind==='active'?.24:.16,c=[];for(let i=0;i<6;i++){const an=(30-60*i)*Math.PI/180;c.push([x+Math.cos(an)*R,y-4*k+Math.sin(an)*R])}
        cx.beginPath();for(let i=0;i<6;i++){const p=c[i],a=c[(i+5)%6],b=c[(i+1)%6];cx.moveTo(p[0]+(a[0]-p[0])*f,p[1]+(a[1]-p[1])*f);cx.lineTo(p[0],p[1]);cx.lineTo(p[0]+(b[0]-p[0])*f,p[1]+(b[1]-p[1])*f)}
        cx.strokeStyle=gh.color;cx.lineWidth=gh.kind==='active'?4:3;cx.lineJoin='round';cx.lineCap='round';cx.stroke()}}
      if(pvOn){const[x,y]=w2s(pv[0],pv[1]);const ev=HB.check(pv[0],pv[1]);
        cx.globalAlpha=HB.sel?.95:.75;cx.drawImage(tileImg(cur,HB.rot),x-CW/2*sc,y-CW/2*sc-6*k,CW*sc,CW*sc);cx.globalAlpha=1;
        for(let i=0;i<6;i++)strip(x,y-6*k,i,cur.e[(i+HB.rot)%6]);
        if(!ev.ok){Art.hexPath(cx,HS*k,x,y-6*k);cx.fillStyle='rgba(200,66,58,.28)';cx.fill()}
        ev.marks.forEach((m,i)=>{if(!m)return;const a=(-60*i)*Math.PI/180;cx.fillStyle=MC[m];cx.strokeStyle='#fff';cx.lineWidth=1.5;cx.beginPath();cx.arc(x+Math.cos(a)*HS*k*.74,y-6*k+Math.sin(a)*HS*k*.74,4.5*k,0,7);cx.fill();cx.stroke()});
        if(ev.ok){const txt=HB.preview(pv[0],pv[1]);if(txt){cx.font='700 14px "Zen Maru Gothic",sans-serif';cx.textAlign='center';const tw=cx.measureText(txt).width+16;cx.fillStyle='rgba(251,246,238,.95)';cx.beginPath();cx.roundRect(x-tw/2,y-HS*k-34,tw,24,12);cx.fill();cx.fillStyle='#b9506f';cx.textBaseline='middle';cx.fillText(txt,x,y-HS*k-22)}}}
    }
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
    else if(e.pointerType==='mouse'&&HB.G){const h=s2h(e.clientX,e.clientY);HB.hover=HB.slots.has(key(h[0],h[1]))?h:null;cv.style.cursor=HB.hover||spAt(e.clientX,e.clientY)?'pointer':'grab'}});
  const endPtr=e=>{const was=drag;ptr.delete(e.pointerId);if(ptr.size<2)pinch=null;
    if(was&&!was.moved&&ptr.size===0&&e.type==='pointerup'){const sh=was.btn!==2&&HB.specInfo&&spAt(e.clientX,e.clientY);if(sh){if(sh.fn)sh.fn();else HB.specInfo(sh.k)}else if(was.btn===2)HB.rotate(1);else if(!(HB.iconTap&&HB.iconTap(e.clientX,e.clientY)))HB.tap(s2h(e.clientX,e.clientY),e.pointerType==='mouse')}
    drag=null};
  cv.addEventListener('pointerup',endPtr);cv.addEventListener('pointercancel',endPtr);
  cv.addEventListener('contextmenu',e=>e.preventDefault());
  cv.addEventListener('wheel',e=>{e.preventDefault();zoomAt(e.clientX,e.clientY,cam.z*Math.exp(-e.deltaY*.0015))},{passive:false});

  return{
    show(){on=true;cv.hidden=false;resize();if(!looping){looping=true;requestAnimationFrame(frame)}},
    _wake(){if(on&&!looping){looping=true;drawKey='';requestAnimationFrame(frame)}},
    hide(){on=false;cv.hidden=true;pc.hidden=true},
    reset(){const w=innerWidth;cam.z=w<600?.8:1;cam.x=w/2;cam.y=innerHeight/2-40},
    _proj:(q,r)=>w2s(q,r),
    focus(q,r){cam.x=innerWidth/2-HS*SQ3*(q+r/2)*cam.z;cam.y=innerHeight/2-40-HS*1.5*r*cam.z}
  };
};
