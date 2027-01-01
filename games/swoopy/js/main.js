import { createProgress, lifecycle, storage, read } from '../../progress.js';
import { T, STEP, RACE_SEC } from './tuning.js';
import { CAST, KINDS, UNLOCKS, PLUMAGE, DISTRICTS, QUIPS, TIPS, CAUSES, SEAT_COLORS, unlockedAt, nextUnlock } from './cast.js';
import { createRun, step, tap, poop, summon, skipTo, finish, clearInput, timeToSky } from './sim.js';
import { createBot, drive } from './bot.js';
import { clamp } from './course.js';
import { Sound } from './audio.js';
import { Hud, $, text, fmt, el, hex, row, ordinal } from './hud.js';
import { Flock, records, encode, field, driveBots, standings, shortName, MAX_RACE } from './live.js';

const Q = new URLSearchParams(location.search);
const TRAILER = Q.has('trailer');
const DEMO = Q.has('demo');           // attract-style autopilot with a short clock, for testing
const body = document.body;

// ---------- preferences ----------
const PREF = 'swoopy.prefs-v1';
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEFAULT_KEYS = { swoop: 'Space', drop: 'KeyS', boost: 'KeyE' };
const stored = read(PREF);
const prefs = Object.assign({ quality: 'auto', shake: reduced ? 0 : 0.8, flash: reduced ? 0.2 : 0.8, motion: reduced ? 0 : 1, music: 0.6, sfx: 0.9, muted: false,
  captions: false, haptics: true, control: 'tap', guide: 'auto', chatter: true, assist: '0', look: 0, seen: 0 }, stored && typeof stored === 'object' ? stored : {});
prefs.keys = { ...DEFAULT_KEYS };
for (const k in DEFAULT_KEYS) if (typeof stored?.keys?.[k] === 'string') prefs.keys[k] = stored.keys[k];
if (!['auto', 'low', 'medium', 'high'].includes(prefs.quality)) prefs.quality = 'auto';
if (!['0', '1', '2'].includes(prefs.assist)) prefs.assist = '0';
prefs.seen = Number(prefs.seen) || 0;
for (const k of ['shake', 'flash', 'motion', 'music', 'sfx']) prefs[k] = clamp(Number(prefs[k]) || 0);
const savePrefs = () => { if (!TRAILER) storage.set(PREF, JSON.stringify(prefs)); };

const touchy = matchMedia('(pointer: coarse)').matches;
body.classList.toggle('touch', touchy);

const sound = TRAILER ? { event() {}, play() {}, drive() {}, apply() {}, setQuiet() {}, duck() {} } : new Sound(prefs);
const hud = new Hud();
hud.touch = touchy;
const progress = createProgress('swoopy', records);

let view = null, View = null, stage = null, portraits = null;
let screen = 'loading', g = null, race = null, flock = null, client = null;
let acc = 0, last = 0, stop = 0, slow = 0, endT = 0, attract = null, lastSend = 0, runInfo = null;

const pickOne = a => a[Math.floor(Math.random() * a.length)];
const newSeed = () => (Math.random() * 2 ** 32) >>> 0;
const buzz = ms => { if (prefs.haptics && navigator.vibrate && touchy) try { navigator.vibrate(ms); } catch {} };
let toastT;
function toast(s) { const t = $('toast'); t.textContent = s; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }

// ---------- quality ----------
function detect() {
  try {
    const c = document.createElement('canvas'), gl = c.getContext('webgl2');
    if (!gl) return null;
    const ext = gl.getExtension('WEBGL_debug_renderer_info'), name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return { level: 'low', soft: true };
    if (/Mali-4|Mali-T|Adreno \(TM\) [3-5]|PowerVR/i.test(name)) return { level: 'low' };
    return { level: touchy ? 'medium' : 'high' };
  } catch { return null; }
}
const gpu = detect();
const levelFor = () => (['low', 'medium', 'high'].includes(Q.get('q')) ? Q.get('q') : TRAILER ? 'high' : prefs.quality === 'auto' ? gpu.level : prefs.quality);

function makeView() {
  let canvas = $('scene');
  if (view) { view.dispose(); const fresh = canvas.cloneNode(); canvas.replaceWith(fresh); canvas = fresh; }
  const opts = TRAILER ? { preserve: true, ratio: 1 } : gpu.soft && !Q.get('q') ? { ratio: Math.min(1, Math.sqrt(200e3 / (innerWidth * innerHeight))) } : {};
  view = new View(canvas, levelFor(), opts);
  canvas.dataset.engine = 'webgl2'; canvas.dataset.quality = view.level;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (canvas === view.canvas) pause(); });
  canvas.addEventListener('webglcontextrestored', () => { if (canvas === view.canvas) { makeView(); redraw = true; } });
  applyPrefs();
  perf.t = perf.slow = 0; perf.n = 0;
}
const perf = { t: 0, slow: 0, n: 0, settle: 3 };
function adapt(dt) {
  if (TRAILER || prefs.quality !== 'auto' || Q.get('q') || screen !== 'play') return;
  if ((perf.settle -= dt) > 0) return;
  perf.t += dt; perf.n++; if (dt > 1 / 40) perf.slow++;
  if (perf.t < 3) return;
  const bad = perf.slow / perf.n;
  if (bad > 0.5 && view.scale > 0.6) { view.scale = Math.max(0.6, view.scale - 0.15); view.resize(); }
  else if (bad < 0.03 && view.scale < 1) { view.scale = Math.min(1, view.scale + 0.05); view.resize(); }
  perf.t = perf.slow = perf.n = 0;
}

