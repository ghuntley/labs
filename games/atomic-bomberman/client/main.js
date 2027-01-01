import { T, V, FEEL, BOT_LEVELS } from '../core/tuning.js';
import { ARENAS, SCHEMES } from '../core/arenas.js';
import { createMatch, stepMatch, skipScore, ITEMS, ITEM, DISEASES, SICK, ALIVE, GHOST, activeBombs, TRIGGER } from '../core/sim.js';
import { think } from '../core/bots.js';
import { BOT_NAMES, ROUND_CHOICES } from '../core/wire.js';
import { loadArt, loadBg, art, COLORS, ITEM_INFO, SICK_INFO, iconURL, portraitURL, propURL, bomberSheet, drawFrame } from './art.js';
import { createView, teamColor } from './view.js';
import { createAudio } from './audio.js';
import { createInput, codeOf, DEFAULT_KEYS, ACTIONS, keyName } from './input.js';
import { createDirector } from './director.js';
import { createLink, shortName } from './net.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
const STEP = 1 / T.stepHz;

// ---------- preferences (device only) ----------
const PREF_KEY = 'atomic-bomberman.prefs-v2', REC_KEY = 'atomic-bomberman.record-v2';
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)) ?? {}; } catch { return {}; } },
  set(k, v) { if (TRAILER) return; try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const reducedOS = matchMedia('(prefers-reduced-motion: reduce)').matches;
const prefs = { music: 0.6, sfx: 0.8, voice: 0.9, shake: reducedOS ? 0 : 0.7, flash: reducedOS ? 0.3 : 0.8, mute: false, reduced: reducedOS,
  captions: true, danger: false, marks: false, vibrate: true, hints: true, speed: 1, keys: null, ...(TRAILER ? {} : store.get(PREF_KEY)) };
const setup = { arena: 0, scheme: 0, seats: 8, humans: 1, level: 1, wins: 3, roundSec: 120, walls: 3, ghosts: true, revive: true, teams: false, color: 0, ...(prefs.setup ?? {}) };
const record = { played: 0, won: 0, kills: 0, best: 0, ...store.get(REC_KEY) };
const savePrefs = () => { prefs.setup = setup; store.set(PREF_KEY, prefs); };
const num = (v, a, b, d) => (Number.isFinite(v) ? Math.min(b, Math.max(a, Math.round(v))) : d);
Object.assign(setup, { arena: num(setup.arena, -1, ARENAS.length - 1, 0), scheme: num(setup.scheme, 0, SCHEMES.length - 1, 0), seats: num(setup.seats, 2, 10, 8),
  humans: num(setup.humans, 1, 2, 1), level: num(setup.level, 0, 2, 1), wins: num(setup.wins, 1, 9, 3), walls: num(setup.walls, 0, 3, 3), color: num(setup.color, 0, 9, 0) });
if (!ROUND_CHOICES.includes(setup.roundSec)) setup.roundSec = 120;

// ---------- state ----------
const S = { screen: 'loading', mode: 'demo', match: null, me: [], paused: false, acc: 0, fast: false, freeze: 0, slow: 0,
  shownG: null, shownPhase: '', back: 'title', online: false, bonus: null, idleT: 0, deaths: 0, selfKills: 0, taught: new Set(), recorded: false, errors: 0 };
const body = document.body;
let touchMode = matchMedia('(pointer: coarse)').matches || params.has('touch');

const view = createView($('game'), prefs);
let capTimer;
const audio = TRAILER ? { play() {}, music() {}, say: () => false, mix() {}, duck() {}, preload() {} } : createAudio(prefs, (text, len) => {
  if (!prefs.captions || S.mode === 'demo') return;
  const c = $('caption'); c.textContent = text; c.hidden = false;
  clearTimeout(capTimer); capTimer = setTimeout(() => (c.hidden = true), Math.max(1200, len * 1000 + 300));
});
function buzz(kind) {
  if (!prefs.vibrate || !touchMode || !navigator.vibrate) return;
  try { navigator.vibrate(kind === 'death' ? V.vibrateDeathMs : kind === 'kill' ? [30, 40, 30] : V.vibrateBombMs); } catch {}
}
const director = createDirector({ audio, view, buzz, ui: {
  feed(...parts) {
    const li = document.createElement('li');
    for (const p of parts) { if (typeof p === 'string') li.append(p); else { const b = document.createElement('b'); b.textContent = p.name; b.style.color = p.col; li.append(b); } }
    $('feed').append(li);
    while ($('feed').children.length > 4) $('feed').firstChild.remove();
    setTimeout(() => li.remove(), 4000);
  },
  bump(i) { const li = $('roster').children[i]; if (li) { li.classList.remove('bump'); void li.offsetWidth; li.classList.add('bump'); } },
  picked(k) {
    S.kitNew = k;
    if (['kick', 'punch', 'glove', 'line', 'trigger'].includes(k) && !S.taught.has(k)) { S.taught.add(k); hint(controlText(ITEM_INFO[k].tip), 4.5); }
  },
  died(v, k, style) {
    S.deaths++; $('hint').hidden = true; hintT = 0;
    const why = style === 8 ? 'Flattened by the closing walls.' : k === v ? 'Caught by your own blast.' : k ? `Blasted by ${k.r.name}.` : 'Knocked out.';
    S.why = why;
    if (k === v && ++S.selfKills >= 2 && !prefs.danger) hint('Tip: turn on Blast preview in Settings to see where bombs will reach.', 5);
  },
} });

const playing = () => S.screen === 'play' && !S.paused;
const input = createInput({ onPause: () => pause(true), onMute: toggleMute, active: () => playing() && S.match && (S.match.phase === 'play' || S.match.phase === 'intro' || S.match.phase === 'outro') });
input.bindTouch($('touch'));
function applyKeys() { input.keys = [{ ...DEFAULT_KEYS[0], ...(prefs.keys ?? {}) }, DEFAULT_KEYS[1]]; }
applyKeys();

const keyFor = a => keyName(input.keys[0][a][0]);
function controlText(t) {
  if (touchMode) return t.replace(/Action/g, 'ACT').replace(/(Hold|Press) Bomb/g, '$1 BOMB');
  return t.replace(/Action/g, keyFor('act')).replace(/(Hold|Press) Bomb/g, `$1 ${keyFor('bomb')}`);
}
let hintT = 0;
function hint(text, sec = 4) { if (!prefs.hints || TRAILER) return; $('hint').textContent = text; $('hint').hidden = false; hintT = sec; }
let toastT;
function toast(text) { const t = $('toast'); t.textContent = text; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 3200); }

