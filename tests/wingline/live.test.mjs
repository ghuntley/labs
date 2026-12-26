import test from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import { pilot, step, canPull, late } from '../../games/wingline/js/flight.js';
import { encode, Field, Stream, records } from '../../games/wingline/js/live.js';
import { createProgress } from '../../games/progress.js';

const rules=registry.get('wingline'), mode=rules.liveModes['gulf-v1'];

test('closed centimetre poses and progression; retries require a new run number',()=>{
  assert.equal(mode.max,8);
  const a=encode(pilot(),1);
  const b={...a,phase:1,s:17500,h:114500,score:300,gates:1};
  const c={...b,phase:2,s:301400,h:8700,open:55,score:2400,gates:8};
  const d={...c,phase:3,s:329000,h:0,open:100,score:5400};
  assert.ok(mode.validate(a));assert.ok(mode.validate(b,a));assert.ok(mode.validate(c,b));assert.ok(mode.validate(d,c));
  for(const [x,y] of [[a,b],[b,c],[c,d],[a,d]]) assert.equal(mode.validate(x,y),false);
  assert.ok(mode.validate({...a,run:2},d));
  for(const delta of [{run:0},{run:1.1},{seat:2},{x:8501},{s:-1},{h:-1},{h:124000},{open:1},{tuck:101},{phase:4},
    {score:7},{gates:19},{pitch:-1101},{bank:851},{gates:'1'},{s:Infinity},{score:26850},{name:'user'}]) {
    assert.equal(mode.validate({...b,...delta}),false,JSON.stringify(delta));
  }
  for(const delta of [{s:301399},{h:8701},{score:80},{open:20},{gates:3},{tuck:1},{phase:3}]) {
    assert.equal(mode.validate({...c,...delta},c),false);
  }
  for(const bad of [null,[],{},false,'bad']) assert.equal(mode.validate(bad),false);
});

test('actual full flights always fit one validated motion packet, including high-speed deflections and final landing',()=>{
  let previous,seed=5;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  for(let run=1;run<=25;run++) {
    const p=pilot();let i=0, input={};
    do {
      if(run>1 && i%139===0) input={
        steer:run<5?(run%2?1:-1):random()*2-1,
        pitch:run<5?(run<4?1:-1):random()*2-1,boost:run<5||random()>.4,
      };
      input.pull=run%3===0 && canPull(p) && late(p);
      const state=encode(p,run);
      if(i%12===0||state.phase===3) {
        assert.ok(Buffer.byteLength(JSON.stringify(state))<=256);
        assert.ok(mode.validate(state,previous),`${JSON.stringify(previous)} to ${JSON.stringify(state)}`);
        previous=state;
      }
      if(p.phase==='done') break;
      step(p,input);i++;
    } while(i<14000);
    assert.equal(p.phase,'done');assert.equal(p.next,18);
  }
});

test('only bounded ten-point casual results and exact bests; one finalization per run',()=>{
  const board=rules.boards['score-v1'];
  for(const score of [10,300,26840]) assert.equal(board({score,stats:{}}),true);
  for(const score of [-1,0,123,'200',NaN,20.02,26850]) assert.equal(board({score,stats:{}}),false);
  for(const stats of [[],null,{x:1}]) assert.equal(board({score:150,stats}),false);
  const best={score:26840,streak:18};
  for(const validate of [records.valid,rules.slots.auto[1]]) {
    assert.ok(validate(best));assert.ok(validate(records.initial));
    for(const bad of [null,[],{},1,{...best,score:26850},{...best,score:5},{...best,mute:true},{...best,streak:19},{...best,streak:1.5}]) assert.equal(validate(bad),false);
  }
  const local=createProgress('wingline',records);
  local.start('score-v1');local.finish(best.score,best);local.finish(0,records.initial);
  assert.deepEqual(local.data,best);
});

test('delayed peer samples interpolate poses, ignore duplicate sequence, freeze on loss and cut on retry',()=>{
  const guest={name:'Swift',seatId:3}, stream=new Stream(guest), packet=encode(pilot(),1);
  assert.equal(stream.sample(100),undefined);
  stream.push({state:packet,seq:1},10);
  stream.push({state:{...packet,s:600,x:100,bank:400},seq:2},110);
  stream.push({state:packet,seq:2},112);
  const p=stream.sample(170);assert.equal(p.s,3);assert.equal(p.x,.5);assert.equal(p.bank,.2);assert.equal(p.seat,3);
  assert.equal(stream.sample(1000).s,6);
  stream.push({state:{...packet,run:2},seq:3},1010);
  assert.equal(stream.sample(1100).s,6);assert.equal(stream.sample(1121).s,0);
});

test('hot joins by seat, status loss, offline filtering, stale admission released on pause and terminal replacement',async t=>{
  const events={};
  globalThis.window={addEventListener:(name,cb)=>events[name]=cb};globalThis.document={hidden:false};
  t.after(()=>{delete globalThis.window;delete globalThis.document;});
  let calls=0,leaves=0,n,opts,accept;
  const handle={leave:()=>leaves++};
  const client={playerId:'a',onStatus:cb=>events.status=cb,joinLive(id,o){
    assert.equal(id,'gulf-v1');calls++;opts=o;return new Promise(resolve=>accept=resolve);
  }};
  const field=new Field(client,count=>n=count);
  const a={seatId:25,playerId:'a',online:true},b={seatId:34,playerId:'b',name:'Guest',state:encode(pilot(),1),online:true,seq:1};
  const pair={members:[a,b]};
  field.play();field.play();field.leave();opts.onView(pair);accept(handle);await Promise.resolve();
  assert.equal(n,0);assert.equal(leaves,1);assert.equal(calls,1);
  field.play();opts.onView(pair);accept(handle);await Promise.resolve();
  assert.equal(n,2);assert.equal(field.sample(300)[0].seat,34);
  opts.onView({members:[a,{...b,online:false}]});assert.equal(n,1);assert.equal(field.sample(400).length,0);
  opts.onView(pair);events.status('retrying');assert.equal(n,0);assert.equal(field.sample(500).length,0);
  opts.onView(pair);assert.equal(n,2);opts.onClose('replaced');events.online();
  assert.ok(field.stopped);assert.equal(n,0);assert.equal(calls,2);
});
