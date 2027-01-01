import { createProgress, lifecycle, storage, read } from '../../progress.js';
import { F } from './tuning.js';
import { loadAtlas } from './gfx.js';
import { View } from './view.js';
import { App } from './app.js';
import { createAudio, silent } from './audio.js';
import { EMPTY, validSave, hasRun, TIME_BOARD } from './record.js';
import { fmtTime } from './ui.js';
import { stage, SCENES } from './stage.js';

const params = new URLSearchParams(location.search);
const PREF_KEY = 'asi-factory.prefs-v1';
const DEFAULTS = { music: 0.6, sfx: 0.8, mute: false, shake: 0.7, flash: 0.8, reduced: false, large: false, haptics: true, hints: true, autoPylon: true, autoResearch: true, pace: 1, quality: 'auto', live: true, keys: {} };

function loadPrefs() {
  const p = { ...DEFAULTS, keys: {} }, s = read(PREF_KEY);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) Object.assign(p, { reduced: true, shake: 0, flash: 0.3 });
  if (s && typeof s === 'object') for (const k in DEFAULTS) if (typeof s[k] === typeof DEFAULTS[k] && s[k] !== null) p[k] = s[k];
  for (const k of ['music', 'sfx', 'shake', 'flash']) p[k] = Math.min(1, Math.max(0, p[k] || 0));
  if (![0.5, 0.75, 1].includes(p.pace)) p.pace = 1;
  return p;
}
const describe = d => {
  const run = hasRun(d) ? `${d.won ? 'Dominion' : d.doc ? 'Ascended' : 'Growing mind'} · ${fmtTime(d.secs)}` : 'No run in progress';
  return d.wins ? `${run} · ${d.wins} win${d.wins > 1 ? 's' : ''}, best ${fmtTime(d.best)}` : run;
};
function memory() {
  let data = EMPTY;
  return { get data() { return data; }, checkpoint(d) { if (validSave(d)) data = d; }, hold() {}, start() {}, menu() {}, finish(s, d) { if (d) this.checkpoint(d); },
    mount(o) { import('/sdk/labs.js').then(({ createLabs }) => o.ready(createLabs({ game: 'asi-factory' }))).catch(() => {}); } };
}

async function boot() {
  const prefs = loadPrefs();
  await Promise.race([Promise.all([loadAtlas(), document.fonts?.load('700 16px Oxanium'), document.fonts?.load('600 14px Sora')]), new Promise(r => setTimeout(r, 8000))]);
  const canvas = document.getElementById('game');
  const capture = params.has('trailer');
  const small = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 600;
  const pick = q => (['low', 'medium', 'high'].includes(q) ? q : null);
  const quality = pick(params.get('q')) || (capture ? 'high' : pick(prefs.quality) || (small ? 'medium' : 'high'));
  const view = new View(canvas, { quality });
  if (quality === 'low') document.body.classList.add('lowfx');

  if (capture) {
    const { direct } = await import('./trailer.js');
    const app = new App({ view, audio: silent, prefs: { ...DEFAULTS, keys: {}, shake: 0.6 }, savePrefs() {}, progress: memory(), opts: { capture: true, nosave: true, offline: true } });
    return direct(app);
  }

  const demo = params.get('demo');
  const test = demo !== null || params.has('debug');
  const opts = { turbo: test ? Math.min(40, Math.max(1, +params.get('turbo') || 1)) : 1, fast: params.has('fast'), offline: params.has('offline') };
  if (params.has('seed')) opts.seed = (+params.get('seed') || 0) & 3;
  if (params.has('linkrate')) opts.linkRate = Math.min(20, Math.max(1, +params.get('linkrate') || 1));
  const savePrefs = () => { if (demo === null) storage.set(PREF_KEY, JSON.stringify(prefs)); };
  const progress = demo !== null ? memory() : createProgress('asi-factory', { initial: EMPTY, valid: validSave, legacy: () => null, describe });
  const audio = createAudio(prefs);
  const app = new App({ view, audio, prefs, savePrefs, progress, opts });
  app.backdrop = () => stage(demo !== null && !SCENES[demo] ? 'early' : 'war', { backdrop: true });

  if (demo !== null && demo !== 'title') {
    const sim = stage(demo, { near: params.has('near') });
    app.play(false, sim);
    if (params.has('auto')) { const { Auto } = await import('./auto.js'); app.auto = new Auto(sim, { passive: SCENES[demo] !== undefined }); }
  } else app.toTitle(app.backdrop());

  if (demo !== null || params.has('debug')) window.__asi = app;

  addEventListener('resize', () => { view.resize(); if (app.mode === 'galaxy') app.ui.layoutGalaxy(); });
  let last = performance.now(), slowAcc = 0, frames = 0;
  const loop = now => {
    requestAnimationFrame(loop);
    const raw = Math.max(0, (now - last) / 1000); last = now;
    if (document.hidden) return;
    // Keep simulated time honest on slow devices even though animation steps are capped.
    if (raw > F.maxFrameSec && raw < 2 && app.screen === 'play' && !app.paused && !app.cine) app.acc += (raw - F.maxFrameSec) * app.speed * app.turbo;
    app.frame(Math.min(raw, F.maxFrameSec));
    slowAcc += raw; frames++;
    if (slowAcc > 3) {
      const avg = slowAcc / frames;
      if (prefs.quality === 'auto' && !params.get('q')) {
        if (avg > 1 / 28 && (view.scale || 1) > 0.6) { view.scale = Math.max(0.6, (view.scale || 1) - 0.2); if (view.q === 'high') view.q = 'medium'; else view.q = 'low'; document.body.classList.add('lowfx'); view.resize(); }
      }
      slowAcc = frames = 0;
    }
  };
  requestAnimationFrame(loop);

  lifecycle(() => {
    app.persist(); app.ctl.dropInput(); app.net.pause();
    if (app.screen === 'play' && !app.ui.modal && !app.cine && demo === null) app.openMenu();
  }, () => { last = performance.now(); if (app.screen === 'play' && !app.paused) app.resumed(); });

  progress.mount({
    hosts: [document.getElementById('labs-host')],
    boards: { 'dominion-v1': 'Fastest dominion' },
    describe, formatScore: s => fmtTime(TIME_BOARD - s),
    apply: () => { if (app.screen === 'title') app.toTitle(app.sim); },
    ready: client => app.net.use(client),
  });
  document.body.dataset.ready = '1';
}
boot().catch(err => {
  console.error(err);
  const b = document.getElementById('boot'); b.hidden = false; b.innerHTML = '<p>Something went wrong while loading. Reload to try again.</p>';
});
