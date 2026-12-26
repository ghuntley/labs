import { clamp } from './art.js';
import { Scene } from './scene.js';
import { AudioFX } from './audio.js';
import { Rail, parts } from './rail.js';
import { createProgress, railLimit, read, storage } from '../../progress.js';
import { Ride } from './ride.js';
import { Controls } from './controls.js';
import { effects, timing } from './tuning.js';
import { initUI, refresh, show, hud, jobStep, fabrication, $ } from './ui.js';

const progress = createProgress('grind-the-rail');
const data = { ...structuredClone(progress.data), muted: read('grind-the-rail:audio') === true },
  sound = new AudioFX(data.muted),
  scene = new Scene();
let rail = new Rail(data.extensions),
  screen = 'title',
  ride = null,
  job = null,
  result = null;
let attempt = 0,
  time = 0,
  clock = 0,
  rideClockSec = 0,
  paint = true;
const controls = new Controls();
let consumeClick = false;
const pushKeys = ['Space', 'ArrowUp'];
const directions = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
const bindings = new Set([...pushKeys, ...Object.keys(directions), 'KeyR', 'KeyW', 'Escape', 'Enter', 'KeyM']);
const holding = () => controls.holding('work');
const nowSec = () => performance.now() / 1000;
// Integrate up to each input edge with the *old* controls. A release near
// the runway lip shouldn't be judged at the previous display refresh.
function syncRide(now) {
  if (screen !== 'play') return;
  ride.update(now - rideClockSec);
  rideClockSec = now;
  if (ride.over && !result) record();
}
function syncInput(event) {
  // A delayed event may predate the last draw; never rewind the simulation.
  syncRide(clamp(event.timeStamp / 1000, rideClockSec, nowSec()));
}
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
const motionKey = 'grind-the-rail:reducedMotion';
let reduceMotion = read(motionKey) === true;
function refreshMotion() {
  effects.reduced = motionQuery.matches || reduceMotion;
  $('game').dataset.reducedMotion = effects.reduced;
  const button = $('motion');
  button.disabled = motionQuery.matches;
  button.setAttribute('aria-pressed', effects.reduced);
  button.textContent = `Reduce motion & flashes: ${motionQuery.matches ? 'On (system)' : reduceMotion ? 'On' : 'Off'}`;
  paint = true;
}
motionQuery.addEventListener('change', refreshMotion);
function workshop() {
  const { pipe, best, wax, runway, extensions } = data;
  return { pipe, best, wax, runway, extensions };
}
function change(next) {
  controls.reset(next === 'play' ? ride : null);
  if (next === 'play') rideClockSec = nowSec();
  screen = next;
  paint = true;
  if (next !== 'fabrication') job = null;
  if (next !== 'paused' && next !== 'play' && next !== 'summary') ride = result = null;
  if (next === 'fabrication') progress.hold();
  else if (next !== 'play' && next !== 'paused') progress.menu();
  show(screen, data, rail, job, result);
  if (job) jobStep(job);
  if (screen === 'play') hud(ride);
}
function start() {
  result = null;
  progress.start(data.wax || data.runway || data.extensions.length ? 'built-v1' : 'starter-v1');
  ride = new Ride(rail, data, sound, ++attempt);
  change('play');
}
function pause() {
  if (ride.over) return;
  change('paused');
}
function record() {
  const ft = Math.floor(ride.ft),
    clear = ride.phase === 'clear';
  const reward = rail.rewards(ft, clear);
  result = { ft, clear, reward, record: ft > data.best };
  data.best = Math.max(data.best, ft);
  data.pipe += reward.total;
  progress.finish(ft, workshop());
}
function buy(id) {
  const part = parts[id];
  if (part.length && data.extensions.length >= railLimit) return;
  if (data.pipe < part.cost) {
    $('feedback').className = 'warn';
    $('feedback').textContent = `Grind for ${part.cost - data.pipe} more ft of Pipe.`;
    return;
  }
  if (!part.length) {
    if (data[id]) return;
    data.pipe -= part.cost;
    data[id] = true;
    progress.checkpoint(workshop());
    change('workshop');
    sound.chime();
    $('feedback').textContent = part.name + ' installed!';
    return;
  }
  job = { part, id, next: new Rail([...data.extensions, id]), phase: 'cut', progress: 0, age: 0 };
  change('fabrication');
}
function install() {
  if (job?.phase !== 'install') return;
  // No charge or persistence until the finished segment is bolted on.
  data.pipe -= job.part.cost;
  data.extensions.push(job.id);
  rail = job.next;
  progress.checkpoint(workshop());
  refresh(data, rail);
  job.phase = 'installed';
  job.age = 0;
  jobStep(job);
  sound.chime(true);
}
function work(dt) {
  job.age += dt;
  if (!holding() || !['cut', 'weld'].includes(job.phase)) return;
  job.progress += dt / (job.phase === 'cut' ? 1.38 : 1.62);
  if (job.progress >= 1) {
    job.progress = job.age = 0;
    job.phase = job.phase === 'cut' ? 'weld' : 'install';
    if (job.phase === 'install') controls.reset();
    sound.clank();
    jobStep(job);
  }
}
const actions = {
  home: () => change('title'),
  help: () => change('help'),
  workshop: () => change('workshop'),
  back: () => change('workshop'),
  pause,
  resume: () => change('play'),
  start,
  buy,
  install,
  motion: () => {
    reduceMotion = !reduceMotion;
    storage.set(motionKey, JSON.stringify(reduceMotion));
    refreshMotion();
  },
  sound: () => {
    data.muted = !data.muted;
    sound.mute(data.muted);
    storage.set('grind-the-rail:audio', JSON.stringify(data.muted));
    refresh(data, rail);
  },
};
const eventButton = (event) => event.composedPath().find((node) => node instanceof HTMLButtonElement);
document.addEventListener('click', (event) => {
  const button = eventButton(event);
  // iOS and Chromium may retarget a synthesized tap to the new button
  // underneath a completed hold, even with pointer capture.
  if (!button || button.disabled || (event.detail && consumeClick)) return;
  const { action, id } = button.dataset;
  if (actions[action]) {
    sound.unlock();
    actions[action](id);
    sound.tap();
    if (event.detail) button.blur();
  }
});

