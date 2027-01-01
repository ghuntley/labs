import { T } from './tuning.js';
import { Match } from './sim.js';
import { driveBots } from './bots.js';
import { draw, layout } from './paint.js';
import { sound } from './audio.js';
import { liveArena } from './net.js';

const $ = id => document.getElementById(id);
const root = document.body;
const canvas = $('view');
const params = new URL(location.href).searchParams;
const trailer = params.get('trailer') === '1';
const demo = params.get('demo') === '1' || params.get('flow') === '1';
if (trailer) root.classList.add('trailer');

const prefs = {
  mute: false, music: true, sfx: true, shake: 55, flash: 60,
  arena: 'garden', bots: demo ? 3 : 9, skill: demo ? 'easy' : 'normal',
};
const audio = trailer ? { mix() {}, cue() {} } : sound(prefs);
const keys = new Set();
const stick = { x: 0, y: 0, id: null };
const coarse = matchMedia('(pointer: coarse)').matches;
let match = null;
let attract = new Match({ seed: 11, arenaId: 'garden', playerCount: 8, roster: Array.from({ length: 8 }, (_, i) => ({ bot: true, difficulty: 'normal', name: `Bot ${i}` })) });
let localId = 0;
let view = layout(canvas, trailer);
let screen = 'title';
let paused = false;
let acc = 0;
let last = performance.now();
let hidden = document.hidden;
let announce = '';
let announceT = 0;
let botMem = [];
let net = null;
let peers = [];
let sendClock = 0;
let trauma = 0;
let flash = 0;
let hitStop = 0;
let slow = 0;
let mode = 'solo';

function setScreen(next) {
  screen = next;
  root.dataset.screen = next;
  for (const id of ['title', 'lobby', 'help', 'opts', 'pause', 'over']) $(id).hidden = id !== next && !(next === 'play' && false);
  $('title').hidden = next !== 'title';
  $('lobby').hidden = next !== 'lobby';
  $('help').hidden = next !== 'help';
  $('opts').hidden = next !== 'opts';
  $('pause').hidden = next !== 'pause';
  $('over').hidden = next !== 'over';
  $('pausebtn').hidden = next !== 'play';
  $('touch').hidden = !(next === 'play' && coarse && !trailer);
  root.dataset.ready = next === 'play' || next === 'title' ? 'true' : 'false';
}

function rosterFor(count, humans) {
  const roster = [];
  for (let i = 0; i < count; i++) {
    roster.push({
      bot: i >= humans,
      difficulty: prefs.skill,
      name: i === 0 ? 'You' : `Bot ${i}`,
    });
  }
  return roster;
}

function startMatch(kind) {
  mode = kind;
  const humans = kind === 'solo' ? 1 : 1;
  const count = kind === 'solo' ? 1 + Number(prefs.bots) : 8;
  match = new Match({
    seed: trailer ? 42 : (Math.random() * 1e9) >>> 0,
    arenaId: prefs.arena,
    playerCount: Math.min(10, count),
    winRounds: demo || trailer ? 1 : T.matchWinRounds,
    suddenDeathMs: demo ? 12000 : trailer ? 8000 : T.suddenDeathMs,
    roster: rosterFor(Math.min(10, count), humans),
  });
  match.trauma = 0;
  match.flash = 0;
  localId = 0;
  botMem = [];
  paused = false;
  acc = 0;
  setScreen('play');
  banner(trailer ? 'ATOMIC BOMBERMAN' : 'ROUND 1');
  audio.cue('round');
  if (kind !== 'solo') net?.play();
  else net?.leave();
  syncHud();
}

function banner(text) {
  announce = text;
  announceT = T.announceHoldMs / 1000;
  $('banner').hidden = false;
  $('banner').textContent = text;
}

function syncHud() {
  if (!match) return;
  const you = match.players[localId];
  $('round').textContent = String(match.round);
  $('alive').textContent = String(match.living().length);
  $('wins').textContent = String(you?.wins ?? 0);
  $('kills').textContent = String(you?.kills ?? 0);
  root.dataset.alive = String(match.living().length);
  root.dataset.round = String(match.round);
  root.dataset.players = String(match.players.length);
  root.dataset.wins = String(you?.wins ?? 0);
  root.dataset.kills = String(you?.kills ?? 0);
  root.dataset.phase = match.phase;
}

function localInput() {
  if (!match || paused || trailer) return;
  let dx = 0, dy = 0;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) dx -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) dx += 1;
  if (keys.has('ArrowUp') || keys.has('KeyW')) dy -= 1;
  if (keys.has('ArrowDown') || keys.has('KeyS')) dy += 1;
  if (stick.x || stick.y) {
    dx = stick.x;
    dy = stick.y;
  }
  match.setWish(localId, dx, dy);
}

