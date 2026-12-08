/* Hanabira: Spielstände in der Firebase Realtime Database sichern.
   Ohne SDK, nur über die REST-Schnittstellen: anonyme Anmeldung (Identity Toolkit) und die Datenbank.
   Jedes Gerät hat einen geheimen Sync-Schlüssel (hb_sync). Unter saves/<Schlüssel>/<Spielstand> liegt je
   Spielstand {v: JSON-Text, t: Zeitstempel}. Wer den Schlüssel kennt (Link "#sync=…"), sieht dieselben Stände. */
window.HBCloud=(()=>{
  const CFG={apiKey:'AIzaSyDj_c8DBxDivX7I89Y33GWhwLtTwgojZZ0',db:window.__HBFBDB||'https://hanabira-5ea50-default-rtdb.europe-west1.firebasedatabase.app'};
  const LS=localStorage,AB='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const rnd=n=>{const a=new Uint8Array(n);crypto.getRandomValues(a);return[...a].map(x=>AB[x%AB.length]).join('')};
  const get=(k,d)=>{try{const v=LS.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set=(k,v)=>{try{LS.setItem(k,JSON.stringify(v))}catch(e){}};
  let key=null;try{key=LS.getItem('hb_sync')}catch(e){}
  if(!key||key.length<20){key=rnd(24);try{LS.setItem('hb_sync',key)}catch(e){}}
  const stamps=get('hb_synct',{});// lokale Zeitstempel je Spielstand
  let auth=get('hb_fbauth',null),authP=null,state='idle',lastOk=0,lastErr='';const listeners=new Set();
  const emit=()=>{for(const f of listeners)try{f()}catch(e){}};
  const setState=(s,err)=>{state=s;if(s==='ok')lastOk=Date.now();lastErr=err||'';emit()};
  async function token(){
    if(auth&&auth.exp>Date.now()+60000)return auth.idToken;
    if(authP)return authP;
    authP=(async()=>{try{
      let r;
      if(auth&&auth.refreshToken){r=await fetch('https://securetoken.googleapis.com/v1/token?key='+CFG.apiKey,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=refresh_token&refresh_token='+encodeURIComponent(auth.refreshToken)});
        if(r.ok){const j=await r.json();auth={idToken:j.id_token,refreshToken:j.refresh_token,uid:j.user_id,exp:Date.now()+(+j.expires_in||3600)*1000};set('hb_fbauth',auth);return auth.idToken}}
      r=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key='+CFG.apiKey,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({returnSecureToken:true})});
      if(!r.ok)throw new Error('Anmeldung '+r.status);
      const j=await r.json();auth={idToken:j.idToken,refreshToken:j.refreshToken,uid:j.localId,exp:Date.now()+(+j.expiresIn||3600)*1000};set('hb_fbauth',auth);return auth.idToken}
    finally{authP=null}})();
    return authP}
  const url=async p=>CFG.db+'/saves/'+key+(p?'/'+p:'')+'.json?auth='+encodeURIComponent(await token());
  async function req(p,opt){let r=await fetch(await url(p),opt);
    // 401 heißt hier meist: Regeln verbieten es. Nicht neu anmelden, sonst entstünde bei jedem Versuch ein neues Konto.
    if(!r.ok)throw new Error('Datenbank '+r.status);return r.json()}
  const okKey=k=>k==='hb_solo'||/^hb_g_[A-Z0-9]{5}$/.test(k);
  // Speichern: je Spielstand höchstens alle 2 s, der letzte Stand gewinnt
  const pend=new Map();let timer=0;
  function save(k,raw){if(!okKey(k))return;const t=Date.now();stamps[k]=t;set('hb_synct',stamps);pend.set(k,{v:raw,t});clearTimeout(timer);timer=setTimeout(flush,2000)}
  async function flush(){if(!pend.size)return;const items=[...pend];pend.clear();setState('busy');
    try{const body={};for(const[k,v]of items)body[k]=v;await req('',{method:'PATCH',body:JSON.stringify(body)});setState('ok')}
    catch(e){for(const[k,v]of items)if(!pend.has(k))pend.set(k,v);setState('err',String(e.message||e));clearTimeout(timer);timer=setTimeout(flush,15000)}}
  // Laden: neuere Stände aus der Cloud übernehmen, neuere lokale hochladen
  async function pull(){setState('busy');
    try{const all=await req('',{method:'GET'})||{};let got=0,up=0;
      for(const[k,e]of Object.entries(all)){if(!okKey(k)||!e||typeof e.v!=='string')continue;
        if(!(stamps[k]>=e.t)){try{const old=LS.getItem(k);if(old&&old!==e.v&&!stamps[k])LS.setItem('hb_alt_'+k+'_'+new Date().toISOString().slice(0,10),old);LS.setItem(k,e.v)}catch(x){continue}stamps[k]=e.t;got++}}
      for(let i=0;i<LS.length;i++){const k=LS.key(i);if(okKey(k)&&!(all[k]&&all[k].t>=(stamps[k]||0))){const v=LS.getItem(k);if(!stamps[k])stamps[k]=Date.now();pend.set(k,{v,t:stamps[k]});up++}}
      set('hb_synct',stamps);if(pend.size)await flush();else setState('ok');return got}
    catch(e){setState('err',String(e.message||e));return 0}}
  function adopt(k){k=String(k||'').trim();if(!/^[A-Za-z0-9]{20,40}$/.test(k))return false;key=k;try{LS.setItem('hb_sync',k)}catch(e){}for(const s in stamps)delete stamps[s];set('hb_synct',stamps);return true}
  addEventListener('pagehide',()=>{if(pend.size)flush()});
  addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&pend.size)flush()});
  return{save,pull,adopt,flush,get key(){return key},get state(){return state},get lastOk(){return lastOk},get error(){return lastErr},
    token,link:()=>location.origin+location.pathname+'#sync='+key,on:f=>listeners.add(f),_cfg:CFG};
})();
