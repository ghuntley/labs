import * as THREE from '../../../vendor/three.module.min.js';
import { setup, done, part, many, Geo, Batch, xf } from '../art/stage.js';
import { sky, range, terrain, treeline } from '../art/land.js';
import { plant } from '../art/flora.js';
import { halos, sign, put, Decals } from '../art/dress.js';
import { hillsideSign, billboardTex, friarTex } from '../art/kingdom.js';
import { FLIGHT, STOP, EATERY, FRIAR, ARCH, LANDMARKS, KINDS, GRID, HOUSES } from './arr-sky.js';
import { fbm, smooth } from '../../../core/math.js';

// The drive-through with its signs and lights. `at` is the foot of the hatch wall.
export function eatery(S, kit, at, yaw = 0, o = {}) {
  const g = new THREE.Group(); g.position.fromArray(at); g.rotation.y = yaw; S.add(g);
  g.add(part(kit, 'lib_eatery'));
  const W = (x, y, z) => new THREE.Vector3(x, y, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).add(g.position).toArray();
  const face = sign('', 8.4, 8.4, { map: friarTex(), glow: 0.9, geo: new THREE.CircleGeometry(4.2, 40) }); face.position.set(5 + Math.sin(-0.8) * 0.02, 18, -2 + Math.cos(-0.8) * 0.02); face.rotation.y = -0.8; g.add(face);
  const board = sign("Friar\nTuck-In", 1.0, 1.3, { bg: '#8a7a68', color: '#8a1e18', border: null, style: 'italic', pw: 256, ph: 330 }); board.position.set(3.16, 2.0, -1.75); board.rotation.y = -Math.PI / 2; g.add(board);
  S.light(W(-2.5, 3.2, 0), '#ffb060', 26, 18, { haze: 0.4 });
  S.light(W(1.8, 3.4, 0), '#ffd8a0', 14, 7, { haze: 0, always: true });
  if (!o.small) { S.light(W(1, 18, 2), '#ff7040', 60, 40, { haze: 0.6 }); halos(S, [[...W(4.6, 18, -1.6), 7, '#ff7040'], [...W(-0.5, 2, 0), 2.5], [...W(-0.5, 3, -5.6), 2.5], [...W(-0.5, 3, 5.6), 2.5]], { k: 0.25 }); }
  return { g, W, board };
}

