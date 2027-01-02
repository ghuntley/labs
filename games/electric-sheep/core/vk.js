// The Voigt-Kampff interview: physiology, the question budget, the player's
// reading of each trace and the case those readings build.
import { T } from './tuning.js';
import { rng, clamp } from './rng.js';

export const CATS = {
  base: { name: 'Baseline', icon: '○', hint: 'A neutral question. Nobody should react. It shows you where this subject rests.' },
  animal: { name: 'Empathy', icon: '♥', hint: 'Harm to a living creature. A human flinches at once. An android stays flat or answers late.' },
  social: { name: 'Indignity', icon: '◆', hint: 'Embarrassment or insult. Both kinds can react. It proves the apparatus is working.' },
  self: { name: 'Threat', icon: '▲', hint: 'Danger to the subject. Androids guard themselves sharply. Guarded humans often shrug.' },
  bait: { name: 'Decoy', icon: '◇', hint: 'Sounds grim but harms nothing. A reflex here means the subject is performing.' },
  trap: { name: 'Snare', icon: '✕', hint: 'A buried cue only an android would catch. A reflex here is damning.' },
  probe: { name: 'Evidence', icon: '?', hint: 'Confront the subject with what you found. A lie shows as a sharp spike.' },
};

// What each kind of subject does with each kind of question: [amplitude, onset seconds].
export const PROFILES = {
  // humans
  open: { truth: 'human', base: 0.12, noise: 0.03, animal: [0.62, 0.28], social: [0.45, 0.35], self: [0.42, 0.3], bait: [0.05, 0.4], trap: [0.04, 0.4] },
  guarded: { truth: 'human', base: 0.1, noise: 0.025, animal: [0.3, 0.32], social: [0.24, 0.4], self: [0.2, 0.35], bait: [0.03, 0.4], trap: [0.03, 0.4] },
  nervous: { truth: 'human', base: 0.24, noise: 0.07, animal: [0.55, 0.25], social: [0.5, 0.3], self: [0.55, 0.25], bait: [0.08, 0.4], trap: [0.06, 0.4] },
  cruel: { truth: 'human', base: 0.1, noise: 0.025, animal: [0.34, 0.3], social: [0.3, 0.35], self: [0.22, 0.35], bait: [0.03, 0.4], trap: [0.03, 0.4] },
  // androids
  flat: { truth: 'android', base: 0.08, noise: 0.015, animal: [0.05, 1.4], social: [0.3, 1.2], self: [0.6, 0.3], bait: [0.03, 1.4], trap: [0.6, 0.3] },
  mimic: { truth: 'android', base: 0.12, noise: 0.03, animal: [0.42, 1.35], social: [0.42, 0.45], self: [0.55, 0.3], bait: [0.06, 1.3], trap: [0.6, 0.3] },
  actor: { truth: 'android', base: 0.12, noise: 0.02, fixed: true, animal: [0.5, 0.5], social: [0.5, 0.5], self: [0.5, 0.5], bait: [0.5, 0.5], trap: [0.6, 0.3] },
  veteran: { truth: 'android', base: 0.13, noise: 0.035, animal: [0.36, 1.05], social: [0.4, 0.4], self: [0.5, 0.3], bait: [0.05, 1.2], trap: [0.55, 0.32] },
};

export const MARKS = {
  reflex: { name: 'Reflex', icon: '⚡', key: '1' },
  late: { name: 'Late', icon: '◷', key: '2' },
  flat: { name: 'Flat', icon: '—', key: '3' },
};

// Evidence weight of a mark in a category: positive leans human, negative android.
export function weight(cat, mark, q = {}) {
  if (q.w) return q.w[mark] ?? 0;
  switch (cat) {
    case 'animal': return mark === 'reflex' ? 1 : mark === 'late' ? -1.5 : -1.5;
    case 'bait': return mark === 'flat' ? 0.25 : -1.5;
    case 'trap': return mark === 'flat' ? 0.5 : -3;
    case 'probe': return mark === 'flat' ? 0.5 : -1;
    case 'self': return mark === 'flat' ? 0.25 : 0;
    default: return 0;
  }
}

export function classify(r) {
  const amp = Math.max(r.amp, r.eye);
  if (amp < T.vkFlatMax) return 'flat';
  return r.onset <= T.vkReflexMaxSec ? 'reflex' : 'late';
}

// Build the physiological response to one question.
export function respond(subject, q, o = {}) {
  const P = PROFILES[subject.profile];
  const R = rng(`${subject.seed ?? subject.id}:${q.id}`);
  let amp = 0.03, onset = 0.4;
  if (q.cat === 'probe') [amp, onset] = q.lie ? [0.6, 0.35] : [0.06, 0.4];
  else if (q.cat !== 'base' && P[q.cat]) [amp, onset] = P[q.cat];
  if (!P.fixed && q.cat !== 'base') { amp *= R.range(0.85, 1.15) * (q.charge ?? 1); onset *= R.range(0.85, 1.15); }
  if (q.r) { amp = q.r[0]; onset = q.r[1]; }
  const gain = (subject.gain ?? 1) * (o.gain ?? 1);
  // pressing a subject amplifies real responses only
  if (amp >= T.vkFlatMax * 0.8) amp = Math.min(0.95, amp * gain);
  const eye = q.eye ?? amp * (P.fixed ? 1 : R.range(0.7, 1.1));
  const r = { amp, eye, onset, hold: P.fixed ? 0.9 : R.range(0.6, 1.3), base: P.base + (subject.base ?? 0),
    noise: (P.noise + (o.heat ?? 0) * T.vkAgitationNoise) * (o.calm ?? 1), seed: Math.floor(R() * 1e9), fixed: !!P.fixed };
  r.kind = classify(r);
  return r;
}

