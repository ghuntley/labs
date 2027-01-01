// Boot, screens and the frame loop.
import { T, F } from './tuning.js';
import { Game, noInput } from './game.js';
import { View, QUALITY } from './view.js';
import { Pilot, Echo } from './pilot.js';
import { Input, keyName, PAD_NAMES } from './input.js';
import { Hud, $, fmt } from './hud.js';
import { Sound } from './audio.js';
import { Cues, songFor, intensity, CAPTIONS } from './cues.js';
import { Link } from './net.js';
import { buildChart, buildSettings, buildHelp, loadPrefs, drawMap } from './ui.js';
import { drawArt } from './art.js';
import { INTRO, ENDING, MEMORIES, keeperLines } from './story.js';
import { blankSave, validSave } from './save.js';
import { world, keysIn, regionAt } from './world.js';
import { bits, clamp } from './util.js';
import { titleCam, endingCam } from './cine.js';

const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer'), QUICK = params.has('quick'), DEBUG = params.has('debug') || QUICK;
const PREFS = 'flickerbeams.prefs-v1';
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const prefs = loadPrefs(TRAILER ? null : store.get(PREFS));

let view, input, hud, sound, link, cues = new Cues();
let game = null, echo = null, pilot = null, screen = 'loading', mode = 'live', runs = 0;
let last = performance.now(), acc = 0, clock = 0, assisted = false, ended = false;
let progress = { data: blankSave(), checkpoint(d) { this.data = d; }, start() {}, finish(s, d) { if (d) this.data = d; }, hold() {}, menu() {} };

// ------------------------------------------------------------------ helpers
const SCREENS = { title: ['title'], cards: ['cards'], play: ['hud'], paused: ['hud', 'pausemenu'], chart: ['hud', 'chart'], talk: ['hud', 'talk'], results: ['results'] };
function show(s) {
  screen = s; document.body.dataset.screen = s;
  for (const id of ['title', 'cards', 'hud', 'pausemenu', 'chart', 'talk', 'results']) $(id).hidden = !SCREENS[s]?.includes(id);
  input.enabled = s === 'play'; input.clear(); game?.clearInput();
  syncTouch();
  if (s !== 'play') { $('reticle').hidden = true; document.body.classList.remove('aim'); }
}
function focusFirst(id) { if (input.device !== 'touch') $(id).querySelector('button:not(:disabled):not([hidden])')?.focus({ preventScroll: true }); else document.activeElement?.blur?.(); }
function syncTouch() {
  const t = input.device === 'touch';
  document.body.classList.toggle('touch', t);
  $('touch').hidden = !(t && screen === 'play');
}
const TOUCH = { move: 'LEFT THUMB', slash: 'CUT', dash: 'DASH', shoot: 'FIRE', heal: '✚', use: 'TAP', swap: '⇄', burst: '✺', map: 'CHART', regroup: 'REGROUP', pause: 'II' };
function label(a) {
  if (input.device === 'touch') return TOUCH[a] || a;
  if (input.device === 'pad') return PAD_NAMES[a] || a;
  const k = c => keyName(prefs.keys[c]?.[0]);
  if (a === 'move') return ['up', 'left', 'down', 'right'].map(k).join(' ');
  if (a === 'slash') return prefs.mouseAim ? `CLICK / ${k(a)}` : k(a);
  if (a === 'shoot') return prefs.mouseAim ? `R-CLICK / ${k(a)}` : k(a);
  return k(a);
}
function paintKeys() {
  for (const k of document.querySelectorAll('kbd[data-k]')) k.textContent = label(k.dataset.k);
  $('keys').replaceChildren(...(input.device === 'touch' ? [] : [['move', 'move'], ['slash', 'cut'], ['dash', 'flicker'], ['shoot', 'fire'], ['heal', 'repair']].map(([a, t]) => { const s = document.createElement('span'), k = document.createElement('kbd'); k.textContent = label(a); s.append(k, t); return s; })));
}

