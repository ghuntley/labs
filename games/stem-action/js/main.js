// Screens, flow, teaching, persistence and the main loop.
import { T, F } from './tuning.js';
import { View, QUALITY } from './view.js';
import { Overlay, SHELL_INFO } from './overlay.js';
import { Game, LocalHost, goalMet } from './game.js';
import { Pilot } from './pilot.js';
import { Input, ACTIONS, keyName } from './input.js';
import { Hud, $, fmt } from './hud.js';
import { Editor, paint } from './editor.js';
import { Sound } from './audio.js';
import { Link, SquadHost } from './net.js';
import { WORLDS, STAGES, TEMPLATES } from './content.js';
import { TOPICS, TOPIC_IDS, SUM, FACTOR, FRAC, SOLVE, isEquation } from './math.js';
import { PH, ST, isOpen, holdBreath, ACTS } from './world.js';
import { PAINTS } from './models.js';
import { compile } from './lang.js';

const params = new URLSearchParams(location.search);
const QUICK = params.has('quick'), DEBUG = params.has('debug'), TRAILER = params.has('trailer');
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const PREFS = 'stem-action.prefs-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const prefs = { music: 0.6, sfx: 0.8, muted: false, shake: calm ? 0 : 0.8, flash: calm ? 0.3 : 1, motion: calm ? 0 : 1, quality: 'auto', autoZap: true, hints: true, coach: true, captions: false, vibrate: true,
  assist: '1', speed: '1', big: false, beamAssist: true, free: false, paint: 0, keys: {}, code: TEMPLATES[0].code, seen: {}, ...(store.get(PREFS) || {}) };
if (typeof prefs.keys !== 'object' || !prefs.keys) prefs.keys = {};
if (typeof prefs.seen !== 'object' || !prefs.seen) prefs.seen = {};
if (!compile(prefs.code).ok) prefs.code = TEMPLATES[0].code;
const savePrefs = () => { if (!QUICK && !TRAILER) store.set(PREFS, prefs); };

// ---------------------------------------------------------------- progress
const LIMITS = { best: T.maxScore, squad: T.maxScore, solves: 100_000_000, runs: 10_000_000, bosses: 10_000_000 };
const blank = { best: 0, squad: 0, solves: 0, runs: 0, bosses: 0, stars: '0'.repeat(STAGES.length) };
const validSave = d => !!d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === 6 && Object.entries(LIMITS).every(([k, m]) => Number.isSafeInteger(d[k]) && d[k] >= 0 && d[k] <= m) && typeof d.stars === 'string' && /^[0-7]{12}$/.test(d.stars);
const bits = n => (n & 1) + ((n >> 1) & 1) + ((n >> 2) & 1);
const totalStars = d => [...d.stars].reduce((a, c) => a + bits(+c), 0);
const describe = d => `${totalStars(d)}★ · best ${fmt(d.best)} · ${fmt(d.solves)} cores solved`;
let progress = { data: { ...blank }, start() {}, finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = d; }, menu() {}, hold() {} };
const rec = () => progress.data;
const mask = i => +rec().stars[i] || 0;
const unlocked = i => i === 0 || prefs.free || QUICK || mask(i) > 0 || mask(i - 1) > 0;
const nextStage = () => { for (let i = 0; i < STAGES.length; i++) if (!mask(i)) return i; return STAGES.length - 1; };
const tierFor = stage => Math.max(WORLDS[STAGES[stage].world].tier, ...STAGES.map((s, i) => (mask(i) ? s.world : 0)));
const lineLimit = tier => WORLDS[tier].lines;

// ---------------------------------------------------------------- boot
let view, overlay, hud, input, sound, editor, link, game = null, pilot = null, screen = 'loading', run = null, attract = null;
let W = innerWidth, H = innerHeight, last = 0, acc = 0, stop = 0, slow = 0, endT = 0, runs = 0, pending = 0, capKey = null;
const coarse = matchMedia('(pointer: coarse)').matches;

function fail(msg) { document.body.dataset.screen = 'error'; $('loading').hidden = true; $('error').hidden = false; $('errmsg').textContent = msg; $('reload').onclick = () => location.reload(); }
function pickQuality() {
  const q = params.get('q'); if (q === 'min') return 0; if (q in QUALITY) return QUALITY[q];
  if (prefs.quality in QUALITY) return QUALITY[prefs.quality];
  if (TRAILER) return 2;
  try { // software rasterisers get the light path
    const gl = document.createElement('canvas').getContext('webgl2'), ext = gl?.getExtension('WEBGL_debug_renderer_info');
    const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return 0;
  } catch {}
  return coarse ? 1 : 2;
}

function show(s) {
  screen = s; document.body.dataset.screen = s;
  $('title').hidden = s !== 'title'; $('brief').hidden = s !== 'brief'; $('pausemenu').hidden = s !== 'paused'; $('results').hidden = s !== 'results';
  $('hud').hidden = !(s === 'play' || s === 'paused' || s === 'code');
  $('loading').hidden = true;
  input.enabled = s === 'play'; if (s !== 'play') input.reset();
  syncTouch();
  if (s !== 'play' && input.device === 'keys') { const b = { title: null, brief: 'br-go', paused: 'resume', results: $('next').hidden ? 'again' : 'next' }[s]; if (b) $(b).focus({ preventScroll: true }); }
  if (s === 'play' && document.activeElement?.blur) document.activeElement.blur();
}
function syncTouch() { $('touch').hidden = !(screen === 'play' && input.device === 'touch'); document.body.dataset.device = input.device; }

function resize() {
  W = Math.max(1, innerWidth); H = Math.max(1, innerHeight);
  const dpr = params.get('q') === 'min' ? 0.5 : devicePixelRatio || 1;
  view.setSize(W, H, dpr); overlay.scale = prefs.big ? 1.2 : 1; overlay.setSize(W, H, devicePixelRatio || 1);
}
function applyPrefs() {
  Object.assign(view.settings, { shake: +prefs.shake, flash: +prefs.flash, motion: +prefs.motion });
  document.documentElement.style.setProperty('--z', prefs.big ? 1.15 : 1);
  document.body.classList.toggle('calm', +prefs.motion === 0);
  hud.captions = prefs.captions; sound.apply();
  if (game && run) Object.assign(game.opts, gameOpts());
}
const assisted = () => prefs.assist !== '1' || prefs.speed !== '1';
const gameOpts = () => ({ assist: +prefs.assist || 1, autoZap: prefs.autoZap, beamAssist: prefs.beamAssist });
const keyLabels = () => Object.fromEntries(ACTIONS.map(([a]) => [a, keyName(input.codeFor(a))]));

