// Set authors often fake atmosphere with sprites and additive cards. Those were tuned for a
// fixed exposure and have hard intersections, so they are recognised here and brought in line
// with the scene: haze is held near the level of the light around it, beams fade near the camera,
// at grazing angles and where they meet geometry.
import * as THREE from '../vendor/three.module.min.js';
import { COMMON } from './shaders.js';

export const CARD = { haze: 1, beam: 2, glow: 3, cone: 4 };

const _s = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3(), _n0 = new THREE.Vector3();
function extent(o) {
  const g = o.geometry; if (!g?.attributes?.position) return null;
  if (!g.boundingBox) g.computeBoundingBox();
  g.boundingBox.getSize(_s);
  const e = o.matrixWorld.elements;
  return [_s.x * Math.hypot(e[0], e[1], e[2]), _s.y * Math.hypot(e[4], e[5], e[6]), _s.z * Math.hypot(e[8], e[9], e[10])].sort((a, b) => b - a);
}
const underSet = o => { for (let p = o; p; p = p.parent) { if (p.userData?.fx === true) return false; if (p.name && p.name.startsWith('set:')) return true; } return false; };

function triNormal(g, t, out) {
  const P = g.attributes.position, I = g.index, at = k => (I ? I.getX(t * 3 + k) : t * 3 + k);
  _a.fromBufferAttribute(P, at(0)); _b.fromBufferAttribute(P, at(1)); _c.fromBufferAttribute(P, at(2));
  return out.subVectors(_c, _b).cross(_a.sub(_b)).normalize();
}
const tris = g => Math.floor((g.index ? g.index.count : g.attributes.position.count) / 3);

// Crossed cards: several quads in one geometry, or siblings sharing a material, at different angles.
function crossed(o, m) {
  const g = o.geometry, n = tris(g); if (n < 2) return false;
  triNormal(g, 0, _n0);
  for (let t = 1; t < n; t++) if (Math.abs(triNormal(g, t, _n).dot(_n0)) < 0.9) return true;
  const sib = o.parent?.children; if (!sib || sib.length < 2 || sib.length > 16) return false;
  _n0.transformDirection(o.matrixWorld);
  for (const s of sib) {
    if (s === o || s.material !== m || !s.geometry?.attributes?.position || tris(s.geometry) < 1 || s.position.distanceToSquared(o.position) > 0.01) continue;
    if (Math.abs(triNormal(s.geometry, 0, _n).transformDirection(s.matrixWorld).dot(_n0)) < 0.9) return true;
  }
  return false;
}

const MAIN = /void\s+main\s*\(\s*(void)?\s*\)/;
function patchable(m) {
  if (m.isRawShaderMaterial) return false;
  if (m.isShaderMaterial) return !m.glslVersion && /gl_FragColor/.test(m.fragmentShader) && MAIN.test(m.fragmentShader) && MAIN.test(m.vertexShader);
  return !!(m.isMeshBasicMaterial || m.isSpriteMaterial);
}

// Which kind of atmosphere card this is, or 0.
export function classify(m, o) {
  if (m.userData?.noMx) return 0;
  const tag = m.userData?.atmosphere ?? o.userData?.atmosphere;
  const g = o.geometry;
  if (tag !== undefined) {
    const k = CARD[tag] || 0;
    if (!k || !patchable(m)) return 0;
    return k === CARD.beam && (m.isShaderMaterial || m.isSpriteMaterial || (g?.attributes?.position?.count || 0) > 64) ? CARD.cone : k;
  }
  if (!m.transparent || m.depthWrite || m.wireframe || m.depthTest === false || !underSet(o)) return 0;
  const add = m.blending === THREE.AdditiveBlending, norm = m.blending === THREE.NormalBlending;
  if (!add && !norm) return 0;
  if (m.isSpriteMaterial) {
    if (!norm || !m.map || !m.sizeAttenuation) return 0;
    const e = o.matrixWorld.elements, size = Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]));
    return size >= 1.5 ? CARD.haze : 0;
  }
  if (!o.isMesh || o.isInstancedMesh || !g?.attributes?.position) return 0;
  if (m.isMeshBasicMaterial) {
    if (!add || !m.map || m.map.wrapS === THREE.RepeatWrapping || g.attributes.position.count > 64) return 0;
    const d = extent(o); if (!d || d[0] < 1) return 0;
    return crossed(o, m) ? CARD.beam : 0;
  }
  if (m.isShaderMaterial && patchable(m)) {
    if (add && g.type === 'CylinderGeometry' && g.parameters?.openEnded) return CARD.cone;
    if (norm && g.isInstancedBufferGeometry && /drift/i.test(m.vertexShader) && /sampler2D/.test(m.fragmentShader)) return CARD.haze;
  }
  return 0;
}

