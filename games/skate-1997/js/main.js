// Entry point: screens, the frame loop and the glue between systems.
import { createProgress, lifecycle, read, storage } from '../../progress.js';
import { View } from './view.js';
import { Game } from './game.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { Hud, $ } from './hud.js';
import { Audio, STATIONS } from './audio.js';
import { Cinema, heroCam } from './cinema.js';
import { Net } from './net.js';
import { Autoplay } from './pilot.js';
import { MISSIONS, SHOP, CAST } from './missions.js';
import { DECKS } from './gfx/board.js';
import { LOOKS } from './gfx/looks.js';
import { QUALITY } from './gfx/render.js';
import { HERO } from './city.js';
import { T, F } from './tuning.js';
import * as L from './rules.js';
import { fmt, clamp } from './util.js';

const Q = new URLSearchParams(location.search);
const TRAILER = Q.has('trailer'), QUICK = Q.has('quick');
const PREF_KEY = 'skate-1997.prefs-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const prefs = Object.assign({ quality: 'auto', music: 0.6, sfx: 0.8, muted: false, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0 : 1, ui: 1, rumble: true, captions: false, online: true, autoPush: false, balance: true, soft: false, toggleBoost: false, speed: 1, camDist: 1, station: 0, keys: {}, seenIntro: false }, read(PREF_KEY) || {});
const savePrefs = () => { if (!TRAILER) storage.set(PREF_KEY, JSON.stringify(prefs)); };

const progress = createProgress('skate-1997', { initial: { ...L.SAVE0 }, valid: L.validSave, legacy: () => null });
let save = { ...progress.data };

let view, game, hud, input, audio, cine, net, screen = 'loading', runs = 0;
const app = window.__skate = { get game() { return game; }, get view() { return view; }, get screen() { return screen; }, get net() { return net; } };

function setScreen(s) {
  screen = s; document.body.dataset.screen = s;
  $('title').hidden = s !== 'title'; $('pausemenu').hidden = s !== 'paused'; $('results').hidden = s !== 'results';
  $('hud').hidden = !(s === 'play' || s === 'paused');
  $('touch').hidden = !(s === 'play' && input.device === 'touch');
  input.enabled = s === 'play'; input.clear();
  if (game) game.player.clearInput();
  if (s !== 'play') { hud.clearTags(); audio.quiet(); }
  audio.setMuffled(s === 'paused');
}

function pickQuality() {
  const q = Q.get('q') || prefs.quality;
  if (QUALITY[q]) return q;
  if (QUICK) return 'min';
  if (TRAILER) return 'high';
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return null;
    const ext = gl.getExtension('WEBGL_debug_renderer_info'), name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return 'min';
    if (matchMedia('(pointer: coarse)').matches) return /iPhone|iPad|Macintosh/.test(navigator.userAgent) ? 'medium' : 'low';
    if (/Intel|Mali|Adreno/i.test(name)) return 'medium';
  } catch { return null; }
  return 'high';
}

function fatal(msg) { document.body.dataset.screen = 'error'; $('error').hidden = false; if (msg) $('errmsg').textContent = msg; }

async function boot() {
  const q = pickQuality();
  if (!q) return fatal('Six O\'Clock Menace needs WebGL 2. Try another browser or turn on hardware acceleration.');
  try { await Promise.race([Promise.all(['20px Anton', '700 20px "Archivo Narrow"', '500 20px "Archivo Narrow"', '20px "Permanent Marker"', '20px VT323'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 2500))]); } catch { /* fallback fonts */ }
  await new Promise(r => setTimeout(r, 30));
  try { view = new View($('scene'), q); } catch (e) { console.error(e); return fatal('The renderer could not start: ' + e.message); }
  input = new Input(prefs.keys, onAction);
  hud = new Hud(input);
  audio = TRAILER ? silentAudio() : new Audio(prefs);
  audio.onCaption = t => hud.caption(t);
  cine = new Cinema(view, hud, audio);
  net = new Net();
  input.bindTouch($('touch'));
  input.onDevice = d => { document.body.classList.toggle('touch', d === 'touch'); $('touch').hidden = !(screen === 'play' && d === 'touch'); };
  document.body.classList.toggle('touch', input.device === 'touch');
  applyPrefs();
  resize(); addEventListener('resize', resize);
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); fatal('The graphics context was lost. Reload the page to keep skating.'); });
  if (TRAILER) { const { startTrailer } = await import('./trailer.js'); document.body.dataset.screen = 'trailer'; startTrailer({ view, hud, cine, audio, app }); return; }
  bindUi();
  if (Q.has('debug')) buildDebug();
  toTitle();
  progress.mount({
    hosts: [$('panelhost'), $('panelhost2')], boards: { [L.BOARD]: '2-Minute Session' }, describe: L.describeSave,
    apply: d => { save = { ...d }; if (game.mode === 'attract') { game.save = { ...d }; view.setLook(save.look, save.deck); } if (screen === 'title') refreshTitle(); },
    ready: client => net.attach(client),
  });
  lifecycle(() => { if (screen === 'play') pause(); else if (screen === 'cine') net.stop(); persist(); }, () => { last = performance.now(); });
  requestAnimationFrame(loop);
}
function silentAudio() { const log = []; return { log, play: (n, g = 1, r = 1) => log.push({ n, g, r }), setMusic() {}, setMuffled() {}, quiet() {}, applyPrefs() {}, event() {}, update() {}, setStation: () => STATIONS[0] }; }

