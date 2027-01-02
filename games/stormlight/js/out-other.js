// Places outside the living world: the glass shores of Shadesmar, the drifting ruins of visions, and the caverns below.
import * as THREE from './three.js';
import { lib, Batch } from './models.js';
import { LIGHT, LIGHT_PARS, litShader, BOUNCE } from './light.js';
import { DRESS } from '../core/dress.js';
import { fb, gn, vn, fb3, n3, ss, clamp, lerp, col, tint, mixc, rng, template, hash1, Geo } from './out-kit.js';
import { floorMat, landMat, crag, Paint } from './out-land.js';
import { moodU, vary } from './out-mats.js';
import { paveMat, pave, sett, tex } from './out-ground.js';
import * as P from './out-props.js';
import * as M from './out-marks.js';
import { TAU, face, polar, clusters, strew, grey, boulders, looseStones } from './out-field.js';

const G = (nu, nv, f) => Array.from({ length: nv + 1 }, (_, j) => Array.from({ length: nu + 1 }, (_, i) => f(i / nu, j / nv, i, j)));
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// ------------------------------------------------------------------ shared stuff
/** Crystal and glass lit from within. Vertex colour is the hue; uv.x how strongly it glows, uv.y a phase. */
function gemMat(O, { glow = 1.6, rough = 0.08, body = 0.12, fog = 1 } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: 0 }); m.userData.raw = true; m.userData.albedo = [0.3, 0.3, 0.4];
  const f = v => v.toFixed(3);
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, LIGHT, { uTime: lib.time, tNz: { value: lib.noise } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW; varying vec2 vGU;').replace('#include <project_vertex>', `#include <project_vertex>
      { mat4 mm = modelMatrix;
      #ifdef USE_INSTANCING
      mm = modelMatrix*instanceMatrix;
      #endif
      vGW = (mm*vec4(transformed, 1.0)).xyz; vGU = uv; }`);
    let fs = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform sampler2D tNz; varying vec3 vGW; varying vec2 vGU;' + LIGHT_PARS)
      .replace('#include <color_fragment>', `// clear away whatever crowds the lens
      if (vViewPosition.z < 2.5 && fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > smoothstep(1.0, 2.5, vViewPosition.z)) discard;
      vec3 hue = vColor.rgb; vec3 V = normalize(vViewPosition), Nv = normalize(vNormal);
      float ndv = clamp(abs(dot(Nv, V)), 0.0, 1.0), fr = pow(1.0 - ndv, 3.0);
      vec3 vw = normalize(cameraPosition - vGW), nw = transformDirectionByInverseViewMatrix(Nv, viewMatrix);
      // each facet turns the light its own way
      float facet = fract(sin(dot(floor(nw*6.0 + 0.5), vec3(12.9898, 78.233, 37.719)))*43758.5453);
      // clouding and fractures seen at two depths inside the stone
      vec3 rf = refract(-vw, nw, 0.66);
      vec3 q1 = (vGW + rf*0.2)*vec3(0.9, 0.45, 0.9), q2 = (vGW + rf*0.6)*vec3(2.1, 1.1, 2.1);
      float c1 = texture2D(tNz, q1.xy + q1.z*0.7).r, c2 = texture2D(tNz, q2.zy + q2.x*0.6).g;
      float vein = pow(1.0 - abs(c1*2.0 - 1.0), 16.0) + pow(1.0 - abs(c2*2.0 - 1.0), 20.0)*0.5;
      diffuseColor.rgb = hue*${f(body)}*(0.5 + c1);`)
      .replace('#include <emissivemap_fragment>', `float pulse = 0.88 + 0.12*sin(uTime*1.1 + vGU.y*6.283 + vGW.y*0.6);
      float inner = (0.12 + 1.1*c1*c1)*(0.35 + 1.1*facet)*(0.4 + 0.8*ndv);
      vec3 hot = mix(hue, vec3(1.0), 0.35);
      // a negative phase marks inlay, which glows evenly
      totalEmissiveRadiance += (vGU.y < 0.0 ? mix(hue, hot, 0.3)*(0.6 + 0.3*c1) : hue*inner + hot*vein*0.5 + hue*fr*0.35)*vGU.x*${f(glow)}*pulse;`);
    fs = litShader(fs, false).replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      vec3 wP = vGW, wN = transformDirectionByInverseViewMatrix(normal, viewMatrix); vec4 fld = fieldAt(wP); ${BOUNCE}`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vColor.a; reflectedLight.indirectSpecular *= vColor.a*1.6;')
      .replace('#include <fog_fragment>', `#ifdef USE_FOG
      { float fd = fogDensity*${f(fog)}; gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 1.0 - exp(-fd*fd*vFogDepth*vFogDepth)); }
      #endif`);
    sh.fragmentShader = fs;
  };
  m.customProgramCacheKey = () => ['gem', glow, body, fog].join();
  return (O.mats.gem = m);
}

/** One six-sided crystal growing from `o` along `d`. */
function shard(g, o, d, len, r, c, { glow = 1, ph = 0, sides = 6, tip = 0.25, base = 0.8, prof } = {}) {
  const D = new THREE.Vector3(...d).normalize(), A = new THREE.Vector3(0.3, 0.1, 1).cross(D).normalize(), B = new THREE.Vector3().crossVectors(D, A);
  const at = (t, k, i) => { const a = (i / sides) * TAU, q = r * k * (0.85 + 0.3 * hash1(i + ph * 31)), ca = Math.cos(a) * q, sa = Math.sin(a) * q; return [o[0] + D.x * len * t + A.x * ca + B.x * sa, o[1] + D.y * len * t + A.y * ca + B.y * sa, o[2] + D.z * len * t + A.z * ca + B.z * sa]; };
  const P3 = prof || [[-0.1, base, 0.2], [0.4, 0.95, 0.6], [1 - tip, 1, 1], [1, 0.02, 1.3]];
  const rows = P3.map(([t, k]) => Array.from({ length: sides }, (_, i) => at(t, k, i)));
  g.grid('gem', rows, c, { close: true, flat: true, uv: (i, j) => [glow * P3[j][2], ph], ao: (i, j) => (j ? 1 : 0.5) });
}
const DOUBLE = [[-1, 0.02, 0.7], [-0.2, 1, 1], [0.2, 1, 1], [1, 0.02, 1.2]];
/** A cluster of crystals. */
function cluster(g, R, c, { n = 9, h = 2, r = 0.6, glow = 1, spread = 0.7, thin = 0.13 } = {}) {
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, d = i ? Math.sqrt(R()) * r : 0, k = i ? R.range(0.25, 0.85) * (1 - (d / r) * 0.55) : 1, lean = i ? spread * (0.25 + d / r) : 0.1;
    shard(g, [Math.cos(a) * d, 0, Math.sin(a) * d], [Math.cos(a) * lean, 1, Math.sin(a) * lean], h * k, h * k * thin * R.range(0.8, 1.3), tint(c, R.range(0.75, 1.15)), { glow: glow * R.range(0.5, 1.3), ph: R(), tip: R.range(0.15, 0.35) });
  }
}
const gemT = (k, c, glow = 1) => template(`gems${k}${c}${glow}`, g => cluster(g, rng(k + 400), c, { n: 7, h: 1.6, r: 0.55, glow }));