// ---------------------------------------------------------------- attract mode behind the title
function startAttract() {
  const stage = [0, 1, 4, 7, 9][Math.floor(Math.random() * (rec().runs ? 5 : 2))];
  const g = new Game(new LocalHost({ seed: (Math.random() * 1e9) | 0, stage: QUICK ? 0 : stage }), { code: TEMPLATES[1].code, god: true, noPerks: true });
  attract = { g, pilot: new Pilot(g, { think: 1.6 }), t: 0 };
  for (let i = 0; i < 60 * 7; i++) { attract.pilot.update(T.stepSec); g.update(T.stepSec); g.fx.length = 0; }
  view.attach(g, prefs.paint); overlay.clear();
}
function attractCam(dt) {
  const a = attract; a.t += dt; const p = a.g.p, portrait = W / H < 1;
  a.cx = a.cx === undefined ? p.x : a.cx + (p.x - a.cx) * (1 - Math.exp(-1.5 * dt)); a.cz = a.cz === undefined ? p.z : a.cz + (p.z - a.cz) * (1 - Math.exp(-1.5 * dt));
  const ang = 0.5 + Math.sin(a.t * 0.08) * 0.5 * (prefs.motion ? 1 : 0), r = portrait ? 24 : 19;
  const ox = portrait ? 0 : -5;
  view.cine = { pos: [a.cx + Math.sin(ang) * r + ox * 0.3, portrait ? 15 : 10.5, a.cz + Math.cos(ang) * r], at: [a.cx + ox, portrait ? -3 : 1, a.cz], fov: 50, clean: true };
}

function toTitle() {
  link.leave(); game = null; run = null; pilot = null; endT = 0;
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  progress.menu(); refreshTitle(); startAttract(); show('title'); sound.music(attract.g.def.world, 0);
}
function refreshTitle() {
  const n = nextStage(), d = rec(), any = d.runs > 0 || totalStars(d) > 0;
  $('playlbl').textContent = any ? 'Continue' : 'Play';
  $('playsub').textContent = `${STAGES[n].world + 1}-${(n % 3) + 1} · ${STAGES[n].name}`;
  $('record').textContent = any ? `★ ${totalStars(d)}/${STAGES.length * 3}   Best ${fmt(Math.max(d.best, d.squad))}` : '';
}

// ---------------------------------------------------------------- briefing
const GOAL_ACC = 'Sharpshooter: at most 2 wrong answers';
function card(kind, label, [h, body, todo], code) {
  const c = document.createElement('div'); c.className = 'card ' + kind;
  const s = document.createElement('small'); s.textContent = label; const t = document.createElement('h3'); t.textContent = h; const p = document.createElement('p'); p.textContent = body;
  c.append(s, t, p);
  if (todo) { const d = document.createElement('p'); d.className = 'do'; d.textContent = todo; c.append(d); }
  if (code) { const pre = document.createElement('pre'); code.split('\n').forEach((l, i) => { if (i) pre.append('\n'); pre.append(paint(l, document.createElement('span'))); }); c.append(pre); }
  return c;
}
const GOAL_TPL = { loop: 'Laser star', multi3: 'Sweep', multi4: 'Crowd control', laser6: 'Laser star', laser10: 'Fan function', if: 'Bodyguard', hack: 'Hacker', shield: 'Shield up', var: 'Spiral', while: 'Crowd control', def: 'Fan function' };
const goalTemplate = test => TEMPLATES.find(t => t.name === GOAL_TPL[test]) || TEMPLATES[0];
function brief(stage) {
  pending = stage; const def = STAGES[stage], wd = WORLDS[def.world];
  if (QUICK) return launch(stage, false);
  $('br-kicker').textContent = `${wd.name} · Stage ${def.world + 1}-${(stage % 3) + 1}`; $('br-kicker').style.color = wd.color;
  $('br-title').textContent = def.name; $('br-intro').textContent = def.intro;
  const cards = $('br-cards'); cards.textContent = '';
  const topics = [...new Set(def.boss ? wd.boss.topics : def.waves.flatMap(w => w.cores.map(c => c.topic)))].map(t => TOPICS[t].name);
  const tpl = goalTemplate(def.goal.test);
  if (def.teach) [['k2', 'SCIENCE'], ['k1', 'MATH'], ['k3', 'CODE']].forEach(([k, l], i) => {
    const [h, lead, pts] = wd.quick[i], c = card(k, l, [h, lead]); c.classList.add('quick');
    const ul = document.createElement('ul'); for (const t of pts) { const li = document.createElement('li'); li.textContent = t; ul.append(li); } c.append(ul); cards.append(c);
  });
  else {
    cards.append(card('k1', 'MATH', [def.boss ? wd.boss.name : 'Cores ahead', topics.join(' · '), def.boss ? 'Bosses attack in a pattern written in code. Break the shell with science, then solve the core while it rests.' : wd.lessons.math[2]]));
    if (!def.boss) cards.append(card('k2', 'SCIENCE', [wd.lessons.sci[0], STAGE_TIPS[stage] || wd.lessons.sci[2]]));
    cards.append(card('k3', 'CODE', [def.goal.text, `Example: "${tpl.name}". Load it from the editor.`], tpl.code));
  }
  fillGoals($('br-goals'), def, mask(stage));
  run = null; show('brief');
  if (view.worldId !== wd.id) { const g = new Game(new LocalHost({ seed: 3, stage }), { god: true, noPerks: true, code: '' }); attract = { g, pilot: new Pilot(g, { lazy: true }), t: 0 }; view.attach(g, prefs.paint); }
  sound.music(def.world, 0);
}
const STAGE_TIPS = {
  1: 'Some shells here are plain iron (Fe). Iron isn\'t a magnet itself, but either pole attracts it. Enforcers in heavy armour only open up when their code reaches rest().',
  4: 'Dash into the yellow couplers to bridge gaps between copper plates. Each coupler works like a switch: open, the gap stops the current; closed, your surge reaches every connected plate.',
  7: 'Ice has very little friction. Friction is the force that resists sliding, so without much of it you keep moving after you let go. That is Newton\'s first law in action.',
  10: 'Mirrors only change light\'s direction. Watch the two angles beside the dashed normal line: they always match.',
};
function fillGoals(ul, def, m) {
  ul.textContent = '';
  ['Clear the stage', GOAL_ACC, def.goal.text].forEach((t, i) => { const li = document.createElement('li'); li.textContent = t; if (m & (1 << i)) li.className = 'got'; ul.append(li); });
}

