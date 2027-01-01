// Original new-wave score: bubbling analogue arpeggios, pumping octave bass,
// gated snares and overdriven guitar. Rendered to seamless stereo loops.
import { RATE, hz, tone, fm, drum, reseed, buf } from './synth.js';

const mtof = hz;
// chord = [root midi, ...intervals]
const m7 = [0, 3, 7, 10], M = [0, 4, 7], m = [0, 3, 7], M7 = [0, 4, 7, 11], sus = [0, 5, 7], d7 = [0, 4, 7, 10];

export const SONGS = {
  title: { bpm: 118, prog: [[45, m7], [41, M7], [48, M], [43, sus]], lead: 'saw', drums: 'half', gtr: 0.5, arp: 1, mel: [[0, 76, 1.5], [1.5, 74, 0.5], [2, 72, 2], [4, 72, 1], [5, 69, 1], [6, 72, 2], [8, 79, 1.5], [9.5, 76, 0.5], [10, 74, 2], [12, 74, 3], [15, 71, 1]] },
  chase: { bpm: 132, prog: [[40, m], [48, M], [43, M], [50, M]], lead: 'gtr', drums: 'drive', gtr: 1, arp: 1, mel: [[0, 71, 0.75], [0.75, 71, 0.75], [1.5, 74, 0.5], [2, 76, 1.5], [4, 76, 0.75], [4.75, 74, 0.75], [5.5, 72, 0.5], [6, 67, 1.5], [8, 74, 0.75], [8.75, 74, 0.75], [9.5, 76, 0.5], [10, 79, 1], [11, 78, 1], [12, 78, 1.5], [13.5, 76, 0.5], [14, 74, 2]] },
  lounge: { bpm: 108, prog: [[50, m7], [43, d7], [48, M7], [45, m7]], lead: 'keys', drums: 'disco', gtr: 0.35, arp: 0.6, mel: [[0.5, 77, 0.5], [1, 76, 0.5], [1.5, 74, 1.5], [4, 74, 0.5], [4.5, 77, 0.5], [5, 79, 2], [8.5, 76, 0.5], [9, 79, 0.5], [9.5, 83, 1.5], [12, 81, 1], [13, 79, 1], [14, 76, 2]] },
  night: { bpm: 124, prog: [[45, m], [45, m], [41, M], [43, M]], lead: 'saw', drums: 'four', gtr: 0.4, arp: 1.2, mel: [[0, 81, 0.5], [0.75, 79, 0.5], [1.5, 76, 1], [3, 72, 0.5], [3.5, 74, 0.5], [4, 76, 3], [8, 77, 0.5], [8.75, 76, 0.5], [9.5, 72, 1], [11, 69, 1], [12, 71, 1.5], [13.5, 74, 0.5], [14, 79, 2]] },
  dread: { bpm: 138, prog: [[38, m], [46, M], [43, m], [45, M]], lead: 'brass', drums: 'drive', gtr: 1, arp: 0.9, mel: [[0, 74, 1.5], [1.5, 77, 0.5], [2, 76, 1], [3, 74, 1], [4, 70, 2], [6, 74, 2], [8, 79, 1.5], [9.5, 77, 0.5], [10, 74, 2], [12, 73, 2], [14, 76, 1], [15, 81, 1]] },
  boss: { bpm: 148, prog: [[40, m], [41, M], [40, m], [47, d7]], lead: 'brass', drums: 'four', gtr: 1.2, arp: 1, mel: [[0, 76, 0.5], [0.5, 76, 0.5], [1, 79, 1], [2, 78, 0.5], [2.5, 76, 1.5], [4, 77, 0.5], [4.5, 77, 0.5], [5, 81, 1], [6, 79, 2], [8, 83, 1], [9, 81, 0.5], [9.5, 79, 0.5], [10, 76, 2], [12, 75, 1], [13, 78, 1], [14, 83, 2]] },
  frenzy: { bpm: 156, prog: [[45, M], [42, m], [38, M], [40, M]], lead: 'saw', drums: 'four', gtr: 1, arp: 1.3, mel: [[0, 81, 0.5], [0.5, 85, 0.5], [1, 88, 1], [2, 85, 0.5], [2.5, 88, 1.5], [4, 90, 1], [5, 88, 0.5], [5.5, 85, 1.5], [8, 86, 0.5], [8.5, 85, 0.5], [9, 81, 1], [10, 78, 1], [11, 81, 1], [12, 83, 2], [14, 88, 2]] },
};

