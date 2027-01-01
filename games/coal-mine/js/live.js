// Live crew over /sdk/labs.js. The shift always starts, and keeps running,
// locally. While you are the only collier in the room your own pit carries
// on; when another arrives everyone works the hub's shared pit.
import { T, clamp, wrap, damp } from './tuning.js';
import * as P from './pit.js';
import * as M from './mine.js';
import { ACTS, actIndex } from './sim.js';

export const EV = { swing: 0, wave: 1, helpup: 2, sigh: 3 };
const SPOTS = [[0, 0], [-1.3, -0.4], [1.2, -0.6], [-0.6, -1.6], [0.7, -2.2], [-1.8, -1.8], [1.6, 0.8], [-1.4, 0.9]];
const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden', 'not_found'];

export function encodePose(g, ack, ops) {
  const p = g.p, q = ops.slice(0, P.PIT.maxOps);
  const at = q.length ? q[0] : { x: Math.round(p.x * 100), z: Math.round(p.z * 100) };
  return {
    x: clamp(at.x, M.BOUNDS.x0 * 100, M.BOUNDS.x1 * 100), z: clamp(at.z, M.BOUNDS.z0 * 100, M.BOUNDS.z1 * 100),
    r: clamp(Math.round(wrap(p.yaw) * 100), -314, 314), a: actIndex(g.act),
    k: clamp(Math.round(g.carried * 10), 0, 4000), l: clamp(Math.round(p.lean * 100), -100, 100),
    h: g.helping && g.online ? g.helping : 0, n: ack + q.length, q: q.map((o) => o.q),
  };
}
// Ops batched together share one position, so only batch neighbours.
export function batch(ops) {
  const out = [];
  for (const o of ops) {
    if (out.length >= P.PIT.maxOps || Math.hypot(o.x - ops[0].x, o.z - ops[0].z) > 150) break;
    out.push(o);
  }
  return out;
}

// Guest labels are long for a name tag.
export const shortName = (n) => { const m = /^Guest-([0-9A-Za-z]{4})[0-9A-Za-z]*$/.exec(n || ''); return m ? `Collier ${m[1]}` : String(n || 'Collier').slice(0, 20); };

export class Peer {
  constructor(id, name) { Object.assign(this, { id, name, ai: false, x: 0, y: 0, z: 0, yaw: 0, speed: 0, stride: 0, act: 'idle', kg: 0, lean: 0, helping: 0, stoop: 0, buf: [], seq: -1, coat: 0 }); }
  push(s, seq, now) {
    if (!s || seq <= this.seq) return;
    this.seq = seq;
    const f = { t: now, x: s.x / 100, z: s.z / 100, yaw: s.r / 100, act: ACTS[s.a] || 'idle', kg: s.k / 10, lean: s.l / 100, helping: s.h };
    const last = this.buf[this.buf.length - 1];
    if (!last || Math.hypot(f.x - last.x, f.z - last.z) > 6) { this.buf = [f]; Object.assign(this, { x: f.x, z: f.z, yaw: f.yaw }); }
    else { this.buf.push(f); if (this.buf.length > 8) this.buf.shift(); }
  }
  get ready() { return this.buf.length > 0; }
  sample(now, dt) {
    const b = this.buf; if (!b.length) return;
    const t = now - T.peerDelayMs - 60;
    while (b.length > 2 && b[1].t <= t) b.shift();
    const A = b[0], B = b[1] || A;
    const u = B === A ? 1 : clamp((t - A.t) / Math.max(1, B.t - A.t));
    const x = A.x + (B.x - A.x) * u, z = A.z + (B.z - A.z) * u;
    const moved = Math.hypot(x - this.x, z - this.z);
    if (dt > 0) this.speed += (Math.min(4, moved / dt) - this.speed) * damp(8, dt);
    this.x = x; this.z = z; this.y = M.floorAt(x, z);
    this.yaw = wrap(A.yaw + wrap(B.yaw - A.yaw) * u);
    const C = u < 0.5 ? A : B;
    this.act = C.act; this.kg = C.kg; this.helping = C.helping; this.lean = A.lean + (B.lean - A.lean) * u;
    this.stride += moved / (this.kg > 8 ? 0.55 : 0.72);
    this.stoop += ((M.roofAt(x, z) < 2 ? 1 : 0) - this.stoop) * damp(4, dt);
  }
}

