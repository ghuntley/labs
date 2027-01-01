// Boot, screens and the frame loop.
import { T, F, STEP_S } from './tuning.js';
import { Game, blankInput, bits } from './sim.js';
import { View, QUALITY } from './gfx/view.js';
import { Pilot, Angler } from './bot.js';
import { Input } from './input.js';
import { Hud, $, goalFor, EMOTES } from './hud.js';
import { Sound } from './audio.js';
import { Link } from './net.js';
import { buildSettings, buildHelp, buildShop, buildLog, loadPrefs, SHOP_TABS, LOG_TABS, tabHas, found } from './ui.js';
import { blankSave, validSave, cloneSave, hasProgress } from './save.js';
import { KEEPER, GUNS, ZONES, UPGRADES, SPECIES, LOG } from './content.js';
import { isFoe } from './foes.js';
import { clamp, wrap, fmt, DEG, damp } from './util.js';
import * as I from './island.js';
import { titleCam, shopCam, attract } from './cine.js';

const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer'), QUICK = params.has('quick'), DEBUG = params.has('debug') || QUICK;
const PREFS = 'html-fishgame.prefs-v1';
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const prefs = loadPrefs(TRAILER ? null : store.get(PREFS));
if (TRAILER) Object.assign(prefs, { shake: 1, flash: 1, motion: 1 });

let view, input, hud, sound, link;
let game = null, npcs = [], pilot = null, screen = 'loading', mode = 'live', runs = 0;
let last = performance.now(), acc = 0, clock = 0, assisted = false, ended = false, wonT = 0, snap = true, redraw = true;
let progress = { data: blankSave(), checkpoint(d) { this.data = cloneSave(d); }, start() {}, finish(s, d) { if (d) this.data = cloneSave(d); }, hold() {}, menu() {} };

// ------------------------------------------------------------------ screens
const ALL = ['title', 'hud', 'shop', 'log', 'pausemenu', 'results'];
const SCREENS = { title: ['title'], play: ['hud'], paused: ['hud', 'pausemenu'], shop: ['shop'], log: ['log'], results: ['results'] };
function show(s) {
  screen = s; document.body.dataset.screen = s;
  for (const id of ALL) $(id).hidden = !SCREENS[s]?.includes(id);
  input.clear(); game?.clearInput();
  if (s !== 'play') input.unlock();
  syncTouch(); redraw = true;
}
function focusFirst(id) { if (input.device !== 'touch') $(id).querySelector('button.primary:not([hidden]), button:not([hidden])')?.focus({ preventScroll: true }); else document.activeElement?.blur?.(); }
function syncTouch() {
  const t = input.device === 'touch';
  document.body.classList.toggle('touch', t); document.body.dataset.device = input.device;
  $('touch').hidden = !(t && screen === 'play');
  if (hud) hud.opts.touch = t;
}
function paintKeys() {
  for (const k of document.querySelectorAll('kbd[data-k]')) k.textContent = input.label(k.dataset.k);
  const list = input.device === 'touch' ? [] : [['move', 'move'], ['look', 'look'], ['fire', 'cast / fire'], ['dash', 'dodge'], ['use', 'interact'], ['swap', 'rod / gun']];
  $('keys').replaceChildren(...list.map(([a, t]) => { const s = document.createElement('span'), k = document.createElement('kbd'); k.textContent = input.label(a); s.append(k, t); return s; }));
}

// ------------------------------------------------------------------ prefs
const isAssisted = () => prefs.god || prefs.tough < 1 || prefs.speed < 1;
function gameOpts() {
  const soft = input.device !== 'keys';
  return {
    god: prefs.god || QUICK, dmgTakenK: prefs.tough, assistReel: prefs.assistReel, autoFire: prefs.autoFire, autoDraw: prefs.autoDraw,
    assist: !prefs.assist ? 'off' : soft ? 'soft' : 'mouse', holdFire: prefs.holdFire || input.device === 'touch', quick: QUICK,
  };
}
function applyPrefs(k) {
  sound.apply();
  Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion, fov: prefs.fov });
  Object.assign(hud.opts, { hints: prefs.hints, captions: prefs.captions, numbers: prefs.numbers });
  document.documentElement.style.setProperty('--u', prefs.text);
  document.body.classList.toggle('calm', prefs.motion < 0.3);
  if (game && inRun()) {
    Object.assign(game.o, gameOpts());
    if (isAssisted()) assisted = true;
    if (k === 'locals') syncLocals();
  }
  paintKeys(); redraw = true;
  if (k) store.set(PREFS, prefs);
}
const inRun = () => ['play', 'paused', 'shop', 'log'].includes(screen);

function pickQuality() {
  const q = params.get('q') || (TRAILER ? 'high' : prefs.quality);
  if (QUALITY[q]) return q;
  let name = '';
  try { const gl = document.createElement('canvas').getContext('webgl2'); const ext = gl?.getExtension('WEBGL_debug_renderer_info'); name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : ''; gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* unknown */ }
  if (/swiftshader|llvmpipe|software/i.test(name)) return 'low';
  if (matchMedia('(pointer: coarse)').matches) return (navigator.hardwareConcurrency || 4) >= 6 && (navigator.deviceMemory || 4) >= 4 ? 'medium' : 'low';
  return 'high';
}

