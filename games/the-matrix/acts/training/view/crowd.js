// Instanced office crowd with a vertex-animated walk cycle.
import * as THREE from '../../../vendor/three.module.min.js';
import { mergeGeometries } from '../../../vendor/addons/utils/BufferGeometryUtils.js';

// part ids: 0 suit, 1 skin, 2 shirt, 3 hair, 4 trousers, 5 shoes, 6 tie, 7 case.
// aPart = [part, swing sign, pivot height]; aBend = knee/elbow bend weight.
function figure(female, lo) {
  const parts = [], n = lo ? 5 : 8;
  const add = (g, part, x, y, z, swing = 0, pivot = 0, sx = 1, sy = 1, sz = 1, joint = 0) => {
    g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); g.scale(sx, sy, sz); g.translate(x, y, z);
    const P = g.attributes.position, c = P.count, a = new Float32Array(c * 4);
    for (let i = 0; i < c; i++) a.set([part, swing, pivot, joint && P.getY(i) < joint ? joint : 0], i * 4);
    g.setAttribute('aPart', new THREE.BufferAttribute(a, 4)); parts.push(g);
  };
  const limb = (r0, r1, l, seg = 1) => new THREE.CylinderGeometry(r0, r1, l, n, seg, true);
  const ball = (r, k = 1) => new THREE.SphereGeometry(r, Math.round(n * k), Math.max(3, Math.round(n * 0.7 * k)));
  const lathe = (pts, k = 1) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n + 2 * k);
  const w = female ? 0.9 : 1;
  for (const s of [-1, 1]) {
    const lx = s * 0.095, ax = s * 0.235 * w;
    add(limb(0.088 * w, 0.068, 0.46), female ? 1 : 4, lx, 0.71, 0, s, 0.93);
    add(limb(0.068, 0.05, 0.44), female ? 1 : 4, lx, 0.27, 0, s, 0.93, 1, 1, 1, 0.5);
    add(new THREE.BoxGeometry(0.1, 0.08, 0.26), 5, lx, 0.04, 0.05, s, 0.93, 1, 1, 1, 0.5);
    add(limb(0.058 * w, 0.048, 0.3), 0, ax, 1.27, 0, -s * 0.8, 1.42);
    add(limb(0.048, 0.04, 0.28), 0, ax, 0.99, 0, -s * 0.8, 1.42, 1, 1, 1, 1.13);
    add(ball(0.042, 0.7), 1, ax, 0.81, 0, -s * 0.8, 1.42, 0.8, 1.4, 1, 1.13);
    add(ball(0.068 * w), 0, s * 0.215 * w, 1.4, 0);
    if (!female && !lo && s > 0) add(new THREE.BoxGeometry(0.08, 0.3, 0.4), 7, ax + 0.04, 0.62, 0, -s * 0.8, 1.42, 1, 1, 1, 1.13);
  }
  // torso
  const torso = female ? [[0.001, 0.86], [0.17, 0.88], [0.17, 0.95], [0.135, 1.08], [0.165, 1.28], [0.18, 1.4], [0.1, 1.47], [0.001, 1.48]]
    : [[0.001, 0.78], [0.2, 0.79], [0.185, 1.05], [0.2, 1.28], [0.215, 1.4], [0.12, 1.48], [0.001, 1.49]];
  add(lathe(torso), 0, 0, 0, 0, 0, 0, 1.08, 1, 0.62);
  if (female) add(lathe([[0.001, 0.5], [0.2, 0.5], [0.17, 0.95], [0.001, 0.96]]), 4, 0, 0, 0, 0, 0, 1.08, 1, 0.7);
  else add(limb(0.17, 0.16, 0.14), 4, 0, 0.86, 0, 0, 0, 1.08, 1, 0.62);
  // shirt V and tie
  const v = new THREE.CircleGeometry(0.1, 3).rotateZ(-Math.PI / 2).scale(0.8, 1.5, 1);
  add(v, 2, 0, 1.36, female ? 0.112 : 0.132);
  if (!female) add(new THREE.BoxGeometry(0.035, 0.28, 0.02), 6, 0, 1.29, 0.136);
  add(limb(0.05, 0.055, 0.12), 1, 0, 1.5, 0);
  add(ball(0.1, 1.3), 1, 0, 1.63, 0.01, 0, 0, 0.86, 1.15, 1);
  if (!lo) add(new THREE.ConeGeometry(0.018, 0.05, 4).rotateX(Math.PI / 2), 1, 0, 1.62, 0.115);
  add(new THREE.SphereGeometry(0.108, n + 2, 5, 0, Math.PI * 2, 0, Math.PI * 0.55).rotateX(-0.25), 3, 0, 1.645, -0.005, 0, 0, 0.92, 1.15, 1.05);
  if (female) add(limb(0.1, 0.11, 0.26), 3, 0, 1.55, -0.05, 0, 0, 1, 1, 0.6);
  return mergeGeometries(parts);
}