// ------------------------------------------------------------------ prefs
const isAssisted = () => prefs.speed < 1 || prefs.extraHp > 0 || prefs.god;
function gameOpts() { return { god: prefs.god || QUICK, extraHp: prefs.extraHp, autoAim: prefs.aim, holdAttack: prefs.hold }; }
function applyPrefs(k) {
  sound.setMuted(prefs.muted || TRAILER); sound.setVol('music', prefs.music); sound.setVol('sfx', prefs.sfx);
  Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, glitch: prefs.glitch, motion: prefs.motion ? 1 : 0, guide: prefs.guide });
  hud.opts.hints = prefs.hints; hud.opts.captions = prefs.captions;
  document.body.classList.toggle('nocrt', !prefs.crt);
  document.body.classList.toggle('calm', prefs.glitch < 0.3 && prefs.flash < 0.5);
  document.documentElement.style.setProperty('--u', prefs.text);
  if (k === 'quality') { view.q = QUALITY[qualityName()]; resize(); }
  if (game && runs && screen !== 'title') {
    Object.assign(game.opts, gameOpts());
    game.p.hp = Math.min(game.p.hp, game.maxHp);
    if (isAssisted()) assisted = true;
    if (k === 'echo') syncEcho();
  }
  paintKeys();
  if (k) store.set(PREFS, prefs);
}
function qualityName() { const q = params.get('q') || prefs.quality; return QUALITY[q] ? q : autoQ; }
let autoQ = 'mid';

// ------------------------------------------------------------------ persistence
const hasProgress = d => !!(d.gun || d.clr || d.cache || d.mem || d.up);
function describe(d) { return `${bits(d.bosses)}/3 wardens · ${bits(d.mem)}/${MEMORIES.length} memories · best ${fmt(d.best)}`; }
function record() {
  if (!game || QUICK) return null;
  const d = { ...game.save, best: Math.max(game.save.best, progress.data.best || 0, assisted ? 0 : game.score) };
  game.save.best = d.best;
  return validSave(d) ? d : null;
}
function checkpoint() { const d = record(); game.dirty = false; if (d) progress.checkpoint(d); }
function paintTitle() {
  const d = progress.data, cont = hasProgress(d), won = !!(d.bosses & 4);
  $('playlabel').textContent = won ? 'Walk the dawn' : cont ? 'Continue' : 'Wake';
  $('again-new').hidden = !(cont && (won || bits(d.clr) > 0));
  $('record').textContent = cont || d.best ? describe(d) + (d.time ? ` · ${fmtTime(d.time)}` : '') : '';
}
const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// ------------------------------------------------------------------ flow
function syncEcho() {
  const want = mode === 'live' && prefs.echo && game && game.R === game.realm && !game.over;
  if (want && !echo) echo = new Echo(game);
  if (!want && echo) { echo.detach(); echo = null; }
}
function toTitle() {
  link?.leave(); echo = null; pilot = null;
  game = new Game({ seed: 3, save: { ...blankSave(), gun: 1, sw: 1, clr: 1 } });
  view.reset(); view.snapEnv = true; view.look = 0; view.pose = null; view.forceDawn = undefined; view.hideMote = false;
  view.extra = null; view.override = titleCam(view, game);
  ended = false;
  show('title'); paintTitle(); focusFirst('title');
  progress.menu();
  sound.music('title'); sound.intensity(0);
}

function start(m, fresh = false) {
  mode = m; runs++; document.body.dataset.runs = runs;
  link.leave(); echo = null;
  let save = { ...blankSave(), ...progress.data };
  if (fresh) save = { ...save, keys: 0, clr: 0, bosses: 0, sw: 0, pads: 0, at: 0, gun: 0 };
  if (QUICK) { const clr = world.encs.reduce((m, e) => (e.boss ? m : m | (1 << e.id)), 0); save = { ...blankSave(), gun: 1, sw: 1, clr, got: clr, keys: 63, pads: 127, at: 3 }; }
  const first = !save.gun && !save.clr;
  pilot = null;
  game = new Game({ seed: QUICK ? runs : (Date.now() % 100000) + runs, save, opts: gameOpts() });
  if (QUICK) {
    // accelerated test crossing: the tail of each warden fight in turn
    pilot = new Pilot(); pilot.zoom = true; pilot.quick = true;
    game.realm.hpScale = 0.06;
  }
  assisted = isAssisted(); ended = false; cues = new Cues();
  hud.reset(); if (!first) for (const h of ['move', 'dash', 'slash', 'shoot', 'court']) hud.taught.add(h);
  view.reset(); view.override = null; view.extra = null; view.pose = null; view.forceDawn = undefined; view.hideMote = false; view.look = 0; view.snapEnv = true; view.hidePlayer = false;
  progress.start('radiance-v1');
  syncEcho();
  const go = () => {
    show('play'); last = performance.now(); acc = 0;
    hud.region(game.region);
    if (mode === 'live') link.attach(game);
  };
  if (first && !QUICK && !params.has('nointro')) playCards(INTRO.map((c, i) => ({ big: c[0], small: c[1], no: `0${i + 1} / 04`, cls: ['', 'red', '', 'white'][i] })), go);
  else go();
}

