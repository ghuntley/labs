// Boot, screens and the main loop.
import { T, FEEL, DIFFICULTY } from '../core/tuning.js';
import { Game, saveAt, visitAt, huntScore } from '../core/game.js';
import { Bot } from '../core/bot.js';
import { STORY } from '../core/story.js';
import { ZONES } from '../core/zones.js';
import { SKINS } from '../core/data.js';
import { BOARD, EV, EMOTES, PHRASES, LIMITS, blank, validSave } from '../core/live.js';
import { ZONE_IDS } from '../core/zones.js';
import { BARKS, loreLine, phraseLine } from '../core/script.js';
import { clamp, dist, fmt } from '../core/util.js';
import { Input, isTouchDevice, ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { Link } from './live.js';
import { Sound } from './audio.js';
import { Hud, $, chName, arrange, onTap } from './hud.js';
import { UI, chapterList, whoName, whoCol } from './ui.js';
import { Cabinet } from './cabinet.js';
import { fillIcons } from './icons.js';

const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1: an autopilot plays a shortened run for automated tests. Nothing is recorded.
const QUICK = params.has('quick');
const AUTO = QUICK || params.has('autoplay');
const DEBUG = params.has('debug') || QUICK;
const clone = o => JSON.parse(JSON.stringify(o));

// ---------------------------------------------------------------- preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const PREF = 'ready-player-one.prefs-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = isTouchDevice();
const LEVELS = ['auto', 'min', 'low', 'medium', 'high', 'ultra'];
const prefs = { quality: 'auto', voice: 1, music: 0.6, sfx: 0.8, muted: false, subs: true, subSize: 1, auto: true, barks: true, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0.2 : 1,
  rumble: true, invert: false, sens: 1, toggleSprint: false, diff: 'normal', hints: true, numbers: true, scale: 1, skipGames: false, allChapters: false, speed: 1, keys: clone(DEFAULT_KEYS) };
const saved = TRAILER ? null : store.get(PREF);
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(saved.keys?.[k])) prefs.keys[k] = saved.keys[k].filter(c => typeof c === 'string').slice(0, 3);
}
if (!LEVELS.includes(prefs.quality)) prefs.quality = 'auto';
if (!DIFFICULTY[prefs.diff]) prefs.diff = 'normal';
prefs.speed = clamp(+prefs.speed || 1, 0.5, 1); prefs.scale = clamp(prefs.scale, 0.8, 1.5); prefs.subSize = clamp(prefs.subSize, 0.8, 1.6);
if (QUICK) { prefs.auto = true; prefs.speed = 1; }
const viewSize = () => { const el = $('game'); return [el.clientWidth || innerWidth, el.clientHeight || innerHeight]; };
document.body.classList.toggle('touch', coarse && !TRAILER); arrange(...viewSize());
const savePrefs = () => { if (!TRAILER && !QUICK) store.set(PREF, prefs); };

// ---------------------------------------------------------------- progress
const describe = d => (d.ch >= STORY.length ? 'The Hunt is won' : `${chName(STORY[d.ch])}: ${STORY[d.ch].title}`) + (d.at[5] && ZONES[ZONE_IDS[d.at[0] - 1]] ? ` · Roaming ${ZONES[ZONE_IDS[d.at[0] - 1]].name}` : '') + ` · Level ${d.lvl}` + (huntScore(d) ? ` · ${fmt(huntScore(d))} points` : '');
let progress = { data: blank(), start() {}, finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = d; }, menu() {}, hold() {} };
const recording = () => !AUTO && !app.sandbox;

// ---------------------------------------------------------------- state
const app = { prefs, game: null, bot: null, quiet: QUICK, reveal: DEBUG, sandbox: false, setPref: (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); } };
let screen = 'loading', mode = 'live', demo = null, acc = 0, last = 0, runId = 0, loading = false, walker = null, taught = {}, perf = { t: 0, n: 0, good: 0, bad: 0 }, autoQ = null, G;
const TIPS = ['Dodge at the last instant for a perfect dodge.', 'Every chapter hides one Grail Diary page. Look for a blue glow.', 'Auto-walk will carry you to your next objective.', 'Red shapes on the ground fill before they strike.', 'Healing near another gunter heals them too.', 'Turn off Auto in a conversation to read at your own pace.', 'Any objective can be skipped from the menu.', 'The High Five were the first five names on the Scoreboard.', 'Visit the quartermaster on Incipio to spend your credits.'];

function loadingScreen(on, text, kicker) {
  const l = $('loading');
  if (on) { $('loadtext').textContent = text; $('loadkicker').textContent = kicker || 'Ready Player One'; $('loadtip').textContent = TIPS[Math.floor(Math.random() * TIPS.length)]; $('loadbar').style.setProperty('--v', 0.1); l.hidden = false; l.classList.remove('done'); document.body.dataset.loading = '1'; }
  else { $('loadbar').style.setProperty('--v', 1); l.classList.add('done'); delete document.body.dataset.loading; setTimeout(() => { if (l.classList.contains('done')) l.hidden = true; }, 450); }
}
function fail(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; document.body.dataset.screen = 'error'; screen = 'error'; $('reload').onclick = () => location.reload(); }

