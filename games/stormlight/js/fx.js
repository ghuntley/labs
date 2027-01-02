// Particles, shockwaves, telegraphs, lightning and weather.
import * as THREE from './three.js';
import { lib, surface } from './models.js';
import { rng } from '../core/util.js';
import { ENV, sim, loadSim, simMaterial, Flames, Debris, Weather } from './fx-sim.js';

const R = rng(1234);
const rnd = (a = 0, b = 1) => a + (b - a) * R();

// What a particle looks like.
const GLOW = 0, STREAK = 1, FLAME = 2, WISP = 3, FLARE = 4, PUFF = 5, CHIP = 6, BLAST = 7, HAZE = 8;
const STRIDE = 20;

const P_VERT = `attribute vec4 iP, iC, iA, iM; varying vec4 vC; varying vec2 vQ; varying vec4 vM; varying float vK; uniform float uPx;
void main(){
  vC = iC; vQ = position.xy; vM = iM; vK = iA.w;
  vec4 mv = viewMatrix*vec4(iP.xyz, 1.0); float d = max(-mv.z, 0.05), s = iP.w*0.5;
  // nothing thinner than a pixel or so; what is too small fades instead of flickering
  float least = d*uPx*1.2; if (s < least) { vC.a *= s/least; s = least; }
  vec2 o;
  if (dot(iA.xyz, iA.xyz) > 1e-8) {
    vec3 ax = mat3(viewMatrix)*iA.xyz; float L = length(ax.xy); vec2 dir = L > 1e-5 ? ax.xy/L : vec2(0.0, 1.0);
    o = vec2(dir.y, -dir.x)*position.x*s + dir*position.y*(s + L*0.5);
  } else { float c = cos(iM.z), n = sin(iM.z); o = vec2(c*position.x - n*position.y, n*position.x + c*position.y)*s; }
  mv.xy += o;
  // fade out before reaching the lens
  vC.a *= smoothstep(0.3 + s*0.5, 1.2 + s*2.0, d);
  gl_Position = projectionMatrix*mv;
}`;
const P_HEAD = `uniform sampler2D tN; uniform vec3 uAmb, uKey; varying vec4 vC; varying vec2 vQ; varying vec4 vM; varying float vK;
float nz(vec2 p){ return texture2D(tN, p).r*0.55 + texture2D(tN, p*2.3 + 0.37).g*0.3 + texture2D(tN, p*5.1 + 0.71).b*0.15; }
`;
// Light is added; flame also veils what lies behind it so that it reads in daylight.
const P_LIGHT = `${P_HEAD}
void main(){
  vec2 q = vQ; float r = length(q), seed = vM.x, t = vM.y; vec3 c = vC.rgb; float a = 0.0, veil = 0.0;
  if (vK < 0.5) { float f = max(1.0 - r, 0.0); a = f*f*f*0.8 + exp(-r*r*18.0)*0.9; c = mix(c, vec3(max(c.r, max(c.g, c.b))), exp(-r*r*30.0)*0.5); }
  else if (vK < 1.5) { float w = exp(-q.x*q.x*6.0)*smoothstep(1.0, 0.6, abs(q.x)); a = w*smoothstep(-1.0, 0.7, q.y)*smoothstep(1.0, 0.75, q.y); }
  else if (vK < 2.5) {
    vec2 p = q*vec2(0.32, 0.22) + vec2(seed*7.0, seed*3.0 - t*0.5);
    float n = nz(p), n2 = texture2D(tN, p*1.7 + n*0.4).g;
    vec2 w = q + (vec2(n, n2) - 0.5)*0.9;
    float body = 1.0 - length(w*vec2(1.15 + 0.5*max(q.y, 0.0), 1.0));
    float heat = clamp(body*1.5 - t*0.9 + (n - 0.5)*1.6, 0.0, 1.0)*smoothstep(1.0, 0.75, r);
    a = smoothstep(0.05, 0.5, heat);
    // white-hot at the heart, cooling through the flame's own colour to embers
    float top = max(c.r, max(c.g, c.b));
    c = mix(c*c/max(top, 1e-3)*0.45, c, smoothstep(0.15, 0.65, heat)); c = mix(c, mix(c, vec3(top), 0.3)*1.2, smoothstep(0.8, 1.0, heat));
    veil = a*0.5;
  }
  else if (vK < 3.5) { float n = nz(q*0.3 + vec2(seed*5.0, seed*9.0 - t*0.25)); float f = max(1.0 - r, 0.0); a = f*f*smoothstep(0.3, 0.75, n + f*0.25 - t*0.15)*1.4; }
  else { float ang = atan(q.y, q.x); float rays = pow(abs(cos(ang*3.0 + seed*6.0)), 24.0) + 0.6*pow(abs(cos(ang*5.0 - seed*9.0)), 40.0);
    a = exp(-r*r*22.0)*1.5 + rays*max(1.0 - r, 0.0)*0.7 + pow(max(1.0 - r, 0.0), 3.0)*0.35; }
  a *= vC.a; gl_FragColor = vec4(c*a, veil*vC.a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const P_SMOKE = `${P_HEAD}
void main(){
  vec2 q = vQ; float r = length(q), seed = vM.x, t = vM.y;
  if (vK > 5.5) { float e = max(abs(q.x)*1.2, abs(q.y + q.x*0.4)); if (e > 0.8) discard; gl_FragColor = vec4(vC.rgb*(uAmb + uKey*(0.5 + 0.5*q.y)), vC.a); }
  else {
    vec2 p = q*0.28 + vec2(seed*7.0, seed*13.0 + t*0.08);
    float n = nz(p), n2 = nz(p + vec2(0.05, 0.07));
    float f = clamp(1.0 - r, 0.0, 1.0);
    float den = smoothstep(0.0, 0.55, f*1.3 + (n - 0.5)*1.5 - t*0.55 - 0.1)*smoothstep(1.0, 0.7, r);
    // lit from above, with the billows shading one another
    float lit = clamp(0.5 + 0.4*(q.y*cos(vM.z) + q.x*sin(vM.z)) + (n - n2)*5.0, 0.0, 1.0);
    gl_FragColor = vec4(vC.rgb*(uAmb + uKey*lit), den*vC.a);
  }
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const AIR = { tN: { value: null }, uAmb: { value: new THREE.Color(0.6, 0.6, 0.6) }, uKey: { value: new THREE.Color(0.8, 0.8, 0.8) }, uPx: { value: 0.001 } };

/** A pool of camera-facing particles drawn in one call. */
class Pool {
  constructor(max, additive) {
    this.max = max; this.n = 0; this.d = new Float32Array(max * STRIDE);
    const g = this.g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(max * 16), 16).setUsage(THREE.DynamicDrawUsage);
    ['iP', 'iC', 'iA', 'iM'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    g.instanceCount = 0; AIR.tN.value = lib.noise;
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: AIR, vertexShader: P_VERT, fragmentShader: additive ? P_LIGHT : P_SMOKE,
      ...(additive ? { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } : {}) });
    this.mesh = new THREE.Mesh(g, this.m); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 6 : 5; this.def = additive ? GLOW : PUFF;
  }
  // x y z vx vy vz age life s0 s1 r g b a drag grav kind stretch seed spin
  /** `stretch` draws the particle out along its motion, in seconds of travel. */
  add(x, y, z, vx, vy, vz, life, s0, s1, c, k = 1, a = 1, drag = 0, grav = 0, kind = this.def, stretch = 0) {
    if (this.n >= this.max) return; const o = this.n++ * STRIDE, d = this.d;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz; d[o + 6] = 0; d[o + 7] = life; d[o + 8] = s0; d[o + 9] = s1;
    d[o + 10] = c.r * k; d[o + 11] = c.g * k; d[o + 12] = c.b * k; d[o + 13] = a; d[o + 14] = drag; d[o + 15] = grav;
    d[o + 16] = kind; d[o + 17] = stretch; d[o + 18] = R(); d[o + 19] = kind === PUFF || kind === WISP || kind === HAZE ? rnd(-0.6, 0.6) : kind === CHIP ? rnd(-12, 12) : 0;
  }
  use(on) { if (!!this.sim === on) return; if (on) this.simM ||= simMaterial(this.def === GLOW); this.sim = on; this.mesh.material = on ? this.simM : this.m; }
  /** Holds back the particle just added. */
  delay(s) { if (this.n) this.d[(this.n - 1) * STRIDE + 6] = -s; }
  update(dt) {
    const d = this.d, b = this.buf.array; let i = 0;
    while (i < this.n) {
      const o = i * STRIDE; d[o + 6] += dt;
      if (d[o + 6] < 0) { b.fill(0, i * 16, i * 16 + 16); i++; continue; }
      if (d[o + 6] >= d[o + 7]) { this.n--; d.copyWithin(o, this.n * STRIDE, this.n * STRIDE + STRIDE); continue; }
      const t = d[o + 6] / d[o + 7], k = Math.exp(-d[o + 14] * dt), kind = d[o + 16], st = d[o + 17], seed = d[o + 18];
      d[o + 3] *= k; d[o + 4] = d[o + 4] * k - d[o + 15] * dt; d[o + 5] *= k;
      if (kind === WISP || (kind === GLOW && d[o + 7] > 0.9)) { const w = d[o + 6] * 3 + seed * 40; d[o + 3] += Math.sin(w) * dt * 1.2; d[o + 5] += Math.cos(w * 0.8) * dt * 1.2; }
      d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt;
      if (d[o + 15] > 0 && d[o + 1] < 0.03) { d[o + 1] = 0.03; d[o + 4] *= -0.3; d[o + 3] *= 0.6; d[o + 5] *= 0.6; }
      const j = i * 16, grow = kind === PUFF || kind === FLAME || kind >= BLAST ? 1 - (1 - t) * (1 - t) : t;
      b[j] = d[o]; b[j + 1] = d[o + 1]; b[j + 2] = d[o + 2]; b[j + 3] = d[o + 8] + (d[o + 9] - d[o + 8]) * grow;
      b[j + 4] = d[o + 10]; b[j + 5] = d[o + 11]; b[j + 6] = d[o + 12];
      const fade = kind === BLAST ? Math.min(1, t * 20) * Math.min(1, (1 - t) * 4) : kind === HAZE ? Math.min(1, t * 5) * (1 - t) : kind === FLAME ? Math.min(1, t * 8) * (1 - t * t) : kind === CHIP ? Math.min(1, (1 - t) * 5) : kind === PUFF ? Math.min(1, t * 6) * (1 - t) : kind === FLARE ? 1 - t : Math.min(1, t * 12) * (1 - t) * (1 - t * 0.3);
      b[j + 7] = d[o + 13] * fade;
      b[j + 8] = d[o + 3] * st; b[j + 9] = d[o + 4] * st; b[j + 10] = d[o + 5] * st; b[j + 11] = kind;
      b[j + 12] = seed; b[j + 13] = t; b[j + 14] = this.sim && kind !== CHIP ? (seed - 0.5) * (kind === BLAST ? 0.8 : 1.6) + d[o + 19] * d[o + 6] * 0.4 : seed * 6.283 + d[o + 19] * d[o + 6]; b[j + 15] = 0; i++;
    }
    this.g.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (this.n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * 16); this.buf.needsUpdate = true; }
  }
}

