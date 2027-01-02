// Contact shadows and grounding. Chooses, each frame, the lamps that cast short screen-space
// shadows and the bodies that darken the ground beneath them. The pass itself is CONTACT in
// postshaders.js.
import * as THREE from '../vendor/three.module.min.js';
import { TUNE } from './tuning.js';

export const MAX_KEYS = 4, MAX_BODIES = 8;
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// Irradiance an active lamp (`lights.active` entry) delivers at a point, ignoring facing.
export function lampAt(l, x, y, z) {
  const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz, r2 = d2 / (l.r * l.r);
  if (r2 >= 1) return 0;
  const w = 1 - r2 * r2, q = Math.max(d2, (l.rad || 0) ** 2 + 0.01), e = l.decay ?? 2;
  let a = (w * w) / (e === 2 ? q : Math.pow(Math.max(q, 0.01), 0.5 * e));
  if (l.co > -1.5) {
    const c = -(dx * l.dx + dy * l.dy + dz * l.dz) / Math.sqrt(Math.max(d2, 1e-6)), t = clamp((c - l.co) / Math.max(l.ci - l.co, 1e-4), 0, 1);
    a *= t * t * (3 - 2 * t);
  }
  return a * lum(l.c[0], l.c[1], l.c[2]);
}

// Whether a lamp may cast contact shadows. Flashes, lamps for characters alone and very broad
// fills do not.
export function castsContact(l) {
  const s = l.l;
  if (!s || (l.flags & 7) !== 0) return false; // baked, flash, characters only
  const want = s.userData?.contact ?? s.desc?.contact;
  if (want !== undefined) return !!want;
  return !(l.rad > TUNE.contactMaxRadiusM);
}

// The `n` lamps that matter most around the given points. `was` holds last frame's choice.
export function pickKeys(active, points, n, was = new Set()) {
  const out = [];
  for (const l of active) {
    if (!castsContact(l)) continue;
    let best = 0, sum = 0;
    for (const p of points) { const e = lampAt(l, p[0], p[1], p[2]); sum += e; if (e > best) best = e; }
    if (best <= 1e-5) continue;
    const s = l.l;
    let score = (best + sum / points.length) * (s.kind === 'spot' ? 1.3 : 1) * (l.flags >= 16 ? 1.2 : 1) * Math.sqrt(clamp(s.priority ?? 1, 0.25, 4));
    if (s.userData?.contact ?? s.desc?.contact) score *= 4;
    if (was.has(s)) score *= 1.4;
    out.push({ l, score });
  }
  out.sort((a, b) => b.score - a.score);
  return out.slice(0, n).map(o => o.l);
}

// How strongly a body grounds itself: fully where no shadow map reaches it, lightly where one does.
export function groundShare(shadowed) { return 1 - clamp(shadowed, 0, 1) * (1 - TUNE.groundInShadow); }

const _v = new THREE.Vector3(), _f = new THREE.Vector3(), _s = new THREE.Sphere(), _m = new THREE.Matrix4(), _box = new THREE.Box3(), _b = new THREE.Box3(), _inv = new THREE.Matrix4();

function opaque(o) {
  const m = Array.isArray(o.material) ? o.material[0] : o.material;
  if (!m || m.visible === false || m.isShaderMaterial || m.isMeshBasicMaterial || (m.transparent && !m.depthWrite)) return false;
  const k = m.userData?.mx?.kind;
  return !(k === 'glass' || k === 'emissive' || k === 'screen' || k === 'water' || k === 'void' || k === 'facade');
}
// Box of an object's solid parts in its own frame.
function localBox(o) {
  _box.makeEmpty(); o.updateWorldMatrix(true, true); _inv.copy(o.matrixWorld).invert();
  let n = 0;
  o.traverseVisible(c => {
    if (!c.isMesh || c.isInstancedMesh || c.isSkinnedMesh || !c.geometry?.attributes.position || c.userData.noAO || !opaque(c)) return;
    if (!c.geometry.boundingBox) c.geometry.computeBoundingBox();
    _box.union(_b.copy(c.geometry.boundingBox).applyMatrix4(_m.multiplyMatrices(_inv, c.matrixWorld))); n++;
  });
  return n && !_box.isEmpty() ? _box.clone() : null;
}
const propSized = (sx, sy, sz) => sy > 0.12 && sy < 3.5 && Math.max(sx, sz) > 0.2 && Math.max(sx, sz) < 6 && Math.min(sx, sz) > 0.08;

