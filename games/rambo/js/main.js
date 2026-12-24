import { createProgress, lifecycle } from '../../progress.js';
import { $, show, text, fmt } from './hud.js';
import { controls } from './input.js';
import { liveYard } from './net.js';
import { sound } from './audio.js';

const audio = sound(),
  progress = createProgress('rambo');
// Warm the module graph while on the title. Losing connectivity after it
// loads must not make the first PLAY depend on fetching more game code.
const engine = import('./engine.js').catch(() => null);
let game,
  panel,
  noticeTimer,
  frameId,
  last = 0,
  publish,
  paused = false,
  busy = false;
const playing = () => !!game?.running;
function screen(name) {
  document.body.dataset.screen = name;
  show('menu', name === 'title' || name === 'results');
  show('tools', name !== 'play');
  for (const id of ['title', 'results', 'paused']) show(id, name === id);
  show('hud', name === 'play');
  show('notice', false);
  audio.play(name === 'play');
}
function notice(value, ms = 4000) {
  clearTimeout(noticeTimer);
  text('notice', value);
  show('notice', true);
  noticeTimer = setTimeout(() => show('notice', false), ms);
}
function records(d) {
  text('best', d.bestStreak);
  text('record', fmt(d.bestScore));
}
function mute() {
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
  input.clear();
  screen(paused ? 'paused' : 'play');
  if (paused) {
    net.leave();
    game.save();
  } else {
    audio.unlock();
    last = performance.now();
    net.play();
  }
}
const input = controls({ active: () => playing() && !paused, pause, mute, unlock: audio.unlock });
const net = liveYard({
  receive: (members, id) => game.receive(members, id),
  hit: (event, sender) => game.incoming(event, sender),
  clear: () => game?.releasePeers(),
});

// Each life captures its own consent, profile and run IDs. Leaving during
// respawn must not publish a second time.
function lifeStart() {
  const streak = panel?.begin('streak-v1'),
    score = panel?.begin('score-v1');
  publish = p => {
    streak?.(p.life);
    score?.(p.score);
  };
}
function lifeEnd() {
  const send = publish;
  publish = null;
  send?.(game.player);
}
function frame(now) {
  if (!playing()) return;
  const dt = Math.max(0.001, Math.min(0.085, (now - last) / 1000));
  last = now;
  if (!document.hidden && !paused) game.update(dt);
  if (playing()) frameId = requestAnimationFrame(frame);
}
async function play() {
  if (busy || playing()) return;
  busy = true;
  audio.unlock();
  notice('Deploying…', 12000);
  $('menu').inert = true;
  try {
    if (!game) {
      const { Game } = (await engine) ?? (await import('./engine.js'));
      game = new Game({ canvas: $('scene'), audio, input, net, lifeStart, lifeEnd, checkpoint: progress.checkpoint });
    }
    progress.hold();
    input.clear();
    game.start(progress.data);
    lifeStart();
    screen('play');
    last = performance.now();
    frameId = requestAnimationFrame(frame);
    if (document.hidden) suspend();
    else net.play();
  } catch (err) {
    if (game) game.running = false;
    progress.menu();
    screen(document.body.dataset.screen === 'results' ? 'results' : 'title');
    notice('Could not start 3D. Check WebGL 2 and your connection, then reload.', 8000);
    console.error(err);
  } finally {
    busy = false;
    $('menu').inert = false;
  }
}
function finish() {
  if (!playing()) return;
  game.running = false;
  cancelAnimationFrame(frameId);
  paused = false;
  input.clear();
  $('guide').close();
  const { player: p, record: r } = game;
  game.save();
  lifeEnd();
  net.leave();
  text('outcome', `Wave ${game.npcs.wave}  /  ${p.k} ${p.k === 1 ? 'kill' : 'kills'}`);
  text('result-title', 'Run ended');
  text('r-life', p.life);
  text('r-best', r.bestStreak);
  text('r-score', fmt(p.score));
  text('r-record', fmt(r.bestScore));
  screen('results');
  $('results').scrollTop = 0;
  records(r);
  progress.menu();
}
$('play').onclick = $('again').onclick = play;
$('home').onclick = () => screen('title');
$('resume').onclick = pause;
$('quit').onclick = finish;
$('mute').onclick = mute;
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
  if (!e.persisted) audio.clearMusic();
});
$('full').hidden = !document.fullscreenEnabled;
$('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    notice('Fullscreen unavailable');
  }
};
$('help').onclick = $('bindings').onclick = () => $('guide').showModal();
for (const b of document.querySelectorAll('.close')) b.onclick = () => b.closest('dialog').close();
function suspend() {
  input.clear();
  audio.play(false);
  audio.stopMusic();
  musicStatus(false);
  if (playing() && !paused) pause();
}
lifecycle(suspend, () => {
  last = performance.now();
});
addEventListener('blur', () => {
  if (playing()) input.clear();
});
for (let i = 0; i < 47; i++) {
  const spark = document.createElement('i'),
    r = Math.random;
  spark.style.cssText = `bottom:${r() * 38 - 9}%;left:${20 + r() * 80}%;width:${1 + r() * 2}px;height:${2 + r() * 7}px;animation-duration:${4 + r() * 6}s;animation-delay:${-r() * 10}s`;
  $('embers').append(spark);
}
records(progress.data);
progress.mount({
  hosts: [$('play'), $('again')],
  boards: { 'streak-v1': 'Kills Before Death', 'score-v1': 'Total Score' },
  describe: r =>
    `${r.bestStreak} best streak · ${fmt(r.bestScore)} best score · Kills: ${r.totalKills} · Gibs: ${r.totalGibs} · PvP: ${r.pvpKills} · ${r.weapon ? '12-gauge' : 'M60'}`,
  apply: records,
  ready(client, drawer) {
    panel = drawer;
    net.ready(client);
    for (const id of ['labs-open', 'labs-results']) {
      const svg = $('play').firstElementChild.cloneNode(true);
      svg.querySelector('use').setAttribute('href', '#trophy');
      $(id).prepend(svg);
    }
  },
});
