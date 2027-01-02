// Expressions, blinking, eye darts and lip sync.
import { clamp, damp, mix, rng } from './rig.js';
import { FEEL } from './tuning.js';
import { VISEMES } from '../core/lips.js';
import { VISEME, CHANNELS, SPARE, MOOD, cues, HEARD, REACT } from './speech.js';

export const SHAPES = ['open', 'oo', 'ee', 'mm', 'blink', 'squint', 'wide', 'browUp', 'browUpL', 'browIn', 'browDown', 'smileL', 'smileR', 'frown', 'sneer', 'stretch', 'press', 'pucker', 'lookUp', 'lookDown',
  'ff', 'ch', 'lipUp', 'lipDown', 'tongue', 'lookL', 'lookR', 'browUpR', 'browDownL', 'browDownR', 'cheek', 'sneerL', 'chin', 'mouthL', 'mouthR'];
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

// Fitted heads move further and carry more shapes; this trims the shared table for them.
const REAL = {
  smile: { smile: 0.1, cheek: 0.3 }, grin: { smile: 0.1, cheek: 0.4, ee: -0.2, lipUp: 0.3 }, laugh: { cheek: 0.5, ee: -0.2, open: 0.1 },
  smirk: { chin: 0.2, mouthL: 0.15, browDownR: 0.2 }, angry: { chin: 0.4, sneer: -0.1 }, furious: { chin: 0.3, lipDown: 0.3 },
  scared: { lipDown: 0.2 }, shocked: { oo: -0.1 }, sad: { chin: 0.5 }, confused: { browDownR: 0.5, browDown: -0.3, mouthR: 0.2 },
  disgusted: { sneerL: 0.3, sneer: -0.4, chin: 0.3 }, smug: { chin: 0.25 }, pained: { cheek: 0.4 }, sheepish: { chin: 0.2, ee: -0.15 },
  determined: { chin: 0.4 }, awed: { cheek: 0.1 }, yell: { lipUp: 0.4, lipDown: 0.4 }, wince: { cheek: 0.4 }, cry: { chin: 0.6 }, strain: { chin: 0.4, lipDown: 0.3 },
};
function table(x, into = new Float32Array(NS), k = 1) {
  for (const s in x) { if (s === 'smile') { into[S.smileL] += x[s] * k; into[S.smileR] += x[s] * k; } else into[S[s]] += x[s] * k; }
  return into;
}
export const EXPR = {}, EXPR2 = {};
for (const k in E) { EXPR[k] = table(E[k]); EXPR2[k] = table(REAL[k] || {}, table(E[k])); }
const MOODS = Object.fromEntries(Object.entries(MOOD).map(([k, m]) => [k, table(m.x)]));
const REACTS = Object.fromEntries(Object.entries(REACT).map(([k, m]) => [k, table(m)]));
// Pairs that take a lopsided share of a two-sided movement.
const PAIRS = [['browUp', 'browUpL', 'browUpR'], ['browDown', 'browDownL', 'browDownR']].map(p => p.map(n => S[n]));
const CH = CHANNELS.map(n => S[n]), NC = CH.length, CI = Object.fromEntries(CHANNELS.map((n, i) => [n, i]));
const SPARES = Object.entries(SPARE).map(([k, l]) => [S[k], l.map(([f, w]) => [S[f], w])]);
const hashOf = s => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); };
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
const TYPICAL = { open: 0.016, oo: 0.012, ee: 0.0095, sneer: 0.004 };
const SPARE_GAPE = { ff: 0.006, ch: 0.012 }; // metres the lips part per unit weight on an average head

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

