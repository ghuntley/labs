// Cascaded sun shadows: several nested views from the sun packed side by side in one
// depth atlas, so that shadows are crisp underfoot and still reach across the land.
// Shadows soften with distance from what casts them, and clouds drift across the sun.
import * as THREE from './three.js';

const U = v => ({ value: v });
export const MAX_CASCADES = 3;
/** Shared uniforms.
 * uCasc[i]: centre x, y in light space, half width, depth bias.
 * uCascN: count, tile texels, depth range, softness.
 * uCascQ: quality (0, 1, 2), frame noise offset, how much bodies shadow themselves, how far bodies look toward the sun.
 * uClouds: drift x, y, strength, cover. uCloudF: focus in light space, radius kept clearer, scale. */
export const CASCADE = {
  uCasc: U(Array.from({ length: MAX_CASCADES }, () => new THREE.Vector4(0, 0, 1, 0))),
  uCascN: U(new THREE.Vector4(1, 1024, 400, 1)),
  uCascQ: U(new THREE.Vector4(0, 0, 0, 0)),
  uCascR: U(new THREE.Matrix3()),
  uClouds: U(new THREE.Vector4(0, 0, 0, 0.5)),
  uCloudF: U(new THREE.Vector4(0, 0, 16, 1 / 90)),
  uSplit: U(0),
};

export const CLOUDS = `
uniform vec4 uClouds, uCloudF; uniform mat3 uCascR;
float cloudH(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
float cloudN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f);
  return mix(mix(cloudH(i), cloudH(i + vec2(1, 0)), f.x), mix(cloudH(i + vec2(0, 1)), cloudH(i + vec2(1, 1)), f.x), f.y); }
// Sunlight left after passing the clouds, for a point in light space.
float cloudAt(vec2 l){
  if (uClouds.z <= 0.0) return 1.0;
  // undo the stretch a low sun gives, so that clouds lie round on the ground
  float up = max(abs(uCascR[1].z), 0.3);
  vec2 q = vec2(l.x, l.y/up)*uCloudF.w + uClouds.xy;
  float n = cloudN(q)*0.55 + cloudN(q*2.3 + 7.1)*0.3 + cloudN(q*5.1 - 3.7)*0.15;
  // the ground around the subject stays mostly in the sun
  float keep = 1.0 - smoothstep(uCloudF.z*0.5, uCloudF.z*2.0, length((l - uCloudF.xy)/vec2(1.0, up)));
  float c = smoothstep(uClouds.w - 0.06, uClouds.w + 0.1, n - keep*0.1);
  return 1.0 - c*uClouds.z*(1.0 - keep*0.6);
}
float cloudOver(vec3 w){ return uClouds.z <= 0.0 ? 1.0 : cloudAt((uCascR*w).xy); }
`;

// Maps a point in light space (metres across, 0..1 in depth) into the atlas.
export const CASCADE_PARS = `
uniform vec4 uCasc[${MAX_CASCADES}]; uniform vec4 uCascN, uCascQ;
vec2 cascUv(int i, vec2 l){ return vec2((l.x*0.5 + 0.5 + float(i))/uCascN.x, l.y*0.5 + 0.5); }
// one hard tap, for light in the air
float cascTap(highp sampler2DShadow sm, vec3 p){
  for (int i = 0; i < ${MAX_CASCADES}; i++) {
    if (float(i) >= uCascN.x) break;
    vec2 l = (p.xy - uCasc[i].xy)/uCasc[i].z;
    if (max(abs(l.x), abs(l.y)) < 0.98) return texture(sm, vec3(cascUv(i, l), p.z - uCasc[i].w*2.0));
  }
  return -1.0;
}
`;

