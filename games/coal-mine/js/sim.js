// One collier's body, tools and load. Fixed-step, renderer-free.
import { T, F, PACE, clamp, mix, wrap, approach, damp } from './tuning.js';
import { SHAPES, decode, lumpKg, lumpValue, lumpName, halves, rng, hash } from './coal.js';
import * as M from './mine.js';
import * as P from './pit.js';
import { makePack, assess, premium, place, remove, findSpot, reframe, grade } from './pack.js';
import { fresh, kit, rankOf, RANKS, buy, cap, KIT } from './career.js';

export const fwd = (yaw) => [-Math.sin(yaw), -Math.cos(yaw)];
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz);

// Where each cell of an embedded lump sits on its face, in face metres.
export function berth(slot, code) {
  const s = M.SLOTS[slot], sh = SHAPES[decode(code).shape];
  // big lumps are drawn a little tighter so neighbours never touch
  const k = Math.min(M.CELL_M * (s.district === 3 ? 0.85 : 1), 1.08 / sh.w, (s.district === 3 ? 0.8 : 1.05) / sh.h);
  const cells = sh.cells.map(([x, y]) => ({ u: s.u + (x + 0.5 - sh.w / 2) * k, v: s.v + (sh.h / 2 - y - 0.5) * k }));
  return { cells, k, u: s.u, v: s.v, w: sh.w * k, h: sh.h * k };
}

export const ACTS = ['idle', 'walk', 'hew', 'lift', 'heave', 'pack', 'fall', 'rest', 'carry', 'help', 'weigh', 'drink', 'lever', 'ride'];
export const actIndex = (a) => Math.max(0, ACTS.indexOf(a));

export class Shift {
  constructor({ save = fresh(), seed = 1, fx = () => {}, now = 0 } = {}) {
    this.save = { ...save };
    this.fx = fx;
    this.rand = rng(seed ^ 0x5eed);
    this.time = 0;
    this.clock = now; // ms, shared with the pit
    this.world = P.initial(seed);
    this.seat = 1;
    P.presence(this.world, [{ seatId: 1, online: true }], now);
    this.online = false;
    this.submit = null; // set by the network layer
    this.opN = 0;
    this.pendingTake = null;
    this.shareSeen = 0;
    this.brokeSeen = 0;
    this.wagonsSeen = 0;

    this.p = {
      x: M.SPAWN.x, z: M.SPAWN.z, y: 0, yaw: M.SPAWN.yaw, vx: 0, vz: 0, speed: 0,
      stride: 0, wind: T.windMax, winded: false, calm: 0, lean: 0, leanV: 0, kick: 0, sinceKick: 0,
      mercy: 0, stoop: 0, surf: M.SURF.stone, slope: 0, effort: 0, bracing: 0, steady: false, idle: 0,
    };
    this.mode = 'walk';
    this.modeT = 0;
    this.pack = makePack(this.save.frame);
    this.load = assess(this.pack);
    this.loose = []; // lumps in hand, not yet stowed
    this.dropped = null; // {x, z, yaw} when the frame is set down
    this.edge = 1;
    this.brews = kit(this.save, 'flask').brews;
    this.teaT = 0;
    this.task = null;
    this.hew = null;
    this.focus = null;
    this.mates = []; // [{id, x, z, act, kg, name, ai}]
    this.helping = 0;
    this.helpedBy = null;
    this.docket = null;
    this.stats = { kg: 0, scrip: 0, loads: 0, lumps: 0, swings: 0, clean: 0, falls: 0, best: 0, walked: 0, perfect: 0, startRank: rankOf(this.save.kg) };
    this.kgFrac = 0;
    this.buffer = null;
    this.assist = { autoSwing: false, autoHold: false, steady: false };
    this.taught = {};
    this.lastHurt = '';
    this.ride = 0;
  }

  // ------------------------------------------------------------ helpers
  get works() { return Math.min(3, this.world.wagons); }
  get rank() { return rankOf(this.save.kg); }
  get carried() { return this.dropped ? 0 : this.load.kg; }
  get comfort() { return kit(this.save, 'harness').kg; }
  get ratio() { return this.carried / this.comfort; }
  emit(type, d = {}) { this.fx(type, d, this); }
  setMode(m) { this.mode = m; this.modeT = 0; }
  refresh() { this.load = assess(this.pack); }

  // ------------------------------------------------------------ pit link
  op(q) {
    const s = { x: Math.round(this.p.x * 100), z: Math.round(this.p.z * 100) };
    if (this.submit) return this.submit(q, s);
    const n = ++this.opN;
    const me = this.world.seats.find((m) => m.id === this.seat);
    if (me) { me.ops = P.PIT.opBurst; if (PACE.work > 1) me.tok = P.PIT.hitBurst; }
    P.act(this.world, this.seat, n, q, s, this.clock);
    return n;
  }
  adopt(world, seat, baseline) {
    const wasLocal = !this.online;
    this.world = world;
    this.seat = seat;
    this.online = true;
    const me = world.seats.find((m) => m.id === seat);
    if (baseline) {
      this.shareSeen = me ? me.share : 0;
      this.brokeSeen = world.seq;
      this.wagonsSeen = world.wagons;
      this.pendingTake = null;
      this.gotSeen = me && me.got.length ? me.got[me.got.length - 1][0] : 0;
      if (wasLocal && this.hew) this.hew.gen = -1;
    }
    this.observe();
  }
  detach() {
    // Carry on alone in a private copy of the same pit.
    if (!this.online) return;
    this.online = false;
    this.submit = null;
    this.pendingTake = null;
    const w = JSON.parse(JSON.stringify(this.world));
    this.inherited = { room: this.room, ids: new Set(w.drops.map((d) => d[0])) };
    // Fresh local drops must not reuse inherited ids; `next` only ever grows.
    P.presence(w, [{ seatId: this.seat, online: true }], this.clock);
    this.helping = 0;
    this.world = w;
    for (const sl of w.slots) sl[4] = sl[4].filter((c) => c[0] === this.seat);
    for (const m of w.seats) { m.got = []; m.tok = P.PIT.hitBurst; m.at = this.clock; }
  }
  observe() {
    const w = this.world, me = w.seats.find((m) => m.id === this.seat);
    // Whatever the hub hands over is ours, even if the answer came late.
    if (this.online && me) for (const [n, code] of me.got) {
      if (n <= this.gotSeen) continue;
      this.gotSeen = n;
      if (this.pendingTake && this.pendingTake.n <= n) this.pendingTake = null;
      this.receive(code);
    }
    if (this.pendingTake && me) {
      if (this.acked >= this.pendingTake.n || this.time - this.pendingTake.t > 6) {
        this.pendingTake = null;
        this.refuse('Someone else had that one.');
      }
    }
    for (const [slot, owner, seq] of w.broke) {
      if (seq <= this.brokeSeen) continue;
      this.brokeSeen = seq;
      this.emit('break', { slot, mine: owner === this.seat, owner });
      if (this.hew && this.hew.slot === slot) {
        this.hew.slot = -1;
        this.hew.phase = 'ready';
        this.hew.t = 0;
        this.hew.after = 1.1;
        if (owner !== this.seat) this.emit('note', { text: 'Your mate did most of that cutting. The lump is theirs; your share is paid.' });
      }
    }
    if (me && me.share > this.shareSeen) {
      const got = me.share - this.shareSeen;
      this.shareSeen = me.share;
      this.earn(got);
      this.emit('share', { scrip: got });
    }
    if (w.wagons > this.wagonsSeen) {
      this.wagonsSeen = w.wagons;
      this.emit('wagon', { n: w.wagons, work: P.WORKS[w.wagons - 1] || null });
    }
  }
  earn(n) {
    n = Math.round(n);
    this.save.scrip = cap('scrip', this.save.scrip + n);
    this.stats.scrip += n;
    this.dirty = true;
  }
  refuse(text) {
    if (this.time - (this.refusedAt ?? -9) < 0.35) return;
    this.refusedAt = this.time;
    this.emit('refuse', { text });
  }

