// Bystanders with somewhere to be: passers-by on the pavements, pairs in conversation,
// drinkers at the bar, clerks at their desks and labourers at work.
import { Batch, plain, model } from '../build.js';
import { free } from '../../../core/nav.js';
import { dampAngle, clamp } from '../../../core/util.js';
import { extraLook } from '../../../core/cast.js';
import { T } from '../../../core/tuning.js';
import { toWorld, toLocal } from './furniture.js';
import { posture } from './staging.js';
import { stride, footing } from './gait.js';

// people on screen, and how many distinct figures they are drawn from
export const CROWD_BUDGET = { min: { n: 3, looks: 3 }, low: { n: 4, looks: 3 }, medium: { n: 9, looks: 6 }, high: { n: 12, looks: 8 }, ultra: { n: 14, looks: 8 } };

// How busy each kind of place is, who else turns up, and what people do there.
const LIFE = {
  shanghai: { k: 1, more: ['porter', 'civ40', 'porter'], street: 1, jobs: ['walk', 'walk', 'chat', 'work', 'walk'] },
  london: { k: 0.9, more: ['civ40', 'wren', 'woman40'], street: 1, jobs: ['walk', 'walk', 'chat', 'walk'] },
  manila: { k: 0.8, more: ['local', 'filipina'], street: 1, jobs: ['walk', 'chat', 'walk', 'read'] },
  modern: { k: 1, more: ['woman90', 'suit', 'local90'], street: 1, jobs: ['walk', 'walk', 'chat', 'walk'] },
  'modern/suburb': { k: 0.3, jobs: ['walk', 'chat'] },
  intramuros: { k: 0.5, more: ['woman90'], jobs: ['walk', 'chat', 'sit'] },
  estate: { k: 0.6, jobs: ['chat', 'walk', 'read', 'sit'] },
  docks: { k: 0.8, more: ['sailor', 'worker'], jobs: ['work', 'walk', 'chat', 'read'] },
  deck: { k: 0.6, jobs: ['work', 'chat', 'walk', 'read'] },
  command: { k: 0.6, jobs: ['chat', 'read', 'walk', 'work'] },
  jungle: { k: 0.5, jobs: ['work', 'chat', 'walk'] },
  ruins: { k: 0.3, jobs: ['walk', 'chat'] },
  boat: { k: 0.5, jobs: ['chat', 'drink', 'chat'] },
  bar: { k: 0.8, more: { 40: ['woman40', 'civ40', 'sailor'], 90: ['hacker', 'woman90'] }, jobs: ['sit', 'drink', 'sit', 'drink'] },
  hall: { k: 1, more: { 40: ['woman40', 'officer', 'civ40'], 90: ['suit', 'woman90', 'local90'] }, jobs: ['chat', 'drink', 'sit', 'walk'] },
  'hall/air': { k: 1, jobs: ['walk', 'sit', 'walk', 'chat', 'sit'] },
  'hall/palace': { k: 0.4, jobs: ['chat', 'read'] },
  hotel: { k: 0.6, jobs: ['sit', 'chat', 'walk', 'read'] },
  hut: { k: 0.6, jobs: ['sit', 'read', 'sit', 'walk'] },
  office: { k: 0.4, jobs: ['sit', 'read', 'chat'] },
  lab: { k: 0.6, jobs: ['sit', 'read', 'sit'] },
  hospital: { k: 0.3, jobs: ['read', 'walk'] },
  crypt: { k: 0.6, jobs: ['work', 'read', 'walk', 'chat'] },
  hold: { k: 0.5, jobs: ['work', 'walk', 'work'] },
  plane: { k: 0.6, jobs: ['sit', 'sit', 'sit'] },
  'plane/air': { k: 0.7, more: ['suit', 'woman90', 'local90', 'hacker'], jobs: ['sit'] },
  'plane/first': { k: 0.3, more: ['suit', 'woman90'], jobs: ['sit'] },
};
const MOODS = ['calm', 'warm', 'curious', 'wry', 'story', 'joke', 'neutral'];
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// two seats whose occupants can talk: at one table, or side by side
const chummy = (a, b) => { const d = dist(a, b); return d > 0.6 && (a.table ? a.table === b.table && d < 2.6 : !b.table && d < 1.3); };
const toward = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);

