// Expressions, blinking, eye darts and lip sync.
import { clamp, damp, mix, rng } from './rig.js';
import { FEEL } from './tuning.js';

export const SHAPES = ['open', 'oo', 'ee', 'mm', 'blink', 'squint', 'wide', 'browUp', 'browUpL', 'browIn', 'browDown', 'smileL', 'smileR', 'frown', 'sneer', 'stretch', 'press', 'pucker', 'lookUp', 'lookDown'];
export const S = Object.fromEntries(SHAPES.map((s, i) => [s, i]));
const NS = SHAPES.length;

// Each expression in FACES as a mix of shapes. `smile` drives both sides.
const E = {
  neutral: {},
  smile: { smile: 0.75, squint: 0.25, browUp: 0.1 },
  grin: { smile: 1.15, squint: 0.45, ee: 0.55, open: 0.12, browUp: 0.25 },
  laugh: { smile: 1.2, squint: 0.9, open: 0.65, ee: 0.5, browUp: 0.3, blink: 0.2 },
  smirk: { smileL: 1.1, smileR: 0.1, browUpL: 0.8, squint: 0.2, press: 0.2 },
  angry: { browDown: 1.1, squint: 0.5, frown: 0.6, sneer: 0.35, press: 0.6 },
  furious: { browDown: 1.4, wide: 0.6, sneer: 1.1, stretch: 0.7, open: 0.4, frown: 0.5 },
  scared: { wide: 1.1, browIn: 1.1, browUp: 0.5, stretch: 0.8, open: 0.25, frown: 0.4 },
  shocked: { wide: 1.4, browUp: 1.4, open: 0.75, oo: 0.35 },
  sad: { browIn: 1.3, frown: 1.1, blink: 0.25, squint: 0.2, press: 0.3 },
  confused: { browUpL: 1.4, browDown: 0.45, browIn: 0.3, squint: 0.3, frown: 0.4, smileR: 0.15, open: 0.08 },
  disgusted: { sneer: 1.4, squint: 0.8, browDown: 0.7, frown: 0.9, stretch: 0.2 },
  smug: { smile: 0.6, smileL: 0.35, blink: 0.3, browUp: 0.5, press: 0.3 },
  tired: { blink: 0.48, browIn: 0.35, frown: 0.35, open: 0.08 },
  pained: { squint: 1.2, blink: 0.45, browIn: 0.9, browDown: 0.5, stretch: 1.1, sneer: 0.6, open: 0.15 },
  asleep: { blink: 1, open: 0.15 },
  sheepish: { smile: 0.55, browIn: 1.0, ee: 0.45, squint: 0.3, press: 0.2 },
  determined: { browDown: 0.75, squint: 0.45, press: 0.8 },
  awed: { wide: 0.9, browUp: 1.1, open: 0.4, smile: 0.4 },
};
// Extras only clips ask for.
E.yawn = { open: 1.5, squint: 1, blink: 0.6, browIn: 0.6 };
E.kiss = { pucker: 1.1, blink: 0.9 };
E.sip = { oo: 0.6, pucker: 0.5 };
E.yell = { open: 1.3, browDown: 1, sneer: 0.6, stretch: 0.6, wide: 0.4 };
E.wince = { blink: 0.8, squint: 1.2, browDown: 0.8, stretch: 0.9, sneer: 0.5 };
E.sniff = { sneer: 0.8, squint: 0.4, press: 0.5 };
E.chew = { press: 0.4, mm: 0.4 };
E.cry = { browIn: 1.3, frown: 1.2, squint: 1, blink: 0.6, stretch: 0.7, open: 0.2 };
E.strain = { squint: 0.9, browDown: 0.9, stretch: 0.9, sneer: 0.5 };

export const EXPR = {};
for (const k in E) {
  const v = (EXPR[k] = new Float32Array(NS));
  for (const s in E[k]) { if (s === 'smile') { v[S.smileL] += E[k][s]; v[S.smileR] += E[k][s]; } else v[S[s]] += E[k][s]; }
}
// Stand-ins for shapes lighter heads leave out.
const FALLBACK = { mm: ['press', 0.8], browUpL: ['browUp', 0.5], stretch: ['ee', 0.8], press: ['frown', 0.2], pucker: ['oo', 0.7] };

