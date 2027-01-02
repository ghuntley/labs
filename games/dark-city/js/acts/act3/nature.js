// Trees, palms and grass.
import * as THREE from '../../vendor/three.js';
import { PI, TAU, add, mul, norm, lerp, mix, sub, cross } from './geo.js';
import { T } from './tuning.js';

// Declares the finishes plants are drawn in: 'barkN' and 'leaves', cards cut from a painted spray that stir in the wind.
export function plantFinish(D, o = {}) {
  D.def('barkN', 'bark', { grime: 0.6 }, o.bark || 0x5a4c40);
  const tex = D.canvasTex(512, 512, (x, w, h, r) => {
    const u = w / 512; x.scale(u, u);
    // left half: a spray of leaves. right half: a palm frond, then blades of grass below it.
    x.strokeStyle = '#5a5040'; x.lineWidth = 3;
    const twig = (px, py, a, l, n) => {
      const ex = px + Math.cos(a) * l, ey = py + Math.sin(a) * l; x.strokeStyle = '#6a6050'; x.lineWidth = n + 1; x.beginPath(); x.moveTo(px, py); x.lineTo(ex, ey); x.stroke();
      for (let i = 0; i < (n ? 3 : 7); i++) { const t = 0.3 + 0.7 * i / (n ? 3 : 7), lx = lerp(px, ex, t), ly = lerp(py, ey, t); if (n) twig(lx, ly, a + (i % 2 ? 0.7 : -0.7) + r.range(-0.3, 0.3), l * 0.6, n - 1); leafAt(lx, ly, a + r.range(-1.4, 1.4)); }
    };
    const leafAt = (px, py, a) => { const v = 150 + r() * 105; x.fillStyle = `rgb(${v * 0.9},${v},${v * 0.7})`; x.save(); x.translate(px, py); x.rotate(a); x.beginPath(); x.ellipse(11, 0, 12, 6.5, 0, 0, 7); x.fill(); x.restore(); };
    for (let i = 0; i < 6; i++) twig(128, 250, -PI / 2 + (i - 2.5) * 0.45, 95, 2);
    for (let i = 0; i < 160; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 100; leafAt(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, r() * 6); }
    // frond, running up the right column
    for (let i = 0; i < 46; i++) { const t = i / 46, y = 500 - t * 490, L = 110 * Math.sin(Math.min(1, t * 0.9 + 0.12) * PI) + 8; for (const s of [-1, 1]) { const v = 170 + r() * 85; x.fillStyle = `rgb(${v * 0.92},${v},${v * 0.65})`; x.beginPath(); x.moveTo(384, y + 6); x.quadraticCurveTo(384 + s * L * 0.6, y - 10, 384 + s * L, y - 50 - r() * 10); x.quadraticCurveTo(384 + s * L * 0.5, y - 22, 384, y - 6); x.fill(); } }
    x.strokeStyle = '#c8c0a0'; x.lineWidth = 6; x.beginPath(); x.moveTo(384, 512); x.lineTo(384, 8); x.stroke();
    // grass
    for (let i = 0; i < 70; i++) { const bx = 20 + r() * 216, L = 120 + r() * 120, lean = r.range(-50, 50), v = 150 + r() * 105; x.fillStyle = `rgb(${v},${v * 0.97},${v * 0.7})`; x.beginPath(); x.moveTo(bx - 4, 512); x.quadraticCurveTo(bx + lean * 0.3, 512 - L * 0.6, bx + lean, 512 - L); x.quadraticCurveTo(bx + lean * 0.3 + 3, 512 - L * 0.6, bx + 4, 512); x.fill(); }
  });
  const sway = (o.sway ?? 1) * T.clothSwayM;
  const m = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.7 });
  m.name = 'act3leaves'; m.userData.finish = { kind: 'leaf', trans: 0.5, sss: 0.4 };
  const e = D.ext(m, 'act3leaves' + sway.toFixed(3), { vmain: `{ vec4 wp = modelMatrix * vec4(position, 1.0); float ph = wp.x * 0.7 + wp.z * 0.5 + wp.y * 0.9; transformed.x += sin(uTime * 1.7 + ph) * ${sway.toFixed(3)}; transformed.z += cos(uTime * 1.3 + ph * 1.3) * ${sway.toFixed(3)}; }` }, { kind: 'leaf' });
  D.own('leaves', e, { raw: true, plain: true });
}
const UV = { leaf: [0.01, 0.51, 0.49, 0.99], frond: [0.51, 0.01, 0.99, 0.99], grass: [0.01, 0.01, 0.49, 0.49] };
const quadUV = ([a, b, c, d]) => [[a, b], [c, b], [c, d], [a, d]];

