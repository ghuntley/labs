// Light set for each shot, and the lamps near the action that cast real shadows.
//
// The rig keys the people in frame from the side the room's own light comes from, in that light's colour,
// and lets the far side of the face fall away. It is strongest where the room alone would leave faces flat or murky.
import * as THREE from './three.js';
import { G } from './materials.js';
import { figLight } from './figlight.js';
import { R } from './tuning.js';

const V3 = () => new THREE.Vector3(), C = () => new THREE.Color();
const lum = c => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const setCol = (c, v) => (Array.isArray(v) ? c.setRGB(v[0], v[1], v[2]) : c.set(v));

function spot(size, shadow) {
  const l = new THREE.SpotLight(0xffffff, 0, 12, 0.5, 0.6, 1.5);
  if (shadow) { l.castShadow = true; l.shadow.mapSize.set(size, size); l.shadow.bias = -0.0006; l.shadow.normalBias = 0.012; l.shadow.radius = 3; l.shadow.camera.near = 0.3; l.shadow.camera.far = 14; l.shadow.autoUpdate = false; l.shadow.needsUpdate = true; }
  return l;
}

export class Lighting {
  constructor(view) {
    this.v = view; const q = view.q;
    this.on = q.mat > 0;
    this.subject = null; // { at: Vector3, n, spread, rig, cut } set by the stage each frame
    if (!this.on) return;
    const size = q.lampShadow || 0;
    // the key comes first, so that it is the first shadowed spot in every shader
    this.key = spot(size || 512, size > 0); this.key.name = 'key';
    this.lamps = []; for (let i = 0; i < (q.spots || 0); i++) this.lamps.push(spot(Math.max(512, size / 2), size > 0 && i < (q.lampShadows || 0)));
    for (const l of [this.key, ...this.lamps]) view.scene.add(l, l.target);
    this.k = 0; this.side = 1; this.az = 0; this.at = V3(); this.col = C(); this.dir = V3(); this.amb = C(); this.src = V3(); this.frame = 0;
    this.tmp = V3(); this.c2 = C(); this.c3 = C();
  }
  reset() { this.k = 0; this.subject = null; this.held = null; figLight.uShot.value.set(0, 0, 0, 0); figLight.uShotRim.value.setRGB(0, 0, 0); G.uKeyAt.value.w = 0; G.uPool.value.w = 0; figLight.uShotG.value.w = 0; if (this.key) { this.key.intensity = 0; for (const l of this.lamps) { l.intensity = 0; l.userData.l = null; } } }

  // What light reaches a point, and where most of it comes from.
  probe(p) {
    const v = this.v, vol = v.set?.vol, amb = this.amb.setRGB(0, 0, 0), src = this.src.set(0, 0, 0), col = this.c2.setRGB(0, 0, 0);
    let wsum = 0;
    if (v.indoor) {
      const A = G.uBake.value, B = G.uBake2.value;
      if (vol) {
        const s = vol.sample(p.x, p.y, p.z), e = (x, y, z) => { const t = vol.sample(x, y, z); return lum(A) * t[0] + lum(B) * t[1]; };
        amb.r = A.r * s[0] + B.r * s[1]; amb.g = A.g * s[0] + B.g * s[1]; amb.b = A.b * s[0] + B.b * s[1];
        const d = 0.8; src.set(e(p.x + d, p.y, p.z) - e(p.x - d, p.y, p.z), 0, e(p.x, p.y, p.z + d) - e(p.x, p.y, p.z - d)).multiplyScalar(4 / (lum(amb) + 0.2));
        col.copy(amb);
      }
      if (v.sun.intensity > 0.5) { src.x += v.sunDir.x * 0.6; src.z += v.sunDir.z * 0.6; col.lerp(this.c3.copy(v.sun.color).multiplyScalar(Math.max(lum(col), 0.05)), 0.5); }
    } else {
      const L = v.look, avg = v.skyAvg || [0.3, 0.3, 0.3];
      amb.setRGB(avg[0], avg[1], avg[2]).multiplyScalar(v.scene.environmentIntensity * Math.PI * 0.8);
      col.copy(amb).lerp(v.sun.color, 0.5);
      if (v.sun.intensity > 0.3) { src.set(v.sunDir.x, 0, v.sunDir.z).multiplyScalar(Math.min(2, v.sun.intensity)); }
    }
    for (const l of v.near || []) {
      const dx = l.p[0] - p.x, dy = l.p[1] - p.y, dz = l.p[2] - p.z, d = Math.hypot(dx, dy, dz) || 1; if (d > l.r * 1.3) continue;
      const w = l.i / (1 + d * d * 0.3); src.x += dx / d * w; src.z += dz / d * w;
      this.c3.set(l.c); col.r += this.c3.r * w * 0.5; col.g += this.c3.g * w * 0.5; col.b += this.c3.b * w * 0.5; wsum += w;
    }
    if (v.staging.mode === 'club' && v.staging.show) { const S = v.staging.show.cols; col.copy(S[0]).lerp(S[1], 0.3); }
    const m = Math.max(col.r, col.g, col.b);
    if (m < 1e-4) col.setRGB(1, 0.95, 0.9); else col.multiplyScalar(1 / m);
    // keep some of the room's colour without drowning the skin in it
    const vivid = clamp((0.35 - Math.min(col.r, col.g, col.b)) / 0.3, 0, 1); // a strongly coloured source keeps more of its colour
    col.lerp(this.c3.setRGB(1, 0.97, 0.93), v.staging.mode === 'club' ? 0.25 : R.keyNeutral * (1 - 0.6 * vivid));
    return col;
  }

