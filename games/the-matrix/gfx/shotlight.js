// Cinematic light on the subject of a shot. Finds who a staged camera is looking at, turns the
// scene's own light down around them and keys them from the side the set's light comes from,
// with a controlled fill and one restrained rim. See README.md, "Shot lighting".
import * as THREE from '../vendor/three.module.min.js';
import { G } from './shaders.js';
import { toColor, toVec, flicker } from './lights.js';
import { lampAt } from './contact.js';
import { TUNE } from './tuning.js';

const RAD = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);

// ---------------------------------------------------------------- description
// Levels: `key` and `rim` 1 is the normal level for the look. `fill` is the light on the shadow
// side as a share of the key. Angles in degrees off the axis from the subject to the lens.
export const SHOT_BASE = {
  strength: 1, gain: 1, ev: 0,
  key: 1, fill: 0.14, rim: 1,
  angle: 70, elevation: 26, range: [55, 95],
  rimAngle: 125, rimElevation: 25, rimSide: -1,
  dist: 1.4, soft: 1, shadow: true, specular: 0.8, reach: 1.1,
  keep: 0.25, motivate: 0.6, tint: 0.6,
  second: 0.8, group: true, play: 0, spill: 0, pool: 0,
  wide: [1.3, 3.2],
};

export const SHOT_PRESETS = {
  auto: {},
  side: { angle: 85, range: [75, 100], elevation: 20 },
  back: { angle: 118, range: [105, 130], elevation: 24, key: 1.25, fill: 0.1, rim: 0.7 },
  three: { angle: 50, range: [40, 62], elevation: 30, fill: 0.16 },
  front: { angle: 22, range: [10, 35], elevation: 22, fill: 0.2 },
  top: { angle: 60, range: [30, 120], elevation: 68, fill: 0.1, soft: 0.8 },
  under: { angle: 55, range: [35, 80], elevation: -22, fill: 0.1 },
  soft: { angle: 60, range: [45, 80], fill: 0.24, soft: 2, keep: 0.4, rim: 0.7 },
  hard: { soft: 0.35, fill: 0.08, keep: 0.15 },
  noir: { angle: 95, range: [80, 115], elevation: 30, key: 1.1, fill: 0.06, keep: 0.12, soft: 0.6, rim: 1.2, reach: 0.8 },
  silhouette: { angle: 150, range: [135, 165], key: 1.4, fill: 0.04, keep: 0.1, rim: 1.6, rimSide: 1 },
  natural: { strength: 0.6, key: 0.8, fill: 0.25, keep: 0.6, rim: 0.6, soft: 1.6 },
  candle: { angle: 65, range: [45, 90], elevation: -8, fill: 0.08, keep: 0.15, color: '#ffb46a', flicker: 'candle', reach: 0.8, dist: 0.9 },
  off: { off: true },
};

// Per look. Looks not listed use SHOT_BASE.
export const SHOT_LOOKS = {
  neutral: { strength: 0.7, fill: 0.2, keep: 0.45 },
  'matrix-day': { strength: 0.75, angle: 65, fill: 0.22, keep: 0.5, rim: 0.6, soft: 1.8 },
  rooftop: { strength: 0.7, angle: 65, fill: 0.22, keep: 0.55, rim: 0.6, soft: 1.2 },
  'matrix-night': { angle: 85, fill: 0.1, rim: 1.2 },
  'matrix-rain': { angle: 85, fill: 0.1, rim: 1.3 },
  'matrix-noir': { angle: 88, fill: 0.08, keep: 0.18, rim: 1.2 },
  club: { angle: 95, fill: 0.09, keep: 0.3, rim: 1.4, tint: 0.8 },
  office: { angle: 70, elevation: 32, fill: 0.17, keep: 0.3 },
  interrogation: { angle: 55, elevation: 58, fill: 0.16, keep: 0.35, soft: 0.7, rim: 0.6 },
  lobby: { angle: 70, elevation: 32, fill: 0.16, keep: 0.3 },
  subway: { angle: 78, elevation: 34, fill: 0.11 },
  'real-world': { angle: 80, key: 1.1, fill: 0.12, rim: 1.2 },
  pod: { angle: 90, fill: 0.12, keep: 0.35, rim: 1.3, tint: 0.8 },
  wasteland: { strength: 0.85, fill: 0.16, keep: 0.4 },
  construct: { strength: 0.4, angle: 55, fill: 0.35, keep: 0.7, rim: 0.3, soft: 2 },
  dojo: { angle: 82, key: 0.8, fill: 0.13, keep: 0.3, soft: 1.2 },
  'warm-interior': { angle: 78, elevation: 14, key: 0.85, fill: 0.1, keep: 0.2, tint: 0.75 },
  oracle: { angle: 75, key: 0.9, fill: 0.15, keep: 0.35, soft: 1.3 },
  alarm: { fill: 0.14, keep: 0.45, tint: 1 },
  code: { off: true },
};

const isColor = v => typeof v === 'string' || Array.isArray(v) || !!v?.isColor;

// Any accepted form as a plain object, or null for "nothing said".
export function normShot(d) {
  if (d === undefined || d === null) return null;
  if (d === false || d === 0) return { off: true };
  if (d === true) return {};
  if (typeof d === 'number') return Number.isFinite(d) ? { gain: Math.max(0, d) } : null;
  if (typeof d === 'string') return SHOT_PRESETS[d] ? { preset: d } : null;
  if (!isObj(d)) return null;
  const o = { ...d };
  const alias = (from, to, f = v => v) => { if (o[from] !== undefined) { if (o[to] === undefined) o[to] = f(o[from]); delete o[from]; } };
  // names the per-act rigs used
  if (isColor(o.key)) { o.color ??= o.key; delete o.key; }
  if (isColor(o.rim)) { o.rimColor ??= o.rim; delete o.rim; }
  if (isColor(o.fill)) { o.fillColor ??= o.fill; delete o.fill; }
  alias('k', 'key'); alias('r', 'rim'); alias('ang', 'angle'); alias('el', 'elevation'); alias('fillC', 'fillColor');
  alias('rang', 'rimAngle', v => 180 - v); alias('rel', 'rimElevation'); alias('rside', 'rimSide'); alias('spec', 'specular');
  alias('who', 'subject'); alias('on', 'subject'); alias('style', 'preset'); alias('mul', 'gain'); alias('poolC', 'poolColor');
  alias('keyColor', 'color'); alias('intensity', 'gain');
  if (o.solo !== undefined) { o.group ??= !o.solo; delete o.solo; }
  if (o.world !== undefined) { o.spill ??= o.world ? 1 : 0; delete o.world; }
  if (o.own !== undefined) { if (o.own === false) o.keep ??= 1; delete o.own; }
  if (o.angle !== undefined && o.range === undefined) o.range = [o.angle, o.angle];
  if (o.elevation !== undefined) o.fixedElevation = true;
  if (o.keep !== undefined) o.fixedKeep = true;
  if (o.wide === true) o.wide = [1e3, 2e3]; else if (o.wide === false) o.wide = SHOT_BASE.wide; else if (typeof o.wide === 'number') o.wide = [o.wide * 0.5, o.wide];
  return o;
}

