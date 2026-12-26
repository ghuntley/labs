import test from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import { arena, down, place, rider, tick, ROUND, STEP, point } from '../../games/maker-drift/js/arena.js';
import { WALL, clearance } from '../../games/maker-drift/js/desert.js';
import { Field, packet, pose, records, Stream } from '../../games/maker-drift/js/live.js';
import { createProgress } from '../../games/progress.js';

const rules=registry.get('maker-drift'), mode=rules.liveModes['erg-v2'];
const limit=WALL*10;
const photo=()=>packet(arena(),false,0);
const change=(s,i,value)=>{
  const p=s.p.slice(); p[i]=value; return {...s,p};
};

test('closed, bounded pose and both three-bot banks fit the 256-byte live limit',()=>{
  assert.equal(mode.max,8);
  const worst=[-3600,-3600,-3142,500,12,40,999999,9999,999999,9999,9999];
  const s={p:worst,g:1,b:[worst,worst,worst]};
  assert.ok(mode.validate(s)); assert.ok(Buffer.byteLength(JSON.stringify(s))<=256);
  for(const bad of [null,[],{...s,g:2},{...s,b:[...s.b,worst]},{...s,b:[null]},
    {...s,name:'nobody'},{...s,p:[...worst,0]},{...s,p:worst.slice(1)}]) assert.ok(!mode.validate(bad));
  for (const [i,max] of [limit,limit,3142,500,12,40,999999,9999,999999,9999,9999].entries()) {
    for (const n of [max+1,-max-1,1.5,'1',false,null,NaN]) assert.ok(!mode.validate(change(s,i,n)),`field ${i}`);
  }
  for (const flags of [1,2,3,6,9,10]) assert.ok(!mode.validate(change(s,4,flags)));
  assert.ok(!mode.validate(change(photo(),5,23)));
  assert.ok(!mode.validate(change(photo(),8,-8)));
  assert.ok(!mode.validate(change(photo(),4,1)));
});

test('the wire circle matches the Shield Wall for both humans and bots; cached worlds stay separate',()=>{
  const classic=rules.liveModes['erg-v1'];
  assert.ok(classic.validate(photo()));
  for (const sign of [-1,1]) for (const axis of [0,1]) {
    const edge=change(change(photo(),axis,sign*limit),1-axis,0);
    assert.ok(mode.validate({...edge,b:[edge.p]})); assert.ok(!classic.validate(edge));
    for (const bad of [change(edge,1-axis,1),change(edge,axis,sign*(limit+1))]) {
      assert.ok(!mode.validate(bad)); assert.ok(!mode.validate({...photo(),b:[bad.p]}));
    }
  }
});

test('only a newer life may change a verdict or shrink; counters and points do not rewind',()=>{
  const a=arena(), w=a.me;
  w.shield=0; w.length=35; w.score=300; w.rises=1;
  const before=packet(a,true,0);
  down(a,w,a.bots[0]);
  const dead=packet(a,true,1);
  assert.ok(mode.validate(dead,before));
  assert.ok(!mode.validate(change(dead,8,42),dead));
  assert.ok(!mode.validate(change(dead,9,2),dead));
  w.length=24; place(w,30,45,0);
  const alive=packet(a,false,0);
  assert.ok(mode.validate(alive,dead)); assert.ok(mode.validate(alive,before));
  assert.ok(!mode.validate(dead,alive));
  for (const i of [5,6,7,10]) assert.ok(!mode.validate(change(before,i,before.p[i]-1),before));
});

test('each sample from an entire round with air, cutoffs, dives and bot swaps conforms to the server',()=>{
  const a=arena(); a.me.seat=22; a.riders.pop();
  let prev, group=0;
  for(let i=0;i<ROUND/STEP;i++) {
    tick(a,{steer:Math.sin(i/144),surge:i%320<100,dive:i%490<61});
    if (i%6) continue;
    const next=packet(a,true,group);
    assert.ok(mode.validate(next,prev),`tick ${i} ${JSON.stringify(next)}`);
    assert.ok(JSON.stringify(next).length<=256);
    assert.equal(next.b.length,3); group^=1; prev=next;
  }
});

