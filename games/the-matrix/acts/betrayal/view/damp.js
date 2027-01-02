// Weathering for the wet wall: grime and running water on its surfaces and on the people inside it,
// dust and drips hanging in the cavity, and the spray of a burst pipe in the bathroom.
import { THREE, once } from './core.js';
import { rng } from '../../../core/util.js';

/** Tileable noise: r broad, g medium, b fine, a streaks. */
function noiseTex() {
  return once('dampnoise', () => {
    const N = 256, r = rng(77), data = new Uint8Array(N * N * 4);
    const layer = (fx, fy) => {
      const L = Float32Array.from({ length: fx * fy }, r), out = new Float32Array(N * N);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const u = x / N * fx, v = y / N * fy, i = u | 0, j = v | 0; let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
        const i1 = (i + 1) % fx, j1 = (j + 1) % fy, p = L[j * fx + i] + (L[j * fx + i1] - L[j * fx + i]) * a, q = L[j1 * fx + i] + (L[j1 * fx + i1] - L[j1 * fx + i]) * a;
        out[y * N + x] = p + (q - p) * b;
      }
      return out;
    };
    const fbm = (f, n, sy = 1) => {
      const out = new Float32Array(N * N); let w = 0.5, tot = 0;
      for (let k = 0; k < n; k++, w *= 0.5, f *= 2) { const l = layer(f, Math.max(1, Math.round(f * sy))); for (let i = 0; i < out.length; i++) out[i] += l[i] * w; tot += w; }
      let lo = 1, hi = 0; for (let i = 0; i < out.length; i++) { out[i] /= tot; lo = Math.min(lo, out[i]); hi = Math.max(hi, out[i]); }
      for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo);
      return out;
    };
    [fbm(4, 4), fbm(12, 3), fbm(48, 2), fbm(24, 3, 0.12)].forEach((c, k) => { for (let i = 0; i < N * N; i++) data[i * 4 + k] = c[i] * 255; });
    const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    return t;
  });
}

// ---------------------------------------------------------------- surfaces
const SURF_PARS = /* glsl */`
uniform sampler2D btrNoise; uniform vec4 btrDamp; // grime, wet, time, haze
uniform vec3 btrHaze;
varying vec3 vBtrW;
float btrWet = 0.0; vec2 btrRun = vec2(0.0);
`;
const SURF = /* glsl */`
{
  vec3 bw = vBtrW;
  // Full strength inside the cavity, a lighter share in the rooms around it.
  float inside = (1.0 - smoothstep(0.8, 0.95, abs(bw.x))) * step(4.4, bw.y);
  vec2 uvw = vec2(bw.x + bw.z, bw.y);
  vec4 n1 = texture2D(btrNoise, uvw * 0.31), n2 = texture2D(btrNoise, uvw * 1.37 + 0.3);
  float gk = btrDamp.x * mix(0.45, 1.0, inside), wk = btrDamp.y * mix(0.35, 1.0, inside);
  float soot = smoothstep(0.35, 0.8, n1.r * 0.65 + n2.g * 0.45);
  float streak = smoothstep(0.5, 0.85, n1.a * 0.7 + n2.a * 0.4);
  vec3 c = diffuseColor.rgb;
  c *= mix(vec3(1.0), vec3(0.55, 0.53, 0.45), soot * gk);
  c = mix(c, c * vec3(0.75, 0.62, 0.45), streak * gk * 0.8);
  c = mix(c, c * 1.5 + vec3(0.03, 0.03, 0.025), smoothstep(0.72, 0.9, n2.b) * gk * 0.5);
  btrWet = clamp((smoothstep(0.42, 0.68, n1.g * 0.55 + n1.a * 0.6) + streak * 0.4) * wk, 0.0, 1.0);
  diffuseColor.rgb = c * mix(1.0, 0.75, btrWet);
  btrRun = texture2D(btrNoise, vec2(uvw.x * 2.3, uvw.y * 0.9 + btrDamp.z * 0.12)).gb - 0.5;
}
`;
/** Lay grime, damp streaks and a wet sheen over a standard material. `U` is shared by every surface of the set. */
export function weather(m, U) {
  if (!m?.isMeshStandardMaterial || m.userData.btrDamp) return m;
  m.userData.btrDamp = true;
  const own = m.userData.hook, key = own ? 'btr-damp|' + m.customProgramCacheKey() : 'btr-damp';
  m.onBeforeCompile = sh => {
    own?.(sh);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vBtrW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvBtrW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = SURF_PARS + sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + SURF)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.16, btrWet * 0.85); metalnessFactor *= 1.0 - btrWet * 0.5;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + vec3(btrRun * 0.35 * btrWet, 0.0));')
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, btrHaze, btrDamp.w * (1.0 - exp(-max(length(vViewPosition) - 0.8, 0.0) * 0.22)));\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => key;
  m.needsUpdate = true;
  return m;
}
export const dampUniforms = () => ({ btrNoise: { value: noiseTex() }, btrDamp: { value: new THREE.Vector4(1, 1, 0, 0) }, btrHaze: { value: new THREE.Color() } });

