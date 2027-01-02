// Boot, screens and the main loop.
import { T, F, DIFFICULTY } from '../core/tuning.js';
import { Game, emptyInput } from '../core/game.js';
import { Bot } from '../core/bot.js';
import { Coop } from '../core/coop.js';
import { MODE } from '../core/net.js';
import * as S from '../core/state.js';
import { ABILITIES, BOSSES } from '../core/data.js';
import { bossLine } from '../core/spoken.js';
import { CHAPTERS } from '../story/chapters.js';
import { rng, clamp } from '../core/util.js';
import { Input, BINDABLE, keyName, codeOf } from './input.js';
import { Link } from './live.js';
import { Sound, findLine, packOf } from './audio.js';
import { Cues, lineKey, songFor } from './cues.js';
import { Hud, quickItem } from './hud.js';
import { Menu } from './menu.js';
import { Scenes } from './scenes.js';
import { $, esc, el, btn, text, show, cls } from './dom.js';

const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1: an autopilot plays a shortened chapter for automated tests. Nothing is recorded.
const QUICK = params.has('quick');
const AUTO = QUICK || params.has('autoplay');
const fmt = n => Math.round(n).toLocaleString('en-US');

// ---------------------------------------------------------------- preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const PREF = 'dungeon-crawler-carl.prefs-v1', AUTOQ = 'dungeon-crawler-carl.autoq-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const LEVELS = ['auto', 'min', 'low', 'medium', 'high', 'ultra'];
const prefs = { quality: 'auto', music: 0.6, sfx: 0.8, voice: 1, muted: false, subs: true, auto: true, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, rumble: !calm, blood: true, follow: true,
  invert: false, sens: 1, ui: 1, nums: true, chat: true, hints: true, diff: 'normal', online: true, ai: true, unlock: false, speed: 1, keys: {} };
const saved = TRAILER ? null : store.get(PREF);
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  for (const [a] of BINDABLE) if (typeof saved.keys?.[a] === 'string') prefs.keys[a] = saved.keys[a];
}
if (!LEVELS.includes(prefs.quality)) prefs.quality = 'auto';
if (!DIFFICULTY[prefs.diff]) prefs.diff = 'normal';
prefs.speed = clamp(prefs.speed, 0.6, 1); prefs.ui = clamp(prefs.ui, 0.8, 1.4); prefs.sens = clamp(prefs.sens, 0.4, 2.5);
const savePrefs = () => { if (!TRAILER) store.set(PREF, prefs); };

// ---------------------------------------------------------------- progress
/** Share of the saved chapter already played, in percent. */
const through = d => { const m = S.placeOf(d); return m ? Math.round((m.beat + m.phase / 3) / CHAPTERS[d.ch - 1].beats.length * 100) : 0; };
const describe = d => d.ch ? `${d.done ? 'Crawl complete' : `Chapter ${d.ch} of ${CHAPTERS.length}`}${through(d) ? ` (${through(d)}% through)` : ''} · ${fmt(d.score)} points · ${fmt(d.kills)} kills` : 'No progress yet';
let progress = { data: { ...S.SAVE0 }, start() {}, finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = d; }, menu() {}, hold() {} };

// ---------------------------------------------------------------- state
let G, stage, view, hud, input, sound, link, menu, scenes, noise, autoQ;
let game = null, demo = null, coop = null, bot = null, cues = new Cues(), screen = 'loading';
let acc = 0, last = 0, runId = 0, loading = false, taught = {}, startState = null, pendingAch = [], songT = 0, gov = null, inp = emptyInput(), holdT = 0, ranked = true;
const loaded = new Set();

function setLoad(f, t, k) { $('loadbar').style.setProperty('--v', f); if (t) text($('loadtext'), t); if (k) text($('loadkicker'), k); }
function loadingScreen(on) {
  const l = $('loading'); loading = on;
  if (on) { l.hidden = false; l.classList.remove('done'); document.body.dataset.loading = '1'; }
  else { l.classList.add('done'); delete document.body.dataset.loading; setTimeout(() => { if (l.classList.contains('done')) l.hidden = true; }, 450); }
}
function fail(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; document.body.dataset.screen = 'error'; screen = 'error'; $('reload').onclick = () => location.reload(); }
const timeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms))]);
async function worldReady() { for (let i = 0; i < 500 && !view.syncWorld(); i++) await new Promise(r => setTimeout(r, 10)); }

function showScreen(name) {
  screen = name; document.body.dataset.screen = name;
  show($('title'), name === 'title'); show($('pausemenu'), name === 'paused'); show($('hud'), name === 'play' || name === 'paused');
  input.enabled = name === 'play'; input.clear(); syncDevice();
  if (name !== 'play') for (const k of ['_amb', '_cave', '_motor']) sound.loop(k, 0);
}
function syncDevice() {
  const d = input.device; cls(document.body, 'touch', d === 'touch'); cls(document.body, 'pad', d === 'pad');
  show($('touch'), d === 'touch' && screen === 'play');
  if (view) view.cam.touch = d !== 'keys';
  if (hud) hud.slowT = 0;
}