// ---------- screens ----------
const SCREENS = ['loading', 'title', 'setup', 'room', 'help', 'settings', 'pause', 'scores'];
function show(name) {
  S.screen = name; body.dataset.screen = name;
  for (const s of SCREENS) $(s).hidden = s !== name;
  const inGame = S.mode !== 'demo';
  $('hud').hidden = !inGame;
  $('touch').hidden = !(inGame && touchMode && name === 'play');
  if (name !== 'play') input.clear();
  const el = $(name);
  if (el && name !== 'loading') {
    const f = el.querySelector('[data-focus]') ?? el.querySelector('button.primary:not([hidden]):not(:disabled)') ?? el.querySelector('button');
    if (f && !touchMode) f.focus({ preventScroll: true }); else document.activeElement?.blur?.();
  } else document.activeElement?.blur?.();
  layout();
}
function layout() {
  body.classList.toggle('touch', touchMode && !TRAILER);
  body.classList.toggle('reduced', !!prefs.reduced);
  const w = innerWidth, h = innerHeight;
  if (S.mode === 'demo' || TRAILER) {
    if (TRAILER) return view.resize(S.trailerRect ?? { x: 0, y: 70, w, h: h - 70 });
    return view.resize(w > 760 && h > 520 ? { x: w * 0.3, y: 0, w: w * 0.7, h } : { x: 0, y: 0, w, h });
  }
  const bar = $('bar').offsetHeight || 60, css = document.documentElement.style;
  css.setProperty('--barH', bar + 'px');
  body.classList.toggle('portrait', touchMode && h > w);
  if (touchMode) {
    if (h > w) { // portrait: board on top, messages in the middle, thumbs below
      const top = bar + 46, boardH = (w / 15.8) * 10.8;
      const spare = Math.max(0, h - top - boardH - 330);
      const y = top + spare * 0.4;
      view.resize({ x: 0, y, w, h: boardH, padX: 0.4, padT: 1.1, padB: 0.9 });
      css.setProperty('--belowY', Math.round(y + boardH + 6) + 'px');
      css.setProperty('--zoneH', Math.max(170, Math.min(h * 0.42, h - y - boardH)) + 'px');
    } else {
      css.setProperty('--zoneH', '70%');
      view.resize({ x: 0, y: bar, w, h: h - bar, padX: 0.6, padT: 0.9, padB: 0.6 });
    }
  } else view.resize({ x: 0, y: bar, w, h: h - bar - 44, padT: 1.0, padB: 0.7 });
}
addEventListener('resize', layout);
addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !touchMode) { touchMode = true; show(S.screen); } }, true);

// ---------- matches ----------
const seed = () => (Math.random() * 2 ** 31) >>> 0;
function roster(n, humans, level, firstColor = setup.color) {
  const colors = [firstColor, ...COLORS.map((_, i) => i).filter(i => i !== firstColor)];
  return Array.from({ length: n }, (_, i) => ({
    name: i < humans ? (humans > 1 ? `Player ${i + 1}` : 'You') : BOT_NAMES[colors[i]], color: colors[i], bot: i >= humans, level, team: i % 2,
  }));
}
function rulesFrom(s) {
  return { arena: s.arena, scheme: s.scheme, wins: s.wins, roundSec: s.roundSec, walls: s.walls, ghosts: s.ghosts, revive: s.revive, teams: s.teams, level: s.level, seats: s.seats };
}
function setMatch(m, me) {
  S.match = m; S.me = me; view.me = me; director.me = me;
  S.shownG = null; S.shownPhase = ''; S.acc = 0; S.fast = false; S.freeze = 0; S.slow = 0; S.recorded = false; S.why = '';
  $('feed').replaceChildren(); $('roster').replaceChildren(); $('kit').replaceChildren(); S.kitKey = '';
  syncRound();
  if (S.mode !== 'demo') hud();
  netChip();
}
function startDemo() {
  S.mode = 'demo'; S.online = false; S.paused = false;
  const arena = S.demoArena = ((S.demoArena ?? Math.floor(Math.random() * ARENAS.length)) + 3) % ARENAS.length;
  const m = createMatch({ seed: seed(), rules: { arena, scheme: Math.random() < 0.5 ? 2 : 3, wins: 1, roundSec: 90, level: 1 }, players: roster(8, 0, 1, 0) });
  m.phase = 'play';
  for (let i = 0; i < 240; i++) stepMatch(m, STEP, think);
  m.g.events.length = 0;
  setMatch(m, []);
  view.showTags = false;
}
function startLocal(kind = 'solo') {
  S.mode = kind; S.online = false; S.paused = false; S.idleT = 0;
  const cfg = kind === 'quick' ? { ...setup, arena: -1, scheme: 0, seats: 10, humans: 1, level: 1, wins: 3, roundSec: 120, walls: 3, ghosts: true, revive: true, teams: false } : setup;
  const rules = { ...rulesFrom(cfg), shuffle: 'rivals' };
  if (params.has('quickround')) Object.assign(rules, { wins: 1, roundSec: Number(params.get('quickround')) || 20 });
  const players = roster(cfg.seats, cfg.humans, cfg.level);
  if (S.bonus && kind === 'solo' && players[S.bonus.i]) players[S.bonus.i].bonus = S.bonus.item;
  S.bonus = null;
  input.split = cfg.humans > 1;
  view.showTags = true;
  $('hint').hidden = true;
  setMatch(createMatch({ seed: seed(), rules, players }), players.map((p, i) => i).slice(0, cfg.humans));
  show('play');
  if (cfg.humans > 1) hint('P1: arrows, Enter bombs, R-Shift acts · P2: WASD, Space bombs, G acts', 7);
  else if (record.played < 3) hint(touchMode ? 'Drag on the left to move. Tap BOMB to drop a bomb, then run!' : `${prefs.keys ? ['up', 'left', 'down', 'right'].map(keyFor).join(' ') : 'Arrows / WASD'} move · ${keyFor('bomb')} drops a bomb · ${keyFor('act')} uses power-ups`, 6);
}

function syncRound() {
  const m = S.match;
  if (!m || S.shownG === m.g) return;
  S.shownG = m.g; S.fast = false; S.why = ''; S.kitKey = '';
  view.reset(m.g, m.g.seed + m.round);
  for (const p of m.g.players) bomberSheet(COLORS[teamColor(m.g, p)].hex);
  buildRoster();
  if (S.mode !== 'demo') director.round(m);
}

