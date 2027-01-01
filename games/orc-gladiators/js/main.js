// Boot, screens and the frame loop.
import * as THREE from 'three';
import { T, F } from './tuning.js';
import { CLASSES, DIFFICULTY, WAVES, TITLE } from './data.js';
import { Arena, OP } from './sim.js';
import { Game, noInput } from './game.js';
import { Stage, QUALITY, guessQuality } from './stage.js';
import { loadWorldTex } from './world.js';
import { loadModel } from './model.js';
import { models } from './actor.js';
import { SKINS } from './looks.js';
import { View } from './view.js';
import { Input, keyName, PAD } from './input.js';
import { Hud, $, fmt, gradeName, esc } from './hud.js';
import { iconImg } from './icons.js';
import { loadPrefs, buildSettings, buildHelp } from './ui.js';
import { Sound } from './audio.js';
import { Cues, songFor, lineFor, classLine, CAPTIONS } from './cues.js';
import { Link } from './net.js';
import { resumeLocal } from './wire.js';
import { blankSave, validSave, validRun, captureRun, restoreRun } from './save.js';
import { clamp, wrap, dist } from './util.js';

const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer'), QUICK = params.has('quick'), DEBUG = params.has('debug') || QUICK;
const PREFS = 'orc-gladiators.prefs-v1';
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const prefs = loadPrefs(TRAILER ? null : store.get(PREFS));
const BOARD = 'glory-v1';

let renderer, tex, stage, view, input, hud, sound, link, cues = new Cues();
let game = null, screen = 'loading', mode = 'live', runs = 0, startWave = 0;
let last = performance.now(), endT = -1, ended = false, assisted = false, resultsAt = 0, autoQ = 'high', killsBanked = 0, wasShared = false, loadedAll = false, savedRun = null;
let progress = { data: blankSave(), checkpoint(d) { this.data = d; }, start() {}, finish(s, d) { if (d) this.data = d; }, hold() {}, menu() {} };
const seed = () => QUICK ? 7 + runs : (Math.random() * 2 ** 31) >>> 0;

// ------------------------------------------------------------------ helpers
function show(s) {
  screen = s; document.body.dataset.screen = s;
  $('title').hidden = s !== 'title'; $('hud').hidden = !(s === 'play' || s === 'paused'); $('pausemenu').hidden = s !== 'paused'; $('results').hidden = s !== 'results';
  input.enabled = s === 'play' && !TRAILER; input.clear(); game?.clearInput();
  $('plates').hidden = s !== 'play' && s !== 'paused';
  syncTouch();
}
function focusFirst(id) { if (input.device === 'touch') document.activeElement?.blur?.(); else [...$(id).querySelectorAll('.menu button')].find(b => !b.hidden && !b.disabled)?.focus({ preventScroll: true }); }
function syncTouch() {
  const t = input.device === 'touch';
  document.body.classList.toggle('touch', t);
  $('touch').hidden = !(t && screen === 'play');
  if (game) game.autoChase = t || input.device === 'pad';
  input.drawStick();
}
const TOUCH = { tab: 'Target', a6: 'the chain', a7: 'Evade', a8: 'the red flask', a9: 'the scroll', shop: 'the coin purse', talents: 'the star', use: 'Ready', jump: 'Jump' };
function label(a) {
  if (input.device === 'touch') return TOUCH[a] || (/^a\d$/.test(a) && game ? game.me.kit[+a[1]].name : a);
  if (input.device === 'pad') return PAD[a] || '';
  return keyName(prefs.keys[a]);
}
const isAssisted = () => prefs.speed < 1 || prefs.guard > 0;
function applyAssist() {
  if (!game || game.remote || screen === 'title') return;
  if (QUICK) { game.me.guard = 0.2; return; }
  if (prefs.guard > 0) game.me.guard = [1, 0.5, 0.25, 0][prefs.guard] ?? 1; else delete game.me.guard;
  if (isAssisted()) assisted = true;
}

