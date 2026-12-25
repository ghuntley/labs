import { approach, CAMS, clamp, director, step, STEP, timetable } from './flight.js';
import { formation, wingmen } from './network.js';
import { hero } from './view.js';

// No rAF, transport, storage, audio or implicit time in capture mode.
// step(1/60) advances exactly two ticks at normal speed, then draws once.
export function trailer(view) {
  let f=approach(), ticks=0, carry=0, speed=1, mode='chase', slots=[];
  function advance(dt) {
    if (!Number.isFinite(dt) || dt<0 || dt>300) throw RangeError('Expected 0–300 seconds');
    carry+=dt/STEP;
    const n=Math.floor(carry+1e-8);
    carry-=n;
    for (let i=0;i<n;i++) { step(f,director(f)); ticks++; }
    return draw();
  }
  function draw() {
    const t=ticks*STEP, p=mode==='hero'?hero(t):f;
    view.draw(p,mode,t,timetable(t).distance,formation(p,t,slots));
    return { ...p, time:t, camera:mode, timeScale:speed, rivals:slots.length };
  }
  function seek(seconds=0) {
    f=approach(); carry=ticks=0;
    return advance(seconds);
  }
  function camera(which) {
    const aliases={underbelly:'wheel','side-profile':'side',profile:'side'};
    const name=typeof which==='number'?CAMS[which]:String(which).toLowerCase();
    const next=aliases[name]||name;
    if (![...CAMS,'deck','hero'].includes(next)) throw RangeError('Unknown camera');
    mode=next;
    return draw();
  }
  function spawnRivals(list=2) {
    slots=Array.isArray(list)?list.slice(0,7).map(o=>({x:0,h:0,s:0,...o})):
      Array.from({length:clamp(list,0,7)},(_,i)=>{
        const w=wingmen[i%2], row=Math.floor(i/2);
        return { ...w,x:w.x*(1+row*.8),s:w.s+row*7,h:w.h+row*1.5 };
      });
    return draw();
  }
  function timeScale(scale=1) {
    if (!Number.isFinite(scale)) throw TypeError('Expected a number');
    return speed=clamp(scale,0,4);
  }
  addEventListener('resize',draw);
  draw();
  return Object.freeze({step:dt=>advance((dt??1/60)*speed),seek,reset:()=>seek(),camera,setCamera:camera,
    spawnRivals,formation:spawnRivals,timeScale,setTimeScale:timeScale});
}
