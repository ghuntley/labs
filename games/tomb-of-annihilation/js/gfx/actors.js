// Skinned cast. People are assembled from a shared wardrobe and driven by motion capture;
// beasts sculpted for the game move procedurally.
import * as THREE from './three.js';
import { pack, tex } from './assets.js';
import { lin, mendNormals } from './kit.js';
import { freeJaw } from './jaw.js';
import { dressPlumage, FEATHER, MEMBRANE } from './plumage.js';
import { noiseTexture, settings, U, FHEAD, DIRECT, LIGHTS, INDIRECT, loadLayers } from './materials.js';
import { Pose, AnimLib, TRACKS, UPPER, makePose } from '../anim.js';
import { qaxis } from '../math.js';
import { clamp, lerp, damp, smooth } from '../util.js';

export const look = { rim: { value: new THREE.Color(0.1, 0.1, 0.12) }, fill: { value: new THREE.Color(0.05, 0.05, 0.05) } };
// roughness, metalness per surface kind
// skin cloth hair eye gloss glow knit metal satin card lens fur stone wing flesh scale hide mail bone two
const SURF = [[0.5, 0], [0.85, 0], [0.5, 0], [0.08, 0], [0.3, 0], [0.4, 0], [0.95, 0], [0.34, 1], [0.4, 0.05], [0.6, 0], [0.1, 0.6], [0.95, 0], [0.8, 0], [0.5, 0], [0.35, 0], [0.45, 0], [0.55, 0], [0.45, 0.9], [0.6, 0], [0.85, 0], [0.3, 0.8], [0.55, 0], [0.6, 0]];
const EXPR = ['blink', 'talk', 'smile', 'worry', 'frown'];
const CUT = new Set([2, 9, 13, 19, FEATHER, MEMBRANE]);
let lib = null, POSES = null;
const HELD = new Set(['ride', 'float', 'dead', 'soar', 'scale', 'balance', 'jump']);
// The arm that bears a staff or bow stays out of the gestures of speech.
const SPARE = Object.fromEntries(['L', 'R'].map(s => [s, Float32Array.from(TRACKS, t => (/^(shoulder|upperArm|foreArm|hand)/.test(t) && t.endsWith(s) ? 0 : 1))]));
const UPPER_ONLY = new Set(['open', 'hug', 'bounce', 'cheer', 'pull', 'brace', 'tend']);
export async function loadClips() {
  if (lib) return lib;
  const pk = await pack('anims.bin');
  if (lib) return lib;
  lib = new AnimLib(pk);
  const lie = makePose({ hips: [-90, 0, 0], root: [0, 0.13, 0], air: true, arms: [[0.3, -1, 0.05], [0.1, -1, 0.25]], legs: [[0.1, -1, 0.02], [0.08, -1, -0.02], 30] });
  const ride = makePose({ spine: [12, 0, 0], root: [0, 0, 0], air: true, arms: [[0.25, -0.7, 0.6], [-0.2, -0.2, 1]], legs: [[1, -0.3, 0.45], [0.3, -1, -0.25], 20], fist: 0.6 });
  const open = makePose({ spine: [-4, 0, 0], head: [-8, 0, 0], arms: [[0.8, -0.3, 0.5], [0.6, 0.1, 0.8], [0, 0.3, 1]], fist: 0.05 });
  const hug = makePose({ spine: [10, 0, 0], head: [10, 20, 0], arms: [[0.5, -0.35, 0.8], [-0.8, 0.1, 0.6]], fist: 0.3 });
  const cheer = makePose({ spine: [-6, 0, 0], head: [-12, 0, 0], arms: [[0.6, 0.8, 0.1], [0.3, 1, 0.15]], fist: 0.5 });
  const float = makePose({ root: [0, 1, 0], air: true, spine: [-5, 0, 0], arms: [[0.7, -0.6, 0.1], [0.6, -0.5, 0.4]], legL: [[0.1, -1, 0.15], [0.05, -1, -0.2], 40], legR: [[0.12, -1, -0.05], [0.05, -1, -0.35], 40] });
  const bow = makePose({ spine: [35, 0, 0], head: [15, 0, 0] });
  const bounce = makePose({ spine: [12, 0, 0], head: [15, 0, 0], armR: [[0.2, -0.8, 0.5], [0, -0.3, 1], [0, -1, 0]], fist: 0.1 });
  const pull = makePose({ spine: [-8, 0, 0], head: [8, 0, 0], arms: [[0.15, -0.6, 0.8], [-0.1, 0.15, 1]], fist: 0.9 });
  const brace = makePose({ spine: [8, 0, 0], head: [10, 0, 0], arms: [[0.35, -0.5, 0.8], [-0.5, 0.8, 0.3]], fist: 0.8 });
  const tend = makePose({ spine: [4, 0, 0], head: [6, 0, 0], armR: [[0.2, -0.5, 0.85], [-0.1, 0.4, 0.9]], fist: 0.3 });
  const soar = makePose({ hips: [78, 0, 0], root: [0, 0, 0], air: true, spine: [-8, 0, 0], head: [-55, 0, 0], arms: [[0.8, -0.5, -0.1], [0.7, -0.7, 0]], legs: [[0.1, -1, 0], [0.08, -1, -0.08], 60], fist: 0.1 });
  const scale = makePose({ root: [0, 1, 0], air: true, head: [-20, 0, 0], armL: [[0.5, 0.8, 0.3], [0.1, 1, 0.2]], armR: [[0.7, 0.3, 0.4], [0, 1, 0.2]], legL: [[0.3, -0.4, 0.8], [0.1, -1, -0.1], 10], legR: [[0.2, -1, 0.3], [0.1, -1, -0.2], 10], fist: 0.8 });
  const scale2 = makePose({ root: [0, 1, 0], air: true, head: [-20, 0, 0], armR: [[0.5, 0.8, 0.3], [0.1, 1, 0.2]], armL: [[0.7, 0.3, 0.4], [0, 1, 0.2]], legR: [[0.3, -0.4, 0.8], [0.1, -1, -0.1], 10], legL: [[0.2, -1, 0.3], [0.1, -1, -0.2], 10], fist: 0.8 });
  const balance = makePose({ spine: [6, 0, 0], head: [15, 0, 0], arms: [[1, 0.05, 0.1], [1, 0.15, 0.15]], legs: [[0.02, -1, 0.2], [0.02, -1, -0.1]], fist: 0.1 });
  POSES = { lie, ride, open, hug, cheer, float, bow, bounce, pull, brace, tend, soar, scale, scale2, balance };
  return lib;
}
export const clipLength = n => lib?.clips[n]?.dur ?? 1;

const bodies = new Map(); let detailT = null, scaleT = null;
const once = (k, f) => { if (!bodies.has(k)) { const j = f(); j.catch(() => bodies.delete(k)); bodies.set(k, j); } return bodies.get(k); };
const common = () => Promise.all([loadClips(), loadLayers(), settings.detail && !detailT ? Promise.all([tex('tex/detail.webp', { srgb: false }), tex('tex/scales.webp', { srgb: false })]).then(([a, b]) => { detailT = a; scaleT = b; }) : null]);

