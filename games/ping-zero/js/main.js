import { createProgress, lifecycle, read, storage } from '../../progress.js';
import { T, clamp, cooldown } from './tuning.js';
import { Hunt } from './hunt.js';
import { Scope } from './scope.js';
import { Sound } from './audio.js';
import { controls } from './input.js';
import { Trench, records } from './live.js';

const $ = id => document.getElementById(id);
function text(id, value) {
  const el = $(id);
  if (el.textContent !== String(value)) el.textContent = value;
}
const progress = createProgress('ping-zero', records);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const coarse = matchMedia('(any-pointer: coarse)');
const compact = matchMedia('(max-aspect-ratio: 6/5), (max-height: 550px), (any-pointer: coarse), (max-width: 760px)');
const key = 'ping-zero.settings';
const stored = read(key);
const settings = { music: .54, sfx: .82, shake: reduced.matches ? 0 : .65, flash: reduced.matches ? 0 : .6, assist: true, muted: false };
const scope = new Scope(settings);
const input = controls(command);
const sound = new Sound(settings, soundStatus);
let screen, game, trench, mounting = false, wantBoard = false, boardTimer;
let last = 0, clock = 0, accumulator = 0, endDelay = 0, statusAt = 0, unlockedAt = 0;

function soundStatus() {
  const running = sound.ctx?.state === 'running';
  const button = $('sound');
  if (running && !button.classList.contains('unlocked')) unlockedAt = performance.now();
  button.classList.toggle('unlocked', running);
  button.setAttribute('aria-label', running ? (settings.muted ? 'Unmute' : 'Mute') : 'Tap for sound');
  button.title = button.getAttribute('aria-label');
  button.querySelector('use').setAttribute('href', settings.muted ? '#silent' : '#speaker');
}
function change(id, value) {
  settings[id] = value;
  storage.set(key, JSON.stringify(settings));
  if (game) game.assist = settings.assist;
  sound.mix();
  soundStatus();
}
for (const id in settings) {
  const el = $(id), flag = el.type === 'checkbox';
  if (typeof stored?.[id] === typeof settings[id]) settings[id] = flag ? stored[id] : clamp(stored[id]);
  if (flag) el.checked = settings[id];
  else el.value = settings[id] * 100;
  el.oninput = () => change(id, flag ? el.checked : el.valueAsNumber / 100);
}
soundStatus();

