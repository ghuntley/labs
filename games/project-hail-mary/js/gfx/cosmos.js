// Planets, stars, streams of light and the ships that cross them.
import * as THREE from 'three';
import { fbm2, noise2, noiseTex, litMat } from './kit.js';
import { atmos, patch, look } from './atmos.js';
import { model, info } from './models.js';
import { rng, TAU, clamp } from '../util.js';

const PI = Math.PI;
const own = (k, m) => { m.userData.ownGeo = m.userData.ownMat = true; k?.root.add(m); return m; };
const NOISE3 = `
float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm3(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n3(p); p = p * 2.03 + 1.7; a *= 0.5; } return s; }`;

const PLANETS = { earth: [0, '#5090ff'], venus: [1, '#f0c080'], adrian: [2, '#58c890'], erid: [3, '#e09050'], rock: [4, '#806050'] };
/** A procedural planet lit by a sun of its own. */
export function planet(r, kind = 'earth', sun = new THREE.Vector3(-1, 0.4, 0.6), o = {}) {
  const g = new THREE.Group(), [K, halo] = PLANETS[kind] || PLANETS.rock;
  const uSun = { value: sun.clone().normalize() }, uHot = { value: o.hot || 0 };
  const mat = patch(new THREE.MeshStandardMaterial({ roughness: 0.9, fog: false }), 'planet', sh => {
    Object.assign(sh.uniforms, { uSun, uK: { value: K }, uR: { value: r }, uHot, uSeedP: { value: o.seed || 0 } });
    sh.vertexShader = 'varying vec3 vP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;');
    sh.fragmentShader = `uniform vec3 uSun; uniform float uTime, uK, uR, uHot, uSeedP; varying vec3 vP; ${NOISE3}\n` + sh.fragmentShader
      .replace('#include <map_fragment>', `vec3 p = normalize(vP); vec3 sunV = normalize((viewMatrix * vec4(uSun, 0.0)).xyz);
  float L = dot(normalize(vNormal), sunV); float lit = smoothstep(-0.15, 0.5, L);
  vec3 c, e = vec3(0.0), atm = vec3(0.3, 0.55, 1.0); float pr = 0.9, ph = 0.0;
  vec3 wq = vec3(fbm3(p * 2.5 + 4.0 + uSeedP), fbm3(p * 2.5 + 9.0), fbm3(p * 2.5 + 1.0)) - 0.5;
  if (uK < 0.5) { vec3 q = p + 0.5 * wq; float h = fbm3(q * 2.4) + (fbm3(p * 14.0) - 0.5) * 0.12; float land = smoothstep(0.52, 0.535, h);
    float dry = smoothstep(0.4, 0.62, fbm3(p * 5.0 + 2.0) + (0.35 - abs(abs(p.y) - 0.35)) * 0.5);
    vec3 gr = mix(vec3(0.07, 0.12, 0.05), vec3(0.32, 0.25, 0.15), dry) * (0.7 + 0.6 * fbm3(p * 20.0));
    c = mix(vec3(0.015, 0.05, 0.14) + vec3(0.0, 0.06, 0.08) * smoothstep(0.46, 0.52, h), gr, land);
    c = mix(c, vec3(0.8), smoothstep(0.8, 0.88, abs(p.y) + (h - 0.5) * 0.3));
    float cl = smoothstep(0.5, 0.78, fbm3(q * 3.5 + vec3(uTime * 0.01, 0.0, 0.0)) + (fbm3(p * 12.0) - 0.5) * 0.2); c = mix(c, vec3(0.85), cl * 0.8);
    pr = mix(mix(0.45, 0.85, land), 0.95, cl * 0.8); ph = max(h - 0.52, 0.0) * land * (1.0 - cl);
    e = vec3(1.0, 0.6, 0.25) * land * step(0.72, n3(p * 40.0)) * (1.0 - lit) * 0.8; }
  else if (uK < 1.5) { float b = fbm3(vec3(p.x * 1.6, p.y * 4.0 + abs(p.x) * 0.8, p.z * 1.6) + wq * 1.5); c = mix(vec3(0.55, 0.38, 0.2), vec3(0.9, 0.78, 0.55), smoothstep(0.3, 0.7, b)); atm = vec3(1.0, 0.8, 0.5); pr = 1.0; }
  else if (uK < 2.5) { // Adrian: pale green depths under thin white cloud
    float sc = uR > 50.0 ? 2.6 : 1.0;
    vec3 q = vec3(p.x * 2.0, p.y * 6.0, p.z * 2.0) * sc + wq * 1.4;
    float b = fbm3(q); float fine = fbm3(q * 4.0 + 3.0);
    c = mix(vec3(0.025, 0.11, 0.08), vec3(0.16, 0.38, 0.22), smoothstep(0.32, 0.7, b + (fine - 0.5) * 0.35));
    c = mix(c, vec3(0.06, 0.22, 0.22), smoothstep(0.45, 0.65, fbm3(vec3(p.y * 9.0 * sc, 1.0, 2.0) + wq * 0.4)) * 0.7);
    c = mix(c, vec3(0.3, 0.42, 0.2), smoothstep(0.58, 0.75, fine) * 0.4);
    float cl = smoothstep(0.54, 0.78, fbm3(vec3(p.x * 3.0, p.y * 10.0, p.z * 3.0) * sc + wq * 2.2 + vec3(uTime * 0.004, 0.0, 0.0)) + (fine - 0.5) * 0.15);
    c = mix(c, vec3(0.62, 0.7, 0.64), cl * 0.7); atm = vec3(0.3, 0.85, 0.55); pr = 1.0;
    e = vec3(1.6, 0.35, 0.12) * uHot * (0.4 + b) * smoothstep(0.2, 0.9, p.y); }
  else if (uK < 3.5) { float b = fbm3(vec3(p.x * 2.5, p.y * 9.0, p.z * 2.5) + wq * 2.0); float f2 = fbm3(p * 10.0 + wq * 3.0);
    c = mix(vec3(0.22, 0.12, 0.07), vec3(0.72, 0.48, 0.28), smoothstep(0.3, 0.7, b)); c = mix(c, vec3(0.5, 0.45, 0.4), smoothstep(0.55, 0.75, f2) * 0.6); atm = vec3(1.0, 0.6, 0.3); pr = 1.0;
    e = vec3(0.2, 0.9, 0.6) * smoothstep(0.75, 0.85, abs(p.y)) * (1.0 - smoothstep(0.86, 0.95, abs(p.y))) * f2 * 1.5; }
  else { float h = fbm3(p * 3.0 + uSeedP) + (fbm3(p * 16.0) - 0.5) * 0.3; c = mix(vec3(0.18, 0.15, 0.13), vec3(0.5, 0.42, 0.35), smoothstep(0.3, 0.7, h)); ph = h * 0.8; atm = vec3(0.3, 0.25, 0.2); }
  diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = pr;')
      .replace('#include <normal_fragment_maps>', `{ vec3 q = -vViewPosition, dx = dFdx(q), dy = dFdy(q), r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1), hh = ph * uR * 0.12;
  normal = normalize(abs(det) * normal - sign(det) * (dFdx(hh) * r1 + dFdy(hh) * r2)); }`)
      .replace('#include <emissivemap_fragment>', `float f = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewPosition)), 0.0), 3.0);
  totalEmissiveRadiance = e + atm * f * (0.05 + lit) * (uR > 50.0 ? 0.55 : 0.8);`)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.slice(0, THREE.ShaderChunk.lights_fragment_begin.indexOf('#if ( NUM_POINT_LIGHTS')) + `
  directLight.direction = sunV; directLight.visible = true; directLight.color = vec3(1.0, 0.97, 0.92) * (uK > 1.5 && uK < 2.5 ? 3.0 : 3.6);
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  reflectedLight.directDiffuse += c * lit * (uK > 1.5 && uK < 2.5 ? 0.25 : 0.5);
  vec3 irradiance = vec3(0.03), iblIrradiance = vec3(0.0), radiance = vec3(0.0), clearcoatRadiance = vec3(0.0);`)
      .replace('#include <lights_fragment_maps>', '');
  }, { plain: true });
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 64, 40), mat); m.userData.ownGeo = m.userData.ownMat = true; g.add(m);
  const H = new THREE.Mesh(new THREE.SphereGeometry(r * (r > 50 ? 1.06 : 1.1), 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uG: { value: r > 50 ? 3.1 : 2.4 }, uSun, uC: { value: new THREE.Color(halo).multiplyScalar(r > 50 ? 0.7 : 1) } }, vertexShader: VS_N,
    fragmentShader: 'uniform vec3 uSun, uC; uniform float uG; varying vec3 vN, vV; void main(){ float d = -dot(normalize(vN), vV); float a = pow(clamp(d * uG, 0.0, 1.0), 2.5); gl_FragColor = vec4(uC * a * (0.15 + smoothstep(-0.4, 0.5, dot(normalize(vN), uSun))), 1.0); }' }));
  H.userData.ownGeo = H.userData.ownMat = true; g.add(H);
  g.userData.spin = m; g.userData.hot = uHot; g.userData.sun = uSun; return g;
}
const VS_N = 'varying vec3 vN, vV, vP; varying vec2 vU; void main(){ vP = position; vU = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }';

/** A soft camera-facing glow. */
export function halo(size, col = '#ffd8a0', a = 1, o = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: o.test !== false, blending: THREE.AdditiveBlending,
    uniforms: { uC: { value: new THREE.Color(col) }, uA: { value: a }, uS: { value: size }, uRays: { value: o.rays || 0 }, uCore: { value: o.core ?? 1 } },
    vertexShader: 'uniform float uS; varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mv.xy += position.xy * uS * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform vec3 uC; uniform float uA, uRays, uCore; varying vec2 vU; void main(){ float d = length(vU); float g = exp(-d * 5.0) * 0.6 + exp(-d * 18.0) * 1.5 * uCore;
      g += uRays * (exp(-abs(vU.y) * 60.0) + exp(-abs(vU.x) * 60.0)) * (1.0 - d) * 0.5; g *= smoothstep(1.0, 0.6, d); gl_FragColor = vec4(uC * g * uA, 1.0); }` }));
  m.frustumCulled = false; m.userData.ownGeo = m.userData.ownMat = true; m.renderOrder = 8; return m;
}

