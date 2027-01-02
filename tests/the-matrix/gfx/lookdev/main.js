// Look-dev harness. Serve with `node tests/the-matrix/gfx/shoot.mjs --serve` and open
// /tests/the-matrix/gfx/lookdev/?scene=lobby&look=lobby&q=high
import { createView } from '../../../../games/the-matrix/app/view.js';
import { Game, flush } from '../../../../games/the-matrix/core/game.js';
import { makeEnv } from '../../../../games/the-matrix/core/headless.js';
import { SETS } from '../../../../games/the-matrix/core/registry.js';
import { SCENES, LOOK_SCENE, makeDef } from './scenes.js';

const Q = new URLSearchParams(location.search), cap = Q.has('cap');
if (cap) document.body.classList.add('cap');
const settings = { shake: 1, flash: 1, motion: 1 };
const V = await createView(document.getElementById('scene'), { tier: Q.get('q') || 'high', capture: cap, settings, sets: SETS });
V.resize(innerWidth, innerHeight);
addEventListener('resize', () => V.resize(innerWidth, innerHeight));
let g = null, cur = null;

const L = window.L = {
  V, R: V.R, settings, scenes: Object.keys(SCENES), looks: LOOK_SCENE,
  get g() { return g; },
  async load(name, o = {}) {
    if (!SCENES[name] && LOOK_SCENE[name]) { o = { look: name, ...o }; name = LOOK_SCENE[name]; }
    const s = SCENES[name], def = o.set ? SETS[o.set] : makeDef(name, o); SETS[def.id] = def; cur = s;
    if (g) g.stop();
    g = new Game(makeEnv({ loadSet: (g, d, p) => V.loadSet(g, d, p) }), { seed: 1 });
    const cast = o.cast === '' ? [] : s?.cast || [];
    await V.preload({ cast: cast.map(c => c[0]), sets: [def.id] });
    await g.start({ id: 'lookdev', lines: {}, sets: [def.id], mode: true, beats: [{ id: 'b', set: def.id, stage: { variant: o.variant || '', look: o.look }, async run(g) {
      cast.forEach(([c, x, y, z, yaw], i) => g.spawn('a' + i, c, [x, y, z, yaw], { mode: 'fixed' }));
      await g.until(() => false);
    } }] }, 0);
    for (let i = 0; i < 20 && (g.loading || i < 2); i++) { if (g.loading) await g.loading; await flush(); }
    g.post.fade = 0;
    if (o.over) g.look(g.lookId, o.over, 0);
    if (o.post) g.grade(o.post, true);
    L.cam(o.cam || s?.cam, o.aperture ?? 0);
    await L.step(o.frames ?? 3);
    return V.R.stats();
  },
  cam(c, aperture = 0, focus) { if (!c) return; g.cam.shot({ pos: c.slice(0, 3), look: c.slice(3, 6), fov: c[6] || 50, aperture, focus }); },
  async step(n = 1, dt = 1 / 30) { for (let i = 0; i < n; i++) { await g.advance(1, dt); V.frame(g, g.dt ?? dt, dt); } V.R.renderer.getContext().finish(); },
  // Average milliseconds per frame over n frames.
  async bench(n = 20) { const gl = V.R.renderer.getContext(), px = new Uint8Array(4); await L.step(2); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t = performance.now(); await L.step(n); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return (performance.now() - t) / n; },
  ready: true,
};
if (!cap) {
  const ui = document.getElementById('ui');
  const sel = document.createElement('select'); for (const k of [...Object.keys(SCENES), ...Object.keys(LOOK_SCENE)]) sel.add(new Option(k, k));
  sel.value = Q.get('scene') || Q.get('look') || 'lobby'; const info = document.createElement('div'); ui.append(sel, info);
  const go = () => L.load(sel.value, { look: Q.get('look') || undefined, mat: Q.get('mat') || undefined }); sel.onchange = go; await go();
  let last = performance.now(), yaw = 0, drag = null;
  addEventListener('pointerdown', e => { if (e.target.tagName === 'CANVAS') drag = [e.clientX, yaw]; }); addEventListener('pointerup', () => (drag = null));
  addEventListener('pointermove', e => { if (!drag || !cur) return; yaw = drag[1] + (e.clientX - drag[0]) * 0.005; const c = cur.cam, dx = c[0] - c[3], dz = c[2] - c[5], s = Math.sin(yaw), k = Math.cos(yaw); g.cam.pos = [c[3] + dx * k - dz * s, c[1], c[5] + dx * s + dz * k]; });
  const loop = async now => { const dt = Math.min(0.1, (now - last) / 1000); last = now; if (g && !g.loading) { await g.advance(1, dt); V.frame(g, dt, dt); const s = V.R.stats(); info.textContent = `${s.tier} ${s.frameMs}ms calls ${s.calls} tris ${s.tris} lights ${s.lights}/${s.lightsTotal}`; } requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
