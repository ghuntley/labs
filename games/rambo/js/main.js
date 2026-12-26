import { $, show, text, fmt } from './hud.js';
import { controls } from './input.js';
import { warmEngine } from './loader.js';
import { guns } from './rules.js';
import { tuning } from './tuning.js';

const engine = warmEngine();
// The local run never waits for sound, storage, a drawer or a live seat.
const silent = () => {};
const audio = {
  shot: silent,
  splat: silent,
  rack: silent,
  inhale: silent,
  clink: silent,
  streak: silent,
  alert: silent,
};
const net = {};
const memory = {
  data: { bestStreak: 0, bestScore: 0, totalKills: 0, totalGibs: 0, pvpKills: 0, weapon: 0 },
  checkpoint(data) {
    memory.data = data;
  },
};
let progress = memory;
let game,
  panel,
  noticeTimer,
  frameId,
  last = 0,
  publish,
  paused = false,
  busy = false,
  downloadFailures = 0;
const playing = () => !!game?.running;
function screen(name) {
  document.body.dataset.screen = name;
  show('menu', name === 'title' || name === 'results');
  show('tools', name !== 'play');
  for (const id of ['title', 'results', 'paused']) show(id, name === id);
  show('hud', name === 'play');
  show('notice', false);
  audio.play?.(name === 'play');
}
function notice(value, ms = 4000) {
  clearTimeout(noticeTimer);
  text('notice', value);
  show('notice', true);
  if (ms) noticeTimer = setTimeout(() => show('notice', false), ms);
}
function records(d) {
  text('best', d.bestStreak);
  text('record', fmt(d.bestScore));
}
function mute() {
  if (!audio.toggle) return notice('Sound unavailable');
  audio.unlock();
  const muted = audio.toggle();
  $('mute').setAttribute('aria-pressed', String(muted));
  $('mute').setAttribute('aria-label', muted ? 'Enable sound' : 'Mute');
  $('mute')
    .querySelector('use')
    .setAttribute('href', muted ? '#silent' : '#audio');
  if (playing() && !paused) game.hud.call(muted ? 'Sound off' : 'Sound on');
}
function pause() {
  if (!playing()) return;
  paused = !paused;
  game.clearControls();
  screen(paused ? 'paused' : 'play');
  if (paused) {
    net.leave?.();
    game.save();
  } else {
    audio.unlock?.();
    last = performance.now();
    net.play?.();
  }
}
const input = controls({ active: () => playing() && !paused, pause, mute, unlock: () => audio.unlock?.() });