  // ------------------------------------------------------------ input edges
  clearInput() {
    this.buffer = null;
    if (this.hew && this.hew.phase === 'lift') { this.hew.phase = 'ready'; this.hew.charge = 0; }
    if (this.task && !this.task.auto) this.task.held = false;
  }

  press(a) {
    const m = this.mode;
    if (m === 'pack' || m === 'shop' || m === 'board') return;
    if (a === 'work' || a === 'use') {
      if (m === 'hew') {
        if (a === 'use') return this.leaveFace();
        return this.hewPress();
      }
      if (m === 'fall') {
        if (this.modeT > T.fallSec * 0.5) this.modeT = Math.max(this.modeT, T.fallSec - 0.2);
        return;
      }
      if (m === 'walk') return this.interact(a);
      if (m === 'task' && this.task.key !== 'alt') this.nudge();
      return;
    }
    if (m === 'hew') {
      if (a === 'back') this.leaveFace();
      else if (a === 'next') this.cycleSlot(1);
      else if (a === 'prev') this.cycleSlot(-1);
      else if (a === 'pack') { this.leaveFace(); this.openPack(); }
      return;
    }
    if (m === 'task' && a === 'alt' && this.task.key === 'alt') return this.nudge();
    if (m !== 'walk') return;
    if (a === 'pack') this.openPack();
    else if (a === 'alt') this.alternate();
    else if (a === 'frame') this.toggleFrame();
    else if (a === 'tea') this.drink();
    else if (a === 'signal') this.emit('signal', { id: this.seat });
  }

  // ------------------------------------------------------------ focus
  findFocus() {
    const p = this.p, [fx, fz] = fwd(p.yaw);
    let best = null, bs = 1e9;
    const consider = (f, x, z, reach, bias = 0) => {
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
      if (d > reach) return;
      const facing = d > 0.3 ? (dx * fx + dz * fz) / d : 1;
      const score = d - facing * 0.8 + bias;
      if (score < bs) { bs = score; best = { ...f, x, z, d }; }
    };
    if (this.dropped) consider({ kind: 'frame', label: 'Shoulder your frame', hold: true }, this.dropped.x, this.dropped.z, T.pickReachM + 0.3, -1);
    for (const d of this.world.drops) {
      const mine = P.claimable(d, this.seat, this.clock);
      const c = decode(d[1]);
      const alt = !mine ? null : c.dirt ? 'Knap off shale' : halves(d[1]) ? 'Split in two' : null;
      consider({
        kind: 'lump', id: d[0], code: d[1], hold: true, blocked: !mine,
        label: mine ? `Heave ${lumpName(d[1]).toLowerCase()}` : 'Another collier’s lump',
        sub: `${lumpKg(d[1]).toFixed(1)} kg · ${SHAPES[c.shape].n} cells · ${lumpValue(d[1])} scrip`, alt,
      }, d[2] / 100, d[3] / 100, T.pickReachM, mine ? -0.6 : 0.8);
    }
    for (const f of M.FACES) {
      const out = (p.x - f.x) * f.nx + (p.z - f.z) * f.nz;
      if (out < -0.2 || out > T.reachM + 0.4) continue;
      const across = clamp((p.x - f.x) * f.rx + (p.z - f.z) * f.rz, -1.4, 1.4);
      const open = P.faceOpen(this.world, f.id);
      consider({ kind: 'face', id: f.id, blocked: !open, label: open ? 'Square up to the face' : 'Face worked out. Fresh coal shortly', sub: M.DISTRICTS[f.district].name },
        f.x + f.rx * across, f.z + f.rz * across, T.reachM + 0.4, 0.5);
    }
    if (p.z > -5) {
      const S = M.STATIONS;
      const n = this.dropped ? 0 : this.load.count;
      consider({ kind: 'scale', hold: n > 0, blocked: !n, label: n ? 'Unload onto the scale' : 'Weighbridge', sub: n ? `${this.load.kg.toFixed(1)} kg on your back` : 'Bring coal. The Company is waiting.' }, ...S.scale.use, 1.9, -0.5);
      consider({ kind: 'store', label: 'Company Store', sub: `${this.save.scrip} scrip` }, ...S.store.use, 1.7);
      consider({ kind: 'stone', hold: true, blocked: this.edge > 0.97, label: this.edge > 0.97 ? 'Grindstone' : 'Sharpen pick', sub: `Edge ${Math.round(this.edge * 100)}%` }, ...S.stone.use, 1.5);
      const full = this.brews >= kit(this.save, 'flask').brews;
      consider({ kind: 'water', blocked: full, label: full ? 'Water butt' : 'Fill canteen', sub: `${this.brews}/${kit(this.save, 'flask').brews} brews` }, ...S.water.use, 1.4);
      consider({ kind: 'board', label: 'Read the notice board', sub: RANKS[this.rank].name }, ...S.board.use, 1.5);
      consider({ kind: 'cage', label: 'Ring for the cage and clock off', sub: 'End shift' }, ...S.cage.use, 1.5, 0.4);
    }
    for (const m of this.mates) {
      if (m.act === 'fall') consider({ kind: 'helpup', id: m.id, hold: true, label: `Help ${m.name} up` }, m.x, m.z, T.helpReachM, -1);
      else if (m.kg >= 12 && this.carried < 8 && !this.helping && (m.act === 'walk' || m.act === 'idle' || m.act === 'carry' || m.act === 'rest'))
        consider({ kind: 'help', id: m.id, label: `Lend ${m.name} a shoulder`, sub: 'Share the weight' }, m.x, m.z, T.helpReachM, 0.6);
    }
    if (this.helping) return { kind: 'unhelp', label: 'Let go', x: p.x, z: p.z, d: 0 };
    return best;
  }

  interact(a) {
    const f = (this.focus = this.findFocus());
    if (!f) {
      if (a === 'work') this.emit('whiff');
      else this.refuse('');
      return;
    }
    if (f.blocked) return this.refuse(f.kind === 'lump' ? 'Spoken for. Their claim lapses soon.' : f.kind === 'scale' ? 'Nothing on your back to weigh.' : f.kind === 'face' ? 'Worked out. The seam needs a while.' : f.kind === 'stone' ? 'The edge is keen enough.' : 'Canteen is full.');
    switch (f.kind) {
      case 'face': return this.enterFace(f.id);
      case 'lump':
        if (this.dropped) return this.refuse('Your frame is back where you left it.');
        if (this.pendingTake) return;
        return this.startTask('heave', (T.heaveBaseSec + lumpKg(f.code) * T.heavePerKgSec), f, a);
      case 'frame': return this.startTask('shoulder', T.shoulderSec * (0.6 + this.load.kg / 50), f, a);
      case 'scale':
        this.docket ||= { lines: [], kg: 0, base: 0, prem: premium(this.load), count: this.load.count, mark: grade(this.load).mark, idle: 0 };
        return this.startTask('unload', this.unloadDur(), f, a);
      case 'stone': return this.startTask('sharpen', T.sharpenSec, f, a);
      case 'water':
        this.brews = kit(this.save, 'flask').brews;
        return this.emit('fill');
      case 'store': this.setMode('shop'); return this.emit('shop');
      case 'board': this.setMode('board'); return this.emit('board');
      case 'cage': return this.emit('clockoff');
      case 'helpup': return this.startTask('helpup', T.helpUpSec, f, a);
      case 'help': this.helping = f.id; return this.emit('help', { id: f.id });
      case 'unhelp': this.helping = 0; return this.emit('unhelp');
    }
  }
  alternate() {
    const f = this.findFocus();
    if (!f || f.kind !== 'lump' || !f.alt) return this.refuse(f && f.kind === 'lump' ? 'Too small to split.' : '');
    if (decode(f.code).dirt) this.startTask('knap', T.knapSec, f, 'alt');
    else this.startTask('split', T.splitSec, f, 'alt');
  }
  toggleFrame() {
    if (this.dropped) {
      if (Math.hypot(this.dropped.x - this.p.x, this.dropped.z - this.p.z) < T.pickReachM + 0.3)
        return this.startTask('shoulder', T.shoulderSec * (0.6 + this.load.kg / 50), { ...this.dropped }, 'frame', true);
      return this.refuse('Your frame is not here.');
    }
    this.startTask('setdown', T.setDownSec, { x: this.p.x, z: this.p.z }, 'frame', true);
  }
  drink() {
    if (this.brews <= 0) return this.refuse('Canteen’s dry. Fill it at the water butt.');
    if (this.p.wind > 92 && this.teaT <= 0) return this.refuse('Save it. You’re fresh enough.');
    this.startTask('drink', T.drinkSec, { x: this.p.x, z: this.p.z }, 'tea', true);
  }
  unloadDur() {
    const it = this.topItem();
    return it ? T.unloadBaseSec + lumpKg(it.code) * T.unloadPerKgSec : 0.1;
  }
  topItem() {
    let top = null;
    for (const it of this.pack.items) if (!top || it.y < top.y) top = it;
    return top;
  }
  startTask(kind, dur, f, key, auto = false) {
    // Under the accelerated test pace a single press carries the job through.
    this.task = { kind, t: 0, dur: dur / PACE.work, f, key, held: true, auto: auto || this.assist.autoHold || PACE.work > 1, beat: 0, grace: 0, owed: T.tapCreditSec * 0.5, carry: this.moving };
    this.helping = kind === 'helpup' ? 0 : this.helping;
    this.setMode('task');
    this.emit('task', { kind });
  }