// ---------------------------------------------------------------- title backdrop
function makeDemo() {
  const g = new Game({ ch: 26, beat: 0, seed: 5, god: true });
  g.noFeats = true; g.ch = { ...g.ch, n: 27, cast: [], beats: [{ t: 'talk', pre: [] }] };
  g.s = S.stateAt(27, rng(3)); g.bi = -1; g.beat = { t: 'talk' }; g.goal = null; g.line = null; g.queueL = []; g.after = null;
  g.ents = []; g.loadSet('hall', 'road'); g.setDonut('follow'); g.refresh(); g.mode = 'idle';
  g.place(-0.6, 60); g.carl.yaw = 0.3; g.carl.pose = 'armsCrossed';
  g.cat.fixed = true; g.cat.x = -1.75; g.cat.z = 60.6; g.cat.y = 0.6; g.cat.yaw = 0.15; g.donutMode = 'stay';
  g.demo = true; g.events.length = 0;
  return g;
}
function demoCam(cam, v) {
  const wide = cam.aspect > 1, t = v.time, a = 0.12 + Math.sin(t * 0.12) * 0.1, d = wide ? 4.6 : 8.6, cx = -1.15, cz = 60.3;
  cam.position.set(cx + Math.sin(a) * d, 1.15 + Math.sin(t * 0.2) * 0.04, cz + Math.cos(a) * d);
  cam.fov = wide ? 40 : 52;
  if (wide) { const s = 1.35 * Math.min(1.3, cam.aspect / 1.6); cam.lookAt(cx - Math.cos(a) * s, 1.15, cz + Math.sin(a) * s); } else cam.lookAt(cx, -1.85, cz);
  v.stage.focus.set(cx, 0, cz - 8);
}
async function toTitle() {
  const id = ++runId; link.leave(); sound.hush(); sound.pauseVoice(false);
  game = coop = bot = null; scenes.bind(null); hud.reset(); $('vignette').style.opacity = 0;
  progress.menu(); refreshTitle();
  demo = makeDemo();
  if (!loaded.has('demo')) { showScreen('loading'); setLoad(0.6, 'Waking the cat', 'Dungeon Crawler Carl'); loadingScreen(true); await G.preload({ set: 'hall', cast: [], beats: [] }); loaded.add('demo'); if (id !== runId) return; }
  if (easing()) { view.clear(); view.g = null; makeStage(autoQ); }
  view.bind(demo); view.override = demoCam; view.torchOn = false; view.cam.cine = null;
  await worldReady(); if (id !== runId) return;
  for (let i = 0; i < 20; i++) view.update(0.1);
  view.render();
  showScreen('title'); loadingScreen(false); sound.music('explore');
  if (!coarse) $('play').focus({ preventScroll: true });
  // have the next chapter's voices ready
  if (!QUICK) sound.fetchPack(packOf(progress.data.ch || 1));
}
function refreshTitle() {
  const d = progress.data, c = CHAPTERS[(d.ch || 1) - 1], m = S.placeOf(d);
  text($('playlabel'), d.ch ? (d.done && d.ch === CHAPTERS.length && !m ? 'Replay the epilogue' : 'Continue') : 'Enter the dungeon');
  text($('playsub'), d.ch ? `Chapter ${c.n} · ${c.title}${through(d) ? ` · ${through(d)}%` : ''}` : '');
  document.body.dataset.saved = d.ch ? `${d.ch}.${m ? m.beat : 0}` : '';
  show($('newgame'), !!d.ch);
  text($('record'), d.ch ? describe(d) : 'A fully voiced, unofficial fan adaptation of the first book.');
  for (const b of $('diffs').children) b.setAttribute('aria-checked', String(b.dataset.d === prefs.diff));
  for (const b of $('modes').children) b.setAttribute('aria-checked', String((b.dataset.m === 'live') === prefs.online));
}

// ---------------------------------------------------------------- flow
async function launch(ch, o = {}) {
  const id = ++runId; link.leave(); sound.hush(); sound.pauseVoice(false);
  ch = clamp(ch | 0 || 1, 1, CHAPTERS.length);
  const C = CHAPTERS[ch - 1];
  game = coop = bot = null; demo = null; scenes.bind(null);
  showScreen('loading'); setLoad(0.05, C.title, `Chapter ${ch}`); loadingScreen(true);
  const voices = QUICK ? null : sound.useChapter(ch);
  await G.preload(C, f => { if (id === runId) setLoad(0.05 + f * 0.85); }, coarse);
  if (voices && prefs.voice > 0 && !prefs.muted) await timeout(voices, 6000);
  if (id !== runId) return;
  const seed = QUICK ? 7 : (Math.random() * 2 ** 31) >>> 0;
  const resume = o.resume && progress.data.ch === ch ? S.placeOf(progress.data) : null;
  const state = o.state ? S.clone(o.state) : S.fromSave(progress.data, rng(seed), ch, !!resume);
  startState = resume ? S.fromSave(progress.data, rng(seed), ch) : S.clone(state);
  const g = game = new Game({ ch, resume, beat: o.beat || (QUICK && C.beats.length > 4 ? C.beats.length - 4 : 0), seed, state, diff: prefs.diff, quick: QUICK, god: QUICK || params.has('god'), staged: true, voiceLen: (w, t) => sound.audible ? sound.length(lineKey(w, t)) : 0, voiceBusy: () => sound.busy && sound.speaking.prio >= 4.5 && !sound.speaking.silent });
  ranked = DIFFICULTY[prefs.diff].ranked && !g.unranked;
  g.resumed = !!resume && (resume.beat > 0 || resume.phase > 0);
  coop = new Coop(g, { seed, ai: prefs.ai });
  bot = AUTO ? new Bot(g, { delay: QUICK ? 0.5 : 1.2, skill: 0.9 }) : null;
  cues = new Cues(seed); pendingAch = []; acc = 0; songT = 0;
  if (easing()) { view.clear(); view.g = null; makeStage(autoQ); }
  view.bind(g); view.override = null; view.cam.auto = AUTO; view.cam.cine = null; view.cam.partner = null; view.cam.speaker = null;
  hud.reset(); scenes.bind(g);
  await worldReady(); if (id !== runId) return;
  setLoad(1);
  progress.start(MODE);
  autosave(g);
  document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
  showScreen('play'); loadingScreen(false);
  if (prefs.online && !QUICK) link.attach(coop);
  chapterBanner(g);
  flush(); view.update(0.016); hud.update(g, 0.016, coop); scenes.update(0);
  sound.music(songFor(g));
  last = performance.now();
}
function chapterBanner(g) { document.body.dataset.ch = g.ch.n; hud.banner(g.ch.n === 1 ? 'Chapter 1 · Seattle' : `Chapter ${g.ch.n} · Floor ${g.ch.floor}`, g.ch.title, g.resumed ? 'Welcome back, crawler' : '', 2.6); }
/** Saves the player's place. Called on story transitions, on pause and when leaving. */
function autosave(g = game) {
  if (!g || AUTO) return;
  if (!ranked || prefs.speed < 1) g.unranked = true;
  const m = g.mark();
  const d = m ? S.toSave(m.s, progress.data, m) : S.toSave(g.s, progress.data);
  progress.checkpoint(d);
  document.body.dataset.saved = `${d.ch}.${d.beat}`;
}
function next() {
  const g = game; if (!g || g.mode !== 'end' || g.result.last) return;
  launch(g.ch.n + 1, { state: g.s });
}
function pause() {
  if (screen !== 'play' || !game) return;
  const g = game, q = g.goal;
  text($('pausekicker'), `Chapter ${g.ch.n} · ${g.ch.title}`);
  autosave(g);
  text($('pausenote'), (q && !q.done && q.text ? q.text.replace(/[.!?]?$/, m => m || '.') + ' ' : '') + 'Your progress saves automatically.');
  show($('skipstep'), g.mode === 'play' && !!q && !q.done);
  sound.pauseVoice(true); showScreen('paused'); $('resume').focus({ preventScroll: true });
}
function resume() { if (screen !== 'paused') return; showScreen('play'); sound.pauseVoice(false); last = performance.now(); acc = 0; document.activeElement?.blur?.(); }
function quit() { autosave(); toTitle(); }

