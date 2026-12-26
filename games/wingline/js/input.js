import { clamp } from './flight.js';

const keys = { KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',KeyW:'up',ArrowUp:'up',
  KeyS:'down',ArrowDown:'down',ShiftLeft:'boost',ShiftRight:'boost',Space:'pull' };
export function controls(command,unlock) {
  const $=id=>document.getElementById(id), stick=$('stick'), knob=$('knob');
  const input={steer:0,pitch:0,boost:false,pull:false,tap:false};
  const held=new Map(), playing=()=>document.body.dataset.screen==='play';
  let drag, x=0, y=0;
  function update() {
    let left=false,right=false,up=false,down=false,boost=false,pull=false;
    for(const action of held.values()) {
      if(action==='left') left=true;
      if(action==='right') right=true;
      if(action==='up') up=true;
      if(action==='down') down=true;
      if(action==='boost') boost=true;
      if(action==='pull') pull=true;
    }
    if (pull && !input.pull) input.tap=true;
    input.steer=Number(right)-Number(left)||x;
    input.pitch=Number(up)-Number(down)||y;
    input.boost=boost; input.pull=pull;
    $('boost').setAttribute('aria-pressed',String(boost));
    $('pull').setAttribute('aria-pressed',String(pull));
  }
  function center() { x=y=0; drag=null; knob.style.transform=''; }
  function clear() { center(); held.clear(); input.tap=false; update(); }
  function release(id,cancel) {
    if(drag?.id===id) center();
    else if(!held.delete(id)) return;
    if(cancel) input.tap=false;
    update();
  }
  const axis=v=>Math.sign(v)*clamp((Math.abs(v)-.064)/.936);
  function move(e) {
    if(drag?.id!==e.pointerId) return;
    const dx=(e.clientX-drag.x)/drag.range, dy=(e.clientY-drag.y)/drag.range;
    const leg=drag.radius/Math.max(1,Math.hypot(dx,dy));
    x=axis(dx); y=-axis(dy);
    knob.style.transform=`translate(${leg*dx}px,${leg*dy}px)`; update();
  }
  const raw={passive:false}, cancel=e=>e.preventDefault();
  for(const name of ['gesturestart','gesturechange','gestureend']) document.addEventListener(name,cancel,raw);
  // These four surfaces are pointer-driven. Never suppress touch events on
  // the menu, dialogs, or a UI button's text/icon: iOS needs a native click.
  for(const node of [$('scene'),stick,$('boost'),$('pull')]) {
    let last=-Infinity;
    for(const name of ['touchstart','touchmove']) node.addEventListener(name,e=>{
      if(e.touches.length>1) e.preventDefault();
    },raw);
    node.addEventListener('touchend',e=>{
      if(e.timeStamp-last<340) e.preventDefault();
      last=e.timeStamp;
    },raw);
    node.addEventListener('contextmenu',cancel); node.addEventListener('dblclick',cancel,raw);
    node.addEventListener('pointerdown',e=>{
      if(!playing() || e.button!==0) return;
      try { node.setPointerCapture(e.pointerId); } catch { /* global release below */ }
      if(node.id==='boost'||node.id==='pull') {
        held.set(e.pointerId,node.id); update();
      } else if(!drag) {
        const r=stick.getBoundingClientRect(), radius=Math.max(1,(r.width-knob.offsetWidth)/2);
        drag={id:e.pointerId,radius,x:node===stick?r.x+r.width/2:e.clientX,y:node===stick?r.y+r.height/2:e.clientY,
          range:node===stick?radius:Math.min(innerWidth*.16,innerHeight*.18,112)};
        move(e);
      }
    });
    node.addEventListener('lostpointercapture',e=>release(e.pointerId,true));
  }
  window.addEventListener('pointermove',move);
  window.addEventListener('pointerdown',unlock,true);
  window.addEventListener('pointerup',e=>release(e.pointerId,false),true);
  window.addEventListener('pointercancel',e=>release(e.pointerId,true),true);
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||document.querySelector('dialog[open]')) return;
    if(!e.repeat) unlock();
    if(playing() && keys[e.code]) {
      e.preventDefault();
      if(!e.repeat) {held.set(e.code,keys[e.code]);update();}
      return;
    }
    if(e.repeat) return;
    const screen=document.body.dataset.screen;
    if(e.code==='Escape') command(screen==='paused'?'resume':'pause');
    if(e.code==='KeyM') command('sound');
    if(e.code==='KeyR') command('retry');
    if(!playing() && (e.code==='Enter'||e.code==='Space') && e.target.tagName!=='BUTTON') {
      e.preventDefault();command(screen==='paused'?'resume':screen==='result'?'again':'play');
    }
  });
  window.addEventListener('keyup',e=>release(e.code,false));
  window.addEventListener('resize',clear);window.addEventListener('blur',clear);
  for(const b of $('game').querySelectorAll('button:not(#pull,#boost)')) b.onclick=()=>command(b.id);
  return {input,clear};
}