/** Weather every surface of a loaded model with copies of its shared materials. Returns the release. */
export function weatherModel(root, U) {
  const mine = new Map();
  root.traverse(o => {
    const m = o.material; if (!o.isMesh || m?.userData.kind !== 'std' || m.userData.blend || m.userData.glow) return;
    if (!mine.has(m)) mine.set(m, weather(m.clone(), U));
    o.material = mine.get(m);
  });
  return () => { for (const m of mine.values()) m.dispose(); };
}

// ---------------------------------------------------------------- people
const BODY = /* glsl */`
{
  vec3 bq = vRest + uFxT.z;
  vec4 bn = cTex(bq, vRestN, 5.0), bf = cTex(bq * vec3(1.0, 0.35, 1.0), vRestN, 11.0), bm = cTex(bq, vRestN, 26.0);
  float smear = smoothstep(0.5, 0.85, bn.r * 0.6 + bf.g * 0.4 + bm.b * 0.2) * btrGrime;
  float dust = smoothstep(0.6, 0.9, bf.r * 0.5 + bn.g * 0.5 + max(vRestN.y, 0.0) * 0.15) * btrGrime;
#ifdef C_SKIN
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.84, 0.8, 0.72), btrGrime);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.5, 0.42), smear * 0.7);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.28, 0.26, 0.22), dust * 0.25);
  roughnessFactor = mix(roughnessFactor, 0.7, dust * 0.6);
  // beads of water
  float bead = smoothstep(0.72, 0.84, bm.b) * btrGrime;
  cN.xy += (bm.rg - 0.5) * bead * 0.8;
  cCoat = max(cCoat, btrGrime * 0.15 * (1.0 - smear) + bead * 0.5); cCoatR = 0.2;
#else
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.6, 0.55, 0.48), smear * 0.7);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.15, 0.13), dust * 0.3);
  roughnessFactor = mix(roughnessFactor, 0.85, dust * 0.7);
  cCoat *= 1.0 - dust * 0.6;
#endif
}
`;
/** Soot, plaster dust and water on a figure. Works through the cast's own shaders and does nothing without them. */
export function soil(fig, k) {
  if (!fig?.mats) return;
  if (fig.btrGrime) { fig.btrGrime.value = k; return; }
  if (!(k > 0)) return;
  const U = fig.btrGrime = { value: k };
  let done = false;
  for (const m of fig.mats) {
    if (!/^(skin|body|wear)$/.test(m.userData.kind)) continue;
    // The renderer wraps each material's hook; slip in beneath that wrapper.
    const sym = Object.getOwnPropertySymbols(m).find(s => s.description === 'mxHook'), h = sym && m[sym];
    const inner = h?.inner || m.onBeforeCompile, key = h?.inner ? h.innerKey : m.customProgramCacheKey;
    if (!inner || !String(inner).includes('normal_fragment_maps')) continue;
    const fn = function (sh, r) {
      inner.call(this, sh, r);
      const at = '{\n#ifdef C_HAIR';
      if (!sh.fragmentShader.includes(at) || !sh.fragmentShader.includes('vec4 cTex(')) return;
      sh.uniforms.btrGrime = U;
      sh.fragmentShader = sh.fragmentShader.replace('float cAO = 1.0;', 'uniform float btrGrime;\nfloat cAO = 1.0;').replace(at, BODY + at);
    };
    const kf = function () { return (key ? key.call(this) : '') + '|btrg'; };
    if (h?.inner) { h.inner = fn; h.innerKey = kf; } else { m.onBeforeCompile = fn; m.customProgramCacheKey = kf; }
    m.needsUpdate = true; done = true;
  }
  if (!done && fig.skinP?.value) fig.skinP.value.w = Math.max(fig.skinP.value.w, k);
}
/** Keep every soiled actor's figure in step with `actor.data.grime`. */
export function soilAll(S) {
  S.ups.push((dt, g) => { for (const a of g.actors.values()) if (a.data.grime !== undefined) { const f = S.V.figure(a); if (f && (f.btrGrime?.value ?? 0) !== a.data.grime) soil(f, a.data.grime); } });
}

