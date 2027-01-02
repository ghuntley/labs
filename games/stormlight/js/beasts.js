// Sculpted, skinned creatures with their own baked surfaces. Each loads the first time it is needed.
import * as THREE from './three.js';
import { pack, image } from './assets.js';
import { LIGHT, LIGHT_PARS, litShader, BOUNCE, KEY, rim } from './light.js';
import { SURF_STATE } from './surface.js';
import { Rig } from './beast-motion.js';

export const BEASTS = ['chasmfiend', 'thunderclast', 'chull', 'axehound', 'whitespine', 'larkin', 'unmade'];
const loaded = new Map(), ready = new Map(); let grain = null;

// Per creature: glow strength, rim, sheen of an oily or iridescent film, metalness, shadow bias in metres,
// and [repeats across the atlas, strength] of the close-up grain.
const LOOK = {
  chasmfiend: { grain: [40, 0.5], glow: 3, rim: 0.6, film: 0.3, metal: 0.0, bias: 0.5, fill: 0.6 },
  thunderclast: { grain: [28, 0.9], glow: 3.2, rim: 0.6, film: 0, metal: 0, bias: 0.9, fill: 0.6 },
  chull: { grain: [16, 0.7], glow: 2, rim: 0.5, film: 0.15, metal: 0, bias: 0.4, fill: 0.5 },
  axehound: { grain: [10, 0.35], glow: 2, rim: 0.6, film: 0.35, metal: 0.05, bias: 0.4, fill: 0.45 },
  whitespine: { grain: [14, 0.6], glow: 2, rim: 0.5, film: 0.1, metal: 0, bias: 0.4, fill: 0.45 },
  larkin: { grain: [6, 0.3], glow: 2.5, rim: 0.8, film: 0.9, metal: 0.15, bias: 0.4, fill: 0.6, two: true },
  unmade: { grain: [16, 0.2], glow: 3.5, rim: 0.8, film: 0.8, slick: 'vec3(0.75, 0.45, 1.0)', metal: 0.1, bias: 0.5, fill: 0.5 },
};

export const beastsOn = () => (SURF_STATE.q.detail || 0) > 0;

function tex(img, srgb, max) {
  let src = img;
  if (img.width > max) { src = document.createElement('canvas'); src.width = src.height = max; src.getContext('2d').drawImage(img, 0, 0, max, max); }
  const t = new THREE.Texture(src); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/** Unpacks a creature's mesh, reflecting the half that is stored once. */
export function beastGeometry(P, low = false) {
  const V = P.v, n0 = V.pos.length / 3, [m0, cut0, swap] = P.mirror || [n0, V.idx.length, []], n = n0 + (n0 - m0);
  const useLow = low && V.lidx, I0 = useLow ? V.lidx : V.idx;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const j = i < n0 ? i : i - n0 + m0, f = i < n0 ? 1 : -1;
    for (let c = 0; c < 3; c++) { pos[i * 3 + c] = P.lo[c] + (V.pos[j * 3 + c] / 65535) * P.ext[c]; nor[i * 3 + c] = V.nrm[j * 3 + c] / 127; }
    pos[i * 3] *= f; nor[i * 3] *= f; uv[i * 2] = V.uv[j * 2] / 65535; uv[i * 2 + 1] = V.uv[j * 2 + 1] / 65535;
    for (let c = 0; c < 4; c++) { si[i * 4 + c] = f > 0 ? V.si[j * 4 + c] : swap[V.si[j * 4 + c]]; sw[i * 4 + c] = V.sw[j * 4 + c]; }
  }
  const full = src => {
    const c = src === V.idx ? cut0 : P.lowCut, o = new (n > 65535 ? Uint32Array : Uint16Array)(src.length * 2 - c); o.set(src);
    for (let i = c, k = src.length; i < src.length; i += 3, k += 3) { o[k] = src[i] - m0 + n0; o[k + 1] = src[i + 2] - m0 + n0; o[k + 2] = src[i + 1] - m0 + n0; }
    return o;
  };
  const idx = full(I0), tan = tangents(pos, nor, uv, useLow ? full(V.idx) : idx);
  const g = new THREE.BufferGeometry(), A = (k, a, s, nz) => g.setAttribute(k, new THREE.BufferAttribute(a, s, nz));
  A('position', pos, 3); A('normal', nor, 3); A('tangent', tan, 4); A('uv', uv, 2); A('skinIndex', si, 4); A('skinWeight', sw, 4, true);
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  const c = new THREE.Vector3(...P.lo.map((l, i) => l + P.ext[i] / 2)); g.boundingSphere = new THREE.Sphere(c, Math.hypot(...P.ext) * 0.6);
  return g;
}

