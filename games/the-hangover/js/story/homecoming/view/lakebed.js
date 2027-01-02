// A dry lake at dawn. Big Rock stands to the north-west; a dirt track and its fence run down the west side.
import { Kit, TAU, geo, cellOf } from '../../afternoon/view/kit.js';
import { noise2, wires } from '../../afternoon/view/parts.js';
import { land, horizon, standee, vista, cards, ribbon, skyGrade } from '../../afternoon/view/land.js';
import { plain } from './lakebed-plain.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const A = 'assets/homecoming/lakebed/';
const LOOK = {
  sky: 'desert', skyK: 0.62, skySat: 1.1, skyTint: [0.92, 1.0, 1.04], sun: { az: 115, el: 24, color: '#fff0dc', power: 5.2, soft: 0.6 }, ambient: 0.4, ambientTint: [0.94, 1.0, 1.06], ground: '#b8aa94',
  fog: { color: '#aab4bc', density: 0.0006, falloff: 0.004, max: 0.7, sun: 0.4 }, haze: 0.0006, rays: 0.15, glare: 0, exposure: -0.15, autoExposure: 0.3, contrast: 1.28, sat: 1.02, lift: [0, 0, 0],
  shadows: [-0.02, -0.01, -0.002], highlights: [0.01, 0.012, -0.006], charFill: 0.06, rim: { power: 0.3 }, shotLight: { preset: 'hard', fill: 0.34 },
};

