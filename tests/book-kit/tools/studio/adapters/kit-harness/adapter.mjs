// Drives the kit harness (tests/book-kit/harness) so kit owners can use capture, compare, loops and trailers.
//   studio capture my-shots.json /tmp/out
//   { "game": "kit-harness", "demo": "./cast.js", "query": "src=repo",
//     "shots": [ { "id": "front", "scene": "view=face;yaw=0" }, { "id": "close", "cam": { "face": 0 } } ] }
// `demo` and `query` may sit on the list, in defaults or on one shot. `scene` goes to the demo's shot(name).
// Per shot: env, look, exposure, features ({ ssr: false }). For an engine debug view use "query": "debug=albedo".
export const query = ({ shot }) => {
  const p = new URLSearchParams('fixed');
  if (shot?.demo) p.set('scene', /^[./]/.test(shot.demo) ? shot.demo : `./${shot.demo.replace(/(\.js)?$/, '.js')}`);
  return p.toString();
};

export default {
  slug: 'kit-harness', title: 'book-kit harness', path: '/tests/book-kit/harness/index.html', tierParam: 'tier', hook: 'KIT', reuse: 20,
  ready: () => { if (window.KIT?.error) throw new Error(window.KIT.error); return !!window.KIT?.ready; },
  engine: () => window.KIT.engine,
  init(ctx) {
    const e = window.KIT.engine, c = e.camera;
    ctx.home = { pos: c.position.clone(), quat: c.quaternion.clone(), fov: c.fov, near: c.near, far: c.far, env: e.journal?.env, look: e.journal?.look };
    ctx.touched = {};
  },
  async load(shot, ctx) {
    const K = window.KIT, e = K.engine, c = e.camera, h = ctx.home, T = ctx.touched;
    // Undo what the previous shot in this page changed.
    c.position.copy(h.pos); c.quaternion.copy(h.quat); c.near = h.near; c.far = h.far; if (c.isPerspectiveCamera) c.fov = h.fov; c.updateProjectionMatrix(); c.updateMatrixWorld();
    if (T.env) e.setEnvironment(h.env || 'default');
    if (T.look) e.setLook(h.look || 'neutral');
    if (T.features) { e.impl.setFeatures?.(T.features); e.impl.setTier?.(e.q); }
    ctx.touched = { env: !!shot.env, look: !!shot.look, features: null };
    if (shot.features && e.impl.setFeatures) {
      const F = e.impl.features || {}, back = {};
      for (const k of Object.keys(shot.features)) { const key = { taa: 'aa', fxaa: 'aa', volumetrics: 'vol', motionBlur: 'mblur', exposure: 'meter', shadows: 'shadow' }[k] || k; if (key in F) back[key] = F[key]; }
      if (back.shadow !== undefined) Object.assign(back, { cascades: F.cascades, localShadows: F.localShadows });
      e.impl.setFeatures(shot.features); ctx.touched.features = back;
    }
    if (shot.env) e.setEnvironment(shot.env); // before the demo, which may adjust it
    if (shot.scene !== undefined) await K.shot(shot.scene, shot.opts);
  },
  step(dt, { speed = 1, draw = true }) {
    const K = window.KIT, d = dt * speed;
    // KIT.step also draws for host-embedded modes, where engine.render draws nothing.
    if (draw) return K.step(1, d);
    const r = K.demo.update?.(d); K.engine.update(d); return r;
  },
  // Only used when a host renderer draws; otherwise the engine settles by itself.
  redraw() { window.KIT.step(1, 0); },
  camera: () => false,
  ownsLook: true,
  state() { const e = window.KIT.engine; return { time: e.time, aa: e.impl.features?.aa, tier: e.q.name, embed: new URLSearchParams(location.search).get('embed') || undefined }; },
  actions: {
    shot: name => window.KIT.shot(name),
    env: ({ to, over = 0 }) => window.KIT.engine.setEnvironment(to, over),
    look: ({ to, over = 0 }) => window.KIT.engine.setLook(to, over),
    pulse: ({ name = 'flash', amount = 1, seconds = 0.3 }) => window.KIT.engine.pulse(name, amount, seconds),
  },
};