// ---------- online ----------
const link = createLink({
  status(s, info) { S.net = s; netChip(); if (s === 'off' && info === 'replaced') toast('You joined from another tab.'); },
  enter(mir) {
    const wasLocal = S.mode === 'quick' && !S.online;
    S.online = true; S.paused = false; input.split = false; view.showTags = true;
    if (link.kind === 'room') S.mode = 'room';
    setMatch(mir.m, mir.me >= 0 ? [mir.me] : []);
    show('play');
    if (wasLocal) { toast(`${link.humans} players in this arena!`); audio.say('joined', 3); }
  },
  drop(reason) {
    if (!S.online) return;
    S.online = false;
    if (S.mode === 'quick') { toast(reason === 'lost' ? 'Connection lost. Carrying on offline.' : 'Back to offline play.'); startLocal('quick'); }
  },
  lobby: drawLobby,
  closed(reason) {
    if (reason === 'left') return;
    const msg = { owner_left: 'The host closed the room.', expired: 'The room expired.', too_few: 'Not enough players left.', finished: 'The room has closed.', replaced: 'You joined from another tab.' }[reason] ?? 'Disconnected from the room.';
    if (S.mode === 'room' && S.online) {
      if (S.match?.phase === 'final' || S.match?.champion >= 0) { S.roomOver = true; if (S.screen !== 'scores') { S.match.phase = 'final'; } return; }
      toast(msg); toTitle();
    } else if (S.screen === 'room') { lobbyMode(false); $('roomErr').textContent = msg; }
  },
});
function netChip() {
  const c = $('netChip'), s = S.net;
  const on = (S.mode === 'quick' || S.mode === 'room') && !TRAILER;
  c.hidden = !on;
  body.dataset.net = on ? s ?? 'off' : 'off';
  body.dataset.online = String(S.online);
  if (!on) return;
  c.dataset.s = S.online ? 'live' : s;
  c.textContent = S.online ? (s === 'reconnecting' ? 'Reconnecting…' : `Live · ${link.humans} online`) :
    { connecting: 'Connecting…', waiting: 'Live · waiting for rivals', reconnecting: 'Reconnecting…', offline: 'Offline · retrying' }[s] ?? 'Offline';
}

