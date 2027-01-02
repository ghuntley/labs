// Crowds made of the cast's own bodies, posed once, lightened and drawn many times over.
import * as THREE from './three.js';
import { Actor, LIB, actorLook, turn, grip } from './actors.js';
import { patch } from './mats.js';
import { loadPack } from './assets.js';
import { Contact } from './contact.js';
import { rng } from '../util.js';

// Stances. `pose(a, k)` sets a body at either end (k = 0, 1) of the motion it sways through.
const clipAt = (a, clip, t) => { a.base = clip; a.t = t; a.mod = null; a.ik = null; };
const sway = (clip, t, d = 1.6) => ({ rate: 0.9, pose: (a, k) => clipAt(a, clip, t + k * d) });
const scale = a => a.def.leg / 0.9;

// One fist pumped overhead.
export function fist(a, k, side = 'R') {
  const s = side === 'R' ? -1 : 1, m = scale(a);
  a.mod = P => { grip(P, side); turn(P, 'chest', 0, 1, 0, -s * 0.12 * k); turn(P, 'head', 1, 0, 0, -0.12); };
  a.ikTo(side, s * (0.3 - 0.02 * k) * m, (1.74 + 0.2 * k) * m, (0.16 - 0.05 * k) * m, 1, [s, -0.5, -0.2]);
}
export function cheerBoth(a, k) {
  const m = scale(a);
  a.mod = P => { grip(P, 'L', 0.6); grip(P, 'R', 0.6); turn(P, 'head', 1, 0, 0, -0.15); };
  a.ikTo('L', (0.36 + 0.06 * k) * m, (1.66 + 0.2 * k) * m, 0.14 * m, 1, [0.8, -0.6, -0.1]);
  a.ikTo('R', -(0.36 + 0.06 * k) * m, (1.7 + 0.18 * k) * m, 0.12 * m, 1, [-0.8, -0.6, -0.1]);
}
const behind = (a, k) => { // hands clasped behind the back
  const m = scale(a); clipAt(a, a.def.female ? 'idleF' : 'idle', 0.5);
  a.mod = P => { turn(P, 'head', 0, 1, 0, 0.25 * k - 0.1); turn(P, 'spine', 0, 0, 1, 0.02 * k); };
  a.ikTo('L', 0.05 * m, 1.0 * m, -0.17 * m, 1, [1, -0.2, -0.6]); a.ikTo('R', -0.05 * m, 1.02 * m, -0.18 * m, 1, [-1, -0.2, -0.6]);
};
const shade = (a, k) => { // a hand raised against the glare
  const m = scale(a); clipAt(a, 'nervous', 1 + k);
  a.mod = P => { turn(P, 'head', 1, 0, 0, -0.3); turn(P, 'neck', 1, 0, 0, -0.15); };
  a.ikTo('R', -0.08 * m, (1.72 + 0.03 * k) * m, 0.26 * m, 1, [-1, -0.3, 0.2]);
};
const gaze = (a, k) => { clipAt(a, a.def.female ? 'idleF' : 'idle2', 1 + k * 1.5); a.mod = P => { turn(P, 'head', 1, 0, 0, -0.28); turn(P, 'neck', 1, 0, 0, -0.15); }; };

export const STANCES = {
  idle: sway('idle', 0.4), idle2: sway('idle2', 2.2), listen: sway('listen', 1.2), crossed: sway('crossed', 0.3, 1),
  talk: { rate: 1.8, pose: (a, k) => clipAt(a, a.def.female ? 'talkF' : 'talk', 1.1 + k * 0.7) },
  angry: { rate: 2.6, pose: (a, k) => clipAt(a, 'angry', 1.0 + k * 0.6) },
  nervous: { rate: 1.6, pose: (a, k) => clipAt(a, 'nervous', 1.5 + k * 0.8) },
  behind: { rate: 0.7, pose: behind },
  shade: { rate: 1.4, pose: shade }, gaze: { rate: 0.8, pose: gaze },
  fist: { rate: 7, pose: (a, k) => { clipAt(a, 'idle', 0.4); fist(a, k); } },
  fistL: { rate: 6.4, pose: (a, k) => { clipAt(a, 'idle2', 2); fist(a, k, 'L'); } },
  cheer: { rate: 6, pose: (a, k) => { clipAt(a, 'idle', 0.4); cheerBoth(a, k); } },
};