// Turns the viseme weights of one moment into weights of the mouth channels.
export function articulate(L, gape, gain, out, have) {
  out.fill(0);
  const amp = (0.5 + 0.7 * L.loud) * gain, k = (amp <= 0.9 ? amp : 0.9 + 0.4 * (1 - Math.exp((0.9 - amp) / 0.4))) * FEEL.mouthOpenM;
  const shut = clamp(L.shut * 1.15, 0, 1);
  for (let i = 1; i < VISEMES.length; i++) {
    const n = VISEMES[i], w = L.w[n]; if (w < 0.01) continue;
    const V = VISEME[n];
    let jaw = V.jaw || 'open'; if (have && !have.has(jaw)) jaw = jaw === 'ch' ? 'oo' : 'open';
    const g = Math.max(gape[jaw] || SPARE_GAPE[jaw] || 0.012, 0.005);
    let need = V.o * w * k;
    for (const c of CHANNELS) {
      const v = V[c]; if (!v || c === 'open') continue;
      const x = v * w * (c === 'mm' ? 1 : 0.6 + 0.5 * Math.min(amp, 1.2));
      out[CI[c]] += x; if (c !== 'mm' && c !== 'tongue') need -= x * (gape[c] || 0);
    }
    if (need > 0) {
      if (V.open) { out[CI.open] += (need * V.open) / gape.open; need *= 1 - V.open; }
      out[CI[jaw]] += need / g;
    }
  }
  // closures win outright
  for (let i = 0; i < NC; i++) if (i !== CI.mm && i !== CI.ff) out[i] *= 1 - shut * (i === CI.oo || i === CI.pucker ? 0.6 : 1);
  out[CI.mm] = Math.max(out[CI.mm], shut);
  for (let i = 0; i < NC; i++) out[i] = Math.min(out[i], i === CI.open ? 1.1 : 1);
  return out;
}

export class Face {
  constructor(seed = 1, rest = null) {
    this.w = new Float32Array(NS); this.cur = new Float32Array(NS); this.goal = new Float32Array(NS);
    this.r = rng(seed); this.rest = rest; this.m = [0, 0, 0, 0];
    this.blinkT = 1 + this.r() * 3; this.blink = -1; this.dartT = 0.5; this.dx = this.dy = this.tx = this.ty = 0;
    this.track = null; this.line = null; this.energy = 0; this.t = this.r() * 10; this.have = null; this.snap = true;
    this.gape = TYPICAL; this.even = JAW.map(() => 1); this.tgt = [0, 0, 0, 0];
    this.real = false; this.say = new Float32Array(NC); this.want = new Float32Array(NC); this.talkW = 0;
    this.lean = (this.r() < 0.5 ? -1 : 1) * (0.5 + this.r() * 0.5);   // which side of this face is livelier
    this.kind = 'neutral'; this.since = 0; this.mood = null; this.cue = null; this.moodW = 0; this.beat = 0; this.beatN = -1; this.beatSide = 1;
    this.nod = 0; this.tilt = 0; this.turn = 0; this.heard = null; this.heardW = 0; this.heardK = null; this.heardT = 0; this.lastYaw = 0;
    this.fold = [0, 0, 0, 0, 0, 0, 0]; this.spare = [];
  }
  // Which shapes this head carries and how far they part its lips.
  bind(names, gape, real = false) {
    this.have = new Set(names); this.snap = true; this.real = real; this.gape = real ? { ...TYPICAL, ...gape } : gape || TYPICAL;
    // wide-jawed heads are reined in; narrow ones are left nearly as built
    this.even = real ? JAW.map(() => 1) : JAW.map(s => clamp((TYPICAL[s] / this.gape[s]) ** 0.7, 0.65, 1.15));
    this.spare = SPARES.filter(([i]) => !this.have.has(SHAPES[i]));
  }

  // A stressed syllable: picks how this one shows.
  stress(L, line) {
    const B = L.track?.beats; if (!B) return 0;
    let i = -1; for (let j = 0; j < B.length; j++) { if (B[j].t - 0.25 > L.t) break; i = j; }
    if (i !== this.beatN) { this.beatN = i; const h = hashOf((line.id || line.text || '') + i); this.beatSide = h % 2 ? 1 : -1; this.beatKind = (h >> 3) % 4; if (i >= 0 && (h >> 5) % 3 === 0 && this.blink < 0) this.blink = 0; }
    if (i < 0) return 0;
    // brows lead the word a little and let go slowly
    const d = L.t - B[i].t + 0.08, u = d < 0 ? 1 + d / 0.17 : Math.exp(-d / 0.45);
    return clamp(u, 0, 1) * B[i].k;
  }

