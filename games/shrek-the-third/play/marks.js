// Light laid on the ground: attack warnings, sight cones, zones and drop points.
// Shapes are measured in metres so their edges keep one width at any size, and they drape over uneven ground.
import * as THREE from '../vendor/three.module.min.js';
import { SHOW } from './tuning.js';

export const BLEND = { transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };
export const gainOf = R => { const L = R.look; return L ? 1 / Math.pow((L.exposure || 1) * 2 ** (L.fitEv || 0), 0.75) : 1; };
export const shared = R => ({ ...(R.fogUniforms?.() || {}), tNoise: R.uniforms?.tNoise || { value: null } });
export const head = R => (R.glsl?.COMMON || 'float sat(float x){return clamp(x,0.,1.);}') + (R.glsl?.FOG || 'float fogAmt(vec3 p){return 0.;}') + 'uniform sampler2D tNoise; uniform float uGain, uT;\n';

const VERT = 'varying vec2 vP; varying vec3 vW; void main(){ vP = position.xy; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
// uS: half width, length or radius, half arc, shape (0 disc, 1 sector, 2 strip)
// uK: progress, alpha, style (0 warning, 1 zone, 2 sight, 3 landing, 4 burst), seed
const FRAG = `uniform vec3 uC; uniform vec4 uS, uK, uM; varying vec2 vP; varying vec3 vW;
float line(float d, float w){ float f = fwidth(d) + 1e-4; return 1. - smoothstep(w - f, w + f, abs(d)); }
void main(){
  float u = uK.x, style = uK.z, seed = uK.w, R = uS.x, L = uS.y, arc = uS.z;
  vec2 p = vP * uS.xy;
  float edge, t, across, along, ang = 0.;
  if (uS.w < 1.5) {
    float r = length(p); edge = R - r; t = r / R; ang = atan(p.x, p.y); along = r; across = ang * r;
    if (uS.w > .5) { float a = abs(ang); vec2 q = vec2(abs(p.x), p.y); vec2 n = vec2(cos(arc), -sin(arc)); edge = min(edge, -dot(q, n)); }
  } else {
    edge = min(min(R - abs(p.x), L - p.y), p.y + .1); t = p.y / L; along = p.y; across = p.x;
  }
  float aa = fwidth(edge) + 1e-4, inside = smoothstep(-aa, aa, edge);
  float halo = exp(-max(-edge, 0.) * 9.) * (1. - inside);
  if (inside + halo < .01) discard;
  vec2 nuv = vW.xz * .21 + seed;
  float n = texture2D(tNoise, nuv + vec2(uT * .03, -uT * .05)).r, n2 = texture2D(tNoise, nuv * 3.1 - uT * .07).g;
  float w = uM.x, rim = line(edge - w, w), inner = exp(-max(edge, 0.) * 3.2) * inside;
  float glow = 0., shade = 0., hot = 0.;
  float len = uS.w < 1.5 ? R : L;
  if (style < .5) {
    float front = (t - u) * len, fill = smoothstep(.02, -.02, front);
    float fr = line(front, w * .8) * step(.01, u) * step(u, .995);
    // chevrons run outward along strips; rings ripple outward in discs and sectors
    float pat;
    if (uS.w > 1.5) { float c = fract((along + abs(across) * .8) / max(.7, R * 1.1) - uT * 1.8); pat = smoothstep(.0, .08, c) * smoothstep(.42, .3, c); }
    else { float c = fract(along / max(.6, R * .28) - uT * 1.4); pat = smoothstep(.0, .1, c) * smoothstep(.5, .35, c) * .7; }
    float urgent = smoothstep(.65, 1., u); urgent *= .75 + .25 * sin(uT * 30.);
    glow = rim * (1. + urgent * .6) + inner * .35 + fr * 1.1 + fill * (uM.y * (.6 + .8 * n) + pat * .16 + exp(front * 2.5) * .3) + (1. - fill) * .05;
    glow *= inside; hot = rim * .25 + fr * .4 + urgent * .15;
    shade = inside * (.16 + fill * .16 + line(edge - w, w * 2.4) * .25);
  } else if (style < 1.5) {
    float k = floor(R * 5.), seg = fract(ang / 6.2832 * k + uT * .12), dash = smoothstep(.0, .06, seg) * smoothstep(.72, .66, seg);
    float tick = line(edge - .32, .035) * step(.5, fract(ang / 6.2832 * k * .5 - uT * .08));
    glow = (line(edge - w, w * 1.3) * dash * 1.1 + tick * .6 + inner * (.3 + .3 * n)) * inside; hot = rim * .4; shade = inside * inner * .2;
  } else if (style < 2.5) {
    float fade = smoothstep(1., .55, t) * smoothstep(0., .12, t);
    float rays = .6 + .8 * texture2D(tNoise, vec2(ang * 1.7 + seed, t * .4 - uT * .15)).r;
    float front = (t - u) * len, fill = step(.01, u) * smoothstep(.05, -.05, front);
    glow = (inside * .2 * rays * fade + rim * .45 * smoothstep(1., .7, t) * inside + fill * .22 * inside + line(front, w) * step(.01, u) * .7 * inside);
    shade = inside * .08 * fade;
  } else if (style < 3.5) {
    float r2 = (t - (1. - u * .75)) * R;
    glow = (rim + line(r2, w * .7) * .8 + inner * .3 + u * .25 * (1. - t)) * inside; hot = rim * .4; shade = inside * (.15 + .3 * u * (1. - t));
  } else {
    float front = (t - u) * len;
    glow = (exp(-abs(front) * 5.) * 1.2 + step(front, 0.) * exp(front * 1.5) * .4 * (.5 + n2)) * (1. - u) * inside; hot = .6;
  }
  glow += halo * .18 * (style > 3.5 ? 0. : 1.);
  float a = uK.y * (1. - fogAmt(vW) * .6);
  vec3 c = mix(uC, vec3(1., .92, .8), sat(hot) * .4);
  gl_FragColor = vec4(c * glow * uM.z * uGain * a, sat(shade + glow * .5) * a);
}`;