function down(event) {
  if (event.button !== 0) return;
  consumeClick = false;
  const button = eventButton(event);
  let mode;
  if (screen === 'fabrication' && (button?.dataset.action === 'hold' || event.target.id === 'bench')) {
    if (!['cut', 'weld'].includes(job.phase)) return;
    mode = 'work';
  } else if (screen === 'play' && !button) {
    syncInput(event);
    if (ride.over) return;
    mode = ride.phase === 'runway' && !controls.holding('push') ? 'push' : 'balance';
  } else return;
  event.preventDefault();
  consumeClick = true;
  sound.unlock();
  controls.press(event.pointerId, mode, event.clientX < scene.w / 2 ? -1 : 1, event.clientX);
  $('game').setPointerCapture(event.pointerId);
}
function move(event) {
  if (!controls.held.has(event.pointerId)) return;
  syncInput(event);
  controls.move(event.pointerId, event.clientX, scene.w);
}
function up(event) {
  if (!controls.held.has(event.pointerId)) return;
  syncInput(event);
  controls.release(event.pointerId, event.type !== 'pointerup');
}
document.addEventListener('pointerdown', down);
document.addEventListener('pointermove', move);
document.addEventListener('pointerup', up);
document.addEventListener('pointercancel', up);
document.addEventListener('lostpointercapture', up);
const game = $('game');
for (const type of ['contextmenu', 'gesturestart', 'gesturechange', 'gestureend', 'dblclick']) {
  game.addEventListener(type, (e) => e.preventDefault(), { passive: false });
}
// iOS can ignore the viewport lock. Keep single-finger card scrolling and
// synthesized button clicks, including taps on their nested SVG paths.
for (const type of ['touchstart', 'touchmove']) {
  game.addEventListener(type, (e) => {
    if (e.touches.length > 1 && (type === 'touchmove' || !eventButton(e))) e.preventDefault();
  }, { passive: false });
}
let lastTapSec = -Infinity;
game.addEventListener('touchend', (event) => {
  if (eventButton(event) || !event.composedPath().some((el) => el.id === 'hud' || el.id === 'bench')) return;
  const now = nowSec();
  if (now - lastTapSec <= timing.doubleTapSec) event.preventDefault();
  lastTapSec = now;
}, { passive: false });
window.addEventListener('keydown', (event) => {
  const code = event.code;
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const focused = eventButton(event);
  if (focused && focused.dataset.action !== 'hold' && (code === 'Enter' || code === 'Space')) return;
  if (!bindings.has(code)) return;
  event.preventDefault();
  if (event.repeat) return;
  syncInput(event);
  sound.unlock();
  if (code === 'KeyM') {
    actions.sound();
    return;
  }
  if (code === 'KeyR') {
    start();
    return;
  }
  if (code === 'KeyW') {
    change(screen === 'workshop' ? 'title' : 'workshop');
    return;
  }
  if (code === 'Escape') {
    if (screen === 'play') pause();
    else if (screen === 'paused') change('play');
    else change(screen === 'fabrication' ? 'workshop' : 'title');
    return;
  }
  if (code === 'Enter' || pushKeys.includes(code)) {
    if (screen === 'fabrication' && job.phase === 'install') {
      install();
      return;
    }
    if (screen === 'paused') {
      change('play');
      return;
    }
    if (['summary', 'title', 'help', 'workshop'].includes(screen) || job?.phase === 'installed') {
      start();
      if (code === 'Enter') return;
    }
    if (!pushKeys.includes(code)) return;
    if (screen === 'fabrication') controls.press(code, 'work');
    if (screen === 'play' && ride.phase === 'runway') controls.press(code, 'push');
  } else if (screen === 'play' && !ride.over) controls.press(code, 'balance', directions[code]);
});
window.addEventListener('keyup', (event) => {
  if (!controls.held.has(event.code)) return;
  syncInput(event);
  controls.release(event.code);
});
function interrupt() {
  controls.reset(screen === 'play' ? ride : null);
  clock = 0;
  if (screen === 'play' && ride.moving) pause();
}
window.addEventListener('blur', interrupt);
window.addEventListener('pagehide', interrupt);
window.addEventListener('pageshow', () => { clock = 0; });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    interrupt();
    sound.ctx?.suspend();
  } else if (sound.ctx) sound.unlock();
});
window.addEventListener('resize', () => {
  scene.resize();
  paint = true;
});

