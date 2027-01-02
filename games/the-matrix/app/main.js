// Boot, main loop, input and a minimal shell.
import { Game, flush } from '../core/game.js';
import { CHAPTERS, chapterIndex } from '../core/chapters.js';
import { SETS, loadChapter } from '../core/registry.js';
import { makeEnv } from '../core/headless.js';
import { BINDINGS } from '../core/input.js';
import { T } from '../core/tuning.js';
import { createView } from './view.js';
import { SCREENS, drawActivity } from './screens.js';
import { createAudio } from '../audio/index.js';
import { audioSession } from '../../audio-session.js';

const $ = id => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const capture = Q.has('trailer');
const settings = { shake: 1, flash: 1, motion: 1, tier: Q.get('q') || 'auto' };
const app = window.__MX__ = { settings, g: null, V: null, screen: 'loading', chapter: null };
const audio = app.audio = createAudio({ capture });
if (!capture) audioSession({ connect: (c, m) => audio.attach(c, m) });

function show(s) {
  app.screen = s; document.body.dataset.screen = s;
  $('title').hidden = s !== 'title'; $('pausemenu').hidden = s !== 'paused'; $('result').hidden = s !== 'result';
  $('loading').hidden = s !== 'loading'; $('hud').hidden = !(s === 'play' || s === 'paused') || app.hideHud;
  if (s !== 'play' && document.pointerLockElement) document.exitPointerLock();
}

async function boot() {
  app.V = await createView($('scene'), { tier: settings.tier, capture, settings, audio, sets: SETS });
  const fit = () => app.V.resize(innerWidth, innerHeight); fit(); addEventListener('resize', fit);
  CHAPTERS.forEach((c, i) => { const li = document.createElement('li'), b = document.createElement('button'); b.textContent = c.title; b.dataset.ch = c.id; b.onclick = () => play(c.id); li.append(b); $('chapters').append(li); });
  if (capture) { document.body.classList.add('capture'); installCapture(); show('play'); return; }
  if (Q.get('ch')) await play(Q.get('ch'), +(Q.get('beat') || 0)); else if (Q.get('set')) await sandbox(Q.get('set')); else show('title');
  requestAnimationFrame(loop);
}
function newGame(o = {}) {
  app.g?.stop();
  const env = makeEnv({ loadSet: (g, def, p) => app.V.loadSet(g, def, p), voice: (c, id) => audio.voiceDur(c, id), mouth: l => audio.mouth(l) });
  return (app.g = new Game(env, { auto: Q.has('auto'), quick: Q.has('quick'), seed: +(Q.get('seed') || 1), ...o }));
}
async function play(id, beat = 0, o = {}) {
  show('loading'); app.chapter = id;
  const ch = typeof id === 'string' ? await loadChapter(id) : id;
  const g = newGame(o);
  await Promise.all([app.V.preload(ch), audio.loadChapter(ch.id)]);
  await g.start(ch, beat); while (g.loading) { await g.loading; await flush(); }
  show('play'); return g;
}
app.play = play;
// ?set=<id>&variant=&cast=a,b : walk around a set.
function sandbox(id, o = {}) {
  const def = SETS[id], names = Object.keys(def.anchors || {}), cast = (o.cast || Q.get('cast') || 'neo,morpheus').split(',');
  return play({ id: 'sandbox', lines: {}, sets: [id], cast, beats: [{ id: 's', set: id, stage: { variant: o.variant ?? Q.get('variant') ?? '' }, async run(g) {
    g.hero(cast[0], names[0] || [0, 0, 0], { kit: 'hero' }); cast.slice(1).forEach((c, i) => g.spawn('npc' + i, c, names[i + 1] || [i * 1.5, 0, 2])); await g.until(() => false);
  } }] });
}