export function lifeOf(S) { return LIFE[`${S.name}/${S.v?.kind}`] || LIFE[S.name] || { k: 0.25, jobs: ['walk', 'chat'] }; }

export function crowdSize(S, tier, tight) {
  const L = lifeOf(S), B = CROWD_BUDGET[tier] || CROWD_BUDGET.medium, types = typesOf(S);
  if (!types.length || S.swim) return 0;
  if (tight && !L.jobs.every(j => j === 'sit')) return 0;
  const quiet = S.v?.night || S.v?.burn || S.v?.burnt ? 0.4 : 1;
  return Math.max(Math.min(2, B.n), Math.round(B.n * L.k * quiet));
}
export function typesOf(S) {
  const m = lifeOf(S).more || [];
  return [...S.extras, ...(Array.isArray(m) ? m : m[S.era] || [])];
}

// ---------------------------------------------------------------- small things in hand
function prop(kind, made) {
  if (kind === 'crate') { const m = model('crate', { shadow: false }); m.scale.set(0.56, 0.8, 0.8); return m; }
  const make = {
    glass: b => { b.cyl(plain(0x8a5a20, 0.25), 0.026, 0.08, 0, -0.04, 0, { n: 10, r2: 0.032 }); b.cyl(plain(0xd8d0b8, 0.8), 0.032, 0.015, 0, 0.04, 0, { n: 10 }); },
    board: b => { b.box(plain(0x6a4a2c, 0.7), 0.22, 0.012, 0.29, 0, 0, 0); b.box(plain(0xc8c4b8, 0.9), 0.19, 0.006, 0.24, 0, 0.012, -0.01); b.box(plain(0x909090, 0.4, 0.8), 0.09, 0.02, 0.03, 0, 0.012, 0.125); },
  };
  if (!made[kind]) { const b = new Batch({ age: 0.3 }); make[kind](b); made[kind] = b.build({ shadow: false }); }
  const g = made[kind].clone(); g.traverse(o => { o.matrixAutoUpdate = true; o.userData.shared = true; });
  return g;
}