  nudge() {
    const k = this.task;
    if (k.auto) return;
    k.owed = Math.min(k.owed + T.tapCreditSec, T.tapCreditSec * 2);
    k.grace = T.tapGraceSec;
  }
  stepTask(inp, dt) {
    const k = this.task, p = this.p;
    // A direction still held from walking up doesn't count as walking away.
    if (k.carry && Math.hypot(inp.mx || 0, inp.mz || 0) < 0.3) k.carry = false;
    const away = k.carry ? 0 : Math.hypot(inp.mx || 0, inp.mz || 0);
    const down = !!(k.auto || inp[k.key] || (k.key !== 'alt' && (inp.work || inp.use)));
    // Credit from a tap is paid out quickly; while the button stays down it is simply absorbed.
    let extra = 0;
    if (k.owed > 0) { extra = Math.min(k.owed, dt * 3); k.owed -= extra; if (down) extra *= 0.5; }
    const held = down || extra > 0;
    k.t += extra;
    if (down) k.grace = Math.max(k.grace, k.t < 0.25 ? T.tapGraceSec : 0.15); else k.grace -= dt;
    k.held = held;
    if (k.f && (k.f.x !== p.x || k.f.z !== p.z) && k.kind !== 'setdown' && k.kind !== 'drink') {
      const tx = k.kind === 'unload' ? M.STATIONS.scale.x + 1.6 : k.kind === 'sharpen' ? M.STATIONS.stone.x : k.f.x;
      const tz = k.kind === 'unload' ? M.STATIONS.scale.z : k.kind === 'sharpen' ? M.STATIONS.stone.z : k.f.z;
      if (Math.hypot(tx - p.x, tz - p.z) > 0.2) p.yaw += wrap(yawTo(tx - p.x, tz - p.z) - p.yaw) * damp(8, dt);
    }
    // Targets can vanish under you.
    if ((k.kind === 'heave' || k.kind === 'split' || k.kind === 'knap') && !this.world.drops.some((d) => d[0] === k.f.id)) return this.endTask();
    if (k.kind === 'helpup' && !this.mates.some((m) => m.id === k.f.id && m.act === 'fall')) return this.endTask();
    if (held) {
      const rate = p.winded ? 0.6 : 1;
      k.t += dt * rate;
      k.beat -= dt;
      if (k.beat <= 0) { k.beat = k.kind === 'sharpen' ? 0.5 : k.kind === 'split' || k.kind === 'knap' ? 0.55 : 0.7; this.emit('effort', { kind: k.kind, x: k.f.x, z: k.f.z }); }
    } else if (away > 0.5) return this.endTask();
    else if (k.grace > 0 && k.t > 0) { /* a tapped job waits a moment for the next tap */ }
    else {
      k.t -= dt * T.heaveDecay;
      if (k.kind === 'unload' || k.t <= 0) return this.endTask();
    }
    if (k.auto && away > 0.6 && k.t > 0.1 && k.kind !== 'drink') return this.endTask();
    if (k.t < k.dur) return;
    switch (k.kind) {
      case 'heave': {
        this.spend(lumpKg(k.f.code) * T.heaveWindPerKg);
        const n = this.op([P.OP.take, k.f.id, 0]);
        this.endTask();
        if (this.submit) { if (n) this.pendingTake = { n, t: this.time }; }
        else {
          const me = this.world.seats.find((m) => m.id === this.seat);
          const got = me.got.find((g) => g[0] === n);
          if (got) this.receive(got[1]);
        }
        return;
      }
      case 'split': case 'knap':
        this.op([P.OP[k.kind], k.f.id, 0]);
        this.spend(6);
        this.emit(k.kind, { x: k.f.x, z: k.f.z });
        return this.endTask();
      case 'shoulder':
        this.dropped = null; this.p.lean = this.p.leanV = 0; this.p.mercy = 1.5;
        this.emit('shoulder', { kg: this.load.kg });
        return this.endTask();
      case 'setdown': {
        const [fx, fz] = fwd(p.yaw);
        const at = M.collide({ x: p.x - fx * 0.5, z: p.z - fz * 0.5 }, 0.3);
        this.dropped = { x: at.x, z: at.z, yaw: p.yaw };
        p.lean = p.leanV = 0;
        this.emit('setdown', { kg: this.load.kg });
        return this.endTask();
      }
      case 'drink':
        this.brews--;
        p.wind = Math.min(T.windMax, p.wind + T.teaWind);
        p.winded = false;
        this.teaT = T.teaRegenSec;
        this.emit('drank');
        return this.endTask();
      case 'sharpen':
        this.edge = 1;
        this.emit('sharpened');
        return this.endTask();
      case 'helpup':
        this.emit('helpup', { id: k.f.id });
        return this.endTask();
      case 'unload': {
        const it = this.topItem();
        if (it) {
          remove(this.pack, it.id);
          this.refresh();
          const kg = lumpKg(it.code), v = lumpValue(it.code);
          this.docket.lines.push({ code: it.code, kg, v });
          this.docket.kg += kg; this.docket.base += v;
          this.op([P.OP.weigh, it.code, 0]);
          this.emit('unload', { code: it.code, kg });
          this.observe();
        }
        if (this.pack.items.length) { k.t = 0; k.dur = this.unloadDur() / PACE.work; k.owed = 0; return; }
        this.endTask();
        this.settle();
        return;
      }
    }
  }
  endTask() {
    this.task = null;
    if (this.mode === 'task') this.setMode('walk');
  }
  settle() {
    const d = this.docket;
    if (!d) return;
    this.docket = null;
    if (!d.lines.length) return;
    const whole = d.lines.length === d.count;
    const bonus = whole ? Math.round(d.base * d.prem) : 0;
    // The Company's deductions. Itemised, never waived, mostly waived.
    const levy = d.base >= 20 ? Math.max(1, Math.round(d.base * 0.04)) : 0;
    const pay = Math.max(1, d.base + bonus - levy);
    const before = this.rank;
    this.kgFrac += d.kg;
    const whole_kg = Math.floor(this.kgFrac + 1e-6);
    this.kgFrac -= whole_kg;
    this.save.kg = cap('kg', this.save.kg + whole_kg);
    this.save.loads = cap('loads', this.save.loads + 1);
    this.save.lumps = cap('lumps', this.save.lumps + d.lines.length);
    const tenths = Math.round(d.kg * 10);
    const record = tenths > this.save.best;
    if (record) this.save.best = cap('best', tenths);
    this.stats.kg += d.kg; this.stats.loads++; this.stats.lumps += d.lines.length;
    this.stats.best = Math.max(this.stats.best, tenths);
    this.earn(pay);
    this.brews = kit(this.save, 'flask').brews;
    this.emit('paid', { ...d, bonus, levy, pay, whole, record, prem: whole ? d.prem : 0 });
    if (this.rank > before) this.emit('promoted', { rank: this.rank, ...RANKS[this.rank] });
  }

