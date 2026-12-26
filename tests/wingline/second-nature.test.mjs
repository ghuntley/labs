import test from 'node:test';
import assert from 'node:assert/strict';
import { EXIT, GATES, PAD, STEP, pilot, step, touchdown, trim } from '../../games/wingline/js/flight.js';
import { FlightInput, stickAxes } from '../../games/wingline/js/input.js';
import { tuning } from '../../games/wingline/js/tuning.js';
import { View } from '../../games/wingline/js/view.js';
import { T } from '../../games/wingline/js/art.js';

const close=(value,expected)=>assert.ok(Math.abs(value-expected)<1e-9,`${value} != ${expected}`);
const flying=()=>({...pilot(),phase:'fly',s:80,h:trim(80),v:61});
const finalGate=()=>({...flying(),s:EXIT-.2,x:GATES.at(-1).x,h:GATES.at(-1).h,next:GATES.length-1});
function tap(input,atSec) {
  input.press(1,'pull',atSec);
  input.release(1);
}

test('round stick: quiet centre, fine control, no axis snapping or diagonal overspeed',()=>{
  const {deadZoneRatio:zone,responsePower}=tuning.stick;
  assert.deepEqual(stickAxes(0,0),[0,0]);
  assert.deepEqual(stickAxes(.6*(zone-.001),-.8*(zone-.001)),[0,0]);
  assert.ok(stickAxes(zone+.001,0)[0]>0);
  const radius=zone+(1-zone)/2;
  const [x,y]=stickAxes(.6*radius,-.8*radius);
  close(Math.hypot(x,y),.5**responsePower);
  close(Math.hypot(x,y),stickAxes(radius,0)[0]);
  close(x/y,-.75);
  assert.ok(stickAxes(.01,.8)[0]>0);
  close(Math.hypot(...stickAxes(3,-4)),1);
  assert.deepEqual(stickAxes(-1,0),[-1,0]);
});

test('newest bank and pitch win independently, then restore aliases and the live stick',()=>{
  const input=new FlightInput();
  input.stick(.6,.8);
  input.press('KeyA','left'); input.press('ArrowRight','right');
  input.press('KeyW','up'); input.press('KeyS','down');
  input.press(2,'boost');
  assert.deepEqual(input.sample('fly',0),{steer:1,pitch:-1,boost:true,pull:false});
  input.press('ArrowLeft','left');
  assert.equal(input.sample('fly',0).steer,-1);
  input.release('ArrowLeft'); input.release('KeyS');
  assert.deepEqual(input.sample('fly',0),{steer:1,pitch:1,boost:true,pull:false});
  input.release('ArrowRight');
  assert.equal(input.sample('fly',0).steer,-1);
  input.release('KeyA'); input.release('KeyW');
  close(input.sample('fly',0).steer,.6); close(input.sample('fly',0).pitch,.8);
});

test('a released chute tap opens only at gate 18, just inside but not outside the window',()=>{
  const {windowSec}=tuning.chuteBuffer;
  for(const ageSec of [windowSec-.001,windowSec,windowSec+.001]) {
    const p=finalGate(), input=new FlightInput();
    tap(input,1-ageSec);
    assert.equal(input.pullHeld,false);
    step(p,input.sample(p.phase,1));
    assert.equal(p.next,18);
    assert.equal(p.manual,ageSec<=windowSec);
    assert.equal(p.phase,p.manual?'chute':'fly');
    if(p.manual) {
      assert.equal(p.points,300);
      assert.equal(input.sample('chute',1+STEP).pull,false);
    }
  }
});