export class Crowd {
  constructor(ex, r) {
    this.ex = ex; this.S = ex.set; this.r = r; this.list = []; this.groups = []; this.made = {};
    const S = this.S, L = this.L = lifeOf(S), tier = ex.w.R.tier, n = crowdSize(S, tier, ex.tight);
    this.n = n; if (!n) return;
    const types = typesOf(S), looks = [], nl = Math.min(n, (CROWD_BUDGET[tier] || CROWD_BUDGET.medium).looks);
    for (let i = 0; i < nl; i++) { const t = types[i % types.length]; looks.push({ t, l: extraLook(t, i + ex.ch.id, ex.ch.era) }); }
    // keep clear of the story
    this.avoid = [{ x: S.spawn.x, z: S.spawn.z, r: 3.5 }];
    // nobody loiters in the service gap behind a counter
    const B = S.bounds; this.mid = { x: (B.x0 + B.x1) / 2, z: (B.z0 + B.z1) / 2 };
    for (const s of ex.stations) {
      this.avoid.push({ x: s.x, z: s.z, r: 3.2 });
      for (const m of [s.plan.me, ...s.plan.marks].filter(Boolean)) this.avoid.push({ x: m.x, z: m.z, r: m.pose ? 2.2 : 2.6 });
      if (s.plan.kit?.at) this.avoid.push({ ...s.plan.kit.at, r: 2 });
    }
    for (const a of ex.cast.values()) this.avoid.push({ x: a.x, z: a.z, r: 2.4 });
    const busy = new Set(ex.stations.flatMap(s => [s.plan.me, ...s.plan.marks.slice(0, s.plan.names.length)]).filter(Boolean).map(m => m.seat));
    const tables = new Set(ex.stations.map(s => s.plan.table).filter(Boolean));
    this.seats = r.shuffle(ex.furn.seats.filter(q => !busy.has(q) && !tables.has(q.table) && this.clear(q, 0.8)));
    this.spots = [];
    let i = 0, prev = null;
    const add = (x, z, yaw, job, want) => {
      const pick = (want && looks.find(o => want.test(o.t) && !this.list.some(a => a.look === o.l))) || (want && looks.find(o => want.test(o.t))) || looks[i % nl]; i++;
      const a = ex.w.actor(pick.l, x, z, yaw); a.perform('idle'); a.y = footing(S, x, z); a.job = job; a.kind = pick.t; a.home = { x, z, yaw }; a.wait = r() * 3;
      this.list.push(a); return a;
    };
    // someone keeping the bar
    if (S.name === 'bar') for (const t of ex.furn.tables) {
      if (!/counter/i.test(t.name)) continue;
      const q = [1, -1].map(s => toWorld(t, 0.6, s * (t.hd + 0.6))).find(q => dist(q, this.mid) > dist(t, this.mid) && this.open(q.x, q.z, 0.3));
      if (q) { add(q.x, q.z, toward(q, t), 'work').kit = { busy: 'bench' }; break; }
    }
    for (let j = 0; this.list.length < n && j < n * 3; j++) {
      let job = L.jobs[j % L.jobs.length]; const room = n - this.list.length;
      if ((job === 'chat' || job === 'drink') && room < 2) job = job === 'drink' ? 'sip' : 'walk';
      if (job === 'sit') {
        // fill one table before starting another
        let k = prev ? this.seats.findIndex(q => chummy(q, prev)) : -1; const paired = k >= 0; if (k < 0) k = 0;
        const q = this.seats.splice(k, 1)[0];
        if (q) { const a = add(q.x, q.z, q.yaw, 'sit'); a.settle({ x: q.x, z: q.z, yaw: q.yaw, seat: q, pose: posture(q), stand: q.stand }); prev = paired ? null : q; continue; }
        if (L.jobs.every(o => o === 'sit')) break;
        job = room > 1 ? 'chat' : 'walk';
      }
      if (job === 'chat' || job === 'drink') {
        const c = this.spot(1.0) || this.spot(0.8); if (!c) continue;
        const m = Math.min(room, r() < 0.3 ? 3 : 2), g = { c, who: [], t: r() * 3, turn: 0 }, a0 = r() * 6.28;
        for (let k = 0; k < m; k++) {
          const ang = a0 + k / m * Math.PI * 2, p = { x: c.x + Math.sin(ang) * 0.65, z: c.z + Math.cos(ang) * 0.65 };
          const a = add(p.x, p.z, toward(p, c), job); a.crew = g; g.who.push(a);
          if (job === 'drink') a.kit = { kind: 'glass', busy: 'glass', now: 'drink' };
        }
        this.groups.push(g); continue;
      }
      if (job === 'work' || job === 'read') {
        const w = this.workSpot(job) || (job === 'read' ? this.spot(0.8) : null);
        if (!w && job === 'work') job = 'walk';
        else if (!w) continue;
        if (w) {
        const a = add(w.x, w.z, w.yaw ?? r() * 6.28, job, job === 'work' ? /porter|worker|builder|sailor|soldier/ : /wren|nurse|suit|officer|sailor|student|hacker/);
        if (job === 'read') a.kit = { kind: 'board', busy: 'note' };
        else if (w.low) a.settle({ x: w.x, z: w.z, yaw: w.yaw, pose: 'squat' });
        else a.kit = { busy: 'bench' };
        continue; }
      }
      if (job === 'sip') { const w = this.workSpot('sip') || this.spot(0.8); if (w) add(w.x, w.z, w.yaw ?? 0, 'sip').kit = { kind: 'glass', busy: 'glass', now: 'drink' }; continue; }
      const w = this.lane(); if (!w) continue;
      const a = add(w.x, w.z, r() * 6.28, 'walk');
      a.top = T.crowdWalkMps * r.range(0.8, 1.25) * (S.indoor ? 0.9 : 1);
      if (/porter|worker/.test(a.kind) && r() < 0.6) { a.kit = { kind: 'crate' }; a.top *= 0.85; }
      else if (/suit|civ40/.test(a.kind) && r() < 0.4) a.hold('briefcase');
      this.wander(a);
    }
  }
  clear(p, k = 1) { return this.avoid.every(o => dist(o, p) > o.r * k) && !this.ex.furn.tables.some(t => /counter|bar/i.test(t.name) && dist(t, p) < 3.5 && dist(p, this.mid) > dist(t, this.mid) && Math.abs(toLocal(t, p.x, p.z)[0]) < t.hw + 1); }
  open(x, z, pad) { return free(this.S, x, z, pad) && !!this.S.nav.reach[this.S.nav.idx(x, z)]; }
  // a point in view of the entrance, on the pavement where there is one
  sample(far = 26) {
    const S = this.S, B = S.bounds, r = this.r, sp = S.spawn;
    if (this.L.street && B.x1 > 6) { const s = (this.side = -(this.side || 1)), edge = r() < 0.5; return { x: s * (edge ? r.range(B.x1 - 3.3, B.x1 - 1.6) : r.range(1.8, B.x1 - 4.5)), z: clamp(sp.z - r.range(5, 9 + (this.list.length / this.n) * far), B.z0 + 1, B.z1 - 1) }; }
    let p; for (let i = 0; i < 12; i++) { p = S.nav.pt(S.nav.cells[Math.floor(r() * S.nav.cells.length)]); if (S.indoor || dist(p, sp) < far) break; }
    return p;
  }
  spot(pad) {
    for (let i = 0; i < 60; i++) {
      const p = this.sample(); if (!this.open(p.x, p.z, pad) || !this.clear(p, i < 40 ? 1 : 0.8) || this.spots.some(o => dist(o, p) < 3)) continue;
      this.spots.push(p); return p;
    }
    return null;
  }
  // beside a table, a crate or a wall
  workSpot(job) {
    const S = this.S, r = this.r, opts = [];
    for (const t of this.ex.furn.tables) if (t.h > 0.7 && t.h < (job === 'sip' ? 1.2 : 1.0) && !t.seats.length) for (const s of [-1, 1]) {
      const along = t.hw > t.hd, o = r.range(-0.6, 0.6), p = along ? toWorld(t, o * t.hw, s * (t.hd + 0.42)) : toWorld(t, s * (t.hw + 0.42), o * t.hd);
      opts.push({ ...p, yaw: t.ry + (along ? (s > 0 ? Math.PI : 0) : -s * Math.PI / 2) });
    }
    if (job === 'work') for (const c of S.cols) {
      if (c.tree || c.r !== undefined || Math.max(c.hw, c.hd) > 2.5 || Math.max(c.hw, c.hd) < 0.3 || (c.tall || 1) < 0.5 || c.tall > 2.2) continue;
      const ry = Math.atan2(c.s, c.c), t = { x: c.x, z: c.z, c: c.c, s: c.s }, s = r() < 0.5 ? -1 : 1;
      opts.push({ ...toWorld(t, 0, s * (c.hd + 0.5)), yaw: ry + (s > 0 ? Math.PI : 0), low: (c.tall || 1) < 0.75 || r() < 0.4 });
    }
    const p = r.shuffle(opts).find(o => this.open(o.x, o.z, 0.3) && this.clear(o) && dist(o, S.spawn) < 28 && !this.spots.some(q => dist(q, o) < 2));
    if (p) this.spots.push(p);
    return p || null;
  }
  lane(from) {
    const S = this.S, B = S.bounds;
    for (let i = 0; i < 30; i++) {
      let p;
      if (from && this.L.street) p = { x: clamp(from.x + this.r.range(-1.5, 1.5), B.x0 + 1, B.x1 - 1), z: from.z > (B.z0 + B.z1) / 2 ? this.r.range(B.z0 + 2, -4) : this.r.range(6, B.z1 - 2) };
      else p = this.sample(30);
      if (!this.open(p.x, p.z, 0.5) || !this.clear(p, from ? 0.7 : 1)) continue;
      if (from ? dist(p, from) < 5 : this.list.some(o => dist(o, p) < 2)) continue;
      return p;
    }
    return null;
  }
  wander(a) { const p = this.lane(a); if (p) a.goto = this.S.nav.path(a, p); }