  // o: { face, w, extra, extraW, mouth, line, yaw, pitch (eye direction relative to the head) }
  // more: { yaw, heard (someone else's line), near }
  update(dt, face, w, extra, extraW, mouth, line, pitch, more) {
    const r = this.r, g = this.goal, cur = this.cur, out = this.w, T = this.real ? EXPR2 : EXPR;
    this.t += dt;
    const e = T[face] || T.neutral, x = extra && T[extra];
    w = clamp(w ?? 1, 0, 1.3);
    const L = line?.lips?.w ? line.lips : null;

    // expressions arrive quickly, overshoot a touch and settle
    const kind = x && extraW > 0.5 ? extra : face || 'neutral';
    if (kind !== this.kind) { this.kind = kind; this.since = this.snap ? 2 : 0; }
    this.since += dt;
    const live = FEEL.on.perform ? 1 : 0;
    const swell = live ? 1 + 0.18 * Math.exp(-this.since * 2.5) * Math.min(1, this.since * 8) - 0.1 * Math.min(1, this.since / 6) + 0.05 * Math.sin(this.t * 0.9) : 1;
    for (let i = 0; i < NS; i++) {
      let v = e[i] * w * swell + (this.rest ? this.rest[i] : 0);
      if (x) v = mix(v, x[i], extraW);
      g[i] = v;
    }
    // living expressions
    if (kind === 'laugh') { const p = Math.sin(this.t * 26) * 0.5 + 0.5; g[S.open] *= 0.6 + 0.6 * p; }
    if (kind === 'chew') g[S.open] = 0.12 * (Math.sin(this.t * 11) * 0.5 + 0.5);
    if (kind === 'cry') g[S.open] *= 0.6 + 0.5 * Math.sin(this.t * 9);
    if (kind === 'asleep') g[S.open] *= 0.7 + 0.4 * Math.sin(this.t * 1.6);

    // speech
    let m0 = 0, m1 = 0, m2 = 0, m3 = 0, talk = 0, pulse = 0;
    if (line && line !== this.line) {
      this.line = line; this.track = L ? null : lipTrack(line.text); this.beatN = -1;
      if (this.blink < 0 && r() < 0.5) this.blink = 0;
      if (L) { this.mood = MOOD[line.mood] || MOOD.neutral; this.moodT = MOODS[line.mood] || MOODS.neutral; const c = cues(line.dir); this.cue = c ? table(c) : null; this.power = 0.55 + 0.25 * (line.power || 2); this.ask = /\?\s*$/.test(line.text || ''); }
    }
    if (L) {
      articulate(L, this.gape, (LOUD[line.mood] || 1) * (0.85 + 0.1 * (line.power || 2)), this.want, this.have);
      pulse = this.stress(L, line); talk = 1;
    } else {
      this.want.fill(0);
      if (line || mouth > 0.02) {
        let vis = 'aa', amp = clamp(mouth || 0, 0, 1);
        if (line) {
          this.track ||= lipTrack(line.text);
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
    }
    const tgt = this.tgt; tgt[0] = m0; tgt[1] = m1; tgt[2] = m2; tgt[3] = m3;
    for (let i = 0; i < 4; i++) this.m[i] = this.snap ? tgt[i] : damp(this.m[i], tgt[i], tgt[i] > this.m[i] ? FEEL.mouthOpenPerSec : FEEL.mouthClosePerSec, dt);
    // the track is coarticulated already; only a little smoothing
    for (let i = 0; i < NC; i++) this.say[i] = this.snap ? this.want[i] : damp(this.say[i], this.want[i], L ? FEEL.lipsPerSec : 14, dt);
    this.talkW = this.snap ? (L ? 1 : 0) : damp(this.talkW, L ? 1 : 0, L ? 12 : 5, dt);
    this.energy = damp(this.energy, talk ? clamp(L ? L.loud : mouth || 0, 0, 1) : 0, 6, dt);

    // the manner of speaking colours the face and lingers after the line
    this.moodW = this.snap ? (L ? 1 : 0) : damp(this.moodW, L ? 1 : 0, L ? 6 : 1.5, dt);
    this.beat = this.snap ? pulse : damp(this.beat, pulse, 18, dt);
    let nod = 0, tilt = 0, turn = 0;
    if (this.mood && this.moodW > 0.01 && live) {
      const k = this.moodW * this.power * (x ? 1 - extraW : 1);
      for (let i = 0; i < NS; i++) g[i] = Math.max(0, g[i] + (this.moodT[i] + (this.cue ? this.cue[i] : 0)) * k);
      const b = this.beat * this.mood.life * this.power * FEEL.stressGain, how = this.mood.beat || (this.beatKind === 3 ? 'one' : this.beatKind === 2 ? 'squint' : 'up');
      const side = this.beatSide > 0 ? S.browUpL : S.browUpR;
      if (how === 'down') { g[S.browDown] += 0.35 * b; g[S.squint] += 0.2 * b; g[S.chin] += 0.15 * b; }
      else if (how === 'one') { g[side] += 0.55 * b; g[S.browUp] += 0.1 * b; }
      else if (how === 'smile') { g[S.browUp] += 0.3 * b; g[S.cheek] += 0.3 * b; g[this.beatSide > 0 ? S.smileL : S.smileR] += 0.2 * b; }
      else if (how === 'squint') { g[S.squint] += 0.3 * b; g[S.browDown] += 0.15 * b; g[S.cheek] += 0.15 * b; }
      else { g[S.browUp] += 0.45 * b; g[S.wide] += 0.2 * b; }
      if (L) {
        g[S.cheek] += L.wide * 0.25; g[S.squint] += L.wide * 0.1;
        // questions lift the brows toward their end
        if (this.ask) g[S.browUp] += 0.35 * clamp((L.t - (line.sec || 2) + 1.2) / 0.8, 0, 1) * this.mood.life;
        if (!L.speaking && L.t > 0.3) g[S.press] += 0.25;
      }
      nod = b * (how === 'up' ? -0.6 : 1) * FEEL.stressNodRad; tilt = this.beatSide * b * FEEL.stressNodRad * 0.7; turn = (this.beatKind - 1.5) * 0.4 * b * FEEL.stressNodRad;
    }

    // listening
    const H = !line && more?.heard;
    if (H && H !== this.heard) { this.heard = H; this.heardT = 0; const k = HEARD[H.mood]; this.heardNext = k && r() < 0.75 ? k : null; this.heardDelay = 0.5 + r() * 0.8; this.heardGain = (0.5 + 0.3 * (H.power || 2)) * (0.6 + r() * 0.6); }
    if (!H) this.heard = null;
    this.heardT += dt;
    const on = H && this.heardNext && this.heardT > this.heardDelay;
    if (on) this.heardK = REACTS[this.heardNext];
    this.heardW = this.snap ? (on ? 1 : 0) : damp(this.heardW, on ? 1 : 0, on ? 3 : 1.2, dt);
    if (this.heardK && this.heardW > 0.01 && live && kind !== 'asleep') {
      const k = this.heardW * this.heardGain * (kind === 'neutral' ? 1 : 0.4);
      for (let i = 0; i < NS; i++) g[i] += this.heardK[i] * k;
      if (H?.lips) { const ph = H.lips.track?.phrases; if (ph) for (const p of ph) { const d = H.lips.t - p.t1 - 0.2; if (d > 0 && d < 0.9) nod += Math.sin((d / 0.9) * Math.PI * 2) * Math.sin((d / 0.9) * Math.PI) * 0.05 * this.heardGain; } }
    }
    this.nod = this.snap ? nod : damp(this.nod, nod, 10, dt); this.tilt = this.snap ? tilt : damp(this.tilt, tilt, 4, dt); this.turn = this.snap ? turn : damp(this.turn, turn, 4, dt);

    if (talk) { // let the mouth speak through the expression
      g[S.open] *= 0.2; g[S.press] *= 0.2; g[S.ee] *= 0.3; g[S.oo] *= 0.2; g[S.sneer] *= 0.5; g[S.stretch] *= 0.5; g[S.pucker] = 0;
      g[S.chin] *= 0.4; g[S.lipUp] *= 0.6; g[S.lipDown] *= 0.5; g[S.sneerL] *= 0.6;
      if (!L) g[S.browUp] += this.energy * 0.3 * (0.5 + 0.5 * Math.sin(this.t * 2.3));
    }
    // no face is quite even
    if (live && this.real) {
      const a = this.lean * FEEL.asymmetry * (1 + 0.5 * Math.sin(this.t * 0.37));
      g[S.smileL] *= 1 + a; g[S.smileR] *= 1 - a;
      for (const [both, l, rr] of PAIRS) { const s = g[both] * Math.abs(a) * 1.5; g[both] -= s * 0.5; g[a > 0 ? l : rr] += s; }
    }
    const rate = this.snap ? 1 : 1 - Math.exp(-FEEL.facePerSec * dt);
    // brows and lids lead, the mouth follows
    const slow = this.snap || !live ? rate : 1 - Math.exp(-FEEL.facePerSec * 0.7 * dt);
    for (let i = 0; i < NS; i++) cur[i] += (g[i] - cur[i]) * (LOWER[i] ? slow : rate);
    out.set(cur);
    for (let i = 0; i < 4; i++) out[JAWI[i]] *= this.even[i];
    out[S.open] += this.m[0]; out[S.oo] += this.m[1]; out[S.ee] += this.m[2]; out[S.mm] += this.m[3];
    if (this.talkW > 0.001 || L) {
      const shut = this.say[CI.mm], round = clamp(this.say[CI.oo] + this.say[CI.pucker], 0, 1);
      out[S.open] *= 1 - shut; out[S.ee] *= 1 - shut; out[S.stretch] *= 1 - shut * 0.7; out[S.lipUp] *= 1 - shut; out[S.lipDown] *= 1 - shut; out[S.sneer] *= 1 - shut * 0.6;
      out[S.smileL] *= 1 - round * 0.5; out[S.smileR] *= 1 - round * 0.5;
      for (let i = 0; i < NC; i++) out[CH[i]] += this.say[i];
    }

    // blinks and darts
    let b = 0;
    const yaw = more?.yaw || 0;
    if (Math.abs(yaw - this.lastYaw) > 0.25) { if (this.blink < 0 && r() < 0.6) this.blink = 0; this.lastYaw = yaw; }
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
        // speakers glance away while they gather a thought
        const away = L && live ? (this.mood.away || 0.15) : 0;
        if (away && r() < away * 0.5) { this.tx = (r() < 0.5 ? -1 : 1) * (0.15 + r() * 0.15); this.ty = (r() - 0.6) * 0.2; this.dartT = 0.4 + r() * 0.6; }
      }
      this.dx = damp(this.dx, this.tx, 35, dt); this.dy = damp(this.dy, this.ty, 35, dt);
    }
    const p = (pitch || 0) + this.dy, y = yaw + this.dx;
    out[S.lookUp] = clamp(p / 0.35, 0, 1); out[S.lookDown] = clamp(-p / 0.35, 0, 1);
    out[S.lookL] = clamp(y / 0.45, 0, 1); out[S.lookR] = clamp(-y / 0.45, 0, 1);
    // lids cannot both widen and close
    const shut = Math.max(clamp(out[S.blink], 0, 1), b);
    out[S.blink] = shut; out[S.wide] *= 1 - shut; out[S.squint] = Math.min(out[S.squint], 1.2) * (1 - shut * 0.8);
    out[S.lookUp] *= 1 - shut; out[S.lookDown] *= 1 - shut; out[S.lookL] *= 1 - shut; out[S.lookR] *= 1 - shut;
    out[S.open] = Math.min(out[S.open], 1.6);
    if (this.real) {
      out[S.cheek] *= 1 - shut * 0.5;
      const F = this.fold, up = out[S.browUp] + out[S.browIn] * 0.6, sq = out[S.squint] * 0.7 + out[S.cheek] * 0.6, dn = out[S.browDown] * 0.8 + out[S.sneer] * 0.8;
      F[0] = clamp(up + out[S.browUpL], 0, 1.2); F[1] = clamp(sq + out[S.smileL] * 0.6, 0, 1.2); F[2] = clamp(dn + out[S.smileL] * 0.7 + out[S.sneerL] * 0.8 + out[S.browDownL] * 0.8, 0, 1.2);
      F[3] = clamp(up + out[S.browUpR], 0, 1.2); F[4] = clamp(sq + out[S.smileR] * 0.6, 0, 1.2); F[5] = clamp(dn + out[S.smileR] * 0.7 + out[S.browDownR] * 0.8, 0, 1.2);
      F[6] = clamp((out[S.open] * this.gape.open + out[S.oo] * this.gape.oo + out[S.ee] * this.gape.ee + out[S.lipUp] * (this.gape.lipUp || 0)) / 0.015, 0, 1);
    }
    if (this.have) {
      for (const k in FALLBACK) if (!this.have.has(k)) { const [f, s] = FALLBACK[k]; out[S[f]] += out[S[k]] * s; }
      for (const [i, l] of this.spare) if (out[i] > 0) for (const [f, s] of l) out[f] += out[i] * s;
    }
    this.snap = false;
    return out;
  }
}
const LOWER = SHAPES.map(n => /^(open|oo|ee|mm|smile|frown|stretch|press|pucker|chin|mouth|lip|ff|ch)/.test(n));
