// Boot, screens and the main loop.
import { T, ON, DIFFICULTY, FOES } from '../core/tuning.js';
import { Game, CHAPTERS, chapter, BARKS, NAMES, each } from '../core/game.js';
import { LEVELS, level } from '../core/levels.js';
import { Sim, idleInput } from '../core/sim.js';
import { Bot } from '../core/bot.js';
import { N, LIMITS, SIGNALS, F_ARMED, blank, validSave } from '../core/net.js';
import { Sweep, LocalHub, Peer, SITES, HUNTERS, sweepLooks, blankState, pose } from '../core/sweep.js';
import { clamp, damp, wrap } from '../core/util.js';
import { Input, ACTIONS, DEFAULT_KEYS, PAD, keyName } from './input.js';
import { Hud, fmt } from './hud.js';
import { Sound, CAPTIONS } from './audio.js';
import { Voices } from './voice.js';
import { Link } from './live.js';
import { loadScene, storyCue, storyFx, fightMood, focusOf, follow, glance, stage, isTalking, BEATS } from './director.js';
import { TIERS, TIER_NAMES, validQuality, autoQuality, lowerTier, Governor } from './gfx/quality.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1 runs a shortened campaign on autopilot for automated tests. Nothing is saved.
const QUICK = params.has('quick'), AUTO = QUICK || params.has('autoplay');
const SLUG = 'electric-sheep-fps', STEP = 1 / T.stepHz, D2R = Math.PI / 180;
const clone = o => JSON.parse(JSON.stringify(o));
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const wait = ms => new Promise(r => setTimeout(r, ms));

// ---------------------------------------------------------------- preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(`${SLUG}.${k}`)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(`${SLUG}.${k}`, JSON.stringify(v)); } catch { /* private mode */ } }, del(k) { try { localStorage.removeItem(`${SLUG}.${k}`); } catch { /* private mode */ } } };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const prefs = { quality: 'auto', fov: T.fovDeg, dof: true, voice: 0.9, subtitles: true, music: 0.7, sfx: 0.8, muted: false, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0 : 1, rumble: true,
  sens: 1, invert: false, toggleAim: false, toggleRun: false, toggleCrouch: false, autoFire: true, assist: true, follow: true, diff: 'normal', speed: 1, textSize: 1, autoText: true, captions: true, hints: true, online: true, keys: clone(DEFAULT_KEYS) };
const saved = TRAILER ? null : store.get('prefs-v1');
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(saved.keys?.[k]) && saved.keys[k].length) prefs.keys[k] = saved.keys[k].filter(c => typeof c === 'string').slice(0, 3);
}
if (!validQuality(prefs.quality)) prefs.quality = 'auto';
if (!DIFFICULTY[prefs.diff]) prefs.diff = 'normal';
for (const [k, a, b] of [['voice', 0, 1], ['music', 0, 1], ['sfx', 0, 1], ['shake', 0, 1], ['flash', 0, 1], ['motion', 0, 1], ['sens', 0.3, 2.5], ['speed', 0.5, 1], ['textSize', 0.8, 1.4], ['fov', 60, 95]]) prefs[k] = clamp(Number.isFinite(prefs[k]) ? prefs[k] : a, a, b);
const savePrefs = () => { if (!TRAILER) store.set('prefs-v1', prefs); };
// A tier a phone or tablet had to fall back to is remembered for a week.
const eased = () => { const e = store.get('eased-v1'); return e && TIERS.includes(e.q) && Date.now() - e.at < 7 * 864e5 ? e.q : null; };
const ease = q => { if (coarse && !AUTO && !params.has('q') && prefs.quality === 'auto') store.set('eased-v1', { q, at: Date.now() }); };

// ---------------------------------------------------------------- progress
const count = m => { let n = 0; for (; m; m &= m - 1) n++; return n; };
const cap = (k, v) => clamp(Math.floor(v) || 0, 0, LIMITS[k]);
const describe = d => `${d.ch ? `Chapter ${d.ch} · ` : ''}${count(d.done)}/22 finished${d.sweep ? ` · best sweep ${fmt(d.sweep)}` : ''}`;
let progress = { data: blank(), start() {}, finish(s, d) { if (d) this.checkpoint(d); }, checkpoint(d) { this.data = d; store.set('local-v1', d); }, menu() {}, hold() {} };
const record = o => { const d = { ...progress.data }; for (const k in o) d[k] = cap(k, o[k]); return d; };
// The shared save moves on at each objective and pause. A bookmark on this device follows every line.
function bookmark() {
  const d = progress.data, m = store.get('mark-v1');
  return m && validSave(m) && m.ch === d.ch && m.sc === d.sc && m.done === d.done && m.step >= d.step ? m : d;
}

// ---------------------------------------------------------------- state
let view, hud, input, sound, voice, link, G, back = null;
let game = null, sweep = null, hub = null, bot = null, screen = 'loading', busy = false, runId = 0, acc = 0, last = 0, skipT = 0, endT = 0, result = null, taught = {}, sig = 0, gov = new Governor(), autoTier = 'medium', marked = '';
let idleLook = 9, choiceT = 0, flyYaw = 0, flyPitch = 0, barkT = 3, saveT = 0, netT = 0, strafe = 0, ghosts = new Map(), ctxNow = '', mode = '', lastWorld = null, joinT = 0, rounds = 0;

const ZONES = LEVELS();
const setLoad = f => $('loadbar').style.setProperty('--v', f);
function loading(on, t) { const l = $('loading'); if (t) $('loadtext').textContent = t; clearTimeout(loading.h); if (on) { l.hidden = false; l.classList.remove('done'); document.body.dataset.loading = '1'; } else { delete document.body.dataset.loading; l.classList.add('done'); loading.h = setTimeout(() => { l.hidden = true; }, 400); } }
function fail(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; document.body.dataset.screen = 'error'; screen = 'error'; $('reload').onclick = () => location.reload(); if (document.pointerLockElement) document.exitPointerLock(); }

function show(name) {
  screen = name; document.body.dataset.screen = name;
  $('title').hidden = name !== 'title'; $('pausemenu').hidden = name !== 'paused'; $('hud').hidden = !(name === 'play' || name === 'paused');
  input.enabled = name === 'play'; input.clear(); if (name !== 'play') input.unlock(); ctxNow = ''; syncTouch();
}
const keyFor = a => input.device === 'pad' ? PAD[a] || a : keyName(prefs.keys[a]?.[0]);
const K = a => `<kbd>${keyFor(a)}</kbd>`;
const touch = () => input.device === 'touch';

function context() {
  if (sweep) return 'fight'; const g = game; if (!g) return '';
  if (g.over) return 'end'; if (g.sim.p.dead) return 'down'; if (g.choice) return 'choose'; if (isTalking(g)) return 'talk';
  const a = g.act; if (!a) return g.flight ? 'fly' : 'walk';
  if (a.type === 'fight') return 'fight'; if (a.type === 'fly') return 'fly'; if (a.type === 'test') return 'talk';
  if (a.task && hud.taskOn) return 'task';
  return 'walk';
}
function syncTouch() {
  const t = touch(), c = context(), sim = sweep?.sim || game?.sim; document.body.classList.toggle('touch', t);
  const on = t && screen === 'play' && ['walk', 'fight', 'fly', 'talk', 'task'].includes(c); if ($('touch').hidden === on) $('touch').hidden = !on;
  const ride = !!game?.flight?.R.ride, key = [c, on, sim?.arms.length, sim?.stasis, sim?.arm?.w.mag > 0, ride, input.device].join();
  input.ctx = c; input.wantLock = !AUTO && !params.has('nolock') && (['walk', 'fight', 'fly', 'task'].includes(c) || (c === 'talk' && !!input.locked));
  if (!input.wantLock && input.locked) input.unlock();
  if (key === ctxNow) return; ctxNow = key;
  $('touch').classList.toggle('still', c === 'talk' || c === 'task'); $('stickzone').hidden = c === 'fly' && ride;
  const f = c === 'fight', set = (id, v) => { $('t-' + id).hidden = !v; };
  set('fire', f); set('aim', f); set('dash', f); set('jump', f); set('melee', f); set('reload', f && sim?.arm?.w.mag > 0); set('swap', f && sim?.arms.length > 1); set('stasis', f && sim?.stasis);
  set('use', c === 'walk'); set('run', c === 'fly' && !ride);
  input.dropHidden?.();
}

