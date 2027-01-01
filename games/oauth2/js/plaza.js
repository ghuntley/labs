// Grand Rush session: binds a World to a plaza referee. Alone, the referee
// runs here and bots fill the seats. With company, the hub's referee rules.
import { World, PHASES } from './sim.js';
import { Bot } from './bot.js';
import { T } from './tuning.js';
import * as L from './rules.js';
import { RUSH, BOT_NAMES, ERRANDS, scopeMask, maskScopes } from './content.js';
import { rng, clamp, damp, hashStr } from './util.js';

const { R, OP, EV } = L;
const KINDS = ['snoop', 'bandit', 'forger'];
const MODES = ['enter', 'lurk', 'stalk', 'wind', 'lunge', 'rest', 'flee', 'siphon', 'leave', 'ko', 'run', 'throw'];
const FL = { dash: 1, sealed: 2, stolen: 4, moving: 8, vip: 16, refresh: 32, cheer: 64, wave: 128 };
export const PLAZA = { ptsRaider: 100, ptsRepel: 300, aloneGraceSec: 4 };

const NAMES_A = ['Swift', 'Brass', 'Velvet', 'Sunny', 'Dapper', 'Lucky', 'Misty', 'Copper', 'Jolly', 'Nimble', 'Golden', 'Plucky'];
const NAMES_B = ['Otter', 'Finch', 'Comet', 'Biscuit', 'Ledger', 'Pigeon', 'Marble', 'Turnstile', 'Locket', 'Cricket', 'Sprocket', 'Waffle'];
export const callsign = id => { const h = hashStr(String(id)); return `${NAMES_A[h % 12]} ${NAMES_B[(h >>> 8) % 12]}`; };

export function encode(w, v) {
  const left = v.phase === 'work' ? w.tokenLeft(v) / v.accessTtl : v.phase === 'back' ? (v.codeExp - w.t) / v.codeTtl : 0;
  const flags = (v.dashT > 0 ? FL.dash : 0) | (v.pkce ? FL.sealed : 0) | (v.stolen ? FL.stolen : 0) | (Math.hypot(v.vx, v.vy) > 40 ? FL.moving : 0) |
    (v.job?.vip ? FL.vip : 0) | (v.refreshT > 0 ? FL.refresh : 0) | (w.t - (v.doneAt ?? -9) < 1 ? FL.cheer : 0) | (v.waveT > 0 ? FL.wave : 0);
  const face = (Math.round((Math.atan2(v.fy, v.fx) / (Math.PI * 2)) * 16) + 16) % 16;
  const f = [];
  const mine = w.foes.filter(o => o.target === v && !o.proxy && KINDS.includes(o.kind) && o.mode !== 'gone').sort((a, b) => !!b.loot - !!a.loot).slice(0, 2);
  for (const o of mine) f.push(o.id & 65535, KINDS.indexOf(o.kind), Math.max(0, MODES.indexOf(o.mode)), clamp(Math.round(o.x), 0, 1600), clamp(Math.round(o.y), 0, 900));
  return {
    m: [clamp(Math.round(v.x), 0, 1600), clamp(Math.round(v.y), 0, 900), PHASES.indexOf(v.phase), flags, face, clamp(v.look | 0, 0, 7),
      v.job ? scopeMask(v.phase === 'work' ? v.granted : v.asked) : 0, v.job ? v.job.who : 0, clamp(Math.round(left * 100), 0, 100)],
    f,
  };
}

export class Plaza {
  constructor({ seed = 1, look = 0, bots = 3, cfg = {}, shift = 0, sky } = {}) {
    this.rand = rng(seed);
    this.seed = seed;
    this.nBots = bots;
    this.shift = shift;
    const conf = { ...RUSH, ...cfg, sky: sky ?? [3, 1, 4, 2, 5, 0][seed % 6] };
    const w = this.world = new World({ seed, cfg: conf, manual: true });
    this.me = w.addValet({ slot: 0, name: 'You', look, id: 'me' });
    this.bots = [];
    this.peers = new Map();
    this.mode = 'local';
    this.clock = 1000;
    this.ops = []; this.opN = 0; this.acked = 0;
    this.seen = 0;
    this.raiders = [];
    this.vipJob = null;
    this.jobT = new Map();
    this.aloneT = 0;
    this.myRaiderHits = 0;
    this.notes = [];
    w.claim = (v, job) => this.op(v, OP.CLAIM, job.rid, 0);
    w.after = dt => this.after(dt);
    w.features.foes = {
      bandit: v => (this.raidOn || w.t < 20 ? 0 : v === this.me ? 1 : (v.stats.jobs + v.slot) % 3 === 0 ? 1 : 0),
      snoop: v => (v === this.me ? (v.stats.jobs % 2 === 1 ? 1 : 0) : 0),
      forger: v => (v === this.me && v.stats.jobs % 4 === 2 ? 1 : 0),
    };
    this.goLocal();
  }

