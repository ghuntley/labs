// Light on the people a shot is about. The scene's own light is turned down on them and replaced by a key from
// the side the set's light comes from, a controlled fill and one restrained rim. See README.md, "Shot lighting".
import * as THREE from './three.js';
import { SEAMS } from './seams.js';
import { SL, LU, put, putC, putV } from './light.js';
import { Redraw, DepthMats } from './redraw.js';
import { GT } from './tuning.js';

const RAD = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lum = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);

// `key` and `rim` 1 are the normal level for the place; `fill` is the shadow side as a share of the key.
export const SHOT_BASE = {
  strength: 1, gain: 1, ev: 0, key: 1, fill: 0.2, rim: 1,
  angle: 52, elevation: 26, range: [40, 70],
  rimAngle: 130, rimElevation: 28, rimSide: -1,
  dist: 1.8, soft: 1, shadow: 1, reach: 1.3, specular: 0.8,
  keep: 0.3, motivate: 0.6, tint: 0.45, second: 0.85, group: true, play: 0, flicker: 0,
  wide: [GT.shotFullM, GT.shotGoneM],
};
export const SHOT_PRESETS = {
  auto: {},
  three: { angle: 45, range: [38, 55], elevation: 30 },
  side: { offFace: 80, angle: 80, range: [72, 92], elevation: 20, fill: 0.14 },
  back: { angle: 118, range: [108, 130], elevation: 24, key: 1.3, fill: 0.14, rim: 0.6 },
  front: { angle: 20, range: [10, 30], elevation: 22, fill: 0.25 },
  top: { angle: 50, range: [25, 110], elevation: 68, fill: 0.12, soft: 0.8 },
  under: { angle: 45, range: [30, 70], elevation: -25, fill: 0.1 },
  soft: { angle: 48, range: [38, 65], fill: 0.3, soft: 2.2, keep: 0.45, rim: 0.7 },
  hard: { soft: 0.4, fill: 0.1, keep: 0.15 },
  low: { offFace: 75, angle: 78, range: [68, 95], elevation: 30, key: 1.05, fill: 0.08, keep: 0.12, soft: 0.7, rim: 1.2, reach: 0.9 },
  silhouette: { angle: 150, range: [138, 165], key: 1.5, fill: 0.04, keep: 0.1, rim: 1.5, rimSide: 1 },
  natural: { strength: 0.6, key: 0.8, fill: 0.3, keep: 0.6, rim: 0.6, soft: 1.6 },
  fire: { angle: 62, range: [45, 85], elevation: -4, key: 1, fill: 0.1, keep: 0.2, color: 0xffb070, rimColor: 0x8ca8ff, rim: 1.6, flicker: 1, reach: 1, dist: 1.4, offFace: 72 },
  moon: { angle: 75, range: [60, 100], elevation: 35, key: 0.7, fill: 0.14, color: 0x8ea8ff, rimColor: 0xa8c0ff, rim: 1.4 },
  off: { off: true },
};

// Behind the gameplay camera the rig adds a broad, gentle key over the scene's own light, so the player reads.
export const SHOT_PLAY = { angle: 32, range: [20, 48], elevation: 28, key: 1.1, fill: 0.65, keep: 1, fixedKeep: true, rim: 1.1, soft: 1.8, reach: 2.2, motivate: 0.4, offFace: 180, second: 0.8, fixedEl: true, specular: 0.6 };

// Any accepted form as a plain object, or null when nothing was said.
export function normShot(d) {
  if (d === undefined || d === null) return null;
  if (d === false || d === 0) return { off: true };
  if (d === true) return {};
  if (typeof d === 'number') return Number.isFinite(d) ? { gain: Math.max(0, d) } : null;
  if (typeof d === 'string') return SHOT_PRESETS[d] ? { preset: d } : null;
  if (!isObj(d)) return null;
  const o = { ...d };
  if (o.angle !== undefined && o.range === undefined) o.range = [o.angle, o.angle];
  if (o.elevation !== undefined) o.fixedEl = true;
  if (o.keep !== undefined) o.fixedKeep = true;
  if (o.wide === true) o.wide = [1e3, 2e3]; else if (o.wide === false) o.wide = SHOT_BASE.wide; else if (typeof o.wide === 'number') o.wide = [o.wide * 0.5, o.wide];
  if (o.flicker === true) o.flicker = 1; else if (o.flicker === false) o.flicker = 0;
  if (o.shadow === true) o.shadow = 1; else if (o.shadow === false) o.shadow = 0;
  return o;
}
export const saysLight = d => { const n = normShot(d); return !!n && (Object.keys(n).length === 0 || Object.keys(n).some(k => k !== 'grade' && k !== 'fade')); };