// ------------------------------------------------------------------ persistence
const describe = d => `${fmt(d.c)} coins · ${bits(d.k)}/5 champions · ${found(d)}/${LOG.length} species${d.r ? ` · best haul ${fmt(d.r)}` : ''}`;
function record() {
  if (!game || QUICK || !runs) return null;
  // coins dropped on the sand come home when the session is saved
  const d = cloneSave(game.save);
  for (const p of game.drops) if (p.kind === 'purse') d.c = Math.min(d.e, d.c + p.n);
  if (!assisted) d.r = Math.max(d.r, game.stats.score);
  return validSave(d) ? d : null;
}
function checkpoint() { if (!game) return; game.dirty = false; const d = record(); if (d && (hasProgress(d) || hasProgress(progress.data))) progress.checkpoint(d); }
function paintTitle() {
  const d = progress.data, cont = hasProgress(d);
  $('playlabel').textContent = cont ? 'Keep fishing' : 'Go fishing';
  $('record').textContent = cont ? describe(d) : '';
}
const sentence = s => (/[.!?…]$/.test(s) ? s : s + '.');
const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// ------------------------------------------------------------------ flow
function syncLocals() {
  const want = game && inRun() && prefs.locals && !game.live && !QUICK ? 2 : 0;
  while (npcs.length > want) npcs.pop().remove();
  while (npcs.length < want) npcs.push(new Angler(game, npcs.length, { seed: runs }));
}
function toTitle() {
  link?.leave(); pilot = null; ended = false;
  ({ game, npcs, pilot } = attract());
  view.clear(); snap = true; clock = 0;
  show('title'); paintTitle(); focusFirst('title');
  progress.menu(); sound.setMode('calm'); sound.setLevel(0.8);
}

function quickSave() { const s = blankSave(); s.u = [4, 5, 4, 6, 5, 6]; s.g = 31; s.w = 4; s.k = 7; s.c = s.e = 20000; s.z = [8, 8, 8, 8, 8]; return s; }

function start(m) {
  mode = m; runs++; document.body.dataset.runs = runs;
  link.leave(); npcs = []; pilot = null;
  const save = QUICK ? quickSave() : cloneSave(progress.data);
  // spread live anglers along the beach
  const off = QUICK ? 0 : ((Math.random() * 5) | 0) - 2;
  const at = { x: I.SPAWN.x + off * 1.6, z: I.SPAWN.z - Math.abs(off) * 0.3, yaw: I.SPAWN.yaw };
  game = new Game({ seed: QUICK ? runs : (Date.now() % 100000) + runs, save, at, ...gameOpts() });
  if (QUICK) {
    // accelerated test session: one calm catch, one fight, a purchase, then the legend
    game.force = [{ id: 'angler', hostile: false }, { id: 'coela', hostile: true }];
    game.o.noTide = true;
    pilot = new Pilot({ skill: 1, shop: false, charge: 0.5, react: 0.1, home: { x: at.x, z: at.z } });
    quickStage = 0;
  }
  assisted = isAssisted(); ended = false; wonT = 0; acc = 0; fightHold = 0;
  hud.reset(); view.clear(); snap = true;
  progress.start('haul-v1');
  show('play'); syncLocals();
  last = performance.now();
  if (mode === 'live') link.attach(game);
  sound.setLevel(1); sound.setMode('calm');
  hud.banner(hasProgress(save) ? 'Welcome back' : 'Welcome to the cove', hasProgress(save) ? ZONES[game.tier].name : 'Gone fishing', goalFor(game).text, '', 3);
  draw(0, 0);
  input.lock();
}
let quickStage = 0, fightHold = 0;
function quickStep() {
  const g = game;
  for (const f of g.fish) if (f.big && isFoe(f)) { if (f.age < 8) f.hp = Math.max(f.hp, f.maxHp * 0.5); else if (!f.trimmed) { f.trimmed = true; f.hp = f.maxHp * 0.05; } }
  if (quickStage === 0 && g.stats.kills >= 1 && !g.fighting) {
    quickStage = 1; g.save.u[0] = 3; g.refresh();
    const [x, z] = I.shopPt(0, 3.4); Object.assign(g.p, { x, z, y: I.ground(x, z) }); g.press('use');
  } else if (quickStage === 2) {
    quickStage = 3; Object.assign(g.p, { x: I.SPAWN.x, z: I.SPAWN.z, y: I.ground(I.SPAWN.x, I.SPAWN.z), yaw: 0 });
    g.buyLure(6); pilot.o.charge = 1;
  }
}

