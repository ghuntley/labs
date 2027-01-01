// Rules of the shared island, run by the hub online and in the browser offline.
// No imports. The hub owns every shared foe's health, the tide meter that
// summons King Krab, King Krab himself and where the hot spot drifts.

export const MODE = 'cove-v1';
export const SEATS = 6;
export const HP = 1000;          // health units of an ordinary shared foe
export const SLOTS = 2;          // shared foes per angler
export const TIDE_MAX = 24;      // catches and knockouts that wake King Krab
export const RAID_WARN_MS = 5000;
export const RAID_MS = 100000;
export const RAID_HP = 1000;     // per angler present
export const RAID_REST_MS = 20000;
export const HOT_MS = 75000;
export const N_SP = 27;
const BUDGET = 2500, BURST = 5000; // damage units per second one seat may report

const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const exact = (v, ...k) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === k.length && k.every(q => Object.hasOwn(v, q));
const ints = (a, n, lo, hi) => Array.isArray(a) && a.length === n && a.every(v => int(v, lo, hi));

// Coordinates travel in decimetres within ±150 m.
export const C = 1500;
export const enc = v => Math.max(-C, Math.min(C, Math.round(v * 10) || 0));
export const dec = v => v / 10;

// p: x, z, y, yaw, pitch, hp%, pose, gun, bobber x, bobber z, gear
export const P_LEN = 11;
// f: per slot [gen, species, x, z, yaw, state]; gen 0 = empty
export const F_LEN = 6;

export function validPacket(s, prev) {
  if (!exact(s, 'p', 'f', 'n', 'h', 'a')) return false;
  const p = s.p;
  if (!ints(p, P_LEN, -C, 9999) || !int(p[0], -C, C) || !int(p[1], -C, C) || !int(p[2], -50, 400) || !int(p[3], 0, 255) ||
    !int(p[4], -90, 90) || !int(p[5], 0, 100) || !int(p[6], 0, 31) || !int(p[7], 0, 5) || !int(p[8], -C, C) || !int(p[9], -C, C) || !int(p[10], 0, 255)) return false;
  if (!Array.isArray(s.f) || s.f.length % F_LEN || s.f.length > F_LEN * SLOTS) return false;
  for (let i = 0; i < s.f.length; i += F_LEN) {
    const f = s.f;
    if (!int(f[i], 0, 9999) || !int(f[i + 1], 0, N_SP - 1) || !int(f[i + 2], -C, C) || !int(f[i + 3], -C, C) || !int(f[i + 4], 0, 255) || !int(f[i + 5], 0, 255)) return false;
  }
  if (!int(s.n, prev?.n ?? 0, 1e9) || !int(s.a, prev?.a ?? 0, 1e6)) return false;
  if (!Array.isArray(s.h) || s.h.length % 3 || s.h.length > 9) return false;
  for (let i = 0; i < s.h.length; i += 3) if (!int(s.h[i], 0, 1e7) || !int(s.h[i + 1], 0, 9999) || !int(s.h[i + 2], 1, 2000)) return false;
  return true;
}
// h triples: [target, gen, amount]. target = seat*4+slot, or 0 with gen = raid id for King Krab.

// Transient flourishes: k 0 shot, 1 emote, 2 landed a fish, 3 foe attack, 4 cast splash.
export const validEvent = (e, prev) => exact(e, 'n', 'k', 'd') && int(e.n, (prev?.n ?? 0) + 1, 1e9) && int(e.k, 0, 7) &&
  Array.isArray(e.d) && e.d.length <= 8 && e.d.every(v => int(v, -9999, 9999));

const mix = s => { s = Math.imul(s ^ (s >>> 16), 0x85ebca6b); s = Math.imul(s ^ (s >>> 13), 0xc2b2ae35); return (s ^ (s >>> 16)) >>> 0; };
export const hashU = (a, b) => mix((a ^ Math.imul(b + 1, 0x9e3779b1)) >>> 0) / 4294967296;

// King Krab's arena on the home beach.
export const ARENA = { x: 0, z: 18 };

export function initial(seed = 1) {
  return { seed: seed >>> 0, tide: 0, crew: {}, foes: {}, kills: [], kn: 0, raid: null, raids: 0, restUntil: 0, hot: 0, hotAt: 0, last: null };
}
const books = new WeakMap();
const book = w => { let b = books.get(w); if (!b) books.set(w, (b = { online: new Set(), bud: {}, pos: {}, tickAt: 0 })); return b; };

export function presence(w, seats, now = 0) {
  const b = book(w);
  b.online = new Set(seats.filter(s => s.online).map(s => s.seatId));
  const all = new Set(seats.map(s => String(s.seatId)));
  for (const id of Object.keys(w.crew)) if (!all.has(id)) {
    delete w.crew[id]; delete b.bud[id]; delete b.pos[id];
    for (let i = 0; i < SLOTS; i++) delete w.foes[id * 4 + i];
  }
}

function addTide(w, n, now) {
  if (w.raid || now < w.restUntil) return;
  w.tide = Math.min(TIDE_MAX, w.tide + n);
  if (w.tide >= TIDE_MAX) startRaid(w, now);
}
export function startRaid(w, now) {
  const n = Math.max(1, book(w).online.size);
  w.raids++; w.tide = 0;
  const max = Math.round(RAID_HP * (1 + 0.75 * (n - 1)));
  w.raid = { id: (w.raids % 9000) + 1, hp: max, max, at: now + RAID_WARN_MS, end: now + RAID_WARN_MS + RAID_MS, x: enc(ARENA.x), z: enc(ARENA.z + 12), yaw: 128, by: {}, tgt: 0 };
}
function endRaid(w, now, won) {
  const r = w.raid;
  w.last = { id: r.id, won: won ? 1 : 0, by: Object.keys(r.by).map(Number), at: now };
  w.raid = null; w.restUntil = now + RAID_REST_MS;
}