// ---------- HUD ----------
function buildRoster() {
  const g = S.match.g, ol = $('roster');
  ol.replaceChildren(...g.players.map(p => {
    const li = document.createElement('li'), col = teamColor(g, p);
    li.style.setProperty('--c', COLORS[col].ui);
    li.innerHTML = '<img alt=""><span class="nm"></span><span class="sc"><em></em><i></i></span>';
    li.firstChild.src = portraitURL(col);
    return li;
  }));
  ol.classList.toggle('many', g.players.length > 6);
  S.hudKey = '';
  layout();
}
const fmt = t => { t = Math.ceil(t); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
function hud() {
  const m = S.match, g = m.g;
  const alive = g.players.filter(p => p.state === ALIVE).length;
  const key = [Math.ceil(g.clock), m.round, m.phase, ...g.players.map(p => `${p.state === ALIVE ? 1 : 0}${p.r.wins},${p.r.kills},${p.r.name}`)].join('|');
  if (key !== S.hudKey) {
    S.hudKey = key;
    $('clock').textContent = g.rules.roundSec > 0 ? fmt(g.clock) : '∞';
    $('clockBox').classList.toggle('hurry', g.hurry && !g.decided);
    $('roundLabel').textContent = `Round ${m.round} · first to ${m.rules.wins}`;
    g.players.forEach((p, i) => {
      const li = $('roster').children[i]; if (!li) return;
      li.classList.toggle('dead', p.state !== ALIVE); li.classList.toggle('me', S.me.includes(i));
      li.children[1].textContent = (prefs.marks ? COLORS[teamColor(g, p)].mark + ' ' : '') + p.r.name;
      li.querySelector('em').textContent = `★${p.r.wins}`;
      li.querySelector('i').textContent = `✸${p.r.kills}`;
      li.title = `${p.r.name}: ${p.r.wins} wins, ${p.r.kills} kills`;
    });
    Object.assign(body.dataset, { alive, players: g.players.length, round: m.round, phase: m.phase, arena: g.theme.id });
  }
  body.dataset.bombs = g.bombs.length;
  const p = g.players[S.me[0]];
  if (!p) { $('kit').replaceChildren(); $('spectate').hidden = true; return; }
  body.dataset.px = p.x.toFixed(2); body.dataset.py = p.y.toFixed(2); body.dataset.state = ['alive', 'dying', 'ghost', 'out'][p.state];
  // kit
  const items = [];
  if (p.state === ALIVE) for (const i of S.me) {
    const q = g.players[i]; if (q.state !== ALIVE) continue;
    if (items.length) items.push(['|']);
    items.push(['bomb', `${Math.max(0, q.bombs - activeBombs(g, q))}/${q.bombs}`], [q.gold ? 'gold' : 'flame', q.gold ? 'MAX' : q.flame]);
    if (q.skates) items.push(['skate', q.skates]);
    for (const k of ['kick', 'punch', 'glove', 'line', 'jelly']) if (q[k]) items.push([k, '']);
    if (q.trigger) items.push(['trigger', q.trigger]);
    if (q.sick) items.push(['sick', DISEASES.filter(n => q.sick & SICK[n]).map(n => SICK_INFO[n]).join(' + ') + ` ${Math.ceil(q.sickT)}s`]);
  }
  const kk = JSON.stringify(items);
  if (kk !== S.kitKey) {
    S.kitKey = kk;
    $('kit').replaceChildren(...items.map(([k, v]) => {
      const e = document.createElement('span');
      if (k === '|') { e.className = 'sep'; return e; }
      if (k === 'sick') { e.className = 'sick'; e.textContent = '☠ ' + v; return e; }
      e.className = 'it' + (S.kitNew === k ? ' new' : ''); e.title = ITEM_INFO[k].name;
      const img = new Image(); img.src = iconURL(k); img.alt = ITEM_INFO[k].name; e.append(img);
      if (v !== '') { const b = document.createElement('b'); b.textContent = v; e.append(b); }
      return e;
    }));
    S.kitNew = null;
    const hasTrig = p.trigger > 0 || g.bombs.some(b => b.owner === p.id && b.kind === TRIGGER);
    const act = p.state === GHOST ? 'THROW' : hasTrig ? 'BLAST' : p.punch ? 'PUNCH' : p.kick ? 'STOP' : '';
    $('actLabel').textContent = act || 'ACT'; $('btnAct').classList.toggle('off', !act);
    $('bombLabel').textContent = p.state === GHOST ? 'THROW' : p.held ? 'THROW' : 'BOMB';
  }
  const out = S.me.every(i => g.players[i].state !== ALIVE) && m.phase === 'play' && !TRAILER;
  $('spectate').hidden = !out;
  if (out) {
    const t = `${S.why} ${p.state === GHOST ? (g.rules.revive ? 'Haunt the rim and throw bombs. A kill brings you back!' : 'Haunt the rim and throw bombs!') : ''}`.trim();
    if ($('specText').textContent !== t) $('specText').textContent = t;
    $('fastBtn').hidden = S.online;
    $('fastBtn').textContent = S.fast ? 'Normal speed ▸' : 'Fast-forward ▸▸';
  }
}

// ---------- scores ----------
function showScores() {
  const m = S.match, g = m.g, final = m.phase === 'final';
  const w = g.players[final ? m.champion : g.winner];
  const mineWon = w && S.me.some(i => i === w.id || (m.rules.teams && m.roster[i].team === w.r.team));
  const nm = r => (m.rules.teams ? (r.team ? 'Red team' : 'Blue team') : r.name);
  $('scoreH').textContent = final ? (mineWon && S.me.length === 1 ? 'Victory!' : `${w ? nm(w.r) : 'Nobody'} wins!`) : !w ? 'Draw!' : mineWon && S.me.length === 1 ? 'Round won!' : `${nm(w.r)} takes it`;
  let sub = final ? `First to ${m.rules.wins} after ${m.round} round${m.round > 1 ? 's' : ''}.` : `First to ${m.rules.wins} wins the match.`;
  if (final && !S.recorded) {
    S.recorded = true;
    const me = m.roster[S.me[0]];
    if (me && !TRAILER) {
      record.played++; if (mineWon) record.won++;
      record.kills += Math.max(0, me.kills); record.best = Math.max(record.best, me.kills);
      store.set(REC_KEY, record);
    }
    if (S.mode === 'solo' && w) {
      const prize = ['bomb', 'flame', 'skate', 'kick', 'punch', 'glove'][Math.floor(Math.random() * 6)];
      S.bonus = { i: w.id, item: ITEM[prize] }; S.prize = prize;
    } else S.prize = null;
    audio.music('menu');
  }
  if (final && S.prize && w) sub += ` Golden bonus: ${mineWon && S.me.length === 1 ? 'you start' : `${w.r.name} starts`} the rematch with ${ITEM_INFO[S.prize].name}.`;
  if (S.online && S.mode === 'quick') sub += final ? ' Next match starts shortly.' : '';
  $('scoreSub').textContent = sub;
  const rows = m.roster.slice().sort((a, b) => b.wins - a.wins || b.kills - a.kills);
  $('scoreList').replaceChildren(...rows.map((r, i) => {
    const li = document.createElement('li'), col = teamColor(g, g.players[r.id]);
    const won = w && (r === w.r || (m.rules.teams && r.team === w.r.team));
    li.style.setProperty('--c', COLORS[col].ui); li.style.setProperty('--i', i);
    li.className = (S.me.includes(r.id) ? 'me ' : '') + (won ? 'won' : '');
    const img = new Image(); img.src = portraitURL(col, won ? 'cheer2' : 'idle_d'); img.alt = '';
    const n = document.createElement('span'); n.className = 'nm'; n.textContent = r.name + (r.bot && S.online ? ' (bot)' : '');
    const cups = document.createElement('span'); cups.className = 'cups'; cups.setAttribute('aria-label', `${r.wins} wins`);
    if (m.rules.wins <= 5) for (let k = 0; k < m.rules.wins; k++) {
      if (k < r.wins) { const c = new Image(); c.src = propURL('trophy'); c.alt = ''; if (won && k === r.wins - 1) c.className = 'new'; cups.append(c); }
      else cups.append(document.createElement('i'));
    } else { const c = new Image(); c.src = propURL('trophy'); c.alt = ''; cups.append(c, `×${r.wins}`); }
    const k = document.createElement('span'); k.className = 'k'; k.textContent = `${r.kills} kill${r.kills === 1 ? '' : 's'}`;
    li.append(img, n, cups, k);
    return li;
  }));
  $('champCv').hidden = !(final && w);
  S.champCol = w ? teamColor(g, w) : 0;
  $('scoreQuit').hidden = !final;
  const nb = $('nextBtn');
  nb.hidden = S.online && !(final && S.mode === 'room');
  nb.textContent = final ? (S.mode === 'room' ? 'New Room' : 'Rematch') : 'Next Round';
  nb.disabled = false;
  if (!final) audio.play('select', { vary: 0, vol: 0.6 });
  $('hint').hidden = true;
  show('scores');
  if (!final && (S.online || S.mode === 'quick')) $('scoreSub').textContent = sub + ' Next round starting…';
}
function drawChamp() {
  const c = $('champCv'); if (c.hidden || S.screen !== 'scores') return;
  const x = c.getContext('2d'); x.clearRect(0, 0, 240, 200);
  x.save(); x.translate(120, 110); x.rotate(view.time * 0.5);
  const glow = x.createRadialGradient(0, 0, 10, 0, 0, 98); glow.addColorStop(0, 'rgba(255,210,58,.5)'); glow.addColorStop(1, 'rgba(255,210,58,0)'); x.fillStyle = glow;
  for (let i = 0; i < 12; i++) { x.rotate(Math.PI / 6); x.beginPath(); x.moveTo(0, 0); x.lineTo(100, -14); x.lineTo(100, 14); x.fill(); }
  x.restore();
  drawFrame(x, bomberSheet(COLORS[S.champCol].hex), 'cheer' + [0, 1, 2, 3, 2, 1][Math.floor(view.time * 8) % 6], 120, 180, 1.7);
}

// ---------- flow ----------
function pause(on) {
  if (S.mode === 'demo') return;
  if (on && S.screen !== 'play') return;
  S.paused = on;
  if (on) {
    $('pauseH').textContent = S.online ? 'Menu' : 'Paused';
    $('pauseNote').textContent = S.online ? 'The online match keeps running.' : '';
    $('restartBtn').hidden = S.online || S.mode === 'room';
    audio.play('back'); show('pause');
  } else { audio.play('select'); S.acc = 0; show('play'); S.shownPhase = ''; }
}
function toTitle() {
  link.leave(); S.online = false; S.roomOver = false; S.bonus = null; input.split = false;
  $('caption').hidden = true; $('hint').hidden = true;
  startDemo(); refreshTitle(); netChip(); show('title'); audio.music('menu');
}
function refreshTitle() {
  const bots = setup.seats - setup.humans;
  $('playSub').textContent = `${setup.humans > 1 ? '2 players' : 'You'} vs ${bots} ${BOT_LEVELS[setup.level].name} bot${bots === 1 ? '' : 's'} · ${setup.arena < 0 ? 'Random arena' : ARENAS[setup.arena].name}`;
  $('record').textContent = record.played ? `Matches ${record.played} · Won ${record.won} · Kills ${record.kills} · Best ${record.best}` : 'Last bomber standing wins the round.';
  $('createSub').textContent = `${setup.arena < 0 ? 'Random arenas' : ARENAS[setup.arena].name} · first to ${setup.wins} · ${setup.seats} seats`;
}

function on(id, fn, snd = 'select') { $(id).addEventListener('click', e => { audio.play(snd, { vary: 0 }); fn(e); }); }
on('playBtn', () => { audio.say('title', 3, S.saidTitle ? 0 : 1); S.saidTitle = true; startLocal('solo'); });
on('quickBtn', () => { startLocal('quick'); S.net = 'connecting'; netChip(); link.quick(); });
on('setupBtn', () => openSetup('title'));
on('roomBtn', () => openRoom());
on('helpBtn', () => openSub('help', 'title'));
on('settingsBtn', () => openSub('settings', 'title'));
on('pauseBtn', () => pause(true), 'ui');
on('muteBtn', toggleMute, 'ui');
on('resumeBtn', () => pause(false), 'ui');
on('restartBtn', () => startLocal(S.mode));
on('pauseHelp', () => openSub('help', 'pause'));
on('pauseSet', () => openSub('settings', 'pause'));
on('quitBtn', toTitle, 'back');
on('helpBack', closeSub, 'back');
on('setBack', closeSub, 'back');
on('fastBtn', () => { S.fast = !S.fast; $('fastBtn').blur(); }, 'ui');
on('scoreQuit', toTitle, 'back');
on('nextBtn', () => {
  const m = S.match;
  if (m.phase === 'final') {
    if (S.mode === 'room') { toTitle(); openRoom(); return; }
    startLocal(S.mode);
  } else if (!S.online) { skipScore(m); syncRound(); S.shownPhase = m.phase; hud(); show('play'); }
});
function openSub(name, back) { S.back = back; if (name === 'help') buildHelp(); else buildSettings(); show(name); }
function closeSub() { S.rebinding = null; input.enabled = true; savePrefs(); S.kitKey = ''; S.hudKey = ''; show(S.back); }
function toggleMute() { prefs.mute = !prefs.mute; audio.mix(); $('muteBtn').setAttribute('aria-pressed', prefs.mute); $('muteBtn').setAttribute('aria-label', prefs.mute ? 'Unmute' : 'Mute'); savePrefs(); }
$('muteBtn').setAttribute('aria-pressed', !!prefs.mute);

// ---------- setup ----------
function openSetup(back) {
  S.setupBack = back;
  $('setupGo').textContent = back === 'room' ? 'Save' : 'Start Battle';
  buildSetup(); show('setup');
}
on('setupBack', () => { savePrefs(); refreshTitle(); show(S.setupBack); }, 'back');
on('setupGo', () => { savePrefs(); refreshTitle(); if (S.setupBack === 'room') show('room'); else startLocal('solo'); });

function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; }
function stepper(label, get, set, fmtv = v => v, note) {
  const out = el('output', { textContent: fmtv(get()) });
  const mk = (d, t, l) => { const b = el('button', { textContent: t, type: 'button' }); b.setAttribute('aria-label', `${l} ${label}`); b.onclick = () => { set(d); out.textContent = fmtv(get()); audio.play('ui'); savePrefs(); }; return b; };
  return el('div', { className: 'opt' }, el('span', {}, label, ...(note ? [el('small', { textContent: note })] : [])), el('div', { className: 'stepper' }, mk(-1, '−', 'Decrease'), out, mk(1, '+', 'Increase')));
}
function toggle(label, obj, key, note, after) {
  const b = el('button', { className: 'toggle', type: 'button' });
  const paint = () => { b.textContent = obj[key] ? 'On' : 'Off'; b.setAttribute('aria-pressed', !!obj[key]); };
  b.setAttribute('aria-label', label); b.dataset.key = key; paint();
  b.onclick = () => { obj[key] = !obj[key]; paint(); audio.play('ui'); after?.(); savePrefs(); };
  return el('div', { className: 'opt' }, el('span', {}, label, ...(note ? [el('small', { textContent: note })] : [])), b);
}
const wrapStep = (v, d, a, b) => (v + d > b ? a : v + d < a ? b : v + d);