// ---------------------------------------------------------------- particles
/** `n` camera-facing quads, each with four random numbers in `seed`. */
function quads(n, seed) {
  const r = rng(seed), g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, r), 4));
  g.instanceCount = n; return g;
}
function additive(U, vert, frag) {
  const m = new THREE.ShaderMaterial({ uniforms: U, vertexShader: vert, fragmentShader: frag + '\n', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  m.userData.atmosphere = false; m.userData.noMx = true; return m;
}
const holder = (geo, mat, parent) => { const o = new THREE.Mesh(geo, mat); o.frustumCulled = false; o.userData.noGI = o.userData.noAO = true; o.renderOrder = 5; parent.add(o); return o; };

/**
 * Air in the cavity: drifting motes, falling drops and soft veils of dust, wrapped around the point
 * the camera looks at. `gain` converts exposed brightness to scene units.
 */
export function cavityAir(S, box) {
  const n = Math.round(260 * (S.q.particles ?? 1)), veils = S.q.detail > 0 ? 10 : 5;
  const U = { uT: { value: 0 }, uC: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector4(...box) }, uCol: { value: new THREE.Color() }, uK: { value: new THREE.Vector2(1, 1) }, uN: { value: noiseTex() } };
  const head = 'attribute vec4 seed; uniform float uT; uniform vec3 uC; uniform vec4 uBox; uniform vec2 uK; varying vec2 vQ; varying float vA; varying float vS;\n';
  const motes = additive(U, head + /* glsl */`
void main(){
  float drop = step(0.82, seed.w);
  float H = 7.0;
  vec3 p = vec3(mix(uBox.x, uBox.z, seed.x), 0.0, mix(uBox.y, uBox.w, seed.z));
  float fall = mix(0.03 + 0.05 * seed.y, 5.0 + 3.0 * seed.x, drop);
  p.y = uC.y + mod(seed.y * 37.0 - uT * fall - uC.y, H) - H * 0.5;
  p.x += (1.0 - drop) * 0.12 * sin(uT * 0.4 + seed.w * 40.0); p.z += (1.0 - drop) * 0.15 * cos(uT * 0.3 + seed.x * 50.0);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  float d = -mv.z, s = mix(0.0035 + 0.004 * fract(seed.w * 13.0), 0.0025, drop);
  s = max(s, d * 0.0016);
  mv.xy += position.xy * vec2(s, s * mix(1.0, 28.0, drop));
  vQ = position.xy; vS = drop;
  vA = smoothstep(0.25, 0.7, d) * (1.0 - smoothstep(2.5, 3.5, abs(p.y - uC.y))) * mix(0.5 + 0.5 * sin(uT * 1.3 + seed.z * 60.0), 1.3, drop) * uK.x;
  gl_Position = projectionMatrix * mv;
}`, /* glsl */`
uniform vec3 uCol; varying vec2 vQ; varying float vA; varying float vS;
void main(){ float a = max(0.0, 1.0 - dot(vQ, vQ)); gl_FragColor = vec4(uCol * a * a * vA * 0.5, 1.0); }`);
  const veil = additive(U, head + /* glsl */`
void main(){
  float H = 8.0;
  vec3 p = vec3(mix(uBox.x + 0.2, uBox.z - 0.2, seed.x), 0.0, mix(uBox.y + 0.3, uBox.w - 0.3, seed.z));
  p.y = uC.y + mod(seed.y * H - uT * 0.08 - uC.y, H) - H * 0.5;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  float d = -mv.z, s = 0.7 + 0.6 * seed.w;
  float a = seed.w * 6.28 + uT * 0.05; vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy;
  mv.xy += q * s;
  vQ = position.xy; vS = seed.x * 7.0;
  vA = smoothstep(0.6, 1.8, d) * (1.0 - smoothstep(2.8, 4.0, abs(p.y - uC.y))) * uK.y;
  gl_Position = projectionMatrix * mv;
}`, /* glsl */`
uniform vec3 uCol; uniform sampler2D uN; uniform float uT; varying vec2 vQ; varying float vA; varying float vS;
void main(){ float a = max(0.0, 1.0 - dot(vQ, vQ)); float n = texture2D(uN, vQ * 0.35 + vS + uT * 0.01).r; gl_FragColor = vec4(uCol * a * a * smoothstep(0.25, 0.8, n) * vA * 0.1, 1.0); }`);
  const g = new THREE.Group(); S.root.add(g);
  const parts = [holder(quads(n, 5), motes, g), holder(quads(veils, 9), veil, g)];
  return {
    U, g,
    update(dt, c, gain, k = 1) { U.uT.value += dt; U.uC.value.set(c[0], c[1], c[2]); U.uCol.value.setRGB(0.95, 0.92, 0.8).multiplyScalar(gain); U.uK.value.set(k, k); },
    dispose() { for (const p of parts) { p.geometry.dispose(); p.material.dispose(); } },
  };
}

/**
 * Water bursting from a broken pipe: jets of glittering drops and a mist, brightest where the light
 * behind them catches. `at` is the break, `dir` the way it throws.
 */
export function spray(S, at, dir, o = {}) {
  const n = Math.round((o.n || 900) * (S.q.particles ?? 1));
  const U = { uT: { value: 0 }, uAt: { value: new THREE.Vector3(...at) }, uDir: { value: new THREE.Vector3(...dir) }, uCol: { value: new THREE.Color() }, uP: { value: new THREE.Vector4(o.spread ?? 1.2, o.life ?? 0.7, o.size ?? 0.004, o.floor ?? 0) }, uF: { value: new THREE.Vector2(o.flat ?? 1, o.glint ?? 1) }, uN: { value: noiseTex() } };
  const head = 'attribute vec4 seed; uniform float uT; uniform vec3 uAt; uniform vec3 uDir; uniform vec4 uP; uniform vec2 uF; varying vec2 vQ; varying float vA; varying float vS;\n';
  const jets = additive(U, head + /* glsl */`
vec3 path(float t, vec3 v){ return uAt + v * t + vec3(0.0, -4.9, 0.0) * t * t; }
void main(){
  float life = uP.y * (0.6 + 0.6 * seed.w);
  float t = fract(uT / life + seed.x * 7.13) * life;
  // Drops leave in a handful of wavering jets.
  float jet = floor(seed.y * 9.0);
  vec3 j = vec3(sin(jet * 12.9), cos(jet * 7.7), sin(jet * 3.3 + 1.0)) + 0.25 * vec3(sin(uT * 3.0 + jet), cos(uT * 2.3 + jet * 2.0), 0.0);
  vec3 v = uDir * (0.6 + 0.8 * fract(seed.z * 5.0)) + (j * 0.8 + (seed.zwx - 0.5) * 0.9) * uP.x;
  v.z = uDir.z + (v.z - uDir.z) * uF.x;   // flat keeps the fan close to a wall
  vec3 a = path(t, v), b = path(t + 0.008, v);
  vec4 A = viewMatrix * vec4(a, 1.0), B = viewMatrix * vec4(b, 1.0);
  vec2 ax = B.xy - A.xy; float l = length(ax); ax = l > 1e-5 ? ax / l : vec2(0.0, 1.0);
  float s = max(uP.z * (0.4 + fract(seed.w * 17.0)), -A.z * 0.0011);
  // Short streaks: glints of water, not rain.
  B.xy = A.xy + ax * min(l * ${(o.streak ? 2 : 1).toFixed(1)}, s * ${(o.streak || 5).toFixed(1)});
  vec4 mv = mix(A, B, position.y * 0.5 + 0.5);
  mv.xy += vec2(-ax.y, ax.x) * position.x * s + ax * position.y * s;
  vQ = position.xy; vS = 0.0;
  float u = t / life;
  vA = smoothstep(0.0, 0.08, u) * (1.0 - smoothstep(0.6, 1.0, u)) * (0.12 + 1.6 * uF.y * pow(fract(seed.x * 31.0 + floor(uT * 12.0) * 0.37), 5.0)) * step(uP.w, a.y) * smoothstep(0.3, 0.8, -A.z);
  gl_Position = projectionMatrix * mv;
}`, /* glsl */`
uniform vec3 uCol; varying vec2 vQ; varying float vA; varying float vS;
void main(){ float a = max(0.0, 1.0 - dot(vQ, vQ)); gl_FragColor = vec4(uCol * a * vA, 1.0); }`);
  const mist = additive(U, head + /* glsl */`
void main(){
  float life = uP.y * 2.2, u = fract(uT / life + seed.x);
  vec3 p = uAt + uDir * u * uP.y * 0.8 + (seed.yzw - 0.5) * vec3(1.0, 1.0, uF.x) * uP.x * (0.3 + u * 1.2) - vec3(0.0, u * u * 0.8, 0.0);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  mv.xy += position.xy * (0.12 + 0.35 * u) * (o_scale);
  vQ = position.xy; vS = seed.y * 5.0; vA = sin(u * 3.14159) * smoothstep(0.3, 1.0, -mv.z);
  gl_Position = projectionMatrix * mv;
}`.replace('o_scale', (o.mist ?? 1).toFixed(2)), /* glsl */`
uniform vec3 uCol; uniform sampler2D uN; varying vec2 vQ; varying float vA; varying float vS;
void main(){ float a = max(0.0, 1.0 - dot(vQ, vQ)); gl_FragColor = vec4(uCol * a * a * texture2D(uN, vQ * 0.4 + vS).r * vA * 0.05, 1.0); }`);
  const g = new THREE.Group(); g.visible = false; S.root.add(g);
  const parts = [holder(quads(n, 21), jets, g), holder(quads(14, 4), mist, g)];
  return {
    U, g,
    update(dt, gain) { g.visible = gain > 0; if (!g.visible) return; U.uT.value += dt; U.uCol.value.setRGB(1, 0.97, 0.9).multiplyScalar(gain * (o.gain ?? 1)); },
    dispose() { for (const p of parts) { p.geometry.dispose(); p.material.dispose(); } },
  };
}
