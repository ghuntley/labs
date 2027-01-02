// What stands inside the passages: the Faraday bell, septa, the bored way in, lamps and the silver mesh.
import * as THREE from '../three.js';
import { tex } from '../assets.js';
import { patch, U } from '../materials.js';
import { hub } from '../core/hub.js';
import { rng } from '../../util.js';
import { Kit } from './kit.js';
import { Soup } from './grow.js';
import { GU } from './rock.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;

// A parametric sheet with UVs in metres.
function sheet(nu, nv, f, su, sv, flip) {
  const P = [], T = [], I = [], q = V3();
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { f(i / nu, j / nv, q); P.push(q.x, q.y, q.z); T.push(i / nu * su, j / nv * sv); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1, c = b + 1, d = a + 1; if (flip) I.push(a, c, b, a, d, c); else I.push(a, b, c, a, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); g.computeVertexNormals();
  return g;
}
// Orients a sheet's faces toward or away from the origin.
function facing(g, inward) {
  const p = g.attributes.position, n = g.attributes.normal; let s = 0;
  for (let i = 0; i < p.count; i += 5) s += p.getX(i) * n.getX(i) + p.getY(i) * n.getY(i) + p.getZ(i) * n.getZ(i);
  if ((s < 0) !== inward) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 2]; a[i + 2] = t; } for (let i = 0; i < n.array.length; i++) n.array[i] *= -1; }
  return g;
}