function pause() {
  if (screen !== 'play') return;
  const shared = !!game.live;
  link.leave(); checkpoint();
  $('pausenote').textContent = sentence(goalFor(game).text) + (shared ? ' The others keep fishing. Resume to rejoin them.' : '');
  $('quitsub').textContent = `${fmt(game.stats.score)} coins earned this session`;
  show('paused'); focusFirst('pausemenu');
  sound.play('uiBack'); sound.setLevel(0.5);
}
function resume() {
  if (screen !== 'paused') return;
  show('play'); syncLocals(); last = performance.now(); acc = 0;
  if (mode === 'live') link.attach(game);
  sound.play('uiOk'); sound.setLevel(1); input.lock();
}
function backToPlay() { show('play'); last = performance.now(); acc = 0; hud.goalT = 0; draw(0, 0); input.lock(); }

// shop
let shopTab = 'tackle', sayN = 0, tipN = 0;
const pick = a => a[(sayN++ * 7 + runs + ((Math.random() * a.length) | 0)) % a.length];
function say(t) { $('maesays').textContent = t; hud.anim('bubble', 'on'); view.keeper.talk = Math.min(2, 0.5 + t.length / 30); sound.babble(t); }
function openShop() {
  if (screen !== 'play') return;
  if (!tabHas(game, shopTab)) shopTab = (tabHas(game, 'lures') ? 'lures' : SHOP_TABS.find(t => tabHas(game, t))) || shopTab;
  buildShop(game, shopTab, shopAct); $('shoplist').scrollTop = 0;
  show('shop');
  say(game.save.b && !game.greetedWin ? ((game.greetedWin = true), "You actually beat Ol' Chompers! Drinks are on me. Bait isn't.") : !game.save.u.some(v => v) && game.stats.bought === 0 ? 'New blood! A longer throw gets you to the good fish.' : pick(KEEPER.hello));
  view.keeper.gesture('wave', 1);
  if (input.device !== 'touch') $('tab-' + shopTab).focus({ preventScroll: true });
}
function setShopTab(t) { shopTab = t; $('shoplist').scrollTop = 0; buildShop(game, t, shopAct); sound.play('uiMove'); }
const shopAct = {
  after(r, id) {
    const evs = game.events.splice(0); handle(evs);
    const e = evs.find(e => e.type === 'buy' || e.type === 'refuse');
    if (r === 'ok') {
      checkpoint();
      if (e?.id === 'lure') { const L = game.lureInfo(e.n); say(e.n === 6 ? "So it's time. Give Ol' Chompers my regards. Cast into the Abyss." : `Cast that into ${ZONES[L.zone].name} and hold on tight.`); }
      else if (e?.id === 'cast') say(`Now you can reach ${ZONES[e.lv].name}! ${game.lv('pole') < e.lv ? "You'll want a stronger pole too." : ''}`);
      else if (e?.id === 'minigun') say('Finally! Somebody asked about the minigun.');
      else say(pick(KEEPER.buy));
    } else if (r === 'owned') { sound.play('bolt'); }
    else if (e?.why === 'poor') say(pick(KEEPER.poor));
    else if (e?.why === 'held') say("One lure at a time. Go use the one you've got.");
    else if (e?.why === 'locked') say(game.lureInfo(+id.slice(4)).lock + ', skipper.');
    else if (e?.why === 'full') say("You look fine to me. Save your coins.");
    buildShop(game, shopTab, shopAct);
    const card = $('buy-' + id)?.parentElement; if (card) card.classList.add(r === 'ok' || r === 'owned' ? 'bought' : 'nope');
  },
};
function closeShop() {
  if (screen !== 'shop') return;
  sound.play('uiBack'); if (QUICK && quickStage === 1) quickStage = 2;
  backToPlay();
}

// log
let logTab = 'fish', logFrom = 'play';
function openLog(tab = logTab) {
  if ((screen !== 'play' && screen !== 'paused') || game.p.down) return;
  logFrom = screen; logTab = tab; buildLog(game, tab); $('logbody').scrollTop = 0;
  show('log'); sound.play('uiOk');
  if (input.device !== 'touch') $('tab-' + tab).focus({ preventScroll: true });
}
function setLogTab(t) { logTab = t; buildLog(game, t); $('logbody').scrollTop = 0; sound.play('uiMove'); }
function closeLog() {
  if (screen !== 'log') return;
  sound.play('uiBack');
  if (logFrom === 'paused') { show('paused'); focusFirst('pausemenu'); } else backToPlay();
}