// Separate objects in a set small enough to be props. Merged scenery is left to ambient occlusion.
const MERGED = /static|merged|batch|combined/i;
export function findProps(root) {
  const out = [];
  const visit = (o, depth) => {
    if (out.length > 200 || !o.visible || o.userData.noAO || o.userData.contact === false || o.isLight) return;
    if (o.isMesh || (depth > 0 && o.children.length && o.children.length <= 40)) {
      const b = localBox(o);
      if (b) {
        const e = o.matrixWorld.elements, k = [Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10])];
        const sx = (b.max.x - b.min.x) * k[0], sy = (b.max.y - b.min.y) * k[1], sz = (b.max.z - b.min.z) * k[2];
        if (propSized(sx, sy, sz) && e[5] / (k[1] || 1) > 0.95) { if (!(MERGED.test(o.name) && Math.max(sx, sz) > 2)) out.push({ o, b }); return; }
        if (o.isMesh && !o.children.length) return;
      } else return;
    }
    if (depth < 4) for (const c of o.children) visit(c, depth + 1);
  };
  for (const c of root.children) visit(c, 1);
  return out;
}

export function createContact(R, { lights, shadows, gi, figures }) {
  const v4s = n => Array.from({ length: n }, () => new THREE.Vector4());
  const U = {
    cs0: { value: new THREE.Vector4() }, cs1: { value: new THREE.Vector4() }, cs2: { value: new THREE.Vector4() }, cs3: { value: new THREE.Vector4() },
    kA: { value: v4s(MAX_KEYS) }, kB: { value: v4s(MAX_KEYS) }, kC: { value: v4s(MAX_KEYS) }, kD: { value: v4s(MAX_KEYS) },
    bA: { value: v4s(MAX_BODIES) }, bB: { value: v4s(MAX_BODIES) }, bC: { value: v4s(MAX_BODIES) }, bD: { value: v4s(MAX_BODIES) },
  };
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4();
  let was = new Set();
  const fade = new Map(), cands = [], extra = new Map();
  const C = { U, on: false, props: [], info: { keys: 0, bodies: 0, sun: false } };

  const bone = (b, out) => { const e = b.matrixWorld.elements; return out.set(e[12], e[13], e[14]); };
  const hips = new THREE.Vector3(), head = new THREE.Vector3(), fl = new THREE.Vector3(), fr = new THREE.Vector3(), tl = new THREE.Vector3(), tr = new THREE.Vector3();
  const seen = o => { for (let p = o; p; p = p.parent) { if (!p.visible) return false; if (p === R.scene) return true; } return false; };

  C.prepare = root => { C.props = root && R.q.contact ? findProps(root) : []; extra.clear(); was = new Set(); fade.clear(); };
  C.clear = () => { C.props = []; extra.clear(); was = new Set(); fade.clear(); C.on = false; };

  // f: {figs, g, camera, st, focus, rdt, cut, strength, ground}
  C.update = f => {
    const q = R.q, cam = f.camera;
    C.on = false;
    if (!q.contact || R.debug?.nocontact || !(f.strength > 0 || f.ground > 0)) return C;
    cam.getWorldDirection(_f);
    frustum.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const reach = q.contact >= 12 ? TUNE.contactReachM : TUNE.contactReachM * 0.7;
    const world = f.g?.world;
    const groundAt = (x, y, z) => { const g = world?.ground?.(x, y, z, 0.3); return g && y - g.y < 6 ? g.y : null; };

    // ---- bodies
    cands.length = 0;
    const dropped = new Set();
    if (figures?.on) for (const fg of figures.list) if (!fg.cast) dropped.add(fg.root);
    if (f.ground > 0 && f.figs && typeof f.figs[Symbol.iterator] === 'function') for (const [a, e] of f.figs) {
      const fig = e?.fig || e, root = fig?.root;
      if (!root?.visible || !root.parent || fig.disposed || root.userData.contact === false) continue;
      const fx = fig.fx || {}, solid = 1 - Math.max(fx.dissolve || 0, fx.ghost || 0);
      if (solid <= 0.05) continue;
      const B = fig.bones || {}, h = fig.height || 1.8;
      root.updateWorldMatrix(true, false);
      const m = root.matrixWorld.elements;
      if (B.hips) { bone(B.hips, hips); } else hips.set(m[12], m[13] + h * 0.55, m[14]);
      const d = hips.distanceTo(cam.position);
      if (d > reach) continue;
      _s.center.copy(hips); _s.radius = h; if (!frustum.intersectsSphere(_s)) continue;
      cands.push({ d: d * (a === f.g?.player ? 0.5 : 1), fig, root, solid, h });
    }
    if (f.ground > 0) {
      // props added after the set was built
      if (f.g?.props && f.root) for (const [id, pr] of f.g.props) {
        if (!pr.temp || extra.has(pr)) continue;
        const o = f.root.getObjectByName('prop_' + id) || f.root.getObjectByName(id);
        const b = o && localBox(o); extra.set(pr, b ? { o, b } : null);
      }
      const consider = p => {
        const m = p.o.matrixWorld.elements, d = Math.hypot(m[12] - cam.position.x, m[13] - cam.position.y, m[14] - cam.position.z);
        if (d > reach * 0.8) return;
        _v.addVectors(p.b.min, p.b.max).multiplyScalar(0.5).applyMatrix4(p.o.matrixWorld);
        _s.center.copy(_v); _s.radius = p.b.min.distanceTo(p.b.max) * 0.6 + 0.5;
        if (!frustum.intersectsSphere(_s) || !seen(p.o)) return;
        cands.push({ d: d * 1.5 + 2, p });
      };
      for (const p of C.props) consider(p);
      for (const [pr, p] of extra) { if (pr.broken || f.g?.props?.get(pr.id) !== pr) { extra.delete(pr); continue; } if (p) consider(p); }
    }
    cands.sort((a, b) => a.d - b.d);
    const most = Math.min(MAX_BODIES, q.contactBodies || 4);

    // ---- key lamps
    const focus = clamp(f.focus || 5, 1.5, 12), pts = [];
    for (const t of [focus * 0.6, focus, focus * 2]) pts.push([cam.position.x + _f.x * t, cam.position.y + _f.y * t - 0.5, cam.position.z + _f.z * t]);
    for (const c of cands.slice(0, 3)) if (c.fig) { const m = c.root.matrixWorld.elements; pts.push([m[12], m[13] + 0.8, m[14]]); }
    const nk = f.strength > 0 ? Math.min(MAX_KEYS, q.contactKeys || 2) : 0;
    const keys = nk ? pickKeys(lights.active, pts, nk, was) : [];
    was = new Set(keys.map(l => l.l));
    const step = f.cut || !(f.rdt > 0) ? 1 : f.rdt / TUNE.contactFadeSec;
    for (const s of fade.keys()) if (!was.has(s)) fade.delete(s);

    const sunE = shadows.intensity > 0 ? lum(shadows.color.r, shadows.color.g, shadows.color.b) * shadows.intensity : 0;
    const sunMapped = shadows.sun.length > 0 && f.st.sunShadow > 0;
    // a sun the author left shadowless on purpose casts none here either
    const sunOn = f.strength > 0 && sunE > 0 && f.st.sunShadow > 0;

    let i = 0;
    for (const l of keys) {
      const k = Math.min(1, (fade.get(l.l) ?? 0) + step); fade.set(l.l, k);
      const tile = l.flags >= 16 ? (l.flags >> 4) - 1 : -1;
      U.kA.value[i].set(l.x, l.y, l.z, l.r);
      U.kB.value[i].set(lum(l.c[0], l.c[1], l.c[2]), l.decay ?? 2, l.rad || 0, tile >= 0 && shadows.spots.some(s => s.i === tile && s.drawn) ? tile + 1 : 0);
      // broad sources cast fainter shadows, and so do the fills placed automatically
      const soft = clamp(1.15 - (l.rad || 0) * 0.6, 0.45, 1) * (l.l.auto ? 0.5 : 1);
      U.kC.value[i].set(l.dx, l.dy, l.dz, l.co);
      U.kD.value[i].set(l.ci, k * soft, 0, 0);
      i++;
    }

    // ---- pack bodies
    let n = 0;
    const amb = [0, 0, 0];
    for (const c of cands) {
      if (n >= most) break;
      let x, y, z, gy, shadowed = 0;
      if (c.fig) {
        const B = c.fig.bones || {}, m = c.root.matrixWorld.elements, h = c.h, s = h / 1.8;
        c.root.updateMatrixWorld();
        if (B.hips) bone(B.hips, hips); else hips.set(m[12], m[13] + h * 0.55, m[14]);
        if (B.head) bone(B.head, head); else head.set(m[12], m[13] + h * 0.9, m[14]);
        if (B.footL && B.footR) {
          bone(B.footL, fl); bone(B.footR, fr);
          if (B.toeL && B.toeR) { fl.lerp(bone(B.toeL, tl), 0.5); fr.lerp(bone(B.toeR, tr), 0.5); }
        } else { fl.set(m[12] + 0.1, m[13] + 0.05, m[14]); fr.set(m[12] - 0.1, m[13] + 0.05, m[14]); }
        const low = Math.min(fl.y, fr.y, hips.y);
        gy = groundAt(hips.x, low, hips.z) ?? Math.min(m[13], low);
        if (low - gy > 2.5) continue;
        x = hips.x; y = hips.y; z = hips.z;
        shadowed = shade(x, y, z, dropped.has(c.root));
        const k = groundShare(shadowed) * c.solid * (1 - THREE.MathUtils.smoothstep(c.d, reach * 0.7, reach));
        U.bA.value[n].set(x, gy, z, k);
        U.bB.value[n].set(head.x - x, head.z - z, Math.max(0, y - gy), s);
        U.bC.value[n].set(fl.x - x, fl.z - z, fr.x - x, fr.z - z);
        U.bD.value[n].set(Math.max(0, fl.y - gy - 0.04 * s), Math.max(0, fr.y - gy - 0.04 * s), Math.max(0, head.y - gy), 0);
      } else {
        const { o, b } = c.p, m = o.matrixWorld.elements;
        _v.addVectors(b.min, b.max).multiplyScalar(0.5).applyMatrix4(o.matrixWorld);
        const kx = Math.hypot(m[0], m[1], m[2]), ky = Math.hypot(m[4], m[5], m[6]), kz = Math.hypot(m[8], m[9], m[10]);
        const hx = ((b.max.x - b.min.x) * kx) / 2, hy = ((b.max.y - b.min.y) * ky) / 2, hz = ((b.max.z - b.min.z) * kz) / 2;
        if (!propSized(hx * 2, hy * 2, hz * 2)) continue;
        x = _v.x; y = _v.y; z = _v.z;
        const base = y - hy;
        gy = groundAt(x, base, z) ?? base;
        // only what stands on the ground or hovers just above it
        if (base - gy > 0.3) continue;
        gy = Math.min(gy, base);
        shadowed = shade(x, y, z, false);
        const k = groundShare(shadowed) * TUNE.groundProps * (1 - THREE.MathUtils.smoothstep(c.d / 1.5, reach * 0.55, reach * 0.8));
        U.bA.value[n].set(x, gy, z, k);
        U.bB.value[n].set(hx, hz, Math.max(0, base - gy), hy * 2);
        U.bC.value[n].set(m[0] / (kx || 1), m[2] / (kx || 1), 0, 0);
        U.bD.value[n].set(0, 0, 0, 1);
      }
      n++;
    }
    function shade(x, y, z, lost) {
      if (lost) return 0;
      let lit = 0, mapped = 0;
      if (sunE > 0) {
        let v = sunE * 0.6 * f.st.sunShadow;
        if (sunMapped && gi.V && f.st.interior && gi.V.trace(x, y, z, shadows.dir.x, shadows.dir.y, shadows.dir.z, 40) >= 0) v = 0;
        lit += sunE * 0.6; if (sunMapped) mapped += v;
      }
      for (const l of lights.active) { if (!l.l || l.flags & 4) continue; const e = lampAt(l, x, y, z); lit += e; if (l.flags >= 16) mapped += e; }
      let a = lum(f.st.ambSky.r, f.st.ambSky.g, f.st.ambSky.b);
      if (gi.vol && f.st.gi > 0) { gi.sample([x, y, z], null, amb); a = a * f.st.ambFill + lum(amb[0], amb[1], amb[2]) * f.st.gi; }
      return clamp((mapped / Math.max(lit + a, 1e-5)) * 1.6, 0, 1);
    }

    // light from lamps that cast nothing here dilutes the shadows of those that do
    let rest = 0;
    if (i) for (const l of lights.active) { if (was.has(l.l) || l.flags & 4) continue; for (const p of pts) rest += lampAt(l, p[0], p[1], p[2]); }
    rest = (rest / pts.length) * 0.6;
    C.rest = f.cut || !(f.rdt > 0) || C.rest === undefined ? rest : C.rest + (rest - C.rest) * Math.min(1, f.rdt * 4);
    U.cs3.value.set(C.rest, TUNE.contactOpen, 0, 0);
    U.cs0.value.set(sunOn ? sunE : 0, f.strength, f.ground, reach);
    U.cs1.value.set(i, n, TUNE.contactLengthM, TUNE.contactLengthOpenM);
    U.cs2.value.set(TUNE.contactMax, TUNE.groundMax, f.st.interior ? 0 : 1, clamp(1 - (f.st.sunSoft - 1) * 0.15, 0.7, 1));
    C.info.keys = i; C.info.bodies = n; C.info.sun = sunOn;
    C.on = true;
    return C;
  };
  return C;
}