// ---------------------------------------------------------------- flow
function refresh() {
  const d = bookmark(), c = chapter(d.ch);
  $('playt').textContent = d.ch ? 'Continue' : 'Begin the hunt';
  $('plays').textContent = d.ch ? `Chapter ${d.ch}: ${c.title}${(d.sc || d.step) && c.scenes[d.sc] ? ` · ${c.scenes[d.sc].cap}` : ''}` : `Chapter 1: ${CHAPTERS[0].title}`;
  $('chaps').textContent = d.done ? `${count(d.done)} of 22 finished` : 'Choose any of 22 chapters';
  $('sweeps').textContent = d.sweep ? `Co-op waves · best ${fmt(d.sweep)}` : 'Co-op waves with up to six hunters';
  $('record').textContent = d.ch || d.done || d.sweep ? describe(d) : 'An unofficial fan adaptation. Contains violence and mature themes.';
}
function stop() {
  runId++; voice.stop(); voice.paused = false; voice.cut(voice.side); voice.side = null; voice.delay = 0;
  for (const k in $('hud').dataset) delete $('hud').dataset[k];
  link.leave(); Object.assign(link.state, { z: 0, r: 0, h: [], f: 0 }); game = sweep = hub = result = lastWorld = null; busy = false; ghosts.clear(); mode = '';
}
async function backdrop() {
  if (back && view.K === back.K) return true;
  const L = level('roof'), sim = new Sim(L); sim.place(-8.1, -3.5, Math.PI);
  const cast = new Map([['sheep', { id: 'sheep', look: 'sheep', animal: true, x: -6.4, y: 0, z: -6, yaw: 0.15, glow: [0.8, 0.6, 0.44] }], ['horse', { id: 'horse', look: 'horse', animal: true, x: -2.6, y: 0, z: -10.6, yaw: -0.2, glow: [0.45, 0.36, 0.32] }]]);
  const ok = await view.load(L, 'dusk', [], null, 'rick'); if (ok) back = { K: view.K, sim, cast, t: 0 }; return ok;
}
function drawBack(dt) {
  if (!back || view.K !== back.K) return; back.t += dt * (prefs.motion ? 1 : 0.2);
  // the sheep stands clear of the menu: to its right on wide screens, above it on tall ones
  const a = -0.6 + Math.sin(back.t * 0.08) * 0.12, wide = innerWidth > 700 || innerHeight <= 520, r = wide ? 3.1 : 3.0, sx = -6.4, sz = -6;
  const cx = sx + Math.sin(a) * r, cz = sz + Math.cos(a) * r, off = wide ? 0.85 : 0;
  view.frame(dt, { sim: back.sim, cast: back.cast, cam: { pos: [cx, 0.9, cz], at: [sx - Math.cos(a) * off, wide ? 0.9 : -1.15, sz + Math.sin(a) * off], fov: wide ? 60 : 66 }, focus: r, dof: 0.5 });
}
async function toTitle() {
  stop(); const id = runId; progress.menu(); hud.reset(); refresh(); show('title');
  sound.setMood('title'); sound.setAmb('roof');
  if (!coarse) $('play').focus({ preventScroll: true });
  try { await backdrop(); } catch (e) { console.warn(e); }
  if (id === runId) { view.fadeTo = 0; loading(false); }
}
function goOnline() { if (prefs.online && !QUICK) link.attach(); netLabel(); }

async function guard(job, text) {
  const id = runId; busy = true; const h = setTimeout(() => { if (id === runId && busy) { setLoad(0.5); loading(true, text); } }, 300);
  try { const ok = await job; return ok && id === runId; }
  catch (e) { console.warn(e); if (id === runId) fail('Part of the world failed to load. Check your connection and try again. Your place is saved.'); return false; }
  finally { clearTimeout(h); if (id === runId && screen !== 'error') { busy = false; setLoad(1); loading(false); view.fade = 1; view.fadeTo = 0; acc = 0; last = performance.now(); gov.grace = 2; } }
}

// Keep the player's place. `share` also writes the save that follows them to other devices.
function keep(share = false) {
  const g = game; if (!g || AUTO || g.over) return;
  const s = g.save, d = record({ ch: s.ch, sc: s.scene, step: s.step, pts: g.points });
  const k = JSON.stringify(d); if (k !== marked) { marked = k; store.set('mark-v1', d); }
  if (share) progress.checkpoint(d);
}
function carryOn() { const d = bookmark(); if (d.ch) startGame(d.ch, d.sc, d.step, d.pts); else startGame(1); }
const runs = () => { document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1); };

async function startGame(ch, si = 0, step = 0, pts = 0) {
  stop(); hud.reset(); hud.log = []; marked = ''; flyYaw = flyPitch = 0;
  const g = game = new Game({ ch, scene: si, step, pts, diff: prefs.diff, voice: hook, touch: touch(), assist: prefs.assist, auto: AUTO, autoText: prefs.autoText, god: AUTO, holdDown: !AUTO, scale: QUICK ? 0.6 : undefined });
  g.resumed = !!(si || step); g.first = true; g.entry = pts;
  if (step) for (const s of g.sc.steps.slice(0, step)) each([s], q => q.t === 'say' && hud.remember({ ...q, name: NAMES[q.who] }));
  if (QUICK) g.sim.hpScale = 0.3;
  bot = AUTO ? new Bot({ skip: QUICK, warp: true, mix: true, think: QUICK ? 0.4 : 1.5 }) : null;
  progress.start('chapter-v1'); runs();
  show('play'); goOnline(); input.lock();
  pump();
}
async function enterScene() {
  const g = game; input.clear(); voice.stop(); hud.leave(); ghosts.clear(); flyYaw = flyPitch = 0; idleLook = 9;
  g.entry = g.points; if (QUICK) g.sim.hpScale = 0.3;
  // give the chapter's voices a moment to arrive with the scenery
  const heard = Promise.race([voice.enter(g.ch.n), wait(T.voiceWaitSec * 750)]);
  if (!await guard(Promise.all([loadScene(view, g), heard]).then(r => r[0]), g.sc.cap)) return false;
  sound.setMood(g.sc.music); sound.setAmb(g.fx.silence ? null : view.K.amb);
  voice.delay = T.voiceLeadSec;
  const who = g.sc.me === 'rick' ? '' : `You are ${NAMES[g.sc.me]}`;
  if (g.resumed) hud.note('Resuming', g.ch.title, [g.sc.cap, who].filter(Boolean).join(' · '), 3, '', true);
  else if (g.first) hud.note(`Chapter ${g.ch.n}`, g.ch.title, [g.sc.cap, who].filter(Boolean).join(' · '), QUICK ? 0.6 : 4.5, '', true);
  else hud.note(who ? 'Viewpoint' : '', g.sc.cap, who, QUICK ? 0.4 : 3, 'small', true);
  g.resumed = g.first = false;
  keep(true); warmNext(g);
  return true;
}
// Decode the next spoken line ahead of time.
function warmNext(g) {
  if (g.bg[0]) return voice.warm(g.bg[0]);
  for (let k = g.stack.length - 1; k >= 0; k--) {
    const f = g.stack[k];
    for (let i = f.i; i < f.steps.length; i++) { const s = f.steps[i]; if (s.t === 'say') return voice.warm(s); if (s.t !== 'do') return voice.warm(s.bg?.[0] || s.qs?.[0]?.steps[0]); }
  }
}
// The voice hook holds a line back for a moment after a loud cue.
const hook = { start: l => { const g = game; if (g) for (const e of g.events) if (e.t === 'sfx' && BEATS[e.id]) voice.delay = Math.max(voice.delay, BEATS[e.id]); return voice.start(l); }, stop: () => voice.stop(), clock: l => voice.clock(l), sec: l => voice.sec(l) };

