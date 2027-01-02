// Boot, menus, the run lifecycle and the frame loop.
import { createProgress, lifecycle } from '../../progress.js';
import { Renderer, loadKit, QUALITY } from '../engine/js/renderer.js';
import { loadCore, Core } from '../engine/js/core.js';
import { compilePack, addEncounter } from '../engine/js/content.js';
import { Scene } from '../engine/js/scene.js';
import { probeWebGPU } from '../engine/js/raytrace.js';
import { FEEL, DIFFICULTY } from '../engine/js/tuning.js';
import { CTRL, ST, STAGE, SFLAG } from '../engine/js/consts.js';
import { clamp } from '../engine/js/noise.js';
import { Input } from './input.js';
import { TouchUi } from './touch.js';
import { Hud, clock, esc } from './hud.js';
import { LESSON } from './hints.js';
import { Sound } from './audio.js';
import { cueFor } from './synth.js';
import { records, BOARDS, bestFor, fold, rankOf, grade, loadPrefs, savePrefs } from './records.js';
import { Session, liveEncounter, rosterOf } from './session.js';
import { Link, callsign } from './net.js';
import { builtin, BUILTIN, custom, savedCustom } from './packs.js';
import * as panels from './panels.js';

const $ = id => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const TEST = Q.has('quick'), AUTO = Q.has('auto'), TRAILER = Q.has('trailer');
const SPEED = clamp(+Q.get('speed') || 1, 0.25, 8);
const app = window.freeflow = { screen: 'loading', prefs: loadPrefs(), touch: matchMedia('(pointer: coarse)').matches || Q.has('touch'), run: null, callsign, test: TEST, noLock: TEST || Q.has('nolock'), tune: {}, switches: {} };
if (TEST) Object.assign(app.prefs, { enc: '', hero: '', level: 1, seen: {}, keys: {} });
const P = app.prefs;

function fatal(msg) {
  document.body.dataset.screen = app.screen = 'error'; $('loading').hidden = true;
  if (msg) $('fatal-msg').textContent = msg; $('fatal').hidden = false; $('fatal-retry').onclick = () => location.reload();
}
const progress = (k, msg) => { $('load-fill').style.transform = `scaleX(${k})`; if (msg) $('load-msg').textContent = msg; };

function pickQuality() {
  const q = Q.get('q') || (TRAILER ? 'high' : P.quality);
  if (QUALITY[q]) return q;
  try {
    const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return 'low';
    const ext = gl.getExtension('WEBGL_debug_renderer_info'), name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return 'min';
    if (/mali|adreno|powervr/i.test(name)) return 'low';
    if (/intel/i.test(name) && !/arc/i.test(name)) return 'medium';
  } catch { /* fall through */ }
  return app.touch ? 'medium' : 'high';
}

async function boot() {
  try {
    const q = pickQuality();
    const gpu = (P.rays || TRAILER) && QUALITY[q].trace && Q.get('gpu') !== '0' ? Promise.race([probeWebGPU(Q.get('gpu') === '1'), new Promise(r => setTimeout(() => r(null), 4000))]) : null;
    const packId = Object.hasOwn(BUILTIN, Q.get('pack') ?? '') ? Q.get('pack') : 'dbz';
    const [kit, mod, pack] = await Promise.all([loadKit(undefined, k => progress(k * 0.7, 'Gathering fighters…')), loadCore(), builtin(packId)]);
    progress(0.8, 'Lighting the world…'); await new Promise(r => setTimeout(r, 20));
    app.kit = kit; app.core = new Core(mod);
    app.R = new Renderer($('scene'), kit, q, { preserve: TRAILER, adapter: await gpu, override: P.rays || TRAILER ? {} : { trace: 0, reflect: 0 } });
    $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); fatal('The graphics context was lost. Reload the page to keep fighting.'); });
    app.R.resize(innerWidth, innerHeight);
    usePack(packId, compilePack(pack));
    if (TRAILER) {
      document.body.dataset.screen = app.screen = 'trailer'; $('loading').hidden = true;
      (await import('./trailer.js')).install(app); return;
    }
    if (Q.get('pack') === 'custom' && savedCustom()) try { usePack('custom', await custom(savedCustom(), kit)); } catch (e) { console.warn(e); }
    await init();
  } catch (e) { console.error(e); fatal(/WebGL/.test(e.message) ? '' : `Something went wrong while loading: ${e.message}`); }
}

function usePack(id, content) {
  app.packId = id; app.content = content;
  for (const k of ['duel', 'coop']) addEncounter(content, 'live-' + k, liveEncounter(content, k));
  app.S?.ending?.stop();
  const S = app.S = new Scene(app.R, null, content, app.core);
  S.on(onEvent);
  applyPrefs();
}
app.usePack = async (id, content) => { endRun(); usePack(id, content ?? compilePack(await builtin(id))); P.enc = ''; P.hero = ''; buildTitle(); await showcase(); };

