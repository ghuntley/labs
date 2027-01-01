// Shared between the browser and the realtime hub: wire format, save format
// and the referee for rotating street events. No imports.

export const LIVE_MODE = 'city-v1';
export const BOARD = 'session-v1';
export const MAX_SEATS = 8;
export const SCORE_MAX = 20_000_000;
export const N_MISSIONS = 6, N_TAPES = 15, N_GAPS = 15, N_PHOTOS = 6, N_DECKS = 8, N_LOOKS = 8, N_TRICKS = 40;

const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const exact = (o, keys) => o !== null && typeof o === 'object' && !Array.isArray(o) &&
  Object.keys(o).length === keys.length && keys.every(k => Object.prototype.hasOwnProperty.call(o, k));
const bits = n => (1 << n) - 1;
export const popcount = n => { let c = 0; while (n) { c += n & 1; n >>>= 1; } return c; };

// ---------- save ----------
// One document per profile. Conflicts are resolved by choosing a whole copy:
// cash and purchases are never merged.
export const SAVE0 = Object.freeze({ cash: 0, done: 0, tapes: 0, gaps: 0, photos: 0, decks: 1, deck: 0, looks: 7, look: 0, best: 0, combo: 0, wins: 0 });
const SAVE_KEYS = Object.keys(SAVE0);
export const CASH_MAX = 9_999_999;
export function validSave(d) {
  return exact(d, SAVE_KEYS) && int(d.cash, 0, CASH_MAX) && int(d.done, 0, N_MISSIONS) &&
    int(d.tapes, 0, bits(N_TAPES)) && int(d.gaps, 0, bits(N_GAPS)) && int(d.photos, 0, bits(N_PHOTOS)) &&
    int(d.decks, 1, bits(N_DECKS)) && (d.decks & 1) === 1 && int(d.deck, 0, N_DECKS - 1) && (d.decks >> d.deck & 1) === 1 &&
    int(d.looks, 7, bits(N_LOOKS)) && (d.looks & 7) === 7 && int(d.look, 0, N_LOOKS - 1) && (d.looks >> d.look & 1) === 1 &&
    int(d.best, 0, SCORE_MAX) && int(d.combo, 0, SCORE_MAX) && int(d.wins, 0, 1_000_000);
}
export const describeSave = d => `${d.done}/${N_MISSIONS} stories · $${d.cash} · ${popcount(d.tapes)}/${N_TAPES} tapes · ${popcount(d.gaps)}/${N_GAPS} gaps · best session ${d.best}`;

// ---------- events ----------
export const KINDS = ['rush', 'jam', 'sprint', 'crew'];
export const EVENT_INFO = {
  rush: { name: 'Can Rush', blurb: 'Grab more Fizz Cola than anyone else.' },
  jam: { name: 'Hot Spot', blurb: 'Bank the most points inside the zone.' },
  sprint: { name: 'Street Sprint', blurb: 'First through every gate wins.' },
  crew: { name: 'Crew Jam', blurb: 'Fill the crew meter together.' },
};
export const TIMING = { firstMs: 12000, gatherMs: 12000, playMs: 75000, sprintMs: 100000, resultMs: 9000, restMs: 25000 };
export const RUSH_CANS = 24;
export const CREW_GOAL_PER = 4000;
export const MAX_GAIN = 400_000; // most points one sample may add

