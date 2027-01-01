import { createProgress, lifecycle, storage, read } from '../../progress.js';
import { View, QUALITY } from './view.js';
import { App } from './app.js';
import { createAudio } from './audio.js';
import { DEFAULT_PREFS } from './panels.js';
import { EMPTY, validSave, hasProgress, TIME_BOARD, fromSave } from './save.js';
import { PHASES, SIZE, phaseDef } from './data.js';
import { fmtTime } from './guide.js';
import { askPrefab } from './foreman.js';
import { feel as F } from './tuning.js';
import { $ } from './hud.js';

const params = new URLSearchParams(location.search);
const PREF_KEY = 'rocket-factory.prefs-v1';
const canvas = $('scene');
let app = null;

function fail(msg) {
  document.body.dataset.screen = 'error';
  $('error').hidden = false;
  if (msg) $('error-text').textContent = msg;
  $('reload').onclick = () => location.reload();
}

function pickQuality(pref) {
  const forced = params.get('q');
  if (QUALITY[forced]) return forced;
  if (QUALITY[pref]) return pref;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return null;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return 'soft';
  } catch { return null; }
  return matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 600 ? 'medium' : 'high';
}

const describe = (d) => {
  const run = hasProgress(d) ? `${d.phase < PHASES.length ? `Phase ${d.phase + 1}/${PHASES.length}` : 'Free play'} · ${phaseDef(d.phase).name} · ${fmtTime(d.secs)}` : 'No factory in progress';
  return d.total ? `${run} · ${d.total} launched · best ${fmtTime(d.best)}` : run;
};