  // ------------------------------------------------------------ the frame
  receive(code) {
    this.loose.push(code);
    this.emit('heaved', { code });
    if (this.mode === 'walk' || this.mode === 'task') this.openPack();
  }
  openPack() {
    if (this.dropped && Math.hypot(this.dropped.x - this.p.x, this.dropped.z - this.p.z) > 2.2) return this.refuse('Your frame is back where you left it.');
    if (this.docket) this.settle();
    this.helping = 0;
    this.p.vx = this.p.vz = 0;
    this.setMode('pack');
    this.emit('pack');
  }
  stow(i, o, x, y) {
    const code = this.loose[i];
    if (code === undefined) return null;
    const before = this.load.courses.length;
    const it = place(this.pack, code, o, x, y);
    if (!it) return null;
    this.loose.splice(i, 1);
    this.stowed(it, before);
    return it;
  }
  move(id, o, x, y) {
    const it = this.pack.items.find((k) => k.id === id);
    if (!it) return null;
    const before = this.load.courses.length;
    if (!place(this.pack, it.code, o, x, y, id)) return null;
    this.stowed(it, before);
    return it;
  }
  stowed(it, before) {
    this.refresh();
    this.emit('stow', { code: it.code, course: this.load.courses.length > before, full: this.load.fill > 0.999 });
  }
  unstow(id) {
    const it = remove(this.pack, id);
    if (it) { this.loose.push(it.code); this.refresh(); this.emit('unstow', { code: it.code }); }
    return it;
  }
  autoStow() {
    let n = 0;
    for (let i = 0; i < this.loose.length;) {
      const s = findSpot(this.pack, decode(this.loose[i]).shape);
      if (s && this.stow(i, s.o, s.x, s.y)) n++; else i++;
    }
    return n;
  }
  discard(i, gift = false) {
    const code = this.loose[i];
    if (code === undefined) return;
    this.loose.splice(i, 1);
    const [fx, fz] = fwd(this.p.yaw);
    const at = M.collide({ x: this.p.x + fx * 0.7, z: this.p.z + fz * 0.7 }, 0.25);
    this.op([gift ? P.OP.give : P.OP.drop, code, P.packOffset(at.x - this.p.x, at.z - this.p.z)]);
    this.emit('discard', { code, gift });
  }
  closePack() {
    if (this.mode !== 'pack') return;
    while (this.loose.length) this.discard(0);
    this.setMode('walk');
    this.p.lean *= 0.3; this.p.leanV = 0;
    this.p.mercy = Math.max(this.p.mercy, 1.5);
    this.emit('packed', { kg: this.load.kg });
  }
  closeMenu() {
    if (this.mode === 'shop' || this.mode === 'board') this.setMode('walk');
  }
  purchase(id) {
    if (!buy(this.save, id)) { this.refuse(this.save[id] >= KIT[id].levels.length - 1 ? 'The finest the Company sells.' : 'Not enough scrip.'); return false; }
    if (id === 'frame') {
      const { pack, left } = reframe(this.pack, this.save.frame);
      this.pack = pack; this.loose.push(...left); this.refresh();
    }
    if (id === 'flask') this.brews = kit(this.save, 'flask').brews;
    if (id === 'pick') this.edge = 1;
    this.dirty = true;
    this.emit('bought', { id, level: this.save[id] });
    return true;
  }

  // ------------------------------------------------------------ hewing
  enterFace(id) {
    const f = M.FACES[id];
    this.helping = 0;
    this.hew = { face: id, slot: -1, phase: 'ready', t: 0, charge: 0, u: 0, v: 1.2, streak: 0, hits: 0, wrench: 0, side: 0, lever: 0, stop: 0, after: 0, gen: 0, power: 0, quality: '', carry: this.moving };
    const across = (this.p.x - f.x) * f.rx + (this.p.z - f.z) * f.rz;
    let best = -1, bd = 1e9;
    for (const s of M.SLOTS) if (s.face === id && this.world.slots[s.id][1] > 0) {
      const d = Math.abs(s.u - across) - (this.world.slots[s.id][1] < P.slotWork(s.id, this.world.slots[s.id][0]) ? 0.5 : 0);
      if (d < bd) { bd = d; best = s.id; }
    }
    this.setMode('hew');
    this.target(best);
    this.emit('squareup', { face: id });
  }
  leaveFace() {
    if (this.mode !== 'hew') return;
    this.hew = null; this.buffer = null;
    this.setMode('walk');
    this.emit('stepback');
  }
  target(slot) {
    const h = this.hew;
    if (slot < 0) return;
    h.slot = slot;
    h.gen = this.world.slots[slot][2];
    const c = this.cleat(slot);
    h.u = c.u; h.v = c.v;
    h.aimU = c.u; h.aimV = c.v;
  }
  cycleSlot(dir) {
    const h = this.hew;
    if (h.phase !== 'ready') return;
    const ids = M.SLOTS.filter((s) => s.face === h.face && this.world.slots[s.id][1] > 0).map((s) => s.id);
    if (!ids.length) return;
    const i = ids.indexOf(h.slot);
    this.target(ids[(i + dir + ids.length) % ids.length]);
    this.emit('retarget');
  }
  cleat(slot) {
    const sl = this.world.slots[slot];
    const b = berth(slot, sl[0]);
    const total = P.slotWork(slot, sl[0]);
    const stage = Math.floor(((total - sl[1]) / total) * 6);
    const r = rng(hash(this.world.seed, slot, sl[2], stage));
    const c = b.cells[Math.floor(r() * b.cells.length)];
    return { u: c.u + (r() - 0.5) * b.k * 0.4, v: c.v + (r() - 0.5) * b.k * 0.4, stage };
  }
  get cleatR() { return T.cleatRadiusM * (1 + 0.18 * this.save.lamp); }
  slotUnder(u, v, slack = 0.12) {
    let best = -1, bd = slack;
    for (const s of M.SLOTS) {
      if (s.face !== this.hew.face || this.world.slots[s.id][1] <= 0) continue;
      const b = berth(s.id, this.world.slots[s.id][0]);
      for (const c of b.cells) {
        const d = Math.hypot(Math.max(0, Math.abs(u - c.u) - b.k / 2), Math.max(0, Math.abs(v - c.v) - b.k / 2));
        if (d < bd || (d === 0 && best < 0)) { bd = d; best = s.id; if (d === 0) return s.id; }
      }
    }
    return best;
  }
  aimAt(u, v) {
    const h = this.hew;
    if (!h) return;
    const f = M.FACES[h.face];
    h.aimU = clamp(u, -1.9, 1.9);
    h.aimV = clamp(v, 0.25, f.h - 0.1);
  }
  aimBy(du, dv) { if (this.hew) this.aimAt(this.hew.aimU + du, this.hew.aimV + dv); }