function teach(k, desk, pad) { if (!prefs.hints || AUTO || taught[k]) return; taught[k] = 1; hud.hint(touch() ? pad : desk, 6); }
function bark(group, i, o) {
  const list = BARKS[group]; if (!list || (!o?.force && barkT > 0)) return;
  const l = list[i ?? Math.floor(Math.random() * list.length)]; if (!l) return;
  const sec = voice.bark(l, o); if (sec) { barkT = T.barkGapSec + Math.random() * 5; hud.aside(l, sec + 0.3); }
}

let pumping = false;
async function pump() {
  const g = game; if (!g || pumping) return; pumping = true;
  try {
    simEvents(g.sim, g.simEvents);
    while (g.events.length) {
      const e = g.events.shift();
      if (e.t === 'scene') { if (!await enterScene()) return; continue; }
      const c = storyCue(e); if (c) sound.play(c[0], c[1]);
      storyFx(view, g, e); onEvent(g, e);
    }
  } finally { pumping = false; }
  if (game && game !== g) pump();
}
function onEvent(g, e) {
  switch (e.t) {
    case 'line': warmNext(g); keep(); if (!e.bg && g.time > 5) teach('talk', `Dialogue plays on by itself · ${K('use')} or click skips a line · hold ${K('skip')} to skip ahead`, 'Dialogue plays on by itself · tap to skip a line · hold <b>Skip</b> to pass ahead'); break;
    case 'choice': choiceT = 0; keep(); input.clear(); break;
    case 'chose': keep(true); input.clear(); break;
    case 'sfx': hud.caption(CAPTIONS[e.id]); if (e.id === 'tvon') sound.setAmb(view.K.amb); break;
    case 'fx':
      if (e.id === 'xray') { g.xrayT = 2.5; idleLook = 9; }
      if (e.id === 'silence') { sound.setAmb(null); sound.setMood(null); }
      if (e.id === 'decay') sound.setMood('tomb'); if (e.id === 'bloom') sound.setMood('mercer');
      break;
    case 'hurt': input.rumble(0.8, 200); hud.hurt(1.2); break;
    case 'bounty': hud.combo(e.n > 0 ? `Bounty +$${fmt(e.n)}` : `−$${fmt(-e.n)}`); break;
    case 'give': hud.note('New equipment', 'Stasis field', touch() ? 'Tap Stasis in a fight to freeze nearby androids.' : `Press ${keyFor('stasis')} in a fight to freeze nearby androids.`, 5, 'good', true); break;
    case 'use': if (g.aside) hud.combo(`Found +${T.lookPts}`); break;
    case 'reading': hud.reading(e); if (e.ok) hud.combo(`+${T.readPts}`); break;
    case 'verdict': hud.verdict(e.ok ? `✓ ${e.verdict}` : '✗ Look again', e.ok ? 'ok' : 'no'); break;
    case 'task': hud.taskEv(e.e); break;
    case 'fly': if (e.e === 'gate' && !g.flight.R.ride) hud.combo(`Gate +${T.gatePts}`); break;
    case 'save': keep(true); break;
    case 'retry': input.clear(); break;
    case 'down': input.rumble(1, 300); $('skipg').classList.toggle('primary', g.tries >= 2); break;
    case 'leave': keep(true); view.fadeTo = 1; break;
    case 'end': chapterEnd(g); break;
    case 'act': {
      const a = e.a, t = a.type; input.clear(); hud.unhint(); if (hud.timers.notice > 1.5 && t !== 'fly') hud.timers.notice = 1.5;
      if (t === 'fight') {
        sound.setMood(fightMood(g, a)); if (g.fx.silence) sound.setAmb(view.K.amb); barkT = 2; if (prefs.voice > 0) voice.load(0);
        const boss = a.s.foes.find(k => FOES[k].boss);
        if (boss) { sound.syn?.duckFor(1, 0.2); sound.play('roar'); }
        const kit = g.sim.kitName;
        if (kit === 'sweep') teach('sweep', `Hold click or ${K('fire')} to drive them back with the beam`, 'Hold <b>Fire</b> to drive them back with the beam');
        else if (kit === 'ward') teach('ward', `Click or hold ${K('fire')} to turn the stones aside · ${K('dash')} to dodge`, 'Hold <b>Fire</b> to turn the stones aside · <b>Dodge</b> to slip away');
        else teach('fight', `Click to fire · right-click to aim · ${K('dash')} to dodge · ${K('reload')} to reload`, 'Hold <b>Fire</b> and drag to aim · <b>Dodge</b> when an enemy glows');
        if (g.sim.arms.length > 1 && taught.fight && !taught.arms) { taught.arms = 1; if (prefs.hints && !AUTO && !(hud.timers.hint > 0)) hud.hint(touch() ? '<b>Swap</b> changes weapon. The arc projector is best up close.' : `<kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> or the wheel change weapon. The arc projector is best up close.`); else delete taught.arms; }
        else if (g.sim.stasis) teach('stasis', `${K('stasis')} freezes nearby androids`, '<b>Stasis</b> freezes nearby androids');
      } else if (t === 'fly') { if (!a.fly.R.ride) teach('fly', `${K('left')}${K('right')} steer · ${K('up')}${K('down')} climb and dive · ${K('run')} boost`, 'Steer with the stick · hold <b>Boost</b>'); }
      else if (t === 'test') { hud.verdict('Watch the trace as the answer comes', ''); }
      else if (a.task?.mode === 'scan') teach('scan', 'Walk to the marker, then sweep your view for the signal', 'Walk to the marker, then sweep your view for the signal');
      else teach('move', `${K('up')}${K('left')}${K('down')}${K('right')} move · click to look with the mouse · ${K('use')} to interact`, 'Left thumb moves · drag on the right to look · follow the gold marker');
      break;
    }
    case 'done': {
      const t = e.a.type; hud.unhint(); keep(true);
      if (t !== 'go') link.charge(t === 'fight' ? 2 : 1);
      if (t === 'fight') { sound.setMood(g.fx.silence ? null : g.sc.music); hud.combo(`Clear +${T.fightPts}`); input.clear(); }
      if (t === 'test') hud.combo('Test complete');
      break;
    }
  }
}

