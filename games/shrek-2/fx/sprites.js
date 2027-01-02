// Pooled particles, simulated on the CPU and drawn as one sorted batch of instanced quads.
import * as THREE from '../vendor/three.module.min.js';
import { material } from './glsl.js';
import { GRID, CELL } from './cells.js';
import { FX_TUNE } from './tuning.js';

// How a quad is turned.
export const FACE = 0, STRETCH = 1, FLAT = 2, UPRIGHT = 3, TUMBLE = 4, AXIS = 5;
// How it is shaded.
export const GLOW = 0, SMOKE = 1, FIRE = 2, SOLID = 3, BUBBLE = 4, MARK = 5, TONGUE = 6, VEIL = 7, DUST = 8;

const STRIDE = 24;

const VERT = `
attribute vec4 iPos, iCol, iA, iB, iC, iD;
varying vec2 vUv, vQ; varying vec4 vCol; varying vec4 vS; varying vec4 vFog; varying vec3 vK; varying vec2 vL;
void main(){
  vec2 q = position.xy;
  float mode = mod(iA.z, 8.), style = floor(iA.z / 8. + .01);
  vec3 c = iPos.xyz; float size = iPos.w;
  vec3 toCam = cameraPosition - c; float dist = length(toCam); toCam /= max(dist, 1e-4);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), upv = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float cs = cos(iA.x), sn = sin(iA.x);
  vec2 r = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs);
  float aspect = iD.x, shade = 1.;
  vec3 w;
  // keep tiny sparks at least a pixel or so wide
  float px = dist * uCam.w * .0035, fadeK = 1.;
  if (size < px && mode < 1.5) { fadeK = max(size / px, .25); size = px; }
  // no single glow swallows the view
  if (style < .5 && mode < .5) size = min(size, dist * uCam.w * (iC.w < 0. ? 2.5 : ${FX_TUNE.maxCover.toFixed(2)}));
  if (mode < .5) {
    w = c + (right * r.x * aspect + upv * r.y) * size;
  } else if (mode < 1.5 || mode > 4.5) {
    float sp = length(iB.xyz); vec3 ax = sp > 1e-5 ? iB.xyz / sp : upv;
    vec3 sd = cross(ax, toCam); float sl = length(sd); sd = sl > 1e-4 ? sd / sl : right;
    float L = mode < 1.5 ? size + min(sp * iB.w, size * 14.) * sl : size;
    float W = mode < 1.5 ? size : size * aspect;
    w = c + sd * q.x * W + ax * (q.y * L - (mode < 1.5 ? (L - size) * .7 : 0.));
    r = q;
  } else if (mode < 2.5) {
    vec3 n = normalize(iB.xyz);
    vec3 t = normalize(cross(n, abs(n.y) < .95 ? vec3(0., 1., 0.) : vec3(1., 0., 0.))), b = cross(n, t);
    w = c + (t * r.x * aspect + b * r.y) * size;
  } else if (mode < 3.5) {
    vec3 sd = normalize(cross(vec3(0., 1., 0.), toCam) + vec3(1e-4, 0., 0.));
    w = c + sd * q.x * size * aspect + vec3(0., (q.y + iB.w) * size, 0.);
    r = q;
  } else {
    // tumbling flake
    float f = iB.x, k = cos(f);
    vec2 e = vec2(q.x * (.15 + .85 * abs(k)) * aspect, q.y);
    e = vec2(e.x * cs - e.y * sn, e.x * sn + e.y * cs);
    w = c + (right * e.x + upv * e.y) * size;
    shade = .65 + .5 * abs(sin(f + .6));
  }
  // pull toward the eye so a sprite centred on a body is not swallowed by it
  float pull = min(iD.y, dist * .6);
  // a veil keeps its outline on screen however near it is pulled
  if (style > 6.5 && style < 7.5) w = cameraPosition + (w - cameraPosition) * .35;
  else w += toCam * pull;
  vec4 mv = viewMatrix * vec4(w, 1.);
  gl_Position = projectionMatrix * mv;

  float cell = iA.y, g = ${GRID}.;
  vec2 cc = vec2(mod(cell, g), floor(cell / g + .01));
  vec2 t = q * .5 + .5; if (mod(iD.z, 2.) > .5) t.x = 1. - t.x; if (iD.z > 1.5) t.y = 1. - t.y;
  vUv = (cc + vec2(t.x, 1. - t.y)) / g;
  // patches of one veil share a pattern laid across the whole body
  if (style > 6.5 && style < 7.5) vUv = iB.xy + q * vec2(aspect, 1.) * iB.z;
  vQ = q;

  vec3 col = iCol.rgb;
  float lit = iC.x;
  // solid shapes keep more of their brightness than light does
  float gk = style > 2.5 && style < 5.5 ? uGain.x * ${(0.85 / FX_TUNE.glowGain).toFixed(3)} : uGain.x;
  if (lit > 0.) col = mix(col * gk, col * fxLight(c), lit); else col *= gk;
  vCol = vec4(col * shade, iCol.a * fadeK);
  // near the lens, large soft things thin out
  if ((style > .5 && style < 2.5) || (style > 5.5 && style < 6.5)) vCol.a *= smoothstep(size * .25, size * 1.3 + .2, dist);
  else if (mode < 1.5 && (style < 6.5 || style > 7.5)) vCol.a *= smoothstep(.05, .4 + size * .5, dist);
  vS = vec4(style, iA.w, iC.y, iC.w);
  vK = vec3(-mv.z, iC.z, iD.w);
  if (style > 6.5 && style < 7.5) vK.y = iB.w;
  vFog = s2FogAt(c);
  // where the key light falls on the quad
  vec3 L = mat3(viewMatrix) * s2SunDir;
  vL = vec2(L.x * cs + L.y * sn, -L.x * sn + L.y * cs);
}`;