const GUARD = '#if defined( USE_SHADOWMAP ) && defined( SHADOWMAP_TYPE_PCF ) && NUM_DIR_LIGHT_SHADOWS > 0';
const FILTER = `
${GUARD}
${CASCADE_PARS}
vec2 gCascSlope = vec2(0.0); vec3 gCascOff = vec3(0.0);
float cascFilter(sampler2DShadow sm, int i, vec2 l, float z, float phi){
  float w = uCasc[i].z, texel = 2.0*w/uCascN.y, invD = 1.0/uCascN.z;
  vec2 uv = cascUv(i, l), m2uv = vec2(0.5/(w*uCascN.x), 0.5/w);
  float zz = z - uCasc[i].w, soft = uCascN.w;
  float r = max(0.03*soft, texel*1.3);
  int taps = uCascQ.x > 1.5 ? 12 : uCascQ.x > 0.5 ? 8 : 6;
  if (i > 0) taps = 6;
  #ifdef CASC_BODY
  r = max(0.015*soft, texel*1.5);
  #else
  if (uCascQ.x > 1.5 && i < 2) {
    // How far off is whatever blocks the sun? Probe at rising heights above the surface.
    float reach = max(min(0.28*soft, 0.5), texel*4.0), o0 = 0.0, o1 = 0.0, o2 = 0.0, o3 = 0.0;
    for (int k = 0; k < 8; k++) {
      vec2 o = vogelDiskSample(k, 8, phi + 1.3)*reach; float zs = zz + dot(o, gCascSlope);
      vec2 t = uv + o*m2uv;
      float a = 1.0 - texture(sm, vec3(t, zs));
      o0 += a;
      if (a > 0.0) {
        o1 += 1.0 - texture(sm, vec3(t, zs - 0.8*invD));
        o2 += 1.0 - texture(sm, vec3(t, zs - 3.0*invD));
        o3 += 1.0 - texture(sm, vec3(t, zs - 9.0*invD));
      }
    }
    if (o0 <= 0.0 && texture(sm, vec3(uv, zz)) >= 1.0) return 1.0;
    float h = o0 > 0.0 ? (0.3 + 1.6*o1/o0 + 4.5*o2/o0 + 10.0*o3/o0) : 0.3;
    r = clamp(h*0.016*soft + 0.004, texel*1.2, reach);
    if (o0 >= 7.99 && h > 8.0) return 0.0;
    if (r > texel*6.0) taps = 16;
  }
  #endif
  r = min(r, texel*(uCascQ.x > 1.5 ? 40.0 : 8.0));
  float s = 0.0;
  for (int k = 0; k < 16; k++) {
    if (k >= taps) break;
    vec2 o = vogelDiskSample(k, taps, phi)*r;
    s += texture(sm, vec3(uv + o*m2uv, zz + dot(o, gCascSlope)));
  }
  return s/float(taps);
}
float getCascaded(sampler2DShadow sm, vec2 size, float intensity, float bias, float radius, vec4 sc){
  // the matrix three hands down addresses the outermost tile; turn it back into metres
  int last = int(uCascN.x) - 1; vec4 L = uCasc[last];
  vec3 p = vec3(((sc.x*uCascN.x - float(last))*2.0 - 1.0)*L.z + L.x, (sc.y*2.0 - 1.0)*L.z + L.y, sc.z);
  float cloud = 1.0;
  #ifdef CASC_CLOUD
  cloud = cloudAt(p.xy);
  #endif
  if (p.z > 1.0 || p.z < 0.0) return cloud;
  float phi = interleavedGradientNoise(gl_FragCoord.xy + uCascQ.y*5.588238)*PI2, s = 1.0;
  for (int i = 0; i < ${MAX_CASCADES}; i++) {
    if (float(i) >= uCascN.x) break;
    float texel = 2.0*uCasc[i].z/uCascN.y;
    vec3 q = p + gCascOff*(texel*1.2 + 0.004);
    #ifdef CASC_BODY
    // close up, bodies shadow themselves; further off they only notice cover
    q.z += (i == 0 ? uCascQ.z : 0.0)*uCascQ.w/uCascN.z;
    #endif
    vec2 l = (q.xy - uCasc[i].xy)/uCasc[i].z; float e = max(abs(l.x), abs(l.y));
    if (e > 0.95) continue;
    s = cascFilter(sm, i, l, q.z, phi);
    float blend = smoothstep(0.82, 0.95, e);
    if (blend > 0.0) {
      float n = 1.0;
      if (i < last) { float t2 = 2.0*uCasc[i + 1].z/uCascN.y; vec3 q2 = p + gCascOff*(t2*1.2 + 0.004); n = cascFilter(sm, i + 1, (q2.xy - uCasc[i + 1].xy)/uCasc[i + 1].z, q2.z, phi); }
      s = mix(s, n, blend);
    }
    break;
  }
  #ifdef CASC_BODY
  s = mix(uCascQ.z > 0.0 ? 0.15 : 0.25, 1.0, s);
  #endif
  return mix(1.0, s, intensity)*cloud;
}
#endif
`;