// ------------------------------------------------------------------ the bell
// An inflated, shielded refuge about 5 m across, open along z at both ends.
export function bell(anchors) {
  const K = new Kit(), r = rng(11), hi = hub.level >= 2, R = 2.6, SY = 0.85, door = 0.43, gores = 12;
  // shell parametrised about the z axis: u around, v from one door to the other
  const at = (u, v, k, out) => {
    const th = door + (Math.PI - 2 * door) * v, ph = u * TAU, g = (u * gores) % 1;
    const puff = Math.sin(g * Math.PI) * 0.035 * Math.sin(v * Math.PI) + 0.012 * Math.sin(v * 40 + u * 20) * Math.sin(g * Math.PI);
    const rr = R * k + puff;
    return out.set(Math.cos(ph) * Math.sin(th) * rr, Math.sin(ph) * Math.sin(th) * rr * SY, Math.cos(th) * rr);
  };
  const nu = hi ? 96 : 48, nv = hi ? 28 : 14;
  K.add(facing(sheet(nu, nv, (u, v, o) => at(u, v, 1.0, o), 15, 6), false), 'mesh', { color: 0x8a7058 });
  K.add(facing(sheet(nu, nv, (u, v, o) => at(u, v, 0.975, o), 14.4, 7.2), true), 'quilt', { color: 0x77736c });
  // inflatable ribs and straps
  for (let i = 0; i < gores; i++) {
    const pts = [], pin = []; for (let j = 0; j <= 16; j++) { pts.push(at(i / gores, j / 16, 1.005, V3())); pin.push(at(i / gores, j / 16, 0.965, V3())); }
    K.tube('rubber', pts, 0.06, { n: 20, seg: 6, color: 0x3a3c40 });
    K.tube('rubber', pin, 0.045, { n: 20, seg: 6, color: 0x4a4a48 });
  }
  for (const v of [0.25, 0.5, 0.75]) { const pts = []; for (let j = 0; j <= 48; j++) pts.push(at(j / 48, v, 0.962, V3())); K.tube(v === 0.5 ? 'orange' : 'strap', pts, 0.014, { n: 64, seg: 4 }); }
  // door collars
  for (const s of [1, -1]) {
    const z = Math.cos(door) * R * s, rr = Math.sin(door) * R;
    K.at([0, 0, z], [0, s > 0 ? 0 : Math.PI, 0], k => {
      const g = new THREE.TorusGeometry(rr, 0.13, 10, 48); g.scale(1, SY, 1.2); k.add(g, 'rubber', { color: 0x34363a, uv: 6 });
      const g2 = new THREE.TorusGeometry(rr - 0.1, 0.035, 6, 48); g2.scale(1, SY, 1); k.add(g2, 'steel', { uv: 6 });
      const g3 = new THREE.TorusGeometry(rr + 0.02, 0.018, 4, 48); g3.scale(1, SY, 1); g3.translate(0, 0, 0.16); k.add(g3, 'paint', { color: 0x40e090, glow: 2.5 });
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.39; k.box('steel', [Math.cos(a) * rr, Math.sin(a) * rr * SY, 0.05], [0.1, 0.16, 0.34], 0.02, { rot: [0, 0, a] }); }
      // the rolled-back hatch cover
      k.cyl('foil', [0, rr * SY + 0.2, -0.25], 0.14, 0.14, 1.5, { rot: [0, 0, Math.PI / 2], color: 0x8a6a48 });
      for (const x of [-0.5, 0.5]) k.torus('strap', [x, rr * SY + 0.2, -0.25], 0.15, 0.02, { rot: [0, Math.PI / 2, 0], seg: 12, rs: 4 });
    });
  }
  // ceiling hub with its lamp
  const top = R * SY * 0.95;
  K.lathe('dark', [0, top - 0.32, 0], [[0, 0.02], [0.3, 0.02], [0.42, 0.08], [0.5, 0.2], [0.5, 0.4], [0, 0.4]], { seg: 24 });
  K.cyl('paint', [0, top - 0.31, 0], 0.28, 0.28, 0.03, { color: 0xffd8a8, glow: 3, seg: 24 });
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; K.rod('steel', [Math.cos(a) * 0.3, top - 0.36, Math.sin(a) * 0.3], [Math.cos(a) * 0.36, top - 0.2, Math.sin(a) * 0.36], 0.012); }
  K.torus('steel', [0, top - 0.36, 0], 0.3, 0.012, { rot: [Math.PI / 2, 0, 0], rs: 4 });
  // deck grating
  K.cyl('dark', [0, -1.55, 0], 1.55, 1.6, 0.06, { seg: 32 });
  for (let i = -7; i <= 7; i++) { const x = i * 0.2, l = Math.sqrt(Math.max(0, 1.5 * 1.5 - x * x)) * 2; K.box('steel', [x, -1.51, 0], [0.03, 0.025, l], 0.005); }
  K.torus('yellow', [0, -1.52, 0], 1.58, 0.03, { rot: [Math.PI / 2, 0, 0], seg: 40, rs: 5 });
  // stores strapped to the walls, clear of where people float
  const wall = (u, v, k = 0.93) => at(u, v, k, V3());
  const mount = (u, v, f) => { const p = wall(u, v), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(V3(), p.clone().negate(), V3(0, 1, 0))); K.at([p.x, p.y, p.z], q, f); };
  const crate = (k, w, h, d, m) => { k.box(m, [0, 0, 0], [w, h, d], 0.04, { seg: 2 }); k.box('dark', [0, h * 0.2, d / 2], [w * 0.9, 0.03, 0.02], 0.005); for (const x of [-0.3, 0.3]) { k.box('steel', [x * w, h * 0.2, d / 2 + 0.01], [0.06, 0.1, 0.03], 0.01); k.box('strap', [x * w, 0, 0], [0.05, h + 0.02, d + 0.02], 0.01); } };
  mount(0.93, 0.36, k => crate(k, 0.7, 0.45, 0.35, 'orange'));
  mount(0.9, 0.62, k => crate(k, 0.6, 0.5, 0.35, 'paint'));
  mount(0.58, 0.4, k => crate(k, 0.8, 0.4, 0.35, 'olive'));
  mount(0.6, 0.64, k => { for (let i = 0; i < 3; i++) { k.lathe('paint', [(i - 1) * 0.24, -0.4, 0], [[0, 0], [0.1, 0], [0.11, 0.03], [0.11, 0.65], [0.06, 0.76], [0.03, 0.78], [0.03, 0.86], [0, 0.86]], { color: i === 1 ? 0x4a7a5a : 0xa8a8a0, seg: 14 }); } k.box('strap', [0, 0.1, 0], [0.8, 0.06, 0.25]); k.box('strap', [0, -0.25, 0], [0.8, 0.06, 0.25]); });
  // instrument panel
  mount(0.1, 0.5, k => { k.box('dark', [0, 0, 0], [0.8, 0.5, 0.14], 0.03); k.box('dark', [-0.12, 0.03, 0.075], [0.42, 0.28, 0.01], 0.004, { color: 0x3a90c0, glow: 1.2 });
    for (let i = 0; i < 6; i++) k.box('dark', [0.2 + (i % 2) * 0.09, 0.12 - (i >> 1) * 0.1, 0.08], [0.05, 0.05, 0.02], 0.005, { color: [0x40ff90, 0xffa030, 0xff4030][i % 3], glow: 3 });
    for (let i = 0; i < 4; i++) k.box('dark', [-0.28 + i * 0.1, 0.03 + (i % 2) * 0.05, 0.082], [0.07, 0.015, 0.005], 0.002, { color: 0xc0f0ff, glow: 2 }); });
  mount(0.4, 0.52, k => { k.box('paint', [0, 0, 0], [0.5, 0.36, 0.2], 0.05, { seg: 2 }); k.box('paint', [0, 0, 0.105], [0.2, 0.06, 0.01], 0.003, { color: 0xb02020 }); k.box('paint', [0, 0, 0.105], [0.06, 0.2, 0.01], 0.003, { color: 0xb02020 }); });
  for (let i = 0; i < 5; i++) mount(0.68 + i * 0.035 + (i > 2 ? 0.05 : 0), 0.3 + r() * 0.4, k => k.ball('olive', [0, 0, 0], 0.25, { s: [1.3, 0.8, 0.7], color: [0x4e5444, 0x5a5048, 0x3e4650][i % 3] }));
  // hand loops and cabling
  for (const [u, v] of [[0.18, 0.3], [0.32, 0.3], [0.18, 0.7], [0.32, 0.7], [0.02, 0.3], [0.48, 0.7]]) mount(u, v, k => k.tube('orange', [[-0.15, 0, -0.08], [-0.1, 0, 0.06], [0.1, 0, 0.06], [0.15, 0, -0.08]], 0.018, { n: 10 }));
  for (let c = 0; c < 3; c++) { const pts = [V3(0.3, top - 0.15, c * 0.05)]; for (let j = 0; j <= 8; j++) pts.push(wall(0.24 - j * 0.018 + Math.sin(j + c) * 0.004, 0.5 + (c - 1) * 0.012 + j * 0.004 * (c - 1), 0.955)); K.tube('rubber', pts, 0.016, { n: 24, seg: 5, color: [0x202022, 0x6a3018, 0x283848][c] }); }
  // tethers to the rock
  for (const a of anchors || []) {
    const d = a.clone().normalize(), s = d.clone().multiply(V3(R, R * SY, R));
    K.rod('steel', s.toArray(), a.toArray(), 0.012, { seg: 4 });
    const m = s.clone().lerp(a, 0.3); K.rod('dark', m.toArray(), m.clone().lerp(a, 0.12).toArray(), 0.035);
    K.ball('steel', s.toArray(), 0.08, { seg: 8 }); K.ball('orange', a.toArray(), 0.1, { seg: 8 });
  }
  return K.geometry();
}