// ---------- preferences ----------
app.save = () => { if (!TEST) savePrefs(P); applyPrefs(); };
function applyPrefs() {
  const S = app.S; if (!S) return;
  S.cam.shakeScale = P.shake; S.fx.flashScale = P.flash;
  Object.assign(FEEL.on, { shake: P.shake > 0, flash: P.flash > 0, fovKick: P.motion, camSwing: P.motion, radialBlur: P.motion, speedLines: P.motion, shockwaves: P.motion, cinematic: P.cinematic, haptics: P.haptics }, app.feel ?? {});
  document.documentElement.style.setProperty('--ui', P.ui);
  document.body.classList.toggle('calm', !P.motion);
  app.audio?.apply();
}
app.applyPrefs = applyPrefs;

// ---------- title ----------
const list = () => Object.values(app.content.encounters).filter(e => !e.hidden).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
const heroes = () => { const r = rosterOf(app.content); return r.length ? r : [0]; };
const isLive = id => id === 'live-duel' || id === 'live-coop';
const KIND = { duel: 'Duel', crowd: 'One against many', training: 'Practice', pvp: 'Live', coop: 'Live' };

function buildTitle() {
  const c = app.content, modes = [...list(), c.encounters['live-duel'], c.encounters['live-coop']];
  if (!modes.some(m => m.id === P.enc)) P.enc = modes[0].id;
  $('tagline').textContent = c.pack.tagline ?? c.pack.name ?? '';
  $('modes').replaceChildren(...modes.map(m => {
    const b = document.createElement('button'); b.className = 'mode' + (isLive(m.id) ? ' live' : ''); b.id = 'mode-' + m.id; b.dataset.id = m.id; b.setAttribute('role', 'radio');
    b.innerHTML = `<small>${esc(KIND[m.mode] ?? 'Fight')}</small><b>${esc(m.name)}</b><em></em>`;
    b.onclick = () => { if (P.enc === m.id && app.input.device === 'key' && performance.now() - (app.pickedAt ?? 0) < 450) return play(); app.pickedAt = performance.now(); P.enc = m.id; app.audio.play('ui'); refreshTitle(); showcase(); };
    return b;
  }));
  $('heroes').replaceChildren(...heroes().map((h, i) => {
    const f = c.fighters[h], b = document.createElement('button'); b.id = 'hero-' + i; b.dataset.h = h; b.textContent = f.name; b.setAttribute('role', 'radio');
    b.onclick = () => { P.hero = f.id; app.audio.play('ui'); refreshTitle(); showcase(); }; return b;
  }));
  $('levels').replaceChildren(...DIFFICULTY.map((d, i) => { const b = document.createElement('button'); b.id = 'lv-' + i; b.textContent = d.name; b.setAttribute('role', 'radio'); b.onclick = () => { P.level = i; app.audio.play('ui'); app.save(); refreshTitle(); }; return b; }));
  refreshTitle();
}
function chosenHero(e) {
  if (e.lockPlayer) return e.player;
  const h = app.content.names.fighter.indexOf(P.hero);
  return heroes().includes(h) ? h : heroes().includes(e.player) ? e.player : isLive(e.id) ? heroes()[0] : e.player;
}
function refreshTitle() {
  const c = app.content, e = c.encounters[P.enc]; if (!e) return;
  const d = app.progress?.data ?? records.initial, h = chosenHero(e), f = c.fighters[h], live = isLive(e.id);
  for (const b of $('modes').children) {
    b.setAttribute('aria-checked', b.dataset.id === e.id);
    const m = c.encounters[b.dataset.id], best = bestFor(d, m.board);
    b.lastChild.textContent = best ? best.toLocaleString('en-US') : '';
  }
  $('pick-name').textContent = e.name; $('pick-blurb').textContent = e.blurb ?? '';
  const best = bestFor(d, e.board);
  $('pick-best').textContent = e.id === 'live-duel' ? `${d.liveWins} live wins` : e.id === 'live-coop' ? `${d.liveWaves} waves cleared together` : best ? `Best ${best.toLocaleString('en-US')}` : c.arenas[e.arena].name ?? '';
  for (const b of $('heroes').children) { const on = +b.dataset.h === h || (e.lockPlayer && c.fighters[b.dataset.h].name === f.name); b.setAttribute('aria-checked', on); b.disabled = !!e.lockPlayer && !on; }
  $('hero-blurb').textContent = [f.title, f.blurb].filter(Boolean).join('. ');
  for (const [i, b] of [...$('levels').children].entries()) b.setAttribute('aria-checked', i === P.level);
  $('level-row').hidden = live || e.mode === 'training';
  $('play').textContent = live ? (e.id === 'live-duel' ? 'Enter the arena' : 'Join the fight') : e.mode === 'training' ? 'Train' : 'Fight';
  $('rank').textContent = `${rankOf(d)}${d.combo ? ` · best combo ${d.combo}` : ''}`;
}

