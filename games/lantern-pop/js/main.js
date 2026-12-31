import { T } from './tuning.js';
import { Play, Clock } from './play.js';
import { view, layout, point } from './view.js';
import { sound } from './audio.js';
import { live } from './live.js';

const $ = id => document.getElementById(id);
const root = document.body,
  game = $('game'),
  menu = $('menu');
const trailer = new URL(location.href).searchParams.get('trailer') === '1';
root.dataset.trailer = trailer;
const system = matchMedia('(prefers-reduced-motion: reduce)');
const prefs = { mute: false, music: true, sfx: true, shake: 50, flash: 70, reduced: system.matches };
const audio = sound(prefs),
  play = new Play(audio.cue),
  clock = new Clock();
const input = { touch: matchMedia('(pointer: coarse)').matches, drag: null, cancel: false };
let net,
  hidden = document.hidden,
  last = performance.now();
function mix() {
  $('mute').setAttribute('aria-pressed', prefs.mute);
  $('mute').setAttribute('aria-label', prefs.mute ? 'Unmute sound' : 'Mute sound');
  $('mute').title = prefs.mute ? 'Unmute (M)' : 'Mute (M)';
  $('mute')
    .querySelector('use')
    .setAttribute('href', prefs.mute ? '#silent' : '#volume');
  $('track').setAttribute('aria-pressed', prefs.music);
  root.dataset.reduced = prefs.reduced;
  for (const id of ['reduced', 'music', 'sfx']) $(id).checked = prefs[id];
  for (const id of ['shake', 'flash']) {
    $(id).value = prefs.reduced ? 0 : prefs[id];
    $(id).disabled = prefs.reduced;
  }
  audio.mix();
}
function mute() {
  prefs.mute = !prefs.mute;
  mix();
}
function unlock() {
  if (trailer) return;
  audio.unlock();
  root.dataset.audio = true;
}
for (const type of ['pointerdown', 'keydown', 'touchend'])
  window.addEventListener(type, unlock, { capture: true, passive: true });
$('mute').onclick = mute;
$('track').onclick = () => {
  prefs.music = !prefs.music;
  mix();
};
for (const id of ['music', 'sfx', 'reduced', 'shake', 'flash'])
  $(id).oninput = () => {
    prefs[id] = $(id).type === 'range' ? +$(id).value : $(id).checked;
    mix();
  };
system.onchange = () => {
  prefs.reduced = system.matches;
  mix();
};
mix();

const keys = new Map();
function stop() {
  if (input.drag && game.hasPointerCapture(input.drag.id)) game.releasePointerCapture(input.drag.id);
  keys.clear();
  input.cancel = false;
  input.drag = null;
  play.buffer = null;
}
function show(which, title) {
  stop();
  play.menu = true;
  for (const id of ['options', 'friends', 'instructions']) $(id).hidden = id !== which;
  $('heading').textContent = title;
  if (!menu.open) menu.showModal();
}
$('guide').onclick = $('help').onclick = () => show('instructions', 'How to play');
$('settings').onclick = () => show('options', 'Settings');
$('party').onclick = () => show('friends', 'River crew');
$('close').onclick = $('back').onclick = () => menu.close();
menu.onclose = () => {
  play.menu = false;
  document.activeElement?.blur();
};
$('retry').onclick = () => play.retry();

const onSwap = p =>
  (p.y >= T.cancelYpx && p.y < 760 && p.x > 3 && p.x < 404) || Math.hypot(p.x - 130, p.y - 636) < 76;