// ------------------------------------------------------------------ stage
const qualityName = () => { const q = params.get('q') || prefs.quality; return QUALITY[q] ? q : autoQ; };
function buildStage() {
  const cam = view && { ...view.cam };
  if (view) { view.dispose(); stage.dispose(); }
  stage = new Stage($('scene'), tex, qualityName(), { renderer, fixed: TRAILER });
  view = new View(stage); view.dress();
  resize(); applyView();
  if (game) { view.bind(game); if (cam && screen !== 'title') Object.assign(view.cam, { yaw: cam.yaw, pitch: cam.pitch, want: cam.want }); if (screen === 'title') stageTitle(); }
  document.body.dataset.quality = stage.qname;
}
function resize() { stage?.resize(Math.max(1, innerWidth), Math.max(1, innerHeight)); }
function applyView() { Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, fov: prefs.fov, blood: prefs.blood, follow: prefs.follow }); }
function applyPrefs(k) {
  sound.setMuted(prefs.muted || TRAILER); for (const v of ['music', 'sfx', 'voice']) sound.setVol(v, prefs[v]);
  Object.assign(hud.opts, { hints: prefs.hints && !QUICK, captions: prefs.captions, numbers: prefs.numbers, meter: prefs.meter });
  F.autoTarget = prefs.autoTarget;
  document.body.classList.toggle('noplates', !prefs.plates);
  document.documentElement.style.setProperty('--u', prefs.text);
  if (k === 'quality') { perf.reset(); buildStage(); }
  applyView(); applyAssist();
  if (k === 'keys') { input.rebind(); hud.paintKeys(); }
  if (k) store.set(PREFS, prefs);
}
// Trade resolution for frame rate when the automatic setting struggles.
const perf = {
  t: 0, n: 0, slow: 0, reset() { this.t = this.n = this.slow = 0; },
  tick(raw) {
    if (params.get('q') || prefs.quality !== 'auto' || raw > 1) return;
    this.t += raw; this.n++;
    if (this.t < 3) return;
    const fps = this.n / this.t; this.t = this.n = 0;
    if (fps < 28) {
      if (stage.scale > 0.7) { stage.scale -= 0.15; resize(); }
      else if (++this.slow >= 2) { const order = ['min', 'low', 'medium', 'high'], i = order.indexOf(autoQ); if (i > 0 && game?.sim.phase !== 'fight') { autoQ = order[i - 1]; this.slow = 0; buildStage(); } }
    } else { this.slow = 0; if (fps > 55 && stage.scale < 1) { stage.scale = Math.min(1, stage.scale + 0.1); resize(); } }
  },
};

// ------------------------------------------------------------------ persistence
const describe = d => `${d.wins ? `Freed ${d.wins}× · ` : ''}Best wave ${d.far}/${WAVES.length} · ${fmt(d.best)} glory`;
function save(patch) { const d = { ...progress.data, ...patch }; if (validSave(d)) progress.checkpoint(d); return d; }
function bankKills() { const k = game.sim.stats.kills, n = Math.max(0, k - killsBanked); killsBanked = k; return Math.min(1e8, progress.data.kills + n); }
function checkpoint() {
  if (!game || ended || QUICK || screen === 'title' || TRAILER) return;
  const sim = game.sim;
  if (sim.phase === 'prep') { const r = captureRun(sim, game.me); if (validRun(r)) savedRun = r; }
  save({ run: savedRun && (savedRun.wave > 0 || savedRun.gold !== 40) ? savedRun : progress.data.run, far: Math.max(progress.data.far, sim.wave), kills: bankKills() });
}

// ------------------------------------------------------------------ title
function paintTitle() {
  const d = progress.data, r = d.run;
  $('continue').hidden = !r; $('play').classList.toggle('primary', !r);
  if (r) $('contsub').textContent = `${CLASSES[r.cls].title} · wave ${r.wave + 1} · ${DIFFICULTY[r.diff].name}${prefs.mode === 'solo' ? ' · offline' : ''}`;
  $('record').textContent = d.runs || d.far ? describe(d) : '';
  $('classes').innerHTML = CLASSES.map((c, i) => `<button role="radio" id="cls-${c.id}" data-i="${i}" aria-checked="${i === prefs.cls}" aria-label="${c.name}, ${c.title}" style="--c:${c.color}">${iconImg('c_' + c.id)}${d.freed & (1 << i) ? '<i title="Freed">♛</i>' : ''}<span>${c.title}</span></button>`).join('');
  const C = CLASSES[prefs.cls];
  $('classinfo').style.setProperty('--c', C.color);
  $('classinfo').innerHTML = `<h2>${C.name}</h2><div class="role">${C.title} · ${C.role} · ${C.attr} · uses ${C.res[0].toUpperCase() + C.res.slice(1)}</div><p>${C.blurb}</p><div class="kit">${C.abilities.map((a, i) => `<button data-a="${i}" aria-label="${a.name}">${iconImg(a.id)}<b>${a.lvl}</b></button>`).join('')}</div><div class="kitdesc" id="kitdesc"></div>`;
  kitDesc(0);
  $('diffs').innerHTML = DIFFICULTY.map((x, i) => `<button role="radio" data-i="${i}" aria-checked="${i === prefs.diff}">${x.name}</button>`).join('');
  const starts = [0, 3, 6, 9].filter(w => w <= d.far);
  if (!starts.includes(startWave)) startWave = 0;
  $('starts').hidden = starts.length < 2;
  $('starts').innerHTML = starts.map(w => `<button role="radio" data-w="${w}" aria-checked="${w === startWave}" title="Start at wave ${w + 1}">${w ? 'Wave ' + (w + 1) : 'Wave 1'}</button>`).join('');
}
function kitDesc(i) { const a = CLASSES[prefs.cls].abilities[i]; $('kitdesc').innerHTML = `<b>${a.name}</b> <span class="note">· level ${a.lvl}</span><br>${a.desc}`; }

