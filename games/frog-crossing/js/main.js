import { Sound } from './audio.js';
import { Rally } from './live.js';
import { T, biomes, clamp } from './tuning.js';
import { View } from './view.js';
import { Game, makeCourse } from './world.js';

const $ = id => document.getElementById(id);
const params = new URL(location.href).searchParams;
const trailer = params.get('trailer') === '1';
const demo = params.get('demo') === '1' || trailer;
document.body.dataset.trailer = trailer ? 'true' : 'false';

const prefs = {
  audio: true, shake: 0.5, flash: 0.55, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
};
try {
  const saved = JSON.parse(localStorage.getItem('frog-crossing.preferences-v1') || 'null');
  if (saved && typeof saved === 'object') Object.assign(prefs, saved);
} catch { /* Memory only. */ }

const view = new View($('stage'));
const sound = new Sound();
let game = new Game({ seed: demo ? 42 : (Date.now() & 0xffffffff), ai: true });
let screen = 'title', last = 0, acc = 0, sendAt = 0, rally, client, peers = new Map(), liveView = null;
let held = new Map(), pointer = null;

function savePrefs() {
  try { localStorage.setItem('frog-crossing.preferences-v1', JSON.stringify(prefs)); } catch { /* ignore */ }
}
function applyPrefs() {
  if (prefs.reduced) { prefs.shake = 0; prefs.flash = 0; }
  $('shake').value = Math.round(prefs.shake * 100);
  $('flash').value = Math.round(prefs.flash * 100);
  $('reduced').checked = prefs.reduced;
  $('shake').disabled = $('flash').disabled = prefs.reduced;
  sound.mute(!prefs.audio);
  $('sound').setAttribute('aria-pressed', prefs.audio ? 'true' : 'false');
  $('sound').textContent = prefs.audio ? 'Sound' : 'Muted';
}
function setScreen(next) {
  screen = next;
  document.body.dataset.screen = next;
  $('title').hidden = next !== 'title';
  $('result').hidden = next !== 'result';
  $('pause-card').hidden = next !== 'paused';
  $('hud').hidden = next === 'title';
  $('pause').hidden = next !== 'play' && next !== 'paused';
  $('controls').hidden = next !== 'play' || trailer;
  if (next !== 'play') rally?.leave();
  if (next === 'play') rally?.play();
}
function hud() {
  const p = game.player;
  $('score').textContent = String(p.score);
  $('lives').textContent = '♥'.repeat(Math.max(0, p.lives));
  $('biome').textContent = biomes[game.biome % biomes.length].name;
  $('timer').textContent = String(Math.max(0, Math.ceil(p.timer)));
  $('combo').textContent = `×${Math.max(1, p.combo)}`;
  const n = peers.size + (rally && liveView ? 1 : 0);
  $('live').textContent = n ? `${n} live` : 'Solo';
}
function banner(text) {
  $('banner').hidden = !text;
  $('banner').textContent = text || '';
}
function start(fresh = true) {
  if (fresh) game = new Game({ seed: liveView?.seed ?? game.seed, ai: peers.size === 0 });
  setScreen('play');
  banner('');
}
function finish() {
  setScreen('result');
  $('result-title').textContent = game.player.crossings ? 'What a hop!' : 'Splatted';
  $('final-score').textContent = String(game.player.score);
  $('final-cross').textContent = String(game.player.crossings);
  let best = 0;
  try { best = Number(localStorage.getItem('frog-crossing.best-v1') || 0); } catch { /* ignore */ }
  if (game.player.score > best) {
    best = game.player.score;
    try { localStorage.setItem('frog-crossing.best-v1', String(best)); } catch { /* ignore */ }
  }
  $('best-line').textContent = `Best ${best}`;
}
function handleEvents() {
  for (const e of game.events) {
    sound.play(e.type);
    if (e.type === 'near') { view.bump(0.35, 0.7); banner('WHOA'); setTimeout(() => banner(''), 500); }
    if (e.type === 'death') view.bump(0.7, 1);
    if (e.type === 'cross') { view.bump(0.45, 0.6); banner(biomes[game.biome % biomes.length].name); setTimeout(() => banner(''), 900); }
    if (e.type === 'fly') view.bump(0.12, 0.2);
  }
}
let autoWait = 0;
function autoplay() {
  if (!demo || screen !== 'play' || !game.player.alive || game.player.hopT > 0) return;
  autoWait -= 1 / 60;
  if (autoWait > 0) return;
  autoWait = 0.22;
  game.hop(0, 1);
}
function stepSim(dt) {
  if (screen !== 'play' && !trailer) return;
  if (trailer && screen === 'title') start(true);
  game.paused = screen === 'paused';
  game.step(dt);
  handleEvents();
  if (game.over) finish();
  if (client && rally) {
    sendAt += dt;
    if (sendAt >= 1 / T.sendHz) { sendAt = 0; rally.send(game); }
  }
}
function draw() {
  view.resize();
  view.draw(game, peers, prefs, screen === 'title' && !trailer);
  hud();
  sound.tick();
}
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0);
  last = now;
  acc += dt;
  while (acc >= 1 / 60) { if (demo) autoplay(); stepSim(1 / 60); acc -= 1 / 60; }
  draw();
  requestAnimationFrame(loop);
}