// ---------------------------------------------------------------- running
function launch(stage, squad) {
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  link.leave(); attract = null; view.cine = null; runs++; document.body.dataset.runs = runs;
  const seed = (Math.random() * 2 ** 31) | 0;
  const host = squad ? new SquadHost({ seed, stage, quick: QUICK }) : new LocalHost({ seed, stage, quick: QUICK });
  let code = prefs.code; const tier = squad ? 3 : tierFor(stage);
  const c = compile(code); if (!c.ok || c.info.lines > lineLimit(tier)) code = TEMPLATES[1].code;
  if (QUICK) code = TEMPLATES[1].code;
  game = new Game(host, { ...gameOpts(), code, seed, noPerks: QUICK });
  run = { stage, squad, tier, goal: false, taught: {}, idle: 0, over: false, ranked: !assisted() && !QUICK, topics: new Set(), lastSolve: 0 };
  if (squad) { host.game = game; host.paint = prefs.paint; }
  pilot = QUICK || params.has('auto') ? new Pilot(game, { think: QUICK ? 0.25 : 1 }) : null;
  view.attach(game, prefs.paint); overlay.clear(); hud.reset(game, keyLabels());
  stop = slow = endT = acc = 0;
  progress.start(squad ? 'squad-v1' : 'stage-v1');
  show('play');
  const def = STAGES[stage];
  hud.banner(squad ? 'LIVE SQUAD' : `STAGE ${def.world + 1}-${(stage % 3) + 1}`, def.name, def.intro);
  sound.music(def.world, 1);
  if (squad) link.attach(host);
  hud.update(game, 0, hudInfo());
}
function netLabel() {
  if (!run?.squad) return 'SOLO';
  if (link.status === 'live') return link.count > 1 ? `LIVE · ${link.count} CADETS` : 'LIVE · OPEN SQUAD';
  return link.status === 'connecting' ? 'CONNECTING…' : 'OFFLINE · BOT ALLY';
}
function hudInfo() {
  const g = game, def = g.def;
  const stuck = g.time - run.lastSolve;
  return { score: run.squad ? g.host.score : g.me.score, net: netLabel(), goal: run.squad ? '' : `${run.goal ? '★' : '☆'} ${def.goal.text}`, goalDone: run.goal,
    hint: prefs.hints && (g.fails >= T.hintAfterFails || run.idle > 14 || (run.stage === 0 && !run.squad && (g.stats.solves || 0) < 2 && run.idle > 3)), coachPowers: prefs.coach && ((g.stats.strips || 0) < 3 || run.idle > 8 || stuck > 25) };
}

function act(a) {
  if (screen !== 'play' || !game) return;
  const g = game;
  if (a === 'pause') return pause();
  if (a === 'mute') return toggleMute();
  if (a === 'code') return openCode();
  if (g.over) return;
  if (a[0] === 'r' && a.length === 2) { const i = +a[1] - 1; if (g.offer) return choosePerk(i); g.pressFire(i); hud.flashRound(i); return; }
  if (a === 'dash') g.pressDash();
  else if (a === 's1') g.pressSurge(1);
  else if (a === 's2') g.pressSurge(g.world.modes.length > 1 ? 2 : 1);
  else if (a === 'target') g.cycleTarget();
}
function choosePerk(i) { const u = game?.offer?.[i]; if (u && game.choose(i)) hud.feed(`${u.name} installed!`, true); }
function tap(x, y, touch) {
  if (!game || screen !== 'play') return false;
  for (let i = overlay.boxes.length - 1; i >= 0; i--) { const b = overlay.boxes[i]; if (x > b.x - 8 && x < b.x + b.w + 8 && y > b.y - 8 && y < b.y + b.h + 8) { if (touch && b.id === game.lock) return false; game.setLock(b.id, true); return true; } }
  let best = null, bd = touch ? 44 : 60;
  for (const v of view.foes.values()) { if (!v.f.core || v.f.st === ST.SPAWN) continue; const p = view.project(v.x, 1.2, v.z), d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = v.f; } }
  if (best && !(touch && best.id === game.lock)) { game.setLock(best.id, true); return true; }
  return false;
}
function toggleMute() { sound.mute(!prefs.muted); savePrefs(); hud.feed(prefs.muted ? 'Sound off' : 'Sound on', true); }

function pause() {
  if (screen !== 'play') return;
  if (run.squad) { link.leave(); game.host.goLocal(); hud.update(game, 0, hudInfo()); }
  $('pausenote').textContent = run.squad ? 'You left your seat. Resuming drops you back into a live squad.' : `${game.def.name}: ${game.def.intro}`;
  $('restart').firstChild.textContent = run.squad ? 'End run' : 'Restart';
  show('paused'); sound.music(game.def.world, 0);
}
function resume() { if (screen !== 'paused') return; show('play'); last = performance.now(); if (run.squad) link.attach(game.host); }

// ---------------------------------------------------------------- code editor
function openCode() {
  const inRun = !!run && !!game, from = screen;
  const stage = inRun ? game.w.stage : pending, tier = inRun ? run.tier : tierFor(stage), def = STAGES[stage];
  if (from === 'play') { show('code'); if (run.squad) hud.feed('The squad keeps playing while you code!', true); }
  hud.cls('btn-code', 'nudge', false);
  $('dlg-code').showModal(); document.body.dataset.edited = runs;
  editor.open({ src: inRun ? game.drone.src : prefs.code, tier, limit: lineLimit(tier), goal: inRun && run.squad ? '' : def.goal.text, error: inRun ? game.drone.error : null });
}
function closeCode() { const d = $('dlg-code'); if (d.open) d.close(); }
function codeClosed() { if (screen === 'code') { show('play'); last = performance.now(); } }

