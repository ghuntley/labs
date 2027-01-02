// Decals: stains, scorch, moss, posters and the like, draped over terrain or laid flat on walls.
import * as THREE from '../vendor/three.module.min.js';
import { DECALMAP } from './decalmap.js';
import { random, hash } from '../engine/math.js';

// kind: [default size m, glow, upright (keeps its top up on walls)]
export const DECAL_INFO = {
  mud_splat: [1.4], scorch: [3], crack: [2], moss: [2], grime: [3, 0, 1], stain: [1.2], footprints: [2.4], leaves: [2.2], puddle: [2.4],
  poster: [1.1, 0, 1], wanted: [1, 0, 1], crest: [2, 0, 1], cracks_glow: [3.5, 3], soot: [2.5, 0, 1], petals: [2], ogre_prints: [1.8], cobweb: [1.6, 0, 1], spill: [1.2], straw: [2], shadow: [2],
};
const ALIAS = { mud: 'mud_splat', splat: 'mud_splat', burn: 'scorch', cracks: 'crack', dirt: 'grime', prints: 'footprints', tracks: 'footprints', notice: 'poster', emblem: 'crest', glow: 'cracks_glow', lava_cracks: 'cracks_glow', web: 'cobweb', cobwebs: 'cobweb', milk: 'spill', ale: 'spill', hay: 'straw' };
const CELLS = {}; DECALMAP.cells.forEach((c, i) => (CELLS[c] ||= []).push(i));
export const decalKind = k => (CELLS[k] ? k : ALIAS[k] || null);

const UP = new THREE.Vector3(0, 1, 0);

