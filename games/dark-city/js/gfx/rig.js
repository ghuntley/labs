// Light rigged for the people in a staged shot. The scene's own light is turned down around the
// subject and a key comes in from the side the set's lamps stand on, in their colour, with a little
// fill and one restrained rim. See "Light on faces" in README.md.
import * as THREE from '../vendor/three.js';
import { RIG_BASE, RIG_LOOKS, BOXED, mergeRig, saysLight, placeKey, hue, keyLevel, lum } from './rigspec.js';
import { GOBOS, flicker } from './lights.js';
import { v3, col } from './extras.js';

const RAD = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ease = (a, b, k) => a + (b - a) * k;
const V = () => new THREE.Vector3();
const rgb = c => (Array.isArray(c) ? c : col(c).toArray());
const GCOUNT = { 1: 10, 2: 2, 3: 5, 4: 1, 5: 3, 6: 8, 7: 4 };

const HAT = /hat|fedora|homburg|bowler|cloche|newsboy|cap$|helmet/;
const hatted = s => { const f = s?.fig; if (!f) return false; if (f.hat !== undefined) return !!f.hat; const w = f.def?.wear; return Array.isArray(w) && w.some(x => { const n = String(Array.isArray(x) ? x[0] : x); return HAT.test(n) && !/soda|maid/.test(n); }); };

const COLLAR = /carapace|collar|cape/;
const collared = s => { const f = s?.fig; if (!f) return false; if (f.collar !== undefined) return !!f.collar; const w = f.def?.wear; return Array.isArray(w) && w.some(x => COLLAR.test(String(Array.isArray(x) ? x[0] : x))); };

const OPEN = { gain: 1, fill: 1, soft: 1, shadow: 1 };

export class ShotRig {
  // ctx: { look(), exposure(), ambient(p), interior(), env(), trim() }
  constructor(R, G, lamps, ctx) {
    Object.assign(this, { R, G, lamps, ctx });
    this.U = G.uRig.value;
    this.over = undefined; this.w = 0; this.info = { on: false };
    this.H = V(); this.H2 = V(); this.C = V(); this.right = V(); this.fwd = V(); this.dir = V(); this.held = V(); this.key = V(); this.ax = V();
    this.t = V(); this.t2 = V(); this.casters = [];
    this.level = 0; this.colr = [1, 1, 1]; this.shotKey = null; this.who = null; this.spec = null; this.trim = null;
  }
  clear() { this.over = undefined; this.w = 0; this.who = null; this.shotKey = null; this.off(); this.trim = null; }
  off() { this.U[0].w = 0; this.U[9].w = 0; this.lamps.duck = 1; this.who = null; this.lamps.atlas?.setFace(null); this.info = { on: false }; this.w = 0; }

  find(shot, id) {
    if (!id) return null;
    const all = [shot.subject, ...(shot.others || [])].filter(Boolean);
    return all.find(s => s === id || s.id === id || s.a === id || s.model === id || (id === 'me' && s.a && s.fig?.state?.game?.me === s.a)) || null;
  }
  // Where the face is and which way it points.
  face(s, out, fwd) {
    v3(s.head, out);
    if (s.fwd) fwd.set(s.fwd[0], s.fwd[1] || 0, s.fwd[2]); else fwd.set(Math.sin(s.yaw || 0), 0, Math.cos(s.yaw || 0));
    const f = s.fig, b = f?.bones && f.B ? f.bones[f.B.head] : null;
    if (b) { const e = b.matrixWorld.elements; this.t.set(e[8], e[9], e[10]); if (this.t.lengthSq() > 1e-6) { fwd.copy(this.t).normalize(); if (f.faceOff?.isVector3) out.addScaledVector(fwd, f.faceOff.z * 0.6).y += f.faceOff.y * 0.5; } }
    return out;
  }