function chapterEnd(g, r) {
  if (!AUTO) {
    const d = S.toSave(g.s, progress.data); document.body.dataset.saved = `${d.ch}.0`;
    progress.finish(ranked && !r.skipped && prefs.speed >= 1 && !g.god && r.score > 0 ? Math.min(9999999, r.score) : null, d);
  }
  const nx = CHAPTERS[r.ch];
  if (nx && !QUICK) { G.preload(nx).catch(() => {}); sound.fetchPack(packOf(nx.n)); }
}

// ---------------------------------------------------------------- events
function rumble(k, ms) {
  if (!prefs.rumble) return;
  try {
    if (input.device === 'pad') for (const p of navigator.getGamepads?.() || []) p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: k, weakMagnitude: k });
    else if (input.device === 'touch') navigator.vibrate?.(Math.min(ms, 60));
  } catch { /* unsupported */ }
}
function flush(dt = 0) {
  const g = game; if (!g) return;
  const evs = g.drain(); let dirty = false;
  if (evs.length) {
    coop.observe(evs); view.handle(evs);
    for (const e of evs) switch (e.t) {
      case 'bark': { const v = sound.line(lineKey(e.who, e.text), 4.5); hud.bark(e.who, e.text, (v && !v.silent ? v.d : e.dur || 3.5) + 0.4); break; }
      case 'card': { const v = sound.line(lineKey('card', e.text), 4.5); hud.bark('card', e.text, (v && !v.silent ? v.d : 5) + 0.4, e.title); break; }
      case 'ach': if (!e.staged && e.feat) { const k = lineKey('ach', e.text), d = sound.length(k); if (d && sound.audible) { e.dur = Math.max(T.toastS, d); if (pendingAch.length < 3) pendingAch.push({ k, t: 40 }); } } break;
      case 'boss': { const k = lineKey('boss', bossLine(e.def)), v = sound.line(k, 4.8, 0.5); if (v && !v.silent) { g.goal.intro = clamp(v.d + 0.6, T.introS, T.introVoiceMaxS); g.goal.barkT = v.d; } break; }
      case 'fight': if (g.goal?.skippedIntro && sound.speaking?.prio === 4.8) { sound.hush(); g.goal.barkT = 0.8; } break;
      case 'end': chapterEnd(g, e); break;
      case 'beat': case 'over': case 'gear': dirty = true; break;
      case 'dead': dirty = true; sound.hush(); pendingAch = []; rumble(1, 300); break;
      case 'hurt': if (!e.dot) rumble(0.5, 90); break;
      case 'hit': if (e.src === g.p && (e.kind === 'heavy' || e.kind === 'stomp')) rumble(0.3, 50); break;
      case 'blast': rumble(0.6, 150); break;
      case 'refuse': if (e.why === 'Donut is out of mana') { const r = sound.say('dmana', 1); if (r) hud.bark(r.who, r.text, r.dur + 0.5); } break;
      case 'mode': dirty = true; if (e.m !== 'play') input.clear(); else if (sound.speaking?.prio === 6) sound.hush(); hud.slowT = 0; break;
      case 'goaldone': if (e.g.kind === 'fight' || e.g.kind === 'boss') hud.hintT = Math.min(hud.hintT, 0.5); break;
    }
    hud.handle(g, evs); scenes.handle(g, evs);
    if (dirty && g.mode !== 'end') autosave(g);
  }
  for (const c of cues.frame(g, evs, dt, view.cam.yaw)) {
    if (c.voice) {
      if (c.voice === 'ach' || (c.voice === 'boss' && sound.speaking?.prio === 4.8)) continue;
      if (g.mode === 'talk' && c.prio < 4) continue;
      if (c.prio < 4 && g.goal?.barks?.length && g.goal.barkT < 1.5) continue;
      const r = sound.say(c.voice, c.prio); if (r && g.mode === 'play') hud.bark(r.who, r.text, r.dur + 0.6);
    } else sound.play(c.name, c.vol, c);
  }
}