// ------------------------------------------------------------------ lamps
function beacon(K, big, color) {
  const s = big ? 1.5 : 1;
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; K.rod('steel', [Math.cos(a) * 0.08 * s, 0.25 * s, Math.sin(a) * 0.08 * s], [Math.cos(a) * 0.32 * s, -0.25, Math.sin(a) * 0.32 * s], 0.018 * s, { seg: 6 }); }
  K.lathe('dark', [0, 0.1 * s, 0], [[0, 0], [0.11 * s, 0], [0.13 * s, 0.04 * s], [0.13 * s, 0.26 * s], [0.1 * s, 0.3 * s], [0, 0.3 * s]], { seg: 16 });
  K.cyl('yellow', [0, 0.24 * s, 0], 0.134 * s, 0.134 * s, 0.06 * s, { open: true });
  K.cyl('paint', [0, 0.5 * s, 0], 0.07 * s, 0.07 * s, 0.2 * s, { color, glow: 6, seg: 12 });
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; K.rod('steel', [Math.cos(a) * 0.1 * s, 0.4 * s, Math.sin(a) * 0.1 * s], [Math.cos(a) * 0.1 * s, 0.62 * s, Math.sin(a) * 0.1 * s], 0.01 * s, { seg: 4 }); }
  K.lathe('dark', [0, 0.6 * s, 0], [[0, 0], [0.12 * s, 0], [0.12 * s, 0.03 * s], [0.05 * s, 0.07 * s], [0, 0.07 * s]], { seg: 16 });
  if (big) { K.rod('steel', [0, 0.66 * s, 0], [0, 1.3 * s, 0], 0.008, { seg: 4 }); K.ball('paint', [0, 1.3 * s, 0], 0.025, { color, glow: 6, seg: 6 }); }
}