// ---------------------------------------------------------------- input
const keyMap = {}; for (const [a, ks] of Object.entries(BINDINGS)) for (const k of ks) keyMap[k] = a;
const held = new Set();
const typing = e => /INPUT|TEXTAREA|SELECT/.test(e.target?.tagName);
addEventListener('keydown', e => {
  if (typing(e)) return; const g = app.g;
  if (e.code === 'Escape' || e.code === 'KeyP') { if (app.screen === 'play') pause(); else if (app.screen === 'paused') resume(); return; }
  if (app.screen !== 'play' || !g) return;
  if (/^Digit[1-9]$/.test(e.code)) g.input.choice = +e.code[5] - 1;
  const a = keyMap[e.code]; if (!a) return; e.preventDefault(); if (e.repeat) return; held.add(a); g.input.press(a);
});
addEventListener('keyup', e => { const a = keyMap[e.code]; if (a) { held.delete(a); app.g?.input.release(a); } });
addEventListener('blur', () => { held.clear(); app.g?.input.clear(); });
const cv = $('scene');
cv.addEventListener('mousedown', e => { if (app.screen !== 'play' || capture) return; if (!document.pointerLockElement && app.g?.free) cv.requestPointerLock?.()?.catch?.(() => {}); const a = keyMap['Mouse' + e.button]; if (a) app.g?.input.press(a); if (app.g?.cine) app.g.input.tap('interact'); });
addEventListener('mouseup', e => { const a = keyMap['Mouse' + e.button]; if (a) app.g?.input.release(a); });
addEventListener('mousemove', e => { if (app.screen === 'play' && app.g && (document.pointerLockElement || e.buttons & 4)) { app.g.input.lookX += e.movementX * T.camSens; app.g.input.lookY += e.movementY * T.camSens; } });
function pollInput(g) { if (g.auto || capture) return; g.input.mx = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0); g.input.my = (held.has('up') ? 1 : 0) - (held.has('down') ? 1 : 0); if ((g.input.held.skip || 0) > T.skipHoldSec) g.skip(); }

function pause() { show('paused'); held.clear(); app.g.input.clear(); audio.pause(true); }
function resume() { show('play'); audio.pause(false); }
$('play').onclick = () => play(CHAPTERS[0].id); $('pause').onclick = pause; $('resume').onclick = resume;
$('restart').onclick = () => { app.g.retry(); resume(); }; $('skipbeat').onclick = () => { app.g.skipBeat(); resume(); };
$('quit').onclick = $('rquit').onclick = () => { app.g.stop(); audio.stopAll(); show('title'); };
$('rnext').onclick = () => { const g = app.g; if (g.state === 'failed') { g.retry(); show('play'); } else { const n = CHAPTERS[chapterIndex(app.chapter) + 1]; n ? play(n.id) : show('title'); } };

// ---------------------------------------------------------------- loop
let last = 0, acc = 0, busy = false;
async function tick(g, sec) {
  acc = Math.min(acc + sec, T.stepSec * (g.quick ? 30 : 6)); const n = g.quick ? 4 : 1;
  let steps = 0; while (acc >= T.stepSec * 0.99 && steps < 8) { for (let i = 0; i < n; i++) { pollInput(g); g.step(T.stepSec); await flush(); } acc -= T.stepSec; steps++; }
  return steps * n * T.stepSec;
}
async function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (now - last) / 1000); last = now; const g = app.g;
  if (busy || !g || app.screen !== 'play') return; busy = true;
  try {
    const adv = await tick(g, dt);
    app.V.frame(g, adv * g.scale, adv); hud(g);
    if (g.state === 'done' || g.state === 'failed' || g.state === 'error') {
      $('rtitle').textContent = g.state === 'done' ? 'Chapter complete' : g.state === 'failed' ? 'Flatline' : 'Error';
      $('rtext').textContent = g.state === 'done' ? `Score ${g.stats.score}` : g.state === 'failed' ? g.failReason : String(g.error?.stack || g.error);
      $('rnext').textContent = g.state === 'failed' ? 'Retry' : 'Continue'; show('result');
    }
  } finally { busy = false; }
}