// ---------- settings ----------
const keyName = c => (c || '').replace(/^Key|^Digit/, '').replace('Arrow', '').replace('ShiftLeft', 'Shift').replace('ShiftRight', 'R-Shift');
function applyPrefs() {
  if (view) {
    Object.assign(view.comfort, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion });
    if ((PLUMAGE[prefs.look]?.unlock ?? 1e9) > progress.data.swoops) prefs.look = 0;
    view.setPlumage(prefs.look);
  }
  body.classList.toggle('calm', prefs.motion === 0);
  hud.chatter = prefs.chatter; hud.captions = prefs.captions; hud.keyName = keyName(prefs.keys.boost);
  for (const k of document.querySelectorAll('kbd[data-key]')) k.textContent = keyName(prefs.keys[k.dataset.key]);
  $('mute').setAttribute('aria-pressed', String(!prefs.muted));
  $('mute').querySelector('use').setAttribute('href', prefs.muted ? '#i-mute' : '#i-sound');
  text('playSub', prefs.assist !== '0' ? 'Classic · assisted · five feathers' : 'Classic · three feathers');
  sound.apply();
}
function buildSettings() {
  const f = $('setForm');
  f.addEventListener('submit', e => e.preventDefault());
  for (const i of f.elements) {
    if (!i.name) continue;
    i.addEventListener('input', () => {
      prefs[i.name] = i.type === 'checkbox' ? i.checked : i.type === 'range' ? Number(i.value) : i.value;
      savePrefs(); applyPrefs();
      if (i.name === 'quality' && view && levelFor() !== view.level) { makeView(); view.reset(); redraw = true; }
    });
    if (i.type === 'range') i.addEventListener('change', () => sound.play('click'));
  }
  drawKeys();
}
function syncSettings() { for (const i of $('setForm').elements) if (i.name) { if (i.type === 'checkbox') i.checked = !!prefs[i.name]; else i.value = prefs[i.name]; } }
let binding = null;
function drawKeys() {
  const names = { swoop: 'Swoop / pull up', drop: 'Drop', boost: 'Cassowary' };
  $('keys').replaceChildren(...Object.keys(names).map(k => {
    const d = el('div'), b = el('button', '', binding === k ? 'Press a key…' : keyName(prefs.keys[k]));
    b.type = 'button'; b.onclick = () => { binding = k; drawKeys(); };
    d.append(el('span', '', names[k]), b); return d;
  }));
}

function openDlg(id) {
  if (id === 'dlgSettings') { syncSettings(); binding = null; drawKeys(); }
  if (id === 'dlgNest') drawNest();
  $(id).showModal(); sound.play('click');
}
for (const d of document.querySelectorAll('dialog')) {
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
  d.addEventListener('close', () => { binding = null; sound.play('back'); });
}

function face(kind) { try { return portraits.portrait(view, kind, KINDS); } catch { return el('canvas'); } finally { redraw = true; } }
function swatch(L) { const s = el('i', 'swatch'); s.style.background = `conic-gradient(from 200deg, ${hex(L.body)} 0 45%, ${hex(L.nape)} 0 75%, ${hex(L.scarf)} 0)`; return s; }
function drawNest() {
  const tot = progress.data.swoops;
  text('nestTotal', `${fmt(tot)} swoops`);
  $('plumage').replaceChildren(...PLUMAGE.map((L, i) => {
    const b = el('button'), locked = L.unlock > tot;
    b.append(swatch(L), el('span', '', L.name), el('small', '', locked ? `${L.unlock} swoops` : prefs.look === i ? 'Wearing' : 'Wear'));
    b.disabled = locked; b.setAttribute('aria-pressed', String(prefs.look === i));
    b.onclick = () => { prefs.look = i; savePrefs(); applyPrefs(); sound.play('carol1'); drawNest(); };
    return b;
  }));
  const order = [...UNLOCKS, ...KINDS.filter(k => !UNLOCKS.includes(k))];
  $('roster').replaceChildren(...order.map(k => {
    const c = CAST[k], locked = (c.unlock ?? 0) > tot, d = el('div', (locked ? 'locked ' : '') + (c.hazard ? 'haz' : ''));
    d.append(face(k), el('b', '', locked ? '???' : c.name), el('small', '', locked ? `Unlocks at ${c.unlock} swoops` : c.blurb + (c.from ? ` (${DISTRICTS[c.from].name})` : '')));
    return d;
  }));
}

function drawRecord() {
  const d = progress.data;
  text('record', d.runs ? `Best ${fmt(d.best)} · ${fmt(d.swoops)} swoops${d.wins ? ` · ${d.wins} win${d.wins > 1 ? 's' : ''}` : ''}` : 'One tap to swoop. Tap again to pull up.');
  text('nestN', `${unlockedAt(d.swoops).length}/${UNLOCKS.length}`);
  applyPrefs();
}

// ---------- screens ----------
let redraw = false;
function show(name) {
  screen = name; body.dataset.screen = name;
  $('title').hidden = name !== 'title';
  $('hud').hidden = !(name === 'play' || name === 'trailer');
  $('paused').hidden = name !== 'paused';
  $('result').hidden = name !== 'result';
  $('lobby').hidden = name !== 'lobby';
  sound.setQuiet(name !== 'play');
  if (name !== 'play') { sound.drive(0, 0); $('hurtfx').style.opacity = 0; held = null; }
  if (document.activeElement && document.activeElement !== body && name === 'play') document.activeElement.blur();
  redraw = true;
}
function home() {
  flock?.leave(); race = null; g = null; runInfo = null;
  body.dataset.mode = '';
  progress.menu(); drawRecord();
  startAttract(); show('title');
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
}
function startAttract() {
  attract = { g: createRun({ seed: newSeed(), roster: UNLOCKS, lives: 99 }), at: { district: 0 }, pose: {} };
  view?.reset();
}

