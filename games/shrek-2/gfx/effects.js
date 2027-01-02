// Placed atmosphere and reflections: light shafts, cones, fog banks, glows and planar mirrors.
import * as THREE from '../vendor/three.module.min.js';
import { U, GLSL_UNIFORMS, GLSL_COMMON, toColor, toVec3 } from './shared.js';
import { extend, install } from './surface.js';

const u = value => ({ value });
const VERT = `varying vec3 vW; varying vec3 vL; varying vec3 vAx;
void main(){ vL = position; vAx = normalize(mat3(modelMatrix) * vec3(0., -1., 0.)); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
// Volumes are drawn after the scene, premultiplied, and stop at whatever stands inside them.
const HEAD = `${GLSL_UNIFORMS}${GLSL_COMMON}
uniform vec3 uColor; uniform vec4 uP; uniform vec3 uCamL;
varying vec3 vW; varying vec3 vL; varying vec3 vAx;
uniform sampler2D tDepth; uniform vec4 uView; // 1/size, near, far (far 0: no depth available)
float reach(){ if (uView.w <= 0.) return 1e3; float z = texture2D(tDepth, gl_FragCoord.xy * uView.xy).x * 2. - 1.; float n = uView.z, f = uView.w;
  float lin = 2. * n * f / (f + n - z * (f - n)); float here = -(viewMatrix * vec4(vW, 1.)).z; return lin / max(here, 1e-4); }
`;
const TAIL = `
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
const OUT_ADD = 'gl_FragColor = vec4(uColor * k * uP.y, 0.);' + TAIL;

// Beam in local space: starts at y=0 with radius 1 and runs to y=-1.
const BEAM = steps => HEAD + `
uniform vec4 uB; // end radius / start radius, squareness, streaks, softness
void main(){
  vec3 ro = uCamL, rd = vL - uCamL; float far = length(rd); rd /= far;
  float R = max(1., uB.x) * (1. + uB.y * .42);
  vec2 o = ro.xz, d = rd.xz; float a = dot(d, d), b = dot(o, d), c = dot(o, o) - R * R;
  float t0 = 0., t1 = far * reach();
  if (a > 1e-8) { float h = b * b - a * c; if (h < 0.) discard; h = sqrt(h); t0 = max(t0, (-b - h) / a); t1 = min(t1, (-b + h) / a); } else if (c > 0.) discard;
  if (abs(rd.y) > 1e-6) { float ta = -ro.y / rd.y, tb = (-1. - ro.y) / rd.y; t0 = max(t0, min(ta, tb)); t1 = min(t1, max(ta, tb)); } else if (ro.y > 0. || ro.y < -1.) discard;
  if (t1 <= t0) discard;
  float st = (t1 - t0) / ${steps}., j = s2Ign(gl_FragCoord.xy), sum = 0.;
  for (int i = 0; i < ${steps}; i++) {
    vec3 p = ro + rd * (t0 + (float(i) + j) * st);
    float t = clamp(-p.y, 0., 1.); vec2 q = p.xz / mix(1., uB.x, t);
    float r = mix(length(q), max(abs(q.x), abs(q.y)), uB.y);
    float m = 1. - smoothstep(1. - uB.w, 1., r); if (m <= 0.) continue;
    float streak = mix(1., .2 + 1.6 * smoothstep(.3, .8, textureLod(s2Noise, q * .3 + vec2(s2Time * .006, uP.w), 1.5).g), uB.z);
    float dust = .7 + .6 * textureLod(s2Noise, q * .2 + vec2(t * 1.5 - s2Time * .02, uP.w), 0.).r;
    sum += m * m * m * streak * dust * smoothstep(0., .25, t) * (1. - smoothstep(.35, 1., t)) / (1. + t * max(uB.x - 1., 0.) * .35);
  }
  float len = sum * st * length(rd * vec3(1., uP.z, 1.));
  // dust glows most when looked through toward the source
  float mu = dot(normalize(vW - cameraPosition), -vAx);
  float k = (1. - exp(-len * uP.x * .6)) * (.55 + .6 * smoothstep(-.3, .9, mu));` + OUT_ADD;

