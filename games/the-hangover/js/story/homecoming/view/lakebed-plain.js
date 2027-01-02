// The dry lake on the cheapest tier, built without downloaded textures. Big Rock stands to the north-west; a dirt track and its fence run down the west side.
import { Kit, THREE, PI, TAU, geo, random, canvasTex } from '../../afternoon/view/kit.js';
import { KIT, mountains, terrain, noise2, powerPole, wires, SANS, band } from '../../afternoon/view/parts.js';
import { KIT2 } from './common.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Pairs of tyre ruts pressed into the clay along smooth curves.
function ruts(k, paths) {
  const mat = k.sign('ruts', 1, 8, (c, W, H) => {
    const q = random(3);
    const g = c.createLinearGradient(0, 0, W, 0); g.addColorStop(0, 'rgba(90,70,50,0)'); g.addColorStop(0.2, 'rgba(90,70,50,.55)'); g.addColorStop(0.5, 'rgba(80,62,46,.7)'); g.addColorStop(0.8, 'rgba(90,70,50,.55)'); g.addColorStop(1, 'rgba(90,70,50,0)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(50,38,28,.45)'; for (let y = 0; y < H; y += W * 0.5) { c.save(); c.translate(W / 2, y); for (const s of [-1, 1]) { c.save(); c.rotate(s * 0.5); c.fillRect(s > 0 ? 0 : -W * 0.32, 0, W * 0.32, W * 0.16); c.restore(); } c.restore(); }
    c.fillStyle = 'rgba(255,245,225,.35)'; c.fillRect(W * 0.06, 0, W * 0.08, H); c.fillRect(W * 0.86, 0, W * 0.08, H);
    for (let i = 0; i < 200; i++) { c.clearRect(q() * W, q() * H, 2, 3); }
  }, { alpha: true, repeat: true, px: 512, rough: 1 });
  mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -4; mat.opacity = 0.42;
  const P = [], N = [], U = [], I = [];
  for (const [pts, w = 0.42] of paths) {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1]))), L = curve.getLength(), n = Math.ceil(L / (k.lo ? 6 : 3)), S = curve.getSpacedPoints(n);
    for (const side of [-0.8, 0.8]) {
      const base = P.length / 3;
      S.forEach((p, i) => {
        const a = S[Math.max(0, i - 1)], b = S[Math.min(n, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
        const fade = Math.min(1, i / 6, (n - i) / 6) * w / 2, cx = p.x + nx * side, cz = p.z + nz * side, v = i * L / n / (w * 8);
        P.push(cx - nx * fade, 0.015, cz - nz * fade, cx + nx * fade, 0.015, cz + nz * fade); N.push(0, 1, 0, 0, 1, 0); U.push(0, v, 1, v);
        if (i) { const q = base + i * 2; I.push(q - 2, q - 1, q, q - 1, q + 1, q); }
      });
    }
  }
  k.flat(() => k.add(geo(P, N, U, I), mat));
}
// Broad stains, salt bloom and long fissures laid over the middle of the playa.
function mottle(k, cx, cz, size) {
  if (k.min) return;
  const px = k.lo ? 512 : 1024, nz = noise2(77);
  const t = canvasTex('playa' + px, px, px, (c, W) => {
    const S = 256, sm = document.createElement('canvas'); sm.width = sm.height = S; const x = sm.getContext('2d'), im = x.createImageData(S, S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const u = i / S, v = j / S, a = nz(u * 7, v * 7, 5), b = nz(u * 22 + 9, v * 22, 3), e = smooth(0.5, 0.3, Math.hypot(u - 0.5, v - 0.5)), o = (j * S + i) * 4;
      const dark = smooth(0.5, 0.68, a + (b - 0.5) * 0.4), pale = smooth(0.46, 0.32, a + (b - 0.5) * 0.3);
      if (dark > pale) { im.data[o] = 110; im.data[o + 1] = 86; im.data[o + 2] = 62; im.data[o + 3] = dark * 120 * e; }
      else { im.data[o] = 255; im.data[o + 1] = 250; im.data[o + 2] = 238; im.data[o + 3] = pale * 110 * e; }
    }
    x.putImageData(im, 0, 0); c.drawImage(sm, 0, 0, W, W);
    const q = random(8); c.lineCap = 'round';
    for (let i = 0; i < 45; i++) {
      let px2 = W * q.range(0.15, 0.85), py = W * q.range(0.15, 0.85), a = q() * TAU; c.strokeStyle = `rgba(70,52,38,${q.range(0.12, 0.28)})`; c.lineWidth = W / 700 * q.range(0.8, 2);
      c.beginPath(); c.moveTo(px2, py); for (let s = 0; s < 14; s++) { a += q.range(-0.7, 0.7); px2 += Math.cos(a) * W / 90; py += Math.sin(a) * W / 90; c.lineTo(px2, py); } c.stroke();
    }
    for (let i = 0; i < 2500; i++) { const a = q() * TAU, d = Math.sqrt(q()) * W * 0.4; c.fillStyle = q() < 0.6 ? 'rgba(80,62,46,.35)' : 'rgba(255,250,240,.4)'; c.fillRect(W / 2 + Math.cos(a) * d, W / 2 + Math.sin(a) * d, W / 500, W / 500); }
  });
  const m = k.custom({ map: t, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }, false);
  k.flat(() => k.floor(m, cx - size / 2, cz - size / 2, cx + size / 2, cz + size / 2, 0.01, { fit: true }));
}
// Distant scrub as crossed cards.
function scrubBand(k, list) {
  const mat = k.sign('farbush', 2, 1, (c, W, H) => {
    const q = random(5);
    for (let i = 0; i < 260; i++) { const a = q() * PI, d = Math.sqrt(q()); const x = W / 2 + Math.cos(a) * d * W * 0.42, y = H * 0.95 - Math.sin(a) * d * H * 0.8; const v = 85 + q() * 50 + (1 - y / H) * 40; c.fillStyle = `rgb(${v * 1.1},${v * 1.02},${v * 0.78})`; c.beginPath(); c.arc(x, y, W * q.range(0.02, 0.06), 0, 7); c.fill(); }
  }, { alpha: true, cut: true, double: true, px: 256, rough: 1 });
  const P = [], N = [], U = [], I = [];
  for (const [x, y, z, s, a] of list) for (let j = 0; j < 2; j++) {
    const t = a + j * PI / 2, dx = Math.cos(t) * s * 1.2, dz = Math.sin(t) * s * 1.2, n = P.length / 3, h = s * (0.7 + (a % 1) * 0.5);
    P.push(x - dx, y, z - dz, x + dx, y, z + dz, x + dx, y + h, z + dz, x - dx, y + h, z - dz); for (let e = 0; e < 4; e++) N.push(0, 1, 0); U.push(0, 0, 1, 0, 1, 1, 0, 1); I.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  k.flat(() => k.add(geo(P, N, U, I), mat));
}

export async function plain(ctx, k) {
  await k.load(KIT, KIT2);
  const r = k.rand, nz = noise2(21), day = ctx.variant === 'day';
  k.env({ shadowRange: 60, ground: '#a89a84', fog: { density: 0.0005, falloff: 0.004, max: 0.8 },
    looks: { desert_dawn: { sky: 'desert', skyK: 0.55, skySat: 1.2, skyTint: [0.92, 1.0, 1.04], sun: { az: 110, el: 20, color: '#fff0dc', power: 5.0, soft: 0.6 }, ambient: 0.42, ambientTint: [0.96, 1.0, 1.02], ground: '#c8bca4',
      fog: { color: '#a8b0b0', density: 0.0004, sun: 0.5 }, haze: 0.0008, rays: 0.2, exposure: -0.3, autoExposure: 0.3, contrast: 1.26, sat: 1.0, lift: [0, 0, 0], shadows: [-0.004, 0.002, 0.006], highlights: [0.008, 0.012, -0.004],
      charFill: 0.06, rim: { power: 0.3 }, shotLight: { preset: 'hard', fill: 0.3 } } } });

  // ---- the playa, in rings that coarsen with distance
  const clay = k.vc('dry_lake', '#ffffff', { scale: 0.8, tint: '#f4e8d4', bump: 0.7 });
  const shore = (x, z) => Math.hypot(x * 0.9, z) + (nz(x / 160, z / 160, 3) - 0.5) * 160;
  const height = (x, z) => { const s = shore(x, z); return s < 260 ? 0 : smooth(260, 900, s) * 16 + nz(x / 220, z / 220, 2) * smooth(260, 600, s) * 6; };
  {
    const rings = [0, 6, 12, 20, 30, 42, 56, 72, 90, 110, 135, 160, 190, 220, 250, 280, 310, 350, 400, 460, 530, 620, 750, 950, 1300], N = k.lo ? 48 : 96, P = [], U = [], I = [], C = [];
    rings.forEach((R, j) => { for (let i = 0; i <= N; i++) {
      const a = (i % N) / N * TAU, x = Math.cos(a) * R, z = Math.sin(a) * R, y = height(x, z) - (j ? 0 : 0);
      P.push(x, y, z); U.push(x, -z);
      // Detail fades with distance so that the long outer quads don't streak.
      const v = 0.9 + (nz(x / 25, z / 25, 3) - 0.5) * 0.6 * (1 - smooth(60, 200, R)) + (nz(x / 7, z / 7, 2) - 0.5) * 0.12 * (1 - smooth(15, 45, R)), e = smooth(200, 420, shore(x, z));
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
  mottle(k, 15, 10, 220);
  const loop = (cx, cz, R, a0, turns, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + i / n * turns * TAU, q = R * (1 + 0.15 * Math.sin(i * 0.9)); return [cx + Math.cos(a) * q, cz + Math.sin(a) * q]; });
  const paths = [
    [[[1, 180], [0.5, 90], [0.3, 50], [0, 9]]], [[[-6, 170], [-5, 80], [-1, 40], [4, 13]]], [[[34, -180], [22, -100], [12, -55], [3, -25], [0, -11]]],
    [[[-12, 60], [10, 40], [40, 36], [80, 22], [160, 30]]], [[[60, -140], [38, -60], [30, -20], [42, 40], [70, 120]]],
    [[[-12, -30], [20, -24], [60, -40], [140, -30]]], [[[-10, 100], [25, 60], [60, 70], [150, 60]]],
    [loop(48, -8, 11, 0.5, 1.3)], [loop(70, 60, 12, 2, 0.8, 10), 0.36],
    [[[-12, 24], [20, 22], [50, 10], [100, 0], [180, -10]], 0.36],
  ];
  ruts(k, k.lo ? paths.slice(0, 6) : paths);
  k.scatter(['crack2', 'sand_drift', 'dust', 'dirt'], 70, [-12, -40, 50, 50], { min: 2, max: 6, opacity: 0.4 });
  for (let i = 0; i < 8; i++) k.decal('footprints', [r.range(-1.5, 1.5), 0, -5 + i * 1.4], [0, 1, 0], { opacity: 0.45, turn: r.range(-0.3, 0.3) });
  for (let i = 0; i < 5; i++) k.decal('footprints', [6 + i * 1.8, 0, 12 - i * 0.4], [0, 1, 0], { opacity: 0.4, turn: -1.4 });

  // ---- scrub, sparse on the playa and thick along the track and shore
  const scrub = [[], []], put = (x, z, s) => scrub[r() < 0.5 ? 0 : 1].push([x, height(x, z) - 0.05, z, r() * 6, s]);
  const clear = (x, z) => (x > -12 && x < 65 && z > -45 && z < 45) || Math.abs(x) < 6 || (x > -27 && x < -16.5) || (z < 0 && Math.abs(x - (-z) * 0.22) < 8);
  const n = [50, 110, 200, 260, 300][k.detail];
  for (let i = 0; i < n; i++) { const a = r() * TAU, d = 30 + Math.pow(r(), 0.7) * 330, x = Math.cos(a) * d, z = Math.sin(a) * d; if (!clear(x, z) && (d > 180 || r() < 0.3)) put(x, z, r.range(0.6, 1.3) * (d > 150 ? 1.6 : 1)); }
  for (let i = 0; i < n / 3; i++) put(r.range(-50, -28), r.range(-90, 100), r.range(0.5, 1.3));
  for (let i = 0; i < n / 8; i++) put(r.range(-16.5, -13), r.range(-60, 80), r.range(0.4, 0.9));
  for (const [x, z, s] of [[-14, 22, 1.1], [-13.5, -6, 1], [-14.2, 31, 1.3], [-13.8, 13, 0.8], [24, -22, 1.2], [-9, -28, 1.1], [36, 30, 1], [-10, 38, 0.9], [44, -30, 1.3], [-10.5, 2, 0.6], [28, 40, 0.8]]) put(x, z, s);
  // a fringe just outside the open ground
  for (let i = 0; i < n / 3; i++) { const t = r(), side = i % 3; const [x, z] = side === 0 ? [r.range(68, 110), r.range(-90, 100)] : side === 1 ? [r.range(-10, 110), r.range(-110, -50)] : [r.range(-10, 110), r.range(60, 120)]; if (!clear(x, z) && nz(x / 30, z / 30, 2) + t * 0.3 > 0.55) put(x, z, r.range(0.6, 1.4)); }
  // the dark band of scrub where the playa meets the fans
  const farB = [];
  for (let i = 0; i < [150, 400, 900, 1200, 1400][k.detail]; i++) {
    const a = r() * TAU, d = 110 + Math.pow(r(), 1.3) * 380, x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (clear(x, z) || nz(x / 60 + 5, z / 60, 2) < 0.42) continue;
    farB.push([x, height(x, z) - 0.1, z, r.range(0.5, 1.3) * (1 + d / 500), r() * 3]);
  }
  scrubBand(k, farB);
  // stones along the verge and around Big Rock
  const stones = [];
  for (let i = 0; i < (k.lo ? 20 : 50); i++) { const a = r() * TAU, d = r.range(20, 34), x = -60 + Math.cos(a) * d, z = -90 + Math.sin(a) * d; stones.push([x, -0.1, z, r() * 6, r.range(0.4, 1.8)]); }
  for (let i = 0; i < (k.lo ? 10 : 30); i++) stones.push([r.range(-16.8, -13.2), -0.05, r.range(-60, 80), r() * 6, r.range(0.12, 0.35)]);
  k.instances('crag0', stones, { crag });
  scrub.forEach((l, i) => { const near = q => Math.hypot(q[0], q[2]) < 70; k.instances('scrub' + i, l.filter(near)); k.instances('scrub' + i, l.filter(q => !near(q)), {}, { cast: false }); });
  k.clutter('desert', [-17, -40, -10, 60], { count: 110, only: ['pebbles', 'tuft', 'rock', 'brush'], decals: false });
  k.clutter('desert', [-12, -30, 45, 45], { count: 90, only: ['pebbles', 'stick'], decals: false, avoid: [[-3, -8, 3, 6]] });
  k.clutter('desert', [-12, -40, 60, 55], { count: 50, only: ['tuft', 'grass'], decals: false, clump: 0.6, avoid: [[-5, -16, 6, 14], [2, 6, 22, 18]] });

  return k.done({ cues: { headlights: p => k.R.flash?.([p[0], 1, p[2] + 3], '#fff0d0', 40, 0.25, 16) } });
}