// story cards
let cards = null;
function playCards(list, done, each = 3.6) {
  cards = { list, i: -1, t: 0, done, each };
  show('cards'); nextCard();
}
function nextCard() {
  if (!cards) return;
  cards.i++; cards.t = 0;
  if (cards.i >= cards.list.length) return endCards();
  const c = cards.list[cards.i];
  $('cards').className = 'screen ' + (c.cls || '');
  $('cardno').textContent = c.no || ''; $('cardbig').textContent = c.big; $('cardsmall').textContent = c.small;
  hud.anim($('cards').firstElementChild, 'in');
  sound.play(c.cls === 'clear' ? 'rest' : 'glitch', 0.5, { vary: 0 });
  if (c.cls === 'red') sound.play('thud', 0.6);
}
function endCards() { const d = cards?.done; cards = null; d?.(); }

function pause() {
  if (screen !== 'play') return;
  const shared = !!link.mirror;
  link.leave(); syncEcho();
  checkpoint();
  $('pausenote').textContent = ($('goaltext').textContent ? `Directive: ${$('goaltext').textContent}. ` : '') + (shared ? 'Your sisters carry on without you. Resume to rejoin them.' : '');
  $('quitsub').textContent = `${fmt(game.score)} radiance`;
  show('paused'); focusFirst('pausemenu');
  sound.play('uiBack', 0.7);
}
function resume() {
  if (screen !== 'paused') return;
  show('play'); last = performance.now(); acc = 0;
  if (mode === 'live') link.attach(game);
  sound.play('uiOk', 0.6);
}
let chartTab = 'map', chartFrom = 'play';
function openChart(tab = 'map') {
  if (screen !== 'play' && screen !== 'paused') return;
  if (game.p.st === 'dead') return;
  chartFrom = screen; chartTab = tab;
  buildChart(game, tab, chartAct); show('chart');
  if (input.device !== 'touch') $('tab-' + tab).focus({ preventScroll: true });
  sound.play('uiOk', 0.6);
}
function closeChart() {
  if (screen !== 'chart') return;
  sound.play('uiBack', 0.6);
  if (chartFrom === 'paused') { show('paused'); focusFirst('pausemenu'); } else { show('play'); last = performance.now(); }
}
const chartAct = {
  travel(id) { if (game.travel(id)) { game.region = regionAt(game.p.x, game.p.z); view.snapEnv = true; if (chartFrom === 'paused') { screen = 'paused'; resume(); } else closeChart(); hud.region(game.region); sound.play('rest', 0.6); } },
  buy(i) { if (game.buy(i)) { checkpoint(); sound.play('buy', 0.8, { vary: 0 }); } },
};

// dialogue
let talk = null;
function openTalk(lines, kind = '') {
  talk = { lines, i: 0, t: 0, kind };
  $('talk').className = kind; show('talk'); paintTalk();
  if (input.device !== 'touch') $('talknext').focus({ preventScroll: true });
}
function paintTalk() {
  const l = talk.lines[talk.i]; talk.t = 0; talk.shown = 0;
  $('talkcode').textContent = l.code; $('talktitle').textContent = l.title;
  $('talkcount').textContent = talk.lines.length > 1 ? `${talk.i + 1}/${talk.lines.length}` : '';
  $('talktext').textContent = l.text; drawArt($('talkart'), l.art, 0);
  sound.play(talk.kind ? 'glitch' : 'talk', 0.6, { rate: 0.8 });
}
function nextTalk() {
  if (!talk || talk.t < 0.25) return;
  if (++talk.i < talk.lines.length) return paintTalk();
  closeTalk();
}
function closeTalk() { talk = null; show('play'); last = performance.now(); sound.play('uiBack', 0.5); }