// A card of leaves facing n.
function card(g, p, n, s, k = 1) {
  const a = norm(cross(n, Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), b = cross(n, a), A = mul(a, s), B = mul(b, s);
  g.quad(sub(sub(p, A), B), sub(add(p, A), B), add(add(p, A), B), add(sub(p, A), B), { uv: quadUV(UV.leaf), k: [k * 0.7, k * 0.7, k, k] });
}

// A broadleaf tree. o.bare leaves it without foliage.
export function tree(g, x, y, z, h = 7, o = {}) {
  const r = g.r, tips = [], depth = g.lo ? 2 : 3;
  g.use('barkN', () => {
    const br = (p, d, l, rad, n) => {
      const mid = add(add(p, mul(d, l * 0.5)), [r.range(-0.1, 0.1) * l, 0, r.range(-0.1, 0.1) * l]), q = add(p, mul(d, l));
      g.tube([p, mid, q], [rad, rad * 0.8, rad * 0.6], { seg: n > 1 ? 7 : 4 });
      if (n <= 0) { tips.push(q); return; }
      const c = n === depth ? 4 : 3;
      for (let i = 0; i < c; i++) { const a = i / c * TAU + r() * 1.5, s = r.range(0.5, 1.0); br(i === 0 ? q : mix(mid, q, r()), norm([d[0] + Math.cos(a) * s, d[1] + r.range(0, 0.5), d[2] + Math.sin(a) * s]), l * r.range(0.6, 0.8), rad * 0.6, n - 1); }
      if (n === 1) tips.push(mid);
    };
    g.cyl(x, y - 0.1, z, h * 0.05, h * 0.08, { r2: h * 0.032, seg: 8, caps: '' });
    br([x, y, z], norm([r.range(-0.08, 0.08), 1, r.range(-0.08, 0.08)]), h * 0.42, h * 0.032, depth);
  });
  if (o.bare) return;
  g.use('leaves' + (o.leaf || '#4a6a30'), () => {
    const per = g.lo ? 3 : 2, s = h * (g.lo ? 0.2 : 0.13);
    for (const t of tips) for (let i = 0; i < per; i++) card(g, add(t, [r.range(-0.5, 0.5) * s, r.range(-0.3, 0.5) * s, r.range(-0.5, 0.5) * s]), norm([r.range(-1, 1), r.range(-0.3, 1), r.range(-1, 1)]), s * r.range(0.8, 1.2), 0.6 + 0.5 * Math.min(1, Math.max(0, (t[1] - y) / h - 0.3) * 1.6));
  });
}
// A clipped shrub or hedge lump.
export function shrub(g, x, y, z, s = 1, c = '#4a6a30') {
  g.use('leaves' + c, () => { for (let i = 0; i < (g.lo ? 6 : 12); i++) { const n = norm([g.r.range(-1, 1), g.r.range(0, 1), g.r.range(-1, 1)]); card(g, add([x, y + s * 0.4, z], mul(n, s * 0.45)), norm(add(n, [g.r.range(-0.6, 0.6), 0.2, g.r.range(-0.6, 0.6)])), s * 0.5, 0.6 + n[1] * 0.5); } });
}
export function tuft(g, x, y, z, s = 0.6, c = '#a0a060') {
  g.use('leaves' + c, () => { const a0 = g.r() * 3; for (let i = 0; i < 2; i++) { const a = a0 + i * 1.57, dx = Math.cos(a) * s * 0.6, dz = Math.sin(a) * s * 0.6; g.quad([x - dx, y - 0.05, z - dz], [x + dx, y - 0.05, z + dz], [x + dx, y + s, z + dz], [x - dx, y + s, z - dz], { uv: quadUV(UV.grass), k: [0.6, 0.6, 1.1, 1.1] }); } });
}
// A palm leaning by `lean` metres toward angle `dir`.
export function palm(g, x, y, z, h = 8, o = {}) {
  const r = g.r, dir = o.dir ?? r() * TAU, lean = o.lean ?? h * 0.15;
  const P = t => [x + Math.cos(dir) * lean * t * t, y + h * t, z + Math.sin(dir) * lean * t * t];
  const n = g.hi ? 24 : 8, path = Array.from({ length: n + 1 }, (_, i) => P(i / n));
  g.use('barkN#8a7860', () => {
    g.tube(path, t => h * (0.022 + 0.02 * (1 - t) ** 4) * (1 + (g.hi ? 0.08 * (Math.round(t * n) % 2) : 0)), { seg: 8, k: t => (Math.round(t * n) % 2 ? 0.8 : 1.05) });
    const top = P(1); for (let i = 0; i < 4; i++) g.ball(top[0] + Math.cos(i * 1.6) * 0.22, top[1] - 0.3, top[2] + Math.sin(i * 1.6) * 0.22, 0.15, { seg: 6 });
  });
  const top = P(1), F = g.lo ? 8 : 12, L = h * 0.42;
  g.use('leaves' + (o.leaf || '#5a8a34'), () => {
    for (let i = 0; i < F; i++) {
      const a = i / F * TAU + r() * 0.4, up = i % 3 === 0 ? 0.9 : i % 3 === 1 ? 0.5 : 0.15, l = L * r.range(0.8, 1.1), dx = Math.cos(a), dz = Math.sin(a);
      g.surf(2, g.n(7, 4), (u, v) => {
        const out = l * v * (1 - up * 0.3), yy = l * (up * v - 0.75 * v * v), w = (u - 0.5) * l * 0.55;
        return [top[0] + dx * out - dz * w, top[1] + yy - Math.abs(w) * 0.45, top[2] + dz * out + dx * w];
      }, { uv: UV.frond, out: [0, 1, 0], k: i2 => 0.7 + 0.08 * i2 });
    }
  });
}
