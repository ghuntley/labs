// Wire format for the shared expedition. Mirrors services/realtime/rendezvous-with-rama.mjs.
export const MODE = 'expedition-v1';
export const SURVEY_BOARD = 'survey-v1';
export const NET = { seats: 6, lim: 999999, goal: 36, maxCount: 1_000_000, maxBeat: 255, survey: 200, stations: 0xfff };
export const ACT = { idle: 0, move: 1, work: 2, air: 3, talk: 4 };

const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));

export function actOf(g) {
  const p = g.m.p;
  if (g.blocked || g.mode === 'talk') return ACT.talk;
  if (p.ground === false) return ACT.air;
  if ((p.speed ?? Math.abs(p.v ?? g.m.v ?? 0)) > 0.5) return ACT.move;
  return g.m.near ? ACT.work : ACT.idle;
}
export function headingOf(g) {
  const m = g.m;
  if (g.mode === 'fly') return Math.atan2(-m.dir[0], -m.dir[2]);
  return m.p.yaw;
}
export function maskOf(g) {
  let m = 0;
  for (const t of g.tasks) if (t.done && t.i < 16) m |= 1 << t.i;
  return m;
}
export function encode(g, n) {
  const p = g.m.p, L = NET.lim, yaw = ((headingOf(g) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const c = v => ci(v, 0, NET.maxCount);
  return { s: ci(g.beat.i, 0, NET.maxBeat), x: ci(p.x * 10, -L, L), y: ci(p.y * 10, -L, L), z: ci(p.z * 10, -L, L), r: ci(yaw * 100, 0, 628), a: actOf(g),
    g: ci(g.progress * 100, 0, 100), m: maskOf(g), n: c(n.n), d: c(n.d), c: c(n.c), k: c(n.k), o: c(n.o) };
}
export const decode = s => ({ beat: s.s, x: s.x / 10, y: s.y / 10, z: s.z / 10, yaw: s.r / 100, a: s.a, g: s.g / 100, m: s.m });
