// Procedural architecture, batched per material.
import * as THREE from 'three';
import { Geo, Solids } from './geo.js';
import { mat, tile, setOf, surface, reliefOf, lib } from './materials.js';
import { rng } from '../../core/util.js';
import { spans } from '../../core/layout.js';

const PI = Math.PI;
export const ARCH_MATS = {
  house: ['clapboard', 'roof', 'brick', 'concrete', 'oldwood', 'stonewall', 'white', 'trim', 'wood', 'planks'],
  academy: ['ivory', 'marble', 'slate', 'gold', 'wood'], rotunda: ['ivory', 'marble', 'gold'], stadium: ['concrete', 'steel', 'grass', 'white'],
  turret: ['castle', 'slate'], temple: ['darkstone', 'marble', 'gold', 'blackstone'], manor: ['stonewall', 'slate', 'wood', 'ivory', 'trim'],
  anorak: ['onyx', 'gold'], galleon: ['oldwood', 'planks', 'cloth', 'gold'], cave: ['rock', 'darkrock'], scaffold: ['rust'], ruin: ['rust', 'burned'], megadon: ['concrete', 'steel'],
  pyramid: ['darkstone', 'darkmetal'], room: [],
  casement: ['white', 'trim', 'cloth'], taper: ['gold'], lanes: ['floor', 'wood', 'darkmetal', 'trim', 'white'], rib: ['darkmetal'], screen: ['darkmetal', 'steel'], bunting: ['cloth'],
};

export class Batch {
  /** ground(x, y, z): the floor under a point, for weathering and for telling buried edges. */
  constructor(ground = null, reach = 200) { this.reach = reach; this.detail = !lib.q.pom ? 0 : lib.q.pom >= 12 ? 2 : 1; this.g = new Map(); this.stack = []; this.ground = ground; this.solids = lib.q.pom ? new Solids() : null; this.budget = { n: lib.q.bevels || 0 }; }
  get(m) {
    let g = this.g.get(m);
    if (!g) {
      const plain = m === 'glow' || m === 'glass' || m.startsWith('fac:');
      g = new Geo(plain ? 1 : tile(setOf(m))); g.stack = [new THREE.Matrix4(), ...this.stack]; this.g.set(m, g);
      if (this.solids) { if (plain) g.solids = null; else g.relief(this.solids, { bevel: reliefOf(m).carve ? 0 : 0.018, budget: this.budget, ground: this.ground }); }
    }
    g.col = [1, 1, 1]; return g;
  }
  c(m, col) { const g = this.get(m); if (col) g.color(...col); return g; }
  push(x, y, z, a = 0, s = 1) {
    const M = (this.stack[this.stack.length - 1] || new THREE.Matrix4()).clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a), new THREE.Vector3(s, s, s)));
    this.stack.push(M); for (const g of this.g.values()) g.stack.push(M);
  }
  pop() { this.stack.pop(); for (const g of this.g.values()) g.stack.pop(); }
  build(group, o = {}) {
    for (const [k, g] of this.g) {
      if (!g.count) continue;
      const m = k.startsWith('fac:') ? facadeMat(k.slice(4)) : mat(k), mesh = new THREE.Mesh(g.build(), m);
      mesh.castShadow = k !== 'glow' && k !== 'glass' && !o.noShadow; mesh.receiveShadow = k !== 'glow';
      if (k === 'glass') mesh.renderOrder = 2;
      mesh.matrixAutoUpdate = false; group.add(mesh);
    }
    this.g.clear();
  }
}

