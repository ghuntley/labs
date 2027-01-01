// Lane-free traffic. Each driver owns a continuous sideways offset on its road
// and keeps hunting for the gap with the most room, the way real mixed traffic flows.
import { T } from './tuning.js';
import { clamp, lerp, damp, dampAngle, wrap, Grid } from './util.js';
import { city, CHOWK, signalGreen, nearestEdge } from './city.js';
import { VEHICLES, VID, MIX } from './vehicles.js';
import { makeVehicle } from './physics.js';

const RING = 18.5;

// Static things standing in the carriageway, bucketed per edge.
const fixtures = city.edges.map(() => []);
for (const s of city.solids) if (s.kind === 'metroPier') addFixture({ x: s.x, z: s.z, hw: 1.3, hl: 1.3, a: 0 });
for (const r of city.ramps) addFixture({ x: r.x, z: r.z, hw: r.w / 2 + 0.3, hl: r.len / 2, a: r.a });
function addFixture(o) {
  const n = nearestEdge(o.x, o.z);
  if (n.d < 0) fixtures[n.e.id].push({ ...o, vx: 0, vz: 0, v: 0, kind: 'fixture', fixed: true });
}

const mixTables = {};
for (const [d, mix] of Object.entries(MIX)) {
  let total = 0;
  const rows = Object.entries(mix).filter(([, w]) => w > 0).map(([k, w]) => [VID[k], (total += w)]);
  mixTables[d] = { rows, total };
}

export class Traffic {
  constructor(game) {
    this.g = game;
    this.R = game.R;
    this.cars = []; // every vehicle in the world, any mode
    this.grid = new Grid(16);
    this.onEdge = city.edges.map(() => []);
    this.atNode = city.nodes.map(() => []);
    this.target = T.trafficCount;
    this.near = [];
    this.spawnT = 0;
    this.density = 1;
  }

  add(c) { this.cars.push(c); return c; }
  remove(c) { c.dead = true; }

  pickType(e) {
    const t = mixTables[e.district] || mixTables.colony;
    for (let i = 0; i < 4; i++) {
      const r = this.R() * t.total;
      const id = t.rows.find((row) => r <= row[1])[0];
      if (VEHICLES[id].heavy && e.w < 6.5 && this.R() < 0.7) continue;
      return id;
    }
    return VID.auto;
  }

  /** Put a driver on edge e. */
  spawnOn(e, dir, s, type = this.pickType(e), lat) {
    const c = makeVehicle(type, 0, 0, 0, this.R.int(0, 11));
    this.enlist(c, e, dir, s, lat);
    if (lat === undefined) {
      // find a free slot
      for (let k = 0; k < 6; k++) {
        if (this.slotFree(c)) break;
        if (k === 5) return null;
        c.lat = c.latT = this.R.range(c.hw + 0.2, Math.max(c.hw + 0.3, e.w - c.hw - 0.4));
        this.place(c);
      }
    }
    c.v = c.cruise * 0.7;
    this.place(c);
    this.cars.push(c);
    this.grid.insert(c);
    return c;
  }

  enlist(c, e, dir, s, lat) {
    const R = this.R, S = c.spec;
    c.mode = 'drive';
    c.driver = 'npc';
    c.e = e; c.dir = dir; c.s = s;
    c.aggr = c.aggr ?? R();
    c.cruise = S.cruise * R.range(0.85, 1.2) * (e.w > 8 ? 1.12 : 1);
    c.wrong = !S.heavy && S.small && S.key !== 'cart' && R() < T.wrongWayChance;
    const lo = c.hw + 0.1, hi = e.w - c.hw - 0.3;
    c.pref = S.key === 'cart' || c.wrong ? hi : S.heavy ? lerp(lo + 0.6, hi, 0.45) : R.range(lo + 0.3, hi);
    if (c.wrong) c.pref = -hi;
    c.lat = c.latT = lat ?? c.pref;
    c.latV = 0; c.offX = c.offZ = 0;
    c.think = R() * T.trafficThinkSec;
    c.wait = 0; c.ghost = 0; c.yieldT = 0; c.honkCd = R() * 4; c.path = null; c.gap = 30; c.lead = null;
    c.ignoreRed = R() < 0.18 + c.aggr * 0.2;
    c.next = null;
    c.rider = R.int(0, 999);
    this.place(c);
  }