export function connect(getGame, hooks = {}) {
  let client = null, room = null, want = false, joining = false, stopped = false, epoch = 0, timer = 0, fails = 0;
  let ops = [], ack = 0, sendT = 0, evN = 0, shared = false, lastSent = '', idleT = 0, seat = 0, aloneT = 0;
  const peers = new Map();
  const status = (s) => hooks.status?.(s, api);
  const active = () => want && !stopped && !document.hidden;

  function unshare() {
    const g = getGame();
    if (shared && g) { g.detach(); hooks.unshared?.(g); }
    shared = false; ops = []; peers.clear();
  }
  function send(force) {
    const g = getGame();
    if (!room || !g) return;
    const s = encodePose(g, ack, shared ? batch(ops) : []);
    const key = JSON.stringify(s);
    if (!force && key === lastSent && idleT < 2) return;
    if (room.send(s)) { lastSent = key; idleT = 0; }
  }
  function view(v) {
    const g = getGame();
    if (!g || !active() || !client) return;
    const here = v.members.filter((m) => m.online), me = here.find((m) => m.playerId === client.playerId);
    if (!me) return;
    seat = me.seatId;
    const others = here.filter((m) => m !== me);
    api.count = here.length;
    if (!shared) {
      if (!others.length) { status('live'); return; }
      // Company. Carry earned coal across into the shared pit.
      const mine = g.world.drops.filter((d) => d[4] === g.seat && !(g.inherited && g.inherited.room === v.roomId && g.inherited.ids.has(d[0]))).slice(0, 6);
      shared = true; ops = []; ack = me.state ? me.state.n : 0;
      g.coat = (v.shared.seats.find((s) => s.id === seat) || { coat: 0 }).coat;
      hooks.sharing?.(g);
      g.clock = v.serverMs; g.acked = ack;
      g.adopt(structuredClone(v.shared), seat, true);
      g.submit = (q, at) => {
        if (ops.length >= 24) return 0;
        ops.push({ q, x: at.x, z: at.z });
        // predict our own pick work so the face answers at once
        if (q[0] === P.OP.hit) { const sl = g.world.slots[q[1]]; if (sl[1] > 1) sl[1] = Math.max(1, sl[1] - q[2]); }
        send(true);
        return ack + ops.length;
      };
      g.room = v.roomId;
      // Don't stand inside one another at the foot of the shaft.
      if (Math.hypot(g.p.x - M.SPAWN.x, g.p.z - M.SPAWN.z) < 0.6 && g.coat) { const [ox, oz] = SPOTS[g.coat % SPOTS.length]; g.p.x += ox; g.p.z += oz; }
      for (const d of mine) {
        let ox = d[2] / 100 - g.p.x, oz = d[3] / 100 - g.p.z; const l = Math.hypot(ox, oz);
        if (l > 2.5) { ox *= 1 / l; oz *= 1 / l; }
        g.op([P.OP.drop, d[1], P.packOffset(ox, oz)]);
      }
      status('live');
    }
    const conf = me.state ? me.state.n : 0;
    if (conf > ack) { ops.splice(0, conf - ack); ack = conf; }
    g.acked = ack; g.clock = Math.max(g.clock, v.serverMs);
    const w = structuredClone(v.shared);
    for (const o of ops) if (o.q[0] === P.OP.hit) { const sl = w.slots[o.q[1]]; if (sl[1] > 1) sl[1] = Math.max(1, sl[1] - o.q[2]); }
    const now = performance.now(), seen = new Set();
    for (const m of others) {
      seen.add(m.seatId);
      let p = peers.get(m.seatId);
      if (!p) { peers.set(m.seatId, (p = new Peer(m.seatId, shortName(m.name)))); hooks.joined?.(p); }
      p.coat = (w.seats.find((s) => s.id === m.seatId) || { coat: m.seatId }).coat;
      p.push(m.state, m.seq, now);
    }
    for (const [id, p] of peers) if (!seen.has(id)) { peers.delete(id); hooks.left?.(p); }
    g.adopt(w, seat, false);
    if (ops.length) send(true);
  }
  function event(e, from) {
    const g = getGame(), p = peers.get(from);
    if (!g || !p || !shared) return;
    if (e.t === EV.helpup && e.v === seat && Math.hypot(p.x - g.p.x, p.z - g.p.z) < 5) g.helpedUp();
    hooks.event?.(e, p);
  }
  function retry(code, wait = 0) {
    room = null; api.count = 0; unshare();
    if (FATAL.includes(code)) { stopped = true; status('off'); return; }
    status('retry');
    clearTimeout(timer);
    if (active()) timer = setTimeout(join, Math.max(wait || 0, Math.min(T.retryMaxMs, T.retryMs * 2 ** fails++)) + Math.random() * 400);
  }
  async function join() {
    if (!active() || joining || room || !client) return;
    clearTimeout(timer);
    joining = true;
    const my = epoch; let over = false;
    status('joining');
    try {
      const h = await client.joinLive('pit-v1', {
        onView: (v) => { if (my === epoch && !over) view(v); },
        onEvent: (e, from) => { if (my === epoch && !over) event(e, from); },
        onClose: (reason) => { if (my !== epoch || over) return; over = true; if (reason !== 'left') retry(reason); },
      });
      if (my === epoch && !over && active()) { room = h; fails = 0; evN = 0; lastSent = ''; send(true); view(h.view); }
      else if (!over) { over = true; h.leave(); }
    } catch (err) { if (my === epoch) retry(err && err.code, err && err.retryAfterMs); }
    finally { joining = false; if (my !== epoch && active()) join(); }
  }
  function leave() {
    want = false; epoch++; clearTimeout(timer);
    if (room) { send(true); const r = room; room = null; r.leave({ flush: true }); }
    api.count = 0; unshare(); status('off');
  }
  const api = {
    count: 0, peers,
    get shared() { return shared; },
    get seat() { return seat; },
    attach(c) {
      client = c;
      c.onStatus((s) => {
        if (s === 'retrying' || s === 'offline' || s === 'closed') { if (room || shared) { unshare(); api.count = 0; if (want) status('retry'); } }
        else if (s === 'online' && room) { lastSent = ''; setTimeout(() => { if (room) { send(true); view(room.view); } }, 300); }
      });
      join();
    },
    play() { want = true; join(); },
    leave,
    emit(t, v = 0) { if (room && shared) room.emit({ n: ++evN, t, v }); },
    update(dt) {
      if (!room) return;
      const g = getGame(), now = performance.now();
      if (shared) {
        g.clock = Math.max(g.clock, client.now ? client.now() : g.clock + dt * 16);
        for (const p of peers.values()) p.sample(now, dt);
        // Left alone for a while: go back to a private pit with the old shift for company.
        aloneT = peers.size ? 0 : aloneT + dt;
        if (aloneT > 20 && !ops.length && g.mode === 'walk') { aloneT = 0; leave(); api.play(); return; }
      }
      idleT += dt; sendT -= dt;
      if (sendT <= 0) { sendT = T.sendSec; send(false); }
    },
    list() { return shared ? [...peers.values()].filter((p) => p.ready) : []; },
  };
  addEventListener('online', () => { if (active() && !room) { fails = 0; join(); } });
  return api;
}
