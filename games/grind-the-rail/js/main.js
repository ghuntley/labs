import { clamp } from './art.js';
import { Scene } from './scene.js';
import { AudioFX } from './audio.js';
import { Rail, parts } from './rail.js';
import { createProgress, railLimit, read, storage } from '../../progress.js';
import { Ride } from './ride.js';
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
  paint = true;
const keys = new Set();
let pointer = null,
  consumeClick = false;
const pushKeys = ['Space', 'ArrowUp'];
const holding = () => pointer?.mode === 'work' || pushKeys.some((code) => keys.has(code));
const steering = () => {
  if (pointer?.mode === 'balance') return pointer.value;
  const right = keys.has('ArrowRight') || keys.has('KeyD');
  const left = keys.has('ArrowLeft') || keys.has('KeyA');
  return Number(right) - Number(left);
};
function workshop() {
  const { pipe, best, wax, runway, extensions } = data;
  return { pipe, best, wax, runway, extensions };
}
function change(next) {
  keys.clear();
  pointer = null;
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
  ride.pushing = false;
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
    if (job.phase === 'install') {
      keys.clear();
      pointer = null;
    }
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
  sound: () => {
    data.muted = !data.muted;
    sound.mute(data.muted);
    storage.set('grind-the-rail:audio', JSON.stringify(data.muted));
    refresh(data, rail);
  },
};
document.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-action]');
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
  if (pointer || event.button !== 0 || !event.isPrimary) return;
  consumeClick = false;
  sound.unlock();
  const button = event.target.closest('button');
  let mode;
  if (screen === 'fabrication' && (button?.dataset.action === 'hold' || event.target.id === 'bench')) {
    if (!['cut', 'weld'].includes(job.phase)) return;
    mode = 'work';
  } else if (screen === 'play' && !button && !ride.over) {
    if (ride.phase === 'runway') {
      mode = 'push';
      ride.push();
    } else mode = 'balance';
  } else return;
  event.preventDefault();
  consumeClick = true;
  pointer = {
    id: event.pointerId,
    mode,
    start: event.clientX,
    value: event.clientX < scene.w / 2 ? -1 : 1,
    drag: false,
    age: 0,
  };
  $('game').setPointerCapture(event.pointerId);
}
function move(event) {
  if (pointer?.id !== event.pointerId || pointer.mode !== 'balance') return;
  const dx = event.clientX - pointer.start;
  if (Math.abs(dx) > 6) pointer.drag = true;
  if (pointer.drag) pointer.value = clamp(dx / Math.min(70, scene.w * 0.135), -1, 1);
}
function up(event) {
  if (pointer?.id !== event.pointerId) return;
  if (pointer.mode === 'push' && screen === 'play') ride.release();
  // Even a quick tap imparts a small but perceptible corrective impulse.
  if (pointer.mode === 'balance' && pointer.age < 0.08 && ride.phase === 'grind') {
    ride.velocity += pointer.value * (0.08 - pointer.age) * 8.5;
  }
  pointer = null;
}
document.addEventListener('pointerdown', down);
document.addEventListener('pointermove', move);
document.addEventListener('pointerup', up);
document.addEventListener('pointercancel', up);
document.addEventListener('lostpointercapture', up);
for (const type of ['contextmenu', 'gesturestart', 'gesturechange', 'gestureend', 'dblclick', 'touchmove']) {
  document.addEventListener(type, (e) => {
    if (type === 'touchmove' && e.touches.length === 1 && e.target.closest('.card')) return;
    e.preventDefault();
  }, { passive: false });
}
window.addEventListener('keydown', (event) => {
  const code = event.code;
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const focused = event.target.closest?.('button');
  if (focused && focused.dataset.action !== 'hold' && (code === 'Enter' || code === 'Space')) return;
  if (
    ![...pushKeys, 'ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD', 'KeyR', 'KeyW', 'Escape', 'Enter', 'KeyM'].includes(
      code
    )
  )
    return;
  event.preventDefault();
  if (event.repeat) return;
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
    if (screen === 'play' && pushKeys.includes(code)) ride.push();
  }
  keys.add(code);
});
window.addEventListener('keyup', (event) => {
  keys.delete(event.code);
  if (screen === 'play' && pushKeys.includes(event.code) && !holding()) ride.release();
});
function interrupt() {
  pointer = null;
  keys.clear();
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

function frame(now) {
  const dt = clock ? clamp((now - clock) * 0.001, 0, 0.08) : 0;
  clock = now;
  time += dt;
  let mode = '',
    speed = 0;
  if (pointer) pointer.age += dt;
  if (screen === 'play') {
    // Substep steering at up to 120 Hz; never simulate a tab's hidden time.
    const count = Math.max(1, Math.ceil(dt * 120));
    for (let i = 0; i < count; i++) ride.update(dt / count, steering());
    if (ride.over && !result) record();
    mode = ride.phase;
    speed = ride.speed;
    scene.play(ride, time);
    hud(ride);
    if (ride.finished) change('summary');
  } else {
    if (paint || screen === 'title') {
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
