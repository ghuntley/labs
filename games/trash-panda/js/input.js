import { tuning } from './tuning.js';

const keyMap={KeyW:'up',ArrowUp:'up',KeyS:'down',ArrowDown:'down',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',
  ShiftLeft:'quiet',ShiftRight:'quiet',KeyE:'rummage',Space:'rummage',KeyF:'dash',KeyK:'dash',KeyQ:'toss',KeyP:'pause',Escape:'pause',KeyM:'mute',Enter:'enter'};

// Keep physical keys in press order. Releasing D must not release ArrowRight.
export function keyboardVector(codes){
  const order=Array.from(codes,code=>keyMap[code]);
  const axis=(negative,positive)=>{
    const a=order.lastIndexOf(negative),b=order.lastIndexOf(positive);
    return tuning.newestDirectionEnabled?Math.sign(b-a):Number(b>=0)-Number(a>=0);
  };
  const x=axis('left','right'),y=axis('up','down');
  const scale=(order.includes('quiet')?tuning.sneakSpeedRatio:1)/(Math.hypot(x,y)||1);
  return {x:x*scale,y:y*scale};
}

// x and y are fractions of full travel. Map the radius, never the axes.
export function stickVector(x,y){
  const radius=Math.hypot(x,y);
  const curved=tuning.stickCurveEnabled;
  const dead=curved?tuning.stickDeadZoneRatio:tuning.linearDeadZoneRatio;
  if(radius<=dead)return {x:0,y:0};
  const tilt=Math.min(1,radius);
  const speed=curved?((tilt-dead)/(1-dead))**tuning.stickPowerRatio:tilt;
  return {x:x/radius*speed,y:y/radius*speed};
}

export class Input {
  constructor(command,active){
    this.keys=new Set();
    this.stick=document.getElementById('stick');this.knob=document.getElementById('knob');
    this.buttons=[...document.querySelectorAll('[data-key]')];
    this.rummage=document.getElementById('rummage');
    this.clear();
    const coarse=matchMedia('(pointer:coarse)');
    const touch=()=>document.body.classList.toggle('touch',navigator.maxTouchPoints>0||coarse.matches||innerWidth<=600);
    touch();window.addEventListener('resize',touch);coarse.addEventListener('change',touch);
    window.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')document.body.classList.add('touch');},true);
    window.addEventListener('keydown',e=>{
      const key=keyMap[e.code];if(!key||e.metaKey||e.altKey||e.ctrlKey)return;
      if((e.code==='Space'||key==='enter')&&!active()&&e.composedPath().some(n=>n.matches?.('a,button')))return;
      if(e.target.tagName==='INPUT'&&!active()&&e.code.startsWith('Arrow'))return;
      e.preventDefault();if(e.repeat)return;
      if(['pause','mute','enter'].includes(key)){command(key);return;}
      if(active()){
        this.keys.add(e.code);
        if(key==='rummage'||key==='dash'||key==='toss')this.press(key);
      }
      else if(e.code==='Space')command('enter');
    });
    window.addEventListener('keyup',e=>this.keys.delete(e.code));
    const stick=this.stick;
    const move=e=>{
      if(this.pointer!==e.pointerId)return;
      const b=stick.getBoundingClientRect(),x=e.clientX-b.left-b.width*.5,y=e.clientY-b.top-b.height*.5;
      const limit=b.width*tuning.stickTravelRatio;
      const scale=limit/Math.max(limit,Math.hypot(x,y));
      // Keep the knob under the thumb even where movement is very fine.
      this.knob.style.transform=`translate(${x*scale}px,${y*scale}px)`;
      this.tilt=stickVector(x/limit,y/limit);
    };
    stick.addEventListener('pointerdown',e=>{
      if(!active()||this.pointer!==null)return;
      e.preventDefault();this.pointer=e.pointerId;stick.setPointerCapture(e.pointerId);move(e);
    });
    stick.addEventListener('pointermove',move);
    for(const name of ['pointercancel','pointerup','lostpointercapture'])stick.addEventListener(name,e=>{if(this.pointer===e.pointerId)this.center();});
    for(const button of this.buttons){
      button.addEventListener('pointerdown',e=>{
        if(!active())return;e.preventDefault();button.setPointerCapture(e.pointerId);
        button.classList.add('held');this.press(button.dataset.key);
      });
      for(const name of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(name,()=>button.classList.remove('held'));
    }
  }
  center(){this.pointer=null;this.tilt={x:0,y:0};this.knob.style.transform='';}
  clear(){this.center();this.keys.clear();this.pending={};for(const b of this.buttons)b.classList.remove('held');}
  press(key){this.pending[key]=true;this.pending.latest=key;}
  sample(){
    const keys=this.keys.size?keyboardVector(this.keys):this.tilt;
    const rummageHeld=this.keys.has('KeyE')||this.keys.has('Space')||this.rummage.classList.contains('held');
    const input={...(keys.x||keys.y?keys:this.tilt),...this.pending,rummageHeld};
    this.pending={};
    return input;
  }
}