function rank(g) {
  const s = g.stats, mins = Math.max(1, g.t / 60), base = ZONES[g.tier].value;
  const pts = s.earned / base / mins + s.champs * 4 + (g.won ? 10 : 0) + Math.min(5, s.perfects * 0.5) - s.downs * 3;
  return pts > 22 ? 'S' : pts > 14 ? 'A' : pts > 9 ? 'B' : pts > 5 ? 'C' : 'D';
}
let resultsAt = 0;
function finish() {
  if (ended) return; ended = true;
  link.leave();
  const g = game, s = g.stats, won = !!g.won, prevBest = g.save.r, d = record();
  progress.finish(!QUICK && !assisted && s.score > 0 ? s.score : null, d || undefined);
  $('rtitle').textContent = won ? 'Legend of the cove!' : "Day's haul";
  $('rkicker').textContent = won ? "Ol' Chompers is finally off the wanted poster." : s.score > prevBest && prevBest > 0 && !assisted ? 'Your best haul yet!' : s.best ? `Best catch: ${s.best}` : 'The fish won this round.';
  $('results').dataset.score = s.score; $('results').dataset.won = won ? 1 : 0;
  $('rscore').textContent = fmt(s.score); $('rrank').textContent = rank(g);
  const rows = [['Time', fmtTime(g.t)], ['Fish landed', s.catches], ['Knockouts', s.kills], ['Perfect hooks', s.perfects], ['Accuracy', s.shots ? Math.round((s.hits / s.shots) * 100) + '%' : '—'], ['Headshots', s.crits], [s.helps ? 'Assists' : 'Upgrades bought', s.helps || s.bought], ['Flattened', s.downs]];
  $('rstats').replaceChildren(...rows.map(([k, v]) => { const r = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = v; r.append(a, b); return r; }));
  $('rnote').textContent = assisted ? 'Progress saved. Assisted sessions are not ranked.' : won ? 'Your gear is kept. The island is yours to keep fishing.' : `Progress saved. Next: ${sentence(goalFor(g).text)}`;
  show('results'); focusFirst('results'); resultsAt = performance.now();
  sound.setMode('calm'); sound.setLevel(0.8); sound.play(won ? 'catch3' : 'quest', 0.8);
  const t0 = performance.now(), total = s.score;
  const roll = now => { if (screen !== 'results') return; const u = clamp((now - t0) / 900, 0, 1); $('rscore').textContent = fmt(total * (1 - (1 - u) ** 3)); if (u < 1) requestAnimationFrame(roll); };
  requestAnimationFrame(roll);
  // pull back for a view of the island behind the card
  g.cutLine(true);
}

// ------------------------------------------------------------------ input
function look(dx, dy, soft) {
  if (!game || screen !== 'play' || pilot) return;
  const p = game.p; let k = 1 - p.aiming * 0.3;
  if (soft && p.held === 'gun' && game.o.assist === 'soft' && game.assistTarget(T.assistConeDeg * 0.6)) k *= T.assistSlowK;
  p.yaw = wrap(p.yaw - dx * k); p.pitch = clamp(p.pitch - dy * k, -T.maxPitchDeg * DEG, T.maxPitchDeg * DEG);
  view.lookDX += dx * k; view.lookDY += dy * k;
  if (Math.abs(dx) > 0.004) for (const f of game.fish) if (f.track && f.st !== 'fly' && f.t > 0.3) f.track = false;
}
let emoteN = 0, emoteAt = -9;
function press(a, arg) {
  if (!game || screen !== 'play') return;
  const g = game;
  switch (a) {
    case 'fire': case 'forward': case 'back': case 'left': case 'right': case 'turnL': case 'turnR': case 'turnU': case 'turnD': return;
    case 'pause': return pause();
    case 'log': return openLog();
    case 'mute': prefs.muted = !prefs.muted; applyPrefs('muted'); hud.toast(prefs.muted ? 'Sound off' : 'Sound on'); return;
    case 'emote':
      if (clock - emoteAt < 1.5) return; emoteAt = clock;
      { const k = g.p.down ? 2 : g.fighting ? 1 : emoteN++ % 2 ? 3 : 0; link.emote(k); hud.shout(EMOTES[k], 'good'); sound.play('uiOk', 0.8, 1.3); }
      return;
    case 'aim': g.press('alt'); if (g.p.held === 'rod') input.aimLatch = false; return;
    case 'dash': g.inp = input.read(0); g.press('dash'); return;
    case 'swap': case 'rod': case 'next': input.aimLatch = false; g.autoDrawn = false; g.press(a, arg); return;
  }
  if (a[0] === 'g' && a.length === 2) { g.autoDrawn = false; g.press('gun', +a[1]); return; }
  g.press(a, arg);
}

function handle(events) {
  for (const e of events) {
    view.event(e, game); hud.event(e, game); link.event(e, game); sound.cues.event(e, game);
    switch (e.type) {
      case 'shop': openShop(); break;
      case 'log': openLog('fish'); break;
      case 'hurt': input.rumble(0.8, 180); break;
      case 'bite': input.rumble(0.6, 120); break;
      case 'hook': input.rumble(0.5, 80); break;
      case 'shot': if (e.gun !== 4 || Math.random() < 0.2) input.rumble(0.15 + GUNS[e.gun].kick * 0.15, 40); break;
      case 'kill': if (e.mine) input.rumble(e.big ? 1 : 0.5, e.big ? 400 : 120); break;
      case 'twitch': if (e.f.owner === game.me && !e.f.minion) { sound.duck(0.15, T.twitchS); input.rumble(0.4, 200); } break;
      case 'rise': if (e.f.owner === game.me) input.rumble(0.7, 250); break;
      case 'champDown': case 'bossDown': case 'cache': checkpoint(); break;
      case 'swap': if (e.what === 'rod') input.aimLatch = false; break;
    }
  }
}