function resize() { view.resize(innerWidth, innerHeight, devicePixelRatio || 1); }

function applyPrefs() {
  Object.assign(view.settings, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion });
  view.cam.zoom = prefs.camDist;
  document.documentElement.style.setProperty('--ui', prefs.ui);
  document.body.classList.toggle('calm', prefs.motion === 0);
  hud.captions = prefs.captions; if (!prefs.captions) hud.txt('caption', '');
  input.toggleBoost = prefs.toggleBoost; input.rumble = prefs.rumble;
  audio.applyPrefs();
  const s = $('sound'); s.setAttribute('aria-pressed', String(!prefs.muted)); s.setAttribute('aria-label', prefs.muted ? 'Unmute sound' : 'Mute sound');
  if (game) Object.assign(game.player.assist, assist());
}
const assist = () => ({ balance: prefs.balance, autoPush: prefs.autoPush, soft: prefs.soft, noBail: prefs.soft });

function persist(force) {
  if (!game || (game.mode === 'attract' && force !== true) || QUICK) return;
  save = { ...game.save }; game.dirty = false; game.saveT = 0;
  if (L.validSave(save)) progress.checkpoint(save);
}

// ---------- flow ----------
function newGame(o) {
  cine.stop(true); net.stop(); pending = null; hitStop = slowMo = 0;
  const low = view.low;
  game = new Game({ seed: QUICK ? 7 : (Date.now() & 0xffff) + 1, save, assist: assist(), traffic: low ? 12 : 20, crowd: low ? 12 : 22, quick: QUICK, ...o });
  view.bind(game); view.override = null; view.heroState = null; view.hideMarks = view.hideCrowd = view.hideTraffic = false; view.camHint = null;
  hud.reset(game); hud.heroName = SHOP.looks[game.save.look].name;
  return game;
}

function toTitle() {
  persist();
  newGame({ mode: 'attract', bots: 0, traffic: 0, crowd: 0, events: false });
  progress.menu();
  titleScene();
  setScreen('title'); refreshTitle(); audio.setMusic('menu');
}
let titleT = 0;
function titleScene() {
  // The frame from the bulletin, alive: traffic rolls past behind the hero.
  view.setMood('overcast', true); view.hideMarks = true; view.forceGreen = true;
  const st = view.heroState = { x: HERO.skater.x, y: 0, z: HERO.skater.z, yaw: -Math.PI / 2, speed: 6, mode: 'ride', hero: 1, steer: 0 };
  view.hero.first = true;
  view.override = (C, dt) => {
    titleT += dt * (prefs.motion ? 1 : 0.2);
    st.z = HERO.skater.z + Math.sin(titleT * 0.9) * 0.12; st.x = HERO.skater.x + Math.sin(titleT * 0.5) * 0.25;
    heroCam(C, -0.3 + Math.sin(titleT * 0.3) * 0.02, titleT, 1.5);
    if (C.aspect > 1.2) C.rotateY(0.13); // leave room for the menu
    else if (C.aspect < 1) { C.fov = 52; C.updateProjectionMatrix(); C.rotateX(-0.2); }
    const f = view.R.fx; f.dof = 6; f.focus = 5.4; f.focusRange = 1.5; f.focusFall = 25; f.tape = 0.25;
  };
  view.shadowAt = view.cam3.position.clone().set(HERO.skater.x + 10, 0, 0);
}
function clearTitleScene() { view.override = null; view.heroState = null; view.hideMarks = view.forceGreen = false; view.shadowAt = null; Object.assign(view.R.fx, { dof: 0, tape: 0 }); }

function refreshTitle() {
  const b = $('play'); b.replaceChildren(save.done ? 'Continue' : 'Play');
  if (save.done) { const s = document.createElement('small'); s.textContent = save.done < L.N_MISSIONS ? `Next: ${MISSIONS[save.done].title}` : 'Free skate'; b.append(s); }
  $('progressline').textContent = save.done || save.best || save.cash ? `${save.done}/${L.N_MISSIONS} stories · $${fmt(save.cash)} · ${L.popcount(save.tapes)}/${L.N_TAPES} tapes${save.best ? ` · best session ${fmt(save.best)}` : ''}` : 'Live city: skate with up to seven others, or solo.';
}

