import test from 'node:test';
import assert from 'node:assert/strict';
import { birdContact, corridor, obstruction, windAt } from '../../games/railwing/js/corridor.js';
import { approach, director, FLARE_HEIGHT, LENGTH, ready, retry, step, STEP, trim } from '../../games/railwing/js/flight.js';
import { instruction } from '../../games/railwing/js/hud.js';
import { T } from '../../games/railwing/js/art.js';
import { aircraft } from '../../games/railwing/js/aircraft.js';
import { freight } from '../../games/railwing/js/freight.js';
import { encode } from '../../games/railwing/js/network.js';
import { registry } from '../../services/realtime/registry.mjs';

function fly(f, seconds, controls = () => ({})) {
  const events = [];
  for (let tick=0; tick<Math.round(seconds/STEP); tick++) {
    step(f,controls(f));
    events.push(...f.effects.filter(e=>e.at===f.time));
    if (f.phase==='out') break;
  }
  return events;
}

test('the first glide always threads gold and skims the V, even joining at different migration phases',()=>{
  for (let i=0;i<42;i++) {
    const f=approach(0,0,i*2.713);
    assert.equal(instruction(f)[0],'Bird flock ahead');
    const cues=fly(f,5);
    assert.deepEqual(cues.map(e=>e.kind),['ring','flock','near']);
    assert.equal(cues.at(-1).points,150);
    assert.equal(f.combo,3);
    assert.equal(f.style,250);
    assert.equal(f.score,0,'approach points remain at risk until liftoff');
    assert.equal(f.encounters[0],'clear');
    assert.ok(!fly(f,2).some(e=>e.kind==='near'));
    assert.equal(f.phase,'roll');
  }
});

test('pass 2 leaves a flyable glide, flare and rollout across dispatcher phases',()=>{
  for (let i=0;i<48;i++) for (const control of [
    f=>({action:ready(f)}), f=>({throttle:trim(f),action:ready(f)}), ()=>({action:true}),
  ]) {
    const f=approach(1,1200,i*2.713);
    const {cargo,gantry,devils}=f.course;
    assert.equal(cargo.s,7*12); assert.equal(cargo.s+cargo.length,LENGTH);
    assert.equal(f.wind,windAt(f.course,f.x,f.s));
    assert.ok(Math.abs(devils[1].x)>5);
    const cues=fly(f,12,control);
    assert.equal(f.phase,'climb',`${i}: ${f.reason}`);
    assert.equal(cues.filter(e=>e.kind==='gantry').length,1);
    assert.ok(!cues.some(e=>e.kind==='strike'));
    assert.deepEqual(f.encounters,['clear','clear']);
    assert.ok(f.gates[0] && f.roll>=20 && f.s>gantry.s);
  }
});

test('drone and bridge cues account for descent; flare only engages inside the lit band',()=>{
  const f=approach(1);
  fly(f,1.7);
  assert.equal(instruction(f)[0],'Bird flock ahead','the glide already clears the drone');
  fly(f,1.9);
  assert.ok(f.h+2.62>f.course.gantry.bottom);
  assert.deepEqual(instruction(f),['Signal bridge','15 m · Hold low','good']);
  f.h=FLARE_HEIGHT+.1;
  step(f,{action:true}); assert.equal(f.flaring,false);
  f.h=FLARE_HEIGHT-.1;
  step(f,{action:true}); assert.equal(f.flaring,true);
});

test('a low centreline prop strike is fatal, even after a close call in the same flock',()=>{
  const f=approach(0,600), b=f.course.flocks[0].birds[4];
  Object.assign(f,{s:b.s-2,x:b.x,h:b.h-1.62,vx:0,bank:0,combo:3});
  f.encounters[0]='near';
  assert.equal(birdContact(f,b),'core');
  assert.equal(step(f),'out');
  assert.equal(f.reason,'Bird strike');
  assert.equal(f.impact,true);
  assert.equal(f.score,600);
  assert.equal(f.combo,1);
  assert.equal(f.encounters[0],'hit');
  assert.deepEqual(f.effects.map(e=>e.kind),['strike']);
  const height=f.h;
  step(f,{power:1});
  assert.ok(f.h<height,'engine-out impact animation continues');
});

