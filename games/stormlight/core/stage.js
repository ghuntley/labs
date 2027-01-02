// Staging for conversations: who may appear on screen, and where a camera
// can stand to see them.
import { free, confine } from './layout.js';
import { clamp, hash, rng, angDiff } from './util.js';
import { moodName } from './mood.js';

const SELVES = new Set(['Shallan', 'Veil', 'Radiant', 'Formless']);
const AWAY = /(writing|written|writes|heard|speaks?|speaking|communicat\w*|repl\w*|reach\w*|correspond\w*|present|contact\w*|advis\w*)\b[^,.]*\b(by|via|through|over) (a |the )?(spanreed|cube|seon)|(by|via|through) spanreed|through (a |the )?(communication )?cube|disembodied|bodiless|unseen (voice|speaker|writer)|in (the back of )?[\w'’]+ (mind|head|thoughts)|(voice|part|persona|aspect) (in|of|inside) Shallan|inside Shallan/i;

/** Whether `who` is another side of the hero, heard from within. */
export const isSelf = (who, pov) => who !== pov && SELVES.has(who) && SELVES.has(pov);
/** Whether a cast member can step on stage for a conversation. */
export function present(who, pov, cast) {
  if (!who || !cast || who === pov || isSelf(who, pov)) return false;
  if (cast.look === 'wisp' || cast.look === 'creature') return false;
  return !AWAY.test(cast.note || '') && !/\bvoice\b/i.test(who);
}

/** Free places around the hero for extra speakers, fanned out in front. */
export function places(L, p, n, taken = [], yaw = p.yaw) {
  const out = [], all = [...taken];
  for (let i = 0; i < n; i++) {
    let best = null;
    for (const r of [2.4, 3, 1.9, 3.6]) {
      for (let k = 0; k < 16 && !best; k++) {
        const a = yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.42 + (taken.length ? 0.9 : 0), x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
        if (free(L, x, z, 0.6) && all.every(o => Math.hypot(o.x - x, o.z - z) > 1.5)) best = { x, z };
      }
      if (best) break;
    }
    best ||= confine(L, { x: p.x + Math.sin(yaw + i) * 2, z: p.z + Math.cos(yaw + i) * 2 }, 0.6);
    out.push(best); all.push(best);
  }
  return out;
}

/** Distance along a ray before it enters an upright box {x, z, hx, hz, top, ry}. */
export function hitBox(o, d, b, max) {
  const c = Math.cos(b.ry || 0), s = Math.sin(b.ry || 0), ox = o.x - b.x, oz = o.z - b.z;
  const px = ox * c - oz * s, pz = ox * s + oz * c, dx = d.x * c - d.z * s, dz = d.x * s + d.z * c;
  let t0 = -Infinity, t1 = max;
  for (const [q, v, lo, hi] of [[px, dx, -b.hx, b.hx], [pz, dz, -b.hz, b.hz], [o.y, d.y, b.low ?? -1, b.top]]) {
    if (Math.abs(v) < 1e-6) { if (q < lo || q > hi) return max; continue; }
    let a = (lo - q) / v, e = (hi - q) / v; if (a > e) [a, e] = [e, a];
    if (a > t0) t0 = a; if (e < t1) t1 = e; if (t0 > t1) return max;
  }
  return t0 < 0 ? max : t0; // a subject standing inside a box is left alone
}

/** Picks the clearest of several camera angles around a subject.
 *  `room(dir, d)` returns how far the camera can go along `dir`. */
export function chooseAngle(base, side, spread, d, room) {
  let best = null;
  const tries = [];
  for (const k of [1, 1.5, 0.6, 2.1]) tries.push(spread * k * side, -spread * k * side);
  tries.forEach((off, i) => {
    if (best && best.score > d * 0.97) return;
    const a = base + off, r = room(a, d), score = Math.min(r, d) - i * 0.06 - (Math.sign(off) !== Math.sign(side) ? 0.25 : 0);
    if (!best || score > best.score) best = { a, r: Math.min(r, d), score };
  });
  return best;
}

// ------------------------------------------------------------ blocking
export const BLOCK = { pairM: 1.6, closeM: 1.35, tenseM: 1.95, gapM: 1.05, ringGapM: 1.2, openRad: 0.28, turnShare: 0.55, cheatRad: 0.45 };

/** How near two people stand for the feeling of what they say. */
export function spacing(lines) {
  const text = lines.map(l => l[1]).join(' ');
  if (/\b(my love|darling|beloved|whisper|quietly|between us|listen closely|embrace)\b/i.test(text)) return BLOCK.closeM;
  if ((text.match(/!/g) || []).length >= 2 || /\b(traitor|how dare|liar|coward|kill you|get out)\b/i.test(text)) return BLOCK.tenseM;
  return BLOCK.pairM;
}

/**
 * Arranges `n` people around the hero at `p` the way a group gathers: a pair face
 * to face, three in a loose triangle, more in an uneven ring with one side left
 * open. The first is the principal. `ok(x, z)` may veto ground.
 * Returns [{ x, z, yaw }] and the group's centre and the open side's direction.
 */
export function gather(L, p, n, { yaw = p.yaw, gap = BLOCK.pairM, seed = 1, ok = () => true, taken = [] } = {}) {
  const R = rng(seed), out = [];
  if (!n) return { at: out, c: { x: p.x, z: p.z }, open: yaw + Math.PI / 2 };
  const total = n + 1, flip = R() < 0.5 ? 1 : -1;
  // slots as [angle from the hero, distance] or, for rings, angles round a shared centre
  let slots, ring = 0;
  if (n === 1) slots = [[0, gap]];
  else if (n === 2) { const s = 0.42 + R() * 0.12; slots = [[-s * flip, gap + 0.05], [s * flip, gap + 0.15 + R() * 0.25]]; }
  else {
    // leave a wider opening on one side of the ring
    const arc = Math.PI * 2 - 1.3; ring = Math.max(1.3, (total * BLOCK.ringGapM * 1.1) / arc);
    slots = Array.from({ length: n }, (_, i) => [((i + 1) / total) * arc * flip + (R() - 0.5) * 0.18, ring * (0.92 + R() * 0.2)]);
    // the principal stands across from the hero
    const mid = Math.floor(n / 2); [slots[0], slots[mid]] = [slots[mid], slots[0]];
  }
  const place = base => {
    if (!ring) return slots.map(([a, d]) => ({ x: p.x + Math.sin(base + a) * d, z: p.z + Math.cos(base + a) * d }));
    // the hero sits on the ring; the opening lies beside them
    const h = base + Math.PI, c = { x: p.x + Math.sin(base) * ring, z: p.z + Math.cos(base) * ring };
    return slots.map(([a, r]) => ({ x: c.x + Math.sin(h + a) * r, z: c.z + Math.cos(h + a) * r }));
  };
  const clear = (q, others) => free(L, q.x, q.z, 0.5) && ok(q.x, q.z) && others.every(o => Math.hypot(o.x - q.x, o.z - q.z) > BLOCK.gapM * 0.9);
  let best = null, bs = -1e9;
  for (let k = 0; k < 16; k++) {
    const off = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.39, at = place(yaw + off);
    let s = -Math.abs(off) * 0.6; at.forEach((q, i) => { if (clear(q, [...taken, ...at.slice(0, i)])) s += 3; });
    if (s > bs) { bs = s; best = { at, base: yaw + off }; }
    if (k === 0 && s >= 3 * n) break;
  }
  best.at.forEach((q, i) => {
    let r = clear(q, [...taken, ...out]) ? q : null;
    for (let t = 1; !r && t < 60; t++) {
      const a = t * 2.4, d = 0.15 * Math.sqrt(t) * 2.2, c = { x: q.x + Math.sin(a) * d, z: q.z + Math.cos(a) * d }, far = Math.hypot(c.x - p.x, c.z - p.z);
      if (far > 1.3 && far < 4.2 && clear(c, [...taken, ...out])) r = c;
    }
    out.push(r || places(L, p, 1, [...taken, ...out], best.base)[0]);
  });
  const all = [p, ...out], c = { x: all.reduce((s, q) => s + q.x, 0) / all.length, z: all.reduce((s, q) => s + q.z, 0) / all.length };
  // the widest gap in the ring is where an onlooker would stand
  let open = best.base + (Math.PI / 2) * flip;
  if (n > 1) {
    const A = all.map(q => Math.atan2(q.x - c.x, q.z - c.z)).sort((a, b) => a - b); let w = -1;
    A.forEach((a, i) => { const g = (i + 1 < A.length ? A[i + 1] : A[0] + Math.PI * 2) - a; if (g > w) { w = g; open = a + g / 2; } });
  }
  for (const q of out) {
    // bodies turn mostly toward the middle and cheat a little toward the open side
    const to = Math.atan2(c.x - q.x, c.z - q.z), hero = Math.atan2(p.x - q.x, p.z - q.z);
    const y = to + angDiff(to, hero) * 0.4; q.yaw = y + clamp(angDiff(y, open), -1.6, 1.6) * BLOCK.openRad * 0.6;
  }
  return { at: out, c, open };
}

/** Who each line is said to. `here(name)` says whether someone is on stage. */
export function addressees(lines, hero, here) {
  const names = [...new Set(lines.map(l => l[0]).filter(n => n && here(n)))];
  const count = {}; for (const [n] of lines) if (n) count[n] = (count[n] || 0) + 1;
  const main = names.filter(n => n !== hero).sort((a, b) => count[b] - count[a])[0] || null;
  const short = n => n.split(' ').filter(w => w.length > 2 && /^[A-Z]/.test(w) && !/^(The|High|Lord|Lady|Bright|King|Queen|Highprince|Captain|General)$/.test(w));
  const nick = { Kaladin: ['Kal', 'bridgeboy'], Dalinar: ['Blackthorn'], Shallan: [], Wit: ['Hoid'] };
  const named = (text, who) => names.find(n => n !== who && [...short(n), ...(nick[n] || [])].some(w => new RegExp(`(^|[\\s,])${w}([,.!?]|$)|, ${w}\\b`).test(text)));
  return lines.map(([who, text], i) => {
    if (!who || !here(who)) return null;
    const said = named(text, who); if (said) return said;
    for (let j = i - 1; j >= 0; j--) { const o = lines[j][0]; if (o && o !== who && here(o)) { if (who !== hero && o !== hero && j < i - 2) break; return o; } }
    if (who !== hero && here(hero)) return hero;
    for (let j = i + 1; j < lines.length; j++) { const o = lines[j][0]; if (o && o !== who && here(o)) return o; }
    return who === hero ? main : hero;
  });
}

// ------------------------------------------------------------ coverage
// Shots: height of the frame at the subject in metres, lens, angle off the eyeline, and how far the eyes sit above centre.
export const SHOTS = {
  close: { h: 0.68, fov: 28, ang: 0.42, up: 0.0, eye: 0.08, side: 0.13 },
  medium: { h: 1.0, fov: 32, ang: 0.55, up: 0.02, eye: 0.22, side: 0.13 },
  full: { h: 1.6, fov: 36, ang: 0.7, up: 0.06, eye: 0.3, side: 0.1 },
  ots: { h: 0.95, fov: 30, ang: 0.3, up: 0.03, eye: 0.18, side: 0.14 },
  two: { h: 1.6, fov: 34, ang: 1.3, up: 0.06, eye: 0.24, side: 0 },
  wide: { h: 2.5, fov: 40, ang: 1.1, up: 0.14, eye: 0.1, side: 0 },
  low: { h: 1.15, fov: 34, ang: 0.5, up: -0.22, eye: 0.22, side: 0.13 },
  profile: { h: 0.9, fov: 30, ang: 0.85, up: 0.0, eye: 0.2, side: 0.16 },
};
const INTIMATE = new Set(['sorrow', 'warm', 'pain', 'fear', 'weary']), FORCE = new Set(['anger', 'stern']);

/**
 * Chooses the kind of shot for one line.
 * o: { i, n, text, mood, who, group, first, prev: [kinds], same, narr, seed }
 * Returns a list of kinds, best first, so a blocked shot has somewhere to fall back.
 */
export function coverage(o) {
  const r = rng(hash(`${o.seed}:${o.i}:${o.text}`))(), m = moodName(o.mood || 0), k = (o.mood || 0) & 3, len = (o.text || '').length;
  const prev = o.prev || [], last = prev[prev.length - 1], recent = (s, d = 3) => prev.slice(-d).includes(s);
  const W = { close: 0.8, medium: 1.3, ots: 1.4, two: 0.45, full: 0.3, wide: 0.08, low: 0.05, profile: 0.08 };
  if (o.narr) Object.assign(W, { close: 0.1, medium: 0.4, ots: 0, two: 1.5, full: 0.5, wide: 1.6, low: 0, profile: 0.1 });
  else {
    if (o.i === 0 || !prev.length) { W.wide += o.group > 2 ? 2.2 : 0.6; W.two += 1.8; W.ots += 1.2; W.close = 0.1; }
    if (INTIMATE.has(m)) { W.close += 1 + k * 0.8; W.profile += 0.4; W.full *= 0.3; W.wide = 0; }
    if (FORCE.has(m)) { W.low += 0.5 + k * 0.5; W.close += k * 0.5; }
    if (m === 'wonder' || m === 'surprise') { W.full += 0.8; W.wide += 0.5; }
    if (len > 140) { W.medium += 0.8; W.ots += 0.6; }
    if (len < 30) { W.close += 0.6; W.two += 0.4; }
    if (o.thought) Object.assign(W, { close: 3, profile: 1.5, ots: 0, two: 0.2 });
    if (o.first && o.i > 0) { W.medium += 0.8; W.full += 0.5; }
    if (o.i === o.n - 1 && o.n > 3) { W.close += 0.8; W.two += 0.6; }
  }
  if (o.group > 2) W.wide += 0.25;
  if (!o.pair) { W.ots = 0; W.two = 0; }
  for (const s in W) { if (s === last) W[s] *= 0.15; else if (recent(s)) W[s] *= 0.6; }
  if (recent('wide', 5)) W.wide *= 0.1;
  if (recent('low', 5)) W.low *= 0.1; if (recent('profile', 5)) W.profile *= 0.1;
  const order = Object.keys(W).filter(s => W[s] > 0), sum = order.reduce((a, s) => a + W[s], 0);
  let x = r * sum, pick = order[0]; for (const s of order) { if ((x -= W[s]) <= 0) { pick = s; break; } }
  return [pick, ...order.filter(s => s !== pick).sort((a, b) => W[b] - W[a])];
}
