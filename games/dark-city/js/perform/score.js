// The plan of a performance: for one line and one face, when feeling swells, where the eyes go,
// when they blink and how the head moves. Worked out once from the track, so it plays the same every time.
import { rng, clamp, smooth, hash } from '../core/util.js';
import { effort, pitch } from './speech.js';
import { FAMILY, familyOf } from './express.js';

const plans = new WeakMap();

export function scoreOf(t, mood, who = '', manner = {}) {
  let m = plans.get(t); if (!m) plans.set(t, (m = new Map()));
  const key = mood + '|' + who; let p = m.get(key);
  if (!p) m.set(key, (p = plan(t, mood || t.mood || 'calm', who, manner)));
  return p;
}

function plan(t, mood, who, manner) {
  const r = rng(t.seed ^ hash(who)), fam = FAMILY[familyOf(mood)], alien = manner.alien ?? 0;
  const P = t.phrases.length ? t.phrases : [{ t0: t.start, t1: t.end, end: '.', rise: 0, lv: 0.5, i: 0 }];
  const span = Math.max(0.5, t.end - t.start);
  let arc = fam.arc;
  if (t.cues.rise) arc = 'rise'; else if (t.cues.fall) arc = 'early';

  // feeling over the line
  const shape = u => arc === 'rise' ? 0.7 + 0.45 * u : arc === 'early' ? 1.2 - 0.5 * smooth(u * 1.3) : arc === 'late' ? 0.75 + 0.4 * smooth((u - 0.3) / 0.6) : 0.9 + 0.15 * Math.sin(u * Math.PI);
  // each phrase has its own weight
  const weight = P.map((p, i) => (0.85 + 0.3 * r()) * (p.end === '!' ? 1.12 : 1) * (0.9 + 0.2 * p.lv));
  // where one feeling gives way to another
  let turnAt = t.start + span * 0.5;
  if (P.length > 1) { let best = 1e9; for (let i = 1; i < P.length; i++) { const d = Math.abs((P[i].t0 - t.start) / span - 0.45); if (d < best) { best = d; turnAt = (P[i - 1].t1 + P[i].t0) / 2; } } }

  // gaze: look away as a thought is gathered, come back to land it
  const av = clamp(fam.avert * (manner.avert ?? 1) * (t.cues.away ? 1.8 : 1) * (t.cues.think ? 1.5 : 1) * (t.cues.lean || t.cues.command || t.cues.plead ? 0.5 : 1) * (1 - alien * 0.8), 0, 0.95);
  const away = [];
  let sideX = r() < 0.5 ? -1 : 1;
  const dir = () => {
    if (r() < 0.35) sideX = -sideX;
    const [dx, dy] = t.cues.think ? FAMILY.think.dir : fam.dir, mag = 0.22 + r() * 0.16;
    return [sideX * dx * mag, dy * mag * 0.8 + (r() - 0.5) * 0.06];
  };
  P.forEach((p, i) => {
    const len = p.t1 - p.t0, last = i === P.length - 1;
    const chance = av * (i === 0 ? 1.5 : 1.1) * (len < 0.6 ? 0.5 : 1);
    if (r() < chance) {
      const [x, y] = dir(), a = p.t0 - 0.25 - r() * 0.15;
      // questions and appeals end on the listener
      const hold = p.end === '?' || p.end === '!' ? 0.35 : 0.45 + r() * 0.35 + (av > 0.6 ? 0.3 : 0);
      const b = Math.min(p.t0 + Math.max(0.45, len * hold), last && av < 0.6 ? p.t1 - 0.3 : p.t1 + 0.4);
      if (b - a > 0.35) away.push({ a, b, x, y });
    } else if (len > 2.5 && r() < av) {
      const [x, y] = dir(), a = p.t0 + len * (0.3 + r() * 0.3); away.push({ a, b: a + 0.5 + r() * 0.5, x: x * 0.8, y: y * 0.8 });
    }
    if (last && av > 0.5 && r() < av && p.end !== '?') { const [x, y] = dir(); away.push({ a: p.t1 - 0.1, b: p.t1 + 1.5 + r(), x, y: Math.max(y, 0.1) }); }
  });

  // blinks gather at the ends of phrases and on large shifts of gaze
  const blinks = [], rate = fam.blink * (manner.blink ?? 1) * (1 - alien * 0.7);
  let lastB = -2;
  const blink = at => { if (at - lastB > 1.4) { blinks.push(at); lastB = at; } };
  const cand = [];
  for (const p of P) { cand.push([p.t1 + 0.02 + r() * 0.12, p.end === ',' ? 0.25 : 0.5]); if (p.t1 - p.t0 > 3) cand.push([p.t0 + (p.t1 - p.t0) * (0.4 + r() * 0.2), 0.3]); }
  for (const w of away) { cand.push([w.a, 0.4]); cand.push([w.b, 0.25]); }
  cand.sort((a, b) => a[0] - b[0]);
  for (const [at, c] of cand) if (r() < c * rate) blink(at);

  // head: a carriage for each phrase, a stroke on each beat
  const live = (0.5 + 0.8 * t.ar) * (1 - alien * 0.85) * (t.deliv.whisper ? 0.6 : 1);
  const poses = P.map((p, i) => {
    const q = p.end === '?';
    return { t: p.t0 - 0.15, yaw: (r() - 0.5) * 0.16 * live, pitch: (q ? -0.04 : 0.01) + (r() - 0.5) * 0.06 * live, roll: (r() < 0.5 ? -1 : 1) * (q ? 0.07 : 0.02 + r() * 0.05) * Math.min(1.2, live) };
  });
  const strokes = t.beats.map(b => {
    let kind = b.tag.neg ? 'shake' : b.tag.yes ? 'nod' : b.pitch > 0.45 && r() < 0.5 ? 'up' : r() < 0.2 ? 'tilt' : r() < 0.15 ? 'turn' : 'down';
    if (kind === 'shake' && (alien > 0.5 || r() < 0.3)) kind = 'down';
    return { t: b.t, k: b.k * live, kind, sg: r() < 0.5 ? -1 : 1, brow: r() < 0.85 ? b.k : b.k * 0.3 };
  });

  // a colouring unlike the mood itself comes forward partway through a longer line
  const shift = t.tint && familyOf(t.tint) !== familyOf(mood) && span > 2.2 && P.length > 1 && t.tint !== 'calm' ? 0.5 + r() * 0.4 : 0;
  return { t, mood, fam, family: familyOf(mood), arc, shape, weight, turnAt, shift, away, blinks, poses, strokes, live, P, span, alien };
}