const SUITS = [0x0e1012, 0x14171c, 0x1c2230, 0x26262a, 0x4a4e52, 0x161a22, 0x8a7454, 0x3a3028], SKIN = [0xc89878, 0xa87858, 0x7a5038, 0xd8b098, 0x5a3a28], HAIR = [0x15100c, 0x2a1c12, 0x4a3420, 0x8a7048, 0x777777];
const BEND = `float an=sin(aPh.x)*aPart.y*.45; float ca=cos(an),sa=sin(an); mat2 R=mat2(ca,sa,-sa,ca);
  float kb=aPart.w>0.?(aPart.w<.8?-max(0.,cos(aPh.x)*sign(aPart.y))*.8:.25+max(0.,an)*.6):0.; float ck=cos(kb),sk=sin(kb); mat2 K=mat2(ck,sk,-sk,ck);`;
const MOVE = `if(aPart.w>0.){ transformed.y-=aPart.w; transformed.yz=K*transformed.yz; transformed.y+=aPart.w; }
  transformed.y-=aPart.z; transformed.yz=R*transformed.yz; transformed.y+=aPart.z+abs(cos(aPh.x))*.025;`;

function depthMat() {
  const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  dm.onBeforeCompile = sh => { sh.vertexShader = 'attribute vec4 aPart; attribute vec2 aPh;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${BEND}\n${MOVE}\nif(aPart.x>6.5) transformed*=0.;`); };
  dm.customProgramCacheKey = () => 'tr-crowd-d'; return dm;
}

// Shadow-only stand-ins: the same stride at a fraction of the cost of the skinned figures.
function shadowProxies(S, max) {
  const mat = S.keep(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide })), dm = S.keep(depthMat());
  const groups = [false, true].map(f => {
    const geo = S.keep(speck(f)), ph = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aPh', ph);
    const im = S.keep(new THREE.InstancedMesh(geo, mat, max)); im.frustumCulled = false; im.count = 0; im.castShadow = true; im.customDepthMaterial = dm;
    im.userData.noGI = true; im.userData.noAO = true; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); S.root.add(im); return { im, ph, n: 0 };
  });
  return {
    add(f, m4, ph) { const G = groups[f ? 1 : 0]; if (G.n >= max) return; G.im.setMatrixAt(G.n, m4); G.ph.setX(G.n++, ph); },
    flush() { for (const G of groups) { G.im.count = G.n; G.im.visible = G.n > 0; if (G.n) { G.im.instanceMatrix.needsUpdate = true; G.ph.needsUpdate = true; } G.n = 0; } },
  };
}