// ---------------------------------------------------------------- hud
const txt = (id, s) => { const e = $(id); if (e.textContent !== s) e.textContent = s; };
let choiceKey = null;
function hud(g) {
  const u = g.ui; $('bars').style.setProperty('--lb', g.post.letterbox.toFixed(3));
  txt('objective', g.cine ? '' : u.objective); txt('hint', u.hint || u.toast?.text || '');
  txt('banner', u.banner ? u.banner.title + (u.banner.sub ? '\n' + u.banner.sub : '') : '');
  txt('timer', [u.timer ? `${u.timer.label} ${Math.ceil(u.timer.left)}` : '', u.meter ? `${u.meter.label} ${Math.round(u.meter.v * 100)}%` : '', u.boss ? `${u.boss.name} ${Math.ceil(u.boss.actor.hp)}` : ''].filter(Boolean).join('   '));
  const h = g.combat?.hud; txt('stats', h ? `HP ${Math.round(h.hp * 100)}  ${h.focus != null ? 'FOCUS ' + Math.round(h.focus * 100) : ''}  ${h.weapon} ${h.ammo || ''}` : '');
  $('sub').hidden = !u.sub; if (u.sub) { $('sub').firstChild.textContent = u.sub.who; $('sub').lastChild.textContent = u.sub.text; }
  $('prompt').hidden = !u.prompt; if (u.prompt) txt('prompt', `[E] ${u.prompt.label}`);
  $('qte').hidden = !u.qte; if (u.qte) txt('qte', `${u.qte.kind} ${u.qte.action} ${u.qte.label} ${Math.round(u.qte.p * 100)}%`);
  if (u.choices !== choiceKey) { choiceKey = u.choices; const c = $('choices'); c.hidden = !u.choices; c.replaceChildren(...(u.choices ? u.choices.items.map((t, i) => { const b = document.createElement('button'); b.textContent = `${i + 1}. ${t}`; b.onclick = () => { g.input.choice = i; }; return b; }) : [])); }
  const m = $('marker'); m.hidden = !u.marker || g.cine;
  if (u.marker && !g.cine) { const p = g.where(u.marker.target).pos, v = new app.V.THREE.Vector3(p[0], p[1] + 1.2, p[2]).project(app.V.camera); if (v.z > 1) m.hidden = true; m.style.left = (v.x * 50 + 50) + '%'; m.style.top = (50 - v.y * 50) + '%'; }
  const ov = $('overlay'), paint = u.screen && (app.V.set?.screens?.[u.screen.kind] || u.screen.paint || SCREENS[u.screen.kind]), act = u.activity && (u.activity.draw || u.activity.bars || u.activity.text || u.activity.cursor);
  if (paint || act || app.painted) { if (ov.width !== innerWidth || ov.height !== innerHeight) { ov.width = innerWidth; ov.height = innerHeight; } const c = ov.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, ov.width, ov.height); app.painted = !!(paint || act); if (paint) { c.save(); paint(c, ov.width, ov.height, u.screen, g); c.restore(); } if (act) { c.save(); (u.activity.draw || drawActivity)(c, ov.width, ov.height, u.activity, g); c.restore(); } }
}

// ---------------------------------------------------------------- deterministic capture
function installCapture() {
  const log = [];
  const step = async (dt = 1 / 60, n = 1) => {
    const g = app.g;
    for (let i = 0; i < n; i++) {
      app.each?.(g, dt); await g.advance(1, dt);
      for (const e of g.events) if (/sfx|line|music|ambience/.test(e.type)) log.push({ t: g.realTime, type: e.type, name: e.name || e.id || e.line?.id, text: e.line?.text });
      app.V.frame(g, g.dt ?? dt, dt);
    }
    hud(g);
  };
  window.__TRAILER__ = app.capture = {
    ready: true, app,
    async load(ch, beat = 0, o = {}) { log.length = 0; app.each = null; app.hideHud = !o.hud; const g = await play(ch, beat, { auto: o.auto ?? true, seed: o.seed ?? 1, ...o }); await step(1 / 60, 1); return g.chapter.id; },
    async sandbox(set, o = {}) { app.hideHud = !o.hud; await sandbox(set, o); await step(1 / 60, 1); },
    step: (dt, n) => step(dt, n),
    async skip(sec) { const g = app.g; for (let t = 0; t < sec; t += 1 / 30) { app.each?.(g, 1 / 30); await g.advance(1, 1 / 30); if (g.events.length > 2000) g.drain(); } app.V.frame(g, 1 / 30, 1 / 30); hud(g); },
    camera(pos, look, fov = 45) { const g = app.g; if (!pos) g.cam.follow({ snap: true }); else g.cam.shot({ pos, look, fov, aperture: 0.3 }); app.V.frame(g, 0, 0); },
    each(fn) { app.each = fn; },
    hud(on) { app.hideHud = !on; show('play'); },
    state: () => ({ ch: app.g?.chapter?.id, beat: app.g?.beat, state: app.g?.state, set: app.g?.setId, t: app.g?.realTime, warnings: app.g?.errors, error: app.g?.error && String(app.g.error.stack), ...app.V.R.stats() }),
    cues: () => log.splice(0),
  };
}
boot().catch(e => { console.error(e); $('loading').hidden = false; $('loading').textContent = 'Could not start: ' + e.message; document.body.dataset.screen = 'error'; });