// ---------- classic ----------
function begin(run) {
  g = run; acc = 0; stop = 0; slow = 0; endT = 0;
  body.dataset.mode = g.mode; $('hud').dataset.state = 'live';
  view.reset(); hud.reset(g); hud.goalFor = -1;
  show('play');
}
function startClassic() {
  flock?.leave(); race = null;
  const assist = Number(prefs.assist) || 0;
  const seed = Q.has('seed') ? Number(Q.get('seed')) >>> 0 : newSeed();
  runInfo = { assist, before: progress.data.swoops, speed: assist === 2 ? 0.8 : 1, auto: DEMO ? createBot(7, 0.9) : null, taught: prefs.seen > 1 };
  progress.start('score-v1');
  begin(createRun({ seed, roster: DEMO ? UNLOCKS : unlockedAt(progress.data.swoops), lives: assist ? T.lives.assist : T.lives.classic, limit: DEMO ? Number(Q.get('demo')) || 20 : 0 }));
  text('bestline', progress.data.best ? `Best ${fmt(progress.data.best)}` : '');
  hud.banner(DISTRICTS[0].name, DISTRICTS[0].sub, 'white', 2.2);
  if (!runInfo.taught) hud.hint(touchy ? 'Tap anywhere to swoop!' : `Click or press ${keyName(prefs.keys.swoop)} to swoop!`, 30);
  sound.play('carol0');
}

// ---------- races ----------
function raceRun(seed, kind, extra = {}) {
  const r = race = { kind, seed, round: 0, t0: performance.now() + T.race.countdownSec * 1000, startAt: 0, hit: { n: 0, id: 0 }, joinedAt: 0, count: 4, done: false, waiting: false, asked: 0, ...extra };
  r.bots = []; r.humans = -1;
  if (kind === 'flock') syncBots();
  runInfo = { assist: 0, before: progress.data.swoops, speed: 1, auto: DEMO ? createBot(11, 0.9) : null, taught: true };
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  progress.start('race-v1');
  begin(createRun({ mode: 'race', seed }));
  text('bestline', '');
  const c = clock();
  if (c > 0.05 && !r.waiting) { skipTo(g, c); r.joinedAt = c; r.count = 0; if (c > 2) hud.banner('Dropping in!', `${Math.ceil(RACE_SEC - c)} seconds left`, 'blue', 1.8); }
  setLive(flock?.online ? flock.peers.size + 1 : 0);
  return r;
}
const clock = () => (race.startAt ? (flock.now() - race.startAt) / 1000 : ((race.pausedAt || performance.now()) - race.t0) / 1000);
function startRace() {
  // Always start locally; the hub either adopts this start or moves us.
  const sh = flock?.online && flock.kind === 'flock' ? flock.view?.shared : null;
  const others = sh?.round && Object.keys(sh.keen).some(id => id !== String(flock.me.seatId));
  if (others) {
    // Straight back into the same flock for the next round.
    const c = (flock.now() - sh.startAt) / 1000;
    raceRun(sh.seed, 'flock', { round: sh.round, startAt: sh.startAt, waiting: c > RACE_SEC - 5 });
    sendPose(true);
    return;
  }
  raceRun(Q.has('seed') ? Number(Q.get('seed')) >>> 0 : newSeed(), 'flock', { limit: DEMO ? Number(Q.get('demo')) || 20 : 0 });
  if (flock) { flock.enter(); propose(); }
}
function propose() {
  if (!race || race.round || race.pausedAt || !flock?.online || flock.kind !== 'flock') return;
  if (performance.now() - race.asked < 1500) return;
  const s = encode(g, 0, prefs.look, race.hit);
  s.o = race.seed; s.e = Math.round(clamp(clock(), -T.race.countdownSec, RACE_SEC) * 1000);
  if (flock.send(s)) race.asked = performance.now();
}
function setLive(n) {
  text('live', n ? `${n} live` : 'Offline');
  $('live').classList.toggle('on', n > 0);
  $('hud').dataset.live = n;
}
// Follow the hub onto its current round.
function adopt(sh) {
  const c = (flock.now() - sh.startAt) / 1000;
  if (race.round === 0 && sh.seed === race.seed && Math.abs(c - clock()) < 2.5) { race.round = sh.round; race.startAt = sh.startAt; race.pausedAt = 0; text('pauseInfo', 'The race clock keeps running!'); return; }
  if (race.round === 0 && clock() > 15) {
    // Well into a solo race: finish this one rather than throwing it away.
    race.solo = true; flock.leave(); race.humans = 0; race.bots = field(race.seed, []);
    return;
  }
  if (race.round === 0 && g.swoops) progress.checkpoint(bank({ runs: progress.data.runs }));
  raceRun(sh.seed, 'flock', { round: sh.round, startAt: sh.startAt, waiting: c > RACE_SEC - 5 });
}
function onView(v) {
  if (v.mode !== 'flock-v1') return onMates(v);
  const sh = v.shared;
  if (!race || race.kind !== 'flock' || !sh) return;
  if (race.done) { if (sh.round !== race.round && !race.frozen) race.frozen = rivalsNow(); refreshFinal(); return; }
  if (race.round === 0) {
    // Wait for the hub's answer to our proposal before moving.
    const answered = race.asked && flock.me?.state?.r === 0 && flock.me.state.o === race.seed;
    if (answered && sh.round) adopt(sh);
  } else if (sh.round !== race.round && !race.endAt) adopt(sh);
  syncBots();
}
function syncBots() {
  if (!race || race.kind !== 'flock' || race.done) return;
  // Only seats taking part in this round displace AI rivals.
  const sh = flock?.view?.shared;
  const n = !flock?.online ? 0 : flock.list.filter(p => !race.round || (sh?.round === race.round && p.id in sh.scores)).length;
  if (race.humans !== n) { race.humans = n; race.bots = field(race.seed, new Array(n)); }
}
function rivals() {
  if (!race) return [];
  const out = [...race.bots];
  if (flock?.online || (flock && race.kind === 'mates')) {
    const now = performance.now(), sh = flock.view?.shared;
    for (const p of flock.list) {
      const mine = race.kind === 'mates' ? 1 : race.round;
      const ok = p.seen && p.round === mine && mine > 0;
      if (race.kind === 'flock') {
        // Seats idling on their results screen aren't in this race.
        if (sh?.round === race.round && race.round) {
          if (!(p.id in sh.scores) && !ok) continue;
          p.final = sh.scores[p.id] ?? 0; p.finalRound = race.round;
        }
        p.score = p.finalRound === race.round ? p.final : 0;
        if (race.done && p.finalRound !== race.round) continue;
      } else p.score = ok ? p.raw.s : 0;
      p.sample(now); p.visible = ok && !p.away;
      out.push(p);
    }
  }
  return out;
}
function sendPose(force) {
  if (!race || !flock?.online || !g) return;
  const now = performance.now();
  if (!force && now - lastSend < 1000 / T.race.sendHz) return;
  lastSend = now;
  if (race.kind === 'mates') return flock.send(encode(g, 1, prefs.look, race.hit));
  if (!race.round) return propose();
  if (race.round !== flock.view?.shared?.round) return;
  if (race.waiting) { if (!race.queued && flock.send({ ...encode(g, race.round, prefs.look, race.hit), o: 0, e: 0 })) race.queued = true; return; }
  flock.send({ ...encode(g, race.round, prefs.look, race.hit), o: 0, e: 0 });
}

