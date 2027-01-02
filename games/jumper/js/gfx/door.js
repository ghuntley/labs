// The mark a jump leaves: for an instant, a doorway in the shape of a body shows the other side.
// Also the upright markers and sight cones drawn over the scene.
import * as THREE from './three.js';
import { U, noiseTexture } from './materials.js';
import { fullscreen } from './post.js';

const VERT = `#include <common>
#include <skinning_pars_vertex>
varying vec3 vN; varying vec3 vV; varying vec3 vB;
void main(){
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vB = position;
  vec4 mv = modelViewMatrix * vec4(transformed, 1.);
  vN = normalize(normalMatrix * objectNormal); vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `uniform sampler2D tSeen, tNoise; uniform vec4 uD; uniform vec2 uRes; uniform vec3 uC; uniform float uTime;
varying vec3 vN; varying vec3 vV; varying vec3 vB;
void main(){
  float k = uD.z; // 0 open .. 1 closed
  float n = texture2D(tNoise, vB.xy * 1.7 + vB.z).r;
  // the doorway sweeps through the body from back to front
  float edge = (vB.z * 1.6 + .5) * .6 + n * .4 - (k * 1.5 - .25);
  if (edge < 0.) discard;
  vec2 uv = gl_FragCoord.xy / uRes + uD.xy + (vec2(n, texture2D(tNoise, vB.yx * 2. + uTime * .3).g) - .5) * .02;
  uv = 1. - abs(1. - mod(uv, 2.));
  vec3 seen = texture2D(tSeen, uv).rgb;
  float rim = pow(1. - abs(dot(normalize(vN), normalize(vV))), 2.);
  float cut = smoothstep(.12, 0., edge);
  vec3 c = seen * 1.15 + uC * (.12 + rim * 1.6 + cut * 2.5) * uD.w;
  gl_FragColor = vec4(c, 1.);
}`;

export class Doors {
  constructor(R) {
    this.R = R; this.list = []; this.pool = new Map();
    this.rt = new THREE.WebGLRenderTarget(512, 288, { type: R.floatOK ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false });
    this.fs = fullscreen();
    this.copy = new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = vec4(min(texture2D(t, vUv).rgb, 20.), 1.); }' });
    this.fs.mesh.material = this.copy; this.res = { value: new THREE.Vector2(1, 1) };
  }
  // Keep the last frame so a doorway can look through it.
  capture() {
    const r = this.R.r, prev = r.getRenderTarget();
    this.copy.uniforms.t.value = this.R.post.scene.texture;
    r.setRenderTarget(this.rt); r.render(this.fs.mesh, this.fs.cam); r.setRenderTarget(prev);
  }
  open(fig, offset, color = 0x80c8ff, life = 0.35, gain = 1) {
    if (this.list.length > 6) this.close(this.list.shift());
    let d = this.pool.get(fig);
    if (!d || d.busy) {
      const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { tSeen: { value: this.rt.texture }, tNoise: { value: noiseTexture() }, uD: { value: new THREE.Vector4() }, uRes: this.res, uC: { value: new THREE.Color() }, uTime: U.uTime } });
      // a frozen copy of the skeleton
      const bones = fig.bones.map(() => new THREE.Bone());
      const mesh = new THREE.SkinnedMesh(fig.mesh.geometry, mat); mesh.frustumCulled = false;
      const root = new THREE.Group(); root.add(mesh); mesh.add(bones[0]);
      fig.bones.forEach((b, i) => { const p = fig.bones.indexOf(b.parent); if (p >= 0) bones[p].add(bones[i]); });
      mesh.bind(new THREE.Skeleton(bones, fig.mesh.skeleton.boneInverses), fig.mesh.bindMatrix);
      d = { root, mesh, bones, mat };
      if (!this.pool.has(fig)) this.pool.set(fig, d); else d.temp = true;
    }
    fig.bones.forEach((b, i) => { d.bones[i].position.copy(b.position); d.bones[i].quaternion.copy(b.quaternion); });
    d.mesh.scale.copy(fig.mesh.scale); d.root.position.copy(fig.root.position); d.root.rotation.copy(fig.root.rotation);
    Object.assign(d, { t: 0, life, busy: true });
    d.mat.uniforms.uD.value.set(offset.x, offset.y, 0, gain); d.mat.uniforms.uC.value.set(color);
    this.R.scene.add(d.root); this.list.push(d);
    return d;
  }
  close(d) { d.root.removeFromParent(); d.busy = false; if (d.temp) { d.mat.dispose(); d.mesh.skeleton.dispose(); } }
  update(dt) {
    this.res.value.set(this.R.w, this.R.h);
    this.list = this.list.filter(d => { d.t += dt; const k = d.t / d.life; if (k >= 1) { this.close(d); return false; } d.mat.uniforms.uD.value.z = k; return true; });
  }
  clear() { for (const d of this.list) this.close(d); this.list = []; for (const d of this.pool.values()) { d.mat.dispose(); d.mesh.skeleton.dispose(); } this.pool.clear(); }
}

// Flat, glowing signs that face the camera: goal beacons, landing marks, sight cones.
const SIGN = `uniform vec3 uC; uniform vec4 uP; uniform float uTime; varying vec2 vUv;
void main(){
  vec2 p = vUv * 2. - 1.; float a = 0., s = uP.x, f = uP.y;
  if (s < .5) { // beacon: a soft column with a chevron
    float col = exp(-abs(p.x) * 7.) * smoothstep(.6, -1., p.y) * .3;
    vec2 q = vec2(abs(p.x), (p.y - .6 - sin(uTime * 4.) * .05) * 2.46);
    float ch = smoothstep(.11, .06, abs(q.y - q.x * .8)) * step(q.x, .38);
    a = col + ch + smoothstep(.11, .06, abs(q.y - .3 - q.x * .8)) * step(q.x, .38) * .45;
  } else if (s < 1.5) { // landing mark: an outlined figure's footprint and frame
    vec2 q = vec2(p.x * 1.2, p.y); float body = length(vec2(q.x * 1.6, max(abs(q.y + .15) - .55, 0.) * 1.6)) - .55; float head = length(q - vec2(0., .72)) - .2;
    float d = min(body, head); float dash = step(.4, fract(atan(q.y, q.x) * 3. + uTime));
    a = smoothstep(.09, .02, abs(d)) * (.5 + .5 * dash) + step(d, 0.) * .12;
  } else if (s < 2.5) { // sight cone opening to the right
    float x = vUv.x, w = .15 + .85 * x; float e = abs(p.y) / w;
    a = smoothstep(1., .9, e) * (.3 * (1. - x * .6) + smoothstep(.82, .92, e) * .4 * (1. - x * .7) + step(.8, fract(x * 6. - uTime * .8)) * .08) * (1. + f * .8) * smoothstep(1., .75, x);
    a += step(e, 1.) * step(x, f) * .14;
  } else if (s < 3.5) { // ring filling clockwise
    float r = length(p), ang = fract(atan(p.x, p.y) / 6.2832 + 1.);
    a = smoothstep(.14, .06, abs(r - .8)) * (ang < f ? 1. : .2);
  } else if (s < 4.5) { // exclamation
    a = step(abs(p.x), .22 - (1. - p.y) * .08) * step(-.25, p.y) * step(p.y, .9) + step(length(p - vec2(0., -.65)), .2);
  } else { // site: a turning diamond
    float d = abs(p.x) + abs(p.y); a = smoothstep(.12, .04, abs(d - .7)) + step(d, .4) * f * .8;
  }
  if (a < .003) discard;
  gl_FragColor = vec4(uC * uP.z, clamp(a, 0., 1.));
}`;
export const SIGN_KIND = { beacon: 0, land: 1, cone: 2, ring: 3, alarm: 4, site: 5 };

export class Signs {
  constructor(parent) { this.parent = parent; this.map = new Map(); this.geo = new THREE.PlaneGeometry(1, 1); }
  // Call every frame a sign should show.
  show(id, kind, x, y, w, h, color, fill = 0, gain = 1.5, z = 0.6, flip = false) {
    let m = this.map.get(id);
    if (!m) {
      m = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
        uniforms: { uC: { value: new THREE.Color() }, uP: { value: new THREE.Vector4() }, uTime: U.uTime },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: SIGN }));
      m.renderOrder = 30; m.frustumCulled = false; this.parent.add(m); this.map.set(id, m);
    }
    m.visible = true; m.userData.live = true; m.position.set(x, y, z); m.scale.set(flip ? -w : w, h, 1);
    m.material.uniforms.uC.value.set(color); m.material.uniforms.uP.value.set(SIGN_KIND[kind], fill, gain, 0);
    return m;
  }
  sweep() { for (const m of this.map.values()) { if (!m.userData.live) m.visible = false; m.userData.live = false; } }
}