// Each life captures its own consent, profile and run IDs. Leaving during
// respawn must not publish a second time.
function lifeStart() {
  if (!panel) return;
  try {
    const streak = panel.begin('streak-v1'),
      score = panel.begin('score-v1');
    publish = p => {
      streak?.(p.life);
      score?.(p.score);
    };
  } catch (err) {
    // A restricted WebView can deny a publish ID. Keep the local life.
    publish = null;
    panel.problem(err);
  }
}
function lifeEnd() {
  const send = publish;
  publish = null;
  send?.(game.player);
}
function frame(now) {
  if (!playing()) return;
  const elapsed = Math.max(0.001, (now - last) / 1000);
  last = now;
  try {
    if (!document.hidden && !paused) game.update(Math.min(tuning.maxStepSec, elapsed), elapsed);
    if (playing()) frameId = requestAnimationFrame(frame);
  } catch (err) {
    // Three can compile a material for the first time after the first draw.
    failed(err);
  }
}
function failed(err, downloading = false) {
  console.error(err);
  const previous = game;
  game = publish = null;
  paused = false;
  cancelAnimationFrame(frameId);
  screen(document.body.dataset.screen === 'results' ? 'results' : 'title');
  if (downloading) {
    // Some browsers cache failed dependencies even when engine.js itself
    // gets a new URL. After an in-place retry, offer a fresh module graph.
    if (++downloadFailures > 1) notice('Game download failed again. Check your connection and reload.', 0);
    else notice('Game download failed. Check your connection, then tap Play to retry.', 0);
  } else {
    notice('Could not start 3D. Check WebGL 2 or free up memory, then tap Play to retry.', 0);
  }
  input.clear();
  net.leave?.();
  previous?.hud?.live(0);
  progress.menu?.();
  previous?.dispose();
}
addEventListener('resize', () => {
  if (game) game.resizePending = true;
});
$('scene').addEventListener('webglcontextlost', e => {
  e.preventDefault();
  if (game) failed(new Error('WebGL context lost'));
});
export async function play() {
  if (busy || playing()) return;
  const button = $(document.body.dataset.screen === 'results' ? 'again' : 'play');
  const label = button.querySelector('span');
  let downloading = true;
  busy = true;
  try {
    show('notice', false);
    label.textContent = 'Deploying…';
    button.setAttribute('aria-busy', 'true');
    $('menu').setAttribute('inert', '');
    audio.unlock?.(); // Still in the user gesture; never await audio policy.
    const { Game } = await engine();
    downloading = false;
    downloadFailures = 0;
    // A warm import resolves before paint. Give the label a frame before
    // compiling shaders, without depending on an unthrottled frame clock.
    await new Promise(resolve => {
      const timer = setTimeout(resolve, 150);
      requestAnimationFrame(() => {
        clearTimeout(timer);
        setTimeout(resolve, 0);
      });
    });
    if (!game) game = new Game({ canvas: $('scene'), audio, input, net, lifeStart, lifeEnd });
    progress.hold?.();
    input.clear();
    // A late storage import must not overwrite a save we didn't start from.
    game.checkpoint = progress.checkpoint;
    game.start(progress.data);
    lifeStart();
    screen('play');
    last = performance.now();
    frameId = requestAnimationFrame(frame);
    if (document.hidden) suspend();
    else net.play?.();
  } catch (err) {
    failed(err, downloading);
  } finally {
    busy = false;
    $('menu').removeAttribute('inert');
    button.removeAttribute('aria-busy');
    if (downloadFailures > 1) {
      label.textContent = 'Reload';
      button.onclick = () => location.reload();
    } else label.textContent = button.id === 'play' ? 'Play' : 'Play again';
  }
}
function finish() {
  if (!playing()) return;
  game.running = false;
  cancelAnimationFrame(frameId);
  paused = false;
  game.clearControls();
  if ($('guide').open) $('guide').close();
  const { player: p, record: r } = game;
  game.save();
  lifeEnd();
  net.leave?.();
  text('outcome', `Wave ${game.npcs.wave}  /  ${p.k} ${p.k === 1 ? 'kill' : 'kills'}`);
  text('result-title', 'Run ended');
  text('r-life', p.life);
  text('r-best', r.bestStreak);
  text('r-score', fmt(p.score));
  text('r-record', fmt(r.bestScore));
  screen('results');
  $('results').scrollTop = 0;
  records(r);
  progress.menu?.();
}
$('again').onclick = play;
$('home').onclick = () => screen('title');
$('resume').onclick = pause;
$('quit').onclick = finish;
$('mute').onclick = mute;

// This device preference never enters a checkpoint or a live snapshot.
const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
const effectsKey = 'rambo.reducedEffects';
let override = null;
try {
  const saved = localStorage.getItem(effectsKey);
  if (saved === 'true' || saved === 'false') override = saved === 'true';
} catch { /* Storage is optional. */ }
function syncEffects() {
  const reduced = override ?? !!motion?.matches;
  tuning.reducedEffects = reduced;
  document.body.dataset.reduced = String(reduced);
  $('reduce').setAttribute('aria-pressed', String(reduced));
  text('reduce-state', reduced ? 'On' : 'Off');
}
$('reduce').onclick = () => {
  const reduced = !tuning.reducedEffects;
  override = reduced === !!motion?.matches ? null : reduced;
  syncEffects();
  try {
    if (override == null) localStorage.removeItem(effectsKey);
    else localStorage.setItem(effectsKey, String(override));
  } catch { /* Keep the in-memory choice. */ }
};
motion?.addEventListener?.('change', syncEffects);
syncEffects();

