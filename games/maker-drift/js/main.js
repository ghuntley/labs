import { createProgress, lifecycle, storage } from '../../progress.js';
import { arena, tick, ROUND, STEP } from './arena.js';
import { Field, records } from './live.js';
import { Audio } from './audio.js';
import { controls } from './input.js';
import { $, clock, Hud, text } from './hud.js';

const progress = createProgress('maker-drift', records);
const audio = new Audio(storage.get('maker-drift.mute') !== 'yes');
const input = controls(command, () => audio.unlock());
const hud = new Hud();
let view, world, field, screen, last, lastSend, accumulated, reset, high = false;
let queued = false, stopped = false, banner;

function soundIcon() {
  $('sound').setAttribute('aria-pressed',String(audio.enabled));
  $('sound').querySelector('use').setAttribute('href',audio.enabled ? '#volume' : '#muted');
}
function record(data) { text('record',data.score ? `Best ${data.score} pts` : 'Live multiplayer'); }
function show(name) {
  screen = document.body.dataset.screen = name;
  for (const id of ['title','hud','paused','result']) $(id).hidden = id !== (name==='play'?'hud':name);
  $('camera').hidden = $('pause').hidden = name !== 'play';
  $('records').hidden = name !== 'title';
  input.clear(); last = 0;
  if (name !== 'play') { field?.leave(); audio.drive(null); }
  else { audio.unlock(); field?.play(world); }
  if (name === 'title' || name === 'result') { progress.menu(); record(progress.data); }
}
function event(type, w, other, points) {
  hud.event(world,type,w,other,points);
  if (type==='breach' || type==='down') view.fx.burst(w,1);
  else if (type==='land' || type==='spice') view.fx.burst(w,.38);
  if (w!==world.me) return;
  if (type==='spawn') reset = true;
  if (type==='down') input.clear();
  audio.hit(type);
}
function start() {
  if (!view) { queued = true; $('play').setAttribute('aria-busy','true'); return; }
  world = arena(event,Math.floor(Math.random()*4294967296));
  for (const p of view.fx.pool) p.life = 0;
  hud.reset(); accumulated = 0; lastSend = -Infinity; reset = true;
  progress.start('score-v1');
  show('play'); audio.hit('spawn');
  if (document.hidden) suspend();
}
function finish() {
  const w=world.me;
  const best = { score: Math.max(progress.data.score,w.score), streak: Math.max(progress.data.streak,w.best) };
  text('total',`${w.score} pts`);
  text('resultLabel',w.score>progress.data.score?'New best':'Ride complete');
  text('summary',`${w.kills} KO · ${w.harvest} spice · ${w.best} best streak`);
  text('best',`Personal best · ${best.score} pts`);
  progress.finish(w.score || null,best);
  show('result');
}
function command(id) {
  if (id==='close') return $('guide').close();
  if (document.querySelector('dialog[open]') || stopped) return;
  if (id==='sound') {
    audio.toggle(); storage.set('maker-drift.mute',audio.enabled?'no':'yes'); soundIcon();
  }
  if (id==='help' || id==='guidePlay') $('guide').showModal();
  if (id==='records' || id==='scores') {
    if ($('labs-open')) return $('labs-open').click();
    text('notice','Leaderboard unavailable. You can still ride.'); $('notice').hidden=false;
    clearTimeout(banner); banner=setTimeout(() => { $('notice').hidden=true; },2400);
  }
  if ((id==='play' && screen==='title') || (id==='again' && screen==='result')) start();
  if (id==='home' && screen==='result') show('title');
  if (id==='camera' && screen==='play') { high=!high; hud.next=0; }
  if (id==='ranking') { $('places').hidden=!$('places').hidden; hud.list=0; }
  if (id==='pause' && screen==='play') {
    text('split',`${clock(world.time)} left · ${world.me.score} pts`); show('paused');
  }
  if (id==='resume' && screen==='paused' && !document.hidden) show('play');
  if (id==='end' && screen==='paused') finish();
}
function suspend() {
  command('pause'); input.clear(); field?.leave(); audio.drive(null); last=0;
}
function frame(now) {
  if (screen==='title') {
    if (!last || now-last>(view.soft?164:33)) { view.poster(now/1000); last=now; }
    return;
  }
  if (screen!=='play') return;
  const dt = last ? Math.min(.4,(now-last)/1000) : 0;
  last = now;
  field?.sample(now);
  accumulated += dt;
  while (accumulated>=STEP) {
    const keys = input.keys, held = keys.dive;
    if (keys.tap) keys.dive=true;
    tick(world,keys);
    keys.tap=false; keys.dive=held && !world.me.dead;
    if (world.time>=ROUND) { finish(); return; }
    accumulated -= STEP;
  }
  if (now-lastSend>=100) { field?.send(); lastSend=now; }
  view.adapt(dt); view.draw(world,dt,high,reset); reset=false;
  audio.drive(world.me); hud.draw(world,view,high,dt);
}
function fail(err) {
  stopped=true; suspend();
  console.error(err);
  text('notice','WebGL 2 is required. Tap Ride now to reload.'); $('notice').hidden=false;
  show('title'); $('play').onclick=()=>location.reload();
}
async function init() {
  show('title'); soundIcon();
  const { View } = await import('./view.js');
  view = new View($('scene')); view.poster(0);
  $('scene').dataset.engine='webgl2'; $('play').removeAttribute('aria-busy');
  $('scene').addEventListener('webglcontextlost',e=>{ e.preventDefault(); suspend(); });
  $('scene').addEventListener('webglcontextrestored',()=>{ last=0; });
  lifecycle(suspend,()=>{last=0;});
  window.addEventListener('resize',()=>{
    view.resize(); last=0;
    if (screen==='paused' || screen==='result') view.draw(world,0,high,true);
  });
  function loop(now) {
    if (stopped) return;
    try { if (!document.hidden) frame(now); }
    catch (err) { fail(err); return; }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  if (queued) start();
  // Shared lazy SDK, local mirror, opt-in score publication and sync drawer.
  progress.mount({ hosts:[$('host')], boards:{'score-v1':'Best ride · points'}, describe:records.describe,
    apply:record, ready(client) {
      field=new Field(client,n=>hud.status(n));
      if (screen==='play') field.play(world);
    } });
}
init().catch(fail);