test('the newest tap replaces the old one; catch-up cannot deploy before the event',()=>{
  const input=new FlightInput(), p=finalGate();
  tap(input,0); tap(input,1);
  step(p,input.sample(p.phase,1-STEP));
  assert.equal(p.phase,'fly'); assert.ok(p.s>=EXIT);
  step(p,input.sample(p.phase,1));
  assert.equal(p.phase,'chute'); assert.ok(p.manual);
  // Even a fresh press released before a low-altitude step is not a held flare.
  p.h=15;
  tap(input,1+STEP); step(p,input.sample(p.phase,1+STEP));
  assert.equal(p.flare,false);
  input.press('Space','pull',1+STEP); step(p,input.sample(p.phase,2));
  assert.equal(p.flare,true);
  input.release('Space'); step(p,input.sample(p.phase,2+STEP));
  assert.equal(p.flare,false);
});

test('cancel removes only the cancelled pull, and holding past the buffer still deploys',()=>{
  const input=new FlightInput();
  input.press(1,'pull',0); input.release(1,true);
  assert.equal(input.sample('fly',STEP).pull,false);
  tap(input,0); input.press(2,'boost'); input.release(2,true);
  assert.equal(input.sample('fly',STEP).pull,true);
  input.press('Space','pull',1);
  const p=finalGate(); step(p,input.sample(p.phase,2));
  assert.equal(p.manual,true);
});

test('pause/resume and splashdown/retry clear pending, held and analog controls',()=>{
  for(const retry of [false,true]) {
    const input=new FlightInput(), p=finalGate();
    input.stick(.6,.8); input.press('KeyA','left'); input.press(2,'boost');
    input.press('Space','pull',0);
    if(!retry) input.release('Space');
    assert.equal(input.sample(p.phase,STEP).pull,true);
    if(retry) {
      // Wingline has no death timer: the terminal failure is a splashdown.
      p.phase='chute'; touchdown(p);
      assert.equal(p.landing,'Splashdown'); assert.equal(p.phase,'done');
    }
    input.clear(); // show() uses this for every screen change, including retry.
    const next=retry ? finalGate() : p;
    assert.deepEqual(input.sample(next.phase,.05),{steer:0,pitch:0,boost:false,pull:false});
    step(next,input.sample(next.phase,.05));
    assert.equal(next.phase,'fly'); assert.equal(next.manual,false);
    tap(input,.06); step(next,input.sample(next.phase,.07));
    assert.equal(next.manual,true);
  }
});

function advance(p,durationSec,input) {
  const end=p.time+durationSec;
  while(p.time<end-1e-9) step(p,input);
}

test('bank accelerates immediately, reaches full authority, then brakes or reverses faster',()=>{
  const b=tuning.bankResponse, p=flying();
  step(p,{steer:1}); assert.ok(p.x>0 && p.bank<0);
  advance(p,b.startSec-p.time-STEP,{steer:1});
  assert.ok(p.vx<b.flightSpeedMps);
  step(p,{steer:1}); close(p.vx,b.flightSpeedMps);
  const released={...p}, left={...p};
  advance(left,b.reverseSec,{steer:-1});
  advance(released,b.reverseSec);
  assert.ok(left.vx<0 && released.vx>0);
  advance(released,b.releaseSec-b.reverseSec);
  assert.ok(released.vx<=0 && !released.steering);
  advance(left,b.startSec,{steer:-1}); close(left.vx,-b.flightSpeedMps);
  const chute={...p,phase:'chute',s:PAD.s-80,x:PAD.x,vx:0,h:50,vy:-15};
  advance(chute,b.startSec,{steer:1});
  assert.ok(chute.vx>0 && chute.vx<b.canopySpeedMps);
  advance(chute,b.startSec*b.canopyTimeScaleRatio,{steer:1});
  close(chute.vx,b.canopySpeedMps-1.25); // crosswind still acts at full throw
});