// Mouth shape for a letter.
const VIS = {};
for (const [v, l] of [['aa', 'ah'], ['ee', 'eiy'], ['oo', 'ouwq'], ['mm', 'mbp'], ['ff', 'fv'], ['dd', 'tdnlkgcjxzsr'], ['rest', ' ,.!?;:-—…']]) for (const c of l) VIS[c] = v;
// How far the lips part in each shape, as a share of FEEL.mouthOpenM, split over open, oo and ee; then mm.
const MOUTH = {
  aa: [0.85, 0, 0.15, 0], ee: [0.1, 0, 0.5, 0], oo: [0.05, 0.75, 0, 0], mm: [0, 0, 0, 1], ff: [0.05, 0, 0.15, 0.6], dd: [0.25, 0.05, 0.25, 0], rest: [0, 0, 0, 0],
};
const JAW = ['open', 'oo', 'ee', 'sneer'];
const JAWI = JAW.map(s => S[s]);
const TYPICAL = { open: 0.016, oo: 0.012, ee: 0.0095, sneer: 0.004 }; // metres the lips part per unit weight on an average head

// Measures that on one head. K: material bytes (skin is 1), sh: { si, base, list }, fit: the head's measurements.
export function measureMouth(K, sh, fit) {
  const out = { ...TYPICAL }, jaw = sh?.list.find(s => s.name === 'open');
  if (!jaw || !fit?.mouth) return out;
  const k = fit.k || 1, [, my, mz] = fit.mouth, { si, base, list } = sh, n = si.length;
  const dy = s => { const d = new Float32Array(n); for (let i = 0; i < s.idx.length; i++) d[s.idx[i]] = s.d[i * 3 + 1]; return d; };
  const d0 = dy(jaw), near = []; let low = 0;
  for (let i = 0; i < n; i++) {
    if ((K[si[i] * 4] & 15) !== 1 || Math.abs(base[i * 3]) > 0.012 * k || Math.abs(base[i * 3 + 1] - my) > 0.014 * k || base[i * 3 + 2] - mz < -0.012 * k) continue;
    near.push(i); low = Math.min(low, d0[i]);
  }
  if (low > -0.002 * k) return out;
  // the lower lip is whatever follows the jaw
  const up = [], dn = [];
  for (const i of near) { const y = base[i * 3 + 1] - my; if (d0[i] < low * 0.5) { if (y > -0.012 * k) dn.push(i); } else if (d0[i] > low * 0.15 && y < 0.012 * k) up.push(i); }
  if (up.length < 2 || dn.length < 2) return out;
  const mean = (d, L) => L.reduce((a, i) => a + d[i], 0) / L.length;
  for (const s of list) if (JAW.includes(s.name)) { const d = s === jaw ? d0 : dy(s); out[s.name] = Math.max(TYPICAL[s.name] * 0.4, (mean(d, up) - mean(d, dn)) / k); }
  return out;
}

// A track of mouth shapes spread over the spoken length of a line.
export function lipTrack(text) {
  const out = []; let t = 0; const s = String(text || '').toLowerCase();
  for (let i = 0; i < s.length; i++) {
    const c = s[i], n = s[i + 1]; let v = VIS[c] || 'dd', d = 1;
    if (c === 'o' && n === 'o') { v = 'oo'; d = 2; i++; } else if (c === 'e' && (n === 'e' || n === 'a')) { v = 'ee'; d = 2; i++; }
    else if (c === 't' && n === 'h') { v = 'dd'; i++; } else if (c === 's' && n === 'h') { v = 'oo'; i++; }
    else if (c === 'e' && (n === ' ' || n === undefined) && i > 2 && !'aeiou'.includes(s[i - 1])) continue;
    if (v === 'aa' || v === 'ee' || v === 'oo') d *= 1.6;
    if (c === ' ') { d = 0.5; v = 'dd'; }
    if (',;:'.includes(c)) d = 4; if ('.!?…'.includes(c)) d = 6;
    const last = out[out.length - 1];
    if (last && last.v === v) last.d += d; else out.push({ v, t, d });
    t += d;
  }
  return { list: out, len: t || 1 };
}
function visAt(tr, u) {
  const t = u * tr.len, L = tr.list; let lo = 0, hi = L.length - 1;
  if (hi < 0) return 'aa';
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (L[m].t <= t) lo = m; else hi = m - 1; }
  return L[lo].v;
}

