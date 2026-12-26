import test from 'node:test';
import assert from 'node:assert/strict';
import { height, slope, spiceField, clearance, WALL, rocks } from '../../games/maker-drift/js/desert.js';
import { arena, tick, pilot, STEP, trace, place, point, rider, SAMPLE, cutoff, down, breach,
  WAKE, RECHARGE, RESPAWN, breachTarget } from '../../games/maker-drift/js/arena.js';

const idle = { steer:0, surge:false, dive:false };
const steps = (world, n, input=idle) => { for (let i=0;i<n;i++) tick(world,input); };
function solo() {
  const world = arena();
  world.riders = [world.me]; world.spice=[];
  return world;
}

test('deterministic multi-scale dune ridges: continuous normals, steep slip faces, low basins', () => {
  let hi=-Infinity, lo=Infinity, steep=0;
  for (let x=-WALL;x<=WALL;x+=5) for (let z=-WALL;z<=WALL;z+=5) {
    const h=height(x,z);
    hi=Math.max(hi,h); lo=Math.min(lo,h);
    const gx=slope(x,z,1,0), gz=slope(x,z,0,1);
    assert.equal(gx,-slope(x,z,-1,0));
    assert.ok(Math.abs(h-height(x+.001,z+.001)) < .003);
    assert.ok(Number.isFinite(gx+gz));
    steep=Math.max(steep,Math.hypot(gx,gz));
  }
  assert.ok(hi-lo>22); assert.ok(steep>.75 && steep<1.7);
});