function aim(p) {
  if (p.y < T.cancelYpx) play.point(Math.atan2(p.x - T.muzzleXpx, T.muzzleYpx - p.y) * 1000);
}
game.addEventListener('pointerdown', e => {
  if (e.button === 2) {
    play.act('swap');
    return;
  }
  if (e.button !== 0 || play.menu) return;
  const p = point(e.clientX, e.clientY);
  if (input.drag) {
    if (onSwap(p)) play.act('swap');
    return;
  }
  input.touch = e.pointerType !== 'mouse';
  if (!play.mine || play.over) {
    audio.cue('no');
    return;
  }
  input.drag = { id: e.pointerId, swapping: onSwap(p), turn: play.world.turn, seat: play.me };
  game.setPointerCapture(e.pointerId);
  input.cancel = !input.drag.swapping && p.y >= T.cancelYpx;
  if (!input.drag.swapping) aim(p);
});
game.addEventListener('pointermove', e => {
  const p = point(e.clientX, e.clientY);
  if (!input.drag) {
    if (e.pointerType === 'mouse' && !onSwap(p)) aim(p);
    game.style.cursor = onSwap(p) ? 'pointer' : 'crosshair';
    return;
  }
  if (input.drag.id !== e.pointerId) return;
  if (p.y < T.cancelYpx - 46 || !onSwap(p)) input.drag.swapping = false;
  input.cancel = !input.drag.swapping && p.y >= T.cancelYpx;
  if (!input.drag.swapping) aim(p);
});
game.addEventListener('pointerup', e => {
  const drag = input.drag;
  if (drag?.id !== e.pointerId) return;
  const p = point(e.clientX, e.clientY);
  input.drag = null;
  input.cancel = false;
  if (!play.mine || play.world.turn !== drag.turn || play.me !== drag.seat) return;
  if (drag.swapping && onSwap(p)) play.act('swap');
  else if (p.y < T.cancelYpx) {
    aim(p);
    play.act('shoot');
  }
});
for (const type of ['pointercancel', 'lostpointercapture'])
  game.addEventListener(type, e => {
    if (input.drag?.id === e.pointerId) stop();
  });
const dir = { ArrowLeft: -1, KeyA: -1, KeyD: 1, ArrowRight: 1 };
let fine = false,
  angle = 0;
window.addEventListener('keydown', e => {
  if (e.ctrlKey || e.altKey || e.metaKey || menu.open) return;
  const key = e.code;
  if (e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible') && ['Space', 'Enter'].includes(key))
    return;
  if (![...Object.keys(dir), 'Enter', 'ArrowUp', 'Space', 'KeyS', 'Escape', 'KeyM', 'KeyR'].includes(key)) return;
  e.preventDefault();
  if (e.repeat) return;
  if (key === 'KeyM') return mute();
  if (key === 'Escape') return input.drag ? stop() : $('settings').click();
  if (play.over && (key === 'KeyR' || key === 'Enter')) return play.retry();
  if (key in dir) {
    if (!play.mine) return;
    fine = e.shiftKey;
    play.point(play.angle + dir[key] * (fine ? T.tapMrad / 4 : T.tapMrad));
    angle = play.angle;
    keys.set(key, dir[key]);
    return;
  }
  if (key === 'KeyR') return;
  play.act(['Space', 'KeyS'].includes(key) ? 'swap' : 'shoot');
});
window.addEventListener('keyup', e => {
  keys.delete(e.code);
  fine = e.shiftKey;
});
window.addEventListener('blur', stop);
function resize() {
  layout(trailer);
}
window.addEventListener('resize', resize);
resize();
const draw = view(play, prefs, input);
function step(dt) {
  if (keys.size) {
    angle += [...keys.values()].at(-1) * (fine ? T.fineMradPerSec : T.aimMradPerSec) * dt;
    play.point(angle);
    if (Math.abs(angle) >= T.angleLimitMrad) angle = play.angle;
  }
  play.step(dt);
}
function render(dt) {
  const fraction = clock.advance(dt, step);
  draw(net?.now() ?? Date.now(), fraction);
}
function loop(now) {
  if (!hidden) render((now - last) / 1000);
  last = now;
  requestAnimationFrame(loop);
}
function visibility(hide) {
  hidden = hide;
  stop();
  last = performance.now();
  if (hide) {
    net?.leave();
    audio.suspend();
    root.dataset.audio = false;
  } else net?.resume();
}
document.addEventListener('visibilitychange', () => visibility(document.hidden));
window.addEventListener('pageshow', () => visibility(document.hidden));
window.addEventListener('pagehide', e => {
  visibility(true);
  if (!e.persisted) net?.close();
});
render(0);
if (trailer) {
  window.__LANTERN__ = {
    step(dt = 1 / 60) {
      render(dt);
    },
    aim: a => play.point(a),
    shoot: () => play.act('shoot'),
    swap: () => play.act('swap'),
    state: () => ({ game: play.game, time: play.time, ready: play.ready }),
  };
} else {
  requestAnimationFrame(loop);
  import('/sdk/labs.js')
    .then(({ createLabs }) => {
      net = live(createLabs({ game: 'lantern-pop' }), play);
    })
    .catch(() => {});
}