  // ---------- referee plumbing ----------
  get ref() { return this.mode === 'local' ? this.local : this.remote; }
  now() { return this.mode === 'local' ? this.clock : this.remoteNow(); }
  idOf(v) { return v === this.me ? this.myId : v.rid; }

  goLocal() {
    this.clearShared();
    for (const p of [...this.peers.values()]) this.removePeer(p);
    this.mode = 'local';
    this.local = L.initial(this.seed + ((this.world.t * 10) | 0));
    this.myId = 1;
    const p = L.join(this.local, 1, this.clock);
    p.c = this.me.slot; p.s = this.me.score; p.at = this.clock - this.world.t * 1000;
    this.seen = 0; this.ops = []; this.opN = this.acked = 0;
    const names = this.rand.shuffle(BOT_NAMES);
    for (let i = 0; i < this.nBots; i++) {
      const id = 101 + i, seat = L.join(this.local, id, this.clock);
      const v = this.world.addValet({ slot: seat.c, name: names[i], bot: true, id: `b${i}`, look: (i * 2 + 1) % 6 });
      v.rid = id; v.score = Math.round(this.me.score * this.rand.range(0.6, 1.05) / 10) * 10;
      if (this.world.t > 5) { v.x = 500 + i * 300; v.y = 420; }
      seat.s = v.score; seat.at = p.at;
      const b = new Bot(this.world, v, { skill: [0.6, 0.5, 0.4][i % 3], seed: this.seed + i, idle: 1.5 + i * 2.5, pace: 6 });
      b.basePace = [8, 11, 14][i % 3]; b.pace = b.basePace;
      this.bots.push(b);
    }
    this.local.goal = L.R.goalBase + L.R.goalPer * this.local.p.length;
  }

  // Attach to the hub. `send` posts a wire state; `now` is hub time.
  goLive(ref, myId, now, send) {
    for (const b of this.bots) this.world.removeValet(b.v);
    this.bots = [];
    this.clearShared();
    this.mode = 'live';
    this.remote = ref; this.myId = myId; this.remoteNow = now; this.send = send;
    this.ops = []; this.opN = this.acked = L.seatOf(ref, myId)?.n ?? 0;
    this.seen = ref.en; this.aloneT = 0; this.sendT = 0;
    const seat = L.seatOf(ref, myId);
    if (seat) this.reslot(seat.c);
    this.op(this.me, OP.START, Math.round(this.world.t * 1000), 0);
    this.sync();
  }
  reslot(c) {
    const v = this.me;
    if (v.slot === c) return;
    // Keep the OAuth client the current grant was issued to until it ends.
    const keep = { clientId: v.clientId, redirect: v.redirect };
    const tmp = new World({ seed: 1 }).addValet({ slot: c });
    Object.assign(v, { slot: c, app: tmp.app, door: tmp.door, clientId: tmp.clientId, redirect: tmp.redirect });
    if (v.job && v.phase !== 'draft' && v.phase !== 'idle') { Object.assign(v, keep); v.reslot = tmp; }
  }

  clearShared() {
    const w = this.world;
    w.jobs = w.jobs.filter(j => !j.vip);
    w.foes = w.foes.filter(f => f.kind !== 'raider');
    this.raiders = []; this.vipJob = null; this.raidOn = false; this.raidId = 0;
    for (const v of w.valets) { v.claiming = null; if (v.job?.vip) v.job.rid = 0; }
    w.fest = 0;
  }

  op(v, op, a, b) {
    if (this.mode === 'local') {
      const p = L.seatOf(this.local, this.idOf(v));
      if (p) { if (op === OP.DONE) p.dAt = 0; L.act(this.local, p, [op, a, b], this.clock); }
      this.dirty = true;
      return;
    }
    if (v !== this.me) return;
    if (this.ops.length > 24) this.ops.shift();
    this.ops.push({ n: ++this.opN, o: [op, a, b] });
    this.sendT = 0;
  }