function applyEvents(events) {
  for (const ev of events) {
    if (ev.type === 'bomb') audio.cue('bomb');
    if (ev.type === 'blast') {
      audio.cue('blast');
      trauma = Math.min(1, trauma + T.shakeTraumaBomb);
      flash = 1;
      hitStop = T.hitStopMs / 1000;
    }
    if (ev.type === 'pickup') audio.cue('pickup');
    if (ev.type === 'death') {
      audio.cue('death');
      trauma = Math.min(1, trauma + T.shakeTraumaDeath);
      hitStop = T.deathStopMs / 1000;
      slow = T.deathSlowMs / 1000;
      banner('KABOOM');
    }
    if (ev.type === 'round') {
      banner(`ROUND ${ev.round}`);
      audio.cue('round');
    }
    if (ev.type === 'win') {
      audio.cue('win');
      banner(ev.id < 0 ? 'DRAW' : `${match.players[ev.id].name} WINS`);
      if (ev.match) {
        setScreen('over');
        $('overtitle').textContent = ev.id === localId ? 'You win the match' : 'Match over';
        $('overtext').textContent = match.players.map(p => `${p.name}: ${p.wins} wins, ${p.kills} KOs`).join(' · ');
        net?.leave();
      }
    }
    if (ev.type === 'wall') {
      banner('SUDDEN DEATH');
      audio.cue('wall');
    }
    if (ev.type === 'disease') banner('SICK!');
  }
}

function ingestPeers(list) {
  peers = list;
  if (!match || mode === 'solo') return;
  const humans = list.filter(m => m.state);
  for (let i = 0; i < match.players.length; i++) {
    const seat = humans[i];
    if (!seat) {
      match.players[i].bot = i !== localId;
      match.players[i].remote = false;
      continue;
    }
    if (seat.playerId === netClientId) {
      localId = i;
      match.players[i].bot = false;
      match.players[i].remote = false;
      match.players[i].name = seat.name || 'You';
      continue;
    }
    const s = seat.state;
    const p = match.players[i];
    p.bot = false;
    p.remote = true;
    p.name = seat.name || `P${i + 1}`;
    p.x += ((s.x / 100) - p.x) * 0.35;
    p.y += ((s.y / 100) - p.y) * 0.35;
    p.dir = s.d;
    p.alive = s.hp > 0;
    p.ghost = s.hp === 2;
    p.kills = s.k;
    p.wins = s.w;
  }
}

let netClientId = null;

function stepSim(dt) {
  if (!match || paused) return;
  if (hitStop > 0) {
    hitStop -= dt;
    return;
  }
  const scale = slow > 0 ? T.deathSlowScale : 1;
  if (slow > 0) slow -= dt;
  localInput();
  driveBots(match, botMem, dt * scale);
  match.step(dt * scale);
  applyEvents(match.drainEvents());
  trauma = Math.max(0, trauma - T.shakeDrainPerSec * dt);
  flash = Math.max(0, flash - dt / (T.flashMs / 1000));
  match.trauma = trauma;
  match.flash = flash;
  if (announceT > 0) {
    announceT -= dt;
    if (announceT <= 0) {
      announce = '';
      $('banner').hidden = true;
    }
  }
  sendClock += dt;
  if (sendClock >= 1 / T.netHz) {
    sendClock = 0;
    net?.send(match, localId);
  }
  syncHud();
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!hidden && screen === 'play') {
    acc += dt;
    const step = 1 / T.stepHz;
    let n = 0;
    while (acc >= step && n < T.maxCatchUpSteps) {
      stepSim(step);
      acc -= step;
      n += 1;
    }
  }
  if (match) draw(canvas, match, view, prefs, announce);
  else {
    driveBots(attract, botMem, 1 / 60);
    if (attract.phase === 'intro') attract.phase = 'fight';
    attract.step(1 / 60);
    attract.drainEvents();
    if (attract.phase === 'match' || attract.phase === 'outro' && attract.matchWinner >= 0) {
      attract = new Match({ seed: (attract.seed + 17) >>> 0, arenaId: 'chaos', playerCount: 8, roster: Array.from({ length: 8 }, (_, i) => ({ bot: true, difficulty: 'normal', name: `Bot ${i}` })) });
    }
    draw(canvas, attract, view, prefs, '');
  }
  if (!trailer) requestAnimationFrame(frame);
}

function resize() {
  view = layout(canvas, trailer);
}
window.addEventListener('resize', resize);

window.addEventListener('keydown', e => {
  keys.add(e.code);
  if (e.code === 'Space') {
    e.preventDefault();
    match?.pressBomb(localId);
    net?.emitBomb(match, localId);
  }
  if (e.code === 'KeyE' || e.code === 'ShiftLeft') match?.pressAction(localId);
  if (e.code === 'KeyM') {
    prefs.mute = !prefs.mute;
    audio.mix();
  }
  if (e.code === 'Escape' && screen === 'play') {
    paused = true;
    setScreen('pause');
    net?.leave();
  }
});
window.addEventListener('keyup', e => keys.delete(e.code));