// private rooms
const ERRS = { not_found: 'No room with that code.', wrong_phase: 'That race has already started.', full: 'That room is full.', rate_limited: 'Too many tries. Give it a minute.', busy: 'The skies are busy. Try again shortly.', invalid: 'That code doesn’t look right.' };
function openLobby(code) {
  show('lobby'); $('lobbyPick').hidden = false; $('lobbyRoom').hidden = true;
  text('lobbyMsg', client ? '' : 'Connecting… Private rooms need the internet.');
  if (code) { $('code').value = code; if (flock) joinRoom(code); else pendingCode = code; }
}
let pendingCode = null;
async function joinRoom(code) {
  if (!flock) return text('lobbyMsg', 'Can’t reach the flock right now. Live race works offline against AI.');
  code = (code || '').trim().toUpperCase();
  if (code && !/^[A-Z0-9]{8}$/.test(code)) return text('lobbyMsg', 'Invite codes are eight letters and numbers.');
  text('lobbyMsg', code ? 'Joining…' : 'Opening a room…');
  $('create').disabled = $('join').disabled = true;
  try { await flock.invite(code || undefined); if (flock.view) onMates(flock.view); }
  catch (e) { text('lobbyMsg', ERRS[e.code] || 'Couldn’t reach that room. Check your connection.'); }
  finally { $('create').disabled = $('join').disabled = false; }
}
function onMates(v) {
  if (v.phase === 'lobby') {
    $('lobbyPick').hidden = true; $('lobbyRoom').hidden = false;
    text('roomCode', v.code);
    $('members').replaceChildren(...v.members.map((m, i) => { const li = el('li'), d = el('i', 'dot'); d.style.background = hex(SEAT_COLORS[i % 8]); li.append(d, el('span', '', (m.playerId === client.playerId ? 'You' : shortName(m.name)) + (m.playerId === v.ownerId ? ' · host' : '') + (m.online ? '' : ' · away'))); return li; }));
    const owner = v.ownerId === client.playerId, n = v.members.filter(m => m.online).length;
    $('start').hidden = !owner; $('start').disabled = n < 2 || n < v.members.length;
    text('lobbyMsg', n < 2 ? 'Waiting for a mate to join…' : owner ? `${n} magpies ready.` : 'Waiting for the host to start…');
    return;
  }
  if ((v.phase === 'countdown' || v.phase === 'running') && (!race || race.kind !== 'mates')) {
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    raceRun(v.seed >>> 0, 'mates', { round: 1, startAt: v.startsAt });
  }
  if (race?.done) refreshFinal();
}
function onClosed(why) {
  if (why === 'left') return;
  if (screen === 'lobby') { $('lobbyPick').hidden = false; $('lobbyRoom').hidden = true; text('lobbyMsg', why === 'owner_left' ? 'The host left the room.' : why === 'expired' ? 'That room expired.' : 'The room closed.'); return; }
  if (race?.kind === 'mates') {
    race.frozen = rivalsNow();
    if (!race.done) { race.cut = why !== 'finished' && clock() < RACE_SEC - 1; endRace(); }
    else refreshFinal();
  }
}
const rivalsNow = () => rivals().map(r => ({ id: r.id, name: r.name, color: r.color, score: r.score, bot: r.bot }));

// ---------- flow ----------
function pause() {
  if (screen !== 'play' || !g || g.over) return;
  clearInput(g);
  const online = race && race.startAt;
  text('pauseInfo', race ? (online ? 'The race clock keeps running!' : `${fmt(g.score)} points · ${Math.ceil(RACE_SEC - g.t)}s left`) : `${fmt(g.score)} points · ${g.swoops} swoops · ${DISTRICTS[g.district].name}`);
  $('restart').hidden = !!race;
  text('quit', race ? 'Leave race' : 'End run');
  if (race && !online) race.pausedAt = performance.now();
  show('paused');
  $('resume').focus({ preventScroll: true });
}
function resume() {
  if (screen !== 'paused') return;
  if (race?.pausedAt) { race.t0 += performance.now() - race.pausedAt; race.pausedAt = 0; }
  last = 0; show('play');
}