const VPARS = 'varying vec3 vMxCv;\nvarying float vMxCs;\nuniform float mxCs;\n';
const FPARS = /* glsl */`${COMMON}
varying vec3 vMxCv;
varying float vMxCs;
#ifdef MX_CARD_DEPTH
uniform highp sampler2D mxDepth;
#endif
`;
// MX_EXT1: gain for additive cards, 1/ceiling in scene units, beam gain, (own envMap level)
// MX_EXT2: 1/cap for haze, haze opacity, (set mean radiance)
// MX_EXT3: 1/w, 1/h, near, far (z = 0 when no depth is bound)
function body(kind, add) {
  let s = '{\n  float mxd = length(vMxCv);\n  float mxk = 1.0;\n';
  if (kind === CARD.beam) s += `  vec3 mxn = cross(dFdx(vMxCv), dFdy(vMxCv)); mxn *= inversesqrt(max(dot(mxn, mxn), 1e-30));
  mxk *= smoothstep(0.12, 0.6, abs(dot(mxn, vMxCv / max(mxd, 1e-4))));
  mxk *= smoothstep(0.3, 0.3 + clamp(vMxCs * 0.4, 1.2, 6.0), mxd);\n`;
  else if (kind === CARD.cone) s += '  mxk *= smoothstep(0.2, 0.2 + clamp(vMxCs * 0.25, 0.8, 4.0), mxd);\n';
  else if (kind === CARD.haze) s += '  mxk *= smoothstep(0.15, 0.8, mxd / max(vMxCs, 0.5));\n';
  else s += '  mxk *= smoothstep(0.1, 0.6, mxd / max(vMxCs * 0.5, 0.3));\n';
  if (kind !== CARD.glow) s += `#ifdef MX_CARD_DEPTH
  if (MX_EXT3.z > 0.0) {
    float mxz = texture(mxDepth, gl_FragCoord.xy * MX_EXT3.xy).r;
    mxz = MX_EXT3.z * MX_EXT3.w / (MX_EXT3.w - mxz * (MX_EXT3.w - MX_EXT3.z));
    mxk *= smoothstep(0.0, clamp(vMxCs * ${kind === CARD.haze ? '0.2, 0.3, 8.0' : '0.2, 0.3, 4.0'}), mxz + vMxCv.z);
  }
#endif\n`;
  if (add) s += `  vec3 mxc = gl_FragColor.rgb * gl_FragColor.a * mxk * MX_EXT1.x${kind === CARD.glow ? '' : ' * MX_EXT1.z'};
  mxc = mxKnee(mxc, MX_EXT1.y${kind === CARD.glow ? ' * 0.15' : ''});
  gl_FragColor = vec4(mxc, 1.0);\n`;
  else s += `  gl_FragColor.rgb *= mxKneeK(mxLum(gl_FragColor.rgb), MX_EXT2.x);
  gl_FragColor.a *= mxk * MX_EXT2.y;\n`;
  return s + '}\n';
}

export function cardSize(o) {
  const g = o.geometry;
  if (g?.isInstancedBufferGeometry) {
    // drifting mist keeps each card's size in the fourth component of its only instance attribute
    const at = Object.values(g.attributes).filter(a => a.isInstancedBufferAttribute);
    if (at.length === 1 && at[0].itemSize === 4 && at[0].count) {
      let s = 0; const n = Math.min(at[0].count, 16);
      for (let i = 0; i < n; i++) s += at[0].getW(i);
      if (s / n > 0.2 && s / n < 500) return s / n;
    }
    return 4;
  }
  const d = extent(o); return d ? d[0] : 3;
}

export function patchCard(sh, kind, m, globals, depth, size) {
  const add = m.blending === THREE.AdditiveBlending;
  sh.uniforms.mxG = globals.U.mxG;
  sh.uniforms.mxCs = { value: size };
  if (depth) sh.uniforms.mxDepth = globals.U.mxDepth;
  const head = (depth ? '#define MX_CARD_DEPTH\n' : '') + FPARS;
  const b = body(kind, add);
  if (m.isShaderMaterial) {
    sh.vertexShader = VPARS + sh.vertexShader.replace(MAIN, 'void mxMain()') + `
void main(){ mxMain(); vMxCs = mxCs; vMxCv = vec3(gl_Position.x / projectionMatrix[0][0], gl_Position.y / projectionMatrix[1][1], -gl_Position.w); }`;
    sh.fragmentShader = head + sh.fragmentShader.replace(MAIN, 'void mxMain()') + `\nvoid main(){ mxMain();\n${b}}`;
    return;
  }
  const sz = m.isSpriteMaterial ? 'max(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz))' : 'mxCs';
  sh.vertexShader = VPARS + sh.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>\nvMxCv = mvPosition.xyz; vMxCs = ${sz};`);
  sh.fragmentShader = head + sh.fragmentShader.replace('#include <fog_fragment>', b);
}