// ---------------------------------------------------------------- teaching + event routing
const once = (k, text, sec = 5, force = false) => {
  if (!prefs.coach || QUICK || run.taught[k]) return false;
  if (!force && prefs.seen[k] >= 2) return false;
  run.taught[k] = 1; prefs.seen[k] = (prefs.seen[k] || 0) + 1; hud.coach(text, sec); return true;
};
const K = a => input.device === 'touch' ? null : input.device === 'pad' ? { r1: 'X', r2: 'Y', r3: 'B', dash: 'A', s1: 'RB', s2: 'LB', code: 'Select' }[a] : keyName(input.codeFor(a));
function teach(dt) {
  const g = game, t = g.target;
  if (t && isOpen(t)) run.idle += dt; else if (!t) run.idle = 0; else run.idle += dt * 0.5;
  if (!run.squad && !run.goal && g.drone.prog && goalMet(g.def.goal.test, g.stats, g.drone.prog.info)) { run.goal = true; hud.feed('★ Code goal complete!', true); sound.play('star', 1); }
  if (!prefs.coach || QUICK || g.w.phase !== PH.FIGHT) return;
  const touch = input.device === 'touch';
  if (g.w.stageT > 1 && !run.squad) once('move', touch ? 'Drag on the left to move. Your zapper fires by itself. Tap » to dash.' : `Move with ${input.device === 'pad' ? 'the left stick' : K('up') + K('left') + K('down') + K('right')}. Your zapper auto-fires. ${K('dash')} dashes.`);
  if (t) {
    const c = t.core, info = SHELL_INFO[t.shell];
    if (info) once('sh' + t.shell + (t.type === 'vault' ? 'v' : ''), t.type === 'vault' ? 'That vault only accepts reflected light. Find a spot where your beam bounces off a mirror into it.' : `${info.name}! ${info.tip}.`, 5, run.idle > 10);
    else if (t.armor) once(t.type === 'boss' ? 'bossarmor' : 'armor', t.type === 'boss' ? 'Watch the boss\'s code at the top. Its core opens when it runs rest().' : 'Read its code! Armour drops when the program reaches rest().', 5);
    else if (isOpen(t)) {
      const how = touch ? 'Tap an answer below' : `Press ${K('r1')}, ${K('r2')} or ${K('r3')}`;
      if (c.k === SOLVE) once(isEquation(c.e) ? 'eq' : 'solve', isEquation(c.e) ? `${how} to fire the value of x that balances the equation.` : `A number core! ${how} to fire the right answer.`);
      else if (c.k === SUM) once(c.s ? 'signed' : 'sum', `${c.s ? 'Reach exactly 0 °C. Add heat below zero, remove it above.' : 'Bring this core to exactly 0.'} Each dot is one shot, so plan your hits!`, 6);
      else if (c.k === FACTOR) once('factor', 'Divide by its factors until only 1 remains. The dots show how many shots you have.', 6);
      else if (c.k === FRAC) once('frac', 'Subtract fractions until the core is exactly 0.', 5);
    }
  }
  if (!run.squad && (g.stats.solves || 0) >= 2 && !run.goal && g.def.teach && once('code' + g.def.world, touch ? 'Open </> at the top to program me. Loops and logic make me much stronger!' : `Press ${K('code')} to program me! A good loop makes me far more useful.`, 6)) hud.cls('btn-code', 'nudge', true);
  if (g.w.relays.some(r => !r.done) && g.w.stageT > 6) once('relay', 'Glitched relay spotted. Put hack() in my code, or stand next to it to hack slowly by hand.', 6);
  if (g.world.sci === 'circuit' && g.w.stageT > 12) once('coupler', 'Dash into a yellow coupler to connect two conductors.', 5);
  if (g.p.hp < 40) once('lowhp', 'Careful! Dash out of red zones. Green + pickups repair you.', 4);
}
const CAPS = { boss: '[Boss roars]', eureka: '[Eureka surge]' };
function onEvent(e) {
  const g = game, mine = e.by === g.host.me;
  view.handle(e); overlay.handle(e, g, view); sound.event(e, g.host.me);
  const buzz = ms => { if (prefs.vibrate && input.device === 'touch' && navigator.vibrate) try { navigator.vibrate(ms); } catch {} };
  const local = !run.squad;
  switch (e.type) {
    case 'solve':
      if (mine) { stop = local && F.hitStop ? (e.boss ? T.hitStopBossSec : T.hitStopHeavySec) : 0; buzz(25); run.idle = 0; run.lastSolve = g.time; hud.bump('score'); if (e.topic !== undefined) run.topics.add(e.topic); }
      break;
    case 'step': if (mine) { stop = local && F.hitStop ? T.hitStopLightSec : 0; run.idle = 0; } break;
    case 'strip': if (mine) { stop = local && F.hitStop ? T.hitStopLightSec * 1.5 : 0; run.idle = 0; buzz(15); } break;
    case 'miss': case 'bust': if (mine) { hud.feed(e.why + (e.reroll ? ' The core changed!' : '')); buzz([20, 40, 20]); if (e.type === 'bust') once('bust', 'Out of charges before reaching the goal, so the core reset. Look for the shortest route.', 5); } break;
    case 'blocked': if (mine) { const f = g.w.foes.find(q => q.id === e.id); const info = f && SHELL_INFO[f.shell]; hud.feed(info ? `Blocked! ${f.type === 'vault' ? 'Bounce your beam off a mirror into the vault' : info.tip}.` : 'Armoured! Wait until its code runs rest().', true); } break;
    case 'repel': if (mine) hud.feed('Same poles push apart. Use the opposite pole to pull the shell off.', true); break;
    case 'hurt': buzz(60); if (local && F.hitStop) stop = 0.05; break;
    case 'dodge': if (local && F.slowMo) slow = 0.25; break;
    case 'kill': if (e.src === 'boss') { if (F.slowMo) slow = 1.6; hud.banner('BOSS REBOOTED', g.world.boss.name.split(',')[0], 'is back online!', 'gold'); buzz(200); } break;
    case 'wave': if (e.wave > 0 || run.squad) hud.banner(run.squad ? g.def.name.toUpperCase() : '', `Wave ${e.wave + 1}`, e.wave === e.of - 1 ? 'Final wave!' : ''); break;
    case 'clear': if (!g.offer) hud.banner('', 'Wave clear!', '+15 health', 'gold'); break;
    case 'boss': hud.banner('WARNING', g.world.boss.name.split(',')[0], g.world.boss.name.split(', ')[1], 'boss'); hud.caption(CAPS.boss); break;
    case 'phase2': hud.banner('NEW PROGRAM LOADED', 'Phase 2', 'Read the changed code!', 'boss'); break;
    case 'eureka': hud.banner('', 'EUREKA!', 'Rapid recharge · double points', 'gold'); hud.caption(CAPS.eureka); break;
    case 'wind': if ([2, 3, 5, 7].includes(e.act)) hud.caption(`[${ACTS[e.act]} incoming]`); break;
    case 'rest': hud.caption('[Enemy powers down]'); break;
    case 'stage': if (run.squad) { overlay.clear(); hud.banner('NEXT ISLAND', STAGES[e.stage].name, STAGES[e.stage].intro); } break;
    case 'swap': overlay.clear(); if (!e.local) { const d = g.def; if (d !== STAGES[run.stage]) hud.banner('JOINING SQUAD', d.name, d.intro); } break;
    case 'codeError': hud.feed(`My code hit a problem on line ${e.line}: ${e.msg}`); hud.cls('btn-code', 'nudge', true); break;
    case 'ko': hud.caption('[Rover knocked out]'); if (run.squad) hud.banner('', 'Knocked out!', 'A teammate can revive you faster', 'boss'); break;
    case 'down': if (e.id !== g.host.me) { hud.feed('Teammate down! Stand in their ring to revive.', true); } break;
    case 'done':
      sound.play('win'); hud.hush();
      if (run.squad) { hud.banner('SQUAD VICTORY', 'Stage clear!', 'Moving on together…', 'gold'); run.cleared = (run.cleared || 0) + 1; if (STAGES[e.stage].boss) run.bosses = (run.bosses || 0) + 1; saveSquad(); }
      else { if (!g.def.boss) hud.banner('', 'Stage clear!', '', 'gold'); if (F.slowMo && !g.def.boss) slow = T.slowMoSec; endT = QUICK ? 0.3 : g.def.boss ? 3.2 : 2.2; }
      break;
    case 'fail': sound.play('lose'); hud.hush(); slow = 0.8; endT = QUICK ? 0.3 : 1.8; break;
  }
}

