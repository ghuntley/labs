// Ambient fields animated wholly on the GPU: rain, snow, motes, fireflies, falling leaves.
// Particles wrap inside a window that follows the camera and is clipped to the field's bounds.
import * as THREE from '../vendor/three.module.min.js';
import { material } from './glsl.js';
import { GRID } from './cells.js';
import { chance } from './util.js';

const VERT = `
attribute vec4 fSeed;
uniform vec3 uMin, uBox, uLo, uHi, uVel, uColA, uColB;
uniform vec4 uF;   // size, wobble, twinkle, opacity
uniform vec4 uG;   // cell, cell count, mode, stretch
uniform vec4 uH;   // lit, add, colourful, spin
uniform vec4 uI;   // fade at window edge, cycle (rise and fade), glints in sun, time
varying vec2 vUv; varying vec4 vCol, vFog; varying float vZ;
void main(){
  float t = uI.w, s = fSeed.w, s2 = fract(s * 7.31), s3 = fract(s * 13.7);
  vec3 vel = uVel * (.7 + .6 * s2);
  vec3 p = fSeed.xyz * uBox + vel * t;
  float ph = s * 60.;
  p += uF.y * vec3(sin(t * (.5 + s2) + ph), sin(t * (.7 + s3) + ph * 1.7) * .6, cos(t * (.6 + s) + ph * 2.3));
  p = uMin + mod(p - uMin, uBox);
  vec3 e = (p - uMin) / uBox;
  vec3 edge = min(e, 1. - e) * 2.;
  float a = uF.w * smoothstep(0., uI.x, min(min(edge.x, edge.y), edge.z));
  a *= step(uLo.x, p.x) * step(p.x, uHi.x) * step(uLo.y, p.y) * step(p.y, uHi.y) * step(uLo.z, p.z) * step(p.z, uHi.z);
  if (uI.y > 0.) { float c = fract(t * uI.y * (.6 + .8 * s3) + s); a *= sin(c * 3.1416); }
  float tw = .5 + .5 * sin(t * (1.5 + 3. * s3) + ph * 3.);
  a *= mix(1., tw * tw * 1.4, uF.z);

  float size = uF.x * (.6 + .8 * s3);
  vec3 toCam = cameraPosition - p; float dist = length(toCam); toCam /= max(dist, 1e-4);
#ifdef FX_LAYER
  float px = dist * uCam.w * .004, keep = .35;
#else
  // fewer, coarser pixels on the lowest tier: hold small things wide and solid enough to show
  float px = dist * uCam.w * .009, keep = .8;
#endif
  if (size < px) { a *= max(size / px, keep); size = px; }
  a *= uG.z > 1.5 ? smoothstep(.6, 2., dist) : smoothstep(.2, 1.2, dist);
  vec2 q = position.xy; vec3 w; float shade = 1.;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), upv = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  if (uG.z > .5 && uG.z < 1.5) {
    vec3 ax = normalize(vel); vec3 sd = normalize(cross(ax, toCam) + 1e-5);
    w = p + sd * q.x * size * 1.6 + ax * q.y * uG.w * (.7 + .6 * s);
  } else {
    float r = ph + t * uH.w * (s2 - .5) * 2.;
    vec2 k = q;
    if (uG.z > 1.5) { float f = t * (2. + 3. * s) + ph; k.x *= .2 + .8 * abs(cos(f)); shade = .6 + .6 * abs(sin(f)); }
    k = mat2(cos(r), sin(r), -sin(r), cos(r)) * k;
    w = p + (right * k.x + upv * k.y) * size;
  }
  gl_Position = a > .002 ? projectionMatrix * viewMatrix * vec4(w, 1.) : vec4(2., 2., 2., 1.);
  vZ = -(viewMatrix * vec4(w, 1.)).z;
  float cell = uG.x + floor(s2 * uG.y * .999), g = ${GRID}.;
  vUv = (vec2(mod(cell, g), floor(cell / g + .01)) + vec2(q.x * .5 + .5, .5 - q.y * .5)) / g;
  vec3 c = mix(uColA, uColB, fract(s * 3.17));
  if (uH.z > 0.) c = mix(c, (.5 + .5 * cos(6.2832 * (s * 5.3 + vec3(0., .33, .67)))) * .9 + .05, uH.z);
  vec3 l = uH.x > 0. ? fxLight(p) : vec3(1.);
  if (uI.z > 0.) {
    // motes show where light catches them
    float sh = s2ShadowAt(p);
    float fwd = pow(max(dot(-toCam, s2SunDir), 0.), 3.);
    c *= mix(vec3(1.), (.3 + sh * (.9 + 2.5 * fwd)) * (s2SunColor * .3 + s2Ambient + .15), uI.z);
    vCol = vec4(c * shade, a);
  } else vCol = vec4(mix(c * uGain.x * (uH.y < .5 ? 1.4 : 1.2), c * l, uH.x) * shade, a);
  vFog = s2FogAt(p);
}`;
const FRAG = `
uniform vec4 uH, uJ;
varying vec2 vUv; varying vec4 vCol, vFog; varying float vZ;
void main(){
  vec3 t = texture2D(tAtlas, vUv).rgb;
  float a = min(t.r * uJ.w, 1.) * vCol.a;
#ifndef FX_LAYER
  a = min(a * 1.4, 1.);
#endif
  vec3 c = vCol.rgb * mix(1., .4 + 1.2 * t.g, uJ.x) + vCol.rgb * t.b * uJ.y;
#ifdef FX_SOFT
  a *= clamp((s2SceneDepth() - vZ) / uJ.z, 0., 1.);
#endif
  if (a < .003) discard;
  gl_FragColor = fxOut(c, a, uH.y, vFog);
}`;