/** A flat-topped island: a cap on the ground material and a skirt of rock beneath. */
function island(O, { cx = 0, cz = 0, rad, top = 0, depth = 20, seg = 96, rings = 12, K = 12, tile = 4, mat, taper = 0.3, rough = 1, seed = 1, h = () => 0, paint, writer = O.g, c, drift = [0, 0], beds = 0 }) {
  const E = Array.from({ length: seg }, (_, i) => { const a = (i / seg) * TAU; return [a, rad(a)]; });
  if (mat) {
    const pos = [cx, top + h(cx, cz, 0), cz], uv = [cx / tile, cz / tile], cc = [1, 1, 1], sp = [paint ? paint.at(0, cx, cz) : 0.5], idx = [];
    for (let r = 1; r <= K; r++) for (const [a, R0] of E) { const f = r / K, x = cx + Math.cos(a) * R0 * f, z = cz + Math.sin(a) * R0 * f; pos.push(x, top + h(x, z, f), z); uv.push(x / tile, z / tile); const v = 0.92 + 0.16 * vn(x * 0.2, z * 0.2); cc.push(v, v, v); sp.push(paint ? paint.at(0, x, z) : 0.5); }
    for (let i = 0; i < seg; i++) { const m = (i + 1) % seg; idx.push(0, 1 + m, 1 + i); for (let r = 1; r < K; r++) { const a = 1 + (r - 1) * seg + i, b = 1 + (r - 1) * seg + m; idx.push(a, b, a + seg, b, b + seg, a + seg); } }
    const Gm = new THREE.BufferGeometry(); Gm.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); Gm.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); Gm.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3)); Gm.setAttribute('splat', new THREE.Float32BufferAttribute(sp, 1)); Gm.setIndex(idx); Gm.computeVertexNormals();
    const mesh = new THREE.Mesh(Gm, mat); mesh.receiveShadow = true; O.W.add(mesh);
  }
  const rows = [], AO = [];
  for (let j = rings; j >= 0; j--) {
    const t = j / rings, y = top - depth * t ** 1.2, bi = Math.floor(t * (beds || 8)), band = (hash1(bi + seed * 7) - 0.5) * (beds ? 0.16 : 0.06) * rough, row = [], ar = [];
    for (let i = 0; i < seg; i++) {
      const [a, R0] = E[(seg - i) % seg], ca = Math.cos(a), sa = Math.sin(a), fl = fb3(ca * 2.5 + seed, t * 2, sa * 2.5, 3), flute = gn(ca * 7 + seed, sa * 7 + t * 0.8);
      const k = j === 0 ? 1 : Math.max(0.02, lerp(1, taper, beds ? t ** 1.8 : t ** 1.3) * (1 + (fl * 0.35 + flute * 0.12 + band) * rough * ss(0, 0.12, t)));
      row.push([cx + ca * R0 * k + drift[0] * t * t, j === 0 ? top + h(cx + ca * R0, cz + sa * R0, 1) : y - (beds ? flute * depth * 0.06 * t : 0), cz + sa * R0 * k + drift[1] * t * t]); ar.push(clamp(0.85 + fl + band * 2, 0.45, 1) * (1 - t * 0.45));
    }
    rows.push(row); AO.push(ar);
  }
  if (!mat) for (const f of [0.75, 0.5, 0.25, 0.01]) { rows.push(E.map((_, i) => { const [a, R0] = E[(seg - i) % seg], x = cx + Math.cos(a) * R0 * f, z = cz + Math.sin(a) * R0 * f; return [x, top + h(x, z, f), z]; })); AO.push(E.map(() => 1)); }
  writer.at(0, 0, 0).grid('crag', rows, c || [1, 1, 1], { close: true, ao: (i, j) => AO[j][i], uv: (i, j) => [0.4, j > rings ? 0 : 1] });
}

/** A torn chunk of land hanging in the air, with roots of rock beneath it. */
function fragment(O, R, x, y, z, r, { seed = 1, lo = false, deep = 1.3 } = {}) {
  const rad = q => r * (1 + gn(Math.cos(q) * 1.3 + seed * 3, Math.sin(q) * 1.3) * 0.4 + gn(Math.cos(q) * 4 + seed, Math.sin(q) * 4) * 0.12);
  island(O, { cx: x, cz: z, rad, top: y, depth: r * deep, seg: lo ? 16 : 32, rings: lo ? 8 : 16, taper: 0.12, rough: 1.3, beds: 6, seed, writer: O.far, drift: [R.range(-0.3, 0.3) * r, R.range(-0.3, 0.3) * r], h: (px, pz, f) => (1 - f) * r * 0.06 + gn(px * 0.1, pz * 0.1) * r * 0.03 });
  for (let i = 0; i < (lo ? 2 : 4); i++) {
    const [dx, dz] = polar(R() * TAU, r * R.range(0.3, 0.6));
    crag(O.far.at(x + dx, y - r * 0.15, z + dz, R() * 3, 1, Math.PI), { r: r * R.range(0.2, 0.35), h: r * deep * R.range(0.5, 1.0), top: 0.05, seed: seed * 9 + i, seg: lo ? 7 : 12, rings: lo ? 6 : 10, beds: r * 0.2, ledge: 0.12, skirt: 0.2, sink: 0.5 });
  }
}