function simEvents(sim, list) {
  if (!list?.length) return;
  for (const e of list) {
    view.onSim(e, sim); sound.sim(e, sim);
    const me = sweep ? 'rick' : game?.sc.me;
    switch (e.t) {
      case 'hit': if (e.by === 'me') { hud.hit(false); if (!e.f.d.model && !e.f.d.shade && !e.f.d.boss && !e.f.d.armor && e.f.hp > 0 && Math.random() < 0.15) bark(e.f.id % 2 ? 'bark_foe1' : 'bark_foe2', 3, sound.at(sim, e.f.x, e.f.z, 0.8)); } break;
      case 'kill':
        if (e.by !== 'me') break; hud.hit(true); input.rumble(0.5, 90);
        if (!e.f.d.soft) hud.combo(`${e.head ? 'Head shot' : e.f.d.stun ? 'Stunned' : e.f.d.model || e.f.d.armor ? 'Destroyed' : e.f.d.shade ? 'Banished' : 'Retired'} +${e.f.d.score + (e.head ? 25 : 0)}${e.streak > 1 ? `  ×${e.streak}` : ''}`);
        if (!e.last && !e.f.d.soft && !e.f.d.shade && me === 'rick' && Math.random() < 0.3) { if (sweep && sim.allies.length && Math.random() < 0.5) bark('bark_partner', 2); else bark('bark_rick', Math.random() < 0.5 ? 0 : 1); }
        break;
      case 'hurt': hud.hurt(e.ang); input.rumble(0.7, 140); if (me === 'rick' && sim.p.hp < 40 && Math.random() < 0.4) bark('bark_rick', Math.random() < 0.5 ? 2 : 3); break;
      case 'fire': if (!sim.arm?.w.auto) input.rumble(0.2, 40); break;
      case 'spawn': if (!e.f.d.model && !e.f.d.shade && !e.f.d.boss && !e.f.d.armor && Math.random() < 0.35) bark(e.f.id % 2 ? 'bark_foe1' : 'bark_foe2', Math.floor(Math.random() * 3), sound.at(sim, e.f.x, e.f.z, 0.9)); break;
      case 'wave': hud.combo('More incoming'); if (sweep && sim.allies.length) bark('bark_partner', 1); break;
      case 'phase': hud.combo(`${e.f.d.name} is enraged`); break;
      case 'summon': hud.combo('Drones incoming'); break;
      case 'stasis': hud.combo(e.n ? `${e.n} frozen` : 'Nothing in range'); break;
      case 'pickup': hud.combo(`+${T.pickupHeal} health`); break;
      case 'slam': input.rumble(0.8, 200); break;
    }
  }
  list.length = 0;
}

function chapterEnd(g) {
  const n = g.ch.n, lastCh = n === CHAPTERS.length, d = progress.data, score = cap('best', g.points), s = g.score;
  result = { score, n, last: lastCh }; endT = 0; voice.stop();
  const ranked = score > 0 && !g.skipped && g.o.diff !== 'story' && !g.slowed;
  if (!AUTO) { progress.finish(ranked ? score : null, record({ ch: lastCh ? 0 : n + 1, sc: 0, step: 0, pts: 0, done: d.done | (1 << (n - 1)), best: Math.max(d.best, score), kills: d.kills + s.kills, reads: d.reads + s.right })); store.del('mark-v1'); }
  marked = '';
  $('endk').textContent = lastCh ? 'The hunt is over' : `Chapter ${n} complete`; $('endt').textContent = lastCh ? 'Electric Sheep' : g.ch.title;
  $('endn').textContent = lastCh ? 'Long deserved peace. Thank you for playing.' : `Next: ${chapter(n + 1).title}`;
  $('endd').textContent = [s.kills && `${s.kills} stopped`, s.shots > 5 && `${Math.round(Math.min(1, s.hits / s.shots) * 100)}% accuracy`, s.asked && `${s.right}/${s.asked} readings`, s.gates && `${s.gates} gates`, g.deaths && `${g.deaths} fall${g.deaths > 1 ? 's' : ''}`].filter(Boolean).join(' · ');
  $('go').textContent = lastCh ? 'Finish' : 'Continue'; $('ends').textContent = '0'; $('endc').dataset.score = score;
  hud.vis('endc', true); input.clear(); if (!coarse) $('go').focus({ preventScroll: true });
}
function advance() { if (!result) return; const r = result; result = null; $('go').blur(); if (r.last) toTitle(); else startGame(r.n + 1); }

// ---------------------------------------------------------------- night sweep
async function startSweep() {
  stop(); hud.reset(); rounds = 0;
  const s = sweep = new Sweep({ diff: prefs.diff, touch: touch(), assist: prefs.assist, god: AUTO });
  hub = new LocalHub(QUICK ? 3 : (Math.random() * 1e9) >>> 0);
  bot = AUTO ? new Bot({ mix: true }) : null;
  progress.start('sweep-v1'); runs(); show('play'); hud.text('chap', 'Night Sweep');
  link.state.z = N.sweepZone; goOnline(); voice.enter(0); input.lock();
  // While the cast loads, give the hub a moment to answer so that friends meet at the same site.
  const t0 = performance.now();
  const job = G.preload(sweepLooks()).then(async () => { while (link.active && !link.live && link.status === 'connecting' && performance.now() - t0 < T.joinWaitSec * 1000) await wait(50); return true; });
  if (!await guard(job, 'Night Sweep')) return;
  if (link.live) { s.bind(link.state, false); link.flush(); joinT = 3; }
  teach('sweepmode', `Clear five waves · ${K('dash')} dodge · ${K('stasis')} stasis field · <kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> weapons`, 'Clear five waves together · <b>Stasis</b> freezes nearby androids');
}
function goLocal() {
  if (!sweep || sweep.solo) return;
  if (lastWorld?.sweep) { hub = LocalHub.adopt(lastWorld, sweep.seat, link.now(), sweep.state); sweep.carry(blankState(), true); }
  else { hub = new LocalHub((Math.random() * 1e9) >>> 0); sweep.bind(blankState(), true); }
}
function sweepStep(dt, inp) {
  const s = sweep;
  if (s.solo) {
    // join others who are sweeping on the hub
    if (link.live && link.world.seats.some(q => q.sweep && q.on && q.id !== link.seat) ) { s.bind(link.state, false); link.flush(); joinT = 3; hud.feed('Joining other hunters', '#7fd0c0'); }
  } else if (!link.live) goLocal();
  else if (!link.world.sweep && (joinT -= dt) < 0) goLocal();
  if (s.solo) { hub.step(dt, s.state); s.sync(hub.w, hub.seat); }
  else if (link.world.sweep) {
    lastWorld = link.world; s.sync(link.world, link.seat);
    const here = link.here().filter(p => p.s.r === s.round);
    s.peers = here.map(p => { let q = s.peers.find(o => o.id === p.id); if (!q) q = new Peer(p.id, p.name, p.color, HUNTERS[p.id % HUNTERS.length]); q.set(p.s); return q; });
  }
  if (s.events.some(e => e.t === 'site')) return;
  if (bot && s.sim) { inp = idleInput(); bot.t += dt; bot.fight(s.sim, dt, inp); }
  s.step(dt, inp);
  if (s.solo) { link.state.z = N.sweepZone; link.state.p = s.state.p; link.state.f = s.state.f; }
  else if (s.peers.length) { const d = s.report(dt); if (d) link.foes(d); }
}
async function sweepEvents() {
  const s = sweep; if (!s) return;
  if (s.sim && !s.events.some(e => e.t === 'site')) simEvents(s.sim, s.sim.events);
  while (s.events.length) {
    const e = s.events.shift();
    switch (e.t) {
      case 'site': { const S = SITES[e.site]; input.clear(); if (!await guard(view.load(s.L, S.look, sweepLooks(), null, 'partner'), S.name)) return; sound.setAmb(view.K.amb); break; }
      case 'round': progress.start('sweep-v1'); sound.setMood('tense'); hud.text('chap', e.site.name); hud.note(e.depth ? `Night Sweep · depth ${e.depth + 1}` : 'Night Sweep', e.site.name, 'Five waves. Hold together.', 3.5, '', true); bark('sweep_start', rounds++ ? 1 : 0, { force: true, v: 1 }); break;
      case 'wave': sound.setMood(e.boss ? 'finale' : 'action'); sound.play(e.boss ? 'roar' : 'alarm', { v: 0.6 }); hud.note('', e.boss ? 'Final wave' : `Wave ${e.wave + 1}`, '', 2, 'small', true); if (e.boss) bark('sweep_boss', 0, { force: true, v: 1 }); else if (e.wave === 0) bark('sweep_start', 2, { v: 1 }); else if (s.sim.allies.length) bark('bark_partner', [0, 1, 3][e.wave % 3]); break;
      case 'heavy': if (!e.f.d.boss) { hud.combo('War chassis inbound'); bark('sweep_wave', 1, { v: 1 }); } break;
      case 'clear': sound.setMood('tense'); sound.play('done'); hud.note('', 'Wave cleared', '+1 revive', 2.5, 'small good', true); bark('sweep_wave', e.wave % 2 ? 0 : 2, { force: true, v: 1 }); break;
      case 'revive': view.snap = true; view.fade = 0.7; input.clear(); break;
      case 'won': case 'lost': {
        const won = e.t === 'won', sc = cap('sweep', e.score), d = progress.data;
        hud.note(won ? 'Site cleared' : 'Sweep failed', fmt(sc), won ? 'The next site is harder' : `Fell on wave ${e.wave + 1}`, 6, won ? 'good' : 'bad', true);
        sound.play(won ? 'chapter' : 'fail'); sound.setMood('tense'); bark('sweep_end', won ? 0 : 1, { force: true, v: 1 });
        if (!AUTO) progress.finish(sc > 0 && won && s.o.diff !== 'story' ? sc : null, record({ sweep: Math.max(d.sweep, sc), kills: d.kills + (s.kills || 0) }));
        break;
      }
    }
  }
}