// Lighter index lists for each body, prepared by tests/three-body-problem/art/crowd.mjs.
let PACK = null;
export const loadCrowd = () => PACK ? Promise.resolve() : loadPack('crowd.bin').then(p => { PACK = p; });
export const inCrowd = name => !!PACK?.meta[name];
const lods = new Map();
function lodOf(def, pick) {
  return pick.map(i => {
    const key = def.name + i;
    if (!lods.has(key)) {
      const I = PACK.u16(PACK.meta[def.name][i]), idx = new Uint16Array(I.length); let v = 0;
      for (let k = 0; k < I.length; k++) idx[k] = v = (v + I[k]) & 65535;
      lods.set(key, compact(idx, def.g.attributes.position.array, def.g.attributes.normal.array));
    }
    return lods.get(key);
  });
}
function compact(I, pos, nor) {
  const map = new Map(), src = [], idx = new Uint16Array(I.length);
  for (let i = 0; i < I.length; i++) { let j = map.get(I[i]); if (j === undefined) { j = src.length; map.set(I[i], j); src.push(I[i]); } idx[i] = j; }
  // normals of the lighter surface, shared across seams; creases of the full one would shade whole panels dark
  const at = new Map(), grp = src.map(s => { const k = `${Math.round(pos[s * 3] * 5000)},${Math.round(pos[s * 3 + 1] * 5000)},${Math.round(pos[s * 3 + 2] * 5000)}`; if (!at.has(k)) at.set(k, [0, 0, 0]); return at.get(k); });
  const own = new Float32Array(src.length * 3);
  for (let i = 0; i < idx.length; i += 3) {
    const a = src[idx[i]] * 3, b = src[idx[i + 1]] * 3, c = src[idx[i + 2]] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const f = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) { grp[idx[i + j]][k] += f[k]; own[idx[i + j] * 3 + k] += f[k]; }
  }
  const N = new Float32Array(src.length * 3);
  src.forEach((s, i) => {
    let [x, y, z] = grp[i], l = Math.hypot(x, y, z);
    const ox = own[i * 3], oy = own[i * 3 + 1], oz = own[i * 3 + 2], ol = Math.hypot(ox, oy, oz) || 1;
    if (l < 1e-12 || (x * ox + y * oy + z * oz) / (l * ol) < 0.5) { x = ox; y = oy; z = oz; l = ol; }
    x = x / l + nor[s * 3] * 0.5; y = y / l + nor[s * 3 + 1] * 0.5; z = z / l + nor[s * 3 + 2] * 0.5; l = Math.hypot(x, y, z) || 1;
    N[i * 3] = x / l; N[i * 3 + 1] = y / l; N[i * 3 + 2] = z / l;
  });
  return { src: Uint16Array.from(src), idx, N };
}

