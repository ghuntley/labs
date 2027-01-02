// Scanned ground and paving of the outdoor builders' own (assets/outdoors, from art/outdoors_ground.py).
// Each loads the first time a place uses it and then stands in for a shared surface by name.
import { lib, DEPTH, loadTex, surface } from './models.js';
import { col } from './out-kit.js';

// name: [relief depth in metres, mean colour, laid in courses]
const OWN = {
  setts: [0.015, [0.5, 0.47, 0.43], 1], slabs: [0.012, [0.54, 0.51, 0.47], 1], fan: [0.014, [0.47, 0.45, 0.42], 1],
  turf: [0.02, [0.34, 0.34, 0.21]], sward: [0.025, [0.37, 0.35, 0.23]], trail: [0.025, [0.44, 0.37, 0.29]], arena: [0.02, [0.62, 0.53, 0.42]],
  beach: [0.012, [0.62, 0.56, 0.47]], shingle: [0.03, [0.47, 0.44, 0.4]], bedrock: [0.045, [0.47, 0.42, 0.37]], snow: [0.03, [0.8, 0.82, 0.86]], litter: [0.03, [0.34, 0.29, 0.23]],
  basalt: [0.03, [0.2, 0.2, 0.23]], cave: [0.05, [0.4, 0.38, 0.37]], hewn: [0.01, [0.55, 0.53, 0.5]], flags: [0.02, [0.45, 0.42, 0.39], 1],
};
for (const [n, [d, avg]] of Object.entries(OWN)) {
  const k = '../outdoors/' + n; DEPTH[k] = d; if (lib.avg) lib.avg[k] = avg;
}
/** The name under which the shared loaders find a surface. */
export const tex = n => (OWN[n] ? '../outdoors/' + n : n);
/** Options the shared ground material needs for one of these. */
export const groundOpts = n => (OWN[n] ? { keep: !!OWN[n][2], matte: OWN[n][2] ? 0.2 : 0.35 } : {});

/** A surface for laid paving built as geometry: scanned stone with its relief, drawn just over the ground beneath. */
export async function paveMat(O, key, name, { tile = 2, depth, c, lift = 1, rough = 1.15 } = {}) {
  const k = tex(name), [a, n, h] = await Promise.all([loadTex(k, true), loadTex(k + '_n'), loadTex(k + '_h')]);
  const m = surface(a, n, { macro: true, ground: true, keep: true, matte: 0.25, h, depth: depth ?? DEPTH[k], tile, tex: k, wear: 0.2, age: 0.4, imp: 0.4, grow: 0, cav: 0.5, rough });
  if (c) m.color.setRGB(...c);
  m.userData.tile = tile; m.userData.flat = true; m.polygonOffset = true; m.polygonOffsetFactor = -lift; m.polygonOffsetUnits = -lift * 2;
  return (O.mats[key] = m);
}

/** A flat piece of paving. pts [[x, z], ...]; uv(x, z) in metres. */
export function pave(g, key, pts, c, y = 0.006, uv = (x, z) => [x, z], ao = 1) {
  const b = g.buf(key), C = col(c), o = b.n;
  let area = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; }
  for (const [x, z] of pts) { const [u, v] = uv(x, z); g.v(b, x, y, z, 0, 1, 0, C, ao, u, v); }
  for (let i = 1; i < pts.length - 1; i++) area < 0 ? b.idx.push(o, o + i, o + i + 1) : b.idx.push(o, o + i + 1, o + i);
}
/** One cut stone with chamfered edges, standing a little proud. */
export function sett(g, key, pts, c, { y = 0.02, bev = 0.025, off = 0 } = {}) {
  const b = g.buf(key), C = col(c), n = pts.length; let cx = 0, cz = 0, area = 0;
  for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; cx += p[0] / n; cz += p[1] / n; area += p[0] * q[1] - q[0] * p[1]; }
  const P = area < 0 ? pts : pts.slice().reverse();
  const inner = P.map(([x, z]) => { const dx = cx - x, dz = cz - z, l = Math.hypot(dx, dz) || 1, k = Math.min(0.3, (bev * 1.4) / l); return [x + dx * k, z + dz * k]; });
  const o = b.n; for (const [x, z] of inner) g.v(b, x, y, z, 0, 1, 0, C, 1, x + off, z + off * 0.7);
  for (let i = 1; i < n - 1; i++) b.idx.push(o, o + i, o + i + 1);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, p = P[i], q = P[j], mx = (p[0] + q[0]) / 2 - cx, mz = (p[1] + q[1]) / 2 - cz, l = Math.hypot(mx, mz) || 1, s = b.n;
    for (const [[x, z], yy, ao] of [[p, 0, 0.55], [q, 0, 0.55], [inner[j], y, 0.9], [inner[i], y, 0.9]]) g.v(b, x, yy, z, mx / l, 1.2, mz / l, C, ao, x + off, z + off * 0.7);
    b.idx.push(s, s + 1, s + 2, s, s + 2, s + 3);
  }
}
