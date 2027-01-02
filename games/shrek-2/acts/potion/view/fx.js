// Soft effects that belong to act 2's sets and props: smoke plumes, halos, soap bubbles, light beams.
import * as THREE from '../../../vendor/three.module.min.js';
import { G } from './mats.js';

const FALLBACK = { s2SunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() }, s2SunColor: { value: new THREE.Color(3, 3, 3) }, s2Ambient: { value: new THREE.Color(0.4, 0.45, 0.5) }, s2Fog: { value: new THREE.Vector4(0.5, 0.6, 0.7, 0.002) } };
const HEAD = `uniform float potT; uniform vec3 s2SunDir, s2SunColor, s2Ambient; uniform vec4 s2Fog;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fb(vec2 p){ return vn(p) * .55 + vn(p * 2.1 + 3.1) * .3 + vn(p * 4.3 + 7.7) * .15; }\n`;

export function shader(R, vert, frag, uni = {}, o = {}) {
  const U = R.uniforms || FALLBACK;
  const m = new THREE.ShaderMaterial({
    uniforms: { potT: G.potT, s2SunDir: U.s2SunDir, s2SunColor: U.s2SunColor, s2Ambient: U.s2Ambient, s2Fog: U.s2Fog, ...uni },
    vertexShader: HEAD + vert, fragmentShader: HEAD + frag, transparent: true, depthWrite: false, ...o,
  });
  m.userData.noshade = true; return m;
}
const u = value => ({ value });

