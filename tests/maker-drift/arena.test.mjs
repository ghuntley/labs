import test from 'node:test';
import assert from 'node:assert/strict';
import { height, slope, spiceField, clearance, WALL, rocks } from '../../games/maker-drift/js/desert.js';
import { arena, tick, pilot, STEP, trace, place, point, SAMPLE, cutoff, down, breach,
  WAKE, RECHARGE, RESPAWN } from '../../games/maker-drift/js/arena.js';

const idle = { steer:0, surge:false, dive:false };
const steps = (world, n, input=idle) => { for (let i=0;i<n;i++) tick(world,input); };
function solo() {
  const world = arena();
  world.riders = [world.me]; world.spice=[];
  return world;
}

test('deterministic multi-scale dune ridges: continuous normals, steep slip faces, low basins', () => {
  let hi=-Infinity, lo=Infinity, steep=0;
  for (let x=-210;x<=210;x+=5) for (let z=-210;z<=210;z+=5) {
    const h=height(x,z);
    hi=Math.max(hi,h); lo=Math.min(lo,h);
    const gx=slope(x,z,1,0), gz=slope(x,z,0,1);
    assert.equal(gx,-slope(x,z,-1,0));
    assert.ok(Math.abs(h-height(x+.001,z+.001)) < .003);
    assert.ok(Number.isFinite(gx+gz));
    steep=Math.max(steep,Math.hypot(gx,gz));
  }
  assert.ok(hi-lo>22); assert.ok(steep>.75 && steep<1.7);
  assert.deepEqual(spiceField(),spiceField());
  assert.ok(spiceField().length>=55);
  for (const s of spiceField()) { assert.equal(s.y,height(s.x,s.z)); assert.ok(clearance(s.x,s.z)>10); }
  assert.ok(rocks.every(p=>clearance(p.x,p.z)<0)); assert.equal(clearance(0,WALL),0);
});

test('fixed-step crest launch is ballistic, scales with surge speed and lands on the actual dune', () => {
  function peak(surge) {
    const a=solo(), w=a.me;
    let max=0, returning=false;
    for (let i=0;i<350;i++) {
      const before=w.vy, flying=w.air;
      tick(a,{...idle,surge});
      if (flying && w.air && Math.abs(w.vy-before+STEP*30)<1e-6 && w.vy<0) returning=true;
      assert.ok(Math.abs(w.y-height(w.x,w.z)-w.air)<1e-7);
      max=Math.max(max,w.air);
    }
    assert.equal(w.air,0); assert.ok(returning); return max;
  }
  const regular=peak(false), fast=peak(true);
  assert.ok(regular>4); assert.ok(fast>regular+4);
});

test('maker hooks slew into a carve, uncoil, and charge drains only during a surge', () => {
  const a=solo(), w=a.me;
  steps(a,40,{steer:1,surge:true});
  assert.ok(w.bank>.95 && w.yaw>.5 && w.x>4 && w.speed>39 && w.energy<.8);
  const e=w.energy;
  steps(a,55);
  assert.ok(w.bank<.01 && w.energy>e && w.speed<25);
  steps(a,158,{steer:-.5,surge:true});
  assert.ok(!w.boost && w.energy<.16);
  steps(a,60);
  assert.ok(w.energy>0);
});

test('spine is pooled, ordered in metres, bounded on fast curves and retained through wraparound', () => {
  const a=solo(), w=a.me, pool=w.track.slice();
  steps(a,1400,{steer:.8,surge:true});
  assert.equal(w.count,pool.length);
  assert.ok(w.offset<SAMPLE);
  for (let j=1;j<w.count;j++) {
    const p=point(w,j), q=point(w,j-1);
    assert.ok(pool.includes(p)); assert.ok(q.time>=p.time);
    assert.ok(Math.abs(Math.hypot(p.x-q.x,p.z-q.z)-SAMPLE)<1e-6);
  }
});

// Lay a straight, fresh eastbound wake 40 m long crossing the northbound
// rider's head. Head-to-head contact is not combat.
function crossing() {
  const a=arena(), w=a.me, rival=a.bots[0];
  a.riders=[w,rival]; a.spice=[];
  w.seat=14; place(w,0,70,0,0);
  place(rival,-20,70,Math.PI/2,0); rival.age=1; rival.remote=true;
  rival.x=20; trace(rival,a.time);
  return a;
}