/** The chosen fighter posed in the chosen arena behind the menu. */
let showTicket = 0;
async function showcase() {
  const t = ++showTicket, S = app.S, c = app.content, e = c.encounters[P.enc], h = chosenHero(e);
  const key = `${c.pack.id}|${e.arena}|${h}|${e.id}`; if (app.shown === key && S.menu) return;
  await new Promise(r => setTimeout(r, 30)); if (t !== showTicket || app.run) return;
  const rival = e.mode === 'duel' ? e.spawns.find(s => c.defs[s.def]?.boss)?.def : e.spawns.find(s => c.defs[s.def]?.boss)?.def;
  const [x, , z] = e.mode === 'duel' ? [0, 0, 0] : e.start ?? [0, 0, 0];
  addEncounter(c, '_menu', { arena: e.arena, player: c.names.fighter[h], mode: 'menu', hidden: true, start: [x, 0, z], stages: [{ until: 'never', flags: ['passive'] }] });
  const hs = [{ def: h, ctrl: CTRL.dummy }]; if (rival !== undefined && rival !== h) hs.push({ def: rival, ctrl: CTRL.dummy, team: 1, x: x - 2.2, z: z - 3.2 });
  S.input = S.beforeStep = null; S.paused = false; S.timeScale = 1; S.noSlow = false; S.manualLock = false; S.calm = false; S.lockTarget = -1;
  app.loading = true;
  try { await S.start('_menu', { heroes: hs, seed: 1 }); } finally { app.loading = false; }
  if (t !== showTicket) return;
  app.shown = key; S.menu = true;
  const core = S.core, a = core.fighters[0];
  core.cmd('place', 0, 0, a.x, a.y, a.z, 0.75);
  if (hs[1]) { const b = core.fighters[1]; core.cmd('place', 1, 0, b.x, b.y + (e.mode === 'duel' ? 1.2 : 0), b.z, 0.35); core.cmd('hold', 1, 0, e.mode === 'duel' ? 6 : 0); }
  core.publish();
  const ht = c.fighters[h].stats.height;
  S.cam.fixed = time => {
    const p = [a.x, a.y, a.z], wide = innerWidth > innerHeight, sw = Math.sin(time * 0.15) * 0.25;
    const r = ht * (wide ? 2.3 : 3.0), ang = 0.1 + sw;
    return { pos: [p[0] + Math.sin(ang) * r, p[1] + ht * 0.05, p[2] + Math.cos(ang) * r], target: [p[0], p[1] + ht * 0.08, p[2]], fov: 40 };
  };
  layoutShift();
}
function layoutShift() { if (!app.R) return; const wide = innerWidth / innerHeight > 1.15; app.R.cam.shift = app.S?.menu ? (wide ? [-0.12, 0] : [0, -0.36]) : null; }

// ---------- running a fight ----------
function setScreen(s) {
  app.screen = document.body.dataset.screen = s;
  $('title').hidden = s !== 'title'; $('hud').hidden = !(s === 'play' || s === 'pause'); $('pause').hidden = s !== 'pause'; $('results').hidden = s !== 'results';
  $('touch').hidden = !(s === 'play' && app.input.device === 'touch');
}
app.deviceChanged = d => { document.body.dataset.device = d; $('touch').hidden = !(app.screen === 'play' && d === 'touch'); if (app.hud.S) app.hud.buildActs(); };

const assisted = () => P.autoCounter || P.generous || P.speed < 1 || P.tough;
function runRules(e) {
  const r = { ...DIFFICULTY[e.mode === 'training' ? 1 : P.level].rules };
  for (const k in r) if (e.rules?.[k] !== undefined && /Tokens/.test(k)) r[k] = Math.max(1, e.rules[k] + r[k] - (k === 'meleeTokens' ? 2 : 1));
  if (P.autoCounter) r.autoCounter = 1; if (P.generous) r.generousCounter = 1; if (P.tough) r.dmgTaken = (r.dmgTaken ?? e.rules?.dmgTaken ?? 1) * 0.5;
  if (TEST) Object.assign(r, { enemyHp: 0.25, waveGapSec: 0.5, firstAttackDelaySec: 0.3, spawnGapSec: 0.1 });
  return { ...r, ...app.tune };
}

