// Boot, screens, settings, persistence and the frame loop.
import { T, QUALITY } from './tuning.js';
import * as R from './realm.js';
import * as H from './hero.js';
import { CLASSES, EMOTES, heroName } from './data.js';
import { Game } from './game.js';
import { Net } from './live.js';
import { View, MOB_H } from './gfx/view.js';
import { Hud, $, el, CLASS_ICON } from './hud.js';
import { Input, BINDS, defaultKeys, keyName } from './input.js';
import { Sound } from './audio.js';
import { icon } from './icons.js';
import { createProgress } from '../../progress.js';

const params = new URLSearchParams(location.search);
const capture = params.has('trailer'), demo = params.has('demo');
const PREF = 'bloodcraft.prefs.v2';
const coarse = matchMedia('(pointer:coarse)').matches;
const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;

// ------------------------------------------------------------ settings
const settings = { quality: coarse ? 'medium' : 'high', sound: true, music: 0.7, sfx: 0.9, shake: reduced ? 0 : 0.7, flash: reduced ? 0.3 : 1, motion: !reduced, follow: true,
  sens: 1, invert: false, ui: 1, captions: false, hints: true, guide: true, assist: false, online: true, haptics: true, approach: true, keys: defaultKeys() };
const RANGE = { music: [0, 1], sfx: [0, 1], shake: [0, 1], flash: [0, 1], sens: [0.3, 2.5], ui: [0.8, 1.4] };
if (!capture) try {
  const s = JSON.parse(localStorage.getItem(PREF) || '{}') || {};
  for (const k in settings) {
    if (typeof settings[k] === 'boolean' && typeof s[k] === 'boolean') settings[k] = s[k];
    if (RANGE[k] && Number.isFinite(s[k])) settings[k] = R.clamp(s[k], ...RANGE[k]);
  }
  if (Object.hasOwn(QUALITY, s.quality)) settings.quality = s.quality;
  for (const k in BINDS) if (typeof s.keys?.[k] === 'string' && /^[A-Za-z0-9]{1,24}$/.test(s.keys[k])) settings.keys[k] = s.keys[k];
} catch { /* defaults */ }
if (Object.hasOwn(QUALITY, params.get('q') || '')) settings.quality = params.get('q');
if (capture) Object.assign(settings, { capture: true, quality: params.get('q') || 'high', shake: 0.6, flash: 0.8, guide: false, hints: false });
if (demo) Object.assign(settings, { online: false });
const savePrefs = () => { if (capture || demo) return; try { localStorage.setItem(PREF, JSON.stringify(settings)); } catch { /* memory only */ } };

// ------------------------------------------------------------ app
const app = { settings, mobH: MOB_H, screen: 'title', game: null };
const body = document.body;
const setScreen = (s) => { app.screen = s; body.dataset.screen = s; $('title').hidden = s !== 'title' && !(s === 'paused' && !app.playing); $('hud').hidden = !app.playing; };
if (coarse && !capture) body.classList.add('touch');

let roster = { last: 0, h: [] }, pick = 0;
const names = [0, 1, 2, 3].map(() => (Math.random() * 64) | 0);
const progress = capture || demo ? null : createProgress('bloodcraft', H.SAVE_FORMAT);
const loadRoster = (d) => { const r = H.migrate(d); roster = { last: r.last, h: r.h.slice() }; };
if (progress) { loadRoster(progress.data); pick = roster.h.length ? roster.last : 0; }

function save() {
  const g = app.game; if (!g || !progress || !app.playing) return;
  const enc = H.encodeHero(g.hero);
  if (!H.validHero(enc)) return;
  roster = { last: enc.c, h: [...roster.h.filter((h) => h.c !== enc.c), enc].sort((a, b) => a.c - b.c) };
  g.dirty = false; app.savedAt = g.t;
  progress.checkpoint(roster);
}

app.sound = capture ? { play() {}, event() {}, update() {}, apply() {} } : new Sound(settings);
app.net = new Net();