// Smoke rising from points. list: [{ pos, color, size, rise, drift:[x,z], n }]
export function plumes(R, list, o = {}) {
  const P = [], C = [], A = [], B = [], I = []; let n = 0;
  for (const [k, s] of list.entries()) {
    const c = new THREE.Color(s.color || '#cccccc'), N = s.n || 14;
    for (let i = 0; i < N; i++) {
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        P.push(...s.pos); C.push(c.r, c.g, c.b); A.push(x, y, i / N, (k * 7.13 + i * 3.7) % 50); B.push(s.size || 3, s.rise || 30, ...(s.drift || [30, 5]));
      }
      I.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('pa', new THREE.Float32BufferAttribute(A, 4)); g.setAttribute('pb', new THREE.Float32BufferAttribute(B, 4)); g.setIndex(I);
  const m = shader(R, `attribute vec4 pa, pb; attribute vec3 color; uniform vec2 pk; varying vec4 vA; varying vec3 vC; varying float vF;
void main(){ float t = fract(pa.z + potT * pk.x); float s = pb.x * (.7 + 3.6 * t);
  vec3 c = position + vec3(pb.z * t * t, pb.y * (1. - (1. - t) * (1. - t)), pb.w * t * t) + vec3(sin(pa.w * 3.), cos(pa.w * 5.), sin(pa.w)) * s * .25;
  vec4 w = modelMatrix * vec4(c, 1.); vec4 v = viewMatrix * w; float a = pa.w + t * 1.5;
  v.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * pa.xy * s; gl_Position = projectionMatrix * v;
  vA = vec4(pa.xy, t, pa.w); vC = color; vF = min(.8, 1. - exp(-s2Fog.a * length(v.xyz))); }`,
  `uniform vec2 pk; varying vec4 vA; varying vec3 vC; varying float vF;
void main(){ float r = length(vA.xy); float nz = fb(vA.xy * 1.6 + vA.w);
  float a = smoothstep(1., .2, r + (nz - .5) * .9) * smoothstep(0., .08, vA.z) * (1. - smoothstep(.55, 1., vA.z)) * pk.y;
  if (a < .004) discard;
  vec3 base = mix(vC, vec3(.7), .25 + smoothstep(.2, 1., vA.z) * .6);
  vec3 col = base * (s2Ambient * 1.3 + s2SunColor * (.12 + .16 * nz));
  gl_FragColor = vec4(mix(col, s2Fog.rgb, vF), a); }`, { pk: u(new THREE.Vector2(o.speed ?? 0.06, o.opacity ?? 0.75)) });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 15; mesh.userData.ownMat = true;
  return mesh;
}

// Camera-facing additive halo.
const quad = new THREE.PlaneGeometry(2, 2);
export function halo(R, color, size = 1, k = 1) {
  const m = shader(R, `uniform float hs; varying vec2 vU; void main(){ vU = position.xy; vec4 v = modelViewMatrix * vec4(0, 0, 0, 1); v.xy += position.xy * hs * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * v; }`,
    `uniform vec3 hc; uniform float hk; varying vec2 vU; void main(){ float r = length(vU); float a = pow(max(0., 1. - r), 2.5); gl_FragColor = vec4(hc * a * hk, 1.); }`,
    { hs: u(size), hc: u(new THREE.Color(color)), hk: u(k) }, { blending: THREE.AdditiveBlending });
  const mesh = new THREE.Mesh(quad, m); mesh.frustumCulled = false; mesh.renderOrder = 16; mesh.userData.k = m.uniforms.hk; return mesh;
}

// Iridescent soap film.
export function bubbleMat(R, color = '#c0a0ff') {
  return shader(R, `varying vec3 vN, vV, vP; void main(){ vP = position; vec3 p = position * (1. + .015 * sin(potT * 3. + position.y * 4. + position.x * 3.)); vec4 v = modelViewMatrix * vec4(p, 1.); vN = normalMatrix * normal; vV = -v.xyz; gl_Position = projectionMatrix * v; }`,
    `uniform vec3 bc; uniform float bk; varying vec3 vN, vV, vP;
void main(){ vec3 n = normalize(vN), v = normalize(vV); float f = 1. - abs(dot(n, v));
  float w = fb(vP.xy * 2. + vP.z + potT * .2); vec3 ir = .5 + .5 * cos(6.283 * (f * 1.3 + w * 1.2 + vec3(0., .33, .67)));
  float sp = pow(max(dot(reflect(-v, n), normalize(vec3(-.5, .7, .5))), 0.), 60.) + .4 * pow(max(dot(reflect(-v, n), normalize(vec3(.6, -.3, .7))), 0.), 30.);
  vec3 col = mix(ir, bc, .45) * (.15 + 1.6 * pow(f, 2.5)) + vec3(sp * 3.);
  gl_FragColor = vec4(col * bk * (.6 + dot(s2Ambient, vec3(.33)) * 1.5), 1.); }`, { bc: u(new THREE.Color(color)), bk: u(1) }, { blending: THREE.AdditiveBlending });
}

// Additive beam along +Y from 0 to 1, radius 1 at the far end.
export function beam(R, color, k = 1, r0 = 0.3) {
  const g = new THREE.CylinderGeometry(1, r0, 1, 16, 1, true).translate(0, 0.5, 0);
  const m = shader(R, `varying vec3 vN, vV; varying vec2 vU; void main(){ vU = uv; vec4 v = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -v.xyz; gl_Position = projectionMatrix * v; }`,
    `uniform vec3 bc; uniform float bk; varying vec3 vN, vV; varying vec2 vU;
void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float s = .6 + .6 * vn(vec2(vU.x * 24., vU.y * 2. - potT * .8));
  gl_FragColor = vec4(bc * bk * pow(f, 2.) * s * (1. - vU.y) * smoothstep(0., .05, vU.y), 1.); }`, { bc: u(new THREE.Color(color)), bk: u(k) }, { blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 16; mesh.userData.k = m.uniforms.bk; mesh.userData.ownMat = true; return mesh;
}

// ---------------------------------------------------------------- batched air
// Many soft sprites in one draw: halos around lamps, vapour off vats, drifting motes and embers.
// list: [{ pos, color, size, k, kind: 'halo'|'vapour'|'mote'|'ember', n, rise, spread, speed }]
const AIR = { halo: 0, vapour: 1, mote: 2, ember: 3 };
export function air(R, list, o = {}) {
  if (!list?.length || !R.fx || !R.glsl?.fx || (R.q?.level ?? 0) < 1) return null;
  const P = [], C = [], A = [], B = [], D = [], I = []; let n = 0, seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const dens = (R.q.level < 2 ? 0.5 : 1) * (o.density ?? 1);
  for (const s of list) {
    const kind = AIR[s.kind || 'halo'], c = new THREE.Color(s.color || '#ffc080').multiplyScalar(s.k ?? 1);
    const cnt = kind ? Math.max(1, Math.round((s.n || 8) * dens)) : 1;
    for (let i = 0; i < cnt; i++) {
      const ph = (i + rnd() * 0.8) / cnt, sd = rnd() * 100;
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        P.push(...s.pos); C.push(c.r, c.g, c.b); A.push(x, y, ph, sd);
        B.push(s.size || 1, kind, s.rise ?? 3, s.spread ?? 1); D.push(s.speed ?? 0.1, 0);
      }
      I.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('pa', new THREE.Float32BufferAttribute(A, 4)); g.setAttribute('pb', new THREE.Float32BufferAttribute(B, 4)); g.setAttribute('pd', new THREE.Float32BufferAttribute(D, 2)); g.setIndex(I);
  const head = R.glsl.fx + 'uniform float potT; uniform vec4 potAir;\nvarying vec4 vA; varying vec3 vC; varying vec3 vD;\n';
  const m = new THREE.ShaderMaterial({
    uniforms: { ...R.fx.uniforms, potT: G.potT, potAir: u(new THREE.Vector4(1, 1, 1, o.gain ?? 1)) },
    vertexShader: head + `attribute vec4 pa, pb; attribute vec2 pd; attribute vec3 color;
void main(){
  float kind = pb.y, t = fract(pa.z + potT * pd.x), sd = pa.w, s = pb.x, a = 1.;
  vec3 h = fract(sin(vec3(sd * 12.9898, sd * 78.233, sd * 37.719)) * 43758.5453);
  vec3 c = position;
  if (kind > .5) {
    float ang = h.x * 6.283 + t * 1.5;
    c += vec3(cos(ang), 0., sin(ang)) * pb.w * sqrt(h.y);
    c.y += pb.z * t;
    c.x += sin(potT * .7 + sd) * pb.w * .3 * t; c.z += cos(potT * .6 + sd * 1.3) * pb.w * .3 * t;
    a = smoothstep(0., .15, t) * (1. - smoothstep(.5, 1., t));
    if (kind < 1.5) s *= .5 + 1.3 * t;
    else if (kind < 2.5) { c.y = position.y + pb.z * (h.z - .5) + sin(potT * .3 + sd) * .4; c.x += sin(potT * .21 + sd * 2.) * .6; a = .5 + .5 * sin(potT * (1. + h.x * 2.) + sd); }
    else a *= .6 + .4 * sin(potT * 9. + sd * 5.);
  }
  vec4 w = modelMatrix * vec4(c, 1.); vec4 v = viewMatrix * w;
  float r = kind > .5 && kind < 1.5 ? sd + t : 0.;
  v.xy += mat2(cos(r), sin(r), -sin(r), cos(r)) * pa.xy * s;
  if (kind < .5) v.z += min(s * .5, max(-v.z - .5, 0.));
  gl_Position = projectionMatrix * v;
  float d = -v.z;
  a *= smoothstep(s * .5, s * 2.5 + 1., d) * (1. - s2FogAt(w.xyz).a);
  vA = vec4(pa.xy, t, sd); vC = color * a * potAir.rgb * potAir.a; vD = vec3(d, kind, s);
}`,
    fragmentShader: head + R.glsl.depth + `void main(){
  float r = length(vA.xy); if (r > 1.) discard;
  float a;
  if (vD.y < .5) a = pow(1. - r, 3.) + .6 * pow(1. - r, 10.);
  else if (vD.y < 1.5) { vec2 q = vA.xy * .35 + vA.w; float nz = texture2D(s2Noise, q + vec2(0., -vA.z * .3)).r * .65 + texture2D(s2Noise, q * 2.3 + .4).g * .35;
    a = smoothstep(1., .1, r) * smoothstep(.3, .75, nz + .25 * (1. - r)) * (1. - vA.z * .6); }
  else a = pow(1. - r, 2.);
  a *= s2Soft(vD.x, vD.y < .5 ? vD.z * .6 : max(vD.z, .2));
  gl_FragColor = vec4(vC * a, 1.);
}`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  m.userData.noshade = true;
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 16; mesh.userData.ownMat = true; mesh.userData.air = m.uniforms.potAir.value;
  R.fx.layer(mesh);
  return mesh;
}

// Billowing chimney smoke: dense puffs that climb, lean into the wind and swell, each lit as a lump with a shaded underside.
// list: [{ pos, color, size, rise, drift:[x,z], n, k, fade (how far the colour greys with age) }]
export function billows(R, list, o = {}) {
  if (!R.fx || !R.glsl?.fx) return plumes(R, list, o);
  const P = [], C = [], A = [], B = [], D = [], I = []; let n = 0;
  // Oldest puffs first, so the young, dense ones sit in front.
  const maxN = Math.max(...list.map(s => s.n || 16));
  for (let i = maxN - 1; i >= 0; i--) for (const [k, s] of list.entries()) {
    const N = s.n || 16; if (i >= N) continue;
    const c = new THREE.Color(s.color || '#cccccc');
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      P.push(...s.pos); C.push(c.r, c.g, c.b); A.push(x, y, i / N + k * 0.37, (k * 7.13 + i * 3.71) % 50);
      B.push(s.size || 3, s.rise || 30, ...(s.drift || [30, 5])); D.push(s.k ?? 1, s.fade ?? 0.6, s.grow ?? 3.2);
    }
    I.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('pa', new THREE.Float32BufferAttribute(A, 4)); g.setAttribute('pb', new THREE.Float32BufferAttribute(B, 4)); g.setAttribute('pd', new THREE.Float32BufferAttribute(D, 3)); g.setIndex(I);
  const head = R.glsl.fx + 'uniform float potT; uniform vec4 pk;\nvarying vec4 vA; varying vec4 vC; varying vec4 vF; varying vec3 vL; varying vec2 vS;\n';
  const m = new THREE.ShaderMaterial({
    uniforms: { ...R.fx.uniforms, potT: G.potT, pk: u(new THREE.Vector4(o.speed ?? 0.05, o.opacity ?? 0.8, o.glow ?? 0, o.fog ?? 1)) },
    vertexShader: head + `attribute vec4 pa, pb; attribute vec3 pd, color;
void main(){
  float t = fract(pa.z + potT * pk.x), sd = pa.w, s = pb.x * (.75 + pd.z * pow(t, .8));
  vec3 h = fract(sin(vec3(sd * 12.9898, sd * 78.233, sd * 37.719)) * 43758.5453) - .5;
  float bend = t * t * (1.6 - .6 * t);
  vec3 c = position + vec3(pb.z * bend, pb.y * (1. - pow(1. - t, 2.2)), pb.w * bend);
  c += h * s * vec3(.6, .45, .6) + vec3(sin(t * 7. + position.x), 0., cos(t * 5. + position.z)) * pb.x * t * 1.5;
  vec4 w = modelMatrix * vec4(c, 1.); vec4 v = viewMatrix * w;
  v.xy += pa.xy * s; gl_Position = projectionMatrix * v;
  float l = dot(color, vec3(.3, .6, .1));
  vec3 base = mix(color, vec3(.42, .41, .43) * (.7 + l), smoothstep(.05, .8, t) * pd.y);
  float a = smoothstep(0., .05, t) * (1. - smoothstep(.45, 1., t)) * pk.y * pd.x;
  vA = vec4(pa.xy, t, sd); vC = vec4(base, a);
  vF = s2FogAt(w.xyz); vF.a *= pk.w;
  vL = vec3(-v.z, s, pk.z * (1. - smoothstep(0., .35, t)));
  vec3 sv = (viewMatrix * vec4(s2SunDir, 0.)).xyz; vS = sv.xy;
}`,
    fragmentShader: head + R.glsl.depth + `
float den(vec2 q, vec2 o){ return texture2D(s2Noise, q * .32 + o).r * .6 + texture2D(s2Noise, q * .85 + o * 1.7).g * .28 + texture2D(s2Noise, q * 2.1 + o).b * .12; }
void main(){
  vec2 q = vA.xy; float r = length(q); if (r > 1.) discard;
  float an = vA.w + vA.z * 1.2; mat2 rot = mat2(cos(an), sin(an), -sin(an), cos(an)); vec2 o = vec2(vA.w * .37, vA.w * .71);
  float d = den(rot * q, o);
  float body = (1. - r * r) * 1.1 + (d - .5) * 1.5 - .3 - vA.z * .25;
  float a = smoothstep(0., .8, body) * vC.a * s2Soft(vL.x, vL.y * .5);
  if (a < .004) discard;
  vec2 ld = normalize(vS + vec2(0., .35));
  float d2 = den(rot * (q + ld * .22), o);
  float lit = clamp(.55 + dot(q, ld) * .5 + (d - d2) * 2.5, 0., 1.);
  vec3 col = vC.rgb * (s2Ambient * (.75 + .35 * q.y) + s2SunColor * .3183 * (.12 + .75 * lit)) + vC.rgb * vL.z;
  gl_FragColor = vec4(mix(col, vF.rgb, vF.a), a);
}`,
    transparent: true, depthWrite: false,
  });
  m.userData.noshade = true;
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 15; mesh.userData.ownMat = true;
  R.fx.layer(mesh);
  return mesh;
}

// Heavy glowing vapour that wells out of a cauldron, pours over its rim and creeps across the floor,
// with a thinner column rising above. userData.color and userData.k (strength) can be driven.
export function cauldronMist(R, pos, o = {}) {
  if (!R.fx || !R.glsl?.fx || (R.q?.level ?? 0) < 1) return null;
  const N = Math.round((o.n || 90) * (R.q.level < 2 ? 0.5 : 1)), rad = o.radius || 1.2, P = [], A = [], I = [];
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < N; i++) {
    const kind = i % 4 === 0 ? 1 : 0, ph = i / N, sd = rnd() * 100;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(...pos); A.push(x, y, ph, sd + kind * 1000); }
    I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('pa', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I);
  const head = R.glsl.fx + 'uniform float potT; uniform vec4 pk; uniform vec3 pc;\nvarying vec4 vA; varying vec4 vC;\n';
  const m = new THREE.ShaderMaterial({
    uniforms: { ...R.fx.uniforms, potT: G.potT, pc: u(new THREE.Color(o.color || '#ff50c8')), pk: u(new THREE.Vector4(rad, o.drop || 1.5, 1, o.gain ?? 1)) },
    vertexShader: head + `attribute vec4 pa;
void main(){
  float up = step(500., pa.w), sd = mod(pa.w, 1000.);
  float t = fract(pa.z * 7.31 + potT * (up > .5 ? .09 : .07));
  vec3 h = fract(sin(vec3(sd * 12.9898, sd * 78.233, sd * 37.719)) * 43758.5453);
  float an = h.x * 6.2832, R = pk.x, r, y, s, a, glow;
  // the overflow finds a few ways over the rim
  if (up < .5) an = floor(h.x * 5.) * 1.2566 + .4 + (h.z - .5) * .9;
  if (up > .5) {
    r = R * (.2 + .7 * h.y) * (1. + t * .8); y = .1 + t * 5.; an += t * 1.5; s = R * (.35 + .7 * t);
    a = smoothstep(0., .15, t) * (1. - smoothstep(.2, .8, t)) * .16; glow = 1. - t;
  } else {
    float fall = smoothstep(.16, .52, t), creep = smoothstep(.42, 1., t), swell = .8 + .35 * pk.z;
    r = R * mix(.2 + .55 * h.y, 1.12 + .3 * h.y, smoothstep(0., .28, t)) + creep * R * (.3 + 1.7 * h.y);
    y = (.3 + .25 * h.z) * swell * sin(min(t * 3.4, 1.) * 3.14) - (pk.y - .4) * fall + .2 * h.z * fall;
    an += (fract(h.x * 5.) - .5) * 1.8 * creep; s = R * (.4 + .28 * fall + .55 * creep) * (.7 + .6 * h.z) * swell;
    a = smoothstep(0., .1, t) * (1. - smoothstep(.5, 1., t)) * .4; glow = 1. - .8 * t;
  }
  vec3 c = position + vec3(cos(an) * r, y, sin(an) * r);
  vec4 w = modelMatrix * vec4(c, 1.); vec4 v = viewMatrix * w;
  v.xy += pa.xy * s * vec2(1. + (up > .5 ? 0. : .5 * smoothstep(.4, 1., t)), 1.); gl_Position = projectionMatrix * v;
  vA = vec4(pa.xy, t, sd); vC = vec4(a * pk.z * (1. - s2FogAt(w.xyz).a) * smoothstep(.5, 2.5, -v.z), glow * pk.w, -v.z, s);
}`,
    fragmentShader: head + R.glsl.depth + `void main(){
  float r = length(vA.xy); if (r > 1.) discard;
  float an = vA.w + vA.z * 2.; vec2 q = mat2(cos(an), sin(an), -sin(an), cos(an)) * vA.xy; vec2 o = vec2(vA.w * .37, vA.w * .11);
  float d0 = texture2D(s2Noise, q * .13 + o).r, d = d0 * .7 + texture2D(s2Noise, q * .32 + o * 1.3).g * .3;
  float d2 = texture2D(s2Noise, q * .13 + o + vec2(.02, .03)).r;
  float a = smoothstep(0., .9, (1. - r * r) * 1.2 + (d - .5) * 1.3 - .35) * min(vC.x, .8) * s2Soft(vC.z, vC.w * .6);
  if (a < .004) discard;
  // lit from the brew below and within, so each billow has a bright belly and a dusky crown
  float l = clamp(.65 - vA.y * .3 + (d0 - d2) * 2.5 + (d - .5) * .6, .2, 1.2);
  vec3 col = pc * (s2Ambient * .5 + vC.y * (.3 + .95 * l)) + mix(pc, vec3(1.), .5) * vC.y * .15 * smoothstep(.75, 1.2, l);
  gl_FragColor = vec4(col, a);
}`,
    transparent: true, depthWrite: false,
  });
  m.userData.noshade = true;
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 15; mesh.userData.ownMat = true;
  mesh.userData.color = m.uniforms.pc.value; mesh.userData.k = m.uniforms.pk.value;
  R.fx.layer(mesh);
  return mesh;
}