// ---------------------------------------------------------------- facades
const facCache = {};
const FAC = { glass: [[0.08, 0.12, 0.16], 0.1, 0.9, 0.15, [1, 0.85, 0.6]], office: [[0.3, 0.29, 0.27], 0.8, 0, 0.18, [1, 0.9, 0.7]], brick: [[0.25, 0.12, 0.09], 0.9, 0, 0.2, [1, 0.7, 0.4]], neon: [[0.03, 0.03, 0.05], 0.3, 0.6, 0.12, [0.6, 0.8, 1]], chrome: [[0.5, 0.55, 0.62], 0.15, 1, 0.15, [0.5, 0.7, 1]], spire: [[0.6, 0.58, 0.55], 0.4, 0.2, 0.2, [1, 0.85, 0.6]] };
export const facadeNight = { value: 0.3 };
function trimMat() {
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.3, 0.3, 0.3), roughness: 0.6, metalness: 0.2, vertexColors: true });
  return surface(m, 'factrim', sh => {
    sh.uniforms.tWear = { value: lib.wear };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTW; varying vec3 vTN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTW = position; vTN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTW; varying vec3 vTN; uniform sampler2D tWear;')
      .replace('#include <color_fragment>', `#include <color_fragment>
vec2 tq = abs(vTN.y) > 0.5 ? vTW.xz : vec2(vTW.x + vTW.z, vTW.y);
vec3 tw = texture2D(tWear, tq * 0.21).rgb; float streak = texture2D(tWear, tq * vec2(0.5, 0.05)).b;
diffuseColor.rgb *= (0.8 + 0.4 * tw.r) * (1.0 - smoothstep(0.55, 0.8, streak) * 0.35 * uAge.x);
if (uAge.w > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, uDust, smoothstep(0.6, 0.9, vTN.y + (tw.b - 0.5) * 0.5) * min(uAge.w * 1.5, 1.0));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness + (tw.r - 0.5) * 0.5 - uAge.z * 0.3, 0.1, 1.0);');
  }, { rim: true });
}
function facadeMat(style) {
  const lvl = lib.wear && lib.q.pom ? (lib.q.pom >= 12 ? 2 : 1) : 0, key = style + lvl;
  if (facCache[key]) return facCache[key];
  if (style === 'trim') return facCache[key] = trimMat();
  const [c, r, me, lit, warm] = FAC[style] || FAC.office, glassy = style === 'glass' || style === 'chrome' || style === 'neon';
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(...c), roughness: r, metalness: me, vertexColors: true });
  surface(m, 'fac' + key, sh => {
    sh.uniforms.uNight = facadeNight; if (lvl) sh.uniforms.tWear = { value: lib.wear };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vF; varying vec3 vFN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = uv; vFN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vF; varying vec3 vFN; uniform float uNight; float fh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }${lvl ? '\nuniform sampler2D tWear;' : ''}`)
      .replace('#include <color_fragment>', `
vec2 cellSz = vec2(${glassy ? '2.0, 3.6' : '3.0, 3.4'}); vec2 g = vF / cellSz; vec2 id = floor(g), f = fract(g);
float side = 1.0 - step(0.5, abs(vFN.y));
vec2 fw = fwidth(g); float aa = clamp(max(fw.x, fw.y) * 1.5, 0.0, 1.0);
vec2 lo = ${glassy ? 'vec2(0.06, 0.12)' : 'vec2(0.22, 0.28)'}, hi = ${glassy ? 'vec2(0.94, 0.92)' : 'vec2(0.78, 0.8)'};
float win = side * mix(step(lo.x, f.x) * step(f.x, hi.x) * step(lo.y, f.y) * step(f.y, hi.y), (hi.x - lo.x) * (hi.y - lo.y), aa);
float rnd = fh(id + floor(vColor.rg * 50.0)); float on = step(rnd, ${lit.toFixed(2)} * (0.3 + uNight * 1.4));
vec3 wallc = diffuseColor.rgb * (0.8 + 0.4 * texture2D(tNoise, vF * 0.05).g);
${style === 'neon' || style === 'spire' || style === 'chrome' ? '' : 'wallc *= vColor;'}
float reveal = 0.0, room = 1.0, fRough = 0.0; vec2 pane = vec2(0.0);
${lvl ? `{
  // windows sit back in the wall: follow the eye through the opening to the glass or the reveal
  vec3 fp = -vViewPosition, fn = normalize(vNormal); vec3 q0 = dFdx(fp), q1 = dFdy(fp); vec2 s0 = dFdx(vF), s1 = dFdy(vF);
  float dt_ = s0.x * s1.y - s1.x * s0.y; vec3 T = (q0 * s1.y - q1 * s0.y) / (abs(dt_) > 1e-12 ? dt_ : 1.0), Bt = (q1 * s0.x - q0 * s1.x) / (abs(dt_) > 1e-12 ? dt_ : 1.0);
  vec3 rd = normalize(fp); float close = (1.0 - smoothstep(0.05, 0.3, aa)) * side;
  if (close > 0.0 && dot(T, T) > 1e-8 && dot(Bt, Bt) > 1e-8) {
    vec2 sl = vec2(dot(rd, normalize(T)), dot(rd, normalize(Bt))) / max(-dot(rd, fn), 0.15) / cellSz;
    vec2 f2 = f + sl * ${glassy ? '0.12' : '0.3'};
    float inner = step(lo.x, f2.x) * step(f2.x, hi.x) * step(lo.y, f2.y) * step(f2.y, hi.y);
    reveal = win * (1.0 - inner) * close;
    // and on into a shallow room behind the glass
    vec2 f3 = f2 + sl * 2.5, rc = (f3 - 0.5) * 2.0; float back = max(abs(rc.x), abs(rc.y));
    float ceil_ = step(abs(rc.x), rc.y), flo = step(abs(rc.x), -rc.y);
    room = mix(1.0, back < 1.0 ? 0.75 + 0.5 * fh(floor(f3 * 3.0) + id) : ceil_ > 0.5 ? 1.5 : flo > 0.5 ? 0.45 : 0.8, close * 0.8);
    ${glassy ? '' : 'float mull = step(abs(f2.x - 0.5), 0.012) + step(abs(f2.y - 0.56), 0.01); reveal = max(reveal, min(mull, 1.0) * win * close * 0.8);'}
    win *= 1.0 - reveal;
  }
  pane = (vec2(fh(id + 7.0), fh(id + 13.0)) - 0.5) * ${glassy ? '0.06' : '0.03'} * close;
  vec3 w1 = texture2D(tWear, vF * 0.13).rgb, w2 = texture2D(tWear, vF * 0.017).rgb;
  float streak = texture2D(tWear, vec2(vF.x * 0.35, vF.y * 0.025)).b;
  float under = ${glassy ? '0.3' : 'step(lo.x, f.x) * step(f.x, hi.x) * step(f.y, lo.y) * (0.4 + 0.6 * f.y / lo.y)'};
  float dirt = uAge.x * ${glassy ? '0.4' : '1.0'} * (smoothstep(0.5, 0.8, streak) * (0.35 + under * 0.6) + smoothstep(0.5, 0.9, w2.r) * 0.4);
  wallc *= (0.9 + 0.2 * w1.r) * (1.0 - dirt * 0.5); fRough = (w1.r - 0.5) * 0.3 + dirt * 0.2;
  ${style === 'brick' ? `vec2 bq = vF / vec2(0.5, 0.2); bq.x += floor(bq.y) * 0.5; vec2 be = (0.5 - abs(fract(bq) - 0.5)) * vec2(0.5, 0.2); float bk = 1.0 - smoothstep(0.01, 0.05, length(fw * cellSz));
  wallc *= mix(1.0, (0.8 + 0.4 * fh(floor(bq))) * mix(1.5, 1.0, smoothstep(0.008, 0.02, min(be.x, be.y))), bk);` : glassy ? '' : `vec2 be = (0.5 - abs(fract(vF / vec2(1.5, 1.7)) - 0.5)) * vec2(1.5, 1.7); wallc *= mix(1.0, mix(0.7, 1.0, smoothstep(0.01, 0.03, min(be.x, be.y))), close);`}
  if (uAge.w > 0.0) wallc = mix(wallc, uDust, (1.0 - side) * min(uAge.w * 1.5, 1.0));
  wallc *= 1.0 - reveal * 0.45;
}` : ''}
diffuseColor.rgb = mix(wallc, (vec3(0.03, 0.04, 0.05) + rnd * 0.03) * room, win);
vec3 litc = ${style === 'neon' ? 'mix(vColor * 0.7, vec3(0.9, 0.75, 0.6), step(0.3, fh(id * 1.7)))' : `vec3(${warm.join(',')})`} * (0.5 + fh(id + 3.0));
vec3 fem = litc * room * mix(on * win, ${lit.toFixed(2)} * win * (0.3 + uNight), aa) * (0.1 + uNight * 1.1);
${style === 'neon' ? 'fem += vColor * side * step(0.97, fract(vF.y / 28.8)) * 3.0 + vColor * side * step(fract(vF.x / 16.0), 0.012) * 2.0;' : ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp(roughness + fRough, 0.05, 1.0), 0.08, win);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(metalness, 0.85, win);')
      .replace('#include <normal_fragment_maps>', lvl ? 'normal = normalize(normal + vec3(pane, 0.0) * win);' : '')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = fem;');
  }, { rim: !!lvl });
  return facCache[key] = m;
}
const rgb = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };

function tower(B, t) {
  const R = rng(t.seed), m = 'fac:' + t.style, col = t.glow && t.style === 'neon' ? rgb(t.glow) : [R.range(0.8, 1.2), R.range(0.85, 1.1), R.range(0.85, 1.1)];
  B.push(t.x, t.y, t.z, t.a);
  const g = B.c(m, col), { w, d, h } = t, tiers = [];
  if (t.style === 'spire') { g.lathe([[w / 2, 0], [w / 2, h * 0.6], [w * 0.35, h * 0.7], [w * 0.3, h], [0, h * 1.3]], 16); }
  else if (h > 60 && R() < 0.6) { tiers.push([0, w, h * 0.55, d], [h * 0.55, w * 0.75, h * 0.3, d * 0.75], [h * 0.85, w * 0.5, h * 0.15, d * 0.5]); }
  else tiers.push([0, w, h, d]);
  for (const [y, a, b, c] of tiers) g.box(0, y, 0, a, b, c);
  if (t.style !== 'spire') {
    const top = h, k = 0.45;
    B.c('fac:office', [0.5, 0.5, 0.5]).box(R.range(-1, 1) * w * 0.1, top, 0, w * k * 0.6, 3, d * k * 0.6);
    if (h > 80) { B.c('fac:chrome').box(0, top, 0, 0.8, h * 0.15, 0.8); B.c('glow', [6, 0.3, 0.2]).box(0, top + h * 0.15, 0, 1.2, 1.2, 1.2); }
    if (t.glow) { const c = rgb(t.glow).map(v => v * 4); B.c('glow', c).box(0, 4, 0, w + 0.3, 0.4, d + 0.3); if (t.style === 'chrome') for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.c('glow', c).box(sx * w / 2, 0, sz * d / 2, 0.6, h * 0.55, 0.6); }
    if (t.y > -1) B.c('fac:office', [0.35, 0.35, 0.38]).box(0, 0, 0, w + 0.4, 0.8, d + 0.4);
    if (B.detail) crown(B, t, tiers, rng(t.seed + 7));
  } else if (B.detail) for (const [y, r] of [[h * 0.6, w / 2], [h, w * 0.3], [h * 0.3, w / 2]]) B.c('fac:chrome').lathe([[r, y - 1.5], [r + 1, y - 0.5], [r + 1, y + 0.5], [r * 0.95, y + 1]], 16);
  B.pop();
}
/** Ledges, fins and rooftop plant that break up a tower's outline. */
function crown(B, t, tiers, R) {
  const glassy = t.style === 'glass' || t.style === 'chrome' || t.style === 'neon', near = B.detail > 1 && Math.hypot(t.x, t.z) < (B.reach || 200) + 60;
  const trim = () => (glassy ? B.c('fac:trim', t.style === 'neon' ? [0.12, 0.12, 0.16] : [0.9, 0.95, 1]) : B.c('fac:trim', t.style === 'brick' ? [1.3, 1.2, 1.05] : [0.8, 0.78, 0.75]));
  const style = R.int(3);
  tiers.forEach(([y, w, h, d], i) => {
    const T = trim(), top = y + h;
    T.box(0, top - 0.6, 0, w + 0.7, 1.3, d + 0.7, { bottom: true }); // parapet
    if (!glassy) T.box(0, top - 1.4, 0, w + 0.35, 0.8, d + 0.35, { bottom: true });
    if (i === 0 && t.y > -1) T.box(0, 4.6, 0, w + 0.9, 0.5, d + 0.9, { bottom: true });
    if (style === 0 || !glassy && style === 1) for (let v = y + (glassy ? 14.4 : 13.6); v < top - 6; v += glassy ? 14.4 : 13.6) T.box(0, v, 0, w + 0.4, 0.45, d + 0.4, { bottom: true, skip: near ? '' : 't' });
    if (style === 1 && glassy || style === 2) { // corner piers
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) T.box(sx * w / 2, y, sz * d / 2, 0.9, h + 1.4, 0.9);
    }
    if (style === 2 && glassy && near) { // fins
      const n = Math.floor(w / 6); for (let j = 1; j < n; j++) for (const s of [-1, 1]) T.box(-w / 2 + j * w / n, y + (i ? 0 : 5), s * d / 2, 0.25, h - (i ? 0 : 5), 0.8, { skip: s > 0 ? 'b' : 'f' });
    }
  });
  const [y, w, h, d] = tiers[tiers.length - 1], top = y + h + 0.7, P = () => B.c('fac:trim', [0.6, 0.6, 0.62]);
  for (let i = 0, n = 2 + R.int(3); i < n; i++) { const s = R.range(1.2, 2.6); P().box(R.range(-0.38, 0.38) * w, top, R.range(-0.38, 0.38) * d, s * 1.4, s, s); }
  if (t.style === 'brick' || t.style === 'office' && R() < 0.3) { // water tank on legs
    const x = w * 0.25, z = -d * 0.25;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) P().box(x + a, top, z + b, 0.2, 2.5, 0.2);
    B.c('fac:trim', [0.7, 0.5, 0.35]).lathe([[0, 2.5], [1.7, 2.5], [1.7, 5.5], [1.9, 5.5], [0, 6.8]], 10, 0, PI * 2, { x, y: top, z });
  } else if (R() < 0.5) P().cyl(-w * 0.3, top, d * 0.3, 0.15, 0.05, R.range(5, 12), 5);
  if (glassy && R() < 0.35) { const T = trim(); for (const s of [-1, 1]) { T.push(s * w * 0.3, top, 0); T.box(0, 0, 0, 0.6, R.range(4, 9), d * 0.8); T.pop(); } }
}

// ---------------------------------------------------------------- houses
function gable(B, wall, roof, w, d, h, rh, wc, rc, o = 0.4) {
  const W = B.c(wall, wc), a = w / 2, b = d / 2;
  for (const s of [-1, 1]) { const k = W.k, i = W.vert(s * a, h, s * b, s, 0, 0, 0, 0); W.vert(s * a, h, -s * b, s, 0, 0, d * k, 0); W.vert(s * a, h + rh, 0, s, 0, 0, b * k, rh * k); W.i.push(i, i + 1, i + 2); }
  const G = B.c(roof, rc), e = rh / b * o, sl = Math.hypot(b + o, rh + e), k = G.k, uv = [0, 0, (w + 2 * o) * k, sl * k];
  G.quad([-a - o, h - e, b + o], [a + o, h - e, b + o], [a + o, h + rh + 0.1, 0], [-a - o, h + rh + 0.1, 0], uv);
  G.quad([a + o, h - e, -b - o], [-a - o, h - e, -b - o], [-a - o, h + rh + 0.1, 0], [a + o, h + rh + 0.1, 0], uv);
  const U = B.c('trim'); U.quad([a + o, h - e - 0.05, b + o], [-a - o, h - e - 0.05, b + o], [-a - o, h + rh, 0], [a + o, h + rh, 0]); U.quad([-a - o, h - e - 0.05, -b - o], [a + o, h - e - 0.05, -b - o], [a + o, h + rh, 0], [-a - o, h + rh, 0]);
  if (!B.detail) return;
  // thickness at the eaves, barge boards up the gables and a capping along the ridge
  const th = clampT(0.12 + w * 0.004), pitch = Math.atan2(rh + e + 0.1, b + o);
  for (const s of [-1, 1]) {
    B.c('trim').box(0, h - e - th, s * (b + o), w + 2 * o, th + 0.02, 0.06, { sharp: true });
    for (const x of [-1, 1]) { const F = B.c('trim'); F.push(x * (a + o), h + (rh + 0.1 - e) / 2 - th, s * (b + o) / 2, 0, s * pitch); F.box(0, 0, 0, 0.06, th + 0.04, sl, { bottom: true, sharp: true }); F.pop(); }
  }
  const C = B.c(roof, (rc || [1, 1, 1]).map(v => v * 0.8)); C.push(0, h + rh + 0.08, 0, 0, PI / 4); C.box(0, -th, 0, w + 2 * o + 0.04, th * 2, th * 2, { sharp: true }); C.pop();
}
const clampT = v => Math.min(v, 0.4);
function windowAt(B, x, y, z, w, h, lit, trim = 'white', boarded) {
  B.get(trim).box(x, y - 0.08, z, w + 0.16, h + 0.16, 0.1, { sharp: true });
  if (boarded) { for (let i = 0; i < 3; i++) B.get('planks').box(x, y + 0.15 + i * h / 3, z + 0.06, w + 0.3, 0.22, 0.04); return; }
  (lit ? B.c('glow', [1.6, 1.0, 0.5]) : B.c('fac:glass', [0.3, 0.3, 0.3])).box(x, y, z + 0.02, w, h, 0.1, { off: 0.3 });
  B.get(trim).box(x, y, z + 0.05, 0.05, h, 0.08); B.get(trim).box(x, y + h / 2, z + 0.05, w, 0.05, 0.08); B.get(trim).box(x, y - 0.14, z + 0.06, w + 0.3, 0.08, 0.2, { sharp: true });
  if (B.detail > 1) { // a raised casing and a drip mould, so the glass reads as set back
    for (const s of [-1, 1]) B.get(trim).box(x + s * (w / 2 + 0.04), y - 0.06, z + 0.06, 0.08, h + 0.1, 0.1, { skip: 'b' });
    B.get(trim).box(x, y + h, z + 0.07, w + 0.24, 0.1, 0.14, { skip: 'b', bottom: true });
  }
}
function house(B, t) {
  const R = rng(t.seed), { w, d, h } = t; B.push(t.x, t.y, t.z, t.a);
  const med = t.style === 'medieval', shop = t.style === 'shop', trim = med ? 'trim' : 'white';
  B.get(med ? 'stonewall' : 'concrete').box(0, -2, 0, w + 0.2, 2.4, d + 0.2);
  B.c(t.wall, t.c).box(0, 0.4, 0, w, h - 0.4, d, { lo: 0.75 });
  const faces = [[0, d / 2, w, 0], [0, -d / 2, w, PI], [w / 2, 0, d, PI / 2], [-w / 2, 0, d, -PI / 2]];
  if (shop) {
    B.c('concrete', [1.2, 1.2, 1.2]).box(0, h, 0, w + 0.4, 0.5, d + 0.4); B.get('concrete').box(R.range(-w / 4, w / 4), h, -2, 3, 1.5, 2);
    const n = Math.floor(w / 5);
    for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 5; if (Math.abs(x) < 1) continue; windowAt(B, x, 0.8, d / 2, 3.6, 2.4, R() < 0.6, 'trim'); if (t.floors > 1) windowAt(B, x, 5.5, d / 2, 2, 2, R() < 0.4, 'trim'); }
    B.c('cloth', rgb(R.pick(['#a02020', '#206040', '#204080', '#c08020']))).box(0, 3.5, d / 2 + 0.7, w - 1, 0.15, 1.4);
    B.get('trim').box(0, 0, d / 2, 2, 2.8, 0.15); B.c('glow', [1.2, 0.9, 0.6]).box(0, 0.2, d / 2 + 0.02, 1.6, 2.4, 0.14);
    if (B.detail) {
      B.c('concrete', [1.3, 1.3, 1.3]).box(0, h + 0.5, 0, w + 0.6, 0.15, d + 0.6, { bottom: true }); B.c('concrete', [1.1, 1.1, 1.1]).box(0, h - 0.3, 0, w + 0.2, 0.3, d + 0.2, { bottom: true });
      B.c('cloth', [0.5, 0.5, 0.5]).box(0, 3.25, d / 2 + 1.38, w - 1, 0.25, 0.03, { sharp: true });
      for (let x = -w / 2 + 0.8; x <= w / 2 - 0.7; x += (w - 1.6) / Math.max(1, Math.round(w / 4))) B.get('trim').tube([[x, 2.9, d / 2], [x, 3.5, d / 2 + 1.3]], 0.025, 4);
      B.c('concrete', [0.7, 0.7, 0.75]).box(-w / 4, h + 0.5, d / 6, 1.4, 1, 1.2); B.get('concrete').cyl(w / 4, h + 0.5, 0, 0.2, 0.2, 1.6, 8);
    }
  } else {
    const rh = d * (med ? 0.45 : 0.3); gable(B, t.wall, t.roof, w, d, h, rh, t.c, t.rc);
    B.get(med ? 'stonewall' : 'brick').box(w * 0.28, h - 1, -d * 0.15, 0.9, rh + 2, 0.9);
    const X = rng(t.seed + 3), shut = !med && X() < 0.5 ? rgb(X.pick(['#2a3a2a', '#1e2a40', '#4a1e1a', '#202020'])).map(v => v * 2.5) : null;
    if (B.detail) {
      const cx = w * 0.28, cz = -d * 0.15, cy = h + rh + 1;
      B.get('concrete').box(cx, cy, cz, 1.1, 0.14, 1.1, { bottom: true });
      for (const s of [-1, 1]) B.c('brick', [1.3, 0.9, 0.8]).cyl(cx + s * 0.22, cy + 0.14, cz, 0.13, 0.1, 0.4, 8);
      if (!med) {
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.get('white').box(sx * w / 2, 0.4, sz * d / 2, 0.16, h - 0.4, 0.16, { sharp: true });
        for (const s of [-1, 1]) { // gutters and a downpipe
          const e = rh / (d / 2) * 0.4; B.c('white', [0.8, 0.8, 0.8]).box(0, h - e - 0.16, s * (d / 2 + 0.48), w + 0.8, 0.12, 0.12, { bottom: true, sharp: true });
          B.c('white', [0.8, 0.8, 0.8]).tube([[w / 2 - 0.3, h - e - 0.1, s * (d / 2 + 0.48)], [w / 2 - 0.3, h - e - 0.5, s * (d / 2 + 0.08)], [w / 2 - 0.3, 0.5, s * (d / 2 + 0.08)], [w / 2 - 0.3, 0.3, s * (d / 2 + 0.3)]], 0.045, 5);
        }
      } else if (B.detail > 1) for (let x = -w / 2 + 0.4; x < w / 2; x += 0.9) for (const s of [-1, 1]) B.get('trim').box(x, h - 0.32, s * (d / 2 + 0.15), 0.12, 0.14, 0.5, { bottom: true, sharp: true }); // rafter tails
    }
    const fh = h / t.floors;
    faces.forEach(([x, z, L, a], fi) => {
      B.push(x, 0, z, a); const n = Math.max(1, Math.floor(L / 3.2));
      for (let f = 0; f < t.floors; f++) for (let i = 0; i < n; i++) { const wx = (i - (n - 1) / 2) * (L / n); if (fi === 0 && f === 0 && Math.abs(wx) < 1.3) continue; windowAt(B, wx, 0.4 + f * fh + 0.8, 0, 1.1, 1.4, R() < t.lit, trim, t.style === 'boarded');
        if (shut && B.detail && t.style !== 'boarded') for (const s of [-1, 1]) B.c('white', shut).box(wx + s * 0.88, 0.4 + f * fh + 0.8, 0.03, 0.42, 1.4, 0.05, { skip: 'b' }); }
      if (med) { for (let i = 0; i <= n; i++) B.get('trim').box(-L / 2 + i * L / n, 0.4, 0.03, 0.22, h - 0.4, 0.12, { sharp: true }); B.get('trim').box(0, h * 0.55, 0.03, L, 0.22, 0.14, { sharp: true }); B.get('trim').box(0, h - 0.2, 0.03, L, 0.22, 0.14, { sharp: true }); }
      B.pop();
    });
    B.get(trim).box(0, 0.4, d / 2, 1.4, 2.4, 0.12); B.c(med ? 'oldwood' : 'wood', med ? null : [0.5, 0.3, 0.25]).box(0, 0.4, d / 2 + 0.03, 1.1, 2.2, 0.12);
    B.get('concrete').box(0, -0.5, d / 2 + 0.8, 2.6, 0.85, 1.6);
    if (!med && t.style !== 'boarded') { B.c(t.roof, t.rc).box(0, 3.0, d / 2 + 0.9, 3.2, 0.15, 1.9); for (const s of [-1, 1]) B.get('white').box(s * 1.4, 0.3, d / 2 + 1.7, 0.15, 2.7, 0.15); }
  }
  B.pop();
}

// ---------------------------------------------------------------- landmarks
function disc(g, x, y, z, r, n = 64) {
  g.lathe([[r, -1], [r, 0]], n, 0, PI * 2, { x, y, z });
  const c = g.vert(x, y, z, 0, 1, 0, x * g.k, z * g.k);
  for (let i = 0; i <= n; i++) { const a = i / n * PI * 2, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; g.vert(px, y, pz, 0, 1, 0, px * g.k, pz * g.k); if (i) g.i.push(c, c + i, c + i + 1); }
}
function column(B, m, x, y, z, r, h) {
  const g = B.get(m); g.box(x, y, z, r * 2.6, r * 0.5, r * 2.6);
  if (B.detail > 1) { // moulded base and capital, and a fluted shaft
    g.lathe([[r * 1.25, r * 0.5], [r * 1.28, r * 0.62], [r * 1.2, r * 0.74], [r * 1.08, r * 0.78], [r * 1.14, r * 0.88], [r, r]], 18, 0, PI * 2, { x, y, z });
    g.lathe([[r * 0.85, h - r * 1.1], [r * 0.93, h - r * 1.05], [r * 0.93, h - r * 0.97], [r * 0.86, h - r * 0.93], [r * 0.95, h - r * 0.75], [r * 1.2, h - r * 0.55], [r * 1.25, h - r * 0.4]], 18, 0, PI * 2, { x, y, z });
    if (reliefOf(m).carve) g.lathe([[r, r], [r * 0.85, h - r * 1.1]], 18, 0, PI * 2, { x, y, z }); else g.fluted(x, y + r, z, r, r * 0.85, h - r * 2.1, 16);
  } else g.lathe([[r * 1.25, r * 0.5], [r * 1.25, r * 0.8], [r, r], [r * 0.85, h - r], [r * 1.2, h - r * 0.6], [r * 1.25, h - r * 0.4]], 14, 0, PI * 2, { x, y, z });
  g.box(x, y + h - r * 0.4, z, r * 2.7, r * 0.4, r * 2.7);
}
function dome(B, m, x, y, z, r, k = 1) { const p = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * PI / 2; p.push([Math.cos(a) * r, Math.sin(a) * r * k]); } B.get(m).lathe(p, 28, 0, PI * 2, { x, y, z, smooth: true }); }
function turret(B, t) {
  const { x, y, z, r, h } = t, g = B.c(t.mat, t.c);
  g.lathe([[r * 1.15, -3, 0.7], [r, h * 0.12], [r * 0.95, h - r * 0.5], [r * 1.15, h - r * 0.2], [r * 1.15, h + r * 0.2], [r * 0.9, h + r * 0.2], [r * 0.9, h], [0, h]], 20, 0, PI * 2, { x, y, z });
  const n = Math.max(8, Math.round(r * 2.2));
  for (let i = 0; i < n; i++) { const a = i / n * PI * 2; B.push(x + Math.sin(a) * r * 1.05, y + h + r * 0.2, z + Math.cos(a) * r * 1.05, a); B.c(t.mat, t.c).box(0, 0, 0, r * 6.6 / n * 0.55, r * 0.3, r * 0.22); B.pop(); }
  if (B.detail) { // corbels under the parapet and string courses up the shaft
    const G = B.c(t.mat, (t.c || [1, 1, 1]).map(v => v * 0.9)), m = n * 2;
    for (let i = 0; i < m; i++) { const a = (i + 0.5) / m * PI * 2; G.push(x + Math.sin(a) * r * 1.0, y + h - r * 0.62, z + Math.cos(a) * r * 1.0, a); G.box(0, 0, 0, r * 3 / m, r * 0.42, r * 0.26, { skip: 'b', bottom: true }); G.pop(); }
    for (let v = h * 0.12 + r * 1.5; v < h - r * 1.5; v += Math.max(6, r * 2.2)) { const rr = r * (1 - 0.05 * (v - h * 0.12) / (h * 0.88 - r * 0.5)); G.lathe([[rr * 0.99, v], [rr + 0.18, v + 0.15], [rr + 0.18, v + 0.4], [rr * 0.99, v + 0.55]], 20, 0, PI * 2, { x, y, z }); }
  }
  if (t.roof) { B.c('slate', t.rc).lathe([[r * 1.05, h], [r * 0.5, h + r * 1.2], [0, h + r * 2.6]], 20, 0, PI * 2, { x, y, z }); B.get('gold').cyl(x, y + h + r * 2.4, z, r * 0.05, 0, r * 0.8, 6); }
  for (let i = 0; i < 6; i++) { const a = i * 2.4, yy = y + h * (0.3 + i * 0.11); B.push(x + Math.sin(a) * r * 0.97, yy, z + Math.cos(a) * r * 0.97, a); B.c('glow', t.glow ? rgb(t.glow).map(v => v * 3) : [2, 1.1, 0.4]).box(0, 0, 0, r * 0.14, r * 0.4, 0.3); B.pop(); }
  if (t.glow) B.c('glow', rgb(t.glow).map(v => v * 4)).cyl(x, y + h, z, r * 0.6, r * 0.6, r * 0.8, 12);
}
function crenel(B, t) {
  B.push(t.x, t.y, t.z, t.a); const n = Math.floor(t.w / 2.4);
  for (let i = 0; i < n; i++) { const x = -t.w / 2 + (i + 0.5) * t.w / n; B.c(t.mat, t.c).box(x, 0, 0, 1.3, 1.2, t.d); if (B.detail) B.c(t.mat, t.c).box(x, 1.2, 0, 1.45, 0.15, t.d + 0.15, { bottom: true }); }
  if (B.detail) { B.c(t.mat, t.c).box(0, -0.5, 0, t.w, 0.4, t.d + 0.4, { bottom: true }); for (let x = -t.w / 2 + 0.6; x < t.w / 2; x += 1.2) B.c(t.mat, t.c).box(x, -1.1, 0, 0.4, 0.6, t.d + 0.3, { bottom: true }); }
  B.pop();
}

// ---------------------------------------------------------------- Castle Anorak, an onyx jewel
/** Flat-shaded prism through rings of [r, y, shade]. */
function facets(G, x, z, prof, n = 8, a0 = 0) {
  const P = (i, [r, y]) => { const a = a0 + i / n * PI * 2; return [x + Math.sin(a) * r, y, z + Math.cos(a) * r]; };
  for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < n; i++) {
    const s0 = prof[j][2] ?? 1, s1 = prof[j + 1][2] ?? 1, v = 0.85 + 0.3 * (((i * 7 + j * 3) % 5) / 4);
    const a = P(i, prof[j]), b = P(i + 1, prof[j]), c = P(i + 1, prof[j + 1]), d = P(i, prof[j + 1]);
    if (prof[j + 1][0] < 0.01) { const e = [x, prof[j + 1][1], z], ux = b[0] - a[0], uz = b[2] - a[2], vx = e[0] - a[0], vy = e[1] - a[1], vz = e[2] - a[2];
      const nx = -uz * vy, ny = uz * vx - ux * vz, nz = ux * vy, k = G.vert(...a, nx, ny, nz, 0, 0, s0 * v); G.vert(...b, nx, ny, nz, 1, 0, s0 * v); G.vert(...e, nx, ny, nz, 0.5, 1, s1 * v); G.i.push(k, k + 1, k + 2); }
    else G.quad(a, b, c, d, null, [s0 * v, s0 * v, s1 * v, s1 * v]);
  }
}
/** Pointed window on a wall facing +z in the current frame. */
function lancet(B, x, y, z, w, h, col) {
  const G = B.c('glow', col), a = w / 2, s = h - w * 0.9;
  const i = G.vert(x - a, y, z, 0, 0, 1, 0, 0, 1); G.vert(x + a, y, z, 0, 0, 1, 0, 0, 1); G.vert(x + a, y + s, z, 0, 0, 1, 0, 0, 0.7); G.vert(x, y + h, z, 0, 0, 1, 0, 0, 0.45); G.vert(x - a, y + s, z, 0, 0, 1, 0, 0, 0.7);
  G.i.push(i, i + 1, i + 2, i, i + 2, i + 4, i + 4, i + 2, i + 3);
  if (w > 2.2) { const M = B.c('onyx', [0.5, 0.5, 0.5]); M.box(x, y, z + 0.1, w * 0.1, s + w * 0.4, 0.3, { skip: 'bt' }); M.box(x, y + s * 0.55, z + 0.1, w, w * 0.08, 0.3, { skip: 'b' }); }
}
const AMBER = [3.2, 1.6, 0.5], VIOLET = [1.5, 0.7, 4], ICE = [0.9, 1.8, 4];
/** Eight-sided tower with a crown of pinnacles and a needle roof. */
function needle(B, R, x, z, r, h, o = {}) {
  const y0 = o.y || 0, n = 8, a0 = PI / 8, ap = r * Math.cos(PI / 8), top = h, G = () => B.get('onyx');
  facets(G(), x, z, [[r * 1.25, y0 - 8, 0.6], [r, y0 + (top - y0) * 0.15], [r * 0.92, top - r * 0.6], [r * 1.12, top - r * 0.1, 0.8], [r * 1.12, top + r * 0.25], [r * 0.85, top + r * 0.25, 0.7]], n, a0);
  facets(B.get('gold'), x, z, [[r * 1.14, top - r * 0.02], [r * 1.14, top + r * 0.06]], n, a0);
  const roof = o.roof || r * 4.2;
  facets(B.c('onyx', [1.3, 1.3, 1.5]), x, z, [[r * 0.95, top + r * 0.2], [r * 0.55, top + roof * 0.3], [r * 0.22, top + roof * 0.65], [0, top + roof]], n, a0);
  B.get('gold').cyl(x, top + roof * 0.9, z, r * 0.07, 0, roof * 0.25, 5);
  for (let i = 0; i < n; i++) {
    const a = a0 + i / n * PI * 2, px = x + Math.sin(a) * r * 1.08, pz = z + Math.cos(a) * r * 1.08;
    if (r > 4) facets(G(), px, pz, [[r * 0.13, top], [r * 0.11, top + r * 0.7], [0, top + r * 1.5]], 4, a);
    // ribs up the corners
    if (r > 6) { B.push(x + Math.sin(a) * r * 0.97, y0, z + Math.cos(a) * r * 0.97, a); B.c('onyx', [1.25, 1.25, 1.3]).box(0, 0, 0, r * 0.14, (top - y0) * 0.97, r * 0.2, { skip: 'b' }); B.pop(); }
  }
  const rows = Math.max(1, Math.floor((top - y0 - (o.skip || 0)) / (r * 1.5)));
  for (let j = 0; j < rows; j++) {
    const y = y0 + (o.skip || 0) + (j + 0.35) * (top - y0 - (o.skip || 0) - r) / rows, rr = ap * (1 - 0.08 * (y - y0) / (top - y0));
    for (let i = 0; i < n; i++) {
      if (R() < 0.3) continue;
      const a = i / n * PI * 2, col = o.col || (R() < 0.7 ? AMBER : VIOLET), k = R.range(0.5, 1.1);
      B.push(x + Math.sin(a) * (rr + 0.08), y, z + Math.cos(a) * (rr + 0.08), a); lancet(B, 0, 0, 0, r * 0.26, Math.min(r * 0.95, (top - y0) / rows * 0.7), col.map(v => v * k)); B.pop();
    }
  }
}
function anorak(B, t) {
  B.push(t.x, t.y, t.z); const R = rng(9);
  B.get('onyx').k = 1 / 12; B.get('gold').k = 1 / 14;
  const G = (v = 1) => B.c('onyx', [v, v, v * 1.05]);
  // curtain wall: twelve faces, the front one holding the gate
  const N = 12, W = 58, ap = W * Math.cos(PI / N), side = 2 * W * Math.sin(PI / N), H = 34;
  facets(G(), 0, 0, [[W + 5, -10, 0.55], [W, 8], [W, H - 4], [W + 2.5, H - 1, 0.8], [W + 2.5, H + 2], [W - 3, H + 2], [W - 3, H - 2, 0.6], [0.01, H - 2, 0.6]], N, PI / N);
  facets(B.get('gold'), 0, 0, [[W + 2.65, H - 0.4], [W + 2.65, H + 0.3]], N, PI / N);
  for (let i = 0; i < N; i++) {
    const a = i / N * PI * 2;
    B.push(Math.sin(a) * ap, 0, Math.cos(a) * ap, a);
    for (let m = -3; m <= 3; m++) { G(1.2).box(m * side / 7.4, H + 2, 1.6, 2.4, 3.2, 1.4); facets(G(1.2), m * side / 7.4, 1.6, [[1.7, H + 5.2], [0, H + 7.5]], 4, PI / 4); }
    if (i) {
      for (const m of [-1, 0, 1]) { lancet(B, m * 8, 14, 0.1, 3, 11, (R() < 0.75 ? AMBER : VIOLET).map(v => v * R.range(0.5, 1))); }
      for (const m of [-1, 1]) { G(1.15).box(m * 4, -2, 1.2, 1.8, 26, 3, { lo: 0.6 }); facets(G(1.15), m * 4, 1.6, [[1.4, 24], [0, 29]], 4, PI / 4); }
    }
    B.pop();
    const c = a + PI / N, tall = i === 0 || i === N - 1 ? 78 : i % 2 ? 58 : 68;
    needle(B, R, Math.sin(c) * (W - 2), Math.cos(c) * (W - 2), 7.5, tall, { skip: 14 });
  }
  // gatehouse
  G().box(0, -4, ap, 30, 54, 10, { lo: 0.6 });
  G(1.2).box(0, 50, ap, 32, 2.5, 12, { bottom: true }); B.get('gold').box(0, 49, ap, 30.6, 0.8, 10.6);
  facets(G(1.3), 0, ap, [[17, 52.5], [9, 62], [0, 78]], 4, PI / 4);
  for (const s of [-1, 1]) { G(1.15).box(s * 13.5, -4, ap + 5, 4, 56, 4, { lo: 0.6 }); facets(G(1.3), s * 13.5, ap + 5, [[3, 52], [2.2, 58], [0, 72]], 4, PI / 4); }
  // rose window over the door, and light in the doorway
  B.push(0, 39, ap + 5.1);
  const ringAt = (col, r0, r1, n = 32, z = 0) => { const Q = B.c('glow', col); for (let i = 0; i < n; i++) { const a = i / n * PI * 2, b = (i + 1) / n * PI * 2, P = (t, r) => [Math.cos(t) * r, Math.sin(t) * r, z]; Q.quad(P(a, r0), P(a, r1), P(b, r1), P(b, r0)); } };
  ringAt([0.3, 0.15, 1.0], 0.01, 7); ringAt([1.8, 1.0, 0.3], 0.01, 2.2, 16, 0.05); ringAt([1.2, 0.65, 0.25], 6.2, 6.8, 32, 0.05);
  for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2, M = G(0.6); M.push(Math.cos(a) * 4.6, Math.sin(a) * 4.6, 0.1, 0, 0, a); M.box(0, -0.22, 0, 5, 0.44, 0.3); M.pop();
    const b = a + PI / 12, Q = B.c('glow', i % 2 ? [1.6, 0.8, 0.25] : [0.35, 0.8, 1.9]), x = Math.cos(b) * 4.5, y = Math.sin(b) * 4.5; Q.quad([x, y - 1.1, 0.06], [x + 0.8, y, 0.06], [x, y + 1.1, 0.06], [x - 0.8, y, 0.06]); }
  B.pop();
  lancet(B, 0, 0, ap + 5.1, 13, 24, [1.6, 0.9, 0.35]);
  // inner ward
  const W2 = 38, H2 = 84, ap2 = W2 * Math.cos(PI / 8), side2 = 2 * W2 * Math.sin(PI / 8);
  facets(G(0.95), 0, 0, [[W2 + 3, H - 4, 0.6], [W2, H + 8], [W2, H2 - 4], [W2 + 2.5, H2 - 1, 0.8], [W2 + 2.5, H2 + 2], [0.01, H2 + 2, 0.6]], 8, PI / 8);
  facets(B.get('gold'), 0, 0, [[W2 + 2.65, H2 - 0.4], [W2 + 2.65, H2 + 0.4]], 8, PI / 8);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * PI * 2;
    B.push(Math.sin(a) * ap2, 0, Math.cos(a) * ap2, a);
    for (const m of [-1, 0, 1]) lancet(B, m * 7.5, 50, 0.1, 4.4, 22, (m ? AMBER : VIOLET).map(v => v * R.range(0.6, 1)));
    for (const m of [-1.5, -0.5, 0.5, 1.5]) { G(1.2).box(m * 7.5, H, 1, 1.6, H2 - H - 4, 2.4, { skip: 'b' }); }
    for (let m = -3; m <= 3; m++) facets(G(1.2), m * side2 / 7.4, 1.4, [[1.5, H2 + 2], [1.2, H2 + 5], [0, H2 + 9]], 4, PI / 4);
    B.pop();
    const c = a + PI / 8, tall = [128, 112, 140, 118][i % 4];
    needle(B, R, Math.sin(c) * (W2 - 2), Math.cos(c) * (W2 - 2), 7, tall, { y: H, skip: 50 });
    // flying buttress to the keep
    const pts = []; for (let k = 0; k <= 8; k++) { const u = k / 8, d = (W2 - 6) + (17 - (W2 - 6)) * u; pts.push([Math.sin(c) * d, tall - 22 + Math.sin(u * PI / 2) * 26, Math.cos(c) * d]); }
    G(1.1).tube(pts, 1.3, 4);
  }
  // the keep
  facets(G(), 0, 0, [[24, H2, 0.7], [21, H2 + 12], [18, 170], [21, 176, 0.8], [21, 180], [14, 180, 0.7]], 8, PI / 8);
  facets(B.get('gold'), 0, 0, [[21.2, 177], [21.2, 178.2]], 8, PI / 8);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * PI * 2, c = a + PI / 8;
    for (const [y, h, col] of [[104, 24, AMBER], [138, 26, VIOLET]]) {
      const rr = (21 + (18 - 21) * (y + h / 2 - 96) / 74) * Math.cos(PI / 8);
      B.push(Math.sin(a) * rr, y, Math.cos(a) * rr, a);
      const gs = [B.get('glow'), B.get('onyx')]; for (const g of gs) g.push(0, 0, 0.6, 0, -0.037); lancet(B, 0, 0, 0, 5, h, col); for (const g of gs) g.pop(); B.pop();
    }
    needle(B, R, Math.sin(c) * 20, Math.cos(c) * 20, 3.6, 196, { y: 160, skip: 22, roof: 22 });
    G(1.2).tube([[Math.sin(c) * 21.5, H2 + 10, Math.cos(c) * 21.5], [Math.sin(c) * 18.6, 172, Math.cos(c) * 18.6]], 1.4, 4);
  }
  // lantern and crown
  facets(B.c('glow', ICE), 0, 0, [[11, 180, 1], [11, 204, 0.6]], 8, PI / 8);
  for (let i = 0; i < 8; i++) { const c = PI / 8 + i / 8 * PI * 2; G().box(Math.sin(c) * 12, 180, Math.cos(c) * 12, 3, 26, 3); }
  facets(G(1.2), 0, 0, [[12, 204], [15, 207], [15, 210], [12, 212]], 8, PI / 8);
  facets(B.get('gold'), 0, 0, [[15.2, 208], [15.2, 209.2]], 8, PI / 8);
  facets(B.c('onyx', [1.4, 1.4, 1.6]), 0, 0, [[12.5, 211], [7, 232], [3, 262], [0, 310]], 8, PI / 8);
  for (let i = 0; i < 4; i++) { const y = 222 + i * 14, r = [9.6, 6.6, 4.9, 3.3][i]; facets(B.get('gold'), 0, 0, [[r, y], [r * 1.08, y + 1], [r * 0.9, y + 2]], 8, PI / 8); }
  facets(B.c('glow', [2, 3, 6]), 0, 0, [[0.01, 296], [3.2, 304], [0, 314]], 6);
  B.pop();
}

const ARCH = {
  house, tower, turret, crenel,
  pillar(B, t) { column(B, t.mat, t.x, t.y, t.z, t.r, t.h); },
  plaza(B, t) { disc(B.get(t.mat), t.x, t.y + 0.04, t.z, t.r); },
  road(B, t) {
    B.push(t.x, t.y, t.z, t.a); B.get(t.mat).box(0, -0.5, 0, t.w, 0.53 + (Math.abs(t.a) > 1 ? 0.005 : 0), t.d);
    const g = B.c('glow', [0.35, 0.28, 0.08]); for (let z = -t.d / 2; z < t.d / 2; z += 8) if (!t.cross || Math.abs(((z + t.d / 2 + t.cross / 2) % t.cross) - t.cross / 2) > t.w / 2 + 3) g.quad([-0.08, 0.045, z + 3.5], [0.08, 0.045, z + 3.5], [0.08, 0.045, z], [-0.08, 0.045, z]);
    B.pop();
  },
  academy(B, t) {
    B.push(t.x, t.y, t.z);
    B.get('marble').box(0, -6, -2, 74, 7, 28); B.get('ivory').box(0, 1, -2, 70, 17, 24, { lo: 0.8 }); B.get('marble').box(0, 18, -2, 72, 1.5, 26);
    gable(B, 'ivory', 'slate', 70, 24, 19.5, 6, null, [0.8, 1, 1.4]);
    for (const s of [-1, 1]) {
      B.get('marble').box(s * 40, -6, 10, 16, 7, 42); B.get('ivory').box(s * 40, 1, 10, 14, 12, 40, { lo: 0.8 });
      B.push(s * 40, 0, 10, PI / 2); gable(B, 'ivory', 'slate', 40, 14, 13, 5, null, [0.8, 1, 1.4]); B.pop();
      turret(B, { x: s * 40, y: 0, z: 30, r: 5, h: 22, mat: 'ivory', roof: 1, rc: [0.8, 1, 1.4] });
      if (!t.far) for (let i = 0; i < 6; i++) { B.push(s * 33, 0, -2 + i * 5 + 4, -s * PI / 2); windowAt(B, 0, 4, 0, 2, 5, false, 'marble'); B.pop(); }
      if (!t.far) for (let i = 0; i < 4; i++) for (let f = 0; f < 2; f++) windowAt(B, s * (17 + i * 4.2), 3.5 + f * 7, 10, 2.2, 4.5, (i + f) % 3 === 0, 'marble');
    }
    // portico
    for (let i = 0; i < 4; i++) B.get('marble').box(0, 0, 12, 30, 1 - i * 0.25, 4 + i * 1.2);
    for (let i = 0; i < 8; i++) column(B, 'ivory', -12.25 + i * 3.5, 1, 11.6, 0.6, 11);
    B.get('marble').box(0, 12, 11, 28, 3, 2.6);
    B.push(0, 0, 11, PI / 2); gable(B, 'ivory', 'slate', 3, 28, 15, 5); B.pop();
    B.get('wood').box(0, 1, 10.05, 5, 7, 0.3); B.get('gold').box(0, 1, 10.1, 0.2, 7, 0.3);
    B.get('ivory').cyl(0, 20, -2, 9, 9, 10, 24); for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; column(B, 'marble', Math.sin(a) * 9.6, 22, -2 + Math.cos(a) * 9.6, 0.4, 8); }
    dome(B, 'gold', 0, 30, -2, 9.5, 0.9); B.get('ivory').cyl(0, 38, -2, 1.5, 1.2, 4, 10); B.get('gold').cyl(0, 42, -2, 1.4, 0, 6, 10);
    B.pop();
  },
  rotunda(B, t) {
    B.push(t.x, t.y, t.z); const r = t.r;
    disc(B.get('marble'), 0, 0.1, 0, r + 2); disc(B.get('marble'), 0, 0.2, 0, r + 1);
    for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; column(B, 'ivory', Math.sin(a) * 11, 0.2, Math.cos(a) * 11, 0.7, 9); }
    B.get('marble').lathe([[r - 2, 9.2], [r + 0.5, 9.2], [r + 0.5, 11], [r - 2, 11], [r - 2, 9.2]], 40);
    dome(B, 'ivory', 0, 11, 0, r, 0.6); B.get('ivory').lathe(Array.from({ length: 8 }, (_, i) => [Math.cos(i / 7 * PI / 2) * (r - 0.5), 11 + Math.sin(i / 7 * PI / 2) * r * 0.58]), 28, 0, PI * 2, { flip: true });
    B.c('glow', [0.3, 0.8, 3]).cyl(0, 0.2, 0, 3, 3, 0.03, 6); B.get('gold').cyl(0, 18, 0, 1, 0, 4, 8);
    B.pop();
  },
  stadium(B, t) {
    B.push(t.x, t.y, t.z); const r = t.r, a0 = -PI / 2 + 0.2, a1 = -PI / 2 + PI * 2 - 0.2;
    const p = [[r - 4, 0], [r - 4, 2]]; for (let i = 0; i < 10; i++) p.push([r - 4 + i, 2 + i], [r - 3 + i, 2 + i], [r - 3 + i, 3 + i]);
    B.get('concrete').lathe([...p, [r + 7, 13], [r + 7, -2]], 48, a0, a1);
    B.c('concrete', [0.4, 0.6, 1.4]).lathe([[r + 7.1, 8], [r + 7.1, 11]], 48, a0, a1);
    B.get('steel').lathe([[r + 8, 20], [r - 2, 18], [r - 2, 18.5], [r + 8, 20.6]], 48, a0, a1);
    for (let i = 0; i <= 16; i++) { const a = a0 + (a1 - a0) * i / 16; B.get('steel').cyl(Math.sin(a) * (r + 7), 0, Math.cos(a) * (r + 7), 0.4, 0.4, 20, 6); if (i % 4 === 0) B.c('glow', [5, 5, 4.5]).box(Math.sin(a) * (r + 2), 17.3, Math.cos(a) * (r + 2), 3, 0.5, 3); }
    disc(B.get('grass'), 0, 0.05, 0, r - 4);
    for (let i = -4; i <= 4; i++) B.get('white').box(i * 5, 0.05, 0, 0.2, 0.02, 30);
    for (const s of [-1, 1]) { B.c('glow', [1.5, 1.2, 0.1]).box(s * 22, 0, 0, 0.3, 4, 0.3); B.c('glow', [1.5, 1.2, 0.1]).box(s * 22, 4, 0, 0.3, 0.3, 7); for (const k of [-1, 1]) B.c('glow', [1.5, 1.2, 0.1]).box(s * 22, 4, k * 3.5, 0.3, 6, 0.3); }
    B.pop();
  },
  scaffold(B, t) {
    B.push(t.x, t.y, t.z, t.a); const g = B.get('rust'), a = t.w / 2, b = t.d / 2;
    const S = { sharp: true }; for (const x of [-a, 0, a]) for (const z of [-b, b]) g.box(x, 0, z, 0.25, t.h, 0.25, S);
    for (let y = 3.2; y < t.h; y += 6.6) { g.box(0, y, b, t.w, 0.2, 0.2, S); g.box(0, y, -b, t.w, 0.2, 0.2, S); g.box(a, y, 0, 0.2, 0.2, t.d, S); g.box(-a, y, 0, 0.2, 0.2, t.d, S); g.tube([[-a, y, b], [0, y + 6.6, b]], 0.07, 4); g.tube([[a, y, -b], [a, y + 6.6, b]], 0.07, 4); }
    B.pop();
  },
  ruin(B, t) { // a collapsed scaffold in a heap of ash
    B.push(t.x, t.y, t.z); const R = rng(14);
    B.c('burned', [0.8, 0.8, 0.8]).lathe([[11, -0.5], [8, 1.2], [5, 3.2], [2, 5], [0, 5.5]], 14, 0, PI * 2, { smooth: true });
    for (let i = 0; i < 16; i++) { const a = R() * 6.28, d = R.range(1, 9), x = Math.cos(a) * d, z = Math.sin(a) * d * 0.8, h = R.range(4, 14); B.c('rust', [0.4, 0.4, 0.4]).tube([[x, 0, z], [x * 0.9 + R.range(-1, 1), h * 0.6, z], [x + R.range(-5, 5), h, z + R.range(-4, 4)]], 0.14, 4); }
    B.pop();
  },
  cave(B, t) {
    B.push(t.x, t.y, t.z, t.a); B.get('rock').archWall(12, 8, 5, 4.5, 5); B.c('glow', [0, 0, 0]).box(0, -1, -2, 5, 7, 0.5); B.get('rock').box(0, -3, 0, 12, 3, 5); B.pop();
  },
  temple(B, t) {
    B.push(t.x, t.y, t.z);
    B.get('darkstone').lathe([[34, -8], [34, 0]], 48); disc(B.get('darkstone'), 0, 0.1, 0, 34); disc(B.get('marble'), 0, 0.2, 0, 28);
    for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2, x = Math.sin(a) * 26, z = Math.cos(a) * 26; if (Math.abs(x) > 4 || z < 0) column(B, 'marble', x, 0, z, 1.6, 22); }
    B.get('darkstone').lathe([[24, 22], [28.5, 22], [28.5, 26], [24, 26], [24, 22]], 48);
    // cracked dome, open on one side
    const p = Array.from({ length: 10 }, (_, i) => [Math.cos(i / 9 * 1.3) * 27, 26 + Math.sin(i / 9 * 1.3) * 16]);
    B.get('blackstone').lathe(p, 40, 0.5, PI * 2 - 0.3); B.get('blackstone').lathe(p, 40, 0.5, PI * 2 - 0.3, { flip: true });
    B.c('glow', [4, 0.2, 0.1]).lathe([[28.6, 23.6], [28.6, 24.4]], 48);
    B.pop();
  },
  megadon(B, t) { B.push(t.x, t.y, t.z, 0, t.s); B.get('concrete').cyl(0, -20, 0, 70, 60, 50, 24); dome(B, 'steel', 0, 30, 0, 60, 0.7); B.get('steel').cyl(0, 60, 0, 6, 2, 80, 8); B.c('glow', [5, 0.3, 0.2]).cyl(0, 140, 0, 3, 3, 3, 8); B.pop(); },
  pyramid(B, t) {
    B.push(t.x, t.y, t.z); const w = t.w / 2 * 1.414;
    B.get('darkstone').lathe([[w, 0], [w * 0.25, t.h], [0, t.h]], 4, PI / 4, PI / 4 + PI * 2);
    for (let i = 1; i < 14; i++) { const u = i / 14, r = w * (1 - 0.75 * u) + 0.6; B.c('glow', i % 3 ? [2.5, 1.4, 0.5] : [0.6, 1.2, 3]).lathe([[r, t.h * u], [r - 1, t.h * u + 1.5]], 4, PI / 4, PI / 4 + PI * 2); }
    B.get('darkmetal').box(0, t.h, 0, t.w * 0.15, t.h * 0.12, t.w * 0.15); B.c('glow', [4, 2.5, 1]).box(0, t.h + t.h * 0.05, 0, t.w * 0.152, 4, t.w * 0.152);
    B.pop();
  },
  manor(B, t) {
    B.push(t.x, t.y, t.z);
    B.get('stonewall').box(0, -8, -3, 50, 20, 24); B.push(0, 0, -3); gable(B, 'stonewall', 'slate', 50, 24, 12, 10); B.pop();
    for (const s of [-1, 1]) { turret(B, { x: s * 26, y: 0, z: 4, r: 6, h: 22, mat: 'stonewall', roof: 1 }); turret(B, { x: s * 14, y: 0, z: -14, r: 4, h: 30, mat: 'stonewall', roof: 1 }); for (let i = 0; i < 4; i++) for (let f = 0; f < 2; f++) windowAt(B, s * (7 + i * 3.6), 2 + f * 5, 9, 1.8, 3.2, (i * 7 + f) % 2 === 0, 'ivory'); }
    B.push(0, 0, 9, PI / 2); B.get('stonewall').box(0, 0, 0, 4, 13, 10); gable(B, 'stonewall', 'slate', 4, 10, 13, 6); B.pop();
    for (let i = 0; i < 4; i++) column(B, 'wood', -6 + i * 4, 0, 13, 0.3, 5); B.get('slate').box(0, 5, 12, 14, 0.4, 4); B.get('stonewall').box(0, -3, 12, 14, 3.1, 5);
    B.pop();
  },
  anorak,
  galleon(B, t) {
    B.push(t.x, t.y, t.z, t.a);
    const g = B.get('oldwood'); g.push(0, 0, 0, 0, 0, 0, [1, 1, 3.2]);
    g.lathe([[0, -3], [4, -1], [5.5, 3], [5.8, 6], [5, 6]], 20); g.pop();
    B.get('planks').push(0, 0, 0, 0, 0, 0, [1, 1, 3.2]); B.get('planks').lathe([[5.4, 5], [0, 5]], 20); B.get('planks').pop();
    B.get('oldwood').box(0, 5, -12, 8, 4, 8); B.get('gold').box(0, 8.6, -12, 8.3, 0.4, 8.3);
    for (const [z, h] of [[-8, 24], [2, 30], [11, 22]]) { B.get('oldwood').cyl(0, 5, z, 0.5, 0.25, h, 8); for (let k = 0; k < 2; k++) { const y = 10 + k * 8, w = 12 - k * 3; B.get('oldwood').box(0, y + 6, z, w + 1, 0.3, 0.3); const C = B.c('cloth', [0.9, 0.85, 0.7]); C.quad([-w / 2, y, z + 1], [w / 2, y, z + 1], [w / 2, y + 6, z], [-w / 2, y + 6, z]); C.quad([w / 2, y, z + 1], [-w / 2, y, z + 1], [-w / 2, y + 6, z], [w / 2, y + 6, z]); } }
    B.pop();
  },
  // A window seen from inside, with curtains. Faces +z, sill at y.
  casement(B, t) {
    B.push(t.x, t.y, t.z, t.a || 0); const w = t.w || 1.8, h = t.h || 1.5, fr = t.frame || 'white', c = t.c || [0.5, 0.42, 0.36], c2 = t.c2 || [0.2, 0.26, 0.42];
    B.get(fr).box(0, -0.08, 0.03, w + 0.16, h + 0.16, 0.06);
    B.c('glow', c).quad([-w / 2, 0, 0.065], [w / 2, 0, 0.065], [w / 2, h, 0.065], [-w / 2, h, 0.065]); const G = B.get('glow'); G.c.splice(G.c.length - 6, 6, ...c2, ...c2);
    B.get(fr).box(0, 0, 0.08, 0.05, h, 0.04); B.get(fr).box(0, h / 2, 0.08, w, 0.05, 0.04); B.get(fr).box(0, -0.12, 0.08, w + 0.3, 0.06, 0.16, { bottom: true });
    if (t.curtain !== false) {
      B.get('trim').box(0, h + 0.2, 0.16, w + 1, 0.04, 0.04, { bottom: true });
      for (const s of [-1, 1]) { const C = B.c('cloth', t.curtain || [1.2, 0.6, 0.3]), n = 12, base = C.count, cw = 0.55;
        for (let i = 0; i <= n; i++) { const x = s * (w / 2 + 0.1) - cw / 2 + i / n * cw, ph = i * 1.6, z = 0.17 + Math.sin(ph) * 0.035, sh = 0.8 + 0.2 * Math.sin(ph); C.vert(x, -0.5, z, -Math.cos(ph) * 0.6, 0, 0.8, x, 0, sh); C.vert(x, h + 0.22, z, -Math.cos(ph) * 0.6, 0, 0.8, x, h + 0.7, sh); if (i) { const j = base + i * 2; C.i.push(j - 2, j, j + 1, j - 2, j + 1, j - 1); } } }
    }
    B.pop();
  },
  // Tapered masonry: w x d at the base, narrowing to k at the top.
  taper(B, t) {
    B.push(t.x, t.y, t.z, t.a || 0); const G = B.c(t.mat, t.c), k = t.k2 ?? 0.8, a = t.w / 2, b = t.d / 2, a1 = a * k, b1 = b * (t.kz ?? k), h = t.h;
    const lo = [[-a, 0, b], [a, 0, b], [a, 0, -b], [-a, 0, -b]], hi = [[-a1, h, b1], [a1, h, b1], [a1, h, -b1], [-a1, h, -b1]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; G.quad(lo[i], lo[j], hi[j], hi[i], null, [0.75, 0.75, 1, 1]); }
    G.quad(hi[0], hi[1], hi[2], hi[3]);
    if (t.cap) { const C = B.get(t.cap), ch = t.ch || t.w * 0.6; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; C.quad(hi[i], hi[j], [0.001 * hi[j][0], h + ch, 0.001 * hi[j][2]], [0.001 * hi[i][0], h + ch, 0.001 * hi[i][2]]); } }
    if (t.cornice) { B.c(t.mat, t.c).box(0, h, 0, a1 * 2 + 0.3, 0.25, b1 * 2 + 0.3, { bottom: true }); B.c(t.mat, t.c).box(0, h + 0.25, 0, a1 * 2 + 0.7, 0.4, b1 * 2 + 0.7, { bottom: true }); B.get('gold').box(0, h - 0.5, 0, a * (k + (1 - k) * 0.5 / h) * 2 + 0.06, 0.15, b * ((t.kz ?? k) + (1 - (t.kz ?? k)) * 0.5 / h) * 2 + 0.06); }
    B.pop();
  },
  // Bowling lanes running toward -z from the foul line at z.
  lanes(B, t) {
    B.push(t.x, t.y, t.z); const { n, gap, len } = t, w = 1.9, x0 = -(n - 1) / 2 * gap;
    B.c('floor', [1.5, 1.4, 1.2]).box(0, 0, 2.5, n * gap, 0.04, 5);
    for (let i = 0; i < n; i++) {
      const x = x0 + i * gap;
      B.c('wood', [1.5, 1.45, 1.3]).box(x, 0, -len / 2, w, 0.05, len);
      for (const s of [-1, 1]) { B.c('darkmetal', [0.6, 0.6, 0.6]).box(x + s * (w / 2 + 0.2), 0, -len / 2, 0.4, 0.02, len); B.c('trim').box(x + s * (w / 2 + 0.4 + (gap - w - 0.8) / 4), 0, -len / 2, (gap - w - 0.8) / 2, 0.1, len); }
      B.c('trim').box(x, 0.05, 0, w, 0.005, 0.05);
      for (let k = -3; k <= 3; k++) B.c('trim').box(x + k * 0.24, 0.05, -5 - (3 - Math.abs(k)) * 0.3, 0.06, 0.005, 0.3);
      B.c('glow', [0, 0, 0]).box(x, 0, -len - 0.3, w + 0.8, 1.6, 0.6); B.c('glow', [1.6, 1.5, 1.3]).box(x, 1.5, -len + 1.6, w, 0.05, 0.2, { bottom: true });
      for (const s of [-1, 1]) B.c('white', [0.5, 0.5, 0.55]).box(x + s * (gap / 2 - 0.15), 0, -len + 0.8, 0.3, 1.6, 2.4);
      if (i % 2 === 0 && i < n - 1) { B.get('darkmetal').box(x + gap / 2, 3.4, 3.5, 2.2, 1.0, 0.5, { bottom: true }); B.c('glow', [0.02, 0.05, 0.12]).box(x + gap / 2, 3.5, 3.76, 2, 0.8, 0.02); for (let r = 0; r < 4; r++) for (let c = 0; c < 10; c++) B.c('glow', r % 2 ? [0.5, 0.4, 0.1] : [0.15, 0.45, 0.5]).box(x + gap / 2 - 0.85 + c * 0.19, 3.58 + r * 0.17, 3.775, 0.14, 0.1, 0.01); for (const s of [-0.8, 0.8]) B.get('darkmetal').box(x + gap / 2 + s, 4.4, 3.5, 0.05, t.h - 4.4, 0.05); }
    }
    B.get('trim').box(0, 1.55, -len + 0.7, n * gap, t.h - 1.55, 2.6, { bottom: true });
    B.pop();
  },
  // A steel rib arching over the x axis.
  rib(B, t) {
    B.push(t.x, t.y, t.z, t.a || 0); const pts = [], inner = [];
    for (let i = 0; i <= 16; i++) { const a = i / 16 * PI; pts.push([Math.cos(a) * t.r, Math.sin(a) * t.h, 0]); inner.push([Math.cos(a) * (t.r - 0.5), Math.sin(a) * (t.h - 0.5), 0]); }
    B.get(t.mat || 'darkmetal').tube(pts, t.th || 0.4, 8);
    if (t.glow) B.c('glow', t.glow).tube(inner.slice(2, 15), 0.06, 5);
    for (const s of [-1, 1]) B.get(t.mat || 'darkmetal').box(s * t.r, 0, 0, 1.4, 1, 1.4);
    B.pop();
  },
  // A frame and stand for a free-standing screen centred at y.
  screen(B, t) {
    B.push(t.x, 0, t.z, t.a || 0); B.get('darkmetal').box(0, t.y - t.h / 2 - 0.2, -0.2, t.w + 0.4, t.h + 0.4, 0.3, { bottom: true });
    for (const s of [-1, 1]) { B.get('steel').box(s * t.w * 0.3, t.y0 || 0, -0.3, 0.3, t.y - t.h / 2 - (t.y0 || 0), 0.3); B.get('darkmetal').box(s * t.w * 0.3, t.y0 || 0, -0.3, 1, 0.3, 1.2); }
    B.pop();
  },
  // Bunting strung between two points.
  bunting(B, t) {
    const [x1, z1] = t.to, n = Math.round(Math.hypot(x1 - t.x, z1 - t.z) / 0.6), C = t.cols || [[1.6, 0.3, 0.6], [0.4, 0.7, 1.8], [1.8, 1.4, 0.3], [1.1, 0.4, 1.6]];
    const P = u => [t.x + (x1 - t.x) * u, t.y - Math.sin(u * PI) * (t.sag || 1), t.z + (z1 - t.z) * u];
    for (let i = 0; i < n; i++) { const a = P(i / n), b = P((i + 0.9) / n), at = q => [a[0] + (b[0] - a[0]) * q, (a[1] + b[1]) / 2 - 0.5, a[2] + (b[2] - a[2]) * q], m = at(0.45), o = at(0.55), G = B.c('cloth', C[i % C.length]); G.quad(m, o, b, a); G.quad(o, m, a, b); }
  },
  leaves(B, t) { B.c('leaves', [2, 1.4, 0.8]).lathe([[1.2, 0], [0.8, 0.4], [0.3, 0.65], [0, 0.7]], 10, 0, PI * 2, { x: t.x, y: t.y, z: t.z, smooth: true }); },
};
export const isArch = k => !!ARCH[k];
export const arch = (B, t) => ARCH[t.k](B, t);
export function archMats(t) {
  if (t.k === 'house') return [t.wall, t.roof, 'concrete', 'brick', 'stonewall', 'white', 'trim', 'wood', 'oldwood', 'planks', 'cloth'];
  if (t.k === 'room') return [t.floor, t.wall, t.ceil, 'trim', 'marble', 'wood', 'darkmetal', ...(DRESS[t.style]?.mats || [])];
  return [...(ARCH_MATS[t.k] || []), t.mat, t.frame, t.cap, t.k === 'turret' && 'gold', t.k === 'leaves' && 'leaves'].filter(Boolean);
}

// ---------------------------------------------------------------- interiors
export function room(B, r, signs = []) {
  const { x, y, z, w, d, h } = r, a = w / 2, b = d / 2, T = 0.4;
  const F = B.c(r.floor, r.fc), k = F.k;
  F.quad([x - a, y, z + b], [x + a, y, z + b], [x + a, y, z - b], [x - a, y, z - b], [(x - a) * k, -(z + b) * k, (x + a) * k, -(z - b) * k]);
  const C = B.c(r.ceil, r.cc || [0.8, 0.8, 0.8]), kc = C.k;
  C.quad([x - a, y + h, z - b], [x + a, y + h, z - b], [x + a, y + h, z + b], [x - a, y + h, z + b], [0, 0, w * kc, d * kc]);
  const cave = r.style === 'cave', home = !r.style && h < 6, dress = DRESS[r.style];
  for (const s of 'nsew') {
    if (r.open?.includes(s)) continue;
    const horiz = s === 'n' || s === 's', L = horiz ? w : d, ang = { n: 0, s: PI, w: PI / 2, e: -PI / 2 }[s];
    const px = horiz ? x : x + (s === 'w' ? -a : a), pz = horiz ? z + (s === 'n' ? -b : b) : z, flip = s === 's' || s === 'w' ? -1 : 1;
    B.push(px, y, pz, ang);
    const hung = dress ? signs.filter(g => Math.abs((g.x - px) * Math.sin(ang) + (g.z - pz) * Math.cos(ang)) < 1).map(g => ({ u: (g.x - px) * Math.cos(ang) - (g.z - pz) * Math.sin(ang), w: g.w, y0: g.y - y - g.h / 2, y1: g.y - y + g.h / 2 })) : [];
    const seg = (u0, u1, y0, y1) => {
      const c = (u0 + u1) / 2 * flip, len = u1 - u0;
      if (cave) roughWall(B.c(r.wall, r.c), c - len / 2, c + len / 2, y0, y1, px * 0.1 + pz * 0.3 + ang);
      else B.c(r.wall, r.c).box(c, y0, 0, len + (y0 ? 0 : 0.02), y1 - y0, T, { lo: 0.7, off: (u0 + px) * 0.1 });
      if (dress && !r.bare?.includes(s)) dress.wall(wallKit(B, c, len, y0, y1, h, hung, r, s), r);
      if (y0 === 0 && !cave) {
        if (home) { B.get('trim').box(c, 0, T / 2 + 0.02, len, 0.14, 0.04); B.get('trim').box(c, h - 0.12, T / 2 + 0.03, len, 0.12, 0.06); }
        if (r.style === 'tomb') { B.c(r.wall, [0.7, 0.7, 0.7]).box(c, 0, 0.3, len, 0.6, 0.3); B.c(r.wall, [0.7, 0.7, 0.7]).box(c, h - 0.6, 0.35, len, 0.6, 0.4); }
        if (r.style === 'club') for (let v = 2; v < h; v += 4) B.c('glow', v % 8 === 2 ? [3, 0.3, 2] : [0.3, 1.5, 3]).box(c, v, 0.22, len, 0.12, 0.05);
      }
    };
    for (const [u0, u1] of spans(L, r.doors[s])) seg(u0, u1, 0, h);
    for (const [off, dw] of r.doors[s]) {
      const dh = Math.min(h, dw > 4 ? Math.max(4.5, Math.min(6, h * 0.6)) : Math.min(3.6, Math.max(2.8, h * 0.75)));
      if (dh < h - 0.1) seg(off - dw / 2, off + dw / 2, dh, h);
      if (!cave) for (const e of [-1, 1]) B.get(dress?.frame || (home ? 'trim' : 'darkmetal')).box(off * flip + e * dw / 2, 0, 0, 0.16, dh, T + 0.12);
    }
    B.pop();
  }
  dress?.ceil?.(B, r);
  if (r.style === 'tomb' || (!dress && r.wall === 'panel' && w > 10)) for (let u = -a + 3; u < a - 1; u += 5) B.c(r.style === 'tomb' ? r.wall : 'trim', [0.7, 0.7, 0.7]).box(x + u, y + h - 0.4, z, 0.5, 0.4, d, { bottom: true });
}
function roughWall(g, x0, x1, y0, y1, seed) {
  const nx = Math.max(1, Math.ceil((x1 - x0) / 1.2)), ny = Math.max(1, Math.ceil((y1 - y0) / 1.2)), base = g.count;
  const D = (u, v) => { const e = Math.min(1, (u - x0) / 1.5, (x1 - u) / 1.5); return 0.2 + Math.max(0, e) * (0.35 + 0.3 * Math.sin(u * 0.9 + seed) * Math.sin(v * 0.7 + seed * 2) + 0.2 * Math.sin(u * 2.3 + v * 1.7)); };
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const u = x0 + (x1 - x0) * i / nx, v = y0 + (y1 - y0) * j / ny, dd = D(u, v), e = 0.3;
    g.vert(u, v, dd, -(D(u + e, v) - D(u - e, v)) / (2 * e), -(D(u, v + e) - D(u, v - e)) / (2 * e), 1, u * g.k, v * g.k, 0.6 + 0.4 * Math.min(1, v / 2));
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = base + j * (nx + 1) + i; g.i.push(q, q + 1, q + nx + 2, q, q + nx + 2, q + nx + 1); }
}

// Dressing for bare walls. Everything is measured out from the wall face and keeps clear of signs.
function wallKit(B, c, len, y0, y1, h, hung, r, s) {
  const F = 0.2;
  return {
    c, len, y0, y1, h, s, full: y0 === 0, B,
    /** A slab on the wall face. */
    put(m, u, v, w, hh, t, col, out = 0) { if (w > 0.01 && hh > 0.01) B.c(m, col).box(u, v, F + out + t / 2, w, hh, t, { bottom: v > 0.5 }); },
    /** A band along the whole span, broken around signs. */
    band(m, v, hh, t, col, out = 0) {
      if (v < y0 || v + hh > y1 + 0.01) return;
      let u = c - len / 2; const end = c + len / 2;
      for (const g of hung.filter(g => g.y0 < v + hh && g.y1 > v).sort((a, b) => a.u - b.u)) { const e = Math.min(end, g.u - g.w / 2 - 0.1); this.put(m, (u + e) / 2, v, e - u, hh, t, col, out); u = Math.max(u, g.u + g.w / 2 + 0.1); }
      this.put(m, (u + end) / 2, v, end - u, hh, t, col, out);
    },
    clear(u, w, v0, v1) { return !hung.some(g => Math.abs(g.u - u) < (g.w + w) / 2 + 0.1 && g.y0 < v1 && g.y1 > v0); },
    /** A round-headed panel; glow panels fade from col at the sill to top. */
    arch(m, u, v, w, hh, t, col, top) {
      const G = B.c(m, col), r = w / 2, sp = v + hh - r, z = F + t, k = G.k, n = 12, P = [[u - r, v], [u + r, v]];
      for (let i = 0; i <= n; i++) { const a = i / n * PI; P.push([u + Math.cos(a) * r, sp + Math.sin(a) * r]); }
      const tint = y => { if (top) { const q = (y - v) / hh; G.color(...col.map((c0, i) => c0 + (top[i] - c0) * q)); } };
      tint((v + sp) / 2); const c0 = G.vert(u, (v + sp) / 2, z, 0, 0, 1, u * k, v * k);
      for (const [px, py] of P) { tint(py); G.vert(px, py, z, 0, 0, 1, px * k, py * k); }
      for (let i = 0; i < P.length; i++) G.i.push(c0, c0 + 1 + i, c0 + 1 + (i + 1) % P.length);
      if (m !== 'glow') for (let i = 1; i < P.length; i++) { const [ax, ay] = P[i], [bx, by] = P[(i + 1) % P.length]; G.quad([ax, ay, z], [ax, ay, F], [bx, by, F], [bx, by, z]); }
    },
    disc(m, u, v, r, out, col) { const G = B.c(m, col); G.push(u, v, F + out, 0, PI / 2); G.cyl(0, 0, 0, r, r * 0.9, 0.05, 20); G.pop(); },
    /** Hanging cloth with soft folds and a pointed hem. */
    drape(m, u, v, w, hh, col) {
      const G = B.c(m, col), n = Math.max(8, Math.round(w * 10)), base = G.count;
      for (let i = 0; i <= n; i++) {
        const q = i / n, x = u - w / 2 + q * w, ph = q * w * 14, z = F + 0.12 + Math.sin(ph) * 0.05, nx = -Math.cos(ph) * 0.6, sh = 0.8 + 0.2 * Math.sin(ph), hem = v + Math.abs(q - 0.5) * w * 0.5;
        G.vert(x, hem, z, nx, 0, 0.8, x * G.k, hem * G.k, sh); G.vert(x, v + hh, z, nx, 0, 0.8, x * G.k, (v + hh) * G.k, sh * 0.8);
        if (i) { const j = base + i * 2; G.i.push(j - 2, j, j + 1, j - 2, j + 1, j - 1); }
      }
    },
    /** Evenly spaced bays: fn(centre, width, i, n). */
    bays(step, fn) { const n = Math.max(1, Math.round(len / step)), w = len / n; for (let i = 0; i < n; i++) fn(c - len / 2 + (i + 0.5) * w, w, i, n); },
  };
}
function coffers(B, r, m, step, t, drop, col) {
  const nx = Math.max(1, Math.round(r.w / step)), nz = Math.max(1, Math.round(r.d / step)), y = r.y + r.h - drop;
  for (let i = 1; i < nx; i++) B.c(m, col).box(r.x - r.w / 2 + i * r.w / nx, y, r.z, t, drop, r.d, { bottom: true });
  for (let i = 1; i < nz; i++) B.c(m, col).box(r.x, y + 0.01, r.z - r.d / 2 + i * r.d / nz, r.w, drop - 0.01, t, { bottom: true });
}
const DRESS = {
  // moulded corporate panels with a blue stripe
  corp: { mats: ['clean', 'steel'], wall(W) {
    const blue = [0.12, 0.3, 1.1];
    if (W.full) { W.band('darkmetal', 0, 0.25, 0.05); W.band('clean', 0.25, 0.85, 0.02, [0.1, 0.16, 0.4]); W.band('glow', 1.12, 0.04, 0.03, blue); }
    W.band('steel', W.h - 0.3, 0.3, 0.08, [0.6, 0.6, 0.65]);
    if (W.full) W.bays(3, (u, w) => { if (W.clear(u - w / 2, 0.1, 1.2, W.h - 0.3)) W.put('clean', u - w / 2, 1.2, 0.06, W.h - 1.5, 0.03, [0.55, 0.57, 0.6]); if (W.h > 7) for (let v = 4; v < W.h - 1; v += 4) if (W.clear(u, w, v, v + 0.1)) W.put('steel', u, v, w, 0.08, 0.04, [0.6, 0.6, 0.65]); });
  }, ceil(B, r) { if (r.h < 8) coffers(B, r, 'steel', 3, 0.04, 0.02, [0.8, 0.8, 0.85]); } },
  // riveted industrial bays
  hangar: { mats: ['steel'], wall(W) {
    if (W.full) { W.band('darkmetal', 0, 1.2, 0.08); W.band('glow', 1.25, 0.05, 0.04, [0.3, 0.8, 1.6]); }
    W.band('darkmetal', W.h - 0.8, 0.8, 0.3);
    if (W.full) W.bays(5, (u, w, i) => {
      const e = u - w / 2 + 0.25; if (W.clear(e, 0.5, 0, W.h)) W.put('darkmetal', e, 0, 0.5, W.h, 0.3);
      if (W.clear(u, w - 1, 2, 3)) for (let k = 0; k < 4; k++) W.put('steel', u, 2 + k * 0.22, w - 1.6, 0.1, 0.05, [0.7, 0.7, 0.7]);
      if (i % 2 && W.clear(u, 0.3, 3.5, W.h - 1.5)) W.put('glow', u, 3.5, 0.12, Math.min(3, W.h - 5), 0.04, [0.8, 1.0, 1.3]);
    });
  }, ceil(B, r) { coffers(B, r, 'darkmetal', 6, 0.5, 0.7); } },
  // panelled oak with tall windows and a gallery rail
  library: { mats: ['panel', 'gold'], frame: 'trim', wall(W, r) {
    const oak = [1.1, 0.9, 0.75];
    if (W.full) { W.band('trim', 0, 0.3, 0.08); W.band('panel', 0.3, 1.1, 0.03, oak); W.band('trim', 1.4, 0.1, 0.1); }
    W.band('trim', W.h - 0.5, 0.5, 0.3); W.band('trim', W.h - 0.62, 0.12, 0.18);
    if (!W.full) return;
    const tall = W.h > 7;
    if (tall) { W.band('trim', 4.2, 0.25, 0.25); W.band('gold', 4.28, 0.06, 0.27); }
    W.bays(tall ? 4.5 : 3.2, (u, w) => {
      const e = u - w / 2 + 0.2; if (W.clear(e, 0.4, 0, W.h)) W.put('trim', e, 0, 0.4, W.h, 0.14);
      if (!tall || !W.clear(u, w - 1, 4.7, W.h - 0.8)) return;
      const v = 4.9, hh = W.h - 5.9, ww = Math.min(2, w - 1.6);
      W.arch('trim', u, v - 0.15, ww + 0.3, hh + 0.3, 0.06);
      W.arch('glow', u, v, ww, hh, 0.08, [0.7, 0.5, 0.36], [0.16, 0.24, 0.5]);
      for (let k = 1; k < 3; k++) W.put('trim', u - ww / 2 + k * ww / 3, v, 0.05, hh - ww * 0.06, 0.04, null, 0.07);
      for (let k = 1; k < 4; k++) W.put('trim', u, v + k * (hh - ww / 2) / 3, ww, 0.05, 0.04, null, 0.07);
    });
  }, ceil(B, r) { coffers(B, r, 'trim', r.h > 7 ? 6 : 4, 0.4, 0.45); } },
  // gilded hall: pilasters, tall lit lancets and crimson hangings
  gilded: { mats: ['ivory', 'gold', 'redcloth', 'blackmarble'], frame: 'gold', wall(W) {
    if (W.full) { W.band('blackmarble', 0, 0.8, 0.15); W.band('gold', 0.8, 0.15, 0.2); }
    W.band('ivory', W.h - 1.4, 1.4, 0.5); W.band('gold', W.h - 1.7, 0.3, 0.35); W.band('gold', W.h * 0.62, 0.25, 0.15);
    if (!W.full) return;
    W.bays(7.5, (u, w, i) => {
      const e = u - w / 2 + 0.5; W.put('ivory', e, 0, 1, W.h, 0.4); W.put('gold', e, W.h * 0.62 - 0.5, 1.3, 0.5, 0.5);
      const v = 2.5, hh = W.h * 0.62 - 3.6, ww = Math.min(3.2, w - 3);
      if (i % 2) { W.drape('redcloth', u, v, ww, hh, [0.8, 0.8, 0.8]); W.put('gold', u, v + hh, ww + 0.6, 0.15, 0.3); W.disc('gold', u, v + hh * 0.62, 0.75, 0.18); W.disc('blackmarble', u, v + hh * 0.62, 0.55, 0.22); W.put('gold', u, v + hh * 0.62 - 0.4, 0.14, 0.8, 0.05, null, 0.26); W.put('gold', u, v + hh * 0.62 + 0.05, 0.6, 0.12, 0.05, null, 0.26); }
      else {
        W.arch('gold', u, v - 0.2, ww + 0.5, hh + 0.45, 0.1); W.arch('glow', u, v, ww, hh, 0.12, [1.1, 0.7, 0.32], [0.5, 0.36, 0.5]);
        for (let k = 1; k < 4; k++) W.put('gold', u - ww / 2 + k * ww / 4, v, 0.08, hh - ww / 2 + Math.sqrt(Math.max(0, (ww / 2) ** 2 - (k * ww / 4 - ww / 2) ** 2)), 0.06, null, 0.11);
        for (let k = 1; k <= 4; k++) W.put('gold', u, v + k * (hh - ww / 2) / 4, ww, 0.08, 0.06, null, 0.11);
      }
      W.arch('gold', u, W.h * 0.62 + 1, ww * 0.6 + 0.3, W.h * 0.38 - 3.2, 0.08); W.arch('blackmarble', u, W.h * 0.62 + 1.15, ww * 0.6, W.h * 0.38 - 3.5, 0.1);
    });
  }, ceil(B, r) { coffers(B, r, 'ivory', 7.5, 0.8, 0.8, [0.8, 0.7, 0.55]); } },
  // monumental stepped stonework
  deco: { mats: ['gold'], frame: 'gold', wall(W, r) {
    if (W.full) { W.band('darkmetal', 0, 0.6, 0.12); W.band('gold', 0.6, 0.08, 0.14); }
    for (let k = 0; k < 3; k++) W.band(r.wall, W.h - 0.5 - k * 0.5, 0.5, 0.6 - k * 0.2, [0.8, 0.75, 0.7]);
    if (W.full) W.bays(6, (u, w) => { const e = u - w / 2 + 0.6; if (!W.clear(e, 1.4, 0, W.h)) return; for (let k = 0; k < 3; k++) W.put(r.wall, e, 0, 1.2 - k * 0.4, W.h, 0.12 + k * 0.12, [0.85 + k * 0.1, 0.8 + k * 0.1, 0.75 + k * 0.1]); W.put('glow', e, 2, 0.08, W.h - 5, 0.02, [1.6, 0.9, 0.35], 0.36); });
  } },
  // a palace school: marble piers, tall windows and a gilded cornice
  academy: { mats: ['ivory', 'gold', 'bluecloth'], frame: 'marble', wall(W, r) {
    if (W.full) { W.band('marble', 0, 0.9, 0.1, [0.7, 0.7, 0.75]); W.band('gold', 0.9, 0.08, 0.13); }
    W.band('marble', W.h - 0.7, 0.7, 0.35); W.band('gold', W.h - 0.85, 0.15, 0.25);
    if (!W.full) return;
    W.bays(5, (u, w, i) => {
      const e = u - w / 2 + 0.4; if (W.clear(e, 0.8, 0, W.h)) { W.put('marble', e, 0, 0.7, W.h, 0.25); W.put('gold', e, W.h - 1.3, 0.9, 0.45, 0.32); W.put('marble', e, 0, 0.9, 0.5, 0.32); }
      const v = 2.8, hh = W.h - 4.6, ww = Math.min(2.4, w - 2); if (ww < 1 || hh < 1.5 || !W.clear(u, ww + 0.6, v - 0.3, v + hh + 0.3)) return;
      if (r.wall === 'panel' || i % 3 === 2) { W.drape('bluecloth', u, v + 0.3, ww * 0.7, hh - 0.3); W.put('gold', u, v + hh, ww * 0.7 + 0.4, 0.1, 0.3); W.disc('gold', u, v + hh * 0.65, ww * 0.18, 0.2); return; }
      W.arch('marble', u, v - 0.2, ww + 0.5, hh + 0.45, 0.12); W.arch('glow', u, v, ww, hh, 0.14, [0.75, 0.85, 1.05], [0.45, 0.6, 0.95]);
      W.put('marble', u, v, 0.08, hh, 0.05, null, 0.13); for (let k = 1; k < 4; k++) W.put('marble', u, v + k * (hh - ww / 2) / 3, ww, 0.07, 0.05, null, 0.13);
      W.put('marble', u, v - 0.3, ww + 0.8, 0.15, 0.3);
    });
  }, ceil(B, r) { coffers(B, r, 'marble', 6, 0.5, 0.5); } },
  // a lived-in room: skirting, chair rail and a picture rail
  home: { mats: ['white'], frame: 'trim', wall(W, r) {
    const t = r.wall === 'panel' ? 'trim' : 'white';
    if (W.full) { W.band(t, 0, 0.16, 0.03); if (r.wall !== 'panel') W.band(t, 0.95, 0.06, 0.035); }
    W.band(t, W.h - 0.14, 0.14, 0.07); W.band(t, W.h - 0.2, 0.06, 0.035);
  } },
  // school gymnasium: painted block, a stripe and steel trusses
  gym: { mats: ['white', 'steel'], wall(W) {
    if (W.full) { W.band('white', 0, 2.2, 0.03, [0.5, 0.08, 0.1]); W.band('white', 2.2, 0.25, 0.04, [0.9, 0.7, 0.2]); W.band('white', 2.6, 0.1, 0.04, [0.5, 0.08, 0.1]); }
    if (W.full) W.bays(5, (u, w) => { W.put('white', u - w / 2 + 0.3, 0, 0.5, W.h, 0.2, [0.7, 0.68, 0.62]); if (W.clear(u, 3, 4.5, 7)) { W.put('darkmetal', u, 5, 3, 1.8, 0.06); W.put('glow', u, 5.1, 2.8, 1.6, 0.02, [0.12, 0.16, 0.3], 0.06); for (let k = 1; k < 4; k++) W.put('darkmetal', u - 1.4 + k * 0.7, 5.1, 0.05, 1.6, 0.04, null, 0.07); } });
  }, ceil(B, r) {
    for (let z = -r.d / 2 + 4; z < r.d / 2 - 2; z += 4) {
      const y = r.y + r.h - 1.2; B.get('steel').box(r.x, y, r.z + z, r.w, 0.15, 0.15, { bottom: true });
      for (let x = -r.w / 2; x < r.w / 2 - 1; x += 2) B.get('steel').tube([[r.x + x, y, r.z + z], [r.x + x + 1, y + 1.2, r.z + z], [r.x + x + 2, y, r.z + z]], 0.04, 4);
      for (const x of [-6, 0, 6]) { B.get('steel').cyl(r.x + x, y - 0.5, r.z + z, 0.5, 0.15, 0.4, 12, { open: true }); B.c('glow', [2.2, 2, 1.7]).lathe([[0, 0], [0.42, 0]], 12, 0, PI * 2, { x: r.x + x, y: y - 0.53, z: r.z + z }); }
    }
  } },
  // neon tubes over dark walls
  arcade: { mats: [], wall(W) {
    const C = [[2.4, 0.3, 1.4], [0.3, 1.6, 2.6], [1.2, 0.4, 2.6], [2.4, 1.4, 0.2]];
    W.band('glow', W.h - 1.0, 0.07, 0.05, C[0]); W.band('glow', W.h - 1.25, 0.07, 0.05, C[1]);
    if (W.full) W.bays(8, (u, w, i) => {
      const v = Math.min(3.2, W.h - 3); if (w < 4 || !W.clear(u, w - 1, v, v + 1.8)) return;
      const G = W.B.c('glow', C[(i + 2) % 4]), pts = []; for (let k = 0; k <= 8; k++) pts.push([u - w / 2 + 1 + k * (w - 2) / 8, v + (k % 2) * 0.8, 0.26]); G.tube(pts, 0.035, 5);
    });
  }, ceil(B, r) { coffers(B, r, 'darkmetal', 10, 0.3, 0.4); } },
  // paper screens in dark timber
  washitsu: { mats: ['white'], frame: 'trim', wall(W) {
    if (!W.full) return;
    W.band('trim', 0, 0.5, 0.06); W.band('trim', 2.7, 0.18, 0.1); W.band('trim', W.h - 0.25, 0.25, 0.12);
    W.bays(3.5, (u, w) => {
      W.put('trim', u - w / 2 + 0.1, 0, 0.2, W.h, 0.14);
      if (!W.clear(u, w - 0.4, 0.5, 2.7)) return;
      W.put('glow', u, 0.55, w - 0.3, 2.1, 0.02, [0.42, 0.33, 0.22]);
      const n = Math.round(w / 0.45); for (let k = 0; k <= n; k++) W.put('trim', u - (w - 0.3) / 2 + k * (w - 0.3) / n, 0.55, k % 4 ? 0.025 : 0.07, 2.1, 0.04, null, 0.01);
      for (let k = 0; k <= 6; k++) W.put('trim', u, 0.55 + k * 0.345, w - 0.3, k % 6 ? 0.025 : 0.06, 0.045, null, 0.01);
      for (let k = 0; k < 14; k++) W.put('trim', u - w / 2 + 0.4 + k * (w - 0.8) / 13, 3.05, 0.04, W.h - 3.5, 0.04);
    });
  }, ceil(B, r) { for (let u = -r.w / 2 + 0.6; u < r.w / 2; u += 0.9) B.get('trim').box(r.x + u, r.y + r.h - 0.1, r.z, 0.08, 0.1, r.d, { bottom: true }); for (const u of [-3.5, 3.5]) B.get('trim').box(r.x, r.y + r.h - 0.4, r.z + u, r.w, 0.3, 0.3, { bottom: true }); } },
  // a fortified apartment: conduit, vents and bolted plate
  bunker: { mats: ['steel'], wall(W) {
    if (W.full) { W.band('darkmetal', 0, 0.2, 0.05); W.band('steel', 3.9, 0.06, 0.1); W.band('steel', 4.05, 0.06, 0.1); W.band('darkmetal', 4.3, 0.3, 0.35); }
    if (W.full) W.bays(4, (u, w, i) => { if (i % 2 === 0 && W.clear(u, 1.4, 2.6, 3.6)) { W.put('darkmetal', u, 2.7, 1.2, 0.7, 0.04); for (let k = 0; k < 6; k++) W.put('steel', u, 2.76 + k * 0.1, 1.1, 0.04, 0.07); } const e = u - w / 2 + 0.3; if (W.clear(e, 0.2, 0, 4)) W.put('steel', e, 0, 0.06, 3.9, 0.08); });
  } },
  // painted limestone
  egypt: { mats: ['gold', 'white', 'sandstone'], frame: 'sandstone', wall(W) {
    if (W.full) { W.band('white', 0, 1.0, 0.03, [0.12, 0.1, 0.1]); W.band('white', 1.0, 0.12, 0.04, [0.7, 0.2, 0.1]); W.band('white', 1.12, 0.1, 0.04, [0.1, 0.2, 0.6]); W.band('gold', 1.22, 0.06, 0.05); }
    W.band('white', W.h - 1.3, 0.1, 0.04, [0.1, 0.2, 0.6]); W.band('white', W.h - 1.2, 0.12, 0.04, [0.7, 0.2, 0.1]);
    W.bays(0.5, (u, w, i) => W.put('white', u, W.h - 1.0, w * 0.6, 0.5, 0.03, [[0.1, 0.2, 0.6], [0.7, 0.2, 0.1], [0.15, 0.45, 0.35]][i % 3]));
    W.band('sandstone', W.h - 0.4, 0.4, 0.25, [0.8, 0.8, 0.8]);
  }, ceil(B, r) {
    B.c('white', [0.05, 0.1, 0.35]).box(r.x, r.y + r.h - 0.05, r.z, r.w, 0.05, r.d, { bottom: true });
    for (let x = -r.w / 2 + 1; x < r.w / 2; x += 1.4) for (let z = -r.d / 2 + 1; z < r.d / 2; z += 1.4) { const G = B.get('gold'); G.push(r.x + x + (Math.round(z / 1.4) % 2) * 0.5, r.y + r.h - 0.08, r.z + z, 0.78); G.box(0, 0, 0, 0.16, 0.03, 0.16, { bottom: true }); G.pop(); }
  } },
  // eighties leisure: stripes and a dropped ceiling
  retro: { mats: ['white'], frame: 'trim', wall(W) {
    if (W.full) { W.band('trim', 0, 0.15, 0.04); [[0.8, 0.25, 0.05], [0.9, 0.55, 0.08], [0.1, 0.45, 0.5]].forEach((c, i) => W.band('white', 2.6 + i * 0.3, 0.22, 0.03, c)); }
    W.band('trim', W.h - 0.2, 0.2, 0.1);
  }, ceil(B, r) { coffers(B, r, 'white', 2.5, 0.05, 0.03, [0.5, 0.5, 0.5]); } },
  // the inside of a cargo van lined with egg cartons
  van: { mats: ['pulp', 'steel', 'tin'], wall(W) {
    if (!W.full) return;
    const R = rng(W.s.charCodeAt(0) * 7);
    for (let u = W.c - W.len / 2 + 0.3; u < W.c + W.len / 2; u += 0.8) W.put('tin', u, 0, 0.08, W.h, 0.04, [1.2, 1.15, 1.1]);
    if (W.s === 's') return;
    W.bays(0.62, (u, w) => {
      for (let v = 0.45; v < W.h - 0.6; v += 0.62) {
        if (W.s === 'n' && Math.abs(u) < 1.7 && v > 0.9) continue;
        if (R() < 0.06) continue;
        const k = R.range(0.8, 1.15), warm = R.range(-0.06, 0.08), col = [(1 + warm) * k, k, (1 - warm) * k], n = 5, q = (w - 0.03) / n, qv = 0.59 / n;
        W.put('pulp', u, v, w - 0.03, 0.59, 0.02, col.map(c => c * 0.75));
        const G = W.B.c('pulp', col);
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
          const cx = u - (w - 0.03) / 2 + (i + 0.5) * q, cy = v + (j + 0.5) * qv;
          G.push(cx, cy, 0.22, 0, PI / 2, 0, [1, 1, qv / q]); G.lathe([[q * 0.56, 0, 0.6], [q * 0.28, 0.03, 0.95], [0, 0.038, 1]], 6, 0.5, 0.5 + PI * 2, { smooth: true }); G.pop();
        }
      }
    });
  }, ceil(B, r) { for (let u = -r.d / 2 + 0.5; u < r.d / 2; u += 1) B.c('tin', [1.2, 1.15, 1.1]).box(r.x, r.y + r.h - 0.06, r.z + u, r.w, 0.06, 0.08, { bottom: true }); } },
};
