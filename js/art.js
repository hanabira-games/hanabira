/* Hanabira – Malerei der Plättchen (reine Darstellung, keine Spielregeln).
   Wird von der 2D-Ansicht, der 3D-Ansicht (als Bodentextur) und den Blättern benutzt.
   Ändere hier Farben und Bildchen, ohne die Spielmechanik anzufassen. */
window.HBArt=(()=>{
const GROUND={S:'#cbdba4',R:'#b6cf78',D:'#e6d2ab',W:'#7fb6cf',Z:'#eee3ca',P:'#a9bf86'};
const DARKER={S:'#a9c07f',R:'#94b257',D:'#cdb58a',W:'#5d97b5',Z:'#d9caa8',P:'#8ea56c'};
// eigener Zufall nur für die Verzierung (unabhängig von den Spielregeln)
const rng=seed=>{let a=seed>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}};
let SNOW=false;// Weihnachts-Modus: nur die gemalte 2D-Ansicht (drawTile ohne flat) bekommt Schnee
const SNOWC='#f7f9fd',SNOWS='rgba(150,172,205,.35)';
const hs=s=>{let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0};
function hexPath(g,R,ox=0,oy=0){g.beginPath();for(let k=0;k<6;k++){const a=(30-60*k)*Math.PI/180;g.lineTo(ox+Math.cos(a)*R,oy+Math.sin(a)*R)}g.closePath()}
const corner=(k,R)=>{const a=(30-60*k)*Math.PI/180;return[Math.cos(a)*R,Math.sin(a)*R]};
function tree(g,x,y,k,r){
  g.fillStyle='rgba(70,90,50,.22)';g.beginPath();g.ellipse(x,y+1*k,7*k,2.4*k,0,0,7);g.fill();
  g.strokeStyle='#6b4a3f';g.lineCap='round';g.lineWidth=2.4*k;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+2*k,y-6*k,x-1*k,y-11*k);g.stroke();
  g.lineWidth=1.3*k;g.beginPath();g.moveTo(x+.5*k,y-7*k);g.lineTo(x+5*k,y-11*k);g.stroke();
  const cols=['#f7c9d6','#f1a7bf','#ec8fae','#fbe2ea','#f4b8ca'];
  for(let i=0;i<8;i++){g.globalAlpha=.82;g.fillStyle=cols[Math.floor(r()*cols.length)];g.beginPath();g.arc(x+(r()-.5)*13*k,y-14*k+(r()-.5)*8*k,(3.6+r()*3.4)*k,0,7);g.fill()}
  g.globalAlpha=.9;g.fillStyle='#fff6f8';for(let i=0;i<5;i++){g.beginPath();g.arc(x+(r()-.5)*12*k,y-16*k+(r()-.5)*7*k,.9*k,0,7);g.fill()}
  g.globalAlpha=1;
  if(SNOW){g.fillStyle=SNOWC;for(let i=0;i<6;i++){const cx=x+(r()-.5)*12*k,cy=y-17*k+(r()-.6)*7*k,rr=(2.2+r()*2.2)*k;g.beginPath();g.ellipse(cx,cy,rr,rr*.55,0,Math.PI,0);g.quadraticCurveTo(cx,cy+rr*.35,cx-rr,cy);g.fill()}
    g.strokeStyle=SNOWC;g.lineWidth=1*k;g.beginPath();g.moveTo(x+.8*k,y-7.6*k);g.lineTo(x+4.6*k,y-10.8*k);g.stroke()}
}
function house(g,x,y,k,r){
  const w=(9+r()*4)*k,h=6*k,thatch=r()<.3,roof=thatch?'#8c6a45':['#4b5368','#5a5f74','#40485c'][Math.floor(r()*3)];
  g.fillStyle='rgba(60,50,40,.2)';g.beginPath();g.ellipse(x+1*k,y+1*k,w*.75,2.2*k,0,0,7);g.fill();
  g.fillStyle='#f6efe2';g.strokeStyle='rgba(70,50,40,.55)';g.lineWidth=.8*k;g.fillRect(x-w/2,y-h,w,h);g.strokeRect(x-w/2,y-h,w,h);
  g.fillStyle='#6b4a3f';g.fillRect(x-1.4*k,y-3.6*k,2.8*k,3.6*k);
  g.strokeStyle='rgba(107,74,63,.6)';g.beginPath();g.moveTo(x-w/2,y-h*.5);g.lineTo(x+w/2,y-h*.5);g.stroke();
  g.fillStyle=roof;g.beginPath();g.moveTo(x-w/2-3*k,y-h-.5*k);g.quadraticCurveTo(x-w/2-1*k,y-h-1.5*k,x-w/2+1*k,y-h-5.5*k);g.lineTo(x+w/2-1*k,y-h-5.5*k);g.quadraticCurveTo(x+w/2+1*k,y-h-1.5*k,x+w/2+3*k,y-h-.5*k);g.closePath();g.fill();
  g.strokeStyle='rgba(255,255,255,.25)';g.beginPath();g.moveTo(x-w/2+1*k,y-h-5*k);g.lineTo(x+w/2-1*k,y-h-5*k);g.stroke();
  if(SNOW){g.fillStyle=SNOWC;g.beginPath();g.moveTo(x-w/2-1.6*k,y-h-1.6*k);g.quadraticCurveTo(x-w/2,y-h-2.6*k,x-w/2+1.2*k,y-h-5.9*k);g.lineTo(x+w/2-1.2*k,y-h-5.9*k);g.quadraticCurveTo(x+w/2,y-h-2.6*k,x+w/2+1.6*k,y-h-1.6*k);
    for(let j=6;j>=0;j--)g.lineTo(x-w/2-1.6*k+(w+3.2*k)*j/6,y-h-1.6*k-(j%2?.9:0)*k-1.2*k);g.closePath();g.fill();
    g.fillStyle=SNOWS;g.fillRect(x-w/2,y-h,w,.8*k)}
}
function rice(g,x,y,k){g.lineCap='round';for(let j=-2;j<=2;j++){g.strokeStyle=j%2?'#7fa046':'#6a8f3a';g.lineWidth=.9*k;g.beginPath();g.moveTo(x+j*.7*k,y);g.quadraticCurveTo(x+j*1.1*k,y-3*k,x+j*1.9*k,y-5.4*k);g.stroke()}g.fillStyle='#e6cf7a';for(let j=-1;j<=1;j++){g.beginPath();g.ellipse(x+j*1.9*k,y-5.2*k,.7*k,1.3*k,j*.5,0,7);g.fill()}if(SNOW){g.fillStyle=SNOWC;for(let j=-1;j<=1;j++){g.beginPath();g.arc(x+j*1.9*k,y-6.1*k,.75*k,0,7);g.fill()}}}
function stone(g,x,y,k){g.fillStyle='rgba(60,50,40,.2)';g.beginPath();g.ellipse(x+1*k,y+1.5*k,5*k,2*k,0,0,7);g.fill();g.fillStyle='#8b8a86';g.beginPath();g.ellipse(x,y-1*k,4.4*k,3.2*k,-.2,0,7);g.fill();g.fillStyle='rgba(255,255,255,.35)';g.beginPath();g.ellipse(x-1.2*k,y-2.4*k,1.8*k,1*k,-.3,0,7);g.fill();g.fillStyle='#7f9a55';g.beginPath();g.ellipse(x+2.5*k,y+.4*k,2*k,1*k,0,0,7);g.fill();if(SNOW){g.fillStyle=SNOWC;g.beginPath();g.ellipse(x-.4*k,y-2.6*k,3.4*k,1.6*k,-.2,Math.PI,0);g.quadraticCurveTo(x,y-1.6*k,x-3.8*k,y-2.6*k);g.fill()}}
function torii(g,x,y,k){
  g.fillStyle='rgba(150,140,130,.55)';g.beginPath();g.ellipse(x,y,15*k,6*k,0,0,7);g.fill();
  g.fillStyle='rgba(60,40,40,.22)';g.beginPath();g.ellipse(x,y+1*k,12*k,2.5*k,0,0,7);g.fill();
  g.fillStyle='#c8423a';g.fillRect(x-8*k,y-15*k,2.4*k,15*k);g.fillRect(x+5.6*k,y-15*k,2.4*k,15*k);g.fillRect(x-10*k,y-12.5*k,20*k,2*k);
  g.fillStyle='#2f2a2e';g.beginPath();g.moveTo(x-13*k,y-18.5*k);g.quadraticCurveTo(x,y-15.5*k,x+13*k,y-18.5*k);g.lineTo(x+12*k,y-16*k);g.quadraticCurveTo(x,y-14*k,x-12*k,y-16*k);g.closePath();g.fill();
  g.fillStyle='#c8423a';g.fillRect(x-11*k,y-16.2*k,22*k,1.8*k);
  g.fillStyle='#9b9893';g.fillRect(x+11*k,y-6*k,2.6*k,6*k);g.fillRect(x+10*k,y-8*k,4.6*k,2.2*k);g.fillStyle='#f6d27a';g.fillRect(x+11.2*k,y-5.5*k,2.2*k,1.6*k);
}
// Hokora: kleines Gebetshäuschen am Pfadende, daneben eine Jizo-Statue mit rotem Lätzchen
function hokora(g,x,y,k){
  g.fillStyle='rgba(228,220,203,.9)';g.beginPath();g.ellipse(x,y,12*k,5.5*k,0,0,7);g.fill();
  g.fillStyle='rgba(60,40,40,.2)';g.beginPath();g.ellipse(x+1*k,y+.8*k,9*k,2.2*k,0,0,7);g.fill();
  g.fillStyle='#9b9893';g.fillRect(x-6*k,y-2.4*k,10*k,2.6*k);g.fillStyle='#b3afa8';g.fillRect(x-6*k,y-2.4*k,10*k,.9*k);
  g.fillStyle='#8a5a3c';g.fillRect(x-4.6*k,y-9.5*k,7.2*k,7.2*k);g.fillStyle='#5a3a2c';g.fillRect(x-3*k,y-7.6*k,4*k,5.2*k);
  g.fillStyle='#c8423a';g.fillRect(x-2.4*k,y-6.4*k,2.8*k,1.4*k);g.fillStyle='#f6d27a';g.beginPath();g.arc(x-1*k,y-4*k,.7*k,0,7);g.fill();
  g.fillStyle='#2f2a2e';g.beginPath();g.moveTo(x-7.2*k,y-8.6*k);g.lineTo(x-1*k,y-14*k);g.lineTo(x+5.2*k,y-8.6*k);g.lineTo(x+4*k,y-8*k);g.lineTo(x-1*k,y-12.2*k);g.lineTo(x-6*k,y-8*k);g.closePath();g.fill();
  g.fillStyle='#4a4048';g.beginPath();g.moveTo(x-1*k,y-12.2*k);g.lineTo(x+4*k,y-8*k);g.lineTo(x-6*k,y-8*k);g.closePath();g.fill();
  const jx=x+7.5*k,jy=y+.5*k;g.fillStyle='rgba(60,50,40,.22)';g.beginPath();g.ellipse(jx+.5*k,jy+.4*k,2.6*k,1*k,0,0,7);g.fill();
  g.fillStyle='#a5a19a';g.beginPath();g.moveTo(jx-2*k,jy);g.quadraticCurveTo(jx-2.3*k,jy-4.5*k,jx,jy-5*k);g.quadraticCurveTo(jx+2.3*k,jy-4.5*k,jx+2*k,jy);g.closePath();g.fill();
  g.beginPath();g.arc(jx,jy-6.2*k,1.6*k,0,7);g.fill();g.fillStyle='#c8423a';g.beginPath();g.moveTo(jx-1.8*k,jy-4.6*k);g.lineTo(jx+1.8*k,jy-4.6*k);g.lineTo(jx,jy-2.2*k);g.closePath();g.fill()}
// Aussichtshügel: grasiger Hügel mit kleinem Pavillon und Steinlaterne
function huegel(g,k){// echter Hügel: Kuppe mit Licht von links oben, Schatten nach rechts unten, Weg in Serpentinen nach oben
  const top=-15*k,by=8*k,W=36*k,dome=()=>{g.beginPath();g.moveTo(-W,by);g.bezierCurveTo(-W*.75,by-6*k,-W*.45,top,0,top);g.bezierCurveTo(W*.45,top,W*.75,by-6*k,W,by);g.ellipse(0,by,W,9*k,0,0,Math.PI,false);g.closePath()};
  dome();g.fillStyle='#b6cf78';g.fill();g.strokeStyle='rgba(110,130,70,.45)';g.lineWidth=1.2*k;g.stroke();
  g.save();dome();g.clip();g.fillStyle='#a8c46c';g.beginPath();g.ellipse(W*.62,by+2*k,W*.55,22*k,-.25,0,7);g.fill();
  g.fillStyle='#c6dc93';g.beginPath();g.ellipse(-2*k,top+8*k,W*.42,9*k,0,0,7);g.fill();
  g.strokeStyle='rgba(110,130,70,.22)';g.lineWidth=1*k;for(const f of[.35,.62,.85]){g.beginPath();g.ellipse(0,by-(1-f)*2*k,W*f,(by-top)*f*.9,0,Math.PI*1.05,Math.PI*1.95);g.stroke()}
  g.strokeStyle='#c9ad7e';g.lineWidth=2.2*k;g.setLineDash([]);g.beginPath();g.moveTo(26*k,by+6*k);g.quadraticCurveTo(10*k,by+2*k,14*k,by-6*k);g.quadraticCurveTo(18*k,top+10*k,4*k,top+6*k);g.quadraticCurveTo(0,top+4*k,1*k,top+3*k);g.stroke();
  g.fillStyle='#e3cf9e';for(const[x,y]of[[22,10],[15,4],[13,-2],[12,-8]]){g.beginPath();g.ellipse(x*k,y*k,1.6*k,1*k,0,0,7);g.fill()}
  for(const[x,y]of[[-24,4],[-14,-2],[20,-6],[-6,6],[28,2]]){g.strokeStyle='#5e8a42';g.lineWidth=.9*k;g.beginPath();for(const d of[-1.2,0,1.2]){g.moveTo((x+d)*k,y*k);g.lineTo((x+d*1.6)*k,(y-2.6)*k)}g.stroke()}
  for(const[x,y]of[[-28,9],[30,9]]){g.fillStyle='#6f9a4c';g.beginPath();g.ellipse(x*k,y*k,3.4*k,2.4*k,0,0,7);g.fill();g.fillStyle='#8fb86a';g.beginPath();g.ellipse((x-.7)*k,(y-.7)*k,2.1*k,1.4*k,0,0,7);g.fill()}
  g.restore();
  g.save();g.translate(0,top+3*k);g.scale(1.15,1.15);g.fillStyle='rgba(60,40,40,.25)';g.beginPath();g.ellipse(1*k,.5*k,8*k,2.5*k,0,0,7);g.fill();g.fillStyle='#c8423a';for(const x of[-6,4.4])g.fillRect(x*k,-8*k,1.4*k,8*k);
  g.fillStyle='#8a6a4a';g.fillRect(-5*k,-3*k,10*k,1.4*k);g.fillStyle='#40485c';g.beginPath();g.moveTo(-10*k,-7.5*k);g.quadraticCurveTo(-4*k,-9*k,0,-14*k);g.quadraticCurveTo(4*k,-9*k,10*k,-7.5*k);g.closePath();g.fill();g.fillStyle='#d9a23a';g.beginPath();g.arc(0,-14*k,1*k,0,7);g.fill();g.restore();
  g.fillStyle='#9b9893';g.fillRect(-16*k,-4*k,2.4*k,4.6*k);g.fillRect(-17*k,-6*k,4.4*k,2.2*k);g.fillStyle='#f6d27a';g.fillRect(-15.8*k,-3.6*k,2*k,1.3*k)}