test('interpolation crosses north/south seam without spinning, freezes stale positions and clears teleport trails',()=>{
  const a=arena(), remote=rider('peer'), s=new Stream(remote);
  const p=pose(a.me); p[2]=3130; p[0]=0;
  s.push(p,100); s.sample(a,100);
  s.push([100,p[1],-3130,...p.slice(3)],200); s.sample(a,265);
  assert.ok(Math.abs(remote.yaw)>3.13); assert.equal(remote.x,5);
  s.sample(a,320); assert.equal(remote.x,10); assert.ok(point(remote,0).hot);
  s.sample(a,1500); assert.equal(remote.x,10);
  s.push([4600,...p.slice(1)],1900); s.sample(a,2110);
  assert.equal(remote.x,460); assert.ok(!point(remote,0).hot);
});

test('hot join baselines past cuts and breaches; duplicate verdicts, stale lives and departures never pay',()=>{
  let pulses=0;
  const a=arena(e=>{if (e==='breach') pulses++;}), w=a.me;
  w.seat=11;
  const peer=rider('rival'), s=new Stream(peer); peer.seat=12; a.riders.push(peer);
  const last=[120,130,0,0,0,28,500,1,11,0,2];
  const push=(p,t)=>{s.push(p,t);s.sample(a,t+120);};
  push(last,0); assert.equal(w.kills,0); assert.equal(pulses,0);
  push([...last.slice(0,10),3],180); assert.equal(pulses,1);
  const died=[120,130,0,0,1,28,500,2,11,0,3];
  push(died,350); push(died,500); assert.equal(w.kills,1); assert.equal(w.score,200);
  w.life++; push([120,130,0,0,1,28,500,3,11,0,3],650); assert.equal(w.kills,1);
  assert.equal(pulses,1);
});

test('a remote breach near the outer dunes is resolved only by the bot pilot and paid once on confirmation',()=>{
  const lead=arena(), peer=arena();
  const human=place(peer.me,420,20,0,0); human.seat=12; human.life=3;
  const victim=place(lead.bots[0],429,20,0,0), remote=rider('Peer'); remote.seat=human.seat;
  const sender=new Stream(remote), report=new Stream(peer.bots[0]);
  lead.riders=[lead.me,remote,victim]; peer.riders=[human,report.w];
  const sample=(time)=>{
    sender.push(pose(human),time); sender.sample(lead,time+120);
    const state=packet(lead,true,0); assert.ok(mode.validate(state));
    report.push(state.b[0],time); report.sample(peer,time+225);
  };
  sample(0); assert.equal(human.kills,0);
  human.rises++; sample(200); sample(400);
  assert.ok(victim.dead); assert.equal(victim.by,human.seat); assert.equal(victim.killerLife,3);
  assert.equal(human.kills,1); assert.equal(human.score,200); assert.equal(remote.kills,0);
});

test('handoff treats shield and dive bits as flags, not extra seconds of immunity or an instant rise',()=>{
  const a=arena(), b=a.bots[0], stream=new Stream(b);
  const p=pose(b); p[4]=10;
  stream.push(p,0); stream.sample(a,0);
  b.remote=false; tick(a,{steer:0});
  assert.ok(b.dive>0 && b.dive<.1 && b.shield<1); assert.equal(b.rises,0);
});

function environment(t) {
  globalThis.window={ addEventListener() {} }; globalThis.document={hidden:false};
  t.after(()=>{ delete globalThis.window; delete globalThis.document; });
}
test('all eight admission lanes are separated with a clear run towards the opening blows',t=>{
  environment(t);
  const members=Array.from({length:8},(_,i)=>({playerId:String(i),seatId:i+1,online:true}));
  const starts=[];
  for (const m of members) {
    const f=new Field({playerId:m.playerId,onStatus(){}},()=>{});
    f.world=arena(); f.receive({members},0);
    const w=f.world.me;
    for (const o of starts) assert.ok(Math.hypot(o.x-w.x,o.z-w.z)>=24);
    for (let d=0;d<65;d++) assert.ok(clearance(w.x+d*Math.sin(w.yaw),w.z-d*Math.cos(w.yaw))>10);
    const initial=[w.x,w.z,w.yaw];
    f.clear(); f.receive({members},100);
    assert.deepEqual([w.x,w.z,w.yaw],initial,'a quick rejoin must not apply the stagger twice');
    starts.push(w);
  }
});