// ---------------------------------------------------------------- pause
function pause() {
  if (screen !== 'play' || busy) return;
  keep(true); goLocal(); link.leave(); voice.pause();
  const a = game?.act;
  $('skipg2').hidden = !a || a.type === 'test' || game.over; $('restart').hidden = !game || game.over; $('log').hidden = !game;
  $('pausenote').textContent = sweep ? 'Pausing releases your seat in the shared sweep.' : `${a?.label || game.sc.cap}. Progress saves automatically.`;
  $('quit').firstChild.textContent = game ? 'Save and quit' : 'Leave sweep';
  show('paused'); $('resume').focus({ preventScroll: true });
}
function resume() { if (screen !== 'paused') return; show('play'); voice.resume(); last = performance.now(); acc = 0; goOnline(); document.activeElement?.blur?.(); input.lock(); }
function skipAct() { if (!game) return; if (screen === 'paused') resume(); if (game.skipAct()) { sound.setMood(game.sc.music); view.snap = true; } pump(); }

// ---------------------------------------------------------------- network glue
function netLabel() {
  const s = link.status, n = $('net');
  const t = s === 'live' ? (link.count > 1 ? `Live · ${link.count} hunters` : 'Live · alone') : { off: prefs.online && !QUICK ? 'Offline' : 'Solo', connecting: 'Connecting', retrying: 'Reconnecting' }[s];
  if (n.textContent !== t) { n.textContent = t; n.dataset.s = s; }
  const w = link.live ? link.world : null, W = sweep?.solo ? hub.w : w;
  hud.vis('linkbox', W && (sweep || link.count > 1 || W.fuse > 0));
  if (W) { const on = W.fused > 0; hud.text('linklabel', on ? 'Fused!' : `Fusion ${W.fuse}/${N.goal}`); hud.bar('linkbar', on ? 1 : W.fuse / N.goal); hud.cls('linkbox', 'fused', on); hud.vis('signal', w && link.count > 1); }
  let rows = [];
  if (sweep && W) { rows = W.seats.filter(q => q.sweep && q.on).map(q => { const me = q.id === sweep.seat, p = link.peers.get(q.id); return [me ? 'You' : p?.name || 'Hunter', q.out ? 'down' : q.score, me ? '#fff' : p?.color]; }).sort((a, b) => (b[1] | 0) - (a[1] | 0)); if (sweep.sim?.allies.length) rows.push(['Partner', 'with you', '#7fd0c0']); }
  else if (w) rows = [...link.peers.values()].slice(0, 4).map(p => [p.name, p.s.z === N.sweepZone ? 'sweeping' : p.s.z === link.state.z ? 'here' : 'elsewhere', p.color]);
  hud.crew(rows);
}
let ghostList = [];
function netFrame(dt) {
  const s = link.state;
  if (game) {
    const p = game.sim.p; s.z = game.flight ? 0 : 1 + ZONES.indexOf(game.L.id); s.p = pose(p); s.f = game.sim.arm ? F_ARMED : 0; s.r = 0; s.h = [];
    const here = link.live && s.z ? link.here() : [];
    for (const id of ghosts.keys()) if (!here.some(q => q.id === id)) ghosts.delete(id);
    ghostList = here.map(q => { let g = ghosts.get(q.id); if (!g) ghosts.set(q.id, g = new Peer(q.id, q.name, q.color, game.sc.me, true)); g.set(q.s); g.update(dt); return g; });
  }
  link.update(dt);
  if ((netT -= dt) <= 0) { netT = 0.25; netLabel(); }
}

// ---------------------------------------------------------------- loop
function look(dt) {
  let [x, y] = input.takeLook(dt); const sim = sweep?.sim || game?.sim; if (!sim || AUTO) return;
  const moved = Math.abs(x) + Math.abs(y) > 1e-4; idleLook = moved ? 0 : idleLook + dt;
  if (game?.flight) {
    flyYaw = clamp(flyYaw - x, -1.5, 1.5); flyPitch = clamp(flyPitch - y, -0.5, 0.5);
    if (idleLook > 2.5) { const want = prefs.follow ? glance(game, innerWidth < innerHeight) : 0, k = want || game.flight.idleT > 0.5 ? 1.3 : 4; flyYaw = damp(flyYaw, want, k, dt); flyPitch = damp(flyPitch, want ? -0.1 : 0, k, dt); }
    return;
  }
  const p = sim.p; if (p.dead || game?.choice) return;
  let k = 1 - sim.aimK * 0.35;
  if (prefs.assist && input.device !== 'keys' && sim.fight) {
    const f = sim.target(T.assistConeDeg * D2R);
    if (f) {
      k *= T.assistSlow;
      if (moved || p.speed > 1) { const c = sim.center(f), dy = wrap(Math.atan2(c[0] - p.x, c[2] - p.z) - p.yaw), dp = Math.atan2(c[1] - sim.eyeY, Math.hypot(c[0] - p.x, c[2] - p.z)) - p.pitch, m = Math.min(1, T.assistPullPerSec * dt); p.yaw += dy * m; p.pitch += dp * m; }
    }
  }
  p.yaw = wrap(p.yaw - x * k); p.pitch = clamp(p.pitch - y * k, -T.pitchLimitRad, T.pitchLimitRad);
  view.lookDX += x; view.lookDY += y;
  if (game && prefs.follow && idleLook > T.followAfterSec && (isTalking(game) || game.act?.type === 'test' || game.choice?.kind === 'choice')) { const t = focusOf(game); if (t) follow(sim, t, dt); }
}

