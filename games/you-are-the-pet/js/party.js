// Roommates on the client: mirrors referee state into a World and turns what
// local pets do into referee ops. Works the same over a socket or in-process.
import { T } from './tuning.js';
import { World, makePet } from './sim.js';
import { Bot } from './bot.js';
import { R, OP, EV, KIND, dropPos, initial, presence, tick, reduce } from './referee.js';
import { DAYS, ICONS, LINES, BOT_NAMES } from './content.js';
import { clamp } from './rng.js';

export const VENUES = [
  { scene: 'bedroom', owner: 'duncan', name: 'Sleepover' },
  { scene: 'class', owner: 'duncan', name: 'Group Project' },
  { scene: 'lounge', owner: 'tank', name: 'Tank’s Playdate' },
  { scene: 'night', owner: 'nan', name: 'Midnight at Nan’s' },
  { scene: 'show', owner: 'duncan', name: 'Talent Show' },
];
const NAN = { arrive: ['Who’s hungry, darlings?', 'Nan’s here!'], pick: ['Have another, you’re all so thin.', 'Which button is it, dear?', 'In my day we had one button.'], leave: ['Back to my stories.'] };
// A few harmless mutations keep parties lively without lopsided kits.
export const PARTY_MUTS = ['ears', 'tail', 'horn', 'cheeks', 'crown', 'antenna', 'eyes', 'chili'];
export const packLook = (skin, mut) => (skin & 15) | ((PARTY_MUTS.indexOf(mut) + 1) << 4);
export const unpackLook = k => ({ skin: (k & 15) % 8, muts: PARTY_MUTS[(k >> 4) - 1] ? [PARTY_MUTS[(k >> 4) - 1]] : [] });
const MOODS = ['', 'happy', 'hurt', 'dizzy', 'love', 'shout', 'chew', 'angry'];
// f bits: 1 left, 2 air, 4 kick, 8 down, mood << 4

export function partyDay(v) {
  const V = VENUES[v] ?? VENUES[0];
  return { ...DAYS[0], id: 'party', title: V.name, scene: V.scene, owner: V.owner, sec: R.roundMs / 1000, goals: [], song: [1, 2, 3, 4, 5][v] ?? 1, night: false, card: '' };
}

export class Seat {
  constructor(pet, id) { this.pet = pet; this.id = id; this.ops = []; this.seq = 0; this.style = 0; this.hackAt = -1e9; }
}

export class Director {
  // link: { now(), send(seat, state) }
  constructor(world, link) {
    this.w = world; this.link = link; this.seats = new Map(); this.ref = null; this.seen = 0; this.round = 0;
    this.drops = new Map(); this.peers = new Map();
    world.director = this; world.mode = 'party'; world.hype = 0; world.party = false;
  }
  seat(pet, id, ack = 0, style = 0) { const s = new Seat(pet, id); s.seq = ack; s.style = style; pet.sid = id; this.seats.set(pet, s); return s; }
  get now() { return this.link.now(); }
  toX(x) { return (x / 1000) * this.w.W; }
  fromX(x) { return clamp(Math.round((x / this.w.W) * 1000), 0, 1000); }
  petBy(id) { for (const s of this.seats.values()) if (s.id === id) return s.pet; return this.peers.get(id) ?? null; }

  op(p, op, arg = 0) {
    const s = this.seats.get(p); if (!s || !this.live) return;
    s.ops.push([++s.seq, op, arg]);
    if (s.ops.length > 12) s.ops.splice(0, s.ops.length - 12);
    this.flush(s);
  }
  get live() { const r = this.ref, n = this.now; return !!r && !r.done && n >= r.start && n < r.end; }

