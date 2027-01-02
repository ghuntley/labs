// Clear xenonite and the enclosures Rocky builds from it: faceted bulbs, tubes and rooms
// whose panes reflect the room, thicken toward their seams and hold a faint warm haze.
import * as THREE from 'three';
import { patch, pars, atmos } from './atmos.js';
import { noiseTex } from './surface.js';
import { rng, TAU } from '../util.js';

/**
 * Clear xenonite. Reflections are added over what lies behind; the body of the pane only tints it.
 * Geometry may carry `aSeam` (metres to the nearest seam) to cloud the pane along its joints.
 */
export function clearGlass(col = '#c8d4d8', a = 0.05, o = {}) {
  const U = { tN: { value: noiseTex() }, uG: { value: new THREE.Vector4(a, o.haze ?? 1, o.refl ?? 1, o.warm ?? 0) }, uGC: { value: new THREE.Color(col) } };
  const m = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: o.rough ?? 0.06, metalness: 0, transparent: true, depthWrite: false, side: o.side ?? THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
  if (o.seams) m.defines = { ...m.defines, XSEAM: '' };
  patch(m, 'xglass' + (o.seams ? 's' : ''), sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vGW;\n#ifdef XSEAM\nattribute vec2 aSeam; varying vec2 vSeam;\n#endif\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#ifdef XSEAM\nvSeam = aSeam;\n#endif');
    pars(sh, 'uniform sampler2D tN; uniform vec4 uG; uniform vec3 uGC; varying vec3 vGW;\n#ifdef XSEAM\nvarying vec2 vSeam;\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', `
vec2 gq = vGW.xy + vGW.z * vec2(0.71, 0.37);
float smudge = texture2D(tN, gq * 0.9).r, fine = texture2D(tN, gq * 4.3).g;
float roughnessFactor = roughness + smoothstep(0.5, 0.8, smudge) * 0.12;`)
      .replace('#include <opaque_fragment>', `
float ndv = saturate(abs(dot(normal, normalize(vViewPosition))));
float fres = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
float seam = 0.0, vary = 0.0;
#ifdef XSEAM
seam = 1.0 - smoothstep(0.0, 0.05, vSeam.x); vary = vSeam.y;
#endif
vec3 spec = (reflectedLight.indirectSpecular + min(reflectedLight.directSpecular, vec3(6.0))) * uG.z * (1.0 + vary * 0.5);
// light caught in the thickness of the pane
vec3 lit = uGIK.x > 0.0 ? giAt(vGW, toWorld(normal)) * 0.3 : uRimC * 0.6;
float body = uG.x * (0.6 + 0.8 * (1.0 - ndv)) + seam * seam * 0.16 + smoothstep(0.55, 0.85, smudge) * 0.025 * uG.y + (fine - 0.5) * 0.01;
body = clamp(body + fres * 0.25 * min(uG.z, 1.0), 0.0, 0.8);
vec3 tintC = mix(uGC, vec3(1.0, 0.62, 0.35), uG.w);
vec3 gc = spec + tintC * lit * body * 1.2 + uRimC * fres * 0.12 * min(uG.z, 1.0);
gl_FragColor = vec4(gc, body);`).replace('#include <fog_fragment>', '');
  });
  m.userData.U = U;
  return m;
}