test('two independent worlds receive human trails and the same six bots, then transfer pilot on leave',t=>{
  environment(t);
  const a=arena(), b=arena();
  const lead=new Field({playerId:'a',onStatus(){}},()=>{}), follow=new Field({playerId:'b',onStatus(){}},()=>{});
  lead.world=a; follow.world=b;
  const ma={playerId:'a',seatId:23,name:'First',online:true,seq:0}, mb={playerId:'b',seatId:35,name:'Other',online:true,seq:0};
  const view={members:[mb,ma]};
  lead.receive(view,0); follow.receive(view,0);
  assert.notEqual(a.me.x,b.me.x);
  for (let j=0;j<9;j++) {
    for(let i=0;i<6;i++) { tick(a,{steer:0});tick(b,{steer:0}); }
    ma.seq++; mb.seq++; ma.state=packet(a,true,j%2); mb.state=packet(b,false,0);
    lead.receive(view,100*j); follow.receive(view,100*j);
    lead.sample(100*j); follow.sample(100*j);
  }
  assert.equal(lead.online,2); assert.equal(follow.pilot,23);
  assert.equal(a.riders.length,8); assert.equal(b.riders.length,8);
  assert.ok(a.riders.slice(2).every(w=>!w.remote));
  assert.ok(b.riders.slice(2).every(w=>w.remote));
  assert.ok(point(a.riders[1],0).hot && point(b.riders[1],0).hot);
  assert.ok(Math.abs(a.bots[1].x-b.bots[1].x)<14);
  ma.online=false; follow.receive(view,1000);
  assert.equal(follow.online,1); assert.equal(follow.pilot,35); assert.equal(b.riders.length,8);
  assert.ok(b.riders.every(w=>!w.remote)); assert.equal(b.me.kills,0);
  lead.clear(); assert.equal(lead.online,0); assert.equal(a.riders.length,8);
});

test('late admission releases the seat; terminal replacement stops retries and leaves local gameplay intact',async t=>{
  environment(t);
  let pending, opts, joins=0, leaves=0;
  const client={onStatus(){},joinLive(mode,callbacks){
    assert.equal(mode,'erg-v2'); opts=callbacks; joins++;
    return new Promise(resolve=>{pending=resolve;});
  }};
  const a=arena(), f=new Field(client,()=>{});
  const handle={leave(){leaves++;}};
  f.play(a); f.leave(); f.play(a); assert.equal(joins,1);
  pending(handle); await new Promise(resolve=>setImmediate(resolve));
  assert.equal(leaves,1); assert.equal(joins,2);
  pending(handle); await new Promise(resolve=>setImmediate(resolve));
  opts.onClose('replaced'); f.play(a); assert.equal(joins,2);
  tick(a,{steer:0}); assert.ok(a.me.distance>0); assert.equal(a.riders.length,8);
});

test('one casual score per finished ride; closed identical local/auto slot and board bounds',()=>{
  const max={score:999999,streak:999};
  for (const validate of [records.valid,rules.slots.auto[1]]) {
    assert.ok(validate(records.initial)); assert.ok(validate(max));
    for (const bad of [null,[],{}, {score:1}, {...max,score:1e6},{...max,streak:1000},
      {...max,streak:-1},{...max,score:2.5},{...max,score:'2'},{...max,muted:true}]) assert.ok(!validate(bad));
  }
  const accepts=rules.boards['score-v1'];
  for(const score of [0,25,999999]) assert.ok(accepts({score,stats:{}}));
  for(const score of [-1,Infinity,'1',.25,1e6]) assert.ok(!accepts({score,stats:{}}));
  assert.ok(!accepts({score:1,stats:{name:'x'}}));
  const p=createProgress('maker-drift',records);
  p.start('score-v1'); p.finish(25,{score:25,streak:0}); p.finish(99,max);
  assert.equal(p.data.score,25);
});