function teach(k, keys, touch, pad, dur = 5) {
  if (!prefs.hints || AUTO || taught[k] || hud.hintT > 0.5) return;
  taught[k] = 1; hud.hint(input.device === 'touch' ? touch : input.device === 'pad' ? pad || touch : keys, dur);
}
const K = a => `<kbd>${esc(keyName(input.keyFor(a)))}</kbd>`;
function hints(g) {
  const q = g.goal, p = g.p; if (g.mode !== 'play' || !q || q.done) return;
  if (g.ride) return teach('ride', `${K('left')} ${K('right')} steer · ${K('roll')} boost` + (g.ride.chaser ? ` · <kbd>Click</kbd> drop bombs` : ''), 'Steer with the stick · tap the roll button to boost' + (g.ride.chaser ? ' · punch to drop bombs' : ''));
  if (q.t > 0.6 && g.ch.n <= 2) teach('move', `${K('fwd')}${K('left')}${K('back')}${K('right')} to move · drag to look around`, 'Drag on the left to move · drag on the right to look', 'Left stick moves · right stick looks');
  if (q.kind === 'fight' && q.engaged && g.foes().length) {
    if (!taught.fight) teach('fight', `<kbd>Click</kbd> or ${K('light')} punch · <kbd>Right-click</kbd> or ${K('heavy')} heavy strike · ${K('roll')} dodge`, 'Tap the fist to punch · the arrow rolls out of danger', 'X punch · Y heavy · A dodge', 6);
    else if (g.teles.length) teach('dodge', `Red on the ground means pain · ${K('roll')} to roll clear`, 'Red on the ground means pain · roll clear', 'Red on the ground means pain · press A to roll');
    else if (q.t > 6) teach('stomp', `${K('stomp')} stomps everything around you`, 'The foot button stomps everything around you', 'B stomps everything around you');
  }
  if (q.kind === 'do' && !q.custom && ABILITIES[q.verb]) { const i = hud.slots.findIndex(s => s.a === q.verb); if (i >= 0 && hud.hintT <= 0 && q.t > 1) hud.hint(input.device === 'keys' ? `Press <kbd>${hud.slots[i].b.lastChild.textContent}</kbd> for ${esc(ABILITIES[q.verb].name)}` : input.device === 'pad' ? `Pick ${esc(ABILITIES[q.verb].name)} with LB and use it with RT` : `Tap the glowing ${esc(ABILITIES[q.verb].name)} icon`, 3); }
  if (q.kind === 'do' && (q.verb === 'heavy' || q.verb === 'stomp') && hud.hintT <= 0 && q.t > 1) hud.hint(input.device === 'keys' ? `Press ${K(q.verb)}` : 'Tap the glowing button', 3);
  if (q.need === 'stomp') teach('needstomp', `Finish it with a stomp: ${K('stomp')}`, 'Finish it with the stomp button', 'Finish it with B');
  if (p.hp < p.max * 0.45 && !p.cat && S.knows(g.s, 'heal')) teach('heal', `Hurt? ${K('heal')} heals · ${K('potion')} drinks a potion`, 'Hurt? Tap the green cross or a potion', 'Hurt? LT heals · D-pad up drinks a potion');
  if (q.kind === 'menu' && q.t > 2) teach('menu', `${K('menu')} opens your crawler menu`, 'Tap the glowing menu button', 'Back opens your crawler menu');
  if (S.knows(g.s, 'missile') && q.kind === 'fight' && q.t > 3 && !p.cat) teach('missile', `${K('missile')} calls in Donut's heavy Magic Missile`, "Tap the orb for Donut's heavy Magic Missile");
  if (g.freeBoxes() && q.t > 2) teach('free', `Bonus loot! ${K('use')} opens it in safe rooms`, 'Bonus loot! Tap the prompt to open it');
  if ((q.kind === 'go' || q.kind === 'use') && q.t > T.hintAfterS * 2 && !taught['lost' + g.ch.n + g.bi]) teach('lost' + g.ch.n + g.bi, 'Follow the gold marker. Stuck? You can skip an objective from the pause menu.', 'Follow the gold marker. Stuck? Skip an objective from the pause menu.');
}