// Wolkeninsel: kleiner Hof mit Teich, ringsum Wolken
function wolkeMid(g,k){g.fillStyle='#bcd99a';g.beginPath();g.ellipse(0,1*k,25*k,19*k,0,0,7);g.fill();g.fillStyle='#a9cc84';g.beginPath();g.ellipse(2*k,4*k,18*k,12*k,0,0,7);g.fill();g.fillStyle='#7fb3c9';g.beginPath();g.ellipse(-6*k,4*k,7*k,3.6*k,0,0,7);g.fill();g.fillStyle='rgba(255,255,255,.5)';g.beginPath();g.ellipse(-8*k,3*k,3*k,1*k,0,0,7);g.fill();
  g.fillStyle='#e9c35a';g.beginPath();g.ellipse(8*k,6*k,6*k,3.4*k,0,0,7);g.fill();g.strokeStyle='#cfa63f';g.lineWidth=.7*k;for(const x of[4,7,10,13]){g.beginPath();g.moveTo(x*k,3.5*k);g.lineTo((x-1)*k,8.5*k);g.stroke()}
  g.fillStyle='#f6efe2';g.fillRect(-2*k,-8*k,9*k,6*k);g.fillStyle='#6b4a3f';g.fillRect(1.5*k,-5.5*k,2*k,3.5*k);g.fillStyle='#c8423a';g.beginPath();g.moveTo(-4*k,-7.5*k);g.lineTo(2.5*k,-12.5*k);g.lineTo(9*k,-7.5*k);g.closePath();g.fill()}
function cloudRing(g,R,k,r){g.save();hexPath(g,R*.995);g.clip();
  // Wolkendecke über dem ganzen Rand: der Rand der Insel bleibt verborgen, egal was daneben liegt
  g.beginPath();for(let i=0;i<6;i++){const a=(30-60*i)*Math.PI/180;g.lineTo(Math.cos(a)*R,Math.sin(a)*R)}g.closePath();g.moveTo(R*.52,1*k);g.ellipse(0,1*k,R*.52,R*.42,0,0,Math.PI*2,true);g.fillStyle='#f6f3fa';g.fill('evenodd');
  const P=[];for(let i=0;i<6;i++){const a=(30-60*i)*Math.PI/180,b=(30-60*(i+1))*Math.PI/180;for(let t=0;t<4;t++){const u=t/4;P.push([(Math.cos(a)*(1-u)+Math.cos(b)*u)*R*.9,(Math.sin(a)*(1-u)+Math.sin(b)*u)*R*.9])}}
  for(let i=0;i<20;i++){const a=i/20*Math.PI*2+r()*.2;P.push([Math.cos(a)*R*.6,Math.sin(a)*R*.5+1*k])}
  P.sort((p,q)=>p[1]-q[1]);for(const[x,y]of P){const s=(8+r()*5)*k;g.fillStyle='rgba(150,160,190,.22)';g.beginPath();g.ellipse(x+1*k,y+2.4*k,s*1.2,s*.8,0,0,7);g.fill();
    g.fillStyle=r()<.3?'#f1eef7':'#ffffff';g.beginPath();g.ellipse(x,y,s*1.2,s*.85,0,0,7);g.fill();g.fillStyle='rgba(255,255,255,.9)';g.beginPath();g.ellipse(x-s*.3,y-s*.3,s*.5,s*.35,0,0,7);g.fill()}
  g.restore()}
function banner(g,x,y,k,t){const col={S:'#e2789a',R:'#e3ad3c',D:'#c8423a'}[t]||'#e2789a';g.fillStyle='rgba(60,50,40,.25)';g.beginPath();g.ellipse(x+1*k,y+.6*k,3*k,1.2*k,0,0,7);g.fill();g.strokeStyle='#3a2f2e';g.lineWidth=1.3*k;g.beginPath();g.moveTo(x,y);g.lineTo(x,y-20*k);g.lineTo(x+7*k,y-20*k);g.stroke();g.fillStyle=col;g.beginPath();g.moveTo(x+.6*k,y-19.4*k);g.lineTo(x+6.6*k,y-19.4*k);g.lineTo(x+6.6*k,y-6.5*k);g.lineTo(x+3.6*k,y-8.2*k);g.lineTo(x+.6*k,y-6.5*k);g.closePath();g.fill();g.fillStyle='rgba(255,255,255,.85)';g.beginPath();g.arc(x+3.6*k,y-15*k,1.6*k,0,7);g.fill()}
function bonsai(g,x,y,k){g.fillStyle='rgba(60,50,40,.22)';g.beginPath();g.ellipse(x+.5*k,y+.6*k,4*k,1.4*k,0,0,7);g.fill();
  g.fillStyle='#8a5a3c';g.beginPath();g.moveTo(x-3.2*k,y-2.2*k);g.lineTo(x+3.2*k,y-2.2*k);g.lineTo(x+2.4*k,y);g.lineTo(x-2.4*k,y);g.closePath();g.fill();
  g.strokeStyle='#6b4a3f';g.lineWidth=1.1*k;g.lineCap='round';g.beginPath();g.moveTo(x,y-2.2*k);g.quadraticCurveTo(x-2.2*k,y-4.5*k,x+.4*k,y-6*k);g.quadraticCurveTo(x+2*k,y-7*k,x+2.6*k,y-8*k);g.stroke();
  for(const[dx,dy,r]of[[-2.6,-6.4,2.2],[2.6,-8.6,2.4],[.2,-9.6,1.9]]){g.fillStyle='#4f7a4a';g.beginPath();g.ellipse(x+dx*k,y+dy*k,r*1.3*k,r*.75*k,0,0,7);g.fill();g.fillStyle='#6f9a5c';g.beginPath();g.ellipse(x+(dx-.3)*k,y+(dy-.4)*k,r*.8*k,r*.4*k,0,0,7);g.fill()}}
function person(g,x,y,k,col,hat){g.fillStyle='rgba(60,50,40,.2)';g.beginPath();g.ellipse(x,y+.3*k,2.6*k,.9*k,0,0,7);g.fill();g.fillStyle=col;g.beginPath();g.moveTo(x-2*k,y);g.lineTo(x-1.2*k,y-5.5*k);g.lineTo(x+1.2*k,y-5.5*k);g.lineTo(x+2*k,y);g.closePath();g.fill();
  g.fillStyle='#f0d2b0';g.beginPath();g.arc(x,y-6.6*k,1.3*k,0,7);g.fill();if(hat){g.fillStyle='#d8bd7a';g.beginPath();g.moveTo(x-3.2*k,y-6.9*k);g.lineTo(x,y-9.2*k);g.lineTo(x+3.2*k,y-6.9*k);g.closePath();g.fill()}}
function lantern(g,x,y,k){g.fillStyle='rgba(60,50,40,.22)';g.beginPath();g.ellipse(x+1*k,y+.6*k,3.5*k,1.4*k,0,0,7);g.fill();g.fillStyle='#9b9893';g.fillRect(x-2.2*k,y-1.2*k,4.4*k,1.2*k);g.fillRect(x-.9*k,y-6*k,1.8*k,4.8*k);g.fillRect(x-2*k,y-9*k,4*k,3*k);g.fillStyle='#f6d27a';g.fillRect(x-1.2*k,y-8.4*k,2.4*k,1.8*k);g.fillStyle='#7d7b77';g.beginPath();g.moveTo(x-3.4*k,y-9*k);g.lineTo(x,y-12*k);g.lineTo(x+3.4*k,y-9*k);g.closePath();g.fill()}
function pagoda(g,x,y,k){
  g.fillStyle='rgba(150,140,130,.55)';g.beginPath();g.ellipse(x,y,14*k,5.5*k,0,0,7);g.fill();
  g.fillStyle='rgba(60,40,40,.22)';g.beginPath();g.ellipse(x,y+1*k,10*k,2.4*k,0,0,7);g.fill();
  for(let i=0;i<3;i++){const w=(11-i*2.6)*k,yy=y-i*7.5*k;
    g.fillStyle='#c8423a';g.fillRect(x-w*.62,yy-5.5*k,w*1.24,5.5*k);
    g.fillStyle='#2f2a2e';g.beginPath();g.moveTo(x-w-2*k,yy-5*k);g.quadraticCurveTo(x-w*.4,yy-6*k,x-w*.5,yy-8.2*k);g.lineTo(x+w*.5,yy-8.2*k);g.quadraticCurveTo(x+w*.4,yy-6*k,x+w+2*k,yy-5*k);g.closePath();g.fill()}
  g.strokeStyle='#2f2a2e';g.lineWidth=1.2*k;g.beginPath();g.moveTo(x,y-23*k);g.lineTo(x,y-29*k);g.stroke();
}
function teahouse(g,x,y,k){
  g.fillStyle='rgba(150,140,130,.5)';g.beginPath();g.ellipse(x,y,15*k,5.5*k,0,0,7);g.fill();
  const w=18*k,h=8*k;g.fillStyle='rgba(60,50,40,.22)';g.beginPath();g.ellipse(x+1*k,y+1*k,w*.6,2.4*k,0,0,7);g.fill();
  g.fillStyle='#f6efe2';g.strokeStyle='rgba(70,50,40,.6)';g.lineWidth=.8*k;g.fillRect(x-w/2,y-h,w,h);g.strokeRect(x-w/2,y-h,w,h);
  g.fillStyle='#3f5a8a';g.fillRect(x-4*k,y-h,8*k,3.2*k);g.fillStyle='#6b4a3f';g.fillRect(x-2*k,y-4.8*k,4*k,4.8*k);
  g.fillStyle='#7a5a3a';g.beginPath();g.moveTo(x-w/2-4*k,y-h);g.quadraticCurveTo(x-w/2,y-h-2*k,x-w/2+3*k,y-h-7*k);g.lineTo(x+w/2-3*k,y-h-7*k);g.quadraticCurveTo(x+w/2,y-h-2*k,x+w/2+4*k,y-h);g.closePath();g.fill();
  g.strokeStyle='#2f2a2e';g.lineWidth=.8*k;g.beginPath();g.moveTo(x+w/2+2*k,y-h);g.lineTo(x+w/2+2*k,y-h+2*k);g.stroke();
  g.fillStyle='#e0533f';g.beginPath();g.ellipse(x+w/2+2*k,y-h+4.4*k,2*k,2.6*k,0,0,7);g.fill();
}
function heartMark(g,x,y,k){g.save();g.translate(x,y);g.fillStyle='rgba(255,250,240,.9)';g.beginPath();g.arc(0,0,11*k,0,7);g.fill();g.strokeStyle='#c8423a';g.lineWidth=1.6*k;g.stroke();
  g.fillStyle='#c8423a';g.beginPath();g.moveTo(0,6*k);g.bezierCurveTo(-11*k,-1*k,-5*k,-10*k,0,-4*k);g.bezierCurveTo(5*k,-10*k,11*k,-1*k,0,6*k);g.fill();g.restore()}
/* Himmelslaterne (ersetzt das rote Herz): dieselben Pfade für Knopf, Kampagnenweg, Schilder (SVG) und das 2D-Brett (Canvas), Bildfeld 24x24 */
const LANT={body:'M7.9 18.6C6.9 14.6 5.1 10.6 5.2 7.2C5.3 1.4 18.7 1.4 18.8 7.2C18.9 10.6 17.1 14.6 16.1 18.6Z',ribs:'M9.7 2.9C8.6 7 8.8 13 9.9 19M14.3 2.9C15.4 7 15.2 13 14.1 19',flame:'M12 18.4C11.2 17.6 11.4 16.6 12 15.9C12.6 16.6 12.8 17.6 12 18.4Z'};
let lantN=0;
function lanternSVG(o={}){const i='hl'+(lantN++),bl=o.bloom?'<g transform="translate(12 10.2)"><g fill="#fff" opacity=".88">'+[0,72,144,216,288].map(a=>'<ellipse rx=".95" ry="1.5" cy="-1.6" transform="rotate('+a+')"/>').join('')+'</g><circle r=".65" fill="#e2789a"/></g>':'';
  return'<svg class="'+(o.cls||'i')+'" viewBox="0 0 24 24" aria-hidden="true"'+(o.size?' width="'+o.size+'" height="'+o.size+'"':'')+'><defs>'+(o.glow===false?'':'<radialGradient id="'+i+'g" cx="12" cy="12.5" r="11.5" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffd27a" stop-opacity=".6"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient>')+
  '<linearGradient id="'+i+'p" x1="0" y1="3" x2="0" y2="19" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#c23e3a"/><stop offset=".5" stop-color="#e8763c"/><stop offset="1" stop-color="#ffd571"/></linearGradient></defs>'+
  (o.glow===false?'':'<circle cx="12" cy="12.5" r="11.5" fill="url(#'+i+'g)"/>')+'<path d="'+LANT.body+'" fill="url(#'+i+'p)" stroke="#8e2f2a" stroke-width=".7" stroke-linejoin="round"/><path d="'+LANT.ribs+'" stroke="#8e2f2a" stroke-opacity=".3" stroke-width=".55" fill="none"/>'+
  '<ellipse cx="12" cy="18.7" rx="4.1" ry="1.05" fill="#7a2a22"/><ellipse cx="12" cy="18.55" rx="2.1" ry=".55" fill="#fff3c4"/><path d="'+LANT.flame+'" fill="#fff6d6" opacity=".9"/>'+bl+'</svg>'}
let LP=null;
function lanternMark(g,x,y,k){if(!LP&&typeof Path2D!=='undefined')LP={b:new Path2D(LANT.body),r:new Path2D(LANT.ribs),f:new Path2D(LANT.flame)};if(!LP)return;
  g.save();g.translate(x,y);const gl=g.createRadialGradient(0,1*k,0,0,1*k,17*k);gl.addColorStop(0,'rgba(255,214,130,.75)');gl.addColorStop(1,'rgba(255,214,130,0)');g.fillStyle=gl;g.beginPath();g.arc(0,1*k,17*k,0,7);g.fill();
  g.scale(1.25*k,1.25*k);g.translate(-12,-11);const pg=g.createLinearGradient(0,3,0,19);pg.addColorStop(0,'#c23e3a');pg.addColorStop(.5,'#e8763c');pg.addColorStop(1,'#ffd571');
  g.fillStyle=pg;g.fill(LP.b);g.strokeStyle='#8e2f2a';g.lineWidth=.7;g.lineJoin='round';g.stroke(LP.b);g.strokeStyle='rgba(142,47,42,.3)';g.lineWidth=.55;g.stroke(LP.r);
  g.fillStyle='#7a2a22';g.beginPath();g.ellipse(12,18.7,4.1,1.05,0,0,7);g.fill();g.fillStyle='#fff3c4';g.beginPath();g.ellipse(12,18.55,2.1,.55,0,0,7);g.fill();g.fillStyle='rgba(255,246,214,.9)';g.fill(LP.f);
  g.translate(12,10.2);g.fillStyle='rgba(255,255,255,.88)';for(let a=0;a<5;a++){g.save();g.rotate(a*Math.PI*2/5);g.beginPath();g.ellipse(0,-1.6,.95,1.5,0,0,7);g.fill();g.restore()}g.fillStyle='#e2789a';g.beginPath();g.arc(0,0,.65,0,7);g.fill();g.restore()}
