import { createProgress, lifecycle, storage, read } from '../../progress.js';
import { View } from './view.js';
import { App } from './app.js';
import { Sound } from './audio.js';
import { Session } from './live.js';
import { Bot } from './bot.js';
import { T } from './tuning.js';
import { EMPTY, validSave, rankText } from './save.js';
import { dur } from './util.js';
import { stage, STAGES } from './stage.js';

const q = new URLSearchParams(location.search);
const PREFS = 'barking-bestie.prefs-v1';
const DEFAULTS = { music: 0.6, sfx: 0.8, muted: false, shake: 0.7, flash: 0.7, calm: false, numbers: true, large: false, hints: true, haptics: true, captions: false, live: true, lowfx: false, keys: {} };

function loadPrefs() {
  const p = { ...DEFAULTS, keys: {} }, s = read(PREFS);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) Object.assign(p, { calm: true, shake: 0, flash: 0.2 });
  if (s && typeof s === 'object') for (const k in DEFAULTS) if (typeof s[k] === typeof DEFAULTS[k] && s[k] !== null) p[k] = s[k];
  for (const k of ['music', 'sfx', 'shake', 'flash']) p[k] = Math.min(1, Math.max(0, +p[k] || 0));
  p.keys = Object.fromEntries(Object.entries(p.keys).filter(([, v]) => typeof v === 'string'));
  return p;
}
export function memoryProgress() {
  let data = EMPTY;
  return { get data() { return data; }, checkpoint(d) { if (validSave(d)) data = d; }, hold() {}, start() {}, menu() {}, finish(_, d) { if (d) this.checkpoint(d); }, mount() {} };
}
const describe = d => (d.code ? `Best boss ${d.best} · ${d.pups} re-pup${d.pups === 1 ? '' : 's'} · ${dur(d.secs)} played` : 'No bestie yet');

async function boot() {
  const fonts = ['20px Shrikhand', '20px Yellowtail', 'italic 800 20px Condensed', '600 16px Barlow', '800 16px Barlow'];
  await Promise.race([Promise.all(fonts.map(f => document.fonts?.load(f).catch(() => {}))), new Promise(r => setTimeout(r, 2500))]);
  const view = new View(document.getElementById('view'));
  if (q.has('trailer')) { const { direct } = await import('./trailer.js'); return direct(view, { ...DEFAULTS, keys: {} }, memoryProgress()); }

  const prefs = loadPrefs(), demo = q.get('demo'), test = demo !== null || q.has('debug');
  const small = matchMedia('(pointer: coarse)').matches;
  view.q = prefs.lowfx ? 0.5 : small ? 0.75 : 1;
  const opts = { offline: q.has('offline') || demo !== null, nosave: demo !== null, seed: q.has('seed') ? +q.get('seed') || 1 : undefined, speed: test ? Math.min(50, Math.max(1, +q.get('speed') || 1)) : 1 };
  const progress = demo !== null ? memoryProgress() : createProgress('barking-bestie', { initial: EMPTY, valid: validSave, legacy: () => null });
  const store = { get: k => (demo !== null ? null : storage.get(`barking-bestie.${k}-v1`)), set: (k, v) => { if (demo === null) storage.set(`barking-bestie.${k}-v1`, v); } };
  const session = new Session();
  const app = new App({ view, sound: new Sound(prefs), prefs, savePrefs: () => { if (demo === null) storage.set(PREFS, JSON.stringify(prefs)); }, progress, session, store, opts });

  if (demo !== null && STAGES.includes(demo)) app.begin(stage(demo, { seed: opts.seed ?? 7 }));
  else if (demo === 'new') app.newGame(0);
  else app.toTitle();
  if (test) {
    window.bestie = app;
    app.auto = (on = true, speed = 1) => { app.bot = on ? new Bot(app.g, { active: true, minRun: 90, rebirthAt: 1.5, every: 1 }) : null; app.speed = speed; };
    if (q.has('auto')) app.auto(true, opts.speed);
  }

  new ResizeObserver(() => app.layout()).observe(document.getElementById('stage'));
  let last = performance.now(), slow = 0, frames = 0;
  const loop = now => {
    requestAnimationFrame(loop);
    const raw = Math.max(0, (now - last) / 1000); last = now;
    if (document.hidden) return;
    // Long gaps (sleep, throttling) are settled as offline progress.
    if (raw > 5 && app.screen === 'play') { const r = app.g.catchUp(raw); if (raw > T.offlineMinSec && !app.modalOpen) app.welcome(r); app.g.ev.length = 0; }
    else if (raw > 0.25 && app.screen === 'play') app.tick(Math.min(raw, T.maxCatchUpSec * 3) - 0.1);
    app.frame(Math.min(raw, 0.1));
    slow += raw; frames++;
    if (slow > 4) { if (slow / frames > 1 / 24 && view.q > 0.5 && !test) { view.q = 0.5; view.o.grain = false; app.layout(); } slow = frames = 0; }
  };
  requestAnimationFrame(loop);

  let hiddenAt = 0;
  lifecycle(() => { if (app.screen === 'play') { app.save(); app.dropInput(); session.pause(); hiddenAt ||= Date.now(); } },
    () => { last = performance.now(); if (app.screen === 'play') { const away = hiddenAt ? (Date.now() - hiddenAt) / 1000 : 0; if (away > 2) { const r = app.g.catchUp(away); app.g.ev.length = 0; if (away > T.offlineMinSec && !app.modalOpen) app.welcome(r); } session.resume(); } hiddenAt = 0; });

  document.addEventListener('close', e => { if (e.target.id === 'labs-panel') app.boardClosed(); }, true);
  progress.mount({
    hosts: [document.getElementById('labsHost')], boards: { 'climb-v1': 'Highest boss in one life' }, describe, formatScore: rankText,
    apply: () => { if (app.screen === 'title') app.toTitle(); },
    ready: client => session.setClient(client),
  });
}
boot();