async function loadZone(g) {
  loading = true; const id = runId, z = ZONES[g.zone], P = G.progress, base = P.got;
  loadingScreen(true, z.name, z.real ? 'Logging out' : 'Teleporting to');
  const tick = setInterval(() => { const n = P.asked - base; $('loadbar').style.setProperty('--v', n > 0 ? 0.1 + 0.8 * (P.got - base) / n : 0.6); }, 80);
  try { await app.view.load(g); }
  catch (e) { console.warn(e); fail('This world failed to load. Check your connection and try again.'); return false; }
  finally { clearInterval(tick); if (id === runId) loading = false; }
  if (id !== runId) return false;
  app.view.render(g, 0.016); loadingScreen(false); last = performance.now(); acc = 0;
  return true;
}

function show(name) {
  screen = name; document.body.dataset.screen = name;
  $('title').hidden = name !== 'title'; $('pausemenu').hidden = name !== 'paused';
  $('hud').hidden = !(name === 'play' || name === 'paused');
  if ($('hud').hidden) { app.hud?.clear(); $('deathveil').hidden = true; }
  app.input.clear(); syncInput();
  if (name !== 'play') app.sound.update(null, [], 0);
}
function syncInput() {
  const t = app.input.device === 'touch', free = screen === 'play' && !!app.game && !app.game.modal;
  document.body.classList.toggle('touch', t);
  if (app.input.enabled && !free) app.input.clear();
  app.input.enabled = free;
  $('touch').hidden = !(t && free);
  if (app.view) app.view.touchCam = t;
}

// ---------------------------------------------------------------- flow
function makeDemo() {
  const g = new Game(saveAt(20), { seed: 5, crowd: app.view.S.q.crowd, god: true });
  g.start({ zone: 'incipio' }); g.events.length = 0;
  return g;
}
function demoCam() {
  const L = demo.sim.L, p = demo.sim.p; let t = 0;
  const cx = p.x + Math.sin(p.a) * 14, cz = p.z + Math.cos(p.a) * 14, cy = L.ground(cx, cz);
  app.view.hideHero = true; app.view.hideMarks = true;
  app.view.cineFocus = app.view.focus.clone().set(cx, cy, cz);
  app.view.cine = (cam, dt) => {
    t += dt * (calm ? 0.2 : 1);
    const a = p.a + Math.PI + Math.sin(t * 0.05) * 0.7, r = 20;
    cam.position.set(cx + Math.sin(a) * r, cy + 3.2 + Math.sin(t * 0.07) * 0.6, cz + Math.cos(a) * r); cam.lookAt(cx, cy + 5, cz);
    const fov = innerWidth < innerHeight ? 70 : 55; if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
  };
}
async function toTitle() {
  const id = ++runId; loading = false;
  if (app.game) { persist(); app.link.leave(); }
  app.sound.voice.stop(); app.game = null; app.bot = null; walker = null; app.ui.reset();
  progress.menu(); show('loading');
  demo = makeDemo();
  if (!await loadZone(demo) || id !== runId) return;
  demoCam(); refresh(); show('title'); app.sound.score('theme');
  if (!coarse) $('play').focus({ preventScroll: true });
}
function refresh() {
  const d = progress.data, fresh = !d.ch && !d.st && !d.at[0];
  $('playlabel').textContent = fresh ? 'Enter the OASIS' : 'Continue';
  $('record').textContent = fresh ? 'Forty voiced chapters. Three keys. Three gates. One Easter egg hidden somewhere in a universe of worlds.' : describe(d);
}

async function launch(m, o = {}) {
  const id = ++runId; loading = false; mode = m;
  app.link.leave(); app.sound.voice.stop();
  show('loading'); demo = null; app.game = null; app.ui.reset();
  app.sandbox = false;
  let save = progress.data, start = {};
  if (QUICK) { save = saveAt(+(params.get('ch') ?? 11)); save.st = +(params.get('st') ?? 0); }
  else if (DEBUG && (params.has('ch') || params.has('zone'))) {
    app.sandbox = true; save = saveAt(+(params.get('ch') ?? 20)); save.st = +(params.get('st') ?? 0);
    if (params.has('zone') && ZONES[params.get('zone')]) start = { zone: params.get('zone'), at: params.get('at') || undefined };
  }
  if (o.replay !== undefined) start = { replay: o.replay };
  // a visit to a later chapter plays on a borrowed save and records nothing
  const visit = !!STORY[o.visit]; document.body.dataset.visit = visit ? '1' : '';
  if (visit) { app.sandbox = true; save = visitAt(o.visit, progress.data); start = {}; }
  const g = new Game(save, { visit, diff: prefs.diff, seed: QUICK ? 7 : (Math.random() * 1e9) | 0, crowd: app.view.S.q.crowd, god: QUICK || (DEBUG && params.has('god')), quick: QUICK });
  g.start(start); held = [];
  app.bot = AUTO ? new Bot({ pace: QUICK ? 0.5 : mm => (mm.k === 'talk' ? (app.ui.lineDone && app.ui.after > T.lineGapS ? 0 : 1e9) : 2), dwell: QUICK ? 0.3 : 0.6 }) : null;
  walker = null; taught = {}; app.hud.walking = false;
  const V = app.view; V.hideHero = false; V.hideMarks = false; V.cineFocus = null; V.cine = null; V.autoCam = AUTO;
  app.sound.voice.prepare(g.cur.ch);
  if (!await loadZone(g) || id !== runId) return;
  app.game = g; app.hud.reset(); app.sound.hold = 0;
  if (recording()) progress.start(BOARD);
  document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
  show('play');
  if (m === 'live') app.link.attach(g);
  if (g.cur.ch >= 2) setTimeout(() => { if (app.game === g) app.sound.voice.load('world'); }, 6000);
  netLabel(); handle(g);
}
function persist() { const g = app.game; if (g && recording()) { g.mark(); g.d.time = Math.min(LIMITS.time, g.d.time + Math.floor(g.clock)); g.clock %= 1; progress.checkpoint(g.d); } }

