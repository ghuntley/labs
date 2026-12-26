import test from 'node:test';
import assert from 'node:assert/strict';
import { approach, clearActions, FLARE_HEIGHT, MIN_ROLL, ready, retry, STEP, step } from '../../games/railwing/js/flight.js';
import { controls } from '../../games/railwing/js/input.js';
import { tuning } from '../../games/railwing/js/tuning.js';

const tap = { actionPressed:true, action:false }; // down and up between samples
const final = () => ({ ...approach(), x:0, vx:0, bank:0, h:FLARE_HEIGHT+.5, s:12, v:6.6 });
const rollout = () => ({ ...final(), phase:'roll', age:2, roll:18, s:30, h:0, vy:0 });
function fly(f, seconds, input = {}) {
  while (seconds > 1e-10) {
    const dt = Math.min(STEP, seconds);
    step(f, input, dt);
    seconds -= dt;
  }
}

// Exercise the actual keyboard, pointer and lifecycle handlers, including a
// release before the first physics sample. No DOM or audio engine needed.
function cockpit(t, f) {
  const elements = new Map();
  function el(id) {
    if (!elements.has(id)) elements.set(id, Object.assign(new EventTarget(), {style:{}, setAttribute(){}}));
    return elements.get(id);
  }
  globalThis.document = {body:{dataset:{screen:'play'}}, getElementById:el, querySelector:()=>null};
  globalThis.window = new EventTarget();
  t.after(()=>{ delete globalThis.document; delete globalThis.window; });
  const input = controls(()=>{}, ()=>{}, ()=>clearActions(f));
  function send(type, code, repeat=false) {
    const target = type==='pointerdown' ? el('boost') : window;
    target.dispatchEvent(Object.assign(new Event(type), {code,repeat,pointerId:1}));
  }
  return {input,send};
}

test('opposite keys override and restore in press order, per axis and across aliases', t=>{
  const {input,send} = cockpit(t,final());
  const axes = () => { const {steer,pitch,power}=input.read(); return [steer,pitch,power]; };
  for (const key of ['KeyA','ArrowDown','KeyQ','KeyD','KeyW','ShiftRight']) send('keydown',key);
  send('keydown','KeyA',true);
  assert.deepEqual(axes(),[1,1,1]);
  send('keydown','ArrowLeft');
  assert.deepEqual(axes(),[-1,1,1]);
  send('keyup','ArrowLeft');
  assert.deepEqual(axes(),[1,1,1]);
  for (const key of ['KeyD','KeyW','ShiftRight']) send('keyup',key);
  assert.deepEqual(axes(),[-1,-1,-1]);
  send('blur');
  assert.deepEqual(axes(),[0,0,0]);
});

test('a released flare tap just inside the approach window checks descent once; outside it does nothing',()=>{
  for (const delta of [-.001,.001]) {
    const f=final();
    step(f,tap);
    fly(f,tuning.flare.bufferSec+delta-STEP);
    assert.equal(f.flaring,false,'never flare high');
    f.h=FLARE_HEIGHT-.01;
    const coast={...f,bufferUntilSec:0};
    step(f); step(coast);
    assert.equal(f.flaring,delta<0);
    assert.equal(f.vy>coast.vy,delta<0);
    assert.equal(f.bufferUntilSec,0);
    fly(f,tuning.flare.tapSec-STEP-.001);
    step(f,{},.002);
    assert.equal(f.flaring,delta<0,'just inside the tap duration');
    step(f);
    assert.equal(f.flaring,false,'no held input after the pulse');
  }
});

test('a held flare lasts until release, never renews a buffer, and cannot become Boost',()=>{
  const f=final();
  f.h=1;
  fly(f,tuning.flare.tapSec+.1,{action:true});
  assert.ok(f.flaring);
  step(f);
  assert.equal(f.flaring,false);
  f.h=.001;
  assert.equal(step(f,tap),'touch');
  assert.equal(f.flareUntilSec,0);
  fly(f,3.2);
  assert.ok(ready(f));
  assert.equal(f.boost,0);
  assert.equal(f.throttle,50);
});

test('only a recent rollout press spools on crossing 20 m, even if already released',()=>{
  for (const delta of [-.001,.001]) {
    const f=rollout(), wait=tuning.boost.bufferSec+delta;
    f.roll=MIN_ROLL-f.v*(wait-.0001);
    step(f,tap);
    fly(f,wait-STEP-.001);
    assert.equal(ready(f),false);
    assert.equal(f.throttle,50,'never power up early');
    assert.equal(step(f,{},.001),'ready');
    assert.equal(f.boost,delta<0?tuning.boost.spoolSec:0);
    assert.equal(f.throttle,delta<0?100:50);
    assert.equal(f.bufferUntilSec,0);
    fly(f,.5);
    assert.equal(f.phase,delta<0?'climb':'roll');
    assert.equal(f.boost,0);
  }
});