function startFree() {
  clearTitleScene(); runs++; document.body.dataset.runs = runs;
  progress.hold();
  const nm = MISSIONS[save.done];
  newGame({ mode: 'free', start: save.done && nm ? { x: nm.start.x, z: nm.start.z, yaw: nm.start.yaw } : undefined, firstEventMs: QUICK ? 4000 : 50000 });
  view.setMood(save.done >= 6 ? 'golden' : 'overcast', true);
  if (QUICK) { game.pilot = new Autoplay(game); }
  const go = () => {
    enterPlay();
    if (!save.done) startStory(0);
    else { hud.banner('Port Hunter', nm ? `Next up: ${nm.title}` : 'The city is yours'); hud.radio(STATIONS[audio.station] || STATIONS[0]); }
  };
  if ((Q.has('intro') || (!prefs.seenIntro && !save.done)) && !QUICK) { prefs.seenIntro = true; savePrefs(); playCine(done => cine.intro(done), go, 'off'); }
  else go();
}
function startSession() {
  clearTitleScene(); runs++; document.body.dataset.runs = runs;
  newGame({ mode: 'session', bots: 2, events: false, sessionSec: QUICK ? 8 : undefined, traffic: 8, crowd: 8 });
  view.setMood('golden', true);
  if (QUICK) { game.pilot = new Autoplay(game); game.pilot.free = { x: -128, z: 36, r: 14 }; }
  progress.start(L.BOARD);
  enterPlay();
  hud.banner('Session', 'Two minutes. Biggest score wins.'); audio.play('go');
}
function enterPlay() {
  setScreen('play'); audio.setMusic('radio');
  if (game.mode === 'free' && prefs.online && !Q.has('solo')) net.start(game);
  last = performance.now();
  hud.update(game, 0, view, net);
}
function playCine(fn, done, music) {
  setScreen('cine'); if (music) audio.setMusic(music);
  fn(() => { setScreen('play'); audio.setMusic('radio'); last = performance.now(); done?.(); });
}

function startStory(i, skipTalk, cp = 0) {
  const m = MISSIONS[i];
  const go = () => {
    game.startMission(i, cp); view.setMood(m.mood, true); flush();
    hud.banner(m.title, m.blurb); audio.play('go', 0.7);
    if (QUICK) game.pilot = new Autoplay(game);
  };
  if (skipTalk || QUICK) return go();
  view.setMood(m.mood);
  playCine(done => cine.talk(m.intro, { x: m.at.x, z: m.at.z, yaw: m.start.yaw, title: m.title, sub: `Story ${MISSIONS.indexOf(m) + 1} of ${MISSIONS.length}` }, done), go);
}

function pause() {
  if (screen !== 'play') return;
  persist(); net.stop();
  const m = !!game.mission, free = game.mode === 'free';
  $('p-retry').hidden = $('p-quitm').hidden = !m; $('p-retry').textContent = 'Restart story';
  if (!free) { $('p-retry').hidden = false; $('p-retry').textContent = 'Restart session'; }
  $('p-shop').hidden = !free || m; $('p-log').hidden = !free; $('p-stuck').hidden = !free;
  setScreen('paused'); $('resume').focus({ preventScroll: true });
}
function resume() { closeDialogs(); enterPlay(); }

let pending = null; // delayed follow-up after a card
function after(sec, fn) { pending = { t: sec, fn }; }

function showResults(o) {
  net.stop(); persist();
  const card = $('results').firstElementChild; card.classList.toggle('bad', !!o.bad);
  $('rkicker').textContent = o.kicker; $('rtitle').textContent = o.title; $('rbig').textContent = o.big || ''; $('rtext').textContent = o.text || '';
  $('rstats').replaceChildren(...(o.stats || []).flatMap(([k, v]) => { const a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = v; return [a, b]; }));
  $('results').dataset.score = o.score ?? '';
  const btn = (id, label, fn) => { const b = $(id); b.hidden = !fn; if (fn) { b.textContent = label; b.onclick = () => { audio.play('click'); fn(); }; } };
  btn('again', o.againLabel || 'Retry', o.again); btn('continue', 'Keep skating', o.cont); btn('home', 'Title', o.home);
  const lb = $('labs-results'); if (lb) lb.hidden = !o.board;
  setScreen('results'); $('bigcard').hidden = true;
  ($('again').hidden ? $('continue') : $('again')).focus({ preventScroll: true });
  if (o.count) { const t0 = performance.now(), el = $('rbig'); const step = now => { const u = clamp((now - t0) / 800, 0, 1); el.textContent = fmt(o.count * (1 - (1 - u) ** 3)); if (u < 1 && screen === 'results') requestAnimationFrame(step); else el.textContent = fmt(o.count); }; requestAnimationFrame(step); }
}