function pause() {
  if (screen !== 'play' || !app.game || loading) return;
  const g = app.game; persist();
  const shared = !!g.net; app.link.leave(); app.sound.voice.stop();
  $('pausenote').textContent = (g.quest ? `${chName(g.quest)} · ${g.quest.title}. ` : '') + (g.o.visit ? 'You are visiting this chapter. Your own campaign is untouched.' : shared ? 'Resume to rejoin the other gunters.' : 'Your progress is saved.');
  $('quit').firstChild.textContent = g.o.visit ? 'Leave visit' : 'Save and quit';
  $('skipstep').hidden = !g.run; $('unstuck').hidden = !!g.modal;
  for (const b of document.querySelectorAll('[data-open]')) b.disabled = !!g.modal && g.modal.k !== 'panel';
  show('paused'); if (app.input.device !== 'touch') $('resume').focus({ preventScroll: true });
}
function resume() {
  if (screen !== 'paused') return;
  show('play'); last = performance.now(); acc = 0; app.arcade.reset();
  if (mode === 'live') app.link.attach(app.game);
  if (app.ui.m?.k === 'talk') app.ui.speak();
}
app.goOnline = () => { mode = 'live'; app.link.attach(app.game); netLabel(); };

// ---------------------------------------------------------------- actions
const voiceFor = () => (SKINS[app.game.d.skin]?.body.startsWith('civf') ? 1 : 0);
app.emote = i => { const k = EMOTES[i]; if (!k) return; app.view.emote = { k, t: k === 'dance' ? 12 : 3 }; app.link.emit(EV.EMOTE, i); };
app.say = i => { if (!PHRASES[i]) return; app.link.emit(EV.SAY, i); app.hud.caption('You', PHRASES[i], 2.5); app.sound.voice.say(phraseLine(i, voiceFor()), 0); };
function bark(k, gap, o) {
  if (!prefs.barks || app.quiet) return;
  const h = app.sound.voice.bark(k, gap, o);
  if (h && prefs.subs) app.hud.caption(whoName(h.l.who), h.l.text, h.dur + 0.6, false, whoCol(h.l.who));
  return h;
}
function action(a) {
  const g = app.game; if (!g || screen !== 'play' || g.modal || loading) return;
  const sim = g.sim, p = sim.p;
  switch (a) {
    case 'pause': pause(); return;
    case 'map': case 'hero': case 'journal': case 'social': case 'emote': g.panel(a); break;
    case 'follow': g.follow(); break;
    case 'ultra': g.ultra(); break;
    case 'use': g.interact(); break;
    case 'raid': if (!g.raidEnt) g.joinRaid(); break;
    case 'walk': walker = walker ? null : new Bot({ dwell: 0.2 }); app.hud.walking = !!walker; break;
    case 'target': {
      const fs = sim.foes().filter(e => !e.passive && dist(e, p) < 50 * sim.k).sort((x, y) => dist(x, p) - dist(y, p));
      p.target = fs.length ? fs[(fs.indexOf(p.target) + 1) % fs.length] : null; if (!p.target) app.hud.warn('No targets nearby'); break;
    }
    default: app.hud.lastSlot = slotFor(a); app.input.press(a, true);
  }
  handle(g);
}

const slotFor = a => document.querySelector(app.input.device === 'touch' ? `#pads [data-act="${a}"]` : `.slot[data-a="${a}"]`);
/** A tap on the world picks the foe under the finger, or lets go of the one held. */
function tapWorld(x, y) {
  const g = app.game; if (!g || g.modal || !g.sim.canFight) return;
  const sim = g.sim, p = sim.p, V = app.view, A = {}, B = {}; let best = null, bd = T.tapSlopPx;
  for (const e of sim.foes()) {
    if (e.passive || dist(e, p) > 50 * sim.k) continue;
    V.project(e.x, e.y, e.z, A); V.project(e.x, e.y + V.heightOf(e), e.z, B); if (!A.on || !B.on) continue;
    const h = Math.max(1, A.y - B.y), cy = clamp(y, B.y, A.y), d = Math.max(0, Math.hypot(x - A.x, y - cy) - h * 0.2);
    if (d < bd) { bd = d; best = e; }
  }
  if (best) { p.target = p.target === best ? null : best; app.sound.play('ui', 0.6); } else p.target = null;
}