function onUse(e) {
  const g = game;
  if (e.kind === 'npc') { hud.done('court'); openTalk(keeperLines(g.R.prog).map(l => ({ ...l, code: 'LAMPLIGHTER', title: 'C-01' }))); }
  else if (e.kind === 'forge') openChart('forge');
  else if (e.kind === 'pad') openChart('map');
  else if (e.kind === 'memory') { const m = MEMORIES[e.id]; openTalk([{ ...m, title: `${bits(g.save.mem)}/${MEMORIES.length}`, code: `${m.code} · ${m.title}`.toUpperCase() }], 'memory'); if (e.first) checkpoint(); }
  else if (e.kind === 'gate') {
    const gt = world.gates[e.id];
    if (gt.kind === 'keys') hud.toast('Sealed', `${keysIn(g.R.prog.keys, gt.region)} of 2 sigils. Mote knows where the others sleep.`, '#ff3b30');
    else hud.toast('The north stair is dark', 'Relight the west and east relays.', '#ff3b30');
    sound.play('refuse', 1);
  }
}

function rank(g) {
  const s = g.stats, mins = Math.max(0.5, g.time / 60);
  let pts = g.score / mins / 60 + s.bosses * 12 + Math.min(15, s.perfects) + Math.min(10, s.bestChain) - s.falls * 6;
  if (g.over) pts += 15;
  return pts > 75 ? 'S' : pts > 52 ? 'A' : pts > 34 ? 'B' : pts > 18 ? 'C' : 'D';
}
function finish() {
  if (ended) return; ended = true;
  link.leave(); if (echo) { echo.detach(); echo = null; }
  const g = game, won = g.over, d = record();
  const publish = !QUICK && !assisted && g.score > 0;
  progress.finish(publish ? g.score : null, d || undefined);
  const s = g.stats;
  $('rtitle').textContent = won ? 'Morning, at last' : 'Session closed';
  $('rkicker').textContent = won ? '19:41' : `${bits(g.R.prog.bosses)}/3 RELAYS`;
  $('results').dataset.score = g.score; $('results').dataset.won = won ? 1 : 0;
  $('rscore').textContent = fmt(g.score); $('rrank').textContent = rank(g);
  const rows = [['Time', fmtTime(g.time)], ['Foes cut down', s.kills], ['Wardens', s.bosses], ['Best chain', s.bestChain], ['Phased blows', s.perfects], ['Signals lost', s.falls], ['Memories', `${bits(g.save.mem)}/${MEMORIES.length}`], [s.revives || s.res ? 'Resonance' : 'Chained dashes', s.revives || s.res ? s.res : s.chains]];
  $('rstats').replaceChildren(...rows.map(([k, v]) => { const r = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = v; r.append(a, b); return r; }));
  $('rnote').textContent = (won && bits(g.save.mem) < MEMORIES.length ? `${MEMORIES.length - bits(g.save.mem)} memories are still out on the water. ` : '') + (assisted ? 'Assisted session: progress saved, score not ranked.' : g.own ? 'Progress saved.' : 'You crossed as a guest. Filament, upgrades and memories came home with you.');
  $('againlabel').textContent = won ? 'Cross again' : 'Continue';
  show('results'); focusFirst('results');
  resultsAt = performance.now();
  // count up
  const t0 = performance.now(), total = g.score;
  const roll = now => { if (screen !== 'results') return; const u = clamp((now - t0) / 800, 0, 1); $('rscore').textContent = fmt(total * (1 - (1 - u) ** 3)); if (u < 1) requestAnimationFrame(roll); };
  requestAnimationFrame(roll);
}
let resultsAt = 0;
function ending() {
  link.leave(); if (echo) { echo.detach(); echo = null; }
  checkpoint();
  const list = [...ENDING.base]; if (bits(game.save.mem) === MEMORIES.length) list.push(ENDING.full);
  view.override = endingCam(view, game); view.pose = 'cheer'; view.snapEnv = true;
  sound.music('dawn'); sound.intensity(0);
  playCards(list.map((c, i) => ({ big: c[0], small: c[1], no: '', cls: 'clear' })), () => { view.pose = null; finish(); }, 5);
}

