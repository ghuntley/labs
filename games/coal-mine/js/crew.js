// The other colliers on shift when too few living ones are about.
// Offline they cut the same faces and fill the same wagon as you.
import * as M from './mine.js';
import * as P from './pit.js';
import { rng, lumpKg, decode } from './coal.js';
import { wrap, damp, approach } from './tuning.js';
import { yawTo, fwd } from './sim.js';

export const NAMES = ['Old Amos', 'Bridget Kell', 'Taff Morgan', 'Nell Harker', 'Ivor Pryce', 'Sal Dunnock'];

export class Crew {
  constructor(game, seed = 7) {
    this.g = game;
    this.rand = rng(seed);
    this.list = [];
    this.nextId = 100001;
    this.made = 0;
  }
  get world() { return this.g.world; }

  // Keep `n` colliers about.
  fill(n) {
    if (this.g.online) { this.list = []; return; }
    if (this.home !== this.g.world) { this.home = this.g.world; this.list = []; }
    while (this.list.length > n) {
      // Send home whoever is furthest from the player.
      this.list.sort((a, b) => Math.hypot(a.x - this.g.p.x, a.z - this.g.p.z) - Math.hypot(b.x - this.g.p.x, b.z - this.g.p.z));
      const m = this.list.pop();
      this.seat(m.id, false);
    }
    while (this.list.length < n) this.add();
    for (const m of this.list) if (!this.world.seats.some((s) => s.id === m.id)) this.seat(m.id, true);
  }
  seat(id, on) {
    const w = this.world;
    const seats = w.seats.filter((s) => s.id !== id).map((s) => ({ seatId: s.id, online: s.on }));
    if (on) seats.push({ seatId: id, online: true });
    P.presence(w, seats, this.g.clock);
  }
  add() {
    const i = this.made++;
    const id = this.nextId++;
    this.seat(id, true);
    const m = {
      id, ai: true, name: NAMES[i % NAMES.length], coat: 5 + (i % 3), x: 0, z: 0, y: 0, yaw: 0, speed: 0, stride: 0,
      act: 'idle', kg: 0, load: [], state: 'choose', t: 0, path: [], slot: -1, swing: 0, lean: 0, helping: 0, stoop: 0,
      lane: (i % 2 ? 0.55 : -0.55), want: 22 + this.rand() * 14, trips: 0, fallAt: 0.3 + this.rand() * 0.5, willFall: i === 1,
    };
    // Start them partway through a shift so the pit feels inhabited.
    const faces = this.faces();
    const f = M.FACES[faces[(i * 2 + 1) % faces.length]];
    if (i % 3 === 1) {
      const n = M.NODES.brow2;
      Object.assign(m, { x: n[0] + 0.4, z: n[2] });
      m.load = [P.seamLump(this.world.seed, 4, 50 + i), P.seamLump(this.world.seed, 7, 60 + i)];
      m.kg = m.load.reduce((s, c) => s + lumpKg(c), 0);
      this.go(m, 'home', ...this.homeSpot(m));
    } else {
      Object.assign(m, { x: f.x + f.nx * 2.5, z: f.z + f.nz * 2.5 });
    }
    m.y = M.floorAt(m.x, m.z);
    this.list.push(m);
    return m;
  }
  faces() {
    // Leave the nearest face to the newcomer; work one district beyond them too.
    const top = Math.min(4, this.g.rank + 2);
    return M.FACES.filter((f) => f.id !== 0 && f.district <= top).map((f) => f.id);
  }
  homeSpot(m) { return [M.STATIONS.scale.x - 0.5 + (m.id % 2) * 0.5, M.STATIONS.scale.z + ((m.id % 3) - 1) * 0.9]; }
  go(m, state, x, z) {
    m.state = state; m.t = 0;
    m.path = M.pathTo(m.x, m.z, x, z);
    m.goal = [x, z];
    m.total = M.pathLength(m.x, m.z, m.path);
  }
  op(m, q) {
    const w = this.world;
    const me = w.seats.find((s) => s.id === m.id);
    if (!me) return 0;
    me.tok = P.PIT.hitBurst; me.ops = P.PIT.opBurst;
    const n = (m.n = (m.n || 0) + 1);
    P.act(w, m.id, n, q, { x: Math.round(m.x * 100), z: Math.round(m.z * 100) }, this.g.clock);
    return n;
  }
  choose(m) {
    const g = this.g, w = this.world;
    const taken = new Set(this.list.filter((o) => o !== m && o.slot >= 0).map((o) => o.slot));
    let opts = M.SLOTS.filter((s) => this.faces().includes(s.face) && w.slots[s.id][1] > 0 && !taken.has(s.id) && !(g.hew && g.hew.face === s.face));
    // Sometimes join the player at their face and share the cutting.
    if (g.hew && g.hew.slot >= 0 && !m.load.length && this.rand() < 0.3 && Math.hypot(g.p.x - m.x, g.p.z - m.z) < 30) {
      const s = M.SLOTS[g.hew.slot];
      if (!taken.has(s.id)) { m.slot = s.id; m.assist = true; return this.toSlot(m, s, 0.5); }
    }
    m.assist = false;
    if (m.load.length && m.slot >= 0) {
      const same = opts.filter((s) => s.face === M.SLOTS[m.slot].face);
      if (same.length) opts = same;
    }
    if (!opts.length) { m.state = 'wait'; m.t = 0; return; }
    const busy = new Set(this.list.filter((o) => o !== m && o.slot >= 0).map((o) => M.SLOTS[o.slot].face));
    const free = opts.filter((s) => !busy.has(s.face));
    if (free.length) opts = free;
    const s = opts[Math.floor(this.rand() * opts.length)];
    m.slot = s.id;
    this.toSlot(m, s, -0.3);
  }
  toSlot(m, s, off) {
    const f = M.FACES[s.face];
    this.go(m, 'out', f.x + f.rx * (s.u + off) + f.nx * 1.05, f.z + f.rz * (s.u + off) + f.nz * 1.05);
  }