function readInput(dt) {
  const i = input.read(), sim = sweep?.sim || game?.sim;
  if (sim) { sim.touch = touch(); sim.assist = prefs.assist && (input.device !== 'keys' || !!sim.arm?.w.wide); }
  if (AUTO) return game ? bot.input(game, dt) : i;
  if (sim?.fight && prefs.autoFire && touch() && sim.arm && !i.fire && sim.target(T.autoFireConeDeg * D2R, sim.arm.w.rangeM || 45)) { i.fire = true; i.fireP = sim.cd <= 0; }
  strafe = i.mx;
  const g = game; if (!g) return i;
  const l = g.speaking;
  skipT = i.skipHeld && l ? skipT + dt : 0; hud.bar('skip', skipT / T.skipHoldSec);
  if (skipT > T.skipHoldSec) { skipT = 0; g.skipTalk(); input.clear(); hud.bar('skip', 0); return idleInput(); }
  if (g.choice) {
    choiceT += dt; if (i.nav) { hud.moveSel(i.nav); sound.play('ui'); }
    // presses carried over from skipping dialogue must not choose for the player
    if (choiceT > T.chooseGraceSec) { if (i.pick >= 0) g.choose(i.pick); else if (i.use) g.choose(hud.sel); }
    return idleInput();
  }
  if (isTalking(g)) { if (i.again) g.again(); i.fire = i.fireP = i.jump = i.dash = i.melee = false; i.slot = -1; i.swap = 0; }
  else if (g.act) { if (g.act.type === 'fight' || g.act.task || (i.use && g.prompt)) i.skip = false; }
  return i;
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now; const dt = Math.min(raw, 0.1);
  input.pollPad();
  if (screen === 'title') { voice.update(dt); sound.update(dt, 0.6); drawBack(dt); return; }
  if (screen !== 'play' || busy) { if (screen === 'paused' || busy) { voice.update(dt); sound.update(dt, 0.2); } return; }
  look(dt);
  const fighting = !!(sweep || game?.act?.type === 'fight');
  const scale = QUICK ? 4 : sweep ? 1 : view.timeScale(dt) * (game?.act && game.act.type !== 'test' ? prefs.speed : 1);
  if (game && prefs.speed < 1 && fighting) game.slowed = true;
  acc += dt * scale; let n = 0; const max = QUICK ? 24 : T.maxSteps;
  while (acc >= STEP && n++ < max) {
    acc -= STEP; const inp = readInput(STEP);
    if (sweep) { sweepStep(STEP, inp); if (sweep.events.some(e => e.t === 'site')) break; }
    else if (game) { game.update(STEP, inp); if (game.leaving && view.fade >= 1) { game.next(); break; } }
  }
  if (n >= max) acc = 0;
  if (game) pump(); else if (sweep) sweepEvents();
  if (busy || screen !== 'play') return;
  barkT -= dt; voice.fight = fighting; voice.update(dt); netFrame(dt);
  let level = 0.5;
  if (game) {
    const g = game; g.xrayT = Math.max(0, (g.xrayT || 0) - dt);
    if ((saveT -= dt) < 0) { saveT = T.autosaveSec; keep(true); }
    const a = g.act; if (a && !a.hinted && a.t > T.hintAfterSec && a.type !== 'fly' && a.type !== 'test') { a.hinted = true; if (prefs.hints) hud.hint(a.type === 'fight' ? 'You can skip any fight from the pause menu.' : 'Follow the gold marker. You can also skip this from the pause menu.'); }
    if (a?.task?.mode === 'scan' && a.task.ready && (g.scanT = (g.scanT || 0) - dt) < 0) { g.scanT = 0.6 - a.task.sig * 0.5; sound.play('tick', { v: 1 + a.task.sig * 2 }); }
    view.frame(dt * (fighting ? Math.max(scale, 0.3) : 1), stage(g, { mouth: voice.mouth, peers: ghostList, strafe, flyYaw, flyPitch }));
    mode = hud.update(g, view, dt, keyFor, touch(), ghostList); input.prompt = !hud.el.prompt.hidden;
    expose(g.ch.n, g.si, g.points, g.sim); hud.data('peers', ghostList.length);
    level = fighting || g.flight ? 1 : a ? 0.6 : 0.4;
    if (result) { endT += dt; const k = Math.min(1, endT / (QUICK ? 0.2 : T.endCountSec)); $('ends').textContent = fmt(result.score * (1 - (1 - k) ** 3)); }
  } else if (sweep) {
    if (sweep.sim) { view.frame(dt, { sim: sweep.sim, peers: sweep.peers, strafe, tags: new Set() }); expose(0, sweep.wave, sweep.score, sweep.sim); }
    hud.sweep(sweep, view, dt, keyFor, touch(), sweep.solo ? hub.now : link.now()); hud.data('team', sweep.team || 0); hud.data('peers', sweep.peers.length); level = sweep.st === 1 ? 1 : 0.6;
  }
  syncTouch();
  hud.data('voice', voice.speaking ? 'play' : voice.busy ? 'wait' : 'idle'); hud.data('voiced', voice.played); hud.data('vpack', voice.state);
  sound.update(dt, level);
  if (!params.has('q')) { const r = gov.sample(raw); if (r === 'resize') { view.R.dyn = gov.dyn; resize(); } else if (r === 'lower' && prefs.quality === 'auto' && view.R.tier !== 'min' && view.R.tier !== 'low') { autoTier = lowerTier(view.R.tier); ease(autoTier); setTier(autoTier); } }
}
// A compact mirror of game state for automated checks.
function expose(ch, sc, score, sim) {
  hud.data('ch', ch); hud.data('sc', sc); hud.data('score', Math.round(score)); hud.data('hp', Math.ceil(sim.p.hp)); hud.data('ammo', sim.arm ? sim.arm.ammo : 0); hud.data('foes', sim.alive);
  const [fallen, astray] = view.fallen(); hud.data('fallen', fallen); hud.data('astray', astray);
}
function resize() { view.resize(innerWidth, innerHeight, devicePixelRatio || 1); if (screen === 'paused') redraw(); }
function redraw() { if (game) view.frame(0, stage(game)); else if (sweep?.sim) view.frame(0, { sim: sweep.sim, peers: sweep.peers }); }

// Rebuilding the renderer needs a fresh canvas.
async function setTier(t) {
  if (t === view.R.tier || busy) return;
  const old = $('scene'), c = old.cloneNode(); const was = view; view = null; was.dispose(); old.replaceWith(c);
  makeView(c, t); gov = new Governor(); input.bindSurface(c); back = null;
  if (game) { voice.pause(); await guard(view.init().then(() => loadScene(view, game)), 'Adjusting graphics'); if (screen === 'play') voice.resume(); else redraw(); }
  else if (sweep?.sim) { const S = SITES[sweep.site]; await guard(view.init().then(() => view.load(sweep.L, S.look, sweepLooks(), null, 'partner')), 'Adjusting graphics'); if (screen !== 'play') redraw(); }
  else { await view.init(); await backdrop(); view.fadeTo = 0; }
}
const viewOpts = () => ({ shake: prefs.shake, flash: prefs.flash, motion: prefs.motion, fov: prefs.fov, dof: prefs.dof ? 1 : 0 });
function makeView(c, t) {
  view = new G.View(c, t); c.dataset.quality = t;
  c.addEventListener('webglcontextlost', e => { e.preventDefault(); if (view?.R.canvas === c) { keep(true); if (t !== 'min' && t !== 'low') ease(lowerTier(t)); fail('The graphics context was lost. Reload to carry on from where you left off.'); } });
  Object.assign(view.opt, viewOpts()); view.resize(innerWidth, innerHeight, devicePixelRatio || 1);
}