  // ---- hooks from World ----
  hype(p, n) { const s = this.seats.get(p); if (s) s.style = Math.min(1e6, s.style + n); }
  beep(p) { if (this.ref?.own.st === 0) this.op(p, OP.beep); }
  bonk(p, b, how) {
    const s = this.seats.get(p), w = this.w; if (!s || !this.live) return;
    const st = this.ref.own.st;
    if (st === 2) return this.op(p, OP.bonk, b.i);
    if (st === 1) return;
    if (p.zaps < 1 && how !== 'bank') return w.emit('noZap', { p, i: b.i, x: b.x, y: b.y });
    if (this.now - s.hackAt < R.hackCdMs + 200) return w.refuse(p, 'wait');
    s.hackAt = this.now;
    if (how !== 'bank') p.zaps--;
    p.stats.hacks++;
    w.emit('hack', { p, i: b.i, x: b.x, y: b.y });
    w.award(p, 40, '', b.x, b.y + 60, 0);
    this.op(p, OP.hack, b.i);
  }
  claim(p, q) { this.op(p, OP.claim, q.sid); }
  shove(p, o) { if ((p.shoveAt ?? 0) > this.w.t) return; p.shoveAt = this.w.t + 0.8; this.op(p, OP.shove, o.sid); }
  place(q) {
    const [x, h, landed] = dropPos(q.d, this.now);
    const nx = this.toX(x), ny = T.floorY - h * (T.floorY - this.w.top - 30);
    q.vx = (nx - q.x) * 60; q.vy = (ny - q.y) * 60; q.x = nx; q.y = ny; q.landed = q.ground = landed;
    if (Math.abs(q.px - q.x) > 200) { q.px = q.x; q.py = q.y; }
  }

  encode(s) {
    const p = s.pet, mood = p.beepT > 0 ? 'shout' : p.kickT > 0 ? 'angry' : p.emoteT > 0 ? p.emote : p.chew > 0 ? 'chew' : '';
    const f = (p.face < 0 ? 1 : 0) | (p.ground ? 0 : 2) | (p.kickT > 0 ? 4 : 0) | (p.alive ? 0 : 8) | (Math.max(0, MOODS.indexOf(mood)) << 4);
    return { r: this.round, x: this.fromX(p.x), y: clamp(Math.round(T.floorY - p.y), 0, 400), f, s: clamp(Math.round(p.score), 0, R.maxScore), k: packLook(p.skin, p.muts[0]), c: s.style, o: s.ops.slice(0, R.maxOps) };
  }
  flush(s) { if (this.ref) this.link.send(s, this.encode(s)); }

  // ---- referee → world ----
  apply(ref) {
    const w = this.w, first = !this.ref;
    this.ref = ref; this.round = ref.round;
    const now = this.now;
    for (const s of this.seats.values()) {
      const r = ref.rows.find(r => r.id === s.id);
      if (r) { s.ops = s.ops.filter(o => o[0] > r.ack); if (r.ack > s.seq) s.seq = r.ack; }
    }
    if (first) this.seen = ref.log.length ? ref.log[ref.log.length - 1][0] : ref.seq;
    for (const e of ref.log) if (e[0] > this.seen) { this.seen = e[0]; if (now - e[5] < 2500) this.event(e); }

    // drops
    const ids = new Set();
    for (const d of ref.drops) {
      ids.add(d[0]);
      let q = this.drops.get(d[0]);
      if (d[5]) {
        if (q && !q.done) {
          q.done = true; q.dead = true;
          const who = this.petBy(d[5]);
          if (who && !who.remote && who.alive) w.consume(who, q.kind, q.x, q.y, q.claimed === who ? q.caught : !q.landed);
          else if (who) { w.emit('eat', { p: who, kind: q.kind === 'coin' ? 'crumb' : q.kind, x: q.x, y: q.y - 18, caught: false }); if (q.claimed && !q.claimed.remote && q.claimed === w.me) w.emit('stolen', { p: q.claimed, by: who, x: q.x, y: q.y }); }
        }
        continue;
      }
      if (!q) {
        q = w.spawn(KIND[d[1]], this.toX(d[2]), this.w.top + 30, { shared: true, sid: d[0], d, seed: ((d[0] * 2654435761) >>> 0) / 2 ** 32 });
        this.place(q); q.px = q.x; q.py = q.y; this.drops.set(d[0], q);
      }
      q.d = d;
    }
    for (const [id, q] of this.drops) if (!ids.has(id)) { if (!q.dead && !q.claimed) w.emit('fizzle', { x: q.x, y: q.y - 16 }); q.dead = true; this.drops.delete(id); }

    // owner mirror
    const o = w.owner, ro = ref.own, was = o.state;
    o.state = ['away', 'arrive', 'choose', 'watch'][ro.st] ?? 'away';
    if (o.state !== was) o.t = 0;
    o.cursor = ro.st >= 2 ? ro.cur : -1; o.fuseMax = R.fuseMs / 1000;
    o.by = ro.by ? this.petBy(ro.by) : null; o.byMe = !!o.by && o.by === w.me;
    o.att = ro.att / Math.max(1, ro.need); w.attNeed = ro.need; o.rest = 0;
    if (o.state === 'choose' && was !== 'choose') {
      w.emit('choose', { i: o.cursor });
      const L = this.lines(); w.say(L.pick ?? LINES.pick[ICONS[o.cursor].id], o.who, 'idle', 1);
    }
    w.hype = ref.hype / Math.max(1, ref.goal);
    // standings for peers and late truth for ourselves at the end
    for (const r of ref.rows) { const p = this.peers.get(r.id); if (p) p.score = r.s; }
    this.sync();
  }
  lines() { const who = this.w.owner.who; return who === 'tank' ? LINES.tank : who === 'nan' ? NAN : { arrive: LINES.arrive, leave: LINES.leave }; }

