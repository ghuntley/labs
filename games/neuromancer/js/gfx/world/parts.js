// Picks movable parts out of a model that was baked as one mesh.

// Splits an index list. `which(x, y, z, surface)` names the part a vertex lies in, or -1.
// A connected shell goes to a part only when all of its vertices do.
// Returns { rest, parts } with one index list per part.
export function splitShells(g, I, count, which) {
  const n = g.n, up = new Int32Array(n), at = new Int8Array(n).fill(-2);
  for (let i = 0; i < n; i++) up[i] = i;
  const find = i => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  const join = (a, b) => { a = find(a); b = find(b); if (a !== b) up[b] = a; };
  const of = i => (at[i] === -2 ? (at[i] = which(g.P[i * 3], g.P[i * 3 + 1], g.P[i * 3 + 2], g.S[i])) : at[i]);
  // shells are joined across seams in their normals, within one surface
  const seen = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t]; join(a, I[t + 1]); join(a, I[t + 2]); of(a); of(I[t + 1]); of(I[t + 2]);
    for (let k = 0; k < 3; k++) {
      const i = I[t + k], key = `${g.S[i]}|${Math.round(g.P[i * 3] * 500)}|${Math.round(g.P[i * 3 + 1] * 500)}|${Math.round(g.P[i * 3 + 2] * 500)}`;
      const j = seen.get(key); if (j === undefined) seen.set(key, i); else join(j, i);
    }
  }
  const shell = new Map();
  for (let i = 0; i < n; i++) {
    if (at[i] === -2) continue;
    const r = find(i), s = shell.get(r);
    if (s === undefined) shell.set(r, at[i]); else if (s !== at[i]) shell.set(r, -1);
  }
  const lists = Array.from({ length: count }, () => []), rest = [];
  for (let t = 0; t < I.length; t += 3) {
    const p = shell.get(find(I[t])) ?? -1;
    (p < 0 ? rest : lists[p]).push(I[t], I[t + 1], I[t + 2]);
  }
  return { rest: Uint32Array.from(rest), parts: lists.map(l => Uint32Array.from(l)) };
}

// Wheels turning about x on the road craft: [x, y, z, radius, width], as modelled in craftlib.py.
const pair = (x, y, z, r, w) => [[x, y, z, r, w], [-x, y, z, r, w]];
export const WHEELS = {
  c_trike: [[0, 0.31, -1.15, 0.31, 0.16], ...pair(0.78, 0.33, 0.8, 0.33, 0.3)],
  c_cart: [-0.85, 0, 0.85].flatMap(z => pair(0.78, 0.3, z, 0.3, 0.26)),
};
export const splitWheels = (g, I, W) => splitShells(g, I, W.length, (x, y, z) => W.findIndex(([cx, cy, cz, r, w]) => Math.abs(x - cx) < w / 2 + 0.01 && Math.hypot(y - cy, z - cz) < r + 0.012));

// Telephones whose handset comes off for a call. `cord` is where the lead leaves the base.
export const PHONES = {
  wallphone: { cord: [-0.05, -0.29, 0.08], steel: true, handset: (x, y, z) => x < -0.035 && z > 0.065 && y < 0.2 && (z > 0.125 || y < -0.28) },
  phone: { cord: [-0.1, 0.03, -0.05], tint: '#b02018', rest: 0.3, handset: (x, y) => y > 0.075 },
};
export const splitHandset = (g, I, P) => splitShells(g, I, 1, (x, y, z) => (P.handset(x, y, z) ? 0 : -1));

// Painted rows of spectators come out of the static mesh; each strip they covered becomes a row of seats.
// -> { rest, strips: [{ a: [x,z], b: [x,z], y, n: [x,z] facing, e: [r,g,b] }] } or null
export function takeStands(g, names, I, light) {
  const is = g.surfs.map(s => names[s[0]] === 'crowd'); if (!is.some(Boolean)) return null;
  const rest = [], strips = [], P = g.P;
  for (let i = 0; i < I.length; i += 3) {
    const t = [I[i], I[i + 1], I[i + 2]];
    if (!is[g.S[t[0]]]) { rest.push(t[0], t[1], t[2]); continue; }
    const y = Math.min(...t.map(k => P[k * 3 + 1])), low = t.filter(k => P[k * 3 + 1] < y + 0.05);
    if (low.length !== 2) continue;
    let nx = g.N[t[0] * 3], nz = g.N[t[0] * 3 + 2]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    const e = [0, 0, 0];
    for (const k of t) { const a = (g.la[k] + (light.off || 0)) * 3, b = (g.lb[k] + (light.off || 0)) * 3, w = g.lw[k] / 510; for (let c = 0; c < 3; c++) e[c] += (light.E[a + c] + (light.E[b + c] - light.E[a + c]) * w) / 3; }
    strips.push({ a: [P[low[0] * 3], P[low[0] * 3 + 2]], b: [P[low[1] * 3], P[low[1] * 3 + 2]], y, n: [nx, nz], e });
  }
  return strips.length ? { rest: Uint32Array.from(rest), strips } : null;
}