let titleT = 0;
const SHOW = { x: 6, z: -8, a: 1.75 }; // three-quarter sun on the face
function stageTitle() {
  const sim = new Arena({ seed: 5 }); sim.phaseT = 1e9; sim.level = 12;
  const h = sim.addHero(prefs.cls, { name: 'You' }); h.skin = prefs.skin; h.weapon = prefs.cls === 0 ? 3 : 5; h.armorR = prefs.cls === 0 ? 3 : 5; sim.recalc(h);
  h.x = SHOW.x; h.z = SHOW.z; h.face = SHOW.a + (prefs.cls === 2 ? 0.5 : -0.25);
  game = new Game(sim, h); view.bind(game); stage.setMood('gold', true);
  view.cine = true; view.override = titleCam;
  if (stage.post) Object.assign(stage.post.params, { dof: 0.6, focus: 6 });
}
function titleCam(cam, v, dt) {
  titleT += dt;
  const wide = cam.aspect > 1.2, a = SHOW.a + Math.sin(titleT * 0.15) * 0.3, r = wide ? 6.4 : 9;
  cam.position.set(SHOW.x + Math.sin(a) * r, 1.45 + Math.sin(titleT * 0.2) * 0.15, SHOW.z + Math.cos(a) * r);
  cam.fov = wide ? 38 : 50;
  cam.lookAt(SHOW.x, wide ? 1.3 : 0.9, SHOW.z);
  stage.focus.set(SHOW.x, 0, SHOW.z);
  if (stage.post) stage.post.params.focus = r;
}
function toTitle() {
  link.leave(); sound.hush();
  endT = -1; ended = false; game = null;
  show('title'); paintTitle(); stageTitle(); focusFirst('title');
  progress.menu(); sound.music('calm'); sound.ambience(0.25);
  $('vignette').style.opacity = 0;
}
function pickClass(i) {
  if (i === prefs.cls) return;
  prefs.cls = i; store.set(PREFS, prefs); paintTitle(); stageTitle();
  const e = view.ent(game.me.id); if (e) { view.play(e, ['roar', 'twin', 'shoot', 'thrust'][i]); }
  sound.play(['swingHeavy', 'swingLight', 'bow', 'zap'][i], 0.6);
  sound.hush(); sound.say(classLine(i), 5);
  if (input.device !== 'touch') $('cls-' + CLASSES[i].id).focus({ preventScroll: true });
}

// ------------------------------------------------------------------ run flow
function enter(sim, me, snap = true) {
  game = new Game(sim, me, link);
  game.teleAt = id => view.seen?.get(id);
  if (QUICK && !game.remote) { me.pilot = !params.has('manual'); game.catchUp = 60; if (params.has('hands')) me.manualPrep = sim.wave + 2; }
  view.cine = false; view.override = null;
  if (stage.post) Object.assign(stage.post.params, { dof: 0, desat: 0, hurt: 0, bars: 0 });
  view.bind(game, snap); hud.reset(game); cues = new Cues(seed()); killsBanked = sim.stats.kills;
  endT = -1; ended = false;
  syncTouch(); applyAssist();
}
function start(m, { resume = null, wave = startWave } = {}) {
  link.leave();
  mode = m; runs++; document.body.dataset.runs = runs;
  assisted = false; wasShared = false; savedRun = null;
  let sim, me;
  if (resume) { ({ sim, me } = restoreRun(resume, seed(), 'You')); prefs.cls = resume.cls; savedRun = resume; }
  else {
    sim = new Arena({ seed: seed(), diff: prefs.diff, wave: QUICK ? +(params.get('wave') || 0) : wave, quick: QUICK });
    me = sim.addHero(prefs.cls, { name: 'You' }); me.skin = prefs.skin; me.x = 0; me.z = 12;
    sim.fillBots(); sim.events.length = 0;
  }
  hud.taught = new Set(prefs.taught);
  show('play'); enter(sim, me); applyAssist();
  progress.start(BOARD);
  if (!QUICK && !resume) { save({ runs: Math.min(1e6, progress.data.runs + 1) }); if (prefs.mode !== m) { prefs.mode = m; store.set(PREFS, prefs); } }
  last = performance.now();
  hud.banner(DIFFICULTY[sim.diff].name, sim.wave ? `Wave ${sim.wave + 1}` : 'The Pit of Karrog', sim.wave ? sim.waveDef().name : 'Win your freedom', '', 3);
  if (!sim.wave) { say('intro', 2); hud.hint('move', input.device === 'touch' ? 'Drag with your left thumb to move and your right to look around.' : 'Move with {fwd}{left}{back}{right}. Hold the right mouse button to steer.', 6); }
  if (m === 'live') link.attach();
  if (!matchMedia('(pointer: coarse)').matches) sound.preload();
}
function say(key, prio) { const l = sound.say(key, prio); if (l) hud.caption(l.who, l.text, Math.max(2.5, l.dur)); }