function onEvent(type, d) {
  const g = app.game; if (!g) return;
  app.view.event(type, d); app.hud.event(type, d); app.sound.event(type, d, g);
  app.tap?.(type, d);
  if (type === 'save') app.saveSoon = true;
  if (type === 'bossStart' || type === 'bossJoin' || (type === 'bossPhase' && !app.ranked)) { progress?.start('valdris-v1'); app.ranked = true; }
  if (type === 'bossReset') app.ranked = false;
  if (type === 'victory') {
    app.view.cheer = 3; if (!g.link.live) app.slowmo = T.slowMoSec;
    save(); const sc = Math.round(3600 - d.secs);
    app.ranked = false;
    if (progress && d.secs >= 10 && sc >= 1) { progress.finish(d.assisted ? null : sc); progress.hold(); }
  }
  if (type === 'levelUp') app.view.cheer = 1.2;
  if (type === 'died') { app.input.clear(); save(); }
  if (settings.haptics && body.classList.contains('touch') && (type === 'hurt' || type === 'kill' || type === 'levelUp')) try { navigator.vibrate?.(type === 'hurt' ? T.vibrateHitMs : T.vibrateHeavyMs); } catch { /* unsupported */ }
}

app.press = (a) => {
  const g = app.game; if (!g || app.screen !== 'play') return;
  if (a[0] === 'a' && a.length === 2) { g.closeDialog(); g.use(+a[1] - 1); return; }
  switch (a) {
    case 'pact': g.sealPact(); break;
    case 'dodge': g.dodge(); break;
    case 'flask': g.flask(); break;
    case 'target': g.tab(); break;
    case 'jump': g.jump(); break;
    case 'interact': if (g.dialog) g.confirmDialog(); else g.interact(); app.hud.slowT = 0; break;
    case 'char': case 'party': case 'map': app.hud.toggle(a); break;
    case 'recall': g.recall(); break;
  }
};
app.emote = (i) => { app.game.link.emote?.(i); app.hud.mySay = { text: EMOTES[i], t: app.game.t + 3.5 }; };

app.input = new Input($('scene'), settings, {
  active: () => app.screen === 'play' && !capture,
  touch: () => { if (!body.classList.contains('touch')) { body.classList.add('touch'); applyUi(); } },
  panelOpen: () => !!app.hud.panel || !!app.game?.dialog,
  press: app.press,
  orbit: (x, y) => app.view.orbit(x, y), zoom: (f) => app.view.zoom(f),
  confirm: () => { const g = app.game; if (g.dialog) { g.confirmDialog(); return true; } if (!g.p.alive) return g.respawn(); return false; },
  enter: (e) => { if (app.screen === 'title' && !e.target.closest?.('button,dialog')) start(); },
  escape: () => {
    if (document.querySelector('#labs-panel[open]')) return false;
    if (app.screen === 'paused') { resume(); return true; }
    if (app.screen !== 'play') return false;
    const g = app.game;
    if (app.hud.panel) app.hud.close(); else if (g.dialog) g.closeDialog(); else if (g.p.cast || g.p.recall) { g.p.cast = null; g.p.recall = 0; } else if (g.target >= 0 && !g.inCombat) g.setTarget(-1); else pause();
    return true;
  },
  click: (x, y, b, type) => {
    const g = app.game, hit = app.view.pick(x, y, type === 'touch' ? 30 : 14);
    if (app.hud.panel && type !== 'mouse') return;
    if (!hit) { if (g.dialog) g.closeDialog(); else if (b === 0 && !g.inCombat && type === 'mouse') g.setTarget(-1, true); return; }
    const { type: k, e } = hit, d = R.dist(e, g.p);
    if (k === 'mob') { g.setTarget(e.i); if (b === 2) g.use(0); }
    else if (k === 'ally') { if (g.allies().includes(e)) { g.ally = g.ally === e.id ? 0 : e.id; app.hud.slowT = 0; } else app.hud.open('party'); }
    else if (d < T.interactM + 2.5) g.interact({ type: k, o: e });
    else { app.walkTo = { type: k, o: e, t: 0 }; }
  },
});
app.input.pad($('tTab'), () => app.press('target'));
app.input.pad($('tJump'), () => app.press('jump'));
app.input.pad($('tAct'), () => app.press('interact'));