/* Himmelslaterne als 3D-Körper (3D- und Atmosphäre-Ansicht): Papierbahnen, unten offen mit Flamme, Leuchthof; Höhe 1, Ursprung am unteren Rand. T = das THREE der jeweiligen Seite */
const L3=new WeakMap();
function lantern3(T){let c=L3.get(T);if(!c){const pts=[[.29,0],[.35,.18],[.42,.46],[.46,.7],[.44,.86],[.34,.98],[.16,1.05],[0,1.07]].map(([r,y])=>new T.Vector2(r,y));
    const geo=new T.LatheGeometry(pts,8).toNonIndexed();geo.computeVertexNormals();const P=geo.attributes.position,N=geo.attributes.normal,col=[];
    for(let i=0;i<P.count;i++){const sh=.8+.2*Math.max(0,N.getX(i)*.6+N.getZ(i)*.8);col.push(sh,sh,sh)}
    geo.setAttribute('color',new T.Float32BufferAttribute(col,3));
    const cv=document.createElement('canvas');cv.width=cv.height=64;const g=cv.getContext('2d'),gr=g.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,'rgba(255,214,130,.85)');gr.addColorStop(.35,'rgba(255,190,100,.35)');gr.addColorStop(1,'rgba(255,170,90,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);
    const tex=new T.CanvasTexture(cv);if(T.SRGBColorSpace)tex.colorSpace=T.SRGBColorSpace;
    /* Papier: Farbverlauf (unten hell von der Flamme), Nähte zwischen den 8 Bahnen, Kirschblüte auf jeder zweiten Bahn */
    const pc=document.createElement('canvas');pc.width=256;pc.height=128;const q=pc.getContext('2d'),pg=q.createLinearGradient(0,0,0,128);pg.addColorStop(0,'#b83a36');pg.addColorStop(.12,'#c23e3a');pg.addColorStop(.5,'#e8763c');pg.addColorStop(1,'#ffd571');q.fillStyle=pg;q.fillRect(0,0,256,128);
    q.strokeStyle='rgba(120,36,30,.45)';q.lineWidth=2;for(let x=0;x<=256;x+=32){q.beginPath();q.moveTo(x,0);q.lineTo(x,128);q.stroke()}
    for(let k=0;k<4;k++){q.save();q.translate(16+64*k,52);q.fillStyle='rgba(255,250,245,.92)';for(let j=0;j<5;j++){q.rotate(Math.PI*2/5);q.beginPath();q.ellipse(0,-6,3.6,5.6,0,0,7);q.fill()}q.fillStyle='#e2789a';q.beginPath();q.arc(0,0,2.4,0,7);q.fill();q.restore()}
    const ptex=new T.CanvasTexture(pc);if(T.SRGBColorSpace)ptex.colorSpace=T.SRGBColorSpace;
    c={geo,paper:new T.MeshBasicMaterial({map:ptex,vertexColors:true,side:T.DoubleSide,toneMapped:false}),rim:new T.MeshBasicMaterial({color:'#7a2a22'}),fl:new T.MeshBasicMaterial({color:'#fff1b8',toneMapped:false}),
      glow:new T.SpriteMaterial({map:tex,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}),rg:new T.TorusGeometry(.29,.025,4,16).rotateX(Math.PI/2),fg:new T.SphereGeometry(.07,8,6)};
    for(const m of[c.paper,c.rim,c.fl,c.glow])m.userData.noSnow=1;L3.set(T,c)}
  const G=new T.Group(),body=new T.Mesh(c.geo,c.paper),rim=new T.Mesh(c.rg,c.rim),fl=new T.Mesh(c.fg,c.fl),gl=new T.Sprite(c.glow);
  fl.position.y=.1;fl.scale.y=1.6;gl.position.y=.45;gl.scale.set(2.4,2.4,1);G.add(gl,body,rim,fl);G.userData.lantern=1;return G}
function dragon(g,x,y,k){g.save();g.translate(x,y);g.fillStyle='rgba(60,50,40,.18)';g.beginPath();g.ellipse(3*k,16*k,14*k,3*k,0,0,7);g.fill();
  const body=()=>{g.beginPath();g.moveTo(-14*k,4*k);g.bezierCurveTo(-8*k,-8*k,-2*k,10*k,4*k,-1*k);g.bezierCurveTo(8*k,-8*k,10*k,-6*k,12*k,-8*k)},P=(c,pts)=>{g.fillStyle=c;g.beginPath();pts.forEach(([a,b],i)=>i?g.lineTo(a*k,b*k):g.moveTo(a*k,b*k));g.closePath();g.fill()};
  P('#f0a02c',[[-14,4],[-20,-1],[-17,3],[-21,4],[-17,6],[-19,9]]);P('#c8423a',[[-14,4],[-19,2],[-16,6]]);// Schwanzflamme
  g.lineCap='butt';g.strokeStyle='#d9a23a';g.lineWidth=5.4*k;body();g.stroke();g.strokeStyle='#c8423a';g.lineWidth=5.6*k;g.setLineDash([2.6*k,2.2*k]);body();g.stroke();g.setLineDash([]);// Pappmaché-Ringe
  for(const[a,b]of[[-11,-2],[-7,-1],[1,3],[6,-5],[9,-7]])P('#e86a1c',[[a-1.2,b],[a+.4,b-3.2],[a+1.4,b+.2]]);// Rückenzacken
  for(const[a,b,c]of[[11,-21,'#e86a1c'],[7.5,-17,'#c8423a'],[6.5,-12,'#e86a1c'],[8,-7.5,'#f0a02c']])P(c,[[14,-12],[a,b],[a+3,b-1.2]]);// Mähne
  g.strokeStyle='#e2b040';g.lineCap='round';g.lineWidth=1.3*k;g.beginPath();g.moveTo(13*k,-15*k);g.lineTo(9.5*k,-21*k);g.moveTo(11*k,-18.5*k);g.lineTo(13*k,-21*k);g.moveTo(15*k,-15*k);g.lineTo(13.5*k,-21.5*k);g.stroke();// Geweih
  P('#9c2f3a',[[16,-11],[23,-11],[21.5,-6.5],[16,-8.5]]);// offenes Maul
  P('#c8423a',[[13,-9],[16,-11],[22.5,-7.5],[21.5,-5.5],[15,-6]]);// Unterkiefer
  g.fillStyle='#f0a02c';g.beginPath();g.ellipse(14.5*k,-12.5*k,4.6*k,4*k,-.2,0,7);g.fill();// Schädel
  P('#f0a02c',[[15,-16],[22,-14.5],[24,-12.5],[23,-10.5],[16,-10]]);P('#c8423a',[[16,-10.4],[23.4,-11],[23,-10.2],[16,-9.4]]);// Oberkiefer mit roter Lippe
  P('#fff',[[18,-10],[18.6,-8.6],[19.2,-10]]);P('#fff',[[20.4,-10.3],[21,-8.9],[21.6,-10.4]]);P('#fff',[[18.5,-6.6],[19.1,-8],[19.7,-6.8]]);// Zähne
  g.fillStyle='#c8423a';g.beginPath();g.arc(23.5*k,-13.2*k,1.3*k,0,7);g.fill();g.fillStyle='#fffaf0';g.beginPath();g.arc(16.2*k,-14.6*k,2*k,0,7);g.fill();g.fillStyle='#2a2024';g.beginPath();g.arc(16.9*k,-14.5*k,1*k,0,7);g.fill();// Nase, großes Auge
  g.strokeStyle='#c8423a';g.lineWidth=1*k;g.beginPath();g.moveTo(14*k,-17*k);g.lineTo(18.6*k,-16.6*k);g.stroke();// Braue
  g.strokeStyle='#f6d27a';g.lineWidth=.9*k;g.beginPath();g.moveTo(23*k,-12*k);g.quadraticCurveTo(27*k,-12*k,28*k,-8*k);g.stroke();P('#f6d27a',[[14.5,-6.5],[13.2,-2.5],[15.6,-4.4],[16.4,-1.2],[17.6,-4.6],[19.4,-2.4],[20,-5.6]]);// Barteln, Bart
  g.restore()}