export function crowdView(S, max = 160, lo = !S.q.detail, far = false) {
  const groups = [false, true].map(f => {
    const geo = S.keep(far === true ? speck(f) : figure(f, lo));
    const ph = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2); geo.setAttribute('aPh', ph);
    const c1 = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3), c2 = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3), c3 = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    geo.setAttribute('aSuit', c1); geo.setAttribute('aSkin', c2); geo.setAttribute('aHair', c3);
    const col = new THREE.Color();
    for (let i = 0; i < max; i++) { const h = Math.imul(i + (f ? 999 : 1), 2654435761) >>> 0; col.set(SUITS[(h >>> 3) % 8]); c1.setXYZ(i, col.r, col.g, col.b); col.set(SKIN[(h >>> 8) % 5]); c2.setXYZ(i, col.r, col.g, col.b); col.set(HAIR[(h >>> 13) % 5]); c3.setXYZ(i, col.r, col.g, col.b); }
    const mat = S.keep(new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }));
    mat.onBeforeCompile = sh => {
      sh.vertexShader = 'attribute vec4 aPart; attribute vec2 aPh; attribute vec3 aSuit,aSkin,aHair; varying vec3 vC;\n' + sh.vertexShader
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${BEND}\nobjectNormal.yz=R*(K*objectNormal.yz);`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${MOVE}
          int pt=int(aPart.x+.5); vC=pt==0?aSuit:pt==1?aSkin:pt==2?vec3(.62):pt==3?aHair:pt==4?aSuit*.8:pt==5?vec3(.02):pt==6?vec3(.2,.04,.04)+aHair*.5:(aSuit.b>.012?vec3(.03,.02,.015):aSuit);
          if(pt==7&&aHair.r<.03) transformed*=0.;`);
      sh.fragmentShader = 'varying vec3 vC;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=vC;');
    };
    mat.customProgramCacheKey = () => 'tr-crowd';
    const im = new THREE.InstancedMesh(geo, mat, max); im.frustumCulled = false; im.count = 0; im.receiveShadow = true; S.root.add(im); S.keep(im);
    if (far) for (const a of [c1, c2, c3]) a.setUsage(THREE.DynamicDrawUsage);
    im.userData.noGI = true;
    if (!far && S.q.shadows && S.q.detail > 1) { im.customDepthMaterial = S.keep(depthMat()); im.castShadow = true; }
    return { im, ph, c1, c2, c3 };
  });
  const m4 = new THREE.Matrix4(), sc = new THREE.Vector3();
  // soft contact shadows
  const sh = new THREE.InstancedMesh(S.keep(new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2)), S.blob([0, -50, 0], 1, 1, 0.5).material, max * 2); sh.frustumCulled = false; sh.count = 0; if (!far) S.root.add(sh); S.keep(sh);
  const cnt = [0, 0], skins = SKIN.map(c => new THREE.Color(c).toArray()), hairs = HAIR.map(c => new THREE.Color(c).toArray());
  return {
    // Distant stand-in for a dressed walker P.
    add(p, P) {
      const f = P.f ? 1 : 0, G = groups[f], i = cnt[f]; if (i >= max) return; cnt[f]++;
      m4.makeRotationY(p.face ?? (p.dir < 0 ? Math.PI : 0) + (p.yaw || 0) + P.lean).scale(sc.set(P.w, P.h, P.w)).setPosition(p.x, p.y || 0, p.z);
      G.im.setMatrixAt(i, m4); G.ph.setX(i, p.clip ? 0 : p.ph);
      const k = skins[P.look[0] % 5], h = hairs[P.look[1] % 5]; G.c1.setXYZ(i, P.top[0], P.top[1], P.top[2]); G.c2.setXYZ(i, k[0], k[1], k[2]); G.c3.setXYZ(i, h[0], h[1], h[2]);
    },
    flush() { groups.forEach((G, f) => { G.im.count = cnt[f]; G.im.visible = cnt[f] > 0; cnt[f] = 0; if (!G.im.visible) return; G.im.instanceMatrix.needsUpdate = true; for (const a of [G.ph, G.c1, G.c2, G.c3]) a.needsUpdate = true; }); },
    draw(list) {
      const n = [0, 0]; let t = 0;
      for (const p of list) {
        const f = p.k < 0.4 ? 1 : 0, G = groups[f], i = n[f]; if (i >= max) continue; n[f]++;
        const s = 0.92 + ((p.k * 7.3) % 0.16), wd = s * (0.92 + ((p.k * 13.1) % 0.2));
        m4.makeRotationY(p.face ?? (p.dir < 0 ? Math.PI : 0) + (p.yaw || 0)).scale(sc.set(wd, s, wd)).setPosition(p.x, p.y || 0, p.z);
        G.im.setMatrixAt(i, m4); G.ph.setX(i, p.ph);
        sh.setMatrixAt(t++, m4.makeTranslation(p.x, 0.02, p.z));
      }
      groups.forEach((G, f) => { G.im.count = n[f]; G.im.instanceMatrix.needsUpdate = true; G.ph.needsUpdate = true; });
      sh.count = t; sh.instanceMatrix.needsUpdate = true;
    },
  };
}

