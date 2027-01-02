// Children of Time: the Shared Weave. Up to eight travellers report where they
// are in the story. The hub owns the room's Kinship meter, the boon it grants
// and the periodic signal from the Messenger that anyone may answer.
// Keep these numbers in step with games/children-of-time/js/net.js.

export const MODE = 'weave-v1';
export const SEATS = 8, GOAL = 40, BOON_MS = 45_000, SIGNAL_EVERY_MS = 50_000, SIGNAL_LIFE_MS = 15_000, MAX_STEP = 8, SIGNAL_WORTH = 6;
const MAX = 1_000_000, LIM = 2_000_000, CHAPTERS = 64;

export function childrenOfTime(exact, integer) {
  const credit = (w, n, now) => {
    if (w.until > now) return;
    w.kin = Math.min(GOAL, w.kin + n);
    if (w.kin >= GOAL) { w.boons = Math.min(MAX, w.boons + 1); w.until = now + BOON_MS; }
  };
  return {
    liveModes: { [MODE]: {
      max: SEATS,
      // c chapter, b scene, p pose in decimetres, f active, g progress %, m found mask, k deeds, s answered signal
      validate: (s, prev) => exact(s, 'c', 'b', 'p', 'f', 'g', 'm', 'k', 's') &&
        integer(s.c, 0, CHAPTERS - 1) && integer(s.b, 0, 15) &&
        Array.isArray(s.p) && s.p.length === 4 && s.p.every(v => integer(v, -LIM, LIM)) &&
        integer(s.f, 0, 1) && integer(s.g, 0, 100) && integer(s.m, 0, 255) &&
        integer(s.k, prev ? prev.k : 0, MAX) && integer(s.s, 0, MAX),
      // n sequence, t kind (0 strike, 1 cheer), c/b scene
      validateEvent: (e, prev) => exact(e, 'n', 't', 'c', 'b') && integer(e.n, (prev?.n ?? 0) + 1, 1e9) &&
        integer(e.t, 0, 1) && integer(e.c, 0, CHAPTERS - 1) && integer(e.b, 0, 15),
      shared: {
        initial: () => ({ kin: 0, boons: 0, until: 0, sig: 0, open: false, by: 0, next: 0 }),
        presence(w, seats, now) { if (!w.next) w.next = now + SIGNAL_EVERY_MS / 2; },
        tick(w, now) {
          let changed = false;
          if (w.until && now >= w.until) { w.until = 0; w.kin = 0; changed = true; }
          if (w.next && now >= w.next) {
            if (w.open) { w.open = false; w.by = 0; w.next = now + SIGNAL_EVERY_MS; }
            else { w.open = true; w.by = 0; w.sig = Math.min(MAX, w.sig + 1); w.next = now + SIGNAL_LIFE_MS; }
            changed = true;
          }
          return changed;
        },
        reduce(w, s, prev, { seatId, now }) {
          if (prev && s.k > prev.k) credit(w, Math.min(MAX_STEP, s.k - prev.k), now);
          if (w.open && s.s === w.sig) { w.open = false; w.by = seatId; w.next = now + SIGNAL_EVERY_MS; credit(w, SIGNAL_WORTH, now); }
          return w;
        },
      },
    } },
    boards: { [MODE]: ({ score, stats }) => integer(score, 0, 99_999) && exact(stats) },
    // at/beat: where to resume. best: one base-36 triple per chapter, in tens of points (0 = unfinished).
    // seen: one hex digit per chapter, the number of scenes finished there.
    slots: { auto: { 1: d => exact(d, 'at', 'beat', 'best', 'seen', 'deeds') && integer(d.at, 0, CHAPTERS - 1) && integer(d.beat, 0, 15) &&
      typeof d.best === 'string' && /^([0-9a-z]{3}){0,64}$/.test(d.best) && typeof d.seen === 'string' && /^[0-9a-f]{0,64}$/.test(d.seen) && integer(d.deeds, 0, 100_000_000) } },
  };
}