// ---------------------------------------------------------------- loop
function act(a) {
  const g = game; if (!g || screen !== 'play') return;
  if (g.mode !== 'play') { if (a === 'esc' && g.mode !== 'menu') return pause(); scenes.key(a); return; }
  if (g.goal?.kind === 'boss' && g.goal.intro > 0 && ['roll', 'use', 'enter', 'light', 'skip', 'click'].includes(a)) { if (g.goal.t > 0.6) { g.goal.skippedIntro = true; g.skipIntro(); } return; }
  switch (a) {
    case 'esc': return pause();
    case 'menu': g.openMenu(); return;
    case 'map': g.openMenu('map'); return;
    case 'gift': coop.gift(); return;
    case 'item': { const id = quickItem(g); if (id) g.useItem(id); else g.refuse('Nothing to use'); return; }
    case 'cycle': hud.cycle(); return;
    case 'more': hud.flip(); return;
    case 'fire': { const s = hud.selected(); if (s) act(s); return; }
    case 'enter': if (g.goal?.kind === 'menu') g.openMenu(); else g.act('use'); return;
    case 'use': if (!g.act('use') && g.goal?.kind === 'menu' && !g.goal.done) g.openMenu(); return;
    case 'click': if (g.safe && !g.wants('light')) { if (g.interactable()) g.act('use'); return; } a = 'light'; break;
  }
  const m = /^s(\d+)$/.exec(a); if (m) { a = hud.slotAction(+m[1]); if (!a) return; }
  if (bot) return;
  if (['light', 'heavy', 'stomp', 'roll', 'taunt'].includes(a) || ABILITIES[a]) g.act(a);
}
function readInput(dt) {
  const g = game;
  if (bot) return bot.step(dt);
  const r = input.read(), yaw = view.cam.yaw, s = Math.sin(yaw), c = Math.cos(yaw);
  if (r.turn) { view.cam.yaw -= r.turn * T.keyTurnRadS * dt; view.cam.manual = 1; }
  inp.mx = s * r.z - c * r.x; inp.mz = c * r.z + s * r.x; inp.steer = -r.x; inp.gas = r.z;
  // holding the attack button keeps the combo going
  if (input.held.has('light') && g.mode === 'play' && !g.ride && !g.safe && !g.p.mv && (holdT -= dt) <= 0) { holdT = 0.1; if (g.time - g.p.lastSwing > 0.2 && g.time - g.p.lastSwing < 1) g.act('light'); }
  return inp;
}
function adapt(dt) {
  if (TRAILER || params.has('q') || stage.fixed) return;
  const stuck = gov.step(dt);
  if (gov.scale !== stage.scale) { stage.scale = gov.scale; stage.resize(innerWidth, innerHeight); }
  // automatic quality gives up a preset on a device that cannot keep up; the change waits for the next set
  if (stuck && prefs.quality === 'auto' && autoQ === stage.qname && G.cheaper(autoQ) !== autoQ) { autoQ = G.cheaper(autoQ); store.set(AUTOQ, autoQ); }
}
const easing = () => prefs.quality === 'auto' && !params.has('q') && autoQ !== stage.qname;
function ambience(g, dt) {
  if ((songT -= dt) > 0) return; songT = 0.5;
  sound.music(songFor(g));
  const studio = g.lay === 'studio', under = !['street', 'room', 'studio'].includes(g.lay);
  sound.loop('_amb', studio ? 0.35 : g.set === 'camp' ? 0.12 : 0); sound.loop('_cave', under ? 0.3 : 0);
  const motor = g.ride ? 0.35 : g.chaser?.kind === 'dozer' ? 0.4 : 0;
  sound.loop('_motor', motor, g.ride ? 0.7 + g.ride.v / 30 : 0.6);
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now;
  const dt = Math.min(raw, 0.1);
  input.pollPad(dt);
  if (screen === 'title' && demo) { view.update(dt); view.render(); adapt(raw); return; }
  if (screen !== 'play' || !game) return;
  const g = game;
  if (view.L !== g.L) { if (easing() && !view.pendingL) makeStage(autoQ); else view.syncWorld(); return; }
  const L = input.takeLook(); if (L.x || L.y) view.orbit(L.x, L.y); if (L.zoom !== 1) view.zoom(L.zoom);
  const h = 1 / T.simHz, speed = QUICK ? 3 : g.mode === 'play' ? prefs.speed : 1, maxN = T.maxCatchUpSteps * (QUICK ? 4 : 1) + 1;
  acc += dt * speed; let n = 0;
  const frozen = g.stop > 0 ? 0.15 : g.slow > 0 ? T.slowMoScale : 1;
  while (acc >= h && n++ < maxN) { const i = readInput(h); g.update(h, i); acc -= h; if (view.L !== g.L) break; }
  if (n >= maxN) acc = 0;
  if (view.L !== g.L) { if (easing() && !view.pendingL) makeStage(autoQ); else view.syncWorld(); return; }
  coop.update(dt); link.update(dt); netLabel();
  flush(dt);
  if (pendingAch.length) { const a = pendingAch[0]; a.t -= dt; if (a.t <= 0) pendingAch.shift(); else if (!sound.busy && (g.mode === 'play' || g.mode === 'end') && !(g.goal?.barks?.length && g.goal.barkT < 1)) { sound.line(a.k, 3.5); pendingAch.shift(); } }
  view.mouth = scenes.talking ? sound.level() : -1;
  scenes.update(dt);
  if (game !== g) return;
  if (g.events.length) flush(0);
  ambience(g, dt); hints(g);
  view.update(dt * frozen * (QUICK ? 1 : speed), dt);
  view.render();
  hud.update(g, dt, coop);
  adapt(raw);
}
function netLabel() {
  const s = link.status, k = coop.humans, n = $('net');
  const t = s === 'live' ? (k ? `Live · ${k + 1} crawlers` : 'Live · waiting') : s === 'connecting' ? 'Connecting' : s === 'retrying' ? 'Reconnecting' : prefs.ai ? 'Offline · AI crawlers' : 'Solo';
  if (n._t !== t) { text(n, t); n.dataset.s = s; }
}

// ---------------------------------------------------------------- menus
function buildChapters() {
  const d = progress.data, box = $('chlist'); box.replaceChildren(); $('unlockall').checked = prefs.unlock;
  const top = prefs.unlock || d.done ? 99 : Math.max(1, d.top, d.ch);
  for (const [f, name] of [[1, 'Floor One'], [2, 'Floor Two']]) {
    box.append(el('h3', '', name)); const grid = el('div', 'chs');
    for (const c of CHAPTERS.filter(c => c.floor === f)) {
      const boss = c.beats.find(b => b.t === 'boss'), open = c.n <= top;
      const b = btn(`<i>${c.n}</i><span>${open ? esc(c.title) : 'Locked'}<small>${boss ? esc(BOSSES[boss.a[0]].rank.split(' ·')[0]) : `Level ${c.lvl}`}</small></span>`, () => { click(); $('dlg-chapters').close(); launch(c.n); }, `${c.n === d.ch ? 'cur ' : ''}${boss ? 'boss ' : ''}${c.n < d.top || d.done ? 'done' : ''}`);
      b.disabled = !open; b.dataset.ch = c.n; grid.append(b);
    }
    box.append(grid);
  }
}
const click = (n = 'click') => sound.play(n, 0.5, { vary: 0 });