function bank(extra) {
  const d = progress.data;
  return { ...d, swoops: Math.min(10_000_000, d.swoops + g.swoops), chain: Math.max(d.chain, Math.min(99, g.bestChain)), runs: Math.min(10_000_000, d.runs + 1), ...extra };
}

function endClassic() {
  const d = progress.data, ranked = !runInfo.assist && !DEMO;
  const best = ranked && g.score > d.best;
  const next = bank({ best: ranked ? Math.max(d.best, g.score) : d.best });
  if (g.swoops || g.score) progress.finish(ranked && g.score > 0 ? g.score : null, next); else progress.menu();
  prefs.seen++; savePrefs();
  text('resKicker', g.lives > 0 ? 'Run over' : 'Out of feathers');
  text('quip', `“${pickOne(best && g.score > 0 ? QUIPS.best : g.score > 15000 ? QUIPS.high : g.score > 4000 ? QUIPS.mid : QUIPS.low)}”`);
  text('cause', g.lives <= 0 ? CAUSES[g.cause] || '' : '');
  $('final').hidden = true; $('tip').hidden = false;
  text('againLbl', 'Go again');
  results(best, ranked ? (best ? 'New best!' : `Best ${fmt(next.best)}`) : DEMO ? 'Demo run · not ranked' : 'Assisted run · not ranked', next);
  sound.play(best && g.score > 0 ? 'best' : 'over');
}
function table() {
  const others = race.frozen || rivalsNow();
  return standings({ id: 'me', me: true, name: 'You', color: SEAT_COLORS[0], score: Math.min(MAX_RACE, g.score) }, others);
}
function refreshFinal() {
  if (!race?.done || screen !== 'result') return;
  const rows = table();
  drawFinal(rows);
}
function drawFinal(rows) {
  const place = rows.findIndex(r => r.me) + 1;
  $('final').replaceChildren(...rows.map(row));
  text('resKicker', race.cut ? 'Race cut short · practice' : `Finished ${ordinal(place)} of ${rows.length}`);
  return place;
}
function endRace() {
  if (race.done) return;
  if (!g.over) finish(g);
  g.events.length = 0;
  driveBots(race.bots, race.cut || race.limit ? g.t : RACE_SEC);
  sendPose(true);
  race.done = true;
  const rows = table();
  const place = drawFinal(rows), won = place === 1 && !race.cut && rows.length > 1;
  const d = progress.data, ranked = !race.cut && race.joinedAt <= T.race.rankedJoinSec && !DEMO;
  const score = Math.min(MAX_RACE, g.score), best = ranked && score > d.race;
  const next = bank({ race: ranked ? Math.max(d.race, score) : d.race, wins: d.wins + (won ? 1 : 0) });
  progress.finish(ranked && score > 0 ? score : null, next);
  text('quip', race.cut ? '“The flock scattered”' : won ? '“Top bird!”' : place === 2 ? '“Pipped at the post”' : `“${pickOne(QUIPS.mid)}”`);
  text('cause', '');
  $('final').hidden = false; $('tip').hidden = true;
  text('againLbl', race.kind === 'mates' ? 'New room' : 'Next race');
  results(best, race.cut ? 'Unranked' : DEMO ? 'Demo run · not ranked' : !ranked ? 'Joined late · unranked' : best ? 'New race best!' : `Race best ${fmt(next.race)}`, next);
  sound.play(won || best ? 'best' : 'over');
  if (race.kind === 'flock') { const r = race; setTimeout(() => { if (race === r && screen === 'result') { r.frozen = rivalsNow(); flock?.leave(); } }, 30000); }
}
let tally = null;
function results(best, line, next) {
  $('total').parentElement.classList.toggle('best', best && g.score > 0);
  text('resBest', line);
  $('total').dataset.v = g.score; text('total', '0');
  tally = { t: 0, to: g.score };
  const st = [['Swoops', g.swoops], ['Best chain', g.bestChain], ['Ambushes', g.ambushes], ['Sweet hits', g.perfects], ['Splats', g.splats], ['Cassowaries', g.stamps]];
  $('stats').replaceChildren(...st.map(([k, v]) => { const d = el('div'); d.append(el('dd', '', fmt(v)), el('dt', '', k)); return d; }));
  const before = runInfo.before, after = next.swoops, un = [];
  for (const k of UNLOCKS) if (CAST[k].unlock > before && CAST[k].unlock <= after) un.push([face(k), 'New local unlocked', CAST[k].name]);
  for (const L of PLUMAGE) if (L.unlock > before && L.unlock <= after) un.push([swatch(L), 'New plumage in the Nest', L.name]);
  $('unlocks').replaceChildren(...un.slice(0, 3).map(([img, a, b]) => { const d = el('div', 'unlock'), s = el('div'); s.append(el('small', '', a), el('b', '', b)); d.append(img, s); return d; }));
  if (un.length) setTimeout(() => sound.play('unlock'), 800);
  const nx = nextUnlock(after);
  if (nx) {
    const prev = Math.max(...UNLOCKS.map(k => CAST[k].unlock).filter(u => u <= after));
    text('nextText', `${CAST[nx].unlock - after} more swoops to unlock the next local`);
    $('nextFill').style.transform = `scaleX(${(after - prev) / (CAST[nx].unlock - prev)})`;
  } else { text('nextText', `Every local unlocked · ${fmt(after)} lifetime swoops`); $('nextFill').style.transform = 'scaleX(1)'; }
  text('tip', 'Tip: ' + pickOne(TIPS));
  show('result');
  resultAt = performance.now();
  if (!touchy) $('again').focus({ preventScroll: true });
}
let resultAt = 0;