export function createDecals(R) {
  let mat = null, loading = null, seedN = 1;
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); blank.needsUpdate = true;
  const uni = { dN: { value: blank } };
  const load = () => (loading ||= Promise.all([R.assets.texture('assets/nature/decals.webp', { srgb: true, flipY: false, aniso: 4 }), R.assets.texture('assets/nature/decals_n.webp', { flipY: false })])
    .then(([a, n]) => { material().map = a; uni.dN.value = n; }).catch(e => console.warn('decals', e)));

  function material() {
    if (mat) return mat;
    mat = new THREE.MeshStandardMaterial({ map: blank, vertexColors: true, transparent: true, depthWrite: false, roughness: .8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    R.shade(mat, 'decal', sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aD; varying vec2 vD;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvD = aD;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D dN; varying vec2 vD;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 dn = texture2D(dN, vMapUv).rgb; diffuseColor.a *= vD.x; if (diffuseColor.a < .01) discard;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = dn.z;')
        .replace('#include <normal_fragment_maps>', `{
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vMapUv), s1 = dFdy(vMapUv);
          vec3 q1p = cross(q1, normal), q0p = cross(normal, q0); vec3 T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y;
          float det = max(dot(T, T), dot(B, B)); float sc = det == 0. ? 0. : inversesqrt(det);
          vec2 nm = dn.xy * 2. - 1.; normal = normalize(normal + (T * nm.x - B * nm.y) * sc);
        }`)
        .replace('#include <emissivemap_fragment>', 'if (vD.y > 0.) { float hot = smoothstep(.25, .9, diffuseColor.r - diffuseColor.b); totalEmissiveRadiance = diffuseColor.rgb * hot * vD.y * (.8 + .2 * sin(gSun.w * 1.7 + gWP.x)); }');
    }, uni);
    return mat;
  }

  // Appends one decal's geometry to arrays.
  function emit(G, kind, pos, normal, o, field) {
    const k = decalKind(kind) || 'stain', [size0, glow = 0, upright = 0] = DECAL_INFO[k];
    const r = random(o.seed ?? hash(`${k}${pos[0]}${pos[1]}${pos[2]}${o.i ?? seedN++}`));
    const list = CELLS[k], cell = list[Math.abs(Math.floor(o.variant ?? r() * 97)) % list.length];
    const n = new THREE.Vector3().fromArray(normal?.isVector3 ? normal.toArray() : normal || [0, 1, 0]).normalize();
    const P = pos.isVector3 ? pos.toArray() : pos.length === 2 ? [pos[0], field ? field.height(pos[0], pos[1]) : 0, pos[1]] : pos;
    const s = o.size ?? (o.r ? o.r * 2 : size0), sz = Number.isFinite(s) && s > 0 ? s : size0;
    const w = o.w || sz, h = o.h || sz;
    const floor = n.y > .7;
    // frame: t right, b up the image
    let b = Math.abs(n.y) > .95 ? new THREE.Vector3(0, 0, -1) : UP.clone();
    const t = new THREE.Vector3().crossVectors(b, n).normalize(); b = new THREE.Vector3().crossVectors(n, t);
    const rot = o.rot ?? o.yaw ?? o.angle ?? (upright && !floor ? (r() - .5) * (k === 'crest' || k === 'cobweb' ? 0 : .08) : upright ? 0 : r() * 6.283);
    if (rot) { t.applyAxisAngle(n, rot); b.applyAxisAngle(n, rot); }
    const drape = floor && field?.T && o.drape !== false && Math.abs(field.height(P[0], P[2]) - P[1]) < .4;
    const seg = drape ? Math.min(10, Math.max(2, Math.ceil(Math.max(w, h) / Math.max(.5, field.T.cell)))) : 1;
    const c = new THREE.Color(o.color ?? o.tint ?? 0xffffff), base = G.pos.length / 3;
    const cu = cell % DECALMAP.cols, cv = Math.floor(cell / DECALMAP.cols), e = .004, lift = o.lift ?? (drape ? .025 : .01);
    for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) {
      const u = i / seg, v = j / seg, x = (u - .5) * w, y = (.5 - v) * h;
      let px = P[0] + t.x * x + b.x * y, py = P[1] + t.y * x + b.y * y, pz = P[2] + t.z * x + b.z * y;
      if (drape) { py = field.height(px, pz) + lift; G.nrm.push(...field.T.normal(px, pz)); }
      else { px += n.x * lift; py += n.y * lift; pz += n.z * lift; G.nrm.push(n.x, n.y, n.z); }
      G.pos.push(px, py, pz); G.uv.push((cu + e + u * (1 - 2 * e)) / DECALMAP.cols, (cv + e + v * (1 - 2 * e)) / DECALMAP.rows);
      G.col.push(c.r, c.g, c.b); G.d.push(o.opacity ?? o.alpha ?? 1, o.glow ?? glow);
      if (i < seg && j < seg) { const a = base + j * (seg + 1) + i, d = a + seg + 1; G.idx.push(a, d, a + 1, a + 1, d, d + 1); }
    }
  }
  const arrays = () => ({ pos: [], nrm: [], uv: [], col: [], d: [], idx: [] });
  function mesh(G) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(G.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(G.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(G.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(G.col, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(G.d, 2));
    g.setIndex(G.idx); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, material()); m.receiveShadow = true; m.renderOrder = .5; m.name = 'decals'; m.userData.noGi = true;
    m.userData.dispose = () => { g.dispose(); m.removeFromParent(); };
    return m;
  }
  const live = [];
  return {
    load,
    // o: { size, w, h, rot, color, opacity, variant, glow, life }
    make(kind, pos, normal, o = {}, field) {
      load();
      const G = arrays(); emit(G, kind, pos, normal, o, field);
      const m = mesh(G); m.name = 'decal:' + kind;
      if (o.life) live.push({ m, t: o.life, life: o.life, a: o.opacity ?? 1 });
      return m;
    },
    async batch(list, field) {
      await load();
      const G = arrays(); list.forEach((d, i) => emit(G, d.kind, d.pos || d.at, d.n || d.normal, { i, ...d }, field));
      return mesh(G);
    },
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        const L = live[i]; L.t -= dt;
        if (L.t <= 0 || !L.m.parent) { L.m.userData.dispose(); live.splice(i, 1); continue; }
        const f = Math.min(1, L.t / Math.min(2, L.life * .4));
        if (f < 1) { const a = L.m.geometry.attributes.aD; for (let k = 0; k < a.count; k++) a.setX(k, L.a * f); a.needsUpdate = true; }
      }
    },
    trim() { for (const L of live.splice(0)) L.m.userData.dispose(); mat?.map?.dispose(); uni.dN.value.dispose(); },
  };
}