// Later layers win. A preset replaces the fields it names.
export function mergeShot(base, ...layers) {
  const o = { ...base };
  for (const l of layers) {
    const n = normShot(l); if (!n) continue;
    if (n.off || n.preset === 'off') { o.off = true; if (n.grade !== undefined) o.grade = n.grade; continue; }
    if (saysLight(l)) o.off = false;
    const p = n.preset && SHOT_PRESETS[n.preset];
    if (p) { Object.assign(o, p); if (p.keep !== undefined) o.fixedKeep = false; if (p.elevation !== undefined) o.fixedEl = n.preset === 'fire' || n.preset === 'under' || n.preset === 'top'; }
    for (const k in n) if (n[k] !== undefined) o[k] = n[k];
  }
  return o;
}
export const framing = (span, wide = SHOT_BASE.wide) => 1 - smooth(wide[0], wide[1], span);

// lean: -1..1 where the set's light leans across the frame. turn: where the face points across it.
export function chooseSide(side, lean, turn, x = 0, was = 1) {
  if (side === 'right') return 1; if (side === 'left') return -1;
  if (typeof side === 'number' && side) return Math.sign(side);
  const short = Math.abs(turn) > 0.12 ? Math.sign(turn) : 0;
  if (side === 'short' && short) return short;
  if (side === 'broad' && short) return -short;
  const v = lean * 1.2 + clamp(turn, -1, 1) * 1.2;
  if (Math.abs(v) > 0.15) return Math.sign(v);
  if (Math.abs(x) > 0.15) return -Math.sign(x);
  return was || 1;
}
// src: angle of the motivating source or null. turn: degrees the face is turned toward the key's side.
export function keyAngle(cfg, src, turn) {
  let a = cfg.angle; const [lo, hi] = cfg.range || [a, a];
  if (hi <= lo) return a;
  if (src !== null && src !== undefined) a += (clamp(src, lo, hi) - a) * clamp(cfg.motivate, 0, 1);
  if (Math.abs(turn) < 120) {
    a = clamp(a + turn * 0.15, lo, hi);
    // never so far round that the face the lens sees falls into shadow
    if (hi <= 100) a = Math.max(Math.min(lo, 25), Math.min(a, turn + (cfg.offFace ?? GT.shotOffFaceDeg)));
  }
  return a;
}
// How much of the scene's ambient to keep, and how much fill to add, for the shadow side to land on `want`.
export function balanceFill(want, amb, keep, fixed) {
  let k = keep; if (!fixed && amb * k > want) k = want / Math.max(amb, 1e-6);
  return { keep: k, add: Math.max(0, want - amb * k) };
}

const WHITE = new THREE.Color(1, 1, 1);
const toC = (c, out) => (Array.isArray(c) ? out.setRGB(c[0], c[1], c[2]) : out.set(c));
// The hue of a light at unit luminance, its saturation held in check.
export function hue(c, out, most = 1.1) {
  const l = lum(c); if (!(l > 1e-8)) return out.setRGB(1, 1, 1);
  out.setRGB(c.r / l, c.g / l, c.b / l);
  const sp = Math.max(out.r, out.g, out.b) - Math.min(out.r, out.g, out.b);
  if (sp > most) out.lerp(WHITE, 1 - most / sp);
  return out;
}

const V3 = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const _a = V3(), _b = V3(), _c = V3(), _col = new THREE.Color();
const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