let selected = false;
function musicStatus(on) {
  const b = $('music');
  b.setAttribute('aria-pressed', String(on));
  b.title = selected ? (on ? 'Music off' : 'Music on') : 'Music · choose a local track';
  b.setAttribute('aria-label', b.title);
}
async function music(file) {
  try {
    const on = await audio.music(file);
    selected = true;
    musicStatus(on);
  } catch {
    selected = false;
    musicStatus(false);
    notice('Cannot play that track. Try another audio file.');
  }
}
$('music').onclick = () => (selected ? music() : $('track').click());
$('track').onchange = () => {
  const file = $('track').files[0];
  if (file) music(file);
  $('track').value = '';
};
addEventListener('pagehide', e => {
  if (!e.persisted) audio.clearMusic?.();
});
try {
  $('full').hidden = !document.fullscreenEnabled;
} catch {
  $('full').hidden = true;
}
$('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    notice('Fullscreen unavailable');
  }
};
$('help').onclick = $('bindings').onclick = () => {
  try {
    $('guide').showModal();
  } catch {
    notice('Use the stick to move, drag to aim, and tap Fire to shoot.');
  }
};
for (const b of $('guide').querySelectorAll('.close')) b.onclick = () => $('guide').close();
function suspend() {
  input.clear();
  audio.play?.(false);
  audio.stopMusic?.();
  musicStatus(false);
  if (playing() && !paused) pause();
}
function resetClock() {
  last = performance.now();
}
addEventListener('pagehide', suspend);
addEventListener('pageshow', resetClock);
document.addEventListener('visibilitychange', () => (document.hidden ? suspend() : resetClock()));
addEventListener('blur', () => {
  if (playing()) game.clearControls();
});
for (let i = 0; i < 47; i++) {
  const spark = document.createElement('i'),
    r = Math.random;
  spark.style.cssText = `bottom:${r() * 38 - 9}%;left:${20 + r() * 80}%;width:${1 + r() * 2}px;height:${2 + r() * 7}px;animation-duration:${4 + r() * 6}s;animation-delay:${-r() * 10}s`;
  $('embers').append(spark);
}

async function connect(client) {
  const { liveYard } = await import('./net.js');
  const yard = liveYard({
    receive: (members, id) => game.receive(members, id),
    hit: (event, sender) => game.incoming(event, sender),
    clear: () => game?.releasePeers(),
  });
  yard.ready(client);
  Object.assign(net, yard);
  if (playing() && !paused) net.play();
}
const drawer = {
  hosts: [$('play'), $('again')],
  boards: { 'streak-v1': 'Kills Before Death', 'score-v1': 'Total Score' },
  describe: r =>
    `${r.bestStreak} best streak · ${fmt(r.bestScore)} best score · Kills: ${r.totalKills} · Gibs: ${r.totalGibs} · PvP: ${r.pvpKills} · ${guns[r.weapon].name}`,
  apply: records,
  ready(client, drawer) {
    panel = drawer;
    for (const id of ['labs-open', 'labs-results']) {
      const svg = $('play').firstElementChild.cloneNode(true);
      svg.querySelector('use').setAttribute('href', '#trophy');
      $(id).prepend(svg);
      if (!$('labs-panel').showModal) $(id).onclick = () => notice('Leaderboard unavailable in this browser.');
    }
    connect(client).catch(() => game?.hud.live(0));
  },
};
import('./audio.js')
  .then(({ sound }) => {
    Object.assign(audio, sound());
    audio.play(playing() && !paused);
  })
  .catch(() => {
    $('mute').hidden = $('music').hidden = true;
  });
import('../../progress.js')
  .then(({ createProgress }) => {
    progress = createProgress('rambo');
    records(progress.data);
    progress.mount(drawer);
  })
  .catch(() => {
    if (!$('notice').hidden || busy) return;
    notice('Progress unavailable. This session is local only.');
  });