function applyPrefs() {
  if (view) { Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, blood: prefs.blood, follow: prefs.follow }); view.fx.flashK = prefs.flash; }
  F.fovKick = prefs.shake > 0; F.slowMo = prefs.shake > 0 || prefs.flash > 0.5;
  if (hud) Object.assign(hud.opts, { nums: prefs.nums, subs: prefs.subs || prefs.voice === 0 || prefs.muted, chat: prefs.chat });
  document.documentElement.style.setProperty('--ui', prefs.ui); cls(document.body, 'calm', prefs.shake === 0);
  if (sound) { sound.setMuted(prefs.muted); for (const k of ['music', 'sfx', 'voice']) sound.setVol(k, prefs[k]); }
  scenes?.syncAuto();
}
const wantQuality = () => { const q = params.get('q'); return LEVELS.includes(q) && q !== 'auto' ? q : TRAILER ? 'high' : prefs.quality === 'auto' ? null : prefs.quality; };
function makeStage(q) {
  const r = stage?.renderer, g = view?.g, ov = view?.override, torch = view?.torchOn;
  gov = new G.Governor();
  if (stage) { view.dispose(); stage.dispose(); G.dropMats(); }
  stage = new G.Stage($('scene'), noise, q, { renderer: r, preserve: TRAILER, fixed: TRAILER });
  stage.resize(innerWidth, innerHeight); $('scene').dataset.quality = stage.qname;
  view = new G.View(stage); view.mouth = -1;
  if (hud) hud.view = view;
  if (g) { view.bind(g); view.override = ov; view.torchOn = torch; view.cam.auto = AUTO; syncDevice(); worldReady().then(() => { view.update(0.016); view.fadeIn = 0; view.update(0.016); view.render(); }); }
  applyPrefs();
}

function buildOptions() {
  const box = $('opts'); box.replaceChildren();
  const head = t => box.append(el('h3', '', esc(t)));
  const row = (label, ctl, note) => { const r = el('div', 'opt', `<label>${esc(label)}${note ? `<small>${esc(note)}</small>` : ''}</label><div class="ctl"></div>`); r.lastChild.append(...ctl); ctl[0].setAttribute('aria-label', label); box.append(r); };
  const set = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
  const slider = (k, label, lo = 0, hi = 1, note, step = 0.05) => { const i = el('input'), o = el('output'); Object.assign(i, { type: 'range', min: lo, max: hi, step, value: prefs[k], id: 'o-' + k }); const f = () => o.textContent = Math.round(i.value * 100) + '%'; f(); i.oninput = () => { f(); set(k, +i.value); }; row(label, [i, o], note); };
  const toggle = (k, label, note) => { const b = btn('', () => { set(k, !prefs[k]); f(); click(); }); b.id = 'o-' + k; const f = () => { b.setAttribute('aria-pressed', String(prefs[k])); b.textContent = prefs[k] ? 'On' : 'Off'; }; f(); row(label, [b], note); };
  const select = (k, label, opts, note, after) => { const s = el('select'); s.id = 'o-' + k; for (const [v, t] of opts) s.add(new Option(t, v)); s.value = prefs[k]; s.onchange = () => { set(k, s.value); after?.(); }; row(label, [s], note); };
  head('Audio and story');
  slider('voice', 'Voices'); slider('music', 'Music'); slider('sfx', 'Effects'); toggle('muted', 'Mute all');
  toggle('subs', 'Subtitles', 'Shown regardless when voices are off'); toggle('auto', 'Auto-advance dialogue', 'Conversations play on like an audiobook');
  head('Graphics');
  select('quality', 'Quality', LEVELS.map(l => [l, l === 'auto' ? `Auto (${G.QUALITY[autoQ].label})` : G.QUALITY[l].label + (l === 'low' ? ' (phones)' : '')]), 'Lower this if the frame rate drops.', () => { const q = wantQuality() || autoQ; if (q !== stage.qname) makeStage(q); });
  slider('shake', 'Screen shake'); slider('flash', 'Flashes'); toggle('blood', 'Blood');
  head('Interface');
  slider('ui', 'Interface size', 0.8, 1.4); toggle('nums', 'Damage numbers'); toggle('chat', 'Viewer chat'); toggle('hints', 'Control hints');
  head('Gameplay');
  select('diff', 'Difficulty', Object.entries(DIFFICULTY).map(([k, d]) => [k, d.label]), 'Story mode halves damage. Its scores stay off the leaderboard.', () => { if (game) { game.diff = DIFFICULTY[prefs.diff]; if (!game.diff.ranked) { ranked = false; autosave(); } } refreshTitle(); });
  slider('speed', 'Game speed', 0.6, 1, 'Slows combat. Scores below 100% stay off the leaderboard.', 0.1);
  toggle('ai', 'AI crawlers', 'Fill the crawl when nobody else is online');
  head('Controls');
  slider('sens', 'Camera sensitivity', 0.4, 2.5); toggle('invert', 'Invert camera'); toggle('follow', 'Camera follows movement'); toggle('rumble', 'Vibration');
  if (!coarse) {
    head('Key bindings');
    const again = () => { const y = box.scrollTop; input.rebind(); input.rev = (input.rev || 0) + 1; savePrefs(); buildOptions(); box.scrollTop = y; };
    for (const [a, label, def] of BINDABLE) {
      const b = btn(esc(keyName(input.keyFor(a))), () => {
        b.textContent = 'Press a key…';
        input.capture = code => {
          if (code && code !== 'Escape') {
            const other = input.map[code], mine = input.keyFor(a);
            if (other && other !== a && BINDABLE.some(x => x[0] === other) && mine) prefs.keys[other] = mine;
            if (code === def) delete prefs.keys[a]; else prefs.keys[a] = code;
          }
          again();
        };
      });
      b.id = 'k-' + a; row(label, [b]);
    }
    row('', [btn('Reset keys', () => { prefs.keys = {}; again(); })]);
  }
}
function buildHelp() {
  const rows = [['Move', `${K('fwd')}${K('left')}${K('back')}${K('right')}`, 'Left side drag', 'Left stick'], ['Camera', 'Drag · <kbd>←</kbd><kbd>→</kbd> · wheel', 'Right side drag', 'Right stick'],
    ['Punch combo', `<kbd>Click</kbd> ${K('light')}`, 'Fist', 'X'], ['Powerful Strike', `<kbd>Right-click</kbd> ${K('heavy')}`, 'Bolt', 'Y'], ['Stomp', K('stomp'), 'Foot', 'B'], ['Dodge roll', `${K('roll')} <kbd>Shift</kbd>`, 'Arrow', 'A'],
    ['Interact', K('use'), 'Tap the prompt', 'RB'], ['Abilities', `<kbd>1</kbd>–<kbd>0</kbd> · ${K('heal')} heal ${K('potion')} potion ${K('missile')} missile ${K('bomb')} bomb`, 'Tap the icon', 'LB select, RT use'],
    ['Quick item', K('item'), 'Tap the icon', 'D-pad ←'], ['Showboat', K('taunt'), 'Star icon', 'D-pad ↓'], ['Gift a potion', K('gift'), 'Gift icon', 'L3'], ['Crawler menu', `${K('menu')} · ${K('map')} map`, 'Menu button', 'Back'],
    ['Dialogue', `<kbd>Space</kbd> next · ${K('skip')} skip · ${K('taunt')} auto`, 'Tap', 'A next'], ['Pause', '<kbd>Esc</kbd>', 'II', 'Start']];
  $('helpbody').innerHTML = `<p>The world has ended and the survivors are contestants on an alien game show. Fight down through the dungeon with Princess Donut, win over the audience and stay alive.</p>
  <h3>Controls</h3><table><tr><th></th><th>Keyboard &amp; mouse</th><th>Touch</th><th>Gamepad</th></tr>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>
  <h3>Surviving the crawl</h3><ul>
  <li><b>Watch the ground.</b> Enemies mark their attacks in red before they land. Roll through one at the last instant for a perfect dodge.</li>
  <li><b>Find the weak spot.</b> Every boss exposes one. It glows gold and takes heavy damage.</li>
  <li><b>Play to the crowd.</b> Kills, dodges, showboating and bold answers build hype. A full meter makes you a Fan Favorite.</li>
  <li><b>Achievements pay in loot boxes.</b> Open them in safe rooms and equip what you find.</li>
  <li><b>Level up</b> to earn stat points. Spend them in the crawler menu.</li>
  <li><b>Look around.</b> Hidden stashes sit off the main path.</li>
  <li><b>Stop whenever you like.</b> Progress saves automatically at every step, and Continue picks up where you left off.</li></ul>
  <h3>The live crawl</h3><p>Other players share your dungeon. You see crawlers in the same chapter, and during fights their holograms join in and add damage. Everyone's hype fills one shared meter, and all damage counts against the periodic World Event boss. Send gifts and cheers to help each other.</p>
  <h3>Credits</h3><p class="note">An unofficial, non-commercial fan adaptation of <i>Dungeon Crawler Carl</i> by Matt Dinniman. Voices are original synthetic performances. Built with Fish Audio (Drama 3), with voices designed in Qwen3-TTS. <a href="CREDITS.md" target="_blank" rel="noopener">Full credits and licenses</a>.</p>`;
}