function buildSetup() {
  const pick = $('arenaPick');
  const choose = i => {
    setup.arena = i; savePrefs();
    [...pick.children].forEach((b, k) => b.setAttribute('aria-pressed', k - 1 === i));
    $('arenaBlurb').textContent = i < 0 ? 'A different arena every round.' : ARENAS[i].blurb;
    if (i >= 0) loadBg(ARENAS[i].id);
  };
  pick.replaceChildren(...[{ name: 'Random', id: '' }, ...ARENAS].map((a, k) => {
    const b = el('button', { type: 'button', className: a.id ? '' : 'rnd' }, el('span', { textContent: a.name }));
    if (a.id) b.style.backgroundImage = `url(assets/thumb-${a.id}.webp)`;
    b.onclick = () => { audio.play('ui'); choose(k - 1); };
    return b;
  }));
  choose(setup.arena);
  const cp = $('colorPick');
  cp.replaceChildren(...COLORS.map((c, i) => {
    const b = el('button', { type: 'button', title: c.name }, el('img', { src: portraitURL(i), alt: c.name }));
    b.setAttribute('aria-pressed', i === setup.color);
    b.onclick = () => { setup.color = i; audio.play('ui'); savePrefs(); [...cp.children].forEach((x, k) => x.setAttribute('aria-pressed', k === i)); };
    return b;
  }));
  const cl = (k, a, b) => d => { setup[k] = Math.min(b, Math.max(a, setup[k] + d)); };
  const forRoom = S.setupBack === 'room';
  $('rules').replaceChildren(
    el('h3', { textContent: 'Rules' }),
    stepper('Bombers', () => setup.seats, cl('seats', 2, 10), v => v, forRoom ? 'Bots fill empty seats' : ''),
    ...(forRoom ? [] : [stepper('Local players', () => setup.humans, cl('humans', 1, 2), v => v, 'Two can share one keyboard')]),
    stepper('Bot skill', () => setup.level, d => (setup.level = wrapStep(setup.level, d, 0, 2)), v => BOT_LEVELS[v].name),
    stepper('Wins needed', () => setup.wins, cl('wins', 1, 9)),
    stepper('Round time', () => setup.roundSec, d => (setup.roundSec = ROUND_CHOICES[wrapStep(ROUND_CHOICES.indexOf(setup.roundSec), d, 0, ROUND_CHOICES.length - 1)]), fmt),
    stepper('Layout', () => setup.scheme, d => (setup.scheme = wrapStep(setup.scheme, d, 0, SCHEMES.length - 1)), v => SCHEMES[v].name),
    stepper('Closing walls', () => setup.walls, d => (setup.walls = wrapStep(setup.walls, d, 0, 3)), v => ['Off', 'A little', 'A lot', 'All the way'][v]),
    toggle('Ghosts', setup, 'ghosts', 'Knocked-out bombers haunt the rim'),
    toggle('Revenge revive', setup, 'revive', 'A ghost that scores a kill returns'),
    toggle('Team battle', setup, 'teams', 'Blue team against red team'),
  );
}