  hewPress() {
    const h = this.hew;
    if (h.phase === 'ready') return this.startLift();
    if (h.phase === 'lodged') return this.wrench(h.side ? -h.side : 1);
    if (h.phase === 'hang') { h.owed = Math.min((h.owed || 0) + T.tapCreditSec, T.tapCreditSec * 2); return; }
    if (F.swingBuffer) this.buffer = { t: this.time };
  }
  startLift() {
    const h = this.hew;
    this.buffer = null;
    const under = this.slotUnder(h.u, h.v);
    if (under >= 0) { h.slot = under; h.gen = this.world.slots[under][2]; }
    if (h.slot >= 0 && under >= 0 && this.world.slots[h.slot][1] <= 1) {
      h.phase = 'hang'; h.t = 0; h.lever = 0;
      this.emit('hang', { slot: h.slot });
      return;
    }
    if (this.p.winded && this.p.wind < T.windedUntil * 0.6) {
      this.refuse('Blown. Get your breath back.');
      return;
    }
    h.phase = 'lift'; h.t = 0; h.charge = 0; h.over = 0;
    this.emit('lift');
  }
  wrench(side) {
    const h = this.hew;
    if (h.t < T.wrenchSec * 0.6) return false;
    h.t = 0; h.side = side; h.wrench--;
    this.spend(1.5);
    this.emit('wrench', { left: h.wrench, side });
    if (h.wrench <= 0) { h.phase = 'recover'; h.t = 0; h.rec = 0.3; this.emit('freed'); }
    return true;
  }
  release() {
    const h = this.hew, c = h.charge;
    let q, dmg;
    if (h.over > T.overholdSec * 0.55) { q = 'strained'; dmg = T.dmgOverhold; }
    else if (c >= T.perfectFrom && c <= T.perfectTo) { q = 'perfect'; dmg = T.dmgPerfect; }
    else if (c >= T.cleanFrom && c <= T.cleanTo) { q = 'clean'; dmg = T.dmgClean; }
    else if (c > T.cleanTo || c >= 0.4) { q = 'fair'; dmg = T.dmgGood; }
    else { q = 'weak'; dmg = T.dmgWeak * (0.5 + c * 1.5); }
    h.quality = q; h.power = dmg; h.phase = 'down'; h.t = 0; h.from = c;
    this.spend(q === 'weak' ? T.swingWind * 0.5 : q === 'perfect' || q === 'clean' ? T.swingWind : T.heavySwingWind);
    this.emit('swing', { q });
  }
  impact() {
    const h = this.hew, pk = kit(this.save, 'pick');
    const slot = this.slotUnder(h.u, h.v);
    const f = M.FACES[h.face];
    const at = { x: f.x + f.rx * h.u + f.nx * 0.08, y: f.y + h.v, z: f.z + f.rz * h.u + f.nz * 0.08, nx: f.nx, nz: f.nz };
    this.stats.swings++;
    this.save.swings = cap('swings', this.save.swings + 1);
    h.phase = 'recover'; h.t = 0; h.rec = T.recoverSec;
    if (F.dulling) this.edge = Math.max(0, this.edge - (T.edgeLossPerHit / 100) * pk.wear * (slot < 0 ? 3 : 1));
    if (slot < 0) {
      h.streak = 0; h.rec = T.glanceRecoverSec; h.stop = F.hitStop ? 0.04 : 0;
      this.emit('glance', at);
      return;
    }
    h.slot = slot;
    const sl = this.world.slots[slot];
    h.gen = sl[2];
    const c = this.cleat(slot);
    const onCleat = F.cleat && Math.hypot(c.u - h.u, c.v - h.v) <= this.cleatR;
    const good = h.quality === 'clean' || h.quality === 'perfect';
    if (good) { h.streak = Math.min(T.streakMax, h.streak + 1); this.stats.clean++; } else h.streak = 0;
    if (h.quality === 'perfect') this.stats.perfect++;
    const edgeK = mix(T.edgeMin, 1, this.edge);
    let dmg = h.power * pk.power * edgeK * (onCleat ? T.cleatMult : 1) * (F.streak ? 1 + T.streakStep * Math.max(0, h.streak - 1) : 1);
    if (this.p.winded) dmg *= 0.6;
    dmg = clamp(Math.round(PACE.work > 1 ? Math.max(dmg, T.dmgClean) * PACE.work : dmg), 1, P.PIT.maxHit);
    const total = P.slotWork(slot, sl[0]);
    h.stop = F.hitStop ? (good ? T.hitStopCleanMs : T.hitStopMs) / 1000 : 0;
    h.hits++;
    if (h.tallyFor !== slot) { h.tallyFor = slot; h.tally = 0; }
    h.tally++;
    const finishing = dmg >= sl[1] - 1;
    if (finishing) dmg = sl[1] - 1;
    if (dmg > 0) this.op([P.OP.hit, slot, dmg]);
    const left = this.world.slots[slot][1];
    this.emit('hit', { ...at, slot, q: h.quality, cleat: onCleat, dmg, streak: h.streak, grade: decode(sl[0]).grade, frac: 1 - left / total });
    if (finishing || left <= 1) {
      h.phase = 'hang'; h.t = 0; h.lever = 0; h.stop = F.hitStop ? T.hitStopBreakMs / 1000 : 0;
      this.emit('hang', { slot });
      return;
    }
    const frac = 1 - left / total;
    if (F.lodging && good && frac > T.lodgeAfter && PACE.work === 1) {
      const r = rng(hash(slot, sl[2], this.stats.swings, 9))();
      if (r < T.lodgeChance * (this.save.pick >= 3 ? 0.3 : 1) * (onCleat ? 0.6 : 1.2)) {
        h.phase = 'lodged'; h.wrench = T.wrenches; h.t = -0.15; h.side = 0; h.stick = 0;
        this.emit('lodged', at);
      }
    }
  }

  stepHew(inp, dt) {
    const h = this.hew, p = this.p, f = M.FACES[h.face];
    // Stand off the face, a little to the left of the work.
    const su = clamp((h.slot >= 0 ? M.SLOTS[h.slot].u : h.u) - 0.5, -1.6, 0.5);
    const tx = f.x + f.rx * su + f.nx * 1.2, tz = f.z + f.rz * su + f.nz * 1.2;
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
    const mv = Math.min(d, dt * 1.8);
    if (d > 0.01) { p.x += (dx / d) * mv; p.z += (dz / d) * mv; p.stride += mv / T.strideM; }
    p.speed = d > 0.05 ? 1 : 0;
    p.y = M.floorAt(p.x, p.z);
    const look = yawTo(f.x + f.rx * h.u - p.x, f.z + f.rz * h.u - p.z);
    p.yaw += wrap(look - p.yaw) * damp(7, dt);

    if (h.slot >= 0 && (this.world.slots[h.slot][1] <= 0)) { h.slot = -1; if (h.phase !== 'ready' && h.phase !== 'recover') h.phase = 'ready'; }
    if (h.slot >= 0 && h.gen !== this.world.slots[h.slot][2]) { h.gen = this.world.slots[h.slot][2]; if (h.phase === 'hang' || h.phase === 'lodged') h.phase = 'ready'; }

    if (h.stop > 0) { h.stop -= dt; return; }
    h.t += dt;

    // Aim
    if (h.phase === 'lodged') {
      const side = inp.mx > 0.5 ? 1 : inp.mx < -0.5 ? -1 : 0;
      // A push that comes too soon is kept until it can count.
      if (!side || (side !== h.stick && this.wrench(side))) h.stick = side;
    } else if (h.phase !== 'hang') {
      if (h.carry && Math.hypot(inp.mx || 0, inp.mz || 0) < 0.3) h.carry = false;
      const ax = h.carry ? 0 : inp.mx || 0, ay = h.carry ? 0 : inp.mz || 0;
      if (ax || ay) { this.aimBy(ax * T.aimMps * dt, ay * T.aimMps * dt); h.manual = true; }
      else if (inp.assistAim && h.slot >= 0 && h.phase === 'ready') {
        const c = this.cleat(h.slot);
        if (Math.hypot(c.u - h.aimU, c.v - h.aimV) < 0.3) { h.aimU = mix(h.aimU, c.u, damp(3, dt)); h.aimV = mix(h.aimV, c.v, damp(3, dt)); }
      }
    }
    if (h.phase !== 'down') {
      const k = damp(22, dt);
      h.u = mix(h.u, h.aimU, k); h.v = mix(h.v, h.aimV, k);
    }

    switch (h.phase) {
      case 'ready': {
        if (h.after > 0) {
          h.after -= dt;
          if (h.after <= 0) {
            // Step back to the lump you just won, or move along the face.
            const mineNear = this.world.drops.some((dr) => dr[4] === this.seat && Math.hypot(dr[2] / 100 - p.x, dr[3] / 100 - p.z) < 2.6);
            if (mineNear || !P.faceOpen(this.world, h.face)) return this.leaveFace();
          }
        }
        if (h.slot < 0 && h.after <= 0) {
          if (!P.faceOpen(this.world, h.face)) return this.leaveFace();
          this.cycleSlot(1);
        }
        const under = this.slotUnder(h.u, h.v, 0.05);
        if (under >= 0 && under !== h.slot) { h.slot = under; h.gen = this.world.slots[under][2]; }
        if (this.buffer) {
          const live = (this.time - this.buffer.t) * 1000 <= T.swingBufferMs;
          this.buffer = null;
          if (live) this.startLift();
        }
        if (h.phase === 'ready' && this.assist.autoSwing && inp.work && h.slot >= 0 && !p.winded) this.startLift();
        break;
      }
      case 'lift': {
        const lift = (T.liftSec * kit(this.save, 'pick').lift * (p.winded ? 1.4 : 1)) / Math.sqrt(PACE.work);
        h.charge = Math.min(1, h.t / lift);
        if (h.charge >= 1) { h.over += dt; this.spend(T.overholdWindPerSec * dt); }
        const auto = this.assist.autoSwing;
        if (auto ? h.charge >= (T.cleanFrom + T.cleanTo) / 2 - 0.06 : (!inp.work && h.charge >= T.minCharge) || h.over >= T.overholdSec) this.release();
        break;
      }
      case 'down':
        if (h.t >= T.downswingSec) this.impact();
        break;
      case 'recover':
        if (h.t >= h.rec / Math.sqrt(PACE.work)) { h.phase = 'ready'; h.t = 0; h.charge = 0; }
        break;
      case 'lodged':
        if (this.assist.autoSwing && h.t > 0.35) this.wrench(h.side ? -h.side : 1);
        break;
      case 'hang': {
        // Taps shove the lever too, as they do any held job.
        const shove = Math.min(h.owed || 0, dt * 3);
        h.owed = (h.owed || 0) - shove;
        const on = inp.work || shove > 0 || this.assist.autoHold || PACE.work > 1;
        if (on) {
          const before = h.lever;
          h.lever += ((dt + shove * (inp.work ? 0.5 : 0)) * PACE.work) / T.leverSec;
          if (Math.floor(before * 4) !== Math.floor(h.lever * 4)) this.emit('creak', { slot: h.slot, k: h.lever });
          this.spend(3 * dt);
        } else h.lever = Math.max(0, h.lever - dt * 0.5);
        if (h.lever >= 1 && !h.sent) {
          const left = this.world.slots[h.slot][1];
          if (left > 0) this.op([P.OP.hit, h.slot, Math.min(P.PIT.maxHit, left)]);
          if (this.world.slots[h.slot][1] > 1 && !this.submit) { h.phase = 'ready'; break; }
          h.sent = this.submit ? 0.001 : 0;
          this.observe();
        } else if (h.sent) {
          h.sent += dt;
          if (h.sent > 1.5) { h.sent = 0; h.lever = 0.6; if (this.world.slots[h.slot][1] > P.PIT.maxHit) h.phase = 'ready'; }
        }
        break;
      }
    }
    if (this.hew && h.phase !== 'hang') { h.sent = 0; h.owed = 0; }
  }

