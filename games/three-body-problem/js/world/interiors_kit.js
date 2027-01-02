// Builders for the rooms on Earth: walls with depth, windows that look somewhere, ceilings with
// structure, lamps, framed pictures and the small things that gather on tables.
import * as THREE from '../gfx/three.js';
import { tileOf, patch, shared, U } from '../gfx/mats.js';
import { aspect, artImage } from '../gfx/decals.js';
import { BOUNDS } from '../gfx/modelindex.js';
import { rng, clamp } from '../util.js';

const PI = Math.PI;
const UV = [0, 0, 1, 0, 1, 1, 0, 1];
export const tone = (c, f) => new THREE.Color(c).multiplyScalar(f);
const fine = S => !S.dry && !S.k.lo;

// ---------------------------------------------------------------- rooms and walls
// A room that remembers how it was built. Openings made by `hole` are filled in by the builders below.
export function room(S, w, d, h, o = {}) {
  const holes = {};
  for (const s in o.holes || {}) holes[s] = o.holes[s].map(q => (q.own ? { ...q, glass: false } : q));
  const r = S.room(w, d, h, { ...o, holes });
  Object.assign(r, { wall: o.wall || 'plaster', wc: o.wc ?? 0xc8c8c0, floor: o.floor || 'carpet', fc: o.fc ?? 0x808080, ceil: o.ceil === undefined ? 'ceiling' : o.ceil, cc: o.cc ?? 0xb0b0b0, trim: o.trim === undefined ? 0x3a3a3a : o.trim, holes, t: o.t || 0.2 });
  const rec = S.rooms[S.rooms.length - 1]; if (rec?.r === r) rec.own = o.own || {};
  return r;
}
// An opening for one of our own windows or recesses.
export const hole = (at, w, y0, y1) => ({ at, w, y0, y1, own: true });

// One wall of a room, addressed by distance along it (as S.side measures) and out from it.
export function wallOf(S, r, s, frame) {
  const len = frame ? frame.len : s === 'n' || s === 's' ? r.w : r.d, a = S.side(r, s, 0)[2], sg = s === 'n' || s === 'e' ? 1 : -1;
  const P = frame ? frame.P : (t, off = 0) => { const [x, z] = S.side(r, s, t, off); return [x, z]; };
  const W = {
    S, r, s, len, a, sg, P,
    // Run fn in a frame at t whose +z points into the room and whose +x runs to the viewer's right.
    at(t, fn, off = 0, y = 0) { const [x, z] = P(t, off); S.k.at(x, r.y + y, z, a, fn); return W; },
    // Box spanning t0..t1, y..y+h, standing out from off to off+d.
    box(mat, c, t0, t1, y, h, d, off = 0, o = {}) { const [x, z] = P((t0 + t1) / 2, off + d / 2); S.k.box(mat, c, x, r.y + y, z, Math.abs(t1 - t0), h, d, { ry: a, skip: (y <= 0.01 ? 'b' : '') + (off <= 0.001 && off > -0.001 ? 'k' : ''), ...o }); return W; },
    solid(t0, t1, d, h = 2) { const [x, z] = P((t0 + t1) / 2, d / 2); S.L.solid(x, z, Math.abs(t1 - t0), d, a, h); return W; },
    panel(mat, c, t, y, w, h, off = 0.005) { const [x, z] = P(t, off); S.k.panel(mat, c, x, r.y + y, z, w, h, a); return W; },
    pic(kind, t, y, w, o = {}) { const [x, z] = P(t, o.off || 0); picture(S, kind, x, r.y + y, z, w, a, o); return W; },
    prop(name, t, c, off = 0.03, o = {}) { const [x, z] = P(t, off - BOUNDS[name][2] * (o.s || 1)); return S.prop(name, x, z, a + (o.turn || 0), c, { y: r.y, ...o }); },
    // A prop hung on the wall with its origin at height y.
    hang(name, t, y, c, off = 0, o = {}) { const [x, z] = P(t, off); return S.on(name, x, r.y + y, z, a, c, o); },
    light(t, y, off, c, rad, i, o) { const [x, z] = P(t, off); return S.light(x, r.y + y, z, c, rad, i, o); },
    // Stretches of wall free of openings between heights y0 and y1.
    runs(y0, y1, t0 = 0, t1 = len, pad = 0) {
      const out = []; let t = t0;
      for (const g of (r.holes?.[s] || []).filter(g => (g.y0 ?? 0) < y1 && (g.y1 ?? 2.2) > y0).sort((p, q) => p.at - q.at)) {
        const e = Math.min(t1, g.at - g.w / 2 - pad); if (e - t > 0.05) out.push([t, e]); t = Math.max(t, g.at + g.w / 2 + pad);
      }
      if (t1 - t > 0.05) out.push([t, t1]); return out;
    },
    strip(mat, c, y, h, d, o) { for (const [p, q] of W.runs(y, y + h)) W.box(mat, c, p, q, y, h, d, 0, o); return W; },
  };
  return W;
}
export const walls = (S, r) => Object.fromEntries([...'nswe'].map(s => [s, wallOf(S, r, s)]));

