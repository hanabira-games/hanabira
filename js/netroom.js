/* Hanabira: Mehrspieler-Raum mit zwei Wegen.
   P2P (Trystero über Nostr-Relays) ist der direkte Weg. Zusätzlich hört jedes Gerät im Firebase-Raum rooms/<Code> mit.
   Wer einen Mitspieler per P2P erreicht, spricht direkt mit ihm; wer nur über Firebase erreichbar ist, bekommt die
   Nachrichten dort. Jede Nachricht trägt eine Kennung, doppelt ankommende werden verworfen.
   Schnittstelle wie Trystero: makeAction(name) -> {send(data,{target}), onMessage(cb)}, onPeerJoin, onPeerLeave, leave.
   Die peerId, die das Spiel sieht, ist die Kennung des anderen Geräts in diesem Raum (gleich auf beiden Wegen). */
window.HBroom=(code,mode)=>{
  mode=mode==='p2p'||mode==='fb'?mode:'auto';
  const AB='abcdefghijkmnopqrstuvwxyz23456789',me=Array.from(crypto.getRandomValues(new Uint8Array(12)),x=>AB[x%AB.length]).join('');
  const acts=new Map(),seen=new Map(),peers=new Map(),t2h=new Map(),joinF=[],leaveF=[];let ctr=0,closed=false,tr=null;const trActs=new Map();
  const FRESH=45000;
  const live=p=>!!(p&&(p.p2p||p.fb>Date.now()-FRESH));
  function upd(h,fn){if(!h||h===me)return;let p=peers.get(h);if(!p){p={p2p:null,fb:0,live:false};peers.set(h,p)}if(fn)fn(p);const is=live(p);
    if(is&&!p.live){p.live=true;for(const f of joinF)try{f({peerId:h})}catch(e){}}
    else if(!is&&p.live){p.live=false;for(const f of leaveF)try{f({peerId:h})}catch(e){}}}
  function deliver(name,env){if(closed||!env||typeof env!=='object'||typeof env.m!=='string'||typeof env.s!=='string'||env.s===me)return;
    if(typeof env.j==='string'){try{env={...env,d:JSON.parse(env.j)}}catch(e){return}}
    if(env.to&&env.to!==me)return;if(seen.has(env.m))return;seen.set(env.m,Date.now());
    if(!live(peers.get(env.s)))upd(env.s);// Nachricht ohne vorherige Anmeldung: Absender ist offensichtlich da
    for(const f of acts.get(name)||[])try{f(env.d,{peerId:env.s})}catch(e){console.error(e)}}
  setInterval(()=>{const t=Date.now()-120000;for(const[k,v]of seen)if(v<t)seen.delete(k);for(const h of peers.keys())upd(h)},5000);
  /* --- P2P --- */
  function trAttach(){if(tr||closed||mode==='fb'||!window.HBjoin)return;
    try{tr=window.HBjoin({appId:'hanabira-games-sakura-v1'},'hb-'+code)}catch(e){tr=null;return}
    const hid=tr.makeAction('hid');
    hid.onMessage((d,{peerId})=>{if(d&&typeof d.h==='string'){t2h.set(peerId,d.h);upd(d.h,p=>p.p2p=peerId)}});
    tr.onPeerJoin(({peerId})=>{hid.send({h:me},{target:peerId}).catch(()=>{})});
    tr.onPeerLeave(({peerId})=>{const h=t2h.get(peerId);t2h.delete(peerId);if(h)upd(h,p=>{if(p.p2p===peerId)p.p2p=null})});
    for(const name of acts.keys())trAction(name)}
  function trAction(name){if(!tr||trActs.has(name))return;const a=tr.makeAction(name);trActs.set(name,a);
    a.onMessage((env,{peerId})=>{if(env&&typeof env.s==='string'&&!t2h.has(peerId)){t2h.set(peerId,env.s);upd(env.s,p=>p.p2p=peerId)}deliver(name,env)})}
  if(mode!=='fb'){if(window.HBjoin)trAttach();else addEventListener('hb-net',trAttach,{once:true})}
  /* --- Firebase --- */
  const C=mode!=='p2p'&&window.HBCloud?window.HBCloud:null,streams=[],timers=[];let fbOk=false;
  const base=()=>C._cfg.db+'/rooms/'+code;
  async function fb(path,method,body,keep){try{const r=await fetch(base()+path+'.json?auth='+encodeURIComponent(await C.token()),{method,body:body===undefined?undefined:JSON.stringify(body),keepalive:!!keep});return r.ok?r.json():null}catch(e){return null}}
  function stream(path,onEv){let es=null,dead=false;
    const open=async()=>{if(dead||closed)return;let tok;try{tok=await C.token()}catch(e){setTimeout(open,8000);return}
      es=new EventSource(base()+path+'.json?auth='+encodeURIComponent(tok));
      const h=ev=>{try{const j=JSON.parse(ev.data);if(j)onEv(ev.type,j.path,j.data)}catch(e){}};
      es.addEventListener('put',h);es.addEventListener('patch',h);es.addEventListener('open',()=>{fbOk=true});
      es.addEventListener('auth_revoked',()=>{es.close();setTimeout(open,500)});es.addEventListener('cancel',()=>{es.close();setTimeout(open,10000)});
      es.onerror=()=>{if(es.readyState===2){fbOk=false;setTimeout(open,4000)}}};
    open();streams.push({close(){dead=true;if(es)es.close()}})}
  if(C){
    const beat=()=>fb('/peers/'+me,'PUT',{t:Date.now()});beat();timers.push(setInterval(beat,15000));
    stream('/peers',(type,path,data)=>{
      if(path==='/'){if(type==='put')for(const h of peers.keys())if(!(data&&data[h]))upd(h,p=>p.fb=0);
        for(const[h,v]of Object.entries(data||{}))upd(h,p=>p.fb=v&&+v.t||0)}
      else{const h=path.split('/')[1],v=data;if(path.split('/').length===2)upd(h,p=>p.fb=v&&+v.t||0);else if(path.endsWith('/t'))upd(h,p=>p.fb=+data||0)}});
    const startT=Date.now()-3000;
    stream('/msg',(type,path,data)=>{
      if(path==='/'){const old={};for(const[k,m]of Object.entries(data||{})){if(!m)continue;if(+m.t>=startT)deliver(m.a,m);else if(+m.t<Date.now()-120000)old[k]=null}
        if(type==='put'&&Object.keys(old).length)fb('/msg','PATCH',old)}// liegen gebliebene alte Nachrichten wegräumen
      else if(data&&path.split('/').length===2)deliver(data.a,data)})}
  /* Firebase speichert keine leeren Listen/Objekte und verbietet Punkte u. ä. in Schlüsseln. Ein neuer Spielstand hat z. B. placed:[],
     das käme ohne placed an und würde beim Empfänger verworfen. Deshalb reisen die Daten über Firebase als fertiger JSON-Text (j). */
  async function fbSend(name,env){if(!C)return;const{d,...rest}=env;const r=await fb('/msg','POST',{...rest,j:JSON.stringify(d===undefined?null:d),a:name,t:Date.now()});
    if(r&&r.name)setTimeout(()=>fb('/msg/'+r.name,'DELETE'),20000)}
  /* --- Schnittstelle --- */
  return{
    makeAction(name){if(!acts.has(name))acts.set(name,[]);trAction(name);
      return{onMessage:cb=>{acts.get(name).push(cb)},
        send(d,opt){if(closed)return Promise.resolve();const env={m:me+'.'+(++ctr),s:me,d},target=opt&&opt.target;
          // opt.fb: zusätzlich über Firebase schicken, auch wenn P2P scheinbar steht (P2P-Kanäle können still hängen; doppelte Nachrichten verwirft der Empfänger)
          const both=!!(opt&&opt.fb);
          if(target){const p=peers.get(target),ta=trActs.get(name);
            if(p&&p.p2p&&ta){const r=ta.send(env,{target:p.p2p}).catch(()=>both?null:fbSend(name,{...env,to:target}));return both?fbSend(name,{...env,to:target}):r}
            return fbSend(name,{...env,to:target})}
          const ta=trActs.get(name);if(ta)ta.send(env).catch(()=>{});
          if(both)return fbSend(name,env);
          // über Firebase nur, wenn jemand da ist, den P2P nicht erreicht
          let need=false;for(const p of peers.values())if(p.live&&!p.p2p){need=true;break}
          return need?fbSend(name,env):Promise.resolve()}}},
    onPeerJoin:f=>joinF.push(f),onPeerLeave:f=>leaveF.push(f),
    leave(){if(closed)return;closed=true;for(const s of streams)s.close();for(const t of timers)clearInterval(t);if(C)fb('/peers/'+me,'DELETE',undefined,true);if(tr)try{tr.leave()}catch(e){}},
    stats(){let p2p=0,fbN=0;for(const p of peers.values())if(p.live){if(p.p2p)p2p++;else fbN++}return{p2p,fb:fbN,fbOk,mode,trystero:!!tr}},
    get id(){return me}};
};