// Office wear for the training program: mostly dark tailoring, broken up by greys, camel coats and pale shirts.
// Red stays reserved for one person.
const WEAR = {
  suit: ['#0c0d0f', '#0c0d0f', '#101216', '#14161b', '#181c26', '#1c1f24', '#1e2636', '#2c3036', '#3e4348', '#4a4036', '#2c302a'],
  coat: ['#14161a', '#1a1e26', '#2a2c30', '#23262a', '#14161a', '#7a6a50', '#4e4a42', '#3c4450'],
  light: ['#a8aca8', '#8c9eae', '#a89f88', '#98a098', '#6e747a', '#b0a898'],
};
// [share, variant, palette, chance of a pale top, gait]
const MIX = [[0.22, 'suit_m', 'suit', 0.03], [0.12, 'suit_bag', 'suit', 0.02, 8], [0.06, 'suit_heavy', 'suit', 0], [0.1, 'suit_open', 'suit', 0.04], [0.04, 'suit_hat', 'suit', 0], [0.03, 'shirt_m', 'light', 0, 8],
  [0.15, 'suit_f', 'suit', 0.06], [0.07, 'suit_f2', 'suit', 0.06], [0.03, 'blouse_f', 'light', 0], [0.06, 'coat_m', 'coat', 0], [0.05, 'coat_long', 'coat', 0], [0.07, 'coat_f', 'coat', 0]];
const TROUSERS = ['#101114', '#1a1c20', '#2a2c30', '#3e4044', '#5a5448'];

// Very cheap figure for the far end of the crowd.
function speck(female) {
  const parts = [];
  const add = (g, part, x, y, z, swing = 0, pivot = 0, sx = 1, sy = 1, sz = 1) => {
    g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); g.scale(sx, sy, sz).translate(x, y, z);
    const c = g.attributes.position.count, a = new Float32Array(c * 4); for (let i = 0; i < c; i++) a.set([part, swing, pivot, 0], i * 4);
    g.setAttribute('aPart', new THREE.BufferAttribute(a, 4)); parts.push(g);
  };
  const cyl = (r0, r1, l, n = 4) => new THREE.CylinderGeometry(r0, r1, l, n, 1, true);
  for (const s of [-1, 1]) {
    add(cyl(0.09, 0.06, 0.92, 3), female ? 1 : 4, s * 0.1, 0.46, 0, s, 0.93);
    add(cyl(0.06, 0.045, 0.6, 3), 0, s * 0.24, 1.12, 0, -s * 0.8, 1.42);
  }
  add(cyl(0.22, female ? 0.15 : 0.19, female ? 0.45 : 0.68, 6), 0, 0, female ? 1.24 : 1.13, 0, 0, 0, 1.05, 1, 0.62);
  if (female) add(cyl(0.15, 0.21, 0.52, 6), 4, 0, 0.76, 0, 0, 0, 1.05, 1, 0.7);
  add(new THREE.CircleGeometry(0.1, 3).rotateZ(-Math.PI / 2).scale(0.8, 1.5, 1), 2, 0, 1.36, 0.14);
  add(new THREE.OctahedronGeometry(0.12), 1, 0, 1.62, 0, 0, 0, 0.9, 1.15, 1);
  add(new THREE.ConeGeometry(0.13, female ? 0.34 : 0.16, 4, 1, true), 3, 0, female ? 1.62 : 1.71, -0.03);
  return mergeGeometries(parts);
}