// ---------------------------------------------------------------- mouldings
// Sweep a profile of [out, up] points along local x. Points run from the wall at the bottom, outward and up.
export function sweep(k, mat, c, prof, x0, x1, { shade, caps = false } = {}) {
  if (k.dry) return;
  const b = k.begin(mat, (x0 + x1) / 2, 0, c), t = tileOf(mat); let v = 0;
  const nrm = []; for (let i = 0; i < prof.length - 1; i++) { const du = prof[i + 1][0] - prof[i][0], dv = prof[i + 1][1] - prof[i][1], l = Math.hypot(du, dv) || 1; nrm.push([dv / l, -du / l]); }
  for (let i = 0; i < prof.length - 1; i++) {
    const [u0, y0] = prof[i], [u1, y1] = prof[i + 1], l = Math.hypot(u1 - u0, y1 - y0); if (l < 1e-5) continue;
    const sm = j => { const n = nrm[i], m = nrm[j]; if (!m || n[0] * m[0] + n[1] * m[1] < 0.75) return n; return [(n[0] + m[0]) / 2, (n[1] + m[1]) / 2]; };
    const A = sm(i - 1), B = sm(i + 1), s0 = shade ? shade(i / (prof.length - 1)) : 1, s1 = shade ? shade((i + 1) / (prof.length - 1)) : 1, q = b.k;
    k.vert(b, x0, y0, u0, 0, A[1], A[0], x0 / t, -v / t, k._c, s0); k.vert(b, x1, y0, u0, 0, A[1], A[0], x1 / t, -v / t, k._c, s0);
    k.vert(b, x1, y1, u1, 0, B[1], B[0], x1 / t, -(v + l) / t, k._c, s1); k.vert(b, x0, y1, u1, 0, B[1], B[0], x0 / t, -(v + l) / t, k._c, s1);
    b.i.push(q, q + 1, q + 2, q, q + 2, q + 3); v += l;
  }
  if (caps) for (const [x, n] of [[x0, -1], [x1, 1]]) {
    const q = b.k; k.vert(b, x, prof[prof.length - 1][1], 0, n, 0, 0, 0, 0, k._c, 0.8);
    for (const [u, y] of prof) k.vert(b, x, y, u, n, 0, 0, u / t, y / t, k._c, 0.8);
    for (let i = 1; i < prof.length; i++) n < 0 ? b.i.push(q, q + i, q + i + 1) : b.i.push(q, q + i + 1, q + i);
  }
}
// A plaster cornice: one smooth cove between two fillets, so that it reads as a single clean line.
export function cove(k, c, len, h, s = 1, mat = 'matte') {
  const p = [[0, -0.16], [0.018, -0.16], [0.022, -0.15], [0.022, -0.13]];
  for (let i = 0; i <= 6; i++) { const a = i / 6 * PI / 2; p.push([0.13 - Math.cos(a) * 0.105, -0.125 + Math.sin(a) * 0.105]); }
  p.push([0.135, -0.02], [0.14, -0.012], [0.14, 0]);
  sweep(k, mat, c, p.map(([u, y]) => [u * s, h + y * s]), -len / 2, len / 2, { shade: f => 0.78 + 0.22 * Math.sin(f * PI) });
}
export function cornice(S, r, c = r.cc, s = 1, sides = 'nswe') {
  if (S.dry) return;
  for (const sd of sides) { const W = wallOf(S, r, sd); for (const [p, q] of W.runs(r.h - 0.16 * s, r.h)) W.at((p + q) / 2, k => cove(k, c, q - p, r.h, s)); }
}
// Skirting with a moulded top.
export function skirting(S, r, c, h = 0.12, sides = 'nswe', mat = 'satin') {
  if (S.dry) return;
  for (const sd of sides) { const W = wallOf(S, r, sd); for (const [p, q] of W.runs(0, h)) W.at((p + q) / 2, k => sweep(k, mat, c, [[0.018, 0], [0.018, h - 0.02], [0.012, h - 0.008], [0, h]], -(q - p) / 2, (q - p) / 2)); }
}
// Panelled wainscot.
export function wainscot(S, r, { h = 1, c = 0x6a4a34, mat = 'walnut', every = 0.8, sides = 'nswe', rail } = {}) {
  if (S.dry) return;
  for (const sd of sides) {
    const W = wallOf(S, r, sd);
    for (const [p, q] of W.runs(0, h + 0.05)) {
      W.box(mat, c, p, q, 0, h, 0.02);
      W.at((p + q) / 2, k => { sweep(k, mat, rail ?? c, [[0.02, h - 0.03], [0.045, h - 0.01], [0.05, h + 0.02], [0.04, h + 0.04], [0, h + 0.05]], -(q - p) / 2, (q - p) / 2); sweep(k, mat, tone(c, 0.8), [[0.035, 0], [0.035, 0.13], [0.02, 0.15]], -(q - p) / 2, (q - p) / 2); });
      if (!fine(S)) continue;
      const n = Math.max(1, Math.round((q - p) / every)), w = (q - p) / n;
      if (w > 0.3) for (let i = 0; i < n; i++) W.box(mat, tone(c, 1.08), p + i * w + 0.07, p + (i + 1) * w - 0.07, 0.24, h - 0.36, 0.014, 0.02);
    }
  }
}
// Painted lower wall with a line above it, as in every Chinese institution.
export function dado(S, r, c, { h = 1.2, line = tone(c, 0.6), mat = 'plaster', sides = 'nswe' } = {}) {
  if (S.dry) return;
  for (const sd of sides) { const W = wallOf(S, r, sd); for (const [p, q] of W.runs(0, h)) { W.box(mat, c, p, q, 0, h, 0.008, 0, { flat: true }); W.box('satin', line, p, q, h, 0.035, 0.012, 0, { flat: true }); } }
}
// Architrave and lining around a doorway.
export function casing(S, r, s, at, w, h, { c = 0x5a4030, mat = 'satin', wd = 0.09, depth = r.t || 0.2 } = {}) {
  if (S.dry) return; const W = wallOf(S, r, s);
  for (const e of [-1, 1]) { const t = at + e * (w / 2 + wd / 2); W.box(mat, c, t - wd / 2, t + wd / 2, 0, h, 0.03); W.box(mat, c, at + e * w / 2 - 0.012, at + e * w / 2 + 0.012, 0, h, depth, -depth, { skip: 'b' }); }
  W.box(mat, c, at - w / 2 - wd - 0.01, at + w / 2 + wd + 0.01, h, wd * 1.1, 0.035); W.box(mat, c, at - w / 2, at + w / 2, h - 0.015, 0.02, depth, -depth, { skip: 't' });
}

// A recess behind an opening in the wall. fn(B, depth, W) furnishes it; B is the back wall, running 0..w.
export function recess(S, r, s, at, w, y0, y1, depth, { wall = r.wall, wc = r.wc, floor = r.floor, fc = r.fc, ceil = r.ceil || wall, cc = r.cc } = {}, fn) {
  const W = wallOf(S, r, s), k = S.k;
  const BW = wallOf(S, { ...r, holes: {}, h: y1 }, s, { len: w, P: (t, off = 0) => W.P(at + (t - w / 2), off - depth) });
  if (!S.dry) {
    const ew = s === 'e' || s === 'w', [cx, cz] = W.P(at, -depth / 2), sx = ew ? depth : w, sz = ew ? w : depth;
    if (y0 <= 0.01) k.floor(floor, fc, cx, r.y, cz, sx, sz); else W.box(floor, fc, at - w / 2, at + w / 2, y0 - 0.1, 0.1, depth, -depth, { skip: 'b' });
    k.ceil(ceil, cc, cx, r.y + y1, cz, sx, sz);
    W.box(wall, wc, at - w / 2 - 0.2, at + w / 2 + 0.2, y0, y1 - y0, 0.2, -depth - 0.2, { skip: 'k' });
    for (const e of [-1, 1]) { const t = at + e * (w / 2 + 0.1); W.box(wall, wc, t - 0.1, t + 0.1, y0, y1 - y0, depth, -depth, { skip: 'bt' }); }
  }
  // deep recesses are lit as small rooms of their own
  if (!S.dry && depth >= 1) { const [ax, az] = W.P(at - w / 2, 0), [bx, bz] = W.P(at + w / 2, -depth), x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), z0 = Math.min(az, bz), z1 = Math.max(az, bz); (S.alcoves ||= []).push({ r: { x0, x1, z0, z1, w: x1 - x0, d: z1 - z0, h: y1 - y0, y: r.y + y0, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 }, t: 0.2, walls: {}, holes: {}, own: {} }); }
  fn?.(BW, depth, W);
  return BW;
}

// ---------------------------------------------------------------- the view outside
const VIEWS = { city: [1.5, 0.52], citynight: [1.6, 0.55], compound: [1.5, 0.5], compoundnight: [1.5, 0.5], hutong: [1.5, 0.5], works: [1.7, 0.5], peak: [1.5, 0.5], camp: [1.4, 0.5], street: [1.4, 0.5], lake: [1.5, 0.5], dishes: [2.2, 0.5], ridges: [1.4, 0.5], garden: [1.4, 0.5] };
// A pane that shows a distant view. Texture coordinates are metres across the glass from the middle of the view;
// the picture is looked up where the eye's ray meets a plane far behind, so it shifts as the viewer moves.
function viewMat(name, depth, span) {
  return shared(`view:${name}:${depth}:${span}`, () => {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }); m.color.setScalar(VIEWS[name]?.[0] || 1.4);
    const t = { value: null }, hz = VIEWS[name]?.[1] ?? 0.5;
    artImage('v_' + name, 1280).then(x => { t.value = x; }, () => {});
    m.onBeforeCompile = sh => {
      sh.uniforms.tView = t; sh.uniforms.tNz = U.tNoise;
      sh.vertexShader = 'varying vec3 vVw; varying vec3 vVn; varying vec2 vVu;\n' + sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvVw = (modelMatrix * vec4(transformed, 1.0)).xyz; vVn = normalize(mat3(modelMatrix) * normal); vVu = uv;');
      sh.fragmentShader = 'uniform sampler2D tView; uniform sampler2D tNz; varying vec3 vVw; varying vec3 vVn; varying vec2 vVu;\n' + sh.fragmentShader.replace('#include <color_fragment>', `
        vec3 N = normalize(vVn), Rt = normalize(cross(vec3(0.0, 1.0, 0.0), N)), V = normalize(vVw - cameraPosition);
        float dz = max(dot(V, -N), 0.25);
        vec2 q = vVu + vec2(dot(V, Rt), V.y) / dz * ${depth.toFixed(2)};
        vec2 st = vec2(q.x / ${(span * 1.7778).toFixed(2)} + 0.5, q.y / ${span.toFixed(2)} + ${hz.toFixed(2)});
        st.x = 1.0 - abs(1.0 - mod(st.x, 2.0)); st.y = clamp(st.y, 0.004, 0.996);
        vec3 c = texture2D(tView, st).rgb;
        float l = dot(c, vec3(0.3, 0.6, 0.1)); c *= 1.0 + smoothstep(0.5, 1.0, l) * 1.2;
        // a faint sheen and grime on the glass itself
        float fr = pow(1.0 - dz, 3.0), g = texture2D(tNz, vVu * 0.7).r;
        c = c * vColor.rgb * (0.93 + 0.1 * g) + vec3(0.5, 0.55, 0.6) * fr * 0.06;
        diffuseColor.rgb *= c;`);
    };
    m.customProgramCacheKey = () => `view${depth}:${span}:${hz}`;
    m.userData.noShadow = true; return m;
  });
}
// Glass with a view, in the current kit frame: centred on x=0, from y to y+h at depth z.
export function view(S, name, w, h, { y = 0, z = 0, gain = 1, tint = 0xffffff, shift = 0, lift = 0, depth = 6, span = 7 } = {}) {
  if (S.dry) return; const key = `view:${name}:${depth}:${span}`; S.k.custom[key] ||= viewMat(name, depth, span);
  const c = new THREE.Color(tint).multiplyScalar(gain);
  S.k.quad(key, c, [-w / 2, y, z], [w / 2, y, z], [w / 2, y + h, z], [-w / 2, y + h, z], [shift - w / 2, lift - h / 2, shift + w / 2, lift - h / 2, shift + w / 2, lift + h / 2, shift - w / 2, lift + h / 2]);
}