export class ShotRig {
  constructor(R) {
    this.R = R; this.standing = null; this.k = 0; this.who = this.other = null; this.side = 1; this.fresh = true; this.group = [];
    this.info = { on: false, strength: 0, subject: null, second: null, side: 1, angle: 0, elevation: 0, key: 0, fill: 0, rim: 0, keep: 1, pos: [0, 0, 0], dir: [0, 0, 1], color: [1, 1, 1], source: null, shadow: false, preset: 'auto' };
    for (const n of ['at', 'fwd', 'toCam', 'right', 'dir', 'rimDir', 'fillDir', 'pos', 'at2', 'fwd2', 'lockDir', 'mid']) this[n] = V3();
    this.kc = new THREE.Color(); this.fc = new THREE.Color(); this.rc = new THREE.Color(); this.srcC = new THREE.Color();
    this.angle = 55; this.el = 28; this.grade = undefined;
  }
  setQuality(size) {
    this.size = size;
    if (this.rt && this.rt.width !== size) { this.rt.depthTexture.dispose(); this.rt.dispose(); this.rt = null; }
    if (size && !this.rt) {
      this.rt = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
      this.rt.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
      this.rt.depthTexture.minFilter = this.rt.depthTexture.magFilter = THREE.NearestFilter;
      this.redraw ||= new Redraw(this.R.r); this.depth ||= new DepthMats();
      this.scam ||= new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
      this.pick ||= (m, o) => (o.castShadow || o.userData.castShadow ? this.depth.of(m, o) : null);
    }
    if (this.rt) LU.sbShadow.value = this.rt.depthTexture;
  }
  set(d) { this.standing = d ?? null; this.fresh = true; return this.info; }
  clear() { this.standing = null; this.simSeen = this.R.view?.g?.shotLight; this.sim = null; this.k = 0; this.who = this.other = null; this.group = []; this.fresh = true; this.grade = undefined; this.depth?.clear(); this.off(); }
  off() {
    put(SL.shot, 0, 1, 1, 1); put(SL.shad, 0, 0, 0, 0);
    const S = SEAMS.shot; S.subject = null; S.key.setRGB(0, 0, 0); S.fill.setRGB(0, 0, 0); S.rim.setRGB(0, 0, 0);
    Object.assign(this.info, { on: false, strength: 0, subject: null, second: null, shadow: false });
  }

  pose(a, out, fwd) {
    const b = this.R.view.body(a), so = b?.socket?.('eyes');
    const y = a.yaw + (a.st?.backwards ? Math.PI : 0); fwd.set(Math.sin(y), 0, Math.cos(y));
    if (so && so !== b.root) {
      so.updateWorldMatrix(true, false); out.setFromMatrixPosition(so.matrixWorld);
      _a.set(0, 0, 1).transformDirection(so.matrixWorld); _a.y = 0;
      if (_a.lengthSq() > 0.1) fwd.copy(_a.normalize());
    } else { const e = a.eye; out.set(e.x, e.y, e.z); }
    return b;
  }

  // The sources around a point: where their light leans and what colour it has.
  measure(p, cfg, g) {
    const R = this.R, lean = V3(); let total = 0, best = null, bw = 0, direct = 0;
    const col = new THREE.Color(0, 0, 0), take = (d, w, c, name, fire) => {
      if (!(w > 1e-5)) return;
      lean.addScaledVector(d, w); total += w; col.r += c.r * w; col.g += c.g * w; col.b += c.b * w;
      // a source off to the side motivates better than one straight overhead
      const s = w * (0.35 + 0.65 * Math.hypot(d.x, d.z));
      if (s > bw) { bw = s; best = { d: d.clone(), c: c.clone(), name, fire }; }
    };
    const sun = R.sun.intensity * lum(R.sun.color), baked = R.gi?.on && R.inside;
    if (sun > 0.01 && !baked) take(R.sunDir, sun * (R.inside ? 0.25 : 1), R.sun.color, 'sun');
    for (const l of R.sources()) {
      _b.subVectors(l.pos, p); const d2 = _b.lengthSq(), r = l.range || 14;
      if (d2 > r * r * 1.5 || d2 < 0.01) continue;
      const w = l.i / Math.max(0.5, d2 ** 0.8) * (1 - smooth(r * 0.6, r * 1.2, Math.sqrt(d2)));
      direct += w; take(_b.normalize(), w, l.color, l.name || 'lamp', l.fire);
    }
    const gi = R.gi?.lean?.(p, _c);
    if (gi > 0) { // what the bake says arrives here outweighs the guess from nearby lamps
      const w = Math.max(gi, total); lean.addScaledVector(_c, w); total += w;
      if (!best) best = { d: _c.clone(), c: R.ambientAt(p).c.clone(), name: 'bake' };
    }
    let named = null;
    if (cfg.from !== undefined && cfg.from !== null) {
      const l = typeof cfg.from === 'string' && R.sources().find(q => q.name === cfg.from);
      let q = l ? l.pos : null;
      if (!q) try { q = Array.isArray(cfg.from) && cfg.from.length === 3 ? { x: cfg.from[0], y: cfg.from[1], z: cfg.from[2] } : g.pos(cfg.from); } catch { q = null; }
      if (q) { named = V3().set(q.x - p.x, q.y - p.y, q.z - p.z); if (named.lengthSq() > 1e-4) { named.normalize(); lean.copy(named); total = 1; best = { d: named, c: l ? l.color.clone() : best?.c || R.sun.color.clone(), name: String(l?.name || 'from'), fire: l?.fire }; } }
    }
    if (total > 0) col.multiplyScalar(1 / total); else col.copy(R.sun.color);
    return { lean: total > 0 ? lean.multiplyScalar(1 / total) : lean, src: best, col, direct, named: !!named, amb: R.ambientAt(p) };
  }