function finish(name, pk, map, v, extra = {}) {
  const n = v.kind.length, g = new THREE.BufferGeometry();
  const col = new Float32Array(n * 4), rm = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    if (v.rgb) for (let c = 0; c < 3; c++) col[i * 4 + c] = v.rgb[i * 3 + c]; else for (let c = 0; c < 3; c++) col[i * 4 + c] = lin[v.col[i * 4 + c]];
    col[i * 4 + 3] = v.col[i * 4 + 3] / 255;
    const k = v.kind[i] & 31; rm[i * 3] = SURF[k][0]; rm[i * 3 + 1] = SURF[k][1]; rm[i * 3 + 2] = v.kind[i];
  }
  g.setAttribute('position', new THREE.BufferAttribute(v.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(mendNormals(v.pos, v.nrm, v.tri, v.nrm instanceof Int8Array ? 127 : 1), 3, true));
  g.setAttribute('uv', new THREE.BufferAttribute(v.uv, 2, true));
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  g.setAttribute('rm', new THREE.BufferAttribute(rm, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(v.si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(v.sw, 4, true));
  const solid = [], cut = [];
  for (let i = 0; i < v.tri.length; i += 3) (CUT.has(v.kind[v.tri[i]] & 31) ? cut : solid).push(v.tri[i], v.tri[i + 1], v.tri[i + 2]);
  g.setIndex(solid.concat(cut)); g.addGroup(0, solid.length, 0); if (cut.length) g.addGroup(solid.length, cut.length, 1);
  const expr = !!v.morph;
  if (expr) { g.morphAttributes.position = v.morph.map(d => new THREE.BufferAttribute(d, 3)); g.morphTargetsRelative = true; }
  const bi = Object.fromEntries(pk.bones.map((b, i) => [b, i]));
  const coat = pk.coat ? coatGeometry(g, v, solid) : null;
  return { name, g, map, coat, fur: pk.coat, J: pk.v.joints, bones: pk.bones, par: pk.parents, bi, rig: pk.rig || 'human', expr, cut: cut.length > 0, height: pk.height, eye: pk.eye, marks: pk.marks, ...extra };
}

// A sculpted creature.
export function loadBody(name) {
  return once(name, async () => {
    const [pk] = await Promise.all([pack(`cast/${name}.bin`), common()]), v = dressPlumage(freeJaw(pk));
    return finish(name, pk, null, v, { grain: pk.grain, maw: v.maw, plumed: !!v.plumed });
  });
}

const SLOTS = ['none', 'skin', 'hair', 'a', 'b', 'c', 'leather', 'metal', 'eye'];
const DEFAULTS = { skin: '#c89478', hair: '#2a1c14', a: '#7a4a3a', b: '#4a4038', c: '#b09050', leather: '#5a3c28', metal: '#b8bcc4' };
const toLin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const SKINREF = [0.8, 0.62, 0.5].map(toLin), GREY = toLin(0.6);
// Which skin shows around each outfit.
const BARE = { tunic: 'fu', ranger: '', plate: '', mail: 'f', robe: '', leathers: '', coat: '', wrap: 'fuc', noble: 'f', monk: '', jerkin: '', rags: 'fuc', loincloth: 'fuc', vest: 'fu' };
const HEADS = /head$|^skull$/;

// A smooth mask fitted over the face of a frame. Its texture coordinates place the eye slits and engraving.
function fitMask(pk) {
  if (pk.mask) return pk.mask;
  const v = pk.v, [t0, tc] = pk.parts.head, ey = pk.eye[1], ez = pk.eye[2], k = pk.height / 1.7;
  const N = 48, X = 0.1 * k, Y0 = -0.16 * k, Y1 = 0.12 * k, D = new Float32Array(N * N).fill(-1);
  const gx = x => (x + X) / (2 * X) * (N - 1), gy = y => (y - ey - Y0) / (Y1 - Y0) * (N - 1);
  for (let i = t0; i < t0 + tc; i += 3) {
    const q = [0, 1, 2].map(j => { const a = v.tri[i + j] * 3; return [gx(v.pos[a]), gy(v.pos[a + 1]), v.pos[a + 2]]; });
    const [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] = q, det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(det) < 1e-9) continue;
    for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy))); y <= Math.min(N - 1, Math.ceil(Math.max(ay, by, cy))); y++)
      for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx))); x <= Math.min(N - 1, Math.ceil(Math.max(ax, bx, cx))); x++) {
        const u = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / det, w = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / det;
        if (u >= -0.05 && w >= -0.05 && u + w <= 1.05) D[y * N + x] = Math.max(D[y * N + x], az + (bz - az) * u + (cz - az) * w);
      }
  }
  for (let i = 0; i < D.length; i++) if (D[i] < ez - 0.07 * k) D[i] = ez - 0.07 * k;
  const pass = (S, f) => { const o = new Float32Array(S.length); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0, m = -1; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const d = S[clamp(y + j, 0, N - 1) * N + clamp(x + i, 0, N - 1)]; s += d; m = Math.max(m, d); } o[y * N + x] = f ? m : s / 9; } return o; };
  let S = pass(D, 1); for (let i = 0; i < 3; i++) S = pass(S, 0);
  const depth = (x, y) => { const a = clamp(gx(x), 0, N - 1.001), b = clamp(gy(y), 0, N - 1.001), i = a | 0, j = b | 0, u = a - i, w = b - j, at = (p, q) => S[(j + q) * N + i + p]; return lerp(lerp(at(0, 0), at(1, 0), u), lerp(at(0, 1), at(1, 1), u), w); };
  const R = 40, C = 20, cy = -0.02, pos = [], uv = [], tri = [];
  for (let c = 0; c <= C + 1; c++) for (let r = 0; r < R; r++) {
    const a = r / R * Math.PI * 2, t = Math.min(1, c / C), s = Math.sin(a), co = Math.cos(a);
    // an oval that narrows to the chin
    const hw = 0.072 * (1 - 0.35 * Math.max(0, -s) ** 1.5), hh = s > 0 ? 0.108 : 0.108;
    const lx = co * hw * t, ly = cy + s * hh * t, x = lx * k, y = ey + ly * k;
    const eye = Math.exp(-(((Math.abs(lx) - 0.032) / 0.017) ** 2 + (ly / 0.01) ** 2)), brow = Math.exp(-(((Math.abs(lx) - 0.033) / 0.022) ** 2 + ((ly - 0.02) / 0.008) ** 2));
    pos.push(x, y, depth(x, y) + (0.009 - 0.005 * eye + 0.004 * brow - 0.005 * t ** 6 - (c > C ? 0.03 : 0)) * k);
    uv.push(Math.round((lx / 0.4 + 0.5) * 65535), Math.round((ly / 0.4 + 0.5) * 65535));
    if (c <= C) { const p = c * R + r, q = c * R + (r + 1) % R; tri.push(p, p + R, q + R, p, q + R, q); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(tri); g.computeVertexNormals();
  const n = g.attributes.normal.array, nrm = new Int8Array(n.length);
  for (let i = 0; i < n.length; i++) nrm[i] = Math.round((i < R * 3 ? (i % 3 === 2 ? 1 : 0) : n[i]) * 127);
  return (pk.mask = { pos, nrm, uv, tri, bone: pk.bones.indexOf('head') });
}

export function loadFrame(f) {
  return once('frame:' + f, async () => {
    const [pk, map] = await Promise.all([pack(`cast/${f}.bin`), tex(`cast/${f}.webp`, { repeat: false, flip: false }), common()]);
    const idx = new Int32Array(pk.v.kind.length).fill(-1); pk.v.emask.forEach((m, i) => { idx[m] = i; });
    return { pk, map, idx };
  });
}

// spec: { f, wear, hair, x: [extras], skin, hc, a, b, c, leather, metal, shape: {elf: 1}, bulk, as: {kind: kind} }
export function assemble(spec) {
  const key = JSON.stringify(spec);
  return once(key, async () => {
    const { pk, map, idx } = await loadFrame(spec.f || 'fb'), v = pk.v;
    const wear = [].concat(spec.wear || 'tunic'), x = spec.x || [];
    const parts = [...wear, ...x];
    const beast = x.some(p => HEADS.test(p)) || wear.includes('stonebody') || wear.includes('bones');
    if (!beast) {
      parts.push('head', 'eyes');
      if (spec.hair) parts.push('scalp', 'h_' + spec.hair);
      if (!wear.some(w => /body$/.test(w))) {
        const bare = BARE[wear[0]] ?? '';
        parts.push('hands'); if (wear[0] !== 'plate' && wear[0] !== 'mail') parts.push('neckskin'); if (bare.includes('f')) parts.push('forearms'); if (bare.includes('u')) parts.push('upperarms'); if (bare.includes('c')) parts.push('chestskin');
      }
    } else if (!wear.some(w => /body$|^bones$/.test(w)) && !spec.noHands) parts.push('hands');
    const masked = !beast && !!spec.visor, M = masked ? fitMask(pk) : null;
    const use = parts.filter(p => pk.parts[p] && !(masked && (p === 'mask' || p === 'eyes')));
    let n = M ? M.pos.length / 3 : 0, nt = M ? M.tri.length : 0; for (const p of use) { n += pk.parts[p][3]; nt += pk.parts[p][1]; }
    const o = { pos: new Float32Array(n * 3), nrm: new Int8Array(n * 3), uv: new Uint16Array(n * 2), si: new Uint8Array(n * 4), sw: new Uint8Array(n * 4), col: new Uint8Array(n * 4), kind: new Uint8Array(n), rgb: new Float32Array(n * 3), tri: new Uint32Array(nt) };
    const dye = SLOTS.map(s => {
      if (s === 'none') return [1, 1, 1];
      const c = new THREE.Color((s === 'hair' ? spec.hc : spec[s]) ?? DEFAULTS[s] ?? '#ffffff');
      if (s === 'skin') return [c.r / SKINREF[0], c.g / SKINREF[1], c.b / SKINREF[2]];
      // dyes in this world are a little muted
      const l = c.r * 0.3 + c.g * 0.6 + c.b * 0.1, m = s === 'hair' ? 0.35 : s === 'metal' ? 0 : 0.18, g = s === 'hair' ? 0.8 : 0.92;
      return [c.r, c.g, c.b].map(q => (q + (l - q) * m) * g);
    });
    const coils = x.includes('coils'), hipY = pk.v.joints[1];
    const legB = new Set(pk.bones.map((b, i) => (/thigh|shin|foot|toe/.test(b) ? i : -1)));
    const shapes = Object.entries(spec.shape || {}).filter(([k, w]) => w && v['e.s_' + k]).map(([k, w]) => [v['e.s_' + k], w]);
    const morph = beast ? null : EXPR.map(() => new Float32Array(n * 3));
    const bulk = spec.bulk || 0;
    let ov = 0, oi = 0;
    for (const p of use) {
      const [t0, tc, v0, vc] = pk.parts[p], over = spec.over?.[p];
      const od = over ? new THREE.Color(over) : null;
      for (const [k, w] of [['pos', 3], ['nrm', 3], ['uv', 2], ['si', 4], ['sw', 4], ['col', 4], ['kind', 1]]) o[k].set(v[k].subarray(v0 * w, (v0 + vc) * w), ov * w);
      for (let i = 0; i < vc; i++) {
        const s = v0 + i, d = ov + i, slot = v.slot[s]; let kind = v.kind[s];
        const woven = kind > 31;
        if (spec.as && spec.as[kind & 31] !== undefined) kind = spec.as[kind & 31] + (woven ? 64 : 0);
        o.kind[d] = kind & 63;
        let g = od && slot ? [od.r, od.g, od.b] : dye[slot];
        let k = 1;
        if (slot === 1) { if (woven) g = od ? g : [g[0] * SKINREF[0], g[1] * SKINREF[1], g[2] * SKINREF[2]]; }
        else if (slot > 1 && !woven) k = 1 / GREY;
        if (masked && p === 'head' && (x.includes('hoodup') || (v.pos[s * 3 + 2] > pk.eye[2] - 0.03 && Math.abs(v.pos[s * 3]) < 0.07 && v.pos[s * 3 + 1] > pk.eye[1] - 0.125 && v.pos[s * 3 + 1] < pk.eye[1] + 0.07))) k = 0.12; // the face behind a mask stays in shadow
        for (let c = 0; c < 3; c++) o.rgb[d * 3 + c] = lin[v.col[s * 4 + c]] * g[c] * k;
        const e = idx[s];
        if (e >= 0) {
          for (const [sh, w] of shapes) for (let c = 0; c < 3; c++) o.pos[d * 3 + c] += sh[e * 3 + c] * w;
          if (morph && !masked) for (let m = 0; m < 5; m++) { const sh = v['e.' + EXPR[m]]; for (let c = 0; c < 3; c++) morph[m][d * 3 + c] = sh[e * 3 + c]; }
        }
        if (bulk && (kind & 31) !== 0 && (kind & 31) !== 3 && p !== 'eyes' && !p.startsWith('h_') && p !== 'scalp' && !HEADS.test(p)) for (let c = 0; c < 3; c++) o.pos[d * 3 + c] += v.nrm[s * 3 + c] / 127 * bulk;
      }
      for (let i = 0; i < tc; i += 3) {
        const a = v.tri[t0 + i];
        if (coils && p !== 'coils' && (legB.has(v.si[a * 4]) || (v.pos[a * 3 + 1] < hipY - 0.12 && Math.abs(v.pos[a * 3]) < 0.5 && !/cape|tatters|wings/.test(p)))) continue;
        o.tri[oi++] = a - v0 + ov; o.tri[oi++] = v.tri[t0 + i + 1] - v0 + ov; o.tri[oi++] = v.tri[t0 + i + 2] - v0 + ov;
      }
      ov += vc;
    }
    if (M) {
      const c = new THREE.Color(spec.visor), m = M.pos.length / 3;
      o.pos.set(M.pos, ov * 3); o.nrm.set(M.nrm, ov * 3); o.uv.set(M.uv, ov * 2);
      for (let i = ov; i < ov + m; i++) { o.si[i * 4] = M.bone; o.sw[i * 4] = 255; o.col[i * 4 + 3] = 255; o.kind[i] = 20; o.rgb.set([c.r, c.g, c.b], i * 3); }
      for (const t of M.tri) o.tri[oi++] = t + ov;
    }
    o.tri = o.tri.slice(0, oi); o.morph = morph;
    return finish(key, pk, map, o, { coils, rig: 'human' });
  });
}
// Fur is a stack of shells over the body, each cut to thinner strands.
let strandTex = null;
function strands() {
  if (strandTex) return strandTex;
  const N = 128, d = new Uint8Array(N * N * 4); let s = 99; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const C = 32, cell = Float32Array.from({ length: C * C * 3 }, r);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const fx = x / N * C, fy = y / N * C; let best = 0, tint = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = Math.floor(fx) + i, cy = Math.floor(fy) + j, k = (((cy + C) % C) * C + ((cx + C) % C)) * 3;
      const dist = Math.hypot(fx - cx - cell[k], fy - cy - cell[k + 1]), h = (0.45 + 0.55 * cell[k + 2]) * Math.max(0, 1 - dist * dist * 0.9);
      if (h > best) { best = h; tint = cell[k + 2]; }
    }
    d.set([best * 255, tint * 255, 0, 255], (y * N + x) * 4);
  }
  const t = strandTex = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