function bindUi() {
  const on = (id, fn) => $(id).addEventListener('click', e => { click(); if (e.detail) e.currentTarget.blur(); fn(); });
  $('diffs').replaceChildren(...Object.entries(DIFFICULTY).map(([k, d]) => { const b = btn(d.label, () => { click(); prefs.diff = k; savePrefs(); refreshTitle(); }); b.setAttribute('role', 'radio'); b.dataset.d = k; return b; }));
  for (const b of $('modes').children) b.onclick = () => { click(); prefs.online = b.dataset.m === 'live'; savePrefs(); refreshTitle(); };
  on('play', () => launch(+(params.get('ch')) || (QUICK ? 6 : progress.data.ch || 1), { beat: +(params.get('beat')) || 0, resume: !AUTO && !params.has('ch') && !params.has('beat') }));
  on('newgame', () => launch(1, { state: S.fromSave(progress.data, rng(Date.now()), 1) }));
  const open = (id, build) => { build(); $(id).showModal(); };
  on('chapters', () => open('dlg-chapters', buildChapters));
  $('unlockall').onchange = e => { prefs.unlock = e.target.checked; savePrefs(); buildChapters(); };
  on('settings', () => open('dlg-settings', buildOptions)); on('settings2', () => open('dlg-settings', buildOptions));
  on('help', () => open('dlg-help', buildHelp)); on('help2', () => open('dlg-help', buildHelp));
  for (const d of document.querySelectorAll('dialog.dlg')) {
    d.querySelector('[data-close]').onclick = () => { click(); d.close(); };
    d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
    d.addEventListener('close', () => { input.capture = null; });
    d.addEventListener('cancel', e => { if (input.capture) e.preventDefault(); });
  }
  on('btn-pause', pause); on('btn-menu', () => game?.openMenu()); on('btn-gift', () => coop?.gift());
  on('resume', resume); on('restart', () => launch(game.ch.n, { state: startState })); on('quit', quit);
  on('skipstep', () => { resume(); game.skipGoal(); });
  $('prompt').addEventListener('click', e => { e.currentTarget.blur(); act('use'); });

  input.onAction = act;
  input.onKey = (a, e) => {
    if (!game || game.mode === 'play') return false;
    // let focused buttons and Tab behave natively in panels
    const native = game.mode !== 'talk' && (a === 'enter' || (a === 'roll' && codeOf(e) === 'Space' && document.activeElement?.tagName === 'BUTTON' && game.mode !== 'boxes' && game.mode !== 'craft') || (codeOf(e) === 'Tab' && game.mode !== 'menu'));
    if (native) return true;
    if (game.mode === 'menu' && codeOf(e) === 'Tab') { e.preventDefault(); if (!e.repeat) game.closeMenu(); return true; }
    if (game.mode === 'menu' && !['menu', 'esc', 'map'].includes(a)) return true;
    e.preventDefault(); if (!e.repeat) act(a); return true;
  };
  input.onMenuKey = (a, e) => {
    if (e) { if (screen === 'paused' && a === 'esc') { e.preventDefault(); resume(); } return; }
    const dlg = document.querySelector('dialog[open]'); if (dlg) { if (a === 'stomp' || a === 'esc') dlg.close(); return; }
    if (screen === 'title' && (a === 'roll' || a === 'esc')) $('play').click();
    else if (screen === 'paused') { if (a === 'esc' || a === 'stomp') resume(); else scenes.nav(a, [...$('pausemenu').querySelectorAll('button:not([hidden])')]); }
  };
  input.onDevice = syncDevice;
  input.instant = () => !!game && game.mode === 'play' && !game.safe && (game.foes().length > 0 || !!game.ride);
  input.canMove = () => game?.mode === 'play';
  input.onTap = () => { if (game?.mode === 'talk') scenes.advance(); else if (game?.goal?.intro > 0) act('use'); };
  const stick = $('stick');
  input.drawStick = () => { const s = input.stick, on = s.id !== null; cls(stick, 'on', on); stick.style.left = on ? s.ox + 'px' : ''; stick.style.top = on ? s.oy + 'px' : ''; stick.firstChild.style.transform = on ? `translate(${s.kx}px,${s.ky}px)` : ''; };
  const hide = () => { if (screen === 'play' && !QUICK) pause(); else if (screen === 'paused') autosave(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); else last = performance.now(); });
  addEventListener('pagehide', hide);
}
function resize() { stage.resize(innerWidth, innerHeight); if (screen === 'paused') view.render(); }