// Lay descriptions over one another, later ones winning. A preset replaces what came before it
// for the fields it names.
export function mergeShot(base, ...layers) {
  const o = { ...base };
  for (const l of layers) {
    const n = normShot(l); if (!n) continue;
    if (n.off) { o.off = true; for (const k of ['grade', 'skin']) if (n[k] !== undefined) o[k] = isObj(n[k]) && isObj(o[k]) ? { ...o[k], ...n[k] } : n[k]; continue; }
    const keys = Object.keys(n);
    // a layer that only trims the grade or skin says nothing about the light
    const only = keys.length > 0 && keys.every(k => k === 'grade' || k === 'skin' || k === 'hold' || k === 'fade');
    if (!only) o.off = false;
    const p = n.preset && SHOT_PRESETS[n.preset];
    if (p) {
      if (n.preset === 'auto') { const { grade, skin } = o; for (const k in o) delete o[k]; Object.assign(o, base, { off: false }); if (grade) o.grade = grade; if (skin) o.skin = skin; }
      Object.assign(o, p);
      if (p.keep !== undefined) o.fixedKeep = false;
      if (p.elevation !== undefined) o.fixedElevation = false;
    }
    for (const k of keys) {
      const v = n[k]; if (v === undefined) continue;
      if ((k === 'grade' || k === 'skin') && isObj(v) && isObj(o[k])) o[k] = { ...o[k], ...v };
      else o[k] = v;
    }
  }
  return o;
}
const saysLight = d => { const n = normShot(d); return !!n && (Object.keys(n).length === 0 || Object.keys(n).some(k => !['grade', 'skin', 'hold', 'fade', 'zone', 'zones'].includes(k))); };

// {color, exposure} 0..1: how far skin takes on the light around it.
export function normSkin(s) {
  if (s === undefined || s === null) return null;
  if (typeof s === 'number') return { color: clamp(s, 0, 1), exposure: clamp(s, 0, 1) };
  if (s === true) return { color: 1, exposure: 1 };
  if (s === false) return { color: 0, exposure: 0 };
  return isObj(s) ? { color: s.color === undefined ? undefined : clamp(+s.color || 0, 0, 1), exposure: s.exposure === undefined ? undefined : clamp(+s.exposure || 0, 0, 1) } : null;
}

// ---------------------------------------------------------------- pure choices
// Exposed irradiance / pi of a key of level 1 in a look keyed at `key`.
export const keyLevel = key => TUNE.shotKey * Math.pow(clamp(key, 0.03, 0.3) / 0.1, TUNE.shotFollow);

// How much of the rig a framing gets. `span` is the height in metres the frame covers at the subject.
export const framing = (span, wide = SHOT_BASE.wide) => 1 - smooth(wide[0], wide[1], span);

// Lower is better. c: {x, y (ndc), depth, focus, facing (-1..1), speaking, named, was, extra}
export function subjectScore(c) {
  const focus = Math.max(0.5, c.focus || c.depth);
  let s = Math.hypot(c.x, c.y * 0.8) + 1.6 * Math.abs(Math.log(c.depth / focus));
  if (c.facing < -0.2) s += 0.9;
  if (c.depth < focus * 0.6) s += 0.8;
  if (c.speaking) s -= 0.5;
  if (c.named) s -= 0.8;
  if (c.extra) s += 0.6;
  if (c.was) s -= 0.3;
  return s;
}

// Which side the key comes from. lean: -1..1 where the set's light leans; turn: where the face
// points across the frame; x: place in frame.
export function chooseSide(side, lean, turn, x = 0, was = 1) {
  if (side === 1 || side === 'right') return 1;
  if (side === -1 || side === 'left') return -1;
  if (typeof side === 'number' && side) return Math.sign(side);
  const short = Math.abs(turn) > 0.12 ? Math.sign(turn) : 0;
  if (side === 'short' && short) return short;
  if (side === 'broad' && short) return -short;
  const v = lean * 1.4 + clamp(turn, -1, 1) * 1.1;
  if (Math.abs(v) > 0.15) return Math.sign(v);
  if (Math.abs(x) > 0.15) return -Math.sign(x);
  return was || 1;
}

// The key's angle: the wanted one, drawn toward the motivating source and kept on the face.
// src: angle of the source or null. turn: degrees the face is turned toward the key's side.
export function keyAngle(cfg, src, turn) {
  let a = cfg.angle;
  const [lo, hi] = cfg.range || [a, a];
  if (src !== null && src !== undefined && hi > lo) a += (clamp(src, lo, hi) - a) * clamp(cfg.motivate ?? 0.6, 0, 1);
  if (cfg.track !== false && hi > lo && Math.abs(turn) < 120) {
    // partly measured from where the face points, so profiles keep their light
    a = clamp(a + turn * 0.25, Math.min(lo, 40), hi);
    if (hi <= 110) a = clamp(a, Math.min(hi, Math.max(lo * 0.9, 45)), Math.max(lo * 0.9, 45, turn + 80));
  }
  return a;
}

// Share of the scene's ambient to keep and fill to add so the shadow side lands on `want`.
export function balanceFill(want, amb, keep, fixed) {
  let k = keep;
  if (!fixed && amb * k > want) k = want / Math.max(amb, 1e-6);
  return { keep: k, add: Math.max(0, want - amb * k) };
}