// The collar bolted into the bored shaft, and every lamp left along the way.
export function hardware(pk, L, warm) {
  const K = new Kit(), up = V3(0, 1, 0);
  for (const m of pk.marks) {
    if (m[3] === 2) K.at([m[0], m[1], m[2]], null, k => beacon(k, true, 0x50ffa0));
    if (m[3] === 3) {
      const d = V3(m[4] - m[0], m[5] - m[1] + 1.2, m[6] - m[2]).normalize();
      K.at([m[0], m[1], m[2]], new THREE.Quaternion().setFromUnitVectors(up, d), k => beacon(k, false, warm));
    }
  }
  // the way in
  const en = L.net.nodes.entry, r = rng(5);
  K.at([en.x, en.y, en.z], [-0.075, 0, 0], k => {
    const R = 1.38;
    for (let i = 0; i < 6; i++) {
      const z = 2.6 + i * 1.15;
      k.torus(i ? 'dark' : 'paint', [0, 0, z], R, i ? 0.07 : 0.16, { seg: 40, rs: 8 });
      if (i) k.torus('paint', [0, 0, z - 0.075], R - 0.02, 0.015, { seg: 40, rs: 4, color: 0x90c0ff, glow: 3 });
    }
    k.torus('yellow', [0, 0, 2.45], R + 0.02, 0.04, { seg: 40, rs: 5 });
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU + 0.2, c = Math.cos(a), s = Math.sin(a);
      k.rod('steel', [c * R, s * R, 2.6], [c * R, s * R, 8.6], 0.035);
      k.box('dark', [c * (R + 0.12), s * (R + 0.12), 2.6], [0.3, 0.22, 0.5], 0.03, { rot: [0, 0, a] });
      // anchor claws biting into the rock
      k.rod('steel', [c * (R + 0.2), s * (R + 0.2), 2.6], [c * (R + 1.3), s * (R + 1.3), 3.3], 0.05, { r1: 0.02 });
      k.rod('orange', [c * (R + 0.25), s * (R + 0.25), 2.65], [c * (R + 0.7), s * (R + 0.7), 2.93], 0.075);
    }
    // liner and the lock at the far end
    const g = new THREE.CylinderGeometry(R + 0.08, R + 0.08, 6, 32, 1, true); g.rotateX(Math.PI / 2); g.translate(0, 0, 5.8);
    k.add(facing(g, true), 'foil', { uv: 8, color: 0x70767c });
    k.cyl('dark', [0, 0, 8.7], R + 0.1, R + 0.1, 0.2, { rot: [Math.PI / 2, 0, 0], seg: 32 });
    k.cyl('paint', [0, 0, 8.58], 0.9, 0.9, 0.06, { rot: [Math.PI / 2, 0, 0], seg: 32, color: 0x8a9098 });
    k.torus('paint', [0, 0, 8.54], 1.05, 0.05, { color: 0xa0c8ff, glow: 6 });
    k.box('dark', [0, 0, 8.53], [1.2, 0.12, 0.06]); k.box('dark', [0, 0, 8.53], [0.12, 1.2, 0.06]);
    // floodlights either side
    for (const s of [-1, 1]) k.at([s * 1.75, 0.7, 2.5], [0.1, Math.PI + s * 0.35, 0], q => {
      q.box('dark', [0, 0, 0], [0.4, 0.28, 0.18], 0.03); q.box('paint', [0, 0, 0.095], [0.32, 0.2, 0.02], 0.005, { color: 0xc8dcff, glow: 7 });
      q.rod('steel', [0, -0.1, -0.05], [s * 0.3, -0.3, -0.3], 0.025);
    });
    // umbilical lines
    for (let c = 0; c < 3; c++) {
      const a = -1.2 - c * 0.25, pts = [];
      for (let j = 0; j <= 10; j++) { const z = 8.5 - j * 0.75, out = Math.max(0, 3 - z); const rr = R - 0.1 + out * 0.5; pts.push([Math.cos(a + out * 0.2) * rr, Math.sin(a) * rr - out * 0.2 + Math.sin(j * 1.3 + c) * 0.04, z - out * 0.5]); }
      k.tube('rubber', pts, 0.03 + c * 0.008, { n: 40, color: [0x1e1e20, 0x8a4a18, 0x2a3a50][c] });
    }
  });
  return K.geometry();
}