/** Collects flat panes, each knowing how far its points lie from its edges. */
class Panes {
  constructor() { this.P = []; this.N = []; this.S = []; this.E = new Map(); this.r = rng(11); }
  poly(pts, centre) {
    const c = pts.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(pts.length);
    const n = new THREE.Vector3().subVectors(pts[1], pts[0]).cross(new THREE.Vector3().subVectors(pts[2], pts[0])).normalize();
    if (n.dot(new THREE.Vector3().subVectors(c, centre)) < 0) { pts = pts.slice().reverse(); n.negate(); }
    const v = this.r() - 0.5;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const e = new THREE.Vector3().subVectors(b, a), L = e.length(); if (L < 1e-4) continue;
      const d = new THREE.Vector3().subVectors(c, a).cross(e).length() / L;
      for (const [p, s] of [[a, 0], [b, 0], [c, d]]) { this.P.push(p.x, p.y, p.z); this.N.push(n.x, n.y, n.z); this.S.push(s, v); }
      const ka = key(a), kb = key(b), id = ka < kb ? ka + kb : kb + ka; if (!this.E.has(id)) this.E.set(id, [a, b]);
    }
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('aSeam', new THREE.Float32BufferAttribute(this.S, 2)); return g; }
}
const key = p => `${Math.round(p.x * 500)},${Math.round(p.y * 500)},${Math.round(p.z * 500)};`;
export const XFRAME = '#a08c72:cast', XDARK = '#84735e:cast', XLITE = '#b8a488:cast';

function finish(k, G, o) {
  const mesh = new THREE.Mesh(G.geo(), clearGlass(o.col || '#d8ccb8', o.a ?? 0.035, { seams: true, warm: o.warm ?? 0.25 }));
  mesh.renderOrder = 5; mesh.userData.ownGeo = mesh.userData.ownMat = true; k.obj(mesh);
  const r = o.r ?? 0.006, frame = o.frame || XFRAME, nodes = new Map();
  for (const [a, b] of G.E.values()) {
    k.beam(frame, a.toArray(), b.toArray(), r, { seg: 5, loose: true, cast: false });
    if (o.nodes && k.detail) for (const p of [a, b]) nodes.set(key(p), p);
  }
  for (const p of nodes.values()) k.add(XLITE, new THREE.IcosahedronGeometry(r * 1.9, 0), { x: p.x, y: p.y, z: p.z, loose: true, ao: false, cast: false });
  return mesh;
}

/**
 * A faceted vessel standing on (x,y,z). prof: [[radius, height], ...] from the bottom up.
 * o: { sides, twist (stagger alternate rings into triangles), cap, sx, sz, open: [bottom, top] }
 */
export function vessel(k, x, y, z, prof, o = {}) {
  const n = o.sides || 8, G = new Panes(), sx = o.sx || 1, sz = o.sz || 1;
  const ring = (j) => Array.from({ length: n }, (_, i) => { const a = (i + (o.twist && j % 2 ? 0.5 : 0)) / n * TAU + (o.a0 || 0); return new THREE.Vector3(x + Math.cos(a) * prof[j][0] * sx, y + prof[j][1], z + Math.sin(a) * prof[j][0] * sz); });
  const R = prof.map((_, j) => ring(j));
  for (let j = 0; j < R.length - 1; j++) {
    const c = new THREE.Vector3(x, y + (prof[j][1] + prof[j + 1][1]) / 2, z);
    for (let i = 0; i < n; i++) {
      const a = R[j][i], b = R[j][(i + 1) % n], d = R[j + 1][i], e = R[j + 1][(i + 1) % n];
      if (!o.twist) G.poly([a, b, e, d], c);
      else if (j % 2 === 0) { G.poly([a, b, d], c); G.poly([b, e, d], c); }
      else { G.poly([a, b, e], c); G.poly([a, e, d], c); }
    }
  }
  if (o.cap) G.poly(R[R.length - 1], new THREE.Vector3(x, y, z));
  return finish(k, G, o);
}