function coatGeometry(g, v, solid) {
  const shells = settings.detail ? 12 : 5, map = new Map(), tri = [];
  for (let i = 0; i < solid.length; i += 3) {
    const a = solid[i], b = solid[i + 1], c = solid[i + 2];
    if (v.kind[a] !== 11 || Math.max(v.uv[a * 2], v.uv[b * 2], v.uv[c * 2]) < 3000) continue;
    for (const k of [a, b, c]) { let j = map.get(k); if (j === undefined) map.set(k, j = map.size); tri.push(j); }
  }
  const n = map.size, out = new THREE.BufferGeometry(), src = [...map.keys()];
  for (const [name, at] of Object.entries(g.attributes)) {
    if (name === 'uv') continue;
    const w = at.itemSize, arr = new at.array.constructor(n * w * shells);
    src.forEach((k, j) => arr.set(at.array.subarray(k * w, k * w + w), j * w));
    for (let l = 1; l < shells; l++) arr.copyWithin(l * n * w, 0, n * w);
    out.setAttribute(name, new THREE.BufferAttribute(arr, w, at.normalized));
  }
  const sh = new Float32Array(n * shells * 3), idx = new Uint32Array(tri.length * shells);
  for (let l = 0; l < shells; l++) {
    src.forEach((k, j) => { sh[(l * n + j) * 3] = (l + 1) / shells; sh[(l * n + j) * 3 + 1] = v.uv[k * 2] / 65535; sh[(l * n + j) * 3 + 2] = 1 / shells; });
    for (let i = 0; i < tri.length; i++) idx[l * tri.length + i] = tri[i] + l * n;
  }
  out.setAttribute('shell', new THREE.BufferAttribute(sh, 3)); out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

function skin(def, u, cut, coat) {
  const mat = new THREE.MeshStandardMaterial({ map: coat ? null : def.map, vertexColors: true, roughness: 1, metalness: 1 });
  if (cut) { mat.alphaTest = 0.4; mat.side = THREE.DoubleSide; }
  const det = !!detailT && !coat, plumed = !!def.plumed && cut;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, u, { uRim: look.rim, uFill: look.fill, uNoise: { value: noiseTexture() } });
    if (det) Object.assign(sh.uniforms, { tDet: { value: detailT }, tScale: { value: scaleT } });
    if (coat) Object.assign(sh.uniforms, { uCoat: { value: new THREE.Vector3(...def.fur) }, tStrand: { value: strands() } });
    const CH = coat ? '\nattribute vec3 shell; uniform vec3 uCoat; varying vec3 vShell; uniform vec4 uFx;' : '';
    const CV = coat ? `vShell = shell;
      float cl = uCoat.x * shell.y * shell.x * (.7 + .6*texture2D(uNoise, position.xy*.9+position.z*.6).g);
      transformed += normal * cl; transformed.y -= cl * shell.x * uCoat.z;
      transformed.x += sin(uFx.w*1.7 + position.y*4.) * cl * shell.x * .12;` : '';
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rm; varying vec3 vRM; varying vec3 vRest; varying vec3 vRN; varying float vAO; varying vec3 vW; uniform sampler2D uNoise;' + CH + (plumed ? 'varying vec2 vSheet;' : ''))
      .replace('#include <color_vertex>', '#include <color_vertex>\nvAO = vColor.a; vColor.a = 1.;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM = rm; vRest = position; vRN = normal; vW = position;' + CV + (plumed ? 'vSheet = uv;' : ''));
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `${FHEAD}
      ${coat ? 'uniform vec3 uCoat; uniform sampler2D tStrand; varying vec3 vShell;' : ''}
      ${det ? 'uniform sampler2D tDet, tScale;' : ''}${plumed ? 'varying vec2 vSheet;' : ''}
      varying vec3 vRM; varying vec3 vRest; varying vec3 vRN; uniform vec4 uFx; uniform vec4 uFx2; uniform vec3 uRim; uniform vec3 uFill; uniform vec3 uTint; uniform vec3 uAura;
      bool K(float k){ return abs(mod(vRM.z, 32.)-k)<.5; }
      // bump from a height sampled in rest space, so detail stays put on moving limbs
      vec3 bumpN(vec3 n, float h, float k){ vec3 P = -vViewPosition; vec3 dx = dFdx(P), dy = dFdy(P); vec3 r1 = cross(dy, n), r2 = cross(n, dx);
        float d = dot(dx, r1); vec3 g = sign(d) * (dFdx(h)*r1 + dFdy(h)*r2); vec3 o = abs(d)*n - g*k; return dot(o, o) > 1e-20 ? normalize(o) : n; }`)
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + DIRECT)
      .replace('#include <map_fragment>', `${def.map ? 'if (!K(20.)) {' : ''}
        #include <map_fragment>
        ${def.map ? '}' : ''}
        float nz = texture2D(uNoise, vRest.xy*1.3+vRest.z*.7).r;
        if (uFx2.y > 0. && nz < uFx2.y*1.1-.05) discard; // dissolving
        vec3 an = abs(vRN); vec2 q = an.x > an.z && an.x > an.y ? vRest.zy : an.y > an.z ? vRest.xz : vRest.xy;
        float bh = 0., bk = 0., rgh = 0.;
        ${coat ? `{ vec2 cq = q * uCoat.y / 32.;
          vec2 st = texture2D(tStrand, cq).rg; float clump = texture2D(uNoise, cq*.21).g;
          float px = length(fwidth(cq))*32.; // far away, keep an even coat
          float hgt = mix(st.r*(.55+.9*clump), .75, smoothstep(1.5, 5., px)*.7);
          if (hgt < vShell.x*.95 || vShell.y < .08) discard;
          diffuseColor.rgb *= mix(.6, 1.2, vShell.x) * (.8+.4*st.g) * (.8+.4*clump); }` : `if (K(11.)) { bh = texture2D(uNoise, vec2(q.x*9., q.y*2.5)).g; bk = .004; diffuseColor.rgb *= ${def.fur ? '.6' : '.7'}+.4*bh; }`}
        if (vRM.z > 31.) { // plain cloth: folds and a fine weave
          float fold = texture2D(uNoise, vec2(q.x*2.2, q.y*.35)).r*.6 + texture2D(uNoise, vec2(q.x*5.+q.y*1.5, q.y*1.2)).g*.4;
          diffuseColor.rgb *= .74 + .5*fold; bh = fold; bk = .012;
          ${det ? 'float wv = texture2D(tDet, q*(K(6.) ? 3. : 5.)).r; bh += wv*.25; diffuseColor.rgb *= .9+.2*wv;' : ''}
        }
        ${det ? `
        if (K(15.)) { float s = texture2D(tScale, q*${(def.grain || 5).toFixed(1)}).b; bh = s; bk = ${(0.03 / (def.grain || 5)).toFixed(4)}; diffuseColor.rgb *= .62+.5*s; rgh = (.5-s)*.3; }
        else if (K(17.)) { float s = texture2D(tDet, q*7.).g; bh = s; bk = .003; diffuseColor.rgb *= .35+.9*s; rgh = (.5-s)*.4; }
        else if (K(16.) || K(14.)) { float s = texture2D(tDet, q*${((def.grain || 5) * 0.8).toFixed(1)}).b; bh = s; bk = ${(0.012 / (def.grain || 5)).toFixed(4)}; diffuseColor.rgb *= .82+.3*s; rgh = (s-.5)*.3; }
        else if (K(12.) || K(18.)) { float s = texture2D(uNoise, q*3.).b*.6+texture2D(uGrime, q*1.5).b*.4; bh = s; bk = .01; diffuseColor.rgb *= .75+.45*s; }
        else if (K(7.)) { vec3 g = texture2D(uGrime, q*2.5).rgb; rgh = (g.r-.5)*.35 + g.g*.3; diffuseColor.rgb *= .85+.3*g.r; bh = g.r; bk = .002; }
        else if (K(0.)) { rgh = (texture2D(uNoise, q*6.).g-.5)*.2; }` : `if (K(12.) || K(15.)) diffuseColor.rgb *= .85+.3*texture2D(uNoise, q*3.).r;`}
        ${def.map ? `float hole = 0.;
        if (K(20.)) { // a cast mask: almond eyes, a closed mouth, an engraved brow and rim
          vec2 m = (vMapUv - .5) * .4, e = vec2(abs(m.x) - .032, m.y); e.y -= e.x * .18;
          float eye = length(e / vec2(.016, .0068 * (1. - .5 * abs(e.x) / .016 + .2)));
          float lip = length((m - vec2(0., -.068)) / vec2(.02, .0022));
          hole = 1. - smoothstep(.85, 1.05, min(eye, lip));
          float line = (1. - smoothstep(0., .35, abs(eye - 1.5))) + (1. - smoothstep(0., .0012, abs(abs(m.x) - (.004 + max(m.y - .02, 0.) * .25)))) * step(.02, m.y) * step(m.y, .06);
          float gem = 1. - smoothstep(.004, .0055, abs(m.x) + abs(m.y - .035) * .6);
          diffuseColor.rgb *= 1. - .45 * saturate(line);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.9, .6, .2), gem);
          rgh = (texture2D(uNoise, m * 6.).g - .5) * .15 + hole; bh = -saturate(line) - hole; bk = .0008;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.004), hole);
        }` : ''}
        ${plumed ? `if (K(${FEATHER}.)) { // a feather: pale shaft, slanting barbs, a darker tip
          float x = abs(vSheet.x * 2. - 1.), t = vSheet.y, s = vRest.x * 3.1 + vRest.z * 1.7;
          float ph = t * 16. - x * 3.5, far = saturate(fwidth(ph) * 1.5);
          float barb = mix(.5 + .5 * sin(ph * 6.2832), .5, far), split = texture2D(uNoise, vec2(ph * .05, s)).g;
          float shaft = 1. - smoothstep(.03, .1 + fwidth(x), x);
          float edge = 1. - x - (split - .5) * .5 * t - .25 * smoothstep(.7, 1., t) * barb;
          if (edge < .04 && far < .9) discard;
          diffuseColor.rgb *= (.8 + .4 * barb) * (.85 + .3 * split) * (1. - .35 * smoothstep(.75, .98, t)) * (.85 + .15 * (1. - x));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.6 + .03, shaft * (1. - t * .6));
          bh = barb * .5 + shaft; bk = .002; rgh = (barb - .5) * .2; gSSS = .5; gSSSCol = vec3(1., .9, .8);
        } else if (K(${MEMBRANE}.)) { // skin stretched between the fingers of a wing
          float u = vSheet.x * 4., t = vSheet.y, f = abs(fract(u) - .5) * 2.;
          vec2 m = vec2(u * .35, t * .3);
          float a = texture2D(uNoise, m).r, b = texture2D(uNoise, vec2(u * 1.2, t * .5) + .3).g;
          float vein = (1. - smoothstep(0., .03, abs(texture2D(uNoise, vec2(u * .5, t * .22) + .6).b - .5))) * smoothstep(.15, .5, t);
          float rib = smoothstep(.75, 1., f), fold = mix(.5 + .5 * sin(u * 50. + a * 6.), .5, saturate(fwidth(u) * 30.));
          diffuseColor.rgb *= (.65 + .7 * a) * (.85 + .3 * b) * (.9 + .15 * fold) * (1. - .4 * vein) * (1. - .35 * rib) * (1. - .4 * smoothstep(.85, 1., t));
          ${det ? 'float pore = texture2D(tDet, m * 8.).b; diffuseColor.rgb *= .85 + .25 * pore;' : 'float pore = .5;'}
          bh = a + fold * .3 - vein * .5 + pore * .3; bk = ${(0.012 / (def.grain || 5)).toFixed(4)}; rgh = (b - .5) * .3;
          gSSS = .9 * (1. - rib); gSSSCol = vec3(1., .6, .4);
        }` : ''}
        if (!K(0.) && !K(3.)) diffuseColor.rgb *= uTint;
        if (K(0.)) { diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(.8,.95,.8)+.02, uFx.y*.7); gSSS = .9; gSSSCol = vec3(1.,.45,.3); }
        if (K(14.)) { gSSS = 1.2; gSSSCol = vec3(1.,.35,.3); }
        if (K(13.) || K(19.)) { gSSS = .7; gSSSCol = vec3(1.,.7,.55); }
        if (K(15.) || K(4.)) gSSS = .15;
        if (K(3.)) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.3,1.,.4), uFx.y);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vRM.x + rgh - uWet*.2, .05, 1.);')
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = vRM.y${def.map ? ' * (1. - hole)' : ''};`)
      .replace('#include <normal_fragment_maps>', `${det ? 'vec3 bn = bumpN(normal, bh*bk, 1.); if (bk > 0.) normal = bn;' : ''} gGeoN = nonPerturbedNormal; gRim = 0.;`)
      .replace('#include <lights_fragment_begin>', LIGHTS)
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= vAO; reflectedLight.indirectSpecular *= vAO; reflectedLight.directDiffuse *= mix(1., vAO, .4);
        ${INDIRECT}`)
      .replace('#include <opaque_fragment>', `{
        float nv = saturate(dot(normal, normalize(vViewPosition)));
        outgoingLight += diffuseColor.rgb * uFill * (.4 + .6*nv) * (1.-metalnessFactor*.7) * vAO;
        outgoingLight += uRim * pow(1.-nv, 3.) * (.5 + .5*normal.y) * ${coat ? '(.4 + vShell.x*1.4)' : '(K(11.) ? 1.2 : 1.)'};
        if (K(5.)) outgoingLight = diffuseColor.rgb * (2.5 + 2.*uFx2.z);
        if (K(3.)) outgoingLight += vec3(.3,1.2,.4)*uFx.y*1.5;
        ${def.map ? 'if (K(20.)) outgoingLight += diffuseColor.rgb * (uFill * 1.5 + .04) * (.5 + .5 * normal.y);' : ''}
        if (K(10.)) outgoingLight += vec3(.5,.6,.8)*(.15+.5*pow(1.-nv,2.));
        outgoingLight += uAura * uFx.z * (.25 + 2.*pow(1.-nv, 2.)) * (.7+.6*nz);
        if (uFx.x > 0.) { // spectral
          float sh = .6+.4*sin(vRest.y*40.-uFx.w*5.+nz*8.);
          outgoingLight = mix(outgoingLight, uAura*(.15+1.8*pow(1.-nv,2.)+dot(diffuseColor.rgb,vec3(.33))*2.)*sh, uFx.x);
        }
        if (uFx2.y > 0.) outgoingLight += uAura*4.*(1.-smoothstep(0.,.12,nz-(uFx2.y*1.1-.05)));
        outgoingLight += vec3(1.,.85,.75)*uFx2.x;
        if (!(outgoingLight.r >= 0. && outgoingLight.g >= 0. && outgoingLight.b >= 0.)) outgoingLight = diffuseColor.rgb * uFill;
      }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'cast' + (def.map ? 'm' : '') + (det ? 'w' + (def.grain || 5) : '') + (cut ? (plumed ? 'p' : 'c') : coat ? 'f' : def.fur ? 'u' : '');
  return mat;
}