  // ---------- per step ----------
  update(dt) {
    for (const b of this.bots) {
      // Rivals lean on the pedals or ease off to keep the race close.
      const gap = clamp((b.v.score - this.me.score) / 4000, -1, 1);
      b.pace = b.basePace * (1 + (gap > 0 ? gap * 1.2 : gap * 0.6));
      b.update(dt);
    }
    for (const v of this.world.valets) if (v.waveT > 0) v.waveT -= dt;
  }
  // Called by main for every sim event before the view sees it.
  handle(e) {
    const v = e.v;
    if (!v || v.remote) return;
    if (e.type === 'complete') { v.doneAt = this.world.t; this.op(v, OP.DONE, e.job.vip ? e.job.rid || 0 : 0, 0); }
    else if (e.type === 'unclaim' && e.job.rid) this.op(v, OP.DROP, e.job.rid, 0);
  }

  after(dt) {
    const w = this.world, me = this.me;
    if (me.reslot && (!me.job || me.phase === 'draft')) { me.clientId = me.reslot.clientId; me.redirect = me.reslot.redirect; me.reslot = null; }
    // Personal customers.
    for (const v of w.valets) {
      if (v.remote) continue;
      const want = 3;
      const have = w.jobs.filter(j => j.owner === v).length + (v.job && !v.job.vip ? 1 : 0);
      let t = (this.jobT.get(v) ?? (v === me ? 0 : 0.5)) - dt;
      if (have < (v === me ? want : 1) && t <= 0) {
        const tier = v === me && v.stats.jobs === 0 && w.t < 20 ? 1 : undefined;
        const j = w.addJob({ owner: v, e: w.pickErrand(tier) });
        if (j && v === me) w.emit('arrive', null, { job: j, x: j.x, y: j.y });
        t = have ? 0.4 : 0.8;
      }
      this.jobT.set(v, t);
    }
    w.directFoes(dt);

    if (this.mode === 'local') {
      this.clock += dt * 1000;
      L.tick(this.local, this.clock);
      for (const v of w.valets) { const p = L.seatOf(this.local, this.idOf(v)); if (p) p.s = v.score; }
    } else {
      this.stepPeers(dt);
      if ((this.sendT -= dt) <= 0) { this.sendT = 0.1; this.post(); }
      if (me.claiming && (me.claimT = (me.claimT ?? 0) + dt) > 3) this.unpend();
    }
    this.sync();
  }
  post() {
    const batch = this.ops.slice(0, R.maxOps);
    const n = batch.length ? batch[batch.length - 1].n : this.opN;
    // Ops dropped from an overfull queue leave a gap the hub skips over.
    const st = { ...encode(this.world, this.me), s: clamp(Math.round(this.me.score), 0, R.maxScore), r: this.shift, n, q: batch.map(o => o.o) };
    this.send?.(st);
  }
  unpend() { const j = this.me.claiming; if (j) { j.pending = null; j.cool = this.world.t + 1; } this.me.claiming = null; this.me.claimT = 0; }

  valetBy(id) { return id === this.myId ? this.me : this.mode === 'local' ? this.bots.find(b => b.v.rid === id)?.v : this.peers.get(id); }