// The cast library's skinned crowd when available. Slots are stable per walker.
export function castCrowd(S, max) {
  const groups = [], make = (n, o) => { try { const C = S.V.cast?.crowd?.(n, { kind: 'business', anim: 'walk', ...o }); if (C?.show && C.object?.children.length) return C; C?.dispose?.(); } catch (e) { console.warn('cast crowd', e); } return null; };
  const shadow = (S.q.detail ?? 2) >= 2, full = (S.q.detail ?? 2) >= 3;
  let used = 0;
  for (const [i, [f, v, wear, pale, gait]] of MIX.entries()) {
    const n = i === MIX.length - 1 ? max - used : Math.round(max * f); used += n;
    const C = make(n, { variants: [v], colors: WEAR[wear], seed: 11 + i, shadow: full }); if (!C) continue;
    C.object.traverse(o => { o.userData.noGI = true; }); S.root.add(C.object); S.keep(C); groups.push({ C, n, pale, gait, light: wear === 'light', f: /_f/.test(v) });
  }
  if (!groups.length) return null;
  const meshes = groups.flatMap(G => G.C.object.children.filter(m => m.isInstancedMesh).map(m => ({ m, light: G.light, pale: G.pale, f: G.f, gait: G.gait })));
  const direct = meshes.every(({ m }) => ['iAnim', 'iTop', 'iLegs', 'iLook'].every(k => m.geometry.attributes[k]));
  if (!direct) return plainCrowd(groups, max);

  // Drive the instance buffers ourselves: every walker gets its own build and palette, and only those in view are drawn.
  let seed = 99; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647, col = new THREE.Color();
  const pick = l => col.set(l[Math.floor(r() * l.length)]).multiplyScalar(0.85 + r() * 0.3).toArray();
  const people = [];
  for (const G of meshes) {
    const A = G.m.geometry.attributes, n = G.m.count; G.n = 0;
    G.m.castShadow = full;
    for (let i = 0; i < n; i++) {
      const pale = G.light || r() < G.pale;
      const top = pale && !G.light ? pick(WEAR.light) : [A.iTop.getX(i), A.iTop.getY(i), A.iTop.getZ(i)];
      const legs = pale || r() < 0.25 ? pick(TROUSERS) : top.map(v => v * 0.85);
      const h = 0.9 + r() * 0.18, w = h * (0.9 + r() * 0.25);
      people.push({ G, f: G.f, top, legs, look: [A.iLook.getX(i), A.iLook.getY(i), A.iLook.getZ(i), r() < 0.15 ? 0.5 : 0], gait: G.gait ?? [1, 1, 6, 6, 7][Math.floor(r() * 5)], h, w, lean: (r() - 0.5) * 0.3 });
    }
    for (const k of ['iTop', 'iLegs', 'iLook']) A[k].setUsage(THREE.DynamicDrawUsage);
  }
  for (let i = people.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [people[i], people[j]] = [people[j], people[i]]; }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const clip = { idle: 0, walk: 1, run: 2, talk: 5 };
  // Contact shadows stand in where the tier cannot afford real ones.
  let blobs = null, nb = 0;
  if (!shadow) { const b = S.blob([0, -50, 0], 1, 1, 0.6); b.removeFromParent(); blobs = S.keep(new THREE.InstancedMesh(S.keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), b.material, max)); blobs.frustumCulled = false; blobs.count = 0; blobs.userData.noGI = true; S.root.add(blobs); }
  const lod = crowdView(S, max, true, true), mid = crowdView(S, Math.min(max, 160), true, 'mid'), proxy = shadow ? shadowProxies(S, max) : null;
  return {
    // lod: 0 skinned, 1 simple figure, 2 speck
    put(i, p, level) {
      const P = people[i]; if (!p || !P) return;
      if (blobs) blobs.setMatrixAt(nb++, m4.makeTranslation(p.x, 0.02, p.z));
      if (level === 2) { lod.add(p, P); return; }
      q.setFromAxisAngle(Y, (p.face ?? (p.dir < 0 ? Math.PI : 0) + (p.yaw || 0) + P.lean));
      m4.compose(v.set(p.x, p.y || 0, p.z), q, sc.set(P.w, P.h, P.w));
      if (proxy && (level || !full)) proxy.add(P.f, m4, p.clip ? 0 : p.ph);
      if (level) { mid.add(p, P); return; }
      const G = P.G, k = G.n++, A = G.m.geometry.attributes;
      G.m.setMatrixAt(k, m4);
      const ph = p.ph / 6.2832; A.iAnim.setXY(k, ph - Math.floor(ph), clip[p.clip] ?? P.gait);
      A.iTop.setXYZ(k, P.top[0], P.top[1], P.top[2]); A.iLegs.setXYZ(k, P.legs[0], P.legs[1], P.legs[2]); A.iLook.setXYZW(k, P.look[0], P.look[1], P.look[2], P.look[3]);
    },
    flush() { lod.flush(); mid.flush(); proxy?.flush(); if (blobs) { blobs.count = nb; blobs.instanceMatrix.needsUpdate = true; nb = 0; } for (const G of meshes) { G.m.count = G.n; G.m.visible = G.n > 0; if (G.n) { G.m.instanceMatrix.needsUpdate = true; for (const k of ['iAnim', 'iTop', 'iLegs', 'iLook']) G.m.geometry.attributes[k].needsUpdate = true; } G.n = 0; } },
  };
}
function plainCrowd(groups, max) {
  const slots = []; for (const G of groups) for (let i = 0; i < G.n; i++) { G.C.show(i, false); slots.push([G.C, i]); }
  const pos = [0, 0, 0], on = new Uint8Array(max);
  return {
    put(i, p) { const s = slots[i]; if (!s) return; const v = p ? 1 : 0; if (on[i] !== v) { on[i] = v; s[0].show(s[1], !!v); } if (p) { pos[0] = p.x; pos[2] = p.z; s[0].set(s[1], pos, p.face ?? (p.dir < 0 ? Math.PI : 0) + (p.yaw || 0), p.ph); } },
    flush() { for (const G of groups) G.C.update(0); },
  };
}
