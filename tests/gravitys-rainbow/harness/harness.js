// Test bench for art. ?set=roof&q=high&gfx=webgl&scene=./custom.js
// A custom scene module exports default async (H) => ({ shots: { name: {pos, at, fov} | fn }, update }).
import { createEngine } from '/games/gravitys-rainbow/js/gfx/engine.js';
const q = new URLSearchParams(location.search), H = window.H = { ready: false, shots: {} };
try {
  const E = H.engine = await createEngine({ canvas: document.getElementById('c'), tier: q.get('q') || 'high', gfx: q.get('gfx') || 'webgl', fixed: true });
  E.dyn = 1; E.q = { ...E.q, scale: 1, maxPx: 1e8 }; E.resize(innerWidth, innerHeight, 1);
  for (const m of (q.get('mods') ?? 'fx,props,cast').split(',').filter(Boolean)) { const s = await (await import(`/games/gravitys-rainbow/js/${m}/index.js`)).install(E); E.add(s); }
  if (q.get('set')) {
    const set = H.set = await E.loadSet(q.get('set')); E.services.fx?.enter(set);
    Object.assign(H.shots, set.shots);
    if (!Object.keys(H.shots).length) for (const [k, [x, y, z, yaw]] of Object.entries(set.layout.marks).slice(0, 3)) H.shots[k] = { pos: [x, y + 1.6, z], at: [x + Math.sin(yaw) * 5, y + 1.4, z + Math.cos(yaw) * 5], fov: 62 };
  }
  if (q.get('scene')) { const r = await (await import(q.get('scene'))).default(H); Object.assign(H.shots, r?.shots || {}); if (r?.update) E.add(r); }
  H.shot = async name => {
    const s = typeof name === 'string' ? H.shots[name] : name; if (!s) throw new Error('no shot ' + name);
    if (typeof s === 'function') return s(H);
    await s.before?.(H);
    // a shot may stage the set: { events: ['rainbow', ['lit', 3, true]], scroll: 20 }
    if (H.staged || s.events) { H.set?.event('reset', [], true); H.staged = !!s.events; for (const e of s.events || []) { const [n, ...a] = [].concat(e); H.set?.event(n, a, true); } }
    if (s.scroll !== undefined) H.set?.scroll?.(s.scroll);
    E.camera.position.set(...s.pos); E.camera.fov = s.fov || 60; E.camera.updateProjectionMatrix(); E.camera.lookAt(...s.at); E.camera.updateMatrixWorld();
    E.fx.focus.value = s.focus || E.camera.position.distanceTo({ x: s.at[0], y: s.at[1], z: s.at[2] }); E.fx.aperture.value = s.aperture || 0;
  };
  H.step = (n = 1, dt = 1 / 30) => { for (let i = 0; i < n; i++) E.frame(dt); };
  const first = q.get('shot') || Object.keys(H.shots)[0]; if (first) await H.shot(first);
  H.ready = true;
  if (q.has('live')) { let t = performance.now(); const f = n => { E.frame(Math.min(0.05, (n - t) / 1000)); t = n; requestAnimationFrame(f); }; requestAnimationFrame(f); }
} catch (e) { H.error = String(e.stack || e); console.error(e); }