const FOG = steps => HEAD + `
void main(){
  vec3 ro = uCamL, rd = vL - uCamL; float far = length(rd); rd /= far;
  vec3 inv = 1. / mix(rd, vec3(1e-5), step(abs(rd), vec3(1e-5)));
  vec3 ta = (-1. - ro) * inv, tb = (1. - ro) * inv, tn = min(ta, tb), tf = max(ta, tb);
  float t0 = max(max(tn.x, tn.y), max(tn.z, 0.)), t1 = min(min(min(tf.x, tf.y), tf.z), far * reach());
  if (t1 <= t0) discard;
  float wl = length(vW - cameraPosition) / far;
  float st = (t1 - t0) / ${steps}., j = s2Ign(gl_FragCoord.xy), sum = 0.;
  vec3 V = normalize(vW - cameraPosition);
  vec2 dr = s2Wind.xy * s2Time * .006 * (.3 + s2Wind.z);
  for (int i = 0; i < ${steps}; i++) {
    float t = t0 + (float(i) + j) * st; vec3 p = ro + rd * t, w = cameraPosition + V * t * wl;
    float edge = 1. - smoothstep(.4, 1., length(p.xz));
    float h = 1. - smoothstep(-.8, 1., p.y);
    float n = textureLod(s2Noise, w.xz * .05 + dr + p.y * .04, 0.).r * .65 + textureLod(s2Noise, w.xz * .16 - dr * 1.7 + w.y * .08, 0.).g * .35;
    sum += edge * h * (.15 + smoothstep(.3, .75, n)) * smoothstep(.5, 6., t * wl);
  }
  float a = min(1. - exp(-sum * st * wl * uP.x * .05), .8) * uP.y;
  vec3 c = uColor * (s2Ambient * .8 + s2SunColor * (.05 + .15 * pow(max(dot(V, s2SunDir), 0.), 4.)));
  if (s2Fog.a > 0.) c = mix(c, s2Fog.rgb * uColor * 1.2, .4);
  gl_FragColor = vec4(c, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a); }`;

const GLOW_V = `uniform vec4 uP; varying vec2 vQ; void main(){ vQ = position.xy; vec4 mv = modelViewMatrix * vec4(0., 0., 0., 1.); mv.xy += position.xy * uP.z; mv.z += min(uP.z * .5, 1.); gl_Position = projectionMatrix * mv; }`;
const GLOW_F = `uniform vec3 uColor; uniform vec4 uP; varying vec2 vQ; void main(){ float r = length(vQ); float a = (exp(-r * r * 5.) + exp(-r * 9.) * .5) * (1. - smoothstep(.6, 1., r)); gl_FragColor = vec4(uColor * a * uP.x * uP.y, 1.);` + TAIL;

// Layer and shared inputs for volumes drawn after the scene.
export const VOLUME_LAYER = 7;
export const volumeView = { tDepth: u(null), uView: u(new THREE.Vector4()) };
const volumeMaterial = (uni, frag) => new THREE.ShaderMaterial({ uniforms: { ...uni, ...volumeView }, vertexShader: VERT, fragmentShader: frag, transparent: true, depthWrite: false, side: THREE.BackSide,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });

let serial = 0;
const DOWN = new THREE.Vector3(0, -1, 0);