const keyDir = { ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3 };
window.addEventListener('keydown', e => {
  if (e.repeat) return;
  if (e.code === 'KeyM') { prefs.audio = !prefs.audio; applyPrefs(); savePrefs(); return; }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (screen === 'play') setScreen('paused');
    else if (screen === 'paused') setScreen('play');
    return;
  }
  if (screen === 'title' && (e.code === 'Enter' || e.code === 'Space')) { start(true); return; }
  if (screen === 'result' && (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyR')) { start(true); return; }
  if (screen === 'paused' && (e.code === 'Enter' || e.code === 'Space')) { setScreen('play'); return; }
  if (screen !== 'play') return;
  if (e.code === 'Space' || e.code === 'KeyJ') { e.preventDefault(); game.tongue(); return; }
  const dir = keyDir[e.code];
  if (dir === undefined) return;
  e.preventDefault();
  held.set(e.code, dir);
  game.press(dir);
});
window.addEventListener('keyup', e => {
  if (!held.has(e.code)) return;
  held.delete(e.code);
  game.release();
});

function bindHold(id, dir) {
  const el = $(id);
  el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); if (screen === 'play') game.press(dir); });
  el.addEventListener('pointerup', () => game.release());
  el.addEventListener('pointercancel', () => game.release());
}
bindHold('up', 0); bindHold('right', 1); bindHold('down', 2); bindHold('left', 3);
$('tongue').addEventListener('pointerdown', e => { e.preventDefault(); if (screen === 'play') game.tongue(); });

$('stage').addEventListener('pointerdown', e => {
  pointer = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
  $('stage').setPointerCapture(e.pointerId);
});
$('stage').addEventListener('pointerup', e => {
  if (!pointer || pointer.id !== e.pointerId) return;
  const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y;
  const dist = Math.hypot(dx, dy), heldMs = performance.now() - pointer.t;
  pointer = null;
  if (screen !== 'play') return;
  if (dist < 18) { game.tongue(); return; }
  const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy < 0 ? 0 : 2);
  const cells = heldMs > 480 ? 3 : heldMs > 240 ? 2 : 1;
  game.hop(dir, cells);
});

$('play').onclick = () => start(true);
$('again').onclick = () => start(true);
$('pause').onclick = () => setScreen(screen === 'paused' ? 'play' : 'paused');
$('resume').onclick = () => setScreen('play');
$('sound').onclick = () => { prefs.audio = !prefs.audio; applyPrefs(); savePrefs(); };
$('help').onclick = () => $('manual').showModal();
$('settings').onclick = () => $('prefs').showModal();
$('close-help').onclick = () => $('manual').close();
$('close-prefs').onclick = () => $('prefs').close();
for (const id of ['shake', 'flash']) $(id).oninput = () => { prefs[id] = $(id).valueAsNumber / 100; applyPrefs(); savePrefs(); };
$('reduced').onchange = () => { prefs.reduced = $('reduced').checked; applyPrefs(); savePrefs(); };

document.addEventListener('visibilitychange', () => {
  if (document.hidden && screen === 'play') setScreen('paused');
});
window.addEventListener('pageshow', () => { last = performance.now(); });

applyPrefs();
view.resize();
window.addEventListener('resize', () => view.resize());

if (trailer) {
  window.__FROG__ = {
    step(dt = 1 / 60) { autoplay(); stepSim(dt); draw(); },
    hop: (dir = 0, cells = 1) => game.hop(dir, cells),
    tongue: () => game.tongue(),
    state: () => ({ screen, score: game.player.score, y: game.player.y, biome: game.biome, over: game.over }),
  };
  start(true);
  draw();
} else {
  requestAnimationFrame(loop);
  import('/sdk/labs.js').then(({ createLabs }) => {
    client = createLabs({
      game: 'frog-crossing',
      slots: { auto: (schema, d) => schema === 1 && d && Number.isInteger(d.best) && d.best >= 0 && d.best <= 20_000_000 },
    });
    rally = new Rally(client, (online, next, viewState) => {
      peers = next; liveView = viewState;
      if (online && viewState?.seed && game.seed !== viewState.seed) {
        const score = game.player.score, lives = game.player.lives, attempt = game.player.attempt;
        game.seed = viewState.seed;
        game.course = makeCourse(game.seed, game.biome);
        game.player.score = score; game.player.lives = lives; game.player.attempt = attempt;
      }
      if (online && viewState?.startsAt && client) {
        const sharedT = Math.max(0, (client.now() - viewState.startsAt) / 1000);
        if (Math.abs(sharedT - game.t) > 0.35) game.t = sharedT;
      }
      if (online && peers.size) game.rivals = [];
      else if (!game.rivals.length) game.rivals = new Game({ seed: game.seed }).rivals;
    });
    if (screen === 'play') rally.play();
  }).catch(() => {});
}

void clamp;