// ------------------------------------------------------------ title
function heroFor(c) { const d = roster.h.find((h) => h.c === c); return d ? H.decodeHero(d) : null; }
function drawTitle() {
  const box = $('classes');
  if (!box.children.length) CLASSES.forEach((c, i) => {
    const b = el('button', 'cls'); b.type = 'button'; b.id = 'cls' + i; b.setAttribute('role', 'radio'); b.style.setProperty('--c', c.color);
    const im = new Image(); im.src = icon(CLASS_ICON[i]); im.alt = ''; b.append(im, el('b', '', c.name), el('small'));
    b.onclick = () => { pick = i; app.sound.play('ui'); drawTitle(); preview(true); }; box.append(b);
  });
  [...box.children].forEach((b, i) => { const h = heroFor(i); b.setAttribute('aria-checked', String(i === pick)); b.lastChild.textContent = h ? `Level ${h.lvl}` : CLASSES[i].role; });
  const c = CLASSES[pick], h = heroFor(pick);
  $('classInfo').style.setProperty('--c', c.color);
  $('ciName').textContent = c.name; $('ciRole').textContent = c.role; $('ciBlurb').textContent = c.blurb;
  $('ciKit').replaceChildren(...c.abilities.map((a) => { const im = new Image(); im.src = icon(a.icon); im.alt = a.name; im.title = `${a.name}: ${a.text}`; return im; }));
  $('ciHero').textContent = heroName(pick, h ? h.name : names[pick]) + (h ? ` · Level ${h.lvl}` : '');
  $('reroll').hidden = !!h;
  if (app.view) $('play').textContent = h ? 'Continue' : 'Enter the Vale';
}
$('reroll').onclick = () => { names[pick] = (names[pick] + 1 + ((Math.random() * 62) | 0)) % 64; app.sound.play('ui'); drawTitle(); };

const STAGE = { x: 9, z: 100 };
function preview(fresh) {
  if (!app.view) return;
  const h = heroFor(pick) || H.newHero(pick, names[pick]);
  const g = app.game = new Game(h, () => {}, { seed: 5, realm: { roamers: 0 } });
  g.place(STAGE.x, STAGE.z, 2.75); app.view.bind(g); app.view.stage = true; app.view.snap = true;
  if (fresh) g.animate(['roar', 'raise', 'cross', 'raise'][pick], 1);
  stage(0);
}
function stage(dt) {
  const g = app.game, p = g.p, v = app.view, t = (app.stageT = (app.stageT || 0) + dt);
  g.t += dt; p.animT += dt;
  const wide = innerWidth > 760 || (innerHeight < 520 && innerWidth > 560), short = innerHeight < 520;
  const a = 2.75 + Math.sin(t * 0.15) * 0.3, d = wide ? 6.4 : 7.5;
  // shift the hero off-centre, away from the menu
  const off = wide ? (short ? 1.5 : -1.9) : 0, rx = Math.cos(a), rz = -Math.sin(a);
  const ty = p.y + (wide ? 1.35 : 0.1);
  v.cine = { px: p.x + Math.sin(a) * d + rx * off, py: p.y + (wide ? 1.7 : 2.2), pz: p.z + Math.cos(a) * d + rz * off, x: p.x + rx * off, y: ty, z: p.z + rz * off, fov: wide ? 42 : 55 };
}