// Hanging cloth in soft folds, in the current frame. `tie` gathers it toward one side at that height.
export function drape(S, x, y, z, w, h, c, { fold = 0.16, depth = 0.05, tie = 0, side = 1, mat = 'fabric', seed = 1 } = {}) {
  if (S.dry) return;
  const nx = Math.max(6, Math.round(w / fold * (S.k.lo ? 2 : 5))), ny = S.k.lo ? 2 : tie ? 12 : 5;
  const g = new THREE.PlaneGeometry(1, 1, nx, ny), P = g.attributes.position, T = g.attributes.uv, col = [];
  for (let i = 0; i < P.count; i++) {
    const u = P.getX(i) + 0.5, v = P.getY(i) + 0.5; let k = 1;
    if (tie) { const d = v - tie; k = d > 0 ? 0.45 + 0.55 * Math.pow(d / (1 - tie), 0.8) : 0.45 + 0.25 * (-d / tie); }
    const edge = side > 0 ? 1 : 0, uu = edge + (u - edge) * k, ph = u * w / fold * PI * 2 + Math.sin(u * 9 + seed) * 1.2 + v * 0.6;
    const f = Math.sin(ph) * (0.8 + 0.2 * Math.sin(u * 23 + seed * 3));
    P.setXYZ(i, (uu - 0.5) * w, v * h, f * depth * (1.15 - v * 0.4) / Math.sqrt(k)); T.setXY(i, u * w, v * h);
    const s = 0.7 + 0.3 * (f * 0.5 + 0.5); col.push(s, s, s);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  S.k.geo(mat, c, g, x, y, z);
}
// Sheer net that glows with the light behind it.
function sheerMat() {
  return shared('sheer', () => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide });
    patch(m, 'decal', { key: 'sheer', frag: [['#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * 0.35;']] });
    m.userData.noShadow = true; return m;
  });
}
export function sheer(S, x, y, z, w, h, c = 0xf0ece0) { if (S.dry) return; S.k.custom.sheer ||= sheerMat(); drape(S, x, y, z, w, h, c, { mat: 'sheer', fold: 0.12, depth: 0.025 }); }

const FRAMES = {
  wood: { c: 0x6a4a30, mat: 'satin', f: 0.06, bay: 0.65, rows: 2, bar: 0.72 },
  paint: { c: 0xc8c4b4, mat: 'satin', f: 0.06, bay: 0.6, rows: 3, bar: 0.7 },
  green: { c: 0x4a6458, mat: 'satin', f: 0.06, bay: 0.6, rows: 3, bar: 0.7 },
  alu: { c: 0xb8bcc0, mat: 'metal', f: 0.05, bay: 1.1, rows: 1, bar: 0.78 },
  dark: { c: 0x2a2c2e, mat: 'satin', f: 0.05, bay: 1.2, rows: 1, bar: 0 },
  steel: { c: 0x3a4440, mat: 'satin', f: 0.07, bay: 0.5, rows: 5, bar: 0, thin: 0.025 },
  shop: { c: 0x2e3a34, mat: 'satin', f: 0.08, bay: 1.0, rows: 1, bar: 0.75 },
};
// A window set into an opening made with hole(). The frame sits back in a deep reveal.
export function windowIn(S, r, s, at, w, y0, y1, name, o = {}) {
  const { style = 'paint', depth = 0.32, curtain, tie = 0, net = false, blinds = 0, blindC = 0xc8c0b0, bars = 0, light = 0, lc = 0xd8e8ff, lr = 7, sill = 0xd8d4c8, sun = false, shaft = true, radiator, broken = 0, pelmet, drop } = o;
  if (radiator) wallOf(S, r, s).hang('inradiator', at, 0, radiator === true ? 0xb8b4a8 : radiator, 0.1);
  if (S.dry) return;
  const W = wallOf(S, r, s), h = y1 - y0, F = { ...FRAMES[style], ...(o.frame || {}) }, k = S.k, R = rng(Math.round(at * 31 + w * 7 + y0 * 13));
  // the room lighting finds a pane's light 1.2 m in front of the glass
  const back = sun ? Math.min(depth * 0.6, 0.4) : depth, [x, z] = W.P(at, -back);
  S.windows.push(sun ? { x, y: r.y + y0, z, w, h, a: W.a, floor: r.y } : { x, y: r.y + y0, z, w, h, a: W.a, c: lc, fake: true, floor: r.y, gain: shaft === true ? 1 : shaft || 0 });
  if (light) W.light(at, y0 + h / 2, 1.2 - back, lc, lr, light, { p: 7 * light, quiet: true });
  W.at(at, () => {
    const wc = o.reveal ?? r.wc, wm = o.revealM || r.wall, d0 = r.t || 0.2;
    // deepen the reveal beyond the wall itself
    if (depth > d0) { const e = depth - d0 + 0.02, zc = -d0 - e / 2 + 0.01; for (const q of [-1, 1]) k.box(wm, wc, q * (w / 2 + 0.1), y0, zc, 0.2, h, e, { skip: 'bt' }); k.box(wm, wc, 0, y1, zc, w + 0.4, 0.2, e, { skip: 't' }); k.box(wm, wc, 0, y0 - 0.2, zc, w + 0.4, 0.2, e, { skip: 'b' }); }
    view(S, name, w, h, { y: y0, z: -depth, gain: o.gain, tint: o.tint, shift: o.shift ?? 0, lift: o.lift ?? (y0 + h / 2 - 1.6) * 0.5, depth: o.far, span: o.span });
    const fz = -depth + 0.08, f = F.f, th = F.thin || f * 0.6, n = o.bays || Math.max(1, Math.round(w / F.bay)), rows = o.rows || F.rows;
    const B = (X, Y, bw, bh, bd = 0.06) => k.box(F.mat, F.c, X, Y, fz, bw, bh, bd, { skip: '' });
    B(0, y0, w, f); B(0, y1 - f, w, f); for (const q of [-1, 1]) B(q * (w / 2 - f / 2), y0, f, h);
    for (let i = 1; i < n; i++) B(-w / 2 + i * w / n, y0, i % 3 === 0 || !F.thin ? f * 0.8 : th, h, 0.05);
    if (F.bar) B(0, y0 + h * F.bar, w, f * 0.8, 0.05);
    const top = F.bar ? h * F.bar : h;
    for (let j = 1; j < rows; j++) B(0, y0 + j * top / rows, w, th, 0.04);
    if (fine(S) && (style === 'wood' || style === 'paint' || style === 'green')) for (let i = 0; i < n; i += 2) k.box('metal', 0x8a7a50, -w / 2 + (i + 1) * w / n - 0.05, y0 + top * 0.5, fz + 0.04, 0.015, 0.1, 0.02, { skip: '' });
    if (broken) for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) {
      const q = R(), bw = w / n, bh = top / rows, X = -w / 2 + (i + 0.5) * bw, Y = y0 + j * bh;
      if (q < broken * 0.5) k.box(R() < 0.5 ? 'matte' : 'rust', R.pick([0x6a5a48, 0x5a5048, 0x7a6a58]), X, Y, fz + 0.01, bw, bh, 0.02, { skip: 'k', raw: true });
      else if (q < broken) k.quad(1.05, 0x3a4048, [X - bw / 2, Y, fz], [X + bw / 2, Y, fz], [X + bw / 2, Y + bh, fz], [X - bw / 2, Y + bh, fz]);
    }
    for (let i = 0; i < bars; i++) k.rod('metal', 0x2a2a2a, [-w / 2 + (i + 0.5) * w / bars, y0, -depth * 0.35], [-w / 2 + (i + 0.5) * w / bars, y1, -depth * 0.35], 0.014, 6);
    if (bars) k.box('metal', 0x2a2a2a, 0, y0 + h / 2, -depth * 0.35, w, 0.03, 0.012, { skip: '' });
    if (sill !== null && y0 > 0.2) k.box('satin', sill, 0, y0 - 0.035, (0.07 - depth + 0.1) / 2, w + 0.12, 0.04, depth - 0.03, { skip: '' });
    if (blinds) {
      const bh = h * blinds, bz = -0.04, step = S.k.lo ? 0.1 : 0.06;
      k.box('satin', blindC, 0, y1 - 0.05, bz, w - 0.02, 0.05, 0.06, { skip: '' });
      k.quiet = true; for (let yy = 0.08; yy < bh; yy += step) { const Y = y1 - yy, x0 = -w / 2 + 0.03, x1 = w / 2 - 0.03; k.quad('matte', blindC, [x0, Y - 0.016, bz + 0.02], [x1, Y - 0.016, bz + 0.02], [x1, Y + 0.016, bz - 0.02], [x0, Y + 0.016, bz - 0.02], undefined, [0.75, 0.75, 1, 1]); } k.quiet = false;
      k.box('satin', blindC, 0, y1 - bh - 0.01, bz, w - 0.06, 0.02, 0.05, { skip: '' });
      if (fine(S)) for (const q of [-0.35, 0.35]) k.box('matte', 0x888070, q * w, y1 - bh, bz + 0.025, 0.008, bh, 0.004, { skip: 'k' });
    }
    if (net) for (const q of [-1, 1]) sheer(S, q * w * (net === true ? 0.36 : 0.5 - net / 2), y0 - 0.1, 0.1, w * (net === true ? 0.3 : net), h + 0.25);
    if (curtain !== undefined) {
      const cw = o.cw || clamp(w * 0.22, 0.4, 0.9), lo = drop ?? (y0 > 0.6 ? 0.08 : 0.03), hi = Math.min(r.h - 0.05, y1 + 0.22), ext = w / 2 + cw * 0.6;
      for (const q of [-1, 1]) drape(S, q * (ext - cw / 2), lo, 0.16, cw, hi - lo, curtain, { tie, side: q, seed: q + at });
      if (pelmet !== undefined) k.box('satin', pelmet, 0, hi - 0.08, 0.14, ext * 2 + 0.1, r.h - hi + 0.08, 0.28, { skip: 'tk' });
      else { k.rod('metal', 0x6a5a40, [-ext - 0.08, hi + 0.02, 0.16], [ext + 0.08, hi + 0.02, 0.16], 0.014, 6); for (const q of [-1, 1]) { k.ball('metal', 0x6a5a40, q * (ext + 0.1), hi + 0.02, 0.16, 0.03); k.rod('metal', 0x6a5a40, [q * (ext - 0.05), hi + 0.02, 0], [q * (ext - 0.05), hi + 0.02, 0.16], 0.01, 4); } }
    }
  });
}
// The same kind of window laid on a wall that has no opening: the reveal is built outward.
export function windowOn(S, x, y, z, w, h, a, name, { gain = 1, blinds = 0, style = 'paint', c = 0x8a8a88 } = {}) {
  if (S.dry) return; const F = FRAMES[style];
  S.k.at(x, y, z, a, k => {
    view(S, name, w, h, { z: 0.01, gain, shift: (x + z) * 0.7 });
    const d = 0.12, e = 0.1;
    for (const q of [-1, 1]) k.box('satin', c, q * (w / 2 + e / 2), -e, d / 2, e, h + e * 2, d, { skip: 'k' });
    k.box('satin', c, 0, h, d / 2, w, e, d, { skip: 'k' }); k.box('satin', 0xb8b4a8, 0, -0.05, 0.1, w + 0.3, 0.05, 0.2, { skip: 'k' });
    const n = Math.max(2, Math.round(w / F.bay));
    for (let i = 0; i <= n; i++) k.box(F.mat, F.c, -w / 2 + i * w / n, 0, 0.04, F.f, h, 0.05, { skip: 'k' });
    for (let j = 0; j <= F.rows; j++) k.box(F.mat, F.c, 0, j * (h - F.f) / F.rows, 0.04, w, j % F.rows ? F.f * 0.6 : F.f, 0.05, { skip: 'k' });
    for (let yy = 0.05; yy < h * blinds; yy += 0.06) k.quad('matte', 0xa8a090, [-w / 2, h - yy - 0.016, 0.11], [w / 2, h - yy - 0.016, 0.11], [w / 2, h - yy + 0.016, 0.07], [-w / 2, h - yy + 0.016, 0.07]);
  });
}

