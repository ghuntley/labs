// The mutual-aid rota. Every valet on duty, live or simulated, fills one shared
// meter by finishing tasks, doing odd jobs and assisting colleagues.
import { T } from './tuning.js';
import { MODE, R, OP, NOTE, initial, presence, tick, act, jobReady } from './rules.js';
import { makeActor, EMOTES } from './sim.js';
import { WORLD_IDS } from './world/index.js';
import { wrapA, rng } from './util.js';

const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));
const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];
const POSES = [null, 'polish', 'dust', 'type', 'push', 'drag', 'held', 'sitc', 'sitg', 'kneel', 'reach', 'think', 'stomp', 'carry', 'tray', 'crouch'];
export const LIVERY = [['Brass', '#e8c070'], ['Azure', '#70b0ff'], ['Claret', '#ff8070'], ['Jade', '#70e0a0'], ['Amber', '#ffa040'], ['Violet', '#c090ff'], ['Ivory', '#f0f0f0'], ['Teal', '#50d8d8']];
const rimOf = i => { const h = LIVERY[i & 7][1]; return [1, 3, 5].map(k => (parseInt(h.slice(k, k + 2), 16) / 255) ** 2 * 0.9).concat(0.3); };
const STANDINS = ['Perkins', 'Maud', 'Jeeves', 'Gladys', 'Charlotte', 'James'];
const ME = 1;

export function wire(g, look, n, q) {
  const p = g.p, pose = Math.max(0, POSES.indexOf(p.ride ? 'sitc' : p.pose || p.clip || (p.carry ? 'carry' : null)));
  return { p: [ci(p.x * 10, -40000, 40000), ci(p.y * 10, -5000, 5000), ci(p.z * 10, -40000, 40000), ci(wrapA(p.yaw) * 100, -700, 700), ci(p.speed * 10, 0, 600), pose],
    c: g.idx, d: Math.max(0, WORLD_IDS.indexOf(g.W.id)), s: ci(g.si, 0, R.steps), k: look & 7, f: 0, n, q };
}
const read = s => ({ x: s.p[0] / 10, y: s.p[1] / 10, z: s.p[2] / 10, yaw: s.p[3] / 100, speed: s.p[4] / 10, pose: POSES[s.p[5]] });

function peer(id, name, look, ai = false) {
  return makeActor('peer' + id, 'peer', { name, seat: id, ai, solid: false, wear: ['suit'], col: LIVERY[look & 7][1], rim: rimOf(look), buf: [], seq: -1, c: 0, d: -1, s: 0, here: false, helped: 0, say: null, sayT: 0 });
}

export class Rota {
  constructor(on = {}) {
    this.on = on; this.client = null; this.room = null; this.game = null; this.look = 0; this.want = false;
    this.epoch = 0; this.failures = 0; this.joining = false; this.stopped = false; this.status = 'off';
    this.peers = new Map(); this.queue = []; this.ack = 0; this.sent = 0; this.ev = 0; this.sendT = 0; this.live = false;
    this.r = rng(Date.now() & 0xffff); this.local();
    if (typeof addEventListener === 'function') addEventListener('online', () => { if (this.game && this.want && !this.room) this.join(); });
  }
  now() { return this.live && this.client ? this.client.now() : Date.now(); }
  get commend() { return this.w.until > this.now(); }
  get others() { return [...this.peers.values()]; }
  jobReady(i) { return !this.game || jobReady(this.w, Math.max(0, WORLD_IDS.indexOf(this.game.W.id)), i, this.now()); }