function start() {
  if (!app.view || app.playing) return;
  const h = heroFor(pick) || H.newHero(pick, names[pick]);
  app.sound.play('quest');
  const g = new Game(h, onEvent, { seed: capture || demo ? 11 : (Math.random() * 1e9) | 0 });
  begin(g);
  progress?.hold();
  if (settings.online && !capture) app.net.start(g);
  save();
  const ob = g.objective(); if (h.lvl > 1 && ob) app.hud.toast(`Welcome back. ${ob.text}`, '', 4);
}
function begin(g) {
  app.game = g; app.playing = true; app.walkTo = null; app.ranked = false; app.savedAt = 0; app.slowmo = 0;
  g.assist = settings.assist; T.on.autoApproach = settings.approach;
  app.view.cine = null; app.view.stage = false; app.view.bind(g); app.hud.bind(g); app.input.clear();
  if (!capture && !demo) { const a = Math.random() * 6.283; g.p.x += Math.cos(a) * 1.5; g.p.z -= Math.abs(Math.sin(a)) * 1.2; app.view.snapCam(); }
  // face the first objective
  const ob = g.objective(); if (ob?.x !== undefined && g.hero.camp) { g.p.yaw = Math.atan2(ob.x - g.p.x, ob.z - g.p.z); app.view.snapCam(); }
  setScreen('play'); document.activeElement?.blur?.();
  app.hud.update(0.016);
}
app.begin = begin; app.onEvent = onEvent;
function quit() {
  save(); app.net.stop(); app.playing = false; app.hud.close(); app.input.clear();
  if ($('pause').open) $('pause').close();
  if (progress) { pick = app.game.hero.cls; progress.menu(); loadRoster(progress.data); }
  setScreen('title'); drawTitle(); preview();
}
$('play').onclick = () => start();

// ------------------------------------------------------------ pause & options
function applyUi() {
  const auto = R.clamp(Math.min(innerWidth / 1500, innerHeight / 860), 1, 1.5);
  const u = body.classList.contains('touch') ? 1 : Math.min(settings.ui * auto, Math.max(0.8, innerWidth / 900));
  const root = document.documentElement.style, room = innerWidth / u - 660;
  root.setProperty('--u', u.toFixed(3));
  body.classList.toggle('narrowboss', room < 380);
  body.classList.toggle('snug', innerWidth / u < 1000);
  root.setProperty('--bw', Math.round(room < 380 ? Math.min(520, innerWidth / u - 480) : Math.min(600, room)) + 'px');
  body.classList.toggle('lowfx', !app.view?.post);
}
function changed(k) {
  savePrefs(); app.sound.apply(); applyUi();
  if (k === 'quality' && app.view) { app.view.applyQuality(settings.quality); applyUi(); }
  if (app.game) app.game.assist = settings.assist;
  T.on.autoApproach = settings.approach;
  if (k === 'online' && app.playing) app.wantNet = true;
}
function buildOptions() {
  const box = $('opts'); box.replaceChildren();
  const row = (label, input, id) => { const l = el('label', '', label); l.htmlFor = input.id = id; box.append(el('div', 'opt', null, [l, input])); };
  const tog = (k, label) => { const b = el('button', 'ghost'); b.type = 'button'; const f = () => { b.textContent = settings[k] ? 'On' : 'Off'; b.setAttribute('aria-pressed', String(settings[k])); }; f(); b.onclick = () => { settings[k] = !settings[k]; f(); changed(k); app.sound.play('ui'); }; row(label, b, 'o-' + k); };
  const sl = (k, label) => { const i = el('input'); i.type = 'range'; [i.min, i.max] = RANGE[k]; i.step = 0.05; i.value = settings[k]; i.oninput = () => { settings[k] = +i.value; changed(k); }; row(label, i, 'o-' + k); };
  const s = el('select'); for (const [k, q] of Object.entries(QUALITY)) s.add(new Option(q.label, k)); s.value = settings.quality; s.onchange = () => { settings.quality = s.value; changed('quality'); };
  tog('online', 'Play online with others'); tog('sound', 'Sound'); sl('music', 'Music volume'); sl('sfx', 'Effects volume'); row('Graphics', s, 'o-quality');
  sl('shake', 'Screen shake'); sl('flash', 'Flashes'); tog('motion', 'Speed effects on camera'); tog('follow', 'Camera follows movement'); sl('sens', 'Camera sensitivity'); tog('invert', 'Invert camera vertical');
  sl('ui', 'Interface size'); tog('guide', 'Objective marker'); tog('hints', 'Hints'); tog('captions', 'Sound captions'); tog('approach', 'Run into range automatically'); tog('assist', 'Assisted combat (take 40% less damage; unranked)'); tog('haptics', 'Vibration');
  const K = (a) => `<kbd>${keyName(settings.keys[a])}</kbd>`;
  $('helpText').innerHTML = `<p><b>Move</b> with ${K('forward')}${K('left')}${K('back')}${K('right')} or the left stick. Drag to turn the camera; scroll or pinch to zoom. ${K('autorun')} toggles auto-run. Out of combat your stride quickens.</p>
  <p><b>Fight</b> by pressing ${K('target')} or clicking a foe, then ${K('a1')}–${K('a5')}. Basic attacks gather <b>essence</b>; finishers spend it. Some rites cost your own <b>health</b>.</p>
  <p><b>Survive</b> by leaving red ground. ${K('dodge')} sidesteps through danger and ${K('flask')} heals. A gold cast bar can be interrupted.</p>
  <p><b>Threat</b> decides whom a foe attacks. Bloodwardens hold it; others should let them.</p>
  <p><b>Quests</b> come from characters marked <b>!</b>. Press ${K('interact')} to talk or gather. ${K('map')} opens the map and waystone travel; ${K('recall')} recalls you home.</p>
  <p><b>Gear</b> drops from foes. In ${K('char')} spend ichor to infuse it with Thirst, Fury or Vigour.</p>
  <p><b>Party</b> up in ${K('party')} with players or companions, then seal a Blood Pact with ${K('pact')}.</p>`;
  const binds = $('binds'); binds.replaceChildren();
  for (const [a, [, label]] of Object.entries(BINDS)) {
    const b = el('button', 'ghost', keyName(settings.keys[a])); b.type = 'button';
    b.onclick = () => { b.textContent = 'Press a key'; app.input.capture = (code) => { app.input.capture = null; if (code !== 'Escape' && /^[A-Za-z0-9]{1,24}$/.test(code)) { const other = Object.keys(settings.keys).find((o) => o !== a && settings.keys[o] === code); if (other) settings.keys[other] = settings.keys[a]; settings.keys[a] = code; savePrefs(); app.hud.keys(); } buildOptions(); }; };
    binds.append(el('div', 'opt', null, [el('span', '', label), b]));
  }
}
$('resetKeys').onclick = () => { settings.keys = defaultKeys(); savePrefs(); app.hud.keys(); buildOptions(); };