// ---------- input ----------
let held = null;
const canAct = () => screen === 'play' && g && !g.over && !(race && (race.waiting || clock() < 0));
function press(src) {
  if (!canAct()) return;
  if (tap(g)) held = src;
  flush();
}
function tookOff() {
  if (!runInfo.taught && g.dives === 1) hud.hint(prefs.control === 'hold' ? 'Let go to pull up early' : `${touchy ? 'Tap' : 'Click'} again mid-dive to pull up`, 3.5);
}
function release(src) {
  if (held !== src) return;
  held = null;
  if (prefs.control === 'hold' && canAct() && g.bird.state === 'swoop' && !g.bird.pulled && g.t - g.bird.since > 0.12 && timeToSky(g.bird) > T.flight.bufferSec) { tap(g); flush(); }
}
function act(what) {
  if (!canAct()) return;
  if (what === 'drop') poop(g); else if (what === 'boost') { if (summon(g)) buzz(60); }
  flush();
}
const surf = $('surface');
surf.addEventListener('pointerdown', e => {
  e.preventDefault();
  if (e.pointerType === 'mouse' && e.button === 2) return act('drop');
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  try { surf.setPointerCapture(e.pointerId); } catch {}
  press(e.pointerId);
});
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) surf.addEventListener(t, e => release(e.pointerId));
for (const id of ['drop', 'boost']) {
  const b = $(id);
  b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); act(id); });
  b.addEventListener('click', e => { if (e.detail === 0) act(id); }); // keyboard activation
}
const ALT = { ArrowUp: 'swoop', KeyW: 'swoop', Enter: 'swoop', ArrowDown: 'drop', KeyD: 'drop', KeyJ: 'drop', KeyK: 'boost', ShiftLeft: 'boost', KeyF: 'boost' };
addEventListener('keydown', e => {
  if (binding) {
    e.preventDefault(); e.stopPropagation();
    if (e.code !== 'Escape' && e.code !== 'KeyP' && e.code !== 'Tab') { for (const k in prefs.keys) if (prefs.keys[k] === e.code) prefs.keys[k] = prefs.keys[binding]; prefs.keys[binding] = e.code; savePrefs(); applyPrefs(); }
    binding = null; drawKeys(); return;
  }
  if (document.querySelector('dialog[open]') || e.target.closest?.('input,select,textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === 'KeyM' && !Object.values(prefs.keys).includes('KeyM')) return toggleMute();
  if (screen === 'play') {
    if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); return pause(); }
    const a = Object.keys(prefs.keys).find(k => prefs.keys[k] === e.code) || ALT[e.code];
    if (!a) return;
    if (e.target.closest?.('button') && (e.code === 'Enter' || e.code === 'Space') && e.target.id === 'pause' && e.target.matches(':focus-visible')) return;
    e.preventDefault();
    if (e.repeat) return;
    if (a === 'swoop') press(e.code); else act(a);
  } else if (screen === 'paused' && (e.code === 'Escape' || e.code === 'KeyP')) { e.preventDefault(); resume(); }
  else if (screen === 'title' && (e.code === 'Enter' || e.code === 'Space') && !e.target.closest?.('button')) { e.preventDefault(); startClassic(); }
  else if (screen === 'result' && e.code === 'KeyR') again();
}, true);
addEventListener('keyup', e => release(e.code));
addEventListener('blur', () => { held = null; if (g) clearInput(g); });

function toggleMute() { prefs.muted = !prefs.muted; savePrefs(); applyPrefs(); }
function ranks() { const b = $('labs-open'); if (b) b.click(); else toast('Leaderboards need a connection. Your best is saved here.'); }
function again() {
  if (performance.now() - resultAt < T.feel.retryLockSec * 1000) return;
  sound.play('click');
  if (!race) return startClassic();
  if (race.kind === 'mates') { flock?.leave(); race = null; g = null; body.dataset.mode = ''; startAttract(); openLobby(); return joinRoom(); }
  startRace();
}
const on = (id, fn) => $(id).addEventListener('click', e => { if (id !== 'play' && id !== 'again') sound.play('click'); fn(e); });
on('play', startClassic); on('race', startRace); on('mates', () => openLobby()); on('nest', () => openDlg('dlgNest'));
on('help', () => openDlg('dlgHelp')); on('pauseHelp', () => openDlg('dlgHelp'));
on('settings', () => openDlg('dlgSettings')); on('pauseSettings', () => openDlg('dlgSettings'));
on('ranks', ranks); on('resRanks', ranks); on('mute', toggleMute);
on('pause', pause); on('resume', resume);
on('restart', () => { if (g && g.swoops) progress.checkpoint(bank({})); startClassic(); });
on('quit', () => {
  if (race) { if (g.swoops && !race.done) progress.checkpoint(bank({})); return home(); }
  show('play'); finish(g); g.events.length = 0; endClassic();
});
on('again', again); on('home', home);
on('create', () => joinRoom()); on('lobbyBack', home);
$('joinForm').addEventListener('submit', e => { e.preventDefault(); const c = $('code').value.trim(); if (c) joinRoom(c); else text('lobbyMsg', 'Enter the eight-character code first.'); });
on('start', () => { $('start').disabled = true; flock?.start()?.catch(e => { text('lobbyMsg', ERRS[e.code] || 'Couldn’t start yet.'); $('start').disabled = false; }); });
on('copy', async () => {
  const link = `${location.origin}${location.pathname}#room=${flock?.view?.code}`;
  try { await navigator.clipboard.writeText(link); text('copy', 'Copied!'); } catch { text('lobbyMsg', link); }
  setTimeout(() => text('copy', 'Copy link'), 1500);
});