  event([, kind, a, b, by]) {
    const w = this.w, who = by ? this.petBy(by) : null, mine = who && !who.remote, L = this.lines();
    switch (kind) {
      case EV.arrive: w.emit('arrive', { who: w.owner.who }); w.say(L.arrive, w.owner.who, 'happy', 1); if (mine) w.award(who, 40, 'I CALLED IT!', who.x, who.y - 90, 1); break;
      case EV.leave: w.emit('leave', { who: w.owner.who }); break;
      case EV.steer: { const bt = w.buttons[a]; w.emit('steer', { p: who, i: a, x: bt.x, y: bt.y }); if (who && who !== w.me) w.emit('rivalSteer', { p: who, i: a, x: bt.x, y: bt.y }); if (w.r.chance(0.35)) w.say(w.owner.who === 'tank' ? LINES.tank.steered : LINES.steered, w.owner.who, 'shock'); break; }
      case EV.fire: {
        const hacked = a >= 10, i = a % 10, bt = w.buttons[i], id = ICONS[i].id;
        bt.hit = 0.4;
        if (!hacked) {
          w.emit('press', { i, x: bt.x, y: bt.y, good: !!who, who: w.owner.who });
          if (mine) { w.award(who, 150, 'MY HUMAN!', bt.x, bt.y + 50, 2); w.emit('trained', { p: who, i, x: bt.x, y: bt.y }); w.emote(who, 'love', 1); who.stats.trained++; }
          w.owner.mood = 'happy'; w.owner.moodT = 1.5;
        } else if (!mine) w.emit('hack', { p: who, i, x: bt.x, y: bt.y });
        w.emit('fire', { i, id, x: bt.x, y: bt.y, src: hacked ? 'hack' : 'owner', p: who });
        if (id === 'flush') { w.hazards = w.hazards.filter(h => h.kind !== 'wave'); w.flush(b ? 1 : -1, mine ? who : null); }
        if (id === 'meds') { w.hazards.push({ id: w.nid++, kind: 'needle', x: clamp(this.toX(b), 50, w.W - 50), track: null, t: -T.needleWarnSec, warn: T.needleWarnSec, by: null }); w.emit('needleWarn', { x: this.toX(b) }); }
        if (id === 'toy') { for (const q of w.props) if (q.kind === 'ball') q.dead = true; w.spawn('ball', bt.x, bt.y + 50, { vx: (w.W / 2 - bt.x) * 0.4, vy: -300 }); }
        break;
      }
      case EV.party: w.emit('party', {}); w.say(w.owner.who === 'nan' ? 'Ooh, a discotheque!' : 'PARTY IN THE EGG!', w.owner.who, 'love', 3); break;
      case EV.gold: w.emit('goldIn', { x: this.toX(a) }); break;
      case EV.poke:
        w.poke(this.toX(a)); if (b >= 0 && Math.abs(a - b) > 150) w.hazards.push({ id: w.nid++, kind: 'poke', x: clamp(this.toX(b), 70, w.W - 70), t: -T.pokeWarnSec - 0.4, warn: T.pokeWarnSec });
        break;
      case EV.shove: {
        const v = this.petBy(a); if (!v) break;
        const dir = b ? 1 : -1;
        if (!v.remote) { v.mercy = 0; v.shoveCd = 0; w.shoved(v, dir, who); }
        else w.emit('shoved', { p: v, by: who, x: v.x, y: v.y - 30, dir });
        if (mine) w.award(who, 100, '', v.x, v.y - 110, 1);
        break;
      }
    }
  }

