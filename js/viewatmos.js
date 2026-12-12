/* Hanabira – Atmosphäre-Ansicht: die Landschaft im Stil des Titelbilds.
   Die Szene (atmos.html, js/atmos.js) läuft in einem eigenen Rahmen, liest den Spielstand über HB
   und meldet Eingaben über HB.tap/HB.rotate. Hier wird der Rahmen nur ein- und ausgehängt. */
(function(){const ver=(document.currentScript&&document.currentScript.src.split('?v=')[1])||'';
(window.HBViews=window.HBViews||{})['atmos']=function(HB,Art){window.HBAtmos={HB,Art};
  let f=null,on=false,timer=0;
  const api=()=>{try{return f&&f.contentWindow&&f.contentWindow.__atmos||null}catch(e){return null}};
  /* erst laden, wenn eine Runde läuft: so rechnet die Szene nicht hinter Startbild und Lobby */
  function mount(){if(!document.getElementById('curA')){const c=document.createElement('canvas');c.id='curA';c.width=c.height=224;document.getElementById('curCv').after(c)}if(f&&timer){clearInterval(timer);timer=0}if(!on||f||!HB.G)return;f=document.createElement('iframe');f.id='atm';f.title='Spielbrett';f.src='atmos.html?game=1'+(ver?'&v='+ver:'')+(/[?&]shot\b/.test(location.search)?'&step=1':'');document.getElementById('cv').after(f)}
  return{
    show(){on=true;document.body.classList.add('vatm');mount();if(!timer)timer=setInterval(mount,400)},
    hide(){on=false;clearInterval(timer);timer=0;document.body.classList.remove('vatm','vatm3');if(f){f.remove();f=null}},
    reset(){const a=api();if(a)a.center()},
    _wake(){const a=api();if(a&&a.wake)a.wake()},
    info:()=>{try{return f&&f.contentWindow.__info||{}}catch(e){return{}}},
    focus(q,r){const a=api();if(a&&a.focus)a.focus(q,r)},
    _proj(q,r){const a=api();return a?a.proj(q,r):[innerWidth/2,innerHeight/2]}
  };
};})();