function skin(a, { src, N }) {
  a.update(0); a.root.updateMatrixWorld(true);
  const sk = a.mesh.skeleton; sk.update();
  const M = sk.boneMatrices, g = a.def.g, P = g.attributes.position.array, J = g.attributes.skinIndex.array, W = g.attributes.skinWeight.array;
  const pos = new Float32Array(src.length * 3), nor = new Float32Array(src.length * 3);
  for (let i = 0; i < src.length; i++) {
    const v = src[i], x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2];
    let px = 0, py = 0, pz = 0, qx = 0, qy = 0, qz = 0;
    for (let k = 0; k < 4; k++) {
      const w = W[v * 4 + k]; if (w <= 0) continue; const o = J[v * 4 + k] * 16;
      px += w * (M[o] * x + M[o + 4] * y + M[o + 8] * z + M[o + 12]); py += w * (M[o + 1] * x + M[o + 5] * y + M[o + 9] * z + M[o + 13]); pz += w * (M[o + 2] * x + M[o + 6] * y + M[o + 10] * z + M[o + 14]);
      qx += w * (M[o] * nx + M[o + 4] * ny + M[o + 8] * nz); qy += w * (M[o + 1] * nx + M[o + 5] * ny + M[o + 9] * nz); qz += w * (M[o + 2] * nx + M[o + 6] * ny + M[o + 10] * nz);
    }
    const l = 1 / (Math.hypot(qx, qy, qz) || 1);
    pos[i * 3] = px; pos[i * 3 + 1] = py; pos[i * 3 + 2] = pz; nor[i * 3] = qx * l; nor[i * 3 + 1] = qy * l; nor[i * 3 + 2] = qz * l;
  }
  return { pos, nor };
}

const MOVE = `
  float ph = aWho.x, mv = sin(uTime * aWho.y + ph) * 0.5 + 0.5; mv = mv * mv * (3.0 - 2.0 * mv);
  vec3 moved = mix(position, aTo, mv);
  float lean = max(moved.y - 0.8, 0.0);
  moved.x += sin(uTime * 0.7 + ph * 3.0) * 0.025 * lean; moved.z += sin(uTime * 0.53 + ph * 5.0) * 0.02 * lean;`;
const PARS = 'attribute vec3 aTo; attribute vec4 aWho; uniform float uTime;\n';