export function tick(w, now) {
  const b = book(w);
  let dirty = false;
  if (!w.hotAt) { w.hotAt = now + HOT_MS; dirty = true; }
  else if (now >= w.hotAt) { w.hot = (w.hot + 1) % 100000; w.hotAt = now + HOT_MS; dirty = true; }
  const r = w.raid;
  if (r) {
    if (now >= r.end) { endRaid(w, now, false); return true; }
    if (now - b.tickAt >= 100 || !b.tickAt) {
      const step = b.tickAt ? Math.min(0.5, (now - b.tickAt) / 1000) : 0.1;
      b.tickAt = now;
      let x = dec(r.x), z = dec(r.z), tx = ARENA.x, tz = ARENA.z, sp = 4;
      if (now >= r.at) {
        // lumber after one angler at a time, never far from the arena
        const ids = [...b.online].filter(id => b.pos[id] && !b.pos[id].down).sort((p, q) => p - q);
        const slot = Math.floor((now - r.at) / 7000);
        r.tgt = ids.length ? ids[Math.floor(hashU(w.seed + r.id, slot) * ids.length)] : 0;
        const t = b.pos[r.tgt];
        if (t) { tx = t.x; tz = t.z; }
        tx = Math.max(ARENA.x - 5, Math.min(ARENA.x + 5, tx)); tz = Math.max(ARENA.z - 5, Math.min(ARENA.z + 6, tz));
        const ph = raidPhase(now - r.at);
        sp = ph.move ? (r.hp < r.max / 2 ? 3.0 : 2.3) : 0;
      }
      const dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz);
      if (d > 0.01 && (now < r.at || raidPhase(now - r.at).move || raidPhase(now - r.at).u < 0.3)) r.yaw = ((Math.round((Math.atan2(dx, dz) / (Math.PI * 2)) * 256) % 256) + 256) % 256;
      const stopAt = now >= r.at ? 3.5 : 0;
      if (d > stopAt && sp > 0) { const m = Math.min(d - stopAt, sp * step); x += (dx / d) * m; z += (dz / d) * m; }
      r.x = enc(x); r.z = enc(z);
      dirty = true;
    }
  }
  return dirty;
}

// King Krab's rhythm: walk, then one telegraphed attack, repeating.
export const RAID_CYCLE = 4200;
export function raidPhase(ms) {
  const i = Math.floor(ms / RAID_CYCLE), t = (ms - i * RAID_CYCLE) / 1000;
  const kind = ['slam', 'volley', 'rain', 'slam', 'rain', 'volley'][((i % 6) + 6) % 6];
  if (t < 1.8) return { i, kind, move: true, u: 0, t };
  return { i, kind, move: false, u: (t - 1.8) / 2.4, t: t - 1.8 };
}

export function reduce(w, s, prev, { seatId, now }) {
  const b = book(w), id = seatId;
  let me = w.crew[id];
  if (!me) me = w.crew[id] = { n: prev?.n ?? 0, a: prev?.a ?? s.a, k: 0, h: 0 };
  b.pos[id] = { x: dec(s.p[0]), z: dec(s.p[1]), down: s.p[5] === 0 };
  if (s.a > me.a) { addTide(w, Math.min(3, s.a - me.a), now); me.a = s.a; }

  // own foes
  for (let i = 0; i < SLOTS; i++) {
    const key = id * 4 + i, o = i * F_LEN, gen = s.f[o] || 0, cur = w.foes[key];
    if (!gen) { if (cur) delete w.foes[key]; continue; }
    if (!cur || cur[0] !== gen) w.foes[key] = [gen, HP, s.f[o + 1], []];
  }
  // damage
  if (s.n > me.n) {
    me.n = s.n;
    const bud = b.bud[id] || (b.bud[id] = { left: BURST, t: now });
    bud.left = Math.min(BURST, bud.left + ((now - bud.t) / 1000) * BUDGET); bud.t = now;
    for (let i = 0; i < s.h.length; i += 3) {
      const key = s.h[i], gen = s.h[i + 1];
      let amt = Math.min(s.h[i + 2], Math.floor(bud.left));
      if (amt <= 0) continue;
      if (key === 0) {
        const r = w.raid;
        if (!r || r.id !== gen || now < r.at) continue;
        amt = Math.min(amt, 400, r.hp); bud.left -= amt;
        r.hp -= amt; r.by[id] = (r.by[id] || 0) + amt;
        if (r.hp <= 0) endRaid(w, now, true);
        continue;
      }
      const f = w.foes[key];
      if (!f || f[0] !== gen || f[1] <= 0) continue;
      bud.left -= amt;
      f[1] = Math.max(0, f[1] - amt);
      if (!f[3].includes(id) && f[3].length < SEATS) f[3].push(id);
      if (f[1] === 0) {
        const owner = Math.floor(key / 4);
        w.kills.push([++w.kn, key, gen, f[2], id, f[3].slice()]);
        if (w.kills.length > 8) w.kills.shift();
        me.k++;
        for (const h of f[3]) if (h !== owner && w.crew[h]) w.crew[h].h++;
      }
    }
  }
  return w;
}