function netLabel() {
  if (mode === 'solo') return 'Offline';
  switch (link.status) {
    case 'live': return link.peers.size ? `Live · ${link.peers.size + 1} anglers` : 'Live · waiting for anglers';
    case 'connecting': return 'Connecting…';
    case 'retrying': return 'Reconnecting…';
    default: return 'Offline';
  }
}

// ------------------------------------------------------------------ loop
let perfT = 0, perfN = 0, saveT = 0, slowFrames = 0;
const idle = blankInput(), prev = { x: 0, y: 0, z: 0 }, at = { x: 0, y: 0, z: 0 };

function simulate(dt, speed, driven) {
  acc += dt * speed;
  const cap = QUICK ? 60 : T.maxCatchUpSteps; let n = 0, sim = 0;
  while (acc >= STEP_S && n < cap) {
    let inp = idle;
    if (driven) inp = pilot ? pilot.drive(game, STEP_S) : input.read(STEP_S);
    if (driven && !pilot) softAssist(inp);
    prev.x = game.p.x; prev.y = game.p.y; prev.z = game.p.z;
    const d = game.step(STEP_S, inp); sim += d;
    if (driven) input.consumed();
    for (const a of npcs) a.step(d);
    acc -= STEP_S; n++;
    if (QUICK && driven) quickStep();
    if (game.events.some(e => e.type === 'shop' || e.type === 'log')) { acc = 0; break; }
  }
  if (n >= cap) acc = 0;
  return n && !QUICK && dt > 0.05 ? sim : dt * (game.scale ?? 1) * speed;
}
// Swing toward a catch that lands out of view; on touch and gamepad, gently follow targets.
function softAssist(inp) {
  const g = game, p = g.p;
  if (p.down) return;
  let yaw, pitch, rate;
  const fresh = g.fish.find(f => f.owner === g.me && !f.minion && (f.st === 'fly' || f.st === 'flop' || f.st === 'twitch' || f.st === 'rise'));
  if (fresh && fresh.track !== false) {
    yaw = Math.atan2(fresh.lx - p.x, fresh.lz - p.z); pitch = Math.atan2(fresh.gy + Math.min(fresh.h, 4) * 0.45 - g.eye, Math.hypot(fresh.lx - p.x, fresh.lz - p.z));
    const off = Math.abs(wrap(yaw - p.yaw));
    if (fresh.track === undefined) fresh.track = input.device === 'touch' ? prefs.assist : off > 0.6;
    if (fresh.track && (off > 0.04 || input.device === 'touch')) { const k = damp(input.device === 'touch' ? 3 : 5, STEP_S); p.yaw = wrap(p.yaw + wrap(yaw - p.yaw) * k); p.pitch += (pitch - p.pitch) * k; return; }
    if (input.device !== 'touch') fresh.track = false;
  }
  if (g.o.assist !== 'soft') return;
  if (p.held === 'gun' && (inp.fire || inp.aim || g.o.autoFire)) {
    const a = g.assistTarget(T.assistConeDeg + (input.device === 'touch' ? 6 : 0)); if (!a) return;
    yaw = a.yaw; pitch = a.pitch; rate = a.err > 0 ? 5 : 2.5;
  } else return;
  const k = damp(rate, STEP_S); p.yaw = wrap(p.yaw + wrap(yaw - p.yaw) * k); p.pitch += (pitch - p.pitch) * k;
}