// ------------------------------------------------------------------ Shadesmar
/** The sea of glass beads, each one a soul. */
function beadSea(O, y, { size = 3000, shore = 0 } = {}) {
  const { W } = O, seg = O.hi ? 120 : 1, Gm = new THREE.PlaneGeometry(2, 2, seg, seg).rotateX(-Math.PI / 2), A = Gm.attributes.position;
  for (let i = 0; i < A.count; i++) { const f = v => (seg > 1 ? Math.sign(v) * (Math.abs(v) * 0.1 + Math.abs(v) ** 3 * 0.9) : v) * size / 2; A.setXYZ(i, f(A.getX(i)), 0, f(A.getZ(i))); }
  Gm.computeBoundingSphere();
  const m = new THREE.ShaderMaterial({ uniforms: { tN: { value: lib.waterN }, tNz: { value: lib.noise }, uTime: lib.time, uSky: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() }, uSunD: { value: new THREE.Vector3(0, 1, 0) }, uFogD: { value: 0.006 }, uGeo: { value: seg > 1 ? 1 : 0 }, uShore: { value: shore } },
    vertexShader: `uniform float uTime, uGeo; varying vec3 vW;
    void main(){ vec4 w = modelMatrix*vec4(position, 1.0); vec2 p = w.xz;
      w.y += uGeo*(sin(p.x*0.11 + p.y*0.07 + uTime*0.5)*0.3 + sin(p.x*-0.05 + p.y*0.17 + uTime*0.7)*0.2)*(1.0 - smoothstep(100.0, 400.0, length(p)));
      vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform sampler2D tN, tNz; uniform float uTime, uFogD, uShore; uniform vec3 uSky, uSunC, uSunD; varying vec3 vW;
    float hs(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
    // nearest bead in a jittered packing: offset from its centre, distance and a random value
    vec4 bead(vec2 p){ vec2 i = floor(p), f = fract(p); vec4 best = vec4(0.0, 0.0, 9.0, 0.0);
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)), c = i + o; float h = hs(c); vec2 ctr = o + 0.5 + (vec2(h, hs(c + 7.1)) - 0.5)*0.9; float r = 0.55 + 0.35*hs(c + 3.3); vec2 d = (f - ctr)/r; float l = length(d) + h*0.3; if (l < best.z) best = vec4(d, l, h); }
      best.z = length(best.xy); return best; }
    void main(){ vec3 V = cameraPosition - vW; float d = length(V); V /= d; vec2 p = vW.xz;
      float fade = 1.0 - smoothstep(150.0, 900.0, d)*0.7;
      vec3 sw = texture2D(tN, p*0.025 + uTime*vec2(0.005, 0.002)).xzy - 0.5, sw2 = texture2D(tN, mat2(0.8, 0.6, -0.6, 0.8)*p*0.007 - uTime*0.002).xzy - 0.5, sw3 = texture2D(tN, p*0.11 + uTime*0.01).xzy - 0.5;
      vec3 base = normalize(vec3(0.0, 1.0, 0.0) + (sw*0.6 + sw2*0.7 + sw3*0.3*(1.0 - smoothstep(30.0, 120.0, d)))*vec3(1.0, 0.0, 1.0)*fade);
      vec2 drift = mat2(0.8, 0.6, -0.6, 0.8)*p + sw.xy*3.0 + vec2(uTime*0.05, sin(uTime*0.3 + p.x*0.1)*0.05);
      float px = length(fwidth(p));
      float near = 1.0 - smoothstep(0.015, 0.06, px), mid = 1.0 - smoothstep(0.04, 0.15, px);
      vec3 n = base; float occ = 1.0, h = 0.5, core = 0.0;
      if (mid > 0.0) { vec4 b = bead(drift*3.5); float in_ = 1.0 - smoothstep(0.8, 1.0, b.z); n = normalize(base + vec3(b.x, 0.0, b.y)*0.45*in_*mid); occ = mix(1.0, 0.55 + 0.45*in_, mid*0.8); h = b.w; core = in_*max(1.0 - b.z, 0.0)*mid; }
      if (near > 0.0) { vec4 b = bead(drift*8.0); float in_ = 1.0 - smoothstep(0.85, 1.0, b.z); n = normalize(mix(n, normalize(base + vec3(b.x, 0.0, b.y)*1.3), near)); occ = mix(occ, 0.15 + 0.85*in_, near); h = mix(h, b.w, step(0.5, near)); core = mix(core, in_*max(1.0 - b.z, 0.0), near); }
      vec3 L = normalize(vec3(uSunD.x, 0.16, uSunD.z));
      float f = 0.04 + 0.96*pow(1.0 - max(dot(n, V), 0.0), 5.0); vec3 R = reflect(-V, n);
      vec3 sky = mix(vec3(0.2, 0.19, 0.32), vec3(0.008, 0.008, 0.025), pow(clamp(R.y*2.5, 0.0, 1.0), 0.5));
      vec3 glass = mix(vec3(0.012, 0.012, 0.03), vec3(0.035, 0.025, 0.055), h);
      vec3 c = glass*(0.6 + max(dot(n, L), 0.0)) + sky*f*1.1;
      float sd = max(dot(R, L), 0.0); c += uSunC*(pow(sd, 160.0)*4.0 + pow(sd, 20.0)*0.1);
      c *= occ;
      // a few souls glimmer
      float lit = step(0.97, h)*(0.5 + 0.5*sin(uTime*1.5 + h*300.0));
      c += mix(vec3(0.5, 0.65, 1.0), vec3(1.0, 0.75, 0.5), fract(h*91.0))*lit*core*3.0;
      float sp = texture2D(tNz, p*0.21 + uTime*0.004).b, sp2 = texture2D(tNz, p*0.03 - uTime*0.002).r;
      c += vec3(0.35, 0.45, 0.9)*smoothstep(0.7, 0.85, sp)*smoothstep(0.45, 0.7, sp2)*0.25*(1.0 - mid)*fade;
      if (uShore > 0.0) { float e = length(p*vec2(1.0, 0.93)) - uShore; c += vec3(0.3, 0.35, 0.7)*(1.0 - smoothstep(-2.0, 8.0, e))*(0.5 + 0.5*sin(e*1.5 - uTime + sp2*8.0))*0.1; }
      c = mix(c, uSky, 1.0 - exp(-pow(d*uFogD*0.8, 2.0)));
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const o = new THREE.Mesh(Gm, m); o.position.y = y; W.add(o); (W.water ||= []).push(m); return o;
}

/** A tree of dark glass whose twigs carry sprays of lit crystal leaves. */
const glassTreeT = (k, lo) => template(`gtree${k}${lo}`, g => {
  const R = rng(k + 60), hue = ['#8aa8ff', '#b898ff', '#80c8ff'][k % 3], dark = '#2c2c44', seg = lo ? 4 : 8, tall = [1, 1.3, 0.8][k % 3];
  const limb = (o, d, len, r, depth) => {
    const D = new THREE.Vector3(...d).normalize(), pts = [[...o]], p = new THREE.Vector3(...o), n = lo ? 3 : depth > 1 ? 3 : 6;
    for (let i = 1; i <= n; i++) { D.x += R.range(-0.2, 0.2); D.z += R.range(-0.2, 0.2); D.y += depth ? 0.04 : 0.1; D.normalize(); p.addScaledVector(D, len / n); pts.push([p.x, p.y, p.z]); }
    g.tube('gem', pts, t => r * (1 - t * 0.5) * (depth ? 1 : 1 + 0.6 * (1 - ss(0, 0.25, t))), mixc(dark, hue, depth * 0.22), depth > 1 ? 4 : seg, { uv: (i, j) => [0.02 + depth * 0.1 + (j / n) * 0.06, k * 0.3], cap: depth < 2 });
    if (depth >= (lo ? 2 : 3)) {
      const m = lo ? 4 : 6;
      for (let i = 0; i < m; i++) {
        const at = pts[n - (i % 2)], a = R() * TAU, L = (lo ? 0.6 : 0.36) * R.range(0.7, 1.3);
        shard(g, at, [D.x + Math.cos(a) * 0.9, D.y * 0.6 + R.range(-0.5, 0.6), D.z + Math.sin(a) * 0.9], L, L * 0.11, tint(hue, R.range(0.7, 1.1)), { glow: R.range(0.6, 2.6), ph: R(), sides: 3, prof: [[0, 0.6, 0.4], [0.35, 1, 0.9], [1, 0.02, 1.4]] });
      }
      return;
    }
    const kids = depth === 0 ? 4 : depth === 2 ? 2 : 3;
    for (let i = 0; i < kids; i++) { const a = (i / kids) * TAU + R() * 1.5, s = (depth ? 0.8 : 0.75) / tall, at = pts[Math.max(1, n - (i % 3 === 2 ? 2 : i % 2))]; limb(at, [D.x + Math.cos(a) * s, D.y * 0.85, D.z + Math.sin(a) * s], len * R.range(0.6, 0.78), r * 0.52, depth + 1); }
  };
  limb([0, -0.2, 0], [R.range(-0.2, 0.2), 1, R.range(-0.2, 0.2)], 2.5 * tall, 0.24, 0);
  if (!lo) for (let i = 0; i < 5; i++) { const a = i * 1.26 + R(); g.tube('gem', [[0, 0.5, 0], [Math.cos(a) * 0.45, 0.1, Math.sin(a) * 0.45], [Math.cos(a) * 1.0, -0.1, Math.sin(a) * 1.0]], [0.13, 0.08, 0.02], dark, 5, { uv: () => [0.02, 0] }); }
});
const beadT = k => template('beads' + k, g => { const R = rng(k + 9); for (let i = 0; i < 14; i++) { const [x, z] = polar(R() * TAU, R() * 0.7), r = R.range(0.03, 0.07), b = g.buf('gem'), s = b.n; g.ball('gem', r, x, r * 0.6, z, i ? '#50506e' : '#a0b0ff', [1, 1, 1], 6); for (let q = s; q < b.n; q++) { b.uv[q * 2] = i ? 0.03 : 2; b.uv[q * 2 + 1] = k * 0.3; } } });

/** A standing stone of black glass, split and seamed with light. */
function monolith(g, R, { h = 7, r = 0.9, c = '#8090ff', glow = 1.2, key = 'crag', sharp = false } = {}) {
  const n = sharp ? 5 : 6, prof = sharp ? [[1.2, 0], [1.0, 0.2], [0.85, 0.45], [0.7, 0.7], [0.05, 1]] : [[1.1, 0], [1.0, 0.12], [0.92, 0.4], [0.82, 0.7], [0.6, 0.9], [0.08, 1]], off = [R.range(-0.3, 0.3), R.range(-0.3, 0.3)], ks = Array.from({ length: n }, () => R.range(0.8, 1.15));
  const rows = prof.map(([k, t], j) => Array.from({ length: n }, (_, i) => { const a = (-i / n) * TAU; return [Math.cos(a) * r * k * ks[i] + off[0] * t * h * 0.2, j ? t * h : -0.4 - r, Math.sin(a) * r * k * ks[i] + off[1] * t * h * 0.2]; }));
  g.grid(key, rows, [0.8, 0.8, 0.9], { close: true, flat: true, uv: () => [0, 1] });
  if (glow) for (let i = 0; i < 3; i++) { const q = (i * 2) % n; const pts = rows.slice(0, 5).map(row => { const a = row[q], b = row[(q + 1) % n], t = R.range(0.3, 0.7); return [lerp(a[0], b[0], t) * 1.01, a[1], lerp(a[2], b[2], t) * 1.01]; }); g.tube('gem', pts, [0.03, 0.05, 0.04, 0.03, 0.005], c, 3, { uv: () => [glow, i * 0.3] }); }
}
/** A sheaf of leaning obsidian blades. */
function blades(g, R, { h = 10, r = 2, n = 5, glow = 0 } = {}) {
  for (let i = 0; i < n; i++) { const a = R() * TAU, d = i ? r * R.range(0.8, 2) : 0, k = i ? R.range(0.3, 0.7) : 1; g.in(Math.cos(a) * d, 0, Math.sin(a) * d, -a, g => monolith(g, R, { h: h * k, r: r * (0.5 + 0.5 * k), glow: i ? 0 : glow, sharp: true }), [1, 1, R.range(0.5, 1)], 0, i ? -R.range(0.1, 0.4) : -0.05); }
}

export async function shadesmar(O) {
  const { W, L, R } = O, lo = !O.hi; W.style = { mode: 1 }; W.hue = '#8090ff';
  moodU(O); gemMat(O, { glow: 1.5, body: 0.15, fog: 0.6 });
  const paint = new Paint(128, lo ? 128 : 256).fill((x, z, o) => { const e = O.out(x, z), n = fb(x * 0.05 + O.seed, z * 0.05, 4); o[0] = clamp(ss(0.1, 0.4, n) * 0.9 + ss(-1, 4, e + n * 3), 0, 1); o[1] = ss(0.1, 0.5, fb(x * 0.11, z * 0.11, 3)) * 0.5; o[3] = ss(0.25, 0.55, fb(x * 0.07 + 9, z * 0.07, 3)) * 0.7; });
  const [gm, cm] = await Promise.all([floorMat('basalt', 'shingle', paint, { tile: 5, rough: 0.8, ca: [1.25, 1.25, 1.4], cb: '#34343e', stain: [0.6, 0.6, 0.7], glow: [0.14, 0.18, 0.6], seam: true, mat: { matte: 0.1 } }),
    landMat({ solid: true, rock: 'basalt', cr: '#3c3c4a', s1: [1.0, 1.0, 1.15], s2: [0.8, 0.8, 1.0], strata: 0.5, rtile: 8, slope: [2, 3], fog: 0.55, gloss: 0.45 })]);
  O.mats.crag = cm; O.paint = paint; W.groundTex = tex('basalt');
  const edgeR = a => 1 / Math.hypot(Math.cos(a) / L.hx, Math.sin(a) / L.hz);
  const rad = a => edgeR(a) + 11 + fb(Math.cos(a) * 2 + O.seed, Math.sin(a) * 2, 3) * 6;
  const h = (x, z) => { const e = O.out(x, z); return e > 0.5 ? -ss(1, 12, e) * 2.4 + fb(x * 0.15, z * 0.15, 2) * 0.4 * ss(0.5, 4, e) : 0; };
  W.h = h;
  island(O, { rad, depth: 8, seg: lo ? 64 : 128, rings: 4, K: lo ? 16 : 32, mat: gm, h, paint, taper: 1.4, tile: 5 });
  beadSea(O, -1.4, { shore: 36 });
  W.dressAs = { ...DRESS.shadesmar, floor: ['crack2', 'sigil', 'crack2'], n: 7, flat: ['bead'], pile: ['bead'] };

  for (const s of O.take('glasstree', 'obelisk', 'crystals')) {
    const g = O.g.at(s.x, 0, s.z, s.ry);
    if (s.model === 'glasstree') { g.stamp(glassTreeT(R.int(0, 2), lo)); O.foot(s.x, s.z, 0.5, 0.5, 0, 0.5, true); }
    else if (s.model === 'obelisk') { monolith(g, R, { h: R.range(6, 8), r: 1.0 }); O.foot(s.x, s.z, 1.1, 1.1, 0, 0.6, true); }
    else { cluster(g, R, R.pick(['#6070ff', '#8060ff', '#5090ff']), { n: lo ? 7 : 13, h: 2.3, r: 0.8, glow: 0.9 }); O.foot(s.x, s.z, 0.9, 0.9, 0, 0.5, true); O.lamp(s.x, 1.5, s.z, '#7080ff', 6, 8, true); }
    paint.blot(3, s.x, s.z, 4, 1);
  }
  O.take('rocks');
  for (const d of O.decor('crystals', 'rocks')) d.model === 'crystals' ? O.put('sgem0', gemT(0, '#6070ff', 0.8), d.x, -0.05, d.z, d.ry, d.s * 0.35) : strew(O, 'stone', P.stoneT, 3, d.x, d.z, 0.3 * d.s);
  const rim = (e0, e1) => { const a = R() * TAU; return polar(a, edgeR(a) + R.range(e0, e1)); };
  // groves along the shore
  for (let i = 0; i < 30 * Math.max(0.6, O.k); i++) { const [x, z] = rim(1.5, 6); if (vn(x * 0.08, z * 0.08) < 0.4 || !O.claim(x, z, 2.2)) continue; const k = i % 2, cheap = lo || k === 1; O.put(`gt${k}${cheap}`, glassTreeT(k, cheap), x, h(x, z) - 0.1, z, R() * TAU, R.range(1.0, 1.9), null, { shadow: !k }); }
  for (let i = 0; i < 40 * O.k; i++) { const [x, z] = rim(1, 8); O.put('sgem' + (i % 2), gemT(i % 2, i % 2 ? '#8060ff' : '#6070ff', 0.8), x, h(x, z) - 0.1, z, R() * TAU, R.range(0.4, 1.8)); }
  for (let i = 0; i < 120 * O.k; i++) { const [x, z] = i % 4 ? rim(0, 9) : polar(R() * TAU, R.range(6, 28)); if (O.open(x, z, 0.3)) O.put('bead' + (i % 2), beadT(i % 2), x, h(x, z), z, R() * TAU, R.range(0.8, 1.6)); }
  for (let i = 0; i < 100 * O.k; i++) { const [x, z] = rim(0.5, 9); strew(O, 'stone', P.stoneT, 3, x, z, R.range(0.15, 0.8), { c: grey(R) }); }
  for (let i = 0; i < 7; i++) { const [x, z] = rim(6, 11); if (O.claim(x, z, 4)) blades(O.g.at(x, h(x, z) - 0.3, z, R() * 3), R, { h: R.range(6, 12), r: R.range(1.0, 1.6), n: 6, glow: 1 }); }

  // far shores: long low strands where rivers run in the living world, and spires of glass
  const sunA = -W.sunAz;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU + R() * 0.3; if (Math.abs(angDiff(a, sunA + 0.6)) < 0.35) continue;
    const d = i % 3 === 0 ? R.range(90, 140) : R.range(160, 450), [x, z] = polar(a, d), r = R.range(18, 45) * (0.6 + d / 400), top = R.range(-0.5, 3), rise = r * R.range(0.15, 0.4);
    const hh = (px, pz, f) => (1 - f * f) * rise * (0.7 + 0.6 * fb(px * 0.04, pz * 0.04, 3));
    island(O, { cx: x, cz: z, rad: q => r * (1 + 0.45 * Math.cos(2 * (q - a - 1.57))) * (1 + gn(Math.cos(q) * 2 + i, Math.sin(q) * 2) * 0.35), top, depth: 8, seg: lo ? 20 : 36, rings: 3, taper: 1.5, seed: i, writer: O.far, h: hh });
    for (let k = 0; k < (i % 2 ? 1 : 2); k++) { const bx = x + R.range(-r, r) * 0.3, bz = z + R.range(-r, r) * 0.3, bh = R.range(20, 70) * (0.6 + d / 400); if (R() < 0.5) blades(O.far.at(bx, top + rise * 0.5, bz, R() * 3), R, { h: bh, r: R.range(4, 9), n: 7 }); else crag(O.far.at(bx, top, bz, R() * 3), { r: R.range(6, 12), h: bh * 0.8, top: 0.15, seed: i * 3 + k, seg: 10, rings: 12, flat: true, beds: 6, ledge: 0.15, lean: [R.range(-0.2, 0.2), 0], sink: 5 }); }
    if (d < 260) for (let k = 0; k < 6; k++) { const [dx, dz] = polar(R() * TAU, R() * r * 0.6); O.put('gtf', glassTreeT(1, true), x + dx, top + hh(x + dx, z + dz, Math.hypot(dx, dz) / r) - 1, z + dz, R() * 3, R.range(2.5, 4)); }
    if (i % 2) O.put('sgemF', gemT(2, '#6070ff', 1.4), x + r * 0.2, top + rise * 0.6, z, R() * 3, R.range(5, 10));
  }
  // a spren city on the horizon
  await M.facadeMat(O, 'facade', { bay: 5, storey: 7, win: [0.35, 0.5], lit: 0.35, glow: [0.4, 0.42, 0.6], day: 1, tex: 'marble', fog: 0.38 });
  const [cx, cz] = polar(sunA + 0.6, 560);
  island(O, { cx, cz, rad: q => 150 * (1 + gn(Math.cos(q) * 2, Math.sin(q) * 2) * 0.3), top: 4, depth: 10, seg: 32, rings: 3, taper: 1.3, writer: O.far, h: (px, pz, f) => (1 - f) * 30 });
  for (let i = 0; i < 34; i++) {
    const dd = i ? Math.sqrt(R()) * 120 : 0, [dx, dz] = polar(R() * TAU, dd), hh = i ? R.range(25, 70) * (1.6 - dd / 100) : 170, r = i ? R.range(7, 14) : 16; O.far.at(cx + dx, 0, cz + dz, R() * 3);
    M.drum(O.far, 'facade', 0, 0, 0, r, r * 0.7, hh * 0.6, '#3a3a50', { seg: 8 }); M.drum(O.far, 'facade', 0, hh * 0.6, 0, r * 0.6, r * 0.45, hh * 0.4, '#40405a', { seg: 8 });
    M.turn(O.far, 'facade', [[r * 0.75, hh * 0.6], [r * 0.75, hh * 0.62], [r * 0.5, hh * 0.63]], 0, 0, 0, '#484860', 8); M.turn(O.far, 'facade', [[r * 0.6, hh], [r * 0.5, hh + r * 0.6], [r * 0.15, hh + r * 1.4], [0, hh + r * 2.6]], 0, 0, 0, '#484860', 8);
  }
  W.motes = { color: '#ffd9a0', n: 160, y: [3, 14], r: 60, flame: true };
}

// ------------------------------------------------------------------ visions
/** A fluted pillar of the old Radiants, whole or broken. */
function pillar(g, R, { h = 8, r = 0.6, c = '#d8d0c4', broken = false, lo = false, key = 'ashlar' } = {}) {
  const seg = lo ? 10 : 20;
  g.box(key, r * 2.8, 0.6, r * 2.8, 0, -0.2, 0, tint(c, 0.92));
  g.lathe(key, [[r * 1.3, 0.4], [r * 1.3, 0.55], [r * 1.1, 0.7], [r * 1.15, 0.8], [r, 0.95]], 0, 0, 0, c, seg);
  const n = lo ? 12 : 40, fl = i => (i % 2 ? 0.94 : 1), jag = Array.from({ length: n }, (_, i) => (broken ? Math.cos((i / n) * TAU) * r * 0.6 + gn(i * 0.5, h) * 0.3 : 0));
  const rows = [0, 0.5, 1].map(t => Array.from({ length: n }, (_, i) => { const a = (-i / n) * TAU, q = r * (1 - t * 0.15) * fl(i); return [Math.cos(a) * q, lerp(0.95, h, t) + jag[i] * t, Math.sin(a) * q]; }));
  g.grid(key, rows, c, { close: true, ao: (i, j) => (i % 2 ? 0.85 : 1) * (j ? 1 : 0.8) });
  if (broken) g.grid(key, [rows[2], rows[2].map(p => [p[0] * 0.05, h - 0.2, p[2] * 0.05])], tint(c, 0.85), { close: true });
  else {
    g.lathe(key, [[r * 0.85, h], [r * 0.95, h + 0.08], [r * 0.95, h + 0.2], [r * 1.25, h + 0.55], [r * 1.3, h + 0.65]], 0, 0, 0, c, seg); g.box(key, r * 2.7, 0.3, r * 2.7, 0, h + 0.65, 0, c);
    if (!lo) g.lathe('gold', [[r * 0.88, h - 0.45], [r * 0.93, h - 0.4], [r * 0.93, h - 0.25], [r * 0.88, h - 0.2]], 0, 0, 0, '#c8a868', 16);
  }
}
/** An arch between two piers, spanning x. */
function archway(g, R, { w = 6, h = 8, d = 1.2, t = 1.3, c = '#d8d0c4', broken = 0, key = 'ashlar', n = 14, attic = false } = {}) {
  const r = w / 2;
  for (const s of [-1, 1]) { g.box(key, t, h, d, s * (r + t / 2), 0, 0, c, { bev: 0.04 }); g.box(key, t + 0.4, 0.35, d + 0.4, s * (r + t / 2), h - 0.35, 0, tint(c, 1.05), { bev: 0.03 }); g.box(key, t + 0.4, 0.7, d + 0.4, s * (r + t / 2), 0, 0, tint(c, 0.92), { bev: 0.03 }); }
  for (let i = 0; i < n; i++) {
    if (broken && i / n > 1 - broken) break;
    const a = (i / n) * Math.PI + 0.003, b = ((i + 1) / n) * Math.PI - 0.003, p = (q, rr) => [Math.cos(q) * rr, h + Math.sin(q) * rr];
    g.prism(key, [p(a, r), p(a, r + t), p(b, r + t), p(b, r)], -d / 2, d / 2, tint(c, R.range(0.92, 1.05)));
    if (attic && !broken) { const a2 = (i / n) * Math.PI, b2 = ((i + 1) / n) * Math.PI, A = p(a2, r + t * 0.9), B = p(b2, r + t * 0.9), top = h + r + t + 0.4; g.prism(key, [A, [A[0], top], [B[0], top], B], -d * 0.42, d * 0.42, tint(c, 0.95)); }
  }
  if (attic && !broken) g.box(key, w + t * 2 + 0.5, 0.45, d + 0.5, 0, h + r + t + 0.4, 0, c, { bev: 0.03 });
}
const ORDER = ['#6cb8ff', '#e0e4ff', '#ff6a50', '#c8d8f0', '#60e0a0', '#ffb060', '#b080ff', '#f0d060', '#a8b8c8', '#e09060'];

export async function vision(O) {
  const { W, R, K } = O, lo = !O.hi; W.style = { mode: 2 }; W.skipDress = (x, z) => Math.hypot(x, z) < 11;
  W.dressAs = { ...DRESS.vision, floor: ['crack2', 'sigil', 'glyph', 'crack2'], n: 10, flat: ['pebble'], pile: ['rubble'], age: [0.3, 0.3, 0, 0.5] };
  moodU(O); gemMat(O, { glow: 2.2, body: 0.2, fog: 0.5 });
  vary(O, 'ashlar', 'ashlar', { grow: 0 }, 1.25);
  // inlaid metal and light keep ahead of the stones they lie on
  O.mats.lit = O.mats.gem; for (const m of [vary(O, 'inlay', 'gold', {}), O.mats.lit]) { m.polygonOffset = true; m.polygonOffsetFactor = -3; m.polygonOffsetUnits = -8; }
  const paint = new Paint(128, lo ? 128 : 256).fill((x, z, o) => { const d = Math.hypot(x, z), n = fb(x * 0.08 + 3, z * 0.08, 4); o[0] = clamp(ss(19, 28, d + n * 8) + ss(0.35, 0.55, n) * 0.8 * ss(12, 15, d), 0, 1); o[1] = ss(0.1, 0.5, fb(x * 0.15, z * 0.15, 3)) * 0.35; });
  const [gm, cm] = await Promise.all([floorMat('slabs', 'bedrock', paint, { tile: 4.5, ca: [0.8, 0.78, 0.78], cb: [0.85, 0.82, 0.82], stain: [0.72, 0.68, 0.65] }),
    landMat({ a: 'bedrock', rock: 'cliff', cr: '#8a7c70', rtile: 12, tile: 6, slope: [0.6, 0.8], fog: 0.5, big: true, sat: 0.8 }),
    paveMat(O, 'cut', 'hewn', { tile: 2, depth: 0.004, c: [0.78, 0.74, 0.7], rough: 1.3 })]);
  O.mats.crag = cm; O.paint = paint; W.groundTex = tex('slabs');
  const rad = a => 33 + fb(Math.cos(a) * 2.5 + 5, Math.sin(a) * 2.5, 3) * 3, h = (x, z) => -ss(28, 35, Math.hypot(x, z)) * 1.0;
  island(O, { rad, depth: 45, seg: lo ? 60 : 110, rings: lo ? 8 : 16, K: 16, mat: gm, paint, taper: 0.1, rough: 1.3, beds: 7, tile: 4.5, h });
  W.h = h;

  // the Oathgate floor
  const g = O.low.at(0, 0, 0), at = (r, a) => [Math.cos(a) * r, Math.sin(a) * r], pale = [1.05, 1.0, 0.94], mid = [0.78, 0.74, 0.7], dark = [0.5, 0.47, 0.47];
  const course = (r0, r1, c, len, alt, y = 0.03) => { const n = Math.max(10, Math.round((TAU * (r0 + r1)) / 2 / len / 10) * 10); for (let i = 0; i < n; i++) { const a = (i / n) * TAU + 0.01 / r1, b = ((i + 1) / n) * TAU - 0.01 / r1; sett(g, 'cut', [at(r0, a), at(r1, a), at(r1, (a + b) / 2), at(r1, b), at(r0, b)], tint(alt && i % 2 ? alt : c, R.range(0.94, 1.05)), { y, off: R() * 6 }); } };
  const ring = (key, r, w, c, y, uv) => { const b = g.buf(key), C = col(c), n = 120; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, e = ((i + 1) / n) * TAU, o = b.n; for (const [q, t] of [[r, a], [r, e], [r + w, e], [r + w, a]]) { const [u, v] = uv ? uv(i / n) : [t * r, q]; g.v(b, Math.cos(t) * q, y, Math.sin(t) * q, 0, 1, 0, C, 1, u, v); } b.idx.push(o, o + 1, o + 2, o, o + 2, o + 3); } };
  course(0.01, 1.0, dark, 0.6, null, 0.034); course(1.0, 2.4, mid, 0.9, null, 0.02); course(2.42, 3.8, mid, 1.0, null, 0.02); course(3.82, 5.2, mid, 1.1, null, 0.02);
  for (let i = 0; i < 10; i++) { const a = (i / 10 + 0.05) * TAU, w = TAU / 20; sett(g, 'cut', [at(1.0, a), at(2.8, a - w), at(5.1, a)], pale, { y: 0.03, off: i }); sett(g, 'cut', [at(1.0, a), at(5.1, a), at(2.8, a + w)], dark, { y: 0.03, off: i + 4 }); }
  course(5.22, 5.7, pale, 0.9);
  ring('lit', 5.72, 0.14, '#70b8ff', 0.03, () => [1.6, -1]);
  course(5.88, 6.3, pale, 1.0); course(6.32, 7.25, mid, 1.1, null, 0.022); course(7.27, 8.2, mid, 1.2, null, 0.022); ring('lit', 8.2, lo ? 0.12 : 0.08, '#70b8ff', 0.03, () => [1.0, -1]); course(8.31, 9.3, pale, 1.3); course(9.32, 9.7, [0.62, 0.59, 0.57], 0.8, null, 0.02);
  if (!lo) { ring('inlay', 5.6, 0.06, '#c8a868', 0.036); ring('inlay', 5.92, 0.06, '#c8a868', 0.036); }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10 + 0.05) * TAU, c = Math.cos(a), s = Math.sin(a), p = (t, o) => [c * t - s * o, s * t + c * o];
    sett(g, 'cut', [p(6.5, 0), p(7.25, -0.7), p(8.0, 0), p(7.25, 0.7)], dark, { y: 0.032, off: i });
    pave(g, 'lit', [p(6.95, 0), p(7.25, -0.25), p(7.55, 0), p(7.25, 0.25)], ORDER[i], 0.036, () => [0.5, -1]);
    const b = a + TAU / 20; pave(g, 'inlay', [at(6.4, b - 0.006), at(8.1, b - 0.005), at(8.1, b + 0.005), at(6.4, b + 0.006)], '#c8a868', 0.026);
    // a walk of stones out toward each pillar
    for (let t = 9.9; t < 26.5; t += 1.4) if (R() > ss(16, 28, t) * 0.7) sett(g, 'cut', [p(t, -0.7), p(t + 1.36, -0.7), p(t + 1.36, 0.7), p(t, 0.7)], tint(mid, R.range(0.95, 1.1)), { y: 0.018, off: R() * 5 });
  }

  // ten pillars, each bearing the light of an order
  for (let i = 0; i < 10; i++) {
    const a = (i / 10 + 0.05) * TAU, [x, z] = polar(a, 27.8), broken = i % 4 === 2, hh = broken ? R.range(3.5, 5.5) : 9, q = O.g.at(x, h(x, z) - 0.1, z, face(x, z));
    pillar(q, R, { h: hh, r: 0.6, broken, lo });
    shard(q, [0, hh + 2.0, 0], [0, 1, 0], 1.0, 0.38, ORDER[i], { glow: 1.5, ph: i / 10, prof: DOUBLE });
    if (i % 3 === 0) O.lamp(x * 0.93, 7, z * 0.93, ORDER[i], 16, 18, true);
  }
  // what is left of the colonnade behind them
  for (let i = 0; i < 10; i++) {
    if (i % 3) continue; const a = (i / 10 + 0.1) * TAU, [x, z] = polar(a, 30.5);
    archway(O.g.at(x, h(x, z) - 0.5, z, face(x, z)), R, { w: 6, h: 6.5, attic: true, n: lo ? 9 : 14 });
  }
  for (const s of O.take('ruin', 'obelisk')) {
    const q = O.g.at(s.x, 0, s.z, s.ry);
    if (s.model === 'ruin') { pillar(q, R, { h: R.range(1.8, 3.8), r: 0.6, broken: true, lo }); q.in(1.4, 0.25, 0.3, 0.7, q => q.lathe('ashlar', [[0, -0.45], [0.45, -0.45], [0.45, 0.45], [0, 0.45]], 0, 0, 0, '#c8c0b4', 14), 1, 0, 1.5); }
    else { pillar(q, R, { h: 7, r: 0.75, lo }); shard(q, [0, 9, 0], [0, 1, 0], 0.9, 0.4, '#80c0ff', { glow: 1.5, ph: 0.3, prof: DOUBLE }); }
    O.foot(s.x, s.z, 0.9, 0.9, 0, 0.6, true);
  }
  looseStones(O);
  for (let i = 0; i < 80 * O.k; i++) { const [x, z] = polar(R() * TAU, R.range(16, 31)); if (!O.open(x, z, 0.5)) continue; const s = Math.hypot(x, z) < 26.5 ? R.range(0.15, 0.35) : R.range(0.4, 1.1); O.low.at(x, h(x, z) - 0.04, z, R() * 3, 1, R.range(-0.1, 0.1)).box('ashlar', s * 1.5, s * 0.5, s, 0, 0, 0, tint('#c8c0b4', R.range(0.8, 1.05)), { bev: 0 }); }

  // fragments of the old world hanging in the air
  const N = Math.round(18 * Math.max(0.6, O.k));
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU + R() * 0.25, d = i % 3 === 0 ? R.range(75, 120) : R.range(130, 320), [x, z] = polar(a, d), r = R.range(8, 20) * (0.6 + d / 220), y = R.range(-30, 35) * (d / 160), far = lo || d > 200;
    fragment(O, R, x, y, z, r, { seed: i + 1, lo: far, deep: R.range(1.1, 1.9) });
    const q = O.far.at(x, y - 0.4, z, face(x, z) + R.range(-0.6, 0.6), r / 13), u = i % 4;
    if (u === 0) { q.box('ashlar', 21, 6, 3, 0, -6, 0, '#b0a89c', { bev: 0 }); } if (u === 0) for (const k of [-1, 0, 1]) q.in(k * 6.3, 0, 0, 0, q => archway(q, R, { w: 5, h: 6, n: 8, attic: true, broken: k === 1 && R() < 0.7 ? 0.5 : 0 }));
    else if (u === 1) { q.cyl('ashlar', 6, 6, 6.8, 0, -6, 0, '#c8c0b4', 16); for (let k = 0; k < 8; k++) { const [px, pz] = polar((k / 8) * TAU, 5), br = k > 4; q.in(px, 0.8, pz, 0, q => pillar(q, R, { h: br ? R.range(2, 4) : 7, r: 0.5, broken: br, lo: true })); } q.lathe('ashlar', [[5.6, 8.7], [5.6, 9.5], [4.4, 9.5], [4.4, 8.7]], 0, 0, 0, '#d0c8bc', 12, { a0: 0, a1: 3.4 }); }
    else if (u === 2) crag(O.far.at(x, y - 1, z, R() * 3), { r: r * 0.45, h: r * 1.4, top: 0.35, seed: i, seg: far ? 10 : 18, rings: far ? 8 : 16, beds: 3, ledge: 0.1 });
    else { q.lathe('ashlar', [[4.2, -6], [4.2, 0], [3.6, 2], [3.2, 12], [3.9, 12.6], [3.9, 13.6], [3.2, 13.6], [3.2, 13]], 0, 0, 0, '#cfc7bb', 12); for (let k = 0; k < 6; k++) { const [px, pz] = polar((k / 6) * TAU, 3.4); q.box('ashlar', 1, 9, 1.6, px, 0, pz, '#c8c0b4', { ry: -(k / 6) * TAU + 1.57, bev: 0 }); } shard(q, [0, 16, 0], [0, 1, 0], 1.8, 0.8, ORDER[i % 10], { glow: 1.5, ph: R(), prof: DOUBLE }); }
    // rubble drifting off beneath
    for (let k = 0; k < 6 * O.k; k++) { const [dx, dz] = polar(R() * TAU, r * R.range(0.6, 1.6)); strew(O, 'drift', qq => P.stoneT(qq + 4), 3, x + dx, z + dz, r * R.range(0.04, 0.14), { y: y - R.range(0.2, 1.8) * r, tilt: [R() * 3, R() * 3], c: grey(R) }); }
  }
  const { cloudDeck, clouds } = await import('./out-sky.js');
  const deck = cloudDeck(O, -110, { amp: 45, size: 3600 });
  const cl = []; for (let i = 0; i < 16; i++) { const [x, z] = polar(R() * TAU, R.range(150, 600)); cl.push([x, R.range(-80, -40), z, R.range(40, 90)]); }
  const heaps = clouds(O, cl, { op: 0.6 });
  O.moods.push(() => { for (const o of [deck, heaps]) { const u = o.material.uniforms; u.uSunC.value.multiplyScalar(0.55); u.uFogD.value = 0.0022; } });
  K.mist(W, -30, 1600, 0.35, 0.004, 1.0);
  W.motes = { color: '#ffe8b0', n: 200, y: [0, 20], r: 40 };
}

// ------------------------------------------------------------------ depths
/** A dripstone: tapering, ringed and fluted. Grows along +y. */
function drip(g, { r = 1, h = 5, seed = 1, lo = false, c, flare = 0.8, column = false }) {
  const seg = lo ? 9 : 20, n = lo ? 10 : 26, rows = [], AO = [];
  for (let j = 0; j <= n; j++) {
    const t = j / n, row = [], ar = [], prof = column ? 0.55 + 0.6 * (2 * t - 1) ** 6 + 0.2 * gn(t * 7, seed) : (1 - t) ** 0.8 * (1 + flare * (1 - ss(0, 0.3, t))) * (1 - ss(0.85, 1, t) * 0.8);
    for (let i = 0; i < seg; i++) {
      const a = (-i / seg) * TAU, ca = Math.cos(a), sa = Math.sin(a), fl = gn(ca * 3 + seed, sa * 3 + t * 1.5), ring = Math.sin(t * h * 4 + seed + fl * 2);
      const k = Math.max(0.01, prof * (1 + 0.07 * ring + 0.2 * n3(ca * 1.5 + seed, t * 4, sa * 1.5) + (column ? 0.35 : 0.2) * fl));
      row.push([ca * r * k + gn(t * 2, seed) * r * 0.25, t * h - 0.3, sa * r * k]); ar.push(clamp(0.8 + fl * 0.4 + ring * 0.1, 0.5, 1));
    }
    rows.push(row); AO.push(ar);
  }
  g.grid('crag', rows, c || [1, 1, 1], { close: true, uv: () => [0, 1], ao: (i, j) => AO[j][i] });
}
const dripT = k => template('drip' + k, g => drip(g, { r: 0.45 + k * 0.1, h: 3 + k, seed: k * 7 + 1, lo: true }));

export async function depths(O) {
  const { W, L, R, K } = O, lo = !O.hi, kind = O.kind, worked = kind === 'tower' || kind === 'pillar';
  W.style = { indoor: true, light: { I: 0.8, env: 0.6, hemi: 0.7, sun: '#a0b0ff', sky: '#7080c0', fog: '#07080e', fogD: 0.02, exp: 1.5 } };
  const hue = (W.hue = kind === 'pillar' ? '#ff5070' : kind === 'tower' ? '#50c0ff' : ['#ff5070', '#50c0ff', '#b070ff'][L.seed % 3]);
  const deep = { '#ff5070': '#ff2850', '#50c0ff': '#2090ff', '#b070ff': '#9040ff' }[hue];
  moodU(O); gemMat(O, { glow: 1.6, body: 0.08 });
  const edge = (x, z) => O.out(x, z), hz = -L.hz - 6, heart = kind ? kind === 'pillar' : L.seed % 3 === 0;
  const h = (x, z) => { const e = edge(x, z); if (e <= 0) return 0; const keep = worked || heart ? ss(6, 14, Math.hypot(x, z - hz)) : 1; return (ss(0, 16, e) * (2.5 + 4 * (fb(x * 0.08, z * 0.08, 3) + 0.4)) + ss(0, 3, e) * 0.25 * fb(x * 0.4, z * 0.4, 2)) * keep; };
  W.h = h;
  const paint = new Paint(128, lo ? 128 : 256).fill((x, z, o) => { const n = fb(x * 0.07 + O.seed, z * 0.07, 4), e = edge(x, z); o[0] = worked ? 1 - ss(-9, 1, e + n * 9) : ss(0.0, 0.35, n) * 0.9; o[1] = ss(0.1, 0.5, fb(x * 0.12, z * 0.12 + 5, 3)) * 0.5; o[3] = 0; });
  for (let i = 0; i < 8; i++) { const [x, z] = polar(R() * TAU, R.range(9, 22)); paint.blot(2, x, z, R.range(1.0, 2.4), 0.85, { sx: 1.5, ry: R() * 3, rough: 0.5 }); }
  const hc = col(deep).toArray().map(v => v * 1.2);
  const [gm, cm] = await Promise.all([floorMat('cave', worked ? 'flags' : 'shingle', paint, { tile: 4.5, ca: [0.9, 0.9, 0.95], cb: worked ? [0.85, 0.82, 0.82] : [0.6, 0.6, 0.65], stain: [0.6, 0.58, 0.6], rough: 0.95, glow: hc, seam: true, mat: { matte: 0.15 } }),
    landMat({ solid: true, rock: 'cave', cr: worked ? '#8a7a70' : '#7a7478', rtile: 7, slope: [2, 3], s1: worked ? [1.25, 1.0, 0.82] : [1.1, 1.02, 0.95], s2: worked ? [0.8, 0.75, 0.85] : [0.78, 0.8, 0.88], strata: 1, gloss: 0.75, bump: 1.3 })]);
  O.mats.crag = cm; O.paint = paint; W.groundTex = tex('cave');
  W.dressAs = { ...DRESS.depths, floor: ['crack2', 'stain', 'sigil', 'crack'], n: 14, flat: ['pebble', 'bone'], pile: ['rubble', 'bone'] };
  W.add(K.mesh(K.terrain(170, lo ? 60 : 110, h, { tile: 4.5 }), gm));

  // the vault: a folded shell with side passages opening off it
  const seg = lo ? 72 : 160, rows = lo ? 24 : 48, m0 = R.range(-0.6, 0.2), mouths = [m0, m0 + 2.3, m0 + 3.9].filter(m => Math.abs(angDiff(m, -Math.PI / 2)) > 0.5);
  const mouth = a => Math.max(0, ...mouths.map(m => 1 - ss(0.06, 0.18, Math.abs(angDiff(a, m)))));
  const shell = (a, t) => { // t 0 at the floor, 1 at the crown
    const el = t * 1.5708, ca = Math.cos(a), sa = Math.sin(a), ce = Math.cos(el), se = Math.sin(el);
    const big = fb3(ca * 1.5 + O.seed, se * 1.5, sa * 1.5, 3), fine = fb3(ca * 7, se * 7 + 3, sa * 7, 3), rib = 1 - Math.abs(gn(ca * 9 + O.seed, sa * 9 + se * 2));
    const y = se * 27 - 3, bt = (y + 10 + big * 4) / 3.2, ledge = (hash1(Math.floor(bt)) - 0.5) * 2.2 + (bt % 1) * 0.8;
    const r = 40 * Math.max(0, ce) ** 0.6 * (1 + big * 0.25) + (fine * 2.5 + ledge - rib * 1.8) * ce + mouth(a) * 35 * (1 - ss(3, 11, y));
    return [ca * r, y + fine * 1.8 * se, sa * r * 1.05, fine + ledge * 0.15 - rib * 0.2];
  };
  const S = G(seg, rows, (u, v) => shell((u % 1) * TAU, v * 0.999));
  const vault = new Geo(new Batch(), { mats: O.mats });
  vault.grid('crag', S.map(r => r.map(p => [p[0], p[1], p[2]])), [1, 1, 1], { uv: () => [0, 1], ao: (i, j, p) => clamp(0.85 + S[j][i][3] * 0.8, 0.4, 1) * (1 - 0.7 * ss(45, 70, Math.hypot(p[0], p[2]))) * (1 - 0.3 * ss(10, 24, p[1])) });
  // the shell neither casts shadow nor enters the traced light
  const shellM = vault.B.build(false); shellM.traverse(o => { o.userData.noBake = true; }); W.add(shellM);
  const roofAt = (x, z) => { const a = Math.atan2(z / 1.05, x), d = Math.hypot(x, z / 1.05); let y = 24; for (let t = 0.99; t > 0.3; t -= 0.02) { const p = shell(a, t); y = p[1]; if (Math.hypot(p[0], p[2] / 1.05) > d) break; } return y; };
  for (const m of mouths) { const [x, z] = polar(m, 50); O.lamp(x, 8, z * 1.05, hue, 80, 40, true); cluster(O.low.at(x, h(x, z * 1.05) - 0.5, z * 1.05, m), R, deep, { n: 10, h: 7, r: 2.5, glow: 1.3 }); }

  // dripstone and columns
  for (let i = 0; i < (worked ? 30 : 120) * Math.max(0.5, O.k); i++) { const [x, z] = polar(R() * TAU, Math.sqrt(R()) * 34), y = roofAt(x, z) + 4, len = Math.min(y - 10, 3 + R.range(2, 9) * (0.5 + vn(x * 0.1, z * 0.1))); if (len < 4.5) continue; const w = R.range(0.8, 2.4); O.put('drip' + (i % 3), dripT(i % 3), x, y, z, R() * TAU, [w, len / (3 + (i % 3)), w], grey(R, 0.8, 1.1), { tilt: [Math.PI, 0] }); }
  for (let i = 0; i < 12; i++) {
    if (!worked && i % 2) continue; const a = (i / 12 + 0.5 / 12) * TAU; if (mouth(a) > 0.05 || ((worked || heart) && Math.abs(angDiff(a, -Math.PI / 2)) < 0.4)) continue;
    const x = Math.cos(a) * (L.hx + R.range(6, 10)), z = Math.sin(a) * (L.hz + R.range(6, 10)), y = h(x, z), top = roofAt(x, z) + 6, r = worked ? R.range(1.6, 2.4) : R.range(2.4, 3.6), H = top - y + 1;
    if (worked) {
      const q = O.g.at(x, y - 1, z, face(x, z));
      q.lathe('bands', [[r * 1.6, 0], [r * 1.6, 2.2], [r * 1.3, 2.5], [r, 3], [r * 0.9, H - 6], [r * 1.3, H - 4.5], [r * 1.6, H - 3], [r * 1.6, H]], 0, 0, 0, '#c0b0a0', 16);
      for (let k = 0; k < 8; k++) { const [px, pz] = polar((k / 8 + 0.0625) * TAU, r * 0.95); q.cyl('bands', r * 0.2, r * 0.18, H - 8, px, 2.8, pz, '#b0a090', 6, false); }
      q.tube('gem', [[0, 4.5, r * 1.0], [0, 7, r * 1.0], [0, 10, r * 0.97]], [0.04, 0.18, 0.04], deep, 6, { flat: true, uv: () => [1.3, i * 0.1] });
    } else { drip(O.g.at(x, y - 1, z), { r, h: H, seed: i, lo, column: true }); for (let k = 0; k < 5; k++) { const [dx, dz] = polar(R() * TAU, r * R.range(0.5, 1.1)); drip(O.g.at(x + dx, y - 1, z + dz), { r: r * R.range(0.3, 0.5), h: H * R.range(0.15, 0.4), seed: i * 7 + k, lo: true }); drip(O.g.at(x + dx, top, z + dz, 0, 1, Math.PI), { r: r * R.range(0.3, 0.5), h: H * R.range(0.15, 0.35), seed: i * 5 + k, lo: true }); } }
    O.taken.push([x, z, r * 1.8]);
  }
  O.taken.push([0, hz, worked || heart ? 9 : 0]);
  for (let i = 0; i < (worked ? 15 : 70) * O.k; i++) { const a = R() * TAU, e = R.range(1.5, 14), x = Math.cos(a) * (L.hx + e), z = Math.sin(a) * (L.hz + e); if (O.free(x, z, 0.5)) O.put('drip' + (i % 3), dripT(i % 3), x, h(x, z) - 0.2, z, R() * TAU, R.range(0.4, 1.4) * (0.6 + e / 10), grey(R)); }
  for (let i = 0; i < 14; i++) { const a = R() * TAU, e = R.range(8, 14), x = Math.cos(a) * (L.hx + e), z = Math.sin(a) * (L.hz + e); if (O.free(x, z, 3) && mouth(a) < 0.1) strew(O, 'lrock', P.longRockT, 3, x, z, R.range(1.2, 2.6), { sink: 0.3, c: grey(R) }); }

  // the heart of the place
  if (heart) {
    const q = O.g.at(0, 0, hz);
    for (let i = 0; i < 3; i++) q.cyl('ashlar', 6.5 - i, 6.5 - i, 0.45, 0, i * 0.45 - 0.1, 0, '#b0a898', 20);
    shard(q, [0, 1, 0], [0, 1, 0], 26, 2.2, '#e04090', { glow: 0.7, sides: 8, prof: [[0, 1.2, 0.6], [0.3, 1.0, 0.8], [0.6, 0.9, 0.8], [1, 0.8, 0.6]] });
    for (let i = 0; i < (lo ? 70 : 160); i++) { const t = R() ** 1.4, a = R() * TAU, r = 2.3 * (1 - t * 0.3); shard(q, [Math.cos(a) * r * 0.6, 1.2 + t * 22, Math.sin(a) * r * 0.6], [Math.cos(a), R.range(0.1, 1.6), Math.sin(a)], R.range(1.0, 3.6) * (1.3 - t * 0.6), R.range(0.2, 0.5), R.pick(ORDER), { glow: R.range(0.6, 1.4), ph: R() }); }
    O.lamp(0, 6, -L.hz - 1, '#ff80c0', 120, 50, true); paint.blot(3, 0, hz, 14, 1);
  } else if (worked) {
    const q = O.g.at(0, -0.5, hz - 3);
    archway(q, R, { w: 8, h: 9, d: 3, t: 2, c: '#c0b0a0', key: 'bands', attic: true });
    q.box('plain', 8.2, 14, 0.2, 0, 0, -1.2, '#040406', { bev: 0 });
    q.box('bands', 30, 26, 4, 0, 0, -4, '#a89888', { bev: 0 });
    for (const s of [-1, 1]) { cluster(O.g.at(s * 8, h(s * 8, hz + 1) - 0.2, hz + 1), R, deep, { n: 12, h: 4.5, r: 1.3 }); shard(q, [s * 5, 6, 1.8], [0, 1, 0], 1.2, 0.4, deep, { glow: 1.5, prof: DOUBLE }); }
    O.lamp(0, 6, hz + 4, hue, 60, 36, true); paint.blot(3, 0, hz, 10, 0.8);
  }
  // crystal beds
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU + R() * 0.3, e = R.range(2.5, 9), x = Math.cos(a) * (L.hx + e), z = Math.sin(a) * (L.hz + e); if ((worked || heart) && Math.hypot(x, z - hz) < 10) continue;
    cluster(O.g.at(x, h(x, z) - 0.3, z, face(x, z), 1, 0.3), R, deep, { n: lo ? 8 : 16, h: R.range(2.5, 6.5), r: R.range(1, 2.2), glow: 0.8, thin: 0.12 });
    if (i % 3 === 0) O.lamp(x * 0.88, 3, z * 0.88, hue, 40, 24, true);
    paint.blot(3, x, z, 8, worked ? 0.5 : 1, { hard: 0.2 });
  }
  boulders(O); looseStones(O);
  for (const s of O.take('stalagmite', 'crystals')) {
    const q = O.g.at(s.x, 0, s.z, s.ry);
    if (s.model === 'stalagmite') {
      if (worked) pillar(q, R, { h: R.range(2.5, 5), r: 0.85, c: '#b8a898', broken: true, lo, key: 'bands' });
      else { drip(q, { r: 1.0, h: R.range(4, 6), seed: s.x, lo, flare: 0.4 }); for (let k = 0; k < 3; k++) { const [dx, dz] = polar(k * 2.1, 0.9); q.in(dx, 0, dz, 0, q => drip(q, { r: 0.4, h: R.range(1, 2.2), seed: k + s.z, lo: true })); } }
      O.foot(s.x, s.z, 1.3, 1.3, 0, 0.6, true);
    } else { cluster(q, R, deep, { n: lo ? 8 : 14, h: 2.3, r: 0.8, glow: 1.0 }); O.foot(s.x, s.z, 0.9, 0.9, 0, 0.5, true); paint.blot(3, s.x, s.z, 5, 0.9); }
  }
  const small = gemT(0, deep, 0.9);
  for (const d of O.decor('crystals')) O.put('gemS' + deep, small, d.x, -0.05, d.z, d.ry, d.s * 0.35);
  clusters(O, Math.round(24 * O.k), 4, 1.5, () => { const a = R() * TAU, e = R.range(-3, 8); return [Math.cos(a) * (L.hx + e), Math.sin(a) * (L.hz + e)]; }, (x, z) => { if (O.open(x, z, 0.3)) O.put('gemS' + deep, small, x, h(x, z) - 0.05, z, R() * TAU, R.range(0.15, 0.5) * (edge(x, z) > 0 ? 1.8 : 0.7)); });
  for (let i = 0; i < 500 * O.k; i++) { const [x, z] = polar(R() * TAU, R.range(4, 36)), e = edge(x, z); if (R() > 0.3 + ss(-8, 4, e) || (worked && paint.at(0, x, z) > 0.5 && R() < 0.8)) continue; strew(O, e > 1 ? 'stone' : 'chip', e > 1 ? P.stoneT : P.chipT, 3, x, z, e > 1 ? R.range(0.2, 0.8) : R.range(0.05, 0.16), { c: grey(R) }); }
  W.box = { x: 30, z: 32, h: 12 }; W.motes = { color: hue, n: 80, y: [0, 8], r: 26 };
}