function pause() {
  if (screen !== 'play' || ended) return;
  checkpoint();
  const shared = game.remote;
  $('pausenote').textContent = shared ? 'The fight goes on without you while you share the pit.' : `Wave ${game.sim.wave + 1} of ${WAVES.length}: ${game.sim.waveDef().name}. ${game.sim.phase === 'prep' ? 'Spend your gold and ready up.' : 'Defeat every foe.'}`;
  $('quitsub').textContent = savedRun || game.sim.phase === 'prep' ? 'Your run is kept at the start of this wave' : 'Abandon this run';
  show('paused'); focusFirst('pausemenu'); sound.play('click', 0.6);
}
function resume() { if (screen !== 'paused') return; show('play'); last = performance.now(); document.activeElement?.blur?.(); sound.play('click', 0.6); }
function quit() { checkpoint(); link.leave(); progress.finish(null); ended = true; toTitle(); }

function finish() {
  if (ended) return; ended = true;
  const sim = game.sim, h = game.me, won = sim.phase === 'won', score = sim.finalScore();
  const full = sim.grades.length >= (won ? WAVES.length : sim.wave);
  const ranked = !QUICK && !assisted && full && score > 0;
  const cp = Math.floor(sim.wave / 3) * 3;
  let d;
  if (!QUICK) {
    const p = progress.data;
    d = { ...p, best: Math.max(p.best, assisted ? 0 : score), far: Math.max(p.far, won ? WAVES.length : sim.wave), wins: Math.min(1e6, p.wins + (won ? 1 : 0)), kills: bankKills(), freed: p.freed | (won ? 1 << h.cls : 0), run: null };
    if (!validSave(d)) d = undefined;
  }
  const record = !assisted && score > progress.data.best && score > 0;
  progress.finish(ranked ? score : null, d);
  savedRun = null;
  const R = $('results'); R.dataset.score = score; R.dataset.won = won ? 1 : 0;
  $('rkicker').textContent = won ? `${CLASSES[h.cls].title} · ${DIFFICULTY[sim.diff].name}` : `Wave ${sim.wave + 1} · ${sim.waveDef().name}`;
  $('rtitle').textContent = won ? 'Freedom!' : 'The sand claims you';
  $('rwhy').textContent = won ? 'The Warden is dead and the gates of Karrog stand open. Your name will outlive the pit.' : h.lastHurt ? `You were slain by ${h.lastHurt}.` : 'Your warband fell together.';
  const avg = sim.grades.length ? gradeName(Math.round(sim.grades.reduce((a, b) => a + b, 0) / sim.grades.length)) : '–';
  const rows = [['Waves', `${won ? 12 : sim.wave}/12`], ['Grade', avg], ['Kills', h.meter.kills], ['Level', sim.level], ['Damage', fmt(h.meter.dmg)], [h.meter.heal > h.meter.taken * 0.5 && h.cls === 3 ? 'Healing' : 'Taken', fmt(h.cls === 3 && h.meter.heal > h.meter.taken * 0.5 ? h.meter.heal : h.meter.taken)], ['Interrupts', sim.stats.interrupts], ['Evades', sim.stats.dodges]];
  $('rstats').innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  const hs = sim.heroes.slice().sort((a, b) => b.meter.dmg + b.meter.heal - a.meter.dmg - a.meter.heal), top = Math.max(1, ...hs.map(o => o.meter.dmg + o.meter.heal));
  $('rmeter').innerHTML = hs.map(o => `<div class="mrow" style="--c:${CLASSES[o.cls].color};--v:${((o.meter.dmg + o.meter.heal) / top).toFixed(3)}"><i></i><span>${esc(o === h ? 'You' : o.name)} · ${CLASSES[o.cls].title}</span><span>${fmt(o.meter.dmg)}${o.meter.heal > 500 ? ` · +${fmt(o.meter.heal)}` : ''}</span></div>`).join('');
  $('rnote').textContent = [record && !QUICK ? 'A new personal best!' : '', assisted ? 'Assisted run: progress kept, score not ranked.' : !full && !QUICK ? 'Runs begun at a later wave are not ranked.' : '', !won && cp && !game.remote ? `Checkpoint reached: wave ${cp + 1}.` : ''].filter(Boolean).join(' ');
  $('again').disabled = false;
  $('againlabel').textContent = game.remote ? 'Fight again' : won ? 'Fight again' : cp ? `Retry from wave ${cp + 1}` : 'Fight again';
  $('againsub').textContent = game.remote ? 'With the same warband' : `${CLASSES[h.cls].name} · ${DIFFICULTY[sim.diff].name}`;
  $('again').dataset.wave = won ? 0 : cp;
  $('restart').hidden = game.remote || won || !cp;
  show('results'); focusFirst('results'); resultsAt = performance.now();
  sound.music(won ? 'calm' : null);
  const t0 = performance.now();
  const roll = now => { if (screen !== 'results') return; const u = clamp((now - t0) / 900, 0, 1); $('rscore').textContent = fmt(score * (1 - (1 - u) ** 3)); if (u < 1) requestAnimationFrame(roll); };
  $('rscore').textContent = '0'; requestAnimationFrame(roll);
}
function again(wave) {
  if (performance.now() - resultsAt < 400) return;
  if (game.remote && link.shared) { link.send([OP.AGAIN]); $('again').disabled = true; $('againlabel').textContent = 'Waiting for your kin…'; return; }
  prefs.cls = game.me.cls; prefs.diff = game.sim.diff;
  start(mode, { wave });
}