  slotFree(c) {
    for (const o of this.cars) {
      if (o === c || o.dead) continue;
      const rr = c.hl + o.hl + 2.5;
      if (Math.abs(o.x - c.x) < rr && Math.abs(o.z - c.z) < rr && Math.hypot(o.x - c.x, o.z - c.z) < rr) return false;
    }
    for (const f of fixtures[c.e.id]) if (Math.hypot(f.x - c.x, f.z - c.z) < c.hl + f.hl + 2) return false;
    for (const w of this.g.cows || []) if (Math.hypot(w.x - c.x, w.z - c.z) < c.hl + 4) return false;
    return true;
  }

  frame(c) {
    const e = c.e, d = c.dir;
    c.tx = e.dx * d; c.tz = e.dz * d;
    c.ox = d > 0 ? e.a.x : e.b.x; c.oz = d > 0 ? e.a.z : e.b.z;
    c.sEnd = e.len - (d > 0 ? e.t1 : e.t0);
    c.sBeg = d > 0 ? e.t0 : e.t1;
    c.node = d > 0 ? e.b : e.a;
  }

  place(c) {
    this.frame(c);
    c.x = c.ox + c.tx * c.s + c.tz * c.lat;
    c.z = c.oz + c.tz * c.s - c.tx * c.lat;
    c.a = Math.atan2(c.tx, c.tz);
    c.vx = c.tx * c.v; c.vz = c.tz * c.v;
  }

  populate(px, pz, initial) {
    let alive = 0;
    for (const c of this.cars) if (c.mode === 'drive' || c.mode === 'turn') alive++;
    const want = Math.round(this.target * this.density);
    if (alive >= want) return;
    const minR = initial ? 14 : T.trafficSpawnMinM, maxR = T.trafficSpawnMaxM;
    // bias the bubble ahead of the camera so the street in view stays busy
    const yaw = this.g.camYaw || 0, ahead = initial ? T.trafficFocusAheadM * 0.5 : T.trafficFocusAheadM;
    const cx = px + Math.sin(yaw) * ahead, cz = pz + Math.cos(yaw) * ahead;
    const cands = [];
    let total = 0;
    for (const e of city.edges) {
      const d = Math.hypot(e.mx - cx, e.mz - cz);
      if (d > maxR + e.len / 2) continue;
      total += e.busy * e.w * (1.6 - Math.min(1.2, d / maxR));
      cands.push([e, total]);
    }
    if (!cands.length) return;
    let budget = initial ? want * 4 : 14, made = 0;
    const cap = initial ? want : 5;
    while (budget-- > 0 && alive < want && made < cap) {
      const r = this.R() * total;
      const e = cands.find((q) => r <= q[1])[0];
      const along = this.R.range(e.t0 + 5, e.len - e.t1 - 5);
      const x = e.a.x + e.dx * along, z = e.a.z + e.dz * along;
      const d = Math.hypot(x - px, z - pz);
      if (d < minR || Math.hypot(x - cx, z - cz) > maxR) continue;
      if (!initial && d < T.trafficSpawnSeenM && this.g.inView?.(x, z)) continue;
      // more often than not, newcomers drive toward the action
      const toward = (px - x) * e.dx + (pz - z) * e.dz > 0 ? 1 : -1;
      const dir = !initial && this.R() < 0.35 ? toward : this.R() < 0.5 ? 1 : -1;
      if (this.spawnOn(e, dir, dir > 0 ? along : e.len - along)) { alive++; made++; }
    }
  }

