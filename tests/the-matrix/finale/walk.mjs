// Walks a capsule through a list of waypoints using the engine's collision world.
import { World } from '../../../games/the-matrix/core/world.js';

export function worldOf(def, variant = '') {
  const v = def.variants?.[variant] || {};
  const d = { ...def, ...v, anchors: { ...def.anchors, ...v.anchors }, props: { ...def.props, ...v.props }, colliders: [...(v.replaceColliders ? [] : def.colliders || []), ...(v.colliders || [])] };
  const w = new World(d);
  for (const [id, p] of Object.entries(d.props)) if (p?.solid && p.visible !== false) w.add({ box: [p.pos[0], p.pos[1] + p.size[1] / 2, p.pos[2], ...p.size], yaw: p.yaw || 0, id });
  return w;
}
export const at = (w, t) => { const a = typeof t === 'string' ? w.def.anchors[t] : t; if (!a) throw new Error('no anchor ' + t); return a; };

// Returns null when the route is passable, otherwise a description of where it stopped.
export function walk(w, route, r = 0.3) {
  const p = [...at(w, route[0]).slice(0, 3)];
  for (const t of route.slice(1)) {
    const q = at(w, t); let stuck = 0;
    for (let i = 0; i < 4000; i++) {
      const dx = q[0] - p[0], dz = q[2] - p[2], l = Math.hypot(dx, dz);
      if (l < 0.25) break;
      const s = Math.min(l, 0.1), o = [...p];
      p[0] += dx / l * s; p[2] += dz / l * s; w.collide(p, r);
      const g = w.ground(p[0], p[1], p[2], 0.4); if (!g) return `no ground at ${p.map(v => v.toFixed(2))} heading to ${t}`;
      p[1] = g.y;
      if (Math.hypot(p[0] - o[0], p[2] - o[2]) < s * 0.3) { if (++stuck > 10) return `blocked at ${p.map(v => v.toFixed(2))} heading to ${t}`; } else stuck = 0;
    }
    if (Math.abs(p[1] - q[1]) > 0.5) return `reached ${t} at height ${p[1].toFixed(2)}, expected ${q[1]}`;
  }
  return null;
}
// Anchors that sit inside geometry or float.
export function badAnchors(w, skip = []) {
  const out = [];
  for (const [k, a] of Object.entries(w.def.anchors)) {
    if (skip.some(s => (s instanceof RegExp ? s.test(k) : s === k))) continue;
    const p = a.slice(0, 3), g = w.ground(p[0], p[1], p[2], 0.4);
    if (!g || Math.abs(g.y - p[1]) > 0.3) out.push(`${k} off ground (${g?.y})`);
    else if (w.collide([p[0], g.y, p[2]], 0.25)) out.push(`${k} inside geometry`);
  }
  return out;
}