  // The light of the set that matters most at p.
  survey(p) {
    const L = this.lamps, sum = [0, 0, 0], dir = V(), fillSum = [0, 0, 0];
    let best = null, bw = 0, total = 0, fills = 0;
    const baker = this.R.baker;
    for (const l of L.cand || []) {
      if (l.flash || l.obj.userData.fxOwn) continue;
      const k = L.at(l, p); if (k <= 0) continue;
      const c = l.c;
      if (l.fill) { const o = l.obj.color, q = k * l.full; fillSum[0] += o.r * q; fillSum[1] += o.g * q; fillSum[2] += o.b * q; fills += (0.2126 * o.r + 0.7152 * o.g + 0.0722 * o.b) * q; continue; }
      let vis = 1;
      if (baker?.visible && l.bake) { try { vis = clamp(+baker.visible(l, p.toArray()) || 0, 0, 1); } catch { vis = 1; } }
      const e = lum(c) * k * vis; if (e <= 1e-5) continue;
      for (let i = 0; i < 3; i++) sum[i] += c[i] * k * vis;
      total += e;
      const w = e * (l.shadow ? 1.3 : 1) * (l === this.src ? 1.4 : 1);
      if (w > bw) { bw = w; best = l; }
    }
    const key = this.R.key, sun = this.G.uSunCol.value;
    let sunE = key.intensity > 0 ? lum([sun.r, sun.g, sun.b]) * (this.ctx.interior() ? 0.3 : 1) : 0;
    let src = null;
    if (best) { dir.subVectors(best.wp, p); src = { lamp: best, dir: dir.clone().normalize(), c: best.c.slice(), e: bw }; }
    if (sunE > 0) {
      sum[0] += sun.r * (sunE / key.intensity); sum[1] += sun.g * (sunE / key.intensity); sum[2] += sun.b * (sunE / key.intensity); total += sunE;
      if (sunE > bw) src = { lamp: 'sun', dir: this.G.uSunDir.value.clone(), c: [sun.r, sun.g, sun.b], e: sunE };
    }
    if (!src && baker?.sample) {
      try { const s = baker.sample(p.toArray()); if (s?.key?.dir) src = { lamp: s.key.lamp || 'bake', dir: v3(s.key.dir).normalize(), c: s.key.color || [1, 1, 1], e: lum(s.key.color || [0, 0, 0]) }; } catch { /* no sample */ }
    }
    return { src, sum, total, fills, fillSum };
  }

