import { T, JOB } from './tuning.js';
import {
  createGame,
  applyCell,
  setTool,
  leaseBomber,
  assign,
  cater,
  startSeason,
  resolveHr,
  offerAid,
  chaseInput,
  startChase,
  step,
  snapshot,
} from './rules.js';
import { layout, cellAt, draw } from './paint.js';
import { sound } from './audio.js';
import { live } from './live.js';

const $ = id => document.getElementById(id);
const root = document.body;
const canvas = $('map');
const ctx = canvas.getContext('2d');
const params = new URL(location.href).searchParams;
const trailer = params.get('trailer') === '1';
root.dataset.trailer = trailer ? '1' : '0';
const prefs = {
  mute: false,
  music: true,
  sfx: true,
  shake: 45,
  flash: 55,
  reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
};
const audio = trailer ? { mix() {}, cue() {} } : sound(prefs);
const box = { g: createGame({ seed: Number(params.get('seed')) || 2027 }) };
let g = box.g;
let view = layout(canvas);
let net;
let hidden = document.hidden;
let last = performance.now();
let stick = { x: 0, y: 0, id: null };
const keys = new Set();

function show(screen) {
  root.dataset.screen = screen;
  $('title').hidden = screen !== 'title';
  $('tools').hidden = screen !== 'play';
  $('crew').hidden = screen !== 'play';
  $('chaseHud').hidden = screen !== 'chase';
  $('hr').hidden = !g.hr;
  $('over').hidden = screen !== 'over';
}

function hud() {
  const s = snapshot(g);
  $('budget').textContent = String(g.budget);
  $('score').textContent = String(s.score);
  $('fire').textContent = String(s.hectares);
  $('fdr').textContent = T.fdrNames[g.fdr];
  $('wind').textContent = T.windNames[g.wind];
  $('day').textContent = g.phase === 'prep' ? 'Prep' : g.phase === 'over' ? 'Done' : String(g.day);
  $('toast').textContent = g.toastT > 0 ? g.toast : '';
  root.dataset.ready = 'true';
  root.dataset.phase = g.phase;
  root.dataset.budget = String(g.budget);
  root.dataset.score = String(s.score);
  root.dataset.fire = String(s.hectares);
  root.dataset.day = String(g.day);
  root.dataset.tool = g.tool;
  root.dataset.hr = g.hr ? 'true' : 'false';
  root.dataset.bombers = String(g.bombers.length);
  $('season').hidden = g.phase !== 'prep';
  if (g.hr) {
    $('hr').hidden = false;
    $('hrText').textContent = g.hr.text;
    $('hrChoices').replaceChildren(
      ...g.hr.choices.map((c, i) => {
        const b = document.createElement('button');
        b.textContent = c.label;
        b.onclick = () => {
          resolveHr(g, i);
          audio.cue('hr');
          hud();
        };
        return b;
      })
    );
  } else $('hr').hidden = true;
  if (g.chase?.done && !$('passed').hidden === false) {
    /* card handled on transition */
  }
  if (g.phase === 'over' && g.result) {
    $('result').textContent = `Towns standing ${g.result.towns}/4 · hectares burned ${g.result.burned} · busts ${g.result.busts} · score ${g.result.score}`;
    try {
      const best = Number(localStorage.getItem('fire-season.best-v1') || 0);
      if (g.result.score > best) localStorage.setItem('fire-season.best-v1', String(g.result.score));
    } catch { /* local best is optional */ }
  }
  const screen = g.phase === 'prep' || g.phase === 'season' ? 'play' : g.phase === 'chase' ? 'chase' : g.phase === 'over' ? 'over' : root.dataset.screen;
  if (root.dataset.screen !== 'title') show(screen);
  crew();
}

function crew() {
  $('crew').replaceChildren(
    ...g.crew.map(v => {
      const b = document.createElement('button');
      b.textContent = `${v.name.split(' ')[0]} · ${v.job} · ${Math.round(v.morale)}`;
      b.onclick = () => {
        const next = JOB[(JOB.indexOf(v.job) + 1) % JOB.length];
        assign(g, v.id, next);
        audio.cue('ui');
        hud();
      };
      return b;
    })
  );
}

