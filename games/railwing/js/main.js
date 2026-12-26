import { approach, CAMS, clamp, clearActions, retry, soloSpeed, STEP, step } from './flight.js';
import { createView, hero } from './view.js';
import { el, text, points, instruments, presence, showResult } from './hud.js';
import { controls } from './input.js';
import { Cockpit } from './audio.js';
import { FlightRoom, formation, wingmen, distantWingmen } from './network.js';
import { trailer } from './trailer.js';
import { tuning } from './tuning.js';

export function init(film, unavailable) {
  const canvas=el('scene'), view=createView(canvas,film);
  if (film) {
    window.__TRAILER__=trailer(view);
    return;
  }
  let room, progress, storage, solo=false, screen, last, stopped=false, run=0;
  let f, train, cam, accumulator, elapsed, lastSent, cameraUntil, startScore;
  const audio=new Cockpit(), input=controls(press,()=>audio.unlock(),()=>{ if (f) clearActions(f); });
  const motionQuery=matchMedia('(prefers-reduced-motion: reduce)');
  let reduceByChoice=false, reduced=false;
  function updateMotion() {
    const forced=motionQuery.matches || !tuning.motion.enabled;
    reduced=forced || reduceByChoice;
    document.body.dataset.motion=reduced?'reduced':'full';
    el('motion').disabled=forced;
    el('motion').setAttribute('aria-pressed',String(reduced));
    text('motionState',forced?'On (system)':reduced?'On':'Off');
    if (reduced) for (const id of ['callout','bonus']) el(id).getAnimations?.().forEach(a=>a.cancel());
    if (screen!=='play') last=0;
  }
  motionQuery.addEventListener('change',updateMotion);
  updateMotion();
  let record={best:0,chain:0};
  const optional=fn=>{ try { return fn(); } catch { /* Offline play is independent of Labs. */ } };
  function updateRecord(data) {
    record=data; el('record').hidden=!data.best; text('best',points(data.best));
  }
  function checkpoint() {
    if (f.score<=record.best && f.passes<=record.chain) return;
    updateRecord({ best:Math.max(record.best,f.score),chain:Math.max(record.chain,f.passes) });
    optional(()=>progress?.checkpoint(record));
  }
  function attach(module) {
    if (stopped) return;
    storage=module.storage;
    reduceByChoice ||= storage.get('railwing.reducedMotion')==='yes'; updateMotion();
    audio.enabled=storage.get('railwing.muted')!=='yes'; soundIcon();
    progress=module.createProgress('railwing');
    if (screen!=='title') progress.hold();
    updateRecord(progress.data);
    progress.mount({hosts:[el('host')],boards:{'score-v1':'Touch & Go'},
      describe:module.formats.railwing.describe,apply:updateRecord,
      formatScore:n=>`${points(n)} pts`,ready:client=>{
        room=new FlightRoom(client);
        if (screen==='play' && !solo) room.play();
      },
    });
  }
  function soundIcon() {
    el('sound').setAttribute('aria-pressed',String(audio.enabled));
    el('sound').querySelector('use').setAttribute('href',audio.enabled?'#audio':'#muted');
  }
  function show(next) {
    for (const id of ['title','hud','result','paused']) el(id).hidden=id!==(next==='play'?'hud':next);
    screen=document.body.dataset.screen=next;
    input.clear(); last=0;
    el('notice').hidden=true;
    if (next!=='play') {
      optional(()=>room?.leave()); audio.mute();
    }
  }
  function resume() {
    show('play'); audio.unlock();
    if (document.hidden) return pause();
    draw(performance.now(),0);
    if (!solo) optional(()=>room?.play());
  }
  function resetApproach() {
    input.clear(); cam=0; cameraUntil=0; lastSent=-Infinity;
  }
  function start(repeat) {
    run++; elapsed=accumulator=0; resetApproach();
    const clock=optional(()=>room?.clock());
    f=repeat ? retry(f,clock) : approach();
    startScore=f.score;
    train=optional(()=>room?.train(clock)) ?? {distance:0,speed:soloSpeed(f.course.leg)};
    optional(()=>progress?.start('score-v1'));
    resume();
  }
  function pause() {
    if (screen!=='play') return;
    show('paused');
    text('pauseStats',`${f.passes} clean passes · ${points(f.score)} points`);
  }
  function finish() {
    if (screen!=='play' && screen!=='paused') return;
    show('result'); checkpoint();
    showResult(f,record.best);
    // A failed retry must not publish the preceding run's bank again.
    optional(()=>progress?.finish(f.score>startScore ? f.score : null));
  }
  function press(button) {
    const id=typeof button==='string'?button:button.id;
    if (button.classList?.contains('close')) return button.closest('dialog').close();
    if (id==='gotIt') return el('helpSheet').close();
    if (id==='mode') {
      el('solo').setAttribute('aria-pressed',String(solo));
      el('multi').setAttribute('aria-pressed',String(!solo));
      return el('modes').showModal();
    }
    if (id==='solo'||id==='multi') {
      solo=id==='solo'; text('modeName',solo?'Solo':'Multiplayer');
      el('mode').querySelector('use').setAttribute('href',solo?'#plane':'#people');
      return el('modes').close();
    }
    if (id==='motion') {
      reduceByChoice=!reduceByChoice; updateMotion();
      storage?.set('railwing.reducedMotion',reduceByChoice?'yes':'no');
    }
    if (id==='sound') {
      audio.enabled=!audio.enabled;
      if (audio.enabled) audio.unlock(); else audio.mute();
      soundIcon(); storage?.set('railwing.muted',audio.enabled?'no':'yes');
    }
    if (id==='help'||id==='guide') return el('helpSheet').showModal();
    if (id==='ranking'||id==='boards') {
      if (el('labs-open')) return el('labs-open').click();
      text('notice','Leaderboard unavailable · Try again later'); el('notice').hidden=false;
      setTimeout(()=>{el('notice').hidden=true;},2400);
    }
    if (id==='play') start(false);
    if (id==='restart'||id==='again') start(id==='restart'||!!f.reason);
    if (id==='pause') pause();
    if (id==='resume'&&screen==='paused') resume();
    if (id==='bank') finish();
    if (id==='home'||id==='quit') { show('title'); optional(()=>progress?.menu()); }
    if (id==='camera'&&screen==='play') {
      cam=(cam+1)%CAMS.length; cameraUntil=elapsed+1.24;
    }
  }
  function draw(now,dt) {
    const live=optional(()=>room?.field(now)) ?? [];
    const same=live.filter(p=>p.leg===f.course.leg);
    const rivals=same.length ? same : formation(f,elapsed,canvas.width<canvas.height?distantWingmen:wingmen);
    const labels=view.draw(f,CAMS[cam],elapsed,train.distance,rivals,dt,reduced);
    instruments(f,train,CAMS[cam],reduced); presence(f,room,rivals,labels,live);
    el('cameraName').hidden=elapsed>=cameraUntil;
  }
  function frame(now) {
    // A GPU stall must not spend half the landing window on one old input.
    const dt=last?clamp((now-last)*.001,0,.15):0;
    if (screen==='title') {
      if (!last || (!reduced && dt>=1/30 && !document.querySelector('dialog[open]'))) {
        last=now;
        const t=reduced?0:now*.001;
        view.draw(hero(t),'hero',t,t*27);
      }
      return;
    }
    if (screen!=='play') {
      if (!last) { last=now; draw(now,0); }
      return;
    }
    last=now;
    accumulator+=dt;
    // Sample the room only once. Back-date substeps from this same instant
    // so the view never shows a different flock from the collision test.
    const clock=optional(()=>room?.clock());
    while (accumulator>=STEP) {
      accumulator-=STEP;
      const event=step(f,input.read(),STEP,clock==null?undefined:Math.max(0,clock-accumulator));
      for (const fx of f.effects) if (fx.at===f.time) audio.hit(fx.kind);
      if (event) audio.hit(event);
      // A late rotation can still clip the stack during climb-out.
      if (event==='next'||(event==='lift'&&!f.course.cargo)) checkpoint();
      if (event==='next') resetApproach();
      if (f.phase==='out' && (!f.impact||f.age>=.94)) return finish();
      elapsed+=STEP;
      if (clock==null) {
        train.speed=soloSpeed(f.course.leg);
        train.distance+=train.speed*STEP;
      }
    }
    train=optional(()=>room?.train(clock)) ?? train;
    if (f.phase!=='out' && now-lastSent>=100) {
      lastSent=now;
      optional(()=>room?.send(f,run));
    }
    audio.update(f,train);
    draw(now,dt);
  }
  function fail(err) {
    if (stopped) return;
    stopped=true; pause(); unavailable(err);
  }
  function loop(now) {
    if (stopped) return;
    try { if (!document.hidden) frame(now); }
    catch (err) { fail(err); return; }
    requestAnimationFrame(loop);
  }
  window.addEventListener('pagehide',event=>{
    pause();
    if (!event.persisted) { stopped=true; view.dispose(); }
  });
  const resetClock=()=>{last=0;};
  window.addEventListener('resize',resetClock);
  window.addEventListener('pageshow',resetClock);
  document.addEventListener('visibilitychange',()=>document.hidden?pause():resetClock());
  canvas.addEventListener('webglcontextlost',()=>fail(Error('WebGL context lost')));
  show('title'); frame(performance.now()); canvas.dataset.engine='webgl2';
  requestAnimationFrame(loop);
  import('../../progress.js').then(attach).catch(()=>{});
  return press;
}
