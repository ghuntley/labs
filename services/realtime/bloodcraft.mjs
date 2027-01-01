// Compact shared zone: 16 trash mobs plus the Unchecked Borrow. Clients never
// replace HP. Latest-only hits are sticky on the pose until the next swing.
const MAX_HP = [42, 42, 42, 42, 42, 42, 54, 54, 54, 54, 78, 78, 78, 78, 70, 70, 460];
const MOB_RESPAWN_MS = 14_000;
const BOSS_RESPAWN_MS = 42_000;
const BOSS = 16;

const integer = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const exact = (value, ...keys) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k));

export function bloodcraftRoom() {
  return {
    max: 8,
    validate(s, prev) {
      if (!exact(s, 'x', 'z', 'yaw', 'cls', 'lv', 'hp', 'mhp', 'tgt', 'act', 'grp', 'pact', 'hitN', 'hitId', 'hitDmg'))
        return false;
      if (!integer(s.x, -8000, 8000) || !integer(s.z, -8000, 8000) || !integer(s.yaw, -3142, 3142)) return false;
      if (!integer(s.cls, 0, 3) || !integer(s.lv, 1, 10) || !integer(s.hp, 0, 400) || !integer(s.mhp, 50, 400)) return false;
      if (s.hp > s.mhp) return false;
      if (!integer(s.tgt, 0, 17) || !integer(s.act, 0, 1) || !integer(s.grp, 0, 8) || !integer(s.pact, 0, 1)) return false;
      if (!integer(s.hitN, prev?.hitN ?? 0, 99_999_999) || !integer(s.hitId, 0, 16) || !integer(s.hitDmg, 0, 90)) return false;
      if (prev && s.hitN === prev.hitN && (s.hitId !== prev.hitId || s.hitDmg !== prev.hitDmg)) return false;
      return true;
    },
    validateEvent(e, prev) {
      if (!exact(e, 'k', 'n', 'a', 'to') || !integer(e.n, (prev?.n ?? 0) + 1, 99_999_999)) return false;
      if (!['cast', 'inv', 'acc', 'pact'].includes(e.k)) return false;
      return integer(e.a, 0, 3) && integer(e.to, 0, 8);
    },
    shared: {
      initial: () => ({
        hp: MAX_HP.slice(),
        deadAt: MAX_HP.map(() => 0),
        phase: 1,
        cast: 0,
        castUntil: 0,
        slain: 0,
      }),
      tick(w, now) {
        let dirty = false;
        for (let i = 0; i < w.hp.length; i++) {
          if (w.hp[i] > 0 || !w.deadAt[i]) continue;
          const wait = i === BOSS ? BOSS_RESPAWN_MS : MOB_RESPAWN_MS;
          if (now - w.deadAt[i] >= wait) {
            w.hp[i] = MAX_HP[i];
            w.deadAt[i] = 0;
            if (i === BOSS) { w.phase = 1; w.cast = 0; w.castUntil = 0; }
            dirty = true;
          }
        }
        if (w.hp[BOSS] > 0) {
          const frac = w.hp[BOSS] / MAX_HP[BOSS];
          const phase = frac > 0.66 ? 1 : frac > 0.33 ? 2 : 3;
          if (phase !== w.phase) { w.phase = phase; dirty = true; }
          const period = phase === 1 ? 8000 : phase === 2 ? 7000 : 6200;
          const slot = Math.floor(now / period);
          const warn = phase === 1 ? 780 : phase === 2 ? 920 : 1100;
          const until = slot * period + warn;
          const cast = (slot % 3) + 1;
          if (now < until) {
            if (w.cast !== cast || w.castUntil !== until) {
              w.cast = cast;
              w.castUntil = until;
              dirty = true;
            }
          } else if (w.cast) {
            w.cast = 0;
            dirty = true;
          }
        }
        return dirty;
      },
      reduce(w, s, prev, { now }) {
        if (!prev || s.hitN > prev.hitN) {
          if (s.hitDmg > 0 && w.hp[s.hitId] > 0) {
            w.hp[s.hitId] = Math.max(0, w.hp[s.hitId] - s.hitDmg);
            if (w.hp[s.hitId] === 0) {
              w.deadAt[s.hitId] = now;
              if (s.hitId === BOSS) w.slain++;
            }
          }
        }
        return w;
      },
    },
  };
}