// flat: nur den Boden malen (ohne Rand und Schatten, damit Plättchen nahtlos aneinanderliegen)
// und die Objekte als Liste {t,x,y,...} zurückgeben, die die 3D-Ansicht als Körper baut
function sign(g,x,y,k,col){g.fillStyle='rgba(60,50,40,.25)';g.beginPath();g.ellipse(x+1*k,y+.6*k,3*k,1.2*k,0,0,7);g.fill();g.fillStyle='#6b4a3f';g.fillRect(x-.7*k,y-9*k,1.4*k,9*k);
  g.fillStyle='#3a2f2e';g.fillRect(x-7*k,y-16*k,14*k,8*k);g.strokeStyle=col;g.lineWidth=1.2*k;g.strokeRect(x-6.2*k,y-15.2*k,12.4*k,6.4*k);
  g.fillStyle='#fff6e8';g.font=`700 ${6*k}px "Zen Maru Gothic",sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillText('×2',x,y-11.8*k)}
function bridge(g,k,ang){g.save();g.rotate(ang||0);const L=19*k,W=6*k;
  g.fillStyle='rgba(50,40,40,.25)';g.beginPath();g.ellipse(1.5*k,4*k,L,W*.9,0,0,7);g.fill();
  g.fillStyle='#8a4a36';g.beginPath();g.moveTo(-L,-W/2);g.quadraticCurveTo(0,-W/2-5*k,L,-W/2);g.lineTo(L,W/2);g.quadraticCurveTo(0,W/2-5*k,-L,W/2);g.closePath();g.fill();
  g.strokeStyle='rgba(255,235,210,.35)';g.lineWidth=.7*k;for(let i=-5;i<=5;i++){const x=i*3.3*k,dy=-5*k*(1-(x/L)**2);g.beginPath();g.moveTo(x,-W/2+dy*.9);g.lineTo(x,W/2+dy*.9);g.stroke()}
  for(const sd of[-1,1]){const yb=sd*W/2;g.strokeStyle='#c8423a';g.lineWidth=1.6*k;g.beginPath();for(let i=0;i<=20;i++){const x=-L+i*L/10,dy=-5*k*(1-(x/L)**2);g.lineTo(x,yb+dy-3.2*k)}g.stroke();
    g.lineWidth=1.2*k;for(let i=-4;i<=4;i+=2){const x=i*L/4.5,dy=-5*k*(1-(x/L)**2);g.beginPath();g.moveTo(x,yb+dy);g.lineTo(x,yb+dy-3.2*k);g.stroke()}
    for(const x of[-L,L]){g.fillStyle='#c8423a';g.fillRect(x-1*k,yb-4*k,2*k,4*k);g.fillStyle='#e0b94a';g.beginPath();g.arc(x,yb-4.6*k,1.3*k,0,7);g.fill()}}
  g.restore()}
// Schrein-Gebäude hinter dem Torii: Steinsockel, rote Pfosten, zweistufiges Dach
function shrineB(g,x,y,k){g.fillStyle='rgba(60,40,40,.2)';g.beginPath();g.ellipse(x+1*k,y+.8*k,9*k,2.2*k,0,0,7);g.fill();
  g.fillStyle='#9b9893';g.fillRect(x-7*k,y-2.2*k,14*k,2.4*k);g.fillStyle='#b3afa8';g.fillRect(x-7*k,y-2.2*k,14*k,.8*k);g.fillRect(x-3*k,y-.6*k,6*k,1.6*k);
  g.fillStyle='#f6efe2';g.fillRect(x-5*k,y-9*k,10*k,7*k);g.fillStyle='#c8423a';for(const dx of[-5.4,4.2])g.fillRect(x+dx*k,y-9*k,1.2*k,7*k);g.fillStyle='#8a5a3c';g.fillRect(x-2.2*k,y-7.4*k,4.4*k,5.4*k);g.fillStyle='#d9a23a';g.fillRect(x-.25*k,y-7.4*k,.5*k,5.4*k);
  g.strokeStyle='#e8dcc0';g.lineWidth=.9*k;g.beginPath();g.moveTo(x-4*k,y-8.2*k);g.quadraticCurveTo(x,y-6.8*k,x+4*k,y-8.2*k);g.stroke();
  g.fillStyle='#40485c';g.beginPath();g.moveTo(x-9.5*k,y-8.4*k);g.quadraticCurveTo(x-5.5*k,y-9.6*k,x-4.5*k,y-12.5*k);g.lineTo(x+4.5*k,y-12.5*k);g.quadraticCurveTo(x+5.5*k,y-9.6*k,x+9.5*k,y-8.4*k);g.closePath();g.fill();
  g.fillStyle='#c8423a';g.fillRect(x-3*k,y-14.4*k,6*k,2*k);g.fillStyle='#40485c';g.beginPath();g.moveTo(x-6.5*k,y-13.8*k);g.quadraticCurveTo(x-3*k,y-14.8*k,x,y-19*k);g.quadraticCurveTo(x+3*k,y-14.8*k,x+6.5*k,y-13.8*k);g.closePath();g.fill();
  g.fillStyle='#d9a23a';g.beginPath();g.arc(x,y-19.2*k,.9*k,0,7);g.fill();for(const dx of[-9.3,9.3]){g.beginPath();g.arc(x+dx*k,y-8.5*k,.6*k,0,7);g.fill()}}
// Jizo-Gebetsstatue auf Steinstufen, mit Strohhut und rotem Lätzchen, daneben zwei Steinlaternen
function jizo(g,x,y,k){g.fillStyle='rgba(60,40,40,.2)';g.beginPath();g.ellipse(x+1*k,y+.8*k,9*k,2.4*k,0,0,7);g.fill();
  g.fillStyle='#8f8c86';g.fillRect(x-7*k,y-2*k,14*k,2.4*k);g.fillStyle='#a9a59e';g.fillRect(x-7*k,y-2*k,14*k,.8*k);g.fillStyle='#9b9893';g.fillRect(x-5*k,y-4*k,10*k,2*k);g.fillStyle='#b3afa8';g.fillRect(x-5*k,y-4*k,10*k,.7*k);
  g.fillStyle='#a19d97';g.beginPath();g.moveTo(x-3.4*k,y-4*k);g.quadraticCurveTo(x-3.6*k,y-11*k,x-1.6*k,y-12*k);g.lineTo(x+1.6*k,y-12*k);g.quadraticCurveTo(x+3.6*k,y-11*k,x+3.4*k,y-4*k);g.closePath();g.fill();
  g.fillStyle='#b3afa8';g.beginPath();g.arc(x,y-13.6*k,2.5*k,0,7);g.fill();g.fillStyle='#c8423a';g.beginPath();g.moveTo(x-2.2*k,y-11.6*k);g.lineTo(x+2.2*k,y-11.6*k);g.lineTo(x+1.6*k,y-8.2*k);g.lineTo(x-1.6*k,y-8.2*k);g.closePath();g.fill();
  g.fillStyle='#6f6c67';g.fillRect(x-1.1*k,y-14*k,.6*k,.4*k);g.fillRect(x+.5*k,y-14*k,.6*k,.4*k);g.fillStyle='#d8bd7a';g.beginPath();g.moveTo(x-4.6*k,y-15*k);g.lineTo(x,y-18.4*k);g.lineTo(x+4.6*k,y-15*k);g.closePath();g.fill();
  for(const dx of[-9.5,9.5]){g.fillStyle='#9b9893';g.fillRect(x+(dx-.6)*k,y-4*k,1.2*k,4.2*k);g.fillRect(x+(dx-1.5)*k,y-6.4*k,3*k,2.4*k);g.fillStyle='#f6d27a';g.fillRect(x+(dx-.9)*k,y-6*k,1.8*k,1.4*k);g.fillStyle='#7d7b77';g.beginPath();g.moveTo(x+(dx-2.3)*k,y-6.4*k);g.lineTo(x+dx*k,y-8.4*k);g.lineTo(x+(dx+2.3)*k,y-6.4*k);g.closePath();g.fill()}
  for(const[dx,c]of[[-2,'#e0533f'],[0,'#f6d27a'],[2,'#e0533f']]){g.fillStyle=c;g.beginPath();g.arc(x+dx*k,y-2.6*k,.7*k,0,7);g.fill()}}
// Reisfeld-Steg: flacher Bohlensteg auf Pfählen quer durch das Reisfeld
function steg(g,k,ang){g.save();g.rotate(ang||0);const L=27*k,W=6.4*k;
  g.fillStyle='rgba(40,60,50,.22)';g.fillRect(-L+1*k,-W/2+1.6*k,2*L,W);
  g.fillStyle='#6b4a3f';for(let i=-4;i<=4;i++)for(const sd of[-1,1])g.fillRect(i*L/4.3-.8*k,sd*(W/2+.5*k)-1.6*k,1.6*k,3*k);
  g.fillStyle='#b08a5c';g.fillRect(-L,-W/2,2*L,W);g.strokeStyle='rgba(90,60,40,.45)';g.lineWidth=.5*k;for(let i=-13;i<=13;i++){const x=i*L/13.5;g.beginPath();g.moveTo(x,-W/2);g.lineTo(x,W/2);g.stroke()}
  g.fillStyle='rgba(255,240,210,.28)';g.fillRect(-L,-W/2,2*L,1.1*k);g.fillStyle='#8a6a4a';g.fillRect(-L,W/2-.9*k,2*L,.9*k);g.restore()}
function special(g,ft,k,ang){const col={hanami:'#e2789a',ernte:'#e3ad3c',burg:'#c8423a',pilger:'#8ea56c',boot:'#5d97b5'}[ft];
  g.fillStyle='rgba(60,50,40,.18)';g.beginPath();g.ellipse(0,3*k,15*k,5*k,0,0,7);g.fill();
  if(ft==='matsuri'){g.fillStyle='#c79a6a';g.fillRect(-14*k,-4*k,28*k,8*k);g.fillStyle='#a5764a';g.fillRect(-14*k,3*k,28*k,1.6*k);
    g.fillStyle='#c8423a';g.fillRect(-13*k,-16*k,2*k,13*k);g.fillRect(11*k,-16*k,2*k,13*k);g.fillStyle='#2f2a2e';g.beginPath();g.moveTo(-16*k,-15*k);g.quadraticCurveTo(0,-20*k,16*k,-15*k);g.lineTo(14*k,-13*k);g.lineTo(-14*k,-13*k);g.closePath();g.fill();
    for(let i=0;i<5;i++){const x=(-10+i*5)*k;g.strokeStyle='#3a2f2e';g.lineWidth=.6*k;g.beginPath();g.moveTo(x,-13*k);g.lineTo(x,-10.5*k);g.stroke();g.fillStyle=i%2?'#fff6e8':'#e0533f';g.beginPath();g.ellipse(x,-8.6*k,1.8*k,2.4*k,0,0,7);g.fill()}
    g.fillStyle='#3f5a8a';g.beginPath();g.arc(0,-2*k,3*k,0,7);g.fill();return}
  if(ft==='steg'){steg(g,k,(ang||0)-Math.PI/2);return}
  if(ft==='burgstadt'){// Burgstadt: Steinmauer mit Ecktürmen, Tor zur Dorfkante (Seite ang), Stadthäuser, Burg mit 3 Stockwerken
    const A=29*k,gj=ang||0,V=[0,1,2,3,4,5].map(j=>[Math.cos((j*60-30)*Math.PI/180)*A,Math.sin((j*60-30)*Math.PI/180)*A]);
    const wall=j=>{const p=V[j],q=V[(j+1)%6],h=4.5*k;if(Math.abs(p[0]-q[0])<1){const x=p[0],y0=Math.min(p[1],q[1]),y1=Math.max(p[1],q[1]);// Seitenmauer: von vorn sieht man ihre Oberseite als Band
        g.fillStyle='#a19d97';g.fillRect(x-2.2*k,y0-h,4.4*k,y1-y0+h);g.fillStyle='#f6efe2';g.fillRect(x-1.8*k,y0-h-2.4*k,3.6*k,y1-y0+.4*k);g.fillStyle='#40485c';g.fillRect(x-.8*k,y0-h-2.8*k,1.6*k,y1-y0+.6*k);
        if(j===gj){const gy=(y0+y1)/2;g.fillStyle='#f6efe2';g.fillRect(x-3.5*k,gy-9*k,7*k,6*k);g.fillStyle='#6b4a3f';g.fillRect(x-1.8*k,gy-6.5*k,3.6*k,3.5*k);g.fillStyle='#40485c';g.beginPath();g.moveTo(x-5.5*k,gy-8.5*k);g.lineTo(x,gy-12*k);g.lineTo(x+5.5*k,gy-8.5*k);g.closePath();g.fill()}return}
      g.fillStyle='#a19d97';g.beginPath();g.moveTo(p[0],p[1]);g.lineTo(q[0],q[1]);g.lineTo(q[0],q[1]-h);g.lineTo(p[0],p[1]-h);g.closePath();g.fill();
      g.strokeStyle='rgba(70,60,55,.35)';g.lineWidth=.5*k;for(let t=.2;t<1;t+=.2){g.beginPath();g.moveTo(p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t);g.lineTo(p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t-h);g.stroke()}
      g.fillStyle='#f6efe2';g.beginPath();g.moveTo(p[0],p[1]-h);g.lineTo(q[0],q[1]-h);g.lineTo(q[0],q[1]-h-2.4*k);g.lineTo(p[0],p[1]-h-2.4*k);g.closePath();g.fill();
      g.strokeStyle='#40485c';g.lineWidth=1.3*k;g.beginPath();g.moveTo(p[0],p[1]-h-2.6*k);g.lineTo(q[0],q[1]-h-2.6*k);g.stroke();
      if(j===gj){const gx=(p[0]+q[0])/2,gy=(p[1]+q[1])/2;g.fillStyle='#a19d97';g.fillRect(gx-4*k,gy-5*k,8*k,5*k);g.fillStyle='#6b4a3f';g.fillRect(gx-2.4*k,gy-4.6*k,4.8*k,4.6*k);g.fillStyle='#f6efe2';g.fillRect(gx-4*k,gy-9*k,8*k,4*k);
        g.fillStyle='#40485c';g.beginPath();g.moveTo(gx-6*k,gy-8.5*k);g.lineTo(gx,gy-12*k);g.lineTo(gx+6*k,gy-8.5*k);g.closePath();g.fill()}};
    const tower=v=>{g.fillStyle='#a19d97';g.fillRect(v[0]-3*k,v[1]-6*k,6*k,6*k);g.fillStyle='#f6efe2';g.fillRect(v[0]-2.4*k,v[1]-10*k,4.8*k,4*k);g.fillStyle='#2f2a2e';g.fillRect(v[0]-.8*k,v[1]-8.8*k,1.6*k,1.4*k);
      g.fillStyle='#40485c';g.beginPath();g.moveTo(v[0]-4.2*k,v[1]-9.6*k);g.lineTo(v[0],v[1]-13*k);g.lineTo(v[0]+4.2*k,v[1]-9.6*k);g.closePath();g.fill()};
    // Maleralgorithmus: alle Teile nach ihrer Unterkante (y) sortiert von hinten nach vorn malen
    const L=[],hr=rng(hs('burgstadt'));for(let j=0;j<6;j++)L.push([Math.max(V[j][1],V[(j+1)%6][1])-.5*k,()=>wall(j)]);V.forEach(v=>L.push([v[1],()=>tower(v)]));
    for(const[x,y]of[[-15,-11],[14,-12],[-17,5],[17,4]]){const q=rng(hs('burgstadt'+x));L.push([y*k,()=>house(g,x*k,y*k,k*.72,q)])}
    L.push([5*k,()=>{
    g.fillStyle='#8b8a86';g.beginPath();g.moveTo(-10*k,5*k);g.lineTo(-7.5*k,-3*k);g.lineTo(7.5*k,-3*k);g.lineTo(10*k,5*k);g.closePath();g.fill();
    for(let i=0;i<3;i++){const w=(8-i*2.2)*k,yy=(-3-i*6.2)*k;g.fillStyle='#f6efe2';g.fillRect(-w*.62,yy-5.2*k,w*1.24,5.2*k);g.fillStyle='#2f2a2e';for(const sx of[-.3,0,.3])g.fillRect(sx*w-.6*k,yy-3.8*k,1.2*k,1.4*k);
      g.fillStyle='#40485c';g.beginPath();g.moveTo(-w-2.4*k,yy-4.6*k);g.quadraticCurveTo(-w*.6,yy-5.4*k,-w*.4,yy-7.8*k);g.lineTo(w*.4,yy-7.8*k);g.quadraticCurveTo(w*.6,yy-5.4*k,w+2.4*k,yy-4.6*k);g.closePath();g.fill()}
    g.fillStyle='#d9a23a';for(const sx of[-1.5,1.5]){g.beginPath();g.ellipse(sx*k,-23.2*k,.8*k,1.3*k,0,0,7);g.fill()}
    }]);L.sort((a,b)=>a[0]-b[0]).forEach(o=>o[1]());return}
  if(ft==='dorftor'){// Torhaus über dem Pfad: zweistöckig, Dachziegel, rote Pfosten
    g.fillStyle='#a19d97';g.fillRect(-11*k,-4*k,6*k,5*k);g.fillRect(5*k,-4*k,6*k,5*k);g.fillStyle='#f6efe2';g.fillRect(-11*k,-11*k,22*k,7*k);g.fillStyle='#2f2a2e';g.fillRect(-4*k,-9*k,8*k,9*k);
    g.fillStyle='#c8423a';for(const x of[-5,3.6])g.fillRect(x*k,-11*k,1.4*k,11*k);g.fillStyle='#6b4a3f';g.fillRect(-12*k,-11.6*k,24*k,1.2*k);
    g.fillStyle='#40485c';g.beginPath();g.moveTo(-15*k,-11*k);g.quadraticCurveTo(-11*k,-12*k,-10*k,-15*k);g.lineTo(10*k,-15*k);g.quadraticCurveTo(11*k,-12*k,15*k,-11*k);g.closePath();g.fill();
    g.fillStyle='#f6efe2';g.fillRect(-7*k,-20*k,14*k,5*k);g.fillStyle='#2f2a2e';for(const x of[-4,0,4])g.fillRect((x-.6)*k,-18.6*k,1.2*k,1.6*k);
    g.fillStyle='#40485c';g.beginPath();g.moveTo(-11*k,-19.5*k);g.quadraticCurveTo(-7.5*k,-20.5*k,-6*k,-24*k);g.lineTo(6*k,-24*k);g.quadraticCurveTo(7.5*k,-20.5*k,11*k,-19.5*k);g.closePath();g.fill();
    g.fillStyle='#d9a23a';for(const x of[-5.6,5.6]){g.beginPath();g.ellipse(x*k,-24.2*k,.7*k,1.1*k,0,0,7);g.fill()}return}
  if(ft==='gaertnerin'){// Bonsai-Gärtnerin mit Hütte, Werkbank und Bonsai
    g.fillStyle='#f6efe2';g.fillRect(-14*k,-9*k,11*k,8*k);g.fillStyle='#6b4a3f';g.fillRect(-10*k,-5.5*k,3*k,4.5*k);g.fillStyle='#9a7650';g.beginPath();g.moveTo(-16*k,-8.5*k);g.lineTo(-8.5*k,-14*k);g.lineTo(-1*k,-8.5*k);g.closePath();g.fill();
    g.fillStyle='#8a6a4a';g.fillRect(1*k,-3*k,11*k,1.4*k);g.fillRect(2*k,-1.6*k,1.2*k,2.6*k);g.fillRect(10*k,-1.6*k,1.2*k,2.6*k);bonsai(g,6.5*k,-3*k,k*.8);
    g.fillStyle='#9b9893';g.beginPath();g.ellipse(9*k,6.5*k,8.6*k,4.3*k,0,0,7);g.fill();g.fillStyle='#3f7f86';g.beginPath();g.ellipse(9*k,6.5*k,7.4*k,3.4*k,0,0,7);g.fill();g.fillStyle='rgba(255,255,255,.28)';g.beginPath();g.ellipse(6.5*k,5.4*k,3*k,.8*k,0,0,7);g.fill();
    for(const[x,y,c,a]of[[7,7.2,'#ee8a3c',.3],[11.5,6,'#fff6ee',2.8],[10,8.2,'#e0533f',-.4]]){g.save();g.translate(x*k,y*k);g.rotate(a);g.fillStyle=c;g.beginPath();g.ellipse(0,0,1.5*k,.6*k,0,0,7);g.fill();g.beginPath();g.moveTo(-1.2*k,0);g.lineTo(-2.3*k,-.7*k);g.lineTo(-2.3*k,.7*k);g.closePath();g.fill();g.restore()}
    for(let i=0;i<9;i++){const a=i*.7+.2;g.fillStyle=i%2?'#8b8a86':'#b3afa8';g.beginPath();g.ellipse((9+Math.cos(a)*8)*k,(6.5+Math.sin(a)*3.9)*k,1.2*k,.8*k,0,0,7);g.fill()}
    person(g,-1*k,4*k,k,'#5d7f9b',true);g.strokeStyle='#8b8a86';g.lineWidth=.7*k;g.beginPath();g.moveTo(1*k,-1*k);g.lineTo(3*k,-2.5*k);g.stroke();return}
  if(ft==='bauernhof'){// Minka-Hof: Bauernhaus mit hohem Strohdach, Reisgarben, Bauer
    g.fillStyle='#a19d97';g.fillRect(-12*k,-1.5*k,20*k,2*k);g.fillStyle='#f6efe2';g.fillRect(-11*k,-8*k,18*k,7*k);g.fillStyle='#6b4a3f';for(const x of[-11,-5,1,6])g.fillRect(x*k,-8*k,1*k,7*k);g.fillStyle='#ffd877';g.fillRect(-4*k,-6*k,4.5*k,3.5*k);
    g.fillStyle='#9a7650';g.beginPath();g.moveTo(-14*k,-7.5*k);g.lineTo(-7*k,-19*k);g.lineTo(4*k,-19*k);g.lineTo(10*k,-7.5*k);g.closePath();g.fill();g.fillStyle='#7a5a3a';g.fillRect(-7*k,-19.5*k,11*k,1.6*k);
    g.strokeStyle='rgba(255,240,200,.35)';g.lineWidth=.6*k;for(let i=0;i<5;i++){g.beginPath();g.moveTo(-12*k+i*4.5*k,-8*k);g.lineTo(-6.5*k+i*2.5*k,-18*k);g.stroke()}
    for(const x of[10.5,13]){g.fillStyle='#e3ad3c';g.beginPath();g.moveTo((x-1.6)*k,1*k);g.lineTo(x*k,-5*k);g.lineTo((x+1.6)*k,1*k);g.closePath();g.fill()}person(g,-15*k,4*k,k,'#7a5a3a',true);return}
  if(ft==='hirsch'){// Sika-Hirsch: schaut zur Waldkante (Richtung ang)
    const d=Math.cos((ang||0)*Math.PI/3)<0?-1:1;g.save();g.scale(d,1);g.fillStyle='rgba(60,50,40,.2)';g.beginPath();g.ellipse(0,1*k,8*k,2*k,0,0,7);g.fill();
    g.strokeStyle='#7a4e33';g.lineWidth=1.3*k;for(const x of[-4.5,-3,3,4.5]){g.beginPath();g.moveTo(x*k,-4*k);g.lineTo(x*k,.5*k);g.stroke()}
    g.fillStyle='#a8673f';g.beginPath();g.ellipse(0,-5.5*k,6.5*k,3*k,0,0,7);g.fill();g.beginPath();g.moveTo(4*k,-7*k);g.lineTo(6.5*k,-12*k);g.lineTo(8.5*k,-11*k);g.lineTo(6.5*k,-5*k);g.closePath();g.fill();
    g.beginPath();g.ellipse(8.5*k,-12*k,2.6*k,1.6*k,.3,0,7);g.fill();g.fillStyle='#f6efe2';for(const[x,y]of[[-3,-6.5],[-1,-7],[1,-6.3],[-2,-5],[2.5,-7.2],[0,-5.2]]){g.beginPath();g.arc(x*k,y*k,.55*k,0,7);g.fill()}
    g.fillStyle='#fff';g.beginPath();g.ellipse(-6.2*k,-6.4*k,1.2*k,1.6*k,0,0,7);g.fill();g.fillStyle='#2f2a2e';g.beginPath();g.arc(10.5*k,-11.8*k,.5*k,0,7);g.fill();
    g.strokeStyle='#d8c7a8';g.lineWidth=.8*k;g.beginPath();g.moveTo(7.5*k,-13*k);g.lineTo(6.5*k,-17*k);g.lineTo(5*k,-19*k);g.moveTo(6.6*k,-16.5*k);g.lineTo(8.5*k,-18*k);g.moveTo(8.8*k,-13.2*k);g.lineTo(9.5*k,-17*k);g.lineTo(9*k,-19.5*k);g.moveTo(9.4*k,-16.5*k);g.lineTo(11.3*k,-17.8*k);g.stroke();g.restore();return}
  if(ft==='moench'){jizo(g,-6*k,1*k,k*.95);g.save();g.translate(6*k,1.5*k);
    g.fillStyle='#b5523b';g.beginPath();g.moveTo(3*k,4*k);g.lineTo(5*k,-4*k);g.lineTo(7*k,4*k);g.closePath();g.fill();g.fillStyle='#e8c9a8';g.beginPath();g.arc(5*k,-5*k,1.6*k,0,7);g.fill();
    g.fillStyle='#c9a66b';g.beginPath();g.ellipse(5*k,-6.3*k,3.6*k,1.2*k,0,0,7);g.fill();g.strokeStyle='#6b4a3f';g.lineWidth=.8*k;g.beginPath();g.moveTo(8*k,4*k);g.lineTo(8.5*k,-8*k);g.stroke();
    g.fillStyle='#f6d27a';g.beginPath();g.arc(8.5*k,-8.6*k,1.1*k,0,7);g.fill();g.restore()}
  if(ft==='hanami'){g.fillStyle='#e2789a';g.fillRect(-9*k,-3*k,14*k,9*k);g.fillStyle='rgba(255,255,255,.5)';for(let i=0;i<3;i++)g.fillRect((-9+i*5)*k,-3*k,2.4*k,9*k);
    g.fillStyle='#3a2f2e';g.fillRect(-4*k,-1*k,5*k,3.5*k);g.fillStyle='#f6d27a';g.beginPath();g.arc(2.5*k,2*k,1.6*k,0,7);g.fill()}
  if(ft==='ernte'){// Erntefest: Trommelpodest, Lampionketten, Tanzkreis, Reisballen und ein Trockengestell
    g.fillStyle='rgba(226,208,160,.85)';g.beginPath();g.ellipse(0,1*k,21*k,10*k,0,0,7);g.fill();
    g.strokeStyle='#6b4a3f';g.lineWidth=.8*k;for(const x of[-17,-9])for(const d of[-1.2,1.2]){g.beginPath();g.moveTo((x+d)*k,-8*k);g.lineTo(x*k,-15*k);g.stroke()}g.beginPath();g.moveTo(-18.5*k,-14.4*k);g.lineTo(-7.5*k,-14.4*k);g.stroke();
    for(let i=0;i<6;i++){g.fillStyle=i%2?'#e6cf7a':'#d8bd7a';g.fillRect((-17.6+i*1.6)*k,-14.4*k,1.4*k,5*k)}
    const posts=[[-16,5],[16,5],[-12,-7],[12,-7]];g.strokeStyle='#6b4a3f';g.lineWidth=.9*k;g.beginPath();g.moveTo(0,-2*k);g.lineTo(0,-19*k);g.stroke();
    for(const[px,py]of posts){g.strokeStyle='#6b4a3f';g.lineWidth=.8*k;g.beginPath();g.moveTo(px*k,py*k);g.lineTo(px*k,(py-9)*k);g.stroke();g.strokeStyle='rgba(58,47,46,.7)';g.lineWidth=.35*k;g.beginPath();g.moveTo(0,-19*k);g.quadraticCurveTo(px*.5*k,(py-9)*.5*k-6*k,px*k,(py-9)*k);g.stroke();
      for(let i=1;i<5;i++){const f=i/5,u=1-f,x=2*u*f*px*.5+f*f*px,y=u*u*-19+2*u*f*((py-9)*.5-6)+f*f*(py-9);g.fillStyle=['#e0533f','#fff6e8','#f2a03c'][i%3];g.beginPath();g.ellipse(x*k,(y+1.4)*k,1.1*k,1.5*k,0,0,7);g.fill()}}
    for(const[x,y,c,h]of[[-7,-3,'#3f5a8a',0],[7,-3,'#e2789a',1],[-10,3,'#c8423a',1],[10,3,'#f6efe2',0]])person(g,x*k,y*k,k*.85,c,h);
    g.fillStyle='#a5764a';g.fillRect(-5*k,-2*k,10*k,3.4*k);g.fillStyle='#8a5a3c';g.fillRect(-5*k,.6*k,10*k,.9*k);g.fillStyle='#6b4a3f';g.fillRect(-2.6*k,-4*k,5.2*k,2.2*k);
    g.fillStyle='#c8423a';g.beginPath();g.ellipse(0,-6.6*k,3.6*k,3*k,0,0,7);g.fill();g.fillStyle='#fff6e8';g.beginPath();g.ellipse(0,-6.6*k,2.5*k,2*k,0,0,7);g.fill();person(g,5.5*k,-.5*k,k*.8,'#c8423a',0);
    for(const[x,y,c,h]of[[-4,7,'#e3ad3c',0],[4,7.5,'#5d7f9b',1]])person(g,x*k,y*k,k*.85,c,h);
    for(const[x,y]of[[15.5,-1],[18.3,-1],[21.1,-1],[16.9,-3.4],[19.7,-3.4],[18.3,-5.8]]){g.fillStyle='#d8bd7a';g.beginPath();g.ellipse(x*k,y*k,1.5*k,1.3*k,0,0,7);g.fill();g.strokeStyle='#a5764a';g.lineWidth=.4*k;g.stroke()}}
  if(ft==='burg'){g.fillStyle='#9b9893';g.beginPath();g.moveTo(-10*k,4*k);g.lineTo(-7*k,-4*k);g.lineTo(7*k,-4*k);g.lineTo(10*k,4*k);g.closePath();g.fill();
    for(let i=0;i<3;i++){const w=(9-i*2.5)*k,yy=(-4-i*6)*k;g.fillStyle='#f6efe2';g.fillRect(-w*.6,yy-5*k,w*1.2,5*k);g.fillStyle='#40485c';g.beginPath();g.moveTo(-w-2*k,yy-4.5*k);g.lineTo(-w*.4,yy-7.5*k);g.lineTo(w*.4,yy-7.5*k);g.lineTo(w+2*k,yy-4.5*k);g.closePath();g.fill()}}
  if(ft==='pilger'){const pil=(x,y,st)=>{g.fillStyle='rgba(60,50,40,.2)';g.beginPath();g.ellipse(x*k,(y+.3)*k,2.4*k,.8*k,0,0,7);g.fill();g.fillStyle='#f6efe2';g.fillRect((x-1.6)*k,(y-5)*k,3.2*k,5*k);g.fillStyle='#c9a66b';g.beginPath();g.ellipse(x*k,(y-5.5)*k,4*k,1.4*k,0,0,7);g.fill();g.beginPath();g.moveTo((x-2)*k,(y-5.5)*k);g.lineTo(x*k,(y-8)*k);g.lineTo((x+2)*k,(y-5.5)*k);g.fill();
      if(st){g.strokeStyle='#6b4a3f';g.lineWidth=.7*k;g.beginPath();g.moveTo((x+2.4)*k,y*k);g.lineTo((x+2.4)*k,(y-8)*k);g.stroke()}};
    pil(-25,2,1);pil(-19,3.5,1);pil(3.5,3,1);g.save();g.translate(-8*k,0);pil(-6.5,1,0);pil(6.5,1,0);// Sänfte mit Truhe zwischen zwei Trägern
    g.fillStyle='#5a3a2c';g.fillRect(-8.5*k,-4.4*k,17*k,.9*k);g.fillStyle='#6b4a3f';g.fillRect(-4.4*k,-3.6*k,8.8*k,.9*k);
    g.fillStyle='#c8423a';g.fillRect(-3.6*k,-8.6*k,7.2*k,5*k);g.fillStyle='#d9a23a';g.fillRect(-2.4*k,-8.6*k,.9*k,5*k);g.fillRect(1.5*k,-8.6*k,.9*k,5*k);g.fillRect(-.7*k,-6.8*k,1.4*k,1.4*k);
    g.fillStyle='#40485c';g.beginPath();g.moveTo(-5.4*k,-8.4*k);g.quadraticCurveTo(-2.6*k,-9.2*k,0,-12.4*k);g.quadraticCurveTo(2.6*k,-9.2*k,5.4*k,-8.4*k);g.closePath();g.fill();g.fillStyle='#d9a23a';g.beginPath();g.arc(0,-12.6*k,.7*k,0,7);g.fill();g.restore()}
  if(ft==='boot'){g.fillStyle='#8a6a4a';g.beginPath();g.moveTo(-12*k,-1*k);g.quadraticCurveTo(0,6*k,12*k,-1*k);g.lineTo(9*k,-3*k);g.lineTo(-9*k,-3*k);g.closePath();g.fill();
    g.fillStyle='#f6efe2';g.fillRect(-3*k,-9*k,7*k,6*k);g.fillStyle='#40485c';g.beginPath();g.moveTo(-5*k,-9*k);g.lineTo(.5*k,-12*k);g.lineTo(6*k,-9*k);g.closePath();g.fill();
    g.strokeStyle='#e0533f';g.lineWidth=.8*k;g.beginPath();g.moveTo(-9*k,-3*k);g.lineTo(-9*k,-8*k);g.stroke();g.fillStyle='#e0533f';g.beginPath();g.ellipse(-9*k,-8.5*k,1.4*k,1.8*k,0,0,7);g.fill()}
  if(col)sign(g,11*k,10*k,k,col)}
/* Ein Plättchen malen. Statt sechs gerader Dreiecke entstehen zusammenhängende Formen:
   - Flächen (S, R, D, Z) wachsen von ihren Kanten mit geschwungenen Grenzen zur Mitte; getrennte gleiche Flächen verbindet ein Fleck in der Mitte.
   - Wasser (W) und Pfad (P) sind Bänder von der Kantenmitte zur Mitte, drumherum liegt Wiese.
   Alles wird im Plättchen-eigenen Koordinatensystem berechnet und dann gedreht: Drehen ändert die Form nicht. */
const AREA=['R','Z','D','S'];
const bz=(p,t)=>{const u=1-t,a=u*u*u,b=3*u*u*t,c=3*u*t*t,d=t*t*t;return[a*p[0][0]+b*p[1][0]+c*p[2][0]+d*p[3][0],a*p[0][1]+b*p[1][1]+c*p[2][1]+d*p[3][1]]};
const qd=(p,t)=>{const u=1-t;return[u*u*p[0][0]+2*u*t*p[1][0]+t*t*p[2][0],u*u*p[0][1]+2*u*t*p[1][1]+t*t*p[2][1]]};
function drawTile(g,tile,rot,R,flat,terr){if(tile.look!=null)tile={...tile,id:tile.look};// feste Sonderplättchen sehen aus wie in der Galerie
  const k=R/46,a0=rot*Math.PI/3,ca=Math.cos(a0),sa=Math.sin(a0),T=p=>[p[0]*ca-p[1]*sa,p[0]*sa+p[1]*ca];
  const e=tile.feat==='wolke'?['Z','Z','Z','Z','Z','Z']:tile.e,m6=i=>((i%6)+6)%6,rs=n=>rng(hs(tile.id+n)),has=t=>e.includes(t);
  const K=(c,f=1)=>T(corner(m6(c),R*f)),M=(i,f=1)=>{const a=corner(m6(i),R*f),b=corner(m6(i+1),R*f);return T([(a[0]+b[0])/2,(a[1]+b[1])/2])};
  // Punkt im Keil der Kante i: u = Abstand von der Mitte (0..1), s = Lage zwischen den Ecken (0..1)
  const P=(i,u,s)=>{const A=K(i),B=K(i+1);return[u*((1-s)*A[0]+s*B[0]),u*((1-s)*A[1]+s*B[1])]};
  if(!flat){g.save();hexPath(g,R,0,R*.09);g.fillStyle='rgba(90,55,60,.32)';g.fill();hexPath(g,R,0,R*.045);g.fillStyle='#d8c3a6';g.fill();g.restore()}
  const objs=[],r0=rs('c'),C=T([(r0()-.5)*.14*R,(r0()-.5)*.14*R]);
  // geschwungene Grenze von jeder Ecke zur Mitte
  const B=[];for(let c=0;c<6;c++){const p=K(c),r=rs('b'+c),nx=-p[1]/R,ny=p[0]/R,o1=(r()-.5)*.28*R,o2=(r()-.5)*.44*R,L=f=>[p[0]+(C[0]-p[0])*f,p[1]+(C[1]-p[1])*f];
    const l1=L(.38),l2=L(.72);B.push([p,[l1[0]+nx*o1,l1[1]+ny*o1],[l2[0]+nx*o2,l2[1]+ny*o2],C])}
  // zusammenhängende Kantenfolgen je Geländeart
  const runs=t=>{if(e.every(x=>x===t))return[[0,6]];const o=[];for(let s=0;s<6;s++)if(e[s]===t&&e[m6(s-1)]!==t){let n=1;while(e[m6(s+n)]===t)n++;o.push([s,n])}return o};
  const cnt=t=>e.filter(x=>x===t).length;
  let blobT=null;for(const t of AREA)if(runs(t).length>1&&(!blobT||cnt(t)>cnt(blobT)))blobT=t;
  const shape=t=>{const p=new Path2D(),R6=runs(t);
    for(const[s,n]of R6){if(n===6){for(let c=6;c>=0;c--){const q=K(c,1.06);p.lineTo(q[0],q[1])}p.closePath();continue}
      let q=K(s);p.moveTo(q[0],q[1]);for(let j=0;j<=n;j++){q=K(s+j,1.06);p.lineTo(q[0],q[1])}q=K(s+n);p.lineTo(q[0],q[1]);
      const b1=B[m6(s+n)],b0=B[s];p.bezierCurveTo(b1[1][0],b1[1][1],b1[2][0],b1[2][1],C[0],C[1]);p.bezierCurveTo(b0[2][0],b0[2][1],b0[1][0],b0[1][1],b0[0][0],b0[0][1]);p.closePath()}
    if(t===blobT){const r=rs('o'),n=9,pts=[];for(let j=0;j<n;j++){const a=-j/n*Math.PI*2,d=(.25+r()*.1)*R;pts.push([C[0]+Math.cos(a)*d,C[1]+Math.sin(a)*d])}
      const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];let m=mid(pts[n-1],pts[0]);p.moveTo(m[0],m[1]);for(let j=0;j<n;j++){m=mid(pts[j],pts[(j+1)%n]);p.quadraticCurveTo(pts[j][0],pts[j][1],m[0],m[1])}p.closePath()}
    if(t==='S'&&R6[0][1]<6)for(const[s,n]of R6)for(const c of[s,m6(s+n)]){const r=rs('k'+c);for(let j=0;j<5;j++){const q=bz(B[c],.2+j*.15+r()*.06),d=(2.6+r()*2.8)*k;p.moveTo(q[0]+d,q[1]);p.arc(q[0],q[1],d,0,Math.PI*2,true)}}
    return p};
  const band=(i,n)=>{const m=M(i,1.06),r=rs(n+i),o=(r()-.5)*.26*R;if(n==='w'?kW:kP){const L=n==='w'?WS:PS,m2=M(L[0]===i?L[1]:L[0],1.06),bx=m[0]+m2[0],by=m[1]+m2[1],bl=Math.hypot(bx,by)||1;return[m,[m[0]*.63,m[1]*.63],[bx/bl*R*.5,by/bl*R*.5]]}return[m,[m[0]*.48-m[1]/R*o,m[1]*.48+m[0]/R*o],[0,0]]};
  const line=q=>{g.beginPath();g.moveTo(q[0][0],q[0][1]);g.quadraticCurveTo(q[1][0],q[1][1],q[2][0],q[2][1]);g.stroke()};
  const WS=[0,1,2,3,4,5].filter(i=>e[i]==='W'),PS=[0,1,2,3,4,5].filter(i=>e[i]==='P');
  // enger Knick: Fluss oder Pfad über zwei direkt benachbarte Kanten läuft als Bogen um die gemeinsame Ecke statt durch die Mitte
  const tightOf=L=>L.length===2&&(L[1]-L[0]===1||L[1]-L[0]===5),kW=tightOf(WS),kP=tightOf(PS),crossWP=WS.length>0&&PS.length>0&&!kW&&!kP;
  g.save();hexPath(g,R);g.clip();g.lineJoin='round';g.lineCap='round';
  // Reisterrassen: Richtung und Breite (gilt für Malerei und Höhenbild)
  // terr = {ang,c,w,s} legt sie in Weltkoordinaten fest, damit sie über Plättchengrenzen hinweg durchlaufen
  const tr=rs('terr'),tAng=terr?terr.ang:a0+(tr()-.5)*.7+(tr()<.5?0:Math.PI/2),tW=terr?terr.w*R/terr.s:(8.5+tr()*3)*k,tC=terr?terr.c*R/terr.s:0,tLv=[.14,.34,.54,.34];
  const terraces=fn=>{g.save();g.rotate(tAng);for(let N=Math.floor((tC-R*1.3)/tW);N*tW-tC<R*1.3;N++)fn(N*tW-tC,((N%4)+4)%4);g.restore()};
  // Harkenlinien und Steinplätze im Zengarten (für Malerei und Relief gleich)
  const zStones=[0,1,2,3,4,5].filter(i=>e[i]==='Z').map(i=>{const r=rs('zs'+i);return[i,P(i,.56+r()*.18,.32+r()*.36)]});
  const rake=()=>{g.save();g.rotate(a0);for(let y=-R;y<R;y+=3.2*k){g.beginPath();for(let x=-R*1.1;x<=R*1.1;x+=6*k)g.lineTo(x,y+Math.sin(x/(9*k))*1.2*k);g.stroke()}g.restore()};
  /* Feinrelief für die 3D-Ansicht (Bump-Bild): Harkenrillen im Sand. */
  if(flat==='bump'){g.fillStyle='rgb(128,128,128)';g.fillRect(-R*1.3,-R*1.3,R*2.6,R*2.6);if(!has('Z')||tile.feat==='burgstadt'||tile.feat==='wolke'||tile.feat==='huegel')return false;
    g.save();hexPath(g,R);g.clip();g.clip(shape('Z'));g.fillStyle='rgb(175,175,175)';g.fillRect(-R*1.3,-R*1.3,R*2.6,R*2.6);g.strokeStyle='rgb(60,60,60)';g.lineWidth=1.25*k;rake();
    for(const[,st]of zStones){g.fillStyle='rgb(175,175,175)';g.beginPath();g.arc(st[0],st[1],11.6*k,0,7);g.fill();for(let rr=5.2;rr<=11;rr+=2.9){g.beginPath();g.arc(st[0],st[1]-1*k,rr*k,0,7);g.stroke()}}
    // Fluss und Teich bleiben glatt: keine Harkenrillen unter dem Wasser (sonst scheinen sie an Flussbiegungen durch)
    if(WS.length){const qs=WS.map(i=>band(i,'w')),WW=.33*R+7*k,pond=WS.length===1?.36*R:WS.length>2?.25*R:0,po=rs('wp'),pa=po()*6,pd=(.1+po()*.08)*R,p2=[Math.cos(pa+a0)*pd,Math.sin(pa+a0)*pd];
      g.strokeStyle=g.fillStyle='rgb(128,128,128)';g.lineWidth=WW;qs.forEach(line);g.lineWidth=WW*.62;WS.forEach((i,n)=>{const m=WS.indexOf((i+1)%6);if(m>=0){const a=qd(qs[n],.3),b=qd(qs[m],.3);g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke()}});
      if(pond){g.beginPath();g.ellipse(0,0,pond+3*k,(pond+3*k)*.86,a0+pa,0,7);g.fill();g.beginPath();g.ellipse(p2[0],p2[1],(pond+3*k)*.72,(pond+3*k)*.6,a0-pa,0,7);g.fill()}}
    g.restore();return true}
  /* Höhenbild für die 3D-Ansicht: Grau 128 = eben, heller = höher, dunkler = tiefer. Gleiche Formen wie die Malerei. */
  if(flat==='height'){const L=h=>{const v=Math.round(128+127*h);return`rgb(${v},${v},${v})`};
    g.fillStyle=L(0);g.fillRect(-R*1.3,-R*1.3,R*2.6,R*2.6);
    {const r=rs('hm');for(let j=0;j<5;j++){const p=T([(r()-.5)*1.5*R,(r()-.5)*1.5*R]),d=(8+r()*8)*k,gr=g.createRadialGradient(p[0],p[1],0,p[0],p[1],d);gr.addColorStop(0,'rgba(255,255,255,.14)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(p[0]-d,p[1]-d,2*d,2*d)}}
    for(const t of AREA.filter(has).sort((a,b)=>(a===blobT)-(b===blobT))){const sh=shape(t),r=rs('h'+t);g.save();g.clip(sh);
      if(t==='S'){g.fillStyle=L(.28);g.fillRect(-R*1.3,-R*1.3,R*2.6,R*2.6);for(let i=0;i<6;i++)if(e[i]===t)for(let j=0;j<3;j++){const p=P(i,.35+r()*.5,.15+r()*.7),d=(13+r()*9)*k,gr=g.createRadialGradient(p[0],p[1],0,p[0],p[1],d);gr.addColorStop(0,'rgba(255,255,255,.5)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(p[0]-d,p[1]-d,2*d,2*d)}}
      if(t==='R'){terraces((y,n)=>{g.fillStyle=L(tLv[n%4]);g.fillRect(-R*1.3,y,R*2.6,tW+1)});terraces((y,n)=>{g.fillStyle=L(Math.max(tLv[n%4],tLv[(n+3)%4])+.17);g.fillRect(-R*1.3,y-1.1*k,R*2.6,2.2*k)})}
      if(t==='D'){g.fillStyle=L(.16);g.fillRect(-R*1.3,-R*1.3,R*2.6,R*2.6)}
      if(t==='Z'){g.fillStyle=L(.07);g.fillRect(-R*1.3,-R*1.3,R*2.6,R*2.6);g.strokeStyle=L(.3);g.lineWidth=5*k;g.stroke(sh)}
      g.restore()}
    if(WS.length){const qs=WS.map(i=>band(i,'w')),WW=.33*R,pond=WS.length===1?.36*R:WS.length>2?.25*R:0,po=rs('wp'),pa=po()*6,pd=(.1+po()*.08)*R,p2=[Math.cos(pa+a0)*pd,Math.sin(pa+a0)*pd];
      const lay=(w,col,grow)=>{g.strokeStyle=g.fillStyle=col;g.lineWidth=w;qs.forEach(line);g.lineWidth=w*.62;WS.forEach((i,n)=>{const m=WS.indexOf((i+1)%6);if(m>=0){const a=qd(qs[n],.3),b=qd(qs[m],.3);g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke()}});
        if(pond&&pond+grow>0){g.beginPath();g.ellipse(0,0,pond+grow,(pond+grow)*.86,a0+pa,0,7);g.fill();g.beginPath();g.ellipse(p2[0],p2[1],(pond+grow)*.72,(pond+grow)*.6,a0-pa,0,7);g.fill()}};
      lay(WW+7*k,L(-.06),3*k);lay(WW+3.5*k,L(-.4),1.8*k);lay(WW+.5*k,L(-.7),.3*k);lay(WW-2.5*k,L(-.85),-1.2*k)}
    if(PS.length){g.strokeStyle=L(-.1);g.lineWidth=8*k;PS.map(i=>band(i,'p')).forEach(line)}
    if(tile.feat==='burgstadt'){g.beginPath();for(let c=0;c<6;c++){const v=K(c,.7);g.lineTo(v[0],v[1])}g.closePath();g.fillStyle=L(.1);g.fill()}
    g.restore();return WS.length>0}
  // Wiese als Untergrund
  g.fillStyle=GROUND.P;g.fillRect(-R*1.2,-R*1.2,R*2.4,R*2.4);
  {const r=rs('m');for(let j=0;j<7;j++){g.globalAlpha=.16;g.fillStyle=j%2?DARKER.P:'#fffaf0';const p=T([(r()-.5)*1.6*R,(r()-.5)*1.6*R]);g.beginPath();g.ellipse(p[0],p[1],(9+r()*13)*k,(6+r()*8)*k,r()*3,0,7);g.fill()}g.globalAlpha=1;
    g.strokeStyle='rgba(90,110,60,.38)';g.lineWidth=.9*k;for(let j=0;j<22;j++){const p=T([(r()-.5)*1.8*R,(r()-.5)*1.8*R]);g.beginPath();g.moveTo(p[0],p[1]);g.lineTo(p[0]+.5*k,p[1]-2.1*k);g.stroke()}
    for(let j=0;j<7;j++){const p=T([(r()-.5)*1.7*R,(r()-.5)*1.7*R]);g.fillStyle=j%3?'#fff6dc':'#f6c4d3';g.beginPath();g.arc(p[0],p[1],.9*k,0,7);g.fill()}}
  // Flächen: zuerst dunkler Rand, dann die Fläche darüber, dann ihr Muster
  const order=AREA.filter(has).sort((a,b)=>(a===blobT)-(b===blobT));
  for(const t of order){const sh=shape(t),r=rs('x'+t);
    g.strokeStyle=DARKER[t];g.lineWidth=2.6*k;g.stroke(sh);g.fillStyle=GROUND[t];g.fill(sh);
    g.save();g.clip(sh);
    for(let i=0;i<6;i++)if(e[i]===t)for(let j=0;j<4;j++){g.globalAlpha=.18;g.fillStyle=j%2?DARKER[t]:'#fffaf0';const p=P(i,.25+r()*.6,.15+r()*.7);g.beginPath();g.ellipse(p[0],p[1],(8+r()*12)*k,(5+r()*8)*k,r()*3,0,7);g.fill()}
    g.globalAlpha=1;
    if(t==='R'&&flat){g.fillStyle='#a9d2cf';g.fillRect(-R*1.3,-R*1.3,R*2.6,R*2.6);
      terraces((y,n)=>{g.fillStyle=['rgba(255,255,255,.2)','rgba(110,170,175,.16)','rgba(255,255,255,.07)','rgba(110,170,175,.24)'][n%4];g.fillRect(-R*1.3,y,R*2.6,tW);
        g.fillStyle='rgba(255,255,255,.35)';g.fillRect(-R*1.3,y+tW*.45,R*2.6,.7*k);g.fillStyle='#6a9a48';for(let yy=y+2.8*k;yy<y+tW-1.8*k;yy+=2.9*k)for(let x=-R*1.2;x<R*1.2;x+=3.1*k){g.beginPath();g.ellipse(x+(n%2)*1.5*k,yy,.5*k,.8*k,0,0,7);g.fill()}
        g.fillStyle='#93a45c';g.fillRect(-R*1.3,y-1.3*k,R*2.6,2.6*k);g.fillStyle='rgba(255,250,220,.3)';g.fillRect(-R*1.3,y-1.3*k,R*2.6,.8*k)})}
    if(t==='R'&&!flat){g.save();g.rotate(a0+(r()-.5)*.5);g.strokeStyle='rgba(120,160,70,.6)';g.lineWidth=1.1*k;for(let y=-R;y<R;y+=4.2*k){g.beginPath();g.moveTo(-R*1.1,y);g.lineTo(R*1.1,y+2*k);g.stroke()}
      g.strokeStyle='rgba(215,236,245,.65)';g.lineWidth=1.6*k;for(let y=-R+2*k;y<R;y+=12.6*k){g.beginPath();g.moveTo(-R*1.1,y);g.quadraticCurveTo(0,y+5*k,R*1.1,y+2*k);g.stroke()}g.restore()}
    if(t==='Z'){g.strokeStyle=flat?'rgba(180,160,120,.3)':'rgba(180,160,120,.55)';g.lineWidth=.9*k;rake();
      for(const[i,st]of zStones){g.fillStyle=GROUND.Z;g.beginPath();g.arc(st[0],st[1],11*k,0,7);g.fill();for(let rr=flat?5.2:6;rr<=11;rr+=flat?2.9:2.5){g.beginPath();g.arc(st[0],st[1]-1*k,rr*k,0,7);g.stroke()}objs.push([st[1],()=>stone(g,st[0],st[1],k),{t:'stone',x:st[0],y:st[1],s:tile.id+'z'+i}])}}
    if(t==='S'){g.strokeStyle='rgba(110,140,70,.5)';g.lineWidth=.9*k;for(let i=0;i<6;i++)if(e[i]===t){for(let j=0;j<10;j++){const[x,y]=P(i,.15+r()*.85,r());g.beginPath();g.moveTo(x,y);g.lineTo(x+.6*k,y-2.4*k);g.stroke()}
      g.fillStyle='#f2a9c0';for(let j=0;j<9;j++){const[x,y]=P(i,.15+r()*.85,r());g.beginPath();g.ellipse(x,y,1.3*k,.8*k,r()*3,0,7);g.fill()}}}
    if(t==='D'){g.fillStyle='rgba(150,125,90,.3)';for(let i=0;i<6;i++)if(e[i]===t)for(let j=0;j<7;j++){const[x,y]=P(i,.15+r()*.85,r());g.beginPath();g.ellipse(x,y,1.5*k,1*k,r()*3,0,7);g.fill()}
      g.strokeStyle='rgba(250,240,220,.85)';g.lineWidth=2.6*k;for(let i=0;i<6;i++)if(e[i]===t){const a=P(i,.22,.5),b=M(i,1.05),c=P(i,.62,.5+(r()-.5)*.5);g.beginPath();g.moveTo(a[0],a[1]);g.quadraticCurveTo(c[0],c[1],b[0],b[1]);g.stroke()}}
    g.restore()}
  // Weihnachts-Modus: Puderschnee auf dem Boden. Dünne Decke mit Verwehungen; Gras, Reisdämme und Harkenlinien schauen hindurch
  if(SNOW&&!flat){const r=rs('sn');g.fillStyle='rgba(247,249,253,.5)';g.fillRect(-R*1.2,-R*1.2,R*2.4,R*2.4);
    for(let j=0;j<16;j++){const p=T([(r()-.5)*1.9*R,(r()-.5)*1.9*R]),d=(7+r()*13)*k,gr=g.createRadialGradient(p[0],p[1],0,p[0],p[1],d);gr.addColorStop(0,'rgba(250,252,255,.75)');gr.addColorStop(.7,'rgba(250,252,255,.35)');gr.addColorStop(1,'rgba(250,252,255,0)');g.fillStyle=gr;g.fillRect(p[0]-d,p[1]-d,2*d,2*d)}
    g.fillStyle='rgba(165,185,215,.16)';for(let j=0;j<7;j++){const p=T([(r()-.5)*1.7*R,(r()-.5)*1.7*R]);g.beginPath();g.ellipse(p[0],p[1],(6+r()*9)*k,(1.6+r()*1.6)*k,a0+(r()-.5)*.6,0,7);g.fill()}
    if(has('R')){g.save();g.clip(shape('R'));g.save();g.rotate(a0);g.strokeStyle='rgba(120,150,80,.4)';g.lineWidth=1*k;for(let y=-R;y<R;y+=8.4*k){g.beginPath();g.moveTo(-R*1.1,y);g.lineTo(R*1.1,y+4*k);g.stroke()}g.restore();g.restore()}
    g.strokeStyle='rgba(95,125,70,.55)';g.lineWidth=.9*k;for(let j=0;j<26;j++){const p=T([(r()-.5)*1.8*R,(r()-.5)*1.8*R]);g.beginPath();g.moveTo(p[0],p[1]);g.lineTo(p[0]+.6*k,p[1]-2.2*k);g.stroke()}
    g.fillStyle='#fff';for(let j=0;j<30;j++){const p=T([(r()-.5)*1.8*R,(r()-.5)*1.8*R]);g.beginPath();g.arc(p[0],p[1],.45*k,0,7);g.fill()}}
  // Wasser: Bänder von den Kantenmitten zur Mitte, mit Ufer
  if(WS.length){const qs=WS.map(i=>band(i,'w')),WW=.33*R,pond=WS.length===1?.36*R:WS.length>2?.25*R:0,r=rs('wd'),po=rs('wp'),pa=po()*6,pd=(.1+po()*.08)*R,p2=[Math.cos(pa+a0)*pd,Math.sin(pa+a0)*pd];
    const lay=(w,col,grow)=>{g.strokeStyle=g.fillStyle=col;g.lineWidth=w;qs.forEach(line);g.lineWidth=w*.62;WS.forEach((i,n)=>{const m=WS.indexOf((i+1)%6);if(m>=0){const a=qd(qs[n],.3),b=qd(qs[m],.3);g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke()}});if(pond&&pond+grow>0){g.beginPath();g.ellipse(0,0,pond+grow,(pond+grow)*.86,a0+pa,0,7);g.fill();g.beginPath();g.ellipse(p2[0],p2[1],(pond+grow)*.72,(pond+grow)*.6,a0-pa,0,7);g.fill()}};
    lay(WW+5*k,'#93ab72',2.5*k);lay(WW+2.2*k,'#e3d9b4',1.1*k);lay(WW,GROUND.W,0);g.globalAlpha=.5;lay(WW*.5,'#93c4d9',-.1*R);g.globalAlpha=1;
    g.strokeStyle='rgba(255,255,255,.6)';g.lineWidth=1.1*k;for(const q of qs){for(let j=0;j<4;j++){const p=qd(q,.08+r()*.8),x=p[0]+(r()-.5)*.2*R,y=p[1]+(r()-.5)*.2*R;g.beginPath();g.arc(x,y,(2.5+r()*2.5)*k,Math.PI*1.1,Math.PI*1.9);g.stroke()}
      if(flat){for(let j=0;j<2;j++)if(r()<.7){const p=qd(q,.2+r()*.6);objs.push([0,0,{t:'lily',x:p[0]+(r()-.5)*.14*R,y:p[1]+(r()-.5)*.14*R,s:tile.id+'ly'+j+q[0][0]}])}if(r()<.5){const p=qd(q,.25+r()*.5);objs.push([0,0,{t:'koi',x:p[0],y:p[1],s:tile.id+'ko'+q[0][0]}])}
        for(const sgn of[1,-1])for(let j=0;j<2;j++)if(r()<.6){const p=qd(q,.2+r()*.6),d=[q[0][1]/R,-q[0][0]/R];objs.push([0,0,{t:'reed',x:p[0]+d[0]*sgn*.2*R,y:p[1]+d[1]*sgn*.2*R,s:tile.id+'rd'+j+sgn+q[0][0]}])}continue}
      if(r()<.45){const p=qd(q,.3+r()*.4),x=p[0]+(r()-.5)*.16*R,y=p[1]+(r()-.5)*.16*R;g.fillStyle='#6fa35a';g.beginPath();g.arc(x,y,2.6*k,.4,Math.PI*2-.2);g.lineTo(x,y);g.fill();if(r()<.5){g.fillStyle='#f7c9d6';g.beginPath();g.arc(x+.4*k,y-.3*k,1*k,0,7);g.fill()}}
      if(r()<.3){const p=qd(q,.25+r()*.5);g.fillStyle='#ee8a3c';g.beginPath();g.ellipse(p[0],p[1],2.6*k,1.1*k,r()*3,0,7);g.fill()}
      // Schilf am Ufer
      if(r()<.6){const p=qd(q,.35+r()*.3),d=[q[0][1]/R,-q[0][0]/R],sgn=r()<.5?1:-1,x=p[0]+d[0]*sgn*.2*R,y=p[1]+d[1]*sgn*.2*R;g.save();g.strokeStyle='#5f8a4a';g.lineWidth=.9*k;for(let j=-1;j<=1;j++){g.beginPath();g.moveTo(x+j*1.3*k,y);g.lineTo(x+j*2.2*k,y-4.5*k);g.stroke()}g.restore()}}}
  // Teich am Flussende: 1-2 kleine Koi
  if(WS.length===1&&flat!=='height'&&flat!=='bump'){const r=rs('koip'),n=r()<.5?1:2;for(let j=0;j<n;j++){const an=r()*6.3,d=(.08+r()*.12)*R,x=Math.cos(an)*d,y=Math.sin(an)*d*.86,h=an+Math.PI/2+(r()<.5?0:Math.PI),c=j?'#fff6ee':'#ee8a3c';
    if(flat)objs.push([0,0,{t:'koi',x,y,s:tile.id+'kp'+j}]);else{g.save();g.translate(x,y);g.rotate(h);g.fillStyle=c;g.beginPath();g.ellipse(0,0,3.4*k,1.3*k,0,0,7);g.fill();g.beginPath();g.moveTo(-2.8*k,0);g.lineTo(-5*k,-1.5*k);g.lineTo(-5*k,1.5*k);g.closePath();g.fill();
      g.fillStyle=j?'#ee8a3c':'#fff6ee';g.beginPath();g.ellipse(1*k,-.2*k,1*k,.6*k,0,0,7);g.fill();g.restore()}}}
  // Pfad: Trampelspur mit Trittsteinen
  if(PS.length){const qs=PS.map(i=>band(i,'p'));
    // Brückenplättchen: die Brücke ersetzt das Mittelstück des Pfads, dort keine Spur und keine Trittsteine
    const brg=(!tile.feat&&!tile.shrine&&crossWP)||tile.feat==='steg',gap=brg?.3*R:0,BL=.44*R;
    g.save();if(brg){g.beginPath();g.rect(-2*R,-2*R,4*R,4*R);g.arc(0,0,gap,0,7,true);g.clip()}
    g.strokeStyle='rgba(120,100,70,.28)';g.lineWidth=9.5*k;qs.forEach(line);g.strokeStyle='#d9c9a0';g.lineWidth=7.4*k;qs.forEach(line);g.restore();
    PS.forEach((i,n)=>{const r=rs('ps'+i),q=qs[n];for(let j=0;j<5;j++){const p=qd(q,.1+j*.17),x=p[0]+(r()-.5)*1.4*k,y=p[1]+(r()-.5)*1.4*k;const an=r()*.6;if(brg&&Math.hypot(x,y)<BL)continue;g.fillStyle='rgba(60,50,40,.25)';g.beginPath();g.ellipse(x+.6*k,y+.9*k,3.4*k,2.2*k,0,0,7);g.fill();if(flat)objs.push([y,0,{t:'pstone',x,y,s:tile.id+'ps'+i+j}]);else{g.fillStyle='#ece5d3';g.beginPath();g.ellipse(x,y,3.2*k,2.1*k,an,0,7);g.fill();g.fillStyle='rgba(255,255,255,.45)';g.beginPath();g.ellipse(x-.6*k,y-.5*k,1.6*k,.8*k,an,0,7);g.fill()}}
      if(r()<.5){const[x,y]=P(i,.62,r()<.5?.16:.84);objs.push([y,()=>lantern(g,x,y,k),{t:'lantern',x,y,s:tile.id+'l'+i}])}});
    if(!brg&&!kP){g.fillStyle='rgba(60,50,40,.25)';g.beginPath();g.ellipse(.6*k,1*k,4.6*k,3*k,0,0,7);g.fill();if(flat)objs.push([0,0,{t:'pstone',x:0,y:0,s:tile.id+'pc',big:1}]);else{g.fillStyle='#ece5d3';g.beginPath();g.ellipse(0,0,4.4*k,2.9*k,0,0,7);g.fill()}}}
  // Bäume, Häuser und Banner stehen aufrecht auf ihren Flächen
  for(let i=0;i<6;i++){const t=e[i],r=rs('q'+i);
    if(tile.flag===t&&!objs.flagged&&(!tile.fe||!tile.fe.length||i===tile.fe[tile.fe.length>>1])){objs.flagged=1;const[x,y]=P(i,.5,.55);objs.push([y,()=>banner(g,x,y,k*1.5,t),{t:'banner',x,y,c:t}])}
    if(t==='S'){const n=2+(r()<.5?1:0);for(let j=0;j<n;j++){const[x,y]=P(i,.42+r()*.45,.15+(j+r()*.7)/n*.75);const q=rng(hs(tile.id+'t'+i+j));objs.push([y,()=>tree(g,x,y,k*(.85+q()*.3),q),{t:'tree',x,y,s:tile.id+'t'+i+j}])}}
    if(flat){if(t==='S')for(let j=0;j<3;j++){const[x,y]=P(i,.3+r()*.6,.08+r()*.84);objs.push([0,0,{t:j?'bush':'tree',x,y,s:tile.id+'bs'+i+j}])}
      if(t==='P'||t==='W')for(const sd of[.1,.9])for(let j=0;j<2;j++){const[x,y]=P(i,.45+r()*.45,sd+(r()-.5)*.1);objs.push([0,0,{t:'tuft',x,y,s:tile.id+'tf'+i+sd+j}])}
      if(t==='R')for(let j=0;j<2;j++){const[x,y]=P(i,.25+r()*.7,.06+r()*.88);objs.push([0,0,{t:'rice',x,y,s:tile.id+'rx'+i+j}])}
      if(t==='Z'&&!objs.pine&&r()<.6){objs.pine=1;const[x,y]=P(i,.78,.5+(r()-.5)*.4);objs.push([0,0,{t:'pine',x,y,s:tile.id+'pn'+i}])}
      if(t==='D'&&r()<.6){const[x,y]=P(i,.34+r()*.1,.3+r()*.4);objs.push([0,0,{t:r()<.5?'well':'lantern',x,y,s:tile.id+'dw'+i}])}}
    if(t==='R'){for(let j=0;j<3;j++){const[x,y]=P(i,.3+r()*.62,.1+(j+r()*.8)/3*.8);objs.push([y,()=>rice(g,x,y,k*.8),{t:'rice',x,y,s:tile.id+'r'+i+j}])}}
    if(t==='D'){const n=1+(r()<.6?1:0);for(let j=0;j<n;j++){const[x,y]=P(i,.5+r()*.35,.12+(j+r()*.5)/n*.7+(n===1?.4*(r()<.5):0));const q=rng(hs(tile.id+'h'+i+j));objs.push([y,()=>house(g,x,y,k*(.9+q()*.2),q),{t:'house',x,y,s:tile.id+'h'+i+j}])}}}
  if(blobT==='S'&&!tile.feat&&!tile.shrine&&!WS.length&&!PS.length){const q=rng(hs(tile.id+'tc'));objs.push([C[1],()=>tree(g,C[0],C[1],k,q),{t:'tree',x:C[0],y:C[1],s:tile.id+'tc'}])}
  if(!flat){const vg=g.createRadialGradient(0,0,R*.3,0,0,R);vg.addColorStop(0,'rgba(255,250,240,0)');vg.addColorStop(1,'rgba(110,70,60,.18)');g.fillStyle=vg;g.fillRect(-R,-R,2*R,2*R)}g.restore();
  if(!flat){hexPath(g,R);g.strokeStyle='rgba(110,75,70,.4)';g.lineWidth=1.2*k;g.stroke()}
  const E=i=>e[(i+rot)%6];
  if(tile.bonsai&&flat!=='height'&&flat!=='bump'){const zs=[0,1,2,3,4,5].filter(i=>e[i]==='Z'),r=rs('bz'),i=zs[Math.floor(r()*zs.length)],[x,y]=P(i,.62,.35+r()*.3);objs.push([y,()=>bonsai(g,x,y,k),{t:'bonsai',x,y,s:tile.id+'bz'}])}
  if(tile.feat==='hirsch'&&flat!=='height'&&flat!=='bump'){const r=rs('hk');for(let i=0;i<6;i++)for(const sv of[.25,.75]){if(r()<.25)continue;const[x,y]=P(i,.42+r()*.14,sv+(r()-.5)*.2),q=rng(hs(tile.id+'hk'+i+sv));objs.push([y,()=>tree(g,x,y,k*(.8+q()*.3),q),{t:'tree',x,y,s:tile.id+'hk'+i+sv}])}}// Bäume rund um den Hirsch
  if(tile.feat==='burgstadt'&&flat!=='height'&&flat!=='bump'){g.save();g.beginPath();for(let c=0;c<6;c++){const v=K(c,.64);g.lineTo(v[0],v[1])}g.closePath();g.fillStyle='#e6d6b4';g.fill();g.strokeStyle='rgba(120,100,70,.25)';g.lineWidth=2*k;g.stroke();g.restore()}
  {const cr={hokora:.5,huegel:.8,wolke:.62,bluetentunnel:.36}[tile.feat];if(cr)for(let j=objs.length-1;j>=0;j--){const o=objs[j][2];if(o&&o.t!=='banner'&&Math.hypot(o.x,o.y-4*k)<cr*R)objs.splice(j,1)}}// Lichtung um das Gebetshäuschen
  if(tile.feat==='burgstadt')for(let j=objs.length-1;j>=0;j--){const o=objs[j][2];if(o&&o.t!=='banner'&&Math.hypot(o.x,o.y)<.78*R)objs.splice(j,1)}// Burgstadt: innerhalb der Mauer nur Burg und Stadthäuser
  const ft=tile.feat||(tile.shrine?'shrine':null);if(ft==='shrine')objs.push([0,()=>{shrineB(g,0,-5*k,k*.9);torii(g,0,9*k,k)},{t:'shrine',x:0,y:0}]);else if(ft==='pagode')objs.push([0,()=>pagoda(g,0,7*k,k),{t:'pagode',x:0,y:0}]);else if(ft==='teehaus')objs.push([0,()=>teahouse(g,0,7*k,k),{t:'teehaus',x:0,y:0}]);else if(ft==='bluetentunnel'){const iw=[0,1,2,3,4,5].find(i=>E(i)==='W')||0,ib=iw+1.5;objs.push([60,()=>bridge(g,k,-ib*Math.PI/3),{t:'bridge',x:0,y:0,a:ib*Math.PI/3}])}else if(ft==='huegel')objs.push([0,()=>huegel(g,k),{t:ft,x:0,y:0}]);else if(ft==='wolke'){objs.push([0,()=>wolkeMid(g,k),{t:'wolke',x:0,y:0}]);objs.push([200,()=>cloudRing(g,R,k,rs('cl')),{t:'cloudring',x:0,y:0}])}else if(ft==='hokora')objs.push([0,()=>hokora(g,0,5*k,k),{t:'hokora',x:0,y:0}]);else if(ft==='heart')objs.push([99,()=>heartMark(g,0,0,k),{t:'heart',x:0,y:0}]);else if(ft==='drache')objs.push([99,()=>dragon(g,0,-2*k,k),{t:'drache',x:0,y:0}]);else if(!ft&&crossWP){const i0=[0,1,2,3,4,5].find(i=>E(i)==='P');objs.push([60,()=>bridge(g,k,-i0*Math.PI/3),{t:'bridge',x:0,y:0,a:i0*Math.PI/3}])}else if(['matsuri','steg','hanami','ernte','burg','pilger','boot','moench','burgstadt','hirsch','dorftor','gaertnerin','bauernhof'].includes(ft)){if(ft==='burgstadt'||ft==='hirsch'||ft==='bauernhof'){const d=[0,1,2,3,4,5].find(i=>E(i)!=='Z')||0;objs.push([50,()=>special(g,ft,k,m6(-d)),{t:ft,x:0,y:0,a:Math.PI/2+d*Math.PI/3}])}else{const i0=[0,1,2,3,4,5].find(i=>E(i)==='P');const iw=[0,1,2,3,4,5].find(i=>E(i)==='W'),ia=i0!=null?i0:iw;objs.push([ft==='steg'?-99:50,()=>special(g,ft,k,i0==null?0:Math.PI/2-i0*Math.PI/3),{t:ft,x:0,y:0,a:ia==null?0:ia*Math.PI/3}])}}
  if(flat===true&&tile.feat==='wolke'){g.fillStyle='#bcd99a';g.beginPath();g.ellipse(0,1*k,25*k,19*k,0,0,7);g.fill();cloudRing(g,R,k,rs('cl'))}// 3D: Wolkendecke im Bodenbild
  if(flat===true){g.save();hexPath(g,R/1.04-.9*k);g.strokeStyle='rgba(80,55,45,.26)';g.lineWidth=1.4*k;g.stroke();g.restore()}// 3D: dezente Linie an der Plättchenkante
  if(flat)return objs.map(o=>o[2]);
  objs.sort((a,b)=>a[0]-b[0]).forEach(o=>o[1]());
}
function miniTile(cv,tile,rot,noFlag){const g=cv.getContext('2d');g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,cv.width,cv.height);if(!tile)return;const R=cv.width*.4;g.translate(cv.width/2,cv.height/2);drawTile(g,tile,rot,R);if(tile.wish)badge(g,0,0,R/46,tile.wish.t,String(tile.wish.n));else if(!noFlag&&tile.flag&&tile.e&&tile.e.includes(tile.flag)){const k=R/46*1.25;flagMark(g,0,9*k,k,tile.flag)}}// Banner-Zeichen wie auf dem Spielbrett
// Auftragszeichen: je Landschaft eine eigene, klar unterscheidbare Farbe und ein kleines Bild
const TASKCOL={S:'#e0648c',R:'#e0a21f',D:'#b8432f',P:'#6f5f52',W:'#2f86c0',Z:'#9a8f7a'};
function taskIcon(g,x,y,s,t){// s = Radius des Kreises
  g.save();g.translate(x,y);g.fillStyle=TASKCOL[t]||'#888';g.beginPath();g.arc(0,0,s,0,7);g.fill();
  g.strokeStyle='rgba(255,255,255,.9)';g.lineWidth=s*.12;g.stroke();
  const u=s/10;g.fillStyle='#fff';g.strokeStyle='#fff';g.lineCap='round';g.lineJoin='round';
  if(t==='S'){for(let i=0;i<5;i++){g.save();g.rotate(i*Math.PI*2/5);g.beginPath();g.ellipse(0,-3.6*u,2.4*u,3.6*u,0,0,7);g.fill();g.restore()}g.fillStyle=TASKCOL.S;g.beginPath();g.arc(0,0,1.5*u,0,7);g.fill()}
  else if(t==='R'){g.lineWidth=1.3*u;g.beginPath();g.moveTo(0,6*u);g.lineTo(0,-6*u);g.stroke();for(let i=0;i<4;i++){const yy=(-4.6+i*2.6)*u;g.beginPath();g.ellipse(-1.9*u,yy,1.5*u,.9*u,-.6,0,7);g.fill();g.beginPath();g.ellipse(1.9*u,yy,1.5*u,.9*u,.6,0,7);g.fill()}}
  else if(t==='D'){g.beginPath();g.moveTo(-6.5*u,-.5*u);g.lineTo(0,-6.5*u);g.lineTo(6.5*u,-.5*u);g.closePath();g.fill();g.fillRect(-4.5*u,-.5*u,9*u,6*u);g.fillStyle=TASKCOL.D;g.fillRect(-1.3*u,2*u,2.6*u,3.5*u)}
  else if(t==='P'){for(const[a,b,r]of[[-3.8,3.4,2.1],[.4,.3,2],[3.9,-3.3,1.8],[-1.2,-4.8,1.2]]){g.beginPath();g.ellipse(a*u,b*u,r*u*1.25,r*u*.85,-.5,0,7);g.fill()}}
  else if(t==='W'){g.lineWidth=1.6*u;for(const yy of[-2.6,2])
    {g.beginPath();g.moveTo(-6*u,yy*u);g.bezierCurveTo(-4*u,(yy-2.4)*u,-2*u,(yy-2.4)*u,0,yy*u);g.bezierCurveTo(2*u,(yy+2.4)*u,4*u,(yy+2.4)*u,6*u,yy*u);g.stroke()}}
  g.restore()}
const iconCache={};
function iconURL(t,px){const k=t+(px||64);if(!iconCache[k]){const c=document.createElement('canvas');c.width=c.height=px||64;taskIcon(c.getContext('2d'),c.width/2,c.height/2,c.width/2-1,t);iconCache[k]=c.toDataURL()}return iconCache[k]}
function badge(g,x,y,k,t,txt){
  g.save();g.font=`700 ${9.5*k}px "Zen Maru Gothic",sans-serif`;const tw=g.measureText(txt).width,ir=9*k,w=ir*2+tw+7*k,h=ir*2+2*k,x0=x-w/2;
  g.fillStyle='rgba(60,40,40,.25)';g.beginPath();g.roundRect(x0+1*k,y-h/2+1.6*k,w,h,h/2);g.fill();
  g.fillStyle='#fbf6ee';g.strokeStyle=TASKCOL[t];g.lineWidth=2*k;g.beginPath();g.roundRect(x0,y-h/2,w,h,h/2);g.fill();g.stroke();
  taskIcon(g,x0+h/2,y,ir,t);g.fillStyle='#3a2f33';g.textAlign='left';g.textBaseline='middle';g.fillText(txt,x0+h+1.5*k,y+.5*k);g.restore()}
const edgeCol=c=>c==='Z'?'#ebe1c3':TASKCOL[c]||'#ffffff';// Kantenfarben beim Ausrichten (wie im Atmosphäre-Modus)
// Fahnen-Marker über Banner-Plättchen: farbiges Schild mit ⚑
function flagMark(g,x,y,k,t){const w=20*k,h=18*k;g.save();g.shadowColor='rgba(80,40,50,.35)';g.shadowBlur=6*k;g.shadowOffsetY=2*k;g.fillStyle=TASKCOL[t]||'#e0648c';g.beginPath();g.roundRect(x-w/2,y-h,w,h,7*k);g.fill();g.restore();
  g.strokeStyle='#fff';g.lineWidth=1.8*k;g.beginPath();g.roundRect(x-w/2,y-h,w,h,7*k);g.stroke();g.fillStyle='#fff';g.font=`700 ${13*k}px system-ui,sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillText('⚑',x,y-h/2+.5*k)}