// ---------------------------------------------------------------- dialogs
function applyPrefs() {
  Object.assign(view.opt, viewOpts()); sound.apply(); voice.apply();
  if (game) { game.o.autoText = prefs.autoText; game.o.diff = prefs.diff; game.sim.diff = DIFFICULTY[prefs.diff]; if (prefs.voice > 0) voice.enter(game.ch.n); }
  $('autov').setAttribute('aria-pressed', String(prefs.autoText));
  document.documentElement.style.setProperty('--ts', prefs.textSize);
}
function buildOptions() {
  const box = $('opts'); box.replaceChildren();
  const head = t => box.append(el('h3', { textContent: t }));
  const row = (label, ctl, note) => { const l = el('label', { textContent: label }); if (note) l.append(el('small', { textContent: note })); ctl[0].setAttribute('aria-label', label); box.append(el('div', { className: 'opt' }, l, el('div', { className: 'ctl' }, ...ctl))); };
  const set = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
  const slider = (k, label, lo = 0, hi = 1, note, step = 0.05) => { const i = el('input', { type: 'range', min: lo, max: hi, step, value: prefs[k], id: 'o-' + k }), o = el('output'); const f = () => o.textContent = k === 'fov' ? i.value + '°' : Math.round(i.value * 100) + '%'; f(); i.oninput = () => { f(); set(k, +i.value); }; row(label, [i, o], note); };
  const toggle = (k, label, note) => { const b = el('button', { id: 'o-' + k }); const f = () => { b.setAttribute('aria-pressed', String(prefs[k])); b.textContent = prefs[k] ? 'On' : 'Off'; }; f(); b.onclick = () => { set(k, !prefs[k]); f(); sound.play('ui'); }; row(label, [b], note); };
  const select = (k, label, opts, note, then) => { const s = el('select', { id: 'o-' + k }); for (const [v, t] of opts) s.add(new Option(t, v)); s.value = prefs[k]; s.onchange = () => { set(k, s.value); then?.(s.value); }; row(label, [s], note); };
  head('Sound'); slider('voice', 'Voices', 0, 1, 'Narration and every character. Zero turns voices off.'); slider('music', 'Music'); slider('sfx', 'Effects'); toggle('muted', 'Mute all');
  head('Story'); toggle('subtitles', 'Subtitles', 'Lines without a voice always show.'); toggle('autoText', 'Advance dialogue automatically'); slider('textSize', 'Text size', 0.8, 1.4); toggle('captions', 'Sound captions'); toggle('hints', 'Control hints'); toggle('follow', 'Look toward whoever is speaking');
  head('Challenge'); select('diff', 'Difficulty', Object.entries(DIFFICULTY).map(([k, d]) => [k, d.name]), 'Story halves the damage you take and keeps scores off the leaderboard.'); slider('speed', 'Game speed', 0.5, 1, 'Slows fights, flights and tasks.', 0.1);
  head('Graphics');
  select('quality', 'Quality', ['auto', ...TIERS].map(q => [q, q === 'auto' ? `Automatic (${TIER_NAMES[autoTier]})` : TIER_NAMES[q]]), 'Lower this if the game runs slowly.', q => { if (q === 'auto') store.del('eased-v1'); if (!TIERS.includes(params.get('q'))) setTier(q === 'auto' ? autoTier : q); });
  slider('fov', 'Field of view', 60, 95, '', 1); toggle('dof', 'Depth of field'); slider('shake', 'Screen shake'); slider('flash', 'Flashes'); slider('motion', 'Camera motion', 0, 1, 'Head bob, roll and speed zoom');
  head('Controls'); slider('sens', 'Look sensitivity', 0.3, 2.5); toggle('invert', 'Invert vertical look'); toggle('assist', 'Aim assist', 'On touch and gamepad.'); toggle('autoFire', 'Auto-fire on touch', 'Fires when the crosshair rests on an enemy.');
  toggle('toggleAim', 'Toggle aim', 'Press once instead of holding'); toggle('toggleRun', 'Toggle sprint'); toggle('toggleCrouch', 'Toggle crouch'); toggle('rumble', 'Vibration');
  toggle('online', 'Play online', 'Share a room with other players while you play.');
  if (!coarse) {
    head('Key bindings');
    for (const [a, label] of ACTIONS) {
      const b = el('button', { id: 'k-' + a, textContent: prefs.keys[a].map(keyName).join(' / ') });
      b.onclick = () => { b.textContent = 'Press a key…'; input.capture = code => { if (code !== 'Escape') { for (const k in prefs.keys) { const rest = prefs.keys[k].filter(c => c !== code); prefs.keys[k] = rest.length ? rest : prefs.keys[a].filter(c => c !== code); } prefs.keys[a] = [code]; if (!prefs.keys.pause.includes('Escape')) prefs.keys.pause.push('Escape'); savePrefs(); } const y = box.scrollTop; buildOptions(); box.scrollTop = y; }; };
      row(label, [b]);
    }
    row('Defaults', [el('button', { textContent: 'Reset keys', onclick: () => { prefs.keys = clone(DEFAULT_KEYS); savePrefs(); buildOptions(); } })]);
  }
}
function buildHelp() {
  const k = a => prefs.keys[a].map(c => `<kbd>${keyName(c)}</kbd>`).join('');
  const rows = [['Move / steer', k('up') + k('left') + k('down') + k('right'), 'Left stick', 'Left stick'], ['Look', `Mouse · ${k('lookL')}${k('lookR')}`, 'Drag right side', 'Right stick'], ['Fire', `Click · ${k('fire')}`, 'Fire', 'RT'], ['Aim', `Right-click · ${k('aim')}`, 'Aim', 'LT'],
    ['Use / next line', `${k('use')} · <kbd>Space</kbd> · click`, 'Use · tap', 'A'], ['Dodge', k('dash'), 'Dodge', 'B'], ['Jump', k('jump'), 'Jump', 'A'], ['Sprint / boost', k('run'), 'Push stick fully', 'L3'], ['Crouch', k('crouch'), '—', 'R3'],
    ['Reload / hear again', k('reload'), 'Reload · Again', 'X'], ['Switch weapon', `<kbd>1</kbd>–<kbd>3</kbd> · wheel · ${k('swap')}`, 'Swap', 'Y'], ['Strike', k('melee'), 'Strike', 'RB'], ['Stasis field', k('stasis'), 'Stasis', 'LB'],
    ['Skip conversation', `Hold ${k('skip')}`, 'Hold Skip', 'Hold Y'], ['Choose', '<kbd>1</kbd>–<kbd>3</kbd>', 'Tap', 'D-pad + A'], ['Signal', k('signal'), 'Signal', 'Back'], ['Pause', k('pause'), 'II', 'Start']];
  $('helptable').innerHTML = '<tr><th></th><th>Keyboard</th><th>Touch</th><th>Gamepad</th></tr>' + rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('');
}
const PARTS = [[1, 'Morning'], [8, 'Afternoon'], [13, 'Evening'], [18, 'Night and after']];
function buildChapters() {
  const box = $('chlist'), d = progress.data; box.replaceChildren(); let grid;
  for (const c of CHAPTERS) {
    const part = PARTS.find(p => p[0] === c.n); if (part) { grid = el('div', { className: 'chs' }); box.append(el('h3', { textContent: part[1] }), grid); }
    const me = c.scenes[0].me;
    const b = el('button', { className: [d.done & (1 << (c.n - 1)) && 'done', d.ch === c.n && 'cur', me === 'isidore' && 'isi'].filter(Boolean).join(' ') }, el('span', { textContent: String(c.n).padStart(2, '0') }), el('b', { textContent: c.title }), el('em', { textContent: me === 'isidore' ? 'Isidore' : 'Deckard' }), el('small', { textContent: c.blurb }));
    b.dataset.ch = c.n; b.onclick = () => { sound.play('ui'); $('dlg-ch').close(); startGame(c.n); }; grid.append(b);
  }
}
function buildLog() {
  const box = $('loglist'); box.replaceChildren(...hud.log.map(l => { const p = el('p'); if (l.name) p.append(el('b', { textContent: l.name + ': ' })); p.append(l.text); return p; }));
  if (!hud.log.length) box.append(el('p', { textContent: 'Nothing said yet.' }));
  requestAnimationFrame(() => { box.scrollTop = box.scrollHeight; });
}

