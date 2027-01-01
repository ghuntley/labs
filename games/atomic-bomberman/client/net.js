// Online play: mirrors the hub's match, predicts the local bomber and
// smooths everyone else.
import { T } from '../core/tuning.js';
import { W, H, N, DX, DY, WARP, TRAMP, EMPTY } from '../core/arenas.js';
import { cellOf, cx, cy, pcell, passable, locomote, moveGhost, rimPoint, canKick, activeBombs, extraAt, makeInput,
  PERIM, ALIVE, DYING, GHOST, REST, SLIDE, TRIGGER, SICK } from '../core/sim.js';
import { LIVE_MODE, ROOM_MODE, decode, packAction, packConfig, MAX_ACTIONS, A_BOMB, A_ACT, A_KICK, A_THROW, A_DIE } from '../core/wire.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];
export const shortName = n => (n ?? 'Guest').replace(/^Guest-(....).*/, 'Guest $1');

// The mirrored match plus local prediction. Transport-agnostic for tests.
export function createMirror() {
  const mir = { m: null, me: -1, seat: 0, n: 0, queue: [], ack: 0, input: makeInput(), predicted: [], holding: false, conceded: false, kickCd: 0, sinceSnap: 0, snaps: 0 };

  mir.self = () => mir.m?.g.players[mir.me] ?? null;

  mir.receive = (v, seat, nameOf) => {
    const prevSelf = mir.self();
    const keep = prevSelf && { x: prevSelf.x, y: prevSelf.y, face: prevSelf.face, rim: prevSelf.rim, moving: prevSelf.moving };
    const before = mir.m?.g.players.map(p => [p.x, p.y, p.rim]);
    const m = decode(v, mir.m, nameOf);
    mir.m = m; mir.seat = seat; mir.sinceSnap = 0; mir.snaps++;
    const me = m.g.players.findIndex(p => p.r.seat === seat && !p.r.bot);
    if (m.fresh || me !== mir.me) { mir.predicted = []; mir.holding = false; mir.conceded = false; mir.input = makeInput(); }
    const changed = me !== mir.me;
    mir.me = me;
    m.g.players.forEach((p, i) => {
      if (!m.fresh && before?.[i] && !p.jumped) { [p.x, p.y, p.rim] = before[i]; }
      if (p.jumped || m.fresh) { p.x = p.px = p.tx; p.y = p.py = p.ty; p.face = p.tface; if (p.state === GHOST) p.rim = p.trim; }
    });
    const p = mir.self();
    if (p) {
      mir.ack = Math.max(mir.ack, p.ack);
      mir.n = Math.max(mir.n, p.ack);
      mir.queue = mir.queue.filter(a => a.n > mir.ack);
      if (p.jumped || m.fresh || changed) {
        mir.conceded = false; mir.holding = false; mir.predicted = [];
        p.iceT = 0; p.iceDir = -1;
        mir.queue = [];
      } else if (keep) { p.x = keep.x; p.y = keep.y; p.face = keep.face; p.rim = keep.rim; p.moving = keep.moving; }
      mir.predicted = mir.predicted.filter(b => b.n > mir.ack && !m.g.bombAt[b.c]);
      if (p.state !== ALIVE) { mir.holding = false; mir.predicted = []; }
      else if (mir.holding && !p.held && !mir.queue.length) mir.holding = false;
      for (const b of mir.predicted) addGhostBomb(m.g, p, b);
    }
    for (const b of m.g.bombs) if (!b.local && (b.fresh === undefined || Math.abs(b.x - b.tx) + Math.abs(b.y - b.ty) > 3)) { b.x = b.tx; b.y = b.ty; b.fresh = false; }
    return m;
  };

  function addGhostBomb(g, p, b) {
    const o = { id: -b.n, owner: p.id, x: cx(b.c), y: cy(b.c), tx: cx(b.c), ty: cy(b.c), kind: p.trigger > 0 ? TRIGGER : p.jelly ? 2 : 0, mode: REST, dir: -1,
      range: p.flame, fuse: T.fuseSec, total: T.fuseSec, local: true, chain: -1, age: 0 };
    g.bombs.push(o); g.bombAt[b.c] = o;
  }
  function act(kind, c, d) {
    mir.n++;
    mir.queue.push({ n: mir.n, a: packAction(kind, c, d) });
    if (mir.queue.length > MAX_ACTIONS) mir.queue.shift();
    mir.urgent = true;
  }

  // Advance the local picture by dt. Returns locally generated events.
  mir.step = (dt) => {
    const m = mir.m; if (!m) return;
    const g = m.g;
    mir.sinceSnap += dt; m.phaseT += dt; mir.kickCd -= dt;
    const live = m.phase === 'play' || m.phase === 'outro';
    if (live) {
      g.t += dt;
      if (!g.decided && g.rules.roundSec > 0) g.clock = Math.max(0, g.clock - dt);
      for (let c = 0; c < N; c++) {
        if (g.flame[c] > 0) g.flame[c] = Math.max(0, g.flame[c] - dt);
        if (g.burn[c] > 0) g.burn[c] = Math.max(0.01, g.burn[c] - dt);
      }
      if (g.hurry) g.wallT += dt;
    }
    const k = 1 - Math.exp(-dt * 1000 / (T.netInterpMs * 0.6));
    for (const b of g.bombs) {
      b.age += dt;
      if (b.fly) {
        b.fly.t = Math.min(b.fly.dur, b.fly.t + dt);
        const f = b.fly.t / b.fly.dur;
        b.x = b.fly.x0 + (b.fly.x1 - b.fly.x0) * f; b.y = b.fly.y0 + (b.fly.y1 - b.fly.y0) * f;
        continue;
      }
      if (!g.decided && live && b.mode <= SLIDE) b.fuse = Math.max(0, b.fuse - dt);
      if (b.mode === SLIDE && b.dir >= 0 && mir.sinceSnap < 0.2) {
        const nx = b.tx + DX[b.dir] * T.kickCellsPerSec * dt, ny = b.ty + DY[b.dir] * T.kickCellsPerSec * dt;
        const ahead = cellOf(nx + DX[b.dir] * 0.5, ny + DY[b.dir] * 0.5);
        if (nx >= 0 && ny >= 0 && nx <= W - 1 && ny <= H - 1 && (g.bombAt[ahead] === b || passable(g, ahead))) { b.tx = nx; b.ty = ny; }
      }
      b.x += (b.tx - b.x) * Math.min(1, k * 1.6); b.y += (b.ty - b.y) * Math.min(1, k * 1.6);
    }
    for (const p of g.players) {
      p.px = p.x; p.py = p.y;
      if (live) {
        if (p.state === DYING) p.deadT += dt;
        if (p.actT > 0) p.actT -= dt;
        if (p.shield > 0) p.shield -= dt;
        if (p.stun > 0) p.stun -= dt;
        if (p.ghostCd > 0) p.ghostCd = Math.max(0, p.ghostCd - dt);
      }
      if (p.air) {
        const a = p.air; a.t = Math.min(a.dur, a.t + dt);
        const f = a.t / a.dur;
        if (a.kind === WARP) { if (f >= 0.5) { p.x = p.px = a.x1; p.y = p.py = a.y1; } else { p.x = a.x0; p.y = a.y0; } }
        else { p.x = a.x0 + (a.x1 - a.x0) * f; p.y = a.y0 + (a.y1 - a.y0) * f; }
        continue;
      }
      if (p.id === mir.me && !p.auto) { predict(g, p, dt, live); continue; }
      p.face = p.tface; p.moving = p.tmoving;
      if (p.state === GHOST) {
        const d = ((p.trim - p.rim) % PERIM + PERIM * 1.5) % PERIM - PERIM / 2;
        p.rim = (p.rim + d * k + PERIM) % PERIM;
        const r = rimPoint(p.rim); p.x = p.px = r.x; p.y = p.py = r.y;
      } else if (Math.abs(p.tx - p.x) + Math.abs(p.ty - p.y) > 4) { p.x = p.px = p.tx; p.y = p.py = p.ty; }
      else { p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k; }
    }
    mir.input.bomb = mir.input.act = false;
  };

  function predict(g, p, dt, live) {
    const inp = mir.input;
    p.input.dir = inp.dir; p.input.alt = inp.alt;
    if (!live) { p.moving = false; return; }
    if (p.state === GHOST) {
      if (g.decided) return;
      moveGhost(p, inp.dir, dt);
      const r = rimPoint(p.rim); p.x = p.px = r.x; p.y = p.py = r.y; p.face = r.d;
      if (inp.bomb || inp.act) {
        if (p.ghostCd <= 0 && g.walls <= 120) { act(A_BOMB, 0, 0); p.ghostCd = T.ghostCooldownSec; }
        else g.events.push(['nope', p.id, 0, 0, 0]);
      }
      return;
    }
    if (p.state !== ALIVE) return;
    if (mir.conceded) {
      p.moving = false;
      if (g.t - mir.concededAt < 1.2) return;
      mir.conceded = false; // the hub disagreed; carry on
    }
    const hit = () => {
      const c = pcell(p);
      if (g.flame[c] > 0.02 && p.shield <= 0) { mir.conceded = true; mir.concededAt = g.t; act(A_DIE, c, p.face); return true; }
      return false;
    };
    if (hit()) return;
    if (p.stun > 0) { p.moving = false; return; }
    const here = pcell(p);
    // Stop on warps and trampolines until the hub takes over.
    const ex = extraAt(g, here);
    if ((ex === WARP || ex === TRAMP) && mir.enteredAt === here && g.t - mir.enteredT < 0.6) { p.moving = false; return; }
    const open = c => passable(g, c);
    const d = locomote(g, p, dt, open);
    const c = pcell(p);
    if (c !== here) { const e = extraAt(g, c); if (e === WARP || e === TRAMP) { mir.enteredAt = c; mir.enteredT = g.t; } }
    if (hit()) return;
    if (d >= 0 && p.kick && mir.kickCd <= 0 && canKick(g, p, d)) { act(A_KICK, c, d); mir.kickCd = 0.3; }
    if (g.decided) return;
    if (inp.bomb) {
      const b = g.bombAt[c];
      if (p.sick & SICK.blocked) g.events.push(['nope', p.id, 0, 0, 0]);
      else if (b) {
        if (b.owner === p.id && (p.glove || p.line)) { act(A_BOMB, c, p.face); if (p.glove) mir.holding = true; }
      } else if (activeBombs(g, p) < p.bombs && g.tiles[c] === EMPTY && extraAt(g, c) !== WARP) {
        act(A_BOMB, c, p.face);
        const pb = { n: mir.n, c };
        mir.predicted.push(pb); addGhostBomb(g, p, pb);
        g.events.push(['drop', p.id, c, 0, 0]);
        mir.echo = (mir.echo ?? 0) + 1;
      } else g.events.push(['nope', p.id, 0, 0, 0]);
    }
    if (mir.holding && !inp.hold) { mir.holding = false; act(A_THROW, c, p.face); }
    if (inp.act) act(A_ACT, c, p.face);
  }

  mir.packet = () => {
    const p = mir.self();
    const q = mir.queue.slice(-MAX_ACTIONS);
    // Only a contiguous tail ending at n may be sent.
    const tail = [];
    for (let i = q.length - 1; i >= 0 && q[i].n === mir.n - (q.length - 1 - i); i--) tail.unshift(q[i].a);
    const base = { r: mir.m?.serial ?? 0, e: p ? p.epoch & 255 : 0, x: 0, y: 0, f: 0, n: mir.n, a: tail };
    if (!p) return base;
    if (p.state === GHOST) base.x = Math.round(p.rim * 100) % (PERIM * 100);
    else {
      base.x = Math.round(Math.max(0, Math.min(W - 1, p.x)) * 100);
      base.y = Math.round(Math.max(0, Math.min(H - 1, p.y)) * 100);
    }
    base.f = p.face & 3;
    return base;
  };
  return mir;
}