/** The same tangent frames the maps were baked in. */
function tangents(p, nr, uv, idx) {
  const n = p.length / 3, T = new Float32Array(n * 3), Bt = new Float32Array(n * 3), out = new Float32Array(n * 4);
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2];
    const s1 = uv[b * 2] - uv[a * 2], t1 = uv[b * 2 + 1] - uv[a * 2 + 1], s2 = uv[c * 2] - uv[a * 2], t2 = uv[c * 2 + 1] - uv[a * 2 + 1], det = s1 * t2 - s2 * t1;
    if (Math.abs(det) < 1e-14) continue;
    for (let k = 0; k < 3; k++) {
      const e1 = p[b * 3 + k] - p[a * 3 + k], e2 = p[c * 3 + k] - p[a * 3 + k], t = (e1 * t2 - e2 * t1) / det, u = (e2 * s1 - e1 * s2) / det;
      T[a * 3 + k] += t; T[b * 3 + k] += t; T[c * 3 + k] += t; Bt[a * 3 + k] += u; Bt[b * 3 + k] += u; Bt[c * 3 + k] += u;
    }
  }
  for (let i = 0; i < n; i++) {
    let nx = nr[i * 3], ny = nr[i * 3 + 1], nz = nr[i * 3 + 2]; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    let x = T[i * 3], y = T[i * 3 + 1], z = T[i * 3 + 2]; const d = x * nx + y * ny + z * nz; x -= nx * d; y -= ny * d; z -= nz * d;
    let l = Math.hypot(x, y, z); if (l < 1e-12) { x = ny * 0.1 - nz * 0.9; y = nz * 0.3 - nx * 0.1; z = nx * 0.9 - ny * 0.3; l = Math.hypot(x, y, z) || 1; }
    x /= l; y /= l; z /= l;
    const w = (ny * z - nz * y) * Bt[i * 3] + (nz * x - nx * z) * Bt[i * 3 + 1] + (nx * y - ny * x) * Bt[i * 3 + 2];
    out[i * 4] = x; out[i * 4 + 1] = y; out[i * 4 + 2] = z; out[i * 4 + 3] = w < 0 ? -1 : 1;
  }
  return out;
}

/** Fetches one creature. Resolves to null when it cannot be had. */
export function loadBeast(name) {
  if (!BEASTS.includes(name) || !beastsOn()) return Promise.resolve(null);
  if (!loaded.has(name)) {
    const q = SURF_STATE.q, hi = q.detail > 1, max = hi ? 2048 : q.crowd > 5 ? 1024 : 512;
    loaded.set(name, Promise.all([pack('beasts/' + name), ...['c', 'n', 'o'].map(s => image(`beasts/${name}_${s}`)), grain || image('beasts/grain')]).then(([P, c, n, o, gr]) => {
      if (!grain) { grain = tex(gr, false, 256); grain.wrapS = grain.wrapT = THREE.RepeatWrapping; }
      const B = { name, P, geo: beastGeometry(P, !hi), c: tex(c, true, max), n: tex(n, false, max), o: tex(o, false, max), hi,
        inv: P.bones.map(b => new THREE.Matrix4().makeTranslation(-b[2], -b[3], -b[4])) };
      ready.set(name, B); return B;
    }).catch(e => { console.warn('creature', name, e); loaded.delete(name); return null; }));
  }
  return loaded.get(name);
}
export const beastNow = name => (beastsOn() && BEASTS.includes(name) ? ready.get(name) : null);
export const beastsReady = () => Promise.all(loaded.values());