// ------------------------------------------------------------------ septum
export async function septumTextures() {
  const max = hub.level >= 2 ? 1024 : 512;
  const [a, n] = await Promise.all([tex('alien/septum_a.webp', { repeat: false, max }), tex('alien/septum_n.webp', { repeat: false, max, srgb: false })]);
  return { a, n };
}

export function septumMaterial(tx) {
  const u = { uClose: { value: new THREE.Vector4(1, 0, 0, 0) } };   // closure, burn, hole, time
  const m = new THREE.MeshStandardMaterial({ map: tx.a, normalMap: tx.n, roughness: 0.5, metalness: 0.1, side: THREE.DoubleSide });
  patch(m, 'alien-septum', {
    alpha: true, rim: false, scatter: true, uniforms: { ...u, uGlowC: GU.uGlowC },
    vhead: '\nuniform vec4 uClose; varying vec2 vSp;',
    vbegin: `vSp = position.xy; { float c = uClose.x, r = length(position.xy)/3.; float a = (1. - c)*1.5*r; transformed.xy = mat2(cos(a), sin(a), -sin(a), cos(a))*position.xy;
      transformed.xy *= mix(1. + (1. - min(r, 1.))*2.5, 1., c); transformed.z += sin(uTime*1.3 + r*6.)*.03*(1. - min(r, 1.)); }`,
    fhead: 'uniform vec4 uClose; uniform vec3 uGlowC; varying vec2 vSp;\n',
    map: `#include <map_fragment>
      vec3 sT = texture2D(normalMap, vNormalMapUv).rgb; float sr = length(vSp);
      float sn = texture2D(uNoise, vSp*.35).r;
      if (uClose.z > 0. && sr < uClose.z*(.7 + .6*sn)) discard;`,
    roughAll: `vec3 nT = sT; float roughnessFactor = mix(.6, .35, sT.b);`,
    metal: 'float metalnessFactor = .15;',
    pre: 'gScatter = vec3(1., .5, .4); gWrap = .5; gThrough = sT.b*.6; gScatterN = normal;',
    light: `#if NUM_POINT_LIGHTS > 0
      { float hot = 0.; for (int i = 0; i < NUM_POINT_LIGHTS; i++) { IncidentLight pl; getPointLightInfo(pointLights[i], -vViewPosition, pl); hot += max(pl.color.r - pl.color.g*1.8, 0.); }
        float k = 1./(1. + hot*.8); reflectedLight.directDiffuse *= k; reflectedLight.directSpecular *= k; reflectedLight.indirectDiffuse *= mix(1., k, .8); }
      #endif
      totalEmissiveRadiance += uGlowC*sT.b*sT.b*.06*(.7 + .3*sin(uTime*1.2 + sr*2.));
      if (uClose.y > 0.) { float e = exp(-sr*sr*1.5); float cr = pow(texture2D(uNoise, vSp*1.7).g, 3.)*4.;
        totalEmissiveRadiance += vec3(1., .35, .12)*uClose.y*(e*e*.8 + cr*exp(-sr*2.)*.4); }`,
  });
  return { m, u };
}