async function play(o = {}) {
  if (app.starting) return;
  const c = app.content, id = o.id ?? P.enc, e = c.encounters[id]; if (!e) return;
  app.starting = true; showTicket++;
  app.audio.play('ok'); app.save();
  const hero = o.hero ?? chosenHero(e), live = isLive(id), S = app.S;
  endRun();
  $('loading').hidden = false; $('loading').classList.add('soft'); progress(0.1, e.name);
  try {
    while (app.loading) await new Promise(r => setTimeout(r, 30));
    const extra = live ? [...heroes(), ...(id === 'live-coop' ? (c.pack.live?.mobs ?? []).map(m => c.names.fighter.indexOf(m)).filter(i => i >= 0) : [])] : [hero];
    await S.preload(id, [...new Set(extra)], k => progress(0.1 + k * 0.7));
    const seed = o.seed ?? (TEST ? 7 : (Math.random() * 1e9) | 0);
    const run = app.run = { id, enc: e, hero, live, seed, level: P.level, mult: live ? 1 : DIFFICULTY[P.level].score, carry: o.carry ?? 0, carryT: o.carryT ?? 0, carryKos: o.carryKos ?? 0, from: o.stage ?? 0,
      ranked: !live && !TEST && !AUTO && !assisted() && !o.stage && !Object.keys(app.tune).length && !Object.keys(app.switches).length && !app.slowmo && !!BOARDS[e.board], cp: { stage: o.stage ?? 0, score: o.carry ?? 0, t: o.carryT ?? 0, kos: o.carryKos ?? 0 }, over: false, stats: { variety: 0 } };
    let stages;
    if (TEST && !live && e.mode !== 'training') stages = e.stages.map((s, i) => ({ ...s, spawn_len: Math.min(s.spawn_len, 1), time_min: Math.min(s.time_min, 2), time_max: s.kind === STAGE.fight ? Math.min(s.time_max || 8, 8) : s.time_max, flags: s.flags & ~SFLAG.endless, ...(i > 1 && e.mode !== 'duel' ? { spawn_len: 0 } : {}) }));
    const opts = { seed, player: hero, ctrl: AUTO ? CTRL.auto : CTRL.player, stage: o.stage ?? 0, rules: live ? {} : runRules(e), switches: live ? {} : app.switches, stages };
    if (TEST && !live) opts.spawns = e.spawns.map(s => ({ ...s, count: Math.min(s.count, 3), delay: 0 }));
    S.menu = false; app.shown = ''; S.calm = undefined; S.paused = false; S.manualLock = !AUTO; S.lockTarget = -1;
    S.noSlow = live; S.timeScale = live ? 1 : (app.slowmo ?? P.speed) * SPEED; S.maxSteps = TEST ? 60 : live ? 12 : undefined;
    S.input = AUTO ? null : s => app.input.sample(s);
    app.hud.mount(S, run);
    await S.start(id, opts);
    if (TEST) S.skipEnding = true;
    if (live) {
      run.session = new Session({ core: S.core, content: c, arena: S.arena, kind: id === 'live-duel' ? 'duel' : 'coop', me: S.me, hero, seed, now: performance.now(), on: (t, d) => liveEvent(run, t, d) });
      S.beforeStep = () => run.session.step(S.core.dt);
      run.wantLock = true; connect(run);
      if (run.session.kind === 'duel') app.hud.showBanner(e.name, 'Warm up while a challenger is found');
    } else run.wantLock = e.mode === 'duel';
    if (!TEST) app.progress.start(BOARDS[e.board] ? e.board : 'duel-v1');
    app.audio.score(e.meta[run.from]?.music ?? e.music ?? 'battle', true); app.audio.target = 0.4;
    setScreen('play'); app.input.enable(true); app.input.idle = 0;
    S.frame(1 / 60); app.hud.update(0); exposed = -1e9; expose(run, S, S.core.fighters[S.me]);
  } catch (err) {
    console.error(err); endRun(); setScreen('title'); showcase();
    panels.message(app, 'That fight could not start', String(err.message || err));
  } finally { app.starting = false; $('loading').hidden = true; $('loading').classList.remove('soft'); }
}
app.play = play;

