// The places of the campaign. Collision, named spots and the props the view draws.
import { World, trunk, onTrunk, trunkN, shelf, rock, pond, clump, slab, branch, grow } from './world.js';
import { add, sub, madd, norm, dist, len, rng, qlook, qi, qaxis, qeuler, mix3, clamp, dot, scale, cross } from './math.js';

const PI = Math.PI;

/** Hollow tunnels and rooms. Nodes are [x,y,z,r]; links join them. */
function warren(w, nodes, links) {
  const names = Object.keys(nodes), P = n => nodes[n].slice(0, 3);
  const adj = {};
  for (const n of names) { const [x, y, z, r] = nodes[n]; w.hollow([x, y, z], [x, y + 0.01, z], r); w.mark(n, [x, y, z]); adj[n] = []; }
  for (const [a, b, r = 4.5] of links) { w.hollow(P(a), P(b), r); adj[a].push(b); adj[b].push(a); }
  w.rooms = nodes; w.links = links;
  const nearest = p => names.reduce((m, n) => (dist(P(n), p) < dist(P(m), p) ? n : m), names[0]);
  const hops = (from, to) => {
    const prev = { [from]: null }, q = [from];
    while (q.length) { const n = q.shift(); if (n === to) break; for (const m of adj[n]) if (!(m in prev)) { prev[m] = n; q.push(m); } }
    const out = []; for (let n = to; n != null; n = prev[n]) out.unshift(n); return out;
  };
  const seg = (p, a, b) => { const A = P(a), B = P(b), ab = sub(B, A); return dist(p, madd(A, ab, clamp(dot(sub(p, A), ab) / dot(ab, ab), 0, 1))); };
  const ends = p => {
    const n = nearest(p); if (dist(P(n), p) < nodes[n][3] * 0.8) return [n];
    let best = null, bd = 1e9; for (const [a, b] of links) { const d = seg(p, a, b); if (d < bd) { bd = d; best = [a, b]; } }
    return bd < dist(P(n), p) - nodes[n][3] + 3 ? best : [n];
  };
  w.path = (a, b) => {
    const L = dist(a, b); if (L < 3 || !w.ray(a, norm(sub(b, a)), L, 1)) return null;
    let best = null, bl = 1e9;
    for (const s of ends(a)) for (const g of ends(b)) {
      const h = hops(s, g); let l = dist(a, P(s)) + dist(b, P(g)); for (let i = 1; i < h.length; i++) l += dist(P(h[i - 1]), P(h[i]));
      if (l < bl) { bl = l; best = h; }
    }
    // head for the furthest node in sight
    for (let i = best.length - 1; i >= 0; i--) { const q = P(best[i]), l = dist(a, q); if (l > 2 && !w.ray(a, norm(sub(q, a)), l, 0.8)) return q; }
    return P(best[dist(a, P(best[0])) < 2.5 && best.length > 1 ? 1 : 0]);
  };
  w.prop('warren', [0, 0, 0], { nodes, links, style: w.style });
  return w;
}

function dress(w, ...a) { w.dressing = a; } // applied once the marks are known, so that none is buried
function sprout(w, tr, r, n, y0, y1, a0 = -1.6, a1 = 1.6, kinds = ['fan', 'fan', 'ledge', 'parasol', 'podbush']) {
  for (let i = 0; i < n; i++) {
    const k = kinds[i % kinds.length], a = r.range(a0, a1), y = y0 + (y1 - y0) * (i + r()) / n;
    if (w.keep?.some(([ka, ky, kr]) => Math.abs(ka - a) * tr.r < kr && Math.abs(ky - y) < kr)) continue;
    const ang = w.ang ? w.ang(a) : a;
    if (Object.values(w.marks).some(p => dist(p, onTrunk(tr, ang, y, 10)) < 26)) continue;
    if (k === 'fan' || k === 'ledge') shelf(w, tr, ang, y, r.range(7, 16), { kind: k });
    else grow(w, tr, k, ang, y, r.range(5, 11));
  }
}
// Trunk places put the trunk behind the origin so that the play area faces +Z.
function trunkWorld(R, o = {}) {
  const w = new World({ radius: o.radius || 520, center: o.center || [0, 0, 60], tide: o.tide });
  w.tr = trunk(w, 0, -R, R, o.y0 ?? -4000, o.y1 ?? 4000, o.x || {});
  w.on = (a, y, off = 0) => onTrunk(w.tr, PI / 2 - a, y, off); // a in radians east of the front
  w.ang = a => PI / 2 - a;
  return w;
}
const M = (w, o) => Object.assign(w.marks, o);