test('the expanded erg has navigable passes and seeded low blows in every outer quadrant', () => {
  const area = (WALL/214)**2, sites = spiceField();
  assert.ok(area>5 && area<6);
  assert.equal(clearance(0,WALL),0); assert.ok(clearance(WALL,1)<0);
  assert.deepEqual(sites,spiceField());
  assert.ok(sites.length>350 && sites.length<500 && rocks.length>=22);
  for (const s of sites) {
    assert.equal(s.y,height(s.x,s.z)); assert.ok(clearance(s.x,s.z)>14);
    for (const o of sites) if (s!==o) assert.ok(Math.hypot(s.x-o.x,s.z-o.z)>=24);
  }
  for (const p of rocks) {
    assert.equal(clearance(p.x,p.z),-p.r);
    assert.ok(Math.hypot(p.x,p.z)+p.r < WALL-35);
    for (const q of rocks) if (p!==q) assert.ok(Math.hypot(p.x-q.x,p.z-q.z)>p.r+q.r+60);
  }
  for (const x of [-1,1]) for (const z of [-1,1]) {
    const outer = p => x*p.x>0 && z*p.z>0 && Math.hypot(p.x,p.z)>WALL*.7;
    assert.ok(rocks.filter(outer).length>=2);
    assert.ok(sites.filter(outer).length>=35);
  }
  const a=solo(); place(a.me,350,0,Math.PI/2); steps(a,120);
  assert.equal(a.me.life,0); assert.ok(a.me.x>395);
  place(a.me,WALL-2,0,Math.PI/2); tick(a,idle); assert.equal(a.me.life,1);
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

test('a human wake catches the shoulder of a bot but not a human or a high jump', () => {
  const a=solo(), w=place(a.me,-20,60,Math.PI/2,0);
  w.age=1; w.x=20; trace(w,a.time);
  const bot=place(a.bots[0],0,65.4,0,0), human=place(rider('Peer'),0,65.4,0,0);
  a.riders.push(bot,human);
  assert.equal(cutoff(a,bot),w); assert.equal(cutoff(a,human),null);
  assert.equal(cutoff(a,bot,0,66),null);
  assert.equal(cutoff(a,bot,0,65.4,4.5),null,'lookahead uses its own radius');
  bot.air=5; bot.y+=5; tick(a,idle); assert.equal(bot.life,0);
  bot.air=0; bot.y=height(bot.x,bot.z); tick(a,idle);
  assert.equal(w.kills,1); assert.equal(w.score,200);
});

test('even a perfect dive roll has reaction time: late cutoffs beat it, early warnings can be dodged', () => {
  function trap(gap) {
    const a=solo(), w=place(a.me,-20,60,Math.PI/2,0);
    w.life=2; w.age=1; w.x=20; trace(w,a.time);
    const bot=place(a.bots[0],0,60+gap,0,0);
    a.riders.push(bot); a.rand=()=>0;
    steps(a,9); assert.equal(bot.dive,0); assert.equal(bot.bank,0);
    steps(a,9); return a;
  }
  const late=trap(10), early=trap(13);
  assert.ok(late.bots[0].dead); assert.equal(late.me.kills,1,'a solo kill pays after respawning');
  assert.ok(early.bots[0].dive); assert.equal(early.me.kills,0);
});

test('riders delay and hold wide turns, sometimes committing to a straight line past a bait', () => {
  const a=solo(), b=place(a.bots[0],0,WALL-46,Math.PI,0);
  a.riders.push(b);
  assert.equal(pilot(a,b).steer,0);
  a.time=.15; assert.equal(pilot(a,b).steer,0);
  a.time=.28; const turn=pilot(a,b).steer;
  assert.ok(Math.abs(turn)>.5 && Math.abs(turn)<.85);
  a.time=1; a.rand=()=>0;
  place(a.me,0,0,0,0); place(b,0,60,0,0);
  pilot(a,b); a.time=1.29;
  const held=pilot(a,b).steer;
  assert.ok(Math.abs(held)<.4);
  place(a.me,-50,60,0,0); a.time=1.62;
  assert.equal(pilot(a,b).steer,held);
  a.time=1.7; pilot(a,b); a.time=1.98; assert.ok(pilot(a,b).steer<-.5);
});

test('interceptors seek a rider across the old wall; foragers take ready thumpers on the way', () => {
  const a=solo(); place(a.me,300,50,0,0);
  const hunter=place(a.bots[0],0,50,0,0), forager=place(a.bots[2],0,50,0,0);
  a.riders.push(hunter);
  pilot(a,hunter); a.time=.28; assert.ok(pilot(a,hunter).steer>.6);
  a.riders=[a.me,forager];
  a.spice=[{x:0,z:38,ready:5},{x:-8,z:28,ready:0}];
  pilot(a,forager); a.time=.56; assert.ok(pilot(a,forager).steer<0);
});

test('only exposed, locally piloted bots can be unseated in the core of a human breach', () => {
  const a=solo(), w=place(a.me,0,60,0,0);
  const [close,edge,deep,protectedBot,remote,far]=a.bots;
  for (const [i,o] of [close,edge,deep,protectedBot,remote,far].entries()) {
    place(o,[11,25,6,6,6,27][i],60,0,0); a.riders.push(o);
  }
  deep.dive=.5; protectedBot.shield=1; remote.remote=true;
  const human=place(rider('Peer'),5,60,0,0); a.riders.push(human);
  assert.deepEqual(a.riders.filter(o=>breachTarget(w,o)),[close,remote]);
  breach(a,w); breach(a,w);
  assert.ok(close.dead); assert.equal(w.kills,1); assert.equal(w.score,200);
  assert.ok(edge.kick>2 && !edge.dead); assert.equal(human.kick,4.6-5*.13); assert.equal(human.dead,0);
  for (const o of [deep,protectedBot,remote,far]) { assert.equal(o.dead,0); assert.equal(o.kick,0); }
});

test('only a recent shove from the same life and a present rider gets a Shield Wall KO', () => {
  for (const state of ['current','expired','new life','left']) {
    const a=solo(), w=place(a.me,0,WALL-20,Math.PI,0);
    const bot=place(a.bots[0],0,WALL-1.8,Math.PI,0);
    a.riders.push(bot); w.seat=7; breach(a,w);
    if (state==='expired') a.time+=2;
    if (state==='new life') w.life++;
    if (state==='left') a.riders.shift();
    tick(a,idle);
    assert.ok(bot.dead); assert.equal(bot.by,state==='current'?7:0); assert.equal(w.kills,state==='current'?1:0);
  }
});

test('respawns follow action into the outer desert with space to steer and a clear approach', () => {
  const a=solo(), w=place(a.me,455,0,0,0), b=a.bots[0];
  w.remote=true; a.riders.push(b);
  let outer=0;
  for (let i=0;i<50;i++) {
    b.dead=STEP; tick(a,idle);
    const distance=Math.hypot(w.x-b.x,w.z-b.z);
    assert.ok(distance>45 && distance<300 && b.shield>2.5);
    for (let d=0;d<=60;d+=10) assert.ok(clearance(b.x+d*Math.sin(b.yaw),b.z-d*Math.cos(b.yaw))>15);
    if (Math.hypot(b.x,b.z)>WALL*.6) outer++;
  }
  assert.ok(outer>5);
});

test('the field still hunts, harvests, dives and returns to play, but repeatedly falls for cutoffs', () => {
  const seen=new Set(), a=arena((name,w)=>{ if (w.bot) seen.add(name); });
  steps(a,60*36);
  assert.ok(a.me.kills>=3);
  for (const name of ['surge','dive','spice','breach','cut','down','spawn']) assert.ok(seen.has(name),name);
  for (const o of a.bots) {
    assert.ok(o.distance>500 && o.score>0); assert.ok(Math.hypot(o.x,o.z)<WALL);
    assert.ok(o.energy>=0 && o.energy<=1);
  }
});