function bindHold(el, on, off) {
  el.addEventListener('pointerdown', e => {
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    on();
  });
  el.addEventListener('pointerup', off);
  el.addEventListener('pointercancel', off);
}
bindHold($('bombbtn'), () => {
  match?.pressBomb(localId);
  net?.emitBomb(match, localId);
}, () => {});
bindHold($('actbtn'), () => match?.pressAction(localId), () => {});

$('stick').addEventListener('pointerdown', e => {
  stick.id = e.pointerId;
  $('stick').setPointerCapture(e.pointerId);
  moveStick(e);
});
$('stick').addEventListener('pointermove', e => { if (stick.id === e.pointerId) moveStick(e); });
function endStick(e) {
  if (stick.id !== e.pointerId) return;
  stick.id = null;
  stick.x = stick.y = 0;
}
$('stick').addEventListener('pointerup', endStick);
$('stick').addEventListener('pointercancel', endStick);
function moveStick(e) {
  const r = $('stick').getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width * 2 - 1;
  const y = (e.clientY - r.top) / r.height * 2 - 1;
  const m = Math.hypot(x, y) || 1;
  const dead = 0.18;
  stick.x = m < dead ? 0 : x / m;
  stick.y = m < dead ? 0 : y / m;
}

$('quick').onclick = () => startMatch('quick');
$('solo').onclick = () => startMatch('solo');
$('private').onclick = () => setScreen('lobby');
$('howto').onclick = () => setScreen('help');
$('settings').onclick = () => setScreen('opts');
$('backhelp').onclick = () => setScreen('title');
$('backopts').onclick = () => setScreen('title');
$('backlobby').onclick = () => { net?.leave(); setScreen('title'); };
$('resume').onclick = () => { paused = false; setScreen('play'); if (mode !== 'solo') net?.play(); };
$('quit').onclick = () => { match = null; net?.leave(); setScreen('title'); };
$('again').onclick = () => startMatch(mode);
$('menu').onclick = () => { match = null; setScreen('title'); };
$('pausebtn').onclick = () => { paused = true; setScreen('pause'); };
$('host').onclick = async () => {
  try {
    const room = await net.host();
    $('invite').textContent = `Code ${room.view.code}`;
    $('start').hidden = false;
  } catch {
    $('invite').textContent = 'Could not create a room. Solo still works.';
  }
};
$('join').onclick = async () => {
  try {
    await net.joinCode($('code').value.trim());
    $('invite').textContent = 'Joined. Waiting for the host.';
  } catch {
    $('invite').textContent = 'Could not join that room.';
  }
};
$('start').onclick = async () => {
  try { await net.startRoom(); startMatch('private'); } catch { $('invite').textContent = 'Need two players to start.'; }
};
for (const id of ['arena', 'bots', 'skill']) {
  $(id).onchange = () => { prefs[id === 'bots' ? 'bots' : id] = $(id).value; };
}
$('music').onchange = () => { prefs.music = $('music').checked; audio.mix(); };
$('sfx').onchange = () => { prefs.sfx = $('sfx').checked; audio.mix(); };
$('shake').oninput = () => { prefs.shake = Number($('shake').value); };
$('flash').oninput = () => { prefs.flash = Number($('flash').value); };

document.addEventListener('visibilitychange', () => {
  hidden = document.hidden;
  last = performance.now();
  if (hidden) net?.leave();
  else if (screen === 'play' && mode !== 'solo') net?.play();
});

setScreen(trailer || demo ? 'title' : 'title');
resize();
if (trailer) {
  startMatch('solo');
  window.__ATOMIC__ = {
    step(dt = 1 / 60) {
      stepSim(dt);
      if (match) draw(canvas, match, view, prefs, announce);
    },
    bomb() { match?.pressBomb(localId); },
    move(dx, dy) { match?.setWish(localId, dx, dy); },
    state() { return match && { phase: match.phase, round: match.round, alive: match.living().length }; },
  };
  if (demo) startMatch('solo');
} else {
  if (demo) startMatch('solo');
  requestAnimationFrame(frame);
  import('/sdk/labs.js')
    .then(({ createLabs }) => {
      const client = createLabs({ game: 'atomic-bomberman' });
      netClientId = client.playerId;
      client.onStatus(() => { netClientId = client.playerId; });
      net = liveArena({
        onPeers: ingestPeers,
        onEvent() {},
        onStatus(status) {
          root.dataset.live = status === 'online' ? 'true' : 'false';
          $('linkstate').textContent = status === 'online' ? 'Live arena ready.' : 'Offline solo is always ready.';
        },
      });
      net.ready(client);
      root.dataset.ready = 'true';
    })
    .catch(() => { root.dataset.ready = 'true'; });
}