  // ------------------------------------------------------------ simulated colleagues
  local() {
    this.w = initial(1); this.seat = ME; this.seen = 0; this.peers.clear();
    const n = 2;
    for (let i = 0; i < n; i++) { const id = 100 + i, q = peer(id, STANDINS[(i + Math.floor(this.r() * 3) * 2) % 6], 1 + ((i * 3 + Math.floor(this.r() * 3)) % 7), true); q.wait = 6 + i * 9; q.placed = false; this.peers.set(id, q); }
    presence(this.w, [ME, ...this.peers.keys()].map(seatId => ({ seatId, online: true }))); this.seen = this.w.ln;
    this.game?.peers.clear();
  }
  simulate(dt) {
    const g = this.game, now = Date.now(), d = Math.max(0, WORLD_IDS.indexOf(g.W.id));
    tick(this.w, now);
    for (const q of this.peers.values()) {
      q.c = g.idx; q.d = d; q.s = g.si;
      if (!q.placed || Math.hypot(q.x - g.p.x, q.z - g.p.z) > 45) this.placeNear(q);
      q.wait -= dt;
      if (q.path?.length) {
        const [x, z] = q.path[0], dx = x - q.x, dz = z - q.z, l = Math.hypot(dx, dz), st = Math.min(l, 2.2 * dt);
        if (l > 0.01) { q.x += dx / l * st; q.z += dz / l * st; q.yaw += wrapA(Math.atan2(dx, dz) - q.yaw) * Math.min(1, dt * 8); }
        q.y = g.G.height(q.x, q.z); q.speed = 2.2;
        if (l - st < 0.05) { q.path.shift(); if (!q.path.length) { q.path = null; q.speed = 0; q.pose = q.job !== undefined ? 'polish' : null; q.wait = 4 + this.r() * 4; } }
      } else if (q.wait <= 0) {
        if (q.pose) { q.pose = null; if (q.job !== undefined && this.r() < 0.7) act(this.w, q.seat, [OP.JOB, d, q.job], now); else act(this.w, q.seat, [OP.TASK, g.idx, 0], now); q.job = undefined; q.wait = 1.5; continue; }
        const jobs = g.jobs.filter(j => Math.hypot(j.x - g.p.x, j.z - g.p.z) < 30 && jobReady(this.w, d, j.i, now));
        let tx, tz;
        if (jobs.length && this.r() < 0.5) { const j = this.r.pick(jobs); tx = j.x + 0.8; tz = j.z + 0.5; q.job = j.i; }
        else { const a = this.r() * 6.28, m = 6 + this.r() * 10; tx = g.p.x + Math.cos(a) * m; tz = g.p.z + Math.sin(a) * m; q.job = undefined; }
        [tx, tz] = g.G.free(tx, tz);
        q.path = g.G.path(q.x, q.z, tx, tz, { limit: 2500 }); q.wait = 5 + this.r() * 6;
        if (!q.path && this.r() < 0.5) act(this.w, q.seat, [OP.TASK, g.idx, 0], now);
      }
      if (this.r() < dt * 0.02 && Math.hypot(q.x - g.p.x, q.z - g.p.z) < 10) this.gesture(q, this.r.int(0, 3));
    }
    this.notes();
  }
  placeNear(q) {
    const g = this.game; q.placed = true; q.here = false;
    for (let i = 0; i < 8; i++) {
      const a = g.p.yaw + (q.seat % 2 ? 1 : -1) * (0.6 + i * 0.5), m = 14 - i;
      const [x, z] = g.G.free(g.p.x + Math.sin(a) * m, g.p.z + Math.cos(a) * m);
      if (Math.hypot(x - g.p.x, z - g.p.z) < 6 || !g.G.path(g.p.x, g.p.z, x, z, { limit: 1500 })) continue;
      Object.assign(q, { x, z, y: g.G.height(x, z), yaw: a + 3, path: null, speed: 0, pose: null, job: undefined, here: true }); return;
    }
    q.x = g.p.x; q.z = g.p.z;
  }

