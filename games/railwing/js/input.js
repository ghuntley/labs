export function controls(press, unlock) {
  const el=id=>document.getElementById(id), raw={passive:false};
  const stick=el('stick'), knob=el('knob'), boost=el('boost'), lever=el('lever');
  const keys=new Set(), fingers=new Map();
  let sx=0, sy=0, throttle, tap=false;
  const playing=()=>document.body.dataset.screen==='play';
  const cancel=e=>e.preventDefault();
  for (const name of ['gesturestart','gesturechange','gestureend']) el('game').addEventListener(name,cancel,raw);
  const held=(...codes)=>codes.some(k=>keys.has(k));
  const boosting=()=>held('Space') || fingers.has(boost);
  function mark() { boost.setAttribute('aria-pressed',String(boosting())); }
  function clear() {
    keys.clear(); fingers.clear(); tap=false; throttle=undefined;
    sx=sy=0; knob.style.transform=''; mark();
  }
  function move(e) {
    if (fingers.get(lever)===e.pointerId) {
      const r=el('track').getBoundingClientRect();
      throttle=Math.min(100,Math.max(0,(r.bottom-e.clientY)*100/r.height));
    }
    if (fingers.get(stick)!==e.pointerId) return;
    const r=stick.getBoundingClientRect(), radius=(r.width-knob.offsetWidth)/2;
    const x=e.clientX-r.left-r.width/2, y=e.clientY-r.top-r.height/2;
    const d=Math.hypot(x,y), scale=radius/Math.max(radius,d);
    knob.style.transform=`translate3d(${x*scale}px,${y*scale}px,0)`;
    const gain=Math.max(0,(Math.min(d/radius,1)-.1)/.9)**1.52;
    sx=gain ? gain*x/d : 0; sy=gain ? -gain*y/d : 0;
  }
  function release(e) {
    for (const [pad,id] of fingers) {
      if (id!==e.pointerId) continue;
      fingers.delete(pad);
      if (pad===stick) { sx=sy=0; knob.style.transform=''; }
      if (pad===boost && e.type!=='pointerup') tap=false;
      if (pad===lever && e.type!=='pointerup') throttle=undefined;
      mark();
    }
  }
  // Never cancel synthesized clicks on the menu, camera or pause buttons.
  for (const surface of [el('scene'),stick,lever,boost]) {
    let last=-Infinity;
    for (const type of ['contextmenu','dblclick']) surface.addEventListener(type,cancel,raw);
    for (const type of ['touchstart','touchmove']) surface.addEventListener(type,e=>{
      if (e.touches.length>1) e.preventDefault();
    },raw);
    surface.addEventListener('touchend',e=>{
      if (e.timeStamp-last<325) e.preventDefault();
      last=e.timeStamp;
    },raw);
    if (surface===el('scene')) continue;
    surface.addEventListener('pointerdown',e=>{
      if (!playing() || fingers.has(surface)) return;
      unlock();
      fingers.set(surface,e.pointerId);
      try { surface.setPointerCapture(e.pointerId); } catch { /* Window fallback. */ }
      if (surface===boost) tap=true;
      move(e); mark();
    });
    surface.addEventListener('lostpointercapture',release);
  }
  window.addEventListener('pointermove',move,true);
  for (const type of ['pointercancel','pointerup']) window.addEventListener(type,release,true);
  window.addEventListener('blur',clear);
  window.addEventListener('resize',clear);
  const flightKeys=['KeyA','KeyD','KeyW','KeyS','KeyE','KeyQ','ArrowUp','ArrowDown','ArrowLeft','ArrowRight',
    'Space','ShiftLeft','ShiftRight','ControlLeft','ControlRight'];
  function physicalKey(e) {
    if (e.code && e.code!=='Unidentified') return e.code;
    if (e.key===' ' || e.keyCode===32) return 'Space';
    if (e.key==='Shift' || e.key==='Control') return e.key+(e.location===2?'Right':'Left');
    return /^[a-z]$/i.test(e.key)?'Key'+e.key.toUpperCase():e.key;
  }
  window.addEventListener('keydown',e=>{
    if (e.altKey || e.metaKey || document.querySelector('dialog[open]')) return;
    const k=physicalKey(e), screen=document.body.dataset.screen;
    if (!playing() && e.target.tagName==='BUTTON' && ['Space','Enter'].includes(k)) return;
    if (!e.repeat) {
      if (k==='Escape') return press(playing()?'pause':'resume');
      if (k==='KeyR' && screen!=='title') return press('restart');
      if (k==='KeyC' && playing()) return press('camera');
      if ((k==='Enter'||k==='Space') && (screen==='title'||screen==='result')) {
        e.preventDefault(); return press(screen==='result'?'again':'play');
      }
    }
    if (playing() && flightKeys.includes(k)) {
      e.preventDefault();
      if (e.repeat) return;
      if (k==='Space') tap=true;
      keys.add(k); unlock(); mark();
    }
  });
  window.addEventListener('keyup',e=>{ keys.delete(physicalKey(e)); mark(); });
  return { clear, read() {
    const values={
      steer:held('KeyD','ArrowRight')-held('KeyA','ArrowLeft') || sx,
      pitch:held('KeyW','ArrowUp')-held('KeyS','ArrowDown') || sy,
      power:held('ShiftLeft','ShiftRight','KeyE')-held('ControlLeft','ControlRight','KeyQ'),
      action:tap||boosting(), throttle,
    };
    tap=false;
    if (!fingers.has(lever)) throttle=undefined;
    return values;
  } };
}