function stereo(n) { return [new Float32Array(n), new Float32Array(n)]; }
function mixIn(dst, src, g, pan = 0) { const l = g * Math.min(1, 1 - pan), r = g * Math.min(1, 1 + pan); for (let i = 0; i < src.length; i++) { dst[0][i] += src[i] * l; dst[1][i] += src[i] * r; } }
function delay(src, sec, fb) { const d = Math.floor(sec * RATE), o = new Float32Array(src.length); for (let i = d; i < src.length; i++) o[i] = (src[i - d] + o[i - d] * fb); return o; }
export function reverb(src, wet = 0.3, size = 1) {
  const out = stereo(src.length);
  [0, 1].forEach(c => {
    const o = out[c];
    for (const dl of [0.0297, 0.0371, 0.0411, 0.0437]) { const d = Math.floor((dl * size + c * 0.0013) * RATE), b = new Float32Array(d); let k = 0, lp = 0; for (let i = 0; i < src.length; i++) { const y = b[k]; lp += (y - lp) * 0.35; b[k] = src[i] + lp * 0.8; o[i] += y * 0.25 * wet; if (++k >= d) k = 0; } }
    for (const dl of [0.005, 0.0017]) { const d = Math.floor(dl * RATE), b = new Float32Array(d); let k = 0; for (let i = 0; i < src.length; i++) { const y = b[k], x = o[i]; b[k] = x + y * 0.5; o[i] = y - x * 0.5; if (++k >= d) k = 0; } }
  });
  return out;
}

const cache = new Map();
// Render one-shots once and stamp them; keeps song rendering fast.
function stamp(dst, key, len, make, t, g = 1) {
  const k = key + RATE; let s = cache.get(k); if (!s) { s = buf(len); make(s); cache.set(k, s); }
  const i0 = Math.floor(t * RATE); for (let i = 0; i < s.length && i0 + i < dst.length; i++) dst[i0 + i] += s[i] * g;
}
export const clearCache = () => cache.clear();

