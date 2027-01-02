// The walking-and-talking camera. While a conversation plays over a guided walk outdoors, the camera moves
// round in front of the walkers so their faces are seen, and pushing forward keeps following the path.
// Looking around or steering off the path hands the ordinary camera back.
// Talk in one place, or while keeping after someone, gets a loose two-shot with ordinary steering.
import { TUNE } from './tune.js';
import { viewFov } from './layout.js';
import { follow, follow3, followAngle, flat, dist, heading, angle, sub, unit, along, ahead, toSegment, offset, turn, toward, clamp } from './math.js';

// [angle off the direction of travel, distance factor, lift in head heights]
const ANGLES = [[0.5, 1, 0], [0.95, 1.05, 0.2], [0.25, 0.95, -0.2], [1.3, 1.1, 0.5]];
// For talk in one place: angle off the line from the listener to the speaker.
const CHAT = [[0.8, 1, 0.1], [1.2, 1, 0.3], [0.55, 1.05, -0.1], [1.6, 1, 0.2]];

export class Stroll {
  constructor(cam) { this.cam = cam; this.g = cam.g; this.reset(); }
  reset() { this.on = null; this.wait = 0; this.cool = 0; this.off = false; this.heard = -99; this.pals = []; this.n = 0; this.keep = null; this.held = 0; this.wait2 = 0; }
  get active() { return !!this.on; }
  get guided() { return !!this.on && !this.on.loose; }