/** A star with a boiling surface, spots and a corona. */
export function sun(r, col = '#ffb060', o = {}) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 64, 40), new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Color(col) }, uTime: atmos.uTime, uK: { value: o.k ?? 2.2 }, uSpots: { value: o.spots ?? 1 } }, vertexShader: VS_N,
    fragmentShader: `uniform vec3 uC; uniform float uTime, uK, uSpots; varying vec3 vN, vV, vP; ${NOISE3}
void main(){ vec3 p = normalize(vP); float mu = max(dot(normalize(vN), normalize(vV)), 0.0);
  vec3 w = vec3(fbm3(p * 4.0 + uTime * 0.02), fbm3(p * 4.0 + 5.0), 0.0) - 0.5;
  float gr = fbm3(p * 14.0 + w + uTime * 0.03), fine = n3(p * 60.0 + uTime * 0.1) * 0.6 + n3(p * 110.0) * 0.4, big = fbm3(p * 3.0 + 7.0);
  float spot = smoothstep(0.63, 0.69, big) * uSpots * smoothstep(0.7, 0.3, abs(p.y));
  float v = smoothstep(0.25, 0.75, gr + (fine - 0.5) * 0.35 + (big - 0.5) * 0.3);
  vec3 c = mix(uC * vec3(1.0, 0.5, 0.22), mix(uC, vec3(1.0, 0.9, 0.7), 0.35), v * 0.85);
  c = mix(c * vec3(1.0, 0.55, 0.3), c, pow(mu, 0.6));
  c *= (0.3 + 0.8 * pow(mu, 0.55)) * (1.0 - spot * 0.85);
  gl_FragColor = vec4(c * uK, 1.0); }` }));
  m.userData.ownGeo = m.userData.ownMat = true; g.add(m);
  g.add(halo(r * (o.halo || 7), col, o.glow ?? 1.2, { core: 0.2, rays: o.rays ?? 0.5 }));
  g.userData.spin = m; return g;
}

