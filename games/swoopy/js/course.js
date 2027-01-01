// Seeded pedestrian schedules. The same seed always walks the same street.
import { T } from './tuning.js';
import { CAST, KINDS, UNLOCKS } from './cast.js';

export function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (lo, hi) => lo + (hi - lo) * next();
  next.pick = list => list[Math.floor(next() * list.length)];
  return next;
}

export function hash(...parts) {
  let h = 0x811c9dc5;
  for (const p of parts) {
    h = Math.imul(h ^ (p >>> 0), 0x01000193);
    h ^= h >>> 13;
    h = Math.imul(h, 0x5bd1e995);
    h ^= h >>> 15;
  }
  return h >>> 0;
}

export const mix = (a, b, u) => a + (b - a) * u;
export const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);

export function pool(roster, district) {
  return KINDS.filter(k => {
    const c = CAST[k];
    if (!c.weight) return false;
    if (c.from !== undefined) return c.from === district;
    return roster.includes(k);
  });
}

function weighted(r, kinds) {
  let total = 0;
  for (const k of kinds) total += CAST[k].weight;
  let n = r() * total;
  for (const k of kinds) if ((n -= CAST[k].weight) < 0) return k;
  return kinds[0];
}

// An incremental schedule. `until(t)` extends it; entries are sorted by t0.
export class Schedule {
  constructor(seed, { roster = UNLOCKS, district = 0, start = 0, heat = 0, race = false, idBase = 0 } = {}) {
    this.r = rng(seed);
    this.kinds = pool(roster, district);
    this.district = district;
    this.start = start;
    this.heat = heat; // 0..1 extra pressure
    this.race = race;
    this.list = [];
    this.id = idBase;
    this.grumps = race && district >= 1;
    const C = T.crowd;
    // Pre-roll so the street is already busy when play begins.
    this.walkAt = start - 11;
    this.postieAt = start + (race ? -1 : 1.5);
    this.cyclistAt = start + (race ? 7 + this.r() * 3 : C.cyclistFirstSec);
    this.grumpAt = start + (race ? 3 + this.r() * 4 : 4);
    this.rareAt = start + 6 + this.r() * 8;
    this.posties = 0;
  }

  pressure(t) {
    return clamp(this.heat + (t - this.start) / T.crowd.rampSec);
  }

  add(kind, t0, extra = {}) {
    const c = CAST[kind], r = this.r;
    const e = {
      id: ++this.id, kind, t0, x0: T.arena.spawnXM,
      speed: r.range(c.walk[0], c.walk[1]),
      armed: false, variant: Math.floor(r() * 1000), lane: Math.floor(r() * 3),
      guardAt: 0, ...extra,
    };
    this.list.push(e);
    return e;
  }

  until(t) {
    const C = T.crowd, r = this.r;
    for (;;) {
      let next = this.walkAt, what = 'walk';
      if (this.postieAt < next) { next = this.postieAt; what = 'postie'; }
      if (this.cyclistAt < next) { next = this.cyclistAt; what = 'cyclist'; }
      if (this.grumps && this.grumpAt < next) { next = this.grumpAt; what = 'grump'; }
      if (this.district >= 1 && this.rareAt < next) { next = this.rareAt; what = 'rare'; }
      if (next > t) return this.list;
      const p = this.pressure(next);
      if (what === 'walk') {
        const lead = this.add(weighted(r, this.kinds), next);
        if (r() < C.clusterChance + p * 0.15) {
          const n = 1 + Math.floor(r() * (p > 0.4 ? 3 : 2));
          for (let i = 1; i <= n; i++) {
            const kind = weighted(r, this.kinds.filter(k => !CAST[k].ride));
            if (CAST[lead.kind].ride) break;
            this.add(kind, next, { x0: lead.x0 + i * C.clusterGapM * r.range(0.9, 1.3), speed: lead.speed, lane: (lead.lane + i) % 3 });
          }
          this.walkAt += n * 1.3;
        }
        this.walkAt += mix(C.gapStartSec, C.gapEndSec, p) * r.range(0.7, 1.3);
      } else if (what === 'postie') {
        // The very first postie of a classic run is harmless.
        const armed = this.posties++ === 0 && !this.race ? false : r() < C.postieArmedChance + p * 0.15;
        this.add('postie', next, { armed, lane: 3 });
        this.postieAt += C.postieEverySec * r.range(0.75, 1.3) * (1 - p * 0.25);
      } else if (what === 'cyclist') {
        // Start far enough out that the bell gives its full warning.
        const cyc = this.add('cyclist', next, { armed: true, lane: 4 });
        const lead = T.arena.viewHalfM + cyc.speed * C.cyclistWarnSec;
        cyc.x0 = Math.max(cyc.x0, lead);
        this.cyclistAt += mix(C.cyclistEverySec, C.cyclistEveryEndSec, p) * r.range(0.8, 1.25);
      } else if (what === 'grump') {
        // In races the brolly goes up on a fixed beat so every racer agrees.
        this.add('grump', next, { lane: 1, guardAt: this.race ? next + r.range(6, 9) : 0 });
        this.grumpAt += C.grumpEverySec * r.range(0.8, 1.2);
      } else {
        this.add('ranger', next, { lane: 2 });
        this.rareAt += C.rareEverySec * r.range(0.8, 1.3);
      }
    }
  }

  enableGrumps(t) {
    if (this.grumps) return;
    this.grumps = true;
    this.grumpAt = Math.max(t, this.walkAt - 2) + 1;
  }
}

// Race timeline: leg, transit, leg, transit, leg.
export function legStart(i) { return i * (T.race.legSec + T.race.transitSec); }
export function raceAt(t) {
  const span = T.race.legSec + T.race.transitSec;
  const leg = clamp(Math.floor(Math.max(0, t) / span), 0, T.race.legs - 1);
  const into = t - leg * span;
  const transit = leg < T.race.legs - 1 && into >= T.race.legSec;
  return { leg, into, transit, u: transit ? clamp((into - T.race.legSec) / T.race.transitSec) : 0 };
}

const courses = new Map();
export function raceCourse(seed) {
  if (courses.has(seed)) return courses.get(seed);
  const legs = [];
  for (let i = 0; i < T.race.legs; i++) {
    const s = new Schedule(hash(seed, i, 77), { district: i, start: legStart(i), heat: i * 0.25, race: true, idBase: i * 1000 });
    legs.push(s.until(legStart(i) + T.race.legSec));
  }
  if (courses.size > 8) courses.clear();
  courses.set(seed, legs);
  return legs;
}

// Scheduled position and guard state, used verbatim in races.
export function pathX(e, t) {
  let moving = t - e.t0;
  if (e.guardAt) moving -= clamp(t - e.guardAt, 0, T.crowd.guardSec);
  return e.x0 - e.speed * moving;
}
export function pathGuard(e, t) {
  if (!e.guardAt || t < e.guardAt || t >= e.guardAt + T.crowd.guardSec) return 0;
  // Facing: -1 looks left (the way they walk), +1 looks right.
  return Math.floor((t - e.guardAt) / T.crowd.guardTurnSec) % 2 ? 1 : -1;
}
