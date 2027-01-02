// Cost of a busy scene in the real engine: twenty figures, a rider, a carried baby and a crowd behind them.
//   node tests/shrek-the-third/tools/shot.mjs --script tests/shrek-the-third/beasts/bench.mjs [--q low]
// Prints build time, per-frame animation cost, triangles and draw calls.
const CAST = ['shrek', 'fiona', 'donkey', 'puss', 'artie', 'charming', 'merlin', 'lillian', 'snow', 'doris', 'hook', 'pirate', 'knight', 'witch', 'townsman', 'townswoman', 'pig', 'wolf', 'horse', 'baby'];
const BASES = ['idle', 'hands_hips', 'idle_happy', 'idle_proud', 'idle_nervous', 'idle', 'idle', 'idle', 'cheer', 'arms_crossed', 'fight_idle', 'fight_idle', 'idle', 'laugh_loop', 'idle', 'clap', 'idle_happy', 'idle', 'idle', 'idle'];

export default {
  set: 'meadow', cast: CAST,
  run(g) {
    const M = g.setDef.marks || {}, o = g.where(M.center ? 'center' : M.start ? 'start' : [0, 0, 0]).pos;
    for (const id of ['crate1', 'crate2']) g.prop(id)?.remove();
    const acts = CAST.map((c, i) => {
      const row = i < 7 ? 0 : i < 14 ? 1 : 2, k = i - row * 7, n = row === 2 ? 6 : 7;
      return g.spawn('c' + i, c, [o[0] + (k - (n - 1) / 2) * 1.7 + row * 0.6, o[1], o[2] - row * 2.6, (k - 3) * -0.08], { base: BASES[i], seed: i + 1, solid: false });
    });
    acts[11].hold('sword'); acts[5].hold('sword');
    acts[12].attach(acts[18], [0, 1.5, 0], { socket: 'seat', base: 'ride' });
    acts[19].attach(acts[0], [0, 1.1, 0.6], { socket: 'carry', base: 'carried' }); acts[0].pose('hold_baby');
    acts[14].mode = 'fixed'; acts[14].ctrl = () => true; acts[14].speed = 1.6; acts[14].moveDir = [0, 0, 1];
    acts[2].speaking = { t: 0, dur: 99, emo: 'excited', int: 0.8, text: 'Are we there yet?' }; g.every(dt => { acts[2].speaking.t += dt; });
    g.cam.shot({ pos: [o[0] + 0.4, o[1] + 3.0, o[2] + 8.5], look: [o[0] + 0.4, o[1] + 1.0, o[2] - 2.5], fov: 50, aperture: 0 });
    g.view(V => {
      const cr = V.cast.crowd(200, { kind: 'townsfolk', anim: 'cheer', area: [o[0] - 16, o[2] - 22, o[0] + 16, o[2] - 10], y: o[1], yaw: 0, seed: 3 });
      V.scene.add(cr.object); window.__crowd = cr; return dt => cr.update(dt);
    });
  },
  shots: [{ t: 0, run: async (g, C) => {
    await C.seek(2, 2); await C.step(1 / 30);
    const V = C.V, figs = [...V.figs.entries()];
    const ctx = { ground: (x, y) => y, camera: V.camera, g, V, held: {} };
    const t0 = performance.now(), N = 60;
    for (let i = 0; i < N; i++) for (const [a, f] of figs) { ctx.dist = V.camera.position.distanceTo(f.fig.root.position); f.fig.update(1 / 60, a, ctx); }
    const ms = (performance.now() - t0) / N;
    let tris = 0, fur = 0, meshes = 0; const lods = [0, 0, 0];
    for (const [, f] of figs) { const s = f.fig.stats?.() || {}; tris += s.tris || 0; fur += s.fur || 0; lods[s.lod || 0]++; f.fig.root.traverseVisible(m => { if (m.isMesh) meshes++; }); }
    const { buildModel } = await import('/games/shrek-the-third/beasts/build/index.js');
    const b0 = performance.now(); for (const c of CAST) buildModel(c, undefined, { detail: V.cast.beasts.sys?.detailFor?.(c) ?? 1 }); const build = (performance.now() - b0) / CAST.length;
    const r = { figures: figs.length, animMsPerFrame: +ms.toFixed(2), tris, furTris: fur, meshes, lods, buildMsEach: Math.round(build), crowd: window.__crowd && { drawn: window.__crowd.drawn, tris: window.__crowd.tris } };
    const stats = V.R.stats?.bind(V.R); V.R.stats = () => ({ ...(stats ? stats() : {}), bench: r }); // shows up in shot.mjs output
  } }, { t: 2.5, name: 'close', run: g => { g.cam.frame(g.actor('c2'), 'medium', { angle: 0.5, push: 0, blend: 0 }); } }],
};