// { kind:'shaft'|'cone'|'fog'|'glow', pos, dir|to, size, length, radius, color, density }
export function makeVolume(d, q) {
  const kind = d.kind || d.type || 'shaft';
  const steps = [4, 6, 10, 14, 18][q.level] ?? 10;
  const uni = { ...U, uColor: u(new THREE.Color(1, 1, 1)), uP: u(new THREE.Vector4(1, 1, 1, (serial++ * 0.37) % 1)), uB: u(new THREE.Vector4(1, 0, 0.6, 0.5)), uCamL: u(new THREE.Vector3()) };
  const size = d.size, arr = Array.isArray(size) ? size : null;
  let mesh, follow = d.color === undefined || d.color === 'sun';
  const pos = toVec3(d.pos || [0, 0, 0]);
  if (kind === 'fog' || kind === 'mist') {
    const s = arr ? (arr.length === 2 ? [arr[0], 2, arr[1]] : arr) : [size || 20, d.height || Math.max(1.5, (size || 20) * 0.12), size || 20];
    const mat = volumeMaterial(uni, FOG(steps));
    mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), mat);
    mesh.scale.set(s[0] / 2, s[1] / 2, s[2] / 2); mesh.position.copy(pos); mesh.position.y += s[1] / 2 - 0.2; mesh.rotation.y = d.yaw || 0;
    uni.uColor.value = toColor(d.color ?? '#ffffff'); uni.uP.value.x = d.density ?? 1; follow = false;
  } else if (kind === 'glow' || kind === 'halo') {
    const mat = new THREE.ShaderMaterial({ uniforms: uni, vertexShader: GLOW_V, fragmentShader: GLOW_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); mesh.position.copy(pos); mesh.frustumCulled = false;
    uni.uColor.value = toColor(d.color ?? '#ffc080'); uni.uP.value.x = d.density ?? d.intensity ?? 0.5; uni.uP.value.z = d.radius ?? (typeof size === 'number' ? size : 1); follow = false;
  } else {
    const cone = kind === 'cone' || kind === 'spot' || kind === 'beam';
    let dir = d.to ? toVec3(d.to).sub(pos) : d.dir ? toVec3(d.dir) : U.s2SunDir.value.clone().negate();
    if (!d.to && !d.dir && cone) dir.set(0, -1, 0);
    const len = d.length ?? (d.to ? dir.length() : arr ? arr[1] : d.height ?? (cone ? 10 : 12));
    const r0 = d.radius ?? (arr ? arr[0] / 2 : typeof size === 'number' ? size / 2 : cone ? 0.3 : 1.2);
    const r1 = d.radius2 ?? d.spread ?? (cone ? (d.angle ? Math.tan(d.angle) * len : arr?.[2] ? arr[2] / 2 : r0 + len * 0.3) : r0 * 1.25);
    const ratio = Math.max(0.05, r1 / r0), R = Math.max(1, ratio) * 1.45;
    const g = new THREE.CylinderGeometry(R, R, 1, 16, 1).translate(0, -0.5, 0);
    const mat = volumeMaterial(uni, BEAM(steps));
    mesh = new THREE.Mesh(g, mat); mesh.position.copy(pos); mesh.scale.set(r0, len, r0);
    mesh.quaternion.setFromUnitVectors(DOWN, dir.normalize());
    uni.uB.value.set(ratio, d.square || d.shape === 'box' ? 0.8 : 0, d.streaks ?? (cone ? 0.25 : 0.8), d.soft ?? 1);
    uni.uP.value.x = d.density ?? 0.5; uni.uP.value.z = len / r0;
    if (!follow) uni.uColor.value = toColor(d.color).multiplyScalar(d.intensity ?? 1);
  }
  mesh.renderOrder = 20; mesh.name = 'gfx:volume'; mesh.userData.gfx = true;
  const solid = mesh.material.uniforms.tDepth !== undefined;
  const inv = new THREE.Matrix4();
  mesh.onBeforeRender = (r, s, cam) => {
    inv.copy(mesh.matrixWorld).invert(); uni.uCamL.value.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(inv);
    if (follow) uni.uColor.value.copy(U.s2SunColor.value).multiplyScalar((U.s2Air.value.y > 0.5 ? 0.5 : 0.3) * (d.intensity ?? 1));
  };
  const h = {
    object: mesh, mesh, def: d,
    layer(on) { if (!solid) return false; mesh.layers.set(on ? VOLUME_LAYER : 0); mesh.material.depthTest = !on; return on; },
    set opacity(v) { uni.uP.value.y = v; mesh.visible = v > 0.001; }, get opacity() { return uni.uP.value.y; },
    set(p) {
      if (p.color !== undefined) { follow = false; toColor(p.color, uni.uColor.value).multiplyScalar(p.intensity ?? d.intensity ?? 1); }
      if (p.density !== undefined) uni.uP.value.x = p.density;
      if (p.opacity !== undefined) h.opacity = p.opacity;
      if (p.pos) toVec3(p.pos, mesh.position);
      if (p.dir || p.to) mesh.quaternion.setFromUnitVectors(DOWN, (p.to ? toVec3(p.to).sub(mesh.position) : toVec3(p.dir)).normalize());
      return h;
    },
    remove() { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose(); h.dead = true; },
  };
  return h;
}

// ------------------------------------------------------------------ planar reflections
export const MIRROR_PARS = 'uniform sampler2D s2Mirror; uniform mat4 s2MirrorM; uniform vec4 s2MirrorP;'; // strength, distortion, on, fresnel