const VS = 'varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalMatrix*normal; vV = -mv.xyz; gl_Position = projectionMatrix*mv; }';
const TAIL = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const shader = (frag, u = {}, blend = THREE.AdditiveBlending) => new THREE.ShaderMaterial({ vertexShader: VS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: blend,
  uniforms: { uC: { value: new THREE.Color(1, 1, 1) }, uT: { value: 0 }, uA: { value: 1 }, uTime: lib.time, tN: { value: lib.noise }, ...u },
  fragmentShader: `uniform vec3 uC; uniform float uT, uA, uTime; uniform sampler2D tN; varying vec2 vUv; varying vec3 vN, vV; void main(){ vec2 q = vUv*2.0-1.0; float r = length(q); ${frag} ${TAIL} }` });

const FRAG = {
  // a shockwave: a bright leading edge trailing streaks
  ring: `if (r > 1.0) discard; float ang = atan(q.y, q.x)/6.2832; float n = texture2D(tN, vec2(ang*3.0, r*0.4 - uT*0.6)).r, s = texture2D(tN, vec2(ang*8.0, 0.3)).g;
    float e = smoothstep(0.68, 0.96, r)*smoothstep(1.0, 0.96, r); e *= e;
    float core = smoothstep(0.04, 0.0, abs(r - 0.95));
    gl_FragColor = vec4(uC*(e*(0.5 + 1.6*n)*(0.5 + s) + core*1.2 + smoothstep(1.0, 0.2, r)*0.12*n)*uA, 1.0);`,
  // telegraph: outline, filling core and hatching so it reads without colour
  zone: `if (r > 1.0) discard; float edge = smoothstep(0.93, 0.95, r); float fill = step(r, uT); float rim = smoothstep(0.06, 0.0, abs(r-uT));
    float hatch = step(0.5, fract((q.x+q.y)*5.0+uTime*1.5))*0.12; float a = edge*0.95 + fill*(0.18+hatch) + rim*0.6 + 0.06;
    gl_FragColor = vec4(uC*(1.2+edge), a*uA);`,
  // a watcher's sight, cut short by cover. uv.x runs across the fan, uv.y out to where sight ends
  sight: `float across = min(vUv.x, 1.0 - vUv.x), out_ = vUv.y; float edge = max(smoothstep(0.95, 0.985, out_), smoothstep(0.025, 0.0, across));
    float sweep = smoothstep(0.08, 0.0, abs(fract(out_ * 1.5 - uTime * 0.6) - 0.5)) * 0.08;
    gl_FragColor = vec4(uC * 0.8, ((0.16 + sweep) * (1.0 - out_ * 0.5) + edge * 0.45) * uA);`,
  // chevrons running along the way ahead
  trail: `vec2 c = vec2(q.x, q.y); float v = fract((c.y * 0.5 + abs(c.x) * 0.45) * 1.5 + uTime * 1.2); float a = smoothstep(0.0, 0.08, v) * smoothstep(0.42, 0.3, v) * smoothstep(1.0, 0.7, abs(c.x)) * smoothstep(1.0, 0.6, abs(c.y));
    gl_FragColor = vec4(uC * a * uA * 1.4, 1.0);`,
  glyph: `float ang = atan(q.y,q.x)+uTime*0.6; float a = smoothstep(0.03,0.0,abs(r-0.95)) + smoothstep(0.02,0.0,abs(r-0.78))*step(0.4, fract(ang*1.9099));
    a += smoothstep(0.04,0.0,abs(r-0.5-0.12*sin(ang*5.0)))*0.8 + smoothstep(1.0,0.0,r)*0.18; if (r>1.0) discard; gl_FragColor = vec4(uC*a*uA*1.6, 1.0);`,
  // a sigil of fine concentric lines and tick marks, sized to stay crisp at any radius
  sigil: `if (r > 1.0) discard; float ang = atan(q.y, q.x)/6.2832 + 0.5, w = uT > 0.0 ? uT : 0.012;
    float ln = 0.0; ln += smoothstep(w, 0.0, abs(r - 0.97)); ln += smoothstep(w*0.7, 0.0, abs(r - 0.86)); ln += smoothstep(w*0.7, 0.0, abs(r - 0.55)); ln += smoothstep(w*0.6, 0.0, abs(r - 0.3));
    float t1 = fract(ang*48.0 + uTime*0.3); ln += step(0.88, r)*step(r, 0.95)*smoothstep(0.12, 0.0, abs(t1 - 0.5))*0.8;
    float t2 = fract(ang*10.0 - uTime*0.05), rr = (r - 0.57)/0.27; float cell = floor(ang*10.0 - uTime*0.05);
    float sym = smoothstep(0.05, 0.0, abs(abs(t2 - 0.5)*2.0 - (0.7 - rr*0.6))) + smoothstep(0.04, 0.0, abs(t2 - 0.5))*step(0.5, fract(cell*0.5));
    ln += sym*step(0.1, rr)*step(rr, 0.9)*0.8;
    float sp = abs(fract(ang*10.0 + 0.5) - 0.5)*r*0.63; ln += smoothstep(w*0.6, 0.0, sp)*step(0.3, r)*step(r, 0.55)*0.6;
    float n = texture2D(tN, q*0.8 + uTime*0.05).r;
    gl_FragColor = vec4(uC*(min(ln, 1.5)*1.4 + 0.1*n*(1.0 - r*0.5))*uA, 1.0);`,
  // a column of light, thickest through its middle, with threads rising in it
  pillar: `float face = abs(dot(normalize(vN), normalize(vV))); face = face*face;
    float n = texture2D(tN, vec2(vUv.x*3.0, vUv.y*0.5 - uTime*0.35)).r, th = texture2D(tN, vec2(vUv.x*9.0, vUv.y*0.12 - uTime*0.6)).g;
    float a = pow(clamp(1.0-vUv.y, 0.0, 1.0), 2.2)*smoothstep(0.0,0.04,vUv.y)*face*(0.25 + 0.7*n + 1.3*smoothstep(0.55, 0.8, th));
    a *= smoothstep(0.5, 4.0, length(vV));
    gl_FragColor = vec4(uC*a*uA*1.3, 1.0);`,
  // the wake of a blade
  arc: `float n = texture2D(tN, vec2(vUv.x*0.8 - uT*0.5, vUv.y*0.25)).r, s = texture2D(tN, vec2(vUv.x*0.3, vUv.y*1.5)).g;
    float back = uT - vUv.x; float h = smoothstep(0.75, 0.0, back)*smoothstep(-0.04, 0.02, back);
    float edge = mix(0.85, 0.2, h); float a = smoothstep(edge, 0.93, vUv.y)*smoothstep(1.0, 0.94, vUv.y);
    float core = smoothstep(0.08, 0.0, abs(vUv.y - 0.9))*h;
    gl_FragColor = vec4((uC*a*h*(0.5 + n)*(0.6 + 0.8*s)*1.6 + (uC + 0.6)*core*1.2)*uA, 1.0);`,
  beam: `float a = max(1.0-abs(q.y), 0.0); float n = texture2D(tN, vec2(vUv.x*3.0-uTime*3.0, vUv.y*0.5)).r; float ends = smoothstep(0.0, 0.08, vUv.x)*smoothstep(1.0, 0.94, vUv.x);
    gl_FragColor = vec4((uC*a*a*(0.5+n)*2.2 + (uC + 0.5)*pow(a, 8.0)*1.5)*ends*uA, 1.0);`,
  scorch: `float n = texture2D(tN, vUv*1.3).r; float a = smoothstep(1.0, 0.2, r+(n-0.5)*0.6); gl_FragColor = vec4(uC, a*uA);`,
  glow: 'float a = max(1.0-r,0.0); gl_FragColor = vec4(uC*a*a*uA, 1.0);',
  // a living light: hot heart, soft halo and slow turning filaments
  orb: `float ang = atan(q.y, q.x); float n = texture2D(tN, vec2(ang/3.1416 + uTime*0.05 + r*0.6, r*0.5 - uTime*0.12)).r, m = texture2D(tN, vec2(-ang/3.1416*2.0 - uTime*0.04, r*0.7 - uTime*0.2)).g;
    float f = max(1.0 - r, 0.0); float heart = exp(-r*r*160.0), halo = pow(f, 3.0)*0.7 + exp(-r*r*20.0)*0.6;
    float fil = smoothstep(0.5, 0.8, n*0.6 + m*0.5)*f*f*1.2;
    gl_FragColor = vec4((uC*(halo + fil)*0.8 + mix(uC, vec3(1.0), 0.6)*heart*3.0)*uA, 1.0);`,
  // the Stormfather: a wheeling mass of cloud lit from within
  tempest: `if (r > 1.0) discard; float ang = atan(q.y, q.x); float sw = ang/6.2832 + r*0.35 - uTime*0.02;
    float n = texture2D(tN, vec2(sw*2.0, r*0.6 - uTime*0.03)).r*0.6 + texture2D(tN, vec2(sw*5.0 + 0.3, r*1.4 - uTime*0.05)).g*0.4;
    float n2 = texture2D(tN, q*0.7 + vec2(uTime*0.02, n*0.5)).r;
    float den = smoothstep(1.0, 0.35, r + (n - 0.5)*0.9)*smoothstep(1.0, 0.8, r);
    float fl = pow(max(sin(uTime*1.7)*sin(uTime*2.9 + 1.0), 0.0), 6.0)*3.0;
    float core = exp(-r*r*10.0)*(0.5 + fl);
    vec3 c = uC*(0.05 + core*(0.4 + n2*1.4) + smoothstep(0.5, 0.75, n2)*0.25*(1.0 - r) + pow(max(1.0 - abs(r - 0.6 + (n - 0.5)*0.6)*4.0, 0.0), 2.0)*0.15);
    c += (uC + 0.5)*exp(-r*r*60.0)*0.8;
    gl_FragColor = vec4(c*den*uA, den*0.85*uA);`,
  // a great spren's presence: slow rings of light around a calm heart
  presence: `if (r > 1.0) discard; float ang = atan(q.y, q.x)/6.2832; float f = 1.0 - r;
    float n = texture2D(tN, vec2(ang*3.0 + uTime*0.02, r*0.8 - uTime*0.06)).r, m = texture2D(tN, vec2(-ang*4.0 - uTime*0.03, r*0.5 - uTime*0.04)).g;
    float rings = smoothstep(0.03, 0.0, abs(r - 0.42))*step(0.3, fract(ang*12.0 + uTime*0.05)) + smoothstep(0.02, 0.0, abs(r - 0.55))*step(0.5, fract(ang*20.0 - uTime*0.04));
    vec3 c = uC*(f*f*0.5 + smoothstep(0.5, 0.85, n*0.6 + m*0.5)*f*0.9 + rings*0.5 + exp(-r*r*30.0)*0.9) + (uC + 0.4)*exp(-r*r*200.0)*1.2;
    gl_FragColor = vec4(c*uA, f*f*0.5*uA);`,
  // a cut gem lit from inside; uT flashes when it is struck
  gem: `float f = abs(dot(normalize(vN), normalize(vV))); float n = texture2D(tN, vec2(vUv.x*2.0, vUv.y - uTime*0.2)).r;
    gl_FragColor = vec4(uC*(0.25 + (1.0 - f)*1.6 + n*0.8 + uT*2.0)*uA + (uC + 0.5)*pow(f, 6.0)*0.8*uA, 1.0);`,
  bolt: `float a = max(1.0 - abs(q.y), 0.0); gl_FragColor = vec4((uC*a*a*a*2.0 + vec3(1.0)*smoothstep(0.7, 0.95, a)*4.0)*uA, 1.0);`,
  shadow: 'float a = smoothstep(1.0, 0.1, r)*0.6 + smoothstep(0.55, 0.0, r)*0.6; gl_FragColor = vec4(0.0,0.0,0.0, min(a, 1.0)*uA);',
  contact: 'float a = smoothstep(1.0, 0.0, r); gl_FragColor = vec4(0.0,0.0,0.0, a*a*uA);',
};
const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
const quad = new THREE.PlaneGeometry(1, 1);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, 0.5, 0);
const arcG = (() => { const g = new THREE.PlaneGeometry(1, 1, 24, 1), P = g.attributes.position, U = g.attributes.uv; for (let i = 0; i < P.count; i++) { const a = (U.getX(i) - 0.5) * 2.6, r = 0.55 + U.getY(i) * 0.45; P.setXYZ(i, Math.sin(a) * r, 0, Math.cos(a) * r); } g.computeBoundingSphere(); return g; })();
// a splinter of bedrock: uneven sides, leaning to a chipped point
const spikeG = (() => {
  const g = new THREE.CylinderGeometry(0.08, 0.5, 2, 6, 5).translate(0, 1, 0), P = g.attributes.position, U = g.attributes.uv;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.round(Math.atan2(z, x) * 3), h = Math.round(y * 2.5), k = 0.75 + 0.5 * Math.abs(Math.sin(a * 1.7 + h * 0.6));
    P.setXYZ(i, x * k + y * y * 0.06, y, z * k * 0.7); U.setXY(i, U.getX(i) * 1.5, U.getY(i) * 1.2);
  }
  return g.toNonIndexed();
})();
spikeG.computeVertexNormals();
let spikeM;
const rockMat = () => { if (!spikeM) { const r = lib.mats.rock; spikeM = surface(r.map, r.normalMap, { vc: false, color: '#c8b8a8', h: r.userData.o.h, depth: 0.04, tile: 2, rough: 1.3, matte: 0.4 }); } return spikeM; };