// Venues: open ground where an event can happen. [x, z, radius]
export const VENUES = [
  { name: 'The Yard', x: -128, z: 36, r: 26 },
  { name: 'Civic Park', x: -28, z: 44, r: 30 },
  { name: 'Pacific Bowl', x: 152, z: 43, r: 26 },
  { name: 'The Foreshore', x: 10, z: -116, r: 30 },
  { name: 'Hunter Mall', x: 70, z: -40, r: 30 },
  { name: 'The Lookout', x: 40, z: 180, r: 34 },
  { name: 'Back Lot', x: -40, z: -50, r: 30 },
  { name: 'Town Hall', x: 70, z: 30, r: 30 },
];
// Hand-placed pickup spots per venue so cans never land inside walls.
export const CAN_SPOTS = [
  [[-134, 12], [-128, 36], [-118, 12], [-118, 36], [-134, 44], [-112, 40], [-124, 50], [-136, 58], [-126, 66], [-120, 64], [-150, 23], [-150, 36]],
  [[-50, 28], [-6, 28], [-50, 44], [-6, 40], [-34, 38], [-22, 38], [-34, 52], [-22, 52], [-28, 59.5], [-44, 62], [-12, 62], [-28, 24]],
  [[146, 20], [158, 20], [146, 30], [158, 30], [152, 41], [145, 44], [159, 44], [152, 52], [145, 56], [159, 56], [152, 63], [147, 67]],
  [[-18, -104], [0, -106], [18, -104], [36, -106], [-24, -116], [-12, -116], [4, -118], [20, -116], [44, -116], [-12, -130], [12, -127], [24, -132]],
  [[70, -12], [66, -20], [72.5, -24], [70, -32], [72.5, -38], [70, -45], [67, -58], [73, -58], [66, -72], [73, -77], [70, -84], [58, -45]],
  [[10, 174], [24, 176], [40, 174], [56, 174], [70, 176], [4, 190], [30, 184], [46, 192], [60, 196], [80, 196], [80, 182], [36, 198]],
  [[-70, -46], [-70, -55], [-56, -46], [-56, -56], [-44, -48], [-44, -55], [-32, -45], [-32, -55], [-20, -53], [-44.5, -38], [-44.5, -22], [-80, -46]],
  [[52, 18], [64, 22], [76, 22], [88, 18], [70, 20], [45.5, 34], [94.5, 34], [70, 36], [60, 46], [80, 46], [50, 56], [90, 56]],
];
export const SPRINTS = [
  { name: 'King St Dash', gates: [[-150, 0], [-100, 0], [-40, 0], [30, 0], [30, -50], [30, -92], [80, -92], [110, -92], [110, -40], [110, 0], [160, 0]] },
  { name: 'Hill Bomb', gates: [[-35, 168], [-37, 130], [-37, 96], [-50, 80], [-50, 40], [-50, 12], [-80, 0], [-100, 0], [-100, -50], [-100, -92], [-140, -92]] },
  { name: 'Harbour Run', gates: [[160, -92], [110, -92], [60, -92], [30, -92], [30, -40], [30, 0], [-20, 0], [-60, 0], [-100, 0], [-100, 40], [-100, 84]] },
  { name: 'Beach Loop', gates: [[110, 84], [172, 84], [172, 40], [172, 0], [172, -50], [172, -92], [110, -92], [110, -40], [110, 0], [110, 40], [70, 84]] },
];
export const GATE_R = 7;

function mix(n) { let t = Math.imul((n | 0) ^ 0x27d4eb2d, 0x165667b1); t = Math.imul(t ^ (t >>> 15), 0x85ebca6b); t ^= t >>> 13; return t >>> 0; }

export function createReferee(seed, now = 0) {
  return { seed: seed >>> 0, n: 0, phase: 'rest', kind: 0, venue: 0, at: now ? now + TIMING.firstMs : 0, seats: [], scores: {}, claimed: 0, total: 0, goal: 0, winner: 0, fin: {} };
}
const score = (w, id) => w.scores[id] || 0;

export function setSeats(w, ids, now) {
  w.seats = ids.slice(0, 16);
  if (!w.at) w.at = now + TIMING.firstMs;
  for (const k of Object.keys(w.scores)) if (!w.seats.includes(+k)) delete w.scores[k];
  for (const k of Object.keys(w.fin)) if (!w.seats.includes(+k)) delete w.fin[k];
}
function begin(w, now) {
  w.n = (w.n + 1) % 1_000_000;
  const h = mix(w.seed + w.n * 7919);
  w.kind = (w.seed + w.n) % KINDS.length;
  w.venue = h % (KINDS[w.kind] === 'sprint' ? SPRINTS.length : VENUES.length);
  w.phase = 'gather'; w.at = now + TIMING.gatherMs;
  w.scores = {}; w.fin = {}; w.claimed = 0; w.total = 0; w.winner = 0;
  w.goal = CREW_GOAL_PER * Math.max(1, Math.min(4, w.seats.length));
}
function finish(w, now) {
  let best = 0, win = 0;
  for (const k of Object.keys(w.scores)) if (w.scores[k] > best) { best = w.scores[k]; win = +k; }
  if (KINDS[w.kind] === 'sprint') {
    let t = Infinity;
    for (const k of Object.keys(w.fin)) if (w.fin[k] < t) { t = w.fin[k]; win = +k; }
  }
  if (KINDS[w.kind] === 'crew' && w.total < w.goal) win = 0;
  w.winner = win; w.phase = 'result'; w.at = now + TIMING.resultMs;
}
// Advance the clock. Returns true when something changed.
export function tickReferee(w, now) {
  if (!w.at) { w.at = now + TIMING.firstMs; return true; }
  if (now < w.at) return false;
  if (w.phase === 'rest') begin(w, now);
  else if (w.phase === 'gather') { w.phase = 'play'; w.at = now + (KINDS[w.kind] === 'sprint' ? TIMING.sprintMs : TIMING.playMs); w.goal = CREW_GOAL_PER * Math.max(1, Math.min(4, w.seats.length)); }
  else if (w.phase === 'play') finish(w, now);
  else { w.phase = 'rest'; w.at = now + TIMING.restMs; w.scores = {}; w.fin = {}; w.claimed = 0; w.total = 0; w.winner = 0; }
  return true;
}
export const canSpot = (w, i) => CAN_SPOTS[w.venue][i % 12];
// Two waves of twelve: the second wave opens once the first is mostly gone.
export const canOpen = (w, i) => i >= 0 && i < RUSH_CANS && !(w.claimed >> i & 1) && (i < 12 || (popcount(w.claimed & 0xfff) >= 9 && (w.claimed >> (i - 12) & 1) === 1));

