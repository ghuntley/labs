import { T } from './tuning.js';
import { W, H, N, X0, X1, G } from './map.js';
import { Game, windName } from './sim.js';
import { flood } from './nav.js';
import { clamp, rng } from './rng.js';
import { RATINGS, RADIO, AIRCRAFT, CREW, HR, SUSPECTS, DIFFICULTY } from './content.js';
import { MapView } from './render.js';
import { C, mk, craftSprite, truckSprite } from './art.js';
import { Chase, autopilot } from './chase.js';
import { ChaseView } from './chase-view.js';
import { createAudio, silentAudio } from './audio.js';
import { portrait, DOT } from './portraits.js';
import { Link, RECORD, BOARD, addResult } from './link.js';
import { Net } from './net.js';
import { botPrep, botStep } from './bot.js';
import * as ui from './ui.js';

const { $, money, num, icon, esc } = ui;
const params = new URLSearchParams(location.search);
const TRAILER = params.get('trailer') === '1';
const QUICK = params.has('quick'); // shortened shifts for automated flow tests
const body = document.body;

// ---------- preferences ----------
const PREF_KEY = 'fire-season.prefs-v2';
const reducedOS = matchMedia('(prefers-reduced-motion: reduce)').matches;
const prefs = { music: 0.6, sfx: 0.8, shake: reducedOS ? 0 : 0.6, flash: reducedOS ? 0.3 : 0.8, speed: 1, reduced: reducedOS, forecast: true, assist: false, hints: true, online: true, mute: false, diff: 1 };
if (!TRAILER) try {
  const saved = JSON.parse(localStorage.getItem(PREF_KEY) || '{}');
  for (const k in prefs) if (typeof saved?.[k] === typeof prefs[k]) prefs[k] = typeof prefs[k] === 'number' ? clamp(saved[k], k === 'speed' ? 0.5 : 0, k === 'diff' ? 2 : 1) : saved[k];
} catch { /* defaults */ }
const savePrefs = () => { if (!TRAILER) try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch { /* private mode */ } };

// ---------- state ----------
const canvas = $('view');
const audio = TRAILER ? silentAudio : createAudio(prefs);
const view = new MapView(canvas, prefs);
const cview = new ChaseView(canvas, prefs);
const app = {};
if (QUICK || params.has('debug')) window.__tfb = app;
let game, link = null, net = null, progress = null, record = { ...RECORD.initial };
let screen = 'title', modal = null, tab = 'plan', tool = 'break', pick = -1, craftPick = 0;
let chase = null, chaseEnd = null, hold = false, ff = false, acc = 0, cacc = 0;
let shown = { cash: 0, score: 0 }, radioT = 0, tipT = 0, lastRefuse = 0, hudT = 0, idleT = 0, botMem = {};
let isTouch = matchMedia('(pointer: coarse)').matches;
const said = new Set();
const R = rng(Date.now() & 0xffff);
const keys = new Set();
let cursor = [34, 21], kbd = false, stroke = null, drag = null;
const pointers = new Map();

// ---------- boot ----------
function setScreen(s) {
  screen = s;
  body.dataset.screen = s;
  $('title').hidden = s !== 'title';
  $('hud').hidden = s !== 'play';
  $('chaseUi').hidden = s !== 'chase';
  layout();
}
function applyPrefs() {
  body.classList.toggle('reduced', prefs.reduced);
  body.classList.toggle('touch', isTouch);
  $('b-mute').innerHTML = icon(prefs.mute ? 'mute' : 'sound');
  $('b-mute').setAttribute('aria-label', prefs.mute ? 'Unmute' : 'Mute');
  audio.mix();
}

function layout() {
  const w = innerWidth, h = innerHeight;
  const dpr = Math.min(devicePixelRatio || 1, TRAILER ? 1 : view.low ? 1 : 2, Math.sqrt(3.7e6 / (w * h)) + 0.01);
  const portraitMode = h > w;
  let inset = { l: 0, r: 0, t: 0, b: 0 };
  if (screen === 'play') {
    const top = $('top').getBoundingClientRect().bottom;
    body.style.setProperty('--topH', `${top}px`);
    const side = $('side'), closed = body.classList.contains('closed');
    if (portraitMode) inset = { l: 0, r: 0, t: top + 4, b: (closed ? 50 : side.offsetHeight) + 64 };
    else {
      const r = closed && getComputedStyle($('b-side')).display !== 'none' ? 0 : side.offsetWidth + 12;
      inset = h <= 520 ? { l: 72, r: r + 40, t: top + 2, b: 4 } : { l: 0, r, t: top + 2, b: 84 };
    }
  }
  if (app.inset) inset = app.inset;
  const changed = JSON.stringify(inset) !== JSON.stringify(view.inset) || view.w !== w || view.h !== h;
  view.inset = inset;
  if (view.w !== w || view.h !== h || view.dpr !== dpr) view.resize(w, h, dpr);
  else if (changed && !view.freeCam) view.fit(false);
  cview.resize(w, h, view.dpr);
}

// ---------- attract mode ----------
function attract() {
  game = new Game({ seed: 20270101 });
  view.setGame(game);
  view.ui = { hideLabels: true };
  game.hr = null;
  botPrep(game);
  game.budget += 20000; game.lease('herc');
  game.day = 2; game.enterPrep(); game.hr = null;
  startAttractDay();
}
function startAttractDay() {
  game.hr = null; game.startDay(); botMem = {};
  game.arsonDone = true;
  for (let i = 0; i < 260; i++) { if (i > 150) botStep(game, botMem, { skill: 0.5 }); game.step(); }
  game.events.length = 0;
  view.dirty = true;
}

// ---------- run lifecycle ----------
function newRun(seed = (Math.random() * 2 ** 31) >>> 0) {
  closeModal(true);
  net?.stop();
  game = new Game({ seed: params.has('seed') ? +params.get('seed') >>> 0 : seed, diff: prefs.diff });
  link = new Link(game);
  view.setGame(game);
  view.freeCam = false;
  view.ui = {};
  chase = null; chaseEnd = null; $('passed').hidden = true;
  hold = ff = false; acc = 0; pick = -1; craftPick = 0; tab = 'plan';
  said.clear();
  body.dataset.runs = +(body.dataset.runs || 0) + 1;
  shown = { cash: game.budget, score: 0 };
  body.classList.remove('closed');
  setScreen('play');
  enterPhase();
  view.fit(true);
  if (!QUICK) progress?.start(BOARD);
  if (net && prefs.online) net.attach(link);
  say(`G\u2019day, Captain. Dot on the radio. Five hot days ahead and ${money(game.budget)} to get ready. Dashed rings mark where trouble usually starts.`, null, 9);
}

function toTitle() {
  closeModal(true);
  net?.stop(); link = null; chase = null;
  $('passed').hidden = true;
  progress?.menu();
  delete body.dataset.phase;
  setScreen('title');
  drawTitle();
  attract();
  view.fit(true);
}

function enterPhase() {
  body.dataset.phase = game.phase;
  stroke = drag = null; pick = -1; craftPick = 0;
  view.ui = {};
  if (game.phase === 'prep') { tab = 'plan'; setTool(game.day === 0 ? 'break' : 'look', true); hold = ff = false; }
  if (game.phase === 'fire') { tab = 'units'; setTool('crew', true); if (innerWidth < 980 && innerWidth > innerHeight) body.classList.add('closed'); }
  else body.classList.remove('closed');
  buildTabs(); buildTools(); drawPanel(); syncHud(true);
  layout();
}