async function boot() {
  const saved = read(PREF_KEY);
  const prefs = { ...DEFAULT_PREFS, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches };
  if (saved && typeof saved === 'object') for (const k of Object.keys(DEFAULT_PREFS)) if (typeof saved[k] === typeof DEFAULT_PREFS[k]) prefs[k] = saved[k];
  const trailer = params.has('trailer');
  const q = trailer ? (QUALITY[params.get('q')] ? params.get('q') : 'high') : pickQuality(prefs.quality);
  if (!q) return fail('Orbital Joyride needs WebGL 2. Try a recent browser with hardware acceleration on.');
  let view;
  try { view = new View(canvas, q); } catch (e) { console.error(e); return fail(); }
  if (!QUALITY[q].post) document.body.classList.add('lowfx');
  canvas.dataset.engine = 'webgl2';
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); app?.persist(); fail('The graphics context was lost. Your factory is saved.'); });

  if (trailer) {
    const { startTrailer } = await import('./trailer.js');
    return startTrailer(view);
  }

  const audio = createAudio(prefs);
  const savePrefs = () => storage.set(PREF_KEY, JSON.stringify(prefs));
  // Demo runs (used for previews and automated checks) never touch real saves.
  const demo = params.get('demo');
  const progress = demo ? memoryProgress() : createProgress('rocket-factory', { initial: EMPTY, valid: validSave, legacy: () => null, describe });
  app = new App({ view, audio, prefs, savePrefs, progress });

  const click = (id, fn) => { $(id).onclick = () => { audio.play('select'); fn(); }; };
  click('play', () => app.startSolo());
  click('coop', () => app.startCoop());
  click('new', () => app.confirmBox('Start a new site?', 'Your current factory will be replaced. Launch records are kept.', 'Start fresh', () => app.startSolo(true)));
  click('open-settings', () => { app.fromMenu = false; app.openPanel('settings'); });
  click('open-help', () => { app.fromMenu = false; app.openPanel('help'); });
  click('skip', () => app.skipLaunch());
  click('keep', () => app.leaveResults());
  click('replay', () => { app.show.stop(); app.beginLaunch(0); });
  click('again', () => {
    if (app.mode === 'coop') { app.leaveResults(); if (app.net.reset()) app.hud.toast('A fresh site opens once the crew finishes watching.'); }
    else { app.leaveResults(); app.startSolo(true); }
  });
  $('panel-close').onclick = () => { audio.play('click'); app.closePanel(); };
  $('panel').addEventListener('close', () => { app.panel = null; app.fromMenu = false; if (app.screen === 'play') app.think(true); });
  $('panel').addEventListener('click', (e) => { if (e.target === $('panel')) app.closePanel(); });
  addEventListener('resize', () => { view.resize(); app.offW = 0; app.hud.layout(); });

  app.toTitle();

  if (demo) {
    const n = Math.max(0, Math.min(5, parseInt(demo, 10) || 0));
    app.turbo = Math.max(1, Math.min(20, +params.get('turbo') || 1));
    if (n > 0) {
      const d = await askPrefab(Math.min(4, n), 0, { lines: 1 });
      const sim = fromSave(d, { record: true });
      sim.tick = 3000;
      app.warm(sim);
      if (n === 5) sim.goal = sim.goals.map(([, g]) => g);
      else if (params.has('near')) sim.goal = sim.goals.map(([, g]) => g - 2);
      sim.checkPhase(); sim.events.length = 0;
      app.startSolo(false, sim);
      app.unranked = false; // memory-only progress in demo mode
    } else if (params.has('auto')) { app.startSolo(false); }
    window.__ROCKET__ = app;
  }
  // Read-only probes so browser tests can aim real pointer input at the 3D scene.
  window.rocketProbe = {
    screen: (x, z, y = 0) => { const s = view.toScreen(x - SIZE / 2, y, z - SIZE / 2); return { x: s.x, y: s.y }; },
    lesson: () => app.lesson && { id: app.lesson.id, at: app.lesson.op && [app.lesson.op.x + 1, app.lesson.op.z + 1],
      from: app.lesson.from && [app.lesson.from.x + 1, app.lesson.from.z + 1],
      to: app.lesson.to === 'hub' ? [app.sim.site.hub.x + 5, app.sim.site.hub.z + 8] : app.lesson.to && [app.lesson.to.x + 1, app.lesson.to.z + 1] },
    machines: () => app.sim.machines.map((m) => ({ k: m.type, x: m.x + 1, z: m.z + 1, status: m.status })),
    nodes: () => app.sim.site.nodes.map((n) => ({ ore: n.ore, x: n.x + 1, z: n.z + 1 })),
    hub: () => ({ ...app.sim.site.hub }),
    cam: () => ({ x: view.cam.x, z: view.cam.z, dist: view.cam.dist, yaw: view.cam.yaw }),
    ghost: () => app.ghost && { ...app.ghost },
  };

  // Frame loop with gentle dynamic resolution.
  let last = performance.now(), slowT = 0, frames = 0, acc = 0;
  const loop = (now) => {
    requestAnimationFrame(loop);
    const raw = (now - last) / 1000; last = now;
    if (document.hidden) return;
    const dt = Math.min(F.maxFrameSec, Math.max(0, raw));
    // With software rendering, keep the simulation in real time even if frames crawl.
    if (raw > F.maxFrameSec && raw < 1.5) {
      if (app.screen === 'play' && !(app.mode === 'solo' && $('panel').open)) app.step((raw - dt) * app.speed * (app.turbo || 1), 400);
      else if (app.screen === 'launch') app.show.update(raw - dt);
    }
    app.frame(dt);
    acc += raw; frames++; slowT += raw;
    if (slowT > 3) {
      const avg = acc / frames;
      if (prefs.quality === 'auto' && !params.get('q')) {
        if (avg > 1 / 26 && view.scale > 0.6) { view.scale = Math.max(0.6, view.scale - 0.15); view.resize(); }
        else if (avg < 1 / 55 && view.scale < 1) { view.scale = Math.min(1, view.scale + 0.05); view.resize(); }
      }
      slowT = acc = frames = 0;
    }
  };
  requestAnimationFrame(loop);

  lifecycle(() => {
    app.persist(); app.input.reset(); app.keys.clear();
    if (app.screen === 'play' && app.mode === 'solo' && !$('panel').open && !demo) app.openPanel('menu');
  }, () => { last = performance.now(); });

  progress.mount({
    hosts: [$('labs-host'), $('labs-host-2')],
    boards: { 'launch-v1': 'Fastest launch' },
    describe,
    formatScore: (s) => fmtTime(TIME_BOARD - s),
    apply: () => { app.bank = null; if (app.screen === 'title') app.toTitle(); else app.refreshTitle(); },
    ready(client) { app.client = client; app.net.attach(client); },
  });
  // If the SDK never arrives, say so instead of spinning forever.
  setTimeout(() => { if (!app.client) { app.sdkFailed = true; if (app.mode === 'coop') app.netStatus('offline'); } }, 6000);
  const watch = setInterval(() => {
    if (app.client) return clearInterval(watch);
    if (document.querySelector('.labs-offline')) { clearInterval(watch); app.sdkFailed = true; $('coop-sub').textContent = 'Unavailable offline'; if (app.mode === 'coop') app.netStatus('offline'); }
  }, 500);
}

function memoryProgress() {
  let data = EMPTY;
  return {
    get data() { return data; },
    checkpoint(d) { if (validSave(d)) data = d; }, hold() {}, start() {}, menu() {}, finish(s, d) { if (d) this.checkpoint(d); },
    mount(o) { import('/sdk/labs.js').then(({ createLabs }) => o.ready(createLabs({ game: 'rocket-factory' }))).catch(() => { const n = document.createElement('small'); n.className = 'labs-offline'; o.hosts[0].after(n); }); },
  };
}

boot().catch((e) => { console.error(e); fail('Something went wrong while loading. Check your connection and try again.'); });
