// The walking-and-talking camera. While a conversation plays over a guided walk outdoors, the camera moves
// round in front of the walkers so their faces are seen, and pushing forward keeps following the path.
// Looking around or steering off the path hands the ordinary camera back.
import { TUNE } from './tune.js';
import { viewFov } from './layout.js';
import { follow, follow3, followAngle, flat, dist, heading, angle, sub, unit, along, ahead, toSegment, offset, turn, toward, clamp } from './math.js';

// [angle off the direction of travel, distance factor, lift in head heights]
const ANGLES = [[0.5, 1, 0], [0.95, 1.05, 0.2], [0.25, 0.95, -0.2], [1.3, 1.1, 0.5]];

export class Stroll {
  constructor(cam) { this.cam = cam; this.g = cam.g; this.reset(); }
  reset() { this.on = null; this.wait = 0; this.cool = 0; this.off = false; this.heard = -99; this.pals = []; this.n = 0; this.keep = null; }
  get active() { return !!this.on; }

  goal() {
    const g = this.g, m = g.ui.mark; if (!m) return null;
    const j = g.jobs.find(j => j.bot && (j.kind === 'reach' || j.kind === 'use')); if (!j) return null;
    const s = g.spot(m.at); return s.actor ? null : { pos: s.pos, kind: j.kind };
  }
  allowed() {
    const g = this.g, c = this.cam, p = g.player, S = g.sys;
    if (!TUNE.strollCam || g.o.strollCam === false || this.off || c.opts.stroll === false || c.opts.fixedYaw !== undefined || c.opts.target || c.opts.autoTurn === false) return false;
    if (!p || p.mode !== 'walk' || !g.free || g.quick || g.chapter?.mode || g.ui.game || g.ui.choice || g.ui.prompt || g.ui.timer || c.group) return false;
    if (!S?.walkOnly || S.fight || S.watchers?.length || S.hazards?.length) return false;
    return !!g.world.terrain && !g.set?.env?.interior;
  }
  listen() {
    const g = this.g, p = g.player, a = g.line?.by;
    if (!a || !p || a.info.neck) return;
    const near = o => o && o !== p && !o.gone && o.visible && !o.info.neck && flat(o.pos, p.pos) < TUNE.strollNearM;
    let pal = a !== p ? a : g.actor(g.line.to) || (a.gaze?.who ? a.gaze : null);
    if (!near(pal)) { pal = null; let bd = TUNE.strollNearM; for (const o of g.actors.values()) if (near(o) && (o.leader?.a === p || this.pals.includes(o) || (o.heardAt ?? -99) > g.clock - 20)) { const d = flat(o.pos, p.pos); if (d < bd) { bd = d; pal = o; } } }
        if (!near(pal)) return;
    this.heard = g.clock;
    if (!this.pals.includes(pal)) this.pals.push(pal);
    this.pals = this.pals.filter(o => near(o) || this.on?.cast.includes(o));
  }

  // Direction the stick means while the camera is in front. Returns a yaw for "forward".
  steerYaw() { return this.on ? this.on.steer : this.keep ?? this.cam.yaw; }
  // Arrived at something to use: don't walk through it.
  arrived() { const S = this.on; return !!S && S.goal.kind === 'use' && !!this.g.ui.use && flat(this.g.player.pos, S.aim) < 1.3 * this.g.player.pace; }