// ------------------------------------------------------------------ input
function nearMerchant() { return game.sim.phase === 'prep' && dist(game.me, view.world.merchant) < 5; }
function act(a) {
  if (screen !== 'play' || !game) return;
  const g = game, sim = g.sim;
  if (/^a\d$/.test(a)) {
    const i = +a[1];
    if (!$('offer').hidden) { if (i < 3 && performance.now() - hud.offerAt > 350) g.choose(i); return; }
    g.use(i, view.cam.yaw); flush(); return;
  }
  if (/^p\d$/.test(a)) { g.selectAlly(+a[1] - 1); return; }
  switch (a) {
    case 'jump': g.jump(); break;
    case 'tab': g.tab(view.cam.yaw); break;
    case 'use': if (!$('offer').hidden) break; if (nearMerchant() && !hud.panelOpen) hud.open('shop'); else if (sim.phase === 'prep') { hud.close(); g.ready(!g.me.ready); sound.play('click', 0.7); } break;
    case 'shop': hud.toggle('shop'); break;
    case 'talents': hud.toggle('talents'); break;
    case 'emote': emote(); break;
    case 'pause': pause(); break;
    case 'esc':
      if (hud.panelOpen) hud.close(); else if (g.me.cast) g.stopCast(); else if (g.target && sim.phase === 'fight' && !escArmed) { g.select(0); escArmed = true; setTimeout(() => { escArmed = false; }, 1500); } else pause();
      break;
  }
}
let escArmed = false, emoteAt = 0;
function emote() {
  if (game.me.dead || performance.now() - emoteAt < 1500) return; emoteAt = performance.now();
  const k = Math.random() < 0.5 ? 0 : 1; game.emit('emote', { s: game.me.id, k }); link.emote(k);
}
function onClick(x, y, kind) {
  if (screen !== 'play') return;
  const u = view.pick(x, y, kind === 'tap' ? 40 : 14);
  if (!u && game.sim.phase === 'prep') {
    const m = view.world.merchant, o = {};
    if (view.project(m.x, 1.2, m.z, o) && Math.hypot(o.x - x, o.y - y) < 70) { hud.open('shop'); return; }
  }
  if (u) {
    if (kind === 'right' && u.team === 1) { game.select(u.id, true); game.chase = true; }
    else if (kind === 'tap') { if (u.team === 1) { if (game.me.target === u.id) game.chase = true; game.select(u.id, true); } else game.select(u.id); }
    else game.select(u.id);
  } else if (kind === 'left') game.select(0);
}
function flush() { if (!game.remote) game.drain(); handle(game.out.splice(0), 0); }

function handle(events, dt) {
  if (!game) return;
  if (events.length) { view.handle(events); hud.handle(events, view); }
  for (const c of cues.frame(game, events, dt, view.cam.yaw)) {
    sound.play(c.name, c.vol, c);
    if (CAPTIONS[c.name] && (c.name === 'bossRoar' || c.name === 'gate') && $('caption').hidden) hud.caption('', CAPTIONS[c.name], 2);
  }
  for (const e of events) {
    const l = lineFor(game, e); if (l) say(l[0], l[1]);
    switch (e.e) {
      case 'hit': if (e.d === game.me.id && e.k === 2) input.rumble(0.7, 160); else if (e.s === game.me.id && (e.c || e.k === 2)) input.rumble(0.25, 50); break;
      case 'clear': if (game.sim.phase === 'prep') {  if (F.slowMo && !game.remote) view.slow = Math.max(view.slow, 0.35); checkpoint(); } break;
      case 'wave': if (!game.remote) { const r = captureRun(game.sim, game.me); if (validRun(r)) savedRun = r; checkpoint(); } break;
      case 'end': endT = QUICK ? 0.5 : e.won ? T.endDelayS + 2.5 : T.endDelayS; hud.close(); if (e.won) hud.banner('The Warden has fallen', 'Freedom', 'The chains are broken', 'good', 5); else hud.banner('', 'Defeated', '', 'boss', 3); break;
    }
  }
}

