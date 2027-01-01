// Seeded course. Leg lengths and mega gaps are fixed and crowns stay near
// fixed marks so the live hub can check claims; the rest is shuffled.
import { T } from './tuning.js';
import { rng, hash, clamp, smooth } from './rng.js';
import { DISTRICTS, PERKS, DOOR_PRIZES, BUTTONS } from './content.js';
import { CUP } from './cup.js';

const L = T.laneM;
export const LANES = [-L, 0, L];

// Each builder lays one encounter from `s` and returns the length it used.
// Builders must stay within SIZE[name].
const SIZE = { gap: 100, wall: 42, pins: 38, doors: 50, ride: 92, hurdles: 56, slalom: 74, traps: 62, stamps: 62, crossers: 58, rollers: 66, button: 44, breather: 44 };
const CHUNKS = {
  gap(c, s, o = {}) {
    const chains = o.chains ?? (c.r.chance(0.4) ? 2 : 1);
    const len = o.len ?? (chains > 1 ? c.r.int(50, 56) : c.r.int(38, 44));
    const lead = 22, at = s + lead;
    const kickX = o.wide ? 0 : c.r.pick(LANES);
    c.add({ type: 'gap', s: at, len, kickX, kickHalf: o.wide ? 99 : T.kickHalfM, chains, helper: c.r.int(0, 3) });
    c.line(s, at - 6, kickX, 4);
    c.arc(at, len, kickX, 7);
    return lead + len + T.landPadM + 12;
  },
  wall(c, s, o = {}) {
    const at = s + 24;
    if (o.full || (c.leg > 0 && c.r.chance(0.4))) {
      c.add({ type: 'wall', s: at, x: 0, half: 99, full: true, label: c.r.int(0, 9) });
      c.line(s + 2, at - 6, c.r.pick(LANES) * 0.6, 4);
    } else {
      const i = c.r.int(0, 2), x = LANES[i];
      c.add({ type: 'wall', s: at, x, half: 2.3, full: false, label: c.r.int(0, 9) });
      // The polite way round is a queue.
      for (let j = 0; j < 3; j++) if (j !== i) c.add({ type: 'queue', s: at - 5, x: LANES[j], half: 2.1, len: 10 });
      c.line(s, at - 6, x, 5);
      c.line(at + 8, at + 16, x, 3);
    }
    return 42;
  },
  pins(c, s) {
    const at = s + 24, x = c.r.pick(LANES);
    c.add({ type: 'pins', s: at, x, half: 2.4, n: 6 });
    c.line(s + 2, at - 8, x, 4);
    return 38;
  },
  doors(c, s) {
    c.add({ type: 'doors', s: s + 36, set: c.r.int(0, 2), prizes: c.r.shuffle(DOOR_PRIZES).slice(0, 3) });
    return 50;
  },
  ride(c, s) {
    const at = s + 24, x = c.r.pick(LANES);
    c.add({ type: 'ride', s: at, x, half: 2.2 });
    c.line(s + 2, at - 8, x, 4);
    // Things to plough through while mounted.
    const path = x < 0 ? [0, 1, 2] : x > 0 ? [2, 1, 0] : c.r.pick([[1, 0, 1], [1, 2, 1]]);
    path.forEach((j, i) => c.add({ type: 'pins', s: at + 20 + i * 19, x: LANES[j], half: 2.4, n: 4, loose: true }));
    return 92;
  },
  hurdles(c, s) {
    for (let i = 0; i < 2; i++) {
      const at = s + 18 + i * 25, full = i === 0 || c.leg > 1;
      const x = full ? 0 : c.r.pick([-2.6, 2.6]);
      c.add({ type: 'hurdle', s: at, x, half: full ? 99 : 3.8 });
      for (let k = -1; k <= 1; k++) c.add({ type: 'spark', s: at + k * 3.5, x, y: k ? 1.7 : 2.5 });
    }
    return 56;
  },
  slalom(c, s) {
    let open = c.r.int(0, 2);
    for (let i = 0; i < 3; i++) {
      const at = s + 16 + i * 24;
      const other = (open + c.r.int(1, 2)) % 3;
      for (let j = 0; j < 3; j++) if (j !== open && (c.leg > 0 || j === other)) c.add({ type: 'block', s: at, x: LANES[j], half: 1.4 });
      c.line(at - 6, at + 4, LANES[open], 3);
      open = open === 1 ? c.r.pick([0, 2]) : 1;
    }
    return 74;
  },
  traps(c, s) {
    let open = c.r.int(0, 2);
    for (let i = 0; i < 2; i++) {
      const at = s + 14 + i * 26;
      for (let j = 0; j < 3; j++) if (j !== open) c.add({ type: 'trap', s: at, x: LANES[j], half: 1.9, len: 10, label: c.r.int(0, 2) });
      c.line(at - 2, at + 10, LANES[open], 4);
      open = open === 1 ? c.r.pick([0, 2]) : 1;
    }
    return 62;
  },
  stamps(c, s) {
    const n = c.leg > 2 ? 4 : 3;
    for (let i = 0; i < n; i++) c.add({ type: 'stamp', s: s + 16 + i * 13, x: c.r.pick(LANES), aim: i % 2 === 0, r: T.stampRadiusM });
    return 62;
  },
  crossers(c, s) {
    for (let i = 0; i < 2; i++) {
      c.add({ type: 'crosser', s: s + 20 + i * 26, amp: 5, period: c.r.range(2.4, 3.2), phase: c.r.range(0, 6.28), half: 1.0 });
      c.line(s + 6 + i * 26, s + 14 + i * 26, c.r.pick(LANES), 3);
    }
    return 58;
  },
  rollers(c, s) {
    const first = c.r.int(0, 2);
    for (let i = 0; i < 3; i++) c.add({ type: 'roller', s: s + 22 + i * 18, x: LANES[(first + i * (1 + (first % 2))) % 3], half: 1.0, from: 60 });
    return 66;
  },
  button(c, s) {
    const at = s + 32, x = LANES[c.r.pick([0, 2])];
    c.add({ type: 'hurdle', s: at - 12, x, half: 2.2 });
    c.add({ type: 'button', s: at, x, half: 1.6, label: c.r.int(0, BUTTONS.length - 1) });
    c.line(s + 2, at - 18, x, 3);
    return 44;
  },
  breather(c, s) {
    const x = c.r.pick(LANES);
    c.add({ type: 'pad', s: s + 14, x, half: 1.8 });
    c.line(s + 20, s + 40, x, 5);
    return 44;
  },
};

