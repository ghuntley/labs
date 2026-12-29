import { Sound } from './audio.js';
import { NightShift } from './live.js';
import { Night, cues } from './night.js';
import { T } from './tuning.js';
import { View } from './view.js';

const $ = id => document.getElementById(id);
function text(id, s) {
  if ($(id).textContent !== String(s)) $(id).textContent = s;
}
function load(key) {
  try { return JSON.parse(localStorage.getItem(`one-more-hug.${key}`)); } catch { return null; }
}
function save(key, data) {
  try { localStorage.setItem(`one-more-hug.${key}`, JSON.stringify(data)); } catch { /* Memory only. */ }
}
const prefs = { audio: true, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  shake: .5, flash: .55, toggle: false, slow: false, online: true };
const saved = load('settings-v1');
const record = load('best-v1');
let best = Number.isInteger(record) && record >= 0 && record <= cues.length ? record : 0;
const view = new View(), sound = new Sound();
const fine = matchMedia('(pointer: fine)');
const held = new Set(), pad = $('pad');
let screen, game, run = 0, last, extra = 0, clock = 0, sendAt = 0;
let shift, loading, closed = false;

function configure(changed = true) {
  $('sound').querySelector('use').setAttribute('href', prefs.audio ? '#sound-icon' : '#mute-icon');
  $('sound').setAttribute('aria-label', prefs.audio ? 'Mute' : 'Unmute');
  $('shake').disabled = $('flash').disabled = prefs.reduced;
  document.body.classList.toggle('still', prefs.reduced);
  if (changed) {
    if (prefs.audio) sound.unlock(); else sound.suspend();
    save('settings-v1', prefs);
  }
}
for (const id in prefs) {
  const el = $(id), flag = el.type === 'checkbox';
  if (flag ? typeof saved?.[id] === 'boolean' : Number.isFinite(saved?.[id]) && saved[id] >= 0 && saved[id] <= 1) prefs[id] = saved[id];
  if (flag) el.checked = prefs[id]; else el.value = prefs[id] * 100;
  el.oninput = () => { prefs[id] = flag ? el.checked : el.valueAsNumber / 100; configure(); };
}
$('sound').onclick = () => {
  prefs.audio = $('audio').checked = !prefs.audio;
  configure();
  if (prefs.audio) sound.play('menu');
};
function unlock() { if (prefs.audio) sound.unlock(); }
for (const type of ['pointerdown', 'touchend', 'keydown']) document.addEventListener(type, unlock, { capture: true, passive: true });

function online(joined, peers, gift) {
  text('live', joined ? `${peers.size + 1} live` : 'Solo');
  if (!joined) game.spare = false;
  if (gift && screen === 'play') game.spare = true;
  // Small anonymous crib indicators: a heart replaces the star during a hug.
  const icons = [...peers.values()].map(s => `${s?.hugging ? '♥' : '★'}${s?.stars ?? 0}`);
  if ($('peers').textContent !== icons.join('')) $('peers').replaceChildren(...icons.map(s => {
    const el = document.createElement('span'); el.textContent = s; return el;
  }));
}
async function connect() {
  if (!prefs.online || loading || screen !== 'play' || closed) return;
  if (!shift) {
    loading = true;
    try {
      const { createLabs } = await import('/sdk/labs.js');
      if (!closed) shift = new NightShift(createLabs({ game: 'one-more-hug' }), online);
    } catch { /* No SDK: keep playing locally. */ }
    finally { loading = false; }
  }
  if (screen === 'play' && prefs.online) shift?.play();
}
function feedback(kind, grade) {
  view.event(game, prefs, kind, grade);
  if (prefs.audio) sound.play(kind, grade, game.streak);
  if (grade || kind === 'reach' || kind === 'letgo') shift?.send(game, run);
}
function clearInput() {
  for (const id of held) if (typeof id === 'number' && pad.hasPointerCapture(id)) pad.releasePointerCapture(id);
  held.clear();
  game.cancel();
  pad.setAttribute('aria-pressed', 'false');
}
function show(next) {
  screen = document.body.dataset.screen = next;
  const playing = next === 'play' || next === 'paused';
  last = undefined; extra = 0;
  $('hud').hidden = $('stats').hidden = !playing;
  $('title').hidden = next !== 'title';
  $('result').hidden = next !== 'result';
  $('camera').hidden = $('settings').hidden = $('help').hidden = playing;
  $('pause').hidden = !playing;
  if (next !== 'paused') $('paused').close();
  if (next !== 'play') shift?.leave();
  if (next === 'play') {
    game.paused = false;
    sendAt = 0;
    connect();
  }
  if (prefs.audio && next !== 'result') sound.play('menu');
  view.resize();
  draw();
}
function fresh(next) {
  if (game) clearInput();
  game = new Night(feedback);
  view.reset();
  if (next === 'play') run++;
  show(next);
  if (document.hidden) pause();
}
function finish() {
  clearInput();
  const improved = game.stars > best;
  if (improved) { best = game.stars; save('best-v1', best); }
  text('total', `${game.stars} / ${cues.length}`);
  text('perfect', `${game.perfect} perfect`);
  text('best', `${improved ? 'New best!' : `Best: ${best}`}  ·  ${game.saved ? `${game.saved} shared` : game.kiss ? 'One goodnight kiss' : 'Still wide awake'}`);
  show('result');
}
function pause() {
  if (screen !== 'play') return;
  clearInput();
  game.pause();
  text('reminder', `${game.stars} / ${cues.length} stars · ${prompt()}`);
  show('paused');
  $('paused').showModal();
}
function resume() { if (!document.hidden) show('play'); }
const retry = () => fresh('play');
$('retry').onclick = $('restart').onclick = $('play').onclick = retry;
$('quit').onclick = $('home').onclick = () => fresh('title');
$('pause').onclick = pause;
$('resume').onclick = resume;
$('paused').oncancel = e => { e.preventDefault(); resume(); };
$('settings').onclick = $('options').onclick = () => $('prefs').showModal();
$('help').onclick = $('guide').onclick = () => $('manual').showModal();
for (const el of document.querySelectorAll('.close')) el.onclick = () => el.closest('dialog').close();