// ---------- help ----------
function buildHelp() {
  const K = (...k) => el('span', {}, ...k.flatMap((t, i) => [i ? ' ' : '', el('kbd', { textContent: t })]));
  const P = t => el('p', { textContent: t });
  $('helpBody').replaceChildren(
    P('Blast bricks, grab power-ups and be the last bomber standing. Chain reactions pass your blast through other bombs, and every kill in the chain is yours.'),
    el('h3', { textContent: 'Controls' }),
    el('div', { className: 'helpKeys' },
      K(...['up', 'left', 'down', 'right'].map(keyFor)), 'Move (or WASD, left stick, touch stick)',
      K(keyFor('bomb')), 'Drop a bomb. Gamepad A.',
      K(keyFor('act')), 'Action: punch, detonate, stop a kicked bomb. Gamepad B.',
      K('Esc'), 'Pause', K('M'), 'Mute',
      K('WASD', 'Space', 'G'), 'Player two in local two-player. Player one uses arrows, Enter and R-Shift.'),
    el('h3', { textContent: 'Power-ups' }),
    el('div', { className: 'items' }, ...ITEMS.map(k => el('div', {}, el('img', { src: iconURL(k), alt: '' }), el('span', {}, el('b', { textContent: ITEM_INFO[k].name }), ITEM_INFO[k].tip)))),
    P('Some powers clash: Power Glove replaces Line Bomb, and the Detonator replaces Boxing Glove and Jelly Bomb. A bomb landing on your head stuns you and knocks items loose.'),
    el('h3', { textContent: 'Curses' }),
    P('Sluggish, Zoomies, No bombs, Leaky bombs, Tiny flame, Hyper leak, Short fuse, Swap and Reversed. They wear off, spread on contact, and picking up a power-up sometimes cures them.'),
    el('h3', { textContent: 'Sudden death and ghosts' }),
    P('When time runs low the walls close in. Knocked-out bombers become ghosts on the rim and lob bombs back in; score a kill to return to life. Blowing yourself up costs a kill. If the last survivors are cornered together, the one with more kills that round wins.'),
    el('h3', { textContent: 'Arenas' }),
    ...ARENAS.map(a => el('p', {}, el('b', { textContent: a.name + ': ' }), a.blurb)),
  );
}

// ---------- settings ----------
function slider(label, key, after, min = 0, max = 1) {
  const r = el('input', { type: 'range', min: min * 100, max: max * 100, step: 5, value: Math.round(prefs[key] * 100), id: 'set-' + key });
  r.setAttribute('aria-label', label);
  r.oninput = () => { prefs[key] = r.value / 100; after?.(); };
  r.onchange = () => { savePrefs(); audio.play('ui'); };
  return el('label', { className: 'opt' }, el('span', { textContent: label }), r);
}
function buildSettings() {
  const keys = el('div', { className: 'keys' });
  const names = { up: 'Up', down: 'Down', left: 'Left', right: 'Right', bomb: 'Bomb', act: 'Action' };
  const paintKeys = () => keys.replaceChildren(...ACTIONS.map(a => {
    const b = el('button', { type: 'button' }, el('span', { textContent: names[a] }), el('span', { textContent: keyFor(a) }));
    b.onclick = () => {
      paintKeys();
      const me = keys.children[ACTIONS.indexOf(a)]; me.classList.add('wait'); me.lastChild.textContent = 'Press a key';
      S.rebinding = code => {
        S.rebinding = null;
        if (code !== 'Escape') {
          const cur = Object.fromEntries(ACTIONS.map(k => [k, input.keys[0][k].filter(c => c !== code)]));
          const old = input.keys[0][a][0];
          for (const k of ACTIONS) if (k !== a && !cur[k].length) { cur[k] = [old]; toast(`Swapped with ${names[k]}`); }
          cur[a] = [code, ...cur[a].filter(c => c !== old)];
          prefs.keys = cur; applyKeys(); savePrefs();
        }
        paintKeys();
      };
    };
    return b;
  }));
  paintKeys();
  const reset = el('button', { className: 'small', textContent: 'Reset keys', type: 'button', onclick: () => { prefs.keys = null; applyKeys(); savePrefs(); paintKeys(); } });
  $('setBody').replaceChildren(
    el('h3', { textContent: 'Sound' }),
    slider('Music', 'music', audio.mix), slider('Effects', 'sfx', audio.mix), slider('Announcer', 'voice', audio.mix),
    toggle('Announcer captions', prefs, 'captions'),
    el('h3', { textContent: 'Comfort' }),
    toggle('Reduced motion', prefs, 'reduced', 'No shake, fewer particles, calmer menus', layout),
    slider('Screen shake', 'shake'), slider('Flashes', 'flash'),
    toggle('Vibration', prefs, 'vibrate'),
    el('h3', { textContent: 'Assists' }),
    toggle('Blast preview', prefs, 'danger', 'Shade the cells each bomb will hit'),
    toggle('Player symbols', prefs, 'marks', 'Tell bombers apart without colour'),
    toggle('Hints', prefs, 'hints'),
    stepper('Game speed', () => prefs.speed, d => (prefs.speed = Math.min(1, Math.max(0.5, Math.round((prefs.speed + d * 0.1) * 10) / 10))), v => `${Math.round(v * 100)}%`, 'Offline matches only'),
    el('h3', { textContent: 'Keyboard' }), keys, el('p', {}, reset),
  );
}

