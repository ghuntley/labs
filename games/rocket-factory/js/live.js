// Co-op client. Orders apply locally at once and are reconciled against the
// hub's authoritative snapshots.
import { Sim, N, encodeLayout, decodeLayout, syncLayout } from './sim.js';
import { encodeOp, adopt, MAX_DEL } from './save.js';
import { SIZE } from './data.js';
import { feel as F } from './tuning.js';

export const MODE = 'yard-v1';
const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden', 'already_seated'];
const q8 = (v) => Math.max(0, Math.min(SIZE * 8, Math.round(v * 8)));

// Split oversized removals and pack as many orders as fit in 256 bytes.
export function expand(op) {
  if (op.t !== 'del' || op.cells.length <= MAX_DEL) return [op];
  const out = [];
  for (let i = 0; i < op.cells.length; i += MAX_DEL) out.push({ t: 'del', cells: op.cells.slice(i, i + MAX_DEL) });
  return out;
}
export function packet(cur, epoch, ack, codes) {
  const s = { x: q8(cur.x), z: q8(cur.z), k: cur.k & 31, e: epoch, n: ack, q: [] };
  for (const c of codes) {
    if (s.q.length >= 8) break;
    s.q.push(c); s.n = ack + s.q.length;
    if (JSON.stringify(s).length > 250) { s.q.pop(); s.n = ack + s.q.length; break; }
  }
  return s;
}

// Bring `sim` in line with confirmed layout + unconfirmed orders, emitting
// the same events local play would so effects and sounds stay consistent.
export function reconcile(sim, w, pending) {
  const before = { phase: sim.phase, ready: sim.ready, launchAt: sim.launchAt, boost: sim.boostUntil, up: sim.upgrades };
  const old = new Map(sim.machines.map((m) => [m.c, m]));
  const oldTiles = sim.tiles.slice();
  const scratch = sim._scratch?.seed === sim.seed ? sim._scratch : (sim._scratch = new Sim(sim.seed));
  syncLayout(scratch, decodeLayout(w.map) || { machines: [], tiles: [] });
  adopt(scratch, w);
  scratch.tick = w.t;
  for (const p of pending) if (p.op) scratch.apply(p.op);
  const target = encodeLayout(scratch);
  if (target !== encodeLayout(sim)) {
    syncLayout(sim, decodeLayout(target));
    const now = new Set(sim.machines);
    for (const m of old.values()) if (!now.has(m)) sim.emit({ e: 'del', m, remote: true });
    for (const m of sim.machines) if (old.get(m.c) !== m) sim.emit({ e: 'put', m, remote: true });
    const cells = [];
    for (let c = 0; c < N; c++) {
      if (sim.tiles[c] && !oldTiles[c]) cells.push(c);
      else if (!sim.tiles[c] && oldTiles[c]) sim.emit({ e: 'unbelt', c, remote: true });
    }
    if (cells.length) sim.emit({ e: 'belt', cells, remote: true });
  }
  adopt(sim, { ...w, s: scratch.stock, u: scratch.upgrades, g: scratch.goal, p: scratch.phase, r: scratch.ready ? 1 : 0,
    l: scratch.launchAt, n: scratch.launches, f: scratch.firstLaunch, b: [scratch.boostUntil, scratch.boostReady] });
  if (Math.abs(sim.tick - w.t) > 15) sim.tick = w.t;
  else if (w.t > sim.tick) sim.tick += Math.ceil((w.t - sim.tick) / 2);
  if (sim.phase > before.phase && !before.ready) sim.emit({ e: 'phase', done: sim.phase - 1, ready: false });
  if (sim.ready && !before.ready) sim.emit({ e: 'phase', done: sim.phase, ready: true });
  if (sim.launchAt >= 0 && before.launchAt < 0) sim.emit({ e: 'launch' });
  if (sim.launchAt < 0 && before.launchAt >= 0) sim.emit({ e: 'landed' });
  if (sim.boostUntil > before.boost) sim.emit({ e: 'boost' });
  for (let u = 0; u < 8; u++) if ((sim.upgrades & ~before.up) & (1 << u)) sim.emit({ e: 'up', u });
}