function record(data) {
  text('record', data.best ? `Best · ${data.best.toLocaleString()}` : '');
  text('best', `Personal best · ${data.best.toLocaleString()}`);
}
// The shared progress module imports /sdk/labs.js on a later animation frame.
// No SDK at boot: only a local dive or an explicit board request starts it.
function online() {
  if (trench || mounting) return;
  mounting = true;
  progress.mount({ hosts: [$('host')], boards: { 'score-v1': 'Best hunt · points' },
    describe: records.describe, apply: record,
    ready(client) {
      trench = new Trench(client);
      if (screen === 'play') trench.play(game);
      else if (wantBoard) board();
    },
  });
}
function board() {
  clearTimeout(boardTimer);
  if ($('labs-open')) {
    wantBoard = false;
    $('message').hidden = true;
    $('labs-open').click();
    return;
  }
  wantBoard = true;
  online();
  text('message', 'Connecting to leaderboard…');
  $('message').hidden = false;
  boardTimer = setTimeout(() => {
    wantBoard = false;
    text('message', 'Leaderboard unavailable · local play ready');
    boardTimer = setTimeout(() => { $('message').hidden = true; }, 2400);
  }, 4000);
}
function clear() {
  input.clear();
  game?.orders.clear();
  last = accumulator = 0;
}
function resize() {
  clear();
  scope.resize(screen === 'title');
  scope.draw(game, clock);
  $('live').setAttribute('aria-expanded', String(!compact.matches));
  statusAt = 0;
}
function show(next) {
  const layout = !screen || (screen === 'title') !== (next === 'title');
  screen = document.body.dataset.screen = next;
  clear();
  wantBoard = false;
  clearTimeout(boardTimer);
  $('message').hidden = true;
  $('station').inert = next === 'paused' || next === 'result';
  $('overlay').hidden = !$('station').inert;
  for (const id of ['title', 'paused', 'result']) $(id).hidden = next !== id;
  $('sector').hidden = $('settings').hidden = next !== 'title';
  $('hud').hidden = $('pause').hidden = $('instruments').hidden = next === 'title';
  if (next === 'play') {
    sound.playing = true;
    statusAt = 0;
    trench?.play(game);
    online();
  } else {
    sound.playing = false;
    trench?.leave();
    if (next !== 'paused') { progress.menu(); record(progress.data); }
  }
  if (layout) resize();
}
function start() {
  if (screen === 'play' && !game.sub.hull) finish();
  trench?.leave();
  game = new Hunt((...args) => sound.play(...args), t => trench?.launch(t));
  game.assist = settings.assist;
  endDelay = 0;
  progress.start('score-v1');
  show('play');
  sound.play('dive');
  if (document.hidden) suspend();
}
function finish() {
  if (screen !== 'play' && screen !== 'paused') return;
  text('cause', game.cause ?? 'Dive complete');
  text('ending', game.sub.hull ? 'Surfaced' : 'Hull destroyed');
  text('total', game.score);
  text('sunk', game.kills);
  text('boxes', game.salvage);
  progress.finish(game.score, { best: Math.max(progress.data.best, game.score) });
  show('result');
}
function suspend() {
  if (screen === 'play') {
    if (!game.sub.hull) return finish();
    text('split', `${game.score} points · ${game.sub.hull}% hull · ${game.salvage} salvage`);
    show('paused');
  }
  clear();
}
function command(action, event) {
  if (document.hidden || document.querySelector('dialog[open]')) return;
  if (action === 'mute') {
    $('muted').checked = !settings.muted;
    change('muted', $('muted').checked);
    sound.play('select');
  } else if (action === 'restart' || action === 'enter' && screen !== 'play' && screen !== 'paused') start();
  else if (action === 'pause' || action === 'enter' && screen === 'paused') {
    if (screen === 'play') suspend();
    else if (screen === 'paused') show('play');
    sound.play('select');
  } else if (screen === 'play' && Object.hasOwn(cooldown, action)) {
    game.order(action, event ? scope.aim(game.sub, event.clientX, event.clientY) : undefined);
  }
}
$('play').onclick = $('retry').onclick = start;
$('pause').onclick = $('resume').onclick = () => command('pause');
$('surface').onclick = () => { sound.play('select'); finish(); };
$('home').onclick = () => { game = null; show('title'); sound.play('select'); };
$('board').onclick = $('scores').onclick = board;
$('settings').onclick = $('options').onclick = () => { sound.play('select'); $('preferences').showModal(); };
$('help').onclick = $('guide').onclick = () => { sound.play('select'); $('manual').showModal(); };
for (const button of document.querySelectorAll('.close')) button.onclick = () => {
  sound.play('select'); button.closest('dialog').close();
  $(screen === 'title' ? 'play' : 'resume').focus({ preventScroll: true });
};
$('sound').onclick = () => {
  if (sound.ctx?.state !== 'running') sound.start();
  else if (performance.now() - unlockedAt > 350) command('mute');
};
$('live').onclick = () => {
  $('live').setAttribute('aria-expanded', String($('live').getAttribute('aria-expanded') !== 'true'));
  statusAt = 0;
};
function standings() {
  const players = [...game.peers.values()].filter(p => p.hull);
  const self = { name: 'You', score: game.score, seat: trench?.room?.seatId ?? 0 };
  players.push(self);
  players.sort((a, b) => b.score - a.score || a.seat - b.seat);
  const rank = players.indexOf(self) + 1;
  const live = !!trench?.connected;
  text('live', live ? `#${rank} · ${players.length} live` : 'Solo');
  $('live').classList.toggle('connected', live);
  const list = $('standings');
  list.hidden = $('live').getAttribute('aria-expanded') !== 'true';
  if (list.hidden) return;
  while (list.children.length > players.length) list.lastChild.remove();
  players.forEach((p, i) => {
    let row = list.children[i];
    if (!row) {
      row = document.createElement('li');
      row.append(document.createElement('span'), document.createElement('b'));
      list.append(row);
    }
    row.classList.toggle('mine', p === self);
    row.firstChild.textContent = `${i + 1}. ${p.name}`;
    row.lastChild.textContent = p.score;
  });
}
function hud() {
  const g = game, s = g.sub;
  text('hp', s.hull + '%');
  for (const bar of $('gauge').children) bar.style.transform = `scaleX(${s.hull / 100})`;
  $('instruments').classList.toggle('low', s.hull <= T.patrolDamage);
  text('score', g.score); text('kills', g.kills); text('salvage', g.salvage);
  text('chain', g.chain > 1 ? `×${g.chain} · ${g.chainLeft.toFixed(1)}s` : '');
  text('heading', 'HDG ' + String(Math.round(s.angle * 180 / Math.PI + 450) % 360).padStart(3, '0') + '°');
  const loud = g.noise > 0;
  $('signature').classList.toggle('loud', loud);
  text('noise', loud ? `Exposed ${g.noise.toFixed(1)}s` : g.masked(s) ? 'Masked' : g.speed > T.silentPxPerSec ? 'Moving' : 'Silent');
  const warning = g.patrols.some(p => p.wind) || g.shots.some(t => !t.own);
  const touch = coarse.matches;
  let tip = '';
  if (warning) tip = touch ? 'Incoming · Boost' : 'Incoming · Shift to boost';
  else if (g.time < g.noticeUntil) tip = g.notice;
  else if (!g.pingSeq) tip = touch ? 'Ping to reveal contacts' : 'Space · Ping to reveal contacts';
  else if (!g.shot) tip = touch ? 'Tap an amber echo to fire' : 'Click an amber echo to fire';
  else if (!g.salvage) tip = touch ? 'Steer to cyan diamonds' : 'WASD · Recover cyan diamonds';
  else if (!touch) tip = 'WASD · Steer / Click · Fire';
  text('hint', tip);
  $('hint').classList.toggle('danger', warning);
  for (const id in cooldown) {
    const ratio = 1 - g.cool[id] / cooldown[id];
    $(id).style.setProperty('--fill', `${100 * ratio}%`);
    $(id).classList.toggle('cool', ratio < 1);
  }
  if (clock >= statusAt) { standings(); statusAt = clock + T.sampleMs / 1000; }
  sound.danger = warning || s.hull <= T.patrolDamage;
}
function frame(now) {
  const dt = last ? clamp((now - last) / 1000, 0, T.maxFrameSec) : 0;
  last = now;
  if (!document.hidden && screen === 'play') {
    clock += dt;
    accumulator += dt;
    while (accumulator >= T.stepSec) {
      game.step(T.stepSec, input.stick);
      accumulator -= T.stepSec;
    }
    trench?.sample(now);
    scope.draw(game, clock);
    hud();
    if (!game.sub.hull && (endDelay += dt) >= T.endHoldSec) finish();
  } else if (!document.hidden && screen === 'title' && !reduced.matches) {
    clock += dt;
    scope.draw(null, clock);
  }
  requestAnimationFrame(frame);
}
lifecycle(suspend, clear);
addEventListener('blur', suspend);
addEventListener('resize', resize);
show('title');
requestAnimationFrame(frame);