  sync() {
    const ref = this.ref, w = this.w; if (!ref) return;
    const now = this.now;
    w.clock = clamp((now - ref.start) / 1000, 0, w.len);
    w.countdown = Math.max(0, (ref.start - now) / 1000);
    w.owner.fuse = Math.max(0, (ref.own.at - now) / 1000);
    w.party = ref.party > now; w.partyLeft = w.party ? (ref.party - now) / R.partyMs : 0;
    for (const q of this.drops.values()) {
      q.delay = now < q.d[4] ? 1 : 0;
      if (q.claimed && !q.done && w.t - q.claimT > 1.2) { q.claimed = null; q.noClaim = w.t + 0.5; }
    }
  }

  step(w, dt) {
    const o = w.owner; o.t += dt; o.moodT -= dt; if (o.moodT <= 0) o.mood = 'idle';
    this.sync();
    // peers glide toward their latest report
    for (const p of this.peers.values()) {
      const k = 1 - Math.exp(-dt * 14), ox = p.x, oy = p.y;
      if (Math.abs(p.tx - p.x) > 400) { p.x = p.px = p.tx; p.y = p.py = p.ty; }
      p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k;
      p.vx += ((p.x - ox) / dt - p.vx) * 0.2; p.vy = (p.y - oy) / dt;
      p.beepT -= dt; p.emoteT -= dt; p.kickT -= dt; p.chew -= dt;
    }
    let lead = null; for (const p of w.pets) { p.crown = false; if (p.score > 0 && (!lead || p.score > lead.score)) lead = p; }
    if (lead && w.pets.length > 1) lead.crown = true;
  }

  peer(id, name, s) {
    let p = this.peers.get(id);
    const look = unpackLook(s.k), x = this.toX(s.x), y = T.floorY - s.y;
    if (!p) {
      p = this.w.add(makePet({ id: 100 + this.peers.size + id, name, skin: look.skin, muts: look.muts, remote: true, x, hearts: 3 }));
      p.sid = id; p.y = p.py = y; this.peers.set(id, p);
      const r = this.ref?.rows.find(r => r.id === id); if (r) p.score = r.s;
      this.w.emit('peerIn', { p });
    }
    p.tx = x; p.ty = y; p.skin = look.skin;
    if (p.muts[0] !== look.muts[0]) p.muts = look.muts;
    p.face = s.f & 1 ? -1 : 1; p.ground = !(s.f & 2); p.alive = !(s.f & 8);
    if (s.f & 4 && !(p.f & 4)) { p.kickT = 0.15; p.kickDir = p.face; this.w.emit('kick', { p, x: p.x, y: p.y - 30, dir: p.face, air: !p.ground }); }
    const mood = MOODS[(s.f >> 4) & 7];
    if (mood === 'shout' && ((p.f ?? 0) >> 4) !== 5) { p.beepT = 0.28; this.w.emit('beep', { p, x: p.x, y: p.y - 40, r: T.beepRadius * 0.7 }); }
    else if (mood === 'chew') p.chew = 0.3;
    else if (mood && mood !== 'shout') { p.emote = mood; p.emoteT = 0.3; }
    p.f = s.f;
    return p;
  }
  dropPeer(id) { const p = this.peers.get(id); if (!p) return; this.peers.delete(id); this.w.pets = this.w.pets.filter(q => q !== p); this.w.emit('peerOut', { p }); }
  clearPeers() { for (const id of [...this.peers.keys()]) this.dropPeer(id); }
}