// ---------------------------------------------------------------- legacy rigs
// Lights the per-act rigs of the first release drive.
export function isLegacyRig(l) {
  const d = l.desc || {};
  if (d.shotRig !== undefined || l.userData?.shotRig !== undefined) return !!(l.userData?.shotRig ?? d.shotRig);
  if (d.type !== 'spot' || !Array.isArray(d.pos) || d.intensity !== 0 || d.volumetric !== 0) return false;
  return (d.priority === 4 && d.pos[1] === -500 && d.only === 'chars') || (d.priority === 8 && d.pos[1] === -50 && d.noDim && d.beam === false);
}

// ---------------------------------------------------------------- runtime
const V3 = () => new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const _a = V3(), _b = V3(), _c = V3(), _d = V3(), _e = V3(), _n = V3(), _q = new THREE.Quaternion();

function facePose(fig, a, out, fwd, up) {
  const B = fig.bones, k = (fig.height || 1.8) / 1.8;
  if (B?.head) {
    B.head.updateWorldMatrix(true, false);
    out.setFromMatrixPosition(B.head.matrixWorld);
    fwd.set(0, 0, 1).transformDirection(B.head.matrixWorld); up.set(0, 1, 0).transformDirection(B.head.matrixWorld);
    if (B.eyeL && B.eyeR) { B.eyeL.getWorldPosition(_e); B.eyeR.getWorldPosition(_n); out.copy(_e).lerp(_n, 0.5).addScaledVector(up, -0.02 * k).addScaledVector(fwd, -0.03 * k); }
    else out.addScaledVector(up, 0.07 * k).addScaledVector(fwd, 0.05 * k);
    return out;
  }
  fig.root.updateWorldMatrix(true, false);
  out.setFromMatrixPosition(fig.root.matrixWorld); out.y += 1.62 * k;
  fig.root.getWorldQuaternion(_q); fwd.set(0, 0, 1).applyQuaternion(_q); up.set(0, 1, 0);
  return out;
}
const PARTS = { chest: 'upperChest', hips: 'hips', body: 'spine', neck: 'neck', handL: 'handL', handR: 'handR', hands: 'handR', feet: 'footL' };
function partPos(fig, part, out) {
  const B = fig.bones; if (!B || !part || part === 'eyes' || part === 'head' || part === 'face') return false;
  if (part === 'hands' && B.handL && B.handR) { B.handL.getWorldPosition(out); out.lerp(B.handR.getWorldPosition(_e), 0.5); return true; }
  const b = B[PARTS[part] || part]; if (!b) return false;
  b.getWorldPosition(out); return true;
}

const rgbOf = (c, out = [1, 1, 1]) => { const t = toColor(c), l = Math.max(0.2126 * t.r + 0.7152 * t.g + 0.0722 * t.b, 1e-3); out[0] = t.r / l; out[1] = t.g / l; out[2] = t.b / l; return out; };
// Hue of a light at unit luminance, its saturation limited.
function hue(c, most = 1.2, out = [1, 1, 1]) {
  const l = lum(c); if (!(l > 1e-8)) { out[0] = out[1] = out[2] = 1; return out; }
  for (let i = 0; i < 3; i++) out[i] = c[i] / l;
  const spread = Math.max(...out) - Math.min(...out);
  if (spread > most) for (let i = 0; i < 3; i++) out[i] = 1 + ((out[i] - 1) * most) / spread;
  return out;
}

