// Boot, menus and the main loop.
import { Game, flush } from '../core/game.js';
import { CHAPTERS, ACTS, chapterIndex, chapterInfo } from '../core/chapters.js';
import { STAGES, ACT_MODELS, loadChapter } from '../core/registry.js';
import { makeEnv } from '../core/autoplay.js';
import { TUNE } from '../core/tuning.js';
import { createView } from './view.js';
import { createAudio } from '../audio/index.js';
import { Controls } from './controls.js';
import { Hud } from './hud.js';
import { assets } from './assets.js';

const $ = id => document.getElementById(id), Q = new URLSearchParams(location.search), CAPTURE = Q.has('trailer');
const settings = { shake: 1, flash: 1, motion: 1, dof: 1, subtitles: true, tier: Q.get('q') || 'auto', difficulty: 1 };
const app = (window.__S2__ = { settings, g: null, V: null, screen: 'loading', chapter: null });
const audio = (app.audio = createAudio({ capture: CAPTURE, assets }));

function show(s) {
  app.screen = s; document.body.dataset.screen = s;
  $('menu').hidden = !(s === 'menu' || s === 'paused' || s === 'result'); $('loading').hidden = s !== 'loading';
  $('hud').hidden = !(s === 'play' || s === 'paused') || !!app.hideHud; $('pause').hidden = s !== 'play';
  if (s !== 'play') { app.controls.clear(); app.controls.unlock(); $('touch').hidden = true; }
}
function menu(html, items, dim) {
  const m = $('menu'); m.className = 'screen' + (dim ? ' dim' : ''); m.innerHTML = `<div class="panel">${html}<div class="row"></div></div>`;
  const row = m.querySelector('.row');
  for (const [label, fn, id] of items) { const b = document.createElement('button'); b.textContent = label; if (id) b.id = id; b.onclick = () => { audio.sound('ui_ok'); fn(); }; row.append(b); }
  row.firstChild?.focus({ preventScroll: true }); return m.firstChild;
}
function title() {
  app.g?.stop(); app.g = null; audio.stopAll(); app.V.sweep(); show('menu'); audio.music('title');
  const p = menu('<h1>Shrek 2</h1>', [['Play', () => load(CHAPTERS[0].id), 'play']]);
  for (const a of ACTS) {
    const h = document.createElement('h2'); h.textContent = a.title; const l = document.createElement('div'); l.className = 'list';
    for (const c of CHAPTERS.filter(c => c.act === a.id)) { const b = document.createElement('button'); b.textContent = c.title; b.dataset.ch = c.id; b.onclick = () => load(c.id); l.append(b); }
    p.append(h, l);
  }
}
async function load(id, scene = 0, o = {}) {
  show('loading'); app.g?.stop(); if (app.chapter) audio.unload(app.chapter); app.V.sweep();
  const ch = typeof id === 'string' ? await loadChapter(id) : id; app.chapter = ch.id;
  const env = makeEnv({ loadStage: (g, d, p) => app.V.loadStage(g, d, p), voice: (c, l) => audio.duration(c, l), mouth: l => audio.mouth(l) });
  const g = (app.g = new Game(env, { auto: Q.has('auto'), quick: Q.has('quick'), seed: +(Q.get('seed') || 1), difficulty: settings.difficulty, aspect: innerWidth / innerHeight, ...o }));
  app.controls.bind(g);
  await Promise.all([app.V.preload(ch), audio.load(ch.id)]);
  g.post.fade = CAPTURE ? 0 : 1;
  await g.start(ch, scene); for (let i = 0; i < 5; i++) { while (g.loading) await g.loading; await flush(); }
  const info = chapterInfo(ch.id); if (info && !scene && !CAPTURE) g.banner(info.title, '', 3.5);
  show('play'); return g;
}
function sandbox(id, o = {}) {
  const def = STAGES[id]; if (!def) throw new Error('unknown stage ' + id);
  const marks = Object.keys(def.marks || {}), cast = String(o.cast || Q.get('cast') || 'shrek,donkey').split(',').filter(Boolean);
  return { id: 'sandbox', lines: {}, stages: [id], cast, scenes: [{ id: 'look', stage: id, variant: o.variant ?? Q.get('variant') ?? '', async run(g) {
    if (cast[0]) g.hero(cast[0], marks[0] || [0, 0, 0], { kit: 'auto' });
    cast.slice(1).forEach((c, i) => g.spawn('npc' + i, c, g.player.at(1.6 * (i + 1) * (i % 2 ? -0.6 : 1), 0, 2.5)));
    await g.until(() => false);
  } }] };
}
function pause() {
  if (app.screen === 'paused') return resume(); if (app.screen !== 'play' || CAPTURE) return;
  show('paused'); audio.pause(true);
  menu('<h2>Paused</h2>', [['Resume', resume, 'resume'], ['Restart checkpoint', () => { app.g.retry(); resume(); }], ['Skip ahead', () => { resume(); app.g.skipScene(); }], ['Quit to menu', title, 'quit']], true);
}
function resume() { show('play'); audio.pause(false); last = performance.now(); }
function finish(g) {
  show('result'); const won = g.state === 'done', nx = CHAPTERS[chapterIndex(g.chapter.id) + 1];
  if (g.state === 'error') return menu(`<h2>Something went wrong</h2><pre>${String(g.error?.stack || g.error).replace(/</g, '&lt;')}</pre>`, [['Retry', () => { g.retry(); show('play'); }], ['Menu', title]], true);
  if (won) menu(`<h2>Chapter complete</h2><p>Score ${g.stats.score}</p>`, [nx && chapterInfo(g.chapter.id) ? ['Continue', () => load(nx.id), 'next'] : ['Menu', title, 'next'], ['Replay', () => load(g.chapter)], ['Chapters', title]], true);
  else menu(`<h2>Oh no!</h2><p>${g.failText}</p>`, [['Try again', () => { g.retry(); show('play'); }, 'retry'], ['Skip ahead', () => { g.state = 'play'; g.skipScene(); show('play'); }], ['Menu', title]], true);
}