const FRAG = `
varying vec2 vUv, vQ; varying vec4 vCol; varying vec4 vS; varying vec4 vFog; varying vec3 vK; varying vec2 vL;
void main(){
  vec3 t = texture2D(tAtlas, vUv).rgb;
  float style = vS.x, life = vS.y, add = vS.z, k = abs(vS.w);
  vec3 c = vCol.rgb; float a = t.r, px = fwidth(vQ.x), pu = fwidth(vUv.x);
  if (style < .5) {
    // light with a hot core
    float top = max(max(c.r, c.g), c.b);
    c = mix(c, vec3(top) * 1.15, clamp(t.b * k * .7, 0., 1.)) * (1. + t.b * k * .6);
  } else if (style < 1.5) {
    // smoke thins from its edges as it ages
    float e = k * life * .8;
    a = smoothstep(e, e + .5, t.r + .08) * (.7 + .3 * t.r);
    float side = dot(vQ, vL) * .3;
    c *= .55 + .85 * t.g + side * .6;
  } else if (style < 2.5) {
    float e = .12 + k * life;
    a = smoothstep(e, e + .35, t.r);
    float heat = clamp((t.g * .75 + t.b * .35 - .15) * (1.1 - life * .9), 0., 1.);
    float top = max(max(c.r, c.g), c.b); vec3 hue = c / max(top, 1e-3);
    // deep at the fringe, through the flame colour, to a pale core
    float warm = step(hue.b, hue.r);
    vec3 deep = mix(hue * hue, hue * hue * hue, warm) * top * .65, mid = mix(hue, hue * hue, .5 + .5 * warm) * top * 1.15, hot = mix(hue, vec3(1.), .5) * top * 1.8;
    c = mix(deep, mid, smoothstep(.15, .6, heat));
    c = mix(c, hot, smoothstep(.65, 1., heat));
  } else if (style < 3.5) {
    c = c * (.35 + 1.25 * t.g) + (c * .5 + .5 * uGain.x) * t.b * k;
  } else if (style < 4.5) {
    vec3 ir = fxRainbow(t.g * 1.2 + vK.z + life * .3);
    c = mix(c, (ir * .8 + .2) * max(max(c.r, c.g), c.b) * 1.6, .75) * (.8 + t.r * 1.2);
    a = clamp(t.r * 1.1 + t.b, 0., 1.);
    c += vec3(1., .97, 1.) * t.b * 3. * uGain.x;
  } else if (style < 5.5) {
    // marks on the ground
    c = c * (.5 + t.g) + c * t.b * k;
  } else if (style < 6.5) {
    // a living tongue of flame, licked upward by scrolling noise
    vec2 p = vec2(vQ.x, vQ.y * .5 + .5); float sd = vK.z * 7., tm = uTime * (1. + .4 * vK.z);
    float n1 = texture2D(tNoise, vec2(p.x * .25 + sd, p.y * .35 - tm * .7)).r;
    float n2 = texture2D(tNoise, vec2(p.x * .6 - sd + n1 * .2, p.y * .6 - tm * 1.3)).r;
    float n3 = texture2D(tNoise, vec2(p.x * .35 + sd * 1.7 + n1 * .1, p.y * .3 - tm * .9)).b;
    float x = p.x + ((n1 - .5) * .8 + (n2 - .5) * .35) * (.1 + p.y);
    float wid = (.55 + .25 * k) * sqrt(clamp(p.y * 6. + .1, 0., 1.)) * pow(max(1. - p.y, 0.), .75);
    float d = clamp(1. - abs(x) / max(wid, .01), -1., 1.);
    d = d * 1.3 + .2 - ((1. - n2) * .9 + (1. - n3) * .8) * (p.y * 1.5 + .1) - p.y * .3;
    a = smoothstep(.0, .5, d) * smoothstep(0., .12, p.y) * smoothstep(1., .8, abs(vQ.x));
    float heat = clamp(d * .75 - p.y * .5 + .1, 0., 1.);
    float top = max(max(c.r, c.g), c.b); vec3 hue = c / max(top, 1e-3);
    float warm = step(hue.b, hue.r);
    vec3 deep = mix(hue * hue, hue * hue * hue, warm) * top * .6, mid = mix(hue, hue * hue, .6 + .4 * warm) * top, hot = mix(hue, vec3(1.), .4) * top * 1.6;
    c = mix(deep, mid, smoothstep(.1, .6, heat));
    c = mix(c, hot, smoothstep(.7, 1., heat));
  } else if (style < 7.5) {
    // one patch of a veil of light: opaque at heart, torn into streaming tongues at the rim
    vec2 q = vQ, p = vUv; float sd = vK.z * 3., tm = uTime;
    float o = texture2D(tNoise, p * .7 + vec2(sd, -tm * .5)).r;
    float o2 = texture2D(tNoise, p * 1.6 + vec2(-sd - tm * .3, -tm * .8) + o * .3).g;
    // tongues stream outward from the middle of the body
    float pr = length(p); vec2 dir = p / max(pr, 1e-3);
    float ray = texture2D(tNoise, dir * .45 + vec2(sd, pr * .25 - tm * .7)).b;
    float r = length(q);
    float edge = (o - .46) * .5 + (o2 - .5) * .35 + (ray - .5) * .45;
    // life eats the veil away from its rim as it comes and goes
    float core = .55 - life * .75;
    a = 1. - smoothstep(core, core + .4, r + edge * smoothstep(core - .05, core + .2, r) + life * (o2 - .5) * .8);
    a *= 1. - smoothstep(.82, 1., r);
    // soft currents winding up through it
    vec2 s = vec2(p.x * .7 - tm * .6 + o * .5 + sd, p.y * .9 + p.x * .3 - tm * .4 + o2 * .2);
    float n = texture2D(tNoise, s).r;
    float fib = texture2D(tNoise, vec2(p.x * 1.1 + o * .6 + sd, p.y * .5 - tm * 1.1 + n * .3)).b;
    float top = max(max(c.r, c.g), c.b);
    vec2 hp = p * vec2(1.8, 1.1);
    float heart = exp(-dot(hp, hp) * 4.);
    float cur = smoothstep(.5, 1.3, n * .7 + fib * .5 + o2 * .3);
    vec2 g = vec2(p.x - tm * .5, p.y - tm * .25 + p.x * .3) * 24. + sd * 20.;
    float gp = pu * 24.;
    float sp = fxSpecks(g, .3 + .4 * cur + .3 * heart, gp) * (1. - smoothstep(.4, 1., gp));
    vec3 hot = mix(c, vec3(top), .55);
    c = c * (.8 + .4 * n + .2 * o2) + mix(c, hot, .5) * cur * .8 * k + hot * heart * (.8 + .6 * n) * k + mix(c, vec3(top), .6) * sp * 1.2;
  } else {
    // a cloud of fine glitter, each speck twinkling on its own
    float r = length(vQ), N = 5. + 5. * k;
    float n = texture2D(tNoise, vQ * .4 + vK.z * 5.).r;
    float keep = clamp(smoothstep(1., .2, r) * (.35 + n * .9), 0., .8);
    vec2 g = vQ * N + vK.z * 91.;
    float far = smoothstep(.3, .9, px * N);
    float sp = fxSpecks(g, keep, px * N) * (1. - far);
    a = sp + keep * keep * (.06 + far * .35);
    float top = max(max(c.r, c.g), c.b);
    c = mix(c, vec3(top) * 1.2, clamp(sp - .4, 0., 1.) * .5);
  }
  a *= vCol.a;
#ifdef FX_SOFT
  float gap = s2SceneDepth() - vK.x;
  a *= vK.y > 0. ? clamp(gap / vK.y, 0., 1.) : step(style > 4.5 && style < 5.5 ? -.08 : 0., gap);
#endif
  if (a < .003) discard;
  gl_FragColor = fxOut(c, a, add, vFog);
}`;

