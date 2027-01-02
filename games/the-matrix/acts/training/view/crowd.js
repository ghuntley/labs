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

const SUITS = [0x121416, 0x181b1e, 0x1e2124, 0x26262a, 0x30343a, 0x161a22, 0x3c3c3a, 0x2a2420], SKIN = [0xc89878, 0xa87858, 0x7a5038, 0xd8b098, 0x5a3a28], HAIR = [0x15100c, 0x2a1c12, 0x4a3420, 0x8a7048, 0x777777];
const BEND = `float an=sin(aPh.x)*aPart.y*.45; float ca=cos(an),sa=sin(an); mat2 R=mat2(ca,sa,-sa,ca);
  float kb=aPart.w>0.?(aPart.w<.8?-max(0.,cos(aPh.x)*sign(aPart.y))*.8:.25+max(0.,an)*.6):0.; float ck=cos(kb),sk=sin(kb); mat2 K=mat2(ck,sk,-sk,ck);`;
const MOVE = `if(aPart.w>0.){ transformed.y-=aPart.w; transformed.yz=K*transformed.yz; transformed.y+=aPart.w; }
  transformed.y-=aPart.z; transformed.yz=R*transformed.yz; transformed.y+=aPart.z+abs(cos(aPh.x))*.025;`;

export function crowdView(S, max = 160) {
  const lo = !S.q.detail;
  const groups = [false, true].map(f => {
    const geo = S.keep(figure(f, lo));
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
    if (S.q.shadows && S.q.detail > 1) {
      const dm = S.keep(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
      dm.onBeforeCompile = sh => { sh.vertexShader = 'attribute vec4 aPart; attribute vec2 aPh;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${BEND}\n${MOVE}\nif(aPart.x>6.5) transformed*=0.;`); };
      dm.customProgramCacheKey = () => 'tr-crowd-d'; im.customDepthMaterial = dm; im.castShadow = true;
    }
    return { im, ph };
  });
  const m4 = new THREE.Matrix4(), sc = new THREE.Vector3();
  // soft contact shadows
  const sh = new THREE.InstancedMesh(S.keep(new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2)), S.blob([0, -50, 0], 1, 1, 0.5).material, max * 2); sh.frustumCulled = false; sh.count = 0; S.root.add(sh); S.keep(sh);
  return {
    draw(list) {
      const n = [0, 0]; let t = 0;
      for (const p of list) {
        const f = p.k < 0.4 ? 1 : 0, G = groups[f], i = n[f]; if (i >= max) continue; n[f]++;
        const s = 0.94 + ((p.k * 7.3) % 0.12);
        m4.makeRotationY((p.dir < 0 ? Math.PI : 0) + (p.yaw || 0)).scale(sc.set(s, s, s)).setPosition(p.x, 0, p.z);
        G.im.setMatrixAt(i, m4); G.ph.setX(i, p.ph);
        sh.setMatrixAt(t++, m4.makeTranslation(p.x, 0.02, p.z));
      }
      groups.forEach((G, f) => { G.im.count = n[f]; G.im.instanceMatrix.needsUpdate = true; G.ph.needsUpdate = true; });
      sh.count = t; sh.instanceMatrix.needsUpdate = true;
    },
  };
}

// The cast library's skinned crowd when available. Slots are stable per walker.
export function castCrowd(S, max) {
  let C = null;
  try { C = S.V.cast?.crowd?.(max, { kind: 'business', anim: 'walk', seed: 11 }); } catch (e) { console.warn('cast crowd', e); }
  if (!C?.show || !C.object?.children.length) { C?.dispose?.(); return null; }
  C.object.traverse(o => { o.userData.noGI = true; });
  S.root.add(C.object); S.keep(C);
  const pos = [0, 0, 0], on = new Uint8Array(max);
  for (let i = 0; i < max; i++) C.show(i, false);
  return {
    put(i, p) { if (i >= max) return; const v = p ? 1 : 0; if (on[i] !== v) { on[i] = v; C.show(i, !!v); } if (p) { pos[0] = p.x; pos[2] = p.z; C.set(i, pos, (p.dir < 0 ? Math.PI : 0) + (p.yaw || 0), p.ph); } },
    flush() { C.update(0); },
  };
}