/** A faceted tube along a path of points. */
export function tube(k, path, r, o = {}) {
  const n = o.sides || 8, curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)), false, 'catmullrom', 0.3), L = curve.getLength(), m = Math.max(1, Math.round(L / (o.step || 0.7)));
  const F = curve.computeFrenetFrames(m, false), G = new Panes(), R = [], C = [];
  for (let j = 0; j <= m; j++) {
    const c = curve.getPointAt(j / m); C.push(c);
    R.push(Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * TAU; return c.clone().addScaledVector(F.normals[j], Math.cos(a) * r).addScaledVector(F.binormals[j], Math.sin(a) * r); }));
  }
  for (let j = 0; j < m; j++) { const c = C[j].clone().lerp(C[j + 1], 0.5); for (let i = 0; i < n; i++) G.poly([R[j][i], R[j][(i + 1) % n], R[j + 1][(i + 1) % n], R[j + 1][i]], c); }
  // collars where it was joined, and handholds inside
  for (let j = 0; j <= m; j++) {
    const t = F.tangents[j];
    if (j % 3 === 0 || j === m) collar(k, C[j], t, r * 1.02, 0.05, n, o.frame || XDARK);
    if (k.detail && j < m && o.holds !== false) { const c = C[j].clone().lerp(C[j + 1], 0.5), d = Math.abs(t.y) > 0.7 ? F.normals[j] : new THREE.Vector3(0, -1, 0); const s = new THREE.Vector3().crossVectors(t, d).normalize(); const p = c.clone().addScaledVector(d, r * 0.72); k.beam(XLITE, p.clone().addScaledVector(s, -r * 0.5).toArray(), p.clone().addScaledVector(s, r * 0.5).toArray(), 0.015, { seg: 6, loose: true, cast: false }); }
  }
  return finish(k, G, { r: 0.005, ...o });
}

/** A band round a tube. */
export function collar(k, c, t, r, w, n = 8, mat = XDARK) {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), t.clone().normalize());
  // only the rim, so that the inside stays open
  const rim = new THREE.LatheGeometry([[r * 0.97, -w / 2], [r * 1.05, -w / 2], [r * 1.07, 0], [r * 1.05, w / 2], [r * 0.97, w / 2], [r * 0.97, -w / 2]].map(p => new THREE.Vector2(...p)), Math.max(16, n * 2));
  rim.applyQuaternion(q);
  k.add(mat, rim, { x: c.x, y: c.y, z: c.z, loose: true, ao: false });
}

const outline = (w, d, c, s = 1) => { const a = w / 2 * s, b = d / 2 * s, e = c * s; return [[-a + e, b], [a - e, b], [a, b - e], [a, -b + e], [a - e, -b], [-a + e, -b], [-a, -b + e], [-a, b - e]]; };
/** The floor a chamber stands on. */
export function slab(k, x, z, w, d, h, c = 0.3) { k.prism(XDARK, outline(w, d, c), 0, h, { x, z, bev: 0.015 }); }
/** A room of flat panes with chamfered upright corners. (x,y,z) is the middle of its floor. */
export function chamber(k, x, y, z, w, h, d, o = {}) {
  const c = o.chamfer ?? Math.min(w, d) * 0.18, G = new Panes(), ry = o.ry || 0, cs = Math.cos(ry), sn = Math.sin(ry);
  const W = (px, py, pz) => new THREE.Vector3(x + px * cs + pz * sn, y + py, z - px * sn + pz * cs);
  const out = (s = 1) => outline(w, d, c, s);
  const sh = o.shoulder ?? Math.min(0.3, h * 0.2), lv = [[1, 0], [1, h - sh], [o.roof ?? 0.82, h]];
  const ctr = W(0, h * 0.4, 0), div = o.div || 1.1;
  for (let l = 0; l < lv.length - 1; l++) {
    const A = out(lv[l][0]), B = out(lv[l + 1][0]);
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8, len = Math.hypot(A[j][0] - A[i][0], A[j][1] - A[i][1]), m = Math.max(1, Math.round(len / div));
      const P = (Q, t, yy) => W(Q[i][0] + (Q[j][0] - Q[i][0]) * t, yy, Q[i][1] + (Q[j][1] - Q[i][1]) * t);
      for (let s = 0; s < m; s++) G.poly([P(A, s / m, lv[l][1]), P(A, (s + 1) / m, lv[l][1]), P(B, (s + 1) / m, lv[l + 1][1]), P(B, s / m, lv[l + 1][1])], ctr);
    }
  }
  if (o.cap !== false) G.poly(out(lv[2][0]).map(([a, b]) => W(a, h, b)), ctr);
  // sill and corner posts
  const base = out(1);
  k.at(x, y, z, ry, () => {
    k.prism(o.frame || XDARK, out(1.03), -0.02, 0.08, { loose: true });
    for (const [a, b] of base) k.beam(o.frame || XFRAME, [a, 0, b], [a, h - sh, b], 0.018, { seg: 6, loose: true });
  });
  return finish(k, G, { r: 0.008, ...o });
}