function material(B, tint) {
  const L = LOOK[B.name], P = B.P;
  const m = new THREE.MeshStandardMaterial({ map: B.c, normalMap: B.n, roughness: 1, metalness: 0, side: L.two ? THREE.DoubleSide : THREE.FrontSide });
  const tc = new THREE.Color(tint || '#fff');
  const u = m.userData.u = { tO: { value: B.o }, tGrain: { value: grain }, uGlow: { value: new THREE.Color(...(P.glow || [1, 1, 1])).multiplyScalar(L.glow) }, uHeat: { value: 1 }, uT: { value: 0 },
    uTint: { value: new THREE.Vector4(tc.r, tc.g, tc.b, tint ? 1 : 0) }, uWet: SURF_STATE.wet };
  const H = (P.lo[1] + P.ext[1]).toFixed(3);
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, LIGHT, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; uniform vec3 uSunW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;')
      .replace('#include <shadowmap_vertex>', THREE.ShaderChunk.shadowmap_vertex.replace('shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );', `shadowWorldPosition = worldPosition + vec4( uSunW * ${L.bias.toFixed(2)} + shadowWorldNormal * 0.08, 0 );`));
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D tO, tGrain; uniform vec3 uGlow, uKeyC; uniform vec4 uTint; uniform float uHeat, uT, uWet; varying vec3 vRest;${LIGHT_PARS}`)
      .replace('#include <map_fragment>', `
vec3 base = texture2D(map, vMapUv).rgb; vec3 bo = texture2D(tO, vMapUv).rgb; float rgh = texture2D(normalMap, vMapUv).b;
float occ = bo.r, glw = bo.g, soft = bo.b;
${B.hi ? `vec3 gr = texture2D(tGrain, vMapUv * ${L.grain[0].toFixed(1)}).rgb - 0.5; float gk = ${L.grain[1].toFixed(2)} * smoothstep(0.12, 0.3, rgh) * (1.0 - glw);
base *= 1.0 + gr.b * 0.5 * gk; rgh = clamp(rgh - gr.b * 0.3 * gk, 0.05, 1.0);` : 'vec3 gr = vec3(0.0); float gk = 0.0;'}
if (uTint.a > 0.0) { float l = dot(base, vec3(0.3, 0.59, 0.11)); base = mix(base, uTint.rgb * (0.25 + l * 3.2), 0.75 * (1.0 - glw)); }
gScatter = vec3(0.55, 0.28, 0.2) * soft; gThrough = smoothstep(0.7, 1.0, soft) * 0.9;
rgh = mix(rgh, rgh * 0.55, uWet * 0.7); base *= 1.0 - uWet * 0.25;
diffuseColor.rgb = base * (1.0 - glw * 0.6);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rgh;')
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = ${L.metal.toFixed(2)} * (1.0 - smoothstep(0.3, 0.6, soft));`)
      .replace('#include <normal_fragment_maps>', `{ vec2 mn = texture2D(normalMap, vMapUv).xy * 2.0 - 1.0; normal = normalize(tbn * vec3(mn + gr.xy * gk, sqrt(max(1.0 - dot(mn, mn), 0.05)))); }`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
${L.film ? `{ float fv = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0); float hard = (1.0 - smoothstep(0.3, 0.55, soft)) * ${L.film.toFixed(2)};
  vec3 film = (0.5 + 0.5 * cos(6.2832 * (fv * 1.3 + vRest.y / ${H} * 1.7 + vRest.z / ${H} + vec3(0.0, 0.33, 0.67)))) * ${L.slick || 'vec3(1.0)'};
  material.specularColor = mix(material.specularColor, (0.03 + 0.07 * film) * (0.6 + fv), hard);
  material.specularColorBlended = mix(material.specularColor, diffuseColor.rgb, metalnessFactor); }` : ''}`)
      .replace('#include <emissivemap_fragment>', `
float pulse = 0.8 + 0.2 * sin(uT * 2.2 - vRest.y / ${H} * 9.0);
totalEmissiveRadiance += uGlow * (base * 0.6 + 0.4) * glw * glw * uHeat * pulse;`);
    sh.fragmentShader = litShader(sh.fragmentShader, true)
      .replace('getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;',
        'mix(0.2, 1.0, getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] )) : 1.0;')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