  // Picks the bearing of the key, relative to the bearing from subject to lens.
  // It models the face from 40 to 70 degrees off its own facing, on the side turned from the lens where the room allows.
  choose(S, O, toCam) {
    const rel = wrap(Math.atan2(this.src.x, this.src.z) - toCam), strong = Math.hypot(this.src.x, this.src.z) > 0.15;
    const f = S.face !== undefined ? clamp(wrap(S.face - toCam), -1.6, 1.6) : 0;
    const short = Math.abs(f) > 0.2 ? Math.sign(f) : 0;
    let side = O.side ?? (strong && Math.abs(rel) > 0.3 && Math.abs(rel) < 2.8 ? Math.sign(rel) : short || 1);
    if (O.side === undefined && short && Math.abs(f) > 0.9) side = short; // in profile, light comes from ahead of the face
    this.side = side;
    if (O.angle !== undefined) { this.rel = O.angle; return; }
    // candidate bearings on the chosen side, scored by how they fall on the face
    let best = R.keyAngle, bs = -1e9;
    for (let a = R.keyAngleMin; a <= R.keyAngleMax + 1e-6; a += 0.1) {
      const off = Math.abs(wrap(side * a - f));
      let sc = -Math.abs(off - R.keyOffFace) * 2 - Math.abs(a - R.keyAngle) * 0.5;
      if (strong) sc -= Math.abs(wrap(side * a - rel)) * 0.25;
      if (sc > bs) { bs = sc; best = a; }
    }
    this.rel = best;
  }