// Batch the very same timed inputs into different render intervals. A press
// arriving late in a slow render interval must not gain or lose that interval.
function replay(hz,earlySec) {
  const p={...finalGate(),s:EXIT-61+.1}, input=new FlightInput();
  const pressSec=1-earlySec, endSec=1.1+STEP/2;
  let nowSec=0, elapsedSec=0, sent=false;
  while(nowSec<endSec) {
    const dt=Math.min(1/hz,endSec-nowSec);
    nowSec+=dt; elapsedSec+=dt;
    if(!sent && nowSec>=pressSec) { tap(input,pressSec); sent=true; }
    while(elapsedSec>=STEP) {
      elapsedSec-=STEP;
      const atSec=nowSec-elapsedSec;
      input.stick(atSec<.21 ? .7 : atSec<.41 ? -.7 : 0,0);
      step(p,input.sample(p.phase,atSec));
    }
  }
  return p;
}

test('30/60/144 Hz agree on the line, score and first legal deployment step',()=>{
  for(const delta of [-.001,.001]) {
    const lead=tuning.chuteBuffer.windowSec+delta;
    const baseline=replay(60,lead);
    assert.equal(baseline.manual,delta<0);
    for(const hz of [30,144]) assert.deepEqual(replay(hz,lead),baseline);
  }
});

function camera(p,reduced=false,hz=60) {
  const view=Object.create(View.prototype);
  view.camera=new T.PerspectiveCamera(); view.aim=0;
  for(let t=0;t<1-1e-9;t+=1/hz) view.chase(p,1/hz,false,reduced);
  const {position,rotation,fov}=view.camera;
  return {x:position.x,y:position.y,roll:rotation.z,pitch:rotation.x,fov};
}

test('clean passes and sustained tuck keep the horizon still; reduced motion removes kicks and zoom',()=>{
  const p={...flying(),time:1,bank:.55,pitch:-.3,vx:10};
  const base=camera(p), pass={...p,flash:1,tuck:1};
  assert.deepEqual(camera(pass),base);
  for(const hz of [30,144]) close(camera(pass,false,hz).pitch,base.pitch);
  assert.notEqual(camera({...pass,hit:1}).x,base.x);
  const calm=camera(p,true);
  assert.deepEqual(camera({...pass,hit:1,v:100},true),calm);
  close(calm.roll,0); close(calm.x,p.x);
});

test('render quality is reviewed by elapsed seconds, not the number of rendered images',()=>{
  const {qualityWindowSec,qualityDropRatio,qualityRecoveryRatio}=tuning.clock;
  for(const hz of [30,60,144]) {
    const view=Object.assign(Object.create(View.prototype),{sampleSec:0,slowSec:0,quality:.8,resize(){}});
    let elapsedSec=0;
    while(elapsedSec+1/hz<qualityWindowSec-.001) { view.adapt(1/hz); elapsedSec+=1/hz; }
    view.adapt(qualityWindowSec-.001-elapsedSec);
    close(view.quality,.8);
    view.adapt(.002);
    close(view.quality,.8+(hz===30 ? -qualityDropRatio : qualityRecoveryRatio));
  }
});

test('each switch can restore the original response without bypassing reduced motion',t=>{
  const patterns=[tuning.stick,tuning.newestDirection,tuning.chuteBuffer,tuning.bankResponse,tuning.steadyCamera];
  for(const pattern of patterns) pattern.enabled=false;
  t.after(()=>{for(const pattern of patterns) pattern.enabled=true;});
  assert.deepEqual(stickAxes(1,1),[1,1]);
  const input=new FlightInput();
  input.press('KeyA','left'); input.press('KeyD','right'); tap(input,0);
  assert.equal(input.sample('fly',STEP).steer,0);
  assert.equal(input.sample('fly',STEP).pull,true);
  assert.equal(input.sample('fly',.05).pull,false);
  const p=flying(); step(p,{steer:1});
  close(p.vx,tuning.bankResponse.flightSpeedMps*tuning.bankResponse.flightTrimRatePerSec*STEP);
  const pass={...p,flash:1,tuck:1,hit:1};
  assert.ok(camera(pass).fov>camera(p).fov);
  assert.deepEqual(camera(pass,true),camera(p,true));
});