function connect(run) {
  if (!run.session) return;
  if (app.packId !== 'dbz') { run.netNote = 'Practice · live rooms use the showcase pack'; return; }
  if (!app.client) { run.netNote = 'Connecting…'; run.pendingNet = true; setTimeout(() => { if (run.pendingNet) run.netNote = 'Offline · practising alone'; }, 6000); return; }
  run.pendingNet = false; run.netNote = '';
  run.link ??= new Link(app.client, run.session, (st, why) => { run.net = st; run.netWhy = why; });
  run.link.start();
}
function netText(run) {
  const s = run.session; if (!s) return '';
  if (run.netNote) return run.netNote;
  if (run.net === 'live') return s.humans > 1 ? `Live · ${s.humans} fighters` : s.kind === 'duel' ? 'Live · waiting for a challenger' : 'Live · others can drop in';
  if (run.net === 'joining') return 'Connecting…';
  if (run.net === 'retrying') return 'Reconnecting · practising alone';
  return run.netWhy === 'replaced' || run.netWhy === 'already_seated' ? 'Playing in another tab · practising alone' : 'Offline · practising alone';
}
function liveEvent(run, t, d) {
  const H = app.hud, A = app.audio;
  switch (t) {
    case 'fx': app.S.show(d, true); break;
    case 'join': H.note(`${callsign(d.name)} has arrived`); A.play('gong'); break;
    case 'leave': H.note(`${callsign(d.name)} left`); break;
    case 'ready': H.showBanner(`Round ${d.round}`, 'Get ready', 2); H.teach('parry'); app.S.cam.snap = true; break;
    case 'fight': H.showBanner('Fight!', '', 1.1, 'gold'); A.play('gong'); break;
    case 'over': H.showBanner(d.draw ? 'Draw' : d.won ? 'Round won' : 'Round lost', '', 2.8, d.won ? 'gold' : 'red'); A.play(d.won ? 'ready' : 'lost'); break;
    case 'done': H.showBanner(d.won ? 'Victory' : 'Defeat', 'A new match starts shortly', 5, d.won ? 'gold' : 'red'); A.play(d.won ? 'win' : 'lose'); bank(run); break;
    case 'wave': H.showBanner(`Wave ${d.wave}`, d.boss ? 'A champion approaches' : '', 2.2); if (d.wave === 1) H.teach('strike'); break;
    case 'cleared': H.showBanner('Wave cleared', 'Catch your breath', 2.4, 'small'); A.play('ready'); if (run.session?.humans > 1) run.shared = (run.shared ?? 0) + 1; bank(run); break;
    case 'wipe': H.showBanner('Overrun', 'Regrouping…', 3.5, 'red'); A.play('lose'); break;
  }
}
function bank(run) {
  const s = run.session; if (!s || TEST) return;
  const b = run.banked ??= { w: 0, v: 0, k: 0 }, add = { live: true, liveWins: s.stats.wins - b.w, liveWaves: (run.shared ?? 0) - b.v, kos: s.stats.kos - b.k };
  if (add.liveWins || add.liveWaves || add.kos) { app.progress.checkpoint(fold(app.progress.data, add)); run.banked = { w: s.stats.wins, v: run.shared ?? 0, k: s.stats.kos }; }
}

function endRun() {
  const run = app.run; if (!run) return;
  bank(run); run.link?.dispose();
  app.run = null; app.input.enable(false); app.hud.unmount(); app.audio.hush();
  const S = app.S; S.input = S.beforeStep = null; S.paused = false; S.ending?.stop(); S.ending = null; S.endingAt = -1; S.lockTarget = -1;
}
function toTitle() { endRun(); app.progress.menu(); refreshTitle(); setScreen('title'); app.audio.score('menu', true); showcase(); $('play').focus({ preventScroll: true }); }

app.toggleLock = () => { const run = app.run; if (!run) return; const on = app.S.lockTarget >= 0 || run.wantLock; run.wantLock = !on; run.unlocked = on; run.lockPick = -1; app.audio.play('ui'); };
function updateLock(run, S) {
  const F = S.core.fighters, f = F[S.me];
  const ok = i => i >= 0 && F[i]?.active && F[i].hp > 0 && F[i].team !== f.team && F[i].state !== ST.dead;
  let t = -1;
  const auto = run.session?.kind === 'duel' ? run.session.rival() : run.enc.mode === 'duel' ? S.rival : -1;
  if (S.core.world.stage_kind === STAGE.pursuit) t = S.rival;
  else if (run.wantLock) {
    if (ok(auto)) t = auto; else if (ok(run.lockPick ?? -1)) t = run.lockPick;
    else if (auto < 0 && run.enc.mode !== 'duel') {
      let bd = 1e9; const a = S.cam.forward;
      for (const o of F) if (ok(o.i)) { const dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz) + 1, s = d * (1.6 - (dx * a[0] + dz * a[2]) / d); if (s < bd) { bd = s; t = o.i; } }
      run.lockPick = t; if (t < 0 && S.core.world.alive_enemies === 0 && S.time > 1) run.wantLock = false;
    }
  } else if (!run.session && run.enc.mode !== 'duel' && !run.unlocked && S.core.world.alive_enemies === 1 && ok(f.target) && F[f.target].flags & 2) t = f.target;
  S.lockTarget = ok(t) ? t : -1;
}

