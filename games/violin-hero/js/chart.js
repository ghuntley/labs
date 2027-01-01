// Builds a playable chart for one difficulty from a compiled score.
//
// Note kinds
//   bow   a fresh stroke            spic  a bounced stroke
//   slur  fingered under the same stroke as the note before
//   turn  a bow change inside a long sustain
//   open  a grand stroke across the open strings (bow only)
//   pizz  plucked
// `hand` marks strokes the player must bow; everything else needs only a finger.
// dir +1 draws the bow to the right (down-bow), -1 to the left (up-bow).
import { T, LEVELS } from './tuning.js';
import { chordAt, under } from './score.js';

const EPS = 1e-6;
const onGrid = (b, g) => Math.abs(b / g - Math.round(b / g)) < 1e-4;

const SPREAD = [9, 1, 5, 2, 8, 1, 6, 3, 9, 1, 5, 2, 8, 1, 7, 4];
function weight(n, sc, i) {
  let w = 1;
  if (onGrid(n.b, sc.metre)) w += 3; else if (onGrid(n.b, 2)) w += 2; else if (onGrid(n.b, 1)) w += 1.4; else if (onGrid(n.b, 0.5)) w += 0.6;
  // Ties resolve toward an even spread: beat 4's offbeat, then beat 2's, and so on.
  const slot = Math.round((n.b % 4) * 4) % 16;
  w += SPREAD[slot] * 0.02;
  w += Math.min(n.d, 3) * 0.9;
  if (n.acc) w += 1.5;
  if (n.grand) w += 3;
  if (n.vib) w += 2;
  if (!n.slur) w += 0.4;
  const prev = sc.lead[i - 1];
  if (!prev || n.t - (prev.t + prev.dur) > 0.2) w += 1.5;
  return w;
}

// Pick the most salient onsets first, keeping a minimum gap and a cap on
// how many land in any two-second stretch.
function reduce(sc, L) {
  const ns = sc.lead, n = ns.length;
  const order = ns.map((x, i) => i).sort((i, j) => weight(ns[j], sc, j) - weight(ns[i], sc, i) || i - j);
  const taken = new Uint8Array(n);
  const W = 1.0;
  for (const i of order) {
    const t = ns[i].t;
    let ok = true, near = 0;
    const around = [];
    for (let j = i - 1; j >= 0 && t - ns[j].t < 2 * W; j--) if (taken[j]) { if (t - ns[j].t < L.gapSec - 0.004) { ok = false; break; } around.push(ns[j].t); }
    if (ok) for (let j = i + 1; j < n && ns[j].t - t < 2 * W; j++) if (taken[j]) { if (ns[j].t - t < L.gapSec - 0.004) { ok = false; break; } around.push(ns[j].t); }
    if (!ok) continue;
    if (L.perSec) {
      // every window of 2W that contains t must stay under the cap
      for (const s0 of [t - 2 * W + 0.01, t - W, t]) {
        near = around.reduce((m, u) => m + (u >= s0 && u < s0 + 2 * W ? 1 : 0), 0);
        if (near >= L.perSec * 2 * W) { ok = false; break; }
      }
      if (!ok) continue;
    }
    taken[i] = 1;
  }
  const out = [];
  for (let i = 0; i < n; i++) if (taken[i]) out.push(i);
  return out;
}

// Assign strings so hand motion follows the melodic contour.
function fingering(ps, ts, L, breaks) {
  const n = ps.length, lanes = new Array(n).fill(0);
  let s = 0;
  while (s < n) {
    let e = s + 1;
    while (e < n && e - s < 16 && !breaks[e] && ts[e] - ts[e - 1] < 1.6) e++;
    if (e - s < 5) while (e < n && e - s < 8 && ts[e] - ts[e - 1] < 1.6) e++;
    const seg = ps.slice(s, e), m = seg.length;
    const uniq = [...new Set(seg)].sort((a, b) => a - b);
    const lo = uniq[0], hi = uniq[uniq.length - 1];
    const span = Math.min(3, Math.max(1, Math.min(uniq.length - 1, Math.ceil((hi - lo) / 3))));
    const centre = Math.max(span / 2, Math.min(3 - span / 2, 1.5 + ((lo + hi) / 2 - 74) / 8));
    const ideal = p => uniq.length === 1 ? Math.max(0, Math.min(3, Math.round((p - 60) / 8))) : centre - span / 2 + uniq.indexOf(p) / (uniq.length - 1) * span;
    const cost = [], back = [];
    for (let i = 0; i < m; i++) {
      const c = [0, 1, 2, 3].map(l => Math.abs(l - ideal(seg[i])));
      const bk = [0, 0, 0, 0];
      for (let l = 0; l < 4; l++) {
        if (i === 0) { if (s > 0 && ts[s] - ts[s - 1] < 0.8) c[l] += Math.max(0, Math.abs(l - lanes[s - 1]) - L.maxJump) * 3; continue; }
        const dp = seg[i] - seg[i - 1], fast = ts[s + i] - ts[s + i - 1] < 0.2;
        let best = Infinity;
        for (let k = 0; k < 4; k++) {
          const dl = l - k, ad = Math.abs(dl);
          let v = cost[i - 1][k];
          if (dp === 0) v += dl ? 4 : 0;
          else if (dl === 0) v += 2.4;
          else {
            if (Math.sign(dl) !== Math.sign(dp)) v += 6;
            v += Math.abs(ad - Math.min(3, Math.max(1, Math.round(Math.abs(dp) / 4)))) * 0.7;
          }
          if (ad > L.maxJump) v += 8;
          if (fast && ad > 2) v += 3;
          if (v < best) { best = v; bk[l] = k; }
        }
        c[l] += best;
      }
      cost.push(c); back.push(bk);
    }
    let l = cost[m - 1].indexOf(Math.min(...cost[m - 1]));
    for (let i = m - 1; i >= 0; i--) { lanes[s + i] = l; l = back[i][l]; }
    s = e;
  }
  return lanes;
}