test('only fresh rival wakes cut; victim verdict, immunity and brisk respawn preserve round score', () => {
  const a=crossing(), [w,o]=a.riders;
  assert.equal(cutoff(a,w),o); assert.equal(cutoff(a,o),null);
  w.score=50; w.streak=3; w.length=37;
  tick(a,idle); assert.equal(w.life,1); assert.equal(w.by,o.seat); assert.equal(w.streak,0);
  assert.equal(w.dead,RESPAWN); assert.equal(o.score,0,'remote pilot decides its own award');
  down(a,w,o); assert.equal(w.life,1);
  steps(a,Math.ceil(RESPAWN/STEP)+1);
  assert.equal(w.dead,0); assert.equal(w.length,24); assert.equal(w.score,50); assert.ok(w.shield>2.5);
  const b=crossing(); b.time=WAKE; assert.equal(cutoff(b,b.me),null);
  const c=crossing(); c.me.shield=1; tick(c,idle); assert.equal(c.me.life,0);
  const d=crossing(); d.me.y+=6; d.me.air=6; tick(d,idle); assert.equal(d.me.life,0);
  const e=solo(), head=place(e.bots[0],e.me.x,e.me.z,0,0);
  e.riders.push(head); head.remote=true; e.me.shield=0; tick(e,idle); assert.equal(e.me.life,0);
});

test('cutoff points grow, streak bonus caps, and a victim only pays once', () => {
  const a=arena(), w=a.me;
  for (const bot of a.bots) {
    bot.shield=0; down(a,bot,w); down(a,bot,w);
  }
  assert.equal(w.kills,7); assert.equal(w.best,7); assert.equal(w.score,2300); assert.equal(w.length,40);
});

test('tap evades a cutoff; release breaches, removes hot samples once and kicks only exposed neighbours', () => {
  const a=crossing(), [w,o]=a.riders;
  tick(a,{...idle,dive:true}); steps(a,30);
  assert.ok(w.dive && !w.dead && w.depth>6);
  steps(a,5);
  assert.ok(!w.dive && w.rises===1 && w.air>0 && w.cooldown>4);
  assert.equal(w.score,50); assert.equal(cutoff(a,w,0,70),null);
  assert.equal(o.kick,0,'never integrate another seat locally');
  steps(a,20,{...idle,dive:true}); assert.ok(!w.dive);
  const b=crossing(), bot=b.riders[1]; bot.remote=false;
  breach(b,b.me); assert.ok(bot.kick && bot.vy>0);
  breach(b,b.me); assert.equal(b.me.score,50);
  bot.dive=1; bot.kick=0; breach(b,b.me); assert.equal(bot.kick,0);
});

test('holding past the stillsuit limit does not auto-repeat; spice grows and restores energy', () => {
  const a=solo(), w=a.me;
  const key={...idle,dive:true};
  steps(a,100,key); assert.ok(w.dive);
  steps(a,Math.round(RECHARGE/STEP)+20,key);
  assert.equal(w.rises,1); assert.equal(w.cooldown,0);
  tick(a,idle); tick(a,key); assert.ok(w.dive);
  const b=solo(); b.spice=spiceField(); b.me.energy=.15;
  steps(b,60); assert.equal(b.me.harvest,1); assert.equal(b.me.score,25);
  assert.equal(b.me.length,25); assert.ok(b.me.energy>.55);
  assert.ok(b.spice[0].ready>11);
});

test('the Shield Wall extends below the sand, even under spawn protection', () => {
  const a=solo(); place(a.me,rocks[0].x,rocks[0].z,0);
  tick(a,{...idle,dive:true}); assert.equal(a.me.life,1); assert.equal(a.me.by,0);
  place(a.me,0,WALL-1.8,Math.PI); tick(a,idle); assert.equal(a.me.life,2);
});

test('rival brains look ahead, flank, hunt, harvest, dodge and return to play', () => {
  const seen=new Set(), a=arena((name,w)=>{ if (w.bot) seen.add(name); });
  const b=place(a.bots[0],0,199,Math.PI,0);
  assert.equal(Math.abs(pilot(a,b).steer),1);
  const [hunter,flanker,forager]=a.bots;
  for (const w of [hunter,flanker,forager]) {
    place(w,0,100,0,0); w.brain.next=0;
  }
  const turns=new Set([hunter,flanker,forager].map(w=>pilot(a,w).steer));
  assert.ok(turns.size>1);
  steps(a,60*36);
  for (const name of ['surge','dive','spice','breach','cut','down','spawn']) assert.ok(seen.has(name),name);
  for (const o of a.bots) {
    assert.ok(o.distance>500 && o.score>0); assert.ok(Math.hypot(o.x,o.z)<WALL);
    assert.ok(o.energy>=0 && o.energy<=1);
  }
});