// Fold one sample into the event. `val` is absolute for the event, so repeats are harmless.
export function contribute(w, id, s, now) {
  if (w.phase !== 'play' || s.e !== w.n || !w.seats.includes(id)) return;
  const kind = KINDS[w.kind], x = s.x / 10, z = s.z / 10;
  if (kind === 'rush') {
    for (let i = 0; i < RUSH_CANS; i++) {
      if (!(s.v >> i & 1) || !canOpen(w, i)) continue;
      const [cx, cz] = canSpot(w, i);
      if (Math.hypot(cx - x, cz - z) > 14) continue;
      w.claimed |= 1 << i; w.scores[id] = score(w, id) + 1; w.total++;
    }
    if (w.total >= RUSH_CANS) finish(w, now);
  } else if (kind === 'sprint') {
    const g = SPRINTS[w.venue].gates, cur = score(w, id);
    if (s.v > cur && s.v <= g.length) {
      // accept a short run of gates in case samples were coalesced
      const next = Math.min(s.v, cur + 2), [gx, gz] = g[next - 1];
      if (Math.hypot(gx - x, gz - z) < 60) {
        w.scores[id] = next;
        if (next === g.length) { w.fin[id] = now; if (!w.total) { w.total = 1; w.at = Math.min(w.at, now + 12000); } }
        if (Object.keys(w.fin).length >= w.seats.length) finish(w, now);
      }
    }
  } else {
    const cur = score(w, id);
    if (s.v > cur) {
      const v = VENUES[w.venue];
      if (Math.hypot(v.x - x, v.z - z) > v.r + 25) return;
      const gain = Math.min(MAX_GAIN, s.v - cur);
      w.scores[id] = Math.min(SCORE_MAX, cur + gain); w.total = Math.min(SCORE_MAX * 8, w.total + gain);
      if (kind === 'crew' && w.total >= w.goal) finish(w, now);
    }
  }
}

// ---------- wire ----------
// Positions in decimetres, yaw in centiradians.
// m mode, t trick index + 1, f flags, l look*8+deck, h heat, e event number, v event value.
export const MODES = ['ride', 'air', 'grind', 'skitch', 'bail'];
export const FLAG = { push: 1, boost: 2, manual: 4, pose: 8, brake: 16, busy: 32, cheer: 64 };
const WIRE = ['x', 'y', 'z', 'r', 's', 'm', 't', 'f', 'l', 'h', 'e', 'v'];
export const validState = s => exact(s, WIRE) && int(s.x, -2500, 2600) && int(s.y, -100, 800) && int(s.z, -2000, 2600) &&
  int(s.r, -315, 315) && int(s.s, 0, 400) && int(s.m, 0, MODES.length - 1) && int(s.t, 0, N_TRICKS) && int(s.f, 0, 127) &&
  int(s.l, 0, N_LOOKS * 8 - 1) && int(s.h, 0, 5) && int(s.e, 0, 1_000_000) && int(s.v, 0, 20_000_000);
const cl = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number.isFinite(v) ? v : 0)));
export function encode(p) {
  let yaw = (p.yaw + Math.PI) % (Math.PI * 2); if (yaw < 0) yaw += Math.PI * 2; yaw -= Math.PI;
  return { x: cl(p.x * 10, -2500, 2600), y: cl(p.y * 10, -100, 800), z: cl(p.z * 10, -2000, 2600), r: cl(yaw * 100, -315, 315), s: cl(p.speed * 10, 0, 400),
    m: Math.max(0, MODES.indexOf(p.mode)), t: cl(p.trick || 0, 0, N_TRICKS), f: cl(p.flags || 0, 0, 127), l: cl((p.look || 0) * 8 + (p.deck || 0), 0, 63),
    h: cl(p.heat || 0, 0, 5), e: cl(p.e || 0, 0, 1_000_000), v: cl(p.v || 0, 0, SCORE_MAX) };
}
export const decode = s => ({ x: s.x / 10, y: s.y / 10, z: s.z / 10, yaw: s.r / 100, speed: s.s / 10, mode: MODES[s.m], trick: s.t, flags: s.f, look: s.l >> 3, deck: s.l & 7, heat: s.h, e: s.e, v: s.v });

// Transient: 0 banked combo, 1 emote, 2 decoy (take a crewmate's heat), 3 trick started.
export const EV = { bank: 0, emote: 1, decoy: 2, trick: 3 };
export const EMOTES = ['Oi!', 'Sick one!', 'Follow me!', 'Race ya!', 'Cops!', 'Legend!'];
export const validEvent = (e, prev) => exact(e, ['n', 'k', 'a']) && int(e.n, (prev ? prev.n : 0) + 1, 1e9) && int(e.k, 0, 3) && int(e.a, 0, SCORE_MAX) &&
  (e.k !== 1 || e.a < EMOTES.length) && (e.k !== 3 || e.a < N_TRICKS);
