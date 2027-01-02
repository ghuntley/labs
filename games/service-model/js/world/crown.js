// Small geometry that breaks the straight outline of buildings: plant and
// aerials on flat roofs, pots on chimneys, ridge tiles, gutters and downpipes,
// quoins and dentils. Purely visual.
import { rng, hash } from '../util.js';
import { MAT, scalec, rgb } from '../gfx/kit.js';

const seed = (x, z) => rng(hash(Math.round(x * 10), Math.round(z * 10), 911));
const spec = (s, d) => (Array.isArray(s) ? s : [s || d[0], d[1]]);

// Things standing on a flat roof whose deck is at y.
export function rooftop(W, m, x0, z0, x1, z1, y, o = {}) {
  if (!W.det) return;
  const r = seed(x0, z1), w = x1 - x0, d = z1 - z0, far = !!o.far, k = far ? 1.6 : 1;
  if (w < 5 || d < 5) return;
  const n = Math.min(far ? 3 : W.det > 1 ? 7 : 3, 1 + Math.floor(w * d / 120));
  if (o.ruined) { // snapped columns and bent girders where the upper floors went
    for (let i = 0; i < n + 3; i++) {
      const x = r.range(x0 + 0.5, x1 - 0.5), z = r() < 0.5 ? (r() < 0.5 ? z0 + 0.4 : z1 - 0.4) : r.range(z0, z1), h = r.range(1, 5) * k;
      if (r() < 0.6) { m.set(scalec('#5e5c58', r.range(0.7, 1.1)), MAT.concrete); m.box(x - 0.3 * k, y, z - 0.3 * k, x + 0.3 * k, y + h, z + 0.3 * k, 'd'); if (r() < 0.5) m.box(x, y + h - 0.4 * k, z - 0.25 * k, x + r.range(1, 3) * k, y + h, z + 0.25 * k); }
      else { m.set('#4a3c34', MAT.rust); m.beam([x, y, z], [x + r.range(-2, 2) * k, y + h, z + r.range(-2, 2) * k], 0.2 * k); }
    }
    return;
  }
  for (let i = 0; i < n; i++) {
    const x = r.range(x0 + 2, x1 - 2), z = r.range(z0 + 2, z1 - 2), t = r();
    if (t < 0.3) { // air handler with a fan cowl
      const a = r.range(0.8, 1.6) * k, h = r.range(0.9, 1.6) * k;
      m.set(scalec('#7c7e80', r.range(0.8, 1.1)), MAT.paint); m.box(x - a, y, z - a * 0.6, x + a, y + h, z + a * 0.6, 'd');
      m.set('#3a3c3e', MAT.iron); m.cyl(x, y + h, z, a * 0.4, a * 0.4, 0.25 * k, far ? 6 : 10);
      if (!far && W.det > 1) for (let v = 0.2; v < h - 0.2; v += 0.18) m.box(x - a * 0.8, y + v, z + a * 0.6, x + a * 0.8, y + v + 0.06, z + a * 0.6 + 0.04, 'b');
    } else if (t < 0.55) { // aerial mast with cross arms
      const h = r.range(3, 8) * k;
      m.set('#4a4c4e', MAT.iron); m.beam([x, y, z], [x, y + h, z], 0.1 * k);
      for (let j = 1; j <= 3; j++) { const v = y + h * (0.55 + j * 0.13), a = (1.3 - j * 0.3) * k; m.beam([x - a, v, z], [x + a, v, z], 0.06 * k); }
      if (!far) { m.beam([x, y + h * 0.6, z], [x + 1.5, y, z + 1], 0.025); m.beam([x, y + h * 0.6, z], [x - 1.5, y, z - 1], 0.025); }
    } else if (t < 0.72 && w > 10) { // water tank on legs
      const R = r.range(1.1, 1.7) * k, l = 1.8 * k;
      m.set('#3e3a36', MAT.iron); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.box(x + a * R * 0.6 - 0.08, y, z + b * R * 0.6 - 0.08, x + a * R * 0.6 + 0.08, y + l, z + b * R * 0.6 + 0.08, 'td');
      m.set(r() < 0.5 ? '#6a5a4a' : '#70767a', r() < 0.5 ? MAT.planks : MAT.rust); m.cyl(x, y + l, z, R, R, R * 1.6, far ? 8 : 12, 2);
      m.set('#44464a', MAT.iron); m.cyl(x, y + l + R * 1.6, z, R * 1.08, 0, R * 0.6, far ? 8 : 12, false);
    } else if (t < 0.88) { // vent stacks
      m.set('#6e6a64', MAT.rust);
      for (let j = 0; j < 3; j++) { const h = r.range(0.8, 2.2) * k, px = x + j * 0.6 * k; m.cyl(px, y, z, 0.14 * k, 0.14 * k, h, 6, false); m.cyl(px, y + h + 0.1, z, 0.26 * k, 0.05, 0.18 * k, 6, false); }
    } else { // stair head
      m.set('#6e6c68', MAT.concrete); m.box(x - 1.5 * k, y, z - 1.2 * k, x + 1.5 * k, y + 2.6 * k, z + 1.2 * k, 'd');
      m.set('#55534f', MAT.concrete); m.box(x - 1.65 * k, y + 2.6 * k, z - 1.35 * k, x + 1.65 * k, y + 2.8 * k, z + 1.35 * k);
    }
  }
}