  update(dt) {
    if (!this.on) return;
    const v = this.v, S = this.subject, cam = v.cam, o = S?.rig;
    this.frame++;
    const own = v.ins || v.look || {};
    const active = !!S && o !== false && own.rig !== false && !v.sea;
    const cut = S?.cut || this.k < 0.01;
    this.k = cut && active ? 1 : this.k + ((active ? 1 : 0) - this.k) * (1 - Math.exp(-(active ? 6 : 5) * dt));
    if (S?.cut && !active) this.k = 0;
    if (S) S.cut = false;
    this.pool(dt, cut);
    if (active) {
      const O = { ...(own.rig || {}), ...(o || {}) };
      if (cut) this.at.copy(S.at); else this.at.lerp(S.at, 1 - Math.exp(-8 * dt));
      const col = this.probe(this.at);
      if (O.color !== undefined) setCol(col, O.color);
      if (cut) this.col.copy(col); else this.col.lerp(col, 1 - Math.exp(-4 * dt));
      const toCam = Math.atan2(cam.position.x - this.at.x, cam.position.z - this.at.z);
      if (cut || this.held !== S.id) { this.held = S.id; this.choose(S, O, toCam); }
      if (O.side !== undefined) this.side = O.side; if (O.angle !== undefined) this.rel = O.angle;
      const az = toCam + this.side * this.rel;
      this.az = cut ? az : this.az + wrap(az - this.az) * (1 - Math.exp(-3 * dt));
      this.O = O; this.spread = S.spread || 0;
    }
    const P = this.O || {}, k = this.k;
    if (k < 0.005) { this.key.intensity = 0; G.uKeyAt.value.w = 0; figLight.uShot.value.w = 0; figLight.uShotG.value.w = 0; figLight.uShotRim.value.setRGB(0, 0, 0); return; }

    // The key is set for the exposure in use, and the light already on the subject is brought down to a share of it.
    const exp = v.exposure || 1, mode = v.staging.mode, fill = P.fill ?? 1;
    const have = lum(this.amb) * (v.indoor ? figLight.uFillK.value : 1) + (v.indoor ? lum(figLight.uFill.value) * Math.PI + (G.uProbe.value.w > 0.5 ? G.uFillL.value.y : 0) : 0);
    const aim = Math.pow(2, clamp(((v.aim ?? -3.6 - Math.log2(exp)) + Math.log2(exp) + 3.8) * 0.8, -1.5, 0.5)); // darker places keep darker faces
    let want, amb, lamp = 1, sun = 1, fall = R.keyFall, comp = R.keyComp;
    if (v.indoor) {
      want = R.keyIndoor * aim / exp * (mode === 'club' ? 0.7 : 1);
      want = Math.min(want, Math.max(want * R.keyFloor, have * R.keyMost)); // and a face in the dark is not floodlit
      amb = clamp(want * R.keyFill * fill / Math.max(have, 1e-3), 0.12, 1.3);
      lamp = clamp(R.keyLamps * fill, 0, 1.5); sun = clamp(R.keySun * (0.5 + fill * 0.5), 0, 1);
    } else if (v.look.night || mode === 'flood') {
      want = R.keyNight / exp * (mode === 'flood' ? 0.6 : 1); amb = clamp(0.8 * fill, 0, 1.5); lamp = 0.8; sun = 0.7;
    } else { // daylight: the sun stays the key; the rig adds shape under cloud and takes fill off the shaded side
      const hard = clamp((v.sun.intensity - 1.2) / 2, 0, 1);
      want = (R.keyDay / exp) * (1 - 0.6 * hard); amb = clamp((R.dayFill + 0.25 * hard) * fill, 0.2, 1.3); fall = R.keyFall * (1 - 0.4 * hard); comp = 0.5;
      sun = 1 - 0.15 * hard;
    }
    // wider shots take a gentler key
    const wide = 2 * cam.position.distanceTo(this.at) * Math.tan(cam.fov * Math.PI / 360);
    want *= (P.key ?? 1) * k * (P.key !== undefined ? 1 : 1 - 0.35 * clamp((wide - 1.5) / 3, 0, 1));
    const lift = P.lift ?? R.keyLift, dist = 2.6 + this.spread;
    this.dir.set(Math.sin(this.az) * Math.cos(lift), Math.sin(lift), Math.cos(this.az) * Math.cos(lift));
    let d = dist;
    if (v.indoor && v.set?.d.H) d = Math.min(d, Math.max(1.2, (v.set.d.H - 0.15 - this.at.y) / Math.max(0.2, this.dir.y)));
    if (S?.clear && (cut || this.room === undefined || this.frame % 30 === 0)) this.room = S.clear(this.at, this.tmp.copy(this.at).addScaledVector(this.dir, d)) * d - 0.15;
    if (S?.clear) d = clamp(this.room, 1.0, d);
    const L = this.key;
    L.position.copy(this.at).addScaledVector(this.dir, d); L.target.position.copy(this.at); L.target.position.y -= 0.3;
    L.angle = clamp(Math.atan((1.0 + this.spread) / d), 0.25, 1.1); L.penumbra = 0.85; L.decay = 1.0; L.distance = d * 3.2;
    L.color.copy(this.col); L.intensity = want * Math.pow(d, L.decay) / Math.max(0.55, lum(this.col)) / 0.97;
    if (L.castShadow) { L.shadow.camera.far = d + 4; L.shadow.camera.near = Math.max(0.2, d - 1.6 - this.spread); L.shadow.needsUpdate = true; L.shadow.intensity = 0.8; }
    L.updateMatrixWorld(); L.target.updateMatrixWorld();
    this.tmp.copy(L.position).applyMatrix4(cam.matrixWorldInverse); G.uKeyAt.value.set(this.tmp.x, this.tmp.y, this.tmp.z, 1 + (P.spill ?? R.keySpill));

    // an edge of light separates the head from the wall behind
    const toCam = Math.atan2(cam.position.x - this.at.x, cam.position.z - this.at.z), ra = toCam - this.side * 2.2;
    figLight.uShot.value.set(this.at.x, this.at.y, this.at.z, 1.8 + this.spread);
    figLight.uShotK.value.set(k, clamp(fall / Math.max(0.5, fill), 0, 0.8), Math.sin(ra), Math.cos(ra));
    figLight.uShotG.value.set(amb, lamp, sun, v.post?.meter ? comp : 0);
    figLight.uShotDir.value.copy(this.dir);
    const rim = figLight.uShotRim.value;
    if (P.rimColor !== undefined) setCol(rim, P.rimColor);
    else if (mode === 'club' && v.staging.show) rim.copy(v.staging.show.cols[1]);
    else rim.copy(this.col).lerp(this.c3.setRGB(0.8, 0.9, 1.0), 0.35);
    rim.multiplyScalar(Math.max(want, v.indoor ? 0 : 0.8 / exp * k) * R.keyRim * (P.rim ?? 1));
  }

