// Rules of the shared Oathbound world. The hub runs this for live play and the
// browser runs the same code when alone. No imports: the server loads it directly.

export const MODE = 'oathbound-v1';
export const NET = { seats: 8, arena: 1, unityMax: 100, deed: 12, kill: 3, aid: 6, surgeMs: 30000, aidGapMs: 15000, deedGapMs: 1500, maxOps: 6, maxFoes: 14, gateHp: 1000, restMs: 5000, radius: 26, hitCap: 400, dpsCap: 900 };
export const OP = { DEED: 0, KILL: 1, AID: 2, HIT: 3 };
// Arena roster: [foe id, hp, speed, reach, attack ms, gate damage]
export const ROSTER = [['warform', 120, 4.2, 2.2, 1800, 12], ['soldier', 100, 4.4, 2.2, 1700, 10], ['stormform', 110, 3.6, 9, 3200, 14], ['brute', 240, 3.4, 2.8, 2400, 25], ['midnight', 80, 5.2, 2, 1500, 8],
  ['heavenly', 170, 6, 3, 2200, 16], ['regal', 180, 5, 2.4, 1800, 16], ['fused', 280, 3.8, 3, 2400, 28], ['chasmfiend', 1300, 3.4, 6.5, 3000, 30], ['thunderclast', 1500, 2.6, 8, 3400, 36], ['shardbearer', 1100, 4.2, 3.4, 2000, 22]];

const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
// p: [x*10, y*10, z*10, yaw*100, anim, hp%, flags]  h: hero  z: zone  n: op counter  q: recent ops [op, a, b]
export function validState(s, prev) {
  if (!s || typeof s !== 'object' || Array.isArray(s) || Object.keys(s).length !== 5) return false;
  const { p, h, z, n, q } = s;
  if (!Array.isArray(p) || p.length !== 7 || !int(p[0], -3000, 3000) || !int(p[1], -500, 2000) || !int(p[2], -3000, 3000) || !int(p[3], -700, 700) || !int(p[4], 0, 255) || !int(p[5], 0, 100) || !int(p[6], 0, 255)) return false;
  if (!int(h, 0, 31) || !int(z, 0, 40000) || !int(n, prev?.n ?? 0, 1e8) || !Array.isArray(q) || q.length > NET.maxOps || q.length > n) return false;
  return q.every(o => Array.isArray(o) && o.length === 3 && int(o[0], 0, 3) && int(o[1], 0, 1e6) && int(o[2], 0, 1e5));
}
export const validEvent = (e, prev) => !!e && typeof e === 'object' && !Array.isArray(e) && Object.keys(e).length === 3 && int(e.n, (prev?.n ?? 0) + 1, 1e9) && int(e.k, 0, 63) && int(e.v, 0, 1e6);
export const zoneOf = (chapter, env) => 10 + chapter * 32 + env;

function rand(w) { w.seed = (Math.imul(w.seed, 1664525) + 1013904223) >>> 0; return w.seed / 4294967296; }
const freshArena = () => ({ on: 0, wave: 0, gate: NET.gateHp, foes: [], next: 1, rest: 0, over: 0, left: 0, run: 0, score: [] });

export function initial(seed = 1) { return { seed: seed >>> 0, unity: 0, surge: 0, surges: 0, seats: [], log: [], logN: 0, arena: freshArena(), clock: 0 }; }

export function presence(w, seats, now) {
  w.seats = w.seats.filter(s => seats.some(o => o.seatId === s.id));
  for (const { seatId, online } of seats) {
    let s = w.seats.find(o => o.id === seatId);
    if (!s) w.seats.push(s = { id: seatId, on: 1, z: 0, x: 0, zz: 0, n: 0, aidAt: 0, deedAt: 0, budget: NET.dpsCap, alive: 1 });
    s.on = online ? 1 : 0;
  }
  if (!w.clock) w.clock = now;
}
const log = (w, k, id, v = 0) => { w.log.push([++w.logN, k, id, v]); if (w.log.length > 8) w.log.shift(); };
function charge(w, n, now) {
  if (w.surge > now) return;
  w.unity = Math.min(NET.unityMax, w.unity + n);
  if (w.unity >= NET.unityMax) { w.unity = 0; w.surge = now + NET.surgeMs; w.surges++; log(w, 2, 0, w.surges); }
}
const inArena = w => w.seats.filter(s => s.on && s.z === NET.arena);