function down(id) {
  if (screen !== 'play' || held.has(id) || document.hidden) return;
  held.add(id);
  if (held.size > 1) return;
  pad.setAttribute('aria-pressed', 'true');
  if (prefs.toggle && game.hugging) game.lift(); else game.press();
}
function up(id, cancel = false) {
  if (!held.delete(id) || held.size) return;
  pad.setAttribute('aria-pressed', 'false');
  if (cancel) game.cancel(); else if (!prefs.toggle) game.lift();
}
pad.addEventListener('pointerdown', e => {
  if (e.button !== 0 || screen !== 'play') return;
  pad.setPointerCapture(e.pointerId);
  down(e.pointerId);
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(type, e => up(e.pointerId, type !== 'pointerup'));
pad.addEventListener('click', e => { if (!e.detail) { down('assist'); up('assist'); } });
window.addEventListener('keyup', e => up(e.code));
window.addEventListener('keydown', e => {
  if (document.hidden || e.metaKey || e.ctrlKey || e.altKey || $('prefs').open || $('manual').open) return;
  const code = e.code;
  if (['Space', 'Enter'].includes(code) && e.composedPath().some(n => n !== pad && n.matches?.('button:focus-visible'))) return;
  if (!['KeyF', 'Space', 'Enter', 'KeyM', 'KeyP', 'Escape', 'KeyR'].includes(code)) return;
  e.preventDefault();
  if (e.repeat) return;
  if (code === 'KeyM') $('sound').click();
  else if (code === 'KeyR') retry();
  else if (code === 'KeyP' || code === 'Escape') screen === 'paused' ? resume() : pause();
  else if (screen === 'paused') resume();
  else if (screen !== 'play') retry();
  else down(code);
});

function prompt() {
  if (!prefs.toggle) return game.prompt;
  if (game.hugging) return game.releaseReady ? 'Tap to release' : 'Hugging…';
  if (game.cue?.kind === 'hug' || game.canReach) return 'Tap to hug';
  return game.prompt;
}
function draw() {
  if (screen === 'play' || screen === 'paused') {
    text('stars', game.stars);
    text('streak', game.streak > 1 ? `×${game.streak}` : '');
    $('spare').hidden = !game.spare;
    const call = prompt();
    text('prompt', call);
    const kind = game.cue?.kind ?? 'peek';
    if (pad.dataset.cue !== kind) pad.dataset.cue = kind;
    if (pad.getAttribute('aria-label') !== call) pad.setAttribute('aria-label', call);
    pad.classList.toggle('on-beat', kind !== 'quiet' && Math.abs(game.delta) <= T.windowSec);
    const key = fine.matches ? 'Space or click' : 'Tap anywhere';
    let hint = `${key} when the star reaches the ring`;
    if (kind === 'hug' || kind === 'release') hint = prefs.toggle ? 'Tap once on each heart' : 'Hold from heart to heart';
    else if (kind === 'quiet') hint = game.noisy ? 'Those little eyes…' : 'Stay still for the last star';
    else if (kind === 'peek') hint = game.t < T.peekSec ? ' ' : 'One more?';
    text('hint', hint);
  }
  text('time', `02:17:${String(Math.floor(game.t)).padStart(2, '0')} AM`);
  view.draw(game, prefs, clock, screen, held.size > 0, extra);
}
function frame(now) {
  if (!document.hidden && screen !== 'paused' && !$('prefs').open && !$('manual').open) {
    const dt = Math.min(T.maxSteps * T.stepSec, (now - (last ?? now)) / 1000);
    clock += dt;
    view.budget(dt);
    if (screen === 'play') {
      extra += dt * (prefs.slow ? T.slowRatio : 1);
      while (extra >= T.stepSec && !game.done) {
        game.step();
        extra -= T.stepSec;
      }
      if (game.done) finish();
      else if (clock >= sendAt) { shift?.send(game, run); sendAt = clock + T.sampleSec; }
    }
    draw();
  }
  last = now;
  requestAnimationFrame(frame);
}
function suspend() { pause(); sound.suspend(); last = undefined; }
document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); else last = undefined; });
window.addEventListener('blur', pause);
window.addEventListener('pagehide', e => {
  suspend();
  if (!e.persisted) { closed = true; shift?.close(); }
});
window.addEventListener('pageshow', () => { last = undefined; });
new ResizeObserver(() => { view.resize(); draw(); }).observe($('safe'));
configure(false);
fresh('title');
requestAnimationFrame(frame);