function play() {
  if (root.dataset.screen !== 'title') return;
  show('play');
  audio.cue('ui');
  hud();
  attach();
}

function attach() {
  if (trailer || net) return;
  import('/sdk/labs.js')
    .then(({ createLabs }) => {
      net = live(createLabs({ game: 'fire-season' }), box, status => {
        root.dataset.live = String(status.live);
        root.dataset.players = String(status.players);
        $('live').textContent = status.live
          ? `${status.players} district${status.players === 1 ? '' : 's'} on the county wire`
          : 'Offline · AI neighbours minding the fence';
      });
    })
    .catch(() => {
      root.dataset.live = 'false';
    });
}

$('play').onclick = play;
$('retry').onclick = () => {
  g = box.g = createGame({ seed: (g.seed + 1) >>> 0 });
  show('play');
  audio.cue('ui');
  hud();
};
$('season').onclick = () => {
  startSeason(g);
  audio.cue('spark');
  hud();
};
$('lease').onclick = () => {
  audio.cue(leaseBomber(g) ? 'drop' : 'deny');
  hud();
};
$('aid').onclick = () => {
  if (offerAid(g)) net?.emitAid();
  audio.cue('ui');
  hud();
};
$('cater').onclick = () => {
  audio.cue(cater(g) ? 'ui' : 'deny');
  hud();
};
for (const b of document.querySelectorAll('#tools [data-tool]')) {
  b.onclick = () => {
    setTool(g, b.dataset.tool);
    for (const o of document.querySelectorAll('#tools [data-tool]')) o.classList.toggle('on', o === b);
    audio.cue('ui');
    hud();
  };
}
$('mute').onclick = () => {
  prefs.mute = !prefs.mute;
  $('mute').setAttribute('aria-pressed', String(prefs.mute));
  audio.mix();
};
$('settings').onclick = () => $('menu').showModal();
$('back').onclick = () => $('menu').close();
$('pause').onclick = () => {
  g.paused = !g.paused;
  $('pause').textContent = g.paused ? 'Resume' : 'Pause';
};
for (const id of ['music', 'sfx', 'reduced', 'shake', 'flash']) {
  $(id).oninput = () => {
    prefs[id] = $(id).type === 'range' ? +$(id).value : $(id).checked;
    if (prefs.reduced) prefs.shake = prefs.flash = 0;
    $('shake').value = prefs.shake;
    $('flash').value = prefs.flash;
    $('shake').disabled = prefs.reduced;
    $('flash').disabled = prefs.reduced;
    audio.mix();
  };
}

function pointer(e) {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId);
  if (g.phase === 'chase') return;
  const p = pointer(e);
  const cell = cellAt(view, p.x, p.y);
  if (!cell) return;
  const ok = applyCell(g, cell.x, cell.y);
  audio.cue(ok ? (g.tool === 'bomber' ? 'drop' : g.tool) : 'deny');
  hud();
  net?.publish();
});

const stickEl = $('stick');
stickEl.innerHTML = '<i></i>';
stickEl.addEventListener('pointerdown', e => {
  stick.id = e.pointerId;
  stickEl.setPointerCapture(e.pointerId);
  moveStick(e);
});
stickEl.addEventListener('pointermove', e => {
  if (stick.id === e.pointerId) moveStick(e);
});
function endStick(e) {
  if (stick.id !== e.pointerId) return;
  stick = { x: 0, y: 0, id: null };
  stickEl.querySelector('i').style.transform = '';
}
stickEl.addEventListener('pointerup', endStick);
stickEl.addEventListener('pointercancel', endStick);
function moveStick(e) {
  const r = stickEl.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width - 0.5;
  const y = (e.clientY - r.top) / r.height - 0.5;
  stick.x = Math.max(-1, Math.min(1, x * 2));
  stick.y = Math.max(-1, Math.min(1, y * 2));
  stickEl.querySelector('i').style.transform = `translate(${stick.x * 22}px, ${stick.y * 22}px)`;
}