// Ring-Zeichen (Matsuri-Bühne, Schrein, Pagode, Teehaus): kleines Sechseck, jede Seite leuchtet, sobald dort ein Nachbar liegt
const RV=(i,r)=>{const a=(30-60*i)*Math.PI/180;return[Math.cos(a)*r,Math.sin(a)*r]},RON='#c8423a',ROFF='rgba(140,100,100,.32)';
function ringSegs(r,sh){return[0,1,2,3,4,5].map(i=>{const p=RV(i,r),q=RV(i+1,r);return[p[0]+(q[0]-p[0])*sh,p[1]+(q[1]-p[1])*sh,q[0]+(p[0]-q[0])*sh,q[1]+(p[1]-q[1])*sh]})}
function ringSVG(ring){const f=v=>v.toFixed(2),bg=[0,1,2,3,4,5].map(i=>(i?'L':'M')+RV(i,11.2).map(f).join(' ')).join('')+'Z';
  return'<svg viewBox="-12 -12 24 24" aria-hidden="true"><path d="'+bg+'" fill="#fbf6ee" stroke="rgba(120,60,60,.25)" stroke-width=".8"/>'+ringSegs(7.6,.1).map((s,i)=>'<line x1="'+f(s[0])+'" y1="'+f(s[1])+'" x2="'+f(s[2])+'" y2="'+f(s[3])+'" stroke="'+(ring[i]?RON:ROFF)+'" stroke-width="3.6" stroke-linecap="round"/>').join('')+'</svg>'}
function ringMark(g,x,y,k,ring){g.save();g.translate(x,y);g.scale(k,k);g.shadowColor='rgba(80,40,50,.3)';g.shadowBlur=5;g.shadowOffsetY=1.5;g.beginPath();for(let i=0;i<6;i++){const[a,b]=RV(i,11.2);i?g.lineTo(a,b):g.moveTo(a,b)}g.closePath();g.fillStyle='#fbf6ee';g.fill();g.shadowColor='transparent';g.strokeStyle='rgba(120,60,60,.25)';g.lineWidth=.8;g.stroke();
  g.lineCap='round';g.lineWidth=3.6;ringSegs(7.6,.1).forEach((s,i)=>{g.strokeStyle=ring[i]?RON:ROFF;g.beginPath();g.moveTo(s[0],s[1]);g.lineTo(s[2],s[3]);g.stroke()});g.restore()}
return{setSnow:b=>{SNOW=!!b},GROUND,DARKER,TASKCOL,edgeCol,flagMark,taskIcon,iconURL,heartMark,lanternMark,lanternSVG,ringSVG,ringMark,lantern3,LANT,hexPath,corner,drawTile,miniTile,badge};
})();