export function createMarks(V, root) {
  const R = V.R, G = 10, pool = [], live = new Map(), bursts = [];
  const flat = new THREE.PlaneGeometry(2.3, 2.3), flatStrip = new THREE.PlaneGeometry(2.6, 1.15).translate(0, 0.5, 0);
  const U = { ...shared(R), uGain: { value: 1 }, uT: { value: 0 }, uM: { value: new THREE.Vector4(SHOW.markEdgeM, SHOW.markFill, SHOW.markGlow, 0) } };
  const frag = head(R) + FRAG;
  let used = 0, world = null;

  function take() {
    let m = pool[used];
    if (!m) {
      const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, ...BLEND, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { ...U, uC: { value: new THREE.Color() }, uS: { value: new THREE.Vector4() }, uK: { value: new THREE.Vector4() } } });
      m = new THREE.Mesh(flat, mat); m.renderOrder = 5; m.frustumCulled = false; m.userData.s3skip = true; m.userData.reactive = true; root.add(m); pool.push(m);
    }
    used++; m.visible = true; return m;
  }
  // A grid that follows the terrain under the mark.
  function drape(m, strip, x, y, z, yaw, sx, sz) {
    const key = strip ? 'gs' : 'gd';
    if (!m.userData[key]) { const g = strip ? new THREE.PlaneGeometry(2.6, 1.15, 4, G).translate(0, 0.5, 0) : new THREE.PlaneGeometry(2.3, 2.3, G, G); m.userData[key] = g; }
    const g = m.userData[key], P = g.attributes.position, c = Math.cos(yaw), s = Math.sin(yaw), base = world.terrain(x, z) ?? y;
    for (let i = 0; i < P.count; i++) {
      const lx = P.getX(i) * sx, lz = P.getY(i) * sz, h = world.terrain(x - lx * c + lz * s, z + lx * s + lz * c);
      P.setZ(i, h == null ? 0 : Math.max(-3, Math.min(3, h - base)));
    }
    P.needsUpdate = true; return g;
  }
  function put(shape, pos, yaw, sx, sz, col, u, arc, alpha, style, seed) {
    const m = take(), strip = shape === 2, Q = m.material.uniforms;
    m.geometry = world?.terrain ? drape(m, strip, pos[0], pos[1], pos[2], yaw, sx, sz) : strip ? flatStrip : flat;
    // Plane +Y lies along the heading.
    m.rotation.set(-Math.PI / 2, yaw + Math.PI, 0, 'YXZ');
    m.position.set(pos[0], pos[1] + SHOW.markLiftM, pos[2]); m.scale.set(sx, sz, 1);
    Q.uC.value.set(col); Q.uS.value.set(sx, sz, arc, shape); Q.uK.value.set(u, alpha, style, seed);
  }
  const STYLES = { warn: 0, zone: 1, sight: 2, drop: 3, burst: 4 };
  return {
    begin(g, dt) { used = 0; world = g.world; U.uT.value += dt; U.uGain.value = gainOf(R); for (const e of live.values()) e.on = false; },
    // key identifies a mark from frame to frame so it can ease in and out.
    add(key, shape, pos, yaw, sx, sz, col, u = 0, o = {}) {
      let e = live.get(key); if (!e) live.set(key, e = { k: 0, pos: [0, 0, 0], seed: (live.size * 0.37 + pos[0] * 0.13) % 1 });
      e.on = true; e.shape = shape; e.pos[0] = pos[0]; e.pos[1] = pos[1]; e.pos[2] = pos[2]; e.yaw = yaw; e.sx = sx; e.sz = sz; e.col = col; e.u = u; e.arc = o.arc ?? 3.2; e.alpha = o.alpha ?? 1; e.style = STYLES[o.style || 'warn'];
      e.burst = o.burst ?? e.style === 0;
    },
    burst(shape, pos, yaw, sx, sz, col, arc = 3.2) { if (bursts.length < 12) bursts.push({ shape, pos: [...pos], yaw, sx, sz, col, arc, t: 0 }); },
    end(dt) {
      for (const [key, e] of live) {
        if (e.on) e.k = Math.min(1, e.k + dt / SHOW.markInSec);
        else {
          if (e.burst && e.u > 0.8) { e.burst = false; this.burst(e.shape, e.pos, e.yaw, e.sx, e.sz, e.col, e.arc); }
          e.k -= dt / SHOW.markOutSec; if (e.k <= 0) { live.delete(key); continue; }
        }
        put(e.shape, e.pos, e.yaw, e.sx, e.sz, e.col, e.u, e.arc, e.alpha * e.k, e.style, e.seed);
      }
      for (let i = bursts.length - 1; i >= 0; i--) { const b = bursts[i]; b.t += dt / 0.35; if (b.t >= 1) { bursts.splice(i, 1); continue; } put(b.shape, b.pos, b.yaw, b.sx, b.sz, b.col, 1 - (1 - b.t) ** 2, b.arc, 0.8, 4, 0.5); }
      for (let i = used; i < pool.length; i++) pool[i].visible = false;
    },
    clear() { live.clear(); bursts.length = 0; for (const m of pool) m.visible = false; },
  };
}