export function reduce(w, st, prev, { seatId, now }) {
  let s = w.seats.find(o => o.id === seatId);
  if (!s) { presence(w, [...w.seats.map(o => ({ seatId: o.id, online: !!o.on })), { seatId, online: true }], now); s = w.seats.find(o => o.id === seatId); }
  s.z = st.z; s.x = st.p[0] / 10; s.zz = st.p[2] / 10; s.alive = st.p[5] > 0 ? 1 : 0;
  const fresh = Math.min(st.n - s.n, st.q.length); s.n = st.n;
  for (let i = st.q.length - fresh; i < st.q.length; i++) {
    const [op, a, b] = st.q[i];
    if (op === OP.DEED) { if (now - s.deedAt >= NET.deedGapMs) { s.deedAt = now; charge(w, NET.deed, now); } }
    else if (op === OP.KILL) charge(w, NET.kill, now);
    else if (op === OP.AID) { if (now - s.aidAt >= NET.aidGapMs || !s.aidAt) { s.aidAt = now; log(w, 1, seatId); charge(w, NET.aid, now); } }
    else if (op === OP.HIT && s.z === NET.arena) {
      const A = w.arena, f = A.foes.find(o => o[0] === a); if (!f) continue;
      const dmg = Math.min(b, NET.hitCap, s.budget); if (dmg <= 0) continue; s.budget -= dmg; f[4] -= dmg;
      let sc = A.score.find(o => o[0] === seatId); if (!sc) { A.score.push(sc = [seatId, 0, 0]); if (A.score.length > 12) A.score.shift(); }
      sc[1] += dmg;
      if (f[4] <= 0) { A.foes.splice(A.foes.indexOf(f), 1); sc[2]++; sc[1] += f[1] >= 8 ? 1000 : 50; charge(w, f[1] >= 8 ? 25 : 2, now); if (f[1] >= 8) log(w, 3, seatId, f[1]); }
    }
  }
  return w;
}

function spawn(w, kind, players) {
  const A = w.arena, R = ROSTER[kind], ang = rand(w) * Math.PI * 2, hp = Math.round(R[1] * (1 + (A.wave - 1) * 0.12) * (1 + (players - 1) * 0.6));
  // [id, kind, x*10, z*10, hp, maxHp, attack counter, target seat, cooldown]
  A.foes.push([A.next++ % 100000, kind, Math.round(Math.cos(ang) * NET.radius * 10), Math.round(Math.sin(ang) * NET.radius * 10), hp, hp, 0, 0, 1500]);
}

export function tick(w, now) {
  if (now - w.clock < 100) return false;
  const dtMs = Math.min(250, Math.max(0, now - w.clock)); w.clock = now; const dt = dtMs / 1000;
  let dirty = false;
  if (w.surge && w.surge <= now) { w.surge = 0; dirty = true; }
  for (const s of w.seats) s.budget = Math.min(NET.dpsCap, s.budget + NET.dpsCap * dt);
  const A = w.arena, ps = inArena(w);
  if (!ps.length) { if (A.on) { w.arena = { ...freshArena(), run: A.run }; return true; } return dirty; }
  if (!A.on) { A.on = 1; A.run++; A.rest = now + 2500; }
  if (A.over) { if (now > A.over) { w.arena = { ...freshArena(), run: A.run + 1, on: 1, rest: now + 2500 }; return true; } return dirty; }
  if (!A.foes.length && !A.left) {
    if (!A.rest) { A.rest = now + NET.restMs; A.gate = Math.min(NET.gateHp, A.gate + 150); log(w, 4, 0, A.wave); for (const sc of A.score) sc[1] += 100 * A.wave; return true; }
    if (now >= A.rest) { A.rest = 0; A.wave++; A.left = Math.min(30, 3 + Math.round(A.wave * 1.5) + (ps.length - 1) * 3); if (A.wave % 5 === 0) { spawn(w, 8 + ((A.wave / 5 - 1) % 3), ps.length); A.left = Math.ceil(A.left / 3); } }
  }
  const cap = Math.min(NET.maxFoes, 5 + ps.length * 2 + Math.floor(A.wave / 2));
  if (A.left > 0 && A.foes.length < cap && rand(w) < dt * 2.5) { A.left--; spawn(w, Math.floor(rand(w) * Math.min(8, 2 + A.wave)), ps.length); }
  for (const f of A.foes) {
    const R = ROSTER[f[1]]; let x = f[2] / 10, z = f[3] / 10, tgt = null, best = f[1] >= 8 ? 20 : f[0] % 3 === 0 ? 5 : 14;
    for (const s of ps) { if (!s.alive) continue; const d = Math.hypot(s.x - x, s.zz - z); if (d < best) { best = d; tgt = s; } }
    const tx = tgt ? tgt.x : 0, tz = tgt ? tgt.zz : 0, d = Math.hypot(tx - x, tz - z), reach = R[3] + (tgt ? 0 : 2.5);
    f[7] = tgt ? tgt.id : 0; f[8] -= dtMs;
    if (d > reach) { const m = Math.min(d - reach, R[2] * dt); x += ((tx - x) / d) * m; z += ((tz - z) / d) * m; }
    else if (f[8] <= 0) { f[8] = R[4]; f[6] = (f[6] + 1) % 1000; if (!tgt) A.gate -= Math.round(R[5] * (0.7 + A.wave * 0.06)); }
    for (const o of A.foes) { if (o === f) continue; const ox = x - o[2] / 10, oz = z - o[3] / 10, od = Math.hypot(ox, oz); if (od > 0 && od < 1.4) { x += (ox / od) * dt * 2; z += (oz / od) * dt * 2; } }
    f[2] = Math.round(x * 10); f[3] = Math.round(z * 10);
  }
  if (A.gate <= 0) { A.gate = 0; A.over = now + 8000; A.foes = []; A.left = 0; log(w, 5, 0, A.wave); return true; }
  return true;
}
