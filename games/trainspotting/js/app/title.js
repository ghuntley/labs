// The living backdrop behind the title: the five of them walking the city.
const PACE = 1.25, HOLD = 11;
// [id, across, behind, gait]
const LINE = [['renton', 0, 0, 'walk'], ['spud', 0.8, 0.6, 'walk'], ['sickboy', -0.8, 0.45, 'swagger'], ['begbie', 1.45, 1.4, 'swagger'], ['tommy', -1.45, 1.25, 'walk']];
// Where each walk starts, which way it goes along Z, and how the camera rides with it.
const WALKS = [
  { x: 1, z: -78, dir: 1, d: [6.5, 4.6], side: [0.3, -0.4], h: 1.0, ly: 1.25, fov: 38 },
  { x: 5, z: 150, dir: -1, d: [5.5, 4.8], side: [-1.6, 0.6], h: 1.3, ly: 1.2, fov: 40 },
  { x: 5, z: 70, dir: -1, d: [3.4, 3.0], side: [0.5, -0.2], h: 1.5, ly: 1.45, fov: 38 },
  { x: 1, z: -62, dir: -1, d: [7, 6], side: [-0.8, 0.8], h: 0.6, ly: 1.4, fov: 36 },
  { x: 5, z: 200, dir: 1, d: [5, 5.4], side: [2.2, 1.2], h: 1.4, ly: 1.25, fov: 40 },
];
const mix = (r, u) => r[0] + (r[1] - r[0]) * u;

export const titleScene = {
  id: 'title', set: 'princes', look: 'overcast', lookMod: { sat: 1.05, con: 1.12 }, grade: { grain: 0.25 },
  me: ['renton', [1, -78, 0]], cast: Object.fromEntries(LINE.slice(1).map(([id, a, b]) => [id, [id, [1 + a, -78 - b, 0]]])),
  need: ['bus', 'cab', 'hatch', 'saloon2', 'estate'],
  *run(g) {
    const crew = LINE.map(([id, a, b, gait]) => { const p = g.who(id); p.gait = gait; p.fixed = true; return { p, a, b }; });
    const cars = ['bus', 'cab', 'hatch', 'saloon2', 'estate'].map((m, i) => { const c = g.prop(m, [-2.6, i * 60], { ry: Math.PI }); c.v = 9; return c; });
    let W = WALKS[0], t = 0, n = 0;
    const put = snap => { for (const c of crew) { const x = W.x + c.a * W.dir, z = W.z + (t * PACE - c.b) * W.dir, ry = W.dir > 0 ? 0 : Math.PI; if (snap) c.p.place([x, z, ry]); else { c.p.b.x = x; c.p.b.z = z; c.p.b.ry = ry; c.p.b.y = g.w.height(x, z); } c.p.b.speed = PACE; } };
    g.every(dt => { t += dt; put(false); for (const c of cars) { c.z -= c.v * dt; if (c.z < -10) c.z += 300; } });
    const cam = (dt, S) => {
      const u = Math.min(1, t / HOLD), d = mix(W.d, u), s = mix(W.side, u) * W.dir, z = W.z + t * PACE * W.dir, y = g.w.height(W.x, z);
      const asp = S?.v?.cam.aspect || 1.6, fov = W.fov, half = Math.tan(fov * Math.PI / 360) * d;
      // keep the gang clear of the menu: to the right on wide screens, above it on tall ones
      const tall = asp < 1, off = tall ? 0 : half * asp * 0.36 * W.dir, drop = tall ? half * 0.75 : 0;
      return { pos: [W.x + s - off, y + W.h, z + d * W.dir], at: [W.x - off, y + W.ly - drop, z], fov };
    };
    for (;;) {
      W = WALKS[n++ % WALKS.length]; t = 0; put(true); g.cam({ mode: 'fn', fn: cam }); g.fade(0, 0.5);
      yield HOLD - 0.5; yield g.fade(1, 0.5);
    }
  },
};
