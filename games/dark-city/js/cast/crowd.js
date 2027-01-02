// Passers-by who walk the pavements and, when the city is stopped, fall asleep where they stand.
import * as THREE from '../vendor/three.js';
import { rng, damp, dampAngle, clamp } from '../core/util.js';

const KINDS = {
  street: ['man', 'woman', 'folk1', 'folk8', 'folk2', 'folk5', 'man2', 'woman2', 'folk6', 'folk7', 'folk4', 'folk3'],
  night: ['man', 'folk8', 'folk2', 'woman', 'folk7', 'folk5', 'man3', 'woman3', 'folk1', 'woman2'],
  day: ['folk4', 'folk3', 'mother', 'father', 'folk1', 'folk5', 'man2', 'woman2', 'folk6', 'folk8'],
  rich: ['jeremy_rich', 'sylvia_rich', 'man3', 'woman3', 'folk7', 'folk8', 'musician'],
  club: ['folk4', 'woman3', 'man3', 'sylvia_rich', 'folk7', 'folk5', 'jeremy_rich', 'woman'],
  work: ['folk6', 'jeremy', 'sweeper', 'cabbie', 'newsvendor', 'folk1'],
  police: ['cop', 'cop2'],
  strangers: ['stranger', 'stranger2', 'stranger3'],
  bath: ['bather'],
  children: ['jane', 'matthew'],
};

// area: [x0, z0, x1, z1] | [x0, y0, z0, x1, y1, z1] | { x, y, z, w, d } | { min, max }
function rect(a) {
  if (!a) return { x0: -10, z0: -10, x1: 10, z1: 10, y: 0 };
  if (Array.isArray(a)) return a.length >= 6 ? { x0: a[0], y: a[1], z0: a[2], x1: a[3], z1: a[5] } : { x0: Math.min(a[0], a[2]), z0: Math.min(a[1], a[3]), x1: Math.max(a[0], a[2]), z1: Math.max(a[1], a[3]), y: 0 };
  if (a.min && a.max) return { x0: a.min[0] ?? a.min.x, y: a.min[1] ?? a.min.y ?? 0, z0: a.min[2] ?? a.min.z, x1: a.max[0] ?? a.max.x, z1: a.max[2] ?? a.max.z };
  if (a.x0 != null) return { y: 0, ...a };
  const w = a.w ?? a.width ?? (a.r ? a.r * 2 : 10), d = a.d ?? a.depth ?? a.h ?? w; return { x0: a.x - w / 2, x1: a.x + w / 2, z0: a.z - d / 2, z1: a.z + d / 2, y: a.y || 0 };
}
const pt = (p, y) => (p.isVector3 ? [p.x, p.y, p.z] : Array.isArray(p) ? (p.length === 2 ? [p[0], y, p[1]] : p) : [p.x, p.y ?? y, p.z]);