export async function build(ctx) {
  const S = await setup(ctx, ['arr-sky', 'kingdom']), r = S.rand, city = S.kits[1];
  await sky(S); S.lamps(1, 1.5);
  const edge = (x, z) => Math.max(Math.abs(x) - 260, z - 160, -680 - z, 0);
  const H = (x, z) => { const e = edge(x, z); return e > 0 ? e * 0.25 * (0.5 + fbm(x / 200, z / 200, 3, 5)) * smooth(e / 80) : 0; };
  const street = (x, z) => { const f = v => Math.abs(((v % GRID) + GRID + GRID / 2) % GRID - GRID / 2); return Math.min(f(x), f(z)) < 6 || Math.hypot(x - STOP[0], z - STOP[2]) < 34 ? 1 : 0; };
  await terrain(S, { bounds: [-900, -1300, 900, 800], focus: [-270, -690, 270, 150], res: 180, height: H, splatRes: 2,
    layers: [{ set: 'grass', color: '#4a6a3a', scale: 6 }, { set: 'cobble', color: '#8a8490', scale: 5 }], splat: (x, z) => [edge(x, z) > 0 ? 0 : street(x, z), 0] });

  // houses
  const by = KINDS.map(() => []), tints = ['#ffffff', '#e8e0f0', '#f4e4d4', '#dce4f0'], far = [[], []], glow = [], near = [50, 70, 90, 110, 130][S.level] ?? 90;
  for (const [k, x, z, yaw, s] of HOUSES) {
    if (Math.abs(x) < near) by[k].push([x, 0, z, yaw, s, r.pick(tints)]);
    else if (S.level > 0 || r() < 0.5) far[KINDS[k][0] > 12 ? 1 : 0].push([x, 0, z, yaw, [s, s * KINDS[k][0] / (KINDS[k][0] > 12 ? 16 : 10), s], r.pick(tints)]);
  }
  by.forEach((l, i) => many(S, 'lib_h' + i, l, { shadow: S.level > 2 }));
  for (let i = 0; i < S.n(260, 80); i++) {
    const a = r() * 6.283, d = r.range(1, 1.5), x = Math.cos(a) * 290 * d, z = -260 + Math.sin(a) * 450 * d;
    if (edge(x, z) < 10) continue;
    far[i % 2].push([x, H(x, z) - 1, z, r() * 3, r.range(1, 1.6)]);
  }
  far.forEach((l, i) => many(S, 'lib_far' + i, l, { shadow: false }));

  // landmarks
  const B = new Batch();
  for (const [k, x, z] of LANDMARKS) { B.put(S.kit, 'lib_' + k, xf(x, 0, z, r() * 1.5, k === 'spire' ? r.range(0.85, 1.15) : 1)); glow.push([x, k === 'clock' ? 41 : k === 'dome' ? 21 : 30, z, k === 'dome' ? 16 : 9]); }
  const A = FLIGHT.at(ARCH); B.put(S.kit, 'arch', xf(A[0], 0, A[2], FLIGHT.yaw(ARCH), 1.2));
  B.put(city, 'palace_far', xf(0, 0, 30, Math.PI, 1.1));
  S.add(B.build({ shadow: S.level > 2 }));
  glow.push([A[0], 50, A[2], 14]);
  S.light([A[0], 30, A[2] + 20], '#ffb870', 80, 60, { haze: 0.5 });
  S.light([0, 30, 10], '#ffb870', 80, 70, { haze: 0.3 });

  // street lamps
  const posts = [];
  for (let gx = -180; gx <= 180; gx += GRID) for (let z = -640; z < 100; z += 20) {
    if (Math.hypot(gx - STOP[0], z - STOP[2]) < 36 || (z > 10 && Math.abs(gx) < 80)) continue;
    posts.push([gx + 5.5, 0, z, 0, 1]); glow.push([gx + 5.5, 5.4, z, 3.2]);
    if (Math.abs(gx) <= 60 && (z / 20) % 3 === 0) S.light([gx + 5.5, 6, z], '#ffa850', 40, 30, { haze: 0.6 });
  }
  for (let gz = -600; gz <= 60; gz += GRID) for (let x = -200; x <= 200; x += 20) { if (Math.hypot(x - STOP[0], gz - STOP[2]) < 36 || (gz > 10 && Math.abs(x) < 80) || x % 60 === 0) continue; glow.push([x, 5.4, gz + 5.5, 3.2]); posts.push([x, 0, gz + 5.5, 0, 1]); }
  many(S, 'lib_post', posts, { shadow: false });

  // trees in courtyards and along the descent
  const trees = [], cyp = [];
  for (let bx = -240; bx < 240; bx += GRID) for (let bz = -660; bz < 120; bz += GRID) {
    const x = bx + 30, z = bz + 30; if (HOUSES.some(h => Math.hypot(h[1] - x, h[2] - z) < 5) || Math.hypot(x - STOP[0], z - STOP[2]) < 40 || (z > 10 && Math.abs(x) < 80)) continue;
    if (LANDMARKS.some(l => Math.hypot(x - l[1], z - l[2]) < l[3])) continue;
    trees.push([x, 0, z, r.range(1.1, 1.5)]);
  }
  for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; const x = STOP[0] + Math.cos(a) * 36, z = STOP[2] + Math.sin(a) * 36; if (z > STOP[2] + 10 && Math.abs(x) < 16) continue; cyp.push([x, 0, z, r.range(1.1, 1.5)]); }
  for (let z = -400; z > -450; z -= 12) for (const s of [-1, 1]) { const q = FLIGHT.near(0, z), p = FLIGHT.side(q.d, s * 16); cyp.push([p[0], 0, p[2], 1.2]); }
  await plant(S, 'oak', trees, { lo: true, shadow: false, variants: 2 });
  await plant(S, 'cypress', cyp, { lo: true, shadow: false, variants: 1 });

  // billboards on rooftops beside the route
  const bb = billboardTex();
  for (const [d, side] of [[110, -1], [290, 1]]) {
    const p = FLIGHT.side(d, side * 42), h = HOUSES.reduce((a, b) => (Math.hypot(b[1] - p[0], b[2] - p[2]) < Math.hypot(a[1] - p[0], a[2] - p[2]) ? b : a));
    const c = FLIGHT.at(d - 60), yaw = Math.atan2(c[0] - h[1], c[2] - h[2]), y = KINDS[h[0]][0] * h[4] + 1;
    const g = put(S, part(city, 'billboard', { placed: false, shadow: false }), h[1], y, h[2], yaw, 1.6);
    const f = sign('', 13.6, 6.1, { map: bb, glow: 1.1 }); f.position.set(0, 6.25, 0.08); g.add(f);
    glow.push([h[1], y + 10, h[2], 12, '#ff70c0']);
  }

  // drive-through
  eatery(S, S.kit, EATERY);
  put(S, part(S.kit, 'lib_friar'), ...FRIAR, 0.55, 1.15);
  S.light([FRIAR[0] + 5, 5, FRIAR[2] + 6], '#ffb060', 40, 20, { haze: 0.3 });
  const G = new Geo(); G.m('lime', '#a8a0a0');
  G.add(new THREE.RingGeometry(26, 27, 48).rotateX(-Math.PI / 2).translate(STOP[0], 0.04, STOP[2]));
  G.box(EATERY[0] - 0.6, 0, EATERY[2], 1.2, 0.15, 24);
  S.add(await G.build({ shadow: false }));
  const D = new Decals(); D.add('shadow', [FRIAR[0], 0.02, FRIAR[2]], 8, 8, 'up', 0, 0.6).add('stain', [0, 0.02, -484], 4, 4, 'up', 0, 0.5).add('crack', [-4, 0.02, -492], 5, 5, 'up', 1, 0.5); await D.build(S);

  // hillside sign and ranges
  const K = new Geo(); K.m('grass', '#3e5a3c').add(new THREE.SphereGeometry(1, 32, 12, 0, 6.283, 0, 1.6).scale(320, 170, 120).translate(-90, -20, -920));
  S.add(await K.build({ shadow: false }));
  put(S, hillsideSign(S, 170, 0.8), -90, 100, -818, 0.05);
  range(S, { center: [0, -260], r: 900, depth: 300, h: 160, y: 20, color: '#4a5478', base: '#2a3450', sharp: 1.1, seed: 8 });
  treeline(S, { center: [0, -260], r: 620, h: 40, y: 30, color: '#1e2a30', top: '#2e3e44' });
  halos(S, glow, { k: 0.35, flicker: 0.08 });

  // A soft light rides with the carriage so it reads against the night.
  const key = S.light([0, 50, 0], '#ffd0e8', 30, 22, { always: true, haze: 0, priority: 5 });
  const tail = S.light([0, 50, 0], '#ff70c0', 25, 18, { always: true, haze: 0.8, priority: 4 });
  S.tick((dt, t, g) => {
    const v = g.props.get('coach'); if (!v || !key.l) return;
    const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
    key.l.position.set(v.pos[0] - s * 6 + c * 4, v.pos[1] + 7, v.pos[2] - c * 6 - s * 4);
    tail.l.position.set(v.pos[0] - s * 4, v.pos[1] + 1, v.pos[2] - c * 4);
  });
  return done(S, { cache: true });
}