// ---------- simulation events ----------
function flush() {
  if (!g.events.length) return;
  const evs = g.events.splice(0);
  for (const e of evs) handle(e);
}
function handle(e) {
  view.event(e, g); hud.event(e, g); sound.event(e);
  const F = T.feel, solo = !race;
  switch (e.type) {
    case 'hit':
      if (race) { race.hit.n++; race.hit.id = e.id; }
      if (solo && T.switches.hitStop) stop = Math.max(stop, e.ambush ? F.ambushStopSec : F.hitStopSec * (e.chain > 3 ? 0.5 : 1));
      buzz(F.vibrateHitMs);
      if (solo) { const tot = runInfo.before + g.swoops, k = UNLOCKS.find(k => CAST[k].unlock === tot); if (k && !DEMO) { toast(`Unlocked: ${CAST[k].name}!`); sound.play('unlock'); } }
      break;
    case 'hurt':
      if (solo && T.switches.hitStop) stop = F.hurtStopSec;
      buzz(F.vibrateHurtMs);
      if (e.lives > 0 && solo && prefs.seen < 4) hud.hint(e.kind === 'postie' ? 'Armed posties: only from behind!' : e.kind === 'cyclist' ? 'Never swoop a spiky helmet!' : 'Wait for Col to turn away!', 3);
      break;
    case 'miss':
      if (e.misses >= F.hintAfterMisses && e.misses % 3 === 0) { runInfo.guide = g.t + 12; hud.hint('Dive when someone is about to walk under the middle of your arc', 3.5); }
      break;
    case 'swoop': tookOff(); if (solo && g.score > 0 && !runInfo.tipDrop && g.t > 25 && g.poops === T.poop.count && prefs.seen < 3) { runInfo.tipDrop = true; hud.hint(touchy ? 'Psst: the drop button bombs from a safe height' : `Psst: press ${keyName(prefs.keys.drop)} to bomb from a safe height`, 3.5); } break;
    case 'transit': hud.banner(DISTRICTS[e.to].name, race ? `Leg ${e.to + 1} of ${T.race.legs}` : 'Moving on up', 'white', 2.4); break;
    case 'arrive': if (solo) hud.hint(DISTRICTS[e.district].sub, 2.5); break;
    case 'grounded': hud.banner('Grounded!', `Back in ${T.lives.groundedSec} seconds`, 'red', 2); break;
    case 'over':
      if (solo) { if (T.switches.slowMo && g.lives <= 0) slow = F.slowMoSec; endT = g.lives <= 0 ? T.classic.overDelaySec : 0.6; $('hud').dataset.state = 'over'; if (g.lives <= 0) hud.banner('Cooked!', '', 'red', 1.4); }
      break;
  }
}

// ---------- main loop ----------
function tick(dt) {
  if (race) return tickRace(dt);
  if (g.over) { if (slow > 0) slow -= dt; if ((endT -= dt) <= 0 && screen === 'play') endClassic(); return slow > 0 ? dt * T.feel.slowMoScale : dt; }
  if (stop > 0) { stop -= dt; return dt * 0.15; }
  acc += dt * runInfo.speed;
  while (acc >= STEP) { if (runInfo.auto) drive(runInfo.auto, g); step(g); acc -= STEP; if (g.events.length) { flush(); if (g.over || (stop > 0 && !gpu.soft)) { acc = 0; break; } } }
  return dt * runInfo.speed;
}
function tickRace(dt) {
  if (race.done || race.pausedAt) return dt;
  const c = clock();
  if (race.waiting) {
    const left = Math.ceil(RACE_SEC + T.race.intermissionSec - c);
    hud.hint(`Next race starts in ${Math.max(1, left)}…`, 0.5);
    $('hud').dataset.state = 'wait';
    if (left < -4) startRace();
    return dt;
  }
  if (c < 0) {
    $('hud').dataset.state = 'count';
    const n = Math.ceil(-c);
    if (n < race.count && n <= 3) { race.count = n; hud.banner(String(n), n === 3 ? DISTRICTS[0].name : '', 'white', 0.9); sound.play('count'); }
  } else {
    if (race.count > 0) { race.count = 0; hud.banner('Swoop!', '', '', 1); sound.play('go'); }
    $('hud').dataset.state = 'live';
    if (c - g.t > 1) skipTo(g, Math.min(c, RACE_SEC)); // fell behind (tab hidden, long stall)
    let n = 0;
    while (g.t < c && !g.over && n++ < 240) { if (runInfo.auto) drive(runInfo.auto, g); step(g); if (g.events.length) flush(); }
    const left = Math.ceil(RACE_SEC - c);
    if (left <= 5 && left > 0 && left !== race.left) { race.left = left; sound.play('count', 0.7, 1.3); }
  }
  driveBots(race.bots, Math.max(0, c), (id, dir) => view.rivalHit(g, id, dir));
  sendPose(false);
  if (g.over || c >= (race.limit || RACE_SEC)) {
    if (!race.endAt) { race.endAt = performance.now(); sendPose(true); hud.banner('Time!', '', '', 1.4); sound.play('go', 0.8, 0.8); $('hud').dataset.state = 'over'; for (const d of document.querySelectorAll('dialog[open]')) d.close(); if (screen === 'paused') show('play'); }
    if (performance.now() - race.endAt > 1300) endRace();
  }
  return dt;
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!view || document.hidden) { last = 0; return; }
  const raw = last ? (now - last) / 1000 : 1 / 60; last = now;
  const dt = Math.min(raw, gpu.soft ? 1 : T.clock.maxCatchUpSec);
  render(Math.max(0, dt), raw);
}
let idleT = 0;
function render(dt, raw) {
  adapt(raw);
  if (screen === 'play' || (screen === 'paused' && race?.startAt)) {
    const vdt = tick(dt);
    if (screen !== 'play' && !(screen === 'paused' && race)) return;
    if (!g) return;
    const list = race ? rivals() : null;
    const vis = list && list.filter(r => r.bot || r.visible);
    const guide = prefs.guide === 'on' || (prefs.guide === 'auto' && !race && (prefs.seen < (view.w < view.h ? 5 : 2) || g.t < (runInfo.guide || 0)));
    view.draw(g, vdt, { rivals: vis, guide });
    if (race) {
      const rows = table();
      hud.update(g, view, vdt, { clock: clock(), table: rows, rivals: vis, me: true });
      text('bestline', `${ordinal(rows.findIndex(r => r.me) + 1)} of ${rows.length}`);
    } else hud.update(g, view, vdt, { total: runInfo.before });
    if (!view.post) $('hurtfx').style.opacity = (view.hurtK * prefs.flash * 0.8).toFixed(2);
    const heat = g.cass || g.charged ? 1 : clamp(g.charge / 70 + g.district * 0.25 + (race ? 0.3 : 0));
    sound.drive(g.over ? 0 : view.speedK, heat);
    return;
  }
  if (screen === 'result') {
    if (tally) {
      tally.t += dt; const u = clamp(tally.t / T.feel.countUpSec);
      text('total', fmt(Math.round((tally.to * (1 - (1 - u) ** 3)) / 10) * 10));
      if (u >= 1) { text('total', fmt(tally.to)); tally = null; } else if (Math.random() < 0.3) sound.play('tick');
    }
    if (redraw && g) { redraw = false; view.draw(g, 0, { clean: true }); }
    return;
  }
  if (screen === 'paused') { if (redraw && g) { redraw = false; view.draw(g, 0); } return; }
  if ((screen === 'title' || screen === 'lobby') && attract) {
    // Menus idle at a gentler frame rate on software renderers.
    idleT += dt;
    if (gpu.soft && idleT < 0.5 && !redraw) return;
    if (prefs.motion === 0 && !redraw && idleT < 1) return;
    const step_ = Math.min(idleT, 0.25); idleT = 0; redraw = false;
    drawAttract(prefs.motion === 0 ? 0 : step_);
  }
}
function drawAttract(dt, quiet) {
  const A = attract;
  A.acc = (A.acc || 0) + dt;
  while (A.acc >= STEP) { step(A.g); A.acc -= STEP; }
  A.g.events.length = 0; A.g.score = 0;
  if (A.g.t > 600) { startAttract(); return; }
  const t = view.time + dt;
  view.draw(A.g, dt, { clean: true, heroAt: A.at, heroScale: 1.15, camera: v => stage.titleShot(v, t, A.at), heroPose: stage.titlePose(t, A.pose, A.at.turn), quiet });
}