export class Mirrors {
  constructor(renderer, scene, mats) {
    this.r = renderer; this.scene = scene; this.mats = mats; this.list = []; this.cam = new THREE.PerspectiveCamera(); this.rt = null; this.size = 0;
    this.uni = { s2Mirror: u(null), s2MirrorM: u(new THREE.Matrix4()), s2MirrorP: u(new THREE.Vector4()) };
    this.active = null; this.hide = [];
  }
  setTier(q, hdr) {
    this.size = hdr ? q.mirror : 0; this.rt?.dispose(); this.rt = null;
    if (this.size) this.rt = new THREE.WebGLRenderTarget(this.size, this.size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.uni.s2Mirror.value = this.rt?.texture || null;
  }
  // Each mirror gets its own on/off so only the one being drawn samples the shared target.
  entry(mesh, o) {
    const e = { mesh, normal: o.normal ? toVec3(o.normal).normalize() : null, world: !!o.world, strength: o.strength ?? 1, on: u(new THREE.Vector4(o.strength ?? 1, o.distort ?? 0.03, 0, o.fresnel ?? 0)), center: new THREE.Vector3(), n: new THREE.Vector3(), radius: 1, water: !!o.water };
    e.uni = { s2Mirror: this.uni.s2Mirror, s2MirrorM: this.uni.s2MirrorM, s2MirrorP: e.on };
    e.remove = () => { const i = this.list.indexOf(e); if (i >= 0) this.list.splice(i, 1); };
    this.measure(e); this.list.push(e); return e;
  }
  measure(e) {
    const g = e.mesh.geometry; if (!g.boundingBox) g.computeBoundingBox();
    const b = g.boundingBox, s = b.getSize(new THREE.Vector3()); e.local = b.getCenter(new THREE.Vector3()); e.half = s.length() / 2;
    if (!e.normal) {
      const ax = s.x <= s.y && s.x <= s.z ? 'x' : s.y <= s.z ? 'y' : 'z'; e.normal = new THREE.Vector3(); e.normal[ax] = 1;
      const n = g.attributes.normal; if (n && s[ax] < 1e-3) { const v = new THREE.Vector3().fromBufferAttribute(n, 0); if (v[ax] < 0) e.normal[ax] = -1; }
      e.auto = true; e.local[ax] = e.normal[ax] > 0 ? b.max[ax] : b.min[ax]; e.thick = s[ax];
    }
  }
  add(mesh, o = {}) {
    if (!mesh?.isMesh) { let f = null; mesh?.traverse?.(n => { if (!f && n.isMesh) f = n; }); if (!f) return mesh; mesh = f; }
    const src = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const clear = o.kind === 'floor' ? false : o.kind === 'mirror' || src.userData?.lib === 'mirror' || (o.strength === undefined && src.metalness > 0.5 && src.roughness < 0.15) || o.kind === undefined && o.strength === undefined && !o.floor && src.roughness < 0.1;
    const e = this.entry(mesh, { normal: o.normal, strength: o.strength ?? (clear ? 1 : 0.5), distort: o.distort ?? (clear ? 0 : 0.03), fresnel: clear ? 0 : 1 });
    let m;
    if (clear) {
      m = new THREE.MeshStandardMaterial({ color: toColor(o.tint ?? '#e4e8ea'), metalness: 1, roughness: o.rough ?? 0.03 });
      install(m, { lite: 1, fpars: MIRROR_PARS, maps2: `if (s2MirrorP.z > 0.) { vec4 mc = s2MirrorM * vec4(vS2W, 1.); radiance = textureLod(s2Mirror, mc.xy / mc.w, material.roughness * 8.).rgb; }` }, { ...this.mats.lightUniforms({ rim: 0, bounce: 0 }), ...e.uni });
    } else {
      m = src.s2 ? this.mats.clone(src) : this.mats.shade(src.clone(), { lite: true });
      if (o.rough !== undefined) m.roughness = o.rough;
      // polished floors read glossier than bare physics gives a rough dielectric, so the reflection is laid on directly
      extend(m, { fpars: MIRROR_PARS, light: `if (s2MirrorP.z > 0.) {
        vec4 mc = s2MirrorM * vec4(vS2W, 1.); vec2 muv = mc.xy / mc.w + (normal.xy - nonPerturbedNormal.xy) * s2MirrorP.y;
        float gloss = 1. - smoothstep(.3, .75, material.roughness), fr = .25 + .75 * pow(1. - s2Sat(dot(nonPerturbedNormal, geometryViewDir)), 3.);
        float k = s2Sat(s2MirrorP.x * fr * gloss * 1.4);
        vec3 refl = textureLod(s2Mirror, muv, clamp(material.roughness * 8., 0., 5.)).rgb;
        reflectedLight.indirectSpecular *= 1. - k; reflectedLight.directDiffuse *= 1. - k * .5; reflectedLight.indirectDiffuse *= 1. - k * .5;
        reflectedLight.indirectSpecular += refl * k; }` }, e.uni);
    }
    m.userData.gfx = true; mesh.material = m; mesh.userData.mirror = e; e.mat = m;
    return mesh;
  }
  update(camera, aspect) {
    for (const e of this.list) e.on.value.z = 0;
    if (!this.rt || !this.list.length) return;
    const cp = camera.position, fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let best = null, bs = 0;
    for (const e of this.list) {
      let o = e.mesh, vis = true; while (o.parent) { vis &&= o.visible; o = o.parent; }
      if (!vis || o !== this.scene) continue;
      e.mesh.updateWorldMatrix(true, false);
      e.center.copy(e.local).applyMatrix4(e.mesh.matrixWorld);
      e.n.copy(e.normal); if (!e.world) e.n.transformDirection(e.mesh.matrixWorld);
      const sc = e.mesh.matrixWorld.getMaxScaleOnAxis(); e.radius = e.half * sc;
      let side = cp.clone().sub(e.center).dot(e.n);
      if (side < 0 && e.auto && !e.water) { e.n.negate(); e.center.addScaledVector(e.n, (e.thick || 0) * sc); side = -side; }
      if (side <= 0.01 || !fr.intersectsSphere(new THREE.Sphere(e.center, e.radius))) continue;
      const score = (e.mesh.userData.mirrorPriority ?? 1) * Math.min(1.5, e.radius / (cp.distanceTo(e.center) + 1)) * (e.water ? 0.6 : e.on.value.w ? 0.8 : 2);
      if (score > bs) { bs = score; best = e; }
    }
    if (!best) return;
    const w = this.size, h = Math.max(64, Math.round(w / Math.max(aspect, 0.5) / 8) * 8);
    if (this.rt.height !== h) this.rt.setSize(w, h);
    const n = best.n, p = best.center, vc = this.cam;
    const view = p.clone().sub(cp).reflect(n).negate().add(p);
    const rot = new THREE.Matrix4().extractRotation(camera.matrixWorld);
    const look = new THREE.Vector3(0, 0, -1).applyMatrix4(rot).add(cp);
    const target = p.clone().sub(look).reflect(n).negate().add(p);
    vc.position.copy(view); vc.up.set(0, 1, 0).applyMatrix4(rot).reflect(n); vc.lookAt(target);
    vc.near = camera.near; vc.far = camera.far; vc.updateMatrixWorld(); vc.projectionMatrix.copy(camera.projectionMatrix);
    this.uni.s2MirrorM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(vc.projectionMatrix).multiply(vc.matrixWorldInverse);
    const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(n, p).applyMatrix4(vc.matrixWorldInverse);
    const cl = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), E = vc.projectionMatrix.elements;
    const qv = new THREE.Vector4((Math.sign(cl.x) + E[8]) / E[0], (Math.sign(cl.y) + E[9]) / E[5], -1, (1 + E[10]) / E[14]);
    cl.multiplyScalar(2 / cl.dot(qv)); E[2] = cl.x; E[6] = cl.y; E[10] = cl.z + 1 - 0.003; E[14] = cl.w;
    vc.projectionMatrixInverse.copy(vc.projectionMatrix).invert();
    const hidden = [best.mesh, ...this.hide].filter(o => o.visible); for (const o of hidden) o.visible = false;
    const prev = this.r.getRenderTarget(), sm = this.r.shadowMap.autoUpdate; this.r.shadowMap.autoUpdate = false;
    this.uni.s2Mirror.value = null;
    this.r.setRenderTarget(this.rt); this.r.clear(); this.r.render(this.scene, vc);
    this.r.setRenderTarget(prev); this.r.shadowMap.autoUpdate = sm; this.uni.s2Mirror.value = this.rt.texture;
    for (const o of hidden) o.visible = true;
    best.on.value.z = 1;
  }
}