let seeds = null;
function seedAttr() {
  if (seeds) return seeds;
  const r = chance(99), n = 4096, d = new Float32Array(n * 4);
  for (let i = 0; i < d.length; i++) d[i] = r();
  return (seeds = new THREE.InstancedBufferAttribute(d, 4));
}

// o: { n, lo, hi (bounds or null to roam), window, vel, size, colorA, colorB, alpha, cell, cells, mode (0 face 1 streak 2 tumble),
//      stretch, wobble, twinkle, lit, add, rainbow, spin, cycle, sun, shaded, core, soft, ground }
export class Field {
  constructor(R, U, tier, o) {
    // on the lowest tier fewer particles gather nearer the camera and show more solidly
    const lean = !tier.layer && o.size < 0.5;
    this.o = o; this.boost = lean ? 1.8 : 1;
    const v3 = a => ({ value: new THREE.Vector3(...a) }), v4 = (...a) => ({ value: new THREE.Vector4(...a) });
    const win = (o.window || [24, 14, 24]).map(w => (lean ? w * 0.65 : w));
    let box = win.slice();
    if (o.lo) box = box.map((w, i) => Math.max(0.5, Math.min(w, o.hi[i] - o.lo[i])));
    this.box = box;
    this.u = {
      ...U, uMin: v3([0, 0, 0]), uBox: v3(box), uLo: v3(o.lo || [-1e6, -1e6, -1e6]), uHi: v3(o.hi || [1e6, 1e6, 1e6]), uVel: v3(o.vel || [0, 0, 0]),
      uColA: v3(o.colorA), uColB: v3(o.colorB || o.colorA),
      uF: v4(o.size, o.wobble ?? 0.3, o.twinkle ?? 0, 0), uG: v4(o.cell, o.cells || 1, o.mode || 0, o.stretch || 0.3),
      uH: v4(o.lit ?? 0, o.add ?? 1, o.rainbow || 0, o.spin || 0), uI: v4(o.edge ?? 0.25, o.cycle || 0, o.sun || 0, 0),
      uJ: v4(o.shaded || 0, o.core ?? 0.5, o.soft || 0.05, o.thick || 1),
    };
    const g = this.geo = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('fSeed', seedAttr());
    this.n = g.instanceCount = Math.max(1, Math.min(4096, Math.round(o.n)));
    this.mesh = new THREE.Mesh(g, material(R, this.u, tier, { vert: VERT, frag: FRAG }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 19; this.mesh.name = 'fx:field'; this.mesh.userData.gfx = true;
    this.t = (o.phase || 0) * 100; this.k = 0;
  }
  update(dt, cam, fwd, on, ground) {
    const o = this.o, b = this.box, m = this.u.uMin.value;
    this.t += dt; this.k = Math.min(1, Math.max(0, this.k + (on ? dt : -dt) / (o.fade ?? 0.8)));
    this.u.uI.value.w = this.t % 2000; this.u.uF.value.w = (o.alpha ?? 1) * this.boost * this.k;
    const ahead = o.ahead ?? 0.35;
    const c = [cam.x + fwd[0] * b[0] * ahead, cam.y + (o.lift || 0), cam.z + fwd[2] * b[2] * ahead];
    if (o.ground !== undefined && ground !== undefined) c[1] = Math.max(ground, Math.min(cam.y - 1, ground + 30)) + b[1] / 2 + o.ground;
    else if (o.above !== undefined && ground !== undefined) c[1] = Math.max(c[1], ground + b[1] / 2 - o.above);
    const lo = [0, 1, 2].map(i => {
      let v = c[i] - b[i] / 2;
      if (o.lo) v = Math.min(Math.max(v, o.lo[i]), o.hi[i] - b[i]);
      return v;
    });
    m.set(lo[0], lo[1], lo[2]);
    return on || this.k > 0;
  }
  dispose() { this.mesh.removeFromParent(); this.geo.deleteAttribute('fSeed'); this.geo.dispose(); this.mesh.material.dispose(); }
}