async function boot() {
  setLoad(0.1);
  try {
    const [M, P, H, St, W, V] = await Promise.all(['model', 'props', 'human', 'stage', 'world', 'view'].map(n => import(`./${n}.js`)));
    G = { ...St, ...V, dropMats: W.dropMats };
    noise = await M.loadTex('noise.webp', false, true); W.setNoise(noise); setLoad(0.2);
    await Promise.all([P.loadProps(noise), H.loadAnims(), document.fonts?.load('20px Bungee').catch(() => {})]); setLoad(0.5);
  } catch (e) { console.warn(e); return fail('Game data failed to load. Check your connection and try again.'); }
  try { makeStage(wantQuality()); } catch (e) { console.warn(e); return fail('This game needs WebGL 2. Try a current browser with hardware acceleration turned on.'); }
  autoQ = G.guessQuality(stage.renderer);
  const eased = TRAILER ? null : store.get(AUTOQ);
  if (LEVELS.indexOf(eased) > 1 && LEVELS.indexOf(eased) < LEVELS.indexOf(autoQ)) { autoQ = eased; if (easing()) makeStage(autoQ); }
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); fail('The graphics context was lost. Reload to carry on where you left off.'); });
  input = new Input($('surface'), prefs); input.bindPad($('touch')); input.bindPad($('hotbar'));
  hud = new Hud(view, input);
  if (TRAILER) {
    const { installTrailer } = await import('./trailer.js');
    $('loading').hidden = true; document.body.dataset.screen = 'trailer'; applyPrefs();
    await installTrailer({ view, hud, stage, G }); return;
  }
  sound = new Sound(prefs); link = new Link(() => {});
  menu = new Menu({ sound: click, canPlay: (w, d) => sound.audible && !!findLine(sound.pack, lineKey(w, d)), play: (w, d) => sound.line(lineKey(w, d), 6) });
  scenes = new Scenes({ sound, fast: QUICK, auto: () => prefs.auto && !AUTO, setAuto: v => { prefs.auto = v; savePrefs(); }, instant: () => QUICK, next, quit, flush: () => flush(), coop: () => coop, menu, touch: () => input.device === 'touch', pad: () => input.device === 'pad' });
  applyPrefs(); addEventListener('resize', resize); bindUi();
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('dungeon-crawler-carl', { initial: { ...S.SAVE0 }, valid: S.validSave, legacy: () => null, describe }); } catch { /* memory only */ }
  await toTitle();
  last = performance.now(); requestAnimationFrame(frame);
  progress.mount?.({ hosts: [$('host')], boards: { [MODE]: 'Best chapter score' }, describe, apply: refreshTitle, formatScore: fmt, ready: c => link.setClient(c) });
  const offline = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  const watch = new MutationObserver(() => { if (document.querySelector('.labs-offline')) { offline(); watch.disconnect(); } });
  watch.observe($('host').parentNode, { childList: true });
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
  if (params.has('debug') || QUICK) window.DCC = { get game() { return game; }, get coop() { return coop; }, get screen() { return screen; }, get view() { return view; }, get stage() { return stage; }, ease: q => { autoQ = q; }, get progress() { return progress; }, hud, input, link, prefs, sound, scenes, menu, launch, act, T, F, S, Bot };
}
boot();