function draw(dt, rdt) {
  const o = { rdt, snapMood: snap }; snap = false;
  if (screen === 'play' && rdt > 0 && !QUICK) { // draw between fixed steps on fast displays
    const p = game.p, k = Math.hypot(p.x - prev.x, p.z - prev.z) > 2 ? 1 : clamp(acc / STEP_S, 0, 1);
    at.x = prev.x + (p.x - prev.x) * k; at.y = prev.y + (p.y - prev.y) * k; at.z = prev.z + (p.z - prev.z) * k; o.at = at;
  }
  if (screen === 'title') Object.assign(o, { cam: titleCam(clock, view.cam.aspect), third: true, clean: true, day: 0.75, noHot: true });
  else if (screen === 'shop') Object.assign(o, { cam: shopCam(clock, view.cam.aspect), hideVm: true, shop: true });
  else if (screen === 'results') Object.assign(o, { cam: titleCam(clock, view.cam.aspect), third: true, clean: true, noHot: true });
  view.frame(game, dt, o);
  if (!view.post) { const low = screen === 'play' ? clamp(1 - game.p.hp / (game.st.maxHp * 0.35), 0, 1) : 0; $('vignette').style.opacity = screen === 'play' ? clamp(view.hurtK * 0.7 * (0.4 + 0.6 * prefs.flash) + low * 0.4, 0, 0.9).toFixed(2) : 0; }
  if (screen === 'play') {
    hud.update(game, view, rdt, netLabel());
    hud.data('online', link.status === 'live' ? 1 : 0); hud.data('shared', game.live ? 1 : 0); hud.data('stage', quickStage);
    hud.show('wavebtn', !!game.live && input.device === 'touch');
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now;
  const dt = Math.min(raw, 0.25); clock += dt;
  input.pollPad(dt);
  if (!game) return;

  if (screen === 'play') {
    adapt(raw);
    const speed = QUICK ? 4 : game.live ? 1 : prefs.speed;
    const sim = simulate(dt, speed, true);
    link.update(dt);
    handle(game.events.splice(0));
    sound.cues.update(game, dt);
    saveT += dt; if (game.dirty && saveT > 8) { saveT = 0; checkpoint(); }
    const B = game.bossFoe;
    if (game.fighting || (B && !B.raid)) fightHold = 2.5; else fightHold -= dt;
    sound.setMode(B && (game.fighting || !B.raid) ? 'boss' : fightHold > 0 ? 'fight' : 'calm');
    draw(QUICK ? Math.min(sim, 0.1) : sim, dt);
    if (game.won && screen === 'play') { wonT += dt * (QUICK ? 4 : 1); if (wonT > 6) finish(); }
    return;
  }
  if (screen === 'shop' || (screen === 'log' && logFrom === 'play')) {
    let sim = 0;
    if (game.live) { // the cove carries on
      sim = simulate(dt, 1, false); link.update(dt); handle(game.events.splice(0)); sound.cues.update(game, dt);
      if (game.p.down || game.fish.some(f => f.owner === game.me && isFoe(f))) { if (screen === 'shop' || screen === 'log') backToPlay(); return; }
      if (screen === 'shop' && $('shop').dataset.coins !== String(game.save.c)) buildShop(game, shopTab, shopAct);
    } else link.update(dt);
    if (screen === 'shop') draw(game.live ? sim : dt, dt);
    else if (redraw) { redraw = false; draw(0, 0); }
    return;
  }
  if (screen === 'paused' || screen === 'log') { if (redraw) { redraw = false; draw(0, 0); } return; }
  if (screen === 'title') {
    const sim = simulate(dt, 1, true);
    for (const e of game.events.splice(0)) view.event(e, game);
    if (game.t > 150) { ({ game, npcs, pilot } = attract()); view.clear(); }
    draw(sim, dt); return;
  }
  if (screen === 'results') { const sim = simulate(dt, 1, false); game.events.length = 0; draw(sim, dt); }
}

// Trade resolution for frame rate when frames run long.
function adapt(raw) {
  if (params.get('q') || prefs.quality !== 'auto' || raw > 0.25) return;
  perfT += raw; perfN++;
  if (perfT < 3) return;
  const fps = perfN / perfT; perfT = perfN = 0;
  if (fps < 40 && view.scaleK > 0.6) { view.scaleK = Math.max(0.6, view.scaleK - 0.15); slowFrames++; resize(); }
  else if (fps > 57 && view.scaleK < 1 && slowFrames < 4) { view.scaleK = Math.min(1, view.scaleK + 0.1); resize(); }
}
function resize() { view.resize(innerWidth, innerHeight, TRAILER ? 1 : devicePixelRatio || 1); redraw = true; }

// ------------------------------------------------------------------ wiring
function openDlg(id) {
  if (id === 'dlg-settings') buildSettings(prefs, input, applyPrefs); else buildHelp(a => input.label(a), input.device);
  $(id).showModal(); $(id).querySelector('.scroll').scrollTop = 0;
}
function menuMove(d) {
  const root = document.querySelector('dialog[open]') || $(SCREENS[screen]?.at(-1) || 'title');
  const bs = [...root.querySelectorAll('button, input, select')].filter(b => !b.disabled && b.getClientRects().length);
  if (!bs.length) return;
  const i = bs.indexOf(document.activeElement);
  bs[i < 0 ? 0 : (i + d + bs.length) % bs.length].focus();
  sound.play('uiMove', 0.6);
}
function cycleTab(d) {
  if (screen === 'shop') { setShopTab(SHOP_TABS[(SHOP_TABS.indexOf(shopTab) + d + 4) % 4]); $('tab-' + shopTab).focus(); }
  if (screen === 'log') { setLogTab(LOG_TABS[(LOG_TABS.indexOf(logTab) + d + 3) % 3]); $('tab-' + logTab).focus(); }
}
function back() {
  const dlg = document.querySelector('dialog[open]');
  if (dlg) return dlg.close();
  if (screen === 'paused') resume(); else if (screen === 'shop') closeShop(); else if (screen === 'log') closeLog();
}
let navT = 0, lostAt = -1e9;

function bind() {
  const on = (id, fn, snd = 'uiOk') => $(id).addEventListener('click', e => { if (snd) sound.play(snd); fn(e); });
  on('play', () => start('live')); on('solo', () => start('solo'));
  on('help', () => openDlg('dlg-help')); on('help2', () => openDlg('dlg-help'));
  on('settings', () => openDlg('dlg-settings')); on('settings2', () => openDlg('dlg-settings'));
  on('pause', pause, null); on('resume', resume, null);
  on('logbtn', () => openLog(), null); on('openlog', () => openLog('fish'), null); on('openmap', () => openLog('map'), null); on('logclose', closeLog, null);
  on('wavebtn', e => { e.currentTarget.blur(); press('emote'); }, null);
  on('shopclose', closeShop, null); on('shopdone', closeShop, null);
  on('asktip', () => say(KEEPER.tips[tipN++ % KEEPER.tips.length]));
  on('prompt', e => { e.currentTarget.blur(); if (screen === 'play') { game.press('use'); handle(game.events.splice(0)); } }, null);
  on('getup', e => { e.currentTarget.blur(); if (screen === 'play' && game.p.down) { game.respawn(); handle(game.events.splice(0)); } }, null);
  for (const t of SHOP_TABS) on('tab-' + t, () => setShopTab(t), null);
  for (const t of LOG_TABS) on('tab-' + t, () => setLogTab(t), null);
  on('unstuck', () => {
    const g = game; g.cutLine(true);
    for (const f of g.fish) if (f.owner === g.me && f.st !== 'dead' && f.st !== 'settle') f.gone = true;
    if (g.p.down) g.respawn();
    Object.assign(g.p, { x: I.SPAWN.x, z: I.SPAWN.z, y: I.ground(I.SPAWN.x, I.SPAWN.z), yaw: I.SPAWN.yaw, pitch: -0.05, vx: 0, vy: 0, vz: 0 });
    view.eyeY = null; resume();
  });
  on('quit', finish);
  on('again', () => { if (performance.now() - resultsAt > 600) start(mode); });
  on('home', () => { if (performance.now() - resultsAt > 600) toTitle(); }, 'uiBack');
  for (const d of document.querySelectorAll('dialog.dlg')) {
    d.querySelector('[data-close]').onclick = () => { sound.play('uiBack'); d.close(); };
    d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
    d.addEventListener('cancel', e => { if (input.capture) e.preventDefault(); });
    d.addEventListener('close', () => { input.capture = null; });
  }
  document.addEventListener('mouseover', e => { if (screen !== 'play' && e.target.closest?.('.menu button, .tabs button') && !e.target.closest('button').contains(e.relatedTarget)) sound.play('uiMove', 0.5); });
  const suspend = () => {
    input.clear();
    if (screen === 'shop' || (screen === 'log' && logFrom === 'play')) screen = 'play';
    if (screen === 'play') pause();
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); else last = performance.now(); });
  addEventListener('pagehide', suspend);
  addEventListener('pageshow', () => { last = performance.now(); });
  addEventListener('resize', resize);
}