// ------------------------------------------------------------------ events
function voice(events, dt) { for (const c of cues.frame(game, events, dt)) { sound.play(c.name, c.vol, c); if (CAPTIONS[c.name]) hud.caption(CAPTIONS[c.name], c.pan); } }
function handle(events) {
  if (!events.length) return;
  view.handle(game, events); hud.handle(game, events); link.observe(events);
  voice(events, 0);
  for (const e of events) {
    switch (e.type) {
      case 'use': if (screen === 'play') onUse(e); break;
      case 'hurt': input.rumble(0.7, 160); break;
      case 'hit': if (e.heavy && !e.ally) input.rumble(0.3, 50); break;
      case 'dead': input.rumble(1, 300); break;
      case 'r:kill': if (['harbour', 'reel', 'queen'].includes(e.k)) { game.bossDown = game.time; input.rumble(1, 400); } break;
      case 'r:phase': hud.caption(CAPTIONS.glitchBoss); break;
    }
  }
}

function netLabel() {
  if (mode === 'solo') return 'SOLO';
  switch (link.status) {
    case 'live': return link.mirror && link.count > 1 ? `LIVE · ${link.count} LIGHTS${game.own ? '' : ' · GUEST'}` : 'LIVE · AWAITING SISTERS';
    case 'connecting': return 'TUNING…';
    case 'retrying': return 'RECONNECTING';
    default: return 'OFFLINE';
  }
}

// ------------------------------------------------------------------ loop
const STEP = 1 / T.stepHz;
let perfT = 0, perfN = 0, saveT = 0, mapT = 0;
function aimAt(x, y) { const [wx, wz] = view.R.unproject(x / view.cw, y / view.ch, 1.0); return Math.atan2(wz - game.p.z, wx - game.p.x); }

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000), dt = Math.min(raw, 0.1); last = now; clock += dt;
  input.pollPad();
  if (!game) return;
  tick(dt, raw);
}
function tick(dt, raw) {
  const live = !!link.mirror;
  if (screen === 'play') {
    // adaptive resolution
    if ((params.get('q') || prefs.quality) === 'auto' && raw < 0.5) { perfT += raw; perfN++; if (perfT > 4) { if (perfN / perfT < 38 && autoQ !== 'low') { autoQ = 'low'; view.q = QUALITY.low; view.fx.density = 0.6; resize(); } perfT = perfN = 0; } }
    const speed = QUICK ? 3 : live ? 1 : prefs.speed;
    acc += dt * speed;
    let n = 0; const cap = QUICK ? 20 : T.maxCatchUpSteps;
    let inp = input.read(aimAt);
    for (let i = 0; i < 3; i++) if (inp.press['gun' + i] && game.guns.includes(i) && game.p.gun !== i) game.swap(i);
    while (acc >= STEP && n < cap) {
      let use = inp;
      if (pilot) { if (inp.mx || inp.mz || Object.keys(inp.press).length) pilotHold = 1; if (pilotHold > 0) pilotHold -= STEP; else use = pilot.input(game, STEP); }
      game.update(STEP, use);
      inp = { ...inp, press: {} };
      acc -= STEP; n++;
      if (game.events.some(e => e.type === 'use')) break;
    }
    if (n === cap) acc = 0;
    if (n === 0) Object.assign(input.press, inp.press);
    link.update(dt);
    const ev = game.events.splice(0);
    handle(ev);
    if (!ev.length) voice(ev, dt);
    saveT += dt;
    if (game.dirty && saveT > 2) { saveT = 0; checkpoint(); }
    const frozen = game.stop > 0 && !live, sdt = frozen ? dt * 0.15 : (game.slow > 0 && !live ? dt * game.slowScale : dt) * (QUICK ? 1 : speed);
    view.aimLook = input.mouse.on && prefs.mouseAim && input.device === 'keys' ? [((input.mouse.x / view.cw) - 0.5) * 3, ((input.mouse.y / view.ch) - 0.5) * 2] : null;
    const aim = !!view.aimLook && screen === 'play';
    if ($('reticle').hidden === aim) { $('reticle').hidden = !aim; document.body.classList.toggle('aim', aim); }
    if (aim) $('reticle').style.translate = `${input.mouse.x}px ${input.mouse.y}px`;
    view.draw(game, sdt, dt);
    hud.update(game, view, dt, netLabel());
    hud.data('online', link.status === 'live' ? 1 : 0); hud.data('shared', live ? 1 : 0);
    sound.intensity(intensity(game));
    const song = songFor(game); if (song !== sound.want) sound.music(song);
    if (game.over && game.wonT > (QUICK ? 1.5 : 4.5) && screen === 'play') { if (QUICK) finish(); else ending(); }
    return;
  }
  if ((screen === 'chart' || screen === 'talk') && live) {
    // the tide does not wait
    acc += dt; let n = 0;
    while (acc >= STEP && n++ < 5) { game.update(STEP, noInput()); acc -= STEP; }
    if (n >= 5) acc = 0;
    link.update(dt); handle(game.events.splice(0));
    if (game.p.st === 'down' || game.p.st === 'dead' || (game.activeEnc && screen === 'talk')) { talk = null; show('play'); }
  } else if (screen === 'chart' || screen === 'talk') link.update(dt);
  if (screen === 'talk' && talk) { talk.t += dt; talk.at = (talk.at || 0) + dt; if (talk.at > 0.12) { talk.at = 0; drawArt($('talkart'), talk.lines[talk.i].art, talk.t); } }
  if (screen === 'chart' && chartTab === 'map') { mapT += dt; if (mapT > 0.2) { mapT = 0; drawMap(game, clock); } }
  if (screen === 'cards' && cards) {
    cards.t += dt;
    if (cards.t > cards.each) nextCard();
    if (screen === 'cards' && !view.override) return; // opaque card over a frozen world
  }
  if (screen === 'paused' || ((screen === 'chart' || screen === 'talk') && !live)) { if (dirtyDraw) { dirtyDraw = false; view.draw(game, 0, 0); } return; }
  if (screen === 'title' || screen === 'cards' || screen === 'results') { game.time += dt; game.p.stT += dt; }
  view.draw(game, dt, dt);
}
let pilotHold = 0, dirtyDraw = false;