  walk(m, dt, speed) {
    let left = speed * dt, moved = 0;
    while (left > 0 && m.path.length) {
      let [tx, tz] = m.path[0];
      const last = m.path.length === 1;
      const dx = tx - m.x, dz = tz - m.z, d = Math.hypot(dx, dz);
      if (d < (last ? 0.08 : 0.7)) { m.path.shift(); continue; }
      const st = Math.min(d, left);
      const ux = dx / d, uz = dz / d;
      // keep to one side of the road
      const lane = last ? 0 : m.lane * 0.25;
      m.x += ux * st - uz * lane * st; m.z += uz * st + ux * lane * st;
      m.yaw += wrap(yawTo(ux, uz) - m.yaw) * damp(6, dt);
      left -= st; moved += st;
      if (!last) break;
      if (st < d) break;
    }
    if (m.path.length > 1 || moved) M.collide(m, 0.3);
    m.speed = moved / dt;
    m.stride += moved / (m.kg > 8 ? 0.5 : 0.72);
    m.stuck = moved < 1e-4 && m.path.length ? (m.stuck || 0) + dt : 0;
    if (m.stuck > 2) { const [x, z] = m.path.shift(); m.x = x; m.z = z; m.stuck = 0; }
    return !m.path.length;
  }

  update(dt) {
    const g = this.g, w = this.world;
    for (const m of this.list) {
      m.t += dt;
      const near = Math.hypot(m.x - g.p.x, m.z - g.p.z);
      const helped = g.helping === m.id;
      switch (m.state) {
        case 'choose': m.speed = 0; m.act = 'idle'; this.choose(m); break;
        case 'wait':
          m.speed = 0; m.act = 'rest';
          if (m.t > 6) { if (m.load.length) this.go(m, 'home', ...this.homeSpot(m)); else m.state = 'choose'; }
          break;
        case 'out':
          m.act = m.kg > 8 ? 'carry' : 'walk';
          if (this.walk(m, dt, m.kg > 8 ? 1.2 : 1.7)) { m.state = 'cut'; m.t = 0; m.swing = 0; }
          break;
        case 'cut': {
          m.speed = 0;
          const s = M.SLOTS[m.slot], sl = w.slots[m.slot];
          m.yaw += wrap(yawTo(s.x - m.x, s.z - m.z) - m.yaw) * damp(6, dt);
          if (sl[1] <= 0) {
            m.state = 'gather'; m.t = 0;
            break;
          }
          // Yield a lump the player has claimed by working it, unless helping.
          if (!m.assist && g.hew && g.hew.slot === m.slot && m.t > 1) m.assist = true;
          const period = 1.5 + (m.id % 3) * 0.17;
          const before = m.swing;
          m.swing += dt / period;
          const ph = m.swing % 1;
          m.act = ph < 0.55 ? 'lift' : 'hew';
          m.charge = ph < 0.55 ? ph / 0.55 : 0;
          if (Math.floor(before - 0.62) !== Math.floor(m.swing - 0.62)) {
            // An assisting mate never takes the lion's share.
            let dmg = 9 + Math.floor(this.rand() * 6);
            if (m.assist) {
              const mine = (sl[4].find((c) => c[0] === m.id) || [0, 0])[1], theirs = (sl[4].find((c) => c[0] === g.seat) || [0, 0])[1];
              dmg = Math.min(dmg, Math.floor(theirs * 0.6 - mine), sl[1] - 2);
              if (!g.hew || g.hew.face !== s.face) { if (m.t > 4) { m.assist = false; } dmg = 0; }
            }
            if (dmg > 0) this.op(m, [P.OP.hit, m.slot, dmg]);
            if (near < 28) g.emit('matehit', { x: s.x, y: s.y, z: s.z, nx: M.FACES[s.face].nx, nz: M.FACES[s.face].nz, id: m.id, grade: decode(sl[0]).grade });
          }
          if (m.t > 90) { m.state = 'choose'; }
          break;
        }
        case 'gather': {
          m.act = 'heave'; m.speed = 0;
          if (m.t < 2.2) break;
          for (const d of w.drops.slice()) {
            if (d[4] === m.id && Math.hypot(d[2] / 100 - m.x, d[3] / 100 - m.z) < 4.5) {
              this.op(m, [P.OP.take, d[0], 0]);
              m.load.push(d[1]);
            }
          }
          m.kg = m.load.reduce((s, c) => s + lumpKg(c), 0);
          m.state = 'stow'; m.t = 0;
          break;
        }
        case 'stow':
          m.act = 'pack';
          if (m.t < 2.5) break;
          if (m.kg >= m.want || m.load.length >= 3) this.go(m, 'home', ...this.homeSpot(m));
          else m.state = 'choose';
          break;
        case 'home': {
          m.act = 'carry';
          const surf = M.surfaceAt(m.x, m.z, g.works);
          let v = 1.25 - m.kg * 0.012;
          if (surf === M.SURF.mud) v *= 0.65;
          if (surf === M.SURF.steps) v *= 0.75;
          if (m.stoop > 0.5) v *= 0.7;
          if (helped) v *= 1.3;
          m.lean = Math.sin(m.t * 1.3 + m.id) * (helped ? 0.08 : 0.3);
          const done = 1 - M.pathLength(m.x, m.z, m.path) / Math.max(1, m.total);
          if (m.willFall && !helped && done > m.fallAt && near < 14 && m.z < -6) {
            m.willFall = false; m.state = 'down'; m.t = 0; m.act = 'fall'; m.speed = 0;
            g.emit('matefall', { id: m.id, name: m.name, x: m.x, z: m.z });
            break;
          }
          if ((m.t % 16) > 13 && !helped && m.total > 30) { m.act = 'rest'; m.speed = 0; break; }
          if (this.walk(m, dt, Math.max(0.6, v))) { m.state = 'tip'; m.t = 0; }
          break;
        }
        case 'down':
          m.act = 'fall'; m.speed = 0;
          if (m.t > 14) { m.state = 'home'; m.t = 0; }
          break;
        case 'tip':
          m.act = 'weigh'; m.speed = 0; m.lean = 0;
          m.yaw += wrap(yawTo(1, 0) - m.yaw) * damp(5, dt);
          if (m.t > 1.3) {
            m.t = 0;
            const c = m.load.pop();
            if (c !== undefined) {
              this.op(m, [P.OP.weigh, c, 0]);
              if (near < 20) g.emit('matetip', { x: m.x, z: m.z });
            }
            m.kg = m.load.reduce((s, c) => s + lumpKg(c), 0);
            if (!m.load.length) {
              m.kg = 0; m.trips++; m.slot = -1; m.state = 'choose';
              m.willFall = this.rand() < 0.35;
              // Head back out by a short breather at the tub.
              m.state = 'wait'; m.t = 2;
            }
          }
          break;
        case 'aid': {
          // Coming over to lend the player a shoulder.
          if (g.carried < 10 || g.p.z > -3 || m.t > 80) { m.helping = 0; m.state = 'choose'; m.aided = g.stats.loads; break; }
          const [fx, fz] = fwd(g.p.yaw);
          if (!m.helping) {
            if (near < 1.8) { m.helping = g.seat; g.emit('aided', { name: m.name }); }
            else {
              m.repath = (m.repath || 0) - dt;
              if (m.repath <= 0 || !m.path.length) { m.path = M.pathTo(m.x, m.z, g.p.x, g.p.z); m.repath = 1.5; }
              m.act = 'walk';
              this.walk(m, dt, 2.3);
              break;
            }
          }
          m.helping = g.seat;
          const side = 0.7;
          const tgt = M.collide({ x: g.p.x - fz * side - fx * 0.25, z: g.p.z + fx * side - fz * 0.25 }, 0.3);
          const dx = tgt.x - m.x, dz = tgt.z - m.z, d = Math.hypot(dx, dz), st = Math.min(d, dt * 2.6);
          if (d > 0.03) { m.x += (dx / d) * st; m.z += (dz / d) * st; }
          m.speed = st / dt; m.stride += st / 0.6;
          m.yaw += wrap(g.p.yaw - m.yaw) * damp(6, dt);
          m.act = 'help';
          if (g.mode === 'fall' && g.modeT > 0.8) g.helpedUp();
          break;
        }
      }
      // Offer help to a struggling player now and then.
      if ((m.state === 'out' || m.state === 'wait') && !m.load.length && near < 16 && g.ratio > 0.85 && g.p.z < -12 &&
          m.aided !== g.stats.loads && !this.list.some((o) => o.state === 'aid') && g.aidedFor !== g.stats.loads) {
        g.aidedFor = g.stats.loads;
        m.state = 'aid'; m.t = 0; m.slot = -1; m.repath = 0;
      }
      m.y = M.floorAt(m.x, m.z);
      m.stoop = approach(m.stoop, M.roofAt(m.x, m.z) < 2 ? 1 : 0, dt * 2.5);
    }
  }
  helpUp(id) {
    const m = this.list.find((o) => o.id === id);
    if (m && m.state === 'down') { m.state = 'home'; m.t = 0; return m; }
    return null;
  }
}