test('a long hold can launch, but letting go before 20 m does not refresh an old press',()=>{
  const f=rollout();
  fly(f,tuning.boost.bufferSec+.05,{action:true});
  assert.ok(!ready(f) && !f.bufferUntilSec);
  const held=structuredClone(f);
  fly(f,.5);
  fly(held,.5,{action:true});
  assert.equal(held.phase,'climb');
  assert.ok(ready(f) && !f.boost);
  assert.equal(f.throttle,50);
});

test('newest Boost tap replaces the first, with no bypass of tail settling or airspeed',()=>{
  const f={...rollout(),roll:MIN_ROLL,age:tuning.boost.settleSec-tuning.boost.bufferSec-.03};
  step(f,tap);
  fly(f,.08);
  step(f,tap);
  assert.equal(f.boost,0);
  fly(f,.12);
  assert.ok(ready(f) && f.boost>0 && f.v<tuning.boost.rotationMps);
  assert.equal(f.phase,'roll');
  fly(f,.5);
  assert.equal(f.phase,'climb');
});

test('pause, pointer cancellation and focus loss discard pending and active actions', t=>{
  const f=rollout(), {input,send}=cockpit(t,f);
  for (const cancel of [input.clear,()=>send('pointercancel'),()=>send('blur')]) {
    Object.assign(f,rollout(),{roll:MIN_ROLL-.3});
    send('pointerdown');
    step(f,input.read());
    assert.ok(f.bufferUntilSec>0);
    cancel();
    fly(f,.3,input.read());
    assert.ok(ready(f));
    assert.equal(f.throttle,50);
    send('pointerdown');
    step(f,input.read());
    assert.ok(f.boost>0);
    cancel();
    fly(f,.5,input.read());
    assert.equal(f.phase,'roll','no automatic rotation on resume');
    Object.assign(f,final(),{h:1});
    send('keydown','Space'); send('keyup','Space');
    const press=input.read();
    assert.ok(press.actionPressed && !press.action);
    step(f,press);
    assert.ok(f.flaring);
    input.clear();
    step(f,input.read());
    assert.ok(!f.flaring && !f.flareUntilSec);
  }
});

test('a crash and a retry discard queued taps, with no carry into the next final',()=>{
  for (const f of [final(),rollout()]) {
    step(f,tap);
    assert.ok(f.bufferUntilSec>0);
    f.x=15;
    assert.equal(step(f),'out');
    assert.equal(f.bufferUntilSec,0);
    step(f,tap);
    assert.deepEqual(retry(f),approach());
  }
});

test('rudder response leaves hands-off trim, wind and strike drift unchanged', t=>{
  const f=approach(1,0,2.71);
  f.kick=2;
  const original=structuredClone(f);
  fly(f,.7);
  tuning.steering.enabled=false;
  t.after(()=>{ tuning.steering.enabled=true; });
  fly(original,.7);
  assert.deepEqual(f,original);
});

test('rudder reverses within 50 ms and settles quickly on release',()=>{
  for (const f of [final(),rollout()]) {
    fly(f,.15,{steer:1});
    assert.ok(f.vx>1);
    const reverse={...f};
    fly(reverse,.05,{steer:-1});
    assert.ok(reverse.vx<0);
    const x=f.x;
    fly(f,.15);
    assert.ok(Math.abs(f.vx)<.15 && f.x-x<.12);
  }
});

test('switches restore the previous input, flare, boost and rudder responses independently', t=>{
  const {input,send}=cockpit(t,final());
  for (const setting of [tuning.newestDirection,tuning.flare,tuning.boost,tuning.steering]) {
    setting.enabled=false;
    t.after(()=>{ setting.enabled=true; });
  }
  send('keydown','KeyA'); send('keydown','KeyD');
  assert.equal(input.read().steer,0);
  const f={...final(),h:1};
  step(f,tap); step(f);
  assert.equal(f.flaring,false);
  const roll={...rollout(),roll:MIN_ROLL-.25};
  step(roll,tap);
  fly(roll,.15,{steer:1});
  assert.ok(ready(roll) && !roll.boost);
  fly(roll,.05,{steer:-1});
  assert.ok(roll.vx>0);
});

test('30, 60 and 144 Hz renders produce identical corrections, flare and buffered liftoff',()=>{
  function simulate(hz) {
    const air={...final(),h:FLARE_HEIGHT+.06}, deck={...rollout(),roll:MIN_ROLL-.9};
    let carry=0, elapsed=0, first=true;
    while (elapsed<1-1e-10) {
      carry+=1/hz;
      elapsed+=1/hz;
      while (carry>=STEP-1e-10) {
        const steer=air.time<.10?1:air.time<.20?-1:0;
        step(air,{steer,actionPressed:first});
        step(deck,{steer,actionPressed:first});
        first=false; carry-=STEP;
      }
    }
    assert.equal(deck.phase,'climb');
    return [air,deck];
  }
  assert.deepEqual(simulate(30),simulate(60));
  assert.deepEqual(simulate(144),simulate(60));
});