export function decal(kind, color, geo = flat, blend) {
  const m = shader(FRAG[kind], {}, blend ?? (kind === 'zone' || kind === 'sight' || kind === 'scorch' || kind === 'shadow' || kind === 'contact' ? THREE.NormalBlending : THREE.AdditiveBlending));
  m.uniforms.uC.value.set(color); const o = new THREE.Mesh(geo, m); o.renderOrder = 3; o.userData.shared = true; return o;
}
const gemG = new THREE.LatheGeometry([[0.001, -1.3], [0.55, -0.3], [0.6, 0.2], [0.001, 1.5]].map(p => new THREE.Vector2(...p)), 6).toNonIndexed(); gemG.computeVertexNormals();
export const GEO = { flat, quad, cyl, gem: gemG };

/** A fan on the ground whose reach along each ray can change. */
export function fan(color, n = 20) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array((n + 2) * 3), uv = new Float32Array((n + 2) * 2), idx = [];
  uv[0] = 0.5; for (let i = 0; i <= n; i++) { uv[i * 2 + 2] = i / n; uv[i * 2 + 3] = 1; if (i < n) idx.push(0, i + 1, i + 2); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((n + 2) * 3).fill(0.5), 3)); g.setIndex(idx);
  const o = decal('sight', color, g); o.userData.shared = false; o.frustumCulled = false;
  o.userData.set = (yaw, half, reach) => { for (let i = 0; i <= n; i++) { const a = yaw - half + (2 * half * i) / n, dx = Math.sin(a), dz = Math.cos(a), r = reach(dx, dz); pos[i * 3 + 3] = dx * r; pos[i * 3 + 5] = dz * r; } g.attributes.position.needsUpdate = true; };
  return o;
}

/** The floating heart of the Oathgate. */
export function heart() {
  const o = new THREE.Group(), gem = decal('gem', '#60b0ff', gemG), halo = decal('orb', '#60b0ff', quad), beam = decal('pillar', '#60b0ff', cyl), ring = decal('sigil', '#60b0ff');
  gem.material.side = THREE.FrontSide; halo.scale.setScalar(6); beam.scale.set(0.8, 60, 0.8); ring.scale.setScalar(5.5); gem.scale.setScalar(0.85); ring.position.y = 0.08;
  const shards = new THREE.Group(); for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(gemG, gem.material), a = (i / 6) * 6.283; s.userData.shared = true; s.scale.setScalar(0.22); s.position.set(Math.cos(a) * 1.5, Math.sin(i * 2) * 0.5, Math.sin(a) * 1.5); s.rotation.z = 0.4; shards.add(s); }
  o.add(gem, halo, beam, ring, shards); o.userData = { gem, halo, beam, ring, shards, hit: 0, hp: 1 };
  return o;
}

const col = new THREE.Color(), DUST = new THREE.Color(0.42, 0.36, 0.3), SMOKE = new THREE.Color(0.08, 0.07, 0.07), FIRE = new THREE.Color(1, 0.36, 0.07), WHITE = new THREE.Color(1, 1, 1), SPARK = new THREE.Color(1, 0.8, 0.5);
const EARTH = new THREE.Color(0.62, 0.47, 0.34), WATER = new THREE.Color(0.6, 0.7, 0.8), STEAM = new THREE.Color(0.8, 0.8, 0.8);
const C = c => col.set(c || '#ffffff');
const isFire = c => c.r > 0.8 && c.g < 0.45 && c.b < 0.12;

/** Ribbons of light that stream behind someone in flight. */
class Wake {
  constructor(root, strands = 3, n = 40) {
    this.S = strands; this.N = n; this.pts = []; this.life = 0.55; this.t = 0; this.on = 0;
    const V = strands * n * 2, g = this.g = new THREE.BufferGeometry(), idx = [];
    this.pos = new THREE.BufferAttribute(new Float32Array(V * 3), 3).setUsage(THREE.DynamicDrawUsage); this.uv = new THREE.BufferAttribute(new Float32Array(V * 2), 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos); g.setAttribute('uv', this.uv);
    for (let s = 0; s < strands; s++) for (let i = 0; i < n - 1; i++) { const a = (s * n + i) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color() }, uA: { value: 1 } },
      vertexShader: 'varying vec2 vUv; varying float vD; void main(){ vUv = uv; vec4 mv = viewMatrix*vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix*mv; }',
      fragmentShader: `uniform vec3 uC; uniform float uA; varying vec2 vUv; varying float vD; void main(){ float a = max(1.0 - abs(vUv.y*2.0 - 1.0), 0.0), k = clamp(1.0 - vUv.x, 0.0, 1.0);
        k = k*k*smoothstep(0.0, 0.1, vUv.x)*smoothstep(3.0, 8.0, vD)*uA; gl_FragColor = vec4((uC*a*a*1.1 + (uC + 0.4)*pow(a, 6.0)*0.5)*k, 1.0); ${TAIL} }` });
    this.mesh = new THREE.Mesh(g, this.m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.visible = false; root.add(this.mesh);
  }
  clear() { this.pts.length = 0; this.mesh.visible = false; this.gap = true; }
  feed(p, c, k, dt) {
    this.t += dt; for (const q of this.pts) q.age += dt;
    while (this.pts.length && this.pts[this.pts.length - 1].age > this.life) this.pts.pop();
    if (!p) { this.gap = true; return; }
    if (this.gap) { this.pts.length = 0; this.gap = false; }
    this.m.uniforms.uC.value.set(c); this.m.uniforms.uA.value = k;
    const h = this.pts[0];
    if (h && Math.hypot(p.x - h.x, p.y - h.y, p.z - h.z) > 8) this.pts.length = 0;
    if (!h || h.age > 0.016 || this.pts.length < 2) { this.pts.unshift({ x: p.x, y: p.y + 1, z: p.z, age: 0, t: this.t }); if (this.pts.length > this.N) this.pts.pop(); }
    else Object.assign(h, { x: p.x, y: p.y + 1, z: p.z });
  }
  draw(cam) {
    const P = this.pts, n = P.length; this.mesh.visible = n > 2; if (n < 3) return;
    const pos = this.pos.array, uv = this.uv.array;
    for (let s = 0; s < this.S; s++) for (let i = 0; i < this.N; i++) {
      const j = Math.min(i, n - 1), q = P[j], a = P[Math.max(0, j - 1)], b = P[Math.min(n - 1, j + 1)], u = i < n ? Math.min(1, q.age / this.life) : 1;
      let dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z; const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
      // side and up about the path
      let sx = -dz, sz = dx; const sl = Math.hypot(sx, sz) || 1; sx /= sl; sz /= sl;
      const ux = -sz * dy, uy = sz * dx - sx * dz, uz = sx * dy;
      const ang = q.t * 5 + (s * 6.283) / this.S, r = s === 0 ? 0 : 0.25 + u * 0.5, ca = Math.cos(ang) * r, sa = Math.sin(ang) * r;
      const x = q.x + sx * ca + ux * sa, y = q.y + uy * sa, z = q.z + sz * ca + uz * sa;
      const cx = cam.x - x, cy = cam.y - y, cz = cam.z - z; let wx = dy * cz - dz * cy, wy = dz * cx - dx * cz, wz = dx * cy - dy * cx;
      const w = ((s === 0 ? 0.22 : 0.05) * (1 - u * 0.8) * (i < n ? 1 : 0)) / (Math.hypot(wx, wy, wz) || 1); wx *= w; wy *= w; wz *= w;
      const o = (s * this.N + i) * 2; pos.set([x - wx, y - wy, z - wz, x + wx, y + wy, z + wz], o * 3); uv.set([u, 0, u, 1], o * 2);
    }
    this.pos.needsUpdate = this.uv.needsUpdate = true;
  }
}