  update(dt) {
    const R = this.R, V = R.view, S = R.shot, g = V?.g;
    if (!S || !g) { this.k = 0; this.off(); return; }
    if (g.shotLight !== this.simSeen) { this.simSeen = this.sim = g.shotLight; }
    const base = R.shotBase || SHOT_BASE, own = S.light;
    const playing = !S.cine && (base.play > 0 || this.standing?.play > 0 || this.sim?.play > 0) && !saysLight(own);
    const cfg = this.cfg = playing ? mergeShot({ ...base, ...SHOT_PLAY, ...(base.playLight || {}) }, this.sim, this.standing, own) : mergeShot(base, this.sim, this.standing, own);
    this.grade = own && isObj(own) ? own.grade : undefined;
    const said = saysLight(own);
    const find = w => { if (!w) return null; const a = typeof w === 'string' ? g.thing(w, true) : w; return a?.isActor && !a.gone && a.visible !== false && !a.feed ? a : null; };
    let who = cfg.off ? null : find(cfg.subject) || find(S.subject) || (!S.cine && cfg.play > 0 ? find(g.player) : null);
    const cam = R.cam;
    let want = 0;
    if (who) {
      this.pose(who, this.at, this.fwd);
      const k = clamp((who.h || 1.8) / 1.8, 0.55, 1.4), span = 2 * this.at.distanceTo(cam.position) * Math.tan(cam.fov * RAD / 2) / k;
      want = clamp(cfg.strength, 0, 1) * (said ? (cfg.wide === base.wide ? 1 : framing(span, cfg.wide)) : framing(span, cfg.wide));
      if (!S.cine && !said) want = cfg.play > 0 ? clamp(cfg.strength, 0, 1) * Math.max(cfg.play, base.play || 0) * framing(span, cfg.wide !== base.wide ? cfg.wide : [GT.shotPlayFullM, GT.shotPlayGoneM]) : 0;
      if (who.fx?.holo || who.fx?.ghost || who.fx?.gold) want = 0;
    }
    const cut = R.cut || S.cut || this.fresh;
    if (want <= 0.001 && (cut || this.k <= 0.001 || !this.who || this.who.gone)) { this.k = 0; this.who = this.other = null; this.fresh = true; this.off(); return; }
    if (want <= 0.001) { who = this.who; this.pose(who, this.at, this.fwd); }
    const changed = who !== this.who || own !== this.desc || this.sim !== this.desc2 || this.standing !== this.desc3;
    const snap = cut || (changed && this.k <= 0.001);
    this.who = who;

    // who else shares the light
    if (snap || changed || (this.age += dt) > 1) {
      this.age = 0;
      let other = find(cfg.with) || find(S.with);
      const inView = a => { _a.set(a.x, a.eye.y, a.z).project(cam); return Math.abs(_a.x) < 1.05 && Math.abs(_a.y) < 1.1 && _a.z < 1; };
      if (other === who || (other && !cfg.with && !inView(other))) other = null;
      this.group = [];
      if (cfg.group !== false) {
        let bd = GT.shotGroupM;
        for (const a of g.actors.values()) {
          if (a === who || a.feed || !a.visible || a.gone) continue;
          const d = Math.hypot(a.x - who.x, a.z - who.z); if (d > GT.shotGroupM * 1.3 || !inView(a)) continue;
          this.group.push(a);
          const s = d + (a.o?.extra ? 1 : 0) - (a.talk ? 1 : 0);
          if (!cfg.with && !find(S.with) && s < bd) { bd = s; other = a; }
        }
      }
      if (cfg.second <= 0) { other = null; this.group = []; }
      this.other = other;
    }
    if (this.other && (this.other.gone || !this.other.visible)) this.other = null;

    // the frame around the subject
    const toCam = this.toCam.subVectors(cam.position, this.at); toCam.y = 0; if (toCam.lengthSq() < 1e-6) toCam.copy(this.fwd); toCam.normalize();
    const right = this.right.crossVectors(UP, toCam).normalize(); // screen right
    const turn = this.fwd.dot(right), turnDeg = Math.atan2(turn, this.fwd.dot(toCam)) / RAD;
    if (snap || changed) {
      this.desc = own; this.desc2 = this.sim; this.desc3 = this.standing;
      const m = this.m = this.measure(this.at, cfg, g);
      // firelight nearby turns the default into firelight
      this.fire = !!m.src?.fire && (!cfg.preset || cfg.preset === 'moon') && (cfg.color === undefined || cfg.preset === 'moon');
      const C = this.fire ? (this.cfg = mergeShot(cfg, 'fire', cfg.fire)) : cfg;
      _a.copy(this.at).project(cam);
      this.side = chooseSide(C.side, m.lean.dot(right), turn, _a.x, this.side);
      const src = m.src ? Math.acos(clamp(_b.set(m.src.d.x, 0, m.src.d.z).normalize().dot(toCam), -1, 1)) / RAD : null;
      this.angle = keyAngle(m.named ? { ...C, motivate: 1 } : C, src, turnDeg * this.side);
      this.el = C.elevation;
      if (!C.fixedEl && m.src) this.el += (clamp(Math.asin(clamp(m.src.d.y, -1, 1)) / RAD, 12, 45) - this.el) * C.motivate * 0.5;
      hue(m.src ? _col.copy(m.col).lerp(m.src.c, 0.5) : m.col, this.srcC);
      this.locked = C.lock === 'world' || (C.lock !== 'camera' && !!g.cam.s?.orbit);
      this.place(C, this.lockDir);
      this.fresh = false;
    } else if (this.fire) this.cfg = mergeShot(cfg, 'fire', cfg.fire);
    const C = this.cfg;
    const rate = 1 - Math.exp(-dt * 3 / Math.max(0.02, C.fade ?? GT.shotFadeS));
    this.k = snap ? want : this.k + (want - this.k) * rate;
    if (this.locked) this.dir.copy(this.lockDir); else this.place(C, this.dir);

    const k = clamp((who.h || 1.8) / 1.8, 0.5, 1.6);
    let exact = false;
    if (C.pos) { this.pos.set(C.pos[0] ?? C.pos.x, C.pos[1] ?? C.pos.y, C.pos[2] ?? C.pos.z); this.dir.subVectors(this.pos, this.at).normalize(); exact = true; }
    else this.pos.copy(this.at).addScaledVector(this.dir, C.dist * k);
    const dist = Math.max(0.3, this.pos.distanceTo(this.at));

    // levels, in irradiance, held steady against the exposure of the place
    const t = R.time, fl = C.flicker ? 1 + C.flicker * GT.shotFlickerK * (V.opts?.flash ?? 1) * (Math.sin(t * 9.1) * 0.5 + Math.sin(t * 14.3 + 1) * 0.3 + Math.sin(t * 3.7) * 0.4) : 1;
    const level = GT.shotKeyI * (R.shotLevel ?? 1) / Math.max(0.2, R.exposure || 1) * C.gain * 2 ** C.ev;
    const keyI = level * C.key * fl;
    if (C.color !== undefined) hue(toC(C.color, _col), this.kc, 1.6); else this.kc.copy(WHITE).lerp(this.srcC, clamp(C.tint, 0, 1));
    const amb = this.m.amb, bal = balanceFill(level * C.key * C.fill, amb.l, C.keep, C.fixedKeep);
    if (C.fillColor !== undefined) hue(toC(C.fillColor, _col), this.fc, 2); else hue(amb.c, this.fc, 0.8).lerp(this.kc, 0.4);
    if (C.rimColor !== undefined) hue(toC(C.rimColor, _col), this.rc, 2); else hue(R.rimBase || WHITE, this.rc, 0.8).lerp(this.kc, 0.3);
    const rimI = level * C.rim * 0.75;
    const ra = C.rimAngle * RAD * this.side * (C.rimSide < 0 ? -1 : 1), re = C.rimElevation * RAD;
    this.rimDir.copy(toCam).multiplyScalar(Math.cos(ra)).addScaledVector(right, Math.sin(ra)).multiplyScalar(Math.cos(re)); this.rimDir.y = Math.sin(re);
    this.fillDir.copy(toCam).addScaledVector(right, -0.8 * this.side); this.fillDir.y = 0.25; this.fillDir.normalize();

    const keepL = C.fixedKeep ? C.keep : Math.min(C.keep, 0.5);
    put(SL.shot, this.k, keepL, C.keepSun ?? keepL, bal.keep);
    const cap = (i, a, p, share, wide = 0) => {
      const s = clamp((a.h || 1.8) / 1.8, 0.5, 1.6);
      put(i, p.x, p.y, p.z, 0.62 * s + wide);
      put(i + 1, p.x, Math.min(p.y - 0.3, a.y + 0.25 * s), p.z, share);
    };
    cap(SL.capA, who, this.at, 1);
    if (this.other) {
      this.pose(this.other, this.at2, this.fwd2);
      let wide = 0;
      if (this.group.length > 1) { // several more: one wider pool over them
        this.mid.set(0, 0, 0); let n = 0;
        for (const a of this.group) if (!a.gone) { this.mid.x += a.x; this.mid.y += a.eye.y; this.mid.z += a.z; n++; }
        if (n) { this.mid.multiplyScalar(1 / n); for (const a of this.group) wide = Math.max(wide, Math.hypot(a.x - this.mid.x, a.z - this.mid.z)); this.at2.copy(this.mid); }
      }
      cap(SL.capC, this.other, this.at2, C.second * (S.kind === 'ots' && !cfg.with ? 0.5 : 1), Math.min(wide, 1.5));
    } else put(SL.capD, 0, 0, 0, 0);
    if (exact) putV(SL.key, this.pos, -dist); else putV(SL.key, this.dir, dist);
    putC(SL.keyC, this.kc, C.reach * k, keyI);
    putV(SL.fill, this.fillDir, 0); putC(SL.fillC, this.fc, 0, bal.add * 1.25);
    putV(SL.rim, this.rimDir, 0); putC(SL.rimC, this.rc, 0, rimI);
    R.rigMisc(C.specular, C.keepRefl ?? 0.85);

    // shadow across the face
    const sh = this.rt && C.shadow > 0 && keyI > 0 && this.k > 0.05 ? C.shadow : 0;
    if (sh) this.shadow(C, k, sh); else put(SL.shad, 0, 0, 0, 0);

    const O = SEAMS.shot; O.subject = who; O.keyDir.copy(this.dir); O.key.copy(this.kc).multiplyScalar(keyI * this.k); O.fill.copy(this.fc).multiplyScalar(bal.add * this.k); O.rim.copy(this.rc).multiplyScalar(rimI * this.k);
    Object.assign(this.info, { on: true, strength: this.k, subject: who.id, second: this.other?.id || null, side: this.side, angle: this.angle, elevation: this.el, key: keyI, fill: bal.add, rim: rimI, keep: bal.keep, source: this.m.src?.name || null, shadow: !!sh, preset: C.preset || 'auto' });
    this.pos.toArray(this.info.pos); this.dir.toArray(this.info.dir); this.kc.toArray(this.info.color);
  }
  place(C, out) {
    const a = this.angle * RAD * this.side, e = this.el * RAD;
    out.copy(this.toCam).multiplyScalar(Math.cos(a)).addScaledVector(this.right, Math.sin(a)).multiplyScalar(Math.cos(e)); out.y = Math.sin(e);
    return out.normalize();
  }
  shadow(C, k, sh) {
    const V = this.R.view, c = this.scam;
    _c.copy(this.at); _c.y -= 0.25 * k; let r = 0.75 * k;
    const cast = [this.who];
    if (this.other) { const d = this.at.distanceTo(this.at2); if (d < 3) { _c.lerp(_a.copy(this.at2).setY(this.at2.y - 0.25), 0.5); r += d / 2; cast.push(this.other); for (const a of this.group) if (!cast.includes(a) && cast.length < 5) cast.push(a); } }
    c.left = c.bottom = -r; c.right = c.top = r; c.near = 0.1; c.far = 6 + r * 2;
    c.position.copy(_c).addScaledVector(this.dir, 3 + r); c.up.set(0, 1, 0); if (Math.abs(this.dir.y) > 0.98) c.up.set(0, 0, 1);
    c.lookAt(_c); c.updateMatrixWorld(); c.updateProjectionMatrix();
    LU.sbShadowM.value.multiplyMatrices(BIAS, c.projectionMatrix).multiply(c.matrixWorldInverse);
    for (const a of cast) { const b = V.body(a); if (b?.root) { b.root.updateMatrixWorld(); this.redraw.tree(b.root, this.pick); } }
    this.redraw.render(c, this.rt);
    const depth = c.far - c.near;
    put(SL.shad, Math.min(1, sh), 1 / this.size, Math.max(1.5 / this.size, GT.shotShadowSoftM * C.soft / (2 * r)), GT.shotShadowBiasM * (r / 0.75) / depth);
  }
}