// ---------------------------------------------------------------- events
let held = [];
function handle(g) {
  if (g !== app.game) return;
  const evs = g.events.splice(0);
  // persistence and network never wait for a loading screen
  for (const e of evs) {
    if (e.k === 'save' && recording()) progress.checkpoint(g.d);
    else if (e.k === 'publish' && recording()) { progress.finish(g.score > 0 && prefs.diff !== 'story' ? g.score : null, g.d); progress.start(BOARD); }
    else if (e.k === 'cast') app.link.emit(EV.CAST, e.i);
    else if (e.k === 'heal') app.link.emit(EV.HEAL);
    else if ((e.k === 'level' && e.learned.length) || (e.k === 'relic' && e.major)) app.link.emit(EV.CHEER);
  }
  held.push(...evs);
  if (loading) return;
  if (app.view.sim !== g.sim) {
    app.sound.voice.stop(); app.input.clear(); walker = null; app.hud.walking = false;
    app.sound.voice.prepare(g.cur.ch);
    // rewards earned on the way out are still announced
    held = held.filter(e => ['chapter', 'relic', 'gear', 'credits', 'score', 'level', 'toast', 'zone', 'raidwon', 'sidedone', 'line', 'modal'].includes(e.k));
    loadZone(g).then(ok => { if (ok && app.game === g) { app.sound.hold = 0; app.sound.play('tele', 0.4); handle(g); } });
    return;
  }
  const all = held; held = [];
  for (const e of all) {
    app.view.handle(g, e); app.hud.handle(g, e);
    const sim = g.sim;
    switch (e.k) {
      case 'chapter': app.sound.voice.prepare(e.q.n); break;
      case 'step': walker = null; app.hud.walking = false; break;
      case 'hit': if (!e.ally && (e.heavy || e.crit)) app.input.rumble(0.4, 60); break;
      case 'hurt': app.input.rumble(0.6, 100); break;
      case 'kill':
        if (e.e.boss) app.input.rumble(1, 300);
        else if (Math.random() < T.barkChance * 0.5) { const al = sim.ents.filter(o => o.ally && !o.raider && BARKS[o.type.replace('g_', '')]); if (al.length) bark(al[Math.floor(Math.random() * al.length)].type.replace('g_', '')); }
        break;
      case 'wave': case 'aggro': {
        const foes = e.k === 'wave' ? (g.run?.foes?.length ? g.run.foes : g.side?.run?.foes || []) : [e.e];
        const al = sim.ents.filter(o => o.ally && !o.raider && BARKS[o.type.replace('g_', '')]);
        if (foes.some(f => f.type === 'titan')) bark('titan', 0);
        else if (foes.some(f => f.type === 'lich')) bark('lich', 0);
        else if (al.length && Math.random() < 0.6) bark(al[Math.floor(Math.random() * al.length)].type.replace('g_', ''), 6);
        else if (foes.some(f => f.type.startsWith('sixer') || f.type === 'raider') && Math.random() < 0.7) bark('sixer', 8);
        teach('fight', ['<b>Click</b> or {attack} to strike · <b>Right-click</b> or {shoot} for a bolt · {a0} for abilities', 'Tap the <b>sword</b> to strike and the <b>orb</b> for a bolt', '<b>X</b> strikes · <b>RT</b> fires a bolt · <b>RB</b> uses an ability']);
        break;
      }
      case 'warn': teach('dodge', ['Step out of the red zone or press {dodge} to dodge', 'Step out of the red zone or tap <b>dodge</b>', 'Step out of the red zone or press <b>B</b> to dodge']); break;
      case 'heal': if (sim.p.hp < sim.st.hp * 0.75 && Math.random() < T.barkChance) bark('heal', 20); break;
      case 'level': if (!sim.L.real && e.lvl > 3) bark('level', 4, { delay: 0.8 }); break;
      case 'died': if (!sim.L.real) bark('die', 0, { delay: 0.6 }); break;
      case 'raid': if (!g.modal && g.t > 5) bark('raid', 5); break;
      case 'raidwon': bark('raidwon', 0, { delay: 1 }); break;
      case 'sidedone': bark('sidedone', 0, { delay: 0.8 }); break;
      case 'fx': if (e.fx === 'transform' && g.ultraT > 0) bark('ultra', 0); break;
      case 'lore': { const h = app.quiet ? null : app.sound.voice.say(loreLine(e.n), 1); app.hud.caption(`Grail Diary · ${e.page[0]}`, e.page[1], h ? h.dur + 1.5 : 9, true); break; }
      case 'peersay': {
        app.hud.bubble(e.p.id, PHRASES[e.i]); app.hud.toast(`${e.p.name}: ${PHRASES[e.i]}`, '', e.here ? '' : ZONES[e.p.zone].name);
        if (prefs.barks) app.sound.voice.say(phraseLine(e.i, SKINS[e.p.skin]?.body.startsWith('civf') ? 1 : 0), 0, { gain: 0.8 });
        break;
      }
      case 'late': app.hud.hint(app.input.device === 'touch' ? 'Stuck? Try <b>Auto-walk</b>, or skip this objective from the menu.' : `Stuck? Press ${K('walk')} to auto-walk, or skip this objective from the menu.`, 7); break;
      case 'modal': if (e.m?.k === 'chapter') app.sound.voice.prepare(e.m.q.n + 1); break;
    }
  }
  app.sound.update(g, all, 0, app.view.yaw);
  app.ui.sync(); syncInput();
}

