// Backend-neutral helpers for the camera and for groups of scene items:
// cutaway, depth of field, projection offsets and suspendable groups.
import * as THREE from '../three.js';
import { vec } from './descriptors.js';
import { clamp } from './util.js';

// World position of a target: array, Vector3, Object3D or Figure.
export function targetPoint(t, out = new THREE.Vector3(), lift = 0.9) {
  if (!t) return null;
  if (t.isVector3) return out.copy(t);
  if (Array.isArray(t) || ArrayBuffer.isView(t)) return out.fromArray(t);
  if (t.root?.isObject3D) { const b = lift > 0.8 ? t.bone?.('head') : t.bone?.('chest') || t.bone?.('spine'); return b ? b.getWorldPosition(out) : t.root.getWorldPosition(out).setY(out.y + (t.height || 1.7) * lift); }
  if (t.isObject3D) return t.getWorldPosition(out);
  if (t.x !== undefined) return out.set(t.x, t.y, t.z);
  return null;
}

// ------------------------------------------------------------------ cutaway
// Opens a soft hole through opaque geometry between the camera and a target.
export function resolveCutaway(d) {
  if (!d) return null;
  if (!d.target && (d.isVector3 || d.isObject3D || d.root || Array.isArray(d))) d = { target: d };
  const radius = d.radius ?? 1.2;
  return { target: d.target || d.pos, offset: vec(d.offset), radius, softness: clamp(d.softness ?? 0.5, 0.01, 1), amount: clamp(d.amount ?? 1),
    floor: d.floor ?? null,            // keep geometry below target.y - floor
    margin: d.margin ?? Math.min(0.5, radius * 0.4), // stop this far in front of the target
    near: d.near ?? 0,                 // also dissolve anything closer than this to the camera
    all: !!d.all };                    // cut every opaque material, not only those that opted in
}
// Visibility 0..1 of world point p. Mirrors kitCutaway() in the shaders.
export function cutawayAt(c, eye, target, p) {
  if (!c) return 1;
  const ax = target.x - eye.x, ay = target.y - eye.y, az = target.z - eye.z, len = Math.hypot(ax, ay, az) || 1e-4;
  const px = p.x - eye.x, py = p.y - eye.y, pz = p.z - eye.z, t = (px * ax + py * ay + pz * az) / len;
  const ss = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
  let cut = 0;
  if (t > 0 && t < len) {
    const k = t / len, r = Math.hypot(px - ax * k, py - ay * k, pz - az * k), R = c.radius * Math.max(k, 0.15);
    cut = (1 - ss(R * (1 - c.softness), R, r)) * (1 - ss(len - c.margin * 2, len - c.margin * 0.5, t));
    if (c.floor !== null) cut *= ss(target.y - c.floor, target.y - c.floor + 0.3, p.y);
  }
  if (c.near > 0) cut = Math.max(cut, 1 - ss(c.near * 0.5, c.near, Math.hypot(px, py, pz)));
  return 1 - cut * c.amount;
}

// ------------------------------------------------------------------ depth of field
// Returns { focus, scale, band, near, far, strength } or null. The blur radius as a share of image height is
//   scale * max(|1 - focus/z| - band/z, 0) * (z < focus ? near : far).
export function focusParams(f, look, projY, dist = f?.distance, comfort = 1, sensorM = 0.024) {
  if (!f || !look.enabled || !(dist > 0)) return null;
  const strength = (f.strength ?? 1) * look.strength * comfort; if (strength <= 0) return null;
  const focal = (sensorM / 2) * projY, N = f.fstop ?? f.aperture ?? 2.8, A = focal / Math.max(N, 0.5), S = Math.max(dist, focal * 2);
  return { focus: S, scale: ((A * focal) / (S - focal) / sensorM) * strength, band: Math.max(0, f.depth ?? f.band ?? 0), near: f.near ?? look.near ?? 1, far: f.far ?? look.far ?? 1, strength };
}

// ------------------------------------------------------------------ projection
// Tangents and centre shift of a projection matrix: view.xy = ((ndc + shift) * tan) * depth.
export function projectionInfo(e) { return { tanX: 1 / e[0], tanY: 1 / e[5], shiftX: e[8], shiftY: e[9] }; }

// ------------------------------------------------------------------ groups
const KINDS = ['addLight', 'addProbe', 'addVolume', 'addReflector'];
// A set of lights, probes, volumes, reflectors, an irradiance volume and optionally an Object3D
// that are suspended and resumed together.
export function makeGroup(engine, name = '', o = {}) {
  if (typeof name === 'object' && name) { o = name; name = o.name || ''; }
  const items = new Set(), held = new Map(); let on = true, vol = null, rootWas = true;
  const g = {
    name, root: o.root || null, items,
    get enabled() { return on; }, set enabled(v) { v ? g.resume() : g.suspend(); },
    add(h) { if (h) { items.add(h); if (!on) hold(h); } return h; },
    delete(h) { items.delete(h); held.delete(h); },
    setIrradiance(v) { if (on && vol && !v) engine.setIrradiance(null); vol = v || null; if (on && vol) engine.setIrradiance(vol); return g; },
    suspend() {
      if (!on) return g; on = false; for (const h of items) hold(h);
      if (g.root) { rootWas = g.root.visible; g.root.visible = false; }
      if (vol && engine.journal.irradiance === vol) engine.setIrradiance(null);
      engine.impl?.invalidate?.({ shadowsOnly: true }); engine.emit('group', g); return g;
    },
    resume() {
      if (on) return g; on = true; for (const [h, was] of held) h.enabled = was; held.clear();
      if (g.root) g.root.visible = rootWas;
      if (vol) engine.setIrradiance(vol);
      engine.impl?.invalidate?.({ shadowsOnly: true }); engine.emit('group', g); return g;
    },
    // Runs fn with every engine.addLight/addProbe/... call inside it joining this group.
    within(fn) { const prev = engine._group; engine._group = g; try { return fn(g); } finally { engine._group = prev; } },
    remove() { for (const h of items) h.remove?.(); items.clear(); held.clear(); if (on && vol && engine.journal.irradiance === vol) engine.setIrradiance(null); vol = null; engine.groups?.delete(name); },
  };
  g.dispose = g.remove;
  const hold = h => { if (held.has(h)) return; held.set(h, h.enabled ?? true); h.enabled = false; };
  for (const k of KINDS) g[k] = d => g.add(engine[k](d));
  if (o.enabled === false) g.suspend();
  return g;
}