/** A glowing stream along a curve: the Petrova line. */
export function stream(pts, r0, r1, col = '#ff3020', o = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), n = 64, seg = 12, P = [], N = [], U = [], I = [];
  const fr = curve.computeFrenetFrames(n, false);
  for (let i = 0; i <= n; i++) {
    const t = i / n, c = curve.getPointAt(t), r = r0 + (r1 - r0) * t * t;
    for (let j = 0; j <= seg; j++) { const a = j / seg * TAU, d = fr.normals[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(fr.binormals[i], Math.sin(a)); P.push(c.x + d.x * r, c.y + d.y * r, c.z + d.z * r); N.push(d.x, d.y, d.z); U.push(j / seg, t); }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uC: { value: new THREE.Color(col) }, uA: { value: o.a ?? 1 }, uTime: atmos.uTime, tN: { value: noiseTex() }, uCut: { value: o.cut ?? 2 }, uFlow: { value: o.flow ?? 0.05 } }, vertexShader: VS_N,
    fragmentShader: `uniform vec3 uC; uniform float uA, uTime, uCut, uFlow; uniform sampler2D tN; varying vec3 vN, vV; varying vec2 vU;
void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.0);
  float n = texture2D(tN, vec2(vU.x * 2.0, vU.y * 1.5 - uTime * uFlow)).r + texture2D(tN, vec2(vU.x * 5.0, vU.y * 4.0 - uTime * uFlow * 2.0)).g * 0.5;
  float e = smoothstep(0.0, 0.06, vU.y) * smoothstep(1.0, 0.85, vU.y) * smoothstep(uCut, uCut - 0.01, vU.y);
  gl_FragColor = vec4(uC * f * (0.3 + n * 1.2) * e * uA, 1.0); }` }));
  m.userData.ownGeo = m.userData.ownMat = true; m.renderOrder = 7; m.userData.curve = curve; return m;
}

