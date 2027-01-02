// The bulk of a body, measured from its mesh in the rest pose, so that hands and other bodies meet its surface.
// No three.js here. All lengths are in the body's model space.
const ROWS = 8, SECT = 12;

const pct = (a, q) => { if (a.length < 4) return 0; a.sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * q))]; };
// distance of p from the segment a-b, and how far along it lies
function seg(x, y, z, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz || 1);
  return [Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t), t];
}

// pos: xyz per vertex. j, w: four joints and weights (0..255) per vertex. mt: four bytes per vertex, the third sway.
// idx: the solid triangles, whose middles fill in where vertices are sparse.
export function measure(def, pos, j, w, mt, idx) {
  const J = def.J, at = i => [J[i * 3], J[i * 3 + 1], J[i * 3 + 2]];
  const hip = at(0), neck = at(4), sh = at(7), el = at(8), wr = at(9), th = at(18), knee = at(19), an = at(20), u = hip[1] / 0.9;
  const y0 = hip[1] - 0.1 * u, y1 = neck[1], zc = hip[2];
  const n = pos.length / 3, bone = new Uint8Array(n);
  for (let i = 0; i < n; i++) { let b = j[i * 4], bw = w[i * 4]; for (let c = 1; c < 4; c++) if (w[i * 4 + c] > bw) { bw = w[i * 4 + c]; b = j[i * 4 + c]; } bone[i] = b; }
  const bins = Array.from({ length: ROWS * SECT }, () => []);
  const thigh = [], shin = [], arm = [], fore = [], under = [];
  let skirt = 0, low = 0;
  const H = { x: [], f: [], b: [], t: [] }, eye = def.eye, hs = def.meta?.hs || 1, hc = [0, eye[1] + 0.01 * hs, eye[2] - 0.08 * hs];
  const extra = def.extra || [];
  const take = (x, y, z, i) => {
    const b = bone[i], sway = mt ? mt[i * 4 + 2] : 0;
    if (mt && mt[i * 4 + 1] === 7) return;
    if (b >= 26) { const e = extra[b - 26]; if (!e || !/^(hat|visor)$/.test(e[0])) return; }
    if (b === 5 || b >= 26) {
      if (y < eye[1] - 0.08 * hs) return;
      if (Math.abs(y - hc[1]) < 0.05 * hs) { if (Math.abs(z - hc[2]) < 0.06 * hs) H.x.push(Math.abs(x)); if (Math.abs(x) < 0.05 * hs) (z > hc[2] ? H.f : H.b).push(Math.abs(z - hc[2])); }
      if (Math.abs(x) < 0.07 * hs && Math.abs(z - hc[2]) < 0.08 * hs && y > hc[1]) H.t.push(y - hc[1]);
      return;
    }
    if (y < knee[1] - 0.03 * u && y > an[1] + 0.08 * u && z > knee[2] - 0.05 * u) { low++; if (sway || Math.abs(x) > knee[0] + 0.16 * u || z > knee[2] + 0.16 * u) skirt++; }
    const ax = Math.abs(x);
    if (b === 7 || b === 13) { const [d, t] = seg(ax, y, z, sh, el); if (t > 0.35 && t < 0.9) arm.push(d); return; }
    if (b === 8 || b === 14) { const [d, t] = seg(ax, y, z, el, wr); if (t > 0.15 && t < 0.85) fore.push(d); return; }
    if ((b > 8 && b < 12) || (b > 14 && b < 18)) return;
    if (b === 18 || b === 22) { const [d, t] = seg(ax, y, z, th, knee); if (t > 0.3 && t < 0.85 && !sway) thigh.push(d); }
    if (b === 19 || b === 23) { const [d, t] = seg(ax, y, z, knee, an); if (t > 0.15 && t < 0.7 && !sway) shin.push(d); }
    // how far the seat of the body lies behind the hip joints
    if (ax > 0.03 * u && ax < 0.15 * u && Math.abs(y - (hip[1] - 0.04 * u)) < 0.05 * u && z < zc && !sway) under.push(zc - z);
    if (y < y0 || y >= y1 || (sway && (z < zc || y > hip[1] + 0.2 * u)) || ax > sh[0] + (y > sh[1] - 0.2 * u ? -0.02 : 0.08) * u) return;
    const r = Math.min(ROWS - 1, Math.floor((y - y0) / (y1 - y0) * ROWS)), a = Math.atan2(ax, z - zc), s = Math.round(a / (Math.PI * 2) * SECT);
    bins[r * SECT + s].push(Math.hypot(x, z - zc));
  };
  for (let i = 0; i < n; i++) take(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], i);
  if (idx) for (let t = 0, st = idx.length > 60000 ? 6 : 3; t < idx.length; t += st) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    take((pos[a] + pos[b] + pos[c]) / 3, (pos[a + 1] + pos[b + 1] + pos[c + 1]) / 3, (pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3, idx[t]);
  }
  const P0 = plain(def), R = new Float32Array(ROWS * SECT);
  for (let r = 0; r < ROWS; r++) for (let s = 0; s <= SECT / 2; s++) {
    const i = r * SECT + s, v = bins[i].length >= 4 ? pct(bins[i], 0.8) : 0;
    R[i] = v ? Math.min(P0.R[i] * 2.2, Math.max(P0.R[i] * 0.6, v)) : 0;
  }
  for (let pass = 0; pass < 4; pass++) for (let r = 0; r < ROWS; r++) for (let s = 0; s <= SECT / 2; s++) {
    const i = r * SECT + s; if (R[i]) continue;
    const nb = [s ? R[i - 1] : 0, s < SECT / 2 ? R[i + 1] : 0, r ? R[i - SECT] : 0, r < ROWS - 1 ? R[i + SECT] : 0].filter(Boolean);
    if (nb.length) R[i] = nb.reduce((p, q) => p + q) / nb.length;
  }
  for (let r = 0; r < ROWS; r++) for (let s = 0; s <= SECT / 2; s++) { const i = r * SECT + s; if (!R[i]) R[i] = P0.R[i]; R[r * SECT + (SECT - s) % SECT] = R[i]; }
  const lim = (v, d, lo = 0.7, hi = 1.8) => (v ? Math.min(d * hi, Math.max(d * lo, v)) : d);
  return {
    y0, y1, zc, R, u,
    thigh: lim(pct(thigh, 0.6), P0.thigh, 0.7, 1.6), shin: lim(pct(shin, 0.6), P0.shin, 0.7, 1.6),
    arm: lim(pct(arm, 0.6), P0.arm, 0.7, 1.8), fore: lim(pct(fore, 0.6), P0.fore, 0.7, 1.8),
    seat: lim(pct(under, 0.8), P0.seat, 0.7, 1.6),
    head: { c: hc, x: lim(pct(H.x, 0.9), 0.085 * hs, 0.9, 2.6), f: lim(pct(H.f, 0.85), 0.11 * hs, 0.75, 3), b: lim(pct(H.b, 0.9), 0.11 * hs, 0.75, 3), t: lim(pct(H.t, 0.98), 0.13 * hs, 0.9, 3) },
    skirt: low > 20 && skirt / low > 0.3,
  };
}