const hooks = {
  playing: () => screen === 'play',
  press, look,
  canLatch: () => game?.line.st === 'reel' || game?.line.st === 'bite',
  device: () => { syncTouch(); paintKeys(); if (game && inRun()) Object.assign(game.o, gameOpts()); },
  lostLock: () => { if (screen === 'play') { lostAt = performance.now(); pause(); } },
  key(code, e, a) {
    if (screen === 'play') { if (code === 'Escape' || (code === 'KeyP' && !a)) { pause(); return true; } return false; }
    if (document.querySelector('dialog[open]')) {
      if (document.querySelector('dialog.dlg[open]') && (code === 'ArrowDown' || code === 'ArrowUp') && !(e.target instanceof HTMLSelectElement)) { menuMove(code === 'ArrowDown' ? 1 : -1); return true; }
      return false;
    }
    if (code === 'Escape' || (code === 'KeyP' && !a && screen === 'paused')) { if (performance.now() - lostAt > 300) back(); return screen !== 'title'; }
    if (screen === 'shop' && a === 'use') { closeShop(); return true; }
    if (screen === 'log' && a === 'log' && (code !== 'Tab' || document.activeElement?.getAttribute('role') === 'tab')) { closeLog(); return true; }
    if (code === 'ArrowDown' || code === 'ArrowUp') { menuMove(code === 'ArrowDown' ? 1 : -1); return true; }
    if ((code === 'ArrowLeft' || code === 'ArrowRight') && (screen === 'shop' || screen === 'log')) { cycleTab(code === 'ArrowRight' ? 1 : -1); return true; }
    return false;
  },
  padMenu(i) {
    if (i === 12) menuMove(-1); else if (i === 13) menuMove(1);
    else if (i === 14 || i === 15) padSide(i === 15 ? 1 : -1);
    else if (i === 4 || i === 5) cycleTab(i === 5 ? 1 : -1);
    else if (i === 0) { const a = document.activeElement; if (a instanceof HTMLButtonElement || (a instanceof HTMLInputElement && a.type === 'checkbox')) a.click(); else menuMove(1); }
    else if (i === 1 || i === 9 || (i === 8 && screen === 'log')) back();
  },
  padNav(x, y, dt) {
    navT -= dt; if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5) { navT = 0; return; }
    if (navT > 0) return; navT = 0.22;
    if (Math.abs(y) > Math.abs(x)) menuMove(y > 0 ? -1 : 1); else padSide(x > 0 ? 1 : -1);
  },
};
function padSide(d) {
  const a = document.activeElement;
  if (a instanceof HTMLInputElement && a.type === 'range') { a.stepUp(d); a.dispatchEvent(new Event('input')); }
  else if (a instanceof HTMLSelectElement) { a.selectedIndex = clamp(a.selectedIndex + d, 0, a.options.length - 1); a.dispatchEvent(new Event('change')); }
  else if (screen === 'shop' || screen === 'log') cycleTab(d); else menuMove(d);
}