function onEvent(e, S) {
  const run = app.run; if (!run || S !== app.S) return;
  run.session?.event(e);
  app.hud.event(e);
  const f = S.core.fighters[S.me], mine = e.a === S.me, hurt = e.b === S.me;
  const cue = cueFor(e, S.me, S.content, f.combo);
  if (cue) {
    const [s, g, o] = cue; let k = g, pan = 0;
    if (!mine && !hurt && e.type !== 'spawn') {
      const dx = e.x - f.x, dy = e.y - f.y, dz = e.z - f.z, d = Math.hypot(dx, dy, dz), r = S.cam.right;
      k *= clamp(1.1 - d / (s === 'boom' || s === 'quake' || s === 'rock' || s === 'beam' ? 160 : 60), 0, 1); pan = d > 1 ? (dx * r[0] + dz * r[2]) / d * 0.7 : 0;
    }
    app.audio.play(s, { g: k, pan, ...o, duck: o?.duck && (mine || hurt || k > 0.6) });
  }
  const tally = e.type === 'thud' ? (hurt && !e.w && 'downs') : !mine ? '' : e.type === 'grab' ? 'grabs' : e.type === 'evade' && e.v === 1 ? 'vaults' : e.type === 'beatdown' && !e.w ? 'beats' : '';
  if (tally) run.stats[tally] = (run.stats[tally] ?? 0) + 1;
  if (e.type === 'hit') { if (hurt) app.input.rumble(FEEL.hapticHurtMs, 0.8); else if (mine) app.input.rumble(e.w >= 2 ? FEEL.hapticHeavyMs : FEEL.hapticHitMs, e.w >= 2 ? 0.7 : 0.3); }
  if (e.type === 'stage' && !run.live) {
    const m = run.enc.meta[e.v], st = run.enc.stages[e.v];
    if (st && st.flags & SFLAG.checkpoint) run.cp = { stage: e.v, score: run.carry + f.score, t: run.carryT + S.core.world.time, kos: run.carryKos + f.kos };
    if (m?.music) app.audio.score(m.music, true); else if (e.v > 0 && run.enc.meta[e.v - 1]?.music) app.audio.score(run.enc.music ?? 'battle');
  }
  if (e.type === 'outcome') { run.over = true; run.won = e.v === 1; run.endStats = snapshot(f); if (!S.sawFinale) setTimeout(() => app.run === run && app.audio.play(run.won ? 'win' : 'lose'), 500); }
}
const snapshot = f => ({ score: f.score, hp: f.hp / f.max_hp, combo: f.best_combo, taken: f.hits_taken, perfects: f.perfects, counters: f.counters, crits: f.crits, finishers: f.finishers, kos: f.kos });