  // Holds a pool of the room's light about the action.
  pool(dt, cut) {
    const v = this.v, I = v.ins, K = I && v.set?.vol && !v.house ? (I.pool ?? R.poolDepth) : 0;
    if (!K) { G.uPool.value.w = 0; return; }
    const S = this.subject, t = this.poolT ||= V3();
    if (S) t.copy(S.at); else t.set(v.focus.x, v.focus.y + 1.3, v.focus.z);
    const P = G.uPool.value, reach = R.poolReachM + (S ? (S.spread || 0) + Math.max(0, v.cam.position.distanceTo(t) - 3) * 0.5 : 2.5);
    if (cut || P.w === 0 || this.poolCut) { P.set(t.x, t.y, t.z, reach); this.poolCut = false; }
    else { const e = 1 - Math.exp(-2.5 * dt); P.set(P.x + (t.x - P.x) * e, P.y + (t.y - P.y) * e, P.z + (t.z - P.z) * e, P.w + (reach - P.w) * e); }
    G.uPoolK.value.set(K * (S ? 1 : 0.6), K * 0.8, R.poolLift * (S ? 1 : 0.5), 0);
  }

  // Hands the lamps that matter most to the shadowed spots. Returns the set of lamps taken.
  place(cand, power) {
    const taken = this.taken ||= new Set(); taken.clear();
    if (!this.on || !this.lamps.length) return taken;
    const v = this.v, f = v.focus, picks = [];
    for (const { l } of cand) if (l.to && picks.length < this.lamps.length) picks.push(l);
    if (v.indoor || v.look?.lamps) for (const { l } of cand) {
      if (picks.length >= this.lamps.length) break;
      if (l.to || l.shadow === false || l.k === 'fill' || l.k === 'window' || l.k === 'candle') continue;
      if (l.shadow || !l.dyn && l.p[1] - f.y > 1.5 && Math.hypot(l.p[0] - f.x, l.p[2] - f.z) < 9) picks.push(l);
    }
    // keep each lamp in the slot it had, so that shadows do not swim
    const slots = this.lamps.map(s => (picks.includes(s.userData.l) ? s.userData.l : null));
    for (const l of picks) if (!slots.includes(l)) slots[slots.indexOf(null)] = l;
    this.lamps.forEach((s, i) => {
      const l = slots[i]; s.userData.was = s.userData.l; s.userData.l = l; s.userData.k = l?.k;
      if (!l) { s.intensity = 0; return; }
      taken.add(l);
      s.position.set(l.p[0], l.p[1], l.p[2]); s.color.set(l.c);
      if (l.to) { s.target.position.set(l.to[0], l.to[1], l.to[2]); s.angle = l.angle ?? 0.6; s.penumbra = l.soft ?? 0.5; s.distance = l.r * 1.6; s.decay = 1.6; s.intensity = power(l, i); }
      else { s.target.position.set(l.p[0], l.p[1] - 2, l.p[2] + 0.001); s.angle = 1.25; s.penumbra = 0.7; s.distance = l.r * 1.6; s.decay = 1.6; s.intensity = power(l, i) * R.lampGain; }
      if (s.castShadow) { s.shadow.camera.near = l.to ? 0.15 : 0.35; s.shadow.camera.far = Math.min(20, l.r * 1.6); s.shadow.intensity = l.shadow === false ? 0 : 0.9; if (i === this.frame % this.lamps.length || this.fresh || l.dyn || s.userData.was !== l) s.shadow.needsUpdate = true; }
      s.updateMatrixWorld(); s.target.updateMatrixWorld();
    });
    this.fresh = false;
    return taken;
  }
}
