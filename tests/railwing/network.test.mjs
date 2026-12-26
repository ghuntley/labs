import assert from 'node:assert/strict';
import test from 'node:test';
import { registry } from '../../services/realtime/registry.mjs';
import { formats } from '../../games/progress.js';
import { approach, director, drones, step, STEP, timetable } from '../../games/railwing/js/flight.js';
import { encode, decode, FlightRoom, Peer, formation, wingmen, distantWingmen } from '../../games/railwing/js/network.js';
import { obstruction } from '../../games/railwing/js/corridor.js';

const game=registry.get('railwing'), mode=game.liveModes['strip-v1'];
test('bounded train-frame poses, fresh run resets, no client identities or timestamps',()=>{
  const f=approach(); let previous;
  for (let i=0;i<22500;i++) {
    step(f,director(f));
    if (i%12) continue;
    const pose=encode(f,1);
    assert.ok(Buffer.byteLength(JSON.stringify(pose))<=256);
    assert.ok(mode.validate(pose,previous),JSON.stringify(pose));
    for (const k of ['s','h','x','v','pitch','bank']) assert.ok(Math.abs(decode(pose)[k]-f[k])<=.00501);
    previous=pose;
  }
  assert.ok(!mode.validate(encode(approach(),1),previous));
  const fresh=encode(approach(),2);
  assert.ok(mode.validate(fresh,previous));
  for (const bad of [null, [], {now:1000}, {name:'Fake'}, {s:1e9}, {x:'0'}, {h:-1}, {pitch:NaN}, {v:.9}, {phase:'out'}, {phase:'roll'}]) {
    assert.ok(!mode.validate(bad===null || Array.isArray(bad)?bad:{...fresh,...bad}));
  }
  assert.equal(mode.max,8);
});
test('new slot has matching browser and service validators; score board accepts only integer points',()=>{
  for (const data of [{best:0,chain:0},{best:32010,chain:8}, {best:4.7,chain:2}, {best:1200,chain:-1},
    {best:800,chain:2,seat:42}, {best:23},null]) {
    assert.equal(formats.railwing.valid(data),game.slots.auto[1](data));
  }
  assert.ok(game.boards['score-v1']({score:4586,stats:{}}));
  assert.ok(!game.boards['score-v1']({score:-1,stats:{}}));
  assert.ok(!game.boards['score-v1']({score:4586,stats:{v:1}}));
});
test('snapshot interpolation ignores duplicate sequences, freezes when stale and cuts on reset',()=>{
  const p=new Peer('Callsign');
  const send=(seq,s,run,t)=>p.push({seq,state:encode({...approach(),s},run)},t);
  send(1,10,1,0); send(1,999,1,25); send(2,12,1,100);
  assert.equal(p.sample(160).s,11); assert.equal(p.sample(5000).s,12);
  send(3,-32,2,5200);
  assert.equal(p.sample(5250).s,12); assert.equal(p.sample(5310).s,-32);
});
test('portrait and landscape ghosts clear both sides of the pass 2 bridge',()=>{
  const f=approach(1);
  while (f.s<0 && f.phase==='air') {
    step(f);
    for (const offsets of [wingmen,distantWingmen]) for (const ghost of formation(f,f.time,offsets)) {
      assert.equal(obstruction(ghost,f.course),undefined,ghost.name);
    }
  }
  assert.ok(f.s>=0);
});
test('remote rollout stays grounded, climb stays on its leg and stale samples cannot undo a retry',()=>{
  const peer=new Peer('Echo');
  const roll={...approach(1,800),phase:'roll',s:38,x:0,h:0};
  const climb={...roll,phase:'climb',s:39,h:.6,passes:2,score:1700};
  const send=(seq,f,run=1)=>peer.push({seq,state:encode(f,run)},seq*100);
  send(1,roll); send(2,climb);
  const ground=peer.sample(260);
  assert.deepEqual([ground.phase,ground.h,ground.leg],['roll',0,1]);
  send(3,approach(2,1700));
  const rotating=peer.sample(360);
  assert.deepEqual([rotating.phase,rotating.s,rotating.leg],['climb',39,1]);
  assert.equal(peer.sample(410).leg,2);
  const restart=approach(1,800);
  assert.ok(mode.validate(encode(restart,2),encode(climb,1)));
  send(4,restart,2); send(2,climb);
  const fresh=peer.sample(550);
  assert.deepEqual([fresh.run,fresh.leg,fresh.score,fresh.s],[2,1,800,-32]);
});
test('different admission times share a train, stale seats disappear, paused joins release capacity',async()=>{
  globalThis.window={addEventListener(){}}; globalThis.document={hidden:false};
  // Browsers in an isolated loopback namespace can report offline even
  // while the SDK receives a real welcome and room snapshots.
  Object.defineProperty(navigator,'onLine',{value:false,configurable:true});
  let now=9000, left=0;
  const opts=[];
  const service={playerId:'self',now:()=>now,onStatus(fn){this.status=fn;},joinLive(mode,callbacks){
    assert.equal(mode,'strip-v1'); opts.push(callbacks); return Promise.resolve({leave(){left++;}});
  }};
  try {
    const a=new FlightRoom(service);
    const view={startsAt:1000,members:[{online:true,playerId:'self',seatId:8},
      {online:true,seatId:11,name:'Wingman',playerId:'other',seq:1,state:encode(approach(),1)}]};
    a.play(); await Promise.resolve(); opts[0].onView(view);
    assert.equal(a.field(performance.now()).length,1);
    now=64000;
    const b=new FlightRoom(service); b.play(); await Promise.resolve(); opts[1].onView(view);
    assert.deepEqual(b.train(),a.train()); assert.deepEqual(a.train(),timetable(63));
    // Same leg and dispatch time, but very different local flight ages.
    const late=approach(4), early=approach(4,2870,28);
    early.age=3.8; early.s=3;
    step(early,{},STEP,a.clock()); step(late,{},STEP,b.clock());
    assert.equal(late.course.clock,63);
    assert.deepEqual(early.course,late.course);
    assert.deepEqual(drones(early),drones(late));
    assert.ok(mode.validate(encode(late,1)));
    service.status('retrying'); assert.equal(b.field(0).length,0); assert.equal(b.train(),undefined);
    opts[1].onView(view); assert.deepEqual(b.train(),a.train());
    view.members[1].online=false; opts[1].onView(view); assert.equal(b.peers.size,0);
    b.leave(); opts[1].onView(view); assert.equal(b.online,false);
    a.leave(); a.play(); a.leave(); await Promise.resolve(); opts[2].onView(view);
    assert.equal(a.online,false); assert.equal(left,3);
  } finally { delete navigator.onLine; delete globalThis.window; delete globalThis.document; }
});
