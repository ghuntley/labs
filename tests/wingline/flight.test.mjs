import test from 'node:test';
import assert from 'node:assert/strict';
import { ALT, EXIT, GATES, PAD, STEP, pilot, step, speed, contact, cross, canPull, late,
  touchdown, multiplier, pace, trim, clamp } from '../../games/wingline/js/flight.js';

function fly(p, until, input) {
  for (let n=0; n<14000 && !until(p); n++) step(p, input);
  assert.ok(until(p),`missed at ${p.s} m`);
  return p;
}
const past = s => p=>p.s>=s;
const complete = p=>p.phase==='done';

test('18 descending clearances connect the ramp, four towers and all stunt stations to the barge',()=>{
  assert.equal(GATES.length,18);
  assert.deepEqual(new Set(GATES.map(g=>g.kind)),new Set(['ring','tower','drone','banner','motor','jet','diver']));
  assert.equal(GATES.filter(g=>g.kind==='tower').length,4);
  let last={s:24,h:ALT,x:0,lift:0};
  for(const [i,g] of GATES.entries()) {
    assert.equal(g.i,i);assert.equal(g.h,trim(g.s)+g.lift);
    assert.ok(g.s-last.s>110 && last.h-g.h>24 && g.r>=14);
    const time=(g.s-last.s)/83;
    assert.ok(Math.abs(g.x-last.x)<time*25 && Math.abs(g.lift-last.lift)<time*18);
    assert.equal(contact(g,g.x,g.h),'Perfect');last=g;
  }
  assert.equal(last.s,EXIT);assert.ok(last.h>150 && PAD.s>EXIT);
});

test('constant step slingshot stays on the bed then free flight accelerates through a perfect',()=>{
  const p=pilot();step(p,{pitch:-1,steer:1});assert.equal(p.h,ALT);assert.equal(p.x,0);
  fly(p,q=>q.phase==='fly');assert.ok(p.s>=24 && p.v>64);
  fly(p,past(150));assert.equal(p.streak,1);assert.equal(p.note,'Perfect');assert.equal(p.score,300);
  assert.ok(speed(p)>200 && p.h<ALT-40);
  fly(p,past(260));assert.equal(p.score,300);
});

test('pull up trades speed for height, dive and tuck increase speed, releasing a bank trims it',()=>{
  const p=fly(pilot(),past(85)), up={...p}, down={...p}, boosted={...p}, right={...p};
  for(let i=0;i<120;i++) {
    step(p);step(up,{pitch:1});step(down,{pitch:-1});step(boosted,{boost:true});step(right,{steer:1});
  }
  assert.ok(down.h<p.h && p.h<up.h && speed(up)<speed(p) && speed(down)>speed(p));
  assert.ok(boosted.tuck>.99 && boosted.energy<1 && boosted.s>p.s && speed(boosted)>speed(p));
  assert.ok(right.x>p.x+19 && right.bank<-.53);
  for(let i=0;i<88;i++) step(right);
  assert.ok(Math.abs(right.bank)<.3);
  fly(boosted,q=>q.spent,{boost:true});step(boosted,{boost:true});assert.equal(boosted.boost,false);
  fly(boosted,q=>!q.spent);step(boosted,{boost:true});assert.equal(boosted.boost,true);
});

test('jet wing, drone, formation and rim contacts discriminate close passes from clips and misses',()=>{
  const [ring,,,drone]=GATES, jet=GATES[8],diver=GATES[10];
  const check=(g,x,y=0)=>contact(g,g.x+x,g.h+y);
  assert.equal(check(jet,8),'Jet flyby');assert.equal(check(jet,-16),'Wing strike');
  assert.equal(check(drone,drone.r*.85,drone.r*1.16),'Drone strike');
  assert.equal(check(diver,-diver.r),'Formation break');
  assert.equal(check(ring,10),'Through');assert.equal(check(ring,17),'Proximity');
  assert.equal(check(ring,21),'Rim clip');assert.equal(check(ring,26),'Missed gate');
  const p=pilot();p.v=70;cross(p,ring,ring.x+21,ring.h);
  assert.ok(p.hit && p.v<70 && !p.score && !p.streak);
});

test('scoring scales every three gates, caps at ×5, rewards boost + jet proximity and resets on a miss',()=>{
  const p=pilot();p.boost=true;
  for(const g of GATES) {
    cross(p,g,g.x+(g.kind==='jet'?8:0),g.h);
    assert.equal(multiplier(p),Math.min(5,1+Math.floor(g.i/3)));
  }
  assert.equal(p.gates,18);assert.equal(p.perfect,15);assert.equal(p.best,18);assert.equal(p.score,22440);
  const another=pilot();another.streak=9;cross(another,GATES[0],57,1090);
  assert.equal(another.streak,0);assert.equal(multiplier(another),1);
});