  update(rdt) {
    const g = this.g, c = this.cam, inp = g.input, p = g.player;
    if (this.keep !== null && Math.hypot(inp.x, inp.y) < 0.2) this.keep = null;
    if (!rdt) return this.on;
    this.listen();
    const ok = this.allowed(), G = ok && this.goal(), talking = g.clock - this.heard < TUNE.strollLingerSec;
    const S = this.on;
    if (!S) {
      this.cool -= rdt;
      if (!talking && g.clock - this.heard > 8) { this.off = false; this.pals = []; }
      const mag = Math.hypot(inp.x, inp.y);
      let go = ok && G && g.line?.by && this.pals.length && this.cool <= 0 && c.idle > 2.5 && flat(p.pos, G.pos) > TUNE.strollMinM && !c.blendNow;
      if (go && !g.auto) go = mag > 0.3 && inp.y > 0.5 && Math.abs(angle(Math.atan2(p.dir[0], p.dir[2]) - heading(p.pos, G.pos))) < 0.7;
      this.wait = go ? this.wait + rdt : 0;
      if (this.wait > TUNE.strollAfterSec) { this.wait = 0; if (!this.enter(G)) this.cool = 3; }
      return this.on;
    }
    S.t += rdt; S.age += rdt;
    if (G) { S.lost = 0; S.goal = G; } else S.lost += rdt;
    if (!ok || S.lost > 0.6 || !talking || S.cast[0] !== p) return this.leave(ok ? 2 : 0.5);
    if (!g.auto) {
      S.look = Math.max(0, S.look - rdt * 0.3) + Math.abs(inp.lookX) + Math.abs(inp.lookY) * 0.5;
      const mag = Math.hypot(inp.x, inp.y), astray = mag > 0.4 && inp.y < 0.35 * mag;
      S.astray = astray ? S.astray + rdt : Math.max(0, S.astray - rdt);
      if (S.look > TUNE.strollLookRad || S.astray > TUNE.strollLeaveSec) { this.off = true; return this.leave(6, true); }
      S.idle = mag < 0.2 && !g.ui.use ? S.idle + rdt : 0;
      if (S.idle > 2.5 && !g.ui.hint) g.hint('Hold {up} to walk on', 4);
    }
    // steering follows the route to the goal
    if ((S.re -= rdt) <= 0 || S.aim !== S.goal.pos && flat(S.aim, S.goal.pos) > 0.5) { S.re = 1; S.aim = [...S.goal.pos]; S.route = g.world.route(p.pos, S.aim, p.r); }
    while (S.route.length > 1 && flat(p.pos, S.route[0]) < 0.8) S.route.shift();
    const left = flat(p.pos, S.aim);
    if (left > 0.6) S.steer = followAngle(S.steer, heading(p.pos, S.route[0]), left < 3 ? 8 : 4, rdt);
    if (left > 6) S.head = followAngle(S.head, heading(p.pos, S.aim), 0.8, rdt);
    // a fresh angle now and then, on a new line
    const L = g.line;
    if ((S.age > TUNE.strollCutSec && L && L.t < 0.15) || S.age > TUNE.strollCutSec * 1.8) { if (!this.take()) S.age = TUNE.strollCutSec * 0.6; }
    return this.frame(rdt);
  }

  enter(G) {
    const g = this.g, p = g.player, h = heading(p.pos, G.pos);
    this.on = { t: 0, age: 0, lost: 0, look: 0, astray: 0, idle: 0, re: 1, goal: G, aim: [...G.pos], route: g.world.route(p.pos, G.pos, p.r), steer: h, head: h, cast: [p], side: 0 };
    this.on.steer = heading(p.pos, this.on.route[0]);
    if (!this.take()) { this.on = null; return false; }
    this.keep = null;
    if (!g.auto && !g.memory.taughtStroll) { g.memory.taughtStroll = 1; g.hint('Hold {up} to walk on. Steer away to roam.', 5); }
    return true;
  }
  leave(cool, byHand) {
    const c = this.cam, S = this.on, g = this.g; this.release(); this.on = null; this.cool = cool; this.wait = 0;
    c.yaw = S.steer; c.pitch = c.opts.pitch ?? -0.18; c.pivot = null; c.cur = undefined; c.blur = 0; c.cut(0);
    if (byHand) c.idle = 0;
    if (!g.auto && Math.hypot(g.input.x, g.input.y) > 0.2) this.keep = S.steer;
    return null;
  }
  release() { for (const o of this.on?.cast || []) if (o.abreast) { o.abreast = null; o.abV = undefined; if (!o.goal) o.speed = 0; } }
  drop() { if (this.on) { this.release(); this.cam.yaw = this.on.steer; this.on = null; this.cool = 1; } this.keep = null; this.wait = 0; }