// ---------- private room ----------
const ERR = { not_found: 'No room with that code.', full: 'That room is full.', wrong_phase: 'That match has already started.', rate_limited: 'Too many tries. Wait a moment.',
  busy: 'The server is busy. Try again soon.', already_seated: 'You are already in a room in another tab.', offline: 'Can’t reach the server. Offline battles still work.', timeout: 'The server took too long to answer.' };
function lobbyMode(on) { $('lobby').hidden = !on; $('roomEntry').hidden = on; $('startBtn').hidden = !on; $('roomBack').textContent = on ? 'Leave' : 'Back'; }
function openRoom(code) {
  lobbyMode(false); $('roomErr').textContent = ''; refreshTitle();
  if (code) $('codeIn').value = code;
  show('room');
}
async function enterRoom(fn) {
  $('roomErr').textContent = ''; $('createBtn').disabled = $('joinBtn').disabled = true;
  try { await fn(); } catch (e) { $('roomErr').textContent = ERR[e.code] ?? ERR.offline; lobbyMode(false); }
  $('createBtn').disabled = $('joinBtn').disabled = false;
}
on('createBtn', () => enterRoom(() => link.create(rulesFrom(setup))));
on('roomSetupBtn', () => openSetup('room'));
$('joinForm').addEventListener('submit', e => {
  e.preventDefault(); audio.play('select');
  const code = $('codeIn').value.trim().toUpperCase();
  if (!/^[A-Z0-9]{8}$/.test(code)) { $('roomErr').textContent = 'Invite codes have 8 letters and numbers.'; return; }
  $('codeIn').blur();
  enterRoom(() => link.join(code));
});
on('roomBack', () => { if (link.kind === 'room') { link.leave(); lobbyMode(false); } else show('title'); }, 'back');
on('startBtn', () => { $('startBtn').disabled = true; link.start()?.catch(e => { $('roomErr').textContent = ERR[e.code] ?? 'Could not start yet.'; $('startBtn').disabled = false; }); });
on('copyBtn', async () => {
  const url = `${location.origin}${location.pathname}?room=${link.code}`;
  try { await navigator.clipboard.writeText(url); toast('Invite link copied'); } catch { toast(`Room code: ${link.code}`); }
});
function drawLobby(v, myId) {
  if (v.match?.m) return;
  if ($('lobby').hidden) { lobbyMode(true); if (S.screen !== 'room') show('room'); }
  $('codeOut').textContent = v.code;
  $('lobbyList').replaceChildren(...v.members.map((m, i) => el('li', {}, el('img', { src: portraitURL(i % 10), alt: '' }),
    `${shortName(m.name)}${m.playerId === myId ? ' (you)' : ''}${m.playerId === v.ownerId ? ' · host' : ''}${m.online ? '' : ' · away'}`)));
  const owner = v.ownerId === myId, ready = v.members.length >= 2 && v.members.every(m => m.online);
  $('startBtn').hidden = !owner; $('startBtn').disabled = !ready || v.phase !== 'lobby';
  $('lobbyMsg').textContent = v.phase !== 'lobby' ? 'Get ready…' : v.members.length < 2 ? 'Waiting for a friend to join…' : owner ? 'Everyone’s here? Start when ready.' : 'Waiting for the host to start…';
}

// ---------- keyboard & pad navigation ----------
function nav(a) {
  const root = $(S.screen); if (!root) return;
  if (a === 'back') {
    const b = { setup: 'setupBack', room: 'roomBack', help: 'helpBack', settings: 'setBack', pause: 'resumeBtn' }[S.screen];
    if (b) $(b).click();
    return;
  }
  const list = [...root.querySelectorAll('button, a.btn, input')].filter(e => !e.disabled && e.offsetParent !== null);
  if (!list.length) return;
  const cur = document.activeElement, i = list.indexOf(cur);
  if (a === 'ok') { (i >= 0 ? cur : list[0]).click(); return; }
  if (i < 0) { list[0].focus(); return; }
  if (cur.type === 'range' && (a === 'left' || a === 'right')) { cur.value = +cur.value + (a === 'left' ? -5 : 5); cur.oninput(); cur.onchange(); return; }
  // nearest control in that direction
  const r = cur.getBoundingClientRect(), x0 = r.left + r.width / 2, y0 = r.top + r.height / 2;
  const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[a];
  let best = null, bs = Infinity;
  for (const e of list) {
    if (e === cur) continue;
    const q = e.getBoundingClientRect(), ex = q.left + q.width / 2 - x0, ey = q.top + q.height / 2 - y0;
    const along = ex * dx + ey * dy, across = Math.abs(ex * dy) + Math.abs(ey * dx);
    if (along < 8) continue;
    const sc = along + across * 2.5;
    if (sc < bs) { bs = sc; best = e; }
  }
  if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); audio.play('ui', { vol: 0.5 }); }
}
addEventListener('keydown', e => {
  const code = codeOf(e);
  if (S.rebinding) { e.preventDefault(); e.stopPropagation(); S.rebinding(code); return; }
  if (S.screen === 'play' || S.screen === 'loading') {
    if (S.screen === 'play' && S.match?.phase === 'outro' && !S.online && (code === 'Enter' || code === 'Space') && S.match.phaseT > 1.2) skipScore(S.match);
    return;
  }
  const typing = e.target.matches?.('input:not([type=range])');
  if (code === 'Escape' || (code === 'KeyP' && S.screen === 'pause')) { e.preventDefault(); e.stopImmediatePropagation(); nav('back'); return; }
  if (typing) return;
  const dir = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[code];
  if (dir && !(e.target.type === 'range' && (dir === 'left' || dir === 'right'))) { e.preventDefault(); nav(dir); }
}, true);

document.addEventListener('visibilitychange', () => {
  if (TRAILER) return;
  if (document.hidden) {
    input.clear();
    if (S.mode === 'quick' && !S.online) link.leave();
    if (!S.online && S.screen === 'play') pause(true);
  } else { last = performance.now(); if (S.mode === 'quick' && !S.online && !link.kind) link.quick(); }
});