export function makePartyWorld({ venue, seed, room, skin, mut }) {
  const w = new World({ seed, dayDef: partyDay(venue), day: venue, mode: 'party', room, len: R.roundMs / 1000 });
  w.roundLabel = VENUES[venue]?.name.toUpperCase();
  const me = w.add(makePet({ id: 0, skin, muts: mut ? [mut] : [], hearts: 3, x: w.W * (0.25 + ((seed % 50) / 100)), zaps: 1 }));
  return { w, me };
}

// An offline room: the real referee plus bots, on a local clock.
export class LocalRoom {
  constructor({ seed = 1, room = 'wide', skin = 0, mut = null, bots = 3, venue, names } = {}) {
    this.clock = 1_000_000; this.opts = { room, skin, mut, bots, names, seed };
    this.ref = initial(seed);
    if (venue != null) this.ref.venue = venue;
    this.ids = Array.from({ length: bots + 1 }, (_, i) => ({ seatId: i + 1, online: true }));
    presence(this.ref, this.ids, this.clock);
    this.build();
  }
  build() {
    const { room, skin, mut, bots, names, seed } = this.opts;
    const { w, me } = makePartyWorld({ venue: this.ref.venue, seed: seed + this.ref.round, room, skin, mut });
    this.w = w; this.me = me; this.round = this.ref.round;
    this.dir = new Director(w, { now: () => this.clock, send: (s, st) => reduce(this.ref, st, null, { seatId: s.id, now: this.clock }) });
    const keep = (id) => this.ref.rows.find(r => r.id === id);
    this.dir.seat(me, 1, keep(1)?.ack ?? 0, Math.max(0, keep(1)?.c ?? 0));
    this.bots = [];
    for (let i = 0; i < bots; i++) {
      const b = w.add(makePet({ id: i + 1, bot: true, name: names?.[i] ?? BOT_NAMES[(i + (seed % 5)) % BOT_NAMES.length], skin: (skin + 1 + i * 2 + (i > 2 ? 1 : 0)) % 8, muts: [PARTY_MUTS[(i * 3 + seed) % PARTY_MUTS.length]], hearts: 3, x: w.W * (0.15 + 0.7 * ((i + 0.5) / bots)) }));
      this.dir.seat(b, i + 2, keep(i + 2)?.ack ?? 0, Math.max(0, keep(i + 2)?.c ?? 0));
      this.bots.push(new Bot(w, b, { skill: 0.35 + ((i * 0.37 + (seed % 7) / 10) % 0.45), seed: seed + i }));
    }
    for (const s of this.dir.seats.values()) this.dir.link.send(s, this.dir.encode(s));
    this.dir.apply(this.ref);
    this.acc = 0;
  }
  // advance one fixed step; returns true when a new round was built
  step(dt = T.stepSec) {
    this.clock += dt * 1000;
    for (const b of this.bots) b.update(dt);
    if (this.clock >= this.ref.start && !this.over) this.w.step(dt);
    else { for (const p of this.w.pets) { p.px = p.x; p.py = p.y; this.w.clearInput(p); } this.dir.sync(); }
    this.acc += dt;
    if (this.acc >= 0.05) {
      this.acc = 0;
      tick(this.ref, this.clock);
      if (this.ref.round !== this.round) { this.build(); return true; }
      for (const s of this.dir.seats.values()) reduce(this.ref, this.dir.encode(s), null, { seatId: s.id, now: this.clock });
      this.dir.apply(this.ref);
    }
    return false;
  }
  get over() { return this.clock >= this.ref.end; }
}