  // ------------------------------------------------------------ per step
  step(dt) {
    const g = this.g, p = g.focus;
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = 0.25;
      const cx = p.x + Math.sin(g.camYaw || 0) * T.trafficFocusAheadM, cz = p.z + Math.cos(g.camYaw || 0) * T.trafficFocusAheadM;
      for (const c of this.cars) {
        if (c.keep || c.driver === 'player') continue;
        if (c.mode === 'drive' || c.mode === 'turn') { if (Math.hypot(c.x - cx, c.z - cz) > T.trafficDropM && Math.hypot(c.x - p.x, c.z - p.z) > 90) c.dead = true; }
        else if (Math.hypot(c.x - p.x, c.z - p.z) > T.trafficDropM + 60) c.dead = true;
      }
      this.cars = this.cars.filter((c) => !c.dead);
      this.populate(p.x, p.z, false);
    }
    this.reindex();
    for (const c of this.cars) {
      if (c.dead) continue;
      if (c.hornT > 0) c.hornT -= dt;
      if (c.flash > 0) c.flash -= dt;
      if (c.mode === 'drive') this.drive(c, dt);
      else if (c.mode === 'turn') this.turn(c, dt);
    }
  }

  reindex() {
    this.grid.clear();
    for (const l of this.onEdge) l.length = 0;
    for (const l of this.atNode) l.length = 0;
    for (const c of this.cars) {
      if (c.dead) continue;
      this.grid.insert(c);
      if (c.mode === 'drive') this.onEdge[c.e.id].push(c);
      else {
        if (c.mode === 'turn') this.atNode[c.node.id].push(c);
        this.bucket(c);
      }
    }
    for (const o of this.g.obstacles) this.bucket(o);
  }
  bucket(o) {
    // attach free bodies to whichever carriageway they stand on
    for (const e of this.edgesNear(o.x, o.z)) this.onEdge[e.id].push(o);
  }
  edgesNear(x, z) {
    const key = (Math.floor(x / 8) + 100) * 256 + Math.floor(z / 8) + 100;
    let l = edgeCache.get(key);
    if (!l) {
      l = [];
      const cx = Math.floor(x / 8) * 8 + 4, cz = Math.floor(z / 8) * 8 + 4;
      for (const e of city.edges) {
        const s = (cx - e.a.x) * e.dx + (cz - e.a.z) * e.dz, q = Math.abs((cx - e.a.x) * e.dz - (cz - e.a.z) * e.dx);
        if (s > -6 && s < e.len + 6 && q < e.w + 7) l.push(e);
      }
      edgeCache.set(key, l);
    }
    return l;
  }

  /** Gather neighbours in this driver's road frame. */
  scan(c) {
    const list = scanList; list.length = 0;
    const look = T.trafficLookM + c.v;
    const add = (o) => {
      if (o === c || o.dead) return;
      const rx = o.x - c.ox, rz = o.z - c.oz;
      const s = rx * c.tx + rz * c.tz - c.s;
      if (s < -8 || s > look + 8) return;
      const l = rx * c.tz - rz * c.tx;
      if (Math.abs(l) > c.e.w + 3) return;
      let hl = o.hl, hw = o.hw, ov;
      if (o.mode === 'drive' && o.e === c.e) ov = o.v * o.dir * c.dir;
      else {
        const fx = Math.sin(o.a || 0), fz = Math.cos(o.a || 0);
        const al = Math.abs(fx * c.tx + fz * c.tz), ac = Math.abs(fx * c.tz - fz * c.tx);
        hl = o.hl * al + o.hw * ac; hw = o.hw * al + o.hl * ac;
        ov = (o.vx || 0) * c.tx + (o.vz || 0) * c.tz;
      }
      if (s + hl + c.hl < -1) return;
      const q = pool[list.length] || (pool[list.length] = {});
      q.o = o; q.s = s; q.l = l; q.hl = hl; q.hw = hw; q.v = ov;
      q.lt = o.mode === 'drive' && o.e === c.e ? o.latT * o.dir * c.dir : l;
      list.push(q);
    };
    for (const o of this.onEdge[c.e.id]) add(o);
    for (const o of fixtures[c.e.id]) add(o);
    return list;
  }

  choose(c, list) {
    const e = c.e, S = c.spec;
    const lim = e.w - c.hw - 0.25;
    const look = 16 + c.v * 1.6;
    let best = -Infinity, bestL = c.latT;
    const side = T.trafficSideGapM * (S.small ? 0.7 : 1.2);
    const reach = S.heavy ? 3 : 5;
    const evalAt = (L) => {
      let gap = look, lv = c.cruise, pen = 0;
      for (let i = 0; i < list.length; i++) {
        const q = list[i];
        const clear = c.hw + q.hw + side;
        const dl = Math.min(Math.abs(q.l - L), Math.abs(q.lt - L) + 0.3);
        const ahead = q.s - q.hl - c.hl;
        // something alongside blocks moving across it
        if (ahead < 0.3) {
          if (q.s + q.hl + c.hl > -0.3) {
            const lo = Math.min(c.lat, L), hi = Math.max(c.lat, L);
            if (q.l > lo - clear && q.l < hi + clear && Math.abs(L - c.lat) > 0.05) {
              if (Math.abs(q.l - L) < Math.abs(q.l - c.lat) || (q.l - c.lat) * (q.l - L) < 0) return;
            }
          }
          continue;
        }
        if (dl >= clear) continue;
        let eff = ahead;
        if (q.v < -1) eff = ahead * 0.45; // oncoming
        else if (q.o.fixed || q.o.kind === 'cow') eff = ahead * 0.8;
        if (eff < gap) { gap = eff; lv = q.v; }
      }
      let score = gap + clamp(lv, -6, 12) * 0.9 * (gap < look ? 1 : 0.3);
      score -= Math.abs(L - c.lat) * (S.heavy ? 1.6 : 0.9);
      score -= Math.abs(L - c.pref) * 0.35;
      if (!c.wrong) {
        if (L < c.hw * 0.5) pen = (c.hw * 0.5 - L) * (2.6 - c.aggr * 1.8) + 2;
        if (c.s > c.sEnd - 25 && L < 0) pen += 6;
      } else if (L > -lim + 2.5) pen = 8;
      if (c.yieldT > 0) {
        // clear the corridor the horn came from
        const d = Math.abs(L - c.yieldL);
        if (d < c.yieldW + c.hw) pen += 30 * (1 - d / (c.yieldW + c.hw + 0.5)) + 10;
      }
      if (Math.abs(L - c.latT) < 0.3) score += 1.5;
      score -= pen;
      if (score > best) { best = score; bestL = L; }
    };
    evalAt(clamp(c.latT, -lim, lim));
    evalAt(clamp(c.lat, -lim, lim));
    const r = c.yieldT > 0 ? 7 : reach;
    for (let d = 0.6; d <= r; d += 0.6) {
      if (c.lat + d <= lim) evalAt(c.lat + d);
      if (c.lat - d >= -lim) evalAt(c.lat - d);
    }
    c.latT = bestL;
  }

  drive(c, dt) {
    const S = c.spec;
    c.think -= dt;
    c.honkCd -= dt;
    if (c.yieldT > 0) c.yieldT -= dt;
    const list = this.scan(c);
    if (c.think <= 0) {
      c.think = T.trafficThinkSec * (0.7 + this.R() * 0.6);
      this.choose(c, list);
    }
    // leader in the current corridor
    let gap = 99, lead = null, lv = 0;
    for (let i = 0; i < list.length; i++) {
      const q = list[i];
      const ahead = q.s - q.hl - c.hl;
      if (q.s <= 0) continue;
      const clear = c.hw + q.hw + 0.05;
      if (Math.abs(q.l - c.lat) >= clear) continue;
      if (c.ghost > 0 && (q.o.mode === 'drive' || q.o.mode === 'turn' || ((q.o.mode === 'loose' || q.o.mode === 'parked') && !q.o.keep))) continue;
      if (ahead < gap) { gap = ahead; lead = q.o; lv = q.v; }
    }
    if (c.ghost > 0) c.ghost -= dt;

    let want = c.cruise * (c.yieldT > 0 ? 1.25 : 1) * (c.hurry || 1);
    if (c.panic > 0) { c.panic -= dt; want *= 1.3; }
    const minGap = T.trafficGapM * (S.small ? 0.7 : 1) + (lead && lead.kind === 'cow' ? 1.5 : 0);
    const room = gap - minGap;
    const safe = Math.sqrt(Math.max(0, lv) ** 2 * 0.8 + 2 * 5 * Math.max(0, room));
    want = Math.min(want, room <= 0 ? 0 : safe);

    // junction approach
    const toEnd = c.sEnd - c.s;
    if (toEnd < 22) {
      if (!c.next) this.plan(c);
      const n = c.node;
      let hold = false;
      if (n.signal && !c.ignoreRed && !signalGreen(n, c.e.axis, this.g.clock) && toEnd > -0.5) hold = true;
      c.held2 = false;
      if (!hold && toEnd < 6 && !this.mayEnter(c)) { hold = true; c.held2 = true; }
      if (hold && !c.barge && c.wait < T.trafficPatienceSec + (n.signal && !c.held2 ? 9 : 0) + c.aggr * -1.5) {
        want = Math.min(want, Math.sqrt(2 * 4 * Math.max(0, toEnd - 0.5)));
        if (toEnd < 1) want = 0;
        c.held = true;
      } else {
        c.held = false;
        if (c.turnKind !== 0) want = Math.min(want, (n.chowk ? 9 : 6.5) + Math.max(0, toEnd) * 0.5);
      }
    }

    // accelerate / brake
    const acc = S.heavy ? 1.8 : S.small ? 3.6 : 2.8;
    c.braking = want < c.v - 0.5;
    c.v = want > c.v ? Math.min(want, c.v + acc * dt) : Math.max(want, c.v - (gap < 3 ? 14 : 8) * dt);
    if (gap < 0.2 && lv <= 0.5) c.v = Math.min(c.v, 0.5);

    // sideways shuffle; even a crawling queue oozes sideways
    const maxLat = (S.heavy ? 1.0 : S.small ? 2.4 : 1.7) * (c.yieldT > 0 ? 1.7 : 1);
    const auth = clamp(0.35 + c.v * 0.3, 0, 1) * (c.v < 0.2 && c.yieldT <= 0 ? 0.25 : 1);
    let dl = clamp((c.latT - c.lat) * 2.5, -maxLat * auth, maxLat * auth);
    if (dl !== 0) {
      for (let i = 0; i < list.length; i++) {
        const q = list[i];
        if (Math.abs(q.s) < q.hl + c.hl + 0.2) {
          const sep = q.l - c.lat;
          if (sep * dl > 0 && Math.abs(sep) < c.hw + q.hw + 0.15) { dl = 0; break; }
        }
      }
    }
    c.latV = damp(c.latV, dl, 6, dt);
    c.lat += c.latV * dt;
    c.s += c.v * dt;

    // impatience
    if (c.v < 1) {
      c.wait += dt;
      if (lead && c.wait > 0.8 + (1 - c.aggr) * 2) this.honk(c, lead);
      if (c.wait > 7 && lead && lead.mode === 'drive' && lead.dir !== c.dir) { c.ghost = 2; c.wait = 0; }
      if (c.wait > 5 && lead && (lead.mode === 'loose' || lead.mode === 'parked' || lead.mode === 'turn') && !lead.keep) { c.ghost = 2.5; c.wait = 0; }
      if (c.wait > 10 && !c.held) { c.ghost = 2.5; c.wait = 0; if (lead && lead.mode !== 'drive' && !this.g.inView?.(c.x, c.z) && !c.keep) c.dead = true; }
    } else if (c.v > 3) c.wait = Math.max(0, c.wait - dt * 2);
    if (lead && gap < 10 && lv < c.cruise * 0.5 && this.R() < dt * 0.25 * (0.4 + c.aggr)) this.honk(c, lead);
    else if (this.R() < dt * T.ambientHonkPerSec) this.honk(c, lead);
    c.gap = gap; c.lead = lead;

    c.x = c.ox + c.tx * c.s + c.tz * c.lat;
    c.z = c.oz + c.tz * c.s - c.tx * c.lat;
    if (c.offX || c.offZ) { c.offX = damp(c.offX, 0, 2.5, dt); c.offZ = damp(c.offZ, 0, 2.5, dt); if (Math.abs(c.offX) + Math.abs(c.offZ) < 0.02) c.offX = c.offZ = 0; c.x += c.offX; c.z += c.offZ; }
    const yawOff = Math.atan2(c.latV, Math.max(c.v, 2.5));
    c.a = dampAngle(c.a, Math.atan2(c.tx, c.tz) + yawOff, 10, dt);
    c.steer = damp(c.steer, clamp(-c.latV * 0.4, -1, 1), 8, dt);
    c.vx = c.tx * c.v + c.tz * c.latV; c.vz = c.tz * c.v - c.tx * c.latV;
    this.roll(c, dt, -c.latV * 0.05);

    if (c.s >= c.sEnd) this.enter(c);
  }

  roll(c, dt, lean) {
    c.wheel += (c.v * dt) / 0.33;
    c.odo += c.v * dt;
    c.roll = damp(c.roll, c.spec.bike ? lean : -lean * 0.15, 5, dt);
  }

  honk(c, at) {
    if (c.honkCd > 0) return;
    c.honkCd = 2.5 + this.R() * 6;
    c.hornT = 0.35;
    this.g.emit('honk', { car: c, x: c.x, z: c.z, npc: true });
    // the driver in front sometimes obliges
    if (at && at.mode === 'drive' && at.e === c.e && at.dir === c.dir && at.yieldT <= 0 && this.R() < 0.55 && !at.spec.heavy) {
      at.yieldT = 1.6; at.yieldL = c.lat; at.yieldW = c.hw + 0.2; at.think = 0;
    }
  }

  /** The player's horn: everyone ahead shuffles out of the corridor. */
  blast(src, range = T.hornRangeM) {
    const fx = Math.sin(src.a), fz = Math.cos(src.a);
    let moved = 0;
    for (const c of this.cars) {
      if (c === src || (c.mode !== 'drive' && c.mode !== 'turn')) continue;
      const rx = c.x - src.x, rz = c.z - src.z;
      const f = rx * fx + rz * fz;
      if (f < -2 || f > range) continue;
      const l = rx * fz - rz * fx;
      if (Math.abs(l) > 4 + f * 0.3) continue;
      if (c.mode === 'turn') { c.hurry = 1.6; c.hurryT = 2; if (c.v < 2) c.ghost = 1.5; continue; }
      const along = c.tx * fx + c.tz * fz;
      if (Math.abs(along) < 0.6) continue;
      c.yieldL = (src.x - c.ox) * c.tz - (src.z - c.oz) * c.tx;
      c.yieldW = (src.hw || 0.5) + 0.9;
      // a two-wheeler-sized ask is easier; heavy vehicles only budge a little
      if (c.spec.heavy) c.yieldW *= 0.6;
      if (Math.abs(c.lat - c.yieldL) < c.yieldW + c.hw + 0.5) moved++;
      c.yieldT = T.hornYieldSec; c.think = 0;
      if (c.v < 2 && c.wait > 1) { c.ghost = 1.5; c.ignoreRed = true; c.barge = true; }
      if (along < 0) c.yieldT *= 0.8;
    }
    return moved;
  }

  plan(c) {
    const n = c.node;
    const opts = n.edges.filter((e) => e !== c.e);
    let e = c.route ? c.route(c, opts) : null;
    if (!e) {
      let total = 0;
      const w = opts.map((o) => {
        let k = o.busy * (o.axis === c.e.axis ? 1.8 : 1);
        if (c.spec.heavy && o.w < 6.5) k *= 0.3;
        total += k; return total;
      });
      const r = this.R() * total;
      e = opts[w.findIndex((q) => r <= q)] || opts[0] || c.e;
    }
    const dir = e.a === n ? 1 : -1;
    const nx = e.dx * dir, nz = e.dz * dir;
    const dot = c.tx * nx + c.tz * nz;
    const leftness = nx * c.tz - nz * c.tx; // next direction along our left
    c.next = e; c.nextDir = dir;
    c.turnKind = dot > 0.7 ? 0 : leftness > 0 ? 1 : -1;
    if (dot < -0.7) c.turnKind = 2;
  }

  mayEnter(c) {
    const here = this.atNode[c.node.id];
    if (c.node.chowk) return here.length < 16;
    if (here.length > T.trafficJunctionCap) return false;
    for (const o of here) {
      if (o.from === c.e) continue;
      // opposing straights and non-crossing lefts mix happily
      if (o.e.axis === c.e.axis && o.turnKind === 0 && c.turnKind === 0) continue;
      if (c.turnKind === 1 && o.next !== c.next) continue;
      if (o.u > 0.6) continue;
      if (c.aggr > 0.75 && here.length < 3) continue;
      return false;
    }
    return true;
  }

  enter(c) {
    if (!c.next) this.plan(c);
    const e = c.next, dir = c.nextDir, n = c.node;
    const nx = e.dx * dir, nz = e.dz * dir;
    const s0 = (dir > 0 ? e.t0 : e.t1);
    const lim = e.w - c.hw - 0.3;
    let lat = c.wrong ? -lim : clamp((c.lat / c.e.w) * e.w, Math.min(lim, c.hw * 0.6), lim);
    if (c.turnKind === 1 && !c.wrong) lat = Math.max(lat, lim * 0.6);
    const ex = n.x + nx * s0 + nz * lat, ez = n.z + nz * s0 - nx * lat;
    const pts = [];
    if (n.chowk) {
      // clockwise seen from above (x east, z south => increasing atan2(z, x))
      const a0 = Math.atan2(c.z - n.z, c.x - n.x);
      let a1 = Math.atan2(ez - n.z, ex - n.x);
      while (a1 < a0 + 0.3) a1 += Math.PI * 2;
      // kerb-side drivers keep to the outside of the ring
      const rad = clamp(RING - 3 + (Math.abs(c.lat) / c.e.w) * 7 + (c.spec.heavy ? 0 : (this.R() - 0.5) * 2), CHOWK.island + 3.5, CHOWK.ring - 3);
      const sweep = a1 - a0;
      const steps = Math.max(4, Math.ceil(sweep / 0.25));
      pts.push(c.x, c.z);
      for (let i = 1; i < steps; i++) {
        const t = i / steps, a = a0 + sweep * t;
        const r0 = Math.hypot(c.x - n.x, c.z - n.z), r1 = Math.hypot(ex - n.x, ez - n.z);
        const edge = Math.min(1, Math.min(t, 1 - t) * sweep * 2.2);
        const r = lerp(t < 0.5 ? r0 : r1, rad, edge);
        pts.push(n.x + Math.cos(a) * r, n.z + Math.sin(a) * r);
      }
      pts.push(ex, ez);
    } else {
      const d = Math.hypot(ex - c.x, ez - c.z);
      const k = c.turnKind === 0 ? d / 3 : d * 0.55;
      const p1x = c.x + c.tx * k, p1z = c.z + c.tz * k, p2x = ex - nx * k, p2z = ez - nz * k;
      const N = 10;
      for (let i = 0; i <= N; i++) {
        const t = i / N, u = 1 - t;
        pts.push(u * u * u * c.x + 3 * u * u * t * p1x + 3 * u * t * t * p2x + t * t * t * ex,
          u * u * u * c.z + 3 * u * u * t * p1z + 3 * u * t * t * p2z + t * t * t * ez);
      }
    }
    const cum = [0];
    for (let i = 2; i < pts.length; i += 2) cum.push(cum[cum.length - 1] + Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]));
    c.path = { pts, cum, len: cum[cum.length - 1], d: 0 };
    c.from = c.e; c.exitLat = lat; c.exitS = s0;
    c.mode = 'turn'; c.u = 0; c.wait = 0; c.barge = false;
    this.atNode[n.id].push(c);
  }

  turn(c, dt) {
    const P = c.path, S = c.spec;
    c.honkCd -= dt;
    if (c.ghost > 0) c.ghost -= dt;
    if (c.hurryT > 0) { c.hurryT -= dt; if (c.hurryT <= 0) c.hurry = 1; }
    let want = c.turnKind === 0 && !c.node.chowk ? c.cruise : Math.min(c.cruise, c.node.chowk ? 10 : S.heavy ? 5 : 7.5);
    want *= c.hurry || 1;
    // look along the path for anything in the way
    const fx = Math.sin(c.a), fz = Math.cos(c.a);
    const look = c.hl + 3 + c.v * 0.9;
    let gap = 99, block = null;
    this.grid.query(c.x + fx * look * 0.5, c.z + fz * look * 0.5, look + 6, this.near);
    const consider = (o) => {
      if (o === c || o.dead) return;
      const rx = o.x - c.x, rz = o.z - c.z;
      const f = rx * fx + rz * fz;
      if (f <= 0.3) return;
      const l = Math.abs(rx * fz - rz * fx);
      const ofx = Math.sin(o.a || 0), ofz = Math.cos(o.a || 0);
      const al = Math.abs(ofx * fx + ofz * fz), ac = 1 - al * al;
      const acs = Math.sqrt(Math.max(0, ac));
      const ohw = o.hw * al + o.hl * acs, ohl = o.hl * al + o.hw * acs;
      if (l > c.hw + ohw - 0.1) return;
      const sameWay = ofx * fx + ofz * fz;
      if (c.ghost > 0 && (o.mode === 'loose' || o.mode === 'parked') && !o.keep) return;
      if (o.mode === 'turn' || o.mode === 'drive') {
        if (c.ghost > 0) return;
        // mutual lock: the lower id goes first when crossing
        if (sameWay < 0.5 && o.block === c && c.id < o.id) return;
        if (sameWay < -0.5 && l > c.hw) return;
      }
      const gp = f - ohl - c.hl;
      if (gp < gap) { gap = gp; block = o; }
    };
    for (const o of this.near) consider(o);
    for (const o of this.g.obstacles) if (Math.abs(o.x - c.x) < 16 && Math.abs(o.z - c.z) < 16) consider(o);
    c.block = block;
    if (block) want = Math.min(want, Math.sqrt(2 * 5 * Math.max(0, gap - 1)));
    c.braking = want < c.v - 0.5;
    c.v = want > c.v ? Math.min(want, c.v + 3 * dt) : Math.max(want, c.v - 10 * dt);
    if (c.v < 0.8) {
      c.wait += dt;
      if (c.wait > 1 + (1 - c.aggr)) this.honk(c, null);
      if (c.wait > 2.2 + c.aggr) { c.ghost = 1.8; c.wait = 0; }
    }
    P.d += c.v * dt;
    c.u = P.d / P.len;
    if (P.d >= P.len) {
      const over = P.d - P.len;
      c.e = c.next; c.dir = c.nextDir; c.s = c.exitS + over; c.lat = c.latT = c.exitLat;
      const lim = c.e.w - c.hw - 0.3;
      c.pref = c.wrong ? -lim : clamp(c.pref, c.hw, lim);
      c.next = null; c.path = null; c.mode = 'drive'; c.latV = 0; c.wait = 0; c.block = null;
      c.ignoreRed = this.R() < 0.15 + c.aggr * 0.2;
      const a = c.a;
      this.place(c); c.a = a;
      return;
    }
    let i = 1;
    while (i < P.cum.length - 1 && P.cum[i] < P.d) i++;
    const seg = P.cum[i] - P.cum[i - 1] || 1, t = (P.d - P.cum[i - 1]) / seg;
    const x0 = P.pts[i * 2 - 2], z0 = P.pts[i * 2 - 1], x1 = P.pts[i * 2], z1 = P.pts[i * 2 + 1];
    c.x = lerp(x0, x1, t); c.z = lerp(z0, z1, t);
    const h = Math.atan2(x1 - x0, z1 - z0);
    const dh = wrap(h - c.a);
    c.a = dampAngle(c.a, h, 9, dt);
    c.steer = damp(c.steer, clamp(-dh * 4, -1, 1), 6, dt);
    c.vx = Math.sin(c.a) * c.v; c.vz = Math.cos(c.a) * c.v;
    this.roll(c, dt, clamp(-dh * 2, -0.4, 0.4));
  }

  /** Knock a kinematic driver loose into a physics body. */
  loosen(c) {
    if (c.mode === 'drive' || c.mode === 'turn') {
      c.mode = 'loose'; c.path = null; c.headA = c.a; c.looseT = 0; c.next = null;
    }
  }

  /** Try to rejoin the flow after being shunted. */
  recover(c) {
    const n = nearestEdge(c.x, c.z);
    if (n.d > 1.5 || c.wrecked) return false;
    const e = n.e;
    const fx = Math.sin(c.a), fz = Math.cos(c.a);
    const dot = fx * e.dx + fz * e.dz;
    const side = (c.x - n.x) * e.dz - (c.z - n.z) * e.dx;
    const dir = Math.abs(dot) > 0.3 ? (dot > 0 ? 1 : -1) : side >= 0 ? 1 : -1;
    const s0 = dir > 0 ? e.t0 : e.t1, s1 = e.len - (dir > 0 ? e.t1 : e.t0);
    const raw = dir > 0 ? n.s : e.len - n.s;
    if (raw < s0 - 12 || raw > s1 + 4) return false;
    const s = clamp(raw, s0, s1 - 3);
    const a = c.a, x = c.x, z = c.z;
    const keepRoute = c.route;
    this.enlist(c, e, dir, s, 0);
    c.wrong = false; c.route = keepRoute;
    c.pref = Math.abs(c.pref);
    c.lat = c.latT = clamp((x - c.ox) * c.tz - (z - c.oz) * c.tx, -e.w + c.hw, e.w - c.hw);
    this.place(c);
    // ease back onto the line instead of popping
    c.offX = x - c.x; c.offZ = z - c.z; c.x = x; c.z = z;
    c.a = a; c.v = 0.5;
    return true;
  }
}
const edgeCache = new Map();
const scanList = [], pool = [];
