// The camera for talk during play. While a conversation plays over a guided walk, the camera moves round in front
// of the walkers so their faces are seen, and pushing forward keeps following the path.
// Looking around or steering off the path hands the ordinary camera back.
// Talk in one place, or while keeping after someone, is covered with ordinary steering.
// Coverage alternates between the group and closer shots of whoever speaks, and cuts away to a speaker far off.
import { TUNE } from './tune.js';
import { viewFov } from './layout.js';
import { follow, follow3, followAngle, flat, dist, heading, angle, sub, unit, along, ahead, toSegment, offset, turn, toward, clamp, mix } from './math.js';

// [angle off the direction of travel, distance factor, lift in head heights]
const ANGLES = [[0.5, 1, 0], [0.95, 1.05, 0.2], [0.25, 0.95, -0.2], [1.3, 1.1, 0.5]];
// For talk in one place: angle off the line from the speaker to the listener.
const CHAT = [[0.8, 1, 0.1], [1.2, 1, 0.3], [0.55, 1.05, -0.1], [1.6, 1, 0.2]];
const AHEAD = [[0.75, 1.05, 0.2], [1.05, 1.05, 0.3], [0.5, 1.1, 0.1], [1.35, 1.05, 0.4]];
const SINGLE = [[0.5, 1, 0], [0.75, 1, 0.1], [0.3, 1, -0.1], [1.05, 1.05, 0.2]];
// Behind a walker, on whoever they carry over a shoulder.
const BEHIND = [[0.3, 1.3, 0.1], [0.6, 1.45, 0.3], [0.1, 1.4, 0.1], [0.9, 1.45, 0.3]];
const slung = (a, p) => a?.mount?.hold === 'over' && a.mount.on === p;
// Order of shots in one conversation. 'one' is the speaker alone, 'near' closer still.
const WALKING = ['all', 'one', 'all', 'near', 'one', 'all', 'one'];
const STANDING = ['all', 'one', 'near', 'all', 'one', 'near', 'one'];
const ALONE = ['one', 'near', 'wide', 'one'];
const TENDER = /tender|heartbroken|sad|lonely|guilty|pleading|whisper|hopeful|dreamy/, FIERCE = /furious|shouting|angry|menacing|panicked|determined/;

// A measure of the head that keeps big-headed and small-headed characters framed alike.
export const headUnit = a => mix(a.headSize, a.h * a.size * 0.17, 0.45);