  update(dt, talking) {
    const ex = this.ex, p = ex.p, r = this.r, ground = (x, z) => footing(this.S, x, z), cam = ex.w.cpos;
    for (const g of this.groups) {
      if ((g.t -= dt) > 0) continue;
      g.t = r.range(2.5, 6); g.turn = (g.turn + 1 + (g.who.length > 2 && r() < 0.5 ? 1 : 0)) % g.who.length;
      const line = { mood: r.pick(MOODS), gesture: r() < 0.12 ? 'laugh' : '' };
      g.who.forEach((a, i) => { a.talker = i === g.turn; a.heard = a.talker ? null : line; if (a.act && a.talker) a.act.mood = line.mood; });
    }
    for (const a of this.list) {
      if (a.kit && a.act && !a.kitted) { a.kitted = true; if (a.kit.kind) a.carryProp(a.kit.kind, prop(a.kit.kind, this.made)); if (a.kit.busy) { a.act.busy = a.kit.busy; a.act.fidgets = a.kit.now ? [a.kit.now] : []; a.act.mode = ''; } }
      const d = dist(a, p); if (a.mesh) a.mesh.castShadow = dist(a, cam) < T.crowdShadowM;
      if (a.job === 'walk') {
        if (a.goto) {
          // never barge through a conversation
          if (talking && d < 5 && (crosses(a, a.goto[0], p) || a.goto.some(q => dist(q, p) < 3))) { a.goto = null; a.speed = a.pace = 0; a.wait = 2; continue; }
          if (stride(a, dt, a.top, ground, p)) a.wait = r() < 0.5 ? r.range(0.2, 1.5) : r.range(3, 8);
        } else {
          a.speed = 0; a.bank = 0;
          if (d < 3.5) a.gaze(p.x, ex.me.y + ex.me.eyeH, p.z); else a.gaze(null);
          if ((a.wait -= dt) <= 0) { a.wait = 2; if (!(talking && d < 4)) this.wander(a); }
        }
        continue;
      }
      if (a.crew) {
        const g = a.crew, s = g.who[g.turn] || g.who[0], o = a.talker ? g.who[(g.turn + 1) % g.who.length] : s;
        a.chatter = !!a.talker && d < 14;
        if (a.act && !a.kit) a.act.set(a.talker ? 'say' : 'hear');
        if (o !== a) { a.gaze(o.x, o.y + o.eyeH, o.z); a.yaw = dampAngle(a.yaw, toward(a, g.c), 2, dt); }
        continue;
      }
      if (a.job === 'sit') {
        a.mate ??= this.list.find(o => o !== a && o.job === 'sit' && chummy(o.perch.seat, a.perch.seat)) || false;
        if (a.mate) {
          if ((a.wait -= dt) <= 0) { a.wait = r.range(3, 7); a.talker = !a.talker && !a.mate.talker; }
          a.chatter = !!a.talker && d < 14; a.act?.set(a.talker ? 'say' : 'hear'); a.gaze(a.mate.x, a.mate.y + a.mate.eyeH, a.mate.z);
        } else if (d < 3) a.gaze(p.x, ex.me.y + ex.me.eyeH, p.z); else a.gaze(null);
      }
    }
  }
  dispose() { for (const g of Object.values(this.made)) g.traverse(o => o.geometry?.dispose()); }
}
// does the way from a to b pass close to p?
function crosses(a, b, p) {
  const dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz || 1, t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / l, 0, 1);
  return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z) < 2;
}