// ---------------------------------------------------------------- results
const add = (a, k, n) => Math.min(LIMITS[k], (a[k] || 0) + Math.max(0, Math.round(n)));
function squadRecord() {
  const d = { ...rec() }, s = game.stats.solves || 0;
  d.squad = Math.max(d.squad, Math.min(T.maxScore, game.host.score)); d.solves = add(d, 'solves', s - (run.savedSolves || 0)); d.bosses = add(d, 'bosses', (run.bosses || 0) - (run.savedBosses || 0));
  if (!run.counted) d.runs = add(d, 'runs', 1);
  run.savedSolves = s; run.savedBosses = run.bosses || 0; run.counted = true; return d;
}
function saveSquad() { if (!QUICK && run.squad) progress.checkpoint(squadRecord()); }

function finish() {
  if (!run || run.over) return; run.over = true;
  const g = game, st = g.stats, won = g.over === 'done', def = g.def, wd = g.world;
  const score = Math.min(T.maxScore, Math.round(run.squad ? g.host.score : g.me.score));
  link.leave();
  const prev = rec(); let m = 0, improved = null, best = false;
  $('rstars').textContent = ''; $('rgoals').textContent = '';
  if (run.squad) {
    $('rkicker').textContent = 'Squad run complete'; $('rtitle').textContent = 'Great teamwork!';
    best = score > prev.squad && score > 0; if (!QUICK) improved = squadRecord();
  } else {
    $('rkicker').textContent = won ? `${wd.name} · ${def.name}` : (g.lastHurt || 'Your rover ran out of power');
    $('rtitle').textContent = won ? (run.stage === STAGES.length - 1 ? 'The Athenaeum is saved!' : def.boss ? 'Island restored!' : 'Stage clear!') : 'Rover down!';
    if (won) {
      if (!run.goal && g.drone.prog) run.goal = goalMet(def.goal.test, st, g.drone.prog.info);
      m = 1 | ((st.misses || 0) <= 2 ? 2 : 0) | (run.goal ? 4 : 0);
      for (let i = 0; i < 3; i++) { const s = document.createElement('i'); s.textContent = '★'; if (i < bits(m)) { s.className = 'on'; setTimeout(() => sound.play('star', i), 300 + i * 300); } $('rstars').append(s); }
      $('rstars').setAttribute('aria-label', `${bits(m)} of 3 stars`);
      fillGoals($('rgoals'), def, m);
      best = score > prev.best;
    }
    if (!QUICK) {
      improved = { ...prev, solves: add(prev, 'solves', st.solves || 0), runs: add(prev, 'runs', 1) };
      if (won) { const a = [...prev.stars]; a[run.stage] = String(mask(run.stage) | m); improved.stars = a.join(''); if (run.ranked && !assisted()) improved.best = Math.max(prev.best, score); if (def.boss) improved.bosses = add(prev, 'bosses', 1); }
    }
  }
  const ranked = run.ranked && !assisted() && score > 0 && (won || run.squad);
  progress.finish(ranked ? score : null, improved);
  const before = totalStars(prev), after = totalStars(rec()), gift = PAINTS.find(p => p.stars > before && p.stars <= after);
  $('rbest').textContent = gift ? `New paint unlocked: ${gift.name}!` : best && (run.ranked || run.squad) ? 'New personal best!' : !run.ranked && !QUICK && won ? 'Assists on: not ranked' : '';
  const good = (st.solves || 0) + (st.steps || 0), shots = good + (st.misses || 0);
  const rows = run.squad ? [['Cores solved', st.solves || 0], ['Stages cleared', run.cleared || 0], ['Shells broken', st.strips || 0], ['Time', clock(g.time)]]
    : [['Cores solved', st.solves || 0], ['Accuracy', shots ? Math.round((100 * good) / shots) + '%' : '—'], ['Best streak', g.me.best || 0], ['Time', clock(g.time)]];
  fillDl($('rstats'), rows);
  const tp = [...run.topics].map(i => TOPICS[TOPIC_IDS[i]]?.name).filter(Boolean);
  $('rlearn').textContent = won ? `You practised: ${tp.slice(0, 4).join(', ') || wd.mathName}. ${wd.lessons.sci[1].split('. ')[def.boss ? 1 : 0].replace(/\.?$/, '.')}` : run.squad ? '' : 'Tip: dash through red warning zones just before they land, and use your science power to clear crowds. You can also turn on assists in Settings.';
  const hasNext = won && !run.squad && run.stage < STAGES.length - 1;
  $('next').hidden = !hasNext; $('again').className = hasNext ? '' : 'primary'; $('again').firstChild.textContent = run.squad ? 'Rejoin squad' : won ? 'Replay' : 'Retry';
  $('results').dataset.score = score; $('results').dataset.won = won ? 1 : 0; $('results').dataset.stars = bits(m);
  savePrefs(); show('results'); sound.music(def.world, 0);
  // roll the score up
  const t0 = performance.now(), el = $('rscore'), dur = QUICK ? 1 : 800; el.textContent = '0';
  const roll = now => { const u = Math.min(1, (now - t0) / dur); el.textContent = fmt(score * (1 - (1 - u) ** 3)); if (u < 1 && screen === 'results') requestAnimationFrame(roll); else el.textContent = fmt(score); };
  requestAnimationFrame(roll);
}
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function fillDl(dl, rows) { dl.textContent = ''; for (const [k, v] of rows) { const d = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = v; d.append(a, b); dl.append(d); } }