function pulse(t, r, amp) {
  const x = t - r.onset; if (x <= 0) return 0;
  const rise = r.onset > T.vkReflexMaxSec ? 0.45 : 0.18;
  if (x < rise) { const u = x / rise; return amp * u * u * (3 - 2 * u); }
  return amp * Math.exp(-Math.max(0, x - rise - r.hold * 0.3) / r.hold);
}

// Sample both channels from -lead to +window. Returns [[cap, eye], ...].
export function trace(r) {
  const R = rng(r.seed), n = Math.round((T.vkLeadSec + T.vkWindowSec) * T.vkSampleHz), out = [];
  let a = 0, b = 0; const ph = R() * 6;
  for (let i = 0; i < n; i++) {
    const t = i / T.vkSampleHz - T.vkLeadSec;
    a = a * 0.8 + (R() - 0.5) * r.noise * 0.9; b = b * 0.7 + (R() - 0.5) * r.noise * 1.1;
    const breath = r.fixed ? 0 : Math.sin(t * 1.7 + ph) * 0.012;
    out.push([clamp(r.base + breath + a + pulse(t, r, r.amp), 0, 1), clamp(r.base * 0.8 + b + pulse(t + 0.06, r, r.eye), 0, 1)]);
  }
  return out;
}

export const truthOf = s => s.truth || PROFILES[s.profile].truth;

// ------------------------------------------------------------------ session
export class Interview {
  constructor(subject, mods = {}) {
    this.s = subject; this.mods = mods;
    this.qs = new Map(subject.questions.map(q => [q.id, q]));
    this.patience = (subject.patience ?? 7) + (mods.patience ?? 0);
    this.maxPatience = this.patience;
    this.heat = subject.heat ?? 0.1;
    this.log = []; this.asked = new Set(); this.flags = new Set(mods.flags || []);
    this.pending = null; this.pressed = false; this.calmed = false;
    this.uses = mods.fixed ? { reassure: 0, press: 0, steady: 1 } : { reassure: 1 + (mods.reassure ?? 0), press: 2 + (mods.press ?? 0), steady: 1 + (mods.steady ?? 0) };
    this.over = null; this.evaded = new Set();
    this.insight = mods.insight ?? 0;
  }
  available(q) {
    if (this.asked.has(q.id)) return false;
    if (q.need && ![].concat(q.need).every(n => this.has(n))) return false;
    if (q.after !== undefined && this.log.length < q.after) return false;
    if (q.unless && this.has(q.unless)) return false;
    return true;
  }
  has(n) {
    if (n.startsWith('!')) return !this.has(n.slice(1));
    if (n.startsWith('q:')) return this.asked.has(n.slice(2));
    if (n.startsWith('m:')) { const [, id, m] = n.split(':'); return this.log.some(l => l.id === id && l.mark === m); }
    return this.flags.has(n);
  }
  get open() { return this.s.questions.filter(q => this.available(q)); }
  get minQ() { return Math.min(this.s.minQ ?? 3, Math.max(1, this.maxPatience), this.s.questions.length); }
  get canJudge() { return !this.pending && (this.log.length >= this.minQ || this.exhausted || !!this.over); }
  get exhausted() { return this.patience <= 0 || this.open.length === 0; }