// ---------- events ----------
let hitStop = 0, slowMo = 0, slowCool = 0;
function flush() {
  const evs = game.events; if (!evs.length) return;
  const list = evs.splice(0);
  for (const e of list) {
    view.handle(e);
    if (game.mode === 'attract') continue;
    hud.event(e, game); audio.event(e, game); net.onGameEvent(e);
    react(e);
  }
}
function rumble(ms) { if (prefs.rumble && input.device === 'touch' && navigator.vibrate) try { navigator.vibrate(ms); } catch { /* unsupported */ } }
function react(e) {
  const canSlow = F.slowMo && prefs.motion > 0 && slowCool <= 0;
  switch (e.type) {
    case 'crash': case 'tackled': if (F.hitStop) hitStop = T.hitStopSec * 1.5; rumble(120); break;
    case 'bail': rumble(80); break;
    case 'smash': if (F.hitStop) hitStop = T.hitStopSec * 0.6; rumble(30); break;
    case 'land': if (e.impact > 11) rumble(40); break;
    case 'launch': if (canSlow && e.power > 9.5) { slowMo = T.slowMoSec; slowCool = 6; } break;
    case 'offer': startStory(MISSIONS.indexOf(e.m)); break;
    case 'shop': openShop(); break;
    case 'photo': if (!QUICK) playCine(done => cine.photo(e.spot, done), () => { if (hud.pendingToast) { hud.toast(hud.pendingToast); hud.pendingToast = null; } persist(); }); break;
    case 'passed': {
      persist(); rumble(200);
      const m = e.m;
      after(QUICK ? 0.3 : 3.4, () => {
        const fin = () => {
          if (e.i === MISSIONS.length - 1 && e.first) playCine(done => cine.ending(done), () => { view.setMood('golden', true); hud.banner('Prime Time unlocked', 'New deck and outfit in the Skate Shop'); });
          else { const nm = game.nextMission; if (nm) hud.pager(nm.giver, PAGES[nm.id] || nm.blurb); }
        };
        if (QUICK) return;
        playCine(done => cine.talk(m.outro, { x: game.player.x, z: game.player.z, yaw: game.player.yaw }, done), fin);
      });
      break;
    }
    case 'failed':
      after(QUICK ? 0.2 : 1.2, () => showResults({ bad: true, kicker: e.m.title, title: 'Story spiked', text: e.why, againLabel: e.cp ? 'Retry from checkpoint' : 'Retry',
        again: () => { enterPlay(); startStory(e.i, true, e.cp); }, cont: () => { game.place(e.m.start.x, e.m.start.z, e.m.start.yaw); enterPlay(); } }));
      break;
    case 'sessionEnd': {
      const p = game.player, s = p.stats;
      save = { ...game.save };
      if (!QUICK) progress.finish(e.score, L.validSave(save) ? save : undefined);
      hud.card(e.best ? 'New best!' : 'Time!', fmt(e.score), '', '', 2);
      after(QUICK ? 0.3 : 2.2, () => showResults({ kicker: '2-Minute Session', title: e.best ? 'New best!' : rank(e.score), big: fmt(e.score), count: e.score, score: e.score, board: true,
        stats: [['Best combo', fmt(p.best)], ['Combos landed', s.combos], ['Tricks', s.tricks], ['Grind distance', Math.round(s.grindM) + ' m'], ['Bails', s.bails], ['Personal best', fmt(save.best)]],
        againLabel: 'Go again', again: startSession, home: toTitle }));
      break;
    }
    case 'tape': case 'gap': case 'buy': case 'equip': persist(); if (e.type === 'equip') hud.heroName = SHOP.looks[game.save.look].name; break;
  }
}
const rank = s => s > 60000 ? 'Front page' : s > 30000 ? 'Prime time' : s > 12000 ? 'Local news' : s > 4000 ? 'Community board' : 'Blooper reel';
const PAGES = { drive: 'Need a favour. Come by Macka\'s. -Mo', signs: 'Council did something cooked. Meet at The Yard.', seized: 'Bad news. Come to the studio. Now.', ratings: 'Town Hall steps. We\'re going live.', live: 'It\'s happening. Pacific Bowl. Hurry.' };