function resize() { view.resize(innerWidth, innerHeight); dirtyDraw = true; }

// ------------------------------------------------------------------ wiring
function openDlg(id) {
  if (id === 'dlg-settings') buildSettings(prefs, input, applyPrefs); else buildHelp(label);
  $(id).showModal(); $(id).querySelector('.scroll').scrollTop = 0;
}
function menuMove(d) {
  const root = document.querySelector('dialog[open]') || $(SCREENS[screen]?.at(-1) || 'title');
  const bs = [...root.querySelectorAll('button, input, select')].filter(b => !b.disabled && b.getClientRects().length);
  if (!bs.length) return;
  const i = bs.indexOf(document.activeElement);
  bs[(i + d + bs.length) % bs.length].focus();
  sound.play('uiMove', 0.6);
}
function back() {
  const dlg = document.querySelector('dialog[open]');
  if (dlg) return dlg.close();
  if (screen === 'paused') resume(); else if (screen === 'chart') closeChart(); else if (screen === 'talk') closeTalk(); else if (screen === 'cards') endCards();
}
function bind() {
  const on = (id, fn, snd = 'uiOk') => $(id).addEventListener('click', e => { if (snd) sound.play(snd, 0.6); fn(e); });
  on('play', () => start('live')); on('solo', () => start('solo'));
  on('again-new', () => {
    const b = $('again-new');
    if (!b.dataset.sure && !(progress.data.bosses & 4)) { b.dataset.sure = 1; b.querySelector('small').textContent = 'Press again to confirm'; setTimeout(() => { delete b.dataset.sure; b.querySelector('small').textContent = 'Keep upgrades'; }, 4000); return; }
    delete b.dataset.sure; b.querySelector('small').textContent = 'Keep upgrades'; start('live', true);
  });
  on('help', () => openDlg('dlg-help')); on('help2', () => openDlg('dlg-help'));
  on('settings', () => openDlg('dlg-settings')); on('settings2', () => openDlg('dlg-settings'));
  on('pause', pause, null); on('resume', resume, null);
  on('mapbtn', () => openChart('map'), null); on('openchart', () => openChart('map'), null); on('chartclose', closeChart, null);
  on('regroup', () => { if (link.regroup()) sound.play('rest', 0.5); }, null);
  on('prompt', e => { e.currentTarget.blur(); if (screen === 'play') { game.use(); handle(game.events.splice(0)); } }, null);
  for (const b of document.querySelectorAll('.tabs button')) b.onclick = () => { chartTab = b.dataset.tab; buildChart(game, chartTab, chartAct); sound.play('uiMove', 0.8); };
  on('unstuck', () => {
    const g = game; let best = null, bd = 1e9;
    for (const p of world.pads) if (g.R.prog.pads & (1 << p.id)) { const d = Math.hypot(p.x - g.p.x, p.z - g.p.z); if (d < bd) { bd = d; best = p; } }
    g.checkpoint = best ? { x: best.x, z: best.z + 1 } : { ...world.start };
    g.respawn(); resume();
  });
  on('quit', finish);
  on('again', () => { if (performance.now() - resultsAt > 500) start(mode, $('results').dataset.won === '1'); });
  on('home', () => { if (performance.now() - resultsAt > 500) toTitle(); }, 'uiBack');
  on('talknext', nextTalk, null);
  $('talk').addEventListener('click', e => { if (e.target === $('talk')) nextTalk(); });
  on('skip', e => { e.stopPropagation(); endCards(); }, 'uiBack');
  $('cards').addEventListener('click', () => { if (cards && cards.t > 0.3) nextCard(); });
  for (const d of document.querySelectorAll('dialog.dlg')) {
    d.querySelector('[data-close]').onclick = () => { sound.play('uiBack', 0.6); d.close(); };
    d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
    d.addEventListener('cancel', e => { if (input.capture) { e.preventDefault(); } });
    d.addEventListener('close', () => { input.capture = null; });
  }
  document.addEventListener('mouseover', e => { if (e.target.closest?.('.menu button') && screen !== 'play') sound.play('uiMove', 0.35); });

  input.onDevice = () => { syncTouch(); paintKeys(); };
  input.onAction = (a, e) => {
    if (screen === 'play') {
      if (a === 'pause') pause(); else if (a === 'map') openChart('map'); else if (a === 'regroup') { if (link.mirror && !game.activeEnc) link.regroup(); }
      return;
    }
    if (!e) return;
    if (screen === 'chart' && (a === 'pause' || a === 'map')) { e.preventDefault(); closeChart(); }
    else if (screen === 'paused' && a === 'pause') { e.preventDefault(); resume(); }
    else if (screen === 'talk' && (a === 'pause')) closeTalk();
    else if (screen === 'talk' && (a === 'use' || a === 'dash' || a === 'slash')) { e.preventDefault(); nextTalk(); }
    else if (screen === 'cards') { if (a === 'pause') endCards(); else if ((a === 'use' || a === 'dash' || a === 'slash') && cards?.t > 0.3) { e.preventDefault(); nextCard(); } }
  };
  addEventListener('keydown', e => {
    if (screen === 'play' || input.capture) return;
    if ((e.code === 'ArrowDown' || e.code === 'ArrowUp') && !(e.target instanceof HTMLSelectElement) && !(e.target instanceof HTMLInputElement && e.target.type !== 'range')) {
      if (document.querySelector('#labs-panel[open]')) return;
      e.preventDefault(); menuMove(e.code === 'ArrowDown' ? 1 : -1);
    }
  });
  input.onPadMenu = i => {
    if (i === 12) menuMove(-1); else if (i === 13) menuMove(1);
    else if (i === 14 || i === 15) {
      const a = document.activeElement;
      if (a instanceof HTMLInputElement && a.type === 'range') { a.stepUp(i === 15 ? 1 : -1); a.dispatchEvent(new Event('input')); }
      else if (a instanceof HTMLSelectElement) { a.selectedIndex = clamp(a.selectedIndex + (i === 15 ? 1 : -1), 0, a.options.length - 1); a.dispatchEvent(new Event('change')); }
      else if (screen === 'chart') { const t = ['map', 'forge', 'mem']; chartTab = t[(t.indexOf(chartTab) + (i === 15 ? 1 : 2)) % 3]; buildChart(game, chartTab, chartAct); $('tab-' + chartTab).focus(); }
      else menuMove(i === 15 ? 1 : -1);
    }
    else if (i === 0) { if (screen === 'cards') nextCard(); else if (screen === 'talk') nextTalk(); else if (document.activeElement instanceof HTMLButtonElement) document.activeElement.click(); else menuMove(1); }
    else if (i === 1 || i === 9 || (i === 8 && screen === 'chart')) back();
  };
  const suspend = () => { input.clear(); if (screen === 'play') pause(); else if ((screen === 'chart' || screen === 'talk') && game) { if (chartFrom === 'play' || screen === 'talk') { talk = null; screen = 'play'; pause(); } } };
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); else last = performance.now(); });
  addEventListener('pagehide', suspend);
  addEventListener('pageshow', () => { last = performance.now(); });
  addEventListener('resize', resize);
}