  // ------------------------------------------------------------ body
  spend(n) {
    const p = this.p;
    p.wind = Math.max(0, p.wind - n);
    p.calm = 0;
    if (p.wind <= 0 && !p.winded) { p.winded = true; this.emit('winded'); }
  }

  // Share of walking pace left under a given load.
  paceFor(kg) {
    const over = Math.max(0, kg - T.freeLoadKg) / Math.max(1, this.comfort - T.freeLoadKg);
    return 1 - (over <= 1 ? over * T.speedLossAtComfort : mix(T.speedLossAtComfort, T.speedLossMax, clamp((over - 1) / (T.overloadRatio - 1 + 0.2))));
  }
  speedCap() {
    const p = this.p, r = this.ratio, boots = kit(this.save, 'boots');
    let v = T.walkMps * boots.speed * this.paceFor(this.carried);
    const lr = clamp(r, 0, 1.5);
    if (p.slope > 0) v /= 1 + p.slope * (T.uphillPenalty + T.uphillLoadedPenalty * lr) * (this.works >= 2 ? 0.85 : 1);
    else v *= 1 + Math.min(0.12, -p.slope * T.downhillGain * 2);
    const S = M.SURF;
    const mudK = boots.mud;
    if (p.surf === S.mud) v *= mix(mix(T.mudSpeed, T.mudLoadedSpeed, clamp(lr)), 0.9, mudK);
    else if (p.surf === S.water) v *= mix(T.waterSpeed, 0.92, mudK);
    else if (p.surf === S.rubble) v *= mix(T.rubbleSpeed, 0.95, mudK);
    else if (p.surf === S.plank) v *= T.plankSpeed;
    else if (p.surf === S.steps) v *= p.slope > 0 ? 0.85 : 0.95;
    v *= mix(1, T.stoopSpeed, p.stoop);
    if (p.winded) v *= T.windedSpeed;
    if (p.steady) v *= T.steadySpeed;
    else if (p.bracing) v *= 0.85;
    if (this.helpedBy) v *= 1.25;
    if (Math.abs(p.lean) > T.warnLean) v *= 0.7;
    return Math.max(T.minSpeedMps, v) * PACE.move;
  }