  goal() {
    const g = this.g, m = g.ui.mark; if (!m) return null;
    const j = g.jobs.find(j => j.bot && (j.kind === 'reach' || j.kind === 'use')); if (!j) return null;
    const s = g.spot(m.at); return s.actor ? null : { pos: s.pos, kind: j.kind };
  }
  calm() {
    const g = this.g, c = this.cam, p = g.player, S = g.sys;
    if (!TUNE.strollCam || g.o.strollCam === false || this.off || c.opts.stroll === false || c.opts.watch || c.opts.fixedYaw !== undefined || c.opts.target || c.opts.autoTurn === false) return false;
    if (!p || p.mode !== 'walk' || !g.free || g.quick || g.chapter?.mode || g.ui.game || g.ui.choice || g.ui.prompt || g.ui.timer || c.group) return false;
    return !!S && !S.fight && !S.watchers?.length && !S.hazards?.length;
  }
  allowed() {
    const g = this.g, c = this.cam;
    if (!this.calm() || !g.sys.walkOnly) return false;
    if (c.opts.stroll) return true;
    const B = g.world.bounds; return (!!g.world.terrain && !g.set?.env?.interior) || Math.min(B[3] - B[0], B[5] - B[2]) >= TUNE.strollHallM;
  }
  // What keeps the hero near their company: 'stay' with nothing to do, or 'after' when following them.
  errand() {
    const g = this.g, p = g.player; if (!TUNE.chatCam || !this.calm() || (p.f && p.f.st !== 'idle')) return null;
    const j = g.jobs.find(j => j.bot); if (!j) return g.ui.mark ? null : 'stay';
    const m = g.ui.mark; if (!m || !/^(reach|use|pursue)$/.test(j.kind)) return null;
    const s = g.spot(m.at);
    return s.actor && this.pals.includes(s.actor) && flat(s.pos, p.pos) < TUNE.chatFarM * 1.4 ? 'after' : null;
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
  steerYaw() { return this.guided ? this.on.steer : this.keep ?? this.cam.yaw; }
  // Arrived at something to use: don't walk through it.
  arrived() { const S = this.on; return this.guided && S.goal.kind === 'use' && !!this.g.ui.use && flat(this.g.player.pos, S.aim) < 1.3 * this.g.player.pace; }

  update(rdt) {
    const g = this.g, c = this.cam, inp = g.input, p = g.player;
    const mag = Math.hypot(inp.x, inp.y);
    if (this.keep !== null && (mag < 0.2 || (this.on?.loose && Math.abs(angle(Math.atan2(inp.x, inp.y) - this.held)) > 0.8))) this.keep = null;
    if (!rdt) return this.on;
    this.listen();
    const ok = this.allowed(), G = ok && this.goal(), talking = g.clock - this.heard < TUNE.strollLingerSec;
    const S = this.on;
    if (S?.loose) return this.chat(rdt, mag, G);
    if (!S) {
      this.cool -= rdt;
      if (!talking && g.clock - this.heard > 8) { this.off = false; this.pals = []; }
      let go = ok && G && g.line?.by && this.pals.length && this.cool <= 0 && c.idle > 2.5 && flat(p.pos, G.pos) > TUNE.strollMinM && !c.blendNow;
      if (go && !g.auto) go = mag > 0.3 && inp.y > 0.5 && Math.abs(angle(Math.atan2(p.dir[0], p.dir[2]) - heading(p.pos, G.pos))) < 0.7;
      this.wait = go ? this.wait + rdt : 0;
      if (this.wait > TUNE.strollAfterSec) { this.wait = 0; if (!this.enter(G)) this.cool = 3; return this.on; }
      const L = g.line, E = !go && L?.by && this.pals.length && this.cool <= 0 && c.idle > 2.5 && !c.blendNow && (this.wait2 > 0 || L.dur - L.t > TUNE.chatMinSec || g.jobs.some(j => j.kind === 'pursue')) ? this.errand() : null;
      const pal = E && this.pals.find(o => !o.gone && o.visible && !o.mount && flat(o.pos, p.pos) < TUNE.chatNearM * (E === 'after' ? 1.3 : 1));
      const still = E === 'after' ? p.speed < TUNE.runMps * p.pace * 0.85 : p.speed < 0.6 * p.pace;
      this.wait2 = pal && still ? this.wait2 + rdt : 0;
      if (this.wait2 > TUNE.chatAfterSec) { this.wait2 = 0; if (!this.settle(E)) this.cool = 3; }
      return this.on;
    }
    S.t += rdt; S.age += rdt;
    if (G) { S.lost = 0; S.goal = G; } else S.lost += rdt;
    if (!ok || S.lost > 0.6 || !talking || S.cast[0] !== p) {
      // Arriving mid-conversation keeps the shot.
      const E = talking && S.cast[0] === p && g.line && g.line.dur - g.line.t > 1 ? this.errand() : null;
      if (E && S.cast.length > 1) { this.release(); this.hold(mag); Object.assign(S, { loose: E, home: [...p.pos], head: S.head + S.an * S.side - CHAT[0][0] * S.side, an: CHAT[0][0], astray: 0, lost: 0, flip: 0, away: 0 }); return this.frame(rdt); }
      return this.leave(ok ? 2 : 0.5);
    }
    if (!g.auto) {
      S.look = Math.max(0, S.look - rdt * 0.3) + Math.abs(inp.lookX) + Math.abs(inp.lookY) * 0.5;
      const astray = mag > 0.4 && inp.y < 0.35 * mag;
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
  // A stick held across a cut keeps its meaning.
  hold(mag) { const i = this.g.input; if (!this.g.auto && mag > 0.2) { this.keep = this.steerYaw(); this.held = Math.atan2(i.x, i.y); } }
  settle(E) {
    const g = this.g, p = g.player, i = g.input;
    this.on = { loose: E, t: 0, age: 0, lost: 0, look: 0, astray: 0, idle: 0, home: [...p.pos], steer: this.cam.yaw, head: 0, cast: [p], side: 0 };
    const was = this.cam.yaw;
    if (!this.take()) { this.on = null; this.cam.yaw = was; return false; }
    const mag = Math.hypot(i.x, i.y); if (!g.auto && mag > 0.2) { this.keep = was; this.held = Math.atan2(i.x, i.y); }
    return true;
  }
  chat(rdt, mag, G) {
    const g = this.g, S = this.on, p = g.player, inp = g.input, c = this.cam;
    S.t += rdt; S.age += rdt;
    if (S.cast[0] !== p) return this.leave(0.5);
    const E = this.errand(), talking = g.clock - this.heard < TUNE.chatLingerSec;
    if (E) { if (E !== S.loose) S.home = [...p.pos]; S.loose = E; S.lost = 0; } else S.lost += rdt;
    if (S.lost > 0.4 || (!E && !this.calm()) || !talking) {
      if (talking && G && flat(p.pos, G.pos) > TUNE.strollMinM && (g.auto || inp.y > 0.5)) { this.on = null; this.keep = null; if (this.enter(G)) return this.on; this.on = S; }
      return this.leave(this.calm() ? 1.5 : 0.5);
    }
    const o = S.cast.slice(1).find(o => !o.gone && o.visible);
    if (!o || flat(o.pos, p.pos) > TUNE.chatFarM * (S.loose === 'after' ? 1.5 : 1)) return this.leave(2);
    if (!g.auto) {
      S.look = Math.max(0, S.look - rdt * 0.3) + Math.abs(inp.lookX) + Math.abs(inp.lookY) * 0.5;
      const off = (S.loose === 'stay' && flat(p.pos, S.home) > TUNE.chatWanderM * p.pace) || p.speed > TUNE.jogMps * p.pace * 1.2;
      if (S.look > TUNE.strollLookRad || off) { this.off = true; return this.leave(6, true); }
    }
    const L = g.line, sp = L?.by;
    // An idle hero turns to whoever they are talking with.
    if (sp && p.speed < 0.2 && mag < 0.2 && p.facing === null && !p.data.still && !p.goal && (sp === p || S.cast.includes(sp))) {
      const b = sp === p ? (S.cast.includes(p.glance) ? p.glance : o) : sp, y = heading(p.pos, b.pos);
      if (Math.abs(angle(y - p.yaw)) > 1.1 && S.t > 0.3) p.turn(y);
    }
    if (sp && S.cast.includes(sp)) { const to = unit(sub(c.pos, sp.eye)); S.away = Math.sin(sp.yaw) * to[0] + Math.cos(sp.yaw) * to[2] < -0.35 ? (S.away || 0) + rdt * (sp.speed > 0.5 ? 0.6 : 1) : 0; }
    if (S.away > 1 && S.age > 1.5 && L && L.dur - L.t > 1.2) { S.away = 0; if (this.take()) return S; }
    if ((S.age > TUNE.chatCutSec && L && L.t < 0.15 && L.dur > 1.5) || S.age > TUNE.chatCutSec * 2.5) { if (!this.take()) S.age = TUNE.chatCutSec * 0.6; return S; }
    return this.frame(rdt);
  }
  leave(cool, byHand) {
    const c = this.cam, S = this.on, g = this.g; this.release(); const was = this.steerYaw(); this.on = null; this.cool = cool; this.wait = this.wait2 = 0;
    c.yaw = S.loose ? (g.ui.mark && flat(g.spot(g.ui.mark.at).pos, S.cast[0].pos) > 2 ? heading(S.cast[0].pos, g.spot(g.ui.mark.at).pos) : S.steer) : S.steer; c.pitch = c.opts.pitch ?? -0.18; c.pivot = null; c.cur = undefined; c.blur = 0; c.cut(0);
    if (byHand) c.idle = 0;
    if (!g.auto && Math.hypot(g.input.x, g.input.y) > 0.2) this.keep = S.loose ? was : S.steer;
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
      const q = [a.pos[0] + vx * st, a.pos[1], a.pos[2] + vz * st]; W.push(q, Math.min(a.r, 0.5) * 0.8);
      if (!W.terrain && W.floor === null) { const gr = W.ground(q[0], q[1], q[2], 0.5); if (!gr || gr.y < q[1] - 0.8) { a.speed = a.abV = 0; return true; } }
      a.pos[0] = q[0]; a.pos[2] = q[2];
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
    if (S.loose) return this.takeChat(cast);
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
  takeChat(all) {
    const S = this.on, g = this.g, c = this.cam, p = all[0], sp = g.line?.by;
    let cast = all.filter(o => o === p || (!o.mount && flat(o.pos, p.pos) < (this.pals.includes(o) ? TUNE.chatFarM : 4))); if (cast.length < 2) return false;
    const lead = g.ui.mark && g.spot(g.ui.mark.at).actor, main = [sp, lead, p.glance].find(o => o && o !== p && cast.includes(o));
    if (main) { cast.splice(cast.indexOf(main), 1); cast.splice(1, 0, main); }
    cast = cast.filter((o, i) => i < 2 || (S.loose !== 'after' && flat(o.pos, p.pos) < 3.5 && flat(o.pos, cast[1].pos) < 3.5));
    const o = cast[1], [who, other] = sp === p ? [p, o] : [o, p];
    // Face the speaker, keeping to the side of the pair the camera is on.
    const faceOf = (a, b) => typeof a.facing === 'number' ? a.facing : a.facing ? heading(a.pos, g.spot(a.facing).pos) : a === p && a.speed < 0.2 && !a.data.still ? heading(a.pos, b.pos) : a.yaw;
    const fw = faceOf(who, other), fo = faceOf(other, who);
    let h = heading(who.pos, other.pos);
    if (Math.abs(angle(h - fw)) > 1.2) h = fw + Math.sign(angle(h - fw)) * 0.4;
    const axis = heading(p.pos, o.pos), flip = who === p ? 1 : -1;
    const pref = S.flip ? S.flip * flip : (angle(heading(p.pos, c.pos) - axis) >= 0 ? 1 : -1) * flip;
    // Look a little way ahead when following someone on the move.
    const dest = S.loose === 'after' && o.goal && o.path?.at(-1), run = dest ? flat(o.pos, dest) : 0, soon = run > 1 ? ahead(heading(o.pos, dest)).map(v => v * Math.min(run, 3.5)) : null;
    let best = null;
    search: for (let k = 0; k < CHAT.length; k++) for (const sd of [pref, -pref]) {
      const i = (this.n + k) % CHAT.length, [an, z, lift] = CHAT[i], V = this.place(cast, h + an * sd, z, lift);
      if (soon) { let w = 0; for (const u of [0.5, 1]) { const F = this.place(cast, h + an * sd, z, lift, soon.map(v => v * u)); w = Math.max(w, this.cam.crowd(F.pos, F.look, F.fov, c => cast.includes(c) || c.leader?.a === p)); } V.cost += w * 0.7; }
      const seen = (a, y) => Math.cos(heading(a.pos, V.pos) - y);
      const cost = k * 0.1 + (sd === pref ? 0 : 0.5) + V.cost + Math.max(0, 0.2 - seen(who, fw)) * 1.2 + Math.max(0, -0.2 - seen(other, fo)) * 0.5;
      if (!best || cost < best.cost) best = { cost, an, z, lift, sd, i };
      if (cost < 0.3) break search;
    }
    if (best.cost > 1.2) return false;
    this.n = best.i + 1;
    if (S.view) this.hold(Math.hypot(g.input.x, g.input.y));
    Object.assign(S, { cast, head: h, side: best.sd, flip: best.sd * flip, an: best.an, z: best.z, lift: best.lift, age: 0, mid: null, blocked: 0, away: 0 });
    c.cut(0); this.frame(0);
    return true;
  }
  place(cast, yaw, z, lift, sh = [0, 0, 0]) {
    const g = this.g, fov = TUNE.strollFovDeg, t = Math.tan(viewFov(fov, g.aspect) / 114.6), asp = Math.min(2, g.aspect);
    const E = cast.map(a => [a.eye[0] + sh[0], a.eye[1], a.eye[2] + sh[2]]);
    // Stragglers pull the frame only so far from the hero.
    for (let i = 1; i < E.length; i++) { const l = flat(E[0], E[i]), m = this.on?.loose ? TUNE.chatSpanM : TUNE.strollSpanM; if (l > m) { E[i][0] = E[0][0] + (E[i][0] - E[0][0]) * m / l; E[i][2] = E[0][2] + (E[i][2] - E[0][2]) * m / l; } }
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
    d = Math.min(d, big * (this.on?.loose ? 18 : 14) + 2);
    if (asp < 1) look[1] = Math.min(look[1], (top + bot) / 2 - TUNE.tallLift * t * d);
    let pos = along(look, f, d); pos[1] = look[1] + big * (0.35 + lift);
    let cost = 0;
    const dir = sub(pos, look), l = Math.hypot(...dir), hit = g.world.ray(look, unit(dir), l + 0.3, true);
    let fv = fov;
    if (hit) {
      const nd = Math.max(1, hit.t - 0.35); pos = along(look, unit(dir), nd);
      if (this.on?.loose) { fv = clamp(2 * Math.atan(Math.tan(fov / 114.6) * l / nd) * 57.3, fov, 62); cost += 0.3 + 2.2 * Math.max(0, 1 - nd / l - 0.25); }
      else cost += 0.4 + 2 * (1 - hit.t / l);
    }
    const gy = g.world.base(pos[0], pos[2]); if (gy !== null && pos[1] < gy + 0.5) pos[1] = gy + 0.5;
    for (const e of E) cost += (g.world.veiled?.(e, pos) || 0) * 0.7;
    for (const q of g.props.values()) {
      if (!q.visible || q.broken || q.col || q.size[1] * q.scale < 1.2) continue;
      const rr = Math.max(q.size[0], q.size[2]) * q.scale * 0.5, s = toSegment(q.pos[0], q.pos[2], look, pos);
      if (s.t > 0.1 && s.d < rr + 0.6 && q.pos[1] + q.size[1] * q.scale > look[1] - 0.8) cost += 0.8;
    }
    if (this.on?.loose) cost += this.cam.crowd(pos, look, fv, c => cast.includes(c) || c.leader?.a === cast[0]) * 0.9;
    // one walker hiding another
    for (let i = 0; i < E.length; i++) for (let j = 0; j < E.length; j++) if (i !== j) {
      const di = dist(E[i], pos), dj = dist(E[j], pos); if (dj > di) continue;
      const u = unit(sub(E[i], pos)), v = sub(E[j], pos), k = v[0] * u[0] + v[1] * u[1] + v[2] * u[2];
      if (dist(along(pos, u, k), E[j]) < cast[j].r + cast[i].headSize * 0.5) cost += 0.5;
    }
    return { pos, look, fov: fv, cost, d };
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
    S.fov = snap ? V.fov : follow(S.fov, V.fov, 2, rdt);
    S.blocked = V.cost > 1.3 ? S.blocked + rdt : Math.max(0, S.blocked - rdt);
    if (S.blocked > 0.8 && S.age > 1.5) { S.blocked = 0; if (this.take()) return S; return this.leave(4); }
    S.view = { pos: [S.mid[0] + S.off[0], S.mid[1] + S.off[1], S.mid[2] + S.off[2]], look: S.mid, fov: S.fov };
    c.yaw = S.loose ? S.head + S.an * S.side + Math.PI : S.steer; c.blur = TUNE.strollBlur; c.focus = dist(S.view.pos, S.mid);
    return S;
  }
}
