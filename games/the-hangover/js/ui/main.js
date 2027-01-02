// Entry point.
const q = new URLSearchParams(location.search);
const $ = id => document.getElementById(id);

async function boot() {
  if (q.has('trailer') || q.has('capture')) return (await import('./capture.js')).bootCapture(q);
  const [{ createView }, { createSound }, { openSession, present }, { Controls }, { Hud, el }, { CHAPTERS }, { TUNE }, { audioSession }, { sandbox }] = await Promise.all([
    import('./view.js'), import('../sound/index.js'), import('./session.js'), import('./controls.js'), import('./hud.js'), import('../core/chapters.js'), import('../core/tuning.js'), import('../../../audio-session.js'), import('./capture.js')]);
  const sound = createSound({});
  audioSession({ connect: (ctx, out) => sound.attach(ctx, out) });
  const view = await createView($('game'), { tier: q.get('q') || undefined, settings: { shake: 1, flash: 1, motion: 1 } });
  const size = () => view.R.resize(innerWidth, innerHeight); size(); addEventListener('resize', size);
  const controls = new Controls($('surface'), $('pad'), { menuKey: a => hud.menuKey(a) });
  const hud = new Hud(controls); hud.artUrl = view.assets.url;
  let g = null, acc = 0, last = performance.now();
  const play = async (id, scene = 0) => {
    $('screens').replaceChildren(); $('loading').hidden = false; g?.stop(); hud.reset(); sound.stopAll();
    g = await openSession(view, sound, id, { scene, auto: q.has('auto'), quick: q.has('quick') });
    controls.attach(g); controls.enabled = true; hud.show(true); $('loading').hidden = true; window.__game = { g, view, sound };
  };
  const menu = () => { const d = el('div', 'dev'); for (const c of CHAPTERS) { const b = el('button', '', c.title); b.onclick = () => play(c.id); d.append(b); } $('screens').replaceChildren(d); controls.enabled = false; hud.show(false); };
  const frame = now => {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (!g) return;
    acc += dt; let n = 0;
    while (acc >= TUNE.stepSec && n++ < TUNE.maxStepsPerFrame) { controls.poll(TUNE.stepSec); g.step(TUNE.stepSec); acc -= TUNE.stepSec; }
    if (n >= TUNE.maxStepsPerFrame) acc = 0;
    present(view, sound, g, dt); hud.update(g, view);
    if (g.state === 'failed') g.retry();
    if (g.state === 'done') { const i = CHAPTERS.findIndex(c => c.id === g.chapter.id); g.stop(); g = null; i >= 0 && CHAPTERS[i + 1] ? play(CHAPTERS[i + 1].id) : menu(); }
  };
  requestAnimationFrame(frame);
  if (q.get('ch')) play(q.get('ch'), +(q.get('scene') || 0)); else if (q.get('place') || q.get('game')) play(sandbox(q)); else menu();
}
boot().catch(e => { console.error(e); document.body.dataset.screen = 'error'; $('loading').hidden = false; $('loadTitle').textContent = 'Something went wrong'; $('loadText').textContent = e.message; });