class P {
  constructor() { this.reset(); }
  reset() {
    this.x = this.y = this.z = this.vx = this.vy = this.vz = 0;
    this.age = 0; this.life = 1; this.s0 = this.s1 = 0.1; this.grow = 1;
    this.r = this.g = this.b = 1; this.r1 = this.g1 = this.b1 = -1; this.a = 1;
    this.fin = 0.1; this.fout = 0.5; this.rot = 0; this.spin = 0;
    this.cell = 0; this.mode = FACE; this.style = GLOW;
    this.ax = 0; this.ay = 1; this.az = 0; this.str = 0;
    this.lit = 0; this.add = 1; this.soft = 0; this.k = 0.5; this.aspect = 1; this.push = 0; this.flip = 0; this.seed = 0;
    this.grav = 0; this.drag = 0; this.wind = 0; this.turb = 0; this.twinkle = 0;
    this.floor = -1e9; this.bounce = 0; this.land = 0;
    this.orbit = 0; this.ox = this.oy = this.oz = 0; this.pull = 0; this.pull3 = false;
    this.follow = null; this.carry = null; this.cx = this.cy = this.cz = 0; this.fast = false; this.pop = 0; this.onEnd = null; this.flut = 0;
    return this;
  }
  at(p) { this.x = p[0]; this.y = p[1]; this.z = p[2]; return this; }
  vel(v, k = 1) { this.vx = v[0] * k; this.vy = v[1] * k; this.vz = v[2] * k; return this; }
  col(c, k = 1) { this.r = c[0] * k; this.g = c[1] * k; this.b = c[2] * k; return this; }
  to(c, k = 1) { this.r1 = c[0] * k; this.g1 = c[1] * k; this.b1 = c[2] * k; return this; }
  size(a, b = a, grow = 1) { this.s0 = a; this.s1 = b; this.grow = grow; return this; }
  fade(i, o) { this.fin = i; this.fout = o; return this; }
  // Swirl about a centre. With `follow`, the centre rides on that live array.
  around(c, orbit, pull = 0, follow = null) { this.ox = c[0]; this.oy = c[1]; this.oz = c[2]; this.orbit = orbit; this.pull = pull; this.follow = follow; return this; }
  // Moves with a live point; a fourth value is its heading, and the particle turns with it.
  ride(c) { this.carry = c; this.cx = c[0]; this.cy = c[1]; this.cz = c[2]; this.ch = c[3] || 0; return this; }
  axis(v, s = 0) { this.ax = v[0]; this.ay = v[1]; this.az = v[2]; this.str = s; return this; }
}