const I = {
  arp: (o, t, n, g) => stamp(o, 'a' + n, 0.3, s => tone(s, 0, 0.09, mtof(n), { w: 'pulse', v: 0.5, d: 0.07, s: 0.1, r: 0.1, cut: 700, env: 3800, fd: 0.06, q: 0.6 }), t, g),
  bass: (o, t, n, g, len = 0.18) => stamp(o, `b${n}_${len}`, len + 0.1, s => { tone(s, 0, len, mtof(n), { w: 'saw', v: 0.6, d: 0.12, s: 0.5, r: 0.04, cut: 260, env: 1400, fd: 0.07, q: 0.4 }); tone(s, 0, len, mtof(n), { w: 'sine', v: 0.3, s: 0.9, r: 0.04, cut: 400 }); }, t, g),
  gtr: (o, t, n, g, len = 0.16) => stamp(o, `g${n}_${len}`, len + 0.15, s => { for (const [iv, dt] of [[0, 0], [7, 0.008], [12, 0.014]]) tone(s, dt, len, mtof(n + iv), { w: 'saw', det: 8, v: 0.5, d: 0.25, s: len > 0.5 ? 0.6 : 0.2, r: 0.08, cut: 2600, env: 1500, fd: 0.1, drive: 5 }); for (let i = 0; i < s.length; i++) s[i] = Math.tanh(s[i] * 1.5) * 0.5; }, t, g),
  pad: (o, t, n, len, g) => stamp(o, `p${n}_${len.toFixed(2)}`, len + 0.6, s => tone(s, 0, len, mtof(n), { w: 'saw', det: 14, v: 0.4, a: 0.25, d: 1, s: 0.8, r: 0.5, cut: 1300 }), t, g),
  keys: (o, t, n, g) => stamp(o, 'k' + n, 1.2, s => { fm(s, 0, 1.2, mtof(n), { v: 0.5, I: 1.8, ratio: 1, dec: 3.5, idec: 6 }); fm(s, 0, 0.3, mtof(n), { v: 0.12, I: 1, ratio: 14, dec: 14 }); }, t, g),
  lead: (kind, o, t, n, len, g) => stamp(o, `l${kind}${n}_${len.toFixed(2)}`, len + 0.5, s => {
    if (kind === 'keys') { fm(s, 0, len + 0.4, mtof(n), { v: 0.5, I: 2.5, ratio: 2, dec: 3, idec: 8 }); }
    else if (kind === 'gtr') { tone(s, 0, len, mtof(n) * 0.97, { to: mtof(n), glide: 0.05, w: 'saw', det: 6, v: 0.5, d: 0.4, s: 0.7, r: 0.12, cut: 2800, drive: 6, vib: 0.008, vr: 6 }); }
    else if (kind === 'brass') tone(s, 0, len, mtof(n), { w: 'saw', det: 12, v: 0.5, a: 0.03, d: 0.3, s: 0.75, r: 0.15, cut: 1400, env: 2600, fd: 0.25, vib: 0.005 });
    else { tone(s, 0, len, mtof(n), { w: 'saw', det: 16, v: 0.45, a: 0.01, d: 0.3, s: 0.7, r: 0.2, cut: 2400, env: 2500, fd: 0.2, vib: 0.006 }); tone(s, 0, len, mtof(n + 12), { w: 'square', v: 0.1, a: 0.01, s: 0.6, r: 0.2, cut: 3000 }); }
  }, t, g),
  dr: (o, t, k, g) => stamp(o, 'd' + k, k === 'crash' ? 1.9 : 0.5, s => ({ kick: () => drum.kick(s, 0), snare: () => drum.snare(s, 0), clap: () => drum.clap(s, 0), hat: () => drum.hat(s, 0), ohat: () => drum.hat(s, 0, 1, true), crash: () => drum.crash(s, 0), shk: () => drum.shaker(s, 0), t1: () => drum.tom(s, 0, 1, 180), t2: () => drum.tom(s, 0, 1, 130), t3: () => drum.tom(s, 0, 1, 95) })[k](), t, g),
};

