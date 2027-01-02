// Facial performance: expressions, blinks, eye darts, gaze and lip sync on the face bones.
import * as THREE from '../../vendor/three.module.min.js';
import { TUNE } from './tuning.js';

// Channels: bi/bo brow inner/outer raise (L,R), bz brow squeeze, lid (upper lid: + closed, - wide), low (lower lid raise),
// sm smile (L,R), mw mouth width, jaw, sneer (upper lip), pursed, frown lower lip, ch cheek, asym handled by L/R pairs.
const K = ['biL', 'biR', 'boL', 'boR', 'bz', 'lidL', 'lidR', 'low', 'smL', 'smR', 'mw', 'jaw', 'sneer', 'pucker', 'lipD', 'ch', 'lookY', 'lookX', 'pupil', 'tilt', 'skew', 'ear'];
const IX = Object.fromEntries(K.map((k, i) => [k, i]));
const F = o => { const v = new Float32Array(K.length); for (const k in o) { if (k in IX) v[IX[k]] = o[k]; else if (k + 'L' in IX) { v[IX[k + 'L']] = v[IX[k + 'R']] = o[k]; } } return v; };

export const EXPR = {
  neutral: F({}),
  smile: F({ sm: 0.75, mw: 0.25, low: 0.3, ch: 0.6, bi: 0.15, bo: 0.1, lid: 0.08, ear: 0.3 }),
  grin: F({ sm: 1.1, mw: 0.6, jaw: 0.22, sneer: 0.5, lipD: 0.5, low: 0.45, ch: 1, bi: 0.2, bo: 0.35, ear: 0.6 }),
  laugh: F({ sm: 1.15, mw: 0.6, jaw: 0.75, sneer: 0.5, lipD: 0.4, low: 0.7, lid: 0.55, ch: 1, bi: 0.5, bo: 0.2, ear: 0.6 }),
  smirk: F({ smL: 0.95, smR: -0.1, mw: 0.1, lidR: 0.3, lidL: 0.2, low: 0.25, biL: 0.5, boL: 0.7, biR: -0.35, boR: -0.2, ch: 0.3, skew: 0.5 }),
  angry: F({ bi: -0.9, bo: 0.35, bz: 1, sm: -0.55, lid: 0.22, low: 0.4, sneer: 0.45, jaw: 0.08, mw: 0.1, lipD: 0.3, ear: -0.8 }),
  rage: F({ bi: -1.2, bo: 0.6, bz: 1, sm: -0.5, lid: -0.25, low: 0.35, sneer: 1, jaw: 0.7, mw: 0.6, lipD: 0.9, pupil: -0.3, ear: -1 }),
  fear: F({ bi: 1.1, bo: 0.1, bz: 0.7, lid: -0.6, low: -0.2, sm: -0.6, mw: 0.6, jaw: 0.35, lipD: 0.6, pupil: -0.35, ear: -1 }),
  pain: F({ bi: 0.5, bo: -0.5, bz: 1, lid: 0.75, low: 0.8, sm: -0.6, mw: 0.7, jaw: 0.25, sneer: 0.8, lipD: 0.8, ch: 0.6, ear: -1 }),
  surprise: F({ bi: 1.1, bo: 1.0, lid: -0.7, low: -0.3, jaw: 0.6, mw: -0.35, pucker: 0.3, pupil: -0.15, ear: 1 }),
  sad: F({ bi: 0.95, bo: -0.7, bz: 0.4, lid: 0.35, sm: -0.85, mw: -0.1, lipD: -0.3, lookY: -0.25, ear: -0.9 }),
  cry: F({ bi: 1.1, bo: -0.8, bz: 0.9, lid: 0.7, low: 0.7, sm: -1, mw: 0.5, jaw: 0.45, lipD: 0.5, sneer: 0.3, ch: 0.6, ear: -1 }),
  disgust: F({ biL: -0.7, biR: -0.2, boR: 0.3, boL: -0.2, bz: 0.7, lidL: 0.45, lidR: 0.15, low: 0.6, sneer: 1, smL: -0.3, smR: -0.8, skew: -0.5, jaw: 0.1, ch: 0.5, lipD: 0.2, ear: -0.6 }),
  determined: F({ bi: -0.55, bo: 0.25, bz: 0.6, lid: 0.18, low: 0.35, sm: -0.15, mw: 0.15, lipD: -0.2, ear: 0.2 }),
  awe: F({ bi: 0.9, bo: 0.6, lid: -0.45, jaw: 0.4, sm: 0.3, mw: -0.15, pupil: 0.4, lookY: 0.2, ear: 0.8 }),
  sleep: F({ lid: 1, bi: -0.1, bo: -0.2, jaw: 0.12, sm: 0.05, ear: -0.5 }),
  effort: F({ bi: -0.7, bz: 1, bo: 0, lid: 0.5, low: 0.8, sm: -0.3, mw: 0.8, jaw: 0.14, sneer: 0.9, lipD: 0.9, ch: 0.7, ear: -0.8 }),
  confused: F({ biL: 0.9, boL: 0.9, biR: -0.6, boR: -0.3, bz: 0.4, lidR: 0.35, lidL: -0.2, smL: -0.1, smR: -0.5, skew: 0.7, mw: -0.2, jaw: 0.06, tilt: 1 }),
  sheepish: F({ bi: 0.8, bo: -0.3, bz: 0.3, sm: 0.55, mw: 0.55, jaw: 0.1, sneer: 0.6, lipD: 0.7, lid: 0.1, low: 0.3, lookX: 0.3, lookY: -0.1, ear: -0.6 }),
  bored: F({ lid: 0.55, bi: -0.15, bo: -0.15, sm: -0.3, smL: -0.4, skew: -0.3, lookX: -0.25, ear: -0.5 }),
  love: F({ bi: 0.6, bo: -0.1, lid: 0.35, low: 0.35, sm: 0.7, ch: 0.6, pupil: 0.6, mw: 0, ear: 0.2 }),
  pleading: F({ bi: 1.2, bo: -0.6, bz: 0.4, lid: -0.5, low: 0.1, sm: -0.45, pupil: 1, lookY: 0.15, lipD: -0.4, mw: -0.2, ear: -0.8 }),
  dizzy: F({ biL: 0.7, biR: -0.2, boL: 0.5, boR: -0.5, lidL: 0.2, lidR: 0.55, jaw: 0.35, smL: 0.5, smR: -0.3, skew: 0.8, pupil: 0.3 }),
  // extras
  wink: F({ lidL: 1, smL: 0.9, smR: 0.4, biL: -0.4, boR: 0.4, ch: 0.5, low: 0.3 }),
  shout: F({ bi: -0.6, bo: 0.4, bz: 0.8, jaw: 1, mw: 0.5, sneer: 0.7, lipD: 0.6, lid: -0.2, sm: -0.2 }),
  yawn: F({ lid: 0.85, bi: 0.6, jaw: 1.2, mw: -0.2, low: 0.5 }),
  kiss: F({ lid: 1, pucker: 1, mw: -0.8, bi: 0.3, sm: 0.1 }),
};
// visemes: jaw, width, pucker, sneer, lipD
const VIS = { A: [0.85, 0.15, 0, 0.2, 0.3], E: [0.45, 0.6, 0, 0.35, 0.4], I: [0.3, 0.7, 0, 0.3, 0.4], O: [0.65, -0.6, 0.7, 0, 0], U: [0.3, -0.9, 1, 0, 0], M: [0, -0.05, 0.1, -0.3, -0.4], F: [0.12, 0.2, 0, 0.4, -0.6] };
const visOf = ch => { if (!ch) return null; ch = ch.toLowerCase(); if ('a'.includes(ch)) return 'A'; if ('e'.includes(ch)) return 'E'; if ('iy'.includes(ch)) return 'I'; if ('o'.includes(ch)) return 'O'; if ('uwq'.includes(ch)) return 'U'; if ('mbp'.includes(ch)) return 'M'; if ('fv'.includes(ch)) return 'F'; if (ch >= 'a' && ch <= 'z') return 'E'; return null; };