export async function build(ctx) {
  const k = new Kit(ctx, 20);
  if (!(await k.pack('assets/homecoming/lakebed.glb'))) return plain(ctx, k);
  const r = k.rand, nz = noise2(21);
  k.env({ shadowRange: 50, ground: '#b8aa94', looks: { desert_dawn: LOOK, desert_day: { ...LOOK, sun: { ...LOOK.sun, az: 130, el: 34 } } } });
  const G = 1.15;
  const [ground, range, far, rock, line, scrub, track, sign] = await Promise.all([
    land(k, { a: A + 'clay', b: A + 'grit', ta: 3.2, tb: 3.4, macro: A + 'macro.webp', layout: A + 'layout.webp', box: [-128, -128, 256], outside: 0.5, mix: 0.5, vary: 0.26, bump: 1.0, scuff: 0.12, bloom: '#d8d0c0', bloomK: 0.35, tm: 70 }),
    vista(k, A + 'range.webp', G), vista(k, A + 'far.webp', G * 0.95), vista(k, A + 'bigrock.webp', G, { repeat: false, color: '#e4e8f0' }), vista(k, A + 'scrubline.webp', G * 0.85),
    k.leaves(A + 'scrub.webp', { vc: true, treat: { scatter: 0.3, trans: 0.3, scatterColor: '#e0d0a0' } }),
    k.pic(A + 'track.webp', { alpha: true, repeat: true, rough: 1, treat: false, opacity: 0.7 }), k.pic(A + 'sign.webp', { kind: 'wood' }),
  ]);

  // ---- the playa
  {
    const rings = [0, 20, 60, 130, 250, 500, 900, 1600, 2400], N = 48, P = [], U = [], I = [], Nn = [];
    rings.forEach(R => { for (let i = 0; i <= N; i++) { const a = (i % N) / N * TAU, x = Math.cos(a) * R, z = Math.sin(a) * R; P.push(x, 0, z); U.push(x, -z); Nn.push(0, 1, 0); } });
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
    k.flat(() => k.add(geo(P, Nn, U, I), ground || k.m('dry_lake')));
  }

  // The deep side of the sky sits to the north-west, opposite the sun.
  skyGrade(k, { low: '#c8ccc4', high: '#2a4264', k: 0.88, kLow: 0.7, reach: 0.32, gain: 1.0, sun: [115, '#e8dcc4', 0.6], deep: [320, 0.8] });
  // ---- ranges: hazy blue distance behind browner ridges. a = -PI/2 looks west, PI north.
  const bump = (a, c, w) => { const d = Math.atan2(Math.sin(a - c), Math.cos(a - c)); return Math.exp(-(d * d) / (w * w)); };
  horizon(k, far, { r: 2200, h: 230, y: -30, reps: 10, skirt: 60, mask: a => 0.55 + 0.5 * bump(a, -1.25, 0.25) + 0.25 * Math.sin(a * 3 + 1) });
  horizon(k, range, { r: 1500, h: 150, y: -16, reps: 12, turn: 0.4, skirt: 40, mask: a => 0.15 + 0.8 * bump(a, -2.05, 0.14) + 0.8 * smooth(0.0, 1.0, Math.sin(a * 2 + 0.6)) * (1 - bump(a, -1.5, 0.4)) });
  // Big Rock, set back so that it sits in the haze like the rest of the country
  standee(k, rock, -760, -5, -190, 190, 76, 0, 0);
  horizon(k, line, { r: 480, h: 8, y: -2, reps: 36, skirt: 4 });
  horizon(k, line, { r: 300, h: 4, y: -1.4, reps: 44, turn: 1, skirt: 3, mask: a => 0.2 + 1.0 * smooth(0.35, 0.65, nz(Math.cos(a) * 3 + 5, Math.sin(a) * 3, 2)) });

  // ---- fence and poles
  const posts = [];
  const post = (x, z, i) => k.model('post' + (i % 3), x, 0, z, i * 2.4);
  k.dress({
    fencepost(k, w, h, d, o) { const p = k.world(0, 0, 0); posts.push(p); post(0, 0, o.seed); },
    pole() { k.model('pole'); },
    boulder(k, w) { k.model(k.pick(w > 2.5 ? 'boulder1' : 'boulder0'), 0, 0, 0, 0, w / 2.4); },
    signpost() {
      k.model('post0', -0.6, 0, 0, 0, [1, 2, 1]); k.model('post1', 0.6, 0, 0, 1, [1, 1.9, 1]);
      k.box(k.m('wood_dark', { color: '#5a4030', wear: 2 }), 0, 1.7, 0.1, 1.8, 0.7, 0.05);
      k.quad(sign, 0, 1.7, 0.13, 1.8, 0.7);
    },
  });
  const wire = k.m('rust');
  for (let i = 0; i < posts.length - 1; i++) for (const y of [0.56, 1.01]) { const a = posts[i], b = posts[i + 1]; if (i % 7 === 5 && y > 0.9) continue; k.flat(() => { const m = [(a[0] + b[0]) / 2, y - 0.06, (a[2] + b[2]) / 2]; k.rod(wire, [a[0], y, a[2]], m, 0.007, 3); k.rod(wire, m, [b[0], y, b[2]], 0.007, 3); }); }
  for (let z = -276; z <= 284; z += 40) { if (![-36, 4, 44].includes(z)) k.model('pole', -27, 0, z); if (z < 284) wires(k, [-27, z], [-27, z + 40], 10, 1.1, 2); }
  for (let z = -160, i = 0; z < 180; z += 5, i++) if (z < -40 || z > 65) post(-15, z, i);

  // ---- tyre tracks
  track.polygonOffset = true; track.polygonOffsetFactor = -2; track.polygonOffsetUnits = -4;
  const loop = (cx, cz, R, a0, turns, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + i / n * turns * TAU, q = R * (1 + 0.15 * Math.sin(i * 0.9)); return [cx + Math.cos(a) * q, cz + Math.sin(a) * q]; });
  const paths = [[[1, 180], [0.5, 90], [0.3, 50], [0, 7]], [[-6, 170], [-5, 80], [-1, 40], [4, 13]], [[34, -180], [22, -100], [12, -55], [3, -25], [0, -8]],
    [[-12, 60], [10, 40], [40, 36], [80, 22], [160, 30]], [[60, -140], [38, -60], [30, -20], [42, 40], [70, 120]],
    [[-21.5, 250], [-21.3, 0], [-21.5, -250]], [[-12, -30], [20, -24], [60, -40], [140, -30]], [[-10, 100], [25, 60], [60, 70], [150, 60]], loop(48, -8, 11, 0.5, 1.3), loop(70, 60, 12, 2, 0.8, 10), loop(16, 0, 9, 2, 0.9), loop(24, -6, 14, 4, 0.7), [[30, 60], [22, 20], [14, 4], [18, -14], [30, -40]], [[-8, -14], [10, -12], [26, -4], [60, 6]],
    [[-12, 24], [20, 22], [50, 10], [100, 0], [180, -10]], [[-23.5, 250], [-23.2, 20], [-23.6, -250]]];
  ribbon(k, track, (k.lo ? paths.slice(0, 6) : paths).map(p => [p, 0.4, [-0.8, 0.8]]), { step: k.lo ? 6 : 3 });
  for (let i = 0; i < 8; i++) k.decal('footprints', [r.range(-1.5, 1.5), 0, -5 + i * 1.4], [0, 1, 0], { opacity: 0.35, turn: r.range(-0.3, 0.3) });

  // ---- scrub
  const clear = (x, z) => (x > -11 && x < 40 && z > -30 && z < 40) || Math.abs(x) < 7 || (x > -26 && x < -17) || (z < 0 && Math.abs(x - (-z) * 0.22) < 8);
  const near = [[], [], [], []], mid = [[], [], [], []], farB = [];
  const cell = i => cellOf(1024, 1024, (i % 2) * 512, (i >> 1) * 512, 512, 512, 2);
  const put = (x, z, s, i = r.int(0, 3)) => {
    const d = Math.hypot(x - 5, z - 5);
    if (d < (k.lo ? 30 : 48)) near[i].push([x, 0, z, r() * 6, s]);
    else if (d < (k.lo ? 50 : 90)) mid[i].push([x, 0, z, r() * 6, s]);
    else farB.push([x, -0.08, z, 1.6 * s, 1.4 * s, cell(i), r() * 3, r.range(0.8, 1.05)]);
  };
  const n = [0, 500, 1100, 1800, 2400][k.detail];
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = 90 + Math.pow(r(), 0.6) * 280, x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (clear(x, z) || nz(x / 50 + 5, z / 50, 2) + (d - 150) / 700 < 0.66) continue;
    put(x, z, r.range(0.6, 1.3) * (1 + d / 500));
  }
  for (let i = 0; i < n / 14; i++) put(r.range(-90, -26.5), r.range(-120, 130), r.range(0.6, 1.4));
  for (let i = 0; i < n / 40; i++) put(r.range(-16.8, -12.5), r.range(-70, 90), r.range(0.5, 1.1));
  // clumps placed to sit behind the people in the exchange and the call
  const clump = (x, z, c = 4, s = 1) => { for (let i = 0; i < c; i++) put(x + r.range(-2.5, 2.5), z + r.range(-2.5, 2.5), s * r.range(0.7, 1.3)); };
  for (const [x, z, c, s] of [[-13.5, 22, 4, 1.2], [-13.5, -6, 3, 1.1], [-14, 31, 4, 1.3], [-13.6, 12, 3, 1], [-13.5, 4, 2, 0.9], [-9, -28, 2, 1], [30, 34, 3, 1], [-10, 38, 2, 1], [-8, 18, 2, 1], [-7, 26, 3, 1.1], [12, 31, 2, 1], [-9, 4, 1, 0.8], [-8, -22, 2, 1], [26, -26, 2, 1]]) clump(x, z, c, s);
  for (let i = 0; i < (k.lo ? 20 : 60); i++) { const x = r.range(-11, 22), z = r.range(0, 34); if ((Math.abs(x) < 6 && z < 16) || (x > 2 && x < 21 && z > 5 && z < 18) || (x > 12 && z < 14)) continue; put(x, z, r.range(0.35, 0.7), 3); }
  for (let i = 0; i < 4; i++) { k.instances(k.pick('bush' + i, k.detail < 3), near[i]); k.instances(`bush${i}_lo`, mid[i], {}, { cast: false }); }
  cards(k, scrub, farB);

  // ---- stones
  const st = [[], [], []], pb = [[], []];
  for (let i = 0; i < (k.lo ? 50 : 160); i++) { const x = r() < 0.6 ? r.range(-17, -11) : r.range(-11, 20), z = r.range(-20, 40); if (x > -6 && z < 5) continue; st[i % 3].push([x, 0, z, r() * 6, r.range(0.3, x < -11 ? 1.4 : 0.6)]); }
  for (let i = 0; i < (k.lo ? 80 : 500); i++) { const c = r() < 0.5 ? [10, 11] : [0, 0]; pb[i % 2].push([c[0] + r.range(-10, 10), 0, c[1] + r.range(-10, 10), r() * 6, r.range(0.3, 0.9)]); }
  st.forEach((l, i) => k.instances('stone' + i, l, {}, { cast: k.detail >= 3 })); pb.forEach((l, i) => k.instances('peb' + i, l, {}, { cast: false }));
  for (const [x, z, s] of [[-14, 8, 0.8], [-13.8, -2, 0.6], [-14.5, 26, 1], [-9, 30, 0.7]]) k.model(k.pick('boulder2'), x, 0, z, x, s);
  if (!k.lo) for (const [x, z] of [[-12.5, 15], [18, 18], [22, 16], [-12, -20]]) k.model('branch', x, 0, z, x * 3);

  return k.done({ cues: { headlights: p => k.R.flash?.([p[0], 1, p[2] + 3], '#fff0d0', 40, 0.25, 16) } });
}