function netLabel() {
  if (mode === 'solo') return 'OFFLINE · SOLO';
  switch (link.status) {
    case 'live': return game.remote ? `LIVE · ${game.sim.heroes.filter(h => !h.bot).length} GLADIATORS` : 'LIVE · WAITING FOR KIN';
    case 'connecting': return 'CONNECTING…';
    case 'retrying': return 'RECONNECTING…';
    default: return 'OFFLINE';
  }
}

// ------------------------------------------------------------------ loop
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000), dt = Math.min(raw, QUICK ? 0.5 : 0.1); last = now;
  if (!stage || screen === 'error') return;
  input.pollPad(dt);
  if (!game) return;
  tick(dt, raw);
  // test runs on software GL skip most drawing
  if (stage.qname === 'min' && QUICK && (skip = (skip + 1) % 4)) return;
  view.render();
}
let skip = 0, repeatT = 0;
function tick(dt, raw) {
  if (screen === 'title') {
    view.update(dt); idleShow(dt); return;
  }
  const running = screen !== 'paused' || game.remote;
  link.update(raw);
  if (running) {
    let inp = screen === 'play' ? input.read() : noInput();
    const look = input.takeLook();
    if (look.x || look.y) view.orbit(look.x, look.y);
    if (look.zoom !== 1) view.zoom(look.zoom);
    if (inp.turn) { view.cam.yaw = wrap(view.cam.yaw + inp.turn * T.turnRateRadS * dt); inp = { ...inp, turn: 0, steer: true }; }
    view.cam.autoFollow = (inp.free && inp.z > 0.5 && Math.abs(inp.x) < 0.6) || (game.pilot && !game.remote) || (game.chase && !inp.x && !inp.z);
    if (prefs.holdCast && screen === 'play' && (repeatT -= dt) <= 0) { repeatT = 0.15; for (const a of input.held) { const i = +a[1]; if (i < 6 && game.me.gcd <= 0 && !game.me.cast && !game.sim.check(game.me, i, game.aim(game.me.kit[i], view.cam.yaw))) { game.use(i, view.cam.yaw); break; } } }
    let scale = 1;
    if (!game.remote) {
      scale = QUICK ? 4 : prefs.speed;
      if (view.slow > 0) { view.slow -= dt; if (!QUICK) scale *= T.slowMoScale + (1 - T.slowMoScale) * clamp(1 - view.slow / 0.5, 0, 1) * 0.5; }
      game.sim.hold = !loadedAll || (game.pilot && game.handsOn);
    } else view.slow = 0;
    const sdt = dt * scale;
    handle(game.update(sdt, inp, view.cam.yaw), sdt);
    if (endT > 0 && (endT -= dt) <= 0) finish();
    if (game.remote && ended && screen === 'results') $('againsub').textContent = `Next bout in ${Math.ceil(game.sim.phaseT)} s`;
    view.update(Math.min(sdt, 0.1), dt);
    if (screen === 'play') perf.tick(raw);
    if (screen !== 'results' || !ended) sound.music(endT > 0 ? null : songFor(game.sim));
  } else view.update(0, 0);
  sound.ambience(0.15 + view.excite * 0.5);
  if (screen === 'play' || (screen === 'paused' && game.remote)) hud.update(dt, view, netLabel());
  if (!stage.post) { const h = game.me; $('vignette').style.opacity = (clamp(view.hurt + (!h.dead && h.hp < h.maxHp * 0.3 ? 0.4 : 0), 0, 1) * prefs.flash).toFixed(2); }
}
let showT = 6;
function idleShow(dt) {
  if ((showT -= dt) > 0) return; showT = 7 + Math.random() * 5;
  const e = view.ents.get(game.me.id); if (e && !e.a.anim.busy) view.play(e, [['roar', 'sweep'], ['twin', 'stab'], ['shoot', 'shoot'], ['thrust', 'skyward']][game.me.cls][Math.random() < 0.5 ? 0 : 1]);
}