// ---------------------------------------------------------------- pictures and screens
// A picture in a proper frame. kind of mount: 'frame' | 'gilt' | 'scroll' | 'screen' | 'board' | 'none' | 'poster'.
export function picture(S, kind, x, y, z, w, a = 0, { h, v = 0, mount = 'frame', c = 0x3a2a20, mat = 'satin', f, passe = 0, tint = 0xffffff } = {}) {
  if (S.dry) return; h ??= w / aspect(kind, v);
  const key = S.decalKey(kind, v), k = S.k; k.push(x, y, z, a);
  let o = 0.012;
  const ring = (m, col, fw, d, iw, ih, z0 = 0) => {
    k.box(m, col, 0, ih / 2, z0 + d / 2, iw + fw * 2, fw, d, { skip: 'k' }); k.box(m, col, 0, -ih / 2 - fw, z0 + d / 2, iw + fw * 2, fw, d, { skip: 'k' });
    for (const s of [-1, 1]) k.box(m, col, s * (iw / 2 + fw / 2), -ih / 2, z0 + d / 2, fw, ih, d, { skip: 'ktb' });
  };
  if (mount === 'frame' || mount === 'gilt') {
    const fw = f ?? clamp(w * 0.05, 0.025, 0.07), d = mount === 'gilt' ? 0.06 : 0.04, iw = w + passe * 2, ih = h + passe * 2;
    ring(mount === 'gilt' ? 'metal' : mat, mount === 'gilt' ? 0xa08040 : c, fw, d, iw, ih);
    if (mount === 'gilt' && fine(S)) { ring('metal', 0x7a6030, fw * 0.4, d + 0.015, iw + fw * 1.2, ih + fw * 1.2); ring('metal', 0xc0a060, 0.012, d * 0.7, iw - 0.01, ih - 0.01); }
    k.box('matte', passe ? 0xe4e0d4 : 0x222222, 0, -ih / 2, 0.008, iw, ih, 0.016, { skip: 'ktblr' }); o = 0.02;
  } else if (mount === 'scroll') {
    k.rod('satin', 0x2a1a10, [-w / 2 - 0.05, -h / 2, 0.025], [w / 2 + 0.05, -h / 2, 0.025], 0.022, 8);
    for (const s of [-1, 1]) k.rod('satin', 0xd8d0b8, [s * (w / 2 + 0.05), -h / 2, 0.025], [s * (w / 2 + 0.09), -h / 2, 0.025], 0.026, 8);
    k.box('satin', 0x2a1a10, 0, h / 2 - 0.01, 0.02, w + 0.02, 0.025, 0.02, { skip: 'k' });
    for (const s of [-1, 1]) k.rod('matte', 0x6a5a40, [s * w * 0.35, h / 2, 0.02], [0, h / 2 + 0.16, 0.01], 0.004, 3);
    o = 0.02;
  } else if (mount === 'screen') {
    const fw = f ?? 0.04; k.box('satin', 0x16171a, 0, -h / 2 - fw, 0.04, w + fw * 2, h + fw * 2, 0.08, { skip: 'k' }); o = 0.085;
  } else if (mount === 'board') {
    ring('metal', 0xa8acb0, 0.03, 0.035, w, h); k.box('metal', 0xa8acb0, 0, -h / 2 - 0.05, 0.05, w * 0.7, 0.015, 0.08, { skip: 'k' });
    if (fine(S)) for (let i = 0; i < 3; i++) k.rod('satin', [0xa02020, 0x203080, 0x111111][i], [-0.3 + i * 0.16, -h / 2 - 0.025, 0.06], [-0.18 + i * 0.16, -h / 2 - 0.025, 0.06], 0.01, 5);
    o = 0.018;
  } else if (mount === 'poster') {
    for (const [sx, sy] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) k.box('matte', 0xc8c0a0, sx * w / 2, sy * h / 2 - 0.015, 0.014, 0.08, 0.03, 0.003, { rz: sx * sy * 0.7, skip: 'k' });
  }
  k.quad(key, tint, [-w / 2, -h / 2, o], [w / 2, -h / 2, o], [w / 2, h / 2, o], [-w / 2, h / 2, o], UV);
  k.pop();
}
const cell = (i, nx, ny) => { const n = nx * ny; i = ((i % n) + n) % n; const u = (i % nx) / nx, v = 1 - (Math.floor(i / nx) + 1) / ny, e = 0.003; return [u + e, v + e, u + 1 / nx - e, v + e, u + 1 / nx - e, v + 1 / ny - e, u + e, v + 1 / ny - e]; };
// One small monitor picture from the shared sheet, in the current frame, centred at x,y.
export function tile(S, i, x, y, z, w, h, gain = 1) { if (S.dry) return; const key = S.decalKey('tiles'); S.k.quad(key, tone(0xffffff, gain), [x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z], cell(i, 4, 3)); }
// A flat monitor on a stand, or fixed to a wall.
export function monitor(S, x, y, z, a, i = 0, { w = 0.5, h = 0.38, stand = true, gain = 1 } = {}) {
  if (S.dry) return;
  S.k.at(x, y, z, a, k => {
    const y0 = stand ? 0.1 : 0;
    if (stand) { k.box('satin', 0x1c1d20, 0, 0, 0, 0.22, 0.015, 0.18); k.box('satin', 0x1c1d20, 0, 0.015, -0.03, 0.05, 0.2, 0.03); }
    k.box('satin', 0x1c1d20, 0, y0, 0, w + 0.04, h + 0.04, 0.04, { skip: '' }); tile(S, i, 0, y0 + 0.02 + h / 2, 0.023, w, h, gain);
  });
}
// A wall of monitors.
export function videoWall(S, x, y, z, a, nx, ny, { w = 0.8, h = 0.6, seed = 0, gain = 0.9 } = {}) {
  if (S.dry) return;
  S.k.at(x, y, z, a, k => {
    const W = nx * (w + 0.05), H = ny * (h + 0.05); k.box('satin', 0x141518, 0, -0.03, 0.05, W + 0.06, H + 0.06, 0.1, { skip: 'k' });
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) tile(S, seed + i * 5 + j * 7, -W / 2 + (i + 0.5) * (w + 0.05), (j + 0.5) * (h + 0.05), 0.104, w, h, gain * (0.75 + ((i * 3 + j * 5 + seed) % 4) * 0.1));
  });
}
// A loose sheet lying flat.
export function sheet(S, i, x, y, z, a = 0, s = 1, c = 0xd0ccc4) {
  if (S.dry) return; const key = S.decalKey('papers'), w = 0.105 * s, d = 0.148 * s, uv = cell(i, 4, 2); S.k.push(x, y, z, a); const q = S.k.quiet; S.k.quiet = true;
  if (S.k.lo) S.k.quad(key, c, [-w, 0, d], [w, 0, d], [w, 0, -d], [-w, 0, -d], uv);
  else {
    // paper never lies quite flat: one end lifts a little
    const lift = (0.004 + ((i * 7 + Math.round(x * 91)) & 7) * 0.0016) * s, Y = t => lift * t * t * t, n = 3;
    for (let j = 0; j < n; j++) { const t0 = j / n, t1 = (j + 1) / n, v0 = uv[1] + (uv[5] - uv[1]) * t0, v1 = uv[1] + (uv[5] - uv[1]) * t1; S.k.quad(key, c, [-w, Y(t0), d - 2 * d * t0], [w, Y(t0), d - 2 * d * t0], [w, Y(t1), d - 2 * d * t1], [-w, Y(t1), d - 2 * d * t1], [uv[0], v0, uv[2], v0, uv[2], v1, uv[0], v1]); }
  }
  S.k.quiet = q; S.k.pop();
}
export function pinned(S, i, x, y, z, a = 0, s = 1, tilt = 0, c = 0xd8d4cc) {
  if (S.dry) return; const key = S.decalKey('papers'), w = 0.105 * s, d = 0.148 * s; S.k.push(x, y, z, a, 1, 0, tilt);
  S.k.quad(key, c, [-w, -d, 0.012], [w, -d, 0.012], [w, d, 0.012], [-w, d, 0.012], cell(i, 4, 2)); S.k.pop();
}
export function sheets(S, n, x0, z0, x1, z1, y = 0.006, seed = 3, c = 0xc4c0b4) { if (S.dry) return; const R = rng(seed); for (let i = 0; i < n * Math.max(0.5, S.dens); i++) sheet(S, R.int(0, 7), R.range(x0, x1), y + i * 0.0004, R.range(z0, z1), R() * 6.28, 1, c); }