// Dressing for Builder.building.
export function crown(W, m, x0, z0, x1, z1, y, h, o) {
  if (!W.det || o.crown === false) return;
  const r = seed(x1, z0), fine = W.det > 1, top = y + h;
  const [wm, wc] = spec(o.s, ['concrete', '#8a8680']), [tm, tc] = spec(o.trim, ['trim', '#a8a294']);
  const pitched = o.roof === 'gable' || o.roof === 'hip', classic = /ashlar|stone|brick|trim|marble/.test(wm) && tm === 'trim';
  if (!pitched && o.roof !== null && !classic) rooftop(W, m, x0, z0, x1, z1, top + 0.4, { ...o, ruined: o.broken > 0.5 });
  if (o.far) return;
  const sides = [['s', x1 - x0, (x0 + x1) / 2, z1, 0], ['n', x1 - x0, (x0 + x1) / 2, z0, Math.PI], ['e', z1 - z0, x1, (z0 + z1) / 2, Math.PI / 2], ['w', z1 - z0, x0, (z0 + z1) / 2, -Math.PI / 2]];
  for (const [sd, L, cx, cz, ry] of sides) {
    if (o.sides && !o.sides.includes(sd)) continue;
    m.at(cx, y, cz, ry);
    if (classic && o.win !== false) {
      if (fine) { // dentil course under the eaves
        m.set(tc, MAT[tm]); const v = pitched ? h - 0.28 : h - 0.5, n = Math.floor(L / 0.45);
        for (let i = 0; i < n; i++) { const u = -L / 2 + (i + 0.5) * L / n; m.box(u - 0.1, v, 0, u + 0.1, v + 0.2, 0.14, 'bt'); }
        m.box(-L / 2, v - 0.08, 0, L / 2, v, 0.08, 'b');
      }
      // quoins clasping the corners
      m.set(scalec(tc, 0.95), MAT[tm]);
      const q = fine ? 0.45 : 0.9;
      for (let v = 0.6, i = 0; v < h - 0.8; v += q, i++) for (const s of [-1, 1]) {
        const l = (i + (sd === 'e' || sd === 'w' ? 1 : 0)) % 2 ? 0.45 : 0.75, a = s * L / 2;
        m.box(Math.min(a, a - s * l) - (s < 0 ? 0.04 : 0), v, 0, Math.max(a, a - s * l) + (s > 0 ? 0.04 : 0), v + q - 0.04, 0.04, 'b');
      }
    } else if (o.win !== false && L > 6) { // downpipe
      const u = (r() < 0.5 ? -1 : 1) * (L / 2 - 0.35);
      m.set('#3c3e40', MAT.iron); m.tube([[u, h - 0.2, 0.3], [u, h - 0.6, 0.14], [u, 0.3, 0.14], [u, 0.1, 0.35]], 0.06, 0.06, 6);
      if (fine) for (let v = 1.5; v < h - 1; v += 2.5) m.box(u - 0.09, v, 0, u + 0.09, v + 0.05, 0.22, 'b');
    }
    if (!pitched && o.roof !== null && !classic && !o.broken && fine && L > 8) { // a guard rail
      if (r() < 0.4) { m.set('#44474a', MAT.iron); for (let u = -L / 2 + 0.5; u < L / 2; u += 2) m.box(u - 0.025, h + 0.4, -0.3, u + 0.025, h + 1.4, -0.25, 'd'); m.box(-L / 2 + 0.5, h + 1.4, -0.31, L / 2 - 0.5, h + 1.45, -0.24); }
    }
    m.pop();
  }
}

// Ridge, hips, gutters and finials for Builder.roof. a and b are the ridge ends.
export function roofTrim(W, m, x0, z0, x1, z1, y, a, b, s, hip) {
  if (!W.det) return;
  const [rm, rc] = spec(s, ['slate', '#4a4e56']), c = scalec(rgb(rc), 0.8), fine = W.det > 1;
  m.set(c, MAT[rm] ?? MAT.slate);
  const up = p => [p[0], p[1] + 0.04, p[2]];
  m.tube([up(a), up(b)], 0.16, 0.16, 6);
  const alongX = x1 - x0 >= z1 - z0;
  if (hip) for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) m.tube([up([x, y, z]), up((alongX ? x === x0 : z === z0) ? a : b)], 0.12, 0.12, 5);
  // finials at the ridge ends
  m.set('#2e3034', MAT.iron);
  for (const p of [a, b]) { m.cyl(p[0], p[1], p[2], 0.07, 0.02, 0.9, 6); m.ball(p[0], p[1] + 0.45, p[2], 0.12, 0.12, 0.12, 8, 5); }
  if (fine) { // guttering round the eaves
    m.set('#34363a', MAT.iron);
    const E = [[[x0, y, z1], [x1, y, z1]], [[x0, y, z0], [x1, y, z0]], [[x0, y, z0], [x0, y, z1]], [[x1, y, z0], [x1, y, z1]]];
    E.forEach((e, i) => { if (hip || (i < 2) === alongX) m.beam([e[0][0], y - 0.05, e[0][2]], [e[1][0], y - 0.05, e[1][2]], 0.14, 0.14); });
  }
}

// Clay pots along the top of a chimney stack.
export function pots(W, x0, z0, x1, z1, y) {
  if (!W.geo || !W.det) return;
  const m = W.m(x0, z0), alongX = x1 - x0 > z1 - z0, L = alongX ? x1 - x0 : z1 - z0, n = Math.max(1, Math.floor(L / 0.5)), r = seed(x0, z0);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, x = alongX ? x0 + L * t : (x0 + x1) / 2, z = alongX ? (z0 + z1) / 2 : z0 + L * t, h = r.range(0.4, 0.7);
    m.set(scalec('#9a5a40', r.range(0.8, 1.1)), MAT.concrete); m.lathe(x, y, z, [[0.17, 0], [0.13, h * 0.8], [0.16, h * 0.85], [0.16, h], [0.1, h]], 8);
  }
}