/** Engine exhaust running down local -z from the origin. */
export function plume(r, len, col = '#ff4a28', a = 1) {
  const g = new THREE.Group(), U = { uC: { value: new THREE.Color(col) }, uA: { value: a }, uTime: atmos.uTime, tN: { value: noiseTex() } };
  for (const [k, core] of [[1, 0], [0.45, 1]]) {
    const geo = new THREE.CylinderGeometry(r * k * 0.8, r * k * (core ? 0.3 : 1.5), len * (core ? 0.6 : 1), 20, 8, true).translate(0, -len * (core ? 0.3 : 0.5), 0).rotateX(PI / 2);
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { ...U, uCore: { value: core } }, vertexShader: VS_N,
      fragmentShader: `uniform vec3 uC; uniform float uA, uTime, uCore; uniform sampler2D tN; varying vec3 vN, vV; varying vec2 vU;
void main(){ float t = 1.0 - vU.y; float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
  float n = texture2D(tN, vec2(vU.x * 3.0, t * 1.2 - uTime * 2.5)).r;
  float body = pow(1.0 - t, 1.8) * (0.6 + 0.8 * n) * smoothstep(0.0, 0.03, t);
  vec3 c = mix(uC, vec3(1.0, 0.85, 0.7), uCore * 0.6 + (1.0 - t) * 0.25);
  gl_FragColor = vec4(c * f * body * uA * (1.4 + uCore * 2.0), 1.0); }` }));
    m.userData.ownGeo = m.userData.ownMat = true; m.renderOrder = 7; g.add(m);
  }
  const h = halo(r * 7, col, a * 1.2); g.add(h);
  g.userData.set = v => { U.uA.value = v; h.material.uniforms.uA.value = v * 1.2; g.visible = v > 0.01; };
  g.userData.set(a); return g;
}

/** The Hail Mary, nose toward +z. `split(gap, flip)` pays out the centrifuge cables. */
export function hailMary(o = {}) {
  const g = new THREE.Group(), crew = model('hm_crew', { own: true, glow: 1, rim: 0.5 }), tail = model('hm_tail', { own: true, glow: o.thrust ? 1 : 0.15, rim: 0.5 });
  crew.position.z = 8; g.add(crew, tail);
  const plumes = [], cables = [];
  for (let i = 0; i < 3; i++) { const a = PI / 2 + i * TAU / 3, p = plume(2.8, 45, '#ff4a28', o.thrust || 0); p.position.set(Math.cos(a) * 4.75, Math.sin(a) * 4.75, -27); tail.add(p); plumes.push(p); }
  const cm = new THREE.MeshStandardMaterial({ color: '#c8b080', roughness: 0.6 });
  for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1, 5).rotateX(PI / 2).translate(0, s * 3.9, 0.5), cm); c.visible = false; c.userData.ownGeo = true; g.add(c); cables.push(c); }
  cables[0].userData.ownMat = true;
  for (const i of o.gone || []) if (tail.userData.parts[i]) { tail.userData.parts[i].visible = false; plumes[i - 1].userData.gone = true; }
  Object.assign(g.userData, {
    crew, tail, plumes,
    thrust(v) { for (const p of plumes) p.userData.set(p.userData.gone ? 0 : v); tail.userData.U.uGlow.value = 0.15 + v; },
    split(gap, flip = 0) { crew.position.z = 8 + gap; crew.rotation.x = flip * PI; for (const c of cables) { c.visible = gap > 0.5; c.scale.z = Math.max(0.01, 8 + gap); } },
  });
  g.userData.thrust(o.thrust || 0);
  return g;
}
export function blipA(o = {}) {
  const g = model('blipa', { own: true, glow: o.thrust ? 1 : 0.1, rim: 0.5, scale: 0.12 });
  const p = plume(16, 160, '#ff5030', o.thrust || 0); p.position.z = -73; g.add(p);
  g.userData.thrust = v => { p.userData.set(v); g.userData.U.uGlow.value = 0.1 + v; };
  return g;
}
export function beetle(thrust = 0) {
  const g = model('beetle'); const p = plume(0.14, 3, '#ff5a30', thrust); p.position.z = -0.8; g.add(p); g.userData.thrust = v => p.userData.set(v); return g;
}