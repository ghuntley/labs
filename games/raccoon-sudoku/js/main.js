import { rules, feel } from './tuning.js';
import { cells, col, row, coord, peers, single } from './sudoku.js';
import { Solo } from './solo.js';
import { Live } from './live.js';
import { Audio } from './audio.js';
import { icon } from './art.js';
import { $, aim, burst, impact, prepare, pressed, render, renderGrid, rivalName, status } from './view.js';

const prefs = { mute: false, music: 1, sfx: true, pace: 1, prune: true, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches, shake: 60, flash: 45 };
const storageKey = 'paw-pop.preferences-v1';
try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  for (const [key, value] of Object.entries(prefs)) {
    const v = saved?.[key];
    if (typeof v === typeof value && (typeof v === 'boolean' || Number.isInteger(v) && v >= 0 && v <= ($(key).max || 2))) prefs[key] = v;
  }
} catch { /* No storage required. */ }
const sound = new Audio(prefs);
const live = new Live(sync, disconnected, () => {
  dropInput();
  if (ui) ui.pending = null;
  if (latestRoom && !match) $('waiting').textContent = 'Reconnecting…';
});
let solo, match, ui, startedAt, latestRoom, quick, finished, lastFrame;
const now = () => solo ? solo.now() : live.now();
const modal = () => document.querySelector('dialog[open]');
const playing = () => !!match && !finished && !modal() && !document.hidden;
const name = index => rivalName(index, solo);
const show = id => { if (!$(id).open) $(id).showModal(); };
const closeAll = () => document.querySelectorAll('dialog[open]').forEach(node => node.close());
const on = (id, handler) => $(id).addEventListener('click', handler);
const pointers = new Map();

prepare();
function settings() {
  document.body.classList.toggle('reduced', prefs.reduced);
  sound.mix();
  pressed('sound', !prefs.mute);
  $('sound').setAttribute('aria-label', prefs.mute ? 'Unmute sound' : 'Mute sound');
  $('sound').title = prefs.mute ? 'Unmute (M)' : 'Mute (M)';
  $('sound').innerHTML = icon(prefs.mute ? 'mute' : 'sound');
  try { localStorage.setItem(storageKey, JSON.stringify(prefs)); } catch { /* Private browsing. */ }
}
settings();
for (const input of $('settings').querySelectorAll('input, select')) {
  const key = input.id, field = input.type === 'checkbox' ? 'checked' : 'value';
  input[field] = prefs[key];
  input.oninput = () => {
    prefs[key] = field === 'checked' ? input.checked : Number(input.value);
    if (key === 'pace' && solo) solo.delayS = feel.aiMoveS[prefs.pace];
    settings();
  };
}
on('sound', () => { prefs.mute = !prefs.mute; settings(); sound.play('note'); });
document.addEventListener('click', e => {
  const path = e.composedPath();
  if (path.some(el => el.tagName === 'BUTTON') && !path.some(el => el.id === 'sound' || el.hasAttribute?.('data-game-controls'))) sound.play('pick');
});
for (const btn of document.querySelectorAll('.close, .close-manual')) btn.onclick = () => btn.closest('dialog').close();
for (const [id, dialog] of [['help', 'manual'], ['options', 'settings'], ['guide', 'manual'], ['prefs', 'settings'], ['friends', 'invite']]) {
  on(id, () => { dropInput(); show(dialog); });
}
function dropInput() {
  pointers.clear();
  if (ui) ui.buffer = null;
}
function screen(isPlay) {
  $('title').hidden = isPlay;
  for (const id of ['play', 'pause', 'clock']) $(id).hidden = !isPlay;
  document.body.dataset.screen = isPlay ? 'play' : 'title';
}
function home() {
  dropInput();
  live.leave();
  solo = match = ui = latestRoom = null;
  finished = quick = false;
  closeAll();
  screen(false);
}
function pause() {
  if (!match || finished) return;
  dropInput();
  $('menu-title').textContent = solo ? 'Paused' : 'Live battle';
  $('resume-note').textContent = solo ? 'Finish the grid or pop all seven hearts.' : 'The clock keeps running. Leaving forfeits your hearts.';
  $('restart').hidden = !solo;
  show('menu');
}
on('pause', pause);
on('resume', () => $('menu').close());
on('restart', startSolo);
on('quit', home);
on('home', home);
$('result').oncancel = home;
$('lobby').oncancel = home;
on('retry', () => {
  if (solo) startSolo();
  else if (quick) connect(true);
  else { home(); show('invite'); }
});

function newRound(m, start) {
  closeAll();
  screen(true);
  finished = false;
  startedAt = start;
  match = m;
  const grid = Array.from(m.grid, Number);
  ui = {
    cell: cells.find(i => !grid[i] && single(grid, i) > 0) ?? grid.indexOf(0),
    notes: [], pencil: false, splash: false, radar: false, target: m.players.find(p => p.index !== m.me && p.hp)?.index ?? (m.me ? 0 : 1),
    messageUntil: 0, cursor: null,
  };
  for (const id of ['self', 'rival']) delete $(id).dataset.pose;
  $('mode').textContent = solo ? 'Solo vs AI' : `${m.players.length} live`;
  sound.play('start');
  paint();
}
function startSolo() {
  home();
  solo = new Solo(prefs.pace);
  newRound(solo.read(), 0);
}
on('solo', startSolo);
on('fallback', startSolo);
on('quick', () => connect(true));
on('host', () => connect(false));
on('cancel', home);
$('join-form').onsubmit = e => {
  e.preventDefault();
  connect(false, $('code').value.trim().toUpperCase());
};
on('copy', async () => {
  const code = latestRoom?.code;
  if (!code) return;
  const link = `${location.origin}${location.pathname}?room=${code}`;
  try {
    if (navigator.share) await navigator.share({ title: 'Paw Pop Sudoku', url: link });
    else {
      await navigator.clipboard.writeText(link);
      $('copy').querySelector('small').textContent = 'Copied!';
    }
  } catch { $('waiting').textContent = 'Share the eight characters above.'; }
});
on('start', async () => {
  const room = live.room;
  if (!room) return;
  $('start').disabled = true;
  try { await room.start(); }
  catch { if (room === live.room) { $('start').disabled = false; $('waiting').textContent = 'Everyone needs to be online. Try again.'; } }
});
function connect(search, code) {
  home();
  quick = search;
  $('lobby-title').textContent = search ? 'Finding rivals…' : 'Connecting…';
  $('waiting').textContent = search ? 'No rivals in 8 seconds? Mochi will play!' : 'Opening the room…';
  $('private').hidden = $('start').hidden = true;
  $('fallback').hidden = !search;
  $('copy').querySelector('small').textContent = navigator.share ? 'Share' : 'Copy link';
  show('lobby');
  live.join(quick, code);
}
function disconnected(reason) {
  if (finished) return;
  if (!match && quick && !latestRoom?.startsAt && !['replaced', 'policy', 'player_changed'].includes(reason)) {
    startSolo();
    tell('No live rival · Mochi joined instead');
    return;
  }
  const message = {
    not_found: 'No room with that code.', wrong_phase: 'That battle has started.', full: 'Room full!',
    expired: 'Room expired.', owner_left: 'Your host left.', too_few: 'Not enough raccoons.',
    already_seated: 'Already playing. Check other tabs or wait 30 seconds.',
    replaced: 'This seat moved to another tab.', rate_limited: 'Too many tries. Please wait a minute.',
    finished: 'Time ran out. No winner this round.',
  }[reason];
  home();
  $('lobby-title').textContent = 'Room closed';
  $('waiting').textContent = message || 'Connection lost. Try again or battle Mochi.';
  $('private').hidden = $('start').hidden = true;
  $('fallback').hidden = false;
  show('lobby');
}
function sync(room, me) {
  latestRoom = room;
  if (room.match) {
    if (!match) newRound(room.match, room.startsAt);
    ui.away = new Set(room.members.filter(m => !m.online).map(m => m.playerId));
    $('mode').textContent = `${room.match.players.filter(p => p.hp > 0).length} live`;
    reconcile(room.match, me.seq);
    return;
  }
  const { members, code, phase, ownerId } = room;
  const owner = ownerId === me.playerId, counting = phase === 'countdown';
  $('private').hidden = quick;
  $('fallback').hidden = !quick || counting || members.length > 1;
  $('start').hidden = !owner || counting;
  $('start').disabled = members.length < 2 || !members.every(m => m.online);
  $('room-code').textContent = code ?? '';
  $('roster').replaceChildren(...members.map((p, i) => {
    const item = document.createElement('li');
    item.textContent = `${name(i)} · ${p === me ? 'You' : p.name}${!p.online ? ' (away)' : p.playerId === ownerId ? ' (host)' : ''}`;
    return item;
  }));
  if (counting) $('waiting').textContent = `${members.length} raccoons · Get ready!`;
  else if (quick) {
    $('lobby-title').textContent = members.length < 2 ? 'Finding rivals…' : 'Match found!';
    $('waiting').textContent = members.length < 2 ? 'No rivals in 8 seconds? Mochi will play!' : `${members.length} raccoons · Gathering players…`;
  } else {
    $('lobby-title').textContent = `Room · ${members.length} / 8`;
    $('waiting').textContent = !owner ? 'Waiting for the host…' : members.length < 2 ? 'Share the room code to start.' : 'All set? Start when you’re ready.';
  }
}

function finish() {
  if (finished) return;
  finished = true;
  const { winner, reason, me, players, best, hits } = match, won = winner === me;
  dropInput();
  live.leave();
  closeAll();
  $('result-title').textContent = won ? 'You win!' : winner === null ? 'Popped!' : `${name(winner)} wins!`;
  $('outcome').textContent = winner === null ? 'Out of hearts. The battle continues.' : reason === 'solved' ? 'Sudoku solved first!' : 'Last raccoon standing!';
  $('stats').textContent = `${players[me].solved} digits · ${hits} hearts popped · ×${best} best`;
  $('retry').textContent = solo ? 'Play again' : quick ? 'Quick battle' : 'Play with friends';
  $('result').querySelector('.portrait').dataset.pose = won ? 'yay' : 'hit';
  show('result');
  document.body.dataset.screen = 'result';
  if (won && !prefs.reduced) burst($('result'), true);
  sound.play(won ? 'win' : 'lose');
}
function paint() {
  const t = now();
  render(match, ui, t, solo);
  status(match, ui, t, t - startedAt, solo?.aiming, !solo && !live.connected);
}
function tell(message, tone = '') {
  ui.message = message;
  ui.tone = tone;
  ui.messageUntil = now() + feel.feedbackMs;
}
function pose(id, expression) {
  $(id).dataset.pose = expression;
  ui[id + 'Until'] = now() + feel.poseMs;
}
function refuse(message) { tell(message, 'bad'); sound.play('wrong'); }
function receipt(r, pending) {
  const { kind, cell, lines, gain } = r;
  switch (kind) {
    case 'correct': {
      const digit = Number(match.grid[cell]);
      ui.notes[cell] = null;
      if (prefs.prune) for (const i of peers[cell]) ui.notes[i]?.delete(digit);
      const chain = match.combo % rules.comboEvery === 0;
      const label = lines ? `${lines} set${lines > 1 ? 's' : ''} complete` : chain ? `×${match.combo} combo!` : 'Correct!';
      const ready = match.charge >= rules.splash ? ' · Splash ready' : match.charge >= rules.shot ? ' · Fire on radar!' : '';
      tell(`${label} +${gain}${ready}`, 'good');
      pose('self', chain ? 'smug' : 'yay');
      sound.play(chain || lines ? 'chain' : 'correct', match.combo);
      impact('board', cell, true, prefs);
      break;
    }
    case 'wrong':
      ui.wrong = { cell, digit: pending?.digit ?? '×' };
      ui.buffer = null;
      refuse('Not quite · Try again in 1½ seconds');
      impact('board', cell, false, prefs);
      break;
    case 'hit': case 'miss':
      if (r.damage) {
        pose('rival', 'hit'); pose('self', 'yay');
        tell(`HIT ${coord(cell)}! ${name(r.target)} −${r.damage} heart${r.damage > 1 ? 's' : ''}`, 'good');
      } else tell(`MISS ${coord(cell)} · Sonar scanned nearby`);
      sound.play(kind);
      impact('radar', cell, !!r.damage, prefs);
      ui.splash = false;
      break;
    default: refuse(({ shield: 'Shield up', spent: 'Already popped', empty: 'Solve to charge', reload: 'Reloading…' })[kind] ?? 'Wait a beat');
  }
}
function reconcile(next, seq) {
  const old = match, pending = ui.pending;
  match = next;
  if (solo || pending && seq > pending.seq) ui.pending = null;
  if (next.receipt && next.receipt.serial !== old.receipt?.serial) receipt(next.receipt, pending);
  const hit = next.incoming;
  if (hit && hit.serial !== old.incoming?.serial) {
    const from = name(hit.from);
    if (hit.damage) {
      tell(`${from} HIT ${coord(hit.cell)} · −${hit.damage} · Solve to clear ink`, 'bad');
      pose('self', 'hit'); sound.play('ouch'); impact('board', hit.cell, false, prefs);
    } else { tell(`${from} missed at ${coord(hit.cell)}!`); sound.play('miss'); }
  }
  if (next.winner === null && next.players[next.me].hp && !next.players[ui.target].hp) cycle(1);
  paint();
  if (next.winner !== null || !next.players[next.me].hp) finish();
}

