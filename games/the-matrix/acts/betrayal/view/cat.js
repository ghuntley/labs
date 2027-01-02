// The black cat: a jointed procedural model. state 0 idle, 1 walk, 2 shiver.
import { THREE, mesh, once, glowTex } from './core.js';
import { whenTrimmed } from './decals.js';

let shared = null;
whenTrimmed(() => { shared = null; });
/** Lofted body along Z: rings of [z, y, halfWidth, halfHeight]. */
function loft(rings, n = 16) {
  const pos = [], idx = [], curve = new THREE.CatmullRomCurve3(rings.map(r => new THREE.Vector3(r[0], r[1], 0))), size = new THREE.CatmullRomCurve3(rings.map(r => new THREE.Vector3(r[2], r[3], 0)));
  const R = rings.length * 4;
  for (let i = 0; i <= R; i++) {
    const c = curve.getPoint(i / R), s = size.getPoint(i / R);
    for (let j = 0; j < n; j++) { const a = j / n * Math.PI * 2; pos.push(Math.cos(a) * Math.max(0.001, s.x), c.y + Math.sin(a) * Math.max(0.001, s.y), c.x); }
  }
  for (let i = 0; i < R; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n; idx.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Tapered limb hanging down from the origin. */
const limb = (len, r0, r1) => new THREE.LatheGeometry([[0, r0 * 0.8], [r0 * 0.8, r0 * 0.5], [r0, 0], [(r0 + r1) / 2, -len * 0.5], [r1, -len], [r1 * 0.7, -len - r1 * 0.7], [0, -len - r1]].reverse().map(p => new THREE.Vector2(p[0], p[1])), 10);

function parts() {
  if (shared) return shared;
  const fur = new THREE.MeshPhysicalMaterial({ color: 0x0c0c0d, roughness: 0.62, sheen: 1, sheenRoughness: 0.45, sheenColor: new THREE.Color(0x4a5058) });
  shared = {
    fur, shade: new THREE.MeshBasicMaterial({ map: glowTex(), color: 0, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), disc: new THREE.PlaneGeometry(0.34, 0.7).rotateX(-Math.PI / 2), eye: new THREE.MeshBasicMaterial({ color: 0xb8c850 }), dark: new THREE.MeshBasicMaterial({ color: 0 }),
    sph: new THREE.SphereGeometry(1, 16, 12),
    torso: loft([[-0.21, 0.01, 0.005, 0.005], [-0.19, 0.012, 0.04, 0.045], [-0.13, 0.012, 0.058, 0.066], [-0.04, 0.016, 0.046, 0.052], [0.05, 0.0, 0.054, 0.07], [0.12, -0.004, 0.056, 0.074], [0.17, 0.02, 0.042, 0.052], [0.2, 0.04, 0.01, 0.01]]),
    neck: loft([[-0.05, -0.03, 0.04, 0.045], [0.0, 0.0, 0.04, 0.046], [0.05, 0.035, 0.036, 0.04], [0.07, 0.05, 0.02, 0.02]]),
    skull: loft([[-0.05, 0, 0.01, 0.01], [-0.03, 0.004, 0.04, 0.038], [0.0, 0.004, 0.05, 0.043], [0.025, 0, 0.044, 0.036], [0.04, -0.01, 0.026, 0.024], [0.056, -0.014, 0.016, 0.014], [0.062, -0.014, 0.003, 0.003]]),
    ear: new THREE.ConeGeometry(0.021, 0.042, 4).rotateY(Math.PI / 4).scale(1, 1, 0.45),
    upF: limb(0.09, 0.028, 0.018), upB: limb(0.09, 0.04, 0.019).scale(0.8, 1, 1.3), low: limb(0.085, 0.017, 0.013),
    tail: Array.from({ length: 12 }, (_, i) => limb(0.026, 0.016 - i * 0.0007, 0.0153 - i * 0.0007).rotateX(Math.PI / 2)),
  };
  for (const [k, v] of Object.entries(shared)) [].concat(v).forEach((x, i) => once(`cat:${k}${i}`, () => x));
  return shared;
}

export function cat() {
  const P = parts(), root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  mesh(P.disc, P.shade, 0, 0.012, 0, root);   // contact shadow
  const part = (p, geo, x = 0, y = 0, z = 0, m = P.fur) => { const o = mesh(geo, m, x, y, z, p); o.castShadow = m === P.fur; o.receiveShadow = true; return o; };
  const blob = (p, x, y, z, sx, sy, sz, m) => { const o = part(p, P.sph, x, y, z, m); o.scale.set(sx, sy, sz); return o; };
  const joint = (p, x, y, z) => { const j = new THREE.Group(); j.position.set(x, y, z); p.add(j); return j; };
  body.position.y = 0.2;
  part(body, P.torso);
  const neck = joint(body, 0, 0.03, 0.16); part(neck, P.neck);
  const head = joint(neck, 0, 0.055, 0.07); part(head, P.skull);
  for (const s of [-1, 1]) {
    const ear = part(head, P.ear, s * 0.028, 0.046, -0.004); ear.rotation.set(-0.1, s * 0.3, -s * 0.35);
    blob(head, s * 0.019, 0.006, 0.037, 0.0085, 0.0065, 0.005, P.eye).rotation.y = s * 0.4;
    blob(head, s * 0.0205, 0.006, 0.0415, 0.0018, 0.0058, 0.002, P.dark);
    blob(head, s * 0.009, -0.018, 0.052, 0.011, 0.009, 0.01);
  }
  const legs = [];
  for (const [x, z, ph] of [[0.032, 0.12, 0], [-0.032, 0.12, Math.PI], [0.036, -0.13, Math.PI * 0.5], [-0.036, -0.13, Math.PI * 1.5]]) {
    const hip = joint(body, x, -0.015, z), back = z < 0;
    part(hip, back ? P.upB : P.upF);
    const knee = joint(hip, 0, -0.09, 0); part(knee, P.low); blob(knee, 0, -0.086, 0.008, 0.016, 0.011, 0.022);
    legs.push({ hip, knee, ph, back });
  }
  const tail = []; let t = joint(body, 0, 0.025, -0.195);
  for (const geo of P.tail) { part(t, geo); tail.push(t); t = joint(t, 0, 0, -0.026); }
  let time = 0, walk = 0, shake = 0, last = -1;
  root.userData.update = (dt, data, pr) => {
    const st = pr?.state ?? data?.state ?? 0;
    if (st === 1 && last === 0) { time = 0; walk = 1; shake = 0; }   // identical gait on every pass
    last = st; time += dt;
    const k = Math.min(1, dt * 10); walk += ((st === 1 ? 1 : 0) - walk) * k; shake += ((st === 2 ? 1 : 0) - shake) * k;
    const ph = time * 11;
    for (const l of legs) { const s = Math.sin(ph + l.ph), lift = Math.max(0, Math.cos(ph + l.ph)); l.hip.rotation.x = -s * 0.45 * walk + (l.back ? -0.25 : 0); l.knee.rotation.x = (l.back ? 0.45 : 0.05) + lift * 0.6 * walk; }
    body.position.y = 0.198 + Math.abs(Math.sin(ph)) * 0.006 * walk;
    body.rotation.z = Math.sin(time * 55) * 0.22 * shake; head.rotation.z = Math.sin(time * 55 + 1) * 0.5 * shake;
    neck.rotation.x = 0.15 * walk + Math.sin(ph * 2) * 0.04 * walk - 0.15 * shake; head.rotation.x = -0.1 * walk; head.rotation.y = Math.sin(time * 0.8) * 0.3 * (1 - walk) * (1 - shake);
    // Carried low on the move, raised when idle.
    tail.forEach((j, i) => { j.rotation.x = (i < 3 ? 0.2 - walk * 0.4 : i < 7 ? 0.1 - walk * 0.03 : i > 8 ? -0.22 + walk * 0.28 : 0.1 - walk * 0.03); j.rotation.y = Math.sin(time * 3 - i * 0.45) * 0.08 + Math.sin(time * 40 - i) * 0.1 * shake; });
  };
  root.userData.update(0, {}, null);
  return root;
}