window.addEventListener('keydown', e => {
  keys.add(e.code);
  if (e.code === 'KeyM') $('mute').click();
  if (e.code === 'Escape') {
    g.paused = !g.paused;
    $('pause').textContent = g.paused ? 'Resume' : 'Pause';
  }
  if (e.code === 'Digit1') document.querySelector('[data-tool="break"]').click();
  if (e.code === 'Digit2') document.querySelector('[data-tool="trail"]').click();
  if (e.code === 'Digit3') document.querySelector('[data-tool="burn"]').click();
  if (e.code === 'Digit4') document.querySelector('[data-tool="tanker"]').click();
  if (e.code === 'Digit5') document.querySelector('[data-tool="bomber"]').click();
  if (e.code === 'Enter' && g.phase === 'prep') $('season').click();
  if (root.dataset.screen === 'title' && (e.code === 'Enter' || e.code === 'Space')) play();
});
window.addEventListener('keyup', e => keys.delete(e.code));

function driveInput() {
  if (g.phase !== 'chase' || !g.chase) return;
  let throttle = stick.y * -1;
  let steer = stick.x;
  if (keys.has('KeyW') || keys.has('ArrowUp')) throttle = 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) throttle = -0.6;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) steer = -1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) steer = 1;
  if (trailer) {
    const c = g.chase;
    const ang = Math.atan2(c.ay - c.py, c.ax - c.px);
    let diff = ang - c.pang;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    throttle = 1;
    steer = Math.max(-1, Math.min(1, diff * 1.4));
  }
  chaseInput(g, throttle, steer);
}

let passedShown = false;
function tick(dt) {
  driveInput();
  const before = g.phase;
  const chaseWas = g.chase?.done;
  step(g, dt);
  if (g.phase === 'chase' && before !== 'chase') audio.cue('siren');
  if (g.chase?.done && !chaseWas) {
    audio.cue(g.chase.passed ? 'bust' : 'fail');
    $('passed').hidden = false;
    $('passedTitle').textContent = g.chase.passed ? 'MISSION PASSED' : 'MISSION FAILED';
    $('passedText').textContent = g.toast;
    passedShown = true;
    setTimeout(() => {
      $('passed').hidden = true;
    }, 2200);
  }
  if (g.phase === 'over' && before !== 'over') audio.cue('win');
  hud();
  net?.publish();
}

function frame(now) {
  if (!hidden && root.dataset.screen !== 'title') {
    let dt = Math.min(T.maxDtSec, (now - last) / 1000);
    while (dt > 0) {
      const slice = Math.min(T.stepSec, dt);
      tick(slice);
      dt -= slice;
    }
  } else if (root.dataset.screen === 'title') {
    draw(ctx, g, view, now / 1000, prefs);
  }
  last = now;
  if (root.dataset.screen !== 'title') draw(ctx, g, view, now / 1000, prefs);
  if (!trailer) requestAnimationFrame(frame);
}

window.addEventListener('resize', () => {
  view = layout(canvas);
});
document.addEventListener('visibilitychange', () => {
  hidden = document.hidden;
  last = performance.now();
  if (hidden) net?.leave();
  else net?.resume();
});

view = layout(canvas);
show('title');
hud();
draw(ctx, g, view, 0, prefs);

if (trailer) {
  root.dataset.screen = 'play';
  show('play');
  startSeason(g);
  leaseBomber(g);
  applyCell(g, 12, 11);
  window.__TRAILER__ = {
    step(dt = 1 / 60) {
      tick(dt);
      draw(ctx, g, view, g.time, { ...prefs, shake: 20, flash: 20 });
      return this.state();
    },
    state: () => snapshot(g),
    season: () => startSeason(g),
    chase: () => startChase(g),
    drop: (x = 14, y = 10) => {
      setTool(g, 'bomber');
      applyCell(g, x, y);
    },
    reset() {
      g = box.g = createGame({ seed: 2027 });
      startSeason(g);
      leaseBomber(g);
    },
  };
  window.__TRAILER__.reset();
} else {
  requestAnimationFrame(frame);
}

void passedShown;
