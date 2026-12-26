import { clamp, STEP } from './flight.js';
import { tuning } from './tuning.js';

// A circular throw keeps the same heading and authority at every angle.
export function stickAxes(x,y) {
  const {enabled,deadZoneRatio,responsePower,legacyAxisDeadZoneRatio:zone}=tuning.stick;
  if(!enabled) {
    const axis=v=>Math.sign(v)*clamp((Math.abs(v)-zone)/(1-zone));
    return [axis(x),axis(y)];
  }
  const radius=Math.hypot(x,y);
  if(radius<=deadZoneRatio) return [0,0];
  const gain=clamp((radius-deadZoneRatio)/(1-deadZoneRatio))**responsePower/radius;
  return [x*gain,y*gain];
}

export class FlightInput {
  held=new Map();
  axes={};
  constructor() { this.clear(); }
  clear() {
    this.held.clear(); this.pullAtSec=-Infinity; this.axes.pull=false;
    this.stick(0,0);
  }
  stick(x,y) {
    [this.x,this.y]=stickAxes(x,y);
    this.update();
  }
  press(id,action,atSec) {
    if(action==='pull') this.pullAtSec=atSec;
    this.held.set(id,action); this.update();
  }
  release(id,cancel=false) {
    if(cancel && this.held.get(id)==='pull') this.pullAtSec=-Infinity;
    this.held.delete(id); this.update();
  }
  update() {
    // Map iteration is physical press order, including WASD/arrow aliases.
    let left=0,right=0,up=0,down=0,order=0;
    this.axes.boost=this.pullHeld=false;
    for(const action of this.held.values()) {
      const priority=tuning.newestDirection.enabled ? ++order : 1;
      if(action==='left') left=priority;
      if(action==='right') right=priority;
      if(action==='up') up=priority;
      if(action==='down') down=priority;
      if(action==='boost') this.axes.boost=true;
      if(action==='pull') this.pullHeld=true;
    }
    this.axes.steer=Math.sign(right-left)||this.x;
    this.axes.pitch=Math.sign(up-down)||this.y;
  }
  sample(phase,atSec) {
    // Event and simulation-step end times share the performance clock. Don't
    // backdate a press across catch-up steps or replay a tap as a held flare.
    const buffer=tuning.chuteBuffer;
    const expiresSec=this.pullAtSec+(buffer.enabled ? buffer.windowSec : STEP);
    const tap=phase==='fly' && atSec<=expiresSec;
    this.axes.pull=atSec>=this.pullAtSec && (this.pullHeld || tap);
    return this.axes;
  }
}

const keys = { KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',KeyW:'up',ArrowUp:'up',
  KeyS:'down',ArrowDown:'down',ShiftLeft:'boost',ShiftRight:'boost',Space:'pull' };
export function controls(command,unlock) {
  const $=id=>document.getElementById(id), stick=$('stick'), knob=$('knob');
  const input=new FlightInput(), playing=()=>document.body.dataset.screen==='play';
  let drag;
  function buttons() {
    $('boost').setAttribute('aria-pressed',String(input.axes.boost));
    $('pull').setAttribute('aria-pressed',String(input.pullHeld));
  }
  function press(id,action,e) { input.press(id,action,e.timeStamp/1000); buttons(); }
  function center() { drag=null; knob.style.transform=''; }
  function clear() { center(); input.clear(); buttons(); }
  function release(id,cancel) {
    if(drag?.id===id) { center(); input.stick(0,0); }
    else if(input.held.has(id)) { input.release(id,cancel); buttons(); }
  }
  function move(e) {
    if(drag?.id!==e.pointerId) return;
    const dx=(e.clientX-drag.x)/drag.range, dy=(e.clientY-drag.y)/drag.range;
    const leg=drag.radius/Math.max(1,Math.hypot(dx,dy));
    input.stick(dx,-dy);
    knob.style.transform=`translate(${leg*dx}px,${leg*dy}px)`;
  }
  for(const node of [$('scene'),stick,$('boost'),$('pull')]) {
    node.addEventListener('pointerdown',e=>{
      if(!playing() || e.button!==0) return;
      try { node.setPointerCapture(e.pointerId); } catch { /* global release below */ }
      if(node.id==='boost'||node.id==='pull') {
        press(e.pointerId,node.id,e);
      } else if(!drag) {
        const r=stick.getBoundingClientRect(), radius=Math.max(1,(r.width-knob.offsetWidth)/2);
        const {dragWidthRatio,dragHeightRatio,maxDragPx}=tuning.stick;
        drag={id:e.pointerId,radius,x:node===stick?r.x+r.width/2:e.clientX,y:node===stick?r.y+r.height/2:e.clientY,
          range:node===stick?radius:Math.min(innerWidth*dragWidthRatio,innerHeight*dragHeightRatio,maxDragPx)};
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
      if(!e.repeat) press(e.code,keys[e.code],e);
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