  // Returns { evade } when the subject dodges, otherwise the reading.
  ask(id) {
    const q = this.qs.get(id);
    if (!q || this.pending || this.over || !this.available(q) || this.patience <= 0) return null;
    if (q.evade && !this.evaded.has(id)) { this.evaded.add(id); this.dodging = q; return { evade: q.evade, q }; }
    return this.measure(q);
  }
  // Resolve a dodge. ok: the question goes through. cost in patience and heat.
  handle(ok, { cost = 0, heat = 0 } = {}) {
    const q = this.dodging; this.dodging = null; if (!q) return null;
    this.patience = Math.max(ok ? 1 : 0, this.patience - cost); this.addHeat(heat);
    if (ok) return this.measure(q);
    this.asked.add(q.id); this.check(); return null;
  }
  measure(q) {
    const gain = (this.pressed ? T.vkPressGain : 1) * (this.mods.gain ?? 1);
    const r = respond(this.s, q, { gain, heat: this.calmed ? 0 : this.heat, calm: this.mods.calm ?? 1 });
    this.asked.add(q.id);
    this.patience = Math.max(0, this.patience - (q.cost ?? 1));
    this.addHeat((q.heat ?? (q.cat === 'base' ? -0.03 : q.cat === 'self' || q.cat === 'probe' ? 0.14 : q.cat === 'social' ? 0.1 : 0.05)) * (this.mods.heatMul ?? 1));
    this.pending = { id: q.id, q, r, pressed: this.pressed, mark: null };
    this.pressed = false; this.calmed = false;
    for (const f of [].concat(q.sets || [])) this.flags.add(f);
    return this.pending;
  }
  addHeat(h) { this.heat = clamp(this.heat + h, 0, 1); }
  mark(m) {
    if (!this.pending || !MARKS[m]) return null;
    const e = this.pending; e.mark = m; e.right = m === e.r.kind; e.w = weight(e.q.cat, m, e.q);
    this.log.push(e); this.pending = null; this.check();
    return e;
  }
  remark(i, m) {
    const e = this.log[i]; if (!e || !MARKS[m] || this.over === 'judged') return;
    e.mark = m; e.right = m === e.r.kind; e.w = weight(e.q.cat, m, e.q);
  }
  check() {
    if (this.over) return;
    if (this.heat >= T.vkBreakHeat - 1e-6) this.over = 'broke';
    else if (this.s.stopAfter && this.log.length >= this.s.stopAfter) this.over = 'stopped';
  }
  tactic(name) {
    if (this.pending || this.over || !(this.uses[name] > 0)) return false;
    if (name === 'press' && (this.pressed || this.exhausted)) return false;
    if (name === 'steady' && (this.calmed || this.exhausted)) return false;
    this.uses[name]--;
    if (name === 'reassure') { this.addHeat(-T.vkReassureCool); this.patience += T.vkReassurePatience; }
    if (name === 'press') { this.pressed = true; this.addHeat(T.vkPressHeat * (this.mods.heatMul ?? 1)); this.check(); }
    if (name === 'steady') this.calmed = true;
    return true;
  }
  // Everything needed to pick an unfinished interview up again.
  snapshot() {
    return { id: this.s.id, patience: this.patience, heat: this.heat, asked: [...this.asked], flags: [...this.flags], evaded: [...this.evaded], uses: { ...this.uses },
      pressed: this.pressed, calmed: this.calmed, over: this.over, log: this.log.map(e => [e.id, e.r, e.pressed, e.mark]) };
  }
  restore(d) {
    if (!d || d.id !== this.s.id || !Array.isArray(d.log) || !d.log.every(([id, r, , m]) => this.qs.has(id) && r && MARKS[m])) return false;
    Object.assign(this, { patience: d.patience, heat: d.heat, asked: new Set(d.asked), flags: new Set(d.flags), evaded: new Set(d.evaded), uses: { ...d.uses }, pressed: !!d.pressed, calmed: !!d.calmed, over: d.over || null });
    this.log = d.log.map(([id, r, pressed, mark]) => { const q = this.qs.get(id); return { id, q, r, pressed, mark, right: mark === r.kind, w: weight(q.cat, mark, q) }; });
    this.restored = true; this.second = d.second; return true;
  }
  get lean() { return this.log.reduce((a, e) => a + e.w, 0); }
  get trueLean() { return this.log.reduce((a, e) => a + weight(e.q.cat, e.r.kind, e.q), 0); }

  judge(verdict) {
    const truth = truthOf(this.s), right = verdict === truth;
    const good = this.log.filter(e => e.right).length, n = this.log.length;
    const acc = n ? good / n : 0;
    const backed = verdict === 'human' ? this.lean > 0 : this.lean < 0;
    const broke = this.over === 'broke';
    this.over = 'judged';
    const xp = Math.round((right ? 60 : 10) + good * 10 + (right && backed ? 20 : 0) + (right ? Math.min(3, this.patience) * 5 : 0));
    const grade = !right ? 'D' : acc >= 0.99 && backed ? 'S' : acc >= 0.75 ? 'A' : acc >= 0.5 ? 'B' : 'C';
    return { id: this.s.id, verdict, truth, right, good, n, acc, backed, broke, xp, grade, lean: this.lean };
  }
}

// A careful examiner, used by tests, autoplay and the rival hunters.
export function autoplay(iv, skill = 1, R = rng(1)) {
  const order = ['base', 'animal', 'trap', 'bait', 'animal', 'probe', 'self', 'social', 'animal'];
  let guard = 0;
  while (!iv.over && !iv.exhausted && guard++ < 30) {
    const open = iv.open; const want = order[iv.asked.size % order.length];
    const q = open.find(x => x.cat === want) || open.find(x => x.cat === 'animal') || open[0];
    if (iv.log.length >= Math.max(iv.minQ, 5) && Math.abs(iv.lean) >= 2.5) break;
    if (iv.heat > 0.7) iv.tactic('reassure');
    let res = iv.ask(q.id);
    if (res?.evade) res = iv.handle(true, { cost: 0, heat: 0.05 });
    if (!res) continue;
    iv.mark(R() < skill ? res.r.kind : R.pick(Object.keys(MARKS)));
  }
  return iv.judge(iv.lean < 0 ? 'android' : 'human');
}