// ---------- boot ----------
async function boot() {
  if (!gpu) throw new Error('webgl');
  const fonts = Promise.race([Promise.all([document.fonts.load('40px Lilita'), document.fonts.load('900 16px Nunito')]), new Promise(r => setTimeout(r, 2500))]).catch(() => {});
  const [V, S, P] = await Promise.all([import('./view.js'), import('./stage.js'), import('./portraits.js'), fonts]);
  View = V.View; stage = S; portraits = P;
  await new Promise(r => requestAnimationFrame(() => setTimeout(r)));
  makeView();
  if (TRAILER) {
    const { director } = await import('./trailer.js');
    show('trailer');
    window.__TRAILER__ = director({ view, hud, T });
    return;
  }
  buildSettings();
  addEventListener('resize', () => { if (gpu.soft && view.opts.ratio) view.opts.ratio = Math.min(1, Math.sqrt(200e3 / (innerWidth * innerHeight))); view.resize(); redraw = true; });
  lifecycle(() => { if (g) clearInput(g); held = null; if (screen === 'play' && !(race?.startAt)) pause(); }, () => { last = 0; });
  home();
  for (let i = 0; i < 12; i++) drawAttract(0.03, i < 11);
  requestAnimationFrame(frame);
  const m = /room=([A-Za-z0-9]{8})/.exec(location.hash);
  if (m) openLobby(m[1].toUpperCase());

  progress.mount({
    hosts: [$('labsHost')], boards: { 'score-v1': 'Classic · best score', 'race-v1': 'Race · best score' }, describe: records.describe,
    apply: () => drawRecord(),
    ready(c) {
      client = c;
      flock = new Flock(c, {
        status: n => { setLive(n); if (race && !n) syncBots(); },
        view: onView, closed: onClosed,
        hit: (id, dir) => { if (g && race && !race.done) view.rivalHit(g, id, dir); },
        joined: () => {
          if (race?.kind !== 'flock' || race.done) return;
          if (race.round) {
            // Seat expired while away: offer the same run to the hub again.
            race.t0 = performance.now() - (flock.now() - race.startAt); race.round = 0; race.startAt = 0;
            if (race.waiting) { race.waiting = false; race.t0 = performance.now() + T.race.countdownSec * 1000; }
          }
          race.asked = 0; propose();
        },
      });
      if (race?.kind === 'flock' && !race.done && !race.solo) flock.enter();
      if (screen === 'lobby') { text('lobbyMsg', ''); if (pendingCode) { joinRoom(pendingCode); pendingCode = null; } }
    },
  });
  if (Q.has('debug') || DEMO) window.__swoopy = { get g() { return g; }, get race() { return race; }, get view() { return view; }, get flock() { return flock; }, tap: () => press('dbg'), act, finish: () => { finish(g); flush(); } };
}
boot().catch(err => {
  console.warn(err);
  text('loadMsg', err?.message === 'webgl' ? 'Swoopy Boi needs WebGL 2. Try a recent Chrome, Safari or Firefox with hardware acceleration on.' : 'Something went wrong loading the street. Please reload.');
});