const K = a => `<kbd>${keyName(prefs.keys[a][0])}</kbd>`;
function teach(k, [keys, touch, pad], s = 6) {
  if (!prefs.hints || taught[k] || AUTO) return; taught[k] = 1;
  const d = app.input.device;
  app.hud.hint(d === 'touch' ? touch : d === 'pad' ? pad : keys.replace(/\{(\w+)\}/g, (_, a) => K(a)), s);
}
function hints(g) {
  if (g.modal || g.t < 1.5) return;
  const vet = g.d.ch > 9, p = g.sim.p;
  if (!vet && g.goal?.at) teach('move', ['{up}{left}{down}{right} to move · drag to look around · follow the gold marker', 'Drag on the left to move and on the right to look · follow the gold marker', 'Left stick moves · right stick looks · follow the gold marker']);
  else if (!vet && taught.move && g.t > 25 && !g.sim.L.indoor) teach('sprint', ['Hold {sprint} to sprint · {walk} walks you to the objective', 'Push the stick further to sprint', 'Click the left stick to sprint']);
  if (g.sim.canFight && p.hp < g.sim.st.hp * 0.5 && p.heals) teach('heal', ['Press {heal} to heal', 'Tap the green cross to heal', 'Press <b>LB</b> to heal'], 4);
  if (g.roam && !g.run && g.d.ch >= 2) teach('roam', ['Free roam · {map} opens the star map · {follow} resumes the story', 'Free roam · open the star map or tap <b>Resume story</b>', 'Free roam · D-pad left for the map, up to resume']);
  if (p.fly || g.sim.L.zeroG) teach('fly', ['Hold {jump} to fly', 'Hold <b>jump</b> to fly', 'Hold <b>A</b> to fly']);
}

function netLabel() {
  const n = $('net'), s = app.link.status, k = (app.game?.peers.size || 0) + 1;
  const t = s === 'live' ? (k > 1 ? `Live · ${k} gunters` : 'Live') : { off: mode === 'live' ? 'Offline' : 'Solo', connecting: 'Connecting', retrying: 'Reconnecting' }[s];
  if (n.textContent !== t) { n.textContent = t; n.dataset.s = s; }
}

// ---------------------------------------------------------------- loop
function adapt(dt) {
  if (TRAILER || params.has('q')) return;
  perf.t += dt; perf.n++;
  if (perf.t < 2.5) return;
  const fps = perf.n / perf.t, S = app.view.S; perf.t = perf.n = 0;
  let d = S.scale;
  if (fps < 38 && d > 0.6) { d = Math.max(0.6, d - 0.1); perf.good = 0; }
  else if (fps > 57 && d < 1 && ++perf.good > 3) { d = Math.min(1, d + 0.05); perf.good = 0; }
  // Still struggling at the smallest size: step the automatic tier down.
  perf.bad = fps < 24 && d <= 0.6 && screen === 'play' && !app.game?.modal ? perf.bad + 1 : 0;
  if (perf.bad >= 4 && prefs.quality === 'auto' && S.qname !== 'min') {
    perf.bad = 0; autoQ = LEVELS[Math.max(1, LEVELS.indexOf(S.qname) - 1)]; setQuality(autoQ);
    app.hud.toast('Graphics lowered', '', 'Change this in Settings'); return;
  }
  if (d !== S.scale) { S.scale = d; S.resize(...viewSize()); }
}
function stepGame(g, h) {
  if (app.bot) {
    if (g.modal?.k === 'game') { app.arcade.tick(h, app.bot); g.step(h, {}); }
    else if (g.modal?.k === 'chapter' && QUICK) g.step(h, {});
    else g.step(h, app.bot.input(g, h));
    return;
  }
  if (g.modal?.k === 'game') app.arcade.tick(h);
  let inp = g.modal ? {} : app.input.read(app.view.yaw);
  if (walker && !g.modal) {
    if (inp.mx || inp.mz || inp.fire || inp.press || inp.jump || inp.use || !g.goal?.at || g.goal.fighting) { walker = null; app.hud.walking = false; }
    else {
      inp = { mx: 0, mz: 0 };
      if (g.prompt?.story && dist(g.sim.p, g.goal.at) < 3.5 * g.sim.k) { inp.use = true; walker = null; app.hud.walking = false; }
      else walker.walk(g, g.goal.at, h, inp);
    }
  }
  app.view.autoCam = !!walker;
  if (inp.press) app.hud.lastSlot = slotFor(inp.press);
  g.step(h, inp);
}
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now;
  const dt = Math.min(raw, 0.1);
  app.input.pollPad();
  if (loading) return;
  if (screen === 'title' && demo) { demo.sim.step(dt); demo.sim.events.length = 0; app.view.render(demo, dt); app.sound.update(null, [], dt); adapt(raw); return; }
  const g = app.game;
  if (screen !== 'play' || !g) return;
  const [dx, dy, dz] = app.input.camera(dt);
  if (!g.modal) { app.view.orbit(dx, dy); if (dz) app.view.zoomBy(dz); }
  const h = 1 / T.stepHz, rate = QUICK ? 4 : g.modal ? 1 : prefs.speed;
  acc += (QUICK ? Math.min(raw, 0.25) : dt) * rate;
  let n = 0; const maxN = T.maxCatchUpSteps * (QUICK ? 10 : 1), sim0 = g.sim;
  while (acc >= h && n++ < maxN && g.sim === sim0) { stepGame(g, h); acc -= h; }
  if (n >= maxN) acc = 0;
  app.link.update(dt); netLabel();
  handle(g);
  if (loading || app.game !== g) return;
  app.sound.update(g, [], dt, app.view.yaw);
  app.ui.update(dt); syncInput();
  if (g.events.length) { handle(g); if (loading) return; }
  hints(g);
  app.arcade.draw();
  // the world rests behind an opaque arcade screen
  if (!(g.modal?.k === 'game' && g.modal.t > 0.5)) app.view.render(g, dt * (g.modal ? 1 : prefs.speed));
  app.hud.update(g, dt, app.input.device);
  adapt(raw);
}