  update(dt, time, cam, shot, cut) {
    const tune = this.R.tune, E = this.ctx.env(), look = this.ctx.look();
    if (!shot || !tune.on.rig) { this.trim = null; if (this.w || this.info.on) this.off(); return; }
    const base = { ...RIG_BASE, ...(RIG_LOOKS[look.id] || {}) };
    const S = this.spec = mergeRig(base, ...(this.ctx.trim() || []), E.shotLight, shot.light, this.over);
    this.trim = S.trim ?? null;
    const asked = (saysLight(shot.light) || saysLight(this.over)) && !S.off;
    let subj = (S.subject !== undefined && this.find(shot, S.subject)) || shot.subject;
    const cine = !!shot.cine;
    if (S.off || (!subj && !S.at) || (!cine && !(S.play > 0))) { this.fadeOut(dt, cut); return; }

    const fresh = cut || shot.key !== this.shotKey || (subj?.id ?? 'at') !== this.who || this.w <= 0;
    const H = this.t2;
    if (S.at) { v3(S.at, H); this.fwd.subVectors(cam.position, H).normalize(); } else this.face(subj, H, this.fwd);
    if (S.part && subj?.fig?.bone && !S.at) subj.fig.bone(S.part, H);
    this.H.copy(H);
    const scale = clamp((subj?.fig?.height || subj?.a?.h || 1.8) / 1.8, 0.55, 1.3);

    // frame about the subject: C toward the lens, right across the screen
    const cp = cam.getWorldPosition(this.t);
    const dist = cp.distanceTo(this.H);
    const depth = Math.max(0.2, -this.t.copy(this.H).applyMatrix4(cam.matrixWorldInverse).z);
    const span = 2 * depth / cam.projectionMatrix.elements[5];
    let want = clamp(S.strength, 0, 1) * (cine ? 1 : clamp(S.play, 0, 1));
    if (!(asked && S.wide === base.wide)) want *= 1 - ss(S.wide[0] * scale, S.wide[1] * scale, span);
    if (want <= 0.001) { this.fadeOut(dt, cut); return; }

    this.C.subVectors(cam.position, this.H); this.C.y = 0;
    if (this.C.lengthSq() < 1e-4) this.C.set(cam.matrixWorld.elements[8], 0, cam.matrixWorld.elements[10]);
    this.C.normalize(); this.right.set(this.C.z, 0, -this.C.x); // screen right when looking along -C
    const azOf = d => Math.atan2(d.dot(this.right), d.dot(this.C)) / RAD;
    const elOf = d => Math.asin(clamp(d.y / (d.length() || 1), -1, 1)) / RAD;
    const dirOf = (az, el, out) => { const a = az * RAD, e = el * RAD, c = Math.cos(e); return out.set(0, Math.sin(e), 0).addScaledVector(this.C, Math.cos(a) * c).addScaledVector(this.right, Math.sin(a) * c); };

    const k = fresh ? 1 : 1 - Math.exp(-dt / Math.max(0.02, S.fade));
    if (fresh || (this.age += dt) > 0.5) {
      this.age = 0;
      if (fresh) this.src = null;
      const sv = this.sv = this.survey(this.H);
      let src = sv.src;
      if (S.from) {
        const named = typeof S.from === 'string' ? this.lamps.list.find(l => l.name === S.from || l.obj.name === S.from) : null;
        const at = named ? named.wp : Array.isArray(S.from) || S.from.isVector3 ? v3(S.from) : null;
        if (at) src = { lamp: named || 'from', dir: at.clone().sub(this.H).normalize(), c: named ? named.c.slice() : src?.c || [1, 1, 1], e: src?.e || 0 };
      }
      this.src = src?.lamp || null;
      const pose = S.at ? {} : { pitch: elOf(this.fwd), hat: hatted(subj), collar: collared(subj) };
      const P = placeKey(S.from ? { ...S, motivate: 1 } : S, src && { az: azOf(src.dir), el: elOf(src.dir), strong: !!S.from || src.lamp === 'sun' || (!!src.lamp?.shadow && src.e > sv.total * 0.5) }, azOf(this.fwd), fresh ? 0 : this.side, pose);
      this.side = P.side; this.place = P; this.source = src;
      dirOf(P.side * P.angle, P.elevation, this.want ||= V());
      if (fresh || S.lock === 'camera') this.held.copy(this.want);
      // level and colour
      const exp = Math.max(0.05, this.ctx.exposure());
      const nominal = tune.rigKey / exp * (subj?.alien ? tune.rigAlien : 1);
      const amb = this.ctx.ambient(this.H);
      const room = sv.total + sv.fills * 0.7 + lum(amb) * 0.5;
      this.wantLevel = keyLevel(nominal, room, S.follow) * exp;
      this.roomL = sv.total; this.roomA = lum(amb);
      const tintSrc = src ? src.c.map((c, i) => c / Math.max(lum(src.c), 1e-6) * 0.7 + (sv.total > 0 ? sv.sum[i] / sv.total : 1) * 0.3) : sv.fills > 0 ? sv.fillSum : lum(amb) > 0 ? amb : look.lampCol || [1, 1, 1];
      this.wantCol = hue(S.color !== undefined ? rgb(S.color) : tintSrc, S.color !== undefined ? 1 : S.tint);
      this.ambCol = hue(S.fillColor !== undefined ? rgb(S.fillColor) : lum(amb) > 1e-5 ? amb : this.wantCol, S.fillColor !== undefined ? 1 : Math.max(S.tint, 0.8));
      this.rimCol = hue(S.rimColor !== undefined ? rgb(S.rimColor) : look.rim && lum(look.rim) > 0 ? look.rim.map((c, i) => c / lum(look.rim) * 0.3 + this.wantCol[i] * 0.7) : this.wantCol, S.rimColor !== undefined ? 1 : S.tint);
    } else if (S.lock === 'camera') dirOf(this.side * this.place.angle, this.place.elevation, this.held);
    if (fresh) { this.level = this.wantLevel; this.colr = this.wantCol.slice(); this.w = want; }
    else { this.level = ease(this.level, this.wantLevel, k * 0.5); for (let i = 0; i < 3; i++) this.colr[i] = ease(this.colr[i], this.wantCol[i], k * 0.5); this.w = ease(this.w, want, 1 - Math.exp(-dt * 6)); }
    this.shotKey = shot.key; this.who = subj?.id ?? 'at';

    const lv = this.level / Math.max(0.05, this.ctx.exposure());
    const X = this.place.boxed ? BOXED : OPEN, gain = S.gain * 2 ** S.ev * X.gain;
    let I = lv * S.key * gain;
    if (S.flicker) I *= 1 + (flicker(S.flicker, time, 5, tune.flickerDepth, tune.flickerMaxHz) - 1) * (this.R.settings.flash ?? 1);
    const d = S.dist * scale;
    if (S.pos) { v3(S.pos, this.key); this.dir.subVectors(this.key, this.H).normalize(); } else { this.dir.copy(this.held); this.key.copy(this.H).addScaledVector(this.dir, d); }

    // body axis
    this.ax.set(0, -1, 0);
    const f = subj?.fig;
    if (f?.bone && !S.at) { f.bone('hips', this.t); this.t.sub(this.H); if (this.t.lengthSq() > 0.04 && this.t.lengthSq() < 2) this.ax.copy(this.t).normalize(); }

    const U = this.U, c = this.colr;
    U[0].set(this.H.x, this.H.y, this.H.z, this.w);
    U[1].set(this.ax.x, this.ax.y, this.ax.z, 0.45 * scale);
    U[2].set(this.key.x, this.key.y, this.key.z, S.reach * scale);
    let shadow = 0;
    const A = this.lamps.atlas;
    if (A?.face) {
      if (S.shadow > 0 && subj?.root && span < 2.6 * scale && tune.on.shadows) {
        this.casters.length = 0; this.casters.push(subj.root);
        A.setFace(this.key, this.t.copy(this.H).addScaledVector(this.ax, 0.12 * scale), 0.42 * scale, this.casters, S.soft * X.soft);
        shadow = A.face.first + 1;
      } else A.setFace(null);
    }
    U[3].set(c[0] * I, c[1] * I, c[2] * I, shadow);
    const F = lv * gain * S.fill * X.fill;
    U[4].set(this.ambCol[0] * F, this.ambCol[1] * F, this.ambCol[2] * F, 0);
    dirOf(-this.side * 50, 5, this.t); U[5].set(this.t.x, this.t.y, this.t.z, S.specular);
    dirOf(this.side * (S.rimSide < 0 ? -1 : 1) * S.rimAngle, S.rimElevation, this.t); U[6].set(this.t.x, this.t.y, this.t.z, 3.0);
    const Rm = lv * S.gain * 2 ** S.ev * S.rim * tune.rigRim * (subj?.alien ? 0.7 : 1);
    U[7].set(this.rimCol[0] * Rm, this.rimCol[1] * Rm, this.rimCol[2] * Rm, clamp(S.shadow * X.shadow, 0, 1));
    // however bright the room, what is left of it stays well below the key
    const cap = (k, have, most) => (S.keepCap === false || look.night < 0.5 ? k : Math.min(k, (most * lv) / Math.max(have, 1e-4)));
    const kl = cap(S.keep, this.roomL, S.keep * tune.rigKeepCap), ka = cap(Math.min(1, S.keep + 0.1), this.roomA, S.keep * tune.rigKeepCap * 0.5);
    U[8].set(S.keepLamps ?? kl, S.keepSun ?? kl, S.keepAmbient ?? ka, S.keepReflections ?? Math.min(1, S.keep + 0.3));
    const g = S.gobo ? (typeof S.gobo === 'number' ? S.gobo : GOBOS[S.gobo] || 0) : 0;
    U[12].set(clamp(S.outline, 0, 1), 0, g, S.slats || GCOUNT[g] || 4);
    const gs = d / (0.45 * scale); U[13].set(gs, gs, X.soft, S.eye * tune.rigEye * S.key);
    dirOf(this.side * 22, 14, this.t); U[14].set(this.t.x, this.t.y, this.t.z, subj?.alien ? 0.2 : 1);

    // a second face in the frame takes the same light
    let two = null;
    if (S.second > 0 && cine) {
      two = S.with !== undefined ? this.find(shot, S.with) : null;
      if (!two && S.with === undefined) for (const o of shot.others || []) {
        if (o === subj) continue;
        v3(o.head, this.t); const z = -this.t.applyMatrix4(cam.matrixWorldInverse).z;
        if (z > depth * 0.7 && z < depth * 1.8 + 0.5 && v3(o.head, this.t).distanceTo(this.H) < 4) { two = o; break; }
      }
    }
    if (two && two !== subj) {
      v3(two.head, this.H2);
      this.t.copy(this.H2).addScaledVector(this.dir, d);
      U[9].set(this.H2.x, this.H2.y, this.H2.z, this.w); U[10].set(this.t.x, this.t.y, this.t.z, S.reach * scale);
      const I2 = I * S.second; U[11].set(c[0] * I2, c[1] * I2, c[2] * I2, S.second);
    } else { two = null; U[9].w = 0; }

    this.lamps.duck = 1 - this.w * (1 - (S.legacy ?? tune.rigLegacy));
    this.info = { on: true, strength: this.w, subject: subj?.id ?? null, second: two?.id ?? null, preset: S.preset || 'auto', side: this.side, angle: this.place.angle, elevation: this.place.elevation,
      key: I, fill: F, rim: Rm, keep: S.keep, pos: this.key.toArray(), dir: this.dir.toArray(), color: c.slice(), source: this.source ? (typeof this.source.lamp === 'string' ? this.source.lamp : this.source.lamp?.name || 'lamp') : null, shadow: !!shadow, span, dist };
  }
  fadeOut(dt, cut) {
    if (cut || this.w <= 0.01) { if (this.w || this.info.on || this.U[0].w) this.off(); this.who = null; return; }
    this.w *= Math.exp(-dt * 6); this.U[0].w = this.w; if (this.U[9].w > 0) this.U[9].w = this.w;
    this.lamps.duck = 1 - this.w * (1 - this.R.tune.rigLegacy);
  }
}