function frame() {
  const now = nowSec();
  const dt = clock ? clamp(now - clock, 0, timing.maxCatchUpSec) : 0;
  clock = now;
  time += dt;
  let mode = '',
    speed = 0;
  if (screen === 'play') {
    syncRide(now);
    mode = ride.phase;
    speed = ride.speed;
    scene.play(ride, time, dt);
    hud(ride);
    if (ride.finished) change('summary');
  } else {
    if (paint || (screen === 'title' && !effects.reduced)) {
      if (ride) scene.play(ride, time);
      else scene.title(time);
    }
    if (screen === 'fabrication') {
      work(dt);
      if (holding()) mode = job.phase;
      if (paint || holding() || job.age < 1.1 || job.phase !== 'installed') fabrication(job, holding(), time);
    }
  }
  paint = false;
  sound.update(mode, speed, time);
  requestAnimationFrame(frame);
}

Object.defineProperty(window, '__GRIND_GAME__', {
  get: () =>
    Object.freeze({
      screen,
      phase: job?.phase ?? ride?.phase ?? screen,
      distanceFt: ride?.ft ?? 0,
      pipeFt: data.pipe,
      railLengthFt: rail.length,
      balance: ride?.tilt ?? 0,
      speed: ride?.speed ?? 0,
      segmentsCount: rail.segments.length,
      runwayProgress: ride?.progress ?? 0,
      buildProgress: job?.progress ?? 0,
      bestFt: data.best,
      muted: data.muted,
      runway: data.runway,
      wax: data.wax,
    }),
});
initUI();
refreshMotion();
change('title');
requestAnimationFrame(frame);
progress.mount({
  hosts: [document.querySelector('.menu .best'), $('card-content')],
  boards: { 'starter-v1': 'Starter rail', 'built-v1': 'Built rail · any upgrade' },
  formatScore: n => `${n.toLocaleString()} ft`,
  describe: d => `${d.best} ft best · ${d.pipe} Pipe · ${d.extensions.length} extensions${d.wax ? ' · wax' : ''}${d.runway ? ' · runway' : ''}`,
  apply(d, reset) {
    if (reset && progress.localOnly) return location.reload();
    Object.assign(data, structuredClone(d));
    rail = new Rail(data.extensions);
    show(screen, data, rail, job, result);
  },
});
if (progress.localOnly) {
  $('oversize').hidden = false;
  $('oversize').onclick = () => progress.requestReset();
}