export class Stroll {
  constructor(cam) { this.cam = cam; this.g = cam.g; this.reset(); }
  reset() { this.on = null; this.wait = 0; this.cool = 0; this.off = false; this.heard = -99; this.pals = []; this.n = 0; this.k = 0; this.keep = null; this.held = 0; this.wait2 = 0; this.hands = 99; this.far = null; this.cutAt = -99; }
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
    if (!p || p.mode !== 'walk' || g.quick || g.chapter?.mode || g.ui.game || g.ui.choice || g.ui.prompt || g.ui.timer || c.group) return false;
    if (!g.free) return false;
    return !!S && !S.fight && !S.watchers?.length && !S.hazards?.length;
  }
  allowed() {
    const g = this.g, c = this.cam;
    if (!this.calm() || !g.free || !g.sys.walkOnly) return false;
    if (c.opts.stroll) return true;
    const B = g.world.bounds; return (!!g.world.terrain && !g.set?.env?.interior) || Math.min(B[3] - B[0], B[5] - B[2]) >= TUNE.strollHallM;
  }
  // What keeps the hero near their company: 'stay' with nothing to do, or 'after' when following them.
  errand() {
    const g = this.g, p = g.player; if (!TUNE.chatCam || !this.calm() || (p.f && p.f.st !== 'idle')) return null;
    const j = g.jobs.find(j => j.bot); if (!j) return g.ui.mark ? null : 'stay';
    const m = g.ui.mark; if (!m || !/^(reach|use|pursue)$/.test(j.kind)) return null;
    const s = g.spot(m.at);
    if (s.actor) return this.pals.includes(s.actor) && flat(s.pos, p.pos) < TUNE.chatFarM * 1.4 ? 'after' : null;
    // A goal close by, with the hero lingering.
    return flat(s.pos, p.pos) < TUNE.chatGoalM && (this.on?.loose === 'stay' || p.speed < 0.6 * p.pace) ? 'stay' : null;
  }
  listen() {
    const g = this.g, p = g.player, a = g.line?.by;
    if (!a || !p || a.info.neck) return;
    const near = o => o && o !== p && !o.gone && o.visible && !o.info.neck && flat(o.pos, p.pos) < TUNE.strollNearM;
    let pal = a !== p ? a : g.actor(g.line.to) || (a.gaze?.who ? a.gaze : null);
    if (!near(pal)) { pal = null; let bd = TUNE.strollNearM; for (const o of g.actors.values()) if (near(o) && (o.leader?.a === p || this.pals.includes(o) || (o.heardAt ?? -99) > g.clock - 20)) { const d = flat(o.pos, p.pos); if (d < bd) { bd = d; pal = o; } } }
    if (!near(pal)) {
      if (!TUNE.soloCam || !a.visible || p.sneaking) return;
      if (a !== p) { if (flat(a.pos, p.pos) > TUNE.cutawayMaxM) return; this.far = a; }
      this.heard = g.clock; this.pals = this.pals.filter(o => this.on?.cast.includes(o));
      return;
    }
    this.heard = g.clock;
    if (!this.pals.includes(pal)) this.pals.push(pal);
    this.pals = this.pals.filter(o => near(o) || this.on?.cast.includes(o));
  }
  // Someone speaking from too far off to share the hero's frame.
  distant() { const g = this.g, a = g.line?.by, p = g.player; return TUNE.soloCam && a && a !== p && a === this.far && !a.gone && a.visible && !this.pals.includes(a) && flat(a.pos, p.pos) >= TUNE.chatNearM ? a : null; }

  // Direction the stick means while the camera is in front. Returns a yaw for "forward".
  steerYaw() { return this.guided ? this.on.steer : this.keep ?? this.cam.yaw; }
  // Arrived at something to use: don't walk through it.
  arrived() { const S = this.on; return this.guided && S.goal.kind === 'use' && !!this.g.ui.use && flat(this.g.player.pos, S.aim) < 1.3 * this.g.player.pace; }

  update(rdt) {
    const g = this.g, c = this.cam, inp = g.input, p = g.player;
    const mag = Math.hypot(inp.x, inp.y);
    if (this.keep !== null && (mag < 0.2 || (this.on?.loose && Math.abs(angle(Math.atan2(inp.x, inp.y) - this.held)) > 0.8))) this.keep = null;
    if (!rdt) return this.on;
    this.hands = inp.lookX || inp.lookY ? 0 : this.hands + rdt;
    this.listen();
    const ok = this.allowed(), G = ok && this.goal(), talking = g.clock - this.heard < TUNE.strollLingerSec;
    const S = this.on, L = g.line;
    if (S?.loose) return this.chat(rdt, mag, G);
    if (!S) {
      this.cool -= rdt;
      if (!talking && g.clock - this.heard > 8) { this.off = false; this.pals = []; }
      const company = this.pals.length > 0, ready = L?.by && talking && g.clock - this.heard < 0.2 && this.cool <= 0 && this.hands > 2.5;
      const left = L ? L.dur - L.t : 0;
      let go = ok && G && ready && flat(p.pos, G.pos) > (company ? TUNE.strollMinM : TUNE.soloMinM) && (company || this.wait > 0 || left > TUNE.soloMinSec);
      // Let the autopilot come round onto its course first.
      if (go && g.auto && Math.abs(angle(p.yaw - heading(p.pos, G.pos))) > 1.3 && (this.turned = (this.turned || 0) + rdt) < 1) { this.wait = 0; return null; }
      if (go && !g.auto) go = mag > 0.3 && inp.y > 0.5 && Math.abs(angle(Math.atan2(p.dir[0], p.dir[2]) - heading(p.pos, G.pos))) < 0.7;
      this.wait = go ? this.wait + rdt : 0;
      if (this.wait > TUNE.strollAfterSec) { this.wait = 0; this.turned = 0; if (!this.enter(G)) this.cool = 3; return this.on; }
      const E = !go && ready && (this.wait2 > 0 || left > (company ? TUNE.chatMinSec : TUNE.soloMinSec) || g.jobs.some(j => j.kind === 'pursue')) ? this.errand() : null;
      const pal = E && this.pals.find(o => !o.gone && o.visible && !o.mount && flat(o.pos, p.pos) < TUNE.chatNearM * (E === 'after' ? 1.3 : 1));
      const alone = E === 'stay' && !pal && TUNE.soloCam && (L.by === p || slung(L.by, p) || this.distant()) && (g.auto || mag < 0.2);
      const still = E === 'after' ? p.speed < TUNE.runMps * p.pace * 0.85 : p.speed < 0.6 * p.pace;
      this.wait2 = (pal || alone) && still ? this.wait2 + rdt : 0;
      if (this.wait2 > TUNE.chatAfterSec) { this.wait2 = 0; if (!this.settle(E)) this.cool = 3; }
      return this.on;
    }
    S.t += rdt; S.age += rdt;
    if (G) { S.lost = 0; S.goal = G; } else S.lost += rdt;
    if (!ok || S.lost > 0.6 || !talking || S.cast[0] !== p) {
      // Arriving mid-conversation keeps the shot.
      const E = talking && S.cast[0] === p && (!L || L.dur - L.t > 0.3) && S.t > 1 ? this.errand() : null;
      if (E) {
        this.release(); this.hold(mag);
        Object.assign(S, { loose: E, home: [...p.pos], steer: S.steer, astray: 0, lost: 0, flip: 0, away: 0, solo: S.cast.length < 2 });
        if (S.cast.length < 2 || S.cutaway || S.one || S.t < 2) { if (!this.take()) return this.leave(1); return S; }
        Object.assign(S, { head: S.head + S.an * S.side - CHAT[0][0] * S.side, an: CHAT[0][0], settleIn: 0.5 });
        return this.frame(rdt);
      }
      return this.leave(ok ? 1.2 : 0.4);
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
    if (this.due(TUNE.strollCutSec)) { if (!this.take()) S.age = TUNE.strollCutSec * 0.6; else return S; }
    return this.frame(rdt);
  }
  // Is it time for another shot?
  due(every) {
    const S = this.on, L = this.g.line, sp = L?.by, fresh = L && L !== S.line && L.t < 0.3;
    if (fresh && S.age > 0.6 && L.dur > 1 && slung(sp, S.cast[0]) !== !!S.behind && (slung(sp, S.cast[0]) || sp)) return true;
    if (S.cutaway) return sp === S.cutaway ? !S.loose && S.age > TUNE.cutawayMaxSec : S.cutaway.gone || (S.age > 1 && (!!sp || S.age > S.until + 0.6));
    if (S.age > every * 2) return true;
    if (fresh && L.dur > 1.4) {
      if (this.distant() && S.age > 1.2) return true;
      if (sp && !S.cast.includes(sp) && this.pals.includes(sp) && S.age > 1.2) return true;
      if (S.one && sp && sp !== S.one && S.age > 1) return true;
      if (S.age > every) return true;
    }
    // A long speech earns a second angle.
    return S.age > every * (S.one ? 1.3 : 1.1) && !!sp && L.dur - L.t > 2.2;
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
      return this.leave(this.calm() ? 1 : 0.4);
    }
    const o = S.cast.slice(1).find(o => !o.gone && o.visible);
    if (!S.solo && (!o || flat(o.pos, p.pos) > TUNE.chatFarM * (S.loose === 'after' ? 1.5 : 1))) return this.leave(1.5);
    if (!g.auto) {
      S.look = Math.max(0, S.look - rdt * 0.3) + Math.abs(inp.lookX) + Math.abs(inp.lookY) * 0.5;
      const off = (S.loose === 'stay' && flat(p.pos, S.home) > (S.one && S.kind !== 'wide' ? TUNE.chatWanderM * 0.4 : TUNE.chatWanderM) * p.pace) || p.speed > TUNE.jogMps * p.pace * 1.2 || (S.cutaway && mag > 0.3);
      if (S.look > TUNE.strollLookRad || off) { this.off = true; return this.leave(6, true); }
    }
    const L = g.line, sp = L?.by;
    // An idle hero turns to whoever they are talking with.
    if (o && sp && p.speed < 0.2 && mag < 0.2 && p.facing === null && !p.data.still && !p.goal && (sp === p || S.cast.includes(sp))) {
      const b = sp === p ? (S.cast.includes(p.glance) ? p.glance : o) : sp, y = heading(p.pos, b.pos);
      if (Math.abs(angle(y - p.yaw)) > 1.1 && S.t > 0.3) p.turn(y);
    }
    // Keep ahead of someone being followed as they change course.
    if (S.loose === 'after' && o && !S.cutaway) {
      const room = !L || L.dur - L.t > 1.5;
      if (o.goal && o.path?.length) {
        const way = heading(o.pos, o.path.at(-1));
        if (S.going) { if (this.keep === null && Math.abs(angle(way - S.head)) > 0.2) this.hold(mag); S.head = followAngle(S.head, way, 1.2, rdt); }
        else if (S.age > 1.2 && flat(o.pos, o.path.at(-1)) > 2.5 && room && Math.cos(heading(o.pos, c.pos) - way) < 0.1) { if (this.take()) return S; }
      } else if (S.going && S.age > 1 && o.speed < 0.3) { S.going = false; if (room && Math.cos(heading(o.pos, c.pos) - heading(o.pos, p.pos)) < 0.3) { if (this.take()) return S; } }
    }
    // Once people have come to rest, see whether the shot still serves.
    if (S.settleIn !== undefined && (S.settleIn -= rdt) < 0) {
      delete S.settleIn;
      const w = sp && S.cast.includes(sp) ? sp : o;
      if (w && L && L.dur - L.t > 1.2 && (Math.cos(heading(w.pos, c.pos) - this.faceOf(w)) < 0.1 || this.hidden(S.cast, c.pos) > 0.4)) { if (this.take()) return S; }
    }
    if (sp && S.cast.includes(sp) && (!S.one || S.one === sp)) { const to = unit(sub(c.pos, sp.eye)); S.away = Math.sin(sp.yaw) * to[0] + Math.cos(sp.yaw) * to[2] < -0.35 ? (S.away || 0) + rdt * (sp.speed > 0.5 ? 0.8 : 1) : 0; }
    if (S.away > 0.7 && S.age > 1.3 && L && L.dur - L.t > 1.2) { S.away = 0; if (this.take()) return S; }
    if (this.due(TUNE.chatCutSec)) { if (!this.take()) { if (S.cutaway || S.solo) return this.leave(1); S.age = TUNE.chatCutSec * 0.6; } return S; }
    return this.frame(rdt);
  }
  leave(cool, byHand) {
    const c = this.cam, S = this.on, g = this.g; this.release(); const was = this.steerYaw(); this.on = null; this.cool = cool; this.wait = this.wait2 = 0;
    c.yaw = S.loose ? (g.ui.mark && flat(g.spot(g.ui.mark.at).pos, S.cast[0].pos) > 2 ? heading(S.cast[0].pos, g.spot(g.ui.mark.at).pos) : S.steer) : S.steer; c.pitch = c.opts.pitch ?? -0.18; c.pivot = null; c.cur = undefined; c.blur = 0; c.cut(0);
    if (byHand) { c.idle = 0; this.hands = 0; }
    if (!g.auto && Math.hypot(g.input.x, g.input.y) > 0.2) this.keep = S.loose ? was : S.steer;
    return null;
  }
  release() { for (const o of this.on?.cast || []) if (o.abreast) { o.abreast = null; o.abV = undefined; if (!o.goal) o.speed = 0; } }
  drop() { if (this.on) { this.release(); this.cam.yaw = this.on.steer; this.on = null; this.cool = 0.5; } this.keep = null; this.wait = 0; }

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
    } else a.yaw = turn(a.yaw, moving ? h + clamp(angle(heading(a.pos, p.pos) - h), -0.7, 0.7) : heading(a.pos, p.pos), 4 * dt);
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
  // The next kind of shot, leaning closer on lines that carry feeling.
  pick(order) {
    const L = this.g.line; let kind = order[this.k++ % order.length];
    if (!L?.by) return order === ALONE ? 'one' : 'all';
    const left = L.dur - L.t, felt = TENDER.test(L.mood) || (FIERCE.test(L.mood) && (L.power ?? 0) >= 0.7) || L.key;
    if (kind !== 'all' && kind !== 'wide' && order !== ALONE && left < 1.8) kind = 'all';
    else if (felt && left > 2 && (this.k > 1 || left > 3)) kind = kind === 'all' || kind === 'wide' ? 'one' : 'near';
    return kind;
  }
  // Pick the clearest of a few angles, looking a little way down the path too.
  take() {
    const S = this.on, g = this.g, cast = this.cast(), p = cast[0], L = g.line, sp = L?.by;
    S.behind = false;
    if (slung(sp, p) && sp.visible && this.overBack(sp, cast)) return true;
    let far = this.distant();
    // Someone standing apart from the walkers is covered on their own too.
    const apart = o => o !== p && !o.mount && !o.abreast && o.leader?.a !== p && (o.mode !== 'walk' || o.brain || (o.goal && !o.goal.soft && (flat(o.path.at(-1), p.pos) > 7 || o.goal.direct)) || (!o.goal && o.speed < 0.3 && this.k > 0 && S.view && !S.cast.includes(o))) && (flat(o.pos, p.pos) > 3.5 || Math.abs(o.pos[1] - p.pos[1]) > 2);
    if (!far && TUNE.soloCam && !S.loose && sp && !sp.info.neck && sp.visible && apart(sp)) far = sp;
    if (far && far !== S.cutaway && L.dur - L.t > 1.6 && (S.loose || far !== this.far || g.clock - this.cutAt > TUNE.cutawayGapSec) && this.cutaway(far, cast)) return true;
    if (S.loose) return this.takeChat(cast);
    for (let i = cast.length - 1; i > 0; i--) if (apart(cast[i])) cast.splice(i, 1);
    if (cast.length < 2 && !TUNE.soloCam) return false;
    // Prefer the side the smaller walker is on, so nobody hides behind the ogre.
    const o = cast[1], rel = o ? angle(heading(p.pos, o.pos) - S.head) : 0, pref = S.side || (!o || (o.h < p.h) === rel > 0 ? 1 : -1);
    let kind = this.pick(o ? WALKING : ALONE);
    if (o && kind !== 'all' && (!cast.includes(sp) || flat(sp.pos, p.pos) > 4)) kind = 'all';
    const find = kind => {
      const one = kind === 'all' ? null : o ? sp : p, seen = one ? [one] : cast, list = one ? SINGLE : ANGLES;
      let best = null;
      // A close shot of one walker comes from their own outer side.
      const mate = one && cast.find(q => q !== one), own = mate ? (angle(heading(mate.pos, one.pos) - S.head) >= 0 ? 1 : -1) : pref;
      search: for (let k = 0; k < list.length; k++) for (const sd of [own, -own]) {
        const i = (this.n + k) % list.length, [an, z, lift] = list[i];
        let cost = k * 0.12 + (sd === own ? 0 : mate ? 0.6 : S.side ? 0.8 : 0.35);
        if (one) cost += Math.max(0, 0.3 - Math.cos(S.head + an * sd - one.yaw)) * 1.2;
        for (const fwd of [0, 4]) cost += this.place(seen, S.head + an * sd, z, lift, ahead(S.head).map(v => v * fwd), kind, cast).cost;
        if (!best || cost < best.cost) best = { cost, an, z, lift, sd, i, one, kind };
        if (cost < 0.3) break search;
      }
      return best;
    };
    let best = find(kind);
    if (best.cost > 0.8 && o && kind !== 'all') { const alt = find('all'); if (alt.cost < best.cost) best = alt; }
    if (best.cost > 1.2) return false;
    this.n = best.i + 1;
    for (const o of S.cast) if (!cast.includes(o)) o.abreast = null;
    if (best.one && o) { S.oneSide = best.sd; best.sd = pref; } else S.oneSide = 0;
    Object.assign(S, { cast, side: best.sd, an: best.an, z: best.z, lift: best.lift, one: best.one, kind: best.kind, cutaway: null, line: L, age: 0, mid: null, d: null, blocked: 0 });
    cast.slice(1).forEach((o, i) => {
      if (o.mount || o.mode !== 'walk' || o.brain || (o.goal && !o.goal.soft && (flat(o.path.at(-1), p.pos) > 7 || o.goal.direct))) return;
      if (!o.abreast) { o.abV = o.speed; o.abT = 0; }
      o.abreast = (a, dt) => this.keepUp(a, dt, i);
      // Stragglers fall in on the cut.
      const to = this.slot(o, i);
      if (flat(o.pos, to) > 3 && g.world.walkable(p.pos, to, Math.min(o.r, 0.4))) { if (o.goal && !o.goal.soft) { const d = o.goal.done; o.goal = o.path = null; d?.(true); } o.goal = o.path = null; o.place(to, S.head); }
    });
    this.cam.cut(0); this.frame(0);
    return true;
  }
  faceOf(a) { return this.cam.facing(a); }
  // Someone carried over the hero's shoulder looks back the way they came.
  overBack(a, cast) {
    const S = this.on, L = this.g.line, h = a.mount.on.yaw + Math.PI, pref = -a.mount.side;
    let best = null;
    for (let k = 0; k < BEHIND.length; k++) for (const sd of [pref, -pref]) {
      const i = (this.n + k) % BEHIND.length, [an, z, lift] = BEHIND[i], V = this.place([a], h + an * sd, z, lift, undefined, 'one', [a]);
      const cost = k * 0.1 + (sd === pref ? 0 : 0.4) + V.cost;
      if (!best || cost < best.cost) best = { cost, an, z, lift, sd, i };
    }
    if (best.cost > 1.3) return false;
    this.n = best.i + 1; this.cutAt = this.g.clock;
    if (S.view && S.loose) this.hold(Math.hypot(this.g.input.x, this.g.input.y));
    Object.assign(S, { cast: S.loose ? [cast[0]] : cast, solo: !!S.loose, behind: true, cutaway: a, cutHead: h, until: L.dur - L.t, one: a, kind: 'one', an: best.an, z: best.z, lift: best.lift, cutSide: best.sd, line: L, age: 0, mid: null, blocked: 0, away: 0 });
    if (!S.loose) { S.side ||= 1; cast.slice(1).forEach((o, i) => { if (!o.abreast && !o.mount && o.mode === 'walk' && !o.brain && (!o.goal || o.goal.soft)) { o.abV = o.speed; o.abT = 0; o.abreast = (q, dt) => this.keepUp(q, dt, i); } }); }
    this.cam.cut(0); this.frame(0);
    return true;
  }
  // Search angles round one speaker. `h` is the direction they address.
  single(a, h, pref, kind, cast) {
    let best = null;
    search: for (let k = 0; k < SINGLE.length; k++) for (const sd of [pref, -pref]) {
      const i = (this.n + k) % SINGLE.length, [an, z, lift] = SINGLE[i], V = this.place([a], h + an * sd, z, lift, undefined, kind, cast);
      const cost = k * 0.1 + (sd === pref ? 0 : 0.5) + V.cost + Math.max(0, 0.3 - Math.cos(heading(a.pos, V.pos) - this.faceOf(a))) * 1.2;
      if (!best || cost < best.cost) best = { cost, an, z, lift, sd, i, one: a, kind };
      if (cost < 0.3) break search;
    }
    return best;
  }
  cutaway(a, cast) {
    const S = this.on, g = this.g, c = this.cam, p = cast[0], L = g.line;
    const to = g.actor(L.to), mate = to && to !== a ? to : [...g.actors.values()].find(o => o !== a && o !== p && o.visible && !o.info.neck && flat(o.pos, a.pos) < 3.5 && (o.heardAt ?? -99) > g.clock - 20);
    const fw = this.faceOf(a); let h = heading(a.pos, (mate || p).pos);
    if (Math.abs(angle(h - fw)) > 1.1) h = fw + Math.sign(angle(h - fw)) * 0.4;
    const pref = angle(heading(a.pos, c.pos) - h) >= 0 ? 1 : -1;
    const best = this.single(a, h, pref, this.k++ % 2 ? 'near' : 'one', [a]);
    if (best.cost > 1.3) return false;
    this.n = best.i + 1; this.cutAt = g.clock;
    if (S.view && S.loose) this.hold(Math.hypot(g.input.x, g.input.y));
    if (!S.loose) for (const o of S.cast) if (!cast.includes(o)) o.abreast = null;
    Object.assign(S, { cast: S.loose ? [p] : cast, solo: !!S.loose, cutaway: a, cutHead: h, until: L.dur - L.t, one: a, kind: best.kind, an: best.an, z: best.z, lift: best.lift, cutSide: best.sd, line: L, age: 0, mid: null, blocked: 0, away: 0 });
    if (!S.loose) { S.side ||= 1; cast.slice(1).forEach((o, i) => { if (!o.abreast && !o.mount && o.mode === 'walk' && !o.brain && (!o.goal || o.goal.soft)) { o.abV = o.speed; o.abT = 0; o.abreast = (q, dt) => this.keepUp(q, dt, i); } }); }
    c.cut(0); this.frame(0);
    return true;
  }
  takeChat(all) {
    const S = this.on, g = this.g, c = this.cam, p = all[0], L = g.line, sp = L?.by;
    let cast = all.filter(o => o === p || (!o.mount && flat(o.pos, p.pos) < (this.pals.includes(o) ? TUNE.chatFarM : 4)));
    const done = (best, extra) => {
      this.n = best.i + 1;
      if (S.view) this.hold(Math.hypot(g.input.x, g.input.y));
      Object.assign(S, { cast, oneSide: 0, side: best.sd, an: best.an, z: best.z, lift: best.lift, one: best.one || null, kind: best.kind || 'all', cutaway: null, solo: false, line: L, age: 0, mid: null, blocked: 0, away: 0, ...extra });
      c.cut(0); this.frame(0);
      return true;
    };
    if (cast.length < 2) {
      if (!TUNE.soloCam || S.loose === 'after') return false;
      if (sp && sp !== p) return false;
      if (!sp && !S.view) return false;
      cast = [p]; const h = this.faceOf(p), pref = S.side || (angle(heading(p.pos, c.pos) - h) >= 0 ? 1 : -1);
      const best = this.single(p, h, pref, this.pick(ALONE), cast);
      return best.cost > 1.2 ? false : done(best, { head: h, solo: true, flip: 0 });
    }
    const lead = g.ui.mark && g.spot(g.ui.mark.at).actor, main = [sp, lead, p.glance].find(o => o && o !== p && cast.includes(o));
    if (main) { cast.splice(cast.indexOf(main), 1); cast.splice(1, 0, main); }
    cast = cast.filter((o, i) => i < 2 || (S.loose !== 'after' && flat(o.pos, p.pos) < 3.5 && flat(o.pos, cast[1].pos) < 3.5));
    const o = cast[1], [who, other] = sp === p ? [p, o] : [o, p];
    // Face the speaker, keeping to the side of the pair the camera is on.
    const faceOf = (a, b) => typeof a.facing === 'number' ? a.facing : a.facing ? heading(a.pos, g.spot(a.facing).pos) : a === p && a.speed < 0.2 && !a.data.still ? heading(a.pos, b.pos) : a.yaw;
    // Following someone on the move, get ahead of them.
    const left = o.goal && o.path?.length ? flat(o.pos, o.path.at(-1)) : 0;
    const going = S.loose === 'after' && left > 1.2 ? heading(o.pos, o.path.at(-1)) : null;
    // Compose for where a partner on their way over will stand.
    const end = S.loose !== 'after' && left > 0 && left < 8 && flat(o.path.at(-1), p.pos) < 6 ? o.path.at(-1) : null;
    const at = a => (a === o && end ? end : a.pos);
    const faceAt = (a, b) => (end ? heading(at(a), at(b)) : S.loose === 'after' && left > 0 ? heading(at(a), at(b)) : faceOf(a, b));
    const fw = going !== null && who === o ? going : faceAt(who, other), fo = going !== null && other === o ? going : faceAt(other, who);
    let h = heading(at(who), at(other));
    if (going !== null) h = going;
    else if (Math.abs(angle(h - fw)) > 1.2) h = fw + Math.sign(angle(h - fw)) * 0.4;
    const axis = heading(p.pos, o.pos), flip = who === p ? 1 : -1;
    const pref = S.flip ? S.flip * flip : (angle(heading(p.pos, c.pos) - axis) >= 0 ? 1 : -1) * flip;
    let kind = this.pick(STANDING);
    // Keep both in view while the player is on the move.
    const apart = flat(o.pos, p.pos) > TUNE.chatApartM, moving = p.speed > 0.5 || who.speed > 0.5 || going !== null || !!end;
    // Too far apart for one good frame: stay with the speaker.
    const strung = apart && going === null && !end && sp === who && L.dur - L.t > 1.8;
    if (strung) kind = 'wide';
    else if (kind !== 'all' && (sp !== who || moving)) kind = 'all';
    if (kind !== 'all') {
      // The hero is about to turn round to face their company.
      if (who === p && !moving && Math.abs(angle(fw - p.yaw)) > 1.1 && p.facing === null && !p.goal) p.turn(fw, true);
      const hh = strung && who.speed > 0.5 ? who.yaw : h, best = this.single(who, hh, pref, kind, cast);
      if (best.cost < 0.8) return done(best, { head: hh, flip: best.sd * flip, going: false, settleIn: undefined });
    }
    // Look a little way ahead when following someone on the move.
    const dest = S.loose === 'after' && o.goal && o.path?.at(-1), run = dest ? flat(o.pos, dest) : 0, soon = run > 1 ? ahead(heading(o.pos, dest)).map(v => v * Math.min(run, 3.5)) : null;
    let best = null;
    search: for (let k = 0; k < CHAT.length; k++) for (const sd of [pref, -pref]) {
      const i = (this.n + k) % CHAT.length, [an, z, lift] = (going !== null ? AHEAD : CHAT)[i], V = this.place(cast, h + an * sd, z, lift, undefined, 'all', cast, end && { who: o, to: end });
      if (soon) { let w = 0; for (const u of [0.5, 1]) { const F = this.place(cast, h + an * sd, z, lift, soon.map(v => v * u)); w = Math.max(w, this.cam.crowd(F.pos, F.look, F.fov, c => cast.includes(c) || c.leader?.a === p)); } V.cost += w * 0.7; }
      const seen = (a, y) => Math.cos(heading(at(a), V.pos) - y);
      const cost = k * 0.1 + (sd === pref ? 0 : 0.5) + V.cost + Math.max(0, 0.2 - seen(who, fw)) * 1.2 + Math.max(0, -0.2 - seen(other, fo)) * 0.5;
      if (!best || cost < best.cost) best = { cost, an, z, lift, sd, i };
      if (cost < 0.3) break search;
    }
    if (best.cost > 1.2) return false;
    return done(best, { head: h, flip: best.sd * flip, going: going !== null, settleIn: end || (S.loose === 'after' && left > 0 && going === null) ? 0.9 : undefined });
  }
  // `cast` is who the frame holds; `all` is everyone in the conversation.
  // How much one member of a group hides another.
  hidden(cast, pos, E = cast.map(a => a.eye)) {
    let worst = 0;
    for (let i = 0; i < E.length; i++) for (let j = 0; j < E.length; j++) if (i !== j) {
      const di = dist(E[i], pos), dj = dist(E[j], pos); if (dj > di) continue;
      const u = unit(sub(E[i], pos)), b = cast[j], long = b.info.build === 'quad' ? b.info.eye[1] * b.k * b.size : 0;
      for (const s of long ? [0, -0.9, -1.7] : [0]) {
        const q = [E[j][0] + Math.sin(b.yaw) * long * s, E[j][1] - (s ? b.headSize : 0), E[j][2] + Math.cos(b.yaw) * long * s], v = sub(q, pos), k = v[0] * u[0] + v[1] * u[1] + v[2] * u[2];
        if (k > 0 && k < di && dist(along(pos, u, k), q) < b.r + cast[i].headSize * 0.6) { worst = Math.max(worst, 0.6); break; }
      }
    }
    return worst;
  }
  place(cast, yaw, z, lift, sh = [0, 0, 0], kind = 'all', all = cast, moved = null) {
    const g = this.g, one = kind !== 'all' && cast.length === 1 ? cast[0] : null;
    const fov = one ? TUNE.singleFovDeg : TUNE.strollFovDeg, t = Math.tan(viewFov(fov, g.aspect) / 114.6), asp = Math.min(2, g.aspect);
    const E = cast.map(a => (moved?.who === a ? [moved.to[0], a.eye[1], moved.to[2]] : [a.eye[0] + sh[0], a.eye[1], a.eye[2] + sh[2]]));
    const r = [Math.cos(yaw), 0, -Math.sin(yaw)], f = ahead(yaw);
    let look, d, big;
    if (one) {
      const u = big = headUnit(one), e = E[0], quad = one.info.rig === 'own';
      let H = (quad ? one.headSize * 0.95 : u) * (kind === 'near' ? TUNE.nearHeads : kind === 'wide' ? TUNE.wideHeads : TUNE.oneHeads) * z * TUNE.strollZoom;
      H = Math.min(H, Math.max(one.h * one.size * 1.5, u * 3));
      d = H / (2 * t);
      // Eyes on the upper third, with room on the side the face turns to.
      const fy = this.faceOf(one), lean = clamp((Math.sin(fy) * r[0] + Math.cos(fy) * r[2]) * 1.6, -1, 1) * H * Math.min(asp, 1.8) * (asp < 1 ? 0.04 : 0.1);
      const back = quad ? one.info.eye[1] * one.k * one.size * 0.25 : 0;
      look = [e[0] + r[0] * lean - Math.sin(one.yaw) * back, e[1] - H * (asp < 1 ? 0.2 : 0.13) + (quad ? u * 0.35 : 0), e[2] + r[2] * lean - Math.cos(one.yaw) * back];
      if (asp < 1 && !g.cine) look[1] -= TUNE.tallLift * 0.5 * t * d;
    } else {
      // Stragglers pull the frame only so far from the hero.
      for (let i = 1; i < E.length; i++) { const l = flat(E[0], E[i]), m = this.on?.loose ? TUNE.chatSpanM : TUNE.strollSpanM; if (l > m) { E[i][0] = E[0][0] + (E[i][0] - E[0][0]) * m / l; E[i][2] = E[0][2] + (E[i][2] - E[0][2]) * m / l; } }
      big = Math.max(...cast.map(a => a.headSize));
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, top = -Infinity, bot = Infinity;
      cast.forEach((a, i) => {
        const e = E[i], hs = a.headSize, x = e[0] * r[0] + e[2] * r[2], q = e[0] * f[0] + e[2] * f[2], w = Math.max(hs * 1.2, a.r * 0.9);
        x0 = Math.min(x0, x - w); x1 = Math.max(x1, x + w); z0 = Math.min(z0, q); z1 = Math.max(z1, q);
        if (a.info.build === 'quad') { const l = a.info.eye[1] * a.k * a.size * 1.2, bx = x - (Math.sin(a.yaw) * r[0] + Math.cos(a.yaw) * r[2]) * l, bq = q - (Math.sin(a.yaw) * f[0] + Math.cos(a.yaw) * f[2]) * l; x0 = Math.min(x0, bx - w * 0.5); x1 = Math.max(x1, bx + w * 0.5); z1 = Math.max(z1, bq); }
        top = Math.max(top, e[1] + hs * (a.info.rig === 'own' ? 1.3 : 1.1)); bot = Math.min(bot, Math.max(a.pos[1], e[1] - Math.max(hs * 2.0, big * 1.6)));
      });
      let cx = (x0 + x1) / 2; const cz = (z0 + z1) / 2;
      // When they can't all fit, favour whoever is speaking.
      const most = big * (this.on?.loose ? 16 : 13) + 2, si = cast.indexOf(g.line?.by);
      if (si >= 0 && (x1 - x0) * 1.12 / (2 * t * asp) > most) cx = mix(cx, E[si][0] * r[0] + E[si][2] * r[2], 0.5);
      look = [r[0] * cx + f[0] * cz, (top + bot) / 2 - (top - bot) * (asp < 1 ? 0.45 : 0.04), r[2] * cx + f[2] * cz];
      d = Math.max(big * 5.5, (x1 - x0) * 1.12 / (2 * t * asp), (top - bot) * 1.12 / (2 * t)) * z * TUNE.strollZoom + (z1 - z0) * 0.25;
      d = Math.min(d, most);
      if (asp < 1) look[1] = Math.min(look[1], (top + bot) / 2 - TUNE.tallLift * t * d);
    }
    let pos = along(look, f, d); pos[1] = look[1] + big * ((one ? 0.3 : 0.25) + lift);
    let cost = 0;
    const dir = sub(pos, look), l = Math.hypot(...dir), hit = g.world.ray(look, unit(dir), l + 0.3, true);
    let fv = fov;
    if (hit) {
      const nd = Math.max(Math.min(1, l * 0.5), hit.t - 0.35); pos = along(look, unit(dir), nd);
      fv = clamp(2 * Math.atan(Math.tan(fov / 114.6) * l / nd) * 57.3, fov, 62);
      cost += this.on?.loose || one ? 0.25 + 2.2 * Math.max(0, 1 - nd / l - 0.3) : 0.35 + 2 * Math.max(0, 1 - hit.t / l - 0.15);
    }
    const gy = g.world.base(pos[0], pos[2]); if (gy !== null && pos[1] < gy + (one ? 0.3 : 0.5)) pos[1] = gy + (one ? 0.3 : 0.5);
    for (const e of E) cost += (g.world.veiled?.(e, pos) || 0) * 0.7;
    for (const q of g.props.values()) {
      if (!q.visible || q.broken || q.col || q.carrier || q.size[1] * q.scale < 1.2) continue;
      const rr = Math.max(q.size[0], q.size[2]) * q.scale * 0.5, s = toSegment(q.pos[0], q.pos[2], look, pos);
      if (s.t > 0.1 && s.d < rr + (one ? 0.3 : 0.6) && q.pos[1] + q.size[1] * q.scale > look[1] - 0.8) cost += 0.8;
    }
    if (one) {
      cost += this.cam.crowd(pos, look, fv, c => c === one || c.mount?.on === one || one.mount?.on === c) * 0.9;
      // A taller companion looming headless behind a close shot.
      for (const b of all) if (b !== one && b.eye[1] > look[1] + t * d * 1.1) {
        const v = sub(b.pos, pos), k = -(v[0] * f[0] + v[2] * f[2]), x = Math.abs(v[0] * r[0] + v[2] * r[2]);
        if (k > 0 && k < d * 2.2 && x - b.r < k * t * asp * 0.8) cost += 0.35;
      }
    }
    else cost += this.cam.crowd(pos, look, fv, c => all.includes(c) || c.leader?.a === all[0]) * (this.on?.loose ? 0.9 : 0.6);
    if (!one) cost += this.hidden(cast, pos, E);
    return { pos, look, fov: fv, cost, d };
  }
  frame(rdt) {
    const S = this.on, c = this.cam, g = this.g;
    let cast = S.cast.filter(a => !a.gone && a.visible && flat(a.pos, S.cast[0].pos) < TUNE.strollNearM * 1.3);
    if (S.one && (S.one.gone || !S.one.visible)) { if (this.take()) return S; return this.leave(1); }
    const all = cast; if (S.one) cast = [S.one];
    const drift = Math.sin(S.age * 0.15) * (S.one ? 0.06 : 0.12) * (g.o.motion ?? 1);
    if (S.behind && S.cutaway?.mount) S.cutHead = rdt ? followAngle(S.cutHead, S.cutaway.mount.on.yaw + Math.PI, 3, rdt) : S.cutaway.mount.on.yaw + Math.PI;
    const yaw = S.cutaway ? S.cutHead + (S.an + drift) * S.cutSide : S.head + (S.an + drift) * (S.oneSide || S.side);
    const V = this.place(cast, yaw, S.z * (1 - Math.min(0.08, S.age * 0.01)), S.lift, undefined, S.one ? S.kind : 'all', all);
    const snap = !S.mid || !rdt, rate = S.one && !S.loose ? 10 : 6;
    S.mid = snap ? V.look : [follow(S.mid[0], V.look[0], rate, rdt), follow(S.mid[1], V.look[1], 3, rdt), follow(S.mid[2], V.look[2], rate, rdt)];
    const off = sub(V.pos, V.look);
    S.off = snap ? off : follow3(S.off, off, Math.hypot(...off) < Math.hypot(...S.off) - 0.5 ? 6 : 1.5, rdt);
    const sp = g.line?.by; if (rdt && sp && !S.cutaway && !S.cast.includes(sp) && S.age > 1.2 && g.line !== S.tried && this.pals.includes(sp)) { S.tried = g.line; if (this.take()) return S; }
    S.fov = snap ? V.fov : follow(S.fov, V.fov, 2, rdt);
    S.blocked = V.cost > 1.3 ? S.blocked + rdt : Math.max(0, S.blocked - rdt);
    if (S.blocked > 0.8 && S.age > 1.5) { S.blocked = 0; if (this.take()) return S; return this.leave(3); }
    S.view = { pos: [S.mid[0] + S.off[0], S.mid[1] + S.off[1], S.mid[2] + S.off[2]], look: S.mid, fov: S.fov };
    S.seen = cast;
    c.yaw = S.loose ? (S.cutaway ? S.steer : S.head + S.an * S.side + Math.PI) : S.steer; c.blur = S.one ? TUNE.singleBlur : TUNE.strollBlur; c.focus = S.one ? dist(S.view.pos, S.one.eye) : dist(S.view.pos, S.mid);
    return S;
  }
}