// A diaphragm of radius R in the xy plane, bulging toward +z.
export function septumGeometry(R = 3.4, hole = 0) {
  const n = hub.level >= 2 ? 72 : 40, rings = hub.level >= 2 ? 22 : 12, P = [], T = [], I = [];
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= n; i++) {
    const a = i / n * TAU, f = j / rings, h = hole * (1 + 0.25 * Math.sin(a * 5) + 0.1 * Math.sin(a * 13)), r = h + (1 - h) * f;
    const z = (1 - r * r) * 0.45 + Math.sin(a * 13 - r * 18) * 0.04 * Math.min(1, r * 3) + (r > 0.85 ? (r - 0.85) * 1.5 : 0);
    const x = Math.cos(a) * r, y = Math.sin(a) * r; P.push(x * R, y * R, z); T.push(x * 0.5 + 0.5, y * 0.5 + 0.5);
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; I.push(a, b, b + 1, a, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------------ silver mesh and brood stacks
export function webs(L, hit) {
  const K = new Kit(), r = rng(21);
  for (const it of L.items) {
    if (it.m !== 'web') continue;
    const nd = L.net.near(it.x, it.z), o = V3(nd.x, nd.y, nd.z), c = V3(it.x, it.y, it.z), d = c.clone().sub(o).normalize();
    const h = hit(o, d, 14); if (!h) continue;
    const ctr = h.p.clone().addScaledVector(d, -0.5), s = it.s || 1, q = new THREE.Quaternion().setFromUnitVectors(V3(0, 0, 1), d.clone().negate());
    K.at(ctr.toArray(), q, k => {
      // a grown lattice: jittered nodes joined to their neighbours, sagging between anchors on the rock
      const N = [], M = hub.level >= 2 ? 70 : 40, R = 1.5 * s;
      for (let i = 0; i < M; i++) { const a = r() * TAU, d = Math.sqrt(r()) * R; N.push(V3(Math.cos(a) * d, Math.sin(a) * d, 0.25 - 1.1 * (d / R) ** 2 + r.range(-0.12, 0.12))); }
      const seen = new Set();
      N.forEach((p, i) => {
        const near = N.map((o, j) => [o.distanceToSquared(p), j]).sort((x, y) => x[0] - y[0]).slice(1, 4);
        for (const [, j] of near) { const key = Math.min(i, j) * 999 + Math.max(i, j); if (seen.has(key)) continue; seen.add(key);
          const m = p.clone().lerp(N[j], 0.5); m.z -= 0.04; k.tube('steel', [p, m, N[j]], r.range(0.006, 0.016), { n: 2, seg: 3, color: 0xb8bcc4, rough: 0.3 }); }
        if (r() < 0.3) k.ball('steel', p.toArray(), r.range(0.02, 0.045), { seg: 6, color: 0xc8ccd4, rough: 0.25 });
      });
    });
  }
  return K.n ? K.geometry() : null;
}

// Stacks in which scramblers are grown: columns of nine-lobed discs budding from the wall.
export function stacks(L, hit, soup) {
  const r = rng(8), G = L.net;
  for (const nd of G.list) {
    if (nd.k === 'entry') continue;
    const cnt = nd.k === 'deep' ? 12 : nd.r > 6 ? 10 : 3;
    for (let i = 0; i < cnt; i++) {
      const a = r() * TAU, e = r.range(-0.7, 0.7), o = V3(nd.x, nd.y, nd.z), d = V3(Math.cos(a) * Math.cos(e), Math.sin(e) * 0.8, Math.sin(a) * Math.cos(e)).normalize();
      const h = hit(o, d, nd.r * 2); if (!h || h.t > nd.r * 2) continue;
      const ax = h.n.clone().lerp(d.clone().negate(), 0.5).normalize(), t1 = V3().crossVectors(ax, Math.abs(ax.y) < 0.9 ? V3(0, 1, 0) : V3(1, 0, 0)).normalize(), t2 = V3().crossVectors(ax, t1);
      const n = 5 + Math.floor(r() * 6), R = r.range(0.35, 0.6), gap = R * 0.36, base = h.p.clone().addScaledVector(ax, -0.2);
      let len = n * gap + Math.max(0, h.t - nd.r) * 0.6; const room = Math.abs(e) > 0.4 ? 1.6 : 0.8; while (len > gap * 3 && G.sdf(base.x + ax.x * len, base.y + ax.y * len, base.z + ax.z * len, false) < -room) len -= gap;
      const discs = Math.max(3, Math.round(len / gap)), seg = hub.level >= 3 ? 27 : 18;
      soup.grid(discs * 4, seg, (u, v, q) => {
        const k = u * discs, f = k % 1, idx = Math.floor(k), an = v * TAU + idx * 0.35;
        const prof = Math.pow(Math.sin(Math.min(1, f) * Math.PI), 0.6), taper = 1 - 0.55 * u * u;
        const rr = R * taper * (0.25 + 0.75 * prof) * (1 + 0.28 * Math.cos(an * 9) * prof) * (u > 0.995 ? 0.1 : 1);
        const c = Math.cos(v * TAU) * rr, s = Math.sin(v * TAU) * rr, z = u * discs * gap;
        q[0] = base.x + ax.x * z + t1.x * c + t2.x * s; q[1] = base.y + ax.y * z + t1.y * c + t2.y * s; q[2] = base.z + ax.z * z + t1.z * c + t2.z * s;
        q[3] = 0; q[4] = 1; q[5] = 0.3 + 0.7 * prof; q[6] = 0.9;
      }, true);
    }
  }
  return soup;
}
// A septum half grown: blades of membrane reaching in from the wall.
export function halfSeptum(R = 3) {
  const P = [], T = [], I = [], r = rng(4), n = 13; let o = 0;
  for (let b = 0; b < n; b++) {
    const a0 = b / n * TAU, w = TAU / n * 1.5, len = r.range(0.35, 0.7), tw = r.range(0.3, 0.7), nu = 10, nv = 4;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const u = i / nu, v = j / nv - 0.5, rr = 1.15 - u * (len + 0.15), a = a0 + u * tw + v * w * (1 - u * 0.92);
      const x = Math.cos(a) * rr, y = Math.sin(a) * rr; P.push(x * R, y * R, u * u * 0.5 + v * 0.25 * u + (b % 2) * 0.06 - 0.2); T.push(x * 0.42 + 0.5, y * 0.42 + 0.5);
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const p = o + i * (nv + 1) + j, q = p + nv + 1; I.push(p, q, q + 1, p, q + 1, p + 1); }
    o += (nu + 1) * (nv + 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); g.computeVertexNormals();
  return g;
}
export { Soup };