export class Sprites {
  constructor(R, U, tier) {
    this.R = R; this.U = U; this.cap = tier.sprites; this.tier = tier;
    this.live = []; this.free = []; this.now = []; this.nNow = 0;
    this.data = new Float32Array(this.cap * STRIDE);
    this.order = new Uint32Array(this.cap); this.depth = new Float32Array(this.cap);
    this.time = 0; this.wind = [0, 0]; this.fast = false;
    const g = this.geo = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, STRIDE, 1).setUsage(THREE.DynamicDrawUsage);
    ['iPos', 'iCol', 'iA', 'iB', 'iC', 'iD'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, material(R, U, tier, { vert: VERT, frag: FRAG }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 20; this.mesh.name = 'fx:sprites'; this.mesh.userData.gfx = true;
    this.sink = new P();
  }
  get count() { return this.live.length; }
  get load() { return this.live.length / this.cap; }

  // A fresh particle that lives `life` seconds. When the pool is full a throwaway one comes back.
  emit(cell, life = 1) {
    if (this.live.length >= this.cap * 0.85) return this.sink.reset();
    const p = this.free.pop() || new P();
    p.reset(); p.cell = cell; p.life = Math.max(life, 0.02); p.fast = this.fast; p.seed = (this.serial = ((this.serial || 0) + 0.618034) % 1);
    this.live.push(p); return p;
  }
  // A sprite shown for this frame only.
  draw(cell) {
    if (this.nNow >= this.cap * 0.15 + (this.cap * 0.85 - this.live.length)) return this.sink.reset();
    const p = (this.now[this.nNow] ||= new P()).reset(); this.nNow++;
    p.cell = cell; p.fin = 0; p.fout = 0; p.life = 1; return p;
  }

  step(dt, fdt) {
    const L = this.live, [wx, wz] = this.wind; this.time += dt;
    let n = 0; const ended = this.ended ||= [];
    for (let i = 0; i < L.length; i++) {
      const p = L[i], d = p.fast ? fdt : dt;
      p.age += d;
      if (p.age < 0) { L[n++] = p; continue; }
      if (p.age >= p.life) { if (p.onEnd) ended.push(p); else this.free.push(p); continue; }
      if (d > 0) {
        if (p.drag) { const k = Math.exp(-p.drag * d); p.vx *= k; p.vy *= k; p.vz *= k; }
        p.vy -= p.grav * d;
        if (p.carry) {
          const c = p.carry; p.x += c[0] - p.cx; p.y += c[1] - p.cy; p.z += c[2] - p.cz; p.cx = c[0]; p.cy = c[1]; p.cz = c[2];
          if (c[3] !== undefined && c[3] !== p.ch) {
            const a = c[3] - p.ch, co = Math.cos(a), si = Math.sin(a), rx = p.x - c[0], rz = p.z - c[2], vx = p.vx; p.ch = c[3];
            p.x = c[0] + rx * co + rz * si; p.z = c[2] - rx * si + rz * co; p.vx = vx * co + p.vz * si; p.vz = -vx * si + p.vz * co;
          }
        }
        if (p.orbit || p.pull) {
          let cx = p.ox, cy = p.oy, cz = p.oz;
          if (p.follow) { cx += p.follow[0]; cy += p.follow[1]; cz += p.follow[2]; }
          const rx = p.x - cx, rz = p.z - cz;
          if (p.orbit) { const a = p.orbit * d, c = Math.cos(a), s = Math.sin(a); p.x = cx + rx * c - rz * s; p.z = cz + rx * s + rz * c; const vx = p.vx; p.vx = vx * c - p.vz * s; p.vz = vx * s + p.vz * c; }
          if (p.pull) { p.vx -= rx * p.pull * d; p.vz -= rz * p.pull * d; if (p.pull3) p.vy -= (p.y - cy) * p.pull * d; }
        }
        let tx = 0, ty = 0, tz = 0;
        if (p.turb) { const t = this.time * 1.7 + p.seed * 40; tx = Math.sin(t + p.y * 1.3) * p.turb; ty = Math.sin(t * 1.3 + p.x * 1.1) * p.turb * 0.5; tz = Math.cos(t * 0.9 + p.z * 1.2) * p.turb; }
        if (p.flut) { p.ax += p.flut * d; tx += Math.sin(p.ax * 0.5 + p.seed * 9) * p.str; tz += Math.cos(p.ax * 0.37 + p.seed * 5) * p.str; }
        p.x += (p.vx + tx + wx * p.wind) * d; p.y += (p.vy + ty) * d; p.z += (p.vz + tz + wz * p.wind) * d;
        p.rot += p.spin * d;
        if (p.y < p.floor) {
          p.y = p.floor;
          if (p.land === 1) { p.age = p.life; }
          else if (p.land === 2) { p.vx = p.vy = p.vz = p.grav = p.spin = p.flut = p.turb = p.wind = 0; p.mode = FLAT; p.ax = 0; p.ay = 1; p.az = 0; p.y += 0.01 + p.seed * 0.01; p.floor = -1e9; p.life = Math.min(p.life, p.age + 1.5); }
          else { p.vy = -p.vy * p.bounce; p.vx *= 0.6; p.vz *= 0.6; p.spin *= 0.5; if (p.vy < 0.3) { p.vy = 0; p.grav = 0; p.vx = p.vz = p.spin = 0; } }
        }
      }
      L[n++] = p;
    }
    L.length = n;
    for (const p of ended) { const f = p.onEnd; p.onEnd = null; if (this.guard) this.guard(() => f(p)); else f(p); this.free.push(p); }
    ended.length = 0;
  }

  write(p, o) {
    const D = this.data, t = p.age / p.life;
    let a = p.a;
    if (p.fin > 0 && t < p.fin) a *= t / p.fin;
    if (p.fout > 0 && t > 1 - p.fout) a *= (1 - t) / p.fout;
    if (p.twinkle) { const w = 0.5 + 0.5 * Math.sin(this.time * p.twinkle + p.seed * 60); a *= 0.25 + 0.75 * w * w; }
    const g = p.grow === 1 ? t : p.grow === 2 ? 1 - (1 - t) * (1 - t) : p.grow === 3 ? 1 - (1 - t) ** 4 : p.grow === 4 ? 1 - (1 - Math.min(1, p.age / 0.18)) ** 3 : t * t;
    let s = p.s0 + (p.s1 - p.s0) * g;
    if (p.pop) { const u = Math.min(1, p.age / p.pop) - 1; s *= 1 + 2.7 * u * u * u + 1.7 * u * u; if (p.fout > 0 && t > 1 - p.fout) s *= 0.4 + 0.6 * (1 - t) / p.fout; }
    D[o] = p.x; D[o + 1] = p.y; D[o + 2] = p.z; D[o + 3] = s;
    if (p.r1 >= 0) { D[o + 4] = p.r + (p.r1 - p.r) * t; D[o + 5] = p.g + (p.g1 - p.g) * t; D[o + 6] = p.b + (p.b1 - p.b) * t; }
    else { D[o + 4] = p.r; D[o + 5] = p.g; D[o + 6] = p.b; }
    D[o + 7] = a;
    D[o + 8] = p.rot; D[o + 9] = p.cell; D[o + 10] = p.mode + p.style * 8; D[o + 11] = t;
    if (p.mode === STRETCH) { D[o + 12] = p.vx; D[o + 13] = p.vy; D[o + 14] = p.vz; } else { D[o + 12] = p.ax; D[o + 13] = p.ay; D[o + 14] = p.az; }
    D[o + 15] = p.str;
    D[o + 16] = p.lit; D[o + 17] = p.add; D[o + 18] = p.soft; D[o + 19] = p.k;
    D[o + 20] = p.aspect; D[o + 21] = p.push; D[o + 22] = p.flip; D[o + 23] = p.seed;
  }

  flush(cam) {
    const L = this.live, all = this.all ||= [];
    let n = 0;
    for (let i = 0; i < L.length; i++) if (L[i].age >= 0) all[n++] = L[i];
    for (let i = 0; i < this.nNow && n < this.cap; i++) all[n++] = this.now[i];
    all.length = n; this.nNow = 0;
    if (this.tier.sort && n > 1) {
      const e = cam.matrixWorld.elements, fx = -e[8], fy = -e[9], fz = -e[10], cx = e[12], cy = e[13], cz = e[14], Z = this.depth;
      const ord = this.order.subarray(0, n);
      // ground marks first, then back to front
      for (let i = 0; i < n; i++) { const p = all[i]; Z[i] = (p.x - cx) * fx + (p.y - cy) * fy + (p.z - cz) * fz - p.push + (p.style === MARK ? 1e4 : 0); ord[i] = i; }
      ord.sort((a, b) => Z[b] - Z[a]);
      for (let i = 0; i < n; i++) this.write(all[ord[i]], i * STRIDE);
    } else for (let i = 0; i < n; i++) this.write(all[i], i * STRIDE);
    this.geo.instanceCount = n; this.mesh.visible = n > 0;
    if (n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, n * STRIDE); this.buf.needsUpdate = true; }
    this.drawn = n;
  }

  clear() { for (const p of this.live) { p.onEnd = null; this.free.push(p); } this.live.length = 0; this.nNow = 0; }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.mesh.material.dispose(); }
}
export { CELL };
