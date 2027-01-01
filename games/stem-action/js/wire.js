// Compact snapshots and validated commands for live squads.
import { OP, ALLY_ID } from './world.js';
import { FOES, FOE_IDS, STAGES, PROGRAMS } from './content.js';

export const MODE = 'squad-v1';
export const SEATS = 4;
export const MAX_CMDS = 6;
const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
const q = v => Math.round(v * 20), uq = v => v / 20;
const qa = a => { let d = Math.round((a * 180) / Math.PI) % 360; return d < 0 ? d + 360 : d; }, ua = d => (d * Math.PI) / 180;
const cs = t => Math.round(t * 100), ucs = t => t / 100;
const cl = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));

// pose: [x, z, face, hp, downs, target, paint, flags]
export function encodeCmd(c) {
  const [op, a = 0, b = 0, d = 0, e = 0] = c;
  switch (op) {
    case OP.HIT: case OP.ZAP: return [op, a, cl(b, 1, 60)];
    case OP.FIRE: return [op, a, b, cl(d, -9999, 9999)];
    case OP.SURGE: return [op, a, cl(b * 20, -400, 400), cl(d * 20, -400, 400), qa(e)];
    case OP.PUSH: return [op, a];
    case OP.HACK: return [op, a, cl(b, 1, 40), d ? 1 : 0];
    case OP.CLAIM: return [op, a, b];
  }
  return null;
}
export function decodeCmd(c) { return c[0] === OP.SURGE ? [c[0], c[1], uq(c[2]), uq(c[3]), ua(c[4])] : c; }
function validCmd(c) {
  if (!Array.isArray(c) || !c.every(Number.isSafeInteger)) return false;
  const [op, a, b, d, e] = c, n = c.length, id = int(a, 0, 9999);
  switch (op) {
    case OP.HIT: case OP.ZAP: return n === 3 && id && int(b, 1, 60);
    case OP.FIRE: return n === 4 && id && int(b, 0, 2) && int(d, -9999, 9999);
    case OP.SURGE: return n === 5 && int(a, 1, 2) && int(b, -400, 400) && int(d, -400, 400) && int(e, 0, 359);
    case OP.PUSH: return n === 2 && int(a, 0, 7);
    case OP.HACK: return n === 4 && id && int(b, 1, 40) && int(d, 0, 1);
    case OP.CLAIM: return n === 3 && int(a, 0, STAGES.length - 1) && int(b, 0, 3);
  }
  return false;
}
export function validPacket(s, prev) {
  if (s === null || typeof s !== 'object' || Array.isArray(s) || Object.keys(s).length !== 3) return false;
  if (!Object.hasOwn(s, 'p') || !Object.hasOwn(s, 'n') || !Object.hasOwn(s, 'q')) return false;
  const { p, n, q: cmds } = s;
  if (!Array.isArray(p) || p.length !== 8 || !Array.isArray(cmds) || cmds.length > MAX_CMDS) return false;
  const ack = prev ? prev.n : 0;
  return int(p[0], -400, 400) && int(p[1], -400, 400) && int(p[2], 0, 359) && int(p[3], 0, 100) && int(p[4], prev ? prev.p[4] : 0, 99999) &&
    int(p[5], 0, 9999) && int(p[6], 0, 7) && int(p[7], 0, 7) && int(n, Math.max(ack, cmds.length), Math.min(99_999_999, ack + cmds.length)) && cmds.every(validCmd);
}
export const encodePose = (p, downs, tgt, paint, flags) => [cl(p.x * 20, -400, 400), cl(p.z * 20, -400, 400), qa(p.face), cl(Math.ceil(p.hp), 0, 100), downs, tgt || 0, cl(paint, 0, 7), flags];
export const decodePose = p => ({ x: uq(p[0]), z: uq(p[1]), face: ua(p[2]), hp: p[3], downs: p[4], tgt: p[5], paint: p[6], flags: p[7] });

const encCore = c => { const a = [c.k, c.v, c.v0, c.o[0], c.o[1], c.o[2], c.p, c.p0, c.par, c.d || 0, c.s || 0, c.t]; if (c.e) a.push(...c.e); return a; };
const decCore = a => { const c = { k: a[0], v: a[1], v0: a[2], o: [a[3], a[4], a[5]], p: a[6], p0: a[7], par: a[8], t: a[11] }; if (a[9]) c.d = a[9]; if (a[10]) c.s = 1; if (a.length > 12) c.e = a.slice(12, 16); return c; };