/** The plinth a vessel stands on, with a bolted flange. */
export function plinth(k, x, z, r, h, o = {}) {
  const n = o.sides || 10;
  k.lathe(XDARK, x, 0, z, [[r * 1.1, 0], [r * 1.1, 0.05], [r * 0.96, 0.1], [r * 0.9, h - 0.14], [r * 1.05, h - 0.06], [r * 1.05, h], [0, h]], { seg: n * 3 });
  k.cyl(XLITE, x, h, z, r * 0.94, 0.012, { seg: n * 2, loose: true });
  if (k.detail) for (let i = 0; i < n; i++) { const a = i / n * TAU; k.at(x + Math.sin(a) * r * 0.93, 0, z + Math.cos(a) * r * 0.93, a, () => { k.box(XFRAME, 0, 0.06, 0.02, 0.05, Math.max(0.05, h - 0.14), 0.1, { loose: true }); }); }
}

/** Faint warm air inside an enclosure. */
export function warmAir(k, x, y, z, r, a = 0.05) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uA: { value: a }, uTime: atmos.uTime },
    vertexShader: 'varying vec3 vN, vV, vP; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; vP = position; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uA, uTime; varying vec3 vN, vV, vP; void main(){ float f = max(dot(normalize(vN), normalize(vV)), 0.0); float w = 0.8 + 0.2 * sin(vP.y * 9.0 - uTime * 1.3 + sin(vP.x * 7.0 + uTime)); gl_FragColor = vec4(vec3(1.0, 0.55, 0.25) * uA * f * f * w, 1.0); }' }));
  m.position.set(x, y, z); m.renderOrder = 4; m.userData.ownGeo = m.userData.ownMat = true; k.obj(m); return m;
}

/** Glass and frame for a ball of radius 1 made of pentagons and hexagons. */
export function ballGeometry() {
  // the dual of a once-split icosahedron: one pane round each of its vertices
  const ico = new THREE.IcosahedronGeometry(1, 1).attributes.position, faces = new Map(), O = new THREE.Vector3();
  for (let i = 0; i < ico.count; i += 3) {
    const t = [0, 1, 2].map(j => new THREE.Vector3().fromBufferAttribute(ico, i + j)), c = t[0].clone().add(t[1]).add(t[2]).normalize();
    for (const v of t) { const id = key(v); if (!faces.has(id)) faces.set(id, { v: v.clone().normalize(), c: [] }); faces.get(id).c.push(c); }
  }
  const G = new Panes();
  for (const { v, c } of faces.values()) {
    const u = c[0].clone().addScaledVector(v, -c[0].dot(v)).normalize(), w = new THREE.Vector3().crossVectors(v, u);
    c.sort((a, b) => Math.atan2(a.dot(w), a.dot(u)) - Math.atan2(b.dot(w), b.dot(u))); G.poly(c, O);
  }
  const P = [], N = [], up = new THREE.Vector3(0, 1, 0), add = g => { const q = g.index ? g.toNonIndexed() : g; P.push(...q.attributes.position.array); N.push(...q.attributes.normal.array); };
  const seen = new Set();
  for (const [a, b] of G.E.values()) {
    const c = new THREE.CylinderGeometry(0.011, 0.011, a.distanceTo(b), 6, 1, true);
    c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, b.clone().sub(a).normalize())); c.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); add(c);
    for (const p of [a, b]) if (!seen.has(key(p))) { seen.add(key(p)); add(new THREE.OctahedronGeometry(0.02).translate(p.x, p.y, p.z)); }
  }
  const frame = new THREE.BufferGeometry(); frame.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); frame.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  return { glass: G.geo(), frame };
}