function bindUi() {
  const on = (id, fn, snd = 'ui') => $(id).addEventListener('click', () => { sound.play(snd); fn(); });
  const open = (id, build) => () => { build(); $(id).showModal(); };
  on('play', carryOn); on('sweep', startSweep);
  on('chapters', open('dlg-ch', buildChapters)); on('log', open('dlg-log', buildLog));
  for (const s of ['', '2']) { on('settings' + s, open('dlg-settings', buildOptions)); on('help' + s, open('dlg-help', buildHelp)); }
  on('pause', pause); on('resume', resume); on('quit', () => { keep(true); toTitle(); }, 'back'); on('endq', toTitle, 'back'); on('go', advance);
  on('restart', () => startGame(game.ch.n, game.si, 0, game.entry)); on('skipg', skipAct); on('skipg2', skipAct);
  const tap = () => { if (input.enabled) input.edge.use = true; };
  on('retry', () => { if (game?.sim.p.dead) { game.downT = Math.max(game.downT, T.retrySec); tap(); } $('retry').blur(); });
  // Touch advances on release so quick taps survive the double-tap guard.
  const onBar = e => e.composedPath().some(n => n instanceof HTMLButtonElement && n.id !== 'next');
  on('again', () => { game?.again(); $('again').blur(); });
  on('autov', () => { prefs.autoText = !prefs.autoText; savePrefs(); applyPrefs(); $('autov').blur(); });
  let talkTouch = false;
  $('talk').addEventListener('pointerdown', e => { talkTouch = e.pointerType !== 'mouse'; });
  $('talk').addEventListener('pointerup', e => { if (e.pointerType !== 'mouse' && !onBar(e)) tap(); });
  $('talk').addEventListener('click', e => { if (!onBar(e) && !(talkTouch && e.detail)) tap(); talkTouch = false; $('next').blur(); });
  // Pressing anywhere on a task panel works like its button.
  $('task').addEventListener('pointerdown', e => {
    if (!input.enabled || e.composedPath().some(n => n instanceof HTMLButtonElement)) return;
    e.preventDefault(); input.press('use'); input.touch.held.add('use');
    const up = () => { input.touch.held.delete('use'); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
  $('prompt').addEventListener('click', () => { tap(); $('prompt').blur(); });
  let sigT = 0; const signal = () => { if (performance.now() - sigT < 600) return; sigT = performance.now(); const i = sig++ % SIGNALS.length; if (link.live) { link.signal(i); hud.feed(`You: ${SIGNALS[i]}`); sound.play('signal'); } };
  $('signal').addEventListener('click', () => { signal(); $('signal').blur(); });
  for (const d of document.querySelectorAll('#game dialog')) {
    d.querySelector('[data-close]').onclick = () => { sound.play('back'); d.close(); };
    d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
    d.addEventListener('close', () => { input.capture = null; });
    d.addEventListener('cancel', e => { if (input.capture) { e.preventDefault(); input.capture('Escape'); input.capture = null; } });
  }
  addEventListener('keydown', e => { if (screen === 'paused' && !document.querySelector('dialog[open]') && !e.repeat && prefs.keys.pause.includes(e.code)) { e.preventDefault(); resume(); } });
  input.onPause = () => setTimeout(pause, 0); input.onSignal = signal; input.onDevice = () => { ctxNow = ''; syncTouch(); };
  input.onLock = on => document.body.classList.toggle('locked', !!on);
  input.onPadMenu = i => {
    const d = document.querySelector('dialog[open]'); if (d) { if (i === 1) d.close(); return; }
    if (screen === 'title' && (i === 0 || i === 9)) $('play').click(); else if (screen === 'paused' && (i === 0 || i === 9 || i === 1)) resume();
  };
  hud.onPick = i => { if (input.enabled) input.edge.pick = i; };
  const hide = () => { keep(true); if (screen === 'play' && !QUICK) { if (busy) { goLocal(); link.leave(); } else pause(); } };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); else { last = performance.now(); if (screen === 'play') goOnline(); } });
  addEventListener('pagehide', hide);
}

async function boot() {
  setLoad(0.1);
  try {
    const [V, R, A] = await Promise.all([import('./gfx/view.js'), import('./gfx/renderer.js'), import('./gfx/assets.js')]);
    G = V; const gpu = R.gpuName();
    if (gpu === null) return fail('This game needs WebGL 2. Try a current browser with hardware acceleration turned on.');
    autoTier = autoQuality({ gpu, mobile: coarse, cores: navigator.hardwareConcurrency || 4, memory: navigator.deviceMemory || 8, side: Math.min(window.screen?.width || 0, window.screen?.height || 0), cap: TRAILER || !coarse ? null : eased() });
    const q = params.get('q'); makeView($('scene'), TIERS.includes(q) ? q : TRAILER ? 'high' : prefs.quality === 'auto' ? autoTier : prefs.quality);
    const poll = setInterval(() => { const p = A.progress; if (p.asked) setLoad(0.15 + 0.8 * p.got / p.asked); }, 100);
    hud = new Hud(prefs); input = new Input($('scene'), prefs); input.bindTouch($('touch'));
    await view.init();
    if (TRAILER) { clearInterval(poll); const { installTrailer } = await import('./trailer.js'); $('loading').hidden = true; document.body.dataset.screen = 'trailer'; await installTrailer({ view, hud, prefs }); return; }
    sound = new Sound(prefs); voice = new Voices(sound, prefs); voice.off = QUICK || params.get('voice') === '0';
    link = new Link({ status: netLabel,
      fuse: () => { if (game) game.buff = N.fuseMs / 1000; hud.note('Everyone on the line', 'Fusion', 'Harder hits and more points for twenty seconds', 3, 'good', true); sound.play('fuse'); view.flash('#ffd890', 0.2); },
      signal: (p, t) => { hud.feed(`${p.name}: ${t}`, p.color); sound.play('signal'); },
      foes: (d, from) => sweep?.hear(d, from) });
    applyPrefs();
    if (!params.has('ch')) await backdrop();
    clearInterval(poll);
  } catch (e) { console.warn(e); return fail('The game failed to load. Check your connection and try again.'); }
  bindUi(); addEventListener('resize', resize);
  // iOS can report the old size while rotating
  addEventListener('orientationchange', () => { resize(); setTimeout(resize, 300); });
  window.visualViewport?.addEventListener('resize', () => { if (innerWidth !== view.R.cw || innerHeight !== view.R.ch) resize(); });
  try { const mod = await import('../../progress.js'); progress = mod.createProgress(SLUG, { initial: blank(), valid: validSave, legacy: () => null, describe }); } catch { const d = store.get('local-v1'); if (d && validSave(d)) progress.data = d; }
  setLoad(1); view.fadeTo = 0; drawBack(0.016);
  refresh(); show('title'); loading(false); sound.setMood('title'); sound.setAmb('roof');
  last = performance.now(); requestAnimationFrame(frame);
  progress.mount?.({ hosts: [$('host')], boards: { 'chapter-v1': 'Best chapter score', 'sweep-v1': 'Best sweep score' }, describe, apply: (d, gone) => { if (gone) store.del('mark-v1'); refresh(); }, formatScore: fmt, ready: c => link.setClient(c) });
  const offline = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
  if (params.has('debug') || QUICK) window.ES = { get game() { return game; }, get sweep() { return sweep; }, get hub() { return hub; }, get view() { return view; }, get input() { return input; }, get screen() { return screen; }, get busy() { return busy; }, get save() { return progress.data; }, get ghosts() { return ghostList; }, get mode() { return mode; }, hud, link, prefs, sound, voice, startGame, startSweep, skipAct, advance, pause, resume, T, ON, CHAPTERS, Bot };
  const ch = +params.get('ch'); if (ch >= 1 && ch <= 22) startGame(ch, Math.max(0, (+params.get('sc') || 1) - 1), +params.get('step') || 0);
}
boot();