// ---------- input actions ----------
function onAction(a) {
  if (screen === 'cine') {
    if (a === 'pause') { cine.stop(); return true; }
    if (a === 'jump' || a === 'act') { if (cine.cur?.kind === 'talk') cine.skip(); else if (cine.cur?.kind === 'photo') cine.stop(); return true; }
    return false;
  }
  if (screen === 'paused') { if (a === 'pause') { resume(); return true; } return false; }
  if (screen !== 'play') return false;
  switch (a) {
    case 'pause': pause(); return true;
    case 'map': openMap(); return true;
    case 'radio': hud.radio(audio.setStation(audio.station + 1)); savePrefs(); return true;
    case 'join': if (!$('joinbtn').hidden && game.joinEvent()) { flush(); audio.play('whoosh'); } return true;
  }
  if (a.startsWith('emote')) { const i = +a.slice(5); if (net.emit(L.EV.emote, i)) hud.toast(`You: ${L.EMOTES[i]}`); else { const b = game.bots[0]; if (b) { b.say = L.EMOTES[(i + 1) % 6]; b.sayT = 2; } hud.toast(`You: ${L.EMOTES[i]}`); } return true; }
  return false;
}

// ---------- dialogs ----------
function openDlg(id) { const d = $(id); if (screen === 'play') { fromPlay = true; pause(); $('pausemenu').hidden = true; } if (!d.open) d.showModal(); }
let fromPlay = false;
function closeDialogs() { fromPlay = false; for (const d of document.querySelectorAll('dialog.dlg[open]')) d.close(); }