const CALL = 'getShadow( directionalShadowMap[ i ],';
// Per-cascade offset along the normal, and the slope of the receiving surface in light space.
const PREP = `${GUARD}
{ vec3 cn = uCascR*transformDirectionByInverseViewMatrix(nonPerturbedNormal, viewMatrix);
  gCascOff = vec3(cn.xy, -cn.z/uCascN.z);
  #ifndef CASC_FLAT
  if (cn.z > 0.05) gCascSlope = clamp(cn.xy/max(cn.z, 0.25), vec2(-3.0), vec2(3.0))/uCascN.z;
  #endif
}
#endif
`;

/** Swaps the single shadow lookup in a lit fragment shader for the cascaded one. `cloud` applies cloud shadows here. */
export function cascadeShader(fs, cloud = false) {
  if (!fs.includes(CALL) || fs.includes('getCascaded')) return fs;
  const std = fs.includes('vec3 geometryNormal = normal;') && (fs.includes('#include <normal_fragment_begin>') || fs.includes('nonPerturbedNormal'));
  // keep the original call text intact for anyone patching it, by renaming around it
  const add = '\n' + (cloud ? '#define CASC_CLOUD\n' + CLOUDS : '') + FILTER + `\n${GUARD}\n#define getShadow getCascaded\n#endif\n`;
  if (fs.includes('#include <shadowmap_pars_fragment>')) fs = fs.replace('#include <shadowmap_pars_fragment>', () => '#include <shadowmap_pars_fragment>' + add);
  else { const at = fs.search(/void\s+main\s*\(/); if (at < 0) return fs; fs = fs.slice(0, at) + add + fs.slice(at); }
  if (std) fs = fs.replace('vec3 geometryNormal = normal;', () => 'vec3 geometryNormal = normal;\n' + PREP);
  return fs;
}

const lumOf = v => `dot(${v}, vec3(0.3, 0.6, 0.1))`;
const DIR0 = '#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )', DIR1 = '#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )';
/** Records in alpha how much of a pixel's light came straight from the sun, so that occlusion
 * in post can fall on the right share. Bodies are written negative. 1 means unknown. */
export function splitShader(fs, body = false) {
  if (!fs.includes(DIR0) || !fs.includes(DIR1) || !fs.includes('#include <dithering_fragment>') || !fs.includes('totalEmissiveRadiance')) return fs;
  const at = fs.search(/void\s+main\s*\(/); if (at < 0) return fs;
  const D = lumOf('reflectedLight.directDiffuse + reflectedLight.directSpecular');
  fs = fs.slice(0, at) + 'uniform float uSplit;\n' + fs.slice(at);
  return fs.replace(DIR0, () => `float splitA = ${D};\n${DIR0}`).replace(DIR1, () => `float splitB = ${D};\n${DIR1}`)
    .replace('#include <dithering_fragment>', () => `#include <dithering_fragment>
#ifdef OPAQUE
if (uSplit > 0.5) { float all = ${lumOf('reflectedLight.directDiffuse + reflectedLight.directSpecular + reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular + totalEmissiveRadiance')};
  float share = clamp((splitB - splitA)/max(all, 1e-5), 0.0, 1.0);
  #if defined( USE_FOG ) && defined( FOG_EXP2 )
  share *= exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
  #endif
  gl_FragColor.a = ${body ? '-' : ''}(0.1 + 0.8*share); }
#endif`);
}

/** While surfaces record their sunlight in alpha, whatever is blended over them leaves it alone. */
export function keepAlpha(r) {
  const gl = r.getContext(), sep = gl.blendFuncSeparate.bind(gl), both = gl.blendFunc.bind(gl);
  gl.blendFuncSeparate = (a, b, c, d) => (CASCADE.uSplit.value ? sep(a, b, gl.ZERO, gl.ONE) : sep(a, b, c, d));
  gl.blendFunc = (a, b) => (CASCADE.uSplit.value ? sep(a, b, gl.ZERO, gl.ONE) : both(a, b));
}

/** Gives any other lit material under `root` the cascaded lookup. */
export function adoptShadows(root) {
  root.traverse(o => { if (o.material) adoptAll(o.material); });
}
const adopted = new WeakSet();
/** Further changes to every adopted lit shader: (fragmentShader, shader, material) => fragmentShader. */
export const HOOKS = [];
const adoptAll = m => { if (Array.isArray(m)) m.forEach(adopt); else adopt(m); };
const BODY_V = /uSunW\s*\*\s*(0?\.\d+)\s*\+\s*shadowWorldNormal/;
const BODY_F = /mix\(\s*0\.25\s*,\s*1\.0\s*,\s*(getShadow\( directionalShadowMap\[ i \],[^)]*\))\s*\)/;
function adopt(m) {
  if (!m || adopted.has(m)) return;
  adopted.add(m);
  if (m.isShaderMaterial || m.isMeshBasicMaterial || m.isPointsMaterial || m.isLineBasicMaterial || m.isSpriteMaterial || m.isMeshDepthMaterial) return;
  const was = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) {
    was.call(this, sh, r); Object.assign(sh.uniforms, CASCADE);
    let fs = sh.fragmentShader;
    if (!fs.includes('getCascaded')) fs = cascadeShader(fs.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin), true);
    // bodies that push their lookup toward the sun may shadow themselves in the nearest cascade
    const b = BODY_V.exec(sh.vertexShader);
    if (b && BODY_F.test(fs) && fs.includes('getCascaded')) {
      CASCADE.uCascQ.value.w = +b[1];
      fs = '#define CASC_BODY\n#define CASC_FLAT\n' + fs.replace(BODY_F, '$1');
    } else if (this.alphaTest > 0 || this.userData.o?.cards || this.userData.leafy) fs = '#define CASC_FLAT\n' + fs;
    // any dithering averages out over frames
    if (fs.includes('uTaaPhase;')) fs = fs.replaceAll('dot(gl_FragCoord.xy, vec2(0.06711056', 'dot(gl_FragCoord.xy + uTaaPhase*5.588238, vec2(0.06711056');
    for (const h of HOOKS) fs = h(fs, sh, this);
    if (this.isMeshStandardMaterial) fs = splitShader(fs, fs.includes('uKeyC'));
    sh.fragmentShader = fs;
  };
  m.customProgramCacheKey = function () { return (key === THREE.Material.prototype.customProgramCacheKey ? was.toString() : key.call(this)) + '|casc'; };
  m.needsUpdate = true;
}