/** The Smoke Ring as Kendy sees it from outside. */
export const RING = { at: [0, -0.28, -1], dist: 2.3, tilt: 0.6, gold: [-900, -500, -900] };
/** Axes of the ring in view space. Its own Y is the axis of the torus and Gold lies at (0.8, 0, 0.6). */
export function ringFrame({ at, dist = 3, tilt = 0.5, gold, spin = 0 }) {
  const f = norm(at), x = norm(cross(f, [0, 1, 0])), y = cross(x, f);
  const ry = norm(madd(scale(y, Math.cos(tilt)), f, -Math.sin(tilt)));
  const rz = norm(cross(x, ry)), rx = cross(ry, rz);
  if (gold) { const g0 = norm(gold), g = madd(g0, f, -dot(g0, f)); spin = Math.atan2(0.6, 0.8) - Math.atan2(dot(g, rz), dot(g, rx)); }
  const c = Math.cos(spin), s = Math.sin(spin);
  // makeRotationY: x' = c x - s z, z' = s x + c z
  const X = add(scale(rx, c), scale(rz, -s)), Z = add(scale(rx, s), scale(rz, c));
  return { X, Y: ry, Z, f, dist, point: (px, py, pz) => add(scale(f, dist), add(scale(X, px), add(scale(ry, py), scale(Z, pz)))) };
}

const R = ringFrame(RING), G0 = Math.atan2(0.6, 0.8);
/** A point of the ring as seen from orbit, `a` radians around it from Gold. */
export const onRing = (a, k = 1, h = 0) => scale(norm(R.point(Math.cos(G0 + a) * k, h, Math.sin(G0 + a) * k)), 1200);

