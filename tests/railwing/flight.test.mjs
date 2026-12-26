import test from 'node:test';
import assert from 'node:assert/strict';
import { approach, CLEARANCE, director, drones, LENGTH, matched, MIN_ROLL, multiplier, ready, retry, soloSpeed, step, STEP, timetable, trim } from '../../games/railwing/js/flight.js';
import { trailer } from '../../games/railwing/js/trailer.js';

function fly(f, seconds, control=()=>({})) {
  const events=[];
  for (let i=0;i<Math.round(seconds/STEP);i++) {
    const e=step(f,control(f));
    if (e) events.push(e);
  }
  return events;
}

test('timetable is piecewise constant and integrates exactly across shared wave boundaries',()=>{
  assert.deepEqual(timetable(-1),{speed:27,distance:0});
  let distance=0;
  for (let seconds=0;seconds<300;seconds+=.25) {
    const rail=timetable(seconds);
    assert.equal(rail.distance,distance);
    assert.equal(rail.speed,27+2*Math.min(8,Math.floor(seconds/18)));
    distance+=rail.speed*.25;
  }
});

test('trimmed pass: mains then tail then rollout, boost through spool up, cut to a harder pass',()=>{
  const f=approach();
  assert.deepEqual(fly(f,6.8),['touch']);
  assert.equal(f.phase,'roll'); assert.equal(f.h,0); assert.ok(f.pitch<.06);
  fly(f,1); assert.ok(f.pitch>.16); assert.equal(f.score,0);
  assert.equal(ready(f),false);
  assert.deepEqual(fly(f,2.3),['ready']);
  assert.ok(f.roll>=MIN_ROLL); assert.ok(multiplier(f)>1);
  assert.equal(ready(f),true); assert.equal(f.score,0);
  step(f,{action:true});
  assert.deepEqual(fly(f,1),['lift']);
  assert.ok(f.h>0 && f.score>0); assert.equal(f.phase,'climb');
  const points=f.score;
  assert.deepEqual(fly(f,3),['next']); assert.equal(f.passes,1);
  assert.ok(f.score>points,'climb gates add to the banked pass'); assert.ok(f.throttle>trim(f));
  assert.ok(drones(f).length && f.wind!==0);
});

test('boost alone flies 1 → 2 → 3, with fresh mirrored finals and no double banking',()=>{
  for (const epoch of [null,17.8,139]) {
    const f=approach(0,0,epoch??0);
    let ticks=0;
    for (const leg of [0,1]) {
      const bank=f.score, events=[];
      let touchdown;
      while (f.course.leg===leg && ++ticks<4000) {
        const event=step(f,{action:ready(f)},STEP,epoch===null?undefined:epoch+ticks*STEP);
        assert.notEqual(f.phase,'out',f.reason);
        if (event) events.push(event);
        if (event==='touch') touchdown=f.s;
        if (f.phase==='roll') {
          assert.equal(f.h,0); assert.ok(Math.abs(f.x)<=CLEARANCE);
          assert.ok(Math.abs(f.s-touchdown-f.roll)<1e-9);
          assert.equal(f.score,bank);
        }
        if (event==='lift') {
          assert.equal(f.course.leg,leg); assert.equal(f.passes,leg+1);
          assert.ok(f.roll>=MIN_ROLL && f.s<(f.course.cargo?.s??LENGTH)-20);
        }
        if (f.phase==='climb') {
          assert.equal(f.score,bank+f.award);
          if (f.s>=90) assert.deepEqual(f.gates,[true,true,true]);
        }
      }
      assert.deepEqual(events,['touch','ready','lift','next']);
      assert.ok(f.score>bank && f.combo>1);
      assert.deepEqual(f,approach(leg+1,f.score,f.course.clock,f.combo));
      assert.deepEqual([f.s,f.h,f.x,f.pitch],[-32,9.6,leg?3.3:-3.3,-.04]);
      assert.ok(f.x*f.vx<0 && f.x*f.bank>0 && f.vy<0 && matched(f));
      assert.equal(soloSpeed(f.course.leg),leg?31:29);
      assert.ok(Math.abs(f.course.clock-((epoch??0)+ticks*STEP))<1e-8);
    }
  }
});

test('retry restores only completed passes, even during a crash or climb, then reaches pass 3',()=>{
  const bank=2310, f=approach(1,bank,41,5);
  assert.deepEqual(fly(f,18),['touch','ready','out']);
  assert.equal(f.reason,'High car strike'); assert.ok(f.impact && f.roll>20 && f.style);
  const again=retry(f);
  assert.deepEqual(again,approach(1,bank));
  assert.deepEqual(fly(again,10,p=>({action:ready(p)})),['touch','ready','lift']);
  assert.deepEqual(retry(again,73),approach(1,bank,73));
  assert.deepEqual(fly(again,4),['next']);
  assert.equal(again.course.leg,2); assert.ok(again.score>bank);
  const missed=approach(1,bank);
  fly(missed,4,()=>({pitch:-1}));
  assert.equal(missed.reason,'Short of the deck');
  assert.deepEqual(retry(missed),approach(1,bank));
});