function pause() {
  if (app.screen === 'paused' || capture) return;
  app.input.clear(); app.walkTo = null;
  const g = app.game;
  if (app.playing) { g.clearInput(); save(); app.net.stop(); app.wantNet = true; }
  const ob = app.playing && g.objective();
  $('pauseHead').textContent = app.playing ? 'Paused' : 'Settings'; $('resume').textContent = app.playing ? 'Resume' : 'Done';
  $('recap').textContent = app.playing ? `${ob ? 'Current goal: ' + ob.text + '. ' : ''}${settings.online ? 'You leave the live realm while paused.' : ''}` : '';
  $('pauseRow').hidden = !app.playing;
  buildOptions(); setScreen('paused'); $('pause').showModal(); $('options').scrollTop = 0;
}
function resume() {
  if (app.screen !== 'paused') return;
  app.input.capture = null; $('pause').close(); app.input.clear();
  setScreen(app.playing ? 'play' : 'title'); document.activeElement?.blur?.();
  if (app.playing && app.wantNet && settings.online) app.net.start(app.game);
  app.wantNet = false; last = 0;
}
$('btnPause').onclick = pause; $('openSettings').onclick = pause; $('resume').onclick = resume; $('quit').onclick = quit;
$('recall').onclick = () => { resume(); app.game.recall(); };
$('pause').addEventListener('cancel', (e) => { e.preventDefault(); if (app.input.capture) app.input.capture('Escape'); else resume(); });
$('pause').addEventListener('close', () => { if (app.screen === 'paused') resume(); });

