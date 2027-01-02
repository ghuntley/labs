// A dry lake at dawn. Big Rock stands to the north-west; a dirt track and its fence run down the west side.
import { Kit, THREE, PI, TAU, geo } from '../../afternoon/view/kit.js';
import { KIT, mountains, terrain, noise2, powerPole, wires, SANS, band } from '../../afternoon/view/parts.js';
import { KIT2 } from './common.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export async function build(ctx) {
  const k = new Kit(ctx, 20); await k.load(KIT, KIT2);
  const r = k.rand, nz = noise2(21), day = ctx.variant === 'day';
  k.env({ shadowRange: 60, ground: '#a89a84', fog: { density: 0.0005, falloff: 0.004, max: 0.8 },
    looks: { desert_dawn: { sky: 'desert', skyK: 0.62, skySat: 1.1, skyTint: [0.9, 0.97, 1.06], sun: { az: 110, el: 14, color: '#ffd0a0', power: 4.6 }, ambient: 0.6,
      fog: { color: '#94a2ae', density: 0.0004, sun: 0.5 }, haze: 0.001, rays: 0.25, exposure: -0.35, autoExposure: 0.3, contrast: 1.18, sat: 0.88, lift: [0, 0.002, 0.003] } } });

  // ---- the playa, in rings that coarsen with distance
  const clay = k.vc('dry_lake', '#ffffff', { scale: 1.5, tint: '#f0dcc0', bump: 1.1 });
  const shore = (x, z) => Math.hypot(x * 0.9, z) + (nz(x / 160, z / 160, 3) - 0.5) * 160;
  const height = (x, z) => { const s = shore(x, z); return s < 260 ? 0 : smooth(260, 900, s) * 16 + nz(x / 220, z / 220, 2) * smooth(260, 600, s) * 6; };
  {
    const rings = [0, 6, 12, 20, 30, 42, 56, 72, 90, 110, 135, 160, 190, 220, 250, 280, 310, 350, 400, 460, 530, 620, 750, 950, 1300], N = k.lo ? 48 : 96, P = [], U = [], I = [], C = [];
    rings.forEach((R, j) => { for (let i = 0; i <= N; i++) {
      const a = (i % N) / N * TAU, x = Math.cos(a) * R, z = Math.sin(a) * R, y = height(x, z) - (j ? 0 : 0);
      P.push(x, y, z); U.push(x, -z);
      // Detail fades with distance so that the long outer quads don't streak.
      const v = 0.92 + (nz(x / 25, z / 25, 3) - 0.5) * 0.35 * (1 - smooth(50, 140, R)) + (nz(x / 7, z / 7, 2) - 0.5) * 0.12 * (1 - smooth(15, 45, R)), e = smooth(200, 420, shore(x, z));
      C.push(v * (1 - e * 0.25), v * (1 - e * 0.32), v * (1 - e * 0.4));
    } });
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = geo(P, null, U, I); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    k.flat(() => k.add(g, clay));
  }

  // ---- ranges, near and far
  const far = k.vc('rock', '#6a7088', { relief: false, scale: 12, mapping: 'world' }), near = k.vc('rock', '#7a6454', { relief: false, scale: 8, mapping: 'world' });
  mountains(k, far, { r0: 1300, r1: 2100, h: 250, seed: 5, scale: 1.1 });
  mountains(k, near, { r0: 600, r1: 1100, h: 120, seed: 9, mask: a => 0.35 + 0.65 * smooth(-0.6, 0.8, Math.sin(a * 2 + 1)) });

  // ---- Big Rock
  const rockM = k.m('rock', { color: '#8c7462', scale: 2.2, mapping: 'world', relief: 0.05 });
  k.model('bigrock', -60, 0, -90, 0.9, 1.15, { big: rockM });
  const crag = k.m('rock', { color: '#8c7462' });
  // outcrops on the horizon
  const farRock = k.m('rock', { color: '#7c6858', scale: 6, mapping: 'world', relief: false });
  for (const [x, z, s] of [[260, -330, 1.6], [-330, 120, 1.2], [380, 200, 2], [120, 420, 1.3], [-200, -420, 2.2]]) k.flat(() => k.model('butte_lo', x, height(x, z) - 3, z, x, [s * 2, s, s * 1.6], { big: farRock }));

  // ---- dirt track, fence and poles
  const track = k.m('dirt', { color: '#9a8670' });
  terrain(k, track, -17.5, -120, -13.5, 120, 6, (x, z) => Math.max(-0.05, Math.sin((x + 17.5) / 4 * PI) * 0.3 * nz(z / 6, 3, 3) * 1.6 - 0.06), 120);
  band(k, [[-21.5, 260], [-21.5, -260]], 11, '#9a8064', { opacity: 0.75 });
  const posts = [];
  k.dress({
    fencepost(k, w, h, d, o) { const p = k.world(0, 0, 0); posts.push(p); k.at(0, 0, 0, o.seed, () => k.model('fencepost', 0, 0, 0, 0, [1, 0.9 + (o.seed % 4) * 0.07, 1]), 1, ((o.seed * 7) % 5 - 2) * 0.03, ((o.seed * 3) % 5 - 2) * 0.03); },
    pole() { powerPole(k, 10); },
    boulder(k, w, h, d) { k.model(r() < 0.5 ? 'crag0' : 'crag1', 0, 0, 0, 0, [w / 2.4, h / 1.3, d / 1.9], { crag }); },
    signpost() {
      k.box(k.m('wood_dark', { color: '#6a5440' }), 0, 0, 0, 0.12, 2.6, 0.12);
      k.box(k.m('wood_light', { wear: 2, dirt: 2 }), 0, 1.7, 0.08, 1.8, 0.7, 0.05, { rz: 0.04 });
      k.quad(k.text('BIG ROCK\nDRY LAKE', 1.8, 0.7, { fg: '#f0e4c8', bg: '#5a3a22', px: 256, font: SANS }), 0, 1.74, 0.11, 1.7, 0.62, { rz: 0.04 });
    },
  });
  const wire = k.m('rust');
  for (let i = 0; i < posts.length - 1; i++) for (const y of [0.55, 1.0]) { const a = posts[i], b = posts[i + 1]; if (i % 7 === 5 && y > 0.9) continue; k.flat(() => k.rod(wire, [a[0], y, a[2]], [b[0], y, b[2]], 0.008, 3)); }
  const line = []; for (let z = -276; z <= 284; z += 40) line.push(z);
  for (const z of line) { if (![-36, 4, 44].includes(z)) k.at(-27, 0, z, 0, () => powerPole(k, 10)); if (z < 284) wires(k, [-27, z], [-27, z + 40], 10, 1.1, 2); }
  for (let z = -120; z < 140; z += 5) if (z < -40 || z > 65) k.model('fencepost', -15, 0, z, z);

  // ---- tyre tracks and scuffs
  const tyres = (pts, o = 0.55) => { for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), nx = -dz / L * 0.8, nz2 = dx / L * 0.8; for (const s of [-1, 1]) k.strip('tracks', [a[0] + nx * s, a[1] + nz2 * s], [b[0] + nx * s, b[1] + nz2 * s], 0.4, { opacity: o }); } };
  tyres([[0, 140], [0.3, 60], [0, 10]]); tyres([[30, -140], [14, -60], [3, -25], [0, -12]]);
  tyres([[-60, 40], [-10, 30], [40, 36], [90, 20]], 0.3); tyres([[50, -80], [30, -20], [45, 50]], 0.3);
  k.scatter(['crack2', 'sand_drift', 'dust'], 40, [-12, -40, 50, 50], { min: 2, max: 5, opacity: 0.35 });
  for (let i = 0; i < 4; i++) k.decal('footprints', [r.range(-1, 1), 0, -3 + i * 2], [0, 1, 0], { opacity: 0.4 });

  // ---- scrub, sparse on the playa and thick along the track and shore
  const scrub = [[], []], put = (x, z, s) => scrub[r() < 0.5 ? 0 : 1].push([x, height(x, z) - 0.05, z, r() * 6, s]);
  const clear = (x, z) => (x > -12 && x < 65 && z > -45 && z < 45) || Math.abs(x) < 6 || (x > -27 && x < -16.5) || (z < 0 && Math.abs(x - (-z) * 0.22) < 8);
  const n = [50, 110, 200, 260, 300][k.detail];
  for (let i = 0; i < n; i++) { const a = r() * TAU, d = 30 + Math.pow(r(), 0.7) * 330, x = Math.cos(a) * d, z = Math.sin(a) * d; if (!clear(x, z) && (d > 180 || r() < 0.3)) put(x, z, r.range(0.6, 1.3) * (d > 150 ? 1.6 : 1)); }
  for (let i = 0; i < n / 4; i++) put(r.range(-45, -28), r.range(-80, 90), r.range(0.5, 1.2));
  for (const [x, z, s] of [[-14, 22, 1.1], [-13.5, -6, 1], [-14.2, 31, 1.3], [-13.8, 13, 0.8], [24, -22, 1.2], [-9, -28, 1.1], [36, 30, 1]]) put(x, z, s);
  scrub.forEach((l, i) => { const near = q => Math.hypot(q[0], q[2]) < 70; k.instances('scrub' + i, l.filter(near)); k.instances('scrub' + i, l.filter(q => !near(q)), {}, { cast: false }); });
  k.clutter('desert', [-17, -40, -10, 60], { count: 70, only: ['pebbles', 'tuft', 'rock', 'brush'], decals: false });
  k.clutter('desert', [-12, -30, 40, 40], { count: 40, only: ['pebbles', 'stick'], decals: false, avoid: [[-4, -14, 4, 12]] });

  return k.done({ cues: { headlights: p => k.R.flash?.([p[0], 1, p[2] + 3], '#fff0d0', 40, 0.25, 16) } });
}