export function createShotLight(R, globals, { lights, shadows, gi }) {
  const info = { on: false, strength: 0, subject: null, second: null, side: 1, angle: 0, elevation: 0, key: 0, fill: 0, rim: 0, keep: 1, pos: [0, 0, 0], dir: [0, 0, 1], color: [1, 1, 1], source: null, shadow: false, legacy: false, preset: 'auto', grade: null };
  const skin = { color: 0, exposure: 0, asked: false, managed: false };
  let standing = null, standGen = null, standG = null;
  let simSeen = null, simGen = null, simG = null;
  const S = { k: 0, who: null, other: null, group: [], spread: 0, side: 1, angle: 70, el: 25, ex: 0, age: 0, shot: null, cuts: -1, mode: '', cfg: null, at: V3(), fwd: V3(), up: V3(), toCam: V3(), right: V3(), axis: V3(), dir: V3(), rimDir: V3(), fillDir: V3(), src: null, m: null, fixed: false, fresh: true, seenCfg: null, desc: null, behind: 3, locked: false, was: 1 };
  const cands = [], pool = [], muted = [];
  let legacyU = null, legacyFor = null;
  const stands = new Map();

  const api = {
    info, skin, state: S,
    set(desc) { standing = desc === undefined ? null : desc; standG = undefined; S.rechoose = true; return info; },
    get standing() { return standing; },
    clear() { S.k = 0; S.who = S.other = null; S.group = []; S.fresh = true; S.m = null; unmute(); lights.reclaim = false; off(); legacyU = legacyFor = null; },
  };

  function off() {
    lights.rig.length = 0;
    globals.get(G.SHOT0)[3] = 0; globals.get(G.SHOT7)[3] = 0; globals.get(G.SHOT8)[1] = 0;
    info.on = false; info.strength = 0; info.subject = info.second = null; info.shadow = false;
  }
  function unmute() { for (const l of muted) l.muted = false; muted.length = 0; }

  // ---- who is in the scene
  function gather(f) {
    cands.length = 0; let n = 0;
    const take = (a, fig) => {
      if (!fig?.root || !fig.root.visible || !fig.root.parent || fig.disposed || a?.visible === false) return;
      const c = pool[n] ||= { p: V3(), f: V3(), u: V3() }; n++;
      c.a = a; c.fig = fig; facePose(fig, a, c.p, c.f, c.u); cands.push(c);
    };
    if (f.figs && typeof f.figs[Symbol.iterator] === 'function') for (const [a, e] of f.figs) take(a, e?.fig || e);
    else for (const o of R.scene.children) if (o.visible && o.name.startsWith('fig:')) { let s = stands.get(o); if (!s) stands.set(o, (s = { root: o, height: 1.8, bones: { head: o.getObjectByName('head') } })); take(null, s); }
    return cands;
  }
  const find = (who, g) => {
    if (!who) return null;
    const a = typeof who === 'string' ? g?.actor?.(who) : who;
    return cands.find(c => c.a === a || c.fig === a || c.fig.root === a) || null;
  };

  // ---- light of the set around a point
  const items = [];
  function measure(p, st, clock) {
    const m = { amb: [0, 0, 0], direct: 0, sun: 0, lean: V3(), col: [0, 0, 0], src: [], all: [0, 0, 0] };
    const useGI = !!gi.vol && globals.get(G.GI1)[3] > 0.5, A = globals.get(G.AMB0), B = globals.get(G.AMB1), T = globals.get(G.GI3), gk = globals.get(G.GI0)[3];
    const e = [0, 0, 0], P = [p.x, p.y, p.z];
    for (let i = 0; i < 3; i++) m.amb[i] = ((A[i] + B[i]) * 0.5 * (useGI ? A[3] : 1)) / Math.PI;
    if (useGI) {
      gi.sample(P, null, e); for (let i = 0; i < 3; i++) m.amb[i] += (e[i] * gk * T[i]) / Math.PI;
      const ax = (x, y, z) => lum(gi.sample(P, [x, y, z], e)) * gk / Math.PI;
      m.lean.set(ax(1, 0, 0) - ax(-1, 0, 0), ax(0, 1, 0) - ax(0, -1, 0), ax(0, 0, 1) - ax(0, 0, -1)).multiplyScalar(0.5);
    }
    const V = gi.V;
    const open = (d, len) => !V || V.trace(p.x, p.y, p.z, d.x, d.y, d.z, Math.max(0, len - V.cell * 1.5)) < 0;
    if (shadows.intensity > 0) {
      const c = [shadows.color.r * shadows.intensity / Math.PI, shadows.color.g * shadows.intensity / Math.PI, shadows.color.b * shadows.intensity / Math.PI];
      const vis = st.sunShadow > 0 && shadows.sun.length ? (open(shadows.dir, 60) ? 1 : 1 - st.sunShadow) : st.interior && !V ? 0.3 : 1;
      m.sun = lum(c) * vis;
      if (m.sun > 0) { m.src.push({ d: shadows.dir.clone(), w: m.sun, c, name: 'sun' }); }
    }
    items.length = 0;
    for (const l of lights.list) {
      if (!l.visible || !(l.intensity > 0) || (l.only === 'world' && l.desc?.only === 'world') || isLegacyRig(l)) continue;
      if (l.native) l.sync();
      let live = false; for (let o = l.parent; o; o = o.parent) { if (!o.visible) break; if (o === R.scene) { live = true; break; } }
      if (!live) continue;
      lights.eval(l, clock);
      const spot = l.kind === 'spot';
      const it = { x: l.wpos.x, y: l.wpos.y, z: l.wpos.z, r: Math.max(0.01, l.distance), c: [l.power.r, l.power.g, l.power.b], rad: Math.max(l.radius, 0.4), decay: l.decay, dx: l.wdir.x, dy: l.wdir.y, dz: l.wdir.z, co: spot ? Math.cos(l.angle) : -2, ci: spot ? Math.cos(l.angle * (1 - l.penumbra)) + 1e-4 : -1 };
      let w = lampAt(it, p.x, p.y, p.z) / Math.PI;
      // a lamp aimed just past the subject still motivates
      let near = w;
      if (spot && w <= 1e-6) near = lampAt({ ...it, co: -2 }, p.x, p.y, p.z) / Math.PI * 0.25;
      if (near <= 1e-6) continue;
      items.push({ l, w, near, it });
    }
    items.sort((a, b) => b.near - a.near);
    for (const { l, w, near, it } of items.slice(0, 10)) {
      const d = V3().set(it.x - p.x, it.y - p.y, it.z - p.z), len = d.length(); if (len < 0.05) continue; d.divideScalar(len);
      const vis = open(d, len) ? 1 : l.castShadow ? 0.1 : 0.4;
      const cl = Math.max(lum(it.c), 1e-8), c = it.c.map(v => (v / cl) * w * vis);
      m.direct += w * vis; for (let i = 0; i < 3; i++) m.all[i] += c[i];
      m.src.push({ d, w: near * vis * (l.only === 'chars' ? 0.7 : 1) * (l.radius > 1.2 ? 0.6 : 1), c: it.c.slice(), name: l.name || null, l });
    }
    for (const s of m.src) m.lean.addScaledVector(s.d, s.w);
    m.total = m.src.reduce((s, x) => s + x.w, 0) + lum(m.amb) * 0.5;
    return m;
  }

  // ---- frame of reference around the subject
  function axes(cam) {
    const lying = Math.abs(S.up.y) < 0.6;
    S.axis.copy(lying ? S.up : UP);
    S.toCam.subVectors(cam.position, S.at);
    S.toCam.addScaledVector(S.axis, -S.toCam.dot(S.axis));
    if (S.toCam.lengthSq() < 1e-4) { cam.getWorldDirection(S.toCam).negate(); S.toCam.addScaledVector(S.axis, -S.toCam.dot(S.axis)); if (S.toCam.lengthSq() < 1e-4) S.toCam.set(0, 0, 1); }
    S.toCam.normalize();
    S.right.crossVectors(S.axis, S.toCam).normalize();
  }
  const toward = (ang, el, side, out) => out.copy(S.toCam).multiplyScalar(Math.cos(ang * RAD)).addScaledVector(S.right, Math.sin(ang * RAD) * side).multiplyScalar(Math.cos(el * RAD)).addScaledVector(S.axis, Math.sin(el * RAD)).normalize();
  const angleOf = (d, side) => Math.atan2(d.dot(S.right) * side, d.dot(S.toCam)) / RAD;
  const elevOf = d => Math.asin(clamp(d.dot(S.axis), -1, 1)) / RAD;

  function pointOf(v, g, out) {
    if (!v) return null;
    if (typeof v === 'string') {
      const l = lights.list.find(x => x.name === v); if (l) return l.getWorldPosition(out);
      const an = g?.setDef?.anchors?.[v] || R.sys?.set?.def?.anchors?.[v];
      if (an) return out.set(an[0], an[1], an[2]);
      const a = g?.actor?.(v); if (a?.pos) return out.fromArray(a.eye || a.pos);
      return null;
    }
    if (v.isObject3D) return v.getWorldPosition(out);
    if (v.pos && !Array.isArray(v)) return toVec(v.eye || v.pos, out);
    return toVec(v, out);
  }

  function place() {
    if (S.fixed) return true;
    const c = S.who; if (!c || !c.fig.root.visible || c.fig.disposed || c.a?.removed) return false;
    facePose(c.fig, c.a, S.at, S.fwd, S.up);
    if (S.cfg.part) partPos(c.fig, S.cfg.part, S.at);
    if (S.group.length) {
      _a.copy(S.at); let n = 1;
      for (const o of S.group) if (o.fig.root.visible && !o.fig.disposed) { _a.add(facePose(o.fig, o.a, _b, _c, _d)); n++; }
      S.at.copy(_a).multiplyScalar(1 / n); S.up.copy(UP);
    }
    return true;
  }

  // ---- choosing for a new shot
  function choose(f, cfg, cam) {
    const g = f.g, C = g?.cam, play = C?.mode === 'follow';
    S.who = S.other = null; S.group = []; S.spread = 0; S.fixed = false; S.age = 0; S.cfg = cfg; S.locked = false;
    const span = 2 * Math.tan((cam.fov * RAD) / 2);
    const focus = f.focus > 0 ? f.focus : 0;
    let best = null;
    if (cfg.at && pointOf(cfg.at, g, S.at)) { S.fixed = true; S.fwd.subVectors(cam.position, S.at).normalize(); S.up.copy(UP); }
    else {
      best = find(cfg.subject, g) || (play ? find(C.target || g.player, g) : null);
      const named = C?.subject || C?.s?.track || C?.custom?.cine?.a || null;
      const list = [];
      for (const c of cands) {
        const depth = c.p.distanceTo(cam.position); if (depth < 0.2 || depth > 40) continue;
        _n.copy(c.p).project(cam); if (_n.z > 1 || Math.abs(_n.x) > 1.05 || Math.abs(_n.y) > 1.25) continue;
        const facing = c.f.dot(_a.subVectors(cam.position, c.p).normalize());
        const d = c.a?.data || {};
        const s = subjectScore({ x: _n.x, y: _n.y, depth, focus, facing, speaking: !!c.a?.speaking, named: !!named && c.a === named, extra: !!(d.extra || d.ped || d.lod !== undefined), was: S.prev === c.fig });
        list.push({ c, s, depth, facing, x: _n.x, y: _n.y });
      }
      list.sort((a, b) => a.s - b.s);
      if (!best && !play) best = list[0]?.c || null;
      if (!best) return false;
      S.who = { a: best.a, fig: best.fig };
      const me = list.find(e => e.c === best), depth = best.p.distanceTo(cam.position);
      if (me && !play && cfg.group !== false && !cfg.subject && depth * span > 1.1) {
        const G2 = list.filter(e => e !== me && Math.abs(e.depth - depth) < Math.max(1.2, depth * 0.35) && e.c.p.distanceTo(best.p) < 3 && Math.abs(e.x) < 0.95).slice(0, 4);
        if (G2.length) {
          _a.copy(best.p); for (const e of G2) _a.add(e.c.p); _a.multiplyScalar(1 / (G2.length + 1));
          S.spread = Math.min(1.8, Math.max(best.p.distanceTo(_a), ...G2.map(e => e.c.p.distanceTo(_a))));
          if (S.spread > 0.3) S.group = G2.map(e => ({ a: e.c.a, fig: e.c.fig })); else S.spread = 0;
        }
      }
      if (!play && cfg.second > 0) {
        const want = cfg.with ? find(cfg.with, g) : null;
        const o = want ? { c: want } : list.find(e => e !== me && !S.group.some(x => x.fig === e.c.fig) && Math.abs(e.x) < 0.9 && Math.abs(e.y) < 0.9 && e.facing > -0.2 && e.c.p.distanceTo(best.p) > 0.9 && e.depth * span < 4 && e.depth > depth * 0.6);
        if (o && o.c !== best) S.other = { a: o.c.a, fig: o.c.fig };
      }
    }
    place(); axes(cam);
    S.prev = S.who?.fig || null;
    S.m = measure(S.at, f.st, f.clock);
    // the motivating source
    let from = pointOf(cfg.from, g, _d), lean = 0, src = null;
    const m = S.m;
    if (from) { src = { d: from.clone().sub(S.at).normalize(), w: 1, c: null, name: 'from' }; const near = m.src.find(s => s.d.dot(src.d) > 0.9); if (near) src.c = near.c; lean = Math.sign(src.d.dot(S.right)) * 3; }
    else lean = clamp(m.lean.dot(S.right) / Math.max(m.total, 1e-5), -1, 1) * (cfg.motivate > 0 ? 1 : 0);
    const turn = S.group.length || S.fixed ? 0 : S.fwd.dot(S.right);
    S.side = chooseSide(cfg.side, lean, turn, _n.copy(S.at).project(cam).x, S.was);
    S.was = S.side;
    if (!src) {
      let bw = 0;
      for (const s of m.src) {
        const a = angleOf(s.d, S.side); if (a < 0 && elevOf(s.d) < 60) continue;
        const w = s.w * (0.4 + 0.6 * (1 - smooth(20, 90, Math.abs(a - cfg.angle))));
        if (w > bw) { bw = w; src = s; }
      }
      if (src && bw < m.total * 0.12) src = null;
    }
    S.src = src;
    aim(cfg);
    S.locked = cfg.lock === 'world' || cfg.lock === true || (cfg.lock === undefined && (C?.mode === 'orbit' || !!C?.custom?.orbit));
    S.behind = 3;
    if (cfg.pool > 0) {
      _a.copy(S.toCam).negate();
      const hit = g?.world?.raycast?.(S.at.toArray(), _a.toArray(), 8, 'shot');
      if (hit) S.behind = hit.t; else if (gi.V && gi.V.trace(S.at.x, S.at.y, S.at.z, _a.x, _a.y, _a.z, 8) >= 0) S.behind = gi.V.tHit;
    }
    return true;
  }
  function aim(cfg) {
    const src = S.src, turn = S.group.length || S.fixed || cfg.part ? 0 : angleOf(S.fwd, S.side);
    let c = cfg;
    if (S.group.length && cfg.range[1] > cfg.range[0]) c = { ...cfg, angle: Math.min(cfg.angle, 60), range: [Math.min(cfg.range[0], 45), Math.min(cfg.range[1], 80)] };
    S.angle = keyAngle(c, src ? Math.abs(angleOf(src.d, S.side)) : null, turn);
    let el = cfg.elevation;
    if (!cfg.fixedElevation) {
      if (src) el += clamp(elevOf(src.d) - el, -20, 25) * 0.5 * clamp(cfg.motivate ?? 0.6, 0, 1);
      if (cfg.track !== false && !S.group.length && !S.fixed) el = clamp(el + clamp(elevOf(S.fwd), -40, 30) * 0.6, Math.min(el, -25), Math.max(el, 72));
    }
    S.el = el;
    toward(S.angle, S.el, S.side, S.dir);
    toward(cfg.rimAngle, cfg.rimElevation, S.side * (cfg.rimSide < 0 ? -1 : 1), S.rimDir);
    toward(35, 8, -S.side, S.fillDir);
  }

  // ---- per-act rigs of the first release
  function legacy(g) {
    let found = false, live = false;
    for (const l of lights.list) {
      if (!isLegacyRig(l)) continue;
      found = true;
      // a rig that belongs to one set owns all its shots; one that roams owns those it lights
      if (!l.persist || (l.visible && l.intensity > 0)) live = true;
    }
    const own = g?.cam?.custom?.cine?.light;
    if (found && (own === false || own?.off)) live = true;
    if (g?.fin && g.fin.gen === g.gen && g.finLit) {
      found = true;
      if (!legacyU || legacyFor?.disposed) {
        legacyU = null;
        for (const c of cands) {
          const m = c.fig.mats?.find(x => x.userData?.kind === 'skin' || x.userData?.kind === 'wear' || x.userData?.kind === 'body');
          const u = m && R.renderer?.properties?.get(m)?.uniforms?.finP0;
          if (u) { legacyU = u; legacyFor = c.fig; break; }
        }
      }
      // the whole act is lit by its own rig, including the shots it leaves dark on purpose
      live = true;
    }
    return { found, live };
  }

  function toneOf(fig) {
    const t = fig?.tone; if (!t) return 1;
    // skin that evens itself out needs little more from the rig
    const k = fig.lightU?.uTone ? TUNE.shotEvenOwn : TUNE.shotEven;
    return clamp(Math.pow(0.32 / Math.max(0.05, 0.2126 * t.r + 0.7152 * t.g + 0.0722 * t.b), k), 0.9, 1.9);
  }

  const rigItem = (at, dir, dist, col, k, o) => {
    const x = at.x + dir.x * dist, y = at.y + dir.y * dist, z = at.z + dir.z * dist;
    const r = dist + o.reach + 0.8, half = Math.min(1.35, Math.atan((o.width || 1.1) / dist) + 0.25);
    return { x, y, z, r, c: [col[0] * k * Math.PI, col[1] * k * Math.PI, col[2] * k * Math.PI], flags: o.flags, dx: -dir.x, dy: -dir.y, dz: -dir.z, co: Math.cos(half), ci: Math.cos(half * 0.45), rad: o.rad ?? 0.12, spec: o.spec ?? 0.8, dist, reach: o.reach, cx: at.x, cy: at.y - 0.4, cz: at.z, cr: o.reach + 1.2 };
  };

  // f: {g, figs, focus, rdt, cut, st, env, clock, code, idle}
  api.update = f => {
    unmute(); lights.reclaim = false;
    const g = f.g, C = g?.cam, cam = R.camera, st = f.st, raw = st.raw || {}, D = R.debug || {};
    // older rigs hold their faces at a fixed brightness; let those follow a lowered key too
    const follow = Math.pow(2, -(f.lowered || 0) * 0.7);
    for (const l of lights.list) if ((l.legacy ??= isLegacyRig(l) && l.desc?.shotRig === undefined)) l.follow = follow;
    // standing requests last for the beat they were made in
    if (standing !== null) {
      if (standG === undefined) { standG = g; standGen = g?.gen; }
      else if ((standG !== g || g?.gen !== standGen) && !standing?.hold) standing = null;
    }
    let sim = g?.shotLight ?? null;
    if (sim !== simSeen || simG !== g) { simSeen = sim; simGen = g?.gen; simG = g; }
    else if (sim !== null && g.gen !== simGen && !sim.hold) sim = null;

    const envD = raw.shotLight, camD = C && C.mode !== 'follow' ? C.light ?? null : null;
    const lookD = SHOT_LOOKS[st.id] || {};
    const base = { ...SHOT_BASE, ...lookD };
    let cfg = mergeShot(base, envD, sim, standing, camD);
    const zone = cfg.zone || cfg.zones;
    if (zone) {
      const p = C?.look || cam.position.toArray();
      let z = null;
      if (typeof zone === 'function') { try { z = zone(p, g); } catch { z = null; } }
      else if (Array.isArray(zone)) for (const e of zone) { const b = e?.box; if (b && p[0] >= b[0] && p[1] >= b[1] && p[2] >= b[2] && p[0] <= b[3] && p[1] <= b[4] && p[2] <= b[5]) z = e.light ?? e; }
      if (z) cfg = mergeShot(cfg, z.box ? { ...z, box: undefined } : z);
    }
    info.grade = cfg.grade || null;

    // skin, everywhere in the set
    const es = normSkin(raw.skinLight) || {}, ss = normSkin(cfg.skin) || {};
    const sc = ss.color ?? es.color, se = ss.exposure ?? es.exposure;
    // characters that set their own resting balance say so with R.skinLight.managed = true
    const own = !!skin.managed;
    skin.color = sc ?? (own ? 0 : TUNE.skinColor); skin.exposure = se ?? (own ? 0 : TUNE.skinExposure);
    skin.asked = sc !== undefined || se !== undefined;
    globals.set(G.SKIN, D.noskin ? 0 : skin.color, D.noskin ? 0 : skin.exposure, 0, 0);
    // z: how far faces that would be lifted follow a lowered key instead
    const lower = clamp((f.lowered || 0) * 1.2, 0, 0.8);
    globals.set(G.SKIN2, 0, 0, lower, 0);

    const asked = saysLight(camD) || saysLight(standing) || saysLight(sim) || !!D.shotlight;
    const claimed = asked || saysLight(envD);
    const mode = C ? C.mode : 'none', play = mode === 'follow';
    let on = !cfg.off && R.q.detail > 0 && !D.noshot && !f.idle && !(f.code > 0.5) && (C || asked) && (claimed || (!f.env?.void && !lookD.off));
    if (on && play && !(cfg.play > 0) && !(cfg.subject && (saysLight(standing) || saysLight(sim)))) on = false;
    if (on && !claimed && !TUNE.shotAuto) on = false;
    if (!on) { S.k = 0; S.who = null; S.fresh = true; info.legacy = false; off(); return info; }

    gather(f);
    const L = legacy(g);
    info.legacy = L.live;
    if (L.live && !claimed) { S.k = 0; S.who = null; S.fresh = true; off(); return info; }
    if (L.found && claimed) {
      for (const l of lights.list) if (isLegacyRig(l)) { l.muted = true; muted.push(l); }
      lights.reclaim = true;
      if (legacyU?.value) legacyU.value.w = 0;
    }

    const descKey = camD ?? standing ?? sim ?? envD;
    const cut = !!f.cut || S.fresh || (C && (C.s !== S.shot || C.mode !== S.mode || C.cuts !== S.cuts));
    const changed = descKey !== S.desc || S.rechoose; S.rechoose = false;
    S.shot = C?.s; S.mode = mode; S.cuts = C?.cuts; S.desc = descKey; S.fresh = false;
    S.age += f.rdt;
    let snap = cut;
    if (cut || changed || (!S.who && !S.fixed && S.age > 0.3) || (S.who && (!S.who.fig.root.visible || S.who.fig.disposed || S.who.a?.removed))) {
      const had = S.k > 0 && S.who?.fig;
      if (!choose(f, cfg, cam)) { S.k = 0; off(); return info; }
      if (had && had !== S.who?.fig && !cut) S.k = Math.min(S.k, 0.5);
      if (changed && !cut && !f.rdt) snap = true;
    }
    S.cfg = cfg;
    if (!place()) { S.k = 0; off(); return info; }
    axes(cam);
    const depth = S.at.distanceTo(cam.position), span = depth * 2 * Math.tan((cam.fov * RAD) / 2);
    let want = clamp(cfg.strength, 0, 1);
    if (play) want *= cfg.play > 0 ? cfg.play : 1;
    // a shot that asks for light gets it at any distance, unless it names a limit
    else if (!(asked && cfg.wide === SHOT_BASE.wide)) want *= framing(span, cfg.wide);
    if (snap) S.k = want;
    else S.k += (want - S.k) * (1 - Math.exp(-f.rdt / Math.max(0.02, cfg.fade ?? TUNE.shotFadeSec)));
    if (S.k < 0.01) { if (want < 0.01) S.k = 0; off(); return info; }

    if (!S.locked) {
      // heads settle over the first moments of a shot
      if (S.age < TUNE.shotSettleSec || changed || cfg.track === true) aim(cfg);
      else { toward(S.angle, S.el, S.side, S.dir); toward(cfg.rimAngle, cfg.rimElevation, S.side * (cfg.rimSide < 0 ? -1 : 1), S.rimDir); toward(35, 8, -S.side, S.fillDir); }
    }
    let dist = clamp(cfg.dist, 0.4, 8) + S.spread * 1.2;
    if (cfg.pos && pointOf(cfg.pos, g, _d)) { dist = clamp(_d.distanceTo(S.at), 0.3, 12); S.dir.subVectors(_d, S.at).normalize(); }

    // exposure: followed most of the way and without haste
    const steady = Math.max(0.05, R.steadyExposure || 1), live = clamp(R.exposure || steady, steady / 6, steady * 6);
    const exW = steady * Math.pow(live / steady, TUNE.shotExpose);
    S.ex = snap || !S.ex ? exW : S.ex + (exW - S.ex) * (1 - Math.exp(-f.rdt * 4));
    const inv = 1 / S.ex;

    let gain = Math.max(0, cfg.gain) * Math.pow(2, cfg.ev || 0);
    if (cfg.flicker) gain *= flicker(cfg.flicker, f.clock, 3, cfg.rate ?? 1);
    if (typeof cfg.pulse === 'function') { const p = +cfg.pulse(f.clock, g); if (Number.isFinite(p)) gain *= Math.max(0, p); }
    const tone = S.fixed ? 1 : S.group.length ? 0.5 + 0.5 * toneOf(S.who.fig) : toneOf(S.who.fig);
    const level = keyLevel(st.key) * inv * Math.pow(2, -(f.lowered || 0));
    // the further round the key sits, the less of it the lens sees
    const round = cfg.pos ? 1 : 1 + TUNE.shotRound * smooth(60, 120, S.angle);
    const key = Math.max(0, cfg.key) * level * gain * tone * round;

    // colours
    const m = S.m, fillC0 = raw.fill || {};
    const baseKey = rgbOf(fillC0.color ?? '#fff4e8'), baseRim = rgbOf(fillC0.rimColor ?? '#d8ecff');
    let kc, rc, fc;
    if (cfg.color !== undefined) kc = rgbOf(cfg.color);
    else {
      const src = S.src?.c || (lum(m.all) > 1e-6 ? m.all : m.amb), h = hue(src, 1.3), t = clamp(cfg.tint, 0, 1);
      kc = baseKey.map((v, i) => v + (h[i] - v) * t);
    }
    if (cfg.rimColor !== undefined) rc = rgbOf(cfg.rimColor);
    else {
      const back = m.src.filter(s => s.d.dot(S.rimDir) > 0.5).sort((a, b) => b.w - a.w)[0];
      const h = hue(back ? back.c : m.amb, 1.6), t = clamp(cfg.tint, 0, 1) * 0.7;
      rc = baseRim.map((v, i) => v + (h[i] - v) * t);
    }
    if (cfg.fillColor !== undefined) fc = rgbOf(cfg.fillColor);
    else { const h = hue(m.amb, 1.4); fc = kc.map((v, i) => v + (h[i] - v) * 0.6); }

    // what stays of the scene's light
    const ref = Math.max(key / round, level * 0.5 * gain);
    const wantFill = Math.max(0, cfg.fill) * ref;
    const keep = clamp(cfg.keep, 0, 1.5);
    let keepL = keep, keepS = cfg.keepSun ?? keep;
    if (!cfg.fixedKeep) {
      // hold what is left of the lamps to a share of the key
      const cap = ref * TUNE.shotKeepMax;
      if (m.direct * keepL > cap) keepL = cap / m.direct;
      if (cfg.keepSun === undefined && m.sun * keepS > cap * 1.5) keepS = (cap * 1.5) / m.sun;
    }
    const ambL = lum(m.amb);
    const B = balanceFill(wantFill, ambL, cfg.keepAmbient ?? keep, !!cfg.fixedKeep || cfg.keepAmbient !== undefined);
    const k = S.k;

    // the key
    const reach = Math.max(0.3, cfg.reach) + S.spread;
    const soft = Math.max(0.1, cfg.soft);
    lights.rig.length = 0;
    let tile = -1;
    if (key > 0) {
      if (cfg.shadow !== false && !D.nofaceshadow && R.q.faceShadow && !S.fixed) {
        const casters = [];
        const rad = S.group.length ? S.spread + 0.6 : clamp(span * 0.6, 0.32, 0.9);
        _b.copy(S.at); if (!S.group.length && !cfg.part) _b.addScaledVector(S.axis, -rad * 0.35);
        for (const c of cands) if (c.fig === S.who.fig || c.p.distanceTo(S.at) < rad + 0.5) casters.push(c.fig.root);
        _c.copy(S.at).addScaledVector(S.dir, Math.max(dist, rad * 1.8));
        tile = shadows.faceShadow(_c, _b, rad, casters, TUNE.shotSoftM * soft * (rad / 0.4) ** 0.5);
      }
      const it = rigItem(S.at, S.dir, dist, kc, key * k, { flags: 4 | (tile >= 0 ? (tile + 1) << 4 : 0), reach, rad: 0.1 * soft, spec: cfg.specular, width: 1.1 + S.spread });
      lights.rig.push(it);
      if (cfg.spill > 0) lights.rig.push(rigItem(S.at, S.dir, dist, kc, key * k * cfg.spill, { flags: 8 | (tile >= 0 ? (tile + 1) << 4 : 0), reach: reach * 2.5, rad: 0.1 * soft, spec: 0.5, width: 1.4 + S.spread }));
    }
    globals.get(G.SHOT7)[3] = 0;
    if (S.other && S.other.fig.root.visible && !S.other.fig.disposed && key > 0) {
      facePose(S.other.fig, S.other.a, _b, _c, _d);
      const d2 = _e.copy(S.dir);
      // the second face takes its key a little more from the front
      d2.lerp(_a.subVectors(cam.position, _b).normalize(), 0.2).normalize();
      lights.rig.push(rigItem(_b, d2, 1.2, kc, (key / tone) * toneOf(S.other.fig) * cfg.second * k, { flags: 4, reach: 0.9, rad: 0.1 * soft, spec: cfg.specular * 0.7, width: 0.7 }));
      globals.set(G.SHOT7, _b.x, _b.y, _b.z, 0.6);
    }
    if (cfg.pool > 0) {
      if (!(cfg.poolAt && pointOf(cfg.poolAt, g, _b))) _b.copy(S.at).addScaledVector(S.toCam, -Math.min(S.behind, 5)).addScaledVector(S.right, -S.side * 0.5).addScaledVector(S.axis, 0.1);
      const pc = cfg.poolColor !== undefined ? rgbOf(cfg.poolColor) : kc, w = cfg.poolSize ?? 1.1;
      const it = rigItem(_b, toward(45, 30, S.side, _c), 2.5, pc, cfg.pool * level * gain * k, { flags: 8, reach: 3, rad: 0.3, spec: 0.3, width: w });
      it.co = Math.cos(Math.atan(w / 2.5) * 1.3); it.ci = Math.cos(Math.atan(w / 2.5) * 0.3);
      lights.rig.push(it);
    }

    // body axis for the region
    _a.set(0, 0, 0);
    const hips = !S.group.length && S.who?.fig.bones?.hips;
    if (hips) { hips.getWorldPosition(_a).sub(S.at); _a.multiplyScalar(2.2); } else _a.set(0, -1.4, 0);
    globals.set(G.SHOT0, S.at.x, S.at.y, S.at.z, k);
    globals.set(G.SHOT1, _a.x, _a.y, _a.z, 0.75 + S.spread);
    globals.set(G.SHOT2, keepL, keepS, B.keep, cfg.keepReflections ?? clamp(0.45 + keep, 0, 1));
    const add = B.add * Math.PI;
    globals.set(G.SHOT3, fc[0] * add, fc[1] * add, fc[2] * add, 0);
    globals.set(G.SHOT4, S.fillDir.x, S.fillDir.y, S.fillDir.z, 0.6);
    globals.set(G.SHOT5, S.rimDir.x, S.rimDir.y, S.rimDir.z, TUNE.shotRimPower);
    const rim = Math.max(0, cfg.rim) * level * gain * TUNE.shotRim * Math.sqrt(tone);
    globals.set(G.SHOT6, rc[0] * rim, rc[1] * rim, rc[2] * rim, reach);
    const s8 = globals.get(G.SHOT8); s8[2] = 1; s8[3] = typeof cfg.shadow === 'number' ? clamp(cfg.shadow, 0, 1) : 1;
    // inside the rig the light is meant as given
    globals.get(G.SKIN)[3] = tile >= 0 ? TUNE.shotUnshape : TUNE.shotUnshapeOpen;
    globals.set(G.SKIN2, sc ?? TUNE.shotSkinColor, se ?? TUNE.shotSkinExposure, lower, 0);

    Object.assign(info, { on: true, strength: k, subject: S.who?.a || S.who?.fig || null, second: S.other?.a || null, side: S.side, angle: S.angle, elevation: S.el, key: key * S.ex, fill: wantFill * S.ex, rim: rim * S.ex, keep: keepL, source: S.src ? S.src.name || (S.src.l ? 'lamp' : 'sun') : null, shadow: tile >= 0, preset: cfg.preset || 'auto' });
    S.at.toArray(info.pos); S.dir.toArray(info.dir); info.color = kc;
    return info;
  };
  return api;
}