// The SDK coalesces motion at 10 Hz. Keep one immutable command in flight
// until the sender's sequence advances, plus a short newest-press buffer.
function submit(cmd) {
  if (!playing()) return;
  if (!solo && !live.connected) return refuse('Reconnecting…');
  const wait = (cmd.kind === 'place' ? match.readyAt : match.reloadAt) - now();
  if (ui.pending || wait > 0) {
    if (wait > feel.bufferMs) return refuse(cmd.kind === 'place' ? 'Wait a moment' : 'Reloading…');
    ui.buffer = { cmd, until: now() + feel.bufferMs };
    sound.play('tap');
    return;
  }
  ui.buffer = null;
  const seq = latestRoom?.members.find(m => m.playerId === live.client.playerId)?.seq;
  ui.pending = { ...cmd, seq };
  if (solo) {
    solo.send(cmd);
    reconcile(solo.read());
  } else if (live.room?.send(cmd)) {
    sound.play('tap');
    paint();
  } else { ui.pending = null; refuse('Connection interrupted'); }
}
function select(cell) {
  if (!playing()) return;
  ui.cell = cell;
  ui.radar = false;
  ui.messageUntil = 0;
  sound.play('tap');
  paint();
}
function digit(n) {
  if (!playing()) return;
  const { cell } = ui;
  if (match.grid[cell] !== '0' || ui.pending?.kind === 'place' && ui.pending.cell === cell) return refuse('Choose an empty square');
  if (ui.pencil) {
    const notes = ui.notes[cell] ??= new Set();
    if (notes.has(n)) notes.delete(n); else notes.add(n);
    sound.play('note');
    renderGrid(match, ui, now());
  } else submit({ kind: 'place', cell, digit: n });
}
function swap(radar) {
  if (!playing()) return;
  ui.radar = radar; ui.messageUntil = 0;
  if (radar) ui.cursor ??= 40;
  else ui.cursor = null;
  paint();
}
function cycle(dir) {
  const count = match.players.length;
  for (let i = 0; i < count; i++) {
    ui.target = (ui.target + dir + count) % count;
    if (ui.target !== match.me && match.players[ui.target].hp) break;
  }
  ui.cursor = null; ui.messageUntil = 0;
  paint();
}
function weapon(splash) {
  ui.splash = splash;
  swap(true);
  tell(splash ? '3×3 Splash · 5 charge · Up to 2 hearts' : 'Shot · 2 charge · 1 heart');
}
function fire(cell) {
  if (!playing()) return;
  ui.cursor = cell;
  const kind = ui.splash ? 'splash' : 'shot';
  if (match.charge < rules[kind]) return refuse(`Need ${rules[kind]} charge · Solve more squares`);
  if (match.players[ui.target].shieldUntil > now()) return refuse('Shield up · Save that shot');
  submit({ kind, cell, target: ui.target });
}
on('to-board', () => swap(false));
on('to-radar', () => swap(true));
on('prev', () => cycle(-1));
on('next', () => cycle(1));
on('shot', () => weapon(false));
on('splash', () => weapon(true));
function pad(button) {
  if (button.id === 'notes') {
    ui.pencil = !ui.pencil;
    sound.play('note'); swap(false);
  } else digit(Number(button.dataset.digit));
}
const control = e => e.composedPath().find(n => n.tagName === 'BUTTON');
function square(surface, e) {
  const r = surface.getBoundingClientRect();
  const x = Math.floor(9 * (e.clientX - r.left) / r.width), y = Math.floor(9 * (e.clientY - r.top) / r.height);
  return x >= 0 && x < 9 && y >= 0 && y < 9 ? y * 9 + x : null;
}
for (const id of ['board', 'radar', 'numbers']) {
  const el = $(id);
  const perform = button => id === 'numbers' ? pad(button) : (id === 'board' ? select : fire)(Number(button.dataset.cell));
  el.onpointerdown = e => {
    const button = control(e);
    if (!playing() || e.button !== 0 || !button) return;
    pointers.set(e.pointerId, { id, target: ui.target });
    el.setPointerCapture(e.pointerId);
    if (id !== 'radar') perform(button);
    else { ui.cursor = Number(button.dataset.cell); aim(ui); }
  };
  el.onpointermove = e => {
    if (!playing() || id === 'numbers') return;
    const i = square(el, e);
    if (id === 'radar' && i !== ui.cursor) { ui.cursor = i; aim(ui); }
    if (id === 'board' && i != null && pointers.has(e.pointerId) && i !== ui.cell) select(i);
  };
  el.onpointerup = e => {
    const pointer = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    if (id !== 'radar' || !playing() || !pointer || ui.target !== pointer.target) return;
    const i = square(el, e);
    if (i != null) fire(i);
  };
  el.onlostpointercapture = el.onpointercancel = e => pointers.delete(e.pointerId);
  el.onclick = e => { if (!e.detail && control(e) && playing()) perform(control(e)); };
}
$('radar').onpointerleave = () => { if (playing() && !ui.radar) { ui.cursor = null; aim(ui); } };