/** Arrows that arc down onto a spot and stay stuck where they land. */
class Arrows {
  constructor(root, max = 160) {
    const pos = [], col = [], nor = [];
    const tri = (a, b, c, k) => { const u = new THREE.Vector3().subVectors(b, a), v = new THREE.Vector3().subVectors(c, a), n = u.cross(v).normalize(); for (const p of [a, b, c]) { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); col.push(...k); } };
    const P = (x, y, z) => new THREE.Vector3(x, y, z), L = 0.8, r = 0.009;
    for (let i = 0; i < 3; i++) {
      const a = i * 2.094, b = a + 2.094, o = (t, s, z) => P(Math.cos(t) * s, Math.sin(t) * s, z);
      tri(o(a, r, -0.1), o(b, r, -0.1), o(b, r, -L), [0.12, 0.08, 0.05]); tri(o(a, r, -0.1), o(b, r, -L), o(a, r, -L), [0.12, 0.08, 0.05]);
      tri(o(a, 0.024, -0.1), o(b, 0.024, -0.1), P(0, 0, 0.04), [0.3, 0.3, 0.32]);
      tri(o(a, r, -L + 0.18), o(a, 0.035, -L + 0.08), o(a, 0.035, -L), [0.22, 0.18, 0.15]); tri(o(a, r, -L + 0.18), o(a, 0.035, -L), o(a, r, -L), [0.22, 0.18, 0.15]);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }), max);
    this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.visible = false; this.max = max; this.list = []; root.add(this.mesh);
    this.o = new THREE.Object3D(); this.v = new THREE.Vector3(); this.w = new THREE.Vector3(); this.m4 = new THREE.Matrix4();
  }
  clear() { this.list = []; this.mesh.count = 0; this.mesh.visible = false; }
  /** Lands at `to` after `dur` seconds, coming from `from`. `on` is an object it sticks to and travels with. */
  add(from, to, dur, { wait = 0, arc = 6, on = null, land = null, keep = 3.5 } = {}) {
    if (this.list.length >= this.max) { const i = this.list.findIndex(a => a.stuck); this.list.splice(Math.max(0, i), 1); }
    this.list.push({ from, to, dur, t: -wait, arc, on, land, keep });
  }
  at(a, t, out) { out.lerpVectors(a.from, a.to, t); if (a.on) { this.w.copy(a.to).applyMatrix4(a.on.matrixWorld).sub(a.to); out.addScaledVector(this.w, t); } out.y += a.arc * 4 * t * (1 - t); return out; }
  update(dt) {
    if (!this.list.length && !this.mesh.visible) return;
    let n = 0; const o = this.o;
    this.list = this.list.filter(a => (a.t += dt) < a.dur + a.keep);
    for (const a of this.list) {
      if (a.t < 0) continue;
      if (!a.stuck) {
        const t = Math.min(1, a.t / a.dur); this.at(a, t, o.position); this.at(a, t - 0.02, this.v);
        o.lookAt(this.v.sub(o.position).negate().add(o.position)); o.scale.setScalar(1); o.updateMatrix();
        if (t >= 1) {
          a.stuck = o.matrix.clone(); a.land?.(o.position);
          if (a.on) a.stuck.premultiply(this.m4.copy(a.on.matrixWorld).invert());
        } else { this.mesh.setMatrixAt(n++, o.matrix); continue; }
      }
      const left = a.dur + a.keep - a.t; this.m4.copy(a.stuck); if (a.on) this.m4.premultiply(a.on.matrixWorld);
      if (left < 0.6) { o.matrix.makeScale(left / 0.6, left / 0.6, left / 0.6); this.m4.multiply(o.matrix); }
      this.mesh.setMatrixAt(n++, this.m4);
    }
    this.mesh.count = n; this.mesh.visible = n > 0; this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export class Fx {
  constructor(g) {
    this.g = g; this.root = new THREE.Group(); g.scene.add(this.root);
    this.glow = new Pool(3000, true); this.smoke = new Pool(900, false); this.root.add(this.smoke.mesh, this.glow.mesh);
    this.live = []; this.free = {}; this.marks = []; this.flashK = 1;
    this.lightT = 0; this.lightI = 0;
    this.weather = null; this.rain = this.makeRain(); this.root.add(this.rain); this.ribbon = new Wake(this.root); this.arrows = new Arrows(this.root);
    this.flames = new Flames(this.root); this.debris = new Debris(this.root); this.sky = new Weather(this.root); this.rich = false; this.lit = []; this.ready();
  }
  /** Loads the baked effects on every tier but the lowest. */
  ready() { return this.k < 0.5 ? null : loadSim().then(() => { if (this.W && !this.rich && sim.on) this.setWeather(this.W); }); }
  get k() { return this.g.q.fx; }
  n(v) { return Math.max(1, Math.round(v * this.k)); }
  clear() { this.glow.n = this.smoke.n = 0; for (const e of this.live) this.drop(e); this.live = []; for (const m of this.marks) this.drop(m); this.marks = []; this.light.intensity = 0; this.lightI = 0; this.ribbon.clear(); this.arrows.clear(); this.debris.clear(); this.lit.length = 0; this.flames.n = 0; this.flames.flush(); }
  /** Light streaming behind `p` while it moves fast; pass null to let it die away. */
  wake(p, c, k, dt) {
    this.ribbon.feed(p, c, k, dt);
    if (p && R() < dt * 40 * k * this.k) this.glow.add(p.x + rnd(-0.4, 0.4), p.y + 1 + rnd(-0.4, 0.4), p.z + rnd(-0.4, 0.4), rnd(-0.5, 0.5), rnd(-0.3, 0.6), rnd(-0.5, 0.5), rnd(0.4, 0.9), rnd(0.05, 0.11), 0.02, C(c), 3, 1, 1);
  }
  get(kind, color, geo) { const key = kind; const o = this.free[key]?.pop() || decal(kind, color, geo); o.userData.kind = key; o.material.uniforms.uC.value.set(color); o.material.uniforms.uA.value = 1; o.material.uniforms.uT.value = 0; o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.visible = true; this.root.add(o); return o; }
  drop(e) { const o = e.o || e; if (!o.removeFromParent) return; o.removeFromParent(); if (o.userData.kind) (this.free[o.userData.kind] ||= []).push(o); else if (o.userData.temp) { o.geometry.dispose(); o.material.dispose(); } }
  run(o, dur, fn) { const e = { o, t: 0, dur, fn }; this.live.push(e); fn(0, o, o.material?.uniforms); return e; }
  get light() { return this.g.lights[Math.max(0, this.g.q.lights - 1)]; }
  burstLight(x, y, z, c, I = 40, d = 0.4) { if (!this.g.q.lights) return; this.light.distance = 30; this.light.position.set(x, y, z); this.light.color.set(c); this.lightI = I * (0.3 + 0.7 * this.flashK); this.lightT = 0; this.lightD = d; }

  sparks(x, y, z, c, n = 12, sp = 7, dx = 0, dz = 0) { const k = C(c); for (let i = 0; i < this.n(n); i++) this.glow.add(x, y, z, rnd(-1, 1) * sp + dx * sp, rnd(-0.3, 1) * sp, rnd(-1, 1) * sp + dz * sp, rnd(0.2, 0.5), rnd(0.025, 0.05), 0.012, k, 5, 1, 2.5, 12, STREAK, 0.045); }
  flash(x, y, z, c, s = 1.5) { if (this.flashK <= 0) return; this.glow.add(x, y, z, 0, 0, 0, 0.13, s * 0.8, s * 1.1, C(c), 2.2 * this.flashK, 1, 0, 0, FLARE); }
  dust(x, z, n = 8, sp = 3, s = 1, c = DUST, y = 0.2) { for (let i = 0; i < this.n(n); i++) { const a = rnd(0, 6.28), v = rnd(0.4, 1) * sp; this.smoke.add(x + Math.cos(a) * 0.3, y + rnd(0.1, 0.4) * s, z + Math.sin(a) * 0.3, Math.cos(a) * v, rnd(0.2, 1.0), Math.sin(a) * v, rnd(0.8, 1.6), 0.6 * s, (this.rich ? 2.8 : 2.2) * s, c, rnd(0.85, 1.15), this.rich ? (this.indoor ? 0.35 : 0.6) : 0.4, 2.5, -0.15, this.rich && i % 2 ? HAZE : PUFF); } }
  /** A rolling ball of fire that burns down to soot. */
  fireball(x, y, z, vx, vy, vz, life, s, c = FIRE, k = 1.4, drag = 2.5) { this.glow.add(x, y, z, vx, vy, vz, life, s * 0.8, s * 1.25, c, k, 1, drag, -1, BLAST); }
  rubble(x, z, n, sp, s = 0.12, c) { if (!this.rich) return; for (let i = 0; i < this.n(n); i++) { const a = rnd(0, 6.28), v = sp * rnd(0.3, 1); this.debris.add(x, 0.2, z, Math.cos(a) * v, sp * rnd(0.8, 1.8), Math.sin(a) * v, s * rnd(0.4, 1.4), c); } }
  motes(x, y, z, c, n = 10, r = 0.6, up = 1.5, life = 1.2, s = 0.14) { const k = C(c); for (let i = 0; i < this.n(n); i++) { const m = s * rnd(0.5, 1.2); this.glow.add(x + rnd(-r, r), y + rnd(-r, r) * 0.5, z + rnd(-r, r), rnd(-0.3, 0.3), up * rnd(0.5, 1.3), rnd(-0.3, 0.3), life * rnd(0.6, 1.2), up > 3 ? m * 0.3 : m * 1.3, up > 3 ? m * 0.15 : m * 0.4, k, 3, 1, 0.5, 0, up > 3 ? STREAK : GLOW, up > 3 ? 0.05 : 0); } }
  /** Motes wheeling in toward a point. */
  swirl(x, y, z, c, n = 24, r = 0.8) { const k = C(c); for (let i = 0; i < this.n(n); i++) { const a = rnd(0, 6.28), h = rnd(-0.6, 0.6), d = r * rnd(0.7, 1.2); this.glow.add(x + Math.cos(a) * d, y + h, z + Math.sin(a) * d, -Math.sin(a) * 2.2 - Math.cos(a) * d, rnd(0.2, 1) - h, Math.cos(a) * 2.2 - Math.sin(a) * d, rnd(0.6, 1.1), 0.09, 0.02, k, 2.5, 1, 1.5); this.glow.delay(rnd(0, 0.3)); } }
  steam(x, y, z, n = 4) { for (let i = 0; i < this.n(n); i++) { this.smoke.add(x + rnd(-0.2, 0.2), y, z + rnd(-0.2, 0.2), rnd(-0.1, 0.1), rnd(0.5, 0.9), rnd(-0.1, 0.1), rnd(1.2, 2), 0.25, 0.9, STEAM, 1, 0.22, 0.5); this.smoke.delay(i * 0.08); } }
  wisp(x, y, z, c, s = 0.5) { this.glow.add(x + rnd(-0.25, 0.25), y, z + rnd(-0.25, 0.25), rnd(-0.15, 0.15), rnd(0.5, 1.1), rnd(-0.15, 0.15), rnd(0.8, 1.4), s * 0.8, s * 1.8, C(c), 0.6, 0.45, 0.5, 0, WISP); }
  /** The wake of a bolt in flight. */
  trail(s) {
    const k = C(s.color); this.glow.add(s.x, s.y, s.z, s.vx, s.vy || 0, s.vz, 0.06, 1.1, 0.9, k, 1.5, 0.6);
    this.glow.add(s.x, s.y, s.z, s.vx * 0.2, rnd(-0.3, 0.3), s.vz * 0.2, 0.25, 0.12, 0.03, k, 3, 1, 0, 0, STREAK, 0.12);
    if (R() < 0.5 * this.k) this.glow.add(s.x, s.y, s.z, rnd(-0.6, 0.6), rnd(-0.4, 0.8), rnd(-0.6, 0.6), 0.5, 0.3, 0.7, k, 0.8, 0.5, 1, 0, WISP);
  }
  /** The black vapour Nightblood gives off. */
  smokeTrail(x, y, z) { this.smoke.add(x + rnd(-0.05, 0.05), y, z + rnd(-0.05, 0.05), rnd(-0.2, 0.2), rnd(0.3, 0.7), rnd(-0.2, 0.2), rnd(0.8, 1.4), 0.15, 0.6, SMOKE, 0.3, 0.5, 0.5); }
  /** A tongue of flame, or of coloured energy when `c` is given. */
  flame(x, y, z, vx, vy, vz, life, s0, s1, c = FIRE, k = 2.2, drag = 1) { if (this.rich) { this.glow.add(x, y, z, vx, vy, vz, life * 1.15, s0 * 1.5, s1 * 1.5, c, k, 0.9, drag, -1.5, FLAME); return; } this.glow.add(x, y, z, vx, vy, vz, life, s0, s1, c, k, 0.8, drag, -1.5, FLAME, 0.05); }
  /** A soft ripple, for song and quiet work. */
  ripple(x, z, r, c, dur = 1.2, a = 0.35, y = 0.12) { const o = this.get('ring', c); o.position.set(x, y, z); o.rotation.y = rnd(0, 6); this.run(o, dur, (t, o, u) => { const s = r * (0.2 + 0.8 * (1 - (1 - t) ** 2)); o.scale.set(s, 1, s); u.uA.value = Math.sin(Math.PI * Math.min(1, t)) * a; u.uT.value = t; }); }
  ring(x, z, r, c, dur = 0.5, y = 0.12) { const o = this.get('ring', c); o.position.set(x, y, z); o.rotation.y = rnd(0, 6); this.run(o, dur, (t, o, u) => { const s = r * (1 - (1 - t) ** 3); o.scale.set(s, 1, s); u.uA.value = (1 - t) * (1 - t * 0.5) * 0.8; u.uT.value = t; }); }
  pillar(x, z, r, h, c, dur = 1, y = 0) { const o = this.get('pillar', c, cyl); o.position.set(x, y, z); o.rotation.y = rnd(0, 6); this.run(o, dur, (t, o, u) => { const w = r * (0.6 + 0.5 * Math.sqrt(t)); o.scale.set(w, h, w); u.uA.value = Math.min(1, t * 8) * (1 - t) * 0.8; }); }
  nova(x, z, r, c, big, kind) {
    const k = C(c).clone(), hot = isFire(k), plain = c === '#e8dcc0' || c === '#e0c080';
    if (plain) { // muscle, not magic: a sweep of steel and thrown dust
      this.dust(x, z, 16, r * 1.8, 1.1); this.ring(x, z, r, c, 0.35);
      if (kind !== 'root') for (let i = 0; i < 3; i++) this.arc(x, 1 + i * 0.15, z, i * 2.1, c, r * 1.05, i % 2 ? 0.2 : -0.2);
      else this.sigil(x, z, r, c, 1.2);
      return;
    }
    if (kind === 'mark') { this.sigil(x, z, Math.min(r, 9), c, 1.1); this.ring(x, z, r, c, 0.6); this.motes(x, 0.4, z, c, 30, r * 0.5, 2, 1, 0.1); return; }
    if (kind === 'root') {
      this.sigil(x, z, r, c, 1.6); this.ring(x, z, r, c, 0.5); this.burstLight(x, 1.5, z, c, 30, 0.6);
      for (let i = 0; i < this.n(40); i++) { const a = rnd(0, 6.28), d = Math.sqrt(R()) * r; this.glow.add(x + Math.cos(a) * d, 0.1, z + Math.sin(a) * d, 0, rnd(2, 6), 0, rnd(0.3, 0.6), 0.06, 0.02, k, 3.5, 1, 2, 0, STREAK, 0.12); this.glow.delay((d / r) * 0.25); }
      return;
    }
    if (kind === 'pull') {
      // everything rushes inward before it bursts
      const o = this.get('ring', c); o.position.set(x, 0.15, z); this.run(o, 0.3, (t, o, u) => { const s = r * (1 - t * t * 0.9); o.scale.set(s, 1, s); u.uA.value = 0.8; u.uT.value = t; });
      for (let i = 0; i < this.n(60); i++) { const a = rnd(0, 6.28), d = r * rnd(0.7, 1.2), y = rnd(0.2, 3); this.glow.add(x + Math.cos(a) * d, y, z + Math.sin(a) * d, -Math.cos(a) * d * 3.5, (1 - y) * 3, -Math.sin(a) * d * 3.5, 0.28, 0.08, 0.04, k, 4, 1, 0, 0, STREAK, 0.08); }
      this.later(0.25, () => this.nova(x, z, r * 0.6, c, false));
      return;
    }
    this.ring(x, z, r, c, big ? 0.8 : 0.5); this.ring(x, z, r * 0.7, c, 0.4, 0.6); this.dust(x, z, 14, r * 1.6, 1.2);
    for (let i = 0; i < this.n(big ? 70 : 36); i++) { const a = rnd(0, 6.28), v = r * rnd(1.5, 3); this.glow.add(x, rnd(0.2, 1.5), z, Math.cos(a) * v, rnd(0, 2), Math.sin(a) * v, rnd(0.4, 0.8), 0.07, 0.02, k, 4, 1, 3, 0, STREAK, 0.07); }
    for (let i = 0; i < this.n(big ? 30 : 18); i++) {
      const a = rnd(0, 6.28), v = r * rnd(1.2, 2.6);
      if (hot && this.rich) { const b = (i / this.n(big ? 30 : 18)) * 6.28 + rnd(-0.2, 0.2); this.glow.add(x + Math.cos(b) * 1.2, rnd(0.5, 1.1), z + Math.sin(b) * 1.2, Math.cos(b) * v * 1.2, rnd(0.5, 1.8), Math.sin(b) * v * 1.2, rnd(0.7, 1.1), 1.6, rnd(3, 4), FIRE, 1.2, 1, 3, -1, i % 3 ? FLAME : BLAST); this.glow.delay(rnd(0, 0.1)); }
      else if (hot) this.flame(x + Math.cos(a) * 0.5, rnd(0.3, 1), z + Math.sin(a) * 0.5, Math.cos(a) * v, rnd(0.5, 2), Math.sin(a) * v, rnd(0.5, 0.9), 0.8, 2.2, FIRE, 1.3, 2.5);
      else this.glow.add(x + Math.cos(a) * 0.5, rnd(0.2, 1), z + Math.sin(a) * 0.5, Math.cos(a) * v, rnd(0.2, 1), Math.sin(a) * v, rnd(0.5, 0.9), 0.8, 2.4, k, 0.7, 0.5, 2.5, 0, WISP);
    }
    if (hot) { this.scorch(x, z, r * 0.7); this.rubble(x, z, 14, 5, 0.1, 0x4a403a); for (let i = 0; i < this.n(6); i++) { this.smoke.add(x + rnd(-r, r) * 0.5, 1, z + rnd(-r, r) * 0.5, 0, rnd(1, 2), 0, 1.6, 1.2, 3, SMOKE, 1.5, this.rich ? 0.55 : 0.3, 1); this.smoke.delay(0.25); } }
    if (c === '#a060ff') for (let i = 0; i < this.n(24); i++) { const a = rnd(0, 6.28), v = r * rnd(1, 2.2); this.smoke.add(x, rnd(0.3, 1.5), z, Math.cos(a) * v, rnd(0, 1.5), Math.sin(a) * v, rnd(0.8, 1.5), 1, 3.5, SMOKE, 0.1, 0.8, 2.5); }
    if (big) this.pillar(x, z, Math.min(r * 0.2, 1.8), 40, c, 1.2); this.burstLight(x, 2, z, c, big ? 80 : 40, 0.6);
  }
  /** A glyph burned into the ground for a moment. */
  sigil(x, z, r, c, dur = 1) { const o = this.get('sigil', c); o.position.set(x, 0.1, z); o.material.uniforms.uT.value = Math.min(0.012, Math.max(0.005, 0.045 / r)); this.run(o, dur, (t, o, u) => { const s = r * (0.7 + 0.3 * (1 - (1 - Math.min(1, t * 4)) ** 3)); o.scale.set(s, 1, s); u.uA.value = Math.min(1, t * 8) * (1 - t * t) * (r > 5 ? 0.55 : 0.8); }); }
  later(t, fn) { this.live.push({ o: { userData: {} }, t: 0, dur: t, fn: () => {}, end: fn }); }
  cone(x, z, yaw, r, c) {
    const k = C(c).clone(), sx = Math.sin(yaw), sz = Math.cos(yaw), ox = x + sx * 0.6, oz = z + sz * 0.6, hot = k.r > 0.8 && k.b < 0.2, f = hot ? FIRE : k;
    // with drag 2.5 a particle covers about 0.3 of its starting speed before it dies
    for (let i = 0; i < this.n(this.rich ? 48 : 64); i++) { const a = yaw + rnd(-0.55, 0.55), v = r * rnd(1.0, 3.4); if (this.rich) { this.glow.add(ox, 1.25 + rnd(-0.1, 0.1), oz, Math.sin(a) * v, rnd(-1.2, 1.2), Math.cos(a) * v, rnd(0.55, 0.9), 0.6, rnd(2.4, 3.6), f, 1.1, 1, 2.5, -1, FLAME, 0.04); this.glow.delay(rnd(0, 0.3)); continue; } this.flame(ox, 1.25 + rnd(-0.1, 0.1), oz, Math.sin(a) * v, rnd(-1.8, 1.2), Math.cos(a) * v, rnd(0.45, 0.85), 0.3, rnd(1.3, 2.3), f, rnd(0.9, 1.5), 2.5); this.glow.delay(rnd(0, 0.25)); }
    for (let i = 0; i < this.n(24); i++) { const a = yaw + rnd(-0.6, 0.6), v = r * rnd(1.5, 3.5); this.glow.add(ox, 1.25, oz, Math.sin(a) * v, rnd(-1, 3), Math.cos(a) * v, rnd(0.4, 0.9), 0.04, 0.015, k, 5, 1, 2, -1, STREAK, 0.05); }
    for (let i = 0; i < this.n(8); i++) { const a = yaw + rnd(-0.5, 0.5), d = r * rnd(0.4, 0.9); this.smoke.add(x + Math.sin(a) * d, rnd(1, 1.8), z + Math.cos(a) * d, Math.sin(a) * 2, rnd(1, 2), Math.cos(a) * 2, rnd(1, 1.8), 1, 3, SMOKE, 1.5, 0.3, 1.5); this.smoke.delay(rnd(0.2, 0.4)); }
    if (hot) this.scorch(x + sx * r * 0.55, z + sz * r * 0.55, r * 0.35);
    this.burstLight(x + sx * 3, 1.5, z + sz * 3, c, 35, 0.6);
  }
  /** What holds a bound foe fast. */
  bind(a, c, dt) {
    if (R() > dt * 14 * this.k) return; const k = C(c), t = rnd(0, 6.28), r = Math.min(a.r + 0.25, 3);
    this.glow.add(a.x + Math.cos(t) * r, rnd(0, 0.6), a.z + Math.sin(t) * r, -Math.sin(t) * 1.5, rnd(0.8, 1.8), Math.cos(t) * 1.5, rnd(0.5, 0.9), 0.05, 0.02, k, 3, 1, 0.5, 0, STREAK, 0.25);
  }
  wall(x, z, yaw, r, c) {
    for (let i = 0; i < 12; i++) {
      const u = i / 11, d = 1.5 + u * (r - 1.5), o = new THREE.Mesh(spikeG, rockMat()), s = (0.5 + u * 0.6) * rnd(0.8, 1.15), side = (i % 2 ? 1 : -1) * rnd(0.1, 0.6); o.castShadow = true;
      o.position.set(x + Math.sin(yaw) * d + Math.cos(yaw) * side, -0.1, z + Math.cos(yaw) * d - Math.sin(yaw) * side); o.rotation.set(rnd(0.15, 0.5), yaw + side * 0.8, 0, 'YXZ'); o.rotateY(rnd(0, 6)); this.root.add(o);
      this.run(o, 1.3, t => { const e = Math.max(0, Math.min(1, (t - i * 0.02) * 10)) * (t > 0.7 ? (1 - t) / 0.3 : 1); o.scale.set(s, Math.max(0.001, s * e), s); });
      this.dust(o.position.x, o.position.z, 1, 2); this.motes(o.position.x, 0.5, o.position.z, c, 2);
      if (this.rich) { this.rubble(o.position.x, o.position.z, 4, 3.5, 0.13); continue; }
      for (let j = 0; j < this.n(3); j++) this.smoke.add(o.position.x, 0.5, o.position.z, rnd(-3, 3), rnd(3, 7), rnd(-3, 3), 0.9, rnd(0.08, 0.2), 0.1, DUST, 0.6, 1, 0, 18, CHIP);
    }
  }
  arc(x, y, z, yaw, c, s = 2.4, tilt = 0) { const o = this.get('arc', c, arcG); o.position.set(x, y, z); o.rotation.set(0, yaw, tilt, 'YXZ'); o.scale.setScalar(s); this.run(o, 0.26, (t, o, u) => { u.uT.value = 0.15 + t * 1.5; u.uA.value = 1 - t * t; }); }
  beam(a, b, c, w = 0.5) {
    const o = this.get('beam', c, quad), A = new THREE.Vector3(a.x, a.y + 1.3, a.z), B = new THREE.Vector3(b.x, b.y + 1.2, b.z), L = A.distanceTo(B);
    o.position.lerpVectors(A, B, 0.5); o.scale.set(L, w, 1);
    const dir = B.clone().sub(A).normalize(), toCam = this.g.cam.position.clone().sub(o.position).normalize(), up = new THREE.Vector3().crossVectors(toCam, dir).normalize(), nrm = new THREE.Vector3().crossVectors(dir, up);
    o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(dir, up, nrm));
    this.run(o, 0.35, (t, o, u) => { u.uA.value = 1 - t; o.scale.y = w * (1 - t * 0.6); });
  }
  bolt(x, z, c, h = 30, w = 0.12) {
    // a jagged trunk with a few forks, each a ribbon that is brightest along its spine
    const pos = [], uv = [], cam = this.g.cam.position;
    const ribbon = (pts, w0) => {
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1], dx = cam.x - a.x, dz = cam.z - a.z, l = Math.hypot(dx, dz) || 1, sx = -dz / l, sz = dx / l;
        const wa = w0 * (1 - (i / pts.length) * 0.5) * 3, wb = w0 * (1 - ((i + 1) / pts.length) * 0.5) * 3;
        const A0 = [a.x - sx * wa, a.y, a.z - sz * wa], A1 = [a.x + sx * wa, a.y, a.z + sz * wa], B0 = [b.x - sx * wb, b.y, b.z - sz * wb], B1 = [b.x + sx * wb, b.y, b.z + sz * wb];
        pos.push(...A0, ...A1, ...B1, ...A0, ...B1, ...B0); uv.push(0.5, 0, 0.5, 1, 0.5, 1, 0.5, 0, 0.5, 1, 0.5, 0);
      }
    };
    const jag = (a, b, depth, amp) => { let p = [a.clone(), b.clone()]; for (let d = 0; d < depth; d++, amp *= 0.55) { const q = [p[0]]; for (let i = 1; i < p.length; i++) { const m = p[i - 1].clone().lerp(p[i], 0.5); m.x += rnd(-1, 1) * amp; m.z += rnd(-1, 1) * amp; q.push(m, p[i]); } p = q; } return p; };
    const trunk = jag(new THREE.Vector3(x + rnd(-0.1, 0.1) * h, h, z + rnd(-0.1, 0.1) * h), new THREE.Vector3(x, 0, z), 5, h * 0.09); ribbon(trunk, w);
    for (let i = 0; i < 5; i++) { const a = trunk[4 + Math.floor(R() * 20)], b = a.clone().add(new THREE.Vector3(rnd(-0.2, 0.2) * h, -rnd(0.12, 0.3) * h, rnd(-0.2, 0.2) * h)); ribbon(jag(a, b, 3, h * 0.04), w * 0.45); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(0.577), 3));
    const o = new THREE.Mesh(g, shader(FRAG.bolt)); o.material.uniforms.uC.value.set(c); o.userData.temp = true; o.frustumCulled = false; o.renderOrder = 6; this.root.add(o);
    this.run(o, 0.35, (t, o, u) => { u.uA.value = (1 - t) * (Math.floor(t * 9) % 2 ? 0.45 : 1); });
  }
  scorch(x, z, r, c = '#0a0806') {
    if (this.k < 0.5) return; const o = this.get('scorch', c); o.position.set(x, 0.04 + this.marks.length * 0.001, z); o.scale.set(r, 1, r); o.rotation.y = rnd(0, 6); o.material.uniforms.uA.value = 0.5; o.renderOrder = 1;
    this.marks.push(o); if (this.marks.length > 14) this.drop(this.marks.shift());
  }
  blast(x, z, r, c, kind) {
    if (kind === 'lightning' || kind === 'rain' || kind === 'storm') { this.bolt(x, z, c, 40, 0.16); if (r > 4) for (let i = 0; i < 3; i++) { const a = rnd(0, 6.28), d = r * rnd(0.4, 0.8); this.later(i * 0.08 + 0.05, () => { this.bolt(x + Math.cos(a) * d, z + Math.sin(a) * d, c, 30, 0.1); this.sparks(x + Math.cos(a) * d, 0.3, z + Math.sin(a) * d, c, 10, 7); }); } this.scorch(x, z, r * 0.8); this.burstLight(x, 3, z, c, 70, 0.35); this.flash(x, 0.5, z, c, 3); }
    if (kind === 'fire' && this.rich) {
      this.fireball(x, 1.6, z, 0, 2.2, 0, 1.3, r * 2.1, FIRE, 1.5, 1);
      for (let i = 0; i < this.n(5); i++) { this.smoke.add(x + rnd(-1, 1), 1.5, z + rnd(-1, 1), rnd(-0.5, 0.5), rnd(1.5, 3), rnd(-0.5, 0.5), rnd(1.4, 2.2), 1.6, 4.5, SMOKE, 1.3, 0.6, 1); this.smoke.delay(0.45); }
      for (let i = 0; i < this.n(10); i++) { const a = i * 2.4, d = r * rnd(0.3, 0.7); this.glow.add(x + Math.cos(a) * d, 0.8, z + Math.sin(a) * d, Math.cos(a) * 4, rnd(1, 4), Math.sin(a) * 4, rnd(0.7, 1.1), r * 0.8, r * rnd(1.2, 1.6), FIRE, 1.2, 1, 2.5, -1, i % 3 ? FLAME : BLAST); this.glow.delay(rnd(0, 0.15)); }
      this.rubble(x, z, 10, 4, 0.09, 0x4a403a); this.scorch(x, z, r); this.burstLight(x, 2, z, '#ff7020', 45);
    } else if (kind === 'fire') {
      for (let i = 0; i < this.n(26); i++) this.flame(x + rnd(-r, r) * 0.7, 0.3, z + rnd(-r, r) * 0.7, rnd(-1, 1), rnd(2, 6), rnd(-1, 1), rnd(0.5, 1), 1.4, 0.9, FIRE, 1.3);
      for (let i = 0; i < this.n(5); i++) this.smoke.add(x + rnd(-1, 1), 1.5, z + rnd(-1, 1), rnd(-0.5, 0.5), rnd(1.5, 3), rnd(-0.5, 0.5), rnd(1.2, 2), 1.2, 3.5, SMOKE, 1.5, 0.35, 1);
      this.scorch(x, z, r); this.burstLight(x, 2, z, '#ff7020', 45);
    }
    if (kind === 'arrows') { this.dust(x, z, 5, 2, 0.5); return; }
    if (kind === 'flood') { this.dust(x, z, 12, 5, 1.2, WATER); for (let i = 0; i < this.n(20); i++) this.glow.add(x, 0.3, z, rnd(-4, 4), rnd(3, 8), rnd(-4, 4), 0.7, 0.05, 0.03, WATER, 1.5, 1, 0.5, 16, STREAK, 0.04); this.ring(x, z, r, c); return; }
    if (kind === 'quake' || kind === 'rubble') { this.dust(x, z, 16, r * 2, 1.4, this.rich ? EARTH : DUST); if (this.rich) { this.rubble(x, z, 30, 5, 0.14, 0x7a6654); for (let i = 0; i < this.n(6); i++) this.smoke.add(x + rnd(-1, 1), 0.6, z + rnd(-1, 1), rnd(-1.5, 1.5), rnd(2, 5), rnd(-1.5, 1.5), rnd(1.2, 2), 1.4, 4.5, EARTH, 1, 0.7, 2, 0, i % 2 ? HAZE : PUFF); } this.scorch(x, z, r * 0.9, '#1a1410'); if (!this.rich) for (let i = 0; i < this.n(16); i++) this.smoke.add(x, 0.3, z, rnd(-5, 5), rnd(4, 9), rnd(-5, 5), rnd(0.8, 1.2), rnd(0.1, 0.25), 0.15, DUST, 0.6, 1, 0, 20, CHIP); }
    this.ring(x, z, r * 1.1, c, 0.4); this.sparks(x, 0.4, z, c, 18, 8);
    if (kind === 'voidlight' || kind === 'burst' || kind === 'rain') { this.pillar(x, z, r * 0.6, 8, c, 0.6); this.motes(x, 0.5, z, c, 20, r * 0.7, 4); }
  }
  /** A flight of arrows falling around (x, z) from the direction (dx, dz). */
  volley(x, z, r, n, { dx = 0, dz = -1, far = 40, dur = 1.2, arc = 9, spread = 0.3, wait = 0 } = {}) {
    for (let i = 0; i < this.n(n); i++) {
      const a = rnd(0, 6.28), d = Math.sqrt(R()) * r, to = new THREE.Vector3(x + Math.cos(a) * d, -0.12, z + Math.sin(a) * d);
      const from = new THREE.Vector3(to.x + dx * far + rnd(-3, 3), 1.5, to.z + dz * far + rnd(-3, 3));
      this.arrows.add(from, to, dur, { wait: wait + rnd(0, spread), arc: arc * rnd(0.9, 1.1), land: p => { if (R() < 0.5) this.dust(p.x, p.z, 1, 1, 0.35, DUST, 0.05); } });
    }
  }
  /** Arrows loosed at a bridge crew: some bite into the deck, the rest into the ground around it. */
  volleyAt(p, deck, dur) {
    const dx = Math.sin(p.yaw), dz = Math.cos(p.yaw), sp = Math.hypot(p.vx, p.vz) * dur, fly = dur * 0.85;
    this.volley(p.x + p.vx * dur + dx * 4, p.z + p.vz * dur + dz * 4, 5, 14, { dx, dz, far: 24, dur: fly, arc: 14, spread: dur * 0.25 });
    if (deck) for (let i = 0; i < this.n(8); i++) {
      const to = new THREE.Vector3(rnd(-1.4, 1.4), -0.05, rnd(-5.5, 5.8)), w = to.clone().applyMatrix4(deck.matrixWorld);
      this.arrows.add(new THREE.Vector3(w.x + dx * (24 + sp) + rnd(-3, 3), 1.5, w.z + dz * (24 + sp) + rnd(-3, 3)), to, fly, { wait: rnd(0, dur * 0.25), arc: 14 * rnd(0.9, 1.1), on: deck, keep: 6 });
    }
  }
  blink(x, z, c) { this.pillar(x, z, 0.6, 4, c, 0.5); this.motes(x, 1, z, c, 18, 0.5, 2, 0.8, 0.16); for (let i = 0; i < this.n(6); i++) this.wisp(x, rnd(0.3, 1.6), z, c, 0.8); this.ring(x, z, 1.8, c, 0.35); }
  aura(a, c) {
    this.ring(a.x, a.z, 3, c, 0.7); this.pillar(a.x, a.z, 0.8, 5, c, 0.9); this.motes(a.x, 0.3, a.z, c, 30, 0.9, 2.5, 1.3, 0.15);
    const k = C(c); for (let i = 0; i < this.n(12); i++) { const t = rnd(0, 6.28); this.glow.add(a.x + Math.cos(t) * 0.7, rnd(0, 0.8), a.z + Math.sin(t) * 0.7, 0, rnd(4, 7), 0, rnd(0.4, 0.7), 0.04, 0.02, k, 3, 1, 1, 0, STREAK, 0.12); }
    this.burstLight(a.x, 2, a.z, c, 25, 0.8);
  }
  oath(a, c = '#cfe8ff') {
    this.nova(a.x, a.z, 14, c, true); this.sigil(a.x, a.z, 6, c, 3); this.pillar(a.x, a.z, 1.1, 120, c, 3); this.motes(a.x, 0.5, a.z, c, 80, 4, 5, 2.5, 0.14); this.motes(a.x, 1, a.z, c, 60, 5, 2, 3, 0.12);
    const k = C(c).clone(); for (let i = 0; i < this.n(20); i++) { const t = rnd(0, 6.28), d = rnd(1, 4); this.glow.add(a.x + Math.cos(t) * d, rnd(0, 2), a.z + Math.sin(t) * d, -Math.sin(t) * 2, rnd(1, 3), Math.cos(t) * 2, rnd(1.2, 2.2), 1, 3, k, 0.6, 0.5, 1, 0, WISP); }
    this.burstLight(a.x, 3, a.z, c, 50, 2.5);
  }
  fire(f, dt) {
    if (this.rich) {
      const s = f.s, sq = Math.sqrt(s), wind = this.weather?.storm ? 0.5 : this.indoor ? 0.05 : 0.15;
      this.flames.add(f, this.k >= 1 ? 3 : 2, wind); this.lit.push(f);
      if (R() < dt * 6) this.glow.add(f.x, f.y + 0.6 * s, f.z, 0, 0, 0, 0.6, 2.6 * s, 2.8 * s, FIRE, 0.22, 0.5);
      if (R() < dt * (f.smoke ? 6 : 3.5) * this.k) this.smoke.add(f.x + rnd(-0.2, 0.2) * s, f.y + 1.3 * s, f.z + rnd(-0.2, 0.2) * s, wind * 5 + rnd(-0.2, 0.2), 2.2 * sq, wind * 2, f.smoke ? 8 : 3.5, 1.2 * s, (f.smoke ? 7 : 4.5) * s, SMOKE, f.smoke ? 1.1 : 2.2, f.smoke ? 0.8 : this.indoor ? 0.3 : 0.7, 0.08, 0, f.smoke ? PUFF : HAZE);
      if (R() < dt * (f.smoke ? 14 : 6) * this.k) this.glow.add(f.x + rnd(-0.3, 0.3) * s, f.y + 0.6 * s, f.z + rnd(-0.3, 0.3) * s, rnd(-1, 1) + wind * 3, rnd(2, 4.5), rnd(-1, 1), rnd(1, 2.2), 0.035, 0.015, FIRE, 5, 1, 0.4, -0.5, STREAK, 0.05);
      return;
    }
    const n = Math.min(f.s, 2) * 22 * this.k * dt, sq = Math.sqrt(f.s); let c = Math.floor(n) + (R() < n % 1 ? 1 : 0);
    while (c-- > 0) { const a = rnd(0, 6.28), d = rnd(0, 0.28) * f.s; this.glow.add(f.x + Math.cos(a) * d, f.y + 0.15 * f.s, f.z + Math.sin(a) * d, -Math.cos(a) * d * 1.2, rnd(1.3, 2.4) * sq, -Math.sin(a) * d * 1.2, rnd(0.45, 0.85), 0.8 * f.s, 0.4 * f.s, FIRE, 1.3, 0.75, 0.3, -0.5, FLAME, 0.22 * sq); }
    if (R() < dt * 8) this.glow.add(f.x, f.y + 0.4 * f.s, f.z, 0, 0, 0, 0.5, 2.4 * f.s, 2.6 * f.s, FIRE, 0.25, 0.6);
    if (R() < dt * (f.smoke ? 5 : 2) * this.k) this.smoke.add(f.x, f.y + 1.3 * f.s, f.z, 0.6, 2 * sq, 0.3, f.smoke ? 7 : 3, 1 * f.s, 5 * f.s, SMOKE, 1.6, f.smoke ? 0.55 : 0.22, 0.1);
    if (R() < dt * 5) this.glow.add(f.x, f.y + 0.5, f.z, rnd(-1, 1), rnd(2, 4), rnd(-1, 1), 1.5, 0.07, 0.03, FIRE, 5, 1, 0.3);
  }

  makeRain() {
    const n = 2500, p = new Float32Array(n * 6), e = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const x = R(), y = R(), z = R(); p.set([x, y, z, x, y, z], i * 6); e[i * 2 + 1] = 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('e', new THREE.BufferAttribute(e, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: lib.time, uWind: { value: 0.2 }, uC: { value: new THREE.Color(0.7, 0.75, 0.85) } },
      vertexShader: `attribute float e; uniform float uTime, uWind; varying float vA; void main(){ vec3 B = vec3(40.0, 24.0, 40.0); vec3 v = vec3(uWind*20.0, -26.0, uWind*6.0);
        vec3 p = mod(position*B + v*uTime - cameraPosition, B) - B*0.5 + cameraPosition; p -= normalize(v)*e*0.6; vA = 0.2*(1.0-e*0.8)*smoothstep(1.0, 5.0, distance(p, cameraPosition)); gl_Position = projectionMatrix*viewMatrix*vec4(p,1.0); }`,
      fragmentShader: `uniform vec3 uC; varying float vA; void main(){ gl_FragColor = vec4(uC, vA); ${TAIL} }` });
    const o = new THREE.LineSegments(g, m); o.frustumCulled = false; o.visible = false; o.renderOrder = 7; return o;
  }
  setWeather(W) {
    this.W = W; this.indoor = !!W.style.indoor; this.lit.length = 0; this.rich = sim.on && this.k >= 0.5; if (!this.rich) this.ready();
    this.glow.use(this.rich); this.smoke.use(this.rich);
    const M = W.style.indoor && !W.style.openSky ? {} : W.M || {}; this.weather = W.style.indoor ? {} : M; this.moteDef = W.motes; this.fires = W.fires;
    this.rain.visible = !!this.weather.rain; this.rain.geometry.setDrawRange(0, Math.min(5000, Math.floor(3000 * (this.weather.rain || 0) * this.k)));
    this.rain.material.uniforms.uWind.value = this.weather.storm ? 0.9 : 0.15; this.rain.material.uniforms.uC.value.copy(this.g.scene.fog.color).lerp(WHITE, 0.35);
    this.boltT = 2; this.sky.set(W, this.weather, this.k); if (this.rich) this.rain.visible = false;
    // smoke and dust take the light of the place they hang in
    const g = this.g, e = 1 / Math.max(0.5, g.grade.exposure);
    AIR.uKey.value.copy(g.sun.color).multiplyScalar(Math.min(1.1, g.sun.intensity * 0.3) * e);
    AIR.uAmb.value.copy(g.scene.fog.color).lerp(WHITE, 0.35).multiplyScalar(0.55 * e);
    ENV.uSky.value.copy(g.scene.fog.color).lerp(WHITE, 0.15).multiplyScalar(0.5 * e);
    ENV.uFogC.value.copy(g.scene.fog.color); ENV.uFogD.value = g.scene.fog.density || 0;
  }
  /** Hands the nearest lamps and fires to the smoke and rain. */
  air() {
    const g = this.g, cam = g.cam; cam.updateMatrixWorld();
    ENV.uPixel.value = AIR.uPx.value; ENV.uSunV.value.copy(g.lightDir || g.skyU.uSun.value).transformDirection(cam.matrixWorldInverse);
    const ex = Math.max(0.5, g.grade.exposure); ENV.uGain.value = Math.min(1.1, Math.max(0.6, 1 / Math.sqrt(ex)));
    ENV.uSunC.value.copy(g.sun.color).multiplyScalar(Math.min(1.2, g.sun.intensity * 0.32) / ex);
    let n = 0; const put = (x, y, z, r, c, k) => { if (n < 6) { ENV.uLP.value[n].set(x, y, z, r); ENV.uLC.value[n++].set(c.r * k, c.g * k, c.b * k); } };
    if (this.lightI > 0) { const L = this.light; put(L.position.x, L.position.y, L.position.z, 12, L.color, Math.min(1.5, L.intensity * 0.03)); }
    for (let i = 0; i < Math.min(3, this.lit.length); i++) { const f = this.lit[i]; put(f.x, f.y + 0.5 * f.s, f.z, 2.5 * f.s + 1, FIRE, 0.8); }
    for (let i = 0; i < g.q.lights - 1; i++) { const L = g.lights[i]; if (L.intensity > 0) put(L.position.x, L.position.y, L.position.z, L.distance * 0.5, L.color, Math.min(1, (L.intensity / (this.W.lampShare || 1)) * 0.03)); }
    for (; n < 6; n++) ENV.uLP.value[n].w = 0;
  }
  update(dt, focus) {
    AIR.uPx.value = (2 * Math.tan((this.g.cam.fov * Math.PI) / 360)) / (this.g.H || 720);
    for (const e of this.live) { e.t += dt; if (e.t >= e.dur) { this.drop(e); e.end?.(); } else e.fn(e.t / e.dur, e.o, e.o.material?.uniforms); }
    this.live = this.live.filter(e => e.t < e.dur);
    if (this.lightI > 0) { this.lightT += dt; const t = this.lightT / this.lightD; this.light.intensity = t >= 1 ? 0 : this.lightI * (1 - t) ** 2; if (t >= 1) this.lightI = 0; }
    if (focus) {
      for (const f of this.fires || []) if (Math.abs(f.x - focus.x) < 70 && Math.abs(f.z - focus.z) < 70) this.fire(f, dt);
      const W = this.weather || {}, chance = r => R() < r * dt * this.k;
      if (W.embers) for (let i = 0; i < 2; i++) if (chance(20)) this.glow.add(focus.x + rnd(-20, 20), rnd(0, 8), focus.z + rnd(-20, 20), rnd(0.5, 2), rnd(0.5, 2), rnd(-1, 1), 3, 0.12, 0.05, FIRE, 5, 1);
      if (W.motes && chance(25)) this.glow.add(focus.x + rnd(-15, 15), focus.y + rnd(0, 6), focus.z + rnd(-15, 15), rnd(-0.3, 0.3), rnd(0.2, 0.8), rnd(-0.3, 0.3), 3, 0.12, 0.05, C('#ffe8b0'), 4, 1);
      if (W.storm && !this.rich && chance(18)) this.smoke.add(focus.x - 25, rnd(0, 6), focus.z + rnd(-20, 20), 40, 0, 10, 1.3, 3, 5, WHITE, 0.8, 0.16, 0, 0, PUFF, 0.15);
      if (W.storm && this.rich && chance(14)) this.smoke.add(focus.x - 18, rnd(0.2, 5), focus.z + rnd(-16, 12), rnd(22, 34), rnd(-1, 2), rnd(5, 10), 1.4, rnd(0.04, 0.12), 0.08, SMOKE, 1, 1, 0, 1, CHIP);
      const md = this.moteDef; if (md && chance(md.n / 4)) this.glow.add(focus.x + rnd(-md.r, md.r) * 0.6, rnd(md.y[0], md.y[1]), focus.z + rnd(-md.r, md.r) * 0.6, rnd(-0.2, 0.2), md.flame ? 0.1 : 0.4, rnd(-0.2, 0.2), 4, md.flame ? 0.4 : 0.18, md.flame ? 0.3 : 0.1, C(md.color), 3, 1);
      this.struck = false;
      if (W.bolt && (this.boltT -= dt) <= 0) { this.boltT = rnd(3, 8); const a = rnd(0, 6.28), d = rnd(60, 160); col.setRGB(...W.bolt); this.bolt(focus.x + Math.cos(a) * d, focus.z + Math.sin(a) * d, col.getHex(), 160, 0.7); this.struck = true; }
    }
    if (this.rich) { if (this.lit.length > 3) this.lit.sort((a, b) => Math.hypot(a.x - this.g.cam.position.x, a.z - this.g.cam.position.z) - Math.hypot(b.x - this.g.cam.position.x, b.z - this.g.cam.position.z)); this.air(); this.sky.u.uFlash.value = this.g.skyU.uFlash.value * 0.6; }
    this.lit.length = 0; this.flames.flush(); this.debris.update(dt);
    this.glow.update(dt); this.smoke.update(dt); this.arrows.update(dt); this.ribbon.draw(this.g.cam.position);
  }
}