export async function createCrowd(cast, n, o = {}) {
  const { R, kit } = cast, r = rng(o.seed ?? 1), A = rect(o.area), root = new THREE.Group(); root.name = 'crowd';
  const cap = o.exact ? n : Math.min(n, Math.max(R.q?.crowd ?? 12, 0) * (o.scale || 1));
  let ids = (Array.isArray(o.kind) ? o.kind : KINDS[o.kind] || (kit.cast[o.kind] ? [o.kind] : KINDS.street)).filter((i) => kit.cast[i]);
  if (!ids.length) ids = Object.keys(kit.cast).slice(0, 4);
  const paths = (o.paths || []).map((p) => (p.points || p).map((q) => pt(q, A.y))).filter((p) => p.length > 1);
  const kinds = [...new Set(ids)].slice(0, Math.max(1, Math.min(ids.length, (R.q?.level ?? 2) < 2 ? 4 : 8)));
  const loaded = cap > 0 ? await Promise.all(kinds.map((k) => cast.load(k, { crowd: true }))) : [];
  const still = o.still ?? (o.kind === 'club' || o.kind === 'strangers' || o.kind === 'bath' ? 0.7 : 0.2);
  const folk = [];
  // where there are pavements to walk, people keep to them
  const spot = () => {
    if (!paths.length) return [r.range(A.x0, A.x1), A.y, r.range(A.z0, A.z1)];
    const p = r.pick(paths), i = r.int(0, p.length - 2), t = r(); return [0, 1, 2].map((k) => p[i][k] + (p[i + 1][k] - p[i][k]) * t + (k === 1 ? 0 : r.range(-0.5, 0.5)));
  };
  for (let i = 0; i < cap; i++) {
    const id = r.pick(ids.filter((k) => kinds.includes(k))), a = loaded[kinds.indexOf(id)];
    const f = cast.spawn(id, a, { seed: `${o.seed ?? 1}:${i}`, shadows: i < 10 });
    const k = r.range(0.95, 1.05); f.body.scale.multiplyScalar(k); f.hipW *= k; f.scale *= k; f.height *= k;
    const w = { f, pace: r.range(0.9, 1.5) * (a.def.alien ? 1.1 : 1), v: 0, wait: 0, delay: r() * 0.8, s: { speed: 0, pose: null, asleep: false }, stand: r() < still, off: r.range(-0.6, 0.6) };
    if (paths.length && !w.stand) {
      w.path = paths[i % paths.length]; w.i = r.int(0, w.path.length - 2); w.dir = r() < 0.5 ? 1 : -1;
      const p = w.path[w.i], q = w.path[w.i + 1], t = r(); f.root.position.set(p[0] + (q[0] - p[0]) * t + w.off, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t + w.off);
      if (w.dir > 0) w.i++; w.to = w.path[w.i];
    } else {
      // standers gather in twos
      const prev = folk[i - 1];
      if (w.stand && prev?.stand && !prev.paired && r() < 0.7) { const an = r() * 6.28; f.root.position.copy(prev.f.root.position).add(new THREE.Vector3(Math.sin(an), 0, Math.cos(an))); f.root.rotation.y = an + Math.PI; prev.f.root.rotation.y = an; prev.paired = w.paired = true; w.s.pose = 'listen'; prev.s.pose = r.pick(['talk', 'talk2', 'smoke']); }
      else { f.root.position.set(...spot()); f.root.rotation.y = r() * 6.28; if (w.stand) w.s.pose = a.def.alien ? null : r.pick([null, 'idle2', 'idle3', 'smoke', 'armsCrossed', 'think', 'read']); }
      w.to = spot();
    }
    if (!w.stand) { f.root.rotation.y = Math.atan2(w.to[0] - f.root.position.x, w.to[2] - f.root.position.z); w.v = w.pace; }
    if (o.pose) { w.stand = true; w.s.pose = o.pose; w.v = 0; }
    w.idle = w.s.pose; root.add(f.root); folk.push(w);
  }
  let frozenT = 0, was = false;
  const api = {
    root, figures: folk.map((w) => w.f),
    update(dt, s = {}) {
      const frozen = !!s.frozen; if (frozen !== was) { frozenT = 0; was = frozen; } frozenT += dt;
      for (const w of folk) {
        const p = w.f.root.position, asleep = frozen ? frozenT >= w.delay || dt === 0 : frozenT < w.delay && w.s.asleep;
        let want = 0;
        if (!w.stand && !frozen) {
          if (w.wait > 0) w.wait -= dt;
          else {
            const dx = w.to[0] + (w.path ? w.off : 0) - p.x, dz = w.to[2] + (w.path ? w.off : 0) - p.z, d = Math.hypot(dx, dz);
            if (d < 0.3) {
              if (w.path) { if (!w.path[w.i + w.dir]) { w.dir = -w.dir; w.wait = r() * 2; } w.i = clamp(w.i + w.dir, 0, w.path.length - 1); w.to = w.path[w.i]; }
              else { w.to = spot(); if (r() < 0.3) w.wait = 1 + r() * 4; }
            } else {
              want = w.pace; w.f.root.rotation.y = dampAngle(w.f.root.rotation.y, Math.atan2(dx, dz), 5, dt);
              const st = Math.min(d, w.v * dt); p.x += (dx / d) * st; p.z += (dz / d) * st; p.y += ((w.to[1] - p.y) / d) * st;
            }
          }
        }
        w.v = damp(w.v, want, frozen ? 6 : 3, dt); if (w.v < 0.02) w.v = 0;
        w.s.speed = w.v; w.s.asleep = asleep; w.s.pose = w.idle; w.s.talk = !asleep && /^talk/.test(w.idle || '') ? 0.6 : 0; w.s.wet = s.wet ?? o.wet ?? 0; w.s.wind = s.wind ?? o.wind ?? 0;
        w.f.update(dt, w.s);
      }
    },
    dispose() { for (const w of folk) w.f.dispose(); folk.length = 0; root.removeFromParent(); },
  };
  api.update(0, { frozen: !!o.frozen });
  return api;
}