test('tower wall deflects outside the glass once, breaking a streak without ending the flight',()=>{
  const g=GATES[1];
  const p=Object.assign(pilot(),{s:g.s-27,h:g.h,x:g.x+g.r+4,phase:'fly',v:70,next:1,streak:1});
  fly(p,past(g.s-25));assert.equal(p.note,'Wall graze');assert.equal(p.streak,0);
  const stamp=p.stamp;
  fly(p,past(g.s+24));assert.equal(p.stamp,stamp);assert.equal(p.next,2);
  assert.ok(p.x-g.x<g.r+2 && p.phase==='fly');
});

test('real steering can reach every opening, then a late manual pull and flared bullseye',()=>{
  const p=pilot();
  while(p.phase==='exit'||p.phase==='fly') {
    const g=GATES[p.next];
    const steer=clamp(((g?.x??PAD.x)-p.x)*.081,-1,1);
    const pitch=clamp((trim(p.s)+(g?.lift??0)-p.h)*.083,-1,1);
    step(p,{steer,pitch,pull:canPull(p)&&late(p)});
  }
  assert.equal(p.gates,18);assert.equal(p.streak,18);assert.equal(p.perfect,18);
  assert.equal(p.note,'Late pull');assert.equal(p.points,800);
  while(!complete(p)) step(p,{steer:clamp((PAD.x-p.x)*.14,-1,1),pull:p.h<13});
  assert.ok(p.flare); assert.equal(p.landing,'Bullseye'); assert.equal(p.points,3600);
});

test('early pull ignored, safety pull keeps a hands-off run airborne, manual timing is worth more',()=>{
  const p=fly(pilot(),past(EXIT-2),{pull:true});assert.equal(p.open,0);assert.equal(canPull(p),false);
  const manual=fly({...p},q=>q.phase==='chute',{pull:true});
  assert.ok(manual.manual && manual.pullHeight>130 && manual.points===300);
  fly(p,canPull);assert.equal(p.next,18);
  fly(p,q=>q.phase==='chute');assert.ok(!p.manual && p.h>70 && p.h<100 && p.open===0);
  const v=speed(p);for(let i=0;i<110;i++) step(p);
  assert.equal(p.open,1);assert.ok(speed(p)<v);
  fly(p,complete);assert.equal(p.landing,'On target');assert.equal(p.h,0);
  assert.ok(p.time>50 && p.time<61 && p.gates>5 && p.next===18);
  const done={...p};step(p);touchdown(p);assert.deepEqual(p,done);
});

test('barge zones are radial; a flare slows the final sink, but pays nothing in the water',()=>{
  for(const [dx,dz,flare,points] of [[0,0,false,3000],[4,0,true,3600],[3,4,false,1800],[0,12,true,2400],[24,0,false,800],[23,12,true,0]]) {
    const p=Object.assign(pilot(),{phase:'chute',x:PAD.x+dx,s:PAD.s+dz,flare});
    touchdown(p);assert.equal(p.points,points);assert.ok(complete(p));
  }
  const p=fly(pilot(),q=>q.h<15), soft={...p};
  for(let i=0;i<40;i++) { step(p);step(soft,{pull:true}); }
  assert.ok(p.h<soft.h && soft.vy>p.vy);
});

test('four pacing pilots change position, thread every gate and deploy before finishing',()=>{
  const p=pilot(), seen=[0,0,0,0], bots=seen.map(()=>pilot());
  let max=-Infinity,min=Infinity;
  while(!complete(p)) {
    step(p);
    for(const [i,b] of bots.entries()) {
      const before=b.s;pace(b,p,i);
      const g=GATES[seen[i]];
      if(g && b.s>=g.s && before<g.s) {
        assert.ok(Math.hypot(b.x-g.x,b.h-g.h)<g.r);seen[i]++;
      }
      if(i===0 && !b.open) {max=Math.max(max,b.x);min=Math.min(min,b.x);}
      assert.ok(b.h>=0 && Number.isFinite(b.bank) && Math.abs(b.bank)<1);
    }
  }
  assert.deepEqual(seen,[18,18,18,18]);assert.ok(max-min>70);
  assert.ok(bots.every(b=>b.open===1 && b.h===0));assert.equal(STEP,1/120);
});
