// Runs inside a page opened with ?trailer=1. Stages fixed views and measures them.
// Exposes window.S, with T (the capture hook), V (view), G (renderer) and M (game modules).
window.READY = (async () => {
  const M = {};
  for (const f of ['js/chars.js', 'js/view.js', 'core/looks.js', 'js/models.js', 'js/creatures.js', 'js/world.js', 'js/fx.js', 'js/light.js', 'core/mood.js', 'core/tuning.js', 'core/data.js']) Object.assign(M, await import(new URL(f, location.href).href));
  M.THREE = await import(new URL('js/three.js', location.href).href);
  const T = window.__TRAILER__, V = T.view, G = T.gfx;
  Object.assign(window, { M, T, V, G });
  let key = null, held = [];
  const drop = () => { for (const o of held) o.dispose ? o.dispose() : o.removeFromParent(); held = []; };
  const S = window.S = { held: () => held };

  /** Mean, 5th and 95th percentile brightness of the frame on screen. */
  S.measure = () => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 36; const x = c.getContext('2d'); x.drawImage(G.canvas, 0, 0, 64, 36);
    const d = x.getImageData(0, 0, 64, 36).data, L = [];
    for (let i = 0; i < d.length; i += 4) L.push(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]);
    L.sort((a, b) => a - b);
    return { mean: Math.round(L.reduce((a, b) => a + b) / L.length), p5: Math.round(L[(L.length * 0.05) | 0]), p95: Math.round(L[(L.length * 0.95) | 0]) };
  };
  /** Draws enough frames for exposure and antialiasing to settle, and counts the cost of the last. */
  S.draw = (n = 2) => {
    const info = G.r.info; T.settle?.();
    for (let i = 1; i < n; i++) T.step(1 / 30);
    info.autoReset = false; info.reset(); T.step(1 / 30);
    const calls = info.render.calls, tris = info.render.triangles; info.autoReset = true;
    const mt = G.metered?.();
    return { calls, ktris: Math.round(tris / 1000), ...S.measure(), errors: G.shaderErrors, ...(mt ? { avg: +mt.avg.toFixed(3), gain: +mt.gain.toFixed(2) } : {}) };
  };
  /** An empty set. `env` may be 'env/kind'. */
  S.scene = async (env = 'plains', mood = 'day', seed = 1, bare = false) => {
    drop(); const k = [env, mood, seed, bare].join();
    if (k === key && !T.m) { T.camera(null); return; }
    const [e, kind] = env.split('/');
    await T.scene(e, mood, seed, kind ? { kind } : {}, bare ? L => { L.solids = []; L.decor = []; } : undefined); key = k;
  };
  const sunSide = () => Math.atan2(G.lightDir.x, G.lightDir.z) - 0.7;
  S.cam = (pos, look, fov = 50, o = {}) => T.camera(() => ({ pos, look, fov, ...o }));

  /** A beat of a chapter. how: 'play' (arg seconds in), 'talk' (arg line), 'face' (arg speaker). */
  S.shot = async (id, beat, how = 'play', arg = 1.5, o = {}) => {
    drop(); key = null; const t0 = performance.now();
    await T.chapter(id, beat, { seed: 3, mood: o.mood, hud: o.hud }); const load = Math.round(performance.now() - t0), m = T.m;
    if (how === 'play') { T.until(() => m.phase === 'play', 20); T.skip(arg); }
    else {
      T.until(() => m.phase === 'talk' || m.phase === 'play', 20); T.hold(true);
      const u = m.ui;
      if (u?.kind === 'lines') { const i = how === 'face' ? u.lines.findIndex(l => l[0] === arg) : arg; u.i = Math.max(0, Math.min(i, u.lines.length - 1)); }
      T.skip(2);
      if (how === 'face') {
        const b = V.bodyOf(arg); if (b?.fig) {
          b.root.updateMatrixWorld(true); const h = b.fig.bones[5].getWorldPosition(b.root.position.clone()); h.y += (0.07 * b.fig.height) / 1.8;
          const a = b.root.rotation.y + 0.45, d = 0.95;
          S.cam([h.x + Math.sin(a) * d, h.y + 0.02, h.z + Math.cos(a) * d], [h.x, h.y - 0.04, h.z], 32); T.skip(0.5);
        }
      }
    }
    return { env: m.env + (V.W.site?.kind ? '/' + V.W.site.kind : ''), mood: m.mood, load };
  };
  /** A view across an empty set, turned `a` radians from the sun. */
  S.view = async (env, mood = 'day', o = {}) => {
    const { a = 2.7, d = 10, h = 3, ly = 2, seed = 1, fov = 55 } = o;
    await S.scene(env, mood, seed); key = null; T.extra('Kaladin', 0, 0, { yaw: 0.5 });
    const A = Math.atan2(G.lightDir.x, G.lightDir.z) + a; S.cam([Math.sin(A) * d, h, Math.cos(A) * d], [0, ly, 0], fov, { dof: 0 }); T.skip(0.5);
    return { env, mood };
  };
  const lookOf = (name, o) => {
    const ctx = M.lookCtx(T.app.C, o.at ?? 300, { ideal: o.ideal ?? 2, fight: !!o.fight });
    return { ...(o.foe ? M.foeLook(o.foe, name, ctx) : M.lookFor(name, o.kind || '', o.note || '', ctx)), ...(o.over || {}) };
  };
  const body = (name, o) => {
    const b = new M.Body(lookOf(name, o), { weapon: o.weapon ?? (o.fight ? undefined : null), low: !!o.low, fine: true, env: o.env });
    V.layer.add(b.root); held.push(b); b.root.position.y = b.hover;
    const f = b.fig;
    if (f) { f.play(o.anim || 'idle', 0); f.cur.t = o.t ?? 0.3; if (f.wake()) { f.face.blink = 99; if (o.face) { f.express(o.face); f.mouth(o.face.open || 0, o.face.round || 0, o.face.wide || 0); f.face.w.set(f.face.want); f.face.rigs.forEach(r => r.apply(f.face.w)); } } }
    return b;
  };
  const pose = (b, o) => { b.update(0.001, G.cam); if (b.cr) { b.cr.t = o.t ?? 1; for (let i = 0; i < 20; i++) b.cr.update(0.05, o.speed || 0, o.windup || 0, false); } b.root.updateMatrixWorld(true); };
  /** One character, creature or foe on a bare set. o: env, mood, d, yaw, anim, t, face, at, fight, foe, kind, over. */
  S.fig = async (name, o = {}) => {
    await S.scene(o.env || 'plains', o.mood || 'day', 1, true);
    const cam = o.cam ?? sunSide(), b = body(name, o); b.root.rotation.y = cam + (o.yaw ?? 0.4); pose(b, o);
    let q, d = o.d ?? 2.2, y;
    if (b.fig) { q = b.fig.bones[5].getWorldPosition(new M.THREE.Vector3()); y = o.y ?? q.y - 0.1 - (d > 1.2 ? 0.17 : 0); if (d > 3.5) y = o.y ?? b.height * 0.52; if (o.dy !== undefined) { y = q.y + (o.dy * b.fig.height) / 1.8; V.keyK = 1; } }
    else { q = { x: 0, z: 0 }; d = o.d ?? b.height * 3.2; y = o.y ?? b.height * 0.5 + b.hover; }
    S.cam([q.x + Math.sin(cam) * d, y + (o.up ?? (b.fig ? 0.05 : d * 0.15)), q.z + Math.cos(cam) * d], [q.x, y, q.z], o.fov || 36, { dof: 0 });
    return { env: o.env || 'plains', mood: o.mood || 'day' };
  };
  /** Several characters side by side: [[name, opts], ...]. */
  S.row = async (list, o = {}) => {
    await S.scene(o.env || 'plains', o.mood || 'day', 1, true);
    const cam = sunSide(), gap = o.gap || 1.1;
    list.forEach((e, i) => {
      const [name, q = {}] = Array.isArray(e) ? e : [e], p = { anim: 'idle', t: 1, ...o, ...q }, b = body(name, p), x = (i - (list.length - 1) / 2) * gap;
      b.root.position.set(Math.cos(cam) * x, b.hover, -Math.sin(cam) * x); b.root.rotation.y = cam + (p.yaw ?? 0.4); pose(b, p);
    });
    const fov = o.fov || 30, d = o.d || Math.max(3.6, (list.length * gap) / 2 / Math.tan((fov * Math.PI) / 360) / G.cam.aspect), y = o.y ?? 1.0;
    S.cam([Math.sin(cam) * d, y + 0.1, Math.cos(cam) * d], [0, y, 0], fov, { dof: 0 });
    return { env: o.env || 'plains', mood: o.mood || 'day' };
  };
  /** One prop or creature model, framed whole. */
  S.model = async (name, o = {}) => {
    await S.scene(o.env || 'plains', o.mood || 'day', 1, true);
    if (!M.lib.P.models[name]) throw new Error('No model ' + name);
    const D = M.model(name), cam = sunSide(); let obj;
    if (M.lib.P.rigs[name]) { obj = new M.Creature(name, 1); obj.t = o.t ?? 1; for (let i = 0; i < 20; i++) obj.update(0.05, o.speed || 0, o.windup || 0, false); }
    else obj = M.prop(name);
    const r = obj.root || obj; V.layer.add(r); held.push(obj); r.rotation.y = cam + (o.yaw ?? 0.6);
    const R = Math.hypot(...D.size) / 2, d = o.d ?? R * 2.1, y = D.min[1] + D.size[1] / 2;
    S.cam([Math.sin(cam) * d, y + d * (o.up ?? 0.25), Math.cos(cam) * d], [0, y, 0], 40, { dof: 0 });
    return { env: o.env || 'plains', mood: o.mood || 'day', tris: D.idx.length / 3 };
  };
  /** Runs one entry of a shot list. */
  S.run = async ([, a, b, how, arg, o]) => {
    const r = how === 'fig' ? await S.fig(a, b || {}) : how === 'row' ? await S.row(a, b || {}) : how === 'model' ? await S.model(a, b || {}) : how === 'view' ? await S.view(a, b, arg || {}) : await S.shot(a, b, how, arg, o || {});
    return { ...r, ...S.draw() };
  };
})();