// ---------------------------------------------------------------- menus
function applyPrefs() {
  const { view, sound, game } = app;
  if (view) Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion });
  if (sound) { sound.setMuted(prefs.muted); for (const k of ['music', 'sfx', 'voice']) sound.setVolume(k, prefs[k]); }
  if (game) { game.diff = prefs.diff; game.sim.diff = DIFFICULTY[prefs.diff]; }
  document.documentElement.style.setProperty('--scale', prefs.scale); document.documentElement.style.setProperty('--sub', prefs.subSize);
  if (app.hud) app.hud.slots = null;
}
const wantQuality = () => { const q = params.get('q'); return LEVELS.includes(q) && q !== 'auto' ? q : TRAILER ? 'high' : prefs.quality === 'auto' ? null : prefs.quality; };
async function setQuality(q) {
  if (q === app.view.S.qname || loading) return;
  loading = true; try { app.view.S.scale = 1; await app.view.setQuality(q); $('scene').dataset.quality = q; if (demo) demoCam(); const g = app.game || demo; if (g) app.view.render(g, 0.016); } finally { loading = false; last = performance.now(); }
}
// A phone that ran out of graphics memory starts one tier lower next time.
const LOST = 'ready-player-one.lost-v1';

function buildOptions() {
  const box = $('opts'); box.replaceChildren();
  const head = t => { const h = document.createElement('h3'); h.textContent = t; box.append(h); };
  const row = (label, ctl, note) => { const r = document.createElement('div'); r.className = 'opt'; const l = document.createElement('label'); l.textContent = label; if (note) { const s = document.createElement('small'); s.textContent = note; l.append(s); } const c = document.createElement('div'); c.className = 'ctl'; c.append(...ctl); r.append(l, c); box.append(r); ctl[0].setAttribute('aria-label', label); };
  const set = app.setPref;
  const slider = (k, label, lo = 0, hi = 1, note, step = 0.05) => { const i = document.createElement('input'), o = document.createElement('output'); i.type = 'range'; i.min = lo; i.max = hi; i.step = step; i.value = prefs[k]; i.id = 'o-' + k; const f = () => o.textContent = Math.round(i.value * 100) + '%'; f(); i.oninput = () => { f(); set(k, +i.value); }; row(label, [i, o], note); return i; };
  const toggle = (k, label, note) => { const b = document.createElement('button'); b.id = 'o-' + k; const f = () => { b.setAttribute('aria-pressed', String(prefs[k])); b.textContent = prefs[k] ? 'On' : 'Off'; }; f(); b.onclick = () => { set(k, !prefs[k]); f(); app.sound.play('ui'); }; row(label, [b], note); };
  const select = (k, label, opts, note, after) => { const s = document.createElement('select'); s.id = 'o-' + k; for (const [v, t] of opts) s.add(new Option(t, v)); s.value = prefs[k]; s.onchange = () => { set(k, s.value); after?.(); }; row(label, [s], note); };
  head('Voices and sound');
  slider('voice', 'Voices').onchange = () => app.sound.voice.say(BARKS.shop[0], 1);
  slider('music', 'Music'); slider('sfx', 'Effects'); toggle('muted', 'Mute all');
  toggle('subs', 'Subtitles', 'Subtitles always show when voices are off'); slider('subSize', 'Subtitle size', 0.8, 1.6, '', 0.1);
  toggle('auto', 'Auto-advance dialogue', 'Conversations flow like an audiobook'); toggle('barks', 'Battle chatter');
  head('Graphics');
  const names = { min: 'Lowest', low: 'Low (phones)', medium: 'Medium', high: 'High', ultra: 'Ultra' };
  select('quality', 'Quality', LEVELS.map(l => [l, l === 'auto' ? (autoQ ? `Auto (${names[autoQ]})` : 'Auto') : names[l]]), 'Lower this if the frame rate drops.', async () => {
    await setQuality(wantQuality() || autoQ || 'medium');
  });
  slider('shake', 'Screen shake'); slider('flash', 'Flashes'); slider('motion', 'Camera motion'); slider('scale', 'Interface size', 0.8, 1.5, '', 0.1); toggle('numbers', 'Damage numbers');
  head('Gameplay');
  select('diff', 'Difficulty', Object.entries(DIFFICULTY).map(([k, d]) => [k, d.label]), 'Story is gentler and stays off the leaderboard.');
  slider('speed', 'Game speed', 0.5, 1, 'Slow the action down', 0.1); toggle('hints', 'Control hints'); toggle('skipGames', 'Offer to skip arcade games');
  head('Controls');
  slider('sens', 'Look sensitivity', 0.4, 2); toggle('invert', 'Invert vertical look'); if (!coarse) toggle('toggleSprint', 'Toggle sprint', 'Press once instead of holding'); if (!coarse || navigator.vibrate) toggle('rumble', 'Vibration');
  if (!coarse) {
    head('Key bindings');
    for (const [a, label] of ACTIONS) {
      const b = document.createElement('button'); b.id = 'k-' + a; b.textContent = prefs.keys[a].map(keyName).join(' / ') || '—';
      b.onclick = () => { b.textContent = 'Press a key…'; app.input.capture = code => { if (code !== 'Escape' || a === 'pause') { for (const k in prefs.keys) prefs.keys[k] = prefs.keys[k].filter(c => c !== code); prefs.keys[a] = [code, ...DEFAULT_KEYS[a].slice(1).filter(c => c !== code && !Object.values(prefs.keys).some(l => l.includes(c)))]; if (!prefs.keys.pause.length) prefs.keys.pause = ['Escape']; savePrefs(); applyPrefs(); } const y = box.scrollTop; buildOptions(); box.scrollTop = y; }; };
      row(label, [b]);
    }
    const r = document.createElement('button'); r.textContent = 'Reset keys'; r.onclick = () => { prefs.keys = clone(DEFAULT_KEYS); savePrefs(); applyPrefs(); buildOptions(); }; row('', [r]);
  }
}
function buildHelp() {
  const k = a => prefs.keys[a].map(c => `<kbd>${keyName(c)}</kbd>`).join('');
  const rows = [['Move', `${k('up')}${k('left')}${k('down')}${k('right')}`, 'Left stick', 'Left stick'], ['Look', `Drag mouse · ${k('camL')}${k('camR')}`, 'Drag right side', 'Right stick'], ['Interact', k('use'), 'Tap prompt', 'Y'], ['Jump / fly', k('jump'), 'Arrow', 'A'], ['Sprint', k('sprint'), 'Push stick far', 'L3'],
    ['Attack', `Click · ${k('attack')}`, 'Sword', 'X'], ['Ranged bolt', `Right click · ${k('shoot')}`, 'Orb', 'RT'], ['Dodge', k('dodge'), 'Swirl', 'B'], ['Heal', k('heal'), 'Cross', 'LB'], ['Abilities', `${k('a0')}–${k('a4')}`, 'Outer ring', 'RB · hold LT + face'], ['Next target', k('target'), 'Tap a foe', 'R3'], ['Zoom', 'Mouse wheel', 'Pinch right side', '—'],
    ['Travel onward', k('follow'), 'Objective button', 'D-pad ↑'], ['Auto-walk', k('walk'), 'Auto-walk', '—'], ['Mount', k('mount'), 'Ride', 'D-pad ↓'], ['Star map', k('map'), 'Map icon or menu', 'D-pad ←'], ['Character', k('hero'), 'Person icon or menu', 'Back'], ['Journal', k('journal'), 'Book icon or menu', 'Menu'], ['Emotes', k('emote'), 'Chat icon or menu', 'D-pad →'], ['Beta Capsule', k('ultra'), 'Transform', '—'], ['Menu', k('pause'), '☰', 'Start']];
  $('helptable').innerHTML = '<tr><th></th><th>Keyboard & mouse</th><th>Touch</th><th>Gamepad</th></tr>' + rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('');
}

