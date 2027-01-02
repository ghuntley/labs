// What the face rig does with the weights it is given: closures win over openings, pairs of shapes bring in their
// correctives, and each region of the skin gathers the creases that its shapes cause.

export const VISEMES = ['PP', 'FF', 'TH', 'DD', 'kk', 'CH', 'SS', 'nn', 'RR', 'aa', 'E', 'I', 'O', 'U'];

// Shapes that part the lips, and how far each opens the jaw.
const OPENS = { aa: 1, jaw: 1, oh: 0.6, O: 0.7, E: 0.5, kk: 0.4, TH: 0.3, nn: 0.3, DD: 0.3, I: 0.3, ee: 0.3, U: 0.25, oo: 0.1, RR: 0.25, CH: 0.2, SS: 0.15, ff: 0.1, FF: 0.1, funnel: 0.3, tongueOut: 0 };
const PARTS = ['lipUpL', 'lipUpR', 'lipDownL', 'lipDownR', 'stretch', 'stretchL', 'stretchR'];

// Crease regions, in the order the shader reads them. Each entry: [shape, gain].
export const CREASES = [
  [['browUpL', 1], ['browOuterL', 0.8], ['browIn', 0.5], ['browInL', 0.5], ['wide', 0.3], ['wideL', 0.3]],          // forehead, left
  [['browUpR', 1], ['browOuterR', 0.8], ['browIn', 0.5], ['browInR', 0.5], ['wide', 0.3], ['wideR', 0.3]],          // forehead, right
  [['browDown', 1], ['browDownL', 0.5], ['browDownR', 0.5], ['sneer', 0.6], ['sneerL', 0.3], ['sneerR', 0.3], ['squint', 0.3], ['squintL', 0.15], ['squintR', 0.15]], // between the brows and over the nose
  [['smileL', 1], ['cheekL', 0.8], ['squint', 0.6], ['squintL', 0.6], ['sneer', 0.4], ['sneerL', 0.5]],             // cheek and eye corner, left
  [['smileR', 1], ['cheekR', 0.8], ['squint', 0.6], ['squintR', 0.6], ['sneer', 0.4], ['sneerR', 0.5]],             // cheek and eye corner, right
  [['pucker', 1], ['oo', 0.8], ['U', 0.8], ['O', 0.4], ['oh', 0.4], ['funnel', 0.5], ['press', 0.5], ['chin', 0.8], ['frown', 0.5], ['frownL', 0.25], ['frownR', 0.25], ['pressL', 0.25], ['pressR', 0.25], ['PP', 0.4]], // lips and chin
];

// Shapes that bare the teeth. Stacked, as in anger over speech, they would strip the mouth; together they are held to a limit.
const BARES = ['sneer', 'sneerL', 'sneerR', 'lipUpL', 'lipUpR', 'lipDownL', 'lipDownR', 'stretch', 'stretchL', 'stretchR', 'neckTense'];

export class Expr {
  constructor(names, fix = [], limits = null) {
    this.limits = limits;
    const S = (this.S = Object.fromEntries(names.map((n, i) => [n, i])));
    this.n = names.length;
    const list = (o) => Object.entries(o).filter(([k]) => S[k] != null).map(([k, g]) => [S[k], g]);
    this.opens = list(OPENS); this.parts = PARTS.filter((k) => S[k] != null).map((k) => S[k]);
    this.fix = fix.filter(([, a, b]) => S[a] != null && S[b] != null).map(([, a, b]) => [S[a], S[b]]);
    this.crease = CREASES.map((c) => c.filter(([k]) => S[k] != null).map(([k, g]) => [S[k], g]));
    this.bares = BARES.filter((k) => S[k] != null).map((k) => [S[k], /[LR]$/.test(k) ? 0.5 : k === 'neckTense' ? 0.3 : 1]);
    this.out = new Float32Array(this.n + fix.length);
    this.pp = S.PP; this.close = S.mouthClose; this.jaw = S.jaw; this.blink = S.blink;
    this.lids = [[S.blinkL, [S.wideL, S.squintL]], [S.blinkR, [S.wideR, S.squintR]]].filter(([b]) => b != null);
    this.sides = { frown: [S.frownL, S.frownR], stretch: [S.stretchL, S.stretchR], browDown: [S.browDownL, S.browDownR], browIn: [S.browInL, S.browInR] };
  }
  val(w, i) {
    let v = w[i];
    if (i === this.jaw) { v = 0; for (const [j, g] of this.opens) v += w[j] * g; return Math.min(1, v); }
    for (const k in this.sides) if (this.S[k] === i) { const [a, b] = this.sides[k]; if (a != null) v += (w[a] + w[b]) / 2; }
    return v;
  }
  // Returns the weights to blend, correctives appended.
  resolve(w) {
    const o = this.out; o.set(w.subarray ? w.subarray(0, this.n) : w);
    const pp = this.pp != null ? Math.min(1, o[this.pp]) : 0;
    if (pp > 0.01) {
      const k = 1 - pp;
      for (const [j] of this.opens) o[j] *= k;
      for (const j of this.parts) o[j] *= 1 - 0.8 * pp;
    }
    if (this.limits) {
      let open = 0, bare = 0;
      for (const [j, g] of this.opens) open += o[j] * g;
      if (open > this.limits.open) for (const [j] of this.opens) o[j] *= this.limits.open / open;
      for (const [j, g] of this.bares) bare += o[j] * g;
      const most = this.limits.bare * (1 - 0.5 * Math.min(1, open));
      if (bare > most) for (const [j] of this.bares) o[j] *= most / bare;
    }
    if (this.close != null) o[this.close] = Math.min(o[this.close], o[this.jaw] + 0.05);
    for (const [b, others] of this.lids) { const c = Math.min(1, o[b]); if (c > 0) for (const j of others) if (j != null) o[j] *= 1 - c; }
    for (let i = 0; i < this.fix.length; i++) { const [a, b] = this.fix[i]; o[this.n + i] = Math.min(1, Math.max(0, this.val(o, a)) * Math.max(0, this.val(o, b)) * 1.5) * (this.limits?.fix ?? 1); }
    return o;
  }
  creases(w, out) {
    for (let c = 0; c < this.crease.length; c++) { let v = 0; for (const [j, g] of this.crease[c]) v += w[j] * g; out[c] = Math.min(1, Math.max(0, v)); }
    return out;
  }
}