test('glancing wing contact jolts the plane once; throttle and opposite stick recover a live pose',()=>{
  const f=approach(), b=f.course.flocks[0].birds[4];
  Object.assign(f,{s:b.s-.4,x:b.x-1.55,h:b.h-1.16,v:6.6,vx:0,bank:0,combo:4});
  assert.equal(birdContact(f,b),'strike');
  step(f);
  assert.equal(f.phase,'air');
  assert.ok(f.kick<0 && f.vx<0 && f.sputter>1);
  assert.equal(f.combo,1);
  assert.equal(instruction(f)[0],'Bird strike');
  assert.ok(registry.get('railwing').liveModes['strip-v1'].validate(encode(f,1)));
  const coasting=structuredClone(f);
  fly(coasting,.6);
  const recover=f=>({throttle:f.sputter?70:50,steer:f.x<-.3?.63:0,action:f.h<1});
  const events=fly(f,.6,recover);
  assert.ok(coasting.v<4 && f.v>coasting.v+2 && f.x>coasting.x);
  events.push(...fly(f,6,recover));
  assert.equal(f.sputter,0);
  assert.equal(f.phase,'roll');
  assert.ok(!events.some(e=>e.kind==='strike'||e.kind==='near'));
});

test('gate checks are one-shot, reward speed and precision and break a chain on a miss',()=>{
  const f=approach(), gate=f.course.rings[0];
  Object.assign(f,{s:gate.s-.02,h:gate.h-1.4,x:gate.x,v:10,combo:3});
  const wide=structuredClone(f); wide.x+=gate.radius;
  step(f); step(wide);
  assert.equal(f.style,125*3);
  assert.equal(f.combo,4);
  assert.equal(f.effects[0].kind,'speed');
  assert.equal(wide.style,0); assert.equal(wide.combo,1);
  f.s=gate.s-.02; step(f);
  assert.equal(f.style,375,'backtracking cannot farm a gate');
});

test('truss and uprights leave a low slot or clean overflight, not a path through steel',()=>{
  assert.equal(corridor(0,0).gantry,null);
  for (const [h,x,crash] of [[1,0,false],[5,0,true],[9,0,false],[1,5,true]]) {
    const f=approach(1);
    Object.assign(f,{h,x,s:f.course.gantry.s-.02,v:6.6,vx:0,bank:0});
    assert.equal(step(f),crash?'out':undefined);
    if (crash) assert.equal(f.reason,'Gantry strike');
    else assert.ok(f.effects.some(e=>e.kind==='gantry'));
  }
});

test('wind shear follows the dust core and opposite rudder counters lateral drift',()=>{
  const clock=2*Math.PI/.83-3.71, course=corridor(1,clock);
  const d=course.devils[0];
  assert.ok(Math.abs(d.x)<.01);
  assert.equal(windAt(course,d.x,d.s),course.breeze+d.push);
  assert.equal(windAt(course,27,d.s),course.breeze);
  assert.equal(windAt(corridor(0,clock),0,0),0);
  const f=approach(1,0,clock);
  Object.assign(f,{x:0,vx:0,s:d.s-2,v:6.6});
  const crab=structuredClone(f);
  fly(f,.17); fly(crab,.17,()=>({steer:-.4}));
  assert.ok(f.wind>.9 && f.x>0 && Math.abs(crab.x)<f.x);
  assert.notEqual(corridor(1,clock+.5).devils[0].x,d.x);
});