// ---------------------------------------------------------------- ceilings
// Beams across the room at the given positions along its length.
export function girders(S, r, at, { axis = 'x', w = 0.3, d = 0.4, mat = r.wall, c = r.cc, y = r.h } = {}) {
  if (S.dry) return;
  for (const p of at) axis === 'x' ? S.k.box(mat, c, r.cx, r.y + y - d, p, r.w, d, w, { skip: 'tlr' }) : S.k.box(mat, c, p, r.y + y - d, r.cz, w, d, r.d, { skip: 'tfk' });
}
// A lowered border around the ceiling, as fitted in Chinese flats; optionally with a hidden strip of light.
export function tray(S, r, { inset = 0.6, drop = 0.18, c = r.cc, mat = 'plaster', glow, x0 = r.x0, x1 = r.x1, z0 = r.z0, z1 = r.z1 } = {}) {
  if (S.dry) return; const k = S.k, y = r.y + r.h - drop, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = x1 - x0, D = z1 - z0;
  k.box(mat, c, cx, y, z0 + inset / 2, W, drop, inset, { skip: 'tklr' }); k.box(mat, c, cx, y, z1 - inset / 2, W, drop, inset, { skip: 'tflr' });
  k.box(mat, c, x0 + inset / 2, y, cz, inset, drop, D - inset * 2, { skip: 'tlfk' }); k.box(mat, c, x1 - inset / 2, y, cz, inset, drop, D - inset * 2, { skip: 'trfk' });
  if (glow !== undefined) for (const s of [-1, 1]) { k.box(2, glow, cx, y + 0.03, cz + s * (D / 2 - inset - 0.02), W - inset * 2, 0.03, 0.03, { skip: '' }); k.box(2, glow, cx + s * (W / 2 - inset - 0.02), y + 0.03, cz, 0.03, 0.03, D - inset * 2, { skip: '' }); }
}
// Coffered grid.
export function coffers(S, r, nx, nz, { w = 0.16, d = 0.2, mat = 'walnut', c = 0x6a4a34 } = {}) {
  if (S.dry) return;
  for (let i = 1; i < nx; i++) S.k.box(mat, c, r.x0 + i * r.w / nx, r.y + r.h - d, r.cz, w, d, r.d, { skip: 'tfk' });
  for (let j = 1; j < nz; j++) S.k.box(mat, c, r.cx, r.y + r.h - d + 0.01, r.z0 + j * r.d / nz, r.w, d - 0.01, w, { skip: 'tlr' });
}
// Rectangular air duct with flanged joints.
export function duct(S, x0, z0, x1, z1, y, { w = 0.6, h = 0.4, c = 0x8a8e90, top, mat = 'metal' } = {}) {
  if (S.dry) return; const len = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0);
  S.k.at((x0 + x1) / 2, y, (z0 + z1) / 2, a, k => {
    k.box(mat, c, 0, 0, 0, len, h, w, { skip: 'lr' });
    if (k.lo) return;
    for (let t = -len / 2 + 0.6; t < len / 2; t += 1.5) k.box(mat, tone(c, 0.8), t, -0.02, 0, 0.04, h + 0.04, w + 0.04, { skip: '' });
    for (let t = -len / 2 + 1.35; t < len / 2; t += 3) { k.box('matte', 0x1a1a1a, t, -0.012, 0, 0.5, 0.012, w * 0.7, { skip: 't' }); if (top) for (const s of [-1, 1]) k.rod('metal', 0x555555, [t + 0.5, 0, s * (w / 2 + 0.03)], [t + 0.5, top - y, s * (w / 2 + 0.03)], 0.008, 4); }
  });
}
// Cable tray.
export function cableTray(S, x0, z0, x1, z1, y, top) {
  if (S.dry) return; const len = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0);
  S.k.at((x0 + x1) / 2, y, (z0 + z1) / 2, a, k => {
    for (const s of [-1, 1]) k.box('metal', 0x808488, 0, 0, s * 0.2, len, 0.07, 0.015, { skip: '' });
    [0x151515, 0x2a4a8a, 0x151515, 0x8a7a20, 0x555555].forEach((c, i) => k.rod('matte', c, [-len / 2, 0.03 + (i % 2) * 0.02, -0.14 + i * 0.07], [len / 2, 0.03 + (i % 2) * 0.02, -0.14 + i * 0.07], 0.022, 5));
    if (!k.lo) for (let t = -len / 2; t < len / 2; t += 0.4) k.box('metal', 0x707478, t, 0, 0, 0.03, 0.012, 0.4, { skip: 'tfk' });
    if (top) for (let t = -len / 2 + 1; t < len / 2; t += 2.5) for (const s of [-1, 1]) k.rod('metal', 0x555555, [t, 0, s * 0.22], [t, top - y, s * 0.22], 0.008, 4);
  });
}
// A cable snaking over the floor, or hanging between points when given heights.
export function cable(S, pts, c = 0x151515, { r = 0.012, y = 0.012, sag = 0, wob = 0.12, seed = 1 } = {}) {
  if (S.dry) return; const R = rng(seed * 7 + pts.length), P = [];
  pts.forEach((p, i) => {
    const A = new THREE.Vector3(p[0], p[2] ?? y, p[1]);
    if (i) { const B = new THREE.Vector3(pts[i - 1][0], pts[i - 1][2] ?? y, pts[i - 1][1]), d = A.clone().sub(B), n = Math.max(1, Math.round(d.length() / 1.2));
      for (let j = 1; j < n; j++) { const t = j / n, q = B.clone().addScaledVector(d, t), l = Math.hypot(d.x, d.z) || 1, o = R.range(-wob, wob); q.x += -d.z / l * o; q.z += d.x / l * o; q.y -= Math.sin(t * PI) * sag; P.push(q); } }
    P.push(A);
  });
  const cur = new THREE.CatmullRomCurve3(P), n = Math.max(4, Math.round(cur.getLength() * (S.k.lo ? 2 : 5)));
  S.k.geo('matte', c, new THREE.TubeGeometry(cur, n, r, S.k.lo ? 3 : 5, false));
}