// layers: which stems play in a given bar. Returns stems mixed to stereo.
export function renderBars(song, bars, plan, tail = 2.5) {
  const S = typeof song === 'string' ? SONGS[song] : song, beat = 60 / S.bpm, len = bars * 4 * beat;
  const mkb = () => buf(len + tail), D = mkb(), Bs = mkb(), A = mkb(), G = mkb(), P = mkb(), L = mkb();
  for (let bar = 0; bar < bars; bar++) {
    const on = plan(bar), [root, ch] = S.prog[bar % S.prog.length], t0 = bar * 4 * beat, at = b => t0 + b * beat;
    const r = root < 40 ? root + 12 : root;
    if (on.crash) I.dr(D, t0, 'crash', 0.8);
    if (on.drums) {
      const st = S.drums, fill = on.fill;
      for (let s = 0; s < 16; s++) {
        const t = at(s / 4);
        if (fill && s >= 8) { if (s % 2 === 0 || s > 11) I.dr(D, t, s < 10 ? 't1' : s < 12 ? 't2' : s < 14 ? 'snare' : 't3', 0.7); continue; }
        if (st === 'four' ? s % 4 === 0 : st === 'half' ? s === 0 || s === 10 : st === 'disco' ? s % 4 === 0 : [0, 6, 8, 10].includes(s) || (s === 14 && bar % 2)) I.dr(D, t, 'kick', 0.8);
        if (st === 'half' ? s === 8 : s === 4 || s === 12) { I.dr(D, t, 'snare', 0.75); if (st !== 'drive') I.dr(D, t, 'clap', 0.5); }
        if (st === 'disco' || st === 'four') { if (s % 4 === 2) I.dr(D, t, 'ohat', 0.55); else I.dr(D, t, 'hat', 0.35); }
        else if (s % 2 === 0) I.dr(D, t, s === 14 ? 'ohat' : 'hat', s % 4 ? 0.6 : 0.4); else if (on.drums > 1) I.dr(D, t, 'shk', 0.6);
      }
    }
    if (on.bass) for (let s = 0; s < 8; s++) {
      if (S.drums === 'half' && s % 2 && s !== 7) continue;
      const oct = S.drums === 'disco' || S.drums === 'four' ? (s % 2 ? 12 : 0) : s === 7 && bar % 2 ? 7 : 0;
      I.bass(Bs, at(s / 2), (root > 45 ? root - 12 : root) + oct, s % 2 ? 0.7 : 0.9, S.drums === 'half' ? 0.4 : +(beat * 0.42).toFixed(3));
    }
    if (on.arp) { const seq = [0, 1, 2, 3, 2, 1, 2, 3], tones = [...ch.slice(0, 3), 12, ch[1] + 12]; for (let s = 0; s < 16; s++) I.arp(A, at(s / 4), r + 12 + tones[(seq[s % 8] + (s >= 8 && on.arp > 1 ? 1 : 0)) % 5], (s % 4 === 0 ? 1 : 0.7) * S.arp); }
    if (on.pad) { if (S.lead === 'keys') { for (const b of [0, 1.5, 2.5]) for (const iv of ch) I.keys(P, at(b), r + 12 + iv, 0.5); } else for (const iv of ch) I.pad(P, t0, r + 12 + iv, 4 * beat, 0.5); }
    if (on.gtr && S.gtr) {
      const pat = S.gtr < 0.6 ? [1.5, 3.5] : [0, 0.75, 1.5, 2.5, 3, 3.5];
      if (on.gtr > 1) I.gtr(G, t0, r, S.gtr, +(beat * 3.5).toFixed(2)); else for (const b of pat) I.gtr(G, at(b), r + (b === 3.5 ? 12 : 0) - (r > 47 ? 12 : 0), S.gtr * (b === 0 ? 1 : 0.75));
    }
    if (on.lead) for (const [b, n, l] of S.mel) if (Math.floor(b / 4) === bar % 4) I.lead(on.leadKind || S.lead, L, at(b % 4), n + (on.up || 0), +(l * beat * 0.92).toFixed(3), on.lead);
  }
  const out = stereo(D.length);
  mixIn(out, D, 0.62); mixIn(out, Bs, 0.36); mixIn(out, A, 0.34, -0.35); mixIn(out, delay(A, beat * 0.75, 0.35), 0.14, 0.6);
  mixIn(out, G, 0.26, 0.45); mixIn(out, delay(G, 0.013, 0), 0.18, -0.5); mixIn(out, P, 0.24, 0.1); mixIn(out, L, 0.42, 0.05); mixIn(out, delay(L, beat * 0.75, 0.3), 0.11, -0.4);
  const send = mkb(); for (let i = 0; i < send.length; i++) send[i] = L[i] * 0.5 + P[i] * 0.4 + A[i] * 0.3 + D[i] * 0.12 + G[i] * 0.15;
  const rv = reverb(send, 0.5, 1.3); for (let c = 0; c < 2; c++) for (let i = 0; i < send.length; i++) out[c][i] += rv[c][i];
  return { out, n: Math.floor(len * RATE) };
}

export function master(out, gain = 1.1) { for (const ch of out) for (let i = 0; i < ch.length; i++) ch[i] = Math.tanh(ch[i] * gain) * 0.89; return out; }

export function renderSong(id) {
  reseed(id.length * 101 + id.charCodeAt(0));
  const calm = id === 'title' || id === 'lounge';
  const { out, n } = renderBars(id, 16, bar => {
    const sec = bar >> 2; // 4 sections: intro groove, theme, lift, theme+
    return { drums: sec === 0 && calm ? (bar >= 2 ? 1 : 0) : sec >= 2 ? 2 : 1, fill: bar % 4 === 3 && sec !== 0, crash: bar % 8 === 4 || (bar === 0 && !calm),
      bass: 1, arp: sec >= 2 ? 2 : 1, pad: 1, gtr: sec === 0 ? 0 : sec === 2 ? (calm ? 0 : 2) : 1, lead: sec === 1 ? 0.9 : sec === 3 ? 1 : sec === 2 && !calm ? 0.6 : 0, up: sec === 2 ? -12 : 0 };
  });
  const loop = stereo(n);
  for (let c = 0; c < 2; c++) { loop[c].set(out[c].subarray(0, n)); for (let i = n; i < out[c].length; i++) loop[c][i - n] += out[c][i]; }
  return master(loop);
}