function fail(msg) { document.body.dataset.screen = 'error'; $('bootmsg').textContent = msg; }

async function boot() {
  await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
  try { view = new View($('scene'), { quality: qualityName(), preserve: TRAILER }); }
  catch (e) { console.warn(e); return fail(/WebGL/.test(e.message) ? 'Princess Flickerbeams needs WebGL 2. Try a current browser with hardware acceleration turned on.' : `The picture failed to start: ${e.message}`); }
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); if (game && runs) checkpoint(); game = null; for (const s of document.querySelectorAll('.screen, #hud, #touch, #talk')) s.hidden = true; fail('The picture was lost. Reload to carry on from your last waylamp.'); });
  resize();
  input = new Input($('game'), prefs);
  input.bindTouch($('touch'), $('stick'));
  hud = new Hud(label);
  sound = new Sound({ muted: prefs.muted || TRAILER, music: prefs.music, sfx: prefs.sfx });
  applyPrefs();
  if (TRAILER) {
    const { install } = await import('./trailer.js');
    addEventListener('resize', resize);
    document.body.dataset.screen = 'trailer';
    await install({ view, hud, show, setGame: g => { game = g; }, handle: (g, ev) => { view.handle(g, ev); hud.handle(g, ev); } });
    return;
  }
  link = new Link({
    look: l => { view.look = l; },
    beforeShare: () => { if (echo) { echo.detach(); echo = null; } },
    shared: (onNow, guest) => {
      if (onNow) { if (guest) hud.toast('Visiting another tide', 'Their crossing, your filament. Your own progress is kept safe.', '#c78cff'); }
      else { syncEcho(); view.seenAtk.clear(); }
    },
    peer: (b, joined) => { if (game && screen !== 'title') hud.toast(joined ? `${b.name} tuned in` : `${b.name} faded out`, '', '#c78cff'); },
  });
  bind();
  try {
    const mod = await import('../../progress.js');
    const real = mod.createProgress('flickerbeams', { initial: blankSave(), valid: validSave, legacy: () => null });
    // the accelerated test run never touches a real record
    progress = QUICK ? { data: blankSave(), checkpoint() {}, finish() {}, menu() {}, hold() {}, start: () => real.hold(), mount: real.mount } : real;
  } catch { /* memory only */ }
  toTitle();
  last = performance.now();
  requestAnimationFrame(frame);
  setTimeout(() => { sound.prepare(); sound.request('title'); sound.request('cradle'); }, 200);
  // warm the models while the title idles
  const warm = ['p0', 'p1', 'mite', 'warden', 'eye', 'bulwark', 'buoy', 'lancer', 'heron', 'harbour', 'reel', 'queen'];
  const idle = () => { const n = warm.shift(); if (n && game) { view.def(n); setTimeout(idle, 150); } };
  setTimeout(idle, 600);
  let got = false;
  progress.mount?.({
    hosts: [$('host'), $('host2')], boards: { 'radiance-v1': 'Radiance in one session' }, describe, formatScore: fmt,
    apply: () => { if (screen === 'title') paintTitle(); },
    ready: client => { got = true; link.setClient(client); },
  });
  const watch = setInterval(() => { if (got) clearInterval(watch); else if (document.querySelector('.labs-offline') || !progress.mount) { clearInterval(watch); link.unavailable(); } }, 300);
  if (DEBUG) window.FB = { get game() { return game; }, get screen() { return screen; }, get echo() { return echo; }, view, link, input, hud, prefs, sound, T, F, start, world, setPilot: on => { pilot = on ? new Pilot() : null; if (pilot) pilot.zoom = true; } };
}
boot();