function openMap() {
  openDlg('d-map'); hud.drawBig($('bigmap'), game);
  const tr = $('travel'); tr.replaceChildren();
  if (game.mode === 'free' && !game.mission && !game.heat.stars) {
    const spots = ['shop', 'yard', 'park', 'bowl', 'wharf', 'lookout', 'beach'];
    const add = (label, x, z, yaw) => { const b = document.createElement('button'); b.textContent = '➜ ' + label; b.onclick = () => { game.place(x, z, yaw); game.populate(); game.waypoint = null; closeDialogs(); enterPlay(); flush(); }; tr.append(b); };
    const nm = game.nextMission; if (nm) add('Next story', nm.start.x, nm.start.z, nm.start.yaw);
    for (const k of spots) { const s = game.city.spots[k]; add(s.label, s.x, s.z, s.yaw); }
  }
}
let shopTab = 'deck';
function openShop() {
  openDlg('d-shop'); drawShop();
  const p = game.player;
  let a = 0.6;
  const base = p.yaw;
  view.override = (C, dt) => { a += dt * 0.5; const wide = C.aspect > 1, ang = base - 1.2 + Math.sin(a) * 0.9; let r = 3.6; r = Math.max(1.2, r * game.world.cast(p.x, p.y + 1.3, p.z, p.x + Math.sin(ang) * r, p.y + 1.3, p.z + Math.cos(ang) * r, 0.2, false)); C.position.set(p.x + Math.sin(ang) * r, p.y + 1.3, p.z + Math.cos(ang) * r); C.up.set(0, 1, 0); C.lookAt(p.x, p.y + (wide ? 0.95 : 0.2), p.z); if (wide) C.rotateY(-0.28); C.fov = 45; C.updateProjectionMatrix(); };
  view.R.fx.dof = 0; view.hideMarks = true; view.heroState = null; shopOpen = true;
}
let shopOpen = false;
function closeShop() { if (!shopOpen) return; shopOpen = false; persist(true); if (game.mode === 'attract') titleScene(); else { view.override = null; view.hideMarks = false; } }
function drawShop() {
  $('shopcash').textContent = '$' + fmt(game.save.cash);
  for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-pressed', String(b.dataset.tab === shopTab));
  const deck = shopTab === 'deck', list = deck ? SHOP.decks : SHOP.looks, own = deck ? game.save.decks : game.save.looks;
  $('shopgrid').replaceChildren(...list.map((it, i) => {
    const b = document.createElement('button'), has = own >> i & 1, on = game.save[shopTab] === i;
    b.className = 'item' + (on ? ' on' : '') + (!has && (it.cost < 0 || it.cost > game.save.cash) ? ' poor' : '');
    b.dataset.i = i;
    const sw = document.createElement('i'); sw.className = 'sw' + (deck ? '' : ' face');
    if (deck) { const d = DECKS[i]; sw.style.background = `repeating-linear-gradient(135deg, ${d.a} 0 10px, ${d.b} 10px 16px, ${d.c} 16px 20px)`; }
    else { const l = LOOKS[i]; sw.style.background = `linear-gradient(${l.hatA || l.hair} 0 30%, ${l.skin} 30% 62%, ${l.top === 'none' ? l.burn : l.topCol} 62%)`; }
    const tx = document.createElement('div'), n = document.createElement('b'), d = document.createElement('small'), pr = document.createElement('span');
    n.textContent = it.name; d.textContent = it.desc || (i === 0 ? 'As seen on the news' : 'Crew colours'); pr.className = 'price';
    pr.textContent = on ? 'EQUIPPED' : has ? 'OWNED' : it.cost < 0 ? 'FINISH THE STORY' : '$' + it.cost;
    tx.append(n, d, pr); b.append(sw, tx);
    b.onclick = () => { if (game.buy(shopTab, i)) { audio.play('click'); if (game.mode === 'attract') { view.handle({ type: 'equip' }); persist(true); refreshTitle(); } flush(); drawShop(); $('shopgrid').children[i]?.focus({ preventScroll: true }); } else audio.play('refuse'); };
    return b;
  }));
}
function openLog() {
  openDlg('d-log');
  const body = $('logbody'); body.replaceChildren();
  MISSIONS.forEach((m, i) => {
    const row = document.createElement('div'), done = i < game.save.done, open = i <= game.save.done;
    row.className = 'story' + (open ? '' : ' locked');
    const ic = document.createElement('i'); ic.style.background = CAST[m.giver].col; ic.textContent = done ? '✓' : CAST[m.giver].tag;
    const tx = document.createElement('div'), b = document.createElement('b'), s = document.createElement('small');
    b.textContent = open ? m.title : '???'; s.textContent = open ? `${CAST[m.giver].name} · ${m.blurb}` : 'Keep skating to unlock.'; tx.append(b, s); row.append(ic, tx);
    if (open && !game.mission) { const go = document.createElement('button'); go.className = 'btn'; go.textContent = done ? 'Replay' : 'Play'; go.onclick = () => { closeDialogs(); game.heat.purge(); game.heat.clear(false); enterPlay(); startStory(i); }; row.append(go); }
    body.append(row);
  });
  const h = document.createElement('h3'); h.textContent = 'Around town'; body.append(h);
  const dl = document.createElement('dl');
  const sv = game.save;
  for (const [k, v] of [['Lost tapes', `${L.popcount(sv.tapes)} / ${L.N_TAPES}`], ['Gaps found', `${L.popcount(sv.gaps)} / ${L.N_GAPS}`], ['Photo ops', `${L.popcount(sv.photos)} / ${L.N_PHOTOS}`], ['Best combo', fmt(sv.combo)], ['Street events won', sv.wins]]) { const a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = v; dl.append(a, b); }
  dl.style.cssText = 'display:grid;grid-template-columns:1fr auto;gap:4px'; body.append(dl);
  const next = game.city.tapes.find(t => !(sv.tapes >> t.id & 1));
  if (next) { const p = document.createElement('p'); p.textContent = `Rumour of a lost tape: ${next.hint}.`; body.append(p); }
  const gl = document.createElement('p'); gl.style.opacity = 0.8; gl.textContent = 'Gaps: ' + game.city.gaps.map(g => (sv.gaps >> g.id & 1 ? '✓ ' : '') + g.name).join(' · '); body.append(gl);
}
function openHelp() {
  const rows = [['Push / brake', `${keyName(input.keys.up)} / ${keyName(input.keys.down)}`, 'Stick'], ['Steer / spin in big air', `${keyName(input.keys.left)} / ${keyName(input.keys.right)}`, 'Stick'],
    ...[['jump', 'Ollie'], ['flip', 'Flip trick'], ['grab', 'Grab (hold)'], ['boost', 'Fizz boost'], ['act', 'Action / skitch'], ['manual', 'Manual'], ['pose', 'Pose / taunt'], ['join', 'Join event'], ['radio', 'Radio'], ['map', 'Map']].map(([a, n]) => [n, keyName(input.keys[a]), { jump: 'OLLIE', flip: 'FLIP', grab: 'GRAB', boost: 'FIZZ', act: 'Yellow button', manual: 'MANUAL', pose: 'POSE', join: 'Join', radio: '♪', map: 'Tap minimap' }[a]])];
  const t = $('helptable'); t.replaceChildren();
  const hr = t.insertRow(); for (const h of ['', 'Keys', 'Touch']) { const th = document.createElement('th'); th.textContent = h; hr.append(th); }
  for (const r of rows) { const tr = t.insertRow(); for (const c of r) tr.insertCell().textContent = c; }
  openDlg('d-help');
}
function openSettings() {
  const body = $('setbody'); body.replaceChildren();
  const H = t => { const h = document.createElement('h3'); h.textContent = t; body.append(h); };
  const row = (label, el, id) => { const l = document.createElement('label'); l.className = 'set'; const s = document.createElement('span'); s.textContent = label; el.id = 'o-' + id; l.append(s, el); body.append(l); return el; };
  const chg = () => { applyPrefs(); savePrefs(); };
  const range = (k, label, min = 0, max = 1, step = 0.1) => { const e = row(label, Object.assign(document.createElement('input'), { type: 'range', min, max, step, value: prefs[k] }), k); e.oninput = () => { prefs[k] = +e.value; chg(); }; };
  const check = (k, label, inv) => { const e = row(label, Object.assign(document.createElement('input'), { type: 'checkbox', checked: inv ? !prefs[k] : !!prefs[k] }), k); e.onchange = () => { prefs[k] = inv ? !e.checked : e.checked; chg(); }; };
  const select = (k, label, opts, fn) => { const e = document.createElement('select'); for (const [v, t] of opts) e.add(new Option(t, v)); e.value = prefs[k]; row(label, e, k); e.onchange = () => { prefs[k] = e.value; chg(); fn?.(); }; };
  H('Play');
  check('online', 'Skate online with others');
  check('autoPush', 'Push automatically');
  check('balance', 'Balance assist on grinds');
  check('toggleBoost', 'Toggle boost instead of holding');
  check('soft', 'Relaxed: half damage, easier goals');
  range('speed', 'Game speed (story only)', 0.5, 1, 0.1);
  H('Sound');
  check('muted', 'Sound on', true); range('music', 'Music'); range('sfx', 'Effects'); check('captions', 'Captions and boxed subtitles');
  H('Picture');
  select('quality', 'Graphics quality', [['auto', 'Auto'], ['min', 'Minimal'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']], () => { note.hidden = false; });
  const note = document.createElement('button'); note.className = 'btn'; note.textContent = 'Reload to apply'; note.hidden = true; note.onclick = () => { persist(); location.reload(); }; body.append(note);
  range('camDist', 'Camera distance', 0.7, 1.5, 0.1); range('ui', 'HUD size', 0.8, 1.4, 0.1);
  range('shake', 'Screen shake'); range('flash', 'Flashes'); range('motion', 'Camera motion and slow-mo'); check('rumble', 'Vibration');
  H('Extras');
  const re = document.createElement('button'); re.className = 'btn'; re.id = 'o-intro'; re.textContent = 'Replay opening'; re.onclick = () => { closeDialogs(); if (game.mode !== 'attract') toTitle(); clearTitleScene(); playCine(done => cine.intro(done), () => toTitle(), 'off'); }; body.append(re);
  H('Keyboard');
  for (const [a, label] of ACTIONS) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = keyName(input.keys[a]);
    const l = document.createElement('div'); l.className = 'set'; const s = document.createElement('span'); s.textContent = label; l.append(s, b); body.append(l);
    b.onclick = () => { b.textContent = 'Press a key…'; input.capture = code => { if (code !== 'Escape' || a === 'pause') { for (const k in input.keys) if (input.keys[k] === code && k !== a) input.keys[k] = input.keys[a]; input.keys[a] = code; prefs.keys = { ...input.keys }; savePrefs(); } const y = body.scrollTop; openSettings(); body.scrollTop = y; }; };
  }
  const rs = document.createElement('button'); rs.className = 'btn'; rs.style.marginTop = '10px'; rs.textContent = 'Reset keys'; rs.onclick = () => { input.keys = { ...DEFAULT_KEYS }; prefs.keys = {}; savePrefs(); openSettings(); }; body.append(rs);
  openDlg('d-set');
}

function bindUi() {
  const on = (id, fn) => $(id).addEventListener('click', () => { audio.play('click'); fn(); });
  on('play', startFree); on('session', startSession); on('shopbtn', openShop); on('helpbtn', openHelp); on('setbtn', openSettings);
  on('resume', resume); on('quit', toTitle); on('p-map', openMap); on('p-log', openLog); on('p-shop', openShop); on('p-help', openHelp); on('p-set', openSettings);
  on('p-retry', () => { if (game.mode === 'session') return startSession(); const i = MISSIONS.indexOf(game.mission.def); enterPlay(); startStory(i, true); });
  on('p-quitm', () => { game.abandon(); resume(); });
  on('p-stuck', () => { const s = game.player.lastSafe; const sp = Object.values(game.city.spots).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0]; game.place(sp.x, sp.z, sp.yaw); resume(); });
  $('pause').onclick = pause; $('mapwrap').onclick = () => onAction('map'); $('radiobtn').onclick = () => onAction('radio'); $('joinbtn').onclick = () => onAction('join');
  $('sound').onclick = () => { prefs.muted = !prefs.muted; applyPrefs(); savePrefs(); };
  $('skip').onclick = e => { e.stopPropagation(); cine.stop(); };
  $('cine').addEventListener('click', () => { if (cine.cur && cine.cur.t > 0.4 && cine.cur.kind !== 'intro' && cine.cur.kind !== 'ending') cine.skip(); });
  for (const d of document.querySelectorAll('dialog.dlg')) {
    d.querySelector('[data-close]').onclick = () => d.close();
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
    d.addEventListener('close', () => {
      input.capture = null;
      if (d.id === 'd-shop') closeShop();
      if (fromPlay && screen === 'paused' && !document.querySelector('dialog.dlg[open]')) { fromPlay = false; enterPlay(); }
    });
  }
  for (const b of document.querySelectorAll('.tabs button')) b.onclick = () => { shopTab = b.dataset.tab; audio.play('click'); drawShop(); };
  $('bigmap').addEventListener('click', e => { if (game.mode !== 'free' || game.mission) return; const w = hud.bigToWorld($('bigmap'), e.clientX, e.clientY); game.waypoint = game.waypoint && Math.hypot(w.x - game.waypoint.x, w.z - game.waypoint.z) < 10 ? null : w; game.gpsT = 0; game.gps = null; audio.play('click'); hud.drawBig($('bigmap'), game); });
  // drag to look around
  let drag = null; const cv = $('scene');
  cv.addEventListener('pointerdown', e => { if (screen === 'play') { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); } });
  cv.addEventListener('pointermove', e => { if (drag && drag.id === e.pointerId) { view.cam.drag(e.clientX - drag.x, e.clientY - drag.y); drag.x = e.clientX; drag.y = e.clientY; } });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(t, () => (drag = null));
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') input.setDevice('touch'); }, true);
}