// ------------------------------------------------------------------ wiring
function openDlg(id) {
  if (id === 'dlg-settings') buildSettings($('setbody'), prefs, input, applyPrefs, Object.entries(QUALITY).map(([k, q]) => [k, q.label]));
  else buildHelp($('helpbody'), label, input.device);
  $(id).showModal(); $(id).querySelector('.scroll').scrollTop = 0;
}
function bind() {
  const on = (id, fn) => $(id).addEventListener('click', e => { sound.play('click', 0.6); fn(e); });
  on('play', () => start('live')); on('solo', () => start('solo'));
  on('continue', () => { if (progress.data.run) start(prefs.mode === 'solo' ? 'solo' : 'live', { resume: progress.data.run }); });
  on('help', () => openDlg('dlg-help')); on('help2', () => openDlg('dlg-help'));
  on('settings', () => openDlg('dlg-settings')); on('settings2', () => openDlg('dlg-settings'));
  on('skin', () => { prefs.skin = (prefs.skin + 1) % SKINS.length; store.set(PREFS, prefs); stageTitle(); });
  $('classes').addEventListener('click', e => { const b = e.target.closest('button'); if (b) pickClass(+b.dataset.i); });
  const kd = e => { const b = e.target.closest?.('button[data-a]'); if (b) kitDesc(+b.dataset.a); };
  for (const ev of ['click', 'pointerover', 'focusin']) $('classinfo').addEventListener(ev, kd);
  $('diffs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; prefs.diff = +b.dataset.i; store.set(PREFS, prefs); sound.play('click', 0.6); for (const x of $('diffs').children) x.setAttribute('aria-checked', x === b); });
  $('starts').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; startWave = +b.dataset.w; sound.play('click', 0.6); for (const x of $('starts').children) x.setAttribute('aria-checked', x === b); });
  const hb = (id, fn) => $(id).addEventListener('click', e => { e.currentTarget.blur(); if (screen === 'play') fn(); });
  hb('pause', pause); hb('b-shop', () => act('shop')); hb('b-talents', () => act('talents')); hb('b-emote', emote); hb('openshop', () => hud.toggle('shop'));
  for (const id of ['ready', 'ready2']) hb(id, () => { hud.close(); game.ready(!game.me.ready); sound.play('click', 0.7); });
  for (const [id, a] of [['t-tab', 'tab'], ['t-jump', 'jump']]) { $(id).addEventListener('pointerdown', e => { e.preventDefault(); act(a); }); $(id).addEventListener('click', e => { if (e.detail === 0) act(a); }); }
  $('resume').addEventListener('click', resume); on('quit', quit);
  on('again', () => again(+$('again').dataset.wave || 0)); on('restart', () => again(0));
  on('home', () => { if (performance.now() - resultsAt > 400) toTitle(); });
  for (const d of document.querySelectorAll('dialog.dlg')) {
    d.querySelector('[data-close]').onclick = () => { sound.play('click', 0.5); d.close(); };
    d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
    d.addEventListener('cancel', e => { if (input.capture) e.preventDefault(); });
    d.addEventListener('close', () => { input.capture = null; });
  }
  input.onAction = act; input.onClick = onClick;
  input.onDevice = () => { syncTouch(); hud.paintKeys(); };
  input.onMenuKey = (a, e) => { if (screen === 'paused' && a === 'esc') { e.preventDefault(); resume(); } };
  input.onPadMenu = i => {
    const root = document.querySelector('dialog[open]') || $({ title: 'title', paused: 'pausemenu', results: 'results' }[screen] || 'title');
    const bs = [...root.querySelectorAll('button, input, select')].filter(b => !b.disabled && b.getClientRects().length);
    const k = bs.indexOf(document.activeElement);
    if (i >= 12 && i <= 15) bs[(k + (i === 12 || i === 14 ? -1 : 1) + bs.length) % bs.length]?.focus();
    else if (i === 0) { if (k >= 0) bs[k].click(); else bs[0]?.focus(); }
    else if (i === 1 || i === 9) { if (root.tagName === 'DIALOG') root.close(); else resume(); }
  };
  const stick = $('stick');
  input.drawStick = () => {
    const s = input.stick, vis = input.device === 'touch' && screen === 'play';
    stick.hidden = !vis; if (!vis) return;
    const x = s.id !== null ? s.ox : Math.max(80, innerWidth * 0.12), y = s.id !== null ? s.oy : innerHeight - (innerWidth < 600 ? 215 : 90);
    stick.style.transform = `translate(${x}px,${y}px)`; stick.style.opacity = s.id !== null ? 1 : 0.45;
    stick.firstElementChild.style.transform = `translate(${s.id !== null ? s.kx || 0 : 0}px,${s.id !== null ? s.ky || 0 : 0}px)`;
  };
  const suspend = () => { input.clear(); if (screen === 'play') { if (game.remote) checkpoint(); else pause(); } };
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); else last = performance.now(); });
  addEventListener('pagehide', suspend);
  addEventListener('resize', () => { resize(); input.drawStick(); });
}

function fail(msg) { screen = 'error'; document.body.dataset.screen = 'error'; $('bootmsg').textContent = msg; }
const loadOne = n => loadModel(n).then(m => { models[n] = m; });