// ---------- feedback ----------
function say(text, who, dur = T.toastSec + 1.5) {
  if (!text) return;
  $('radioWho').textContent = who?.name || 'Dot \u00b7 Firecom';
  $('radioWho').style.color = who?.color || '';
  $('radioText').textContent = text;
  const face = who?.face || 'dot';
  if ($('radioFace').dataset.f !== face) { $('radioFace').dataset.f = face; $('radioFace').innerHTML = portrait(who?.look || DOT, 0.7); }
  $('radio').classList.remove('idle');
  radioT = dur;
}
function hint(key, text, dur) { if (!prefs.hints || said.has(key)) return; said.add(key); say(text, null, dur || 7); }
const line = (k, vars = {}) => R.pick(RADIO[k]).replace(/\{(\w)\}/g, (_, v) => vars[v] ?? '');
function banner(title, sub = '', color = '') {
  const b = $('banner');
  b.innerHTML = `<div><b style="${color ? `color:${color}` : ''}">${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div>`;
  clearTimeout(banner.t);
  if (!TRAILER) banner.t = setTimeout(() => { b.innerHTML = ''; }, 2900);
}
function refuse(why) {
  const now = performance.now();
  if (now - lastRefuse > T.refuseGapSec * 1000) { audio.cue('refuse'); lastRefuse = now; }
  const tip = $('tip');
  tip.textContent = why; tip.classList.add('bad'); tipT = 2.6;
  replay(tip, 'nope');
  if (modal) { const c = $('card'); let n = c.querySelector('.err'); if (!n) { n = document.createElement('p'); n.className = 'err note'; n.style.color = '#a3261a'; c.append(n); } n.textContent = why; }
}
function replay(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
const callOf = t => (t.guest ? t.guest.name : game.vol(t.vol) ? CREW[game.vol(t.vol).c].call : 'Crew');
const panOf = x => clamp((x / W) * 2 - 1, -0.8, 0.8) * 0.7;

function handle(e) {
  view.onEvent(e);
  const g = game;
  switch (e.type) {
    case 'refuse': refuse(e.why); break;
    case 'cut': audio.cue('cut'); hint('cut1', 'Good clean break. Ground fire stops at bare earth. Ring the things you can\u2019t afford to lose.'); break;
    case 'dozer': audio.cue('grade'); break;
    case 'dug': audio.cue('dig', { gap: 0.2, vol: 0.6 }); break;
    case 'graded': audio.cue('grade'); say(`${g.map.trails[e.id].name} is graded. Trucks will fly up there now.`); break;
    case 'burnoff': audio.cue('burnoff', { pan: panOf(e.x) }); if (e.escaped) { say(`That burn jumped the line! ${money(T.escapeCost)} in overtime and a grumpy crew.`); audio.cue('meh'); } else hint('burn1', 'Nice cool burn. Fire that reaches that patch will pull up lame.'); break;
    case 'undo': audio.cue('back'); break;
    case 'lease': audio.cue(e.cost > 0 ? 'cash' : 'back'); if (e.cost > 0) say(`${AIRCRAFT[e.kind].name} \u201c${g.fleet[g.fleet.length - 1].name}\u201d is on the strip and fuelled up.`); break;
    case 'buy': case 'recruit': audio.cue('cash'); break;
    case 'roster': audio.cue('select'); break;
    case 'sizzle': audio.cue('sizzle'); audio.cue('cash'); say(`Sausage sizzle raised ${money(e.cash)}. Onions under, as is law.`); break;
    case 'barbie': audio.cue('sizzle'); audio.cue('good'); say('Snags on the barbie. The crew needed that.'); break;
    case 'ban': audio.cue('stamp'); break;
    case 'forecast': drawPanel(); break;
    case 'ignite':
      if (e.inc.kind === 'ai') break;
      audio.cue(e.inc.cause === 'Dry lightning' ? 'thunder' : 'ignite', { pan: panOf(e.inc.x), gap: 0.4 });
      if (e.inc.cause === 'Dry lightning') audio.cue('ignite', { vol: 0.6 });
      if (!said.has('fire1') && prefs.hints) hint('fire1', `Smoke near ${near(e.inc)}! ${isTouch ? 'Tap' : 'Click'} the fire to send a truck. The arrows show where it\u2019s heading.`, 8);
      else if (e.inc.kind !== 'joint') say(`${e.inc.cause}. Fire near ${near(e.inc)}.`);
      break;
    case 'crossed': audio.cue('ignite'); say(`Fire\u2019s crossed the border! ${e.inc.cause}.`); break;
    case 'spot': audio.cue('dig', { n: 7, gap: 0.5 }); hint('spot1', 'Embers are jumping ahead of the front. Watch for spot fires.'); break;
    case 'dispatch':
      if (e.t.guest && e.t.away > T.aidSec + 9.5) break;
      audio.cue('dispatch', { gap: 0.25, pan: panOf(e.x) });
      if (!e.ok) say(line('noAccess') + (g.fleet.length ? '' : ' No aircraft on contract, sorry.'), null, 5);
      else if (e.post && !e.t.guest) say(`${callOf(e.t)} will stand guard there and wet the place down.`, null, 3.5);
      else if (radioT < 2.5) say(line('dispatch', { a: callOf(e.t) }), null, 2.5);
      break;
    case 'queued': audio.cue('radio'); say('Copy. They\u2019ll head there as soon as they\u2019re topped up.', null, 3); break;
    case 'refill': if (!e.t.guest) hint('refill1', `${callOf(e.t)}\u2019s tank is dry. They\u2019ll refill at the nearest standpipe and come straight back.`); break;
    case 'launch': audio.cue('launch', { kind: e.a.kind, pan: panOf(e.a.x) }); break;
    case 'drop': audio.cue('drop', { kind: e.kind, pan: panOf(e.x) }); if (navigator.vibrate && isTouch && prefs.shake > 0) try { navigator.vibrate(e.kind === 'herc' ? 60 : 25); } catch { } break;
    case 'craftReady': audio.cue('ready', { gap: 1 }); break;
    case 'contained': audio.cue('contained', { n: e.quick ? 1 : 0 }); if (radioT < 3) say(line('contained'), null, 3); break;
    case 'points': replay($('c-score'), 'bump'); break;
    case 'windWarn': audio.cue('windWarn'); banner('Wind change', `Swinging ${windName(e.next.angle)} in 10 seconds`, '#ffd34d'); say(line('wind') + ' The long side of the fire becomes the front.', null, 7); break;
    case 'windChange': audio.cue('wind'); view.shake(0.25); break;
    case 'threat': audio.cue('threat', { gap: 3 }); if (radioT < 3 || !said.has('thr')) { said.add('thr'); say(`Fire\u2019s knocking on doors at ${g.placeName(e.h)}! Get someone there.`); } break;
    case 'lost': audio.cue('lost', { gap: 0.5 }); say(line('lost', { p: g.placeName(e.h) })); replay($('c-homes'), 'nope'); break;
    case 'overtime': say('Sun\u2019s going down. Knock over what you can; mop-up costs money.'); banner('Dusk', 'Finish the job or pay for mop-up'); break;
    case 'alert': {
      const s = SUSPECTS[e.alert.suspect];
      audio.cue('alert'); hold = ff = false;
      $('alertStars').textContent = '\u2605'.repeat(e.alert.stars);
      $('alertText').textContent = `${s.alias} spotted in a ${s.ride} near ${e.alert.place}.`;
      break;
    }
    case 'chaseEnd': if (!e.caught && chaseEnd === null) say('The suspect got clear away and lit the scrub on the way out.'); break;
    case 'ask': audio.cue('radio'); say(e.side.live ? 'We\u2019re getting smashed here. Any chance of a hand?' : R.pick(['Bit busy over here, neighbour. Spare a truck?', 'Could use a hand on our side of the fence!', 'She\u2019s getting away from us. Help a mate out?']), sideWho(e.side), 6); break;
    case 'asked': audio.cue('radio'); say(e.live ? 'Call\u2019s gone out to the valley. Hang in there.' : e.answered ? 'Call\u2019s in. A neighbour is sending a truck.' : 'No one\u2019s free to come just now. Sorry, Captain.'); break;
    case 'aidSent': audio.cue('aid'); if (e.side.live) { link.sendAid(e.side.k, e.kind); net?.push(); } say(e.wanted ? 'You\u2019re a lifesaver! Cheque\u2019s in the mail. So are scones.' : 'Ta, we\u2019ll take all the help we can get.', sideWho(e.side)); break;
    case 'aidIn': audio.cue('aid'); say(e.kind ? 'Look up! Sending our air tanker over your worst fire.' : 'Strike team crossing the grid now. Point us at it!', sideWho(e.side), 5); break;
    case 'aidBanked': audio.cue('radio'); say(`${e.name} sent help. They\u2019ll roll in on your next shift.`); break;
    case 'aidBack': audio.cue('radio'); break;
    case 'peerJoin': audio.cue('aid'); say(`${e.side.boss} has taken command at ${e.side.name}, on your ${e.side.k ? 'eastern' : 'western'} border.`, null, 6); drawPanel(); break;
    case 'peerLeft': say(`${e.name}\u2019s commander has clocked off. ${e.side.boss} is covering.`); drawPanel(); break;
    case 'joint': audio.cue('alert'); banner('Joint fire!', `On the ${e.side.name} border. Hold your side.`, e.side.color); say(`Boundary fire with ${e.side.name}. If you both put out your half, you both score.`, null, 7); break;
    case 'jointWon': audio.cue('fanfare'); banner('Held together!', `Joint containment with ${e.side.name}`, '#8ff0b0'); break;
    case 'dayStart': audio.cue('dayStart'); break;
  }
}
const sideWho = s => ({ name: `${s.boss} \u00b7 ${s.name}`, color: s.color, face: `n${s.n}`, look: CREW[(s.n * 3 + 6) % CREW.length].look });
function near(p) {
  let best = '', bd = 1e9;
  for (const o of [...game.map.towns, ...game.map.hotspots]) { const d = Math.hypot(o.x - p.x, o.y - p.y); if (d < bd) { bd = d; best = o.name; } }
  return best;
}
function pump() {
  const evs = game.events.splice(0);
  for (const e of evs) {
    handle(e);
    if (e.type === 'dayEnd') showReport();
    if (e.type === 'over') showOver();
  }
  return evs.length;
}

// ---------- tools ----------
const TOOLS = {
  prep: [['break', 'Break', 'break'], ['trail', 'Trails', 'trail'], ['burn', 'Burn-off', 'burn'], ['look', 'Look', 'look']],
  fire: [['crew', 'Trucks', 'truck'], ['air', 'Air drop', 'plane'], ['dozer', 'Dozer', 'dozer']],
};
function buildTools() {
  const list = TOOLS[game.phase] || [];
  $('tools').innerHTML = list.map(([id, label, ic], i) => `<button class="tool" data-tool="${id}" id="tool-${id}" aria-pressed="${tool === id}"><kbd>${i + 1}</kbd>${icon(ic)}<span>${label}</span>${id === 'crew' || id === 'air' ? '<i class="cnt"></i>' : ''}</button>`).join('') +
    (game.phase === 'prep' ? `<button class="tool" data-act="undo" id="tool-undo"><kbd>Z</kbd>${icon('undo')}<span>Undo</span></button>` : '');
}
function tipFor() {
  const tap = isTouch ? 'Tap' : 'Click';
  switch (tool) {
    case 'break': return `Drag or ${tap.toLowerCase()} to cut a fire break \u00b7 ${money(T.breakCost)}/length`;
    case 'dozer': return `Drag to send the bulldozer \u00b7 ${money(T.dozerCost)} a length`;
    case 'trail': return `${tap} a trail to grade it \u00b7 red ground: no truck access \u00b7 amber: slow`;
    case 'burn': return game.burnRisk >= 1 ? 'No burn permits today. Too dangerous.' : `${tap} bush to burn off fuel \u00b7 ${Math.round(game.burnRisk * 100)}% chance it escapes`;
    case 'look': return game.phase === 'prep' ? `${tap} a trail, or drag to look around` : '';
    case 'crew': { const t = game.tankers.find(t => t.id === pick); return t ? `${tap} where ${callOf(t)} should go` : `${tap} a fire to send the nearest truck`; }
    case 'air': { if (!game.fleet.length) return 'No aircraft leased this summer'; const a = chosenCraft(); return a ? `${tap} to drop or drag to aim \u00b7 ${AIRCRAFT[a.kind].name} ${money(AIRCRAFT[a.kind].sortie)}` : 'Aircraft reloading\u2026'; }
  }
  return '';
}
function setTool(t, quiet) {
  tool = t; stroke = null;
  if (t !== 'crew') pick = -1;
  if (t !== 'air') craftPick = 0;
  for (const b of $('tools').querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', b.dataset.tool === t);
  Object.assign(view.ui, { tool: t === 'dozer' ? 'break' : t, preview: null, stroke: null, hoverTrail: -1, accessField: null });
  if (t === 'trail') view.ui.accessField = accessField();
  if (!quiet) { audio.cue('select'); tipT = 0; }
  if (t === 'trail') hint('trail1', 'Red dotted trails are overgrown: no trucks. Yellow dashed ones are slow. Green is good gravel.');
  if (t === 'air' && game.fleet.length) hint('air1', 'Water knocks fire down and soaks the ground ahead of it. Pink retardant holds for a full minute.');
  showTip();
  refreshCursor();
}
function showTip() { if (tipT > 0) return;
  if (game.phase !== 'prep' && game.phase !== 'fire') { $('tip').textContent = ''; return; } const el = $('tip'); el.classList.remove('bad'); const s = tipFor(); if (el.textContent !== s) el.textContent = s; }
function accessField() {
  const f = flood(game.map, game.home), c = mk(W, H), g = c.getContext('2d'), im = g.createImageData(W, H);
  // Reachable = within hose range of somewhere a truck can get to reasonably soon.
  const best = new Float32Array(N).fill(Infinity), r = 3;
  for (let i = 0; i < N; i++) {
    const d = f.dist[i]; if (d === Infinity) continue;
    const x = i % W, y = (i / W) | 0;
    for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
      const X = x + k, Y = y + j; if (X < 0 || Y < 0 || X >= W || Y >= H || k * k + j * j > 10) continue;
      if (d < best[Y * W + X]) best[Y * W + X] = d;
    }
  }
  for (let i = 0; i < N; i++) {
    const x = i % W; if (x < X0 || x >= X1 || game.map.ground[i] === G.WATER) continue;
    const d = best[i], o = i * 4;
    const [R_, G_, B_, A] = d === Infinity ? [220, 20, 50, 255] : d > 48 ? [255, 150, 20, 190] : [40, 230, 170, 90];
    im.data[o] = R_; im.data[o + 1] = G_; im.data[o + 2] = B_; im.data[o + 3] = A;
  }
  g.putImageData(im, 0, 0);
  return c;
}
function chosenCraft() {
  if (craftPick) { const a = game.fleet.find(a => a.id === craftPick); if (a) return a; }
  return game.readyCraft();
}

// ---------- acting on the map ----------
const isDraw = () => tool === 'break' || tool === 'dozer';
function refreshCursor() {
  const u = view.ui;
  if (!game || screen !== 'play') return;
  u.cursor = kbd || (!isTouch && u.hover) || drag?.aim ? cursor : null;
  u.kbd = kbd; u.pick = pick;
  const [x, y] = cursor;
  if (tool === 'burn' && game.phase === 'prep') {
    u.preview = game.planBurn(x, y);
    u.previewLabel = u.preview.cells.length >= 4 ? `${money(u.preview.cost)} \u00b7 ${Math.round(u.preview.risk * 100)}% risk` : '';
  } else if (tool === 'trail' || (tool === 'look' && game.phase === 'prep')) {
    u.hoverTrail = game.trailAt(x, y)?.id ?? -1;
  } else if (tool === 'crew') {
    const b = game.nearestBurn(x, y, T.snapCells);
    u.snap = b >= 0 ? [(b % W) + 0.5, ((b / W) | 0) + 0.5] : null;
  } else if (tool === 'air') {
    let a = chosenCraft();
    if (a && !craftPick) { // mirror the sim's choice for an honest preview
      const [px, py] = u.dropAt || cursor;
      const heat = game.fire.count(i => Math.hypot((i % W) + 0.5 - px, ((i / W) | 0) + 0.5 - py) < 5);
      a = game.fleet.filter(a => a.state === 'ready').sort((p, q) => (heat > 14 || heat === 0 ? 1 : -1) * (AIRCRAFT[q.kind].cost - AIRCRAFT[p.kind].cost))[0];
    }
    u.dropKind = a?.kind || null;
  }
}
const digStreak = { n: 0, k: 0, t: 0 };
function updateStroke() {
  const p = game.planBreak(stroke);
  Object.assign(view.ui, { stroke, strokeCells: p.cells, strokeOk: p.cost <= game.budget, strokeLabel: p.cells.length ? money(p.cost) : '' });
  const now = performance.now() / 1000;
  if (p.cells.length > (digStreak.n || 0)) {
    // Pitch climbs while you keep drawing and resets after a pause.
    digStreak.k = now - digStreak.t > T.streakResetSec ? 0 : digStreak.k + 1;
    digStreak.t = now;
    audio.cue('dig', { n: Math.min(7, digStreak.k >> 1), gap: 0.04 });
  }
  digStreak.n = p.cells.length;
}
function extendStroke(x, y) {
  const l = stroke[stroke.length - 1], d = Math.hypot(x - l[0], y - l[1]);
  if (d < 0.7) return;
  if (stroke.length > 160) return;
  // light smoothing keeps hand-drawn lines graceful
  stroke.push([l[0] + (x - l[0]) * 0.8, l[1] + (y - l[1]) * 0.8]);
  updateStroke();
}
function endStroke(commit = true) {
  if (!stroke) return;
  const s = stroke; stroke = null; digStreak.n = 0;
  Object.assign(view.ui, { stroke: null, strokeCells: null });
  if (!commit) return;
  if (s.length < 2 || Math.hypot(s[s.length - 1][0] - s[0][0], s[s.length - 1][1] - s[0][1]) < 1 && s.length < 4) {
    // A single tap lays a short segment square across the wind.
    const [x, y] = s[0], a = game.fire.wind.angle + Math.PI / 2, r = T.tapBreakCells / 2;
    act(() => game.cutBreak([[x - Math.cos(a) * r, y - Math.sin(a) * r], [x + Math.cos(a) * r, y + Math.sin(a) * r]]));
    return;
  }
  act(() => game.cutBreak(s));
}
function act(fn) {
  const r = fn();
  idleT = 0;
  pump();
  if (game.phase === 'prep') { if (tool === 'trail') view.ui.accessField = accessField(); drawPanel(); }
  syncHud(true); refreshCursor();
  return r;
}
function tapAt(x, y) {
  const g = game;
  if (g.phase === 'fire' && g.alert && !g.alert.active && Math.hypot(g.alert.x - x, g.alert.y - y) < 2.5) return startChase();
  switch (tool) {
    case 'trail': case 'look': {
      if (g.phase !== 'prep') return;
      const t = g.trailAt(x, y, tool === 'look' ? 1.5 : 3);
      if (t) { if (tool === 'look') { setTool('trail'); say(`${t.name}: ${['overgrown. No truck access', 'rough going', 'freshly graded'][t.cond]}.${t.cond < 2 ? ` ${isTouch ? 'Tap' : 'Click'} again to grade it for ${money(g.trailPrice(t))}.` : ''}`); } else act(() => g.gradeTrail(t.id)); }
      else if (tool === 'trail') refuse('Pick one of the marked fire trails.');
      return;
    }
    case 'burn': act(() => g.hazardBurn(x, y)); return;
    case 'crew': {
      const hit = g.tankers.find(t => g.usable(t) && t.state !== 'idle' && Math.hypot(t.x - x, t.y - y) < 1.3);
      if (hit && pick !== hit.id && g.nearestBurn(x, y, 1.5) < 0) { selectUnit(hit.id); return; }
      const r = act(() => g.dispatch(x, y, pick));
      if (r.ok) { pick = -1; refreshCursor(); showTip(); }
      return;
    }
    case 'air': doDrop(x, y, null); return;
  }
}
function doDrop(x, y, ang) {
  const r = act(() => game.callDrop(x, y, ang, craftPick));
  if (r.ok) craftPick = 0;
  view.ui.dropAt = null; view.ui.dropAng = null;
  refreshCursor();
}
function selectUnit(id) {
  if (tool !== 'crew') setTool('crew', true);
  pick = pick === id ? -1 : id;
  audio.cue('select'); tipT = 0; showTip(); refreshCursor(); syncUnits();
}

// ---------- pointer input ----------
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => {
  if (screen !== 'play' || modal) return;
  if ((e.pointerType !== 'mouse') !== isTouch) { isTouch = e.pointerType !== 'mouse'; applyPrefs(); }
  kbd = false;
  try { canvas.setPointerCapture(e.pointerId); } catch { }
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  if (pointers.size === 2) { endStroke(false); drag = { pan: true, multi: true }; view.ui.dropAt = view.ui.dropAng = null; return; }
  if (pointers.size > 2) return;
  const [x, y] = view.toWorld(e.clientX, e.clientY);
  cursor = [x, y];
  drag = { x0: e.clientX, y0: e.clientY, lx: e.clientX, ly: e.clientY, w: [x, y], moved: false, pan: e.button !== 0 };
  if (drag.pan) return;
  if (game.alert && !game.alert.active && Math.hypot(game.alert.x - x, game.alert.y - y) < 2.5) return;
  if (isDraw()) { stroke = [[x, y]]; updateStroke(); }
  else if (tool === 'air') { drag.aim = true; view.ui.dropAt = [x, y]; view.ui.dropAng = null; }
  else if (tool === 'burn') drag.aim = true;
  else if (tool === 'crew') view.ring(x, y, 'rgba(255,255,255,.8)', 18, 0.3);
  refreshCursor();
});
canvas.addEventListener('pointermove', e => {
  if (screen !== 'play') return;
  const prev = pointers.get(e.pointerId);
  if (prev) pointers.set(e.pointerId, [e.clientX, e.clientY]);
  if (drag?.multi) {
    if (pointers.size === 2 && prev) {
      const o = [...pointers.entries()].find(([id]) => id !== e.pointerId)[1];
      const d0 = Math.hypot(prev[0] - o[0], prev[1] - o[1]), d1 = Math.hypot(e.clientX - o[0], e.clientY - o[1]);
      view.panBy((e.clientX - prev[0]) / 2, (e.clientY - prev[1]) / 2);
      if (d0 > 10) { view.zoomAt((e.clientX + o[0]) / 2, (e.clientY + o[1]) / 2, d1 / d0); view.cam = { ...view.goal }; }
    }
    return;
  }
  const [x, y] = view.toWorld(e.clientX, e.clientY);
  if (!drag) { if (e.pointerType === 'mouse') { cursor = [x, y]; view.ui.hover = true; kbd = false; refreshCursor(); } return; }
  if (!prev) return;
  if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > (isTouch ? 12 : 6)) drag.moved = true;
  if (stroke) { for (const c of e.getCoalescedEvents?.() || []) extendStroke(...view.toWorld(c.clientX, c.clientY)); extendStroke(x, y); }
  else if (tool === 'air' && drag.aim) {
    const [ax, ay] = drag.w, d = Math.hypot(x - ax, y - ay);
    if (d > 2) { view.ui.dropAng = Math.atan2(y - ay, x - ax); view.ui.dropAt = [(ax + x) / 2, (ay + y) / 2]; }
    else { view.ui.dropAng = null; view.ui.dropAt = drag.w; }
  } else if (drag.pan || (drag.moved && !drag.aim)) { drag.pan = true; view.panBy(e.clientX - drag.lx, e.clientY - drag.ly); }
  drag.lx = e.clientX; drag.ly = e.clientY;
  cursor = [x, y];
  refreshCursor();
});
function release(e, ok) {
  if (!pointers.delete(e.pointerId)) return;
  if (!drag) return;
  if (drag.multi) { if (!pointers.size) drag = null; return; }
  const d = drag; drag = null;
  const [x, y] = view.toWorld(e.clientX, e.clientY);
  if (stroke) { if (ok && d.moved) { stroke.push([x, y]); } endStroke(ok); }
  else if (ok && !d.pan && !modal) {
    if (tool === 'air' && d.aim) { const at = view.ui.dropAt || d.w; doDrop(at[0], at[1], view.ui.dropAng); }
    else if (tool === 'burn' || !d.moved) tapAt(x, y);
  }
  view.ui.dropAt = view.ui.dropAng = null;
  refreshCursor();
}
canvas.addEventListener('pointerup', e => release(e, true));
canvas.addEventListener('pointercancel', e => release(e, false));
canvas.addEventListener('lostpointercapture', e => release(e, false));
canvas.addEventListener('pointerleave', () => { view.ui.hover = false; if (!drag) refreshCursor(); });
canvas.addEventListener('wheel', e => { if (screen !== 'play' || modal) return; e.preventDefault(); view.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
function dropInput() {
  pointers.clear(); drag = null; endStroke(false); keys.clear();
  view.ui.dropAt = view.ui.dropAng = null;
  stick.id = null; stick.v = [0, 0]; touchBtn.boost = touchBtn.drift = false; drawStick();
}

// ---------- keyboard ----------
const MOVE = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || TRAILER) return;
  if (document.getElementById('labs-panel')?.open) return;
  const k = e.code, onBtn = e.target instanceof HTMLButtonElement;
  if (e.target instanceof HTMLInputElement && k !== 'Escape') return;
  if (k === 'KeyM' && !e.repeat) { toggleMute(); return; }
  if (!$('passed').hidden) { if ((k === 'Enter' || k === 'Space') && !e.repeat && chaseEnd?.ready) { e.preventDefault(); leaveChase(); } return; }
  if (modal) {
    if (k === 'Escape') { e.preventDefault(); if (modal !== 'report' && modal !== 'over') closeModal(); }
    else if (modal === 'hr' && /^Digit[1-3]$/.test(k)) doAct('hrOpt', +k[5] - 1);
    else if (k === 'Enter' && !onBtn && !e.repeat) { const b = $('card').querySelector('.big'); if (b) { e.preventDefault(); b.click(); } }
    return;
  }
  if (screen === 'title') { if (k === 'Enter' && !onBtn) newRun(); return; }
  if (k === 'Escape' || (k === 'KeyP' && !e.repeat)) {
    e.preventDefault();
    if (stroke) { endStroke(false); drag = null; } else if (pick >= 0 || craftPick) { pick = -1; craftPick = 0; refreshCursor(); showTip(); } else openMenu();
    return;
  }
  if (screen === 'chase') {
    if (MOVE[k] || k === 'Space' || k.startsWith('Shift') || k === 'KeyN') { e.preventDefault(); keys.delete(k); keys.add(k); }
    return;
  }
  if (MOVE[k]) { e.preventDefault(); keys.add(k); if (!kbd) { kbd = true; if (!view.ui.hover) cursor = view.toWorld(view.ox, view.oy); } refreshCursor(); return; }
  if (e.repeat) { if (k === 'Space' || k === 'Enter') e.preventDefault(); return; }
  const list = TOOLS[game.phase] || [];
  if (/^Digit[1-4]$/.test(k) && list[+k[5] - 1]) { setTool(list[+k[5] - 1][0]); return; }
  switch (k) {
    case 'Enter': case 'NumpadEnter':
      if (onBtn && !kbd) return;
      e.preventDefault();
      if (onBtn) e.target.blur();
      if (!kbd) { kbd = true; refreshCursor(); return; }
      if (isDraw()) { if (stroke) endStroke(true); else { stroke = [[...cursor]]; updateStroke(); } }
      else tapAt(...cursor);
      return;
    case 'KeyE': if (kbd) { if (isDraw()) { if (stroke) endStroke(true); else { stroke = [[...cursor]]; updateStroke(); } } else tapAt(...cursor); } return;
    case 'Space': e.preventDefault(); if (onBtn) e.target.blur(); if (game.phase === 'fire') toggleHold(); return;
    case 'KeyF': if (game.phase === 'fire') toggleFF(); return;
    case 'KeyZ': case 'KeyU': if (game.phase === 'prep') act(() => game.undoLast()); return;
    case 'KeyC': if (game.alert) startChase(); return;
    case 'KeyH': if (game.phase === 'fire') doAct('ask'); return;
    case 'KeyG': if (game.phase === 'prep') doAct('go'); return;
    case 'Equal': case 'NumpadAdd': view.zoomAt(view.ox, view.oy, 1.25); return;
    case 'Minus': case 'NumpadSubtract': view.zoomAt(view.ox, view.oy, 0.8); return;
  }
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', dropInput);

// ---------- commands ----------
function toggleMute() { prefs.mute = !prefs.mute; savePrefs(); applyPrefs(); }
function toggleHold() { hold = !hold; audio.cue('click'); syncHud(true); if (hold) hint('hold1', 'Clock\u2019s held. You can still give orders.'); }
function toggleFF() { ff = !ff; hold = false; audio.cue('click'); syncHud(true); }

function doAct(a, arg) {
  const g = game;
  switch (a) {
    case 'tool': setTool(arg); return;
    case 'toAir': closeModal(true); setTab('air'); return;
    case 'tab': setTab(arg); return;
    case 'undo': act(() => g.undoLast()); return;
    case 'hr': openHR(); return;
    case 'hrOpt': return chooseHR(+arg);
    case 'ban': act(() => g.setBan(!g.ban)); return;
    case 'roster': act(() => g.toggleRoster(+arg)); return;
    case 'barbie': act(() => g.barbie()); return;
    case 'sizzle': act(() => g.sizzle()); return;
    case 'recruit': act(() => g.recruit()); return;
    case 'tanker': act(() => g.buyTanker()); return;
    case 'lease': act(() => g.lease(arg)); return;
    case 'unlease': act(() => g.cancelLease(+arg)); return;
    case 'aid': act(() => g.sendAid(+arg[0], +arg[1])); drawPanel(); return;
    case 'ask': { const r = act(() => g.askAid()); if (r.ok) net?.push(); drawPanel(); return; }
    case 'unit': selectUnit(+arg); return;
    case 'job': {
      const j = g.incidents[+arg]; if (!j || j.done) return;
      const c = g.nearestBurn(j.mx, j.my, 30, i => g.fire.owner[i] === j.id);
      if (c < 0) return;
      const x = (c % W) + 0.5, y = ((c / W) | 0) + 0.5;
      view.lookAt(x, y);
      if (tool === 'air') doDrop(x, y, null); else { act(() => g.dispatch(x, y, pick)); pick = -1; }
      return;
    }
    case 'craft': {
      const c = g.fleet.find(c => c.id === +arg);
      if (!c) return;
      if (c.state !== 'ready') { refuse(`${c.name} isn\u2019t ready yet.`); return; }
      setTool('air', true); craftPick = c.id; audio.cue('select'); tipT = 0; showTip(); refreshCursor(); syncUnits(); return;
    }
    case 'go': return go();
    case 'goNow': closeModal(true); return go(true);
    case 'next': closeModal(true); g.nextDay(); pump(); enterPhase(); audio.cue('paper'); net?.push();
      say(g.plan.rating === 3 ? 'Tomorrow is the big one. Catastrophic. Spend whatever\u2019s left, Captain.' : `Day ${g.day + 1} tomorrow: ${RATINGS[g.plan.rating].name}. Sort the desk and give the tired ones a rest.`, null, 6); return;
    case 'close': closeModal(); return;
    case 'help': openModal('help', ui.helpCard(), 'wide', modal === 'menu' ? 'menu' : null); return;
    case 'quit': openModal('quit', `<h2>Hang up the helmet?</h2><p>This summer\u2019s progress will be lost.</p><div class="actions"><button data-act="close">Keep playing</button><button class="red" data-act="title" id="b-quit2">Abandon</button></div>`, '', 'menu'); return;
    case 'again': audio.cue('click'); progress?.menu(); newRun(); return;
    case 'title': audio.cue('back'); toTitle(); return;
  }
}
document.addEventListener('click', e => {
  const b = e.target.closest?.('button');
  if (!b || b.closest('#labs-panel') || b.classList.contains('labs-open')) return;
  if (b.dataset.tool) { setTool(b.dataset.tool); if (e.detail) b.blur(); return; }
  if (b.dataset.tab) { setTab(b.dataset.tab); return; }
  if (b.dataset.act) {
    if (b.classList.contains('off')) replay(b, 'nope');
    if (e.detail && !b.closest('#card')) b.blur();
    doAct(b.dataset.act, b.dataset.arg);
  }
});

function go(force) {
  const g = game;
  if (g.phase !== 'prep') return;
  if (g.hr) { openHR(true); return; }
  if (!force && g.day === 0 && !g.fleet.length && g.canPay(g.leasePrice('duster'))) {
    openModal('confirm', `<div class="kicker">Before you go</div><h2>No aircraft?</h2><p>Some of this country can\u2019t be reached by truck, and leases cost ${Math.round((T.lateLeaseMul - 1) * 100)}% more once summer starts.</p><div class="actions"><button class="gold" data-act="toAir">Show me aircraft</button><button data-act="goNow" id="b-goNow">Start anyway</button></div>`);
    return;
  }
  const r = g.startDay();
  if (!r.ok) { pump(); if (!g.hr) setTab('crew'); return; }
  if (QUICK) { g.queue = g.queue.slice(0, 1); g.queue[0].at = 0.5; if (g.plan.arson && g.day === 1) g.plan.arsonAt = 1; else g.arsonDone = true; g.quick = true; }
  enterPhase(); pump();
  const p = g.plan, rt = RATINGS[p.rating];
  banner(`Day ${g.day + 1}: ${p.title}`, `${rt.name} fire danger \u00b7 ${p.temp}\u00b0C${g.ban ? ' \u00b7 Total Fire Ban' : ''}`, ['', '#ffe066', '#ffb35c', '#ff7a66'][p.rating]);
  if (g.day > 0 || !prefs.hints) say(line('start'));
  net?.push();
}

// ---------- modals ----------
let modalBack = null, afterHR = false;
function openModal(kind, html, cls = '', back = null) {
  dropInput();
  modal = kind; modalBack = back;
  const c = $('card');
  c.className = `scroll ${cls}`; c.innerHTML = html; c.scrollTop = 0;
  c.setAttribute('aria-label', c.querySelector('h2')?.textContent || kind);
  $('modal').hidden = false;
  body.dataset.modal = kind;
  if (!isTouch && !TRAILER) (c.querySelector('.big, .opt, button'))?.focus({ preventScroll: true });
}
function closeModal(silent) {
  if (!modal) return;
  const was = modal, back = modalBack;
  modal = null; modalBack = null;
  $('modal').hidden = true; $('card').innerHTML = '';
  delete body.dataset.modal;
  if (silent) return;
  audio.cue('back');
  if (back === 'menu') { openMenu(); return; }
  if (was === 'menu') { if (net && link && prefs.online) net.attach(link); last = performance.now(); }
  if (was === 'hrDone' && afterHR) { afterHR = false; go(); }
  if (was === 'hr') afterHR = false;
}
function openMenu() {
  if (modal || (screen !== 'play' && screen !== 'chase')) return;
  net?.pause();
  audio.cue('paper');
  openModal('menu', ui.settingsCard(prefs, true));
}
$('card').addEventListener('input', e => {
  const k = e.target.dataset.set; if (!k) return;
  prefs[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value / 100;
  if (k === 'online' && !prefs.online) net?.stop();
  savePrefs(); applyPrefs();
  if (k === 'sfx') audio.cue('coin', { gap: 0.1 });
});
$('modal').addEventListener('pointerdown', e => { if (e.target === $('modal') && ['help', 'menu', 'settings', 'confirm', 'hr'].includes(modal)) closeModal(); });

function openHR(thenGo = false) {
  if (!game.hr) return;
  afterHR = thenGo;
  audio.cue('paper');
  openModal('hr', ui.hrCard(game), 'memo');
}
function chooseHR(i) {
  const g = game; if (!g.hr) return;
  const inc = HR[g.hr.n], o = inc.opts[i]; if (!o) return;
  const chips = ui.fxChips(g, o.fx), look = CREW[g.vol(g.hr.a).c].look, f = o.fx;
  const r = g.resolveHR(i);
  pump();
  if (!r.ok) return;
  const good = (f.m || 0) + (f.o || 0) + (f.all || 0) * 3 - ((f.f || 0) + (f.fa || 0) * 3) * 0.4 + (f.$ || 0) / 150 + (f.trail || f.recruit || f.pts ? 8 : 0) >= 0;
  audio.cue('stamp'); setTimeout(() => audio.cue(good ? 'good' : 'meh'), 180);
  openModal('hrDone', ui.hrOutcome(look, inc.title, r.text, chips, good), 'memo');
  drawPanel(); syncHud(true);
}
function showReport() {
  body.dataset.phase = 'report';
  $('alert').hidden = true;
  buildTools(); view.ui = {}; showTipFor();
  audio.cue('dayEnd');
  net?.push();
  const g = game;
  const open = () => { if (game === g && g.phase === 'report' && screen === 'play') { if (modal) closeModal(true); openModal('report', ui.reportCard(g)); } };
  if (g.report.clear) banner('All clear!', `Day ${g.day + 1} done`, '#8ff0b0');
  TRAILER ? open() : setTimeout(open, g.report.clear ? 1300 : 500);
}
function showTipFor() { tipT = 0; $('tip').textContent = ''; }
function showOver() {
  body.dataset.phase = 'over';
  $('alert').hidden = true; buildTools(); showTipFor(); view.ui = {};
  const prevBest = record.best;
  record = addResult(record, game);
  if (!QUICK) progress?.finish(game.result.score, record);
  net?.push();
  audio.cue(game.result.won ? 'fanfare' : 'failed');
  const g = game;
  const open = () => {
    if (game !== g) return;
    closeModal(true);
    net?.stop();
    openModal('over', ui.overCard(g, record.best, g.result.score > prevBest), 'wide');
    countUp($('finalScore'), g.result.score);
  };
  if (!g.result.won) banner('Overrun', 'The state coordinator is taking over', '#ff8a70');
  setTimeout(open, TRAILER || QUICK ? 0 : 1600);
}
function countUp(el, to) {
  if (!el || prefs.reduced) return;
  const t0 = performance.now();
  const f = now => { const u = Math.min(1, (now - t0) / (T.countUpSec * 1500)); el.textContent = num(to * (1 - (1 - u) ** 3)); if (u < 1) { audio.cue('tick', { gap: 0.05 }); requestAnimationFrame(f); } };
  requestAnimationFrame(f);
}

// ---------- desk ----------
function buildTabs() {
  $('tabs').innerHTML = ui.tabsFor(game).map(([id, label, ic]) => `<button role="tab" data-tab="${id}" id="tab-${id}" aria-selected="${tab === id}">${icon(ic)}<span>${label}</span><i class="dot" hidden></i></button>`).join('');
}
function setTab(t) {
  tab = t; audio.cue('click');
  if (t === 'crew') game.seenCrew = true;
  body.classList.remove('closed'); $('b-side').setAttribute('aria-expanded', 'true');
  for (const b of $('tabs').children) b.setAttribute('aria-selected', b.dataset.tab === t);
  $('panel').scrollTop = 0; panelKey = '';
  drawPanel(); layout();
}
let panelKey = '';
function drawPanel() {
  if (!game || screen !== 'play') return;
  const g = game, p = $('panel');
  if (g.phase !== 'prep' && g.phase !== 'fire') return;
  let html;
  if (tab === 'units') { buildUnits(); panelKey = ''; }
  else {
    html = tab === 'plan' ? ui.planPanel(g) : tab === 'crew' ? ui.crewPanel(g) : tab === 'air' ? ui.airPanel(g) : ui.matesPanel(g, prefs.online ? net : null, link);
    if (html !== panelKey) {
      // Don't swap DOM out from under a pressed finger.
      if (panelDown && g.phase === 'fire') return;
      const st = p.scrollTop, foc = document.activeElement?.closest?.('#panel [data-act]');
      const fk = foc && [foc.dataset.act, foc.dataset.arg];
      p.innerHTML = html; panelKey = html; p.scrollTop = st;
      if (fk) [...p.querySelectorAll('[data-act]')].find(b => b.dataset.act === fk[0] && b.dataset.arg === fk[1])?.focus({ preventScroll: true });
      for (const c of p.querySelectorAll('canvas[data-craft]')) paintCraft(c, c.dataset.craft);
    }
  }
  if (g.phase === 'prep') {
    const label = g.hr ? `Settle HR matter<small>One decision before the shift</small>` : `${g.day === 0 ? 'Start summer' : `Start day ${g.day + 1}`}<small>${RATINGS[g.plan.rating].name} \u00b7 ${g.plan.title}</small>`;
    if ($('b-go').innerHTML !== label) $('b-go').innerHTML = label;
    $('b-go').className = `big ${g.hr ? 'gold' : 'red'}`;
  }
  const u = $('tool-undo'); if (u) u.classList.toggle('off', !g.undo.length);
}
let panelDown = false;
$('panel').addEventListener('pointerdown', () => { panelDown = true; });
addEventListener('pointerup', () => setTimeout(() => { panelDown = false; }, 0));
addEventListener('pointercancel', () => { panelDown = false; });
$('b-go').dataset.act = 'go';

function paintCraft(c, kind, tint) {
  const g = c.getContext('2d'), sp = kind === 'truck' ? truckSprite(tint) : craftSprite(kind, tint);
  g.clearRect(0, 0, c.width, c.height);
  const s = (c.width * (kind === 'heli' ? 0.95 : 0.8)) / Math.max(sp.w, sp.h);
  g.save(); g.translate(c.width / 2, c.height / 2); g.rotate(-Math.PI / 4 + (kind === 'truck' ? Math.PI / 4 : 0)); g.scale(s, s);
  g.drawImage(sp.c, -sp.w / 2, -sp.h / 2, sp.w, sp.h);
  if (kind === 'heli') { g.strokeStyle = '#333'; g.lineWidth = 3; g.beginPath(); g.moveTo(-17, -20); g.lineTo(23, 20); g.moveTo(23, -20); g.lineTo(-17, 20); g.stroke(); }
  g.restore();
}
let unitKey = '', jobKey = '';
function syncJobs() {
  const el = $('jobs'); if (!el || panelDown) return;
  const jobs = game.liveIncidents().slice(0, 6);
  const crewed = j => game.tankers.some(t => t.goal && t.state !== 'return' && game.usable(t) && Math.hypot(t.goal.x - j.mx, t.goal.y - j.my) < 7);
  const key = jobs.map(j => `${j.id}${crewed(j) ? 'c' : ''}${Math.min(3, j.mine >> 4)}`).join();
  if (key === jobKey && el.childNodes.length) return;
  jobKey = key;
  el.innerHTML = jobs.length ? jobs.map(j => `<button class="job" data-act="job" data-arg="${j.id}">${icon('flame')}<span>${esc(near({ x: j.mx, y: j.my }))}<small>${esc(j.cause)}</small></span><em>${crewed(j) ? 'Crew on it' : 'Send crew'}</em></button>`).join('')
    : `<p class="note">${game.queue.length ? 'Quiet for now. Keep an ear on the radio.' : 'Nothing burning in the shire.'}</p>`;
}
function buildUnits() {
  const g = game, p = $('panel');
  const key = g.tankers.map(t => t.id + ':' + t.vol + (t.state === 'off')).join() + '|' + g.fleet.map(a => a.id).join();
  if (key !== unitKey || !p.querySelector('.units')) {
    unitKey = key;
    let h = `<div class="units"><h3>Trucks<small id="fireCount"></small></h3>`;
    for (const t of g.tankers) {
      if (t.state === 'off') continue;
      const v = g.vol(t.vol);
      h += `<button class="unit" data-act="unit" data-arg="${t.id}"><span class="pic">${t.guest ? `<canvas width="88" height="88" data-tint="${t.guest.color}"></canvas>` : portrait(CREW[v.c].look, v.morale / 100)}</span><b>${esc(callOf(t))}</b><span class="st"></span><span class="bar"><u></u></span></button>`;
    }
    h += `<h3>Aircraft</h3>`;
    if (!g.fleet.length) h += `<p class="note">Nothing on the strip. Lease a water bomber between shifts.</p>`;
    for (const a of g.fleet) h += `<button class="unit" data-act="craft" data-arg="${a.id}"><span class="pic"><canvas width="88" height="88" data-craft="${a.kind}"></canvas></span><b>${a.name}</b><span class="st"></span><span class="bar"><u></u></span></button>`;
    h += `<h3>Incidents</h3><div id="jobs"></div>`;
    p.innerHTML = h + '</div>'; jobKey = '';
    for (const c of p.querySelectorAll('canvas')) c.dataset.tint ? paintCraft(c, 'truck', c.dataset.tint) : paintCraft(c, c.dataset.craft);
  }
  syncUnits();
}
const TST = { idle: 'Ready', drive: 'Rolling', work: 'On scene', toWater: 'To refill', refill: 'Refilling', return: 'Heading in', away: 'Lent out' };
function setUnit(el, st, frac, cls, on) {
  if (!el) return;
  const s = el.querySelector('.st'); if (s.textContent !== st) s.textContent = st;
  el.querySelector('u').style.width = `${Math.round(clamp(frac, 0, 1) * 100)}%`;
  const c = `unit ${cls}`; if (el.className !== c) el.className = c;
  el.setAttribute('aria-pressed', on);
}
function syncUnits() {
  if (tab !== 'units' || game.phase !== 'fire') return;
  syncJobs();
  const p = $('panel'), n = game.liveIncidents().length;
  const fc = $('fireCount'); if (fc) fc.textContent = n ? `${n} fire${n > 1 ? 's' : ''} going` : 'All quiet';
  for (const t of game.tankers) {
    const st = t.state === 'work' && t.spray.length ? 'Hosing' : t.state === 'work' && t.post ? 'On guard' : t.state === 'away' ? `Away ${Math.ceil(t.away)}s` : TST[t.state];
    setUnit(p.querySelector(`[data-act=unit][data-arg="${t.id}"]`), st, t.state === 'away' ? 1 - t.away / T.aidSec : t.water, t.state === 'idle' || t.state === 'return' ? 'ok' : t.state === 'away' ? 'wait' : 'busy', pick === t.id);
  }
  for (const a of game.fleet) {
    const st = a.state === 'ready' ? 'Ready' : a.state === 'reload' ? `${Math.ceil(a.t)}s` : 'Flying';
    setUnit(p.querySelector(`[data-act=craft][data-arg="${a.id}"]`), st, a.state === 'ready' ? 1 : a.state === 'reload' ? 1 - a.t / a.reload : 0, a.state === 'ready' ? 'ok' : 'wait', craftPick === a.id);
  }
}

// ---------- top bar ----------
$('gauge').innerHTML = ui.gaugeSvg();
const setText = (id, s) => { const el = $(id); if (el.textContent !== s) el.textContent = s; };
let needle = 0;
function syncHud(now) {
  const g = game; if (!g || screen !== 'play') return;
  const p = g.plan, fire = g.phase === 'fire';
  setText('dayLabel', fire ? `Day ${g.day + 1} of ${T.days}` : g.day === 0 ? 'Off-season' : `Before day ${g.day + 1}`);
  if (fire) {
    const left = Math.max(0, Math.ceil((g.overtime ? T.daySec + T.overtimeSec : T.daySec) - g.time));
    const mins = 10 * 60 + Math.floor((Math.min(g.time, T.daySec) / T.daySec) * 8 * 60);
    setText('dayText', hold ? 'Held' : g.overtime ? `Dusk ${left}s` : `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60 - (mins % 10)).padStart(2, '0')}`);
    $('dayBar').firstChild.style.width = `${clamp(g.time / T.daySec, 0, 1) * 100}%`;
  } else { setText('dayText', g.phase === 'prep' ? 'Planning' : 'Stumps'); $('dayBar').firstChild.style.width = '0'; }
  const rt = RATINGS[p.rating];
  setText('ratingText', rt.name);
  $('gNeedle').style.transform = `rotate(${22.5 + p.rating * 45}deg)`;
  $('c-rating').style.background = `linear-gradient(90deg, ${rt.color}55, #fff4dc 70%)`;
  const w = g.fire.wind, warn = fire && g.warned && !g.changed;
  $('c-wind').classList.toggle('warn', warn);
  setText('windLabel', warn ? `Change in ${Math.ceil(p.next.at - g.time)}s` : !fire && p.next && g.phase === 'prep' ? `Later ${windName(p.next.angle)}` : 'Wind');
  setText('windText', `${windName(w.angle)}${warn ? `\u2192${windName(p.next.angle)}` : ` ${Math.round(10 + w.str * 45)}`}`);
  const target = (w.angle * 180) / Math.PI;
  needle += ((((target - needle) % 360) + 540) % 360) - 180;
  $('needle').style.transform = `rotate(${needle}deg)`;
  setText('homes', `${g.standing}/${g.mine.length}`);
  if (now) { if (Math.abs(shown.cash - g.budget) > 0 && g.phase !== 'fire') replay($('c-cash'), 'bump'); }
  $('c-cash').classList.toggle('low', g.budget < 800);
  $('b-hold').setAttribute('aria-pressed', hold);
  $('b-ff').setAttribute('aria-pressed', ff);
  // alerts, counters, tab dots
  const al = fire && g.alert && !g.alert.active;
  $('alert').hidden = !al;
  body.classList.toggle('alerting', !!al);
  if (al) $('alertBar').style.width = `${(g.alert.t / T.alertSec) * 100}%`;
  const cnt = (id, s) => { const c = document.querySelector(`#tool-${id} .cnt`); if (c && c.textContent !== s) c.textContent = s; };
  if (fire) {
    cnt('crew', String(g.tankers.filter(t => t.state === 'idle' || t.state === 'return').length));
    cnt('air', `${g.fleet.filter(a => a.state === 'ready').length}/${g.fleet.length}`);
  }
  const dot = (id, s) => { const d = document.querySelector(`#tab-${id} .dot`); if (d) { d.hidden = !s; d.textContent = s; } };
  dot('plan', g.hr ? '!' : '');
  dot('mates', fire ? String(g.sides.filter(s => s.ask > 0 || s.joint).length || '') : String(g.sides.filter(s => s.live).length || ''));
  dot('crew', g.phase === 'prep' && g.tankers.some(t => !t.vol) ? '!' : '');
  const d = body.dataset;
  d.cash = g.budget; d.score = g.score; d.day = g.day; d.homes = g.standing; d.fleet = g.fleet.length; d.tool = tool;
  d.fires = fire ? g.liveIncidents().length : 0; d.peers = g.sides.filter(s => s.live).length; d.live = !!net?.live;
  d.aid = g.stats.aid; d.aidin = g.stats.aidIn; d.breaks = g.stats.breaks; d.hr = g.hr ? 1 : 0; d.alert = al ? 1 : 0;
  d.joint = g.sides.some(s => s.joint) ? 1 : 0; d.busy = g.tankers.filter(t => t.state === 'drive' || t.state === 'work').length;
  showTip();
}
function rollNumbers(dt) {
  for (const [k, v, f] of [['cash', game.budget, money], ['score', game.score, num]]) {
    const d = v - shown[k];
    shown[k] = Math.abs(d) < 1 || prefs.reduced ? v : shown[k] + d * Math.min(1, dt * 9) + Math.sign(d);
    if (Math.sign(v - shown[k]) !== Math.sign(d)) shown[k] = v;
    setText(k, f(shown[k]));
  }
}

// ---------- chase ----------
const stick = { id: null, v: [0, 0], cx: 0, cy: 0 };
const touchBtn = { boost: false, drift: false };
function startChase() {
  if (!game.alert || game.alert.active || screen !== 'play') return;
  const a = game.beginChase();
  dropInput();
  chase = new Chase({ seed: (game.seed + game.day * 977) >>> 0, stars: a.stars, assist: prefs.assist });
  chaseEnd = null; cacc = 0;
  const s = SUSPECTS[a.suspect];
  cview.start(chase, s);
  cview.say(s.alias.toUpperCase(), s.car, `Wanted for ${s.charge}`);
  $('alert').hidden = true; $('banner').innerHTML = '';
  $('touch').hidden = !isTouch; $('chaseKeys').hidden = isTouch; $('chaseKeys').classList.remove('gone');
  $('b-bail').hidden = false;
  cview.touch = isTouch;
  setScreen('chase');
  audio.cue('alert'); audio.music('chase', 1);
  net?.push();
}
function chaseInput() {
  const i = chase.input;
  let x = 0, y = 0;
  for (const k of keys) { const m = MOVE[k]; if (m) { if (m[0]) x = m[0]; if (m[1]) y = m[1]; } } // newest wins
  i.x = x; i.gas = y < 0 ? 1 : 0; i.brake = y > 0 ? 1 : 0;
  i.drift = keys.has('Space') || touchBtn.drift;
  i.boost = keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyN') || touchBtn.boost;
  if (isTouch && !keys.size) { i.dir = stick.v; i.auto = true; } else { i.dir = null; i.auto = false; }
}
const CHASE_SFX = { ram: e => ['ram', { n: e.pit ? 1 : 0 }], crash: e => ['crash', { vol: clamp(e.v / 400, 0.3, 1) * (e.far ? 0.3 : 1), gap: 0.15 }], smash: e => ['smash', { kind: e.kind, vol: e.mine ? 1 : 0.3 }],
  near: () => ['near'], pickup: () => ['pickup'], star: () => ['star'], boost: () => ['boost', { gap: 0.5 }], caught: () => ['ram', { n: 1 }], surge: () => ['boost', { vol: 0.4, pitch: 0.7 }] };
function stepChase(dt, auto) {
  cacc += dt;
  let n = 0;
  while (cacc >= T.chase.stepSec && n++ < 6) {
    cacc -= T.chase.stepSec;
    if (auto) autopilot(chase); else chaseInput();
    if (QUICK && chase.state === 'run' && chase.time > 2.5) forceCatch();
    chase.step();
    for (const e of chase.events) { cview.onEvent(e); const s = CHASE_SFX[e.type]; if (s) audio.cue(...s(e)); if (e.type === 'ram' && isTouch && navigator.vibrate && prefs.shake > 0) try { navigator.vibrate(30); } catch { } }
    chase.events.length = 0;
  }
  if (n >= 6) cacc = 0;
  cview.update(dt);
  if (isTouch) $('t-boost').lastChild.style.height = `${chase.boost * 100}%`;
  if (chase.time > 8) $('chaseKeys').classList.add('gone');
  body.dataset.bust = Math.round(chase.bust * 100);
  if (chase.state !== 'run' && !chaseEnd) finishChase();
  if (chaseEnd && !chaseEnd.shown) { chaseEnd.t += dt; if (chaseEnd.t > (chase.state === 'caught' ? 1.5 : 0.8)) showPassed(); }
}
function forceCatch() { chase.bust = 1; chase.state = 'caught'; chase.emit('caught', { x: chase.s.x, y: chase.s.y }); }
function finishChase() {
  const caught = chase.state === 'caught';
  chaseEnd = { t: 0, shown: false, ready: false };
  chaseEnd.res = game.endChase({ caught, stars: chase.stars, timeLeft: chase.left });
  $('b-bail').hidden = true; $('touch').hidden = true; $('chaseKeys').hidden = true;
  dropInput();
}
function showPassed() {
  chaseEnd.shown = true;
  cview.hideHud = true;
  const el = $('passed'), res = chaseEnd.res;
  el.className = res.caught ? '' : 'fail';
  el.innerHTML = ui.passedCard(res, chase, chase.why || '');
  el.hidden = false;
  body.dataset.modal = 'passed';
  audio.music(null); audio.cue(res.caught ? 'passed' : 'failed');
  const end = chaseEnd;
  $('b-after').onclick = () => leaveChase();
  if (TRAILER) return;
  setTimeout(() => { end.ready = true; if (!isTouch) $('b-after')?.focus({ preventScroll: true }); }, 700);
}
function leaveChase() {
  if (!chaseEnd) return;
  const caught = chaseEnd.res.caught;
  $('passed').hidden = true; $('passed').innerHTML = ''; delete body.dataset.modal; delete body.dataset.bust;
  chase = null;
  setScreen('play');
  pump();
  chaseEnd = null;
  unitKey = ''; drawPanel(); syncHud(true);
  say(caught ? 'Suspect in custody and the bounty\u2019s in the bank. Now, back to work.' : 'They got away and left two fires behind them. Move!', null, 5);
  net?.push();
}
$('b-bail').onclick = () => { if (chase && chase.state === 'run') { chase.state = 'lost'; chase.why = 'You called off the pursuit.'; finishChase(); } };

function drawStick() { const i = $('stick').firstChild; i.style.transform = `translate(${stick.v[0] * 46}px, ${stick.v[1] * 46}px)`; $('t-boost').classList.toggle('on', touchBtn.boost); $('t-drift').classList.toggle('on', touchBtn.drift); }
function moveStick(e) {
  let x = (e.clientX - stick.cx) / 55, y = (e.clientY - stick.cy) / 55;
  const m = Math.hypot(x, y);
  if (m < T.chase.stickDead) { stick.v = [0, 0]; }
  else { const k = Math.min(1, (m - T.chase.stickDead) / (1 - T.chase.stickDead)); const c = 0.35 + 0.65 * k ** (T.chase.stickCurve * 0.6); stick.v = [(x / m) * c, (y / m) * c]; }
  drawStick();
}
$('stick').addEventListener('pointerdown', e => {
  e.preventDefault(); stick.id = e.pointerId; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { }
  const r = e.currentTarget.getBoundingClientRect(); stick.cx = r.left + r.width / 2; stick.cy = r.top + r.height / 2; moveStick(e);
});
$('stick').addEventListener('pointermove', e => { if (e.pointerId === stick.id) moveStick(e); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) $('stick').addEventListener(ev, e => { if (e.pointerId === stick.id) { stick.id = null; stick.v = [0, 0]; drawStick(); } });
for (const b of ['boost', 'drift']) {
  const el = $(`t-${b}`);
  el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch { } touchBtn[b] = true; drawStick(); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, () => { touchBtn[b] = false; drawStick(); });
}

// ---------- wiring ----------
$('b-play').onclick = () => { audio.cue('dayStart'); newRun(); };
$('b-help').onclick = () => { audio.cue('paper'); openModal('help', ui.helpCard(), 'wide'); };
$('b-settings').onclick = () => { audio.cue('paper'); openModal('settings', ui.settingsCard(prefs, false)); };
$('b-menu').onclick = openMenu;
$('b-mute').onclick = toggleMute;
$('b-hold').onclick = e => { toggleHold(); e.currentTarget.blur(); };
$('b-ff').onclick = e => { toggleFF(); e.currentTarget.blur(); };
$('alert').onclick = startChase;
$('z-in').onclick = () => view.zoomAt(view.ox, view.oy, 1.3);
$('z-out').onclick = () => view.zoomAt(view.ox, view.oy, 1 / 1.3);
$('b-side').onclick = () => { const c = body.classList.toggle('closed'); $('b-side').setAttribute('aria-expanded', !c); audio.cue('click'); layout(); };

function drawTitle() {
  $('diffs').innerHTML = DIFFICULTY.map((d, i) => `<button role="radio" aria-checked="${prefs.diff === i}" data-d="${i}">${d.name}</button>`).join('');
  $('diffNote').textContent = DIFFICULTY[prefs.diff].note;
  $('career').innerHTML = record.summers ? `<div>${esc(RECORD.describe(record))}</div>${ui.medalsHtml(record.medals)}` : '';
}
$('diffs').onclick = e => { const b = e.target.closest('[data-d]'); if (!b) return; prefs.diff = +b.dataset.d; savePrefs(); audio.cue('select'); drawTitle(); };

// ---------- frame ----------
function frame(dt) {
  if (screen === 'chase' && chase) {
    if (!modal) stepChase(dt, app.autoChase);
    if (chase) {
      cview.draw();
      const sp = Math.abs(chase.p.speed) / T.chase.boostSpeed;
      audio.ambience({ fire: 0, wind: 0, engine: chaseEnd?.shown || modal ? -1 : clamp(sp, 0, 0.99), siren: chase.state === 'run' && !modal ? 1 : 0, skid: chase.p.drifting && !modal ? 1 : 0 });
    }
    net?.update(dt);
    return;
  }
  // keyboard cursor
  if (screen === 'play' && !modal && keys.size) {
    let x = 0, y = 0; for (const k of keys) { x += MOVE[k][0]; y += MOVE[k][1]; }
    const sp = T.keyCursorCellsPerSec * (isDraw() && stroke ? 0.6 : 1) * dt / Math.max(0.6, view.cam.z / view.baseZoom());
    cursor = [clamp(cursor[0] + Math.sign(x) * sp, 0.5, W - 0.5), clamp(cursor[1] + Math.sign(y) * sp, 0.5, H - 0.5)];
    if (stroke) extendStroke(...cursor);
    const [sx, sy] = view.toScreen(...cursor);
    if (sx < 60 || sy < view.inset.t + 40 || sx > innerWidth - view.inset.r - 60 || sy > innerHeight - view.inset.b - 40) view.lookAt(...cursor);
    refreshCursor();
  }
  let rate = 0;
  if (screen === 'title') rate = 1;
  else if (game.phase === 'fire' && !modal && !hold) rate = (ff ? 2.5 : 1) * prefs.speed * (QUICK ? 3 : 1) * (app.rate ?? 1);
  if (app.rate !== undefined && screen === 'play') rate = app.rate;
  acc += dt * rate;
  let n = 0;
  while (acc >= T.stepSec && n++ < T.maxCatchUpSteps) {
    acc -= T.stepSec;
    if (screen === 'title') {
      botStep(game, botMem, { skill: 0.35, chase: false });
      game.step();
      for (const e of game.events) if (e.type === 'drop' || e.type === 'ground') view.onEvent(e);
      game.events.length = 0;
      if (game.phase !== 'fire' || game.time > 75) { game.phase = 'fire'; game.today ||= { score: 0, lost: 0, contained: 0, quick: 0 }; attractReset(); }
    } else {
      if (app.auto) botStep(game, botMem, app.auto);
      game.step();
      if (QUICK && game.quick && game.phase === 'fire' && game.time > 4 && !game.alert) { for (const i of [...game.fire.burning]) { const inc = game.incidents[game.fire.owner[i]]; if (inc) inc.fought = true; game.fire.douse(i, 99); } game.time = Math.max(game.time, 11); for (const s of game.sides) s.aiNext = 99; }
    }
  }
  if (n >= T.maxCatchUpSteps) acc = 0;

  if (screen === 'title') {
    const t = view.time * 0.05;
    view.freeCam = true;
    const z = Math.max(innerWidth / (W * C), innerHeight / (H * C)) * 1.25;
    view.cam = { z, x: W * C * (0.42 + Math.sin(t) * 0.12), y: H * C * (0.5 + Math.cos(t * 0.8) * 0.1) };
    const hw = innerWidth / 2 / z, hh = innerHeight / 2 / z;
    view.cam.x = clamp(view.cam.x, hw, W * C - hw); view.cam.y = clamp(view.cam.y, hh, H * C - hh);
    audio.music('prep', 0.2); audio.ambience({ fire: 0.08, wind: 0.3, engine: -1, siren: 0, skid: 0 });
  } else {
    pump();
    net?.update(dt);
    rollNumbers(dt);
    if (radioT > 0 && (radioT -= dt) <= 0) $('radio').classList.add('idle');
    if (tipT > 0 && (tipT -= dt) <= 0) showTip();
    if ((hudT -= dt) <= 0) {
      hudT = 0.2; syncHud(false);
      if (game.phase === 'fire') { if (tab === 'units') buildUnits(); else if (Math.random() < 0.4 || TRAILER) drawPanel(); if (tool === 'air' || tool === 'crew') refreshCursor(); }
      const burning = game.phase === 'fire' ? game.fire.burning.length : 0;
      audio.music(game.phase === 'fire' ? 'fire' : 'prep', clamp(0.25 + burning / 120 + game.plan.rating * 0.12, 0, 1));
      audio.ambience({ fire: modal ? 0 : clamp(burning / 150, 0, 1) * 0.8, wind: game.fire.wind.str * (game.phase === 'fire' ? 0.8 : 0.3), engine: -1, siren: 0, skid: 0 });
    }
    if (game.phase === 'fire' && !hold && !modal) {
      idleT += dt;
      const idle = game.tankers.some(t => t.state === 'idle'), jobs = game.liveIncidents();
      if (idleT > T.hintIdleSec && idle && jobs.length && !game.tankers.some(t => t.state === 'drive' || t.state === 'work')) { idleT = -10; if (prefs.hints) say(`Trucks are sitting in the shed while ${near({ x: jobs[0].mx, y: jobs[0].my })} burns. ${isTouch ? 'Tap' : 'Click'} the flames!`); }
      if (game.time > 20 && game.readyCraft() && jobs.some(j => j.mine > 25)) hint('air2', `That fire\u2019s growing. Call in an air drop (${isTouch ? 'Air drop button' : 'press 2'}).`);
    }
  }
  view.update(modal === 'menu' ? 0 : dt);
  view.draw(rate > 0 || hold ? clamp(acc / T.stepSec, 0, 1) : 1);
}
function attractReset() {
  const g = game;
  g.fire.overnight(); g.fire.scar.fill(0); g.fire.fuel.fill(1);
  for (const h of g.homes) { h.hp = 1; h.lost = false; }
  g.stats.lost = 0; g.tankers = g.tankers.filter(t => !t.guest); g.visitors = [];
  for (const v of g.crew) { v.fatigue = 0; v.morale = 80; v.quit = false; }
  g.budget = 30000; g.phase = 'prep'; g.enterPrep();
  startAttractDay();
}

let last = performance.now(), slowT = 0, frames = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const raw = (now - last) / 1000; last = now;
  if (document.hidden) return;
  // Shed pixels and smoke if this device is struggling.
  if (!view.low && raw < 0.5) { slowT += raw; frames++; if (slowT > 4) { if (frames / slowT < 28) { view.low = true; layout(); } slowT = frames = 0; } }
  frame(Math.min(raw, 0.1));
}

function onHide() {
  dropInput();
  if ((screen === 'play' || screen === 'chase') && !modal && $('passed').hidden && game.phase !== 'over' && game.phase !== 'report') openMenu();
  net?.pause();
}
if (!TRAILER) {
  document.addEventListener('visibilitychange', () => { if (document.hidden) onHide(); else { last = performance.now(); if (link && net && prefs.online && modal !== 'menu' && game.phase !== 'over') net.resume(); } });
  addEventListener('pagehide', onHide);
  addEventListener('pageshow', () => { last = performance.now(); });
}
addEventListener('resize', () => { layout(); if (screen === 'play') view.fit(true); });

// ---------- start ----------
Object.defineProperties(app, Object.getOwnPropertyDescriptors({
  get game() { return game; }, get chase() { return chase; }, get link() { return link; }, get net() { return net; }, get screen() { return screen; }, get modal() { return modal; },
  view, cview, prefs, newRun, startChase, leaveChase, doAct, setTool, setTab, openHR, chooseHR, openModal, closeModal, enterPhase, pump, say, banner, frame, layout, syncHud, handle, showPassed, finishChase, forceCatch,
  setCursor(c) { view.ui.hover = !!c; if (c) { cursor = c; refreshCursor(); } else view.ui.cursor = null; },
  act, audio,
}));
applyPrefs();
drawTitle();
$('radio').classList.add('idle');
const fontsReady = Promise.race([Promise.all(['20px Alfa', '800 20px Barlow', 'italic 800 20px Condensed', '20px Script'].map(f => document.fonts.load(f).catch(() => 0))), new Promise(r => setTimeout(r, 1500))]);

if (TRAILER) {
  body.classList.add('trailer');
  prefs.hints = false;
  fontsReady.then(() => import('./trailer.js')).then(m => m.direct(app));
} else {
  setScreen('title');
  fontsReady.then(() => {
    if (!game) { attract(); layout(); }
    last = performance.now();
    body.dataset.ready = '1';
    requestAnimationFrame(loop);
    // Online comes after the first frame and never blocks play.
    import('../../progress.js').then(({ createProgress }) => {
      progress = createProgress('fire-season', RECORD);
      record = { ...progress.data }; drawTitle();
      if (screen !== 'title' && !QUICK) progress.start(BOARD);
      progress.mount({
        hosts: [$('labsHost')], boards: { [BOARD]: 'Best summer \u00b7 points' }, describe: RECORD.describe,
        apply(d) { record = { ...d }; drawTitle(); },
        ready(client) {
          net = new Net(client, s => { body.dataset.live = net?.live ?? false; if (s !== 'view' || tab === 'mates' || tab === 'plan') { if (game && screen === 'play' && game.phase === 'prep') drawPanel(); } });
          if (link && prefs.online && screen !== 'title' && modal !== 'menu' && game.phase !== 'over') net.attach(link);
        },
      });
    }).catch(() => { });
  });
}