function buildDebug() {
  const d = $('debug'); d.hidden = false;
  for (const [obj, pre] of [[F, 'F.'], [T, '']]) for (const k in obj) {
    const l = document.createElement('label'), i = document.createElement('input'); l.append(pre + k, i);
    if (typeof obj[k] === 'boolean') { i.type = 'checkbox'; i.checked = obj[k]; i.onchange = () => (obj[k] = i.checked); } else { i.type = 'number'; i.step = 'any'; i.value = obj[k]; i.onchange = () => (obj[k] = +i.value); }
    d.append(l);
  }
}

// ---------- loop ----------
let last = performance.now(), perfT = 0, perfN = 0, skipDraw = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const raw = Math.max(0, (now - last) / 1000); last = now;
  const dt = Math.min(raw, QUICK ? 0.25 : 0.1);
  govern(raw);
  if (screen === 'cine') {
    input.poll();
    const sdt = cine.update(dt);
    if (screen === 'cine' && cine.cur) { hud.tickCine(cine.cur.t); if (cine.cur.kind === 'talk') { game.traffic.update(dt, null, null); game.traffic.events.length = 0; } net.update(dt); view.frame(sdt, dt); }
    return;
  }
  if (screen === 'play') {
    let sdt = dt * (game.mode === 'free' ? prefs.speed : 1) * (QUICK ? 2 : 1);
    slowCool -= dt;
    if (hitStop > 0) { hitStop -= dt; sdt = 0; }
    else if (slowMo > 0) { slowMo -= dt; sdt *= T.slowMoScale; }
    const inp = input.poll();
    if (screen !== 'play') return;
    if (game.update(sdt, inp)) { input.consume(); if (input.boostOn && game.player.fizz <= 0.5) input.boostOn = false; }
    net.update(dt);
    // fewer computer skaters when real ones turn up
    if (game.mode === 'free') { const want = clamp(3 - game.peers.length, 0, 3); if (game.bots.length !== want) game.setBots(want); }
    flush();
    if (pending && screen === 'play') { pending.t -= dt; if (pending.t <= 0) { const f = pending.fn; pending = null; f(); } }
    if (game.dirty && game.saveT > 20) persist();
    if (screen === 'play') { audio.update(game); view.frame(sdt, dt); hud.update(game, dt, view, net); }
    return;
  }
  input.poll();
  if (screen === 'title' || shopOpen) { if (view.low && !shopOpen && (skipDraw++ & 1)) return; view.frame(view.low && !shopOpen ? dt * 2 : dt, dt); }
  else if (skipDraw++ % 20 === 0) view.frame(0, dt);
}
// Trade resolution for a steady frame rate.
function govern(raw) {
  if (Q.has('q') || raw > 0.5 || screen !== 'play') return;
  perfT += raw; perfN++;
  if (perfT < 2.5) return;
  const avg = perfT / perfN; perfT = perfN = 0;
  const R = view.R; let d = R.dyn;
  if (avg > 1 / 40 && d > 0.6) d = Math.max(0.6, d - 0.1); else if (avg < 1 / 57 && d < 1) d = Math.min(1, d + 0.05);
  if (d !== R.dyn) { R.dyn = d; resize(); }
}
app.startStory = i => startStory(i, true);

boot().catch(e => { console.error(e); fatal('Something went wrong while loading: ' + e.message); });