// ------------------------------------------------------------ loop
function simulate(dt) {
  const g = app.game;
  if (app.pilot) app.pilot.update(dt);
  else {
    app.input.read(g.input); g.input.camYaw = app.view.camYaw;
    const w = app.walkTo;
    if (w) {
      w.t += dt; const d = R.dist(w.o, g.p);
      if (g.input.x || g.input.z || w.t > 6 || !g.p.alive) app.walkTo = null;
      else if (d < T.interactM - 0.5) { app.walkTo = null; g.interact(w); }
      else { const a = Math.atan2(w.o.x - g.p.x, w.o.z - g.p.z) - g.input.camYaw; g.input.x = -Math.sin(a); g.input.z = Math.cos(a); }
    }
  }
  // Substeps keep motion identical at any refresh rate.
  const span = demo ? dt : Math.min(T.maxCatchUpSec, dt), n = Math.max(1, Math.ceil(span / (demo ? 1 / 30 : T.stepSec) - 0.01));
  for (let i = 0; i < n; i++) { if (demo && i) app.pilot?.update(span / n); g.update(span / n); }
}
app.simulate = simulate;

let last = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = last ? (now - last) / 1000 : 0.016; last = now;
  if (document.hidden) return;
  const dt = Math.min(raw, demo ? 0.5 : T.maxCatchUpSec);
  if (app.screen === 'paused') { if (app.playing || !app.view) return; }
  if (!app.playing) { stage(settings.motion ? dt : 0); app.sound.update(null, dt); app.view.draw(dt); return; }
  let sdt = dt * (app.timeScale || 1);
  if (app.slowmo > 0) { app.slowmo -= dt; sdt *= T.slowMoRatio + (1 - T.slowMoRatio) * Math.max(0, 1 - app.slowmo / T.slowMoSec) ** 2; }
  simulate(sdt);
  const g = app.game;
  if ((app.saveSoon && g.t - app.savedAt > 4) || (g.dirty && g.t - app.savedAt > T.saveEverySec)) { app.saveSoon = false; save(); }
  app.sound.update(g, dt);
  app.view.adapt(raw);
  app.view.draw(sdt, dt);
  app.hud.update(sdt);
  if (!app.view.post) body.toggleAttribute('data-hurt', app.view.hurt > 0.2 && settings.flash > 0);
}

addEventListener('resize', () => { app.view?.resize(); applyUi(); });
const hide = () => { if (app.playing && app.screen === 'play' && !capture && !demo) pause(); else if (app.playing) save(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); last = 0; });
addEventListener('pagehide', () => { save(); hide(); });
$('scene').addEventListener('webglcontextlost', (e) => { e.preventDefault(); hide(); });

// ------------------------------------------------------------ boot
drawTitle(); applyUi();
async function boot() {
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  try {
    // Software renderers get the light preset unless told otherwise.
    if (!params.get('q') && !localStorageHas()) {
      const gl = document.createElement('canvas').getContext('webgl2'), ext = gl?.getExtension('WEBGL_debug_renderer_info');
      if (ext && /swiftshader|llvmpipe|software/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))) settings.quality = 'low';
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    }
    app.view = new View($('scene'), settings);
  } catch (err) {
    console.error(err); $('error').hidden = false; $('error').textContent = 'World of Bloodcraft needs WebGL 2. Turn on hardware acceleration and reload.'; $('play').textContent = 'Unavailable'; return;
  }
  app.hud = new Hud(app); applyUi();
  $('scene').dataset.engine = 'webgl2';
  if (capture || demo) { const m = await import('./director.js'); await m.direct(app, { capture, demo, params }); if (capture) return; }
  else preview();
  $('play').disabled = false; drawTitle();
  progress?.mount({ hosts: [$('titleHost')], boards: { 'valdris-v1': 'Fastest victory over Valdris' }, describe: H.SAVE_FORMAT.describe,
    formatScore: (n) => { const s = 3600 - n; return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; },
    apply: (d) => { loadRoster(d); if (!app.playing) { if (roster.h.length) pick = roster.last; drawTitle(); preview(); } },
    ready: (client) => app.net.setClient(client) });
  requestAnimationFrame(frame);
}
function localStorageHas() { try { return !!JSON.parse(localStorage.getItem(PREF) || '{}')?.quality; } catch { return false; } }
boot();