// ---------------------------------------------------------------- dialogs
const hex = n => '#' + n.toString(16).padStart(6, '0');
function openDlg(id) { sound.play('click'); $(id).showModal(); }
function buildMap() {
  const root = $('map'); root.textContent = ''; $('freeplay').checked = !!prefs.free; const cur = nextStage();
  WORLDS.forEach((wd, wi) => {
    const s = document.createElement('section'); s.className = 'isle'; s.style.setProperty('--c', wd.color);
    const h = document.createElement('h3'); h.textContent = wd.name; const p = document.createElement('p'); p.textContent = wd.blurb;
    const tags = document.createElement('div'); tags.className = 'tags'; for (const t of [wd.sciName, wd.mathName, wd.codeName]) { const x = document.createElement('span'); x.textContent = t; tags.append(x); }
    s.append(h, p, tags);
    STAGES.forEach((d, i) => {
      if (d.world !== wi) return;
      const b = document.createElement('button'), open = unlocked(i); b.disabled = !open; b.dataset.stage = i; if (i === cur) b.className = 'cur';
      const em = document.createElement('em'); em.textContent = open ? (d.boss ? '♛' : String((i % 3) + 1)) : '🔒';
      const sp = document.createElement('span'); sp.textContent = d.name; const sm = document.createElement('small'); sm.textContent = d.boss ? 'Boss battle' : TOPICS[d.waves[1].cores[0].topic].name; sp.append(sm);
      const st = document.createElement('i'); const n = bits(mask(i)); st.textContent = '★'.repeat(n) + '☆'.repeat(3 - n);
      b.append(em, sp, st); b.onclick = () => { sound.play('click'); $('dlg-map').close(); brief(i); }; s.append(b);
    });
    root.append(s);
  });
}
function buildBook() {
  const root = $('book'); root.textContent = '';
  const order = WORLDS.map((w, i) => i); const curW = game ? game.def.world : STAGES[nextStage()].world; order.sort((a, b) => (b === curW) - (a === curW));
  for (const i of order) {
    const wd = WORLDS[i], s = document.createElement('section'), h = document.createElement('h3'), dot = document.createElement('i'); h.style.setProperty('--c', wd.color); h.append(dot, wd.name);
    const cards = document.createElement('div'); cards.className = 'cards';
    cards.append(card('k2', 'SCIENCE', wd.lessons.sci), card('k1', 'MATH', wd.lessons.math), card('k3', 'CODE', wd.lessons.code, TEMPLATES.filter(t => t.tier === i).pop().code));
    s.append(h, cards); root.append(s);
  }
}
function buildGarage() {
  const root = $('paints'), n = totalStars(rec()); root.textContent = '';
  PAINTS.forEach((p, i) => {
    const b = document.createElement('button'), sw = document.createElement('i'); sw.style.background = hex(p.body); sw.style.borderBottomColor = hex(p.trim); sw.style.setProperty('--g', hex(p.glow));
    b.append(sw, p.name); b.disabled = n < p.stars; b.setAttribute('aria-pressed', prefs.paint === i);
    if (n < p.stars) { const s = document.createElement('small'); s.textContent = `★ ${p.stars}`; b.append(s); }
    b.onclick = () => { prefs.paint = i; savePrefs(); sound.play('code'); buildGarage(); if (attract) { const c = view.cine; view.attach(attract.g, i); view.cine = c; } };
    root.append(b);
  });
  const d = rec(); fillDl($('career'), [['Stars', `${n}/${STAGES.length * 3}`], ['Best stage', fmt(d.best)], ['Best squad run', fmt(d.squad)], ['Cores solved', fmt(d.solves)], ['Bosses rebooted', fmt(d.bosses)], ['Runs', fmt(d.runs)]]);
}
function buildHelp() {
  const t = $('helptable'); t.textContent = '';
  const k = a => keyName(input.codeFor(a));
  const rows = input.device === 'touch' ? [['Move', 'Drag anywhere on the left'], ['Fire an answer', 'Tap one of the three answers'], ['Science power', 'Tap the round power buttons'], ['Dash', 'Tap »'], ['Switch target', 'Tap a core or ⇄'], ["Edit Bit's code", 'Tap </>']]
    : [['Move', `${k('up')} ${k('left')} ${k('down')} ${k('right')} / arrows`], ['Fire an answer', `${k('r1')} ${k('r2')} ${k('r3')} or click`], ['Science powers', `${k('s1')} / ${k('s2')} or right-click`], ['Dash', k('dash')], ['Switch target', `${k('target')} or click a core`], ["Edit Bit's code", k('code')], ['Pause · Mute', `Esc · ${k('mute')}`], ['Gamepad', 'A dash · X Y B answers · bumpers science']];
  for (const r of rows) { const tr = t.insertRow(); tr.insertCell().textContent = r[0]; tr.insertCell().textContent = r[1]; }
}
function buildSettings() {
  const root = $('opts'); root.textContent = '';
  const h = t => { const e = document.createElement('h3'); e.textContent = t; root.append(e); };
  const row = (label, ctl, note) => { const l = document.createElement('label'); l.className = 'opt'; const s = document.createElement('span'); s.textContent = label; if (note) { const n = document.createElement('small'); n.textContent = note; s.append(n); } l.append(s, ctl); root.append(l); return ctl; };
  const change = () => { savePrefs(); applyPrefs(); };
  const range = (k, label) => { const i = document.createElement('input'); i.type = 'range'; i.min = 0; i.max = 1; i.step = 0.1; i.value = prefs[k]; i.id = 'o-' + k; i.oninput = () => { prefs[k] = +i.value; change(); }; row(label, i); };
  const check = (k, label, note) => { const i = document.createElement('input'); i.type = 'checkbox'; i.checked = !!prefs[k]; i.id = 'o-' + k; i.onchange = () => { prefs[k] = i.checked; change(); if (k === 'big') resize(); }; row(label, i, note); };
  const select = (k, label, opts, note) => { const s = document.createElement('select'); s.id = 'o-' + k; for (const [v, t] of opts) s.add(new Option(t, v)); s.value = prefs[k]; s.onchange = () => { prefs[k] = s.value; if (run && assisted()) run.ranked = false; change(); }; row(label, s, note); };
  h('Sound'); range('music', 'Music'); range('sfx', 'Effects');
  { const i = document.createElement('input'); i.type = 'checkbox'; i.id = 'o-muted'; i.checked = prefs.muted; i.onchange = () => { sound.mute(i.checked); savePrefs(); }; row('Mute everything', i); }
  check('captions', 'Sound captions');
  h('Display & comfort');
  select('quality', 'Graphics quality', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], 'Applies next time the game loads');
  range('shake', 'Screen shake'); range('flash', 'Flashes'); range('motion', 'Camera motion'); check('big', 'Larger text'); check('vibrate', 'Vibration');
  h('Play');
  check('autoZap', 'Automatic zapper', 'When off, hold click or Z to zap'); check('coach', 'Tips from Bit'); check('hints', 'Hints when stuck'); check('beamAssist', 'Beam aim assist', 'Helps line up mirror shots');
  select('assist', 'Damage taken', [['1', '100%'], ['0.5', '50%'], ['0.25', '25%']], 'Assisted runs keep stars but skip the leaderboard');
  select('speed', 'Game speed (solo)', [['1', '100%'], ['0.85', '85%'], ['0.7', '70%'], ['0.5', '50%']]);
  h('Controls');
  for (const [a, label] of ACTIONS) { const b = document.createElement('button'); b.type = 'button'; b.id = 'k-' + a; b.textContent = keyName(input.codeFor(a)); b.onclick = e => { e.preventDefault(); if (capKey) capKey.b.textContent = keyName(input.codeFor(capKey.a)), capKey.b.classList.remove('wait'); capKey = { a, b }; b.textContent = 'Press a key'; b.classList.add('wait'); }; row(label, b); }
  const r = document.createElement('button'); r.type = 'button'; r.textContent = 'Reset'; r.onclick = e => { e.preventDefault(); prefs.keys = {}; prefs.seen = {}; savePrefs(); buildSettings(); }; row('Reset controls and tips', r);
}
function capture(e) {
  if (!capKey) return false;
  e.preventDefault(); e.stopPropagation();
  const { a, b } = capKey; capKey = null; b.classList.remove('wait');
  if (e.code !== 'Escape') {
    const other = ACTIONS.find(([o, , k]) => o !== a && (prefs.keys[o] || k) === e.code);
    if (other) prefs.keys[other[0]] = input.codeFor(a); // swap on conflict
    prefs.keys[a] = e.code; savePrefs(); buildSettings();
    if (game) { const keep = hud.shown; hud.reset(game, keyLabels()); hud.shown = keep; }
  } else b.textContent = keyName(input.codeFor(a));
  return true;
}