  // Mirror referee state into the world.
  sync() {
    const ref = this.ref, w = this.world, now = this.now();
    if (!ref) return;
    w.fest = ref.fest > now ? (ref.fest - now) / 1000 : 0;

    for (const [n, k, a, b, c] of ref.log) {
      if (n <= this.seen) continue;
      this.seen = n;
      this.event(k, a, b, c);
    }

    // VIP: mirror the referee's single contested errand.
    const vip = ref.vip;
    let j = this.vipJob;
    if (j && (!vip || vip.id !== j.rid || (j.by && vip.by !== this.idOf(j.by) && !j.by.remote && j.by.job !== j))) {
      w.jobs = w.jobs.filter(o => o !== j);
      for (const v of w.valets) if (v.claiming === j) { v.claiming = null; v.claimT = 0; }
      if (j.by?.job === j) j.rid = 0;
      j = this.vipJob = null;
    }
    if (vip && !j) {
      j = this.vipJob = w.addJob({ e: vip.e, who: vip.who, mood: vip.mood, spot: vip.spot, vip: true, rid: vip.id, bribe: false, chain: 0 });
      if (vip.by) w.jobs = w.jobs.filter(o => o !== j);
      else { w.emit('arrive', null, { job: j, x: j.x, y: j.y }); w.emit('vip', null, { job: j, x: j.x, y: j.y }); }
    }
    if (vip && j) {
      const listed = w.jobs.includes(j);
      if (!vip.by) {
        if (!listed && !j.by) { j.born = w.t; j.orphan = false; w.jobs.push(j); }
      } else {
        const holder = this.valetBy(vip.by);
        if (listed) w.jobs = w.jobs.filter(o => o !== j);
        for (const v of w.valets) {
          if (v.claiming !== j) continue;
          v.claiming = null; v.claimT = 0; j.pending = null;
          if (v === holder && !v.job) w.take(v, j);
          else if (v === holder) this.op(v, OP.DROP, vip.id, 0);
          else if (v === this.me) w.emit('viplost', v, { by: holder });
        }
        // A claim that landed after we gave up waiting.
        if (holder === this.me && !j.by && !j.orphan) { j.orphan = true; this.op(holder, OP.DROP, vip.id, 0); }
      }
    }

    // Raid
    const raid = ref.raid;
    if (raid && raid.id !== this.raidId) {
      this.raidId = raid.id; this.raiders = []; this.myRaiderHits = 0;
      raid.l.forEach((_, i) => {
        const f = { id: 1e6 + i, kind: 'raider', i, raid: raid.id, target: null, x: 0, y: 0, vx: 0, vy: 0, dx: 1, dy: 0, mode: 'wait', mt: 0, fixed: true, hidden: true, loot: null };
        f.remoteStep = (f, dt) => this.stepRaider(f, dt);
        f.onBonk = (f, by) => this.hitRaider(f, by);
        this.raiders.push(f);
      });
    }
    this.raidOn = !!raid;
    if (raid) for (const f of this.raiders) {
      const by = raid.by[f.i];
      if (by && !f.down) this.downRaider(f, this.valetBy(by));
      if (f.hidden && !f.down && now >= raid.t + f.i * R.raidGapMs) {
        f.hidden = false; const at = L.raiderAt(raid, f.i, now); f.x = at.x; f.y = at.y;
        this.stepRaider(f, 0); w.foes.push(f);
        w.emit('foe', null, { f, x: f.x, y: f.y });
      }
    }
  }

  stepRaider(f, dt) {
    const raid = this.ref.raid;
    if (!raid || raid.id !== f.raid) { f.mode = 'leave'; f.mt = 0; f.vx = f.vy = 0; f.remoteStep = f => { if (f.mt > 0.45) f.mode = 'gone'; }; return; }
    const p = L.raiderAt(raid, f.i, this.now());
    if (dt > 0) { f.vx = (p.x - f.x) / dt; f.vy = (p.y - f.y) / dt; if (Math.abs(f.vx) > 2000) f.vx = f.vy = 0; }
    f.x = p.x; f.y = p.y; f.vault = p.vault;
    if (Math.abs(f.vx) > 5) f.dx = Math.sign(f.vx);
    const m = p.t < 500 ? 'enter' : p.u < 1 ? 'run' : 'siphon';
    if (m !== f.mode) { f.mode = m; f.mt = m === 'enter' ? Math.max(0, p.t / 1000) : 0; }
  }
  hitRaider(f, by) {
    if (f.down || f.mode === 'leave') return;
    this.op(by, OP.BONK, f.raid, f.i);
    if (this.mode === 'live') this.downRaider(f, by); // predicted; the hub settles ties
    else this.sync();
  }
  downRaider(f, by) {
    f.down = true;
    if (f.hidden) { f.mode = 'gone'; return; }
    const w = this.world;
    if (by && !by.remote) {
      by.stats.bonks++;
      w.award(by, PLAZA.ptsRaider, 'bonk', f.x, f.y);
      if (by === this.me) this.myRaiderHits++;
    }
    w.ko(f, by ?? null);
  }

  event(k, a, b, c) {
    const w = this.world, who = this.valetBy(a);
    switch (k) {
      case EV.FEST: w.emit('fest', this.me, {}); break;
      case EV.RAID: w.emit('raid', this.me, { n: b }); break;
      case EV.REPELLED: {
        for (const f of this.raiders) if (!f.down && f.raid === a) { f.down = true; f.mode = 'gone'; }
        // Credit the final blow, whose raid record is already gone.
        let bonus = 0;
        for (const v of w.valets) if (!v.remote && (v.raidHits?.[a] || (v === this.me && this.myRaiderHits))) { const n = w.award(v, PLAZA.ptsRepel, 'repel', v.x, v.y, true); if (v === this.me) bonus = n; }
        w.emit('repelled', this.me, { bonus });
        break;
      }
      case EV.BREACHED: w.emit('overrun', this.me, { n: b }); break;
      case EV.BONK: {
        const f = this.raiders.find(f => f.raid === b && f.i === c);
        if (f && !f.down) this.downRaider(f, who);
        if (who) (who.raidHits ??= {})[b] = 1;
        break;
      }
      case EV.VIPDONE: if (who && who !== this.me) w.emit('peer', who, { what: 'vip' }); break;
      case EV.HELP: {
        if (this.mode !== 'live' || b !== this.myId) break;
        const f = w.foes.find(f => f.target === this.me && (f.id & 65535) === c && f.mode !== 'ko');
        if (f && who) {
          const saved = { ...who.stats }, sc = who.score;
          who.dx = Math.sign(f.x - who.x) || 1; who.dy = 0;
          w.bonk(f, who);
          who.stats = saved; who.score = sc;
        }
        break;
      }
    }
  }