// ---------------------------------------------------------------- lamps
const lathe = (prof, n = 16) => new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), n);
const both = prof => [...prof, ...prof.slice().reverse().map(([r, y]) => [Math.max(0, r - 0.006), y])];
const SHADES = {
  dome: [[0.03, 0.2], [0.06, 0.19], [0.14, 0.13], [0.2, 0.05], [0.22, 0]],
  cone: [[0.03, 0.16], [0.05, 0.15], [0.24, 0.01], [0.25, 0]],
  bell: [[0.03, 0.26], [0.08, 0.24], [0.11, 0.14], [0.2, 0.02], [0.21, 0]],
  drum: [[0.2, 0.24], [0.24, 0]],
};
// A pendant lamp. `kind`: dome, cone, bell, drum, globe, lantern, bare.
export function pendant(S, x, top, z, drop, c = 0xffc890, { kind = 'dome', shade = 0x2a3a30, mat = 'satin', s = 1, r = 7, i = 1, p = 9, ...o } = {}) {
  const y = top - drop, k = S.k;
  if (!S.dry) {
    k.rod('matte', 0x151515, [x, top, z], [x, y + 0.1 * s, z], 0.007, 4); k.cyl('satin', 0x8a8478, x, top - 0.03, z, 0.05, 0.03, { n: 10 });
    const n = k.lo ? 10 : 18;
    if (SHADES[kind]) {
      k.geo(mat, shade, lathe(both(SHADES[kind].slice().reverse()), n), x, y - 0.08 * s, z, { s });
      if (kind === 'drum') k.geo(1.6, c, lathe([[0.235, 0.005], [0.197, 0.235]].reverse().concat([[0.243, 0.005], [0.203, 0.235]]), n), x, y - 0.08 * s, z, { s });
      else { k.geo(1.3, c, lathe(SHADES[kind].map(([q, h]) => [q * 0.95, h]), n), x, y - 0.08 * s, z, { s }); }
      k.ball(5, c, x, y - 0.03 * s, z, 0.04 * s);
    } else if (kind === 'globe') { k.cyl('metal', 0x8a7040, x, y + 0.1 * s, z, 0.05 * s, 0.06 * s); k.ball(2.2, c, x, y, z, 0.15 * s, { n: 16 }); }
    else if (kind === 'lantern') {
      k.geo(1.8, c, lathe([[0.08, -0.2], [0.17, -0.14], [0.21, 0], [0.17, 0.14], [0.08, 0.2]], n), x, y - 0.1, z, { s });
      for (const e of [-1, 1]) k.cyl('satin', 0x1a1410, x, y - 0.1 + e * 0.2 * s - 0.02, z, 0.09 * s, 0.04, { n: 12 });
      if (!k.lo) for (let j = -2; j <= 2; j++) k.cyl('matte', 0x6a4a30, x, y - 0.1 + j * 0.07 * s, z, (0.212 - Math.abs(j) * Math.abs(j) * 0.011) * s, 0.006, { n: 18, open: true });
    } else { k.cyl('satin', 0x222222, x, y + 0.04, z, 0.02, 0.07); k.ball(5, c, x, y, z, 0.045, { sy: 1.25, n: 10 }); }
  }
  // shaded lamps throw downward, as the room lighting expects of a fitting
  if (i && SHADES[kind] && kind !== 'drum') { S.lampsAt.push({ x, y: y - 0.05, z, w: 0.3, d: 0.3, c }); return S.light(x, y - 0.55, z, c, r, i, { p, ...o }); }
  return i ? S.light(x, y - 0.35, z, c, r, i, { p, ...o }) : null;
}
// Twin fluorescent tubes in a batten, hung on rods when `drop` is given.
export function batten(S, x, top, z, c = 0xe4f0e8, { len = 1.25, alongZ = false, drop = 0, r = 7, i = 1, p = 9, gain = 3, on = true, ...o } = {}) {
  const y = top - drop - 0.08;
  if (on) S.lampsAt.push({ x, y, z, w: alongZ ? 0.25 : len, d: alongZ ? len : 0.25, c });
  if (!S.dry) S.k.at(x, y, z, alongZ ? PI / 2 : 0, k => {
    k.box('satin', 0xc8c8c0, 0, 0.03, 0, len + 0.06, 0.05, 0.2, { skip: '' });
    for (const s of [-1, 1]) { k.rod(on ? gain : 'satin', on ? c : 0x9a9a94, [-len / 2, 0.012, s * 0.05], [len / 2, 0.012, s * 0.05], 0.016, 6); k.box('satin', 0xb0b0a8, s * (len / 2 + 0.015), -0.01, 0, 0.03, 0.05, 0.18, { skip: '' }); if (drop) k.rod('metal', 0x666666, [s * len * 0.35, 0.08, 0], [s * len * 0.35, 0.08 + drop, 0], 0.006, 4); }
  });
  return on && i ? S.light(x, y - 0.5, z, c, r, i, { p, ...o }) : null;
}
// Flush ceiling light.
export function flush(S, x, top, z, c = 0xffe0b8, { rad = 0.25, square = false, r = 7, i = 1, p = 9, ...o } = {}) {
  if (!S.dry) {
    if (square) { S.k.box('satin', 0xd8d4cc, x, top - 0.06, z, rad * 2 + 0.06, 0.06, rad * 2 + 0.06, { skip: 't' }); S.k.box(2.2, c, x, top - 0.075, z, rad * 2, 0.015, rad * 2, { skip: 't' }); }
    else { S.k.cyl('metal', 0xa89878, x, top - 0.03, z, rad + 0.02, 0.03, { n: 20 }); S.k.geo(2.2, c, lathe([[0, -0.1], [rad * 0.6, -0.085], [rad, -0.03]], 20), x, top, z); }
  }
  if (i) S.lampsAt.push({ x, y: top - 0.08, z, w: rad * 2, d: rad * 2, c });
  return i ? S.light(x, top - 0.58, z, c, r, i, { p, ...o }) : null;
}
// Wall sconce.
export function sconce(S, W, t, y, c = 0xffc080, { r = 4, i = 0.6, p = 2.5 } = {}) {
  if (!S.dry) W.at(t, k => { k.box('metal', 0x8a7040, 0, y - 0.08, 0.01, 0.08, 0.16, 0.02, { skip: 'k' }); k.rod('metal', 0x8a7040, [0, y, 0], [0, y, 0.14], 0.01, 5); k.cyl(1.8, c, 0, y - 0.02, 0.15, 0.1, 0.16, { r2: 0.07, n: 12 }); });
  return W.light(t, y + 0.1, 0.5, c, r, i, { p, quiet: true });
}