// ---------------------------------------------------------------- loop
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now;
  const dt = Math.min(raw, 0.1);
  govern(raw);
  if (game && run) {
    const live = screen === 'play' || (screen === 'code' && run.squad);
    let sdt = 0;
    if (live) {
      if (screen === 'play') { if (pilot) { if (!game.over) pilot.update(dt); } else input.poll(game, view); } else { game.input.mx = game.input.mz = 0; }
      let scale = 1;
      if (!run.squad) { scale = (+prefs.speed || 1) * (QUICK ? 3 : 1); if (slow > 0) { slow -= dt; scale *= T.slowMoScale; } if (stop > 0) { stop -= dt; scale = 0; } }
      else if (QUICK && game.host.local) scale = 2;
      sdt = (QUICK ? Math.min(raw, 0.5) : dt) * scale; acc += sdt;
      let n = 0; const maxN = QUICK ? 90 : 8;
      while (acc >= T.stepSec && n < maxN) {
        if (game.offer && game.host.local && !run.squad) holdBreath(game.w);
        if (game.offer && run.squad && game.w.phase === PH.FIGHT) game.offer = null;
        game.update(T.stepSec); acc -= T.stepSec; n++;
        if (game.fx.length) { const fx = game.fx; game.fx = []; for (const e of fx) onEvent(e); }
      }
      if (n >= maxN) acc = 0;
      if (!game.over) teach(dt);
      const w = game.w; sound.music(w.bossId ? 4 : game.def.world, w.phase === PH.FIGHT ? (w.eureka > 0 || w.bossId || (game.me?.streak || 0) >= 4 ? 2 : 1) : w.phase === PH.DONE || w.phase === PH.FAIL ? 0 : 1);
      if (endT > 0 && (endT -= dt) <= 0) finish();
    } else if (screen === 'results') sdt = dt * 0.3;
    if (screen !== 'results') hud.update(game, live ? dt : 0, hudInfo());
    if (game) { view.render(sdt, live || screen === 'results' ? dt : 0); overlay.draw(game, view, sdt || (live ? dt : 0), { labels: screen !== 'results' }); }
    if (screen !== 'play') input.pollIdle();
  } else if (attract) {
    acc += dt; let n = 0;
    while (acc >= T.stepSec && n++ < 5) { attract.pilot.update(T.stepSec); attract.g.update(T.stepSec); acc -= T.stepSec; }
    if (n >= 5) acc = 0;
    for (const e of attract.g.fx) view.handle(e); attract.g.fx.length = 0;
    if (attract.g.over || attract.t > 70) { if (screen === 'title') startAttract(); else { attract.g.over = false; } }
    attractCam(dt); view.render(dt, dt); overlay.draw(null, view, 0);
    input.pollIdle();
  }
}
// Dynamic resolution keeps frames steady on slower GPUs.
let slowT = 0, fastT = 0, avg = 1 / 60;
function govern(raw) {
  if (prefs.quality !== 'auto' || params.has('q') || raw > 0.25 || raw <= 0) return;
  avg += (raw - avg) * 0.05;
  if (avg > 1 / 40) { slowT += raw; fastT = 0; } else if (avg < 1 / 57) { fastT += raw; slowT = 0; } else slowT = fastT = 0;
  if (slowT > 2 && view.scale > 0.55) { view.scale = Math.max(0.55, view.scale - 0.15); slowT = 0; avg = 1 / 60; resize(); }
  if (fastT > 8 && view.scale < 1) { view.scale = Math.min(1, view.scale + 0.1); fastT = 0; resize(); }
}

