const keyMap={KeyW:'up',ArrowUp:'up',KeyS:'down',ArrowDown:'down',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',
  ShiftLeft:'quiet',ShiftRight:'quiet',KeyE:'rummage',Space:'rummage',KeyF:'dash',KeyK:'dash',KeyQ:'toss',KeyP:'pause',Escape:'pause',KeyM:'mute',Enter:'enter'};

export function lockGestures(){
  const block=e=>e.preventDefault(),opts={passive:false};
  for(const name of ['gesturestart','gesturechange','gestureend','contextmenu','dblclick','selectstart','dragstart'])document.addEventListener(name,block,opts);
  document.addEventListener('touchmove',e=>{if(e.touches.length>1||e.scale&&e.scale!==1)block(e);},opts);
  let last=0;
  document.addEventListener('touchend',e=>{
    const t=performance.now();
    if(t-last<310&&!e.target.closest('button, a, input'))e.preventDefault();
    last=t;
  },opts);
  document.addEventListener('wheel',e=>{if(e.ctrlKey)block(e);},opts);
}

export class Input {
  constructor(command,active){
    this.command=command;this.active=active;this.keys=new Set();this.pending=new Set();
    this.stick=document.getElementById('stick');this.knob=document.getElementById('knob');
    this.buttons=[...document.querySelectorAll('[data-key]')];
    this.clear();
    const coarse=matchMedia('(pointer:coarse)');
    const touch=()=>document.body.classList.toggle('touch',navigator.maxTouchPoints>0||coarse.matches||innerWidth<=600);
    touch();window.addEventListener('resize',touch);coarse.addEventListener('change',touch);
    window.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')document.body.classList.add('touch');},true);
    window.addEventListener('keydown',e=>{
      const key=keyMap[e.code];if(!key||e.metaKey||e.altKey||e.ctrlKey)return;
      if((e.code==='Space'||key==='enter')&&!active()&&e.target.closest('a,button'))return;
      if(e.target.tagName==='INPUT'&&!active()&&e.code.startsWith('Arrow'))return;
      e.preventDefault();if(e.repeat)return;
      if(['pause','mute','enter'].includes(key)){command(key);return;}
      if(active()){this.keys.add(key);this.pending.add(key);}
      else if(e.code==='Space')command('enter');
    });
    window.addEventListener('keyup',e=>this.keys.delete(keyMap[e.code]));
    const stick=this.stick;
    const move=e=>{
      if(this.pointer!==e.pointerId)return;
      const b=stick.getBoundingClientRect(),x=e.clientX-b.left-b.width*.5,y=e.clientY-b.top-b.height*.5;
      const limit=b.width*.35,dist=Math.hypot(x,y),norm=Math.max(limit,dist);
      this.x=dist<limit*.09?0:x/norm;this.y=dist<limit*.09?0:y/norm;
      this.knob.style.transform=`translate(${this.x*limit}px,${this.y*limit}px)`;
    };
    stick.addEventListener('pointerdown',e=>{
      if(this.pointer!==null)return;
      e.preventDefault();this.pointer=e.pointerId;stick.setPointerCapture(e.pointerId);move(e);
    });
    stick.addEventListener('pointermove',move);
    for(const name of ['pointercancel','pointerup','lostpointercapture'])stick.addEventListener(name,e=>{if(this.pointer===e.pointerId)this.center();});
    for(const button of this.buttons){
      button.addEventListener('pointerdown',e=>{
        if(!active())return;e.preventDefault();button.setPointerCapture(e.pointerId);
        button.classList.add('held');this.pending.add(button.dataset.key);
      });
      for(const name of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(name,()=>button.classList.remove('held'));
    }
  }
  center(){this.pointer=null;this.x=0;this.y=0;this.knob.style.transform='';}
  clear(){this.center();this.keys.clear();this.pending.clear();this.usedHold=false;for(const b of this.buttons)b.classList.remove('held');}
  sample(world){
    const k=this.keys;
    let x=Number(k.has('right'))-Number(k.has('left')),y=Number(k.has('down'))-Number(k.has('up'));
    if(x||y){const divisor=Math.hypot(x,y)*(k.has('quiet')?2.5:1);x/=divisor;y/=divisor;}
    else {x=this.x;y=this.y;}
    const hold=k.has('rummage')||document.getElementById('rummage').classList.contains('held');
    const target=world.item||world.bin;
    const rummage=this.pending.has('rummage')||(hold&&target&&this.usedHold!==target);
    this.usedHold=hold?target:null;
    const input={x,y,rummage,dash:this.pending.has('dash'),toss:this.pending.has('toss')};this.pending.clear();return input;
  }
}
