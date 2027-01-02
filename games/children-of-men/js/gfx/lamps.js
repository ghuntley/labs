// Shares a few real lights among the lamps and torches nearest the focus.
// A light in use keeps its place until another is clearly nearer, and hands it over by fading,
// so that a crowd of moving torches does not make the light jump.
export const LAMP = { keepM: 2.5, fadeSec: 0.35, cutM: 8 };

export class Lamps {
  constructor(n) { this.slots = Array.from({ length: n }, () => ({ l: null, w: 0 })); this.at = null; this.fill = null; }

  // cand: [{ l, d }] with d the squared distance. Without dt every slot is filled at once.
  update(cand, x, z, dt) {
    const S = this.slots;
    // The fill that keeps faces readable at night comes on with the cut to a face, so it is not held back.
    const fill = cand.find(c => c.l.k === 'fill')?.l || null;
    const cut = dt === undefined || !this.at || Math.hypot(x - this.at[0], z - this.at[1]) > LAMP.cutM || !!fill && fill !== this.fill;
    this.at = dt === undefined ? null : [x, z]; this.fill = fill;
    const held = new Set(cut ? [] : S.map(s => s.l).filter(Boolean));
    const rank = c => Math.sqrt(Math.max(0, c.d + 400)) - (held.has(c.l) ? LAMP.keepM : 0);
    const want = cand.map(c => ({ l: c.l, r: rank(c) })).sort((a, b) => a.r - b.r).slice(0, S.length).map(c => c.l);
    if (cut) { S.forEach((s, i) => { s.l = want[i] || null; s.w = s.l ? 1 : 0; }); return S; }
    const live = new Set(cand.map(c => c.l)), step = Math.min(1, dt / LAMP.fadeSec);
    for (const s of S) {
      if (!s.l) continue;
      if (!live.has(s.l)) { s.l = null; s.w = 0; continue; }
      s.w = want.includes(s.l) ? Math.min(1, s.w + step) : s.w - step;
      if (s.w <= 0 && !want.includes(s.l)) { s.l = null; s.w = 0; s.freed = true; }
    }
    for (const l of want) {
      if (S.some(s => s.l === l)) continue;
      const s = S.find(s => !s.l); if (!s) break;
      s.l = l; s.w = s.freed || cand.length > S.length ? step : 1;
    }
    for (const s of S) s.freed = false;
    return S;
  }
}