const cache = new Map();

export function buildChart(sc, levelIdx) {
  const key = `${sc.id}:${levelIdx}`;
  if (cache.has(key)) return cache.get(key);
  const L = LEVELS[levelIdx];
  const gap = L.gapSec;
  const keep = reduce(sc, L);
  const src = keep.map(i => sc.lead[i]);
  const lanes = fingering(src.map(n => Math.max(n.p, ...n.x)), src.map(n => n.t), L, src.map((n, i) => i > 0 && n.sec !== src[i - 1].sec));
  const manual = L.handBow > 0, full = L.handBow >= 1;
  const pulse = Math.max(0.55, sc.spb * 0.95);

  const notes = [];
  let dir = -1, chain = 0, lastChord = -9, lastHand = -9, strokeStart = 0;
  const push = o => {
    const n = { i: notes.length, lane2: -1, len: 0, kind: 'bow', hand: false, from: -1, vib: false, acc: false, phrase: -1, x: [], tied: false, head: -1, ...o };
    notes.push(n); return n;
  };

  for (let k = 0; k < src.length; k++) {
    const n = src[k], nx = src[k + 1];
    const srcEnd = (keep[k + 1] ?? sc.lead.length) - 1;
    const prev = notes[notes.length - 1];
    const room = nx ? nx.t - n.t : n.dur + 1;
    const lane = lanes[k];
    const since = prev ? n.t - prev.t : 9, breath = prev ? n.t - (prev.t + prev.len) : 9;
    const top = Math.max(n.p, ...n.x);
    const common = { t: n.t, b: n.b, p: top, src: keep[k], srcEnd, sec: n.sec };
    const fresh = () => { dir = breath > Math.max(0.6, sc.spb * 1.5) && onGrid(n.b, 1) ? 1 : -dir; strokeStart = n.t; chain = 0; };

    if (n.grand && L.sweeps) {
      fresh(); if (breath > 0.4) dir = 1;
      const low = Math.min(n.p, ...n.x), ch = chordAt(sc, n.b);
      const x = [...new Set([low, ...under(ch, low, 1)])].filter(q => q < top);
      push({ ...common, lane: dir > 0 ? 1 : 2, dir, kind: 'open', hand: true, acc: true, x });
      lastHand = n.t;
      continue;
    }

    let len = 0;
    if (!n.spic && !n.pizz && !n.grand && n.dur >= L.holdMin) {
      len = Math.min(n.dur, room - Math.max(T.holdTailGapSec, Math.min(0.25, gap * 0.75)));
      if (len < L.holdMin * 0.8) len = 0;
    }

    let kind = n.pizz ? 'pizz' : n.spic ? 'spic' : 'bow';
    const linkable = prev && (prev.kind === 'bow' || prev.kind === 'slur' || prev.kind === 'spic') && prev.len === 0 && prev.lane2 < 0 && prev.lane !== lane;
    let slur = false;
    if (manual && kind !== 'pizz' && linkable && !n.acc) {
      const written = n.slur || (keep[k] > keep[k - 1] + 1 && sc.lead[keep[k] - 1].slur);
      const quick = since <= Math.max(0.3, sc.spb * 0.55);
      if (full) slur = quick && chain < L.slurMax && n.t - strokeStart < 1.2 && ((written && kind === 'bow') || since < 0.15);
      // Gentler bowing: the bow hand keeps the pulse, passing notes are fingered.
      else slur = since < 1.3 && chain < 4 && len === 0 && (n.t - lastHand < pulse || (written && quick) || (!onGrid(n.b, 1) && !n.grand));
    }
    if (slur) { kind = 'slur'; chain++; }
    else if (kind !== 'pizz') fresh();
    else chain = 0;

    let hand = manual && (kind === 'bow' || kind === 'spic');
    // On the gentler rung a note crowded against the last stroke may be tapped.
    if (hand && !full && !n.acc && n.t - lastHand < pulse) hand = false;
    if (hand) lastHand = n.t;

    const base = { ...common, lane, len, dir, kind, hand, from: slur ? prev.i : -1, acc: n.acc, lane2: -1, x: [] };

    // Double stops on neighbouring strings.
    if (L.chords > 0 && (kind === 'bow' || kind === 'spic')) {
      const strong = onGrid(n.b, sc.metre), loud = sc.sections[n.sec].energy;
      const wants = n.x.length > 0 || (L.chords >= 1 && ((n.acc && room > 0.3) || (strong && len > 0.6 && loud > 0.7))) ||
        (L.chords > 1 && strong && room >= 0.36 && loud > 0.8);
      const spacing = L.chords < 1 ? 3 : L.chords > 1 ? 1.2 : 2;
      if (wants && n.t - lastChord >= spacing && since > 0.2) {
        const low = n.x.length ? Math.min(n.p, ...n.x) : under(chordAt(sc, n.b), n.p, 1)[0];
        if (low !== undefined && top - low >= 3) {
          base.lane = Math.max(1, lane); base.lane2 = base.lane - 1; base.x = [low];
          lastChord = n.t;
        }
      }
    }
    if (!base.x.length && n.x.length) base.x = [Math.min(n.p, ...n.x)];

    const vib = len >= 0.75 && (n.vib || len >= 1.25 || (len >= 0.9 && k % 3 === 0));

    // A sustain longer than one bow is split by bow changes on the beat.
    if (len > L.turnSec * 1.2) {
      const parts = Math.ceil(len / L.turnSec - 0.2);
      const seg = Math.max(1, Math.round(len / parts / sc.spb)) * sc.spb;
      const edges = [n.t];
      for (let c = n.t + seg; c < n.t + len - 0.4; c += seg) edges.push(c);
      edges.push(n.t + len);
      let head = -1;
      for (let j = 0; j < edges.length - 1; j++) {
        const piece = { ...base, t: edges[j], b: n.b + (edges[j] - n.t) / sc.spb, len: edges[j + 1] - edges[j], vib, tied: j < edges.length - 2 };
        if (j === 0) head = push(piece).i;
        else { dir = -dir; push({ ...piece, dir, kind: 'turn', hand: manual, from: notes.length - 1, head, acc: false, src: -1, srcEnd: -1 }); }
      }
      continue;
    }
    push({ ...base, vib });
  }

  // Crescendo phrases: about two bars, spread through the piece.
  const phrases = [];
  const barSec = sc.spb * sc.metre, every = Math.max(barSec * 6, 11);
  let nextAt = (notes[0]?.t ?? 0) + barSec;
  for (let i = 0; i < notes.length; i++) {
    const n = notes[i];
    if (n.t < nextAt || n.from >= 0) continue;
    if (n.t > sc.length - barSec * 6) break;
    const endT = (Math.floor(n.b / sc.metre + EPS) + 2) * barSec;
    let j = i;
    while (j + 1 < notes.length && ((notes[j + 1].t < endT - 0.01 && j - i < 12) || notes[j + 1].kind === 'turn')) j++;
    if (j - i < 2) continue;
    const id = phrases.length;
    for (let q = i; q <= j; q++) notes[q].phrase = id;
    phrases.push({ id, a: i, z: j, t: n.t, end: notes[j].t + notes[j].len });
    nextAt = n.t + every * (sc.sections[n.sec].star ? 0.8 : 1.1);
    i = j;
  }

  // Each lead note belongs to the chart note at or before it.
  const owner = new Array(sc.lead.length).fill(-1);
  for (const n of notes) if (n.src >= 0) for (let q = n.src; q <= n.srcEnd; q++) owner[q] = n.i;

  let par = 0;
  notes.forEach((n, i) => {
    par += (T.perfectPoints + (n.len ? n.len / sc.spb * T.holdPointsPerBeat + T.holdDoneBonus : 0)) * Math.min(T.maxMult, 1 + Math.floor((i + 1) / T.comboStep));
  });
  const chart = { id: sc.id, level: levelIdx, L, manual, notes, phrases, owner, par: Math.round(par), spb: sc.spb, length: sc.length };
  cache.set(key, chart);
  return chart;
}

export const STARS = [0.08, 0.2, 0.36, 0.55, 0.8];
export const starsFor = (score, par) => STARS.filter(s => score >= s * par).length;