// ---------- transport ----------
let clientPromise = null;
export function loadClient() {
  return (clientPromise ??= import('/sdk/labs.js').then(({ createLabs }) => createLabs({ game: 'atomic-bomberman' }))
    .catch(err => { clientPromise = null; throw err; }));
}

export function createLink(handlers) {
  const link = { room: null, mir: createMirror(), kind: null, status: 'off', humans: 0, code: '', owner: false, view: null };
  let client, ticket = 0, retry, attempts = 0, wanted = false, sendT = 0, lastSent = '', idleT = 0, cfg = null, joining = false;
  const status = (s, info) => { link.status = s; handlers.status?.(s, info); };

  function onView(view) {
    link.view = view;
    const names = new Map();
    let seat, snap;
    if (link.kind === 'live') {
      for (const m of view.members) names.set(m.seatId, shortName(m.name));
      seat = view.members.find(m => m.playerId === client.playerId)?.seatId;
      snap = view.shared?.m; link.humans = view.shared?.n ?? 1;
    } else {
      link.code = view.code; link.owner = view.ownerId === client.playerId;
      link.humans = view.members.length;
      handlers.lobby?.(view, client.playerId);
      const byId = new Map(view.members.map(m => [m.playerId, shortName(m.name)]));
      seat = view.match?.me; snap = view.match?.m;
      view.match?.ids.forEach((id, i) => names.set(i + 1, byId.get(id) ?? 'Guest'));
      if (view.phase === 'running' && !snap && cfg && link.owner) link.room?.send(packConfig(cfg));
    }
    if (snap && seat) {
      const fresh = !link.mir.m;
      link.mir.receive(snap, seat, s => names.get(s) ?? 'Guest');
      if (fresh) { status('live'); handlers.enter?.(link.mir); }
    } else if (link.mir.m) { link.mir = createMirror(); handlers.drop?.('ended'); }
    else if (link.kind === 'live') status('waiting');
  }

  async function open(kind, fn) {
    const id = ++ticket;
    link.kind = kind; wanted = true; joining = true;
    status('connecting');
    try {
      client = await loadClient();
      if (!link.unsub) link.unsub = client.onStatus(s => {
        if (!link.room) return;
        if (s === 'retrying' || s === 'offline') {
          status('reconnecting');
          if (link.kind === 'live' && link.mir.m) { const n = link.mir.n; link.mir = createMirror(); link.mir.n = n; handlers.drop?.('lost'); }
        } else if (s === 'online' && link.status === 'reconnecting') status(link.mir.m ? 'live' : 'waiting');
      });
      if (id !== ticket) return;
      const room = await fn(client, {
        onView: v => { if (id === ticket) onView(v); },
        onClose: reason => { if (id === ticket) closed(reason); },
      });
      if (id !== ticket) { room.leave(); return; }
      link.room = room; attempts = 0;
      if (cfg && link.owner && room.view.phase === 'running') room.send(packConfig(cfg));
      return room;
    } catch (err) {
      if (id !== ticket) return;
      if (kind === 'live') closed(err.code ?? 'offline', err.retryAfterMs);
      else { wanted = false; link.kind = null; status('off'); throw err; }
    } finally { if (id === ticket) joining = false; }
  }
  function closed(reason, delay = 0) {
    const kind = link.kind, had = !!link.mir.m;
    link.room = null; link.mir = createMirror();
    if (kind === 'live') {
      if (had) handlers.drop?.(reason);
      if (FATAL.includes(reason)) { wanted = false; status('off', reason); return; }
      if (wanted) {
        status('offline', reason);
        clearTimeout(retry);
        retry = setTimeout(() => link.quick(), Math.max(delay, Math.min(15000, 1500 * 2 ** attempts++)));
      }
    } else { wanted = false; link.kind = null; status('off', reason); handlers.closed?.(reason); }
  }

  link.quick = () => { if (link.room || joining) return; clearTimeout(retry); cfg = null; return open('live', (c, o) => c.joinLive(LIVE_MODE, o)); };
  link.create = (rules) => { link.leave(); cfg = rules; return open('room', (c, o) => c.createRoom({ mode: ROOM_MODE, ...o })); };
  link.join = (code) => { link.leave(); cfg = null; return open('room', (c, o) => c.joinRoom({ mode: ROOM_MODE, code, ...o })); };
  link.start = () => link.room?.start();
  link.leave = () => {
    ticket++; wanted = false; joining = false; clearTimeout(retry); attempts = 0;
    const r = link.room; link.room = null; link.mir = createMirror(); link.kind = null; link.view = null; link.humans = 0;
    r?.leave();
    if (link.status !== 'off') status('off');
  };
  link.pump = (dt) => {
    if (!link.room) return;
    sendT -= dt; idleT += dt;
    const v = link.room.view;
    if (link.kind === 'room' && v.phase === 'running' && !v.match?.m) {
      if (sendT <= 0) { sendT = 0.15; link.room.send(cfg && link.owner ? packConfig(cfg) : link.mir.packet()); }
      return;
    }
    if (!link.mir.m) return;
    if (sendT > 0 && !(link.mir.urgent && sendT < 0.05)) return;
    sendT = T.netSendMs / 1000;
    link.mir.urgent = false;
    const pk = link.mir.packet(), key = JSON.stringify(pk);
    // Private rooms need a steady heartbeat; live arenas only need changes.
    if (key === lastSent && idleT < (link.kind === 'room' ? 0.1 : 1)) return;
    if (link.room.send(pk)) { lastSent = key; idleT = 0; }
  };
  return link;
}