// ---------------------------------------------------------------- wiring
function bind() {
  const on = (id, fn, snd = 'click') => { $(id).onclick = e => { if (snd) sound.play(snd); fn(e); }; };
  on('play', () => brief(nextStage()));
  on('squadbtn', () => launch(QUICK ? 0 : nextStage(), true));
  on('mapbtn', () => { buildMap(); openDlg('dlg-map'); }, '');
  $('freeplay').onchange = e => { prefs.free = e.target.checked; savePrefs(); buildMap(); };
  for (const id of ['bookbtn', 'p-book']) on(id, () => { buildBook(); openDlg('dlg-book'); }, '');
  for (const id of ['setbtn', 'p-set']) on(id, () => { buildSettings(); openDlg('dlg-set'); }, '');
  on('garagebtn', () => { buildGarage(); openDlg('dlg-garage'); }, '');
  on('helpbtn', () => { buildHelp(); openDlg('dlg-help'); }, '');
  on('br-go', () => launch(pending, false)); on('br-back', () => toTitle(), 'back'); on('br-code', openCode);
  on('resume', resume); on('p-code', openCode);
  on('restart', () => { if (run.squad) finish(); else launch(run.stage, false); });
  on('quit', () => { if (run?.squad && !run.over) { run.over = true; const s = game.host.score; progress.finish(run.ranked && !assisted() && s > 0 ? s : null, QUICK ? null : squadRecord()); } savePrefs(); toTitle(); }, 'back');
  on('next', () => brief(Math.min(STAGES.length - 1, run.stage + 1)));
  on('again', () => launch(run.stage, run.squad));
  on('home', toTitle, 'back');
  for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => { sound.play('back'); b.closest('dialog').close(); };
  for (const d of document.querySelectorAll('dialog.dlg')) {
    d.addEventListener('click', e => { if (e.target === d && d.id !== 'dlg-code') { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
    d.addEventListener('keydown', e => { if (capKey) { capture(e); return; } e.stopPropagation(); });
  }
  $('dlg-set').addEventListener('close', () => { capKey = null; });
  $('dlg-code').addEventListener('close', codeClosed);
  // In-run code dialog: Escape closes through the native cancel.
  const press = (el, fn) => {
    el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (e.pointerType !== 'mouse') input.setDevice('touch'); fn(); });
    el.addEventListener('click', e => { if (e.detail === 0) fn(); }); // keyboard / assistive activation
  };
  hud.rounds.forEach((b, i) => press(b, () => act('r' + (i + 1))));
  for (const b of document.querySelectorAll('.power')) { b.setAttribute('aria-label', b.dataset.a === 'dash' ? 'Dash' : b.getAttribute('aria-label') || 'Power'); press(b, () => act(b.dataset.a)); }
  on('btn-pause', pause); on('btn-code', openCode); on('codecard', () => { if (screen === 'play') openCode(); });
  hud.onPerk = choosePerk;
  input.bindTouch($('stickzone'), $('stick'));
  addEventListener('resize', resize);
  const hide = () => { input.reset(); if (screen === 'play' && !QUICK) pause(); else if (screen === 'code' && run?.squad) { closeCode(); show('play'); pause(); } savePrefs(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); else last = performance.now(); });
  addEventListener('pagehide', hide);
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); fail('The graphics context was lost. Reload to jump back in; your stars are saved.'); });
}

async function boot() {
  try { view = new View($('scene'), { quality: pickQuality(), preserve: TRAILER }); }
  catch (e) { console.warn(e); return fail('Eureka Rush needs WebGL 2. Try a current browser with hardware acceleration turned on.'); }
  overlay = new Overlay($('overlay')); hud = new Hud();
  try { await Promise.race([Promise.all(['800 20px Unbounded', '600 16px Lexend', '700 14px "JetBrains Mono"'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 2500))]); } catch {}
  resize();
  if (TRAILER) { const { installTrailer } = await import('./trailer.js'); $('loading').hidden = true; installTrailer({ view, overlay, hud }); return; }
  sound = new Sound(prefs);
  input = new Input($('scene'), prefs, {
    act, tap, capture, device: syncTouch,
    global: (a, e) => {
      if (document.querySelector('dialog[open]')) return;
      if (a === 'mute') toggleMute();
      else if (a === 'pause' && screen === 'paused') { e.preventDefault(); resume(); }
      else if (a === 'pause' && screen === 'brief' && e.code === 'Escape') toTitle();
    },
    padMenu: i => {
      if (document.querySelector('dialog[open]')) { if (i === 1) document.querySelector('dialog[open]').close(); return; }
      const id = { title: i === 1 ? null : 'play', brief: i === 1 ? 'br-back' : 'br-go', paused: 'resume', results: i === 1 ? 'home' : $('next').hidden ? 'again' : 'next' }[screen]; if (id) $(id).click();
    },
  });
  // Touching anywhere on menus should also switch prompts to touch.
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') input.setDevice('touch'); }, true);
  editor = new Editor($('dlg-code'), {
    sound: n => sound.play(n),
    onRun: src => { prefs.code = src; savePrefs(); if (game && run) { game.drone.load(src); hud.feed('New program running!', true); } closeCode(); },
    onClose: () => { sound.play('back'); closeCode(); },
  });
  link = new Link();
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('stem-action', { initial: { ...blank }, valid: validSave, legacy: () => null, describe }); } catch {}
  if ((PAINTS[prefs.paint]?.stars ?? 99) > totalStars(rec())) prefs.paint = 0;
  bind(); applyPrefs();
  const jump = parseInt(params.get('stage'), 10);
  toTitle();
  if (DEBUG && jump >= 0 && jump < STAGES.length) launch(jump, params.has('squad'));
  last = performance.now(); requestAnimationFrame(frame);
  progress.mount?.({ hosts: [$('host'), $('host2')], boards: { 'stage-v1': 'Best stage score', 'squad-v1': 'Best squad run' }, describe, apply: () => { if (screen === 'title') refreshTitle(); }, formatScore: fmt, ready: c => link.setClient(c) });
  if (!progress.mount) link.unavailable();
  setTimeout(() => { if (!link.client) link.unavailable(); }, 6000);
  if (DEBUG || QUICK) window.ER = { get game() { return game; }, get run() { return run; }, get screen() { return screen; }, view, hud, input, link, prefs, sound, launch, T, F, overlay, finish, get progress() { return progress; } };
}
boot();