const DEPTH = 400, O = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), SIDE = new THREE.Vector3(0, 0, 1);
const sph = new THREE.Sphere(), tmp = new THREE.Vector3();

/** How large one caster is, in metres, for deciding which cascades need it. */
function sizeOf(o) {
  const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
  let r = g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis();
  if (o.isInstancedMesh && o.count > 0) { const e = o.instanceMatrix.array; r *= Math.hypot(e[0], e[1], e[2]); }
  return r;
}

export class Cascades {
  constructor(light, r) {
    this.light = light; const S = this.S = light.shadow;
    this.cams = [S.camera, new THREE.OrthographicCamera(), new THREE.OrthographicCamera()];
    this.frusta = this.cams.map(() => new THREE.Frustum()); this.tmpM = new THREE.Matrix4();
    this.view = new THREE.Matrix4(); this.rot = new THREE.Matrix4(); this.n = 1; this.widths = [24]; this.base = [24]; this.size = 1024; this.focus = new THREE.Vector3(); this.dir = new THREE.Vector3(0, 1, 0);
    this.matrix = new THREE.Matrix4(); this.room = null; this.casters = [];
    if (r) this.drive(r);
    S.getCamera = i => this.cams[i]; S.getFrustum = i => { this.pick(i); return this.frusta[i]; };
    S.updateMatrices = (l, cam) => this.update(cam);
    S.bias = -0.0004; S.normalBias = 0.01;
  }
  drive(r) {
    const sm = r.shadowMap, draw = sm.render;
    sm.render = (lights, scene, cam) => {
      if (!sm.enabled || (!sm.autoUpdate && !sm.needsUpdate) || !lights.includes(this.light)) return draw.call(sm, lights, scene, cam);
      // six faces of one capture share a single set of shadows
      if (this.around && !this.once && this.S.map) return;
      this.once = false;
      this.gather(scene);
      try { draw.call(sm, lights, scene, cam); } finally {
        for (const c of this.casters) c.o.castShadow = true; this.casters.length = 0;
      }
    };
  }
  gather(scene) {
    const walk = (o, moving) => {
      if (!o.visible) return;
      if (o.material) adoptAll(o.material);
      if (o.isMesh && o.castShadow) {
        const g = o.geometry; let x = 0, y = 0, rad = Infinity;
        const size = moving ? sizeOf(o) : (o.userData.castSize ??= sizeOf(o));
        if (o.isSkinnedMesh || (o.frustumCulled && !o.isBatchedMesh)) {
          if (!g.boundingSphere) g.computeBoundingSphere();
          sph.copy(o.isInstancedMesh && o.boundingSphere ? o.boundingSphere : g.boundingSphere).applyMatrix4(o.matrixWorld);
          // posed bodies reach beyond their rest bounds
          rad = o.isSkinnedMesh ? sph.radius * 1.2 + 0.4 : sph.radius;
          tmp.copy(sph.center).applyMatrix4(this.view); x = tmp.x; y = tmp.y;
        }
        this.casters.push({ o, x, y, rad, size, moving });
      }
      const ch = o.children; for (let i = 0; i < ch.length; i++) walk(ch[i], moving);
    };
    this.orient();
    for (const c of scene.children) walk(c, !!this.movers?.includes(c));
  }
  /** Leaves out of cascade i whatever is outside it or too small to matter there. */
  pick(i) {
    const c = CASCADE.uCasc.value[i], w = c.z, texel = (2 * w) / this.size, far = i > 0 && !this.room;
    const least = far ? Math.max(w > 50 ? 1.6 : 0.5, texel * 6) : 0;
    for (const k of this.casters) {
      let on = Math.abs(k.x - c.x) < w + k.rad && Math.abs(k.y - c.y) < w + k.rad;
      if (on && k.size < (k.moving && i > 0 ? Math.max(least, 0.8) : least)) on = false;
      if (on && k.o.material.isMeshBasicMaterial) on = false;
      if (on && k.moving && far && w > 50 && k.size < 3) on = false;
      k.o.castShadow = on;
    }
  }
  /** `widths` are the half widths in metres of each cascade. */
  setup(size, widths, quality = 0) {
    this.base = widths; this.size = size; CASCADE.uCascQ.value.x = quality; CASCADE.uCascQ.value.z = quality > 0 ? 0.96 : 0;
    this.layout();
  }
  /** Fits the cascades to a walled room, or to open land when `room` is null. */
  fit(room) { this.room = room; this.layout(); }
  layout() {
    const S = this.S; let W = this.base;
    if (this.room && W.length > 1) W = [Math.min(W[0], 6), Math.ceil(Math.hypot(this.room.X, this.room.Z, this.room.h * 0.5) * 1.08)];
    this.widths = W; this.n = W.length;
    S.mapSize.set(this.size, this.size); S._frameExtents.set(this.n, 1); S._viewportCount = this.n; S._viewports = W.map((_, i) => new THREE.Vector4(i, 0, 1, 1));
    CASCADE.uCascN.value.set(this.n, this.size, DEPTH, CASCADE.uCascN.value.w);
  }
  set soft(k) { CASCADE.uCascN.value.w = k; }
  /** Cloud shadows: strength 0..1, cover threshold, metres per cloud, drift in m/s. */
  clouds(k, cover = 0.55, scale = 90, speed = 2) { this.cloudSpeed = speed; CASCADE.uClouds.value.z = k; CASCADE.uClouds.value.w = cover; CASCADE.uCloudF.value.w = 1 / scale; }
  tick(t, frame = 0) {
    const s = (this.cloudSpeed || 0) * CASCADE.uCloudF.value.w * t; CASCADE.uClouds.value.x = s; CASCADE.uClouds.value.y = s * 0.35; CASCADE.uCascQ.value.y = frame;
  }
  orient() {
    const d = this.dir;
    // light space looks down -z from the sun
    this.rot.lookAt(d, O, Math.abs(d.y) > 0.99 ? SIDE : UP);
    this.view.copy(this.rot).invert(); CASCADE.uCascR.value.setFromMatrix4(this.view);
  }
  update(cam) {
    const S = this.S; this.orient();
    // common depth range centred on the focus
    const fc = this.focus.clone().applyMatrix4(this.view), z0 = Math.round(fc.z / 40) * 40 + DEPTH / 2;
    CASCADE.uCloudF.value.x = fc.x; CASCADE.uCloudF.value.y = fc.y;
    const eye = cam.getWorldPosition(new THREE.Vector3()), fwd = cam.getWorldDirection(new THREE.Vector3());
    const flat = new THREE.Vector3(fwd.x, fwd.y * 0.3, fwd.z).normalize();
    for (let i = 0; i < this.n; i++) {
      const w = this.widths[i]; let c;
      if (this.room && i === this.n - 1 && this.n > 1) c = new THREE.Vector3(0, this.room.h * 0.5, 0).applyMatrix4(this.view);
      else if (this.n === 1 || this.around) c = fc.clone();
      else {
        // centre each cascade ahead of the eye, but keep the subject inside the nearest
        c = eye.clone().addScaledVector(flat, w * 0.6);
        if (i === 0) { const off = c.clone().sub(this.focus), lim = w * 0.55; if (off.length() > lim && eye.distanceTo(this.focus) < w * 2.5) c.copy(this.focus).add(off.setLength(lim)); }
        c.applyMatrix4(this.view);
      }
      const texel = (2 * w) / this.size, cx = Math.round(c.x / texel) * texel, cy = Math.round(c.y / texel) * texel;
      const C = this.cams[i];
      C.position.set(cx, cy, z0).applyMatrix4(this.rot); C.quaternion.setFromRotationMatrix(this.rot); C.updateMatrixWorld(true);
      Object.assign(C, { left: -w, right: w, top: w, bottom: -w, near: 0, far: DEPTH }); C.updateProjectionMatrix();
      this.frusta[i].setFromProjectionMatrix(this.tmpM.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse));
      CASCADE.uCasc.value[i].set(cx, cy, w, (0.012 + texel * 1.2) / DEPTH);
    }
    // world -> light space metres, with depth in 0..1
    this.matrix.set(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1 / DEPTH, z0 / DEPTH, 0, 0, 0, 1).multiply(this.view);
    // three's own lookup, should any material still use it, reads the outermost tile
    const L = CASCADE.uCasc.value[this.n - 1], sx = 0.5 / L.z / this.n, sy = 0.5 / L.z;
    S.matrix.set(sx, 0, 0, (this.n - 0.5) / this.n - L.x * sx, 0, sy, 0, 0.5 - L.y * sy, 0, 0, -1 / DEPTH, z0 / DEPTH, 0, 0, 0, 1).multiply(this.view);
  }
}
