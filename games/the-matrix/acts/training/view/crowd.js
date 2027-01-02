// Instanced office crowd with a vertex-animated walk cycle.
import * as THREE from '../../../vendor/three.module.min.js';
import { mergeGeometries } from '../../../vendor/addons/utils/BufferGeometryUtils.js';

// part ids: 0 suit, 1 skin, 2 shirt, 3 hair, 4 legs-suit. limb: swing sign and pivot height.
function figure(female) {
  const parts = [];
  const add = (g, part, x, y, z, swing = 0, pivot = 0, sx = 1, sy = 1, sz = 1) => {
    g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); g.scale(sx, sy, sz); g.translate(x, y, z);
    const n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([part, swing, pivot], i * 3);
    g.setAttribute('aPart', new THREE.BufferAttribute(a, 3)); parts.push(g);
  };
  const limb = (r0, r1, l) => new THREE.CylinderGeometry(r0, r1, l, 7, 1);
  const w = female ? 0.9 : 1;
  for (const s of [-1, 1]) {
    add(limb(0.085 * w, 0.055, 0.86), 4, s * 0.1, 0.5, 0, s, 0.93);
    add(new THREE.BoxGeometry(0.1, 0.08, 0.26), 5, s * 0.1, 0.04, 0.05, s, 0.93);
    add(limb(0.058 * w, 0.042, 0.58), 0, s * 0.25 * w, 1.15, 0, -s * 0.8, 1.42);
    add(new THREE.SphereGeometry(0.045, 6, 4), 1, s * 0.25 * w, 0.83, 0, -s * 0.8, 1.42, 1, 1.3, 1);
    add(new THREE.SphereGeometry(0.075 * w, 8, 6), 0, s * 0.2 * w, 1.4, 0);
  }
  add(limb(0.2 * w, 0.16 * w, 0.56), 0, 0, 1.17, 0, 0, 0, 1.1, 1, 0.62);
  add(female ? limb(0.16, 0.22, 0.45) : limb(0.165, 0.17, 0.16), female ? 0 : 4, 0, female ? 0.72 : 0.88, 0, 0, 0, 1.1, 1, 0.65);
  add(new THREE.BoxGeometry(0.12, 0.3, 0.02), 2, 0, 1.3, 0.118);
  if (!female) add(new THREE.BoxGeometry(0.035, 0.26, 0.02), 6, 0, 1.27, 0.128);
  add(limb(0.05, 0.055, 0.12), 1, 0, 1.5, 0);
  add(new THREE.SphereGeometry(0.1, 10, 8), 1, 0, 1.63, 0.01, 0, 0, 0.88, 1.15, 1);
  add(new THREE.SphereGeometry(0.108, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), 3, 0, 1.645, -0.005, 0, 0, 0.92, 1.15, 1.05);
  if (female) add(new THREE.BoxGeometry(0.19, 0.24, 0.08), 3, 0, 1.56, -0.07);
  return mergeGeometries(parts);
}

const SUITS = [0x15181a, 0x1c2024, 0x23262a, 0x2c2a28, 0x3a3e40, 0x1a1e28, 0x4a4a46], SKIN = [0xc89878, 0xa87858, 0x7a5038, 0xd8b098, 0x5a3a28], HAIR = [0x15100c, 0x2a1c12, 0x4a3420, 0x8a7048, 0x777777];

export function crowdView(S, max = 160) {
  const groups = [false, true].map(f => {
    const geo = S.keep(figure(f));
    const ph = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2); geo.setAttribute('aPh', ph);
    const c1 = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3), c2 = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3), c3 = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    geo.setAttribute('aSuit', c1); geo.setAttribute('aSkin', c2); geo.setAttribute('aHair', c3);
    const col = new THREE.Color();
    for (let i = 0; i < max; i++) { const h = (i * 2654435761) >>> 0; col.set(SUITS[h % 7]); c1.setXYZ(i, col.r, col.g, col.b); col.set(SKIN[(h >> 4) % 5]); c2.setXYZ(i, col.r, col.g, col.b); col.set(HAIR[(h >> 8) % 5]); c3.setXYZ(i, col.r, col.g, col.b); }
    const mat = S.keep(new THREE.MeshStandardMaterial({ roughness: 0.75 }));
    const inject = sh => {
      sh.vertexShader = 'attribute vec3 aPart; attribute vec2 aPh; attribute vec3 aSuit,aSkin,aHair; varying vec3 vC;\n' + sh.vertexShader
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nfloat an=sin(aPh.x)*aPart.y*.5; float ca=cos(an),sa=sin(an); mat2 R=mat2(ca,sa,-sa,ca); objectNormal.yz=R*objectNormal.yz;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          transformed.y-=aPart.z; transformed.yz=R*transformed.yz; transformed.y+=aPart.z+abs(cos(aPh.x))*.03;
          int pt=int(aPart.x+.5); vC=pt==0?aSuit:pt==1?aSkin:pt==2?vec3(.7):pt==3?aHair:pt==4?aSuit*.8:pt==5?vec3(.02):vec3(.25,.05,.05)+aHair;`);
      sh.fragmentShader = 'varying vec3 vC;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=vC;');
    };
    mat.onBeforeCompile = inject; mat.customProgramCacheKey = () => 'tr-crowd';
    const im = new THREE.InstancedMesh(geo, mat, max); im.frustumCulled = false; im.count = 0; im.receiveShadow = true; S.root.add(im); S.keep(im);
    return { im, ph };
  });
  const m4 = new THREE.Matrix4();
  // soft contact shadows
  const sh = new THREE.InstancedMesh(S.keep(new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2)), S.blob([0, -50, 0], 1, 1, 0.5).material, max * 2); sh.frustumCulled = false; sh.count = 0; S.root.add(sh); S.keep(sh);
  return {
    draw(list) {
      const n = [0, 0]; let t = 0;
      for (const p of list) {
        const f = p.k < 0.4 ? 1 : 0, G = groups[f], i = n[f]; if (i >= max) continue; n[f]++;
        const s = 0.94 + ((p.k * 7.3) % 0.12);
        m4.makeRotationY((p.dir < 0 ? Math.PI : 0) + (p.yaw || 0)).scale(new THREE.Vector3(s, s, s)).setPosition(p.x, 0, p.z);
        G.im.setMatrixAt(i, m4); G.ph.setX(i, p.ph);
        sh.setMatrixAt(t++, m4.makeTranslation(p.x, 0.02, p.z));
      }
      groups.forEach((G, f) => { G.im.count = n[f]; G.im.instanceMatrix.needsUpdate = true; G.ph.needsUpdate = true; });
      sh.count = t; sh.instanceMatrix.needsUpdate = true;
    },
  };
}