function fail(msg) { document.body.dataset.screen = 'error'; $('bootmsg').textContent = msg; }

function textures(N) {
  const local = () => import('./gfx/texgen.js').then(m => ({ all: m.genAll(N), N, noise: m.genNoise(256) }));
  return new Promise(res => {
    let w; try { w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); } catch { return res(local()); }
    const bail = () => { w.terminate(); res(local()); };
    w.onmessage = ({ data }) => { if (data.tex) { w.terminate(); res(data.tex); } };
    w.onerror = e => { e.preventDefault?.(); bail(); };
    w.postMessage({ tex: N });
  });
}

async function boot() {
  await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
  const q = pickQuality();
  const fonts = Promise.race([Promise.all(['40px Shrikhand', '800 20px Rubik', '500 20px Rubik', '800 20px JBM'].map(f => document.fonts?.load(f).catch(() => {}))), new Promise(r => setTimeout(r, 2500))]);
  const [tex] = await Promise.all([textures(QUALITY[q].tex), fonts]);
  $('bootmsg').textContent = 'Waking the fish…';
  await new Promise(r => setTimeout(r, 0));
  try { view = new View($('scene'), q, tex); }
  catch (e) { console.warn(e); return fail(/WebGL|context/i.test(e.message) ? 'html_fishgame needs WebGL 2. Try a current browser with hardware acceleration turned on.' : `The island failed to load: ${e.message}`); }
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); if (inRun()) checkpoint(); link?.leave(); game = null; for (const id of [...ALL, 'touch']) $(id).hidden = true; fail('The graphics context was lost. Reload to carry on where you left off.'); });
  resize();
  input = new Input(prefs, hooks); if (QUICK) input.lockFailed = true;
  hud = new Hud(a => input.label(a));
  sound = new Sound(TRAILER ? { ...prefs, muted: true } : prefs);
  sound.onCaption = (t, pan) => { if (screen === 'play') hud.caption(t, pan); };
  view.onThunder = () => sound.play('thunder', 0.8, 1, 0.4);
  applyPrefs();
  if (TRAILER) {
    const { install } = await import('./trailer.js');
    addEventListener('resize', resize);
    await install({ view, hud, show, input, setGame: g => { game = g; } });
    return;
  }
  link = new Link({
    peer: (b, joined) => { if (inRun()) { hud.toast(joined ? `${b.name} arrived` : `${b.name} left the cove`, joined ? 'Help each other out for bonus coins.' : '', '#7ad8ff'); if (joined) sound.play('uiOk', 0.7, 1.2); } },
    peers: () => syncLocals(),
  });
  bind();
  try {
    const mod = await import('../../progress.js');
    const real = mod.createProgress('html-fishgame', { initial: blankSave(), valid: validSave, legacy: () => null });
    // the accelerated test session never touches a real record
    progress = QUICK ? { data: blankSave(), checkpoint() {}, finish() {}, menu() {}, hold() {}, start: () => real.hold(), mount: real.mount } : real;
  } catch { /* memory only */ }
  toTitle();
  draw(0.016, 0.016);
  last = performance.now();
  requestAnimationFrame(frame);
  setTimeout(() => sound.prepare(), 300);
  // build nearby fish ahead of time so the first catch doesn't hitch
  const warm = () => {
    if (!game) return;
    const z = hasProgress(progress.data) ? progress.data.u[2] : 0;
    const list = SPECIES.filter(s => s.zone <= Math.max(z, game.tier) && s.zone >= z - 1 && s.rar < 3).map(s => s.i);
    const next = () => { const i = list.shift(); if (i === undefined) return; if (screen === 'title' || !game.fighting) view.warm(i); setTimeout(next, screen === 'title' ? 120 : 1500); };
    next();
  };
  setTimeout(warm, 800);
  let got = false;
  progress.mount?.({
    hosts: [$('host'), $('host2')], boards: { 'haul-v1': 'Coins earned in one session' }, describe, formatScore: fmt,
    apply: () => { if (screen === 'title') paintTitle(); },
    ready: client => { got = true; link.setClient(client); },
  });
  const watch = setInterval(() => { if (got) clearInterval(watch); else if (document.querySelector('.labs-offline') || !progress.mount) { clearInterval(watch); link.unavailable(); } }, 300);
  if (DEBUG) window.FISH = { get game() { return game; }, get screen() { return screen; }, get npcs() { return npcs; }, view, link, input, hud, prefs, sound, T, F, I, start, openShop, finish, UPGRADES, setPilot: o => { pilot = o ? new Pilot(o) : null; } };
}
boot().catch(e => { console.error(e); fail(`Something went wrong: ${e.message}`); });