// ---------- main loop ----------
function drain(m) {
  const evs = m.g.events;
  if (S.mode === 'demo') { for (const e of evs) view.event(e); }
  else for (const e of evs) {
    if (S.online && e[0] === 'drop' && e[1] === link.mir.me && e[4] !== 0 && link.mir.echo > 0) { link.mir.echo--; continue; }
    director.event(m, e);
    if (e[0] === 'die' && !S.online) {
      const left = m.g.players.filter(p => p.state === ALIVE).length;
      if (FEEL.hitStop && S.me.includes(e[1])) S.freeze = V.hitStopSec;
      if (FEEL.slowMo && left === 1 && !prefs.reduced && !S.fast) S.slow = V.slowMoSec;
    }
  }
  evs.length = 0; m.events.length = 0;
}

function tick(dt, sub, fxDt) {
  let m = S.match;
  if (!m) return;
  if (S.online) {
    const mir = link.mir;
    if (mir.m) {
      if (mir.m !== m || (mir.me >= 0 ? S.me[0] !== mir.me : S.me.length)) {
        const keepScores = mir.m === m;
        S.match = m = mir.m; S.me = view.me = director.me = mir.me >= 0 ? [mir.me] : [];
        if (!keepScores) { S.recorded = m.phase === 'final' && S.recorded; syncRound(); }
        S.hudKey = '';
      }
      if (playing()) input.read(0, mir.input); else Object.assign(mir.input, { dir: -1, alt: -1, hold: false });
      mir.step(dt);
      drain(m);
      view.update(dt);
    }
  } else if (!S.paused) {
    let scale = S.mode === 'demo' ? 1 : prefs.speed * (S.fast ? 4 : 1);
    if (S.slow > 0) { S.slow -= dt; scale *= V.slowMoScale + (1 - V.slowMoScale) * Math.max(0, 1 - S.slow / (V.slowMoSec * 0.5)); }
    if (S.freeze > 0) { S.freeze -= dt; scale = 0; }
    if (S.timeScale !== undefined) scale = 1;
    S.acc += dt * scale;
    let n = 0;
    const cap = T.maxCatchUpSteps * (S.fast ? 4 : 1);
    while (S.acc >= STEP - 1e-9 && n++ < cap) {
      S.acc -= STEP;
      // Solo waits for the player; quick matches roll on by themselves.
      if (m.phase === 'score' && S.mode === 'solo') m.phaseT = Math.min(m.phaseT, 1);
      S.me.forEach((id, i) => { const p = m.g.players[id]; if (p && !p.auto && !p.r.bot && !TRAILER) input.read(i, p.input); });
      stepMatch(m, sub ?? STEP, think);
      if (m.g !== S.shownG) syncRound();
      drain(m);
    }
    if (n >= cap) S.acc = 0;
    view.update(fxDt ?? dt * (S.freeze > 0 ? 1 : Math.max(scale, 0.2)));
  }
  if (S.mode === 'demo') {
    if (m.phase === 'final' || m.phase === 'score' || (m.phase === 'outro' && m.phaseT > 2.4)) startDemo();
    return;
  }
  director.tick(m);
  if (m.phase !== S.shownPhase) {
    const prev = S.shownPhase; S.shownPhase = m.phase;
    if ((m.phase === 'score' || m.phase === 'final') && !S.noScores) { if (S.screen === 'play' || S.screen === 'scores' || (S.online && m.phase === 'final')) { S.paused = false; showScores(); } else S.shownPhase = prev; }
    else if (S.screen === 'scores' && m.phase !== 'score' && m.phase !== 'final') show('play');
  }
  // idle nudge
  const p = m.g.players[S.me[0]];
  if (p && m.phase === 'play' && p.state === ALIVE && !S.paused) {
    if (S.idleT >= 0) S.idleT = p.moving || activeBombs(m.g, p) ? 0 : S.idleT + dt;
    if (S.idleT > V.hintAfterSec && m.g.t < 30) { S.idleT = -20; hint(touchMode ? 'Tap BOMB next to a brick, then step around a corner.' : controlText('Press Bomb next to a brick, then step around a corner.'), 4); }
  }
  if (S.online && p?.auto && p.state === ALIVE && m.phase === 'play') { $('hint').textContent = 'A bot is covering for you. Move to take back control.'; $('hint').hidden = false; hintT = 0.5; }
  if (hintT > 0 && (hintT -= dt) <= 0) $('hint').hidden = true;
  hud();
}

let last = performance.now(), slowFrames = 0, frames = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
  input.poll(nav);
  // Drop resolution if this device struggles.
  if (S.mode !== 'demo' && playing() && view.quality > 0.6) {
    frames++; if (dt > 0.026) slowFrames++;
    if (frames === 180) { if (slowFrames > 90) { view.quality = Math.max(0.6, view.quality - 0.2); layout(); } frames = slowFrames = 0; }
  }
  tick(dt);
  link.pump(dt);
  netChipLazy();
  view.draw(S.online || S.paused ? 1 : Math.min(1, S.acc / STEP));
  drawChamp();
}
let chipKey = '';
function netChipLazy() { const k = `${S.mode}${S.net}${S.online}${link.humans}`; if (k !== chipKey) { chipKey = k; netChip(); } }

addEventListener('error', () => { body.dataset.errors = ++S.errors; });

async function boot() {
  try {
    await Promise.all([loadArt(), document.fonts?.load('20px Titan').catch(() => {})]);
  } catch (e) {
    $('loadText').textContent = 'Could not load the game art. Check your connection and reload.';
    throw e;
  }
  body.dataset.errors = 0;
  if (TRAILER) {
    const { startTrailer } = await import('./trailer.js');
    body.classList.add('trailer');
    await startTrailer({ S, view, director, setMatch, show, tick, layout, roster, hud, showScores, drawChamp, prefs, syncRound });
    return;
  }
  startDemo();
  await Promise.race([loadBg(S.match.g.theme.id), new Promise(r => setTimeout(r, 2500))]).catch(() => {});
  refreshTitle(); show('title'); audio.music('menu');
  const code = params.get('room');
  if (code && /^[A-Za-z0-9]{8}$/.test(code)) { history.replaceState(null, '', location.pathname); openRoom(code.toUpperCase()); }
  // Warm the remaining backdrops quietly.
  setTimeout(() => ARENAS.forEach(a => loadBg(a.id).catch(() => {})), 4000);
  requestAnimationFrame(t => { last = t; frame(t); });
}
boot();
