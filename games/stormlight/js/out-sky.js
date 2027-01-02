// The world seen in flight: broken plains, farmed valleys, coasts, the peaks around Urithiru and the top of the clouds.
import * as THREE from './three.js';
import { lib } from './models.js';
import { fb, gn, ss, clamp, lerp, tint, rng, template, terrace, curve } from './out-kit.js';
import { landMat, upland, crag, sheet, boulder } from './out-land.js';
import { moodU, hideMat } from './out-mats.js';
import * as P from './out-props.js';
import * as F from './out-flora.js';
import * as M from './out-marks.js';
import { STYLES } from './out-build.js';
import { sea } from './out-water.js';
import { tableland, populate, onPlate } from './out-plains.js';
import { TAU, polar, ready, strew, grey } from './out-field.js';

/** Keeps everything inside the flying space well below the flier. */
const ceiling = (x, z, y, top = -22) => { const d = Math.hypot(x, z); return lerp(Math.min(y, top), y, ss(150, 320, d)); };

// ------------------------------------------------------------------ clouds
/** A rolling deck of cloud with billows lit from the sun. */
export function cloudDeck(O, y, { amp = 40, size = 4400 } = {}) {
  const { W } = O, seg = O.hi ? 180 : 100;
  const G = new THREE.PlaneGeometry(2, 2, seg, seg).rotateX(-Math.PI / 2), A = G.attributes.position;
  const bil = (x, z) => { let s = 0, a = 0.6, f = 0.004; for (let i = 0; i < 3; i++) { const n = gn(x * f + i * 7.1, z * f); s += Math.sqrt(n * n + 0.04) * a * 1.5; a *= 0.45; f *= 2.1; } return s; };
  for (let i = 0; i < A.count; i++) { const w = v => Math.sign(v) * (Math.abs(v) * 0.3 + Math.abs(v) ** 2.2 * 0.7) * size / 2, x = w(A.getX(i)), z = w(A.getZ(i)); A.setXYZ(i, x, (bil(x, z) - 0.4) * amp + fb(x * 0.001, z * 0.001, 2) * amp, z); }
  G.computeVertexNormals(); G.computeBoundingSphere();
  const m = new THREE.ShaderMaterial({ uniforms: { tN: { value: lib.noise }, uTime: lib.time, uSky: { value: new THREE.Color(0.5, 0.6, 0.7) }, uSunC: { value: new THREE.Color(1, 1, 1) }, uSunD: { value: new THREE.Vector3(0, 1, 0) }, uFogD: { value: 0.002 }, uAmp: { value: amp } },
    vertexShader: 'varying vec3 vW; varying vec3 vN; varying float vH; void main(){ vec4 w = modelMatrix*vec4(position, 1.0); vW = w.xyz; vN = normal; vH = position.y; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: `uniform sampler2D tN; uniform float uTime, uFogD, uAmp; uniform vec3 uSky, uSunC, uSunD; varying vec3 vW; varying vec3 vN; varying float vH;
    float puff(vec2 p){ vec2 o = vec2(uTime*0.002, uTime*0.0007); return texture2D(tN, p*0.0019 + o).r*0.55 + texture2D(tN, p*0.0053 - o).g*0.3 + texture2D(tN, p*0.014 + o*2.0).b*0.15; }
    void main(){ vec3 V = vW - cameraPosition; float d = length(V); V /= d; vec2 q = vW.xz;
      float h = puff(q), e = 12.0; vec2 g = vec2(puff(q + vec2(e, 0.0)) - h, puff(q + vec2(0.0, e)) - h)/e;
      vec3 n = normalize(normalize(vN) + vec3(-g.x, 0.0, -g.y)*70.0*(1.0 - smoothstep(600.0, 1800.0, d)*0.7));
      vec2 s = normalize(uSunD.xz + 1e-4); float occ = clamp((puff(q + s*25.0) - h)*3.0 + (puff(q + s*60.0) - h)*1.5, 0.0, 1.0);
      float lit = clamp(dot(n, uSunD)*0.6 + 0.45, 0.0, 1.0)*(1.0 - occ*0.5);
      float top = clamp(vH/uAmp + 0.5 + (h - 0.5)*1.2, 0.0, 1.0);
      vec3 amb = mix(uSky, vec3(dot(uSky, vec3(0.33))), 0.25)*(0.3 + 0.35*top);
      vec3 c = amb + uSunC*lit*(0.2 + 0.4*top);
      c += uSunC*pow(max(dot(V, uSunD), 0.0), 8.0)*0.4*(1.0 - top*0.5);
      c = mix(c, uSky, 1.0 - exp(-pow(d*uFogD*1.5, 2.0)));
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const o = new THREE.Mesh(G, m); o.position.y = y; W.add(o); (W.water ||= []).push(m); return o;
}

/** Soft heaps of cloud, each a cluster of camera-facing puffs. list: [x, y, z, r]. */
export function clouds(O, list, { op = 0.8, per = 9 } = {}) {
  if (!list.length) return;
  const { W, R } = O, pos = [], cor = [], dat = [], idx = []; let n = 0;
  list = list.slice().sort((a, b) => Math.hypot(b[0], b[2]) - Math.hypot(a[0], a[2]));
  for (const [x, y, z, r] of list) for (let i = 0; i < (O.hi ? per : Math.ceil(per / 2)); i++) {
    const a = R() * TAU, d = R() * r, up = R() * (1 - d / r) * r * 0.6, s = r * R.range(0.35, 0.6) * (1.1 - (d / r) * 0.4), seed = R();
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x + Math.cos(a) * d * 1.4, y + up, z + Math.sin(a) * d); cor.push(u, v); dat.push(s, seed, up / (r * 0.6)); }
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4;
  }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('cor', new THREE.Float32BufferAttribute(cor, 2)); G.setAttribute('dat', new THREE.Float32BufferAttribute(dat, 3)); G.setIndex(idx);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tN: { value: lib.noise }, uTime: lib.time, uSky: { value: new THREE.Color(0.5, 0.6, 0.7) }, uSunC: { value: new THREE.Color(1, 1, 1) }, uSunD: { value: new THREE.Vector3(0, 1, 0) }, uFogD: { value: 0.002 }, uOp: { value: op } },
    vertexShader: `attribute vec2 cor; attribute vec3 dat; uniform vec3 uSunD; varying vec2 vC; varying vec3 vD; varying vec3 vW; varying vec3 vS;
    void main(){ vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), f = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
      vW = position + (r*cor.x*1.25 + u*cor.y*0.85)*dat.x; vC = cor; vD = dat; vS = vec3(dot(uSunD, r), dot(uSunD, u), dot(uSunD, f)); gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.0); }`,
    fragmentShader: `uniform sampler2D tN; uniform float uTime, uFogD, uOp; uniform vec3 uSky, uSunC, uSunD; varying vec2 vC; varying vec3 vD; varying vec3 vW; varying vec3 vS;
    void main(){ vec2 q = vC*0.22 + vD.y*7.0 + uTime*0.003; float nz = texture2D(tN, q).r*0.65 + texture2D(tN, q*2.7).g*0.35;
      float r = length(vC); float a = smoothstep(1.0, 0.25, r + (nz - 0.5)*0.9)*smoothstep(1.0, 0.8, r);
      float d = distance(vW, cameraPosition); a *= smoothstep(vD.x*0.5, vD.x*2.0, d);
      if (a < 0.01) discard;
      vec3 n = normalize(vec3(vC + (nz - 0.5), 0.8)); float lit = clamp(dot(n, vS)*0.5 + 0.5, 0.0, 1.0)*(0.55 + 0.45*clamp(vD.z + vC.y*0.4 + 0.3, 0.0, 1.0));
      vec3 c = uSky*0.6 + uSunC*lit*0.55; c = mix(c, uSky, 1.0 - exp(-pow(d*uFogD, 2.0)));
      gl_FragColor = vec4(c, a*uOp);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const o = new THREE.Mesh(G, m); o.frustumCulled = false; o.renderOrder = 3; W.add(o); (W.water ||= []).push(m); return o;
}
const cloudRing = (R, n, r0, r1, y0, y1, s0, s1) => Array.from({ length: n }, () => { const [x, z] = polar(R() * TAU, R.range(r0, r1)); return [x, R.range(y0, y1), z, R.range(s0, s1)]; });

// ------------------------------------------------------------------ things seen from above
/** A clump of canopy for woods seen from the air: a dark core under a broken shell of leaves. */
const canopyT = k => template('canopy' + k, g => {
  const R = rng(k + 1200), lc = [[0.6, 0.64, 0.5], [0.68, 0.66, 0.5], [0.55, 0.6, 0.5]][k];
  for (let i = 0; i < 4; i++) {
    const [x, z] = i ? polar(i * 2.1 + k, 3.4) : [0, 0], r = R.range(2.4, 3.6), y = R.range(3, 5.5);
    g.ball('canopy', r * 0.62, x, y - 0.4, z, '#2c3420', [1, 0.75, 1], 6);
    for (let q = 0; q < 9; q++) {
      const a = q * 2.4 + i, e = 0.15 + (q / 9) * 1.3, n = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)], o = [x + n[0] * r * 0.7, y + n[1] * r * 0.6, z + n[2] * r * 0.7];
      const t = [-Math.sin(a), 0, Math.cos(a)], w = r * 0.75, up = [-Math.cos(a) * Math.sin(e), Math.cos(e), -Math.sin(a) * Math.sin(e)];
      const ul = Math.hypot(...up) || 1, U = up.map(v => (v / ul) * w * 2);
      F.card(g, 'flora', F.LEAF, o, [t[0] * w, 0, t[2] * w], U, tint(lc, R.range(0.8, 1.15)), { mid: true, n: [n[0], n[1] + 0.4, n[2]], ao: 0.5 + e * 0.35, ao1: 0.55 + e * 0.35, sw: 0, sw1: 0 });
    }
  }
});
const cragT = k => template('aircrag' + k, g => { crag(g, { r: 10, h: 12 + k * 5, sx: 1.8, sz: 0.8, top: 0.6 + k * 0.1, seed: k * 13 + 1, seg: 14, rings: 7, beds: 6, ledge: 0.04, rough: 0.4, sink: 8, skirt: 0.4, crown: 2 }); });
const knobT = k => template('knob' + k, g => boulder(g, k + 300, { detail: 1, s: [1.4, 0.8, 1], cuts: 7 }));

async function airMats(O, rock = {}) {
  await Promise.all([ready(O, { cr: '#85705c', rtile: 24, big: true, top: [0.08, 0.1, 0.04], topK: 0.6, fog: 0.9, ...rock }), M.markMats(O), F.floraMat(O, 'flora', { near: 0, sway: 0, lift: 0.02 }), hideMat(O, 'canopy', { tex: 'moss', grain: 0.9, rough: 0.9, tile: 5, side: THREE.FrontSide })]);
}
function forest(O, H, n, reach, where, { s = [1.2, 2.2], c = [1, 1, 1] } = {}) {
  const { R } = O; let left = Math.round(n * Math.max(0.45, O.k));
  for (let t = 0; t < n * 6 && left > 0; t++) {
    const [x, z] = polar(R() * TAU, reach * Math.sqrt(R())); if (R() > where(x, z)) continue; left--;
    const k = Math.floor(R() * 3), sc = R.range(...s) * (1 + Math.hypot(x, z) / 900);
    O.put('canopy' + k, canopyT(k), x, H(x, z) - 1, z, R() * TAU, sc, tint(c, R.range(0.75, 1.15)), { receive: false, keep: true });
  }
}
/** A road laid over the ground. */
function road(g, H, pts, w = 5, c = '#8a7860') {
  const path = curve(pts.map(([x, z]) => [x, 0, z]), Math.max(8, pts.length * 12)), rows = [];
  path.forEach((p, i) => { const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, nx = (-(b[2] - a[2]) / l) * w / 2, nz = ((b[0] - a[0]) / l) * w / 2; rows.push([[p[0] + nx, H(p[0] + nx, p[2] + nz) + 0.7, p[2] + nz], [p[0] - nx, H(p[0] - nx, p[2] - nz) + 0.7, p[2] - nz]]); });
  g.grid('facade', rows, c, { flip: true, uv: () => M.BLANK, n: () => [0, 1, 0] });
  return path;
}
/** A stone bridge on arches between two points. */
function span(g, a, b, y, w = 8, drop = 20) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), c = '#9a8e7c', n = Math.max(2, Math.round(l / 16));
  g.in((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, Math.atan2(b[0] - a[0], b[1] - a[1]), g => {
    M.block(g, 'facade', w, 2, l, 0, -2, 0, c, { win: false }); for (const s of [-1, 1]) M.block(g, 'facade', 0.8, 1.2, l, s * (w / 2 - 0.4), 0, 0, c, { win: false });
    for (let i = 0; i <= n; i++) M.block(g, 'facade', w, drop, 3.5, 0, -drop, lerp(-l / 2, l / 2, i / n), tint(c, 0.85), { win: false });
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) M.block(g, 'facade', w * 0.95, 4, 4, 0, -6, lerp(-l / 2, l / 2, (i + 0.5) / n) + s * (l / n / 2 - 3), tint(c, 0.9), { win: false });
  });
}
/** A town of houses packed along streets, walled when large. */
function town(O, H, cx, cz, r, { S = STYLES.alethi, wall = true, roofs = ['slope', 'gable', 'flat', 'dome', 'slope'], ok = () => true, keep = true, ry = 0.4 } = {}) {
  const { R } = O, g = O.far.at(0, 0, 0), pitch = O.hi ? 15 : 20, c = Math.cos(ry), s = Math.sin(ry);
  for (let u = -r; u <= r; u += pitch) for (let v = -r; v <= r; v += pitch * 0.85) {
    const d = Math.hypot(u, v) / r + gn(u * 0.02 + cx, v * 0.02) * 0.15; if (d > 1 || Math.abs(u) < 6 || Math.abs(v) < 6 || R() < 0.1 + d * 0.25) continue;
    if (keep && d < 0.22) continue;
    const x = cx + u * c + v * s + R.range(-2, 2), z = cz - u * s + v * c + R.range(-2, 2); if (!ok(x, z)) continue;
    const w = R.range(8, pitch - 2);
    M.farHouse(g, R, x, H(x, z), z, ry + (R() < 0.5 ? 0 : Math.PI / 2) + R.range(-0.08, 0.08), { w, d: R.range(7, 11), h: R.range(5, 10) * (1.5 - d * 0.6), c: tint(R.pick(S.wall), R.range(0.65, 0.85)), roof: tint(R.pick(S.roof), R.range(0.7, 1.0)), kind: R() < 0.04 ? 'tower' : R.pick(roofs) });
  }
  if (keep) M.temple(O.far.at(cx, H(cx, cz), cz, ry, clamp(r / 400, 0.25, 0.6)), { kind: 'hall', c: '#b0a490', roof: tint(S.roof[0], 0.9), lo: true });
  if (wall) {
    const n = 18, pts = Array.from({ length: n }, (_, i) => { const [dx, dz] = polar((i / n) * TAU, r * (1.08 + 0.06 * gn(i, cx))); return [cx + dx, cz + dz]; });
    pts.forEach((p, i) => { const q = pts[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]), mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2; if (!ok(mx, mz)) return;
      const y0 = Math.min(H(...p), H(...q)) - 6, y1 = Math.max(H(...p), H(...q)) + 10;
      if (i % 5) M.block(O.far.at(mx, y0, mz, Math.atan2(q[0] - p[0], q[1] - p[1])), 'facade', 4, y1 - y0, l, 0, 0, 0, '#8e8474', { win: false });
      O.far.at(p[0], H(...p) - 4, p[1]); M.drum(O.far, 'facade', 0, 0, 0, 6, 5.5, 20, '#948a7a', { seg: 8 }); M.turn(O.far, 'facade', [[6.5, 20], [0, 28]], 0, 0, 0, tint(S.roof[0], 0.8), 8); });
  }
  O.far.at(0, 0, 0);
}

// ------------------------------------------------------------------ kinds of country
async function land(O, y) {
  const { W, R } = O, s0 = O.seed + 3.3, city = !!W.site.city;
  await airMats(O);
  const river = z => 70 + Math.sin(z * 0.0045 + s0) * 110 + Math.sin(z * 0.013 + s0 * 2) * 28 + gn(z * 0.02, s0) * 10;
  const wide = z => 1 + 0.45 * gn(z * 0.008, s0 + 5);
  const wy = y - 14, tz = -300, tx = river(tz) - 230, tr = 120;
  const kx = -420, kz = -700;
  const towns = [[tx, tz, tr], [river(360) + 170, 360, 60], [river(-700) + 190, -700, 70], [river(60) + 330, 60, 45]];
  const flatAt = (x, z) => { let k = 0; for (const [a, b, r] of towns) k = Math.max(k, 1 - ss(r, r + 90, Math.hypot(x - a, z - b))); if (city) k = Math.max(k, 1 - ss(260, 380, Math.hypot(x - kx, z - kz))); return k; };
  const h = (x, z) => {
    const r = Math.abs(x - river(z)), d = Math.hypot(x, z), fl = flatAt(x, z);
    let v = wy - 7 + 15 * ss(10 * wide(z), 42 * wide(z) + 6, r + fb(x * 0.03, z * 0.03, 2) * 12);
    // rolling ground, then storm-cut ridges with sheer lee faces
    const roll = (fb(x * 0.006 + s0, z * 0.006, 4) + 0.3) * 30;
    const ridge = upland(x * 0.0035 + 9, z * 0.005, s0, 4), cut = terrace(ridge * 70, 16, 0.75);
    v += ss(30, 200, r) * (Math.max(0, roll) + cut * ss(0.05, 0.4, fb(x * 0.002 + 4, z * 0.002 + s0, 2)) * ss(150, 350, r) * 1.2) * (1 - fl * 0.9);
    v += ss(650, 1500, d) * (60 + 420 * upland(x * 0.0013, z * 0.0013, s0 + 5, 5)) * ss(20, 300, r);
    return ceiling(x, z, v, -28);
  };
  const farm = (x, z, v) => { let k = 0; for (const [a, b, r] of towns) { const d = Math.hypot(x - a, z - b); k = Math.max(k, ss(r * 0.9, r * 1.2, d) * (1 - ss(r + 150, r + 320, d))); } return Math.max(k, (1 - ss(120, 260, Math.abs(x - river(z)))) * ss(-0.1, 0.1, fb(x * 0.006 + 40, z * 0.006, 2))) * (1 - ss(wy + 30, wy + 50, v)) * (1 - flatAt(x, z)); };
  const wood = (x, z) => ss(0.0, 0.25, fb(x * 0.005 + 17 + s0, z * 0.005, 3));
  const lm = await landMat({ a: 'ground', b: 'grass', ca: [0.9, 0.86, 0.84], cb: [0.78, 0.8, 0.85], cr: '#85705c', tile: 16, rtile: 36, big: true, air: 7, fields: 1, fog: 0.9, haze: [wy, 160, 0.3], snow: [y + 330, 0.9], slope: [0.72, 0.86] });
  const m = sheet(O, lm, h, { size: 4400, seg: 260, warp: 1.5,
    cover: (x, z, v) => (v < wy + 3 ? 0 : farm(x, z, v) > 0.5 ? 1 : clamp(0.45 + fb(x * 0.01, z * 0.01, 2) * 0.5 - ss(y + 80, y + 220, v) * 0.6, 0, 0.54) * (1 - flatAt(x, z) * 0.6)),
    tint: (c, x, z, v) => { const w = wood(x, z) * (1 - farm(x, z, v)) * (1 - flatAt(x, z)); c.setRGB(1 - w * 0.45, 1 - w * 0.35, 1 - w * 0.5); if (v < wy + 2) c.multiplyScalar(0.7); } });
  const H = m.userData.h;
  sea(O, wy, { deep: [0.025, 0.06, 0.065], shallow: [0.09, 0.14, 0.12], chop: 0.6, foam: 0.03, flow: 3, clarity: 3, bed: H, span: 1800, geo: false, size: 4400 });
  const dry = (x, z) => Math.abs(x - river(z)) > 50 * wide(z) + 5;
  towns.forEach(([a, b, r], i) => town(O, H, a, b, r, { wall: i === 0, keep: i % 2 === 0, ok: dry, ry: 0.3 + i }));
  // roads and bridges
  const g = O.far.at(0, 0, 0), bz = -290, bx = river(bz);
  span(g, [bx - 75, bz], [bx + 75, bz], wy + 11, 9, 22);
  road(g, H, [[tx + tr * 0.8, tz], [bx - 75, bz]]); road(g, H, [[bx + 75, bz], [bx + 140, -150], [river(60) + 200, 40], [towns[3][0], towns[3][1]], [river(150) + 200, 150], [river(200) + 110, 180], [towns[1][0], towns[1][1]], [towns[1][0] + 200, 800]]);
  road(g, H, [[tx, tz - tr], [river(-520) - 150, -520], city ? [kx, kz + 200] : [river(-700) - 250, -850]]);
  road(g, H, [[tx - tr, tz], [tx - 400, tz + 100], [tx - 800, tz + 50]]);
  const bz2 = -690; span(g, [river(bz2) - 55, bz2], [river(bz2) + 55, bz2], wy + 11, 8, 22); road(g, H, [[river(bz2) + 55, bz2], [towns[2][0], towns[2][1]]]);
  // farmsteads among the fields
  for (let i = 0; i < 40 * O.k; i++) { const [x, z] = polar(R() * TAU, R.range(60, 700)); if (!dry(x, z) || farm(x, z, H(x, z)) < 0.6) continue; for (let k = 0; k < 3; k++) M.farHouse(g, R, x + k * 11, H(x + k * 11, z), z + R.range(-4, 4), -Math.PI / 2, { w: 7, d: 9, h: 4, c: '#8a8070', roof: '#6a5a48', kind: 'slope' }); }
  if (city) { town(O, H, kx, kz, 270, { S: STYLES.kholinar, keep: false, ok: (x, z) => dry(x, z) && Math.hypot(x - kx, z - kz) > 90 }); M.kholinar(O.far.at(kx, H(kx, kz) - 4, kz, 0.3, 1.3), { lo: !O.hi }); }
  forest(O, H, 1800, 900, (x, z) => { const v = H(x, z); return dry(x, z) && flatAt(x, z) < 0.1 && farm(x, z, v) < 0.3 && v < y + 160 ? wood(x, z) + 0.03 : 0; });
  for (let i = 0; i < 60 * Math.max(0.5, O.k); i++) { const [x, z] = polar(R() * TAU, R.range(80, 900)); const v = H(x, z); if (!dry(x, z) || flatAt(x, z) > 0.05 || farm(x, z, v) > 0.3) continue; const k = i % 3, s = R.range(0.8, 2.2) * (Math.hypot(x, z) < 200 ? 0.6 : 1); O.put('aircrag' + k, cragT(k), x, v - 2, z, R.range(-0.4, 0.4) + Math.PI / 2, s, grey(R), { receive: false }); }
  for (let i = 0; i < 80 * O.k; i++) { const [x, z] = polar(R() * TAU, R.range(0, 400)); if (flatAt(x, z) > 0.2 || farm(x, z, H(x, z)) > 0.5) continue; strew(O, 'knob', knobT, 3, x, z, R.range(1.5, 4.5), { y: H(x, z), sink: 0.2, c: grey(R) }); }
  clouds(O, cloudRing(R, 16, 500, 1500, y + 120, y + 260, 70, 150), { op: 0.75 });
}

async function coast(O, y) {
  const { R } = O, s0 = O.seed + 1.7, S = await import('./out-ship.js');
  await Promise.all([airMats(O, { cr: '#7c746c' }), S.sailMats(O)]);
  const shoreZ = x => -260 + Math.sin(x * 0.004 + s0) * 120 + fb(x * 0.005 + s0, 2.2, 3) * 160;
  const isles = [[150, 60, 70, 22], [-190, -40, 90, 40], [-60, 260, 80, 30], [330, -60, 110, 60], [-420, 250, 140, 90], [380, 380, 120, 70], [40, -120, 30, 12]];
  const h = (x, z) => {
    const d = shoreZ(x) - z; let v = y - 30 + 30 * ss(-120, 0, d);
    if (d > 0) v = y + ss(0, 30, d) * (4 + 30 * ss(0.1, 0.4, fb(x * 0.004, 7.7, 2))) + ss(20, 500, d) * (40 + 90 * (fb(x * 0.004 + s0, z * 0.004, 4) + 0.3)) + ss(300, 1200, d) * 380 * upland(x * 0.0015, z * 0.0015, s0, 5);
    for (const [ix, iz, r, hh] of isles) { const dx = x - ix, dz = z - iz, ca = Math.cos(ix), sa = Math.sin(ix), q = Math.hypot((dx * ca + dz * sa) * 0.7, (dz * ca - dx * sa) * 1.5) / r + fb(x * 0.012, z * 0.012, 4) * 0.6; if (q < 1.8) v = Math.max(v, y - 30 * ss(1, 1.8, q) + (q < 1 ? 2.5 * ss(1, 0.9, q) + hh * ss(0.95, 0.4, q) * (0.15 + 1.3 * upland(x * 0.011, z * 0.011, 4, 4)) : 0)); }
    return ceiling(x, z, v, -25);
  };
  const lm = await landMat({ a: 'sand', b: 'grass', ca: [0.95, 0.92, 0.9], cb: [0.78, 0.82, 0.85], cr: '#7c746c', tile: 16, rtile: 36, big: true, air: 6, fog: 0.9, haze: [y, 150, 0.3], snow: [y + 360, 0.8], slope: [0.6, 0.78] });
  const m = sheet(O, lm, h, { size: 4400, seg: 240, warp: 1.4, cover: (x, z, v) => ss(y + 3, y + 9, v) * (1 - ss(y + 200, y + 350, v) * 0.6), tint: (c, x, z, v) => { c.multiplyScalar(0.7 + 0.3 * ss(y - 2, y + 3, v)); const w = ss(-0.1, 0.2, fb(x * 0.006, z * 0.006, 3)) * ss(y + 8, y + 14, v) * ss(130, 170, Math.hypot(x + 80, z - shoreZ(-80) + 90)); c.r *= 1 - w * 0.5; c.g *= 1 - w * 0.4; c.b *= 1 - w * 0.55; } });
  const H = m.userData.h;
  sea(O, y, { deep: [0.008, 0.05, 0.08], shallow: [0.06, 0.24, 0.25], chop: 0.9, foam: 0.2, clarity: 7, bed: H, span: 2000, geo: false });
  // a harbour town
  const hx = -80, hz = shoreZ(hx) - 90;
  town(O, H, hx, hz, 130, { S: STYLES.thaylen, roofs: ['gable', 'gable', 'dome', 'slope'], ok: (x, z) => H(x, z) > y + 3, wall: false });
  for (let i = -2; i <= 2; i++) { const x = hx + i * 40, z = shoreZ(x); O.far.at(x, y, z); M.block(O.far, 'facade', 6, 6, 70, 0, -3.5, 20, '#6a5a48', { win: false }); if (i % 2) S.vessel(O.far.at(x + 14, y - 0.2, z + 40, 0.1, 1.1), R, { furl: true, lo: true }); }
  for (let i = 0; i < 10; i++) { const a = i * 0.13, x = hx + 160 - (1 - Math.cos(a)) * 110, z = shoreZ(hx + 160) - 15 + Math.sin(a) * 110; M.block(O.far.at(x, y - 5, z, -a), 'facade', 10, 8, 17, 0, 0, 0, '#7a746a', { win: false, taper: 1.5 }); if (i === 9) M.drum(O.far, 'facade', 0, 0, 6, 4.5, 3.2, 26, '#a89c88', { seg: 10 }); }
  forest(O, H, 2200, 900, (x, z) => { const v = H(x, z); return v > y + 8 && v < y + 200 && Math.hypot(x - hx, z - hz) > 150 ? ss(-0.1, 0.2, fb(x * 0.006, z * 0.006, 3)) : 0; }, { c: [0.85, 0.9, 0.85], s: [0.9, 1.5] });
  for (let i = 0; i < 9; i++) { const [x, z] = polar(R() * TAU, R.range(60, 600)); if (H(x, z) > y - 12) continue; S.vessel(O.far.at(x, y - 0.3, z, R() * 6, R.range(1.1, 1.6)), R, { lo: !O.hi || i > 3, masts: R.int(2, 3), band: R() < 0.4 ? '#8a4a3a' : null, flag: R.pick(['#2e6a66', '#7a2e28', '#2c4c9a']) }); }
  for (let i = 0; i < 10; i++) { const [ix, iz, r] = isles[i % isles.length], [dx, dz] = polar(R() * TAU, r * R.range(1.2, 1.6)), x = ix + dx, z = iz + dz, k = i % 3; O.put('aircrag' + k, cragT(k), x, y - 4, z, R() * 6, [R.range(0.7, 1.3), R.range(0.5, 0.9), R.range(0.7, 1.3)], grey(R), { receive: false }); }
  clouds(O, cloudRing(R, 14, 600, 1500, y + 150, y + 280, 80, 160), { op: 0.75 });
}

async function peaks(O, y) {
  const { R } = O, s0 = O.seed + 2.1, tx = 120, tz = -760, sc = 1.9, ty = y - 70;
  await airMats(O, { cr: '#8a8a90', top: [0.7, 0.74, 0.82], topK: 1, rtile: 40, s1: [1.05, 1.0, 0.98], s2: [0.85, 0.88, 0.95] });
  const h = (x, z) => {
    const d = Math.hypot(x, z), t = Math.hypot(x - tx, z - tz);
    const u = upland(x * 0.0017, z * 0.0017, s0, 5), fine = upland(x * 0.006, z * 0.006, s0 + 3, 3);
    let v = y - 230 + ss(120, 650, d) * (120 + 560 * u) * ss(300, 650, t) + fine * 25 * ss(100, 400, d);
    // the massif the tower is cut from, rising behind it
    const back = ss(tz + 60, tz - 300, z + (u - 0.4) * 200), edge = t + (u - 0.4) * 220 + fine * 60;
    const shelf = ty - 360 + (1 - ss(320, 500, t + (edge - t) * 0.4)) * 350;
    const massif = back * (1 - ss(200, 900, Math.hypot((x - tx - 150) * 0.6, z - tz + 420))) * (180 + 520 * u);
    v = Math.max(v, shelf + massif);
    if (z > tz - 60) v = lerp(Math.min(v, ty - 22), v, ss(300, 420, t));
    return ceiling(x, z, v, -60);
  };
  const lm = await landMat({ a: 'ground', b: 'ground', ca: [0.8, 0.82, 0.9], cr: '#8a8a90', s1: [1.08, 1.02, 0.98], s2: [0.85, 0.88, 0.95], strata: 0.15, tile: 20, rtile: 90, big: true, air: 5, bump: 0.6, fog: 0.8, haze: [y - 220, 300, 0.55], snow: [y - 120, 1, 0.08], slope: [0.75, 0.9] });
  sheet(O, lm, h, { size: 4400, seg: 280, warp: 1.0, cz: -150, rock: () => 0.6 });
  M.urithiru(O.far.at(tx, ty, tz, -0.15, sc), { lo: !O.hi });
  cloudDeck(O, y - 150, { amp: 45 });
  clouds(O, [...cloudRing(R, 22, 220, 900, y - 130, y - 100, 50, 110), ...cloudRing(R, 8, 900, 1600, y + 150, y + 300, 100, 180)], { op: 0.7 });
}

async function overcast(O, y) {
  const { R } = O; moodU(O);
  O.mats.crag = await landMat({ solid: true, cr: '#6c6e76', rtile: 60, slope: [2, 3], big: true, top: [0.7, 0.74, 0.82], topK: 1, fog: 0.8 });
  cloudDeck(O, y - 10, { amp: 55 });
  const lm = await landMat({ a: 'ground', cr: '#6c6e76', tile: 20, rtile: 60, big: true, fog: 0.8, snow: [y, 1], slope: [0.8, 0.95] });
  sheet(O, lm, (x, z) => { const d = Math.hypot(x, z); return y - 120 + ss(500, 1100, d) * 620 * Math.max(0, upland(x * 0.0014, z * 0.0014, O.seed, 5) - 0.25) * ss(-0.1, 0.3, fb(x * 0.0008 + 3, z * 0.0008, 2)); }, { size: 4400, seg: 200, warp: 0.4, rock: () => 1 });
  clouds(O, [...cloudRing(R, 40, 180, 1400, y, y + 30, 50, 130), ...cloudRing(R, 10, 500, 1300, y + 60, y + 160, 90, 170)], { op: 0.8 });
}

export async function below(O, kind, y) {
  if (kind === 'clouds') return overcast(O, y);
  if (kind === 'sea') return coast(O, y);
  if (kind === 'urithiru') return peaks(O, y);
  return land(O, y);
}

export async function sky(O) {
  const { W, R } = O, kind = O.kind || 'plains'; W.style = { fog: 0.4, vol: 0.5 };
  if (kind === 'plains') {
    const top = -60;
    await airMats(O, { cr: '#8a705c', s1: [1.18, 1.0, 0.86], s2: [0.8, 0.78, 0.84], top: [0.2, 0.15, 0.11], topK: 0.3, rtile: 14 });
    const Fr = await tableland(O, { top, main: false });
    populate(O, Fr, { reach: 480, k: 1.8 });
    // more relief on the plates: shelves, knuckles and the odd encampment
    let camps = 0;
    for (const Pl of Fr.plates) {
      if (Pl.d > 650) continue;
      for (let i = 0; i < 10 * O.k; i++) { const [x, yy, z] = onPlate(R, Pl, 0.1, 0.85); strew(O, 'knob', knobT, 3, x, z, R.range(1, 3.5), { y: yy, sink: 0.25, c: grey(R) }); }
      if (Pl.d > 200 && R() < 0.25) { const [x, yy, z] = onPlate(R, Pl, 0, 0.5), k = R.int(0, 2); O.put('aircrag' + k, cragT(k), x, yy - 2, z, R() * 6, [R.range(0.8, 1.6), R.range(0.4, 1.0), R.range(0.8, 1.4)], grey(R), { receive: false }); }
      if (camps < 3 && Pl.d > 120 && Pl.d < 400 && R() < 0.3) { camps++; const [x, yy, z] = onPlate(R, Pl, 0, 0.3), c = ['#2c4c9a', '#3a5a3a', '#7a2e28'][camps - 1];
        for (let i = 0; i < 14; i++) { const px = x + (i % 5) * 7 - 14, pz = z + Math.floor(i / 5) * 8 - 8; P.tent(O.far.at(px, Pl.hAt(px, pz, 10) - 0.2, pz, 0, 1.3), R, { lod: 1, c: i % 4 ? '#a89878' : c }); }
        P.pavilion(O.far.at(x, yy - 0.3, z - 18, 0, 1.4), R, { c, lod: 1 }); }
      if (Pl.d < 400 && R() < 0.5) { const [cx, , cz] = onPlate(R, Pl, 0.2, 0.7); for (let i = 0; i < 8 * O.k; i++) { const x = cx + R.range(-10, 10), z = cz + R.range(-10, 10); strew(O, 'shaleA', k => P.shaleT(k, true), 3, x, z, R.range(2, 4), { y: Pl.hAt(x, z, 8), keep: true }); } }
    }
    clouds(O, cloudRing(R, 12, 700, 1600, 120, 260, 90, 170), { op: 0.7 });
  } else await below(O, kind, -70);
  W.h = () => -60; W.noDecor = true;
}