export function encodeWorld(w) {
  const r1 = v => Math.round(v * 10) / 10;
  return {
    t: cs(w.t), st: w.stage, lp: w.loop, wv: w.wave, ph: w.phase, pt: r1(Math.max(0, w.phaseT)), fr: w.fresh ? 1 : 0,
    m: Math.round(w.meter), eu: r1(w.eureka), cl: w.closed, b: w.bossId, left: w.queueF.length + w.queueC.length, tot: w.total, tm: Math.round(w.stageT),
    pl: [...w.players.values()].map(p => [p.id, q(p.x), q(p.z), qa(p.face), Math.ceil(p.hp), p.down ? 1 : 0, Math.round(p.rev * 100), p.score, p.streak, p.solves, p.tags, p.revives, p.up || 0, p.tgt || 0, p.kos, p.perfect]),
    f: w.foes.map(f => {
      const a = [f.id, FOE_IDS.indexOf(f.type), q(f.x), q(f.z), qa(f.face), f.st, Math.round(Math.max(0, f.stT) * 10), f.act, (f.harm ? 1 : 0) | (f.armor ? 2 : 0), f.core ? f.shell : f.mat, Math.max(0, Math.ceil(f.hp)), f.maxHp];
      if (f.harm) a[6] = f.dmgNow || 10;
      if (f.core) a.push(f.prog, f.line, Math.round(f.hackv || 0), encCore(f.core));
      return a;
    }),
    s: w.shots.map(s => [s.id, q(s.x), q(s.z), q(s.vx), q(s.vz), cs(s.t0), s.dmg]),
    z: w.zones.map(z => { const a = [z.id, z.kind, q(z.x), q(z.z), q(z.r), cs(z.t0), cs(z.at), z.dmg]; if (z.kind === 1) a.push(q(z.x2), q(z.z2)); else if (z.lob) a.push(q(z.sx), q(z.sz)); return a; }),
    r: w.relays.map(r => [r.id, r.x, r.z, Math.round(r.v), r.done ? 1 : 0]),
    e: w.events.filter(e => w.t - e.t < (e.type === 'wind' ? 0.5 : 1.2)).slice(-40).map(e => {
      const o = {}; for (const k in e) { const v = e[k]; if (v === '' || k === 't') continue; o[k] = typeof v === 'number' && !Number.isInteger(v) ? r1(v) : v; } return o;
    }),
  };
}

export function blankMirror() {
  return { t: 0, stage: 0, loop: 0, wave: 0, phase: 0, phaseT: 0, squad: true, players: new Map(), foes: [], shots: [], zones: [], relays: [], closed: 0, meter: 0, eureka: 0, bossId: 0, left: 0, total: 0, stageT: 0, fresh: false, stats: { solved: 0, misses: 0, perfect: 0 } };
}
// Fold a snapshot into the mirror, reusing objects so views stay attached.
export function decodeWorld(s, m) {
  m.t = ucs(s.t); m.stage = s.st; m.loop = s.lp; m.wave = s.wv; m.phase = s.ph; m.phaseT = s.pt; m.fresh = !!s.fr;
  m.meter = s.m; m.eureka = s.eu; m.closed = s.cl; m.bossId = s.b; m.left = s.left; m.total = s.tot; m.stageT = s.tm;
  const seen = new Set();
  for (const a of s.pl) {
    let p = m.players.get(a[0]); if (!p) m.players.set(a[0], p = { id: a[0], bot: a[0] === ALLY_ID, x: uq(a[1]), z: uq(a[2]) });
    seen.add(a[0]);
    Object.assign(p, { nx: uq(a[1]), nz: uq(a[2]), face: ua(a[3]), hp: a[4], down: !!a[5], rev: a[6] / 100, score: a[7], streak: a[8], solves: a[9], tags: a[10], revives: a[11], up: a[12], tgt: a[13], kos: a[14], perfect: a[15] });
    if (!p.placed) { p.x = p.nx; p.z = p.nz; p.placed = true; }
  }
  for (const id of [...m.players.keys()]) if (!seen.has(id)) m.players.delete(id);
  const old = new Map(m.foes.map(f => [f.id, f]));
  m.foes = s.f.map(a => {
    const type = FOE_IDS[a[1]]; let f = old.get(a[0]);
    if (!f || f.type !== type) f = { id: a[0], type, r: FOES[type].r, x: uq(a[2]), z: uq(a[3]), core: null, shell: 0, mat: 0, prog: -1, line: 0 };
    f.nx = uq(a[2]); f.nz = uq(a[3]); f.face = ua(a[4]); f.st = a[5]; f.act = a[7]; f.harm = !!(a[8] & 1); f.armor = !!(a[8] & 2);
    if (f.harm) { f.dmgNow = a[6]; f.stT = 0; } else f.stT = a[6] / 10;
    f.hp = a[10]; f.maxHp = a[11];
    if (a.length > 12) { f.shell = a[9]; f.prog = PROGRAMS[a[12]] ? a[12] : 0; f.line = a[13]; f.hackv = a[14]; f.core = decCore(a[15]); } else f.mat = a[9];
    return f;
  });
  m.shots = s.s.map(a => ({ id: a[0], x: uq(a[1]), z: uq(a[2]), vx: uq(a[3]), vz: uq(a[4]), t0: ucs(a[5]), dmg: a[6], life: 3.2 }));
  m.zones = s.z.map(a => { const z = { id: a[0], kind: a[1], x: uq(a[2]), z: uq(a[3]), r: uq(a[4]), t0: ucs(a[5]), at: ucs(a[6]), dmg: a[7], x2: 0, z2: 0 }; if (a[1] === 1) { z.x2 = uq(a[8]); z.z2 = uq(a[9]); } else if (a.length > 8) { z.lob = 1; z.sx = uq(a[8]); z.sz = uq(a[9]); } return z; });
  m.relays = s.r.map(a => ({ id: a[0], x: a[1], z: a[2], v: a[3], done: !!a[4] }));
  return m;
}