// Strength of feeling at `time`, about 1.
export function swell(S, time) {
  const t = S.t, u = clamp((time - t.start) / S.span, 0, 1);
  let w = S.weight[0] ?? 1;
  for (let i = 1; i < S.P.length; i++) { const k = smooth((time - S.P[i].t0 + 0.3) / 0.6); if (k <= 0) break; w += (S.weight[i] - w) * k; }
  const e = 0.82 + 0.3 * effort(t, time + 0.1);
  const pre = time < t.start ? 0.75 + 0.25 * smooth(1 - (t.start - time) / 0.4) : 1;
  return Math.min(1.35, S.shape(u) * w * e) * pre * (1 - S.alien * 0.5) + S.alien * 0.5;
}
// How far the second feeling of a line has taken over.
export const turned = (S, time) => smooth((time - S.turnAt + 0.25) / 0.7);

export function awayAt(S, time, out) {
  out[0] = out[1] = out[2] = 0;
  for (const w of S.away) {
    if (time < w.a || time > w.b + 0.1) continue;
    const k = time > w.b ? 0 : 1; out[0] = w.x * k; out[1] = w.y * k; out[2] = k;
  }
  return out;
}
// The same, eased, for the head that follows the eyes.
export function awaySlow(S, time, out) {
  out[0] = out[1] = 0;
  for (const w of S.away) {
    const k = smooth((time - w.a - 0.05) / 0.35) * (1 - smooth((time - w.b - 0.05) / 0.35));
    if (k > 0) { out[0] += w.x * k; out[1] += w.y * k; }
  }
  return out;
}

const stroke = (d, pre, post) => (d < -pre || d > post ? 0 : d < 0 ? smooth(1 + d / pre) : 1 - smooth(d / post));

export function browAt(S, time) {
  let v = 0;
  for (const s of S.strokes) { const d = time - s.t; if (d < -0.2) break; const e = s.brow * stroke(d, 0.2, 0.55); if (e > v) v = e; }
  return v;
}