// Each leg opens with fixed lessons, then plays a shuffled hand. A list
// inside the hand means "one of these". New hazards arrive one leg at a time.
const PLAN = [
  { open: [['gap', { wide: true, len: 38, chains: 1 }], ['wall', { full: true }], ['doors']],
    hand: [['hurdles'], ['pins'], ['ride', 'gap'], ['slalom', 'traps'], ['button', 'wall']] },
  { open: [['stamps'], ['gap', { chains: 1 }]],
    hand: [['wall'], ['traps'], ['ride', 'pins'], ['button'], ['doors', 'gap'], ['crossers', 'slalom']] },
  { open: [['gap', { chains: 2 }], ['crossers']],
    hand: [['ride'], ['rollers', 'hurdles'], ['button'], ['doors'], ['gap', 'pins'], ['stamps', 'slalom']] },
  { open: [['rollers'], ['wall', { full: true }]],
    hand: [['gap'], ['stamps'], ['pins', 'wall'], ['gap'], ['doors', 'ride'], ['slalom', 'crossers', 'traps'], ['wall']] },
];
const FILL = ['pins', 'wall', 'hurdles', 'doors', 'breather'];

export function buildCourse(seed) {
  const things = [], legs = [], gaps = [];
  let id = 0;
  const c = {
    r: rng(hash(seed, 77)), leg: 0,
    add(t) { t.id = id++; t.leg = c.leg; t.x ??= 0; t.y ??= 0; things.push(t); if (t.type === 'gap') gaps.push(t); return t; },
    line(a, b, x, n) { for (let i = 0; i < n; i++) c.add({ type: 'spark', s: a + ((b - a) * i) / Math.max(1, n - 1), x, y: 1 }); },
    arc(a, len, x, n) { for (let i = 1; i <= n; i++) c.add({ type: 'spark', s: a + (len * i) / (n + 1), x, y: 1, air: true }); },
  };
  const perkIds = Object.keys(PERKS);
  let offered = [];
  for (let leg = 0; leg < CUP.legs; leg++) {
    c.leg = leg;
    const s0 = leg * CUP.legM, megaAt = s0 + CUP.legM - CUP.megaM - 30;
    legs.push({ i: leg, s0, s1: s0 + CUP.legM, megaAt, district: DISTRICTS[leg] });
    let s = s0 + (leg === 0 ? 44 : 78);
    if (leg === 0) c.line(12, 40, 0, 7);
    else {
      let offer = c.r.shuffle(perkIds.filter(p => !offered.includes(p))).slice(0, 3);
      if (offer.length < 3) offer = [...offer, ...c.r.shuffle(offered)].slice(0, 3);
      offered = [...offered, ...offer].slice(-5);
      c.add({ type: 'perks', s: s0 + 48, offer });
    }
    for (const [k, o] of PLAN[leg].open) s += CHUNKS[k](c, s, o) + 6;
    const hand = c.r.shuffle(PLAN[leg].hand).map(opts => c.r.pick(opts));
    // Keep two of a kind apart where the shuffle allows.
    for (let i = 1; i < hand.length; i++) if (hand[i] === hand[i - 1]) { const j = (i + 2) % hand.length; [hand[i], hand[j]] = [hand[j], hand[i]]; }
    const crowns = CUP.crowns.map((at, i) => ({ at, i })).filter(g => g.at > s0 && g.at < s0 + CUP.legM);
    const crown = () => {
      const g = crowns.shift();
      c.add({ type: 'gold', s: s + 8, x: LANES[(g.i * 2 + (seed % 3)) % 3], i: g.i, half: 1.8 });
      s += 20;
    };
    const end = megaAt - 30;
    let last = PLAN[leg].open.at(-1)[0];
    for (;;) {
      if (crowns.length && s >= crowns[0].at - 50) { crown(); continue; }
      const room = end - s - crowns.length * 20;
      let i = hand.findIndex(q => SIZE[q] <= room);
      if (room < 190 && hand.includes('button') && SIZE.button <= room) i = hand.indexOf('button');
      const k = i >= 0 ? hand.splice(i, 1)[0] : c.r.shuffle(FILL).find(q => q !== last && SIZE[q] <= room);
      if (!k) break;
      last = k;
      s += CHUNKS[k](c, s) + 6;
    }
    while (crowns.length) crown();
    if (end - s > 16) c.line(s + 4, end - 2, c.r.pick(LANES), Math.min(6, Math.floor((end - s) / 6)));
    c.line(megaAt - 28, megaAt - 6, 0, 5);
    c.add({ type: 'gap', s: megaAt, len: CUP.megaM, kickX: 0, kickHalf: 99, chains: 3, mega: true, final: leg === CUP.legs - 1, helper: c.r.int(0, 3) });
    c.arc(megaAt, CUP.megaM, 0, 10);
  }
  things.sort((a, b) => a.s - b.s || a.id - b.id);
  const course = { seed, things, legs, gaps, length: CUP.finishM, crowns: things.filter(t => t.type === 'gold') };
  course.path = makePath(seed, course);
  return course;
}