const PLACES = {
  // ---------------------------------------------------------------- beyond the ring
  orbit() {
    const w = new World({ radius: 3000 }); w.env = 'orbit';
    w.prop('discipline', [-160, -60, 120], { q: qlook([0.3, 0.1, -1]) });
    w.onRing = onRing; const on = onRing;
    M(w, { start: [0, 0, 0], look: [0, -200, -1000], gold: on(0), grove: on(1.3), ponds: on(2.8), skimmer: on(4.4), carm: on(3.4), carm2: on(1.0), carm3: on(2.6, 1.03), carm4: on(4.3), voy: scale(R.f, 1200),
      t3: [900, 500, -700], gap1: on(0.9, 1.05, 0.08), gap2: on(2.3, 0.97), gap3: on(3.8, 1.05, -0.08), gap4: on(5.2, 1.0, 0.08) });
    w.lore = [[-500, 500, -700], [800, 100, -500]];
    return w;
  },
  space() {
    const w = new World({ radius: 900 }); w.env = 'space';
    M(w, { start: [0, 0, 0], look: [0, 0, -100], ring: [0, -500, 900], gold: [300, 200, -1500], stars: [-800, 600, -600] });
    w.lore = [[60, 30, -80], [-70, -20, 40]];
    return w;
  },

  // The view behind the title: the bend of an integral tree in low sun, its trunk rising out of sight.
  vista() {
    const w = new World({ center: [-300, 200, 300], radius: 3000 }); w.env = 'vista'; const r = rng(77);
    w.prop('hero', [0, 0, 0], { r: 75, seed: 5 }); w.shade = [-450, 250, 0];
    // laid out as seen from the eye: x right, y up (in half-heights of the frame), d metres away
    const eye = [-560, 170, 640], at = [-500, 360, 0], f = norm(sub(at, eye)), rt = norm(cross(f, [0, 1, 0])), up = cross(rt, f);
    const dirOf = (x, y) => norm(add(f, add(scale(rt, x * 0.55), scale(up, y * 0.55))));
    const P = (x, y, d) => madd(eye, dirOf(x, y), d);
    w.sky = { dir: norm(add(add(scale(rt, -1), [0, 0.55, 0]), scale(f, -0.35))), gold: [...dirOf(0.36, 0.45), 0.16] };
    for (const [x, y, d, s] of [[-1.0, 0.55, 5000, 60], [1.9, 0.6, 5500, 60]]) w.prop('treeFar', P(x, y, d), { s, yaw: r.range(-0.2, 0.2) + 0.01 });
    pond(w, P(-0.55, 0.5, 3000), 110); pond(w, P(0.6, 0.0, 1400), 24);
    for (const [x, y, d, s] of [[0.25, -0.08, 1200, 8], [0.6, 0.72, 1800, 13]]) rock(w, P(x, y, d), s, { seed: d });
    M(w, { start: eye, look: at, fly1: P(1.0, 0.1, 400), fly2: P(-0.6, 0.3, 600) });
    return w;
  },

  // ---------------------------------------------------------------- Quinn Tuft
  tuft() {
    const w = trunkWorld(110, { center: [0, 60, 80], radius: 420, y0: -400, tide: [0, -1.5, 0] }); w.env = 'dry';
    w.prop('tuft', [0, -70, -110], { r: 110, dry: true, dir: -1 });
    // the top of the foliage
    for (let i = 0; i < 9; i++) { const a = -1.3 + i * 0.33; w.ball(w.on(a, -75, 30), 55, { kind: 'foliage' }); }
    for (let i = 0; i < 6; i++) w.ball([-200 - i * 90, -90, -110 + (i % 2 ? 50 : -50)], 70, { kind: 'foliage' });
    w.prop('thicket', w.on(0.1, -12, 62), { to: w.on(0.27, 6, 52) });
    M(w, { start: w.on(0.1, -12, 62), look: w.on(0.45, 22, 40), top: w.on(0.45, 25, 40), lee: w.on(0.9, 20, 30), wind1: w.on(0.1, 48, 35), wind2: w.on(-0.5, 45, 35), wind: w.on(-1.0, 45, 40),
      sky: [-330, 110, 60], sky2: [-220, 80, 70], anchor: w.on(-1.0, 45, 2), arena: w.on(-0.9, 70, 90), far: w.on(0, 3000, 0), mus1: w.on(-0.7, 60, 110), mus2: w.on(-1.1, 20, 140), mus3: w.on(-0.5, 100, 120), up1: w.on(0.2, 120, 14), up2: w.on(0.25, 230, 14), up3: w.on(0.3, 330, 14) });
    w.lore = [w.on(1.2, 60, 30), w.on(-0.2, 150, 20), w.on(-1.4, 10, 80)];
    return w;
  },
  commons() {
    const w = new World({ radius: 400 }); w.env = 'hollow'; w.style = 'dry';
    warren(w, { start: [0, 30, 60, 6], t1: [10, 18, 30, 5], hut: [40, 14, 20, 9], t2: [-5, 6, 0, 6], hall: [0, 0, -45, 24], pen: [-45, -4, -50, 10], t3: [30, -6, -85, 6], mouth: [40, -14, -125, 18] },
      [['start', 't1'], ['t1', 'hut', 4], ['t1', 't2'], ['t2', 'hall', 6], ['hall', 'pen', 4.5], ['hall', 't3'], ['t3', 'mouth', 6]]);
    w.prop('cookpot', [0, -14, -45]); w.prop('hutIn', [14, -12, -52], { q: qlook([-1, 0, 0.5]) }); w.prop('hutIn', [-14, -12, -56], { q: qlook([1, 0, 0.5]) });
    w.prop('hutIn', [-12, -12, -30], { q: qlook([1, 0, -0.5]) }); w.prop('hutIn', [44, 9, 22], { q: qlook([-1, 0, 0]) });
    w.prop('treemouthIn', [44, -26, -132]); w.prop('crops', [30, -24, -122]);
    M(w, { look: [10, 18, 30], chair: [0, -8, -60], front: [0, -6, -48], side: [-10, -6, -44], side2: [10, -6, -42], gear1: [-8, -10, -38], gear2: [9, -9, -50], gear3: [-3, -11, -36], gear4: [12, -8, -36], rites: [40, -14, -118], pit: [44, -20, -132], sci: [42, 13, 20], sciFront: [35, 14, 20] });
    w.lore = [[-48, -4, -52], [46, 15, 24], [0, 12, -45]];
    return w;
  },

  // ---------------------------------------------------------------- the trunk
  trunk() {
    const w = trunkWorld(120, { center: [40, 150, 40], radius: 520, tide: [0, -1.2, 0] }); w.env = 'day'; const r = rng(3);
    w.keep = [[1.2, 150, 40], [0.5, 250, 25], [0.1, 330, 35]];
    dress(w, w.tr, r, 34, -100, 500, -0.8, 2.2);
    w.prop('stream', w.on(1.25, 150), { n: trunkN(w.ang(1.25)), len: 1200 });
    rock(w, w.on(1.15, 128, 6), 14, { seed: 2 });
    w.prop('dq', w.on(0.5, 250, 0.5), { n: trunkN(w.ang(0.5)), s: 6 });
    w.prop('den', w.on(0.1, 330, 0), { n: trunkN(w.ang(0.1)), s: 14 });
    w.prop('bigpond', [1300, 480, 150], { s: 110 });
    M(w, { start: w.on(0, -60, 8), look: w.on(0, 100, 10), c1: w.on(0.1, 0, 10), c2: w.on(0.2, 60, 10), c3: w.on(0.3, 110, 12), e1: w.on(0.75, 130, 18), water: w.on(1.2, 150, 16),
      mark: w.on(0.5, 250, 16), q1: w.on(0.52, 253, 3), q2: w.on(0.55, 250, 3), q3: w.on(0.52, 247, 3), q4: w.on(0.545, 246, 3),
      den: w.on(0.1, 330, 22), hole: w.on(0.1, 330, 6), denIn: w.on(0.1, 328, 10), denSide: w.on(0.22, 331, 16), east: [1300, 480, 150], fight: w.on(0.1, 330, 50) });
    w.lore = [w.on(-0.4, 40, 12), w.on(1.6, 200, 12), w.on(0.3, 400, 12)];
    return w;
  },
  high() {
    const w = trunkWorld(110, { center: [0, 200, 40], radius: 560, tide: [0, -0.4, 0] }); w.env = 'day'; const r = rng(4);
    w.keep = [[0, 0, 20], [0.4, 250, 40], [-0.3, 380, 30], [0, 480, 25]];
    dress(w, w.tr, r, 34, -80, 560, -1.6, 1.6, ['fan', 'parasol', 'fan', 'podbush', 'ledge']);
    w.prop('holes', w.on(0.2, 160, 0), { n: trunkN(w.ang(0.2)), s: 20 });
    w.prop('crack', w.on(-0.5, 300, 0), { n: trunkN(w.ang(-0.5)), s: 20 });
    w.prop('dq', w.on(0, 480, 0.5), { n: trunkN(w.ang(0)), s: 7 });
    const fans = [[-0.38, 370], [-0.25, 385], [-0.33, 400], [-0.2, 365]];
    fans.forEach(([a, y], i) => { shelf(w, w.tr, w.ang(a), y - 4, 7); w.mark('f' + i, w.on(a, y, 8)); });
    M(w, { start: w.on(0, -40, 10), look: w.on(0, 100, 10), l1: w.on(0, 20, 12), out1: w.on(0.1, 40, 80), out2: w.on(0.3, 80, 110), back: w.on(0.2, 110, 14),
      flock: w.on(0.2, 160, 30), holes: w.on(0.2, 160, 4), s1: w.on(0.35, 240, 4), s2: w.on(0.45, 255, 4), s3: w.on(0.4, 268, 4), s4: w.on(0.48, 238, 4), shells: w.on(0.4, 250, 25),
      fans: w.on(-0.3, 380, 28), mark: w.on(0, 480, 20), h1: w.on(-0.04, 484, 4), h2: w.on(0.04, 482, 4), h3: w.on(0, 476, 4), h4: w.on(0.05, 475, 4) });
    w.lore = [w.on(-0.5, 300, 10), w.on(0.8, 100, 12)];
    return w;
  },
  median() {
    const w = trunkWorld(100, { center: [0, 0, 60], radius: 520 }); w.env = 'day'; const r = rng(6);
    w.keep = [[0, 0, 60], [0.5, 120, 30], [-0.5, -100, 30], [0.3, -60, 20]];
    dress(w, w.tr, r, 40, -300, 300, -1.8, 1.8, ['parasol', 'podbush', 'fan', 'parasol']);
    shelf(w, w.tr, w.ang(0), 0, 45, { kind: 'hand' });
    w.prop('dq', w.on(0.3, -60, 0.5), { n: trunkN(w.ang(0.3)), s: 7, clean: true });
    w.prop('campfire', w.on(-0.45, -95, 14));
    shelf(w, w.tr, w.ang(-0.45), -104, 18, { kind: 'ledge' });
    w.prop('bigpond', [1500, -300, 700], { s: 130 });
    M(w, { start: w.on(0.5, 110, 20), look: w.on(0.5, 130, 0), h1: w.on(0.45, 125, 4), h2: w.on(0.55, 118, 4), h3: w.on(0.5, 108, 4), h4: w.on(0.58, 130, 4),
      tri: w.on(0.9, 160, 160), triFight: w.on(0.5, 120, 70), low: w.on(-0.2, -260, 20), d1: w.on(0, -190, 30), d2: w.on(0.2, -120, 30), mark: w.on(0.3, -60, 18),
      camp: w.on(-0.33, -93, 19), fire: w.on(-0.45, -95, 14), above: w.on(-0.6, 150, 20), s1: w.on(-0.45, 110, 14), s2: w.on(-0.3, 80, 14), s3: w.on(-0.15, 55, 16),
      hand: w.on(0, 12, 40), k1: w.on(-0.2, 8, 30), k2: w.on(0.2, 8, 30), k3: w.on(0, 8, 48), k4: w.on(0.1, 8, 14), battle: w.on(0, 20, 70), raid: w.on(0.75, 75, 45), meat: w.on(0.5, -15, 20), out: w.on(0, 20, 260), blaze: w.on(0.35, 60, 6), stand: w.on(-0.25, 22, 62) });
    w.lore = [w.on(1.1, -40, 14), w.on(-1.0, 60, 14)];
    return w;
  },

  // ---------------------------------------------------------------- adrift
  drift() {
    const w = new World({ radius: 600 }); w.env = 'ember'; const r = rng(8);
    w.prop('halves', [-500, 0, -1900]);
    w.prop('bigpond', [700, 250, -900], { s: 160 });
    for (let i = 0; i < 16; i++) { const p = madd([0, 0, 0], r.dir(), r.range(90, 380)); if (Math.abs(p[0]) < 60 && p[2] < 0) continue; slab(w, p, [r.range(4, 12), r.range(0.8, 2), r.range(3, 8)], qeuler(r() * 3, r() * 3, r() * 3), { kind: 'slab', char: true }); }
    w.prop('swarm', [0, 0, -40], { s: 120 });
    M(w, { start: [0, 0, 60], look: [0, 0, -200], g1: [30, 20, -40], g2: [-20, 50, -150], g3: [40, 30, -260], g4: [0, 0, -340], clave: [120, -40, -200],
      j1: [200, 40, -260], j2: [60, -120, -300], j3: [220, -100, -120], meet: [100, -20, -120], meat: [80, -10, -60] });
    w.lore = [[-150, 80, -100]];
    return w;
  },
  raft() {
    const w = new World({ radius: 700 }); w.env = 'day';
    w.prop('bigpond', [-500, 300, -1400], { s: 220 });
    w.prop('halves', [300, 0, 1600], { far: true });
    w.prop('swarm', [0, 0, 0], { s: 160, thin: true });
    w.prop('fanRaft', [0, -4.5, -4], { s: 11 });
    M(w, { start: [0, 0.5, 8], look: [0, -1, -10], camp: [0, -1.8, -4], bark: [45, 22, -85], bark2: [25, 12, -45], raft: [25, 16, -45], r1: [21, 14, -45], r2: [29, 14, -45], r3: [25, 14, -42],
      watch: [40, 25, -60], moby: [-250, 120, -500], moby2: [-120, 60, -260], pond: [-500, 300, -1400] });
    w.lore = [[-60, 40, 30], [80, -40, -20]];
    return w;
  },
  moby() {
    const w = new World({ radius: 2500 }); w.env = 'day';
    w.prop('bigpond', [-700, 200, -1300], { s: 260 });
    w.prop('grove', [1500, -300, -2500], { n: 7 });
    w.prop('stormbank', [1800, 700, -600], { s: 700 });
    M(w, { start: [0, 0, 0], look: [-100, 30, -200], moby: [-120, 40, -240], m1: [200, 60, -200], m2: [600, 150, -250], m3: [1000, 300, -350], m4: [1400, 480, -480], m5: [1700, 600, -560] });
    return w;
  },
  storm() {
    const w = new World({ radius: 3000 }); w.env = 'storm';
    w.prop('jungleFar', [2600, -900, 0], { s: 500 });
    M(w, { start: [0, 0, 0], look: [100, 0, 0], a: [500, 40, 60], b: [1000, -20, -60], c: [1500, -60, 40], d: [2000, -200, 0], e: [2300, -450, 0] });
    return w;
  },

  // ---------------------------------------------------------------- the first survey
  survey() {
    const w = new World({ radius: 1400 }); w.env = 'dawn'; const r = rng(5);
    pond(w, [150, 40, -300], 70); pond(w, [-260, -80, -650], 110);
    clump(w, [-150, 80, -250], 50, { seed: 1, bloom: true }); clump(w, [250, -100, -700], 80, { seed: 2, bloom: true });
    trunk(w, 0, -1000, 60, -4000, 4000);
    for (let i = 0; i < 10; i++) rock(w, [r.range(-500, 500), r.range(-250, 250), r.range(-1100, -100)], r.range(10, 30), { seed: i });
    M(w, { start: [0, 0, 100], look: [0, 0, -300], a: [60, 30, -180], b: [-120, 20, -400], c: [-200, -60, -620], d: [100, -60, -760], e: [0, 20, -900] });
    return w;
  },

  // ---------------------------------------------------------------- Carther States
  jungle() {
    const w = new World({ radius: 900, center: [0, 100, 0] }); w.env = 'day'; const r = rng(11);
    w.ball([0, -330, 0], 312, { kind: 'foliage' });
    w.prop('jungle', [0, -330, 0], { s: 320 });
    w.prop('flower', [-260, -120, -260], { n: norm([-0.6, 0.6, -0.5]), s: 160 });
    for (let i = 0; i < 14; i++) { const d = norm([r.range(-1, 1), r.range(0.5, 1), r.range(-1, 1)]); const p = madd([0, -330, 0], d, 320); if (dist(p, [0, -10, 0]) < 70) continue; clump(w, p, r.range(25, 45), { seed: i, bloom: true }); }
    w.prop('raftProp', [0, -15, 0], { tilt: 0.3 });
    M(w, { start: [200, 260, 300], look: [0, 0, 0], c1: [120, 200, 150], c2: [-60, 160, 60], c3: [-150, 180, -80], c4: [0, 220, -200], c5: [250, 260, 0],
      h1: [60, -20, 80], h2: [-90, -25, 40], h3: [20, -22, -110], h4: [130, -40, -40], sky: [300, 500, 400], f1: [180, 280, 220], f2: [70, 110, 90], crash: [10, -8, 15],
      clave: [-14, -12.5, -6], plug: [30, -14, -30], hide: [40, -10, 30], flower: [-300, -80, -300],
      fire1: [-150, -60, -150], fire2: [-240, -90, -90], fire3: [-90, -110, -240], fire4: [-190, -40, -190], muster: [100, 60, -150], launch: [150, 200, -300], far: [600, 900, -2400] });
    w.prop('treeFar', [700, 900, -2800], { s: 40, yaw: -0.25 });
    w.lore = [[-100, 20, 150], [160, 0, 120]];
    return w;
  },
  tunnels() {
    const w = new World({ radius: 500 }); w.env = 'jungleIn'; w.style = 'lush';
    warren(w, { start: [0, 0, 80, 7], t1: [15, -5, 45, 6], t2: [-10, 5, 10, 7], side: [-45, 10, 15, 9], t3: [5, 0, -30, 6], court: [0, 0, -70, 18], t4: [35, -10, -100, 6], heart: [70, -20, -140, 22], den: [-40, -5, -95, 11] },
      [['start', 't1', 5], ['t1', 't2', 5], ['t2', 'side', 4.5], ['t2', 't3', 5], ['t3', 'court', 6], ['court', 't4', 5], ['t4', 'heart', 6], ['court', 'den', 5]]);
    w.prop('heartroot', [70, -20, -140], { s: 8 });
    w.prop('comlink', [0, 0, -76]);
    for (const p of [[-12, 6, -72], [12, -6, -75], [8, 8, -62], [-8, -9, -64]]) w.prop('nest', p);
    w.prop('yfern', [20, -7, 45]); w.prop('yfern', [-14, 2, 12]);
    M(w, { look: [15, -5, 45], kara: [0, 0, -80], guest: [0, 0, -70], meal: [3, -1, -76.5], spy: [4, 0, -40], ambush: [0, 0, -20], h1: [60, -18, -130], h2: [80, -22, -148], h3: [70, -10, -140], fern1: [18, -6, 45], fern2: [-13, 3, 11] });
    w.lore = [[-48, 10, 16], [-42, -5, -98]];
    return w;
  },

  // ---------------------------------------------------------------- London Tree
  london() {
    const w = trunkWorld(120, { center: [0, 150, 100], radius: 700, y0: -500 }); w.env = 'day';
    w.prop('tuft', [0, -80, -120], { r: 120, dir: -1, london: true });
    for (let i = 0; i < 9; i++) { const a = -1.3 + i * 0.33; w.ball(w.on(a, -85, 30), 55, { kind: 'foliage' }); }
    for (let i = 0; i < 6; i++) w.ball([-200 - i * 90, -100, -120 + (i % 2 ? 50 : -50)], 70, { kind: 'foliage' });
    // the bare fin and its docks
    branch(w, [100, -70, -120], [420, -60, -120], 26, 10, { fin: true });
    slab(w, [230, -40, -120], [30, 1.5, 24], qi(), { kind: 'deck', team: 1 });
    slab(w, [320, -44, -120], [20, 1.5, 18], qi(), { kind: 'deck', team: 1 });
    w.prop('winch', [215, -38.5, -130]); w.prop('cable', [215, 430, -130], { len: 880 }); w.prop('cable', [225, 400, -130], { len: 880 });
    w.prop('hut', [248, -35, -136], { n: [0, 0, 1], team: 1 });
    w.prop('arch', [170, -70, -120]);
    w.prop('jungleFar', [900, 900, -1600], { s: 300 });
    M(w, { start: [500, 500, 500], look: [200, 0, -120], a1: [450, 300, 250], a2: [350, 120, 50], dock: [230, -28, -110], dock2: [246, -36.5, -106], winch: [217.6, -36.9, -123.2], winchLook: [214.8, -36.6, -127.5],
      cableTop: [220, 300, -120], fallFrom: [220, 250, -120], fallTo: [150, -40, -60], under: [-560, -250, 60], under2: [-250, -250, 60], mouth: [-700, -90, -120], mouth2: [-560, 20, -60],
      j1: [-440, -245, 20], j2: [-400, -275, 70], j3: [-470, -270, -40], j4: [-370, -240, 110], high: w.on(0.3, 700, 60), mid: w.on(0.5, 400, 60), low: w.on(0.8, 120, 80),
      out: [300, 100, 300], edge: [-150, -20, 60], leap: [-200, 20, 220], leap2: [-230, -60, 330], navy: [-260, -200, 200] });
    w.lore = [[320, -30, -120], [-100, 60, 80]];
    return w;
  },
  citadel() {
    const w = trunkWorld(90, { center: [0, 0, 80], radius: 600 }); w.env = 'day'; const r = rng(13);
    w.keep = [[0, 0, 70]];
    dress(w, w.tr, r, 24, -300, 300, -1.8, 1.8);
    slab(w, [0, -10, 50], [28, 1.5, 28], qi(), { kind: 'deck', team: 1 });
    w.prop('struts', [0, -12, 0], { n: [0, 0, 1], len: 30 });
    for (const [x, z, i] of [[-20, 30, 0], [20, 30, 1], [-20, 70, 2], [20, 70, 3]]) { w.prop('hut', [x, -5, z], { n: norm([-x, 0, 50 - z]), team: 1 }); w.ball([x, -4, z], 5, { kind: 'hut' }); }
    pond(w, [-60, 20, 70], 14, { caged: true });
    w.prop('cable', [40, 0, 30], { len: 1600 }); w.prop('cable', [46, 0, 30], { len: 1600 });
    w.prop('pump', [-12, -8.5, 50]);
    w.prop('jungleFar', [500, 200, 1800], { s: 350, plume: true });
    M(w, { start: [0, 0, 60], look: [0, -2, 40], dock: [8, -2, 52], lab: [-11, -7.5, 40], lab2: [11, -7.5, 40], pump: [-8, -6, 55], res: [-48, 14, 66], cab: [43, -30, 30], cab2: [43, 40, 30],
      lift: [43, -300, 40], lift2: [43, -40, 40], approach: [250, 80, 450], a1: [160, 50, 300], a2: [80, 20, 180], front: [0, 20, 130], ghost: [60, 520, 1000],
      arc1: [300, -400, 300], arc2: [450, -200, 350], arc3: [250, -40, 250], arc4: [20, 5, 80], below: [60, -150, 60], above: [60, 150, 60], table: [8, -7.5, 60] });
    w.lore = [[60, 60, 40], [-70, -50, 50]];
    return w;
  },
  cabin() {
    const w = new World({ radius: 100 }); w.env = 'cabin';
    w.hollow([0, 0, 5], [0, 0, -5], 3.6); w.hollow([0, 0, 5], [0, 0, 9], 3);
    w.prop('cabin', [0, 0, 0]);
    M(w, { start: [0, 0, 2], look: [0, 0, -10], pilot: [-1.2, -1.45, -5.6], copilot: [1.2, -1.45, -5.6], win: [0, 0.3, -9], c1: [-1.5, -0.8, -7.3], c2: [-0.5, -0.9, -7.5], c3: [0.5, -0.9, -7.5], c4: [1.5, -0.8, -7.3], c5: [0, -0.5, -7.6],
      s1: [-2.85, -1.45, -2.5], s2: [2.85, -1.45, -2.5], s3: [-2.85, -1.45, 0], s4: [2.85, -1.45, 0], s5: [-2.85, -1.45, 2.5], s6: [2.85, -1.45, 2.5], s7: [0, 1.2, 4], lock: [0, 0, 10], lockc: [1.8, 0, 8], hold: [-1.5, -1, 8.5],
      l1: [-2.8, 1, 3], l2: [2.6, -1.2, -1], l3: [0.5, 3, 1], leak: [1.6, 1.2, -7.4], mid: [0, 0, -2] });
    w.lore = [[1.5, 1.5, 9.5]];
    return w;
  },
  lower() {
    const w = new World({ radius: 500 }); w.env = 'londonIn'; w.style = 'lush';
    warren(w, { start: [0, 0, 70, 8], t1: [0, 0, 40, 6], hall: [0, 0, 0, 26], exam: [45, 0, 10, 9], wash: [-45, -6, -5, 12], t2: [10, 5, -45, 6], field: [15, 5, -85, 20], bunk: [-40, 10, 50, 10], t3: [-25, 5, 45, 5] },
      [['start', 't1', 5], ['t1', 'hall', 7], ['hall', 'exam', 4.5], ['hall', 'wash', 5], ['hall', 't2', 5], ['t2', 'field', 6], ['t1', 't3', 4.5], ['t3', 'bunk', 4.5]]);
    w.prop('greatpot', [0, -16, 0]);
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.5; w.prop('hutIn', [Math.cos(a) * 17, -13, Math.sin(a) * 17], { q: qlook([-Math.cos(a), 0, -Math.sin(a)]), london: true }); }
    w.prop('vat', [-48, -14, -5]); w.prop('vat', [-42, -14, -10]);
    for (let i = 0; i < 5; i++) w.prop('crops', [5 + i * 5, -9, -85], { row: true });
    for (let i = 0; i < 4; i++) w.prop('hammock', [-44 + (i % 2) * 7, 8 + (i >> 1) * 4, 47 + (i >> 1) * 5]);
    w.prop('hutIn', [49, -5, 11], { q: qlook([-1, 0, 0]), london: true });
    M(w, { look: [0, 0, 0], gate: [0, -2, 22], mess: [8, -12, 9], mess2: [10, -12, 3], ex: [44, -1, 10], ex2: [41, -1, 8], w1: [-47, -9, -6], w2: [-39, -9, -2], f1: [8, -4, -80], f2: [20, -4, -90], f3: [15, -4, -95], f4: [25, -4, -78], b1: [-42, 10, 51], b2: [-35, 10, 47] });
    w.lore = [[25, 10, -95], [-50, 0, -8]];
    return w;
  },

  // ---------------------------------------------------------------- the fall home
  reentry() {
    const w = new World({ radius: 6000, center: [0, 0, -2000] }); w.env = 'reentry'; const r = rng(22);
    const obs = [[-60, -700, 70], [120, -1300, 90], [-150, -1900, 80], [40, -2600, 100], [-100, -3300, 80]];
    for (const [x, z, s] of obs) trunk(w, x, z, s, -5000, 5000);
    clump(w, [200, 80, -1000], 90, { seed: 1 }); clump(w, [-200, -100, -2300], 110, { seed: 2 });
    pond(w, [250, -80, -1700], 100); pond(w, [-250, 100, -3000], 90);
    for (let i = 0; i < 12; i++) rock(w, [r.range(-500, 500), r.range(-300, 300), r.range(-3800, -400)], r.range(15, 40), { seed: i });
    M(w, { start: [0, 100, 0], look: [0, 80, -500], a: [80, 60, -650], b: [-60, 20, -1250], c: [20, -20, -1850], d: [-130, -40, -2550], e: [60, -60, -3250], f: [0, -80, -3900] });
    return w;
  },
  home() {
    const w = trunkWorld(100, { center: [-150, 0, 200], radius: 800, y0: -400 }); w.env = 'dawn';
    w.prop('tuft', [0, -80, -100], { r: 100, dir: -1 });
    for (let i = 0; i < 9; i++) { const a = -1.3 + i * 0.33; w.ball(w.on(a, -85, 30), 55, { kind: 'foliage' }); }
    for (let i = 0; i < 5; i++) w.ball([-180 - i * 80, -100, -100 + (i % 2 ? 40 : -40)], 65, { kind: 'foliage' });
    pond(w, [100, 80, 450], 70);
    w.prop('grove', [-300, 0, -3200], { n: 8, s: 0.8 });
    w.prop('halftree', [1100, -200, -200]);
    w.prop('jungleFar', [-1200, 500, 1200], { s: 300 });
    M(w, { start: [250, 150, 650], look: [0, 0, 0], rest: [200, 120, 560], pond: [100, 80, 450], p1: [80, 90, 440], p2: [130, 70, 470], p3: [100, 60, 420], p4: [90, 100, 480],
      choose: [0, 60, 300], optTree: [-60, 40, 220], optJungle: [-120, 110, 330], mouth: [-560, -60, -100], land: [-400, -10, -60],
      f1: [-380, -28, -70], f2: [-420, -28, -55], f3: [-400, -26, -90], f4: [-370, -30, -50], camp: [-432, -8, -44], copter: [-415, -9, -52] });
    w.lore = [[400, 200, 600]];
    return w;
  },
};

export const PLACE_IDS = Object.keys(PLACES);
export function place(id) {
  if (!PLACES[id]) throw new Error('No place ' + id);
  const w = PLACES[id](); w.id = id; if (w.dressing) { sprout(w, ...w.dressing); delete w.dressing; } return w;
}
const LS = {};
export const loreSpots = id => (LS[id] ||= place(id).lore || []);