  stepWalk(inp, dt) {
    const p = this.p;
    let mx = inp.mx || 0, mz = inp.mz || 0;
    const mag = Math.min(1, Math.hypot(mx, mz));
    const cy = inp.camYaw ?? p.yaw;
    const [fx, fz] = fwd(cy);
    // camera right = (cos, -sin)
    let wx = fx * mz + Math.cos(cy) * mx, wz = fz * mz - Math.sin(cy) * mx;
    const wl = Math.hypot(wx, wz);
    if (wl > 1e-4) { wx /= wl; wz /= wl; }

    // Lending a shoulder: walk with your mate.
    if (this.helping) {
      const m = this.mates.find((k) => k.id === this.helping);
      if (!m || m.kg < 1 || Math.hypot(m.x - p.x, m.z - p.z) > 4.5) { this.helping = 0; this.emit('unhelp'); }
      else {
        const [mfx, mfz] = fwd(m.yaw);
        const side = (p.x - m.x) * -mfz + (p.z - m.z) * mfx > 0 ? 1 : -1;
        const gx = m.x - mfz * 0.75 * side - mfx * 0.2, gz = m.z + mfx * 0.75 * side - mfz * 0.2;
        const d = Math.hypot(gx - p.x, gz - p.z);
        if (mag < 0.3 || d > 1.2) {
          const sp = Math.min(2.6 * PACE.move, d * 3);
          if (d > 0.05) { p.vx = ((gx - p.x) / d) * sp; p.vz = ((gz - p.z) / d) * sp; } else p.vx = p.vz = 0;
          this.translate(dt);
          p.yaw += wrap(m.yaw - p.yaw) * damp(6, dt);
          this.helpT = (this.helpT || 0) + (p.speed > 0.2 ? dt : 0);
          if (this.helpT > 10) { this.helpT = 0; this.earn(3); this.emit('share', { scrip: 3, why: 'shoulder' }); }
          return;
        }
      }
    }

    const r = this.ratio, lr = clamp(r);
    p.steady = !!inp.steady && this.carried > 0;
    p.bracing = this.carried > 0 ? (inp.braceR ? 1 : 0) - (inp.braceL ? 1 : 0) : 0;
    if (inp.braceL && inp.braceR && this.carried > 0) { p.steady = true; p.bracing = 0; }

    // Ground ahead
    const dirx = wl > 1e-4 ? wx : fwd(p.yaw)[0], dirz = wl > 1e-4 ? wz : fwd(p.yaw)[1];
    const ahead = M.floorAt(p.x + dirx * 0.5, p.z + dirz * 0.5), behind = M.floorAt(p.x - dirx * 0.5, p.z - dirz * 0.5);
    p.slope = mix(p.slope, clamp(ahead - behind, -0.5, 0.5), damp(8, dt));

    // Haulage rope on the Ladder.
    const road = M.roadAt(p.x, p.z);
    this.riding = this.works >= 3 && road && road.surf === M.SURF.steps && mag > 0.3 && (wx * road.ux + wz * road.uz) < -0.5;
    let capV = this.speedCap();
    if (this.riding) { capV = 1.9 * PACE.move; wx = mix(wx, -road.ux, 0.6); wz = mix(wz, -road.uz, 0.6); const l = Math.hypot(wx, wz); wx /= l; wz /= l; }

    const tvx = wx * capV * mag, tvz = wz * capV * mag;
    const speeding = mag > 0.05 && Math.hypot(tvx, tvz) >= p.speed * 0.9;
    const tau = speeding ? mix(T.startSec, T.loadedStartSec, lr) : mix(T.stopSec, T.loadedStopSec, lr);
    const acc = (Math.max(capV, 1) / tau) * dt * (p.surf === M.SURF.mud ? 0.7 : 1);
    const ex = tvx - p.vx, ez = tvz - p.vz, el = Math.hypot(ex, ez);
    if (el <= acc) { p.vx = tvx; p.vz = tvz; } else { p.vx += (ex / el) * acc; p.vz += (ez / el) * acc; }

    const yaw0 = p.yaw;
    if (mag > 0.05) {
      const want = yawTo(wx, wz), rate = mix(T.turnRadPerSec, T.loadedTurnRadPerSec, lr) * (p.steady ? 0.6 : 1);
      p.yaw = wrap(p.yaw + clamp(wrap(want - p.yaw), -rate * dt, rate * dt));
    }
    const turn = wrap(p.yaw - yaw0) / dt;
    const moved = this.translate(dt);

    // Wind
    this.helpedBy = null;
    if (this.carried > 0) for (const m of this.mates) if (m.helping === this.seat && Math.hypot(m.x - p.x, m.z - p.z) < 3) { this.helpedBy = m; break; }
    let drain = 0;
    if (p.speed > 0.15 && !this.riding) {
      const over = Math.max(0, r - 0.25);
      drain = T.haulDrainPerSec * over * over * 1.3 + Math.max(0, p.slope) * T.haulUphillDrain * (0.25 + r);
      if (p.surf === M.SURF.mud) drain = drain * T.mudDrain + 0.4;
      if (p.surf === M.SURF.water) drain += 0.3;
      drain += p.stoop * T.stoopDrain * (0.4 + r);
      if (this.helpedBy) drain *= 1 - T.shoulderRelief;
      if (this.works >= 2) drain *= 0.85;
    }
    if ((p.steady && p.speed > 0.15) || (p.bracing && Math.abs(p.lean) > 0.3)) drain += T.braceDrainPerSec * (p.steady ? 1 : 0.5);
    p.effort = mix(p.effort, clamp(drain / 8 + (this.carried > 5 ? 0.15 : 0)), damp(3, dt));
    if (drain > 0.4) this.spend(drain * dt * (this.assist.steady ? 0.6 : 1));

    this.balance(dt, moved, turn, inp);
  }

  translate(dt) {
    const p = this.p, x0 = p.x, z0 = p.z;
    p.x += p.vx * dt; p.z += p.vz * dt;
    M.collide(p, T.bodyRadiusM);
    for (const g of M.GATES) {
      if (this.rank >= M.DISTRICTS[g.district].rank) continue;
      const along = (p.x - g.x) * g.ux + (p.z - g.z) * g.uz, across = Math.abs((p.x - g.x) * -g.uz + (p.z - g.z) * g.ux);
      if (across < g.w + 1 && along > -0.45 && along < 1.5) {
        p.x -= g.ux * (along + 0.45); p.z -= g.uz * (along + 0.45);
        if (this.time - (this.gateAt ?? -9) > 4) {
          this.gateAt = this.time;
          const need = RANKS[M.DISTRICTS[g.district].rank];
          this.emit('gate', { text: `${M.DISTRICTS[g.district].name}: ${need.name}s only. Carry ${need.kg - this.save.kg} kg more.` });
        }
      }
    }
    const moved = Math.hypot(p.x - x0, p.z - z0);
    p.speed = moved / dt;
    if (p.speed < Math.hypot(p.vx, p.vz) * 0.5) { p.vx = (p.x - x0) / dt; p.vz = (p.z - z0) / dt; }
    p.y = M.floorAt(p.x, p.z);
    this.stats.walked += moved;
    const strideM = mix(T.strideM, T.loadedStrideM, clamp(this.ratio));
    const before = Math.floor(p.stride);
    p.stride += moved / strideM;
    if (Math.floor(p.stride) !== before) this.emit('step', { surf: p.surf, kg: this.carried, x: p.x, z: p.z, foot: before & 1 });
    return moved;
  }

  get stability() {
    // Multiplier on everything that tips you. Lower is steadier.
    const a = this.load;
    let s = kit(this.save, 'harness').steady;
    s *= 1 - Math.min(0.2, a.courses.length * T.courseStability);
    s *= 1 - T.snugStability * clamp((a.snug - 0.5) / 0.5);
    s = Math.max(T.stabilityFloor, s);
    if (this.helpedBy) s *= 1 - T.shoulderSteady;
    if (this.assist.steady) s *= 0.35;
    return s;
  }

  balance(dt, moved, turn, inp) {
    const p = this.p, r = this.ratio;
    p.mercy -= dt;
    const live = F.balance && r > T.balanceFromRatio && !this.riding;
    if (!live) {
      p.lean = approach(p.lean, 0, dt * 1.5); p.leanV = 0; p.tip = 0;
      return;
    }
    const a = this.load, st = this.stability;
    const sev = clamp((r - T.balanceFromRatio) / 0.75, 0, 1.4) * st * (this.save.loads < 1 ? 0.6 : 1);
    const walking = clamp(p.speed / 0.8);
    // Footfalls on bad ground.
    p.sinceKick += moved;
    const S = M.SURF, boots = kit(this.save, 'boots');
    let kick = 0, every = T.kickEveryM;
    if (p.surf === S.rubble) kick = T.kickRubble;
    else if (p.surf === S.rail) { kick = T.kickSleeper; every *= 1.6; }
    else if (p.surf === S.mud) { kick = T.kickMud; every *= 1.3; }
    else if (p.surf === S.steps) { kick = T.kickSleeper; every *= 1.2; }
    else if (p.surf === S.rock || p.surf === S.water) { kick = T.kickSleeper * 0.7; every *= 2.4; }
    if (kick && p.sinceKick > every) {
      p.sinceKick = -this.rand() * every * 0.6;
      if (p.mercy <= 0) {
        // Kicks tend to follow the load's own bias, but not always.
        const bias = Math.abs(a.cx) > 0.08 ? Math.sign(a.cx) : 0;
        const side = bias && this.rand() < 0.65 ? bias : this.rand() < 0.5 ? -1 : 1;
        const k = kick * sev * boots.grip * (p.steady ? 0.35 : 1) * 2.2;
        p.leanV += side * k;
        if (k > 0.25) this.emit('lurch', { side, k, surf: p.surf });
      }
    }
    const t = this.time;
    const wander = Math.sin(t * 0.9) * 0.6 + Math.sin(t * 1.7 + 1.3) * 0.4 + Math.sin(p.stride * Math.PI) * 0.5;
    let acc = 0;
    acc += a.cx * T.leanBias * 2.2 * sev * (0.4 + 0.6 * walking);
    acc += wander * T.leanDrift * sev * walking * (0.6 + a.cy);
    acc += turn * T.turnLean * sev * walking; // turning left throws the load right
    // A top-heavy load keeps going once it starts.
    const topple = T.leanInstability * (0.5 + a.cy * T.leanTopHeavy * 1.6) * sev;
    acc += p.lean * topple * 1.6;
    acc -= p.lean * T.leanSelfRight * (1.25 - 0.6 * clamp(sev));
    acc += p.bracing * T.braceAccel * (p.winded ? 0.6 : 1);
    let damping = T.leanDamping * (p.winded ? 0.8 : 1);
    if (p.steady) { damping += T.steadyDamping; acc -= p.lean * 4; }
    if (walking < 0.2) acc -= p.lean * 2;
    p.leanV += acc * dt;
    p.leanV -= p.leanV * Math.min(1, damping * dt);
    p.lean += p.leanV * dt;
    if (p.mercy > 0 && F.mercy) p.lean = clamp(p.lean, -0.8, 0.8);
    const warn = Math.abs(p.lean) > T.warnLean;
    if (warn && !p.warned) this.emit('tipping', { side: Math.sign(p.lean) });
    p.warned = warn;
    if (Math.abs(p.lean) >= 1) this.fall(Math.sign(p.lean));
  }