// ---------------------------------------------------------------- furniture helpers
// Offset in a thing's own frame.
export const rel = (x, z, a, dx, dz) => [x + dx * Math.cos(a) + dz * Math.sin(a), z - dx * Math.sin(a) + dz * Math.cos(a)];
// Someone sitting in the background, hips over (x,z).
export function sitter(S, body, x, z, a, chair, c, o = {}) {
  if (chair) S.prop(chair, x, z, a, c, { solid: false });
  S.extra(body, x + Math.sin(a) * 0.27, z + Math.cos(a) * 0.27, a, o.clip || 'sit', o);
}
// A desk with a screen, keyboard and tower; optionally someone working at it.
export function station(S, x, z, a, { i = 0, who, crt = false, chair = true, two = false, desk = 'desk', top = 0.76, seed = 1, tower = true } = {}) {
  const R = rng(seed * 13 + i), at = (dx, dz) => rel(x, z, a, dx, dz);
  S.prop(desk, x, z, a);
  const [mx, mz] = at(-0.1, -0.18);
  if (crt) S.on('crt', mx, top, mz, a); else if (two) { for (const s of [-1, 1]) { const [X, Z] = at(-0.1 + s * 0.28, -0.18 + 0.03); monitor(S, X, top, Z, a - s * 0.2, i + (s > 0 ? 3 : 0)); } } else monitor(S, mx, top, mz, a, i);
  S.on('inkeyboard', ...(([X, Z]) => [X, top, Z])(at(-0.15, 0.15)), a);
  if (tower) { const [X, Z] = at(-0.55, -0.05); S.on('intower', X, 0, Z, a); }
  const [fx, fz] = at(0.55, -0.12); S.on(R.pick(['infiles', 'inbinders', 'papers', 'infiles']), fx, top, fz, a + R.range(-0.3, 0.3));
  const [cx, cz] = at(0.5, 0.22); S.on(R.pick(['inteajar', 'mug', 'innoodles', 'inenamel']), cx, top, cz, R() * 6);
  const [sx, sz] = at(-0.1, 0.72);
  if (who) sitter(S, who, sx, sz, a + PI, 'officechair');
  else if (chair) { const [X, Z] = at(-0.1 + R.range(-0.15, 0.15), 0.85); S.prop('officechair', X, Z, a + PI + R.range(-0.5, 0.5), undefined, { solid: false }); }
}
// Shelving built in place, filled with a picture of its contents behind real uprights and boards.
export function shelving(S, W, t0, t1, { y = 0, h = 2.2, d = 0.35, kind = 'books', rows = 5, bays, c = 0x4a3020, mat = 'satin', solid = true, off = 0 } = {}) {
  if (solid && y < 1) W.solid(t0, t1, d + off, h);
  if (S.dry) return; const w = t1 - t0, n = bays || Math.max(1, Math.round(w / (h * aspect(kind))));
  W.at((t0 + t1) / 2, k => {
    const key = S.decalKey(kind), bw = w / n, z = d * 0.45;
    for (let i = 0; i < n; i++) { const x0 = -w / 2 + i * bw; k.quad(key, 0xd0d0d0, [x0, 0, z], [x0 + bw, 0, z], [x0 + bw, h, z], [x0, h, z], i % 2 ? [1, 0, 0, 0, 0, 1, 1, 1] : UV); }
    for (let i = 0; i <= n; i++) k.box(mat, c, -w / 2 + i * bw, 0, d / 2, 0.05, h, d, { skip: 'bk' });
    for (let j = 0; j <= rows; j++) k.box(mat, c, 0, Math.min(h - 0.04, j * h / rows), (z + d) / 2, w, j === rows || j === 0 ? 0.05 : 0.03, d - z, { skip: 'k' });
  }, off, y);
}
// Rows of real book spines on a shelf, in the current frame.
const SPINES = [0x682822, 0x263e60, 0x2c4e3a, 0x967846, 0x3a3430, 0xc4b89c, 0xd6d0c0, 0x5c4638, 0x783a2c, 0x4c5864, 0x3c6068, 0xaa966e];
export function spines(S, x0, x1, y, z, { h = 0.26, d = 0.18, seed = 1 } = {}) {
  if (S.dry) return; const R = rng(seed), key = S.decalKey('spines'), k = S.k; let x = x0;
  const uv = i => { const u0 = i / 32 + 0.0008, u1 = (i + 1) / 32 - 0.0008; return [u0, 0.01, u1, 0.01, u1, 0.99, u0, 0.99]; };
  while (x < x1 - 0.03) {
    const t = R.range(0.025, 0.06), hh = h * R.range(0.7, 1), i = R.int(0, 31), c = SPINES[i % 12];
    if (R() < 0.07 && x1 - x > 0.3) {
      for (let j = 0; j < 4; j++) { const n = R.int(0, 31), q = uv(n); k.at(x + 0.13, y + j * 0.04, z, R.range(-0.1, 0.1), () => { k.box('matte', SPINES[n % 12], 0, 0, 0, 0.22, 0.038, d * 0.9, { skip: 'bf', raw: true }); k.quad(key, 0xffffff, [-0.11, 0, d * 0.45], [0.11, 0, d * 0.45], [0.11, 0.038, d * 0.45], [-0.11, 0.038, d * 0.45], [q[0], q[5], q[0], q[1], q[2], q[1], q[2], q[5]]); }); }
      x += 0.28; continue;
    }
    const zz = z + R.range(-0.015, 0.015), f = zz + d / 2, a = x + t * 0.03, b = x + t * 0.97;
    k.box('matte', c, x + t / 2, y, zz, b - a, hh, d, { skip: 'bkf', raw: true }); k.quad(key, 0xffffff, [a, y, f], [b, y, f], [b, y + hh, f], [a, y + hh, f], uv(i)); x += t;
  }
}
// An open bookcase of real spines.
export function bookwall(S, W, t0, t1, { h = 2.3, d = 0.32, rows = 6, c = 0x5a3a24, mat = 'walnut', seed = 1, base = 0, solid = true } = {}) {
  if (solid) W.solid(t0, t1, d, h);
  if (S.dry) return; const w = t1 - t0, n = Math.max(1, Math.round(w / 0.9)), bw = w / n;
  W.at((t0 + t1) / 2, k => {
    k.box(mat, tone(c, 0.6), 0, 0, 0.01, w, h, 0.02, { skip: 'bk' });
    if (base) { k.box(mat, c, 0, 0, d / 2, w, base, d, { skip: 'bk' }); for (let i = 0; i < n * 2; i++) { k.box(mat, tone(c, 1.15), -w / 2 + (i + 0.5) * bw / 2, 0.1, d + 0.008, bw / 2 - 0.05, base - 0.16, 0.016, { skip: 'k' }); k.ball('metal', 0xb09050, -w / 2 + (i + 0.5) * bw / 2 + (i % 2 ? -1 : 1) * bw * 0.17, base * 0.6, d + 0.03, 0.015); } }
    for (let i = 0; i <= n; i++) k.box(mat, c, -w / 2 + i * bw, base, d / 2, 0.04, h - base, d, { skip: 'bk' });
    const sh = (h - base) / rows;
    for (let j = 0; j <= rows; j++) {
      k.box(mat, c, 0, base + j * sh - (j === rows ? 0.04 : 0), d / 2, w + (j === rows ? 0.06 : 0), j === rows ? 0.06 : 0.03, d + (j === rows ? 0.04 : 0), { skip: 'k' });
      if (j < rows) for (let i = 0; i < n; i++) {
        if (k.lo) { const key = S.decalKey('books'), x0 = -w / 2 + i * bw, v = (j % 5) / 5; k.quad(key, 0xffffff, [x0, base + j * sh, d * 0.6], [x0 + bw, base + j * sh, d * 0.6], [x0 + bw, base + (j + 1) * sh, d * 0.6], [x0, base + (j + 1) * sh, d * 0.6], [0, v, 0.5, v, 0.5, v + 0.2, 0, v + 0.2]); }
        else spines(S, -w / 2 + i * bw + 0.03, -w / 2 + (i + 1) * bw - 0.03, base + j * sh + 0.03, d * 0.55, { h: sh - 0.07, d: d * 0.7, seed: seed * 100 + i * 10 + j });
      }
    }
  });
}
// A closed door with a moulded surround, built in place.
export function doorway(S, W, t, { w = 1, h = 2.15, c = 0x6a4a30, trim = 0x4a3424, kind = 'panel', double = false, transom = 0, outside } = {}) {
  if (S.dry) return;
  W.at(t, k => {
    const m = kind === 'steel' ? 'satin' : 'satin';
    for (const s of [-1, 1]) k.box('satin', trim, s * (w / 2 + 0.05), 0, 0.04, 0.1, h + 0.1 + transom, 0.08, { skip: 'bk' });
    k.box('satin', trim, 0, h + transom, 0.045, w + 0.24, 0.11, 0.09, { skip: 'k' });
    if (transom) { k.box('satin', trim, 0, h, 0.04, w, 0.07, 0.08, { skip: 'k' }); if (outside) view(S, outside, w, transom - 0.07, { y: h + 0.07, z: 0.02, gain: 1.3, lift: 1.5 }); else k.panel(1.05, 0x4a463e, 0, h + 0.07, 0.02, w, transom - 0.07); k.box('satin', trim, 0, h, 0.03, 0.04, transom, 0.04, { skip: 'k' }); }
    const leaves = double ? 2 : 1, lw = w / leaves;
    for (let i = 0; i < leaves; i++) {
      const x = -w / 2 + (i + 0.5) * lw, hs = double ? (i ? -1 : 1) : 1;
      k.box(m, c, x, 0, 0.02, lw - 0.008, h, 0.04, { skip: 'bk' });
      if (kind === 'panel') for (const [y0, ph] of [[0.2, 0.7], [1.1, h - 1.3]]) k.box(m, tone(c, 1.15), x, y0, 0.045, lw - 0.26, ph, 0.015, { skip: 'k' });
      if (kind === 'glass') { const gh = h - 1.2, gw = lw - 0.24; if (outside) { k.push(x, 0, 0); view(S, outside, gw, gh, { y: 1.0, z: 0.043, gain: 1.3, shift: i * 2 + 3 }); k.pop(); } else k.panel(1.05, 0x2a3038, x, 1.0, 0.043, gw, gh); for (let j = 1; j < 3; j++) k.box(m, c, x, 1.0 + j * gh / 3, 0.055, gw, 0.035, 0.025, { skip: 'k' }); k.box(m, c, x, 1.0, 0.055, 0.035, gh, 0.025, { skip: 'k' }); k.box(m, tone(c, 1.15), x, 0.18, 0.045, gw, 0.66, 0.015, { skip: 'k' }); }
      if (kind === 'steel') { k.box('metal', 0x777b80, x, 0.05, 0.043, lw - 0.1, 0.25, 0.008, { skip: 'k' }); k.box('satin', 0x222222, x, 1.45, 0.045, 0.24, 0.34, 0.012, { skip: 'k' }); k.panel('glass', 0x202830, x, 1.48, 0.053, 0.18, 0.28); for (const y of [0.3, 1.1, 1.8]) k.cyl('metal', 0x888888, x - hs * (lw / 2 - 0.01), y, 0.05, 0.015, 0.12); }
      if (kind === 'gate') { for (const [y0, ph] of [[0.2, 0.7], [1.1, h - 1.3]]) { k.box(m, tone(c, 0.8), x, y0, 0.045, lw - 0.24, ph, 0.012, { skip: 'k' }); k.box(m, tone(c, 1.1), x, y0 + 0.06, 0.052, lw - 0.36, ph - 0.12, 0.012, { skip: 'k' }); } k.cyl('metal', 0xc0a060, x, 1.55, 0.06, 0.015, 0.01, { rx: PI / 2 }); }
      k.box('metal', 0xb0a080, x + hs * (lw / 2 - 0.08), 0.95, 0.05, 0.04, 0.16, 0.02, { skip: 'k' }); k.box('metal', 0xc0b090, x + hs * (lw / 2 - 0.13), 1.02, 0.09, 0.13, 0.022, 0.022, { skip: '' });
    }
  });
}
// The way in and out, with the same marks as entry() in common.js.
export function way(S, r, s, at, { name = 'door', to = 2.2, side = 0, ...o } = {}) {
  const W = wallOf(S, r, s); doorway(S, W, at, o);
  const [x, z] = W.P(at, 0.6); S.mark(name, x, z, W.a, { to: to ? name + 'In' : undefined });
  if (to) { const [X, Z] = W.P(at + side, to); S.mark(name + 'In', X, Z); }
  if (!S.L.spots.exitFor) S.mark('exitFor', x, z, W.a + PI);
}
// A light switch or socket.
export function plate(S, W, t, y = 1.35) { if (!S.dry) W.at(t, k => { k.box('satin', 0xdcd8cc, 0, y, 0.006, 0.086, 0.086, 0.012, { skip: 'k' }); k.box('satin', 0xc8c4b8, 0, y + 0.02, 0.013, 0.03, 0.045, 0.004, { skip: 'k' }); }); }
// Soft darkening in the angle where two surfaces meet is left to the bake; this lays a contact patch under loose things.
export function contact(S, x, z, w, d = w, a = 0) { S.flat('shade', x, 0.002, z, w, d, a); }
// A photographic print, upright in the current frame or lying flat.
export function print(S, i, x, y, z, w, { a = 0, flat = false, tilt = 0, c = 0xffffff } = {}) {
  if (S.dry) return; const key = S.decalKey('prints'), h = w * 0.75; S.k.push(x, y, z, a, 1, flat ? -PI / 2 : 0, tilt);
  S.k.quad(key, c, [-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0], cell(i, 4, 2)); S.k.pop();
}
// A picture repeated over a stretch of wall.
export function clad(S, W, kind, t0, t1, y0, y1, { size = 1, off = 0.01, c = 0xffffff } = {}) {
  if (S.dry) return; const key = S.decalKey(kind), asp = aspect(kind), nx = Math.max(1, Math.round((t1 - t0) / (size * asp))), ny = Math.max(1, Math.round((y1 - y0) / size)), w = (t1 - t0) / nx, h = (y1 - y0) / ny;
  W.at((t0 + t1) / 2, k => { for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = -(t1 - t0) / 2 + i * w, y = y0 + j * h; k.quad(key, c, [x, y, 0], [x + w, y, 0], [x + w, y + h, 0], [x, y + h, 0], UV); } }, off);
}
// A plain shelf on brackets.
export function shelf(S, W, t, y, w, { d = 0.25, c = 0x6a4a30, mat = 'satin' } = {}) {
  W.box(mat, c, t - w / 2, t + w / 2, y - 0.03, 0.03, d);
  for (const s of [-0.38, 0.38]) W.box('metal', 0x444444, t + s * w - 0.01, t + s * w + 0.01, y - 0.18, 0.15, d * 0.7);
  return (u = 0, name, a = 0, o) => { const [x, z] = W.P(t + u, d / 2); return S.on(name, x, W.r.y + y, z, W.a + a, o?.c, o); };
}
// A rug lying on the floor, tinted.
export function rug(S, x, z, w, d, a = 0, { v, c = 0xffffff } = {}) {
  if (S.dry) return; const key = v === undefined ? S.decalKey('weave') : S.decalKey('rug', v); S.k.push(x, 0.008, z, a);
  S.k.quad(key, c, [-w / 2, 0, d / 2], [w / 2, 0, d / 2], [w / 2, 0, -d / 2], [-w / 2, 0, -d / 2], UV); S.k.pop();
}
// Light with no fitting of its own. The traced lighting ignores lights marked unreal, so these join it at low power.
export const fill = (S, x, y, z, c, r, i) => S.light(x, y, z, c, r, i, { p: 4, quiet: true });