  // Companions walk shoulder to shoulder with the hero while this camera is on them.
  keepUp(a, dt, i) {
    const S = this.on, p = this.g.player;
    if (!S || !p || a.mode !== 'walk' || a.brain || a.gone) { a.abreast = null; a.abV = undefined; return false; }
    const G = a.goal;
    // A script sending them somewhere else wins.
    if (G && !G.soft && (flat(a.path.at(-1), p.pos) > 7 || G.direct)) { a.abreast = null; a.abV = undefined; return false; }
    if (G && !G.soft) { const d = G.done; a.goal = a.path = null; d?.(true); }
    else if (G) a.goal = a.path = null;
    a.speed = a.abV ?? a.speed;
    const h = S.head, W = this.g.world;
    let to = this.slot(a, i);
    if ((a.abT = (a.abT || 0) - dt) <= 0) { a.abT = 0.4; a.abOk = W.walkable(p.pos, to, Math.min(a.r, 0.4)); }
    if (a.abOk === false) to = this.slot(a, i, true);
    const d = flat(a.pos, to), moving = p.speed > 0.3;
    const f0 = ahead(h), lead = (to[0] - a.pos[0]) * f0[0] + (to[2] - a.pos[2]) * f0[2];
    const want = moving ? clamp(p.speed + lead * 1.8 + (d - Math.abs(lead)) * 0.8, 0, TUNE.runMps * a.pace) : d > 0.7 ? clamp(d * 1.5, 0.8, 3 * a.pace) : 0;
    a.speed = a.abV = toward(a.speed, want, 8 * dt);
    if (d > 0.05 && a.speed > 0.01) {
      let vx = (to[0] - a.pos[0]) / d, vz = (to[2] - a.pos[2]) / d;
      if (moving && d < 1) { const f = ahead(h), k = 1 - d; vx = vx * (1 - k) + f[0] * k; vz = vz * (1 - k) + f[2] * k; const l = Math.hypot(vx, vz) || 1; vx /= l; vz /= l; }
      const st = Math.min(a.speed * dt, moving ? 1 : d);
      a.pos[0] += vx * st; a.pos[2] += vz * st; W.push(a.pos, Math.min(a.r, 0.5) * 0.8);
      a.yaw = turn(a.yaw, Math.atan2(vx, vz), 6 * dt); a.dir = ahead(a.yaw);
    } else a.yaw = turn(a.yaw, heading(a.pos, p.pos), 4 * dt);
    return true;
  }
  // The first companion takes the side toward the camera when smaller, the far side otherwise.
  slot(a, i, behind) {
    const S = this.on, p = this.g.player, gap = p.r + a.r + TUNE.strollGapM, first = (S.cast[1]?.h ?? 0) < p.h ? -S.side : S.side, sd = i % 2 ? -first : first;
    return behind ? offset(p.pos, S.head, sd * gap * 0.5, 0, -gap - 0.6 - i) : offset(p.pos, S.head, sd * gap, 0, i ? -0.9 : 0.3);
  }
  cast() {
    const p = this.g.player, L = [p];
    const add = o => { if (!L.includes(o) && !o.gone && o.visible && !o.info.neck && flat(o.pos, p.pos) < TUNE.strollNearM && L.length < 3) L.push(o); };
    this.pals.forEach(add);
    for (const o of this.g.actors.values()) if (o.leader?.a === p) add(o);
    return L;
  }
  // Pick the clearest of a few angles, looking a little way down the path too.
  take() {
    const S = this.on, g = this.g, cast = this.cast(), p = cast[0];
    if (cast.length < 2) return false;
    // Prefer the side the smaller walker is on, so nobody hides behind the ogre.
    const o = cast[1], rel = angle(heading(p.pos, o.pos) - S.head), pref = S.side || ((o.h < p.h) === rel > 0 ? 1 : -1);
    let best = null;
    search: for (let k = 0; k < ANGLES.length; k++) for (const sd of [pref, -pref]) {
      const i = (this.n + k) % ANGLES.length, [an, z, lift] = ANGLES[i];
      let cost = k * 0.12 + (sd === pref ? 0 : S.side ? 0.8 : 0.35);
      for (const fwd of [0, 4]) {
        const sh = ahead(S.head).map(v => v * fwd), V = this.place(cast, S.head + an * sd, z, lift, sh);
        cost += V.cost;
      }
      if (!best || cost < best.cost) best = { cost, an, z, lift, sd, i };
      if (cost < 0.3) break search;
    }
    if (best.cost > 1.2) return false;
    this.n = best.i + 1;
    for (const o of S.cast) o.abreast = null;
    Object.assign(S, { cast, side: best.sd, an: best.an, z: best.z, lift: best.lift, age: 0, mid: null, d: null, blocked: 0 });
    cast.slice(1).forEach((o, i) => {
      if (o.mount || o.mode !== 'walk' || o.brain || (o.goal && !o.goal.soft && (flat(o.path.at(-1), p.pos) > 7 || o.goal.direct))) return;
      o.abreast = (a, dt) => this.keepUp(a, dt, i); o.abV = o.speed; o.abT = 0;
      // Stragglers fall in on the cut.
      const to = this.slot(o, i);
      if (flat(o.pos, to) > 3 && g.world.walkable(p.pos, to, Math.min(o.r, 0.4))) { if (o.goal && !o.goal.soft) { const d = o.goal.done; o.goal = o.path = null; d?.(true); } o.goal = o.path = null; o.place(to, S.head); }
    });
    this.cam.cut(0); this.frame(0);
    return true;
  }
  place(cast, yaw, z, lift, sh = [0, 0, 0]) {
    const g = this.g, fov = TUNE.strollFovDeg, t = Math.tan(viewFov(fov, g.aspect) / 114.6), asp = Math.min(2, g.aspect);
    const E = cast.map(a => [a.eye[0] + sh[0], a.eye[1], a.eye[2] + sh[2]]);
    // Stragglers pull the frame only so far from the hero.
    for (let i = 1; i < E.length; i++) { const l = flat(E[0], E[i]), m = TUNE.strollSpanM; if (l > m) { E[i][0] = E[0][0] + (E[i][0] - E[0][0]) * m / l; E[i][2] = E[0][2] + (E[i][2] - E[0][2]) * m / l; } }
    const big = Math.max(...cast.map(a => a.headSize));
    const r = [Math.cos(yaw), 0, -Math.sin(yaw)], f = ahead(yaw);
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, top = -Infinity, bot = Infinity;
    cast.forEach((a, i) => {
      const e = E[i], hs = a.headSize, x = e[0] * r[0] + e[2] * r[2], d = e[0] * f[0] + e[2] * f[2], w = Math.max(hs * 1.5, a.r * 1.1);
      x0 = Math.min(x0, x - w); x1 = Math.max(x1, x + w); z0 = Math.min(z0, d); z1 = Math.max(z1, d);
      top = Math.max(top, e[1] + hs * 1.25); bot = Math.min(bot, Math.max(a.pos[1], e[1] - Math.max(hs * 2.6, big * 2.2)));
    });
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, look = [r[0] * cx + f[0] * cz, (top + bot) / 2 - (top - bot) * (asp < 1 ? 0.45 : 0.08), r[2] * cx + f[2] * cz];
    let d = Math.max(big * 6, (x1 - x0) * 1.3 / (2 * t * asp), (top - bot) * 1.3 / (2 * t)) * z * TUNE.strollZoom + (z1 - z0) * 0.3;
    d = Math.min(d, big * 14 + 2);
    let pos = along(look, f, d); pos[1] = look[1] + big * (0.35 + lift);
    let cost = 0;
    const dir = sub(pos, look), l = Math.hypot(...dir), hit = g.world.ray(look, unit(dir), l + 0.3, true);
    if (hit) { cost += 0.4 + 2 * (1 - hit.t / l); pos = along(look, unit(dir), Math.max(1, hit.t - 0.35)); }
    const gy = g.world.base(pos[0], pos[2]); if (gy !== null && pos[1] < gy + 0.5) pos[1] = gy + 0.5;
    for (const e of E) cost += (g.world.veiled?.(e, pos) || 0) * 0.7;
    for (const q of g.props.values()) {
      if (!q.visible || q.broken || q.col || q.size[1] * q.scale < 1.2) continue;
      const rr = Math.max(q.size[0], q.size[2]) * q.scale * 0.5, s = toSegment(q.pos[0], q.pos[2], look, pos);
      if (s.t > 0.1 && s.d < rr + 0.6 && q.pos[1] + q.size[1] * q.scale > look[1] - 0.8) cost += 0.8;
    }
    // one walker hiding another
    for (let i = 0; i < E.length; i++) for (let j = 0; j < E.length; j++) if (i !== j) {
      const di = dist(E[i], pos), dj = dist(E[j], pos); if (dj > di) continue;
      const u = unit(sub(E[i], pos)), v = sub(E[j], pos), k = v[0] * u[0] + v[1] * u[1] + v[2] * u[2];
      if (dist(along(pos, u, k), E[j]) < cast[j].r + cast[i].headSize * 0.5) cost += 0.5;
    }
    return { pos, look, fov, cost, d };
  }
  frame(rdt) {
    const S = this.on, c = this.cam, g = this.g;
    const cast = S.cast.filter(a => !a.gone && a.visible && flat(a.pos, S.cast[0].pos) < TUNE.strollNearM * 1.3);
    const drift = Math.sin(S.age * 0.15) * 0.12 * (g.o.motion ?? 1);
    const V = this.place(cast, S.head + (S.an + drift) * S.side, S.z * (1 - Math.min(0.08, S.age * 0.008)), S.lift);
    const snap = !S.mid || !rdt;
    S.mid = snap ? V.look : [follow(S.mid[0], V.look[0], 6, rdt), follow(S.mid[1], V.look[1], 3, rdt), follow(S.mid[2], V.look[2], 6, rdt)];
    const off = sub(V.pos, V.look);
    S.off = snap ? off : follow3(S.off, off, Math.hypot(...off) < Math.hypot(...S.off) - 0.5 ? 6 : 1.5, rdt);
    const sp = g.line?.by; if (sp && !S.cast.includes(sp) && S.age > 2 && this.pals.includes(sp) && this.take()) return S;
    S.blocked = V.cost > 1.3 ? S.blocked + rdt : Math.max(0, S.blocked - rdt);
    if (S.blocked > 0.8 && S.age > 1.5) { S.blocked = 0; if (this.take()) return S; return this.leave(4); }
    S.view = { pos: [S.mid[0] + S.off[0], S.mid[1] + S.off[1], S.mid[2] + S.off[2]], look: S.mid, fov: V.fov };
    c.yaw = S.steer; c.blur = TUNE.strollBlur; c.focus = dist(S.view.pos, S.mid);
    return S;
  }
}
