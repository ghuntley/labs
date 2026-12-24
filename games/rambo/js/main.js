import { createProgress, lifecycle } from '../../progress.js';
import { $, show, text, fmt } from './hud.js';
import { controls } from './input.js';
import { rooms } from './net.js';
import { sound } from './audio.js';

const audio = sound(),
  progress = createProgress('rambo');
let game,
  panel,
  loading,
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
  if (!paused) {
    audio.unlock();
    last = performance.now();
  }
  text('quit', game.online ? 'Leave match' : 'End run');
  text('paused-title', game.online ? 'Match live' : 'Paused');
}
const input = controls({ active: () => playing() && !paused, pause, mute, unlock: audio.unlock });
const net = rooms({ prepare, play, receive: (members, id) => game.receive(members, id), finish });

// Each closure captures consent, profile and fresh run ID at life start. A
// death and the final server close cannot publish the same life twice.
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
  if (!game.online || !net.interrupted) send?.(game.player);
}
async function prepare() {
  audio.unlock();
  if (game) return;
  loading ??= import('./engine.js')
    .then(({ Game }) => {
      game = new Game({
        canvas: $('scene'),
        audio,
        input,
        net,
        finish,
        lifeStart,
        lifeEnd,
        checkpoint: progress.checkpoint,
      });
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}
function play(seat) {
  if (playing()) return;
  progress.hold();
  lifeStart();
  input.clear();
  paused = false;
  screen('play');
  game.start(progress.data, seat);
  last = performance.now();
  frameId = requestAnimationFrame(frame);
  if (document.hidden) suspend();
}
function frame(now) {
  if (!playing()) return;
  const dt = Math.max(0.001, Math.min(0.085, (now - last) / 1000));
  last = now;
  if (!document.hidden && (!paused || game.online)) game.update(dt, paused);
  if (playing()) frameId = requestAnimationFrame(frame);
}
async function solo() {
  if (busy || playing()) return;
  busy = true;
  notice('Deploying…', 12000);
  for (const id of ['solo', 'again', 'multi', 'rematch']) $(id).disabled = true;
  $('menu').inert = true;
  try {
    await prepare();
    play(null);
  } catch (err) {
    if (game) game.running = false;
    screen(document.body.dataset.screen === 'results' ? 'results' : 'title');
    notice('Could not start 3D. Check WebGL 2 and your connection, then reload.', 8000);
    console.error(err);
  } finally {
    busy = false;
    $('menu').inert = false;
    for (const id of ['solo', 'again', 'multi', 'rematch']) $(id).disabled = false;
  }
}
function finish(practice = false) {
  if (!playing()) return;
  game.running = false;
  cancelAnimationFrame(frameId);
  paused = false;
  input.clear();
  $('guide').close();
  const { player: p, record: r } = game;
  game.save();
  if (!practice) lifeEnd();
  publish = null;
  $('standings').replaceChildren();
  if (game.online) {
    const scores = net.members.map(m => ({
      name: m.name + (m.playerId === net.id ? ' · you' : ''),
      score: m.playerId === net.id ? p.score : (m.state?.s ?? 0),
    }));
    for (const m of scores.sort((a, b) => b.score - a.score)) {
      const li = document.createElement('li'),
        points = document.createElement('b');
      points.textContent = fmt(m.score);
      li.append(m.name, points);
      $('standings').append(li);
    }
  }
  text(
    'outcome',
    practice
      ? 'Interrupted  /  Practice'
      : game.online
        ? 'Deathmatch'
        : `Wave ${game.npcs.wave}  /  ${p.k} ${p.k === 1 ? 'kill' : 'kills'}`
  );
  text('result-title', game.online ? 'Match results' : p.hp ? 'Run ended' : 'Game over');
  text('r-life', p.life);
  text('r-best', r.bestStreak);
  text('r-score', fmt(p.score));
  text('r-record', fmt(r.bestScore));
  text('again-label', game.online ? 'Play solo' : 'Play again');
  screen('results');
  $('results').scrollTop = 0;
  records(r);
  progress.menu();
  game.releasePeers();
  if (game.online) net.leave();
}
$('solo').onclick = $('again').onclick = solo;
$('home').onclick = () => screen('title');
$('resume').onclick = pause;
$('quit').onclick = () => finish(game.online);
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
  net.interrupt();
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
  hosts: [$('multi'), $('rematch')],
  boards: { 'streak-v1': 'Kills Before Death', 'score-v1': 'Total Score' },
  describe: r =>
    `${r.bestStreak} best streak · ${fmt(r.bestScore)} best score · Kills: ${r.totalKills} · Gibs: ${r.totalGibs} · PvP: ${r.pvpKills} · ${r.weapon ? '12-gauge' : 'M60'}`,
  apply: records,
  ready(client, drawer) {
    panel = drawer;
    net.ready(client);
    for (const id of ['labs-open', 'labs-results']) {
      const svg = $('solo').firstElementChild.cloneNode(true);
      svg.querySelector('use').setAttribute('href', '#trophy');
      $(id).prepend(svg);
    }
  },
});