const LOUD = { shouting: 1.35, furious: 1.25, angry: 1.15, excited: 1.15, panicked: 1.2, singing: 1.3, whispering: 0.55, deadpan: 0.75, weary: 0.8, cold: 0.8 };

export class Face {
  constructor(seed = 1, rest = null) {
    this.w = new Float32Array(NS); this.cur = new Float32Array(NS); this.goal = new Float32Array(NS);
    this.r = rng(seed); this.rest = rest; this.m = [0, 0, 0, 0];
    this.blinkT = 1 + this.r() * 3; this.blink = -1; this.dartT = 0.5; this.dx = this.dy = this.tx = this.ty = 0;
    this.track = null; this.line = null; this.energy = 0; this.t = this.r() * 10; this.have = null; this.snap = true;
    this.gape = TYPICAL; this.even = JAW.map(() => 1); this.tgt = [0, 0, 0, 0];
  }
  // Which shapes this head carries and how far they part its lips.
  bind(names, gape) {
    this.have = new Set(names); this.snap = true; this.gape = gape || TYPICAL;
    // wide-jawed heads are reined in; narrow ones are left nearly as built
    this.even = JAW.map(s => clamp((TYPICAL[s] / this.gape[s]) ** 0.7, 0.65, 1.15));
  }

  // o: { face, w, extra, extraW, mouth, line, yaw, pitch (eye direction relative to the head) }
  update(dt, face, w, extra, extraW, mouth, line, pitch) {
    const r = this.r, g = this.goal, cur = this.cur, out = this.w;
    this.t += dt;
    const e = EXPR[face] || EXPR.neutral, x = extra && EXPR[extra];
    w = clamp(w ?? 1, 0, 1.3);
    for (let i = 0; i < NS; i++) {
      let v = e[i] * w + (this.rest ? this.rest[i] : 0);
      if (x) v = mix(v, x[i], extraW);
      g[i] = v;
    }
    // living expressions
    const kind = x && extraW > 0.5 ? extra : face;
    if (kind === 'laugh') { const p = Math.sin(this.t * 26) * 0.5 + 0.5; g[S.open] *= 0.6 + 0.6 * p; }
    if (kind === 'chew') g[S.open] = 0.12 * (Math.sin(this.t * 11) * 0.5 + 0.5);
    if (kind === 'cry') g[S.open] *= 0.6 + 0.5 * Math.sin(this.t * 9);
    if (kind === 'asleep') g[S.open] *= 0.7 + 0.4 * Math.sin(this.t * 1.6);

    // speech
    let m0 = 0, m1 = 0, m2 = 0, m3 = 0, talk = 0;
    if (line || mouth > 0.02) {
      let vis = 'aa', amp = clamp(mouth || 0, 0, 1);
      if (line) {
        if (line !== this.line) { this.line = line; this.track = lipTrack(line.text); if (this.blink < 0 && r() < 0.5) this.blink = 0; }
        const span = Math.max(0.3, (line.sec || 1) - 0.2), tv = visAt(this.track, clamp((line.t || 0) / span, 0, 0.999));
        if (line.viseme) {
          vis = MOUTH[line.viseme] ? line.viseme : 'aa';
          if (vis !== 'rest' && tv === 'mm' && amp < 0.35) vis = 'mm';
          else if (vis === 'rest' && (line.t || 0) < span) vis = 'mm';
        } else {
          vis = tv;
          if ((line.t || 0) > span) vis = 'rest';
          else if (vis !== 'rest') amp = 0.45 + 0.55 * amp;
        }
        amp *= (LOUD[line.mood] || 1) * (0.85 + 0.1 * (line.power || 2));
      }
      const M = MOUTH[vis], G = this.gape;
      // a soft ceiling keeps shouting from turning into a yawn
      const k = (amp <= 0.8 ? amp : 0.8 + 0.45 * (1 - Math.exp((0.8 - amp) / 0.45))) * FEEL.mouthOpenM;
      m0 = Math.min(1, (M[0] * k) / G.open); m1 = Math.min(0.9, (M[1] * k) / G.oo); m2 = Math.min(0.9, (M[2] * k) / G.ee); m3 = M[3];
      talk = 1;
    } else this.line = null;
    const tgt = this.tgt; tgt[0] = m0; tgt[1] = m1; tgt[2] = m2; tgt[3] = m3;
    for (let i = 0; i < 4; i++) this.m[i] = this.snap ? tgt[i] : damp(this.m[i], tgt[i], tgt[i] > this.m[i] ? FEEL.mouthOpenPerSec : FEEL.mouthClosePerSec, dt);
    this.energy = damp(this.energy, talk ? clamp(mouth || 0, 0, 1) : 0, 6, dt);
    if (talk) { // let the mouth speak through the expression
      g[S.open] *= 0.2; g[S.press] *= 0.2; g[S.ee] *= 0.3; g[S.oo] *= 0.2; g[S.sneer] *= 0.5; g[S.stretch] *= 0.5; g[S.pucker] = 0;
      g[S.browUp] += this.energy * 0.3 * (0.5 + 0.5 * Math.sin(this.t * 2.3));
    }
    const rate = this.snap ? 1 : 1 - Math.exp(-FEEL.facePerSec * dt);
    for (let i = 0; i < NS; i++) cur[i] += (g[i] - cur[i]) * rate;
    out.set(cur);
    for (let i = 0; i < 4; i++) out[JAWI[i]] *= this.even[i];
    out[S.open] += this.m[0]; out[S.oo] += this.m[1]; out[S.ee] += this.m[2]; out[S.mm] += this.m[3];

    // blinks and darts
    let b = 0;
    if (FEEL.on.blink) {
      if (this.blink < 0 && (this.blinkT -= dt) <= 0) this.blink = 0;
      if (this.blink >= 0) {
        this.blink += dt / FEEL.blinkSec; const u = this.blink;
        b = u < 0.4 ? u / 0.4 : Math.max(0, 1 - (u - 0.4) / 0.6);
        if (u >= 1) { this.blink = -1; this.blinkT = r() < 0.15 ? 0.15 : FEEL.blinkEverySec * (0.5 + r()); }
      }
    }
    if (FEEL.on.darts) {
      if ((this.dartT -= dt) <= 0) {
        this.dartT = FEEL.dartEverySec * (0.3 + r() * 1.6);
        const big = r() < 0.2 ? 2.5 : 1; this.tx = (r() - 0.5) * 2 * FEEL.dartRad * big; this.ty = (r() - 0.5) * FEEL.dartRad * big;
        if (r() < 0.4) this.tx = this.ty = 0;
      }
      this.dx = damp(this.dx, this.tx, 35, dt); this.dy = damp(this.dy, this.ty, 35, dt);
    }
    const p = (pitch || 0) + this.dy;
    out[S.lookUp] = clamp(p / 0.35, 0, 1); out[S.lookDown] = clamp(-p / 0.35, 0, 1);
    // lids cannot both widen and close
    const shut = Math.max(clamp(out[S.blink], 0, 1), b);
    out[S.blink] = shut; out[S.wide] *= 1 - shut; out[S.squint] = Math.min(out[S.squint], 1.2) * (1 - shut * 0.8);
    out[S.lookUp] *= 1 - shut; out[S.lookDown] *= 1 - shut;
    out[S.open] = Math.min(out[S.open], 1.6);
    if (this.have) for (const k in FALLBACK) if (!this.have.has(k)) { const [f, s] = FALLBACK[k]; out[S[f]] += out[S[k]] * s; }
    this.snap = false;
    return out;
  }
}