  // ------------------------------------------------------------ link
  setClient(c) {
    this.client = c; this.unavailable = false;
    c.onStatus(s => {
      if (!this.game || !this.want || this.stopped) return;
      if (s === 'retrying' || s === 'offline') this.drop('retrying');
      if (s === 'closed') { this.stopped = true; this.drop('off'); }
    });
    if (this.game && this.want) this.join();
  }
  set(s) { if (s !== this.status) { this.status = s; this.on.status?.(s); } }
  attach(game, live = true) {
    this.leave(); this.game = game; this.want = live; this.stopped = false; this.failures = 0; this.aided = false;
    for (const q of this.peers.values()) q.placed = false;
    if (live) this.join();
  }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    if (this.room) { this.flush(); const r = this.room; this.room = null; try { r.leave({ flush: true }); } catch { /* gone */ } }
    this.drop('off'); this.game?.peers.clear(); this.game = null; this.joining = false;
  }
  drop(status) { if (this.live) { this.live = false; this.local(); } this.queue = []; this.sent = 0; this.set(status); }
  async join() {
    if (!this.game || !this.want || this.room || this.joining || this.stopped) return;
    if (!this.client) { this.set(this.unavailable ? 'off' : 'connecting'); return; }
    clearTimeout(this.timer); this.joining = true;
    const ep = this.epoch; let ended = false;
    const current = () => !ended && ep === this.epoch;
    const retry = (reason, wait = 0) => {
      if (!current()) return;
      ended = true; this.room = null;
      if (FATAL.includes(reason)) { this.stopped = true; this.drop('off'); return; }
      this.drop('retrying');
      this.timer = setTimeout(() => this.join(), Math.max(wait || 0, Math.min(T.retryMaxMs, T.retryMs * 2 ** this.failures++)) * (0.8 + Math.random() * 0.4));
    };
    this.set('connecting');
    try {
      const h = await this.client.joinLive(MODE, {
        onView: v => { if (current()) this.sync(v); },
        onClose: reason => retry(reason),
        onEvent: (e, seat) => { const q = this.peers.get(seat); if (current() && this.live && q) this.gesture(q, e.e); },
      });
      if (current()) { this.room = h; this.failures = 0; this.ev = 0; this.sync(h.view); this.flush(); }
      else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { if (ep === this.epoch) this.joining = false; }
  }
  sync(v) {
    if (!this.game || !v.shared) return;
    const me = v.members.find(m => m.playerId === this.client.playerId && m.online !== false);
    if (!me) return;
    const confirmed = me.state?.n ?? 0;
    if (!this.live || this.seat !== me.seatId || this.roomId !== v.roomId) {
      this.queue = []; this.sent = 0; this.ack = confirmed; this.peers.clear(); this.game.peers.clear();
      this.seat = me.seatId; this.roomId = v.roomId; this.live = true; this.seen = v.shared.ln; // baseline: old news is not replayed
    } else {
      const done = Math.max(0, confirmed - this.ack);
      this.queue.splice(0, done); this.sent = Math.max(0, this.sent - done); this.ack = confirmed;
    }
    this.w = v.shared; this.set('live');
    const seen = new Set();
    for (const m of v.members) {
      if (m === me || !m.online || !m.state) continue;
      seen.add(m.seatId);
      let q = this.peers.get(m.seatId);
      if (!q) this.peers.set(m.seatId, q = peer(m.seatId, String(m.name).replace(/^Guest-/, 'Valet ').slice(0, 14), m.state.k));
      if (m.seq !== q.seq) {
        q.seq = m.seq; const s = read(m.state);
        if (q.d !== m.state.d || !q.buf.length) { q.buf = []; Object.assign(q, s); }
        q.c = m.state.c; q.d = m.state.d; q.s = m.state.s; q.buf.push({ t: v.serverMs, ...s }); if (q.buf.length > 8) q.buf.shift();
      }
    }
    for (const id of [...this.peers.keys()]) if (!seen.has(id)) { this.peers.delete(id); this.game.peers.delete(id); }
    this.notes();
  }
  notes() {
    for (const [n, k, a, b] of this.w.log) {
      if (n <= this.seen) continue; this.seen = n;
      const who = id => (id === this.seat ? 'You' : this.peers.get(id)?.name || 'A colleague');
      if (k === NOTE.COMMEND) { this.aided = true; this.on.commend?.(who(a)); }
      else if (k === NOTE.HELP) {
        if (b === this.seat && this.game) { this.game.p.hp = T.maxHp; this.game.add(T.score.aid, 0, `${who(a)} assisted you`); }
        else if (a !== this.seat) this.on.note?.(`${who(a)} assisted ${who(b)}`);
      } else if (a !== this.seat) {
        if (k === NOTE.JOIN) this.on.note?.(`${who(a)} joined the rota`);
        else if (k === NOTE.JOB) this.on.note?.(`${who(a)} finished an odd job`);
        else if (k === NOTE.DONE) this.on.note?.(`${who(a)} completed a chapter`, b);
      }
    }
  }
  send(cmd) {
    if (!this.game) return;
    if (!this.live) { act(this.w, ME, cmd, Date.now()); this.notes(); return; }
    if (this.queue.length < 12) this.queue.push(cmd);
  }
  flush() {
    const g = this.game; if (!this.room || !this.live || !g) return;
    const n = this.sent || Math.min(R.maxCmds, this.queue.length);
    if (this.room.send(wire(g, this.look, this.ack + n, this.queue.slice(0, n)))) this.sent = n;
  }
  gesture(q, i) { const e = EMOTES[i]; if (!e) return; q.gesture = e[0]; q.gT = 2; q.say = e[1]; q.sayT = 3; if (!q.here) this.on.note?.(`${q.name}: ${e[1]}`); }

  handle(g, events) {
    const d = Math.max(0, WORLD_IDS.indexOf(g.W.id));
    for (const e of events) switch (e.type) {
      case 'task': this.send([OP.TASK, g.idx, 0]); break;
      case 'end': this.send([OP.TASK, g.idx, 1]); this.flush(); break;
      case 'job': this.send([OP.JOB, d, e.i]); break;
      case 'help': {
        const q = this.peers.get(e.id); if (q) q.cool = 30;
        this.send([OP.HELP, e.id, 0]);
        if (q?.ai) { this.gesture(q, 0); q.repay = 12; }
        break;
      }
      case 'emote':
        if (this.live && this.room) this.room.emit({ n: ++this.ev, e: e.i });
        else for (const q of this.peers.values()) if (q.here && Math.hypot(q.x - g.p.x, q.z - g.p.z) < 15) this.gesture(q, e.i === 1 ? 1 : 2);
        break;
      case 'warp': for (const q of this.peers.values()) if (q.ai) q.placed = false; break;
    }
  }

  update(dt) {
    const g = this.game; if (!g) return;
    const d = Math.max(0, WORLD_IDS.indexOf(g.W.id));
    if (this.live) {
      this.sendT -= dt; if (this.sendT <= 0) { this.sendT = 1 / T.sendHz; this.flush(); }
      const at = this.client.now() - T.interpDelayMs;
      for (const q of this.peers.values()) {
        const b = q.buf; q.here = q.d === d;
        if (!b.length || !q.here) continue;
        let i = b.length - 1; while (i > 0 && b[i - 1].t > at) i--;
        const B = b[i], A = b[Math.max(0, i - 1)], jump = Math.hypot(B.x - A.x, B.z - A.z) > 12;
        const u = B.t > A.t && !jump ? Math.max(0, Math.min(1, (at - A.t) / (B.t - A.t))) : 1;
        q.x = A.x + (B.x - A.x) * u; q.y = A.y + (B.y - A.y) * u; q.z = A.z + (B.z - A.z) * u; q.yaw = A.yaw + wrapA(B.yaw - A.yaw) * u; q.speed = B.speed;
        q.pose = B.pose === 'crouch' ? null : B.pose; q.clip = B.pose === 'crouch' ? 'crouch' : null;
      }
    } else this.simulate(dt);
    const hide = !!(g.dlg || g.ask || g.p.ride || g.S?.foes);
    for (const [id, q] of this.peers) {
      q.clipT += dt; if (q.gT > 0 && (q.gT -= dt) <= 0) q.gesture = null; if (q.sayT > 0) q.sayT -= dt;
      if (q.cool > 0) q.cool -= dt; q.helped = q.cool > 0 || (q.ai && g.time < 20);
      if (q.repay > 0 && (q.repay -= dt) <= 0 && !this.live) { act(this.w, q.seat, [OP.HELP, ME, 0], Date.now()); this.notes(); }
      if (q.here && !(q.ai && hide)) g.peers.set(id, q); else g.peers.delete(id);
    }
  }
}