vec3 wP = cameraPosition + (-vViewPosition)*mat3(viewMatrix), wN = transformDirectionByInverseViewMatrix(normal, viewMatrix); vec4 fld = fieldAt(wP); vec3 irr0 = irradiance; ${BOUNCE} irradiance = mix(irr0, irradiance*uBodyK, mix(${L.fill.toFixed(2)}, 1.0, gProbe));`)
      .replace('#include <aomap_fragment>', `
float ao = 0.12 + 0.88 * occ;
reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= clamp(ao * ao * 1.2, 0.0, 1.0);
reflectedLight.directDiffuse *= mix(1.0, ao, 0.45); reflectedLight.directSpecular *= ao;
${KEY} ${rim(L.rim)}`)
      .replace('#include <opaque_fragment>', 'outgoingLight = clamp(outgoingLight, 0.0, 64.0); if (any(isnan(outgoingLight))) outgoingLight = vec3(0.0);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'beast-' + B.name + B.hi;
  return m;
}

// Soft shade on the ground beneath the body and each foot, in one draw.
function shade(n) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 12), uv = new Float32Array(n * 12), idx = [];
  for (let i = 0; i < n; i++) { [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], k) => uv.set([a, b, 0], i * 12 + k * 3)); idx.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4, i * 4 + 3, i * 4 + 2); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('q', new THREE.BufferAttribute(uv, 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'attribute vec3 q; varying vec3 vQ; void main(){ vQ = q; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 vQ; void main(){ float a = clamp(1.0 - length(vQ.xy), 0.0, 1.0); gl_FragColor = vec4(0.0, 0.0, 0.0, a * a * (3.0 - 2.0 * a) * vQ.z); }' });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 1;
  o.userData.set = (i, x, z, rx, rz, a) => { for (let k = 0; k < 4; k++) { const j = i * 12 + k * 3; pos[j] = x + uv[j] * rx; pos[j + 1] = 0.05; pos[j + 2] = z + uv[j + 1] * rz; uv[j + 2] = a; } };
  o.userData.done = () => { g.attributes.position.needsUpdate = g.attributes.q.needsUpdate = true; };
  return o;
}

/** One living instance of a loaded creature. */
export class Beast {
  constructor(B, scale, tint) {
    this.B = B; this.group = new THREE.Group(); this.group.scale.setScalar(scale);
    const bones = B.P.bones.map(b => { const o = new THREE.Bone(); o.name = b[0]; return o; });
    this.mesh = new THREE.SkinnedMesh(B.geo, material(B, tint)); this.u = this.mesh.material.userData.u;
    this.mesh.add(...bones); this.mesh.bind(new THREE.Skeleton(bones, B.inv), new THREE.Matrix4());
    this.mesh.boundingSphere = B.geo.boundingSphere.clone();
    this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.group.add(this.mesh);
    this.rig = new Rig(B.P, bones, scale);
    if (this.rig.legs.length) { this.shade = shade(this.rig.legs.length + 1); this.group.add(this.shade); }
  }
  update(dt, t, speed, windup, dead, root) {
    const R = this.rig; R.update(dt, t, speed, windup, dead, root);
    this.u.uT.value = t; this.u.uHeat.value = R.heat;
    if (this.shade) {
      const S = this.shade.userData, [x, z, rx, rz] = R.footprint; S.set(0, x, z, rx, rz, 0.5);
      R.legs.forEach((l, i) => { const k = Math.max(0, 1 - l.lift / (l.len * 0.35)); S.set(i + 1, l.foot.x, l.foot.z, R.sole * (1.4 - 0.4 * k), R.sole * (1.4 - 0.4 * k), 0.7 * k); });
      S.done();
    }
  }
  dispose() { this.group.removeFromParent(); this.mesh.material.dispose(); this.mesh.skeleton.dispose(); if (this.shade) { this.shade.geometry.dispose(); this.shade.material.dispose(); } }
}