function bindUi() {
  const on = (id, fn, snd = 'ui') => $(id).addEventListener('click', () => { app.sound.play(snd); fn(); });
  on('play', () => launch('live')); on('solo', () => launch('solo'));
  for (const id of ['pause', 'pause2', 't-menu']) onTap($(id), () => { app.sound.play('ui'); pause(); });
  on('resume', resume); on('quit', toTitle, 'back');
  onTap($('net'), () => { app.sound.play('ui'); action('social'); });
  on('skipstep', () => { resume(); app.sound.voice.stop(); app.game.skipStep(); handle(app.game); });
  on('unstuck', () => { resume(); const s = app.game.sim; s.place(s.checkpoint || s.L.spawn); app.view.snapCam(app.game); });
  for (const b of document.querySelectorAll('[data-panel]')) onTap(b, () => { b.blur(); action(b.dataset.panel); });
  for (const b of document.querySelectorAll('[data-open]')) b.onclick = () => { app.sound.play('ui'); resume(); app.game.panel(b.dataset.open); handle(app.game); };
  const open = id => { if (id === 'dlg-settings') buildOptions(); else if (id === 'dlg-help') buildHelp(); else $('chlist').innerHTML = chapterList(progress.data.ch, false, prefs.allChapters); $(id).showModal(); };
  on('settings', () => open('dlg-settings')); on('settings2', () => open('dlg-settings')); on('help', () => open('dlg-help')); on('help2', () => open('dlg-help')); on('chapters', () => open('dlg-chapters'));
  $('chlist').onclick = e => {
    const b = e.target.closest('[data-do]'); if (!b) return;
    const k = b.dataset.do, v = +b.dataset.v;
    if (k === 'all') { app.sound.play('ui'); prefs.allChapters = !!v; savePrefs(); $('chlist').innerHTML = chapterList(progress.data.ch, false, prefs.allChapters); if (!e.detail) $('chlist').querySelector('button')?.focus(); return; }
    $('dlg-chapters').close(); launch('live', k === 'replay' ? { replay: v } : k === 'visit' ? { visit: v } : {});
  };
  for (const d of document.querySelectorAll('dialog')) {
    d.querySelector('[data-close]').onclick = () => { app.sound.play('back'); d.close(); };
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
    d.addEventListener('close', () => { app.input.capture = null; });
    d.addEventListener('cancel', e => { if (app.input.capture) e.preventDefault(); });
  }
  const I = app.input;
  I.onAction = a => action(a); I.onTap = tapWorld;
  I.onDevice = () => syncInput();
  I.onKey = (code, down, a, e) => {
    const g = app.game;
    if (screen === 'paused') { if (down && !e.repeat && (code === 'Escape' || a === 'pause')) { resume(); return true; } return false; }
    if (screen !== 'play' || !g || loading) return false;
    syncInput(); // a key pressed straight after closing a conversation or panel still counts
    if (!g.modal) return false;
    if (!down) { if (g.modal.k === 'game') app.arcade.key(code, false); return false; }
    if (e.repeat && g.modal.k !== 'game') return code === 'Space' || code === 'Enter';
    if (app.ui.key(code, a)) return true;
    if ((code === 'Escape' || a === 'pause') && g.modal.k !== 'game') { pause(); return true; }
    return false;
  };
  I.onPadMenu = i => {
    const dlg = document.querySelector('dialog[open]');
    if (dlg) { if (i === 1) dlg.close(); return; }
    if (screen === 'title') { if (i === 0 || i === 9) launch('live'); return; }
    if (screen === 'paused') { if (i === 0 || i === 1 || i === 9) resume(); return; }
    const m = app.game?.modal; if (!m || screen !== 'play') return;
    if (m.k === 'game' && m.phase === 'play') { if (i === 9) pause(); return; }
    if (m.k === 'talk') { if (i === 0) app.ui.next(); else if (i === 3) app.ui.skip(); else if (i === 9) pause(); return; }
    if (i === 1) { if (m.k === 'panel') app.ui.closePanel(); else if (m.k === 'game') app.arcade.end(m.g.won && m.story ? 'go' : 'quit'); return; }
    if (i === 9) return pause();
    const root = { choose: 'ask', quiz: 'ask', chapter: 'card', panel: 'panel', game: 'aover' }[m.k];
    const bs = [...$(root).querySelectorAll('button:not(:disabled)')].filter(b => b.offsetParent), at = bs.indexOf(document.activeElement);
    if (i === 0) (bs[at] || bs[0])?.click();
    else if (i >= 12 && i <= 15) { const b = bs[(at + (i === 12 || i === 14 ? -1 : 1) + bs.length) % bs.length]; b?.focus(); b?.scrollIntoView({ block: 'nearest' }); }
  };
  const hide = () => { persist(); if (screen === 'play' && !QUICK) pause(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); else last = performance.now(); });
  addEventListener('pagehide', hide);
}
function resize() { const [w, h] = viewSize(); app.view.resize(w, h); app.hud.resize(w, h); if (screen === 'paused' && app.game && !loading) app.view.render(app.game, 0); }