function finish() {
  const run = app.run, S = app.S, w = S.core.world; if (run.done) return; run.done = true;
  const st = run.endStats ?? snapshot(S.core.fighters[S.me]);
  const endless = run.enc.stages.some(s => s.flags & SFLAG.endless);
  const time = w.time - w.end_t + run.carryT;
  const g = grade({ ...st, score: st.score + run.carry, won: run.won, time, variety: run.stats.variety, mult: run.mult, par: run.enc.par ?? 150, endless });
  const kos = st.kos + run.carryKos, before = bestFor(app.progress.data, run.enc.board);
  const ranked = run.ranked && (run.won || endless) && g.total > 0;
  if (!TEST && !AUTO && run.enc.mode !== 'training') app.progress.finish(ranked ? g.total : null, fold(app.progress.data, { won: run.won, kos, combo: st.combo, board: run.enc.board, ranked, score: g.total }));
  const L = run.lastHurt;
  const why = run.won ? (ranked && g.total > before && before > 0 ? 'New personal best!' : run.enc.victory ?? `${run.enc.name} cleared.`)
    : `${L ? `${esc(L.by ?? 'A foe')}${L.move ? ` caught you with ${esc(L.move)}` : ' brought you down'}. ` : ''}${app.hud.keys(LESSON[L?.k ?? 1])}`;
  const cells = [['Best combo', st.combo], ['Knockouts', kos], ['Counters', st.counters], ['Perfects', st.perfects], ['Criticals', st.crits], ['Finishers', st.finishers], ['Hits taken', st.taken], ['Time', clock(time)], ['Wreckage', w.destroyed]];
  $('r-body').innerHTML = `<div class="verdict ${run.won ? 'won' : 'lost'}"><div class="grade g${g.letter}">${g.letter}</div><div><h1>${run.won ? 'Victory' : endless ? 'Run over' : 'Defeat'}</h1><p>${run.won ? esc(why) : why}</p></div></div>
    <div class="total"><b id="r-score" data-v="${g.total}">0</b><span>${ranked ? 'Ranked score' : run.live ? '' : TEST || AUTO ? 'Practice score' : !run.enc.board ? 'Score' : run.from ? 'Unranked · continued from a checkpoint' : !run.ranked ? 'Unranked · assists or tuning on' : 'Win to rank this score'}</span></div>
    <dl class="cells">${cells.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
  const all = list().filter(e => e.mode !== 'training'), nx = all[(all.findIndex(e => e.id === run.id) + 1) % Math.max(1, all.length)];
  $('r-retry').hidden = run.won || run.cp.stage <= 0;
  $('r-next').hidden = !run.won || !nx || nx.id === run.id; if (nx) { $('r-next').textContent = `Next: ${nx.name}`; $('r-next').onclick = () => { P.enc = nx.id; play({ id: nx.id }); }; }
  app.input.enable(false); app.audio.hush(); setScreen('results');
  if (S.ending) app.audio.play('win');
  const el = $('r-score'), t0 = performance.now();
  const tick = () => { const k = Math.min(1, (performance.now() - t0) / (FEEL.countUpSec * 1000)); el.textContent = Math.round(g.total * (1 - (1 - k) ** 3)).toLocaleString('en-US'); if (k < 1 && el.isConnected) requestAnimationFrame(tick); };
  tick();
  const btns = [...$('results').querySelectorAll('.actions button:not(.labs-open)')]; btns.forEach(b => b.disabled = true);
  setTimeout(() => { btns.forEach(b => b.disabled = false); ($('r-retry').hidden ? $('r-again') : $('r-retry')).focus({ preventScroll: true }); }, FEEL.retryLockSec * 1000);
}

// ---------- pause ----------
app.pause = () => {
  const run = app.run; if (!run || app.screen !== 'play' || run.over) return;
  app.input.enable(false); app.audio.hush();
  const S = app.S, m = run.enc.meta[S.core.world.stage] ?? {};
  if (run.live) run.link?.stop(); else S.paused = true;
  $('p-goal').textContent = run.live ? 'You have stepped out of the live arena. Resume to drop back in.' : [run.enc.name, m.title, m.caption].filter(Boolean).join(' · ');
  $('p-restart').hidden = run.live; $('p-tune').hidden = run.live;
  $('p-skip').hidden = run.live || S.core.world.stage + 1 >= run.enc.stages.length;
  setScreen('pause'); $('resume').focus({ preventScroll: true });
};
function resume() {
  const run = app.run; if (!run || app.screen !== 'pause') return;
  app.S.paused = false; app.S.core.cmd('clearInput', app.S.me);
  if (run.live) connect(run); else app.S.timeScale = (app.slowmo ?? P.speed) * SPEED;
  setScreen('play'); app.input.enable(true);
}
app.resume = resume;
app.retune = () => { const run = app.run; if (!run || run.live) return; run.ranked = false; app.S.core.setRules({ ...app.content.pack.rules, ...run.enc.rules, ...runRules(run.enc) }, app.switches); };
app.escape = () => {
  if (document.querySelector('dialog[open]')) return false;
  if (!$('panel').hidden) { panels.close(app); return true; }
  if (app.screen === 'pause') { resume(); return true; }
  if (app.screen === 'play') { app.pause(); return true; }
  if (app.screen === 'results') { toTitle(); return true; }
  return false;
};
app.menuNav = k => {
  const root = !$('panel').hidden ? $('panel') : $(app.screen === 'title' ? 'title' : app.screen); if (!root) return;
  if (k === 'back') { app.escape(); return; }
  const els = [...root.querySelectorAll('button:not(:disabled), input, select, textarea')].filter(e => e.offsetParent !== null);
  let i = els.indexOf(document.activeElement);
  if (k === 'ok') { (els[i] ?? $('play')).click(); return; }
  i = i < 0 ? 0 : (i + (k === 'up' || k === 'left' ? -1 : 1) + els.length) % els.length; els[i]?.focus(); app.audio.play('ui');
};

// ---------- init ----------
async function init() {
  app.progress = createProgress('freeflow', records);
  app.audio = new Sound(P);
  app.input = new Input(app, $('stage'));
  app.hud = new Hud(app);
  app.touchUi = new TouchUi(app, $('touch'), $('stage'));
  document.body.dataset.device = app.input.device;
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { app.input.touchAt = performance.now(); app.input.use('touch'); } }, true);
  const resize = () => { app.R.resize(innerWidth, innerHeight); app.hud.resize(); layoutShift(); };
  addEventListener('resize', resize); resize();

  const on = (id, fn) => { $(id).onclick = () => { app.audio.play('ui'); fn(); }; };
  $('play').onclick = () => play();
  on('m-help', () => panels.help(app)); on('p-help', () => panels.help(app));
  on('m-settings', () => panels.settings(app)); on('p-settings', () => panels.settings(app));
  on('m-packs', () => panels.packs(app)); on('p-tune', () => panels.tuning(app));
  $('panel-close').onclick = () => panels.close(app);
  $('panel').addEventListener('pointerdown', e => { if (e.target.id === 'panel') panels.close(app); });
  on('h-menu', () => app.pause()); on('resume', resume); on('p-quit', toTitle); on('r-menu', toTitle);
  on('p-restart', () => play({ id: app.run.id, hero: app.run.hero }));
  on('r-again', () => play({ id: app.run.id, hero: app.run.hero }));
  on('r-retry', () => { const r = app.run; play({ id: r.id, hero: r.hero, stage: r.cp.stage, carry: r.cp.score, carryT: r.cp.t, carryKos: r.cp.kos }); });
  on('p-skip', () => { const S = app.S; app.run.ranked = false; S.core.cmd('stage', S.core.world.stage + 1); resume(); });
  addEventListener('keydown', e => { if (app.screen === 'play' && app.run?.over && app.S.ending && (e.code === 'Enter' || e.code === 'Space')) finish(); });
  $('stage').addEventListener('pointerdown', () => { if (app.screen === 'play' && app.run?.over && app.S.ending?.t > 1) finish(); });

  lifecycle(() => { app.input.clear(); if (app.screen === 'play' && (!TEST || app.run?.live)) app.pause(); }, () => { last = performance.now(); });

  if (Q.get('play') && app.content.encounters[Q.get('play')]) P.enc = Q.get('play');
  buildTitle(); applyPrefs();
  progress(0.9);
  await showcase();
  $('loading').hidden = true; setScreen('title');

  let last = performance.now(), acc = 0, frames = 0, skip = 0;
  const loop = now => {
    requestAnimationFrame(loop);
    const raw = Math.max(0, (now - last) / 1000); last = now;
    const dt = Math.min(raw, TEST ? 0.5 : 0.1);
    app.input.poll(dt);
    const S = app.S, run = app.run;
    if (app.loading || app.starting || !S.enc) return;
    if (run) {
      if (run.session) { run.session.pump(Math.min(raw, 0.25), now); app.hud.txt('net', netText(run)); }
      if (app.screen === 'play') {
        if (!AUTO) { updateLock(run, S); app.input.steer(S.cam); }
        const f = S.core.fighters[S.me];
        run.stats.variety = Math.max(run.stats.variety, f.variety);
        if ((run.pv = (run.pv ?? 0) - dt) <= 0) { run.pv = 0.15; app.hud.preview = S.lockTarget < 0 && !AUTO ? S.core.cmd('select', S.me, 0, 0, 0, 0) : -1; }
        S.frame(dt);
        app.hud.update(dt); app.hud.draw();
        const sp = Math.hypot(f.vx, f.vy, f.vz);
        app.audio.loop('aura', f.state === ST.charge || f.state === ST.transform ? 0.5 : 0);
        app.audio.loop('wind', S.ending ? 0 : clamp((sp - 20) / 80, 0, 0.5), 0.8 + Math.min(1, sp / 100) * 0.5);
        app.audio.loop('struggle', f.clash >= 0 ? 0.6 : 0);
        app.audio.target = run.over ? 0.2 : clamp(0.35 + f.combo / 20 + (f.hp < f.max_hp * 0.4 ? 0.3 : 0) + (f.form ? 0.3 : 0), 0, 1);
        expose(run, S, f);
        if (run.over && S.settled) finish();
      } else if (app.screen === 'results' && (skip++ & 1)) S.frame(dt * 2);
    } else if (S.menu) {
      if (app.R.qname !== 'min' || (skip++ % 4) === 0) S.frame(app.R.qname === 'min' ? dt * 4 : dt);
    }
    if (FEEL.on.dynRes && P.quality === 'auto' && !Q.has('q') && run && raw < 0.25) {
      acc += raw; frames++;
      if (acc > 2.5) { const avg = acc / frames, R = app.R; acc = frames = 0; const d = avg > 1 / 38 ? Math.max(0.55, R.dyn - 0.1) : avg < 1 / 56 ? Math.min(1, R.dyn + 0.05) : R.dyn; if (d !== R.dyn) { R.dyn = d; R.resize(innerWidth, innerHeight); } }
    }
  };
  requestAnimationFrame(loop);

  app.progress.mount({
    hosts: [$('m-packs'), $('r-menu')], boards: BOARDS, describe: records.describe, apply: () => refreshTitle(),
    ready: client => { app.client = client; if (app.run?.pendingNet && app.screen === 'play') connect(app.run); },
  });
  if (Q.get('play') && app.content.encounters[Q.get('play')]) play({ stage: +Q.get('stage') || 0 });
}

// A few numbers for automated checks.
let exposed = 0;
function expose(run, S, f) {
  const now = performance.now(); if (now - exposed < 100 && !run.over) return; exposed = now;
  const w = S.core.world, d = $('hud').dataset;
  Object.assign(d, { hp: Math.round(f.hp), maxhp: Math.round(f.max_hp), ki: Math.round(f.ki), maxki: Math.round(f.max_ki), meter: Math.round(f.meter), combo: f.combo, best: f.best_combo, score: Math.round(f.score),
    foes: w.alive_enemies, stage: w.stage, state: f.state, t: w.time.toFixed(1), x: f.x.toFixed(1), y: f.y.toFixed(1), z: f.z.toFixed(1), r: Math.round(Math.hypot(f.x, f.z)), bound: S.arena.radius,
    kos: f.kos, dealt: Math.round(f.dmg_dealt), fly: f.flying, over: run.over ? 1 : 0, humans: run.session?.humans ?? 1, net: run.net ?? 'off', phase: run.session?.phase ?? '', run: run.id,
    beat: f.beat, pair: f.pair, grabs: run.stats.grabs ?? 0, vaults: run.stats.vaults ?? 0, beats: run.stats.beats ?? 0, downs: run.stats.downs ?? 0,
    cam: S.cam.cineW > 0 || S.cam.shot ? -1 : +Math.hypot(S.cam.pos[0] - f.x, S.cam.pos[1] - f.y, S.cam.pos[2] - f.z).toFixed(1) });
}

boot();