// A plain body for when no mesh is at hand.
export function plain(def) {
  const J = def.J, u = J[1] / 0.9, hs = def.meta?.hs || 1, k = hs * (def.meta?.faceK || 1), R = new Float32Array(ROWS * SECT);
  for (let i = 0; i < R.length; i++) { const a = (i % SECT) / SECT * Math.PI * 2; R[i] = (0.13 + 0.05 * Math.abs(Math.sin(a))) * u; }
  return { y0: J[1] - 0.1 * u, y1: J[13], zc: J[2], R, u, thigh: 0.085 * u, shin: 0.06 * u, arm: 0.05 * u, fore: 0.04 * u, seat: 0.13 * u,
    head: { c: [0, def.eye[1] + 0.01 * hs, def.eye[2] - 0.08 * hs], x: 0.085 * k, f: 0.11 * k, b: 0.11 * k, t: 0.13 * k }, skirt: false };
}

// Distance from the trunk's axis to its surface at rest height y, toward angle a (0 ahead, pi/2 to the left).
export function girth(S, y, a) {
  const fy = Math.min(ROWS - 1, Math.max(0, (y - S.y0) / (S.y1 - S.y0) * ROWS - 0.5)), r = Math.min(ROWS - 2, Math.floor(fy)), ty = fy - r;
  const fa = ((((a / (Math.PI * 2)) % 1) + 1) % 1) * SECT, s = Math.floor(fa) % SECT, s2 = (s + 1) % SECT, ta = fa - Math.floor(fa);
  const g = rr => S.R[rr * SECT + s] * (1 - ta) + S.R[rr * SECT + s2] * ta;
  return g(r) * (1 - ty) + g(r + 1) * ty;
}
// The point on the trunk's surface in rest space.
export function onTrunk(S, y, a, off = 0) { const r = girth(S, y, a) + off; return [Math.sin(a) * r, y, S.zc + Math.cos(a) * r]; }