async function boot() {
  fillIcons();
  try {
    const [V, A] = await Promise.all([import('./view.js'), import('./gfx/assets.js')]);
    G = { ...V, progress: A.progress };
    document.fonts?.load('16px Michroma').catch(() => {});
    try { app.view = await V.View.create($('scene'), wantQuality(), { fixed: TRAILER }); }
    catch (e) { console.warn(e); return fail('Ready Player One needs WebGL 2 and a working connection. Try a current browser with hardware acceleration turned on.'); }
  } catch (e) { console.warn(e); return fail('The game failed to load. Check your connection and try again.'); }
  if (!wantQuality()) {
    autoQ = app.view.S.qname; const lost = LEVELS.indexOf(store.get(LOST));
    if (lost > 0 && LEVELS.indexOf(autoQ) > lost) { autoQ = LEVELS[lost]; app.view.S.setQuality(autoQ); }
  }
  $('scene').dataset.quality = app.view.S.qname;
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); persist(); if (autoQ && !TRAILER) store.set(LOST, LEVELS[Math.max(1, LEVELS.indexOf(autoQ) - 1)]); fail('The graphics context was lost. Reload to carry on from your last save.'); });
  app.input = new Input($('scene'), prefs); document.body.classList.toggle('touch', app.input.device === 'touch' && !TRAILER); app.input.bindTouch($('touch'));
  app.sound = new Sound(prefs); app.link = new Link(() => netLabel()); app.link.emote = () => app.view.emote?.k;
  app.sound.onReady = () => { if (app.game) { app.sound.voice.prepare(app.game.cur.ch); setTimeout(() => { if (app.ui.m?.k === 'talk' && !app.ui.h) app.ui.speak(); }, 100); } };
  app.hud = new Hud(app.view, prefs, action); app.ui = new UI(app); app.arcade = new Cabinet(app);
  applyPrefs(); resize(); addEventListener('resize', resize);
  // iOS settles its toolbars a moment after rotating
  addEventListener('orientationchange', () => { setTimeout(resize, 150); setTimeout(resize, 500); });
  if (window.ResizeObserver) new ResizeObserver(() => { const [w, h] = viewSize(); if (w !== app.hud.w || h !== app.hud.h) resize(); }).observe($('game'));

  if (TRAILER) {
    const { installTrailer } = await import('./trailer.js');
    $('loading').hidden = true; document.body.dataset.screen = 'trailer';
    await installTrailer(app);
    return;
  }
  bindUi();
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('ready-player-one', { initial: blank(), valid: validSave, legacy: () => null, describe }); } catch { /* memory only */ }
  progress.mount?.({ hosts: [$('host')], boards: { [BOARD]: 'Hunt score' }, describe, apply: refresh, formatScore: fmt, ready: c => app.link.setClient(c) });
  await toTitle();
  if (screen === 'error') return;
  last = performance.now(); requestAnimationFrame(frame);
  const offline = () => { if (!app.link.client) { app.link.unavailable = true; if (app.link.status === 'connecting') app.link.set('off'); } };
  const watch = new MutationObserver(() => { if (document.querySelector('.labs-offline')) { offline(); watch.disconnect(); } });
  watch.observe($('host').parentNode, { childList: true });
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
  if (DEBUG) {
    Object.assign(app, { launch, action, handle, pause, resume, toTitle, T, FEEL, Game, saveAt, Bot, STORY });
    Object.defineProperties(app, { screen: { get: () => screen }, loading: { get: () => loading } });
    window.RPO = app;
  }
}
boot();