async function boot() {
  const canvas = $('scene');
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: TRAILER }); }
  catch (e) { console.warn(e); return fail(`${TITLE} needs WebGL 2. Try a current browser with hardware acceleration turned on.`); }
  autoQ = guessQuality(renderer);
  let done = 0; const REST = ['wolf', 'spider', 'human', 'ogre', 'colossus'];
  const step = p => p.then(v => { $('loadfill').style.width = (++done / (TRAILER ? 8 : 3) * 100) + '%'; return v; });
  try {
    const first = [step(loadWorldTex()), step(loadOne('orc')), step(loadOne('arms'))];
    const rest = Promise.all(REST.map(n => TRAILER ? step(loadOne(n)) : loadOne(n)));
    rest.catch(() => {});
    [tex] = await Promise.all(first);
    if (TRAILER) await rest;
    rest.then(() => { loadedAll = true; view?.dress(); }, e => { console.warn(e); fail('Some fighters failed to load. Check your connection and reload.'); });
  } catch (e) { console.warn(e); return fail('The arena failed to load. Check your connection and reload.'); }
  $('bootmsg').textContent = 'Lighting the braziers…';
  await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); checkpoint(); fail('The picture was lost. Reload to carry on from your last wave.'); });
  try { buildStage(); } catch (e) { console.error(e); return fail(`The picture failed to start: ${e.message}`); }

  input = new Input($('game'), prefs); input.drawStick = () => {};
  sound = new Sound(TRAILER ? { ...prefs, muted: true } : prefs);
  hud = new Hud({ label, touch: () => input.device === 'touch', use: i => { if (!$('offer').hidden) return; act('a' + i); }, ally: i => game.selectAlly(i), choose: i => game.choose(i),
    buy: (k, i) => { game.buy(k, i); flush(); }, sell: i => { game.sell(i); flush(); }, learn: (r, c) => { game.learn(r, c); flush(); }, sound: n => sound.play(n, 0.6),
    taught: id => { if (id !== 'idle' && !prefs.taught.includes(id)) { prefs.taught.push(id); store.set(PREFS, prefs); } } });
  applyPrefs();

  if (TRAILER) {
    const { install } = await import('./trailer.js');
    await Promise.all(['700 20px Cinzel', '500 16px Alegreya', '800 16px Alegreya'].map(f => document.fonts?.load(f).catch(() => {})));
    addEventListener('resize', resize);
    install({ view, stage, hud, show, setGame: g => { game = g; } });
    return;
  }
  link = new Link({
    local: () => ({ sim: game.sim, me: game.me }),
    shared: (m, me) => {
      const again = wasShared && ended; wasShared = true;
      if (again || ended) { runs++; document.body.dataset.runs = runs; progress.start(BOARD); }
      for (const d of document.querySelectorAll('dialog[open]')) d.close();
      show('play'); enter(m, me); assisted = false;
      const names = m.heroes.filter(h => !h.bot && h !== me).map(h => h.name).join(', ');
      hud.banner('Shared sand', again ? 'Another bout' : 'Kin at your side', names ? `Fighting beside ${names}` : '', 'good', 3);
    },
    solo: (m, id) => {
      if (!game?.remote) return;
      if (ended || endT > 0 || m.phase === 'won' || m.phase === 'lost') { if (!ended && endT < 0) endT = 0.1; return; }
      const { sim, me } = resumeLocal(m, id, seed()); me.name = 'You';
      if (sim.phase === 'prep' && m.phase === 'fight') sim.phaseT = 8;
      enter(sim, me, false); wasShared = false;
      if (link.on) hud.toast('Your kin have left the pit', 'You fight on with AI allies', '#cde');
    },
    emote: (seat, k) => { const h = game?.remote && game.sim.heroes.find(o => o.owner === seat); if (h) game.emit('emote', { s: h.id, k }); },
  });
  bind();
  try {
    const mod = await import('../../progress.js');
    const real = mod.createProgress('orc-gladiators', { initial: blankSave(), valid: validSave, legacy: () => null });
    progress = QUICK ? { data: blankSave(), checkpoint() {}, finish() {}, menu() {}, hold() {}, start: () => real.hold(), mount: real.mount } : real;
  } catch { /* memory only */ }
  toTitle();
  last = performance.now(); requestAnimationFrame(frame);
  let got = false;
  progress.mount?.({ hosts: [$('host'), $('host2')], boards: { [BOARD]: 'Glory in one run' }, describe, formatScore: fmt,
    apply: () => { if (screen === 'title') paintTitle(); }, ready: client => { got = true; link.setClient(client); } });
  const watch = setInterval(() => { if (got) clearInterval(watch); else if (document.querySelector('.labs-offline') || !progress.mount) { clearInterval(watch); link.unavailable(); } }, 300);
  if (DEBUG) window.OG = { get game() { return game; }, get screen() { return screen; }, get view() { return view; }, get stage() { return stage; }, link, input, hud, prefs, sound, T, F, start, act, finish };
}
boot();