export const legAt = s => clamp(Math.floor(s / CUP.legM), 0, CUP.legs - 1);

// The road winds and rolls. Height drops across every mega gap like a
// staircase; only the final mesa climbs.
function makePath(seed, course) {
  const r = rng(hash(seed, 5));
  const p1 = r.range(0, 6.28), p2 = r.range(0, 6.28), p3 = r.range(0, 6.28);
  const step = 4, n = Math.ceil((CUP.finishM + 600) / step) + 1, pre = 200;
  const X = new Float32Array(n + pre / step), Y = new Float32Array(X.length);
  const megas = course.gaps.filter(g => g.mega);
  const slope = [0, -0.03, 0, 0.025];
  let y = 0;
  for (let i = 0; i < X.length; i++) {
    const s = i * step - pre;
    const calm = smooth((s - 20) / 200);
    X[i] = calm * (Math.sin(s / 190 + p1) * 26 + Math.sin(s / 97 + p2) * 7);
    if (s > 0) {
      const leg = legAt(s);
      y += slope[leg] * step * (s > CUP.finishM ? 0 : 1);
      for (const g of megas) if (!g.final && s > g.s && s <= g.s + g.len) y -= (14 / g.len) * step;
    }
    Y[i] = y + Math.sin(s / 61 + p3) * 0.5 * calm;
  }
  const at = (A, s) => {
    const f = clamp((s + pre) / step, 0, A.length - 1.001), i = Math.floor(f);
    return A[i] + (A[i + 1] - A[i]) * (f - i);
  };
  return { x: s => at(X, s), y: s => at(Y, s), heading: s => Math.atan2(at(X, s + 4) - at(X, s - 4), 8) };
}

export function gapAt(course, s) {
  for (const g of course.gaps) { if (g.s > s) return null; if (s < g.s + g.len) return g; }
  return null;
}