const soft = (v, m) => m * Math.tanh(v / m);
// Head offsets in radians: [pitch down, yaw, roll].
export function headAt(S, time, out) {
  let p = 0, y = 0, r = 0; const t = S.t;
  const on = smooth((time - t.start + 0.3) / 0.5) * (1 - smooth((time - t.end) / 1.2));
  if (on > 0 && S.poses.length) {
    let cp = S.poses[0].pitch, cy = S.poses[0].yaw, cr = S.poses[0].roll;
    for (let i = 1; i < S.poses.length; i++) {
      const q = S.poses[i], k = smooth((time - q.t) / 0.55); if (k <= 0) break;
      cp += (q.pitch - cp) * k; cy += (q.yaw - cy) * k; cr += (q.roll - cr) * k;
    }
    p = cp * on; y = cy * on; r = cr * on;
    p -= pitch(t, time) * 0.035 * S.live * on; // the chin rides the melody
  }
  for (const s of S.strokes) {
    const d = time - s.t; if (d < -0.25) break; if (d > 0.9) continue;
    const e = s.k * stroke(d, 0.14, 0.4), pre = s.k * stroke(d + 0.16, 0.1, 0.14);
    if (s.kind === 'down') p += 0.075 * e - 0.02 * pre;
    else if (s.kind === 'up') p -= 0.06 * e;
    else if (s.kind === 'tilt') { r += s.sg * 0.06 * e; p += 0.03 * e; }
    else if (s.kind === 'turn') y += s.sg * 0.07 * e;
    else if (s.kind === 'nod') p += 0.07 * s.k * Math.sin(Math.max(0, d + 0.1) * 16) * stroke(d - 0.15, 0.25, 0.6);
    else if (s.kind === 'shake') y += 0.09 * s.k * Math.sin((d + 0.15) * 17) * stroke(d - 0.2, 0.35, 0.6);
  }
  out[0] = soft(p, 0.13); out[1] = soft(y, 0.14); out[2] = soft(r, 0.11); return out;
}

// What a listener does with the same line.
export function replyOf(t, mood, who, manner = {}) {
  let m = plans.get(t); if (!m) plans.set(t, (m = new Map()));
  const key = 'heard|' + mood + '|' + who; let p = m.get(key); if (p) return p;
  const r = rng((t.seed ^ hash(who)) + 77), fam = FAMILY[familyOf(mood)], alien = manner.alien ?? 0;
  const nods = [], blinks = [], lifts = [];
  const willing = fam.nod * (1 - alien);
  for (const ph of t.phrases) {
    if (ph.t1 - ph.t0 > 0.7 && r() < 0.4 * willing) nods.push({ t: ph.t1 + 0.1 + r() * 0.25, k: 0.5 + r() * 0.5, n: r() < 0.5 ? 2 : 1 });
    if (r() < 0.4 * (manner.blink ?? 1)) blinks.push(ph.t1 + 0.15 + r() * 0.3);
  }
  for (const b of t.beats) if (b.k > 0.6 && r() < 0.5) lifts.push({ t: b.t + 0.25 + r() * 0.2, k: b.k });
  const first = t.beats[0]?.t ?? t.start;
  p = { t, fam, mood, echo: fam.echo, k: fam.echoK * (0.6 + 0.6 * t.k) * (0.8 + 0.4 * r()) * (1 - alien * 0.8), at: Math.max(0.3, Math.min(first, t.start + 1.2)) + 0.2 + r() * 0.4,
    nods, blinks, lifts, tilt: (r() < 0.5 ? -1 : 1) * (r() < 0.5 ? 0.05 + r() * 0.04 : 0) * (1 - alien), recoil: (fam === FAMILY.angry || t.deliv.shout) ? (0.5 + r() * 0.5) * (1 - alien) : 0 };
  m.set(key, p); return p;
}
export function replyHead(Rp, time, out) {
  let p = 0; const on = smooth((time - Rp.at) / 0.8);
  for (const n of Rp.nods) { const d = time - n.t, len = 0.38 * n.n; if (d > 0 && d < len) p += 0.075 * n.k * (0.5 - 0.5 * Math.cos((d / 0.38) * Math.PI * 2)); }
  out[0] = p - 0.06 * Rp.recoil * on * (1 - 0.5 * smooth((time - Rp.at - 1) / 1.5)); out[1] = 0; out[2] = Rp.tilt * on; return out;
}