test('high cars shorten the strip and still collide during a late rotation',()=>{
  const f=approach(5), car=f.course.cargo;
  assert.ok(car.s<corridor(1,0).cargo.s);
  Object.assign(f,{phase:'roll',x:0,h:0,s:car.s-1.21,v:12,vx:0,roll:22,age:2});
  assert.ok(ready(f));
  assert.equal(step(f,{action:true}),'out');
  assert.equal(f.reason,'High car strike');
  const late=approach(5);
  Object.assign(late,{phase:'roll',x:0,h:0,s:car.s-3,v:12,vx:0,roll:22,age:2});
  assert.equal(step(late,{action:true}),'lift');
  assert.equal(late.course.leg,5);
  fly(late,.3);
  assert.equal(late.reason,'High car strike');
  assert.equal(obstruction({s:car.s+1,x:0,h:car.height+1,bank:0},late.course),undefined);
});

test('rendered tyres and departure paint meet the deck at each usable strip end',()=>{
  // Exercise the real transforms with the no-canvas texture fallback.
  globalThis.document={createElement:()=>({getContext:()=>null})};
  try {
    const scene=new T.Scene(), draw=freight(scene), plane=aircraft(scene);
    const train=scene.children[0], arrows=train.children.find(m=>m.isMesh);
    for (const leg of [0,1,2,0]) {
      const f=approach(leg);
      Object.assign(f,{s:18,h:0,x:0,pitch:.09});
      draw(f); plane.pose(f,0);
      const edge=arrows.localToWorld(new T.Vector3(0,.5,0));
      assert.equal(edge.z,f.s-(leg?84:LENGTH));
      const tyre=plane.root.localToWorld(new T.Vector3(-Math.sign(f.bank)*.983,0,-.73));
      assert.ok(Math.abs(edge.y)<1e-9 && Math.abs(tyre.y)<1e-9);
    }
  } finally { delete globalThis.document; }
});

test('banked clearances use only the overlapping wing and include the outer tyre',()=>{
  const course=corridor(1,0), {cargo,gantry}=course;
  for (const side of [-1,1]) {
    const car={s:cargo.s,x:side*3,h:2.5,bank:-side*.3};
    assert.equal(obstruction(car,course),'High car strike','raised tip clears but wing root clips');
    assert.equal(obstruction({...car,h:3},course),undefined);
    assert.equal(obstruction({...car,x:side*2.65,h:4},course),'High car strike');
    const arch={s:gantry.s,x:side*11,h:6.6,bank:-side*.3};
    assert.equal(obstruction(arch,course),undefined,'low wing is outside the truss');
    assert.equal(obstruction({...arch,bank:side*.3},course),'Gantry strike');
  }
});

test('a late pass 2 rotation into the stack is not a second clean pass',()=>{
  const f=approach(1,870);
  Object.assign(f,{phase:'roll',h:0,x:0,vx:0,v:12,roll:23,s:81,age:3,style:450});
  assert.equal(step(f,{action:true}),'lift');
  fly(f,.3);
  assert.equal(f.reason,'High car strike');
  assert.deepEqual([f.passes,f.score,f.award],[1,870,0]);
  assert.deepEqual(retry(f),approach(1,870));
});

test('timed flare, precision rollout and climb rings bank a combo into the next leg',()=>{
  const f=approach();
  const cues=fly(f,14,director);
  assert.deepEqual(cues.map(e=>e.kind),['ring','flock','near','skim','greaser','centerline','climb','speed']);
  assert.equal(f.phase,'climb');
  assert.equal(f.style,0); assert.equal(f.combo,5);
  assert.equal(f.score,f.award);
  assert.ok(f.score>cues.reduce((sum,e)=>sum+e.points,0));
  const bank=f.score;
  fly(f,1,director);
  assert.equal(f.course.leg,1); assert.equal(f.score,bank); assert.equal(f.combo,5);
  assert.ok(f.course.flocks.length>1 && f.course.devils.length && f.course.cargo);
});
