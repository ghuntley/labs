// Wire formats for the two live worlds. Mirrors services/realtime/children-of-men.mjs.
export const MODE = 'company-v1', RUN = 'leaflets-v1';
export const NET = { seats: 5, lim: 99999, goal: 30, maxCount: 1_000_000, maxScene: 255, roundMs: 120_000, restMs: 10_000, strikes: 3, doors: 20, allyMax: 4 };
export const ACT = { idle: 0, move: 1, sneak: 2, talk: 3, act: 4, drive: 5, hidden: 6, down: 7 };
export const EV = { wave: 0, mark: 1 };
export const FISHES = ['Rudd', 'Loach', 'Gudgeon', 'Minnow', 'John Dory'];

const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));
const dm = v => ci(v * 10, -NET.lim, NET.lim);
const c = v => ci(v, 0, NET.maxCount);
const pose = (b, a) => ({ x: dm(b.x), y: dm(b.y), z: dm(b.z), r: ci((((b.ry % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) * 100, 0, 628), a });

export function actOf(d) {
  if (d.mode === 'fail') return ACT.down;
  if (d.mode !== 'play' || !d.step) return ACT.hidden;
  if (d.step.k === 'drive') return ACT.drive;
  if (d.me.hidden) return ACT.hidden;
  if (d.dlg) return ACT.talk;
  if (d.step.k === 'act' || d.step.k === 'aim') return ACT.act;
  if (d.sneak) return ACT.sneak;
  return d.me.b.speed > 0.3 ? ACT.move : ACT.idle;
}
export function mask(items) { let m = 0; for (const it of items) if (it.done && !it.opt && it.i < 16) m |= 1 << it.i; return m; }

export const encode = (g, n) => ({ s: ci(g.scene, 0, NET.maxScene), i: ci(g.step, 0, 255), m: ci(g.mask, 0, 65535), ...pose(g.b, g.act), d: c(n.d), c: c(n.c), k: c(n.k), o: c(n.o) });
export const encodeRun = (g, n) => ({ n: c(g.round), m: ci(g.mask, 0, 2 ** NET.doors - 1), ...pose(g.b, g.act), k: c(n.k), l: c(n.l), u: dm(n.u), v: dm(n.v) });
export const decode = s => ({ scene: s.s ?? 0, step: s.i ?? 0, mask: s.m, round: s.n ?? 0, x: s.x / 10, y: s.y / 10, z: s.z / 10, ry: s.r / 100, act: s.a });
export const event = (n, k, x = 0, z = 0) => ({ n, k, x: dm(x), z: dm(z) });

// Doors along St John Street, in metres.
export const door = i => ({ x: i % 2 ? 6.3 : -6.3, z: (Math.floor(i / 2) * 105 - (i % 2 ? 838 : 862)) / 10 });
export const quota = n => Math.min(NET.doors, 8 + 4 * (Math.max(1, n) - 1));
export const fishName = (seat, name) => `${FISHES[(seat - 1) % 5]} ${String(name).replace(/^Guest-/, '').slice(0, 6)}`.trim();

// The hub's round rules, for playing offline.
export class LocalRound {
  constructor(players = 3, seed = 7) { this.players = players; this.w = { seats: [{ seatId: 1, on: true, got: 0 }], seed, n: 0, live: false, start: 0, end: 0, doors: 0, got: 0, need: 8, strikes: 0, won: false, wins: 0, level: 0, total: 0, lure: null, by: 0 }; }
  open(now) { Object.assign(this.w, { n: this.w.n + 1, live: true, start: now, end: now + NET.roundMs, doors: 0, got: 0, strikes: 0, won: false, lure: null, need: quota(this.players) }); this.w.seats[0].got = 0; }
  close(now, won) { const w = this.w; Object.assign(w, { live: false, won, end: now + NET.restMs, lure: null }); if (won) { w.wins++; w.level = Math.min(5, w.level + 1); } else w.level = Math.max(0, w.level - 1); }
  tick(now) { const w = this.w; if (!w.n) this.open(now); else if (now >= w.end) { if (w.live) this.close(now, false); else this.open(now); } }
  post(i, now, by = 1) { const w = this.w; if (!w.live || w.doors & (1 << i)) return false; w.doors |= 1 << i; w.got++; w.total++; w.by = by; if (by === 1) w.seats[0].got++; if (w.got >= w.need) this.close(now, true); return true; }
  caught(now, by = 1) { const w = this.w; if (!w.live) return; w.strikes++; w.by = by; if (w.strikes >= NET.strikes) this.close(now, false); }
  lure(x, z, now) { if (this.w.live) this.w.lure = { x: dm(x), z: dm(z), at: now, by: 1 }; }
}