const TMP = new Pose(), TMP2 = new Pose(), Q = [0, 0, 0, 1];
const rot = (P, b, x, y, z, a) => { if (a) P.post(b, qaxis(x, y, z, a, Q)); };
const GAIT = { walk: 1.45, jog: 3.6, run: 6.2 }; // hip heights per second
const FACE = { smile: 2, worry: 3, frown: 4 };

export class Figure {
  // o: { scale, width, tint, ghost, aura, idle, walk, guard, grip }
  constructor(def, o = {}) {
    this.def = def; this.o = o;
    this.u = { uFx: { value: new THREE.Vector4(o.ghost || 0, 0, 0, 0) }, uFx2: { value: new THREE.Vector4() }, uTint: { value: new THREE.Color(o.tint ?? 0xffffff) }, uAura: { value: new THREE.Color(o.aura ?? 0x9ab8ff) } };
    const J = def.J;
    this.bones = def.bones.map((n, i) => {
      const b = new THREE.Bone(), p = def.par[i]; b.name = n;
      b.position.set(J[i * 3] - (p < 0 ? 0 : J[p * 3]), J[i * 3 + 1] - (p < 0 ? 0 : J[p * 3 + 1]), J[i * 3 + 2] - (p < 0 ? 0 : J[p * 3 + 2]));
      return b;
    });
    this.bones.forEach((b, i) => { if (def.par[i] >= 0) this.bones[def.par[i]].add(b); });
    this.mats = [skin(def, this.u, false)]; if (def.cut) this.mats.push(skin(def, this.u, true));
    const mesh = this.mesh = new THREE.SkinnedMesh(def.g, def.cut ? this.mats : this.mats[0]);
    mesh.add(this.bones[0]); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(this.bones));
    if (!def.g.boundingSphere) def.g.computeBoundingSphere();
    mesh.boundingSphere = new THREE.Sphere(def.g.boundingSphere.center.clone(), def.g.boundingSphere.radius * 1.6 + 0.5);
    mesh.castShadow = !o.ghost && o.shadow !== false; mesh.receiveShadow = false;
    if (def.coat) {
      const cm = skin(def, this.u, false, true); this.mats.push(cm);
      const c = this.coat = new THREE.SkinnedMesh(def.coat, cm); c.bind(mesh.skeleton, mesh.bindMatrix); c.frustumCulled = false; mesh.add(c);
    }
    this.root = new THREE.Group(); this.root.add(mesh);
    if (o.auraK) this.u.uFx.value.z = o.auraK;
    this.scale = o.scale || 1; const w = o.width || 1;
    mesh.scale.set(this.scale * w, this.scale, this.scale * w);
    this.height = def.height * this.scale; this.eyeH = def.eye[1] * this.scale; this.hip = J[1];
    this.t = o.seed ?? Math.random() * 10; this.phase = this.t % 1; this.sp = 0; this.move = 0; this.talkW = 0; this.lookA = 0; this.lookP = 0;
    this.state = ''; this.stateT = 0; this.fade = 1; this.fadeT = 0.3; this.init = false; this.blink = 2; this.face = [0, 0, 0, 0, 0]; this.mouth = 0; this.oneShot = null;
    if (def.rig === 'human') {
      this.cur = new Pose(); this.from = new Pose(); this.tgt = new Pose();
      this.map = TRACKS.map(n => this.bones[def.bi[n]]);
      for (const [S, sg] of [['L', 1], ['R', -1]]) {
        const z = (n, a) => this.bone(n + S).quaternion.setFromAxisAngle(Z, -a * sg);
        const c = o.grip?.includes(S) ? 2.6 : 1;
        z('fingers', 0.45 * c); z('fingers2', 0.55 * c); z('index', 0.35 * c); z('index2', 0.45 * c);
        this.bone('thumb' + S).quaternion.setFromEuler(new THREE.Euler(0.15, 0.25 * sg, 0));
      }
    }
  }
  bone(n) { return this.bones[this.def.bi[n]]; }
  set ghost(v) { this.u.uFx.value.x = v; }
  set taken(v) { this.u.uFx.value.y = v; }
  set aura(v) { this.u.uFx.value.z = v; }
  set dissolve(v) { this.u.uFx2.value.y = v; }
  set pulse(v) { this.u.uFx2.value.z = v; }
  set flash(v) { this.u.uFx2.value.x = v; }
  // Plays a one-off action and returns its length in seconds.
  act(clip, rate = 1, from = 0, len = 99) {
    if (this.def.rig !== 'human') { this.oneShot = { clip, t: 0, rate }; return 0.7 / rate; }
    if (!lib.clips[clip]) clip = 'slash';
    this.oneShot = { clip, t: from, rate, end: Math.min(clipLength(clip), from + len), id: Math.random() }; return (this.oneShot.end - from) / rate;
  }
  hold(obj, bone = 'handR') { const b = this.bone(bone); if (b && obj) b.add(obj); return obj; }
  // Where breath leaves a beast.
  mawPos(out) { const m = this.def.maw; return m ? this.bone('head').localToWorld(out.set(m[0], this.bone('jaw').position.y + m[1], this.bone('jaw').position.z + m[2] * 0.85)) : null; }
  headPos(out) { const b = this.bone('head') || this.bones[0]; return b.getWorldPosition(out); }

  // s: { speed, pose, talk, mouth, face, look, lookUp, fly, bank }
  update(dt, s) {
    this.t += dt; this.u.uFx.value.w = this.t;
    if (this.u.uFx2.value.x > 0) this.u.uFx2.value.x = Math.max(0, this.u.uFx2.value.x - dt * 5);
    const sp = s.speed || 0;
    this.sp = this.init ? damp(this.sp, sp, 12, dt) : sp;
    const mv = clamp((sp - 0.1) / 0.5, 0, 1);
    this.move = this.init ? damp(this.move, mv, 12, dt) : mv;
    this.talkW = damp(this.talkW, s.talk ? 1 : 0, 4, dt);
    this.lookA = damp(this.lookA, clamp(s.look || 0, -1.1, 1.1), 5, dt);
    this.lookP = damp(this.lookP, clamp(s.lookUp || 0, -0.5, 0.5), 5, dt);
    this[this.def.rig](dt, s);
    this.init = true;
  }

  human(dt, s) {
    const P = this.tgt, L = this.hip, taken = false;
    let pose = s.pose || 'idle'; if (this.move > 0.5 && !HELD.has(pose)) pose = 'idle';
    if (pose === 'guard') pose = this.o.guard || 'guard';
    if (pose === 'dead') this.oneShot = null;
    let key = pose, lift = 0;
    if (this.oneShot) { this.oneShot.t += dt * this.oneShot.rate; if (this.oneShot.t > this.oneShot.end) this.oneShot = null; else key = '!' + this.oneShot.id; }
    if (key !== this.state) { if (this.init) { this.from.copy(this.cur); this.fade = 0; this.fadeT = this.oneShot ? 0.1 : 0.35; } else this.fade = 1; this.state = key; this.stateT = 0; }
    this.stateT += dt;
    if (this.oneShot) lib.sample(this.oneShot.clip, this.oneShot.t, P);
    else if (pose === 'idle') {
      lib.sample(this.o.idle || 'idle', this.t, P);
      if (this.talkW > 0.01 && !taken) P.blend(lib.sample('talk', this.t, TMP), this.talkW * 0.8, SPARE[this.o.spare]);
      if (this.move > 0.01) {
        const v = this.sp / (L * this.scale), walk = this.o.walk || 'walk';
        const k = clamp((v - 2.0) / 1.4, 0, 1), k2 = clamp((v - 4.2) / 1.8, 0, 1);
        const a = lib.clips[walk], b = lib.clips[k2 > 0 ? 'run' : 'jog'];
        const stride = lerp(GAIT.walk * a.dur, lerp(GAIT.jog * lib.clips.jog.dur, GAIT.run * lib.clips.run.dur, k2), k);
        this.phase += dt * clamp(v, 0.8, 8) / stride;
        lib.sample(walk, this.phase * a.dur, TMP);
        if (k > 0.01 && !this.o.walk) { lib.sample('jog', this.phase * lib.clips.jog.dur, TMP2); if (k2 > 0.01) TMP2.blend(lib.sample('run', this.phase * b.dur, TMP3), k2); TMP.blend(TMP2, k); }
        P.blend(TMP, this.move);
        rot(P, 'spine', 1, 0, 0, clamp((s.speed - this.sp) * 0.05, -0.08, 0.12));
      }
    } else if (pose === 'dead') {
      lib.sample('fall', this.init && this.wasAlive ? this.stateT * 1.3 : 99, P);
    } else if (pose === 'sit') {
      lib.sample('sit', this.t, P); if (this.talkW > 0.01 && !taken) P.blend(lib.sample('sittalk', this.t, TMP), this.talkW * (this.o.still ? 0.25 : 0.8));
      P.root[2] += 0.36; lift = (s.seat ?? 0.46) / this.scale - 0.59 * L + 0.08 * L;
    } else if (POSES[pose]) {
      P.copy(POSES[pose]);
      const br = Math.sin(this.t * 1.6);
      rot(P, 'chest', 1, 0, 0, br * 0.02);
      if (pose === 'lie') lift = (s.seat || 0) / this.scale;
      if (pose === 'float') { P.root[1] += Math.sin(this.t * 1.2) * 0.06; rot(P, 'upperArmL', 0, 0, 1, br * 0.08); rot(P, 'upperArmR', 0, 0, 1, -br * 0.08); }
      if (pose === 'cheer') { rot(P, 'upperArmL', 0, 0, 1, Math.sin(this.t * 8) * 0.15); rot(P, 'upperArmR', 0, 0, 1, -Math.sin(this.t * 8) * 0.15); }
      if (pose === 'bounce') rot(P, 'foreArmR', 0, 0, 1, (s.beat || 0) * 0.7);
      if (pose === 'pull') { const k = Math.sin(this.t * 5) * 0.12; rot(P, 'upperArmL', 1, 0, 0, k); rot(P, 'upperArmR', 1, 0, 0, k); rot(P, 'spine', 1, 0, 0, k * 0.4); }
      if (pose === 'scale') { P.blend(POSES.scale2, 0.5 + 0.5 * Math.sin((s.beat ?? this.t) * 3)); }
      if (pose === 'balance') { rot(P, 'spine', 0, 0, 1, -(s.lean || 0) * 0.5); rot(P, 'upperArmL', 0, 0, 1, (s.lean || 0) * 0.6); rot(P, 'upperArmR', 0, 0, 1, (s.lean || 0) * 0.6); }
      if (pose === 'soar') { rot(P, 'upperArmL', 0, 0, 1, br * 0.12); rot(P, 'upperArmR', 0, 0, 1, -br * 0.12); }
      if (pose === 'brace') rot(P, 'chest', 0, 1, 0, Math.sin(this.t * 9) * 0.03);
      if (pose === 'tend') rot(P, 'foreArmR', 1, 0, 0, Math.sin(this.t * 4) * 0.15);
      if (UPPER_ONLY.has(pose)) { lib.sample('idle', this.t, TMP); TMP.blend(P, 1, UPPER); P.copy(TMP); }
    } else lib.sample(pose, this.t, P);
    if (pose !== 'dead') this.wasAlive = true;
    if (pose !== 'lie' && pose !== 'dead' && !this.oneShot) {
      rot(P, 'neck', 0, 1, 0, this.lookA * 0.4); rot(P, 'head', 0, 1, 0, this.lookA * 0.6);
      rot(P, 'head', 1, 0, 0, -this.lookP + (s.talk ? Math.sin(this.t * 5) * 0.03 * (s.mouth || 0.3) : 0));
    }
    this.fade = this.init ? Math.min(1, this.fade + dt / this.fadeT) : 1;
    this.cur.copy(P); if (this.fade < 1) this.cur.blend(this.from, 1 - smooth(this.fade));
    this.lift = this.init ? damp(this.lift, lift, 10, dt) : lift;
    const q = this.cur.q, r = this.cur.root;
    for (let i = 0; i < this.map.length; i++) this.map[i].quaternion.set(q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]);
    if (this.def.coils) { // serpent bodies glide; the trunk sways above them
      const sw = Math.sin(this.t * 1.5) * 0.06 + Math.sin(this.phase * 6.283) * 0.12 * this.move;
      this.bones[0].quaternion.slerp(IDQ, 0.7); this.bones[0].rotateZ(sw);
      this.bones[0].position.set(0, L - (pose === 'dead' ? 0.5 * L * Math.min(1, this.stateT) : 0), this.def.J[2]);
      if (pose === 'dead') this.bones[0].rotateX(1.1 * Math.min(1, this.stateT * 1.5));
    } else this.bones[0].position.set(r[0] * L, r[1] * L + this.lift, r[2] * L + this.def.J[2]);
    if (this.def.expr) {
      this.blink -= dt; if (this.blink < -0.14) this.blink = 2 + Math.random() * 3.5;
      const want = FACE[s.face], inf = this.mesh.morphTargetInfluences;
      this.mouth = damp(this.mouth, s.talk ? (s.mouth ?? (0.5 + 0.5 * Math.sin(this.t * 17) * Math.sin(this.t * 7.3))) : 0, 25, dt);
      inf[0] = this.blink < 0 || pose === 'dead' || (pose === 'lie' && s.asleep) ? 1 : 0;
      inf[1] = clamp(this.mouth, 0, 1) * 0.8;
      for (let i = 2; i < 5; i++) inf[i] = this.face[i] = damp(this.face[i], i === want ? 0.8 : 0, 6, dt);
    }
  }

  R(n, x = 0, y = 0, z = 0) { const b = this.bone(n); if (b) b.rotation.set(x, y, z); }
  gait(dt, amp, rate) {
    this.phase += dt * this.sp * rate; const m = this.move, p = this.phase * 6.283;
    for (const [l, o, f] of this.bone('FL0') ? LEGS4 : LEGS2) {
      const a = Math.sin(p + o), up = Math.max(0, Math.cos(p + o));
      this.R(l + '0', -a * amp * m); this.R(l + '1', (f ? -0.2 : 0.5) * up * m * amp * 2); this.R(l + '2', (f ? 1.2 : -0.6) * up * m * amp * 2);
    }
    return Math.abs(Math.sin(p)) * m;
  }

  // Shared timing for procedural bodies: a lunge for attacks, a recoil for hits, a slump in death.
  drive(dt, s) {
    let atk = 0, rec = 0;
    if (this.oneShot) {
      const o = this.oneShot; o.t += dt * (o.rate || 1); const f = o.t / 0.7;
      if (f >= 1) this.oneShot = null;
      else if (/hit|knock/.test(o.clip)) rec = Math.sin(Math.min(1, f * 1.6) * Math.PI);
      else atk = f < 0.3 ? -smooth(f / 0.3) * 0.5 : f < 0.5 ? lerp(-0.5, 1, smooth((f - 0.3) / 0.2)) : 1 - smooth((f - 0.5) / 0.5);
    }
    const dead = s.pose === 'dead' || s.pose === 'lie';
    this.deadW = this.init ? damp(this.deadW || 0, dead ? 1 : 0, 6, dt) : dead ? 1 : 0;
    this.jawW = Math.max(Math.max(atk, 0), s.talk ? 0.6 * (s.mouth ?? Math.abs(Math.sin(this.t * 12))) : 0);
    return { atk, rec, dead: this.deadW, H: this.hip, L: this.def.len || this.def.height };
  }
  quad(dt, s) {
    const { atk, rec, dead, H } = this.drive(dt, s), t = this.t, biped = !this.bone('FL0');
    const bob = this.gait(dt, (biped ? 0.6 : 0.45) * (1 - dead), 0.5 / (H * this.scale));
    const b = this.bones[0];
    b.position.set(0, lerp(H + bob * H * 0.04 + Math.sin(t * 1.8) * H * 0.01, H * 0.35, dead), this.def.J[2] + (atk * 0.35 - rec * 0.2) * H);
    this.R('hips', atk * 0.08 - rec * 0.15, 0, dead * 1.4);
    this.R('chest', Math.sin(t * 1.8) * 0.02 + atk * 0.1);
    this.R('neck', atk * 0.3 - rec * 0.3 + dead * 0.3, this.lookA * 0.5 + Math.sin(t * 0.6) * 0.08 * (1 - dead));
    this.R('head', -this.lookP - atk * 0.25 - rec * 0.2, this.lookA * 0.5);
    this.R('jaw', Math.min(1, this.jawW) * 0.4 + dead * 0.15);
    for (let i = 0; i < 5; i++) this.R('tail' + i, 0, Math.sin(t * 1.6 - i * 0.8) * (0.1 + this.move * 0.08) * (1 - dead));
    for (const [S, g] of [['L', 1], ['R', -1]]) {
      this.R('arm' + S, -atk * 0.8 + Math.sin(t * 2 + g) * 0.08);
      if (this.bone('wing0' + S)) {
        const fly = s.fly || this.o.fly ? 1 : 0, fl = t * 5, open = Math.max(fly, Math.max(atk, 0) * 0.8, this.o.spread || 0) * (1 - dead);
        const beat = Math.sin(fl) * (0.15 + fly * 0.5);
        this.R('wing0' + S, 0, g * (1 - open) * 1.2, g * lerp(0.5, beat + 0.2, open)); this.R('wing1' + S, 0, g * (1 - open) * 0.5, g * Math.sin(fl - 0.8) * 0.35 * open - g * (1 - open) * 0.6);
      }
    }
    for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) this.R(`n${i}_${j}`, (j ? atk * 0.25 : atk * 0.3 + dead * 0.9) + Math.sin(t * 1.3 + i + j) * 0.08, Math.sin(t * 0.9 + i * 2 + j) * 0.15);
  }
  // Serpents, worms and fish: a travelling wave down the spine.
  serpent(dt, s) {
    const { atk, rec, dead, H } = this.drive(dt, s), t = this.t, n = this.def.bones.length;
    this.phase += dt * (1.5 + this.move * 4);
    this.bones[0].position.set(0, H * (1 - dead * 0.5) + (this.o.fly ? Math.sin(t * 2) * H * 0.1 : 0), this.def.J[2] + (atk * 0.5 - rec * 0.3) * this.height / this.scale);
    for (let i = 0; i < n; i++) { const b = this.def.bones[i]; if (b[0] === 's') this.R(b, 0, Math.sin(this.phase - i * 0.9) * (0.12 + this.move * 0.15) * (1 - dead * 0.7)); }
    this.R('neck', atk * 0.5 - rec * 0.3 + dead * 1.1 + Math.sin(t * 1.2) * 0.05, this.lookA * 0.6 + Math.sin(t * 0.8) * 0.15);
    this.R('head', -atk * 0.3 - this.lookP, this.lookA * 0.4);
    this.R('jaw', Math.min(1, this.jawW) * 0.45);
    for (const [S, g] of [['L', 1], ['R', -1]]) this.R('wing0' + S, 0, 0, g * Math.sin(t * 6) * 0.5 * (1 - dead));
  }
  // Spiders, crabs and many-legged things.
  crawler(dt, s) {
    const { atk, rec, dead, H } = this.drive(dt, s), t = this.t;
    this.phase += dt * this.sp * 1.2 / (H * this.scale + 0.2);
    this.bones[0].position.set(0, H * (1 - dead * 0.6) + Math.sin(t * 3) * H * 0.03 + Math.max(atk, 0) * H * 0.2, this.def.J[2] + (atk * 0.6 - rec * 0.3) * H);
    this.R('hips', -atk * 0.25 - rec * 0.2, 0, dead * 2.8);
    if (dead > 0.01) this.bones[0].position.y += dead * H * 0.5;
    for (let i = 0; i < 8; i++) {
      const g = i % 2 ? -1 : 1, p = this.phase * 6.283 + (i % 4 < 2 ? 0 : 3.14) * (i < 4 ? 1 : -1) + (i >> 2) * 3.14;
      this.R('leg' + i, 0, Math.sin(p) * 0.35 * this.move + Math.sin(t * 2 + i) * 0.03, g * (Math.max(0, Math.cos(p)) * 0.3 * this.move + dead * 0.8 + (i < 2 ? Math.max(atk, 0) * 0.5 : 0)));
    }
    this.R('body', Math.sin(t * 2) * 0.05);
    for (const [S, g] of [['L', 1], ['R', -1]]) this.R('claw' + S, -atk * 0.6 + Math.sin(t * 2.2 + g) * 0.1, g * atk * -0.3);
  }
  // Things that hover: beholders, skulls, swarms, spirits.
  hover(dt, s) {
    const { atk, rec, dead, H } = this.drive(dt, s), t = this.t;
    this.bones[0].position.set(0, lerp(H + Math.sin(t * 1.7) * 0.08 * this.def.height, this.def.height * 0.15, dead), this.def.J[2] + (atk * 0.4 - rec * 0.3) * this.def.height * 0.5);
    this.R(this.def.bones[0], atk * 0.3 - rec * 0.3 + dead * 0.6, this.o.spin ? t * this.o.spin : this.lookA, dead * 0.8);
    this.R('jaw', 0.05 + this.jawW * 0.5);
    let k = 0;
    for (const b of this.def.bones) {
      if (b[0] === 't') { k++; this.R(b, Math.sin(t * 2.1 + k * 1.3) * 0.25 + atk * 0.3, Math.cos(t * 1.7 + k) * 0.2, Math.sin(t * 1.3 + k * 2) * 0.15); }
      if (b[0] === 'o') { k++; this.R(b, Math.sin(t + k) * 0.5, t * (1.5 + (k % 3) * 0.6) + k, 0); }
    }
    for (const [S, g] of [['L', 1], ['R', -1]]) { this.R('wing0' + S, 0, 0, g * Math.sin(t * (this.o.flap || 9)) * 0.6 * (1 - dead)); this.R('arm' + S, -atk - Math.sin(t * 2 + g) * 0.15); }
    const p = 1 + Math.sin(t * 3) * 0.02 * (this.o.breathe || 0); this.bones[0].scale.setScalar(p);
  }
  // Rooted plants and idols.
  rooted(dt, s) {
    const { atk, rec, dead } = this.drive(dt, s), t = this.t;
    let k = 0;
    for (const b of this.def.bones.slice(1)) {
      k++;
      if (b === 'jaw') this.R(b, this.jawW * 0.5);
      else if (b === 'head') this.R(b, atk * 0.5 - rec * 0.3 + dead * 0.8, this.lookA);
      else this.R(b, Math.sin(t * 1.5 + k) * 0.12 * (1 - dead) + atk * 0.25 + dead * 0.3, 0, Math.cos(t * 1.2 + k * 1.7) * 0.12 * (1 - dead));
    }
    this.bones[0].scale.setScalar(1 - dead * 0.3);
    this.pulse = Math.max(atk, 0);
  }
  dispose() { this.root.removeFromParent(); this.mats.forEach(m => m.dispose()); this.mesh.skeleton.dispose(); }
}
const LEGS4 = [['FL', 0, 1], ['BR', 0.3, 0], ['FR', 3.14, 1], ['BL', 3.44, 0]], LEGS2 = [['BL', 0, 0], ['BR', 3.14, 0]];
const TMP3 = new Pose(), Z = new THREE.Vector3(0, 0, 1), IDQ = new THREE.Quaternion();