function material(def) {
  const m = new THREE.MeshStandardMaterial({ map: def.map, roughness: 0.75, metalness: 0, alphaTest: 0.5 });
  return patch(m, 'actor', {
    key: 'crowd', u: { uRim: actorLook.uRim, uFill: actorLook.uFill, uSkin: { value: def.skin } },
    vpars: PARS + 'attribute float aCloth; varying vec3 vDye; varying float vLow;\n',
    vmain: `${MOVE}
      transformed = moved;
      // each wears a slightly different shade
      float h = aWho.z; vec3 dye = mix(vec3(1.0), vec3(0.75 + 0.5 * fract(h * 7.1), 0.8 + 0.35 * fract(h * 3.7), 0.75 + 0.5 * fract(h * 5.3)) * (0.75 + 0.45 * fract(h * 11.3)), aWho.w);
      vDye = mix(vec3(1.0), dye, aCloth); vLow = mix(0.55, 1.0, smoothstep(0.0, 1.1, moved.y));`,
    fpars: 'uniform vec3 uRim, uSkin; uniform float uFill; varying vec3 vDye; varying float vLow;\n',
    frag: [
      ['#include <color_fragment>', `#include <color_fragment>
        vec3 sk = pow(max(diffuseColor.rgb, 0.0), vec3(0.4545)); sk /= sk.r + sk.g + sk.b + 1e-3;
        diffuseColor.rgb *= mix(vec3(1.0), vDye, smoothstep(0.03, 0.08, dot(abs(sk - uSkin), vec3(1.0))));`],
      ['#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 V = normalize(vViewPosition); float edge = pow(1.0 - clamp(dot(normal, V), 0.0, 1.0), 2.5);
          totalEmissiveRadiance += uRim * edge * 0.6 * (0.25 + diffuseColor.rgb * 2.0) + diffuseColor.rgb * uFill; }`],
      ['#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vLow; reflectedLight.directDiffuse *= mix(0.7, 1.0, vLow);\n#include <aomap_fragment>'],
    ],
  });
}
function depthMaterial() {
  const m = new THREE.MeshDepthMaterial();
  m.onBeforeCompile = s => { s.uniforms.uTime = actorLook.uTime; s.vertexShader = PARS + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${MOVE}\ntransformed = moved;`); };
  m.customProgramCacheKey = () => 'crowd-depth';
  return m;
}

// What each quality tier can afford: which three levels of detail, how many stand near, share of the crowd drawn, stances in use.
const BUDGET = [
  { lods: [1, 2, 3], cap: 6, share: 0.4, kinds: 4 },
  { lods: [1, 2, 3], cap: 14, share: 0.6, kinds: 5 },
  { lods: [0, 2, 3], cap: 24, share: 0.8, kinds: 7 },
  { lods: [0, 2, 3], cap: 40, share: 1, kinds: 9 },
];

export class Crowd {
  // people: [{ x, y, z, a, s, up }], spec: { bodies, stances, raised, dye }
  constructor(parent, people, spec, q) {
    const look = q.look === 5 ? 1 : q.look || 0, B = BUDGET[Math.min(3, look)];
    this.B = B; this.group = new THREE.Group(); this.group.name = 'crowd'; parent.add(this.group);
    const R = rng(people.length * 31 + 7);
    const bodies = spec.bodies.filter(b => LIB.bodies.has(b) && inCrowd(b));
    const stances = spec.stances || ['idle', 'crossed', 'listen', 'behind', 'talk'], raised = spec.raised || ['cheer'];
    const anyUp = people.some(p => p.up);
    const total = Math.max(2, Math.min(B.kinds, Math.ceil(people.length / 8)));
    const nUp = anyUp ? Math.max(1, Math.round(total * 0.3)) : 0, nDown = total - nUp;
    const kinds = [], used = new Set();
    const kind = (i, list, up) => {
      for (let j = 0; j < bodies.length * list.length; j++) {
        const q = i + j, body = bodies[q % bodies.length], st = list[(q + Math.floor(q / bodies.length) + Math.floor(j / bodies.length)) % list.length];
        if (!used.has(body + st)) { used.add(body + st); kinds.push({ body, st, up, list: [] }); return; }
      }
    };
    for (let i = 0; i < nDown; i++) kind(i, stances, false);
    for (let i = 0; i < nUp; i++) kind(i + nDown, raised, true);
    const down = kinds.filter(k => !k.up), up = kinds.filter(k => k.up);
    this.people = [];
    const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3();
    if (bodies.length) people.forEach((p, i) => {
      const r = R(), pick = R(), ph = R() * 6.283, sp = R.range(0.85, 1.15), hue = R();
      if (r > B.share && i > 20) return;
      const pool = p.up && up.length ? up : down, K = pool[Math.floor(pick * pool.length)], st = STANCES[K.st] || STANCES.idle;
      m4.compose(v.set(p.x, p.y, p.z), qt.setFromAxisAngle(Y, p.a), sc.setScalar(p.s || 1));
      const o = { x: p.x, y: p.y, z: p.z, K, m: Float32Array.from(m4.elements), w: [ph, st.rate * sp, hue, spec.dye ?? 0.6], d: 0 };
      K.list.push(o); this.people.push(o);
    });
    this.kinds = kinds.filter(k => k.list.length);
    const mats = new Map(), depth = this.depth = depthMaterial();
    for (const K of this.kinds) {
      const def = LIB.bodies.get(K.body), L = lodOf(def, B.lods), st = STANCES[K.st] || STANCES.idle;
      if (!mats.has(K.body)) mats.set(K.body, material(def));
      const a = new Actor(K.body, { seed: 0 }); a.fade = 1;
      const g = def.g, UV = g.attributes.uv.array, J = g.attributes.skinIndex.array;
      const cloth = LIB.names.map(b => (/^(head|jaw|neck|hand|fing)/.test(b) ? 0 : 1));
      const A = [], Z = [];
      st.pose(a, 0); for (const l of L) A.push(skin(a, l));
      st.pose(a, 1); for (const l of L) Z.push(skin(a, l));
      a.dispose();
      K.lods = L.map((l, n) => {
        const geo = new THREE.BufferGeometry(), c = l.src.length, uv = new Float32Array(c * 2), cl = new Float32Array(c);
        for (let i = 0; i < c; i++) { const s = l.src[i]; uv[i * 2] = UV[s * 2]; uv[i * 2 + 1] = UV[s * 2 + 1]; cl[i] = cloth[J[s * 4]]; }
        geo.setAttribute('position', new THREE.BufferAttribute(A[n].pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(A[n].nor, 3));
        geo.setAttribute('aTo', new THREE.BufferAttribute(Z[n].pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('aCloth', new THREE.BufferAttribute(cl, 1));
        const max = n ? K.list.length : Math.min(K.list.length, B.cap);
        const who = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); who.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aWho', who);
        geo.setIndex(new THREE.BufferAttribute(l.idx, 1));
        const mesh = new THREE.InstancedMesh(geo, mats.get(K.body), max);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.count = 0; mesh.frustumCulled = false; mesh.receiveShadow = true;
        mesh.castShadow = n === 0 && look >= 2 && !!spec.shadow; if (mesh.castShadow) mesh.customDepthMaterial = depth;
        this.group.add(mesh);
        return { mesh, who };
      });
    }
    this.mats = [...mats.values()];
    this.shade = new Contact(this.group, Math.max(1, this.people.length)); this.shade.begin();
    for (const p of this.people) this.shade.add(p.x, p.y, p.z, 0.6, 0.6, spec.inside ? 0.55 : 0.45);
    this.shade.end();
    this.last = new THREE.Vector3(1e9, 0, 0); this.dir = new THREE.Vector3(); this.lastKey = '';
    this.order = this.people.slice();
  }

  // Give the nearest people the finer bodies, skip those out of view, and clear anyone in the lens or across a close shot.
  update(cam, fwd, clear = 1, to = null) {
    const key = to ? `${to.x.toFixed(1)},${to.z.toFixed(1)}` : String(clear);
    if (key === this.lastKey && cam.distanceToSquared(this.last) < 0.5 && fwd.dot(this.dir) > 0.985) return;
    this.last.copy(cam); this.dir.copy(fwd); this.lastKey = key;
    for (const K of this.kinds) for (const l of K.lods) l.mesh.count = 0;
    let dx = 0, dz = 0, L = 0;
    if (to) { dx = to.x - cam.x; dz = to.z - cam.z; L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L; }
    for (const p of this.order) {
      const x = p.x - cam.x, z = p.z - cam.z, y = p.y + 1 - cam.y; p.d = Math.hypot(x, y, z) || 1e-3;
      p.off = Math.hypot(x, z) < clear && cam.y < p.y + 2.6;
      if (to && !p.off && cam.y < p.y + 2.4) { const t = x * dx + z * dz; if (t > 0 && t < L + 0.3 && Math.abs(x * dz - z * dx) < 0.45 + 0.1 * t) p.off = true; }
      // a generous cone, so that turning between updates uncovers no one
      if (p.d > 6 && (x * fwd.x + y * fwd.y + z * fwd.z) / p.d < 0.35) p.off = true;
    }
    this.order.sort((a, b) => a.d - b.d);
    let near = 0;
    for (const p of this.order) {
      if (p.off) continue;
      const l = p.K.lods[near < this.B.cap && p.d < 12 ? (near++, 0) : p.d < 16 ? 1 : 2], i = l.mesh.count++;
      l.mesh.instanceMatrix.array.set(p.m, i * 16); l.who.array.set(p.w, i * 4);
    }
    for (const K of this.kinds) for (const l of K.lods) { l.mesh.visible = l.mesh.count > 0; if (l.mesh.count) { l.mesh.instanceMatrix.needsUpdate = true; l.who.needsUpdate = true; } }
  }
  dispose() {
    for (const K of this.kinds) for (const l of K.lods) { l.mesh.geometry.dispose(); l.mesh.dispose(); }
    for (const m of this.mats) m.dispose();
    this.depth.dispose(); this.shade.g.dispose(); this.shade.mesh.material.dispose();
    this.group.removeFromParent();
  }
}