  // ---------- remote peers ----------
  receive(view, mySeat) {
    const ref = view.shared;
    this.remote = ref;
    const seat = L.seatOf(ref, mySeat);
    if (seat) { this.acked = seat.n; this.ops = this.ops.filter(o => o.n > seat.n); }
    const here = new Set();
    for (const m of view.members) {
      if (!m.online || m.seatId === mySeat || !m.state) continue;
      const s = L.seatOf(ref, m.seatId);
      if (!s) continue;
      here.add(m.seatId);
      let p = this.peers.get(m.seatId);
      if (p && p.slot !== s.c) { this.removePeer(p); p = null; }
      if (!p) {
        if (s.c === this.me.slot && seat) this.reslot(seat.c);
        p = this.world.addValet({ slot: s.c, name: callsign(m.playerId), remote: true, id: `p${m.seatId}` });
        p.rid = m.seatId; p.x = p.ox = m.state.m[0]; p.y = p.oy = m.state.m[1]; p.proxies = new Map(); p.buf = [];
        this.peers.set(m.seatId, p);
        this.world.emit('peer', p, { what: 'join' });
      }
      p.score = s.s; p.stats.jobs = s.j;
      if (p.seq !== m.seq) { p.seq = m.seq; this.sample(p, m.state); }
    }
    for (const [id, p] of this.peers) if (!here.has(id)) { this.world.emit('peer', p, { what: 'left' }); this.removePeer(p); }
  }
  removePeer(p) {
    this.world.foes = this.world.foes.filter(f => f.target !== p);
    this.world.valets = this.world.valets.filter(v => v !== p);
    this.peers.delete(p.rid);
  }
  sample(p, st) {
    const w = this.world, [x, y, ph, fl, face, look, carry, who, ttl] = st.m;
    const phase = PHASES[ph];
    p.buf.push({ t: w.t, x, y });
    if (p.buf.length > 6) p.buf.shift();
    const a = (face / 16) * Math.PI * 2;
    p.fx = Math.cos(a); p.fy = Math.sin(a); p.look = Math.min(5, look);
    const prev = p.phase;
    p.flags = fl;
    if (phase !== 'idle') {
      if (!p.job || p.job.who !== who) p.job = { who, vip: !!(fl & FL.vip), errand: ERRANDS[0] };
      p.job.vip = !!(fl & FL.vip);
    } else p.job = null;
    p.asked = p.granted = maskScopes(carry);
    p.pkce = fl & FL.sealed ? true : null; p.state = 'x';
    p.accessTtl = p.codeTtl = 10; p.access = phase === 'work' ? 'x' : null;
    p.accessExp = p.codeExp = w.t + ttl / 10;
    p.stolen = fl & FL.stolen ? {} : null;
    p.refresh = phase === 'work' ? 'x' : null;
    p.refreshT = fl & FL.refresh ? 0.5 : 0;
    p.waveT = fl & FL.wave ? 0.3 : 0;
    p.dashT = fl & FL.dash ? 0.12 : 0;
    if (phase !== prev) {
      p.phase = phase; p.pt = 0; p.consentLen = 1.4;
      const E = (type, o) => w.emit(type, p, o);
      if (phase === 'consent') E('gate');
      if (phase === 'back' && prev === 'consent') E('code', { remote: true });
      if (phase === 'swap') { p.buf = [{ t: w.t, x, y }]; p.x = x; p.y = y; E('callback'); }
      if (phase === 'work' && prev === 'swap') E('granted');
      if (phase === 'out' && prev !== 'out') { p.ox = x - 30; p.oy = y; }
    }
    if (fl & FL.cheer && !p.cheered) w.emit('complete', p, { job: p.job ?? { who }, total: 0, parts: {}, mult: 1, remote: true });
    p.cheered = !!(fl & FL.cheer);
    if (fl & FL.dash && !p.dashed) w.emit('dash', p, { dx: p.fx, dy: p.fy });
    p.dashed = !!(fl & FL.dash);

    const ids = new Set();
    for (let i = 0; i < st.f.length; i += 5) {
      const [id, kind, mode, fx, fy] = st.f.slice(i, i + 5);
      if (!KINDS[kind]) continue;
      ids.add(id);
      let f = p.proxies.get(id);
      if (!f) {
        f = { id: 2e6 + id, wid: id, kind: KINDS[kind], target: p, x: fx, y: fy, vx: 0, vy: 0, dx: 1, dy: 0, mode: 'enter', mt: 0, proxy: true, fixed: true, loot: null };
        f.remoteStep = (f, dt) => { const k = damp(10, dt), nx = f.x + (f.tx - f.x) * k, ny = f.y + (f.ty - f.y) * k; f.vx = (nx - f.x) / dt; f.vy = (ny - f.y) / dt; f.x = nx; f.y = ny; f.dx = p.x - f.x; f.dy = p.y - f.y; const d = Math.hypot(f.dx, f.dy) || 1; f.dx /= d; f.dy /= d; };
        f.onBonk = (f, by) => {
          if (by !== this.me) return;
          this.op(by, OP.HELP, p.rid, f.wid);
          f.loot = null; f.hit = true; w.ko(f, by);
          by.stats.bonks++; by.stats.assists++;
          w.award(by, T.ptsAssist, 'assist', f.x, f.y);
          w.emit('assist', by, { to: p, x: f.x, y: f.y });
        };
        p.proxies.set(id, f); w.foes.push(f);
      }
      f.tx = fx; f.ty = fy;
      if (f.hit) continue;
      const m = MODES[mode] ?? 'lurk';
      if (m !== f.mode) { if (m === 'ko') { w.ko(f, null); continue; } f.mode = m; f.mt = 0; }
      f.loot = (m === 'flee' || m === 'siphon') ? (f.kind === 'bandit' ? { token: 1 } : { sealed: true }) : null;
    }
    for (const [id, f] of p.proxies) if (!ids.has(id)) { p.proxies.delete(id); if (f.mode !== 'ko') f.mode = 'gone'; }
  }
  stepPeers(dt) {
    const w = this.world, rt = w.t - 0.12;
    for (const p of this.peers.values()) {
      p.pt += dt; if (p.dashT > 0) p.dashT -= dt;
      const b = p.buf; if (!b.length) continue;
      let x = b[b.length - 1].x, y = b[b.length - 1].y;
      for (let i = b.length - 1; i > 0; i--) if (b[i - 1].t <= rt) {
        const u = clamp((rt - b[i - 1].t) / Math.max(0.001, b[i].t - b[i - 1].t), 0, 1);
        if (Math.hypot(b[i].x - b[i - 1].x, b[i].y - b[i - 1].y) < 400) { x = lerpN(b[i - 1].x, b[i].x, u); y = lerpN(b[i - 1].y, b[i].y, u); }
        break;
      } else if (i === 1) { x = b[0].x; y = b[0].y; }
      const far = Math.hypot(x - p.x, y - p.y) > 300, k = far ? 1 : damp(18, dt);
      const nx = p.x + (x - p.x) * k, ny = p.y + (y - p.y) * k;
      p.vx += ((far ? 0 : (nx - p.x) / dt) - p.vx) * damp(12, dt); p.vy += ((far ? 0 : (ny - p.y) / dt) - p.vy) * damp(12, dt);
      p.x = nx; p.y = ny;
      if (p.phase === 'swap') p.pt = Math.min(p.pt, T.exchangeSec);
      const tx = p.x - p.fx * 44, ty = p.y - p.fy * 44 + 10, q = damp(9, dt);
      p.ox += (tx - p.ox) * q; p.oy += (ty - p.oy) * q;
    }
  }

  board(title, live) {
    const w = this.world, ref = this.ref;
    const rows = w.valets.map(v => ({ name: v === this.me ? 'You' : v.name, score: v.score, color: v.app.color, sigil: v.app.sigil, me: v === this.me }));
    rows.sort((a, b) => b.score - a.score);
    return { title, live, rows, meter: ref.meter, goal: ref.goal, fest: w.fest, festLen: R.festMs / 1000, raid: !!ref.raid };
  }
}
const lerpN = (a, b, t) => a + (b - a) * t;