  fall(side) {
    const p = this.p;
    const S = M.SURF;
    this.lastHurt = p.surf === S.rubble ? 'Loose rubble took your feet.' : p.surf === S.mud ? 'The mud kept a boot.' : p.surf === S.rail ? 'Caught a sleeper.' :
      Math.abs(this.load.cx) > 0.2 ? `The load was packed too far ${this.load.cx < 0 ? 'left' : 'right'}.` : this.load.cy > 0.55 ? 'The load was packed too high.' : this.ratio > 1.1 ? 'More coal than harness.' : 'Over you went.';
    this.setMode('fall');
    this.task = null; this.helping = 0;
    p.vx = p.vz = 0; p.fallSide = side;
    this.stats.falls++;
    this.save.falls = cap('falls', this.save.falls + 1);
    // Topmost lumps go first; full courses hold better.
    const n = clamp(Math.round(this.pack.items.length * 0.4) - (this.load.courses.length >= 3 ? 1 : 0), T.spillMin, T.spillMax);
    const [fx, fz] = fwd(p.yaw);
    // downhill direction
    const gx = M.floorAt(p.x + 0.6, p.z) - M.floorAt(p.x - 0.6, p.z), gz = M.floorAt(p.x, p.z + 0.6) - M.floorAt(p.x, p.z - 0.6);
    const gl = Math.hypot(gx, gz), roll = gl > 0.05 ? Math.min(2.6, 0.8 + gl * 8) : 0.5;
    const spilled = [];
    for (let i = 0; i < n; i++) {
      const it = this.topItem();
      if (!it) break;
      remove(this.pack, it.id);
      const rx = -fz * side, rz = fx * side; // right of forward is (-fz, fx)
      const ox = rx * (0.6 + i * 0.3) - (gl > 0.05 ? (gx / gl) * roll * (0.6 + 0.3 * i) : fx * (i - 1) * 0.6);
      let oz = rz * (0.6 + i * 0.3) - (gl > 0.05 ? (gz / gl) * roll * (0.6 + 0.3 * i) : fz * (i - 1) * 0.6);
      const at = { x: p.x, z: p.z };
      for (let s = 1; s <= 8; s++) { at.x = p.x + (ox * s) / 8; at.z = p.z + (oz * s) / 8; M.collide(at, 0.3); }
      this.op([P.OP.drop, it.code, P.packOffset(at.x - p.x, at.z - p.z)]);
      spilled.push({ code: it.code, x: at.x, z: at.z });
    }
    this.refresh();
    this.emit('fall', { side, spilled, why: this.lastHurt });
  }
  helpedUp() {
    if (this.mode === 'fall' && this.modeT < T.fallSec) { this.modeT = T.fallSec; this.emit('helpedup'); }
  }

  // ------------------------------------------------------------ tick
  step(inp, dt = T.stepSec) {
    this.time += dt;
    this.modeT += dt;
    if (!this.online) {
      this.clock += dt * 1000;
      this.tickAcc = (this.tickAcc || 0) + dt;
      if (this.tickAcc > 0.5) { this.tickAcc = 0; P.tick(this.world, this.clock); }
    }
    const p = this.p;
    this.moving = Math.hypot(inp.mx || 0, inp.mz || 0) > 0.3;
    p.surf = M.surfaceAt(p.x, p.z, this.works);
    const roof = M.roofAt(p.x, p.z);
    p.stoop = approach(p.stoop, roof < T.stoopBelowM + 0.25 ? 1 : 0, dt * 2.5);
    if (this.teaT > 0) this.teaT -= dt;

    switch (this.mode) {
      case 'walk':
        this.stepWalk(inp, dt);
        break;
      case 'hew':
        p.vx = p.vz = 0; p.lean = 0; p.steady = false; p.bracing = 0;
        this.stepHew(inp, dt);
        p.effort = mix(p.effort, 0.6, damp(2, dt));
        break;
      case 'task':
        p.vx = p.vz = 0; p.speed = 0; p.steady = false; p.bracing = 0;
        p.lean = approach(p.lean, 0, dt);
        this.stepTask(inp, dt);
        break;
      case 'fall':
        p.speed = 0; p.steady = false; p.bracing = 0;
        if (this.modeT >= T.fallSec + T.riseSec) {
          p.lean = p.leanV = 0; p.mercy = T.mercySec; p.sinceKick = -2;
          this.setMode('walk');
          this.emit('rose');
        }
        break;
      default:
        p.vx = p.vz = 0; p.speed = 0; p.steady = false; p.bracing = 0;
    }

    // Breath returns.
    p.calm += dt;
    const busy = (this.mode === 'hew' && this.hew.phase !== 'ready' && this.hew.phase !== 'recover') || (this.mode === 'task' && this.task.held);
    if (p.calm > T.windRegenDelaySec && !busy) {
      const still = p.speed < 0.15;
      let reg = still ? T.windRegenPerSec : T.windRegenWalkingPerSec;
      if (still && (this.carried < T.freeLoadKg || this.dropped)) reg = T.windRegenRestPerSec * (this.dropped ? 1.2 : 0.8);
      else if (still) reg *= 1 - 0.5 * clamp(this.ratio);
      if (this.mode === 'hew') reg *= this.hew.phase === 'ready' ? 0.8 : 0.3;
      reg *= kit(this.save, 'flask').lungs * (this.teaT > 0 ? 1.6 : 1) * (PACE.work > 1 ? 4 : 1);
      p.wind = Math.min(T.windMax, p.wind + reg * dt);
    }
    if (p.winded && p.wind >= T.windedUntil) { p.winded = false; this.emit('recovered'); }
    if (this.mode !== 'walk' && this.mode !== 'hew') p.effort = mix(p.effort, this.mode === 'task' ? 0.7 : 0, damp(2, dt));
    p.idle = p.speed < 0.1 && this.mode === 'walk' ? p.idle + dt : 0;
    p.rest = approach(p.rest || 0, this.mode === 'walk' && p.idle > 1.2 && (p.wind < 70 || this.dropped) ? 1 : 0, dt * 1.5);

    if (this.docket && this.mode !== 'task') {
      this.docket.idle += dt;
      if (this.docket.idle > 1.2 || Math.hypot(p.x - M.STATIONS.scale.x, p.z - M.STATIONS.scale.z) > 2.6) this.settle();
    } else if (this.docket) this.docket.idle = 0;

    this.focus = this.mode === 'walk' ? this.findFocus() : null;
    if (!this.online) this.observe();
    if (this.loose.length && this.mode === 'walk') {
      if (this.dropped && Math.hypot(this.dropped.x - p.x, this.dropped.z - p.z) > 2.2) while (this.loose.length) this.discard(0);
      else this.openPack();
    }
  }

  get act() {
    const p = this.p;
    switch (this.mode) {
      case 'hew': return this.hew.phase === 'lift' ? 'lift' : this.hew.phase === 'hang' ? 'lever' : 'hew';
      case 'task': return { heave: 'heave', unload: 'weigh', drink: 'drink', helpup: 'help', split: 'hew', knap: 'heave', sharpen: 'heave' }[this.task.kind] || 'heave';
      case 'pack': return 'pack';
      case 'fall': return 'fall';
      case 'walk':
        if (this.helping) return 'help';
        if (this.riding) return 'ride';
        if (p.speed > 0.15) return this.carried > 8 ? 'carry' : 'walk';
        return p.rest > 0.5 ? 'rest' : 'idle';
      default: return 'idle';
    }
  }
}