test('a single boost tap on the tick crossing 20 m survives spool-up',()=>{
  const f=approach(1);
  Object.assign(f,{phase:'roll',age:3,roll:MIN_ROLL-.01,x:0,vx:0,h:0,s:39,v:7});
  assert.equal(step(f,{action:true}),'ready');
  assert.deepEqual(fly(f,.5),['lift']);
  assert.equal(f.passes,2);
});

test('intentional full power and pitch also rotate; throttle alone will overrun',()=>{
  const f=approach(); fly(f,10);
  const second={...f};
  assert.deepEqual(fly(f,1,()=>({throttle:100,pitch:.8})),['lift']);
  assert.deepEqual(fly(second,10,()=>({throttle:100})),['out']);
  assert.equal(second.score,0); assert.equal(second.reason,'Ran out of runway');
  assert.equal(step(second,{action:true}),undefined);
});

test('centred rollout scores more; loss of either wheel before rotation costs the pass',()=>{
  const f=approach(); fly(f,7);
  const off={...f,x:.59}, edge={...f,x:CLEARANCE};
  step(edge,{steer:1}); assert.equal(edge.reason,'Wheel off the edge');
  for (const plane of [f,off]) {
    fly(plane,3.7); fly(plane,.5,()=>({action:true}));
  }
  assert.ok(f.score>off.score && off.score>0);
});

test('undershoot, rail strike, overspeed, bounce, missed approach and stall',()=>{
  const near={...approach(), h:.004, s:8, x:0, vx:0, v:6.5};
  for (const [pose,reason] of [[{s:-1},'Short of the deck'],[{x:.71},'Wheel off the edge'],
    [{vy:-4},'Hard landing'],[{v:14},'Too fast on contact'],[{v:.4},'Train outran you'],[{s:LENGTH},'Missed the runway']]) {
    const f={...near,...pose}; assert.equal(step(f),'out'); assert.equal(f.reason,reason);
  }
  const f={...near,vy:-2.45}; assert.equal(step(f),'bounce'); assert.ok(f.vy>0&&f.h>0);
  assert.ok(fly(f,4).includes('touch'));
  const missed=approach(); fly(missed,15,()=>({throttle:0})); assert.equal(missed.reason,'Train outran you');
});

test('wing strike against moving drone, or duck under it without losing the chain',()=>{
  const f=approach(1,585), d=drones(f)[0];
  Object.assign(f,{s:d.s,x:d.x-2,h:d.h-1.16,bank:0});
  assert.equal(step(f),'out'); assert.equal(f.reason,'Drone strike'); assert.equal(f.score,585);
  const next=approach(1,585);
  const events=fly(next,150,director);
  assert.ok(next.passes>=11); assert.ok(!events.includes('out')); assert.ok(next.score>585);
});

test('film seek, 60 Hz stepping and slow motion are frame-identical and independent of camera or formation',()=>{
  globalThis.addEventListener=()=>{};
  try {
    let renders=0;
    const film=trailer({draw(){renders++;}});
    assert.equal(renders,1); film.spawnRivals(3); film.camera('underbelly');
    const target=film.seek(8);
    assert.equal(target.phase,'roll'); assert.equal(target.camera,'wheel'); assert.equal(target.rivals,3);
    film.reset(); let sample;
    for (let i=0;i<480;i++) sample=film.step(1/60);
    assert.deepEqual(sample,target);
    film.camera('side-profile'); film.timeScale(.25);
    sample=film.step(16); assert.equal(sample.time,12); assert.equal(sample.phase,'climb');
    assert.deepEqual(film.seek(12),sample);
    film.timeScale(0); assert.deepEqual(film.step(12),{...sample,timeScale:0});
    assert.throws(()=>film.step(NaN)); assert.throws(()=>film.camera('unknown'));
    film.strike(); film.timeScale(1);
    const burst=film.seek(3.2);
    assert.equal(burst.effects.at(-1).kind,'strike');
    assert.ok(burst.sputter>0);
    film.reset(); assert.deepEqual(film.step(3.2),burst);
    assert.equal(film.seek(8).phase,'roll');
    film.strike(false); assert.equal(film.seek(3.2).sputter,0);
  } finally { delete globalThis.addEventListener; }
});