export function coop(hooks) {
  let client = null, room = null, want = false, joining = false, gen = 0, timer = 0, fails = 0;
  let sim = null, key = '', epoch = 0, ack = 0, pending = [], cursor = { x: 24, z: 24, k: 0 };
  let resetAfter = false, sendT = 0, idleT = 0, last = '', evN = 0, seat = 0, online = false, lastW = null;
  const peers = new Map();
  const status = (s, info) => hooks.status?.(s, info);

  function send(force) {
    if (!room || !online) return;
    // One epoch per packet, so stale orders are never applied to a new yard.
    const e = pending.length ? pending[0].e : epoch;
    const batch = [];
    for (const p of pending) { if (p.e !== e) break; batch.push(p.code); }
    const s = packet(cursor, e, ack, batch);
    const str = JSON.stringify(s);
    if (!force && str === last) return;
    if (room.send(s)) { last = str; idleT = 0; }
  }
  function drop() { online = false; peers.clear(); hooks.peers?.(peers); }

  function onView(view) {
    if (!want) return;
    const me = view.members.find((m) => m.playerId === client.playerId);
    if (!me || !view.shared) return;
    const w = view.shared;
    const k = `${view.roomId}:${w.e}`;
    const confirmed = me.state?.n ?? 0;
    if (me.seatId !== seat || !key.startsWith(view.roomId + ':')) { pending = []; ack = confirmed; }
    seat = me.seatId;
    if (confirmed > ack) { pending.splice(0, confirmed - ack); ack = confirmed; }
    lastW = w;
    if (k !== key) {
      const again = key !== '';
      key = k; epoch = w.e;
      for (const p of pending) p.op = null;
      resetAfter = false;
      sim = new Sim(w.site, { record: true, puppet: true });
      syncLayout(sim, decodeLayout(w.map));
      adopt(sim, w);
      sim.tick = w.t;
      sim.rebuild();
      sim.prime(F.joinWarmupTicks);
      hooks.world?.(sim, again);
    } else reconcile(sim, w, pending);
    const wasOnline = online;
    online = true;
    const colors = new Map(w.crew.map(([s, c, b]) => [s, { color: c, built: b }]));
    const seen = new Set();
    for (const m of view.members) {
      if (!m.online || m.seatId === seat) continue;
      seen.add(m.seatId);
      let p = peers.get(m.seatId);
      const info = colors.get(m.seatId) || { color: 0, built: 0 };
      if (!p) { p = { seat: m.seatId, name: m.name, x: 24, z: 26, tx: 24, tz: 26, k: 0, fresh: true }; peers.set(m.seatId, p); if (wasOnline) hooks.joined?.(p); }
      Object.assign(p, info);
      if (m.state) {
        p.tx = m.state.x / 8; p.tz = m.state.z / 8; p.k = m.state.k;
        if (p.fresh) { p.x = p.tx; p.z = p.tz; p.fresh = false; }
      }
    }
    for (const [s, p] of peers) if (!seen.has(s)) { peers.delete(s); hooks.left?.(p); }
    api.me = { seat, name: me.name, ...(colors.get(seat) || { color: 0, built: 0 }) };
    hooks.peers?.(peers);
    if (!wasOnline) status('live');
    if (resetAfter && w.l < 0) { resetAfter = false; pending.push({ op: null, code: 'reset', e: epoch }); }
    if (pending.length) send(true);
  }

  function retry(reason, wait = 0) {
    room = null; drop();
    if (!want) return;
    if (FATAL.includes(reason)) { want = false; status('stopped', reason); return; }
    status('retrying', reason);
    clearTimeout(timer);
    timer = setTimeout(join, Math.max(wait || 0, Math.min(F.retryLimitMs, F.retryMs * 2 ** fails++)) + Math.random() * 500);
  }
  async function join() {
    if (!want || joining || room) return;
    if (!client) { status('connecting'); return; }
    joining = true;
    const g = gen;
    let ended = false;
    status(fails ? 'retrying' : 'connecting');
    try {
      const h = await client.joinLive(MODE, {
        onView: (v) => { if (g === gen && !ended) onView(v); },
        onEvent: (e, from) => { if (g === gen && !ended) hooks.ping?.(peers.get(from), e.k, e.x / 8, e.z / 8); },
        onClose: (r) => { ended = true; if (g === gen) retry(r); },
      });
      if (g !== gen || !want) { if (!ended) h.leave(); }
      else if (!ended) { room = h; fails = 0; evN = 0; send(true); }
    } catch (e) {
      if (g === gen) retry(e.code, e.retryAfterMs);
    } finally {
      joining = false;
      if (g !== gen && want) join();
    }
  }

  const api = {
    me: null, peers,
    get online() { return online; },
    get sim() { return sim; },
    attach(c) {
      client = c;
      c.onStatus((s) => {
        if (!want) return;
        if ((s === 'retrying' || s === 'offline') && room) { drop(); last = ''; status('retrying'); }
      });
      if (want) join();
    },
    start() { want = true; gen++; resetAfter = false; fails = 0; key = ''; sim = null; pending = []; ack = 0; seat = 0; last = ''; join(); },
    stop() {
      if (room) { send(true); }
      want = false; gen++;
      clearTimeout(timer);
      const r = room; room = null;
      r?.leave({ flush: true });
      drop(); sim = null; key = '';
    },
    order(op) {
      if (!online || !sim) return 'Reconnecting to your crew…';
      if (pending.length >= F.maxPendingOps) return 'Catching up with the crew…';
      for (const o of expand(op)) {
        const err = sim.apply(o);
        if (err) { if (o === op || op.t !== 'del') return err; continue; }
        pending.push({ op: o, code: encodeOp(o), e: epoch });
      }
      send(true);
      return '';
    },
    reset() {
      if (!online) return;
      // The hub holds the site until everyone's launch has finished.
      if (sim.launching() && peers.size) { resetAfter = true; return true; }
      pending.push({ op: null, code: 'reset', e: epoch }); send(true);
    },
    move(x, z, k) { cursor = { x, z, k }; },
    ping(k, x, z) { return !!room && online && room.emit({ n: ++evN, k, x: q8(x), z: q8(z) }); },
    update(dt) {
      if (!want) return;
      const a = 1 - Math.exp(-F.peerFollowK * dt);
      for (const p of peers.values()) { p.x += (p.tx - p.x) * a; p.z += (p.tz - p.z) * a; }
      sendT -= dt; idleT += dt;
      if (sendT <= 0) { sendT = F.sendSec; send(pending.length > 0 && idleT > F.resendSec); }
    },
    get pending() { return pending.length; },
    get world() { return lastW; },
  };
  return api;
}