const qa = new THREE.Quaternion(), va = new THREE.Vector3(), vb = new THREE.Vector3(), eu = new THREE.Euler();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class Face {
  constructor(S, info, rnd) {
    this.S = S; this.f = info.face; this.rnd = rnd; this.cur = new Float32Array(K.length); this.tgt = new Float32Array(K.length);
    const i = n => S.i(n); this.ok = !!this.f;
    this.jaw = i('jaw'); this.tongue = i('tongue'); this.nose = i('nose'); this.mL = i('mouthL'); this.mR = i('mouthR'); this.lU = i('lipU'); this.lD = i('lipD');
    this.b = {}; for (const n of ['browIL', 'browIR', 'browOL', 'browOR', 'cheekL', 'cheekR']) this.b[n] = i(n);
    this.eyes = (this.f?.eyes || []).map(e => ({ ...e, eye: i('eye' + e.side), U: i('lidU' + e.side), D: i('lidD' + e.side), ax: new THREE.Vector3(...e.axis), up: new THREE.Vector3(...e.up), L: e.side === 'L' }));
    this.u = this.f ? this.f.S : 0.1; this.er = this.eyes[0]?.r || this.u * 0.13;
    this.mwid = this.f?.mouth?.w || this.u * 0.25; this.open = this.f?.mouth?.open ?? 0.3;
    this.k = this.f?.k || {}; // per-character gains
    this.blinkT = 1 + rnd() * 3; this.blink = 0; this.dartT = 0; this.dx = 0; this.dy = 0; this.gx = 0; this.gy = 0;
    this.vis = [0, 0, 0, 0, 0]; this.talk = 0; this.rest = info.rest ? EXPR[info.rest] || F(info.rest) : null; this.restW = info.restW ?? 1;
    this.t = rnd() * 10; this.pupil = 0;
  }
  get(n) { return this.cur[IX[n]]; }
  // s: {face, w, over, overW, talk, viseme, text, tt, dur, jaw, shut, gazeX, gazeY, big, still}
  update(dt, s) {
    if (!this.ok) return;
    this.t += dt;
    const E = EXPR[s.face] || EXPR.neutral, w = s.w ?? 1, T = this.tgt, n = K.length;
    for (let i = 0; i < n; i++) T[i] = E[i] * w + (this.rest ? this.rest[i] * this.restW * (s.face === 'neutral' || !s.face ? 1 : 0.4) : 0);
    if (s.over && EXPR[s.over]) { const O = EXPR[s.over], ow = s.overW ?? 1; for (let i = 0; i < n; i++) T[i] += (O[i] - T[i]) * ow; }
    if (s.big) { const O = EXPR.pleading; for (let i = 0; i < n; i++) T[i] += (O[i] - T[i]) * s.big; }
    const kf = s.snap ? 1 : 1 - Math.exp(-TUNE.faceK * dt);
    for (let i = 0; i < n; i++) this.cur[i] += (T[i] - this.cur[i]) * kf;
    const c = this.cur, g = nme => c[IX[nme]];

    // ---- lip sync
    let vis = s.viseme, talk = s.talk || 0;
    if (!vis && s.text && talk >= 0 && s.speaking) { const u = clamp(s.tt / Math.max(0.1, s.dur - 0.25), 0, 0.999); const str = s.text; let j = Math.floor(u * str.length); vis = visOf(str[j]); if (!vis && str[j] === ' ') vis = visOf(str[j + 1]); if (vis === 'E' && !'eE'.includes(str[j])) talk *= 0.6; }
    const V = VIS[vis] || (talk > 0.01 ? VIS.A : null), amp = s.amp ?? 1;
    const km = s.snap ? 1 : 1 - Math.exp(-TUNE.mouthK * dt);
    for (let i = 0; i < 5; i++) { let v = 0; if (V && s.speaking !== false) { v = V[i] * (i === 0 ? (vis ? 0.35 + 0.65 * talk : talk) * (talk > 0.02 || s.viseme ? 1 : 0) : (talk > 0.02 || s.viseme ? 0.5 + 0.5 * talk : 0)); if (vis === 'M') v = V[i]; } this.vis[i] += (v * amp - this.vis[i]) * km; }
    this.talk += ((s.speaking ? 1 : 0) - this.talk) * (1 - Math.exp(-8 * dt));

    // ---- blink & darts
    let bl = 0;
    if (TUNE.on.blink && !s.still) {
      this.blinkT -= dt; if (this.blinkT < 0) { const u = -this.blinkT / TUNE.blinkSec; bl = u < 0.4 ? u / 0.4 : Math.max(0, 1 - (u - 0.4) / 0.6); if (u >= 1) this.blinkT = this.rnd() < 0.15 ? 0.12 : TUNE.blinkGapSec[0] + this.rnd() * (TUNE.blinkGapSec[1] - TUNE.blinkGapSec[0]); }
      this.dartT -= dt; if (this.dartT < 0) { this.dartT = TUNE.dartGapSec[0] + this.rnd() * (TUNE.dartGapSec[1] - TUNE.dartGapSec[0]); const r = TUNE.dartRad * (s.focused ? 0.5 : 1.6); this.dx = (this.rnd() - 0.5) * 2 * r; this.dy = (this.rnd() - 0.5) * r; }
    } else { this.dx = this.dy = 0; }
    let gx = (s.gazeX || 0) + this.dx + g('lookX') * (s.focused ? 0.3 : 1), gy = (s.gazeY || 0) + this.dy + g('lookY');
    if (s.face === 'dizzy' || s.over === 'dizzy') { gx += Math.cos(this.t * 7) * 0.3; gy += Math.sin(this.t * 7) * 0.25; }
    gx = clamp(gx, -TUNE.eyeYawMax, TUNE.eyeYawMax); gy = clamp(gy, -TUNE.eyePitchMax, TUNE.eyePitchMax);
    const ke = s.snap ? 1 : 1 - Math.exp(-TUNE.eyeK * dt); this.gx += (gx - this.gx) * ke; this.gy += (gy - this.gy) * ke;

    // ---- apply
    const S = this.S, u = this.u, er = this.er, G = this.k, big = s.big || 0;
    const micro = s.face === 'laugh' || s.over === 'laugh' ? Math.sin(this.t * 22) * 0.12 : s.face === 'cry' ? Math.sin(this.t * 13) * 0.06 : 0;
    const talkK = this.talk;
    let jaw = Math.max(g('jaw') * (1 - talkK * 0.6) + this.vis[0] * 0.75, 0) + (s.jaw || 0) + micro;
    if (this.vis[0] === 0 && vis === 'M') jaw *= 0.3;
    jaw = clamp(jaw, 0, 1.4);
    const ja = jaw * this.open * (G.jaw ?? 1);
    if (this.jaw >= 0) S.rot(this.jaw, ja, g('skew') * 0.03, 0);
    const mw = g('mw') + this.vis[1] * 0.7, pk = clamp(g('pucker') + this.vis[2], 0, 1.2), m = this.mwid * (G.mouth ?? 1);
    // corners ride halfway with the jaw
    for (const [b, k, sm] of [[this.mL, 1, g('smL')], [this.mR, -1, g('smR')]]) {
      if (b < 0) continue;
      va.copy(S.off[b]); const half = ja * 0.45; const cy = Math.cos(half), sy = Math.sin(half);
      const y = va.y * cy - va.z * sy - va.y, z = va.y * sy + va.z * cy - va.z;
      const up = sm * m * (sm > 0 ? 0.36 : 0.3), out = (mw * 0.22 + Math.max(0, sm) * 0.16 - pk * 0.25) * m;
      S.move(b, k * out + g('skew') * m * 0.12, y * (G.cornerFollow ?? 1) + up, z - Math.max(0, sm) * m * 0.14 - Math.max(0, mw) * m * 0.08 + pk * m * 0.22);
    }
    const sn = g('sneer') + this.vis[3] * 0.6, ld = g('lipD') + this.vis[4] * 0.6;
    S.move(this.lU, g('skew') * m * 0.05, (sn * 0.16 + Math.max(0, (g('smL') + g('smR')) * 0.5) * 0.04) * m + pk * m * 0.03, pk * m * 0.25);
    S.move(this.lD, 0, -ld * 0.16 * m, pk * m * 0.25 + (ld < 0 ? -ld * m * 0.1 : 0));
    if (this.tongue >= 0 && G.tongueLen) { // frogs shoot a long thin tongue straight out
      const tg = Math.max(0, s.tongue || 0), e = Math.max(0, tg - 0.3), k = clamp(e * 2, 0, 1);
      S.move(this.tongue, 0, 0, Math.min(tg, 0.6) * m * 0.6); S.rot(this.tongue, -ja * 0.8 * k + tg * 0.1 * (1 - k), 0, 0); S.scale(this.tongue, 1 - 0.7 * k, 1 + k, 1 + e * G.tongueLen);
    } else if (this.tongue >= 0) { const tg = s.tongue || 0; S.move(this.tongue, 0, tg * m * 0.1 + (this.vis[0] * 0.05 * m), tg * m * (G.tongue ?? 1.6)); S.rot(this.tongue, tg * 0.25 - this.vis[0] * 0.1, 0, 0); }
    const chk = g('ch') + Math.max(0, (g('smL') + g('smR')) * 0.5) * 0.3;
    const bk = er * (this.f.browK ?? 1) * (G.brow ?? 1), bz = g('bz');
    const emph = this.vis[0] * 0.25 * (s.emph || 0);
    for (const [sd, k] of [['L', 1], ['R', -1]]) {
      const bi = g('bi' + sd) + emph, bo = g('bo' + sd) + emph * 0.6;
      S.move(this.b['browI' + sd], -k * bz * bk * 0.28, bi * bk * 0.5, -bi * bk * 0.08 + bz * bk * 0.1);
      S.move(this.b['browO' + sd], -k * bz * bk * 0.1, bo * bk * 0.42, 0);
      if (this.b['browI' + sd] >= 0) S.rot(this.b['browI' + sd], 0, 0, -k * (bi - bo) * 0.25);
      const smk = Math.max(0, g('sm' + sd));
      S.move(this.b['cheek' + sd], k * smk * er * 0.1, (chk * 0.5 + smk * 0.6) * er * 0.4, smk * er * 0.15);
    }
    if (this.nose >= 0 && !s.noNose) S.move(this.nose, 0, Math.max(0, sn) * er * 0.18, 0);
    for (const e of this.eyes) {
      let lid = g(e.L ? 'lidL' : 'lidR'); const low = g('low');
      lid = lid + this.gy * -0.5 * (lid < 0.9 ? 1 : 0);
      const shut = Math.max(bl, s.shut || 0);
      let up = lid >= 0 ? lid : lid * 0.55; up = up + (1 - up) * shut;
      const dn = clamp(low * 0.9 + (lid > 0 ? lid * 0.6 : lid * 0.3), -0.5, 1.6) ;
      const dnc = dn + (1 - dn) * Math.max(shut, lid > 0.8 ? (lid - 0.8) * 5 : 0) * (dn < 1 ? 1 : 0);
      // when the lower lid is raised the upper travels less
      const upA = e.close * up * (1 + (G.lid ?? 0)) - (up > 0 ? Math.max(0, dnc - 1) * e.closeD * up : 0);
      if (e.U >= 0) S.q[e.U].setFromAxisAngle(e.ax, upA - (lid >= 0 ? 0 : 0));
      if (e.D >= 0) S.q[e.D].setFromAxisAngle(e.ax, -e.closeD * clamp(dnc, -0.6, 2.2) - Math.max(0, low) * e.close * 0.12 * (1 - shut));
      if (e.eye >= 0) {
        let ex = this.gx, ey = this.gy; if ((s.face === 'dizzy') && !e.L) { ex = -ex; }
        eu.set(-ey * (G.eyeK ?? 1), ex * (G.eyeK ?? 1), 0, 'YXZ'); S.q[e.eye].setFromEuler(eu);
        const sc = 1 + big * (G.big ?? 0.35) + (s.eyePop || 0);
        if (sc !== 1 || this._sc) { S.scale(e.eye, sc); if (e.U >= 0) S.scale(e.U, sc); if (e.D >= 0) S.scale(e.D, sc); }
      }
    }
    this._sc = big > 0 || s.eyePop > 0;
    this.pupil = clamp(g('pupil') + big * 0.8, -0.5, 1.3);
    this.jawNow = jaw;
  }
}