let last = 0, acc = 0, busy = false;
async function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now; const g = app.g;
  if (busy || !g || app.screen !== 'play') return; busy = true;
  try {
    acc = Math.min(acc + dt, TUNE.stepSec * TUNE.maxCatchUpSteps); let n = 0; const mul = g.quick ? 4 : 1;
    while (acc >= TUNE.stepSec - 1e-4) { for (let i = 0; i < mul; i++) { app.controls.poll(g); g.step(TUNE.stepSec); await flush(); } acc -= TUNE.stepSec; n += mul; }
    const adv = n * TUNE.stepSec; app.V.frame(g, adv * g.timeScale, adv); app.hud(g, dt);
    if (g === app.g && (g.state === 'done' || g.state === 'failed' || g.state === 'error')) finish(g);
  } finally { busy = false; }
}

async function boot() {
  app.controls = new Controls({ canvas: $('scene'), pad: $('touch'), active: () => app.screen === 'play', onPause: pause, game: () => app.g });
  app.setDevice = d => app.controls.setDevice(d); app.setDevice(app.controls.device);
  const hud = new Hud($('hud'), $('overlay'), app); app.hud = (g, dt) => { hud.update(g, dt); app.controls.draw(g); };
  $('pause').onclick = pause;
  if (!CAPTURE) import('../../audio-session.js').then(m => { app.session = m.audioSession({ connect: (c, out) => audio.attach(c, out) }); }).catch(() => {});
  app.V = await createView($('scene'), { tier: settings.tier, capture: CAPTURE, settings, audio, stages: STAGES, models: ACT_MODELS });
  const fit = () => { app.V.resize(innerWidth, innerHeight); if (app.g) app.g.aspect = innerWidth / innerHeight; }; fit(); addEventListener('resize', fit);
  app.load = load; app.title = title;
  if (CAPTURE) { document.body.classList.add('capture'); (await import('./capture.js')).installCapture({ app, load, sandbox, show }); show('play'); return; }
  document.addEventListener('visibilitychange', () => { if (document.hidden && app.screen === 'play' && !app.g?.auto) pause(); });
  requestAnimationFrame(loop);
  if (Q.get('ch')) await load(Q.get('ch'), +(Q.get('scene') || 0)); else if (Q.get('stage')) await load(sandbox(Q.get('stage'))); else title();
}
boot().catch(e => { console.error(e); $('loading').hidden = false; $('loading').textContent = 'Could not start: ' + e.message; document.body.dataset.screen = 'error'; });