document.addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey || modal() || document.hidden) return;
  const key = e.key.toLowerCase();
  if (key === 'm' && !e.repeat) return $('sound').click();
  if (!playing()) return;
  const delta = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] }[key];
  if (delta) {
    e.preventDefault();
    const i = ui.radar ? ui.cursor ?? 40 : ui.cell;
    const dest = (row(i) + delta[1] + 9) % 9 * 9 + (col(i) + delta[0] + 9) % 9;
    if (ui.radar) { ui.cursor = dest; aim(ui); } else select(dest);
    return;
  }
  if (e.repeat) return;
  if (/^[1-9]$/.test(key)) { swap(false); digit(+key); }
  else if (key === 'escape') pause();
  else if (key === 'r') swap(!ui.radar);
  else if (key === 'n') pad($('notes'));
  else if (key === 'q' || key === 'e') cycle(key === 'q' ? -1 : 1);
  else if (key === 'backspace') { ui.notes[ui.cell] = null; paint(); }
  else if (ui.radar && key === ' ') weapon(!ui.splash);
  else if (ui.radar && key === 'enter') fire(ui.cursor ?? 40);
  else return;
  e.preventDefault();
});

function frame(time) {
  const dt = Math.min(feel.maxStepS, (time - (lastFrame ?? time)) / 1000);
  lastFrame = time;
  if (!document.hidden) sound.update();
  if (latestRoom?.phase === 'countdown') $('lobby-title').textContent = `Battle in ${Math.max(1, Math.ceil((latestRoom.startsAt - live.now()) / 1000))}…`;
  if (playing()) {
    if (solo) {
      const warning = !!solo.aiming;
      if (solo.tick(dt)) reconcile(solo.read());
      if (solo.aiming && !warning) sound.play('aim');
    }
    const t = now();
    if (ui.buffer && !ui.pending) {
      const { cmd, until } = ui.buffer;
      if (t > until) { ui.buffer = null; refuse('Tap again'); }
      else if (t >= (cmd.kind === 'place' ? match.readyAt : match.reloadAt)) submit(cmd);
    }
    for (const id of ['self', 'rival']) if (ui[id + 'Until'] <= t) {
      delete $(id).dataset.pose; delete ui[id + 'Until'];
    }
    const shield = match.players[match.me].shieldUntil > t;
    if (ui.wrong && t >= match.readyAt || shield !== ui.shield) {
      if (t >= match.readyAt) ui.wrong = null;
      ui.shield = shield;
      renderGrid(match, ui, t);
    }
    status(match, ui, t, t - startedAt, solo?.aiming, !solo && !live.connected);
  }
  requestAnimationFrame(frame);
}
function suspend() {
  lastFrame = undefined;
  dropInput();
  if (solo && !finished && !modal()) pause();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); else lastFrame = undefined; });
window.addEventListener('pagehide', e => { suspend(); if (!e.persisted) live.client?.close(); });
window.addEventListener('pageshow', () => { lastFrame = undefined; });
const code = new URLSearchParams(location.search).get('room');
if (/^[A-Z2-9]{8}$/.test(code)) {
  $('code').value = code;
  show('invite');
}
requestAnimationFrame(frame);
