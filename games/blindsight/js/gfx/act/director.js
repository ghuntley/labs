// Frames conversation: chooses a subject, a place to stand and a lens, and keeps the view clear of walls.
import * as THREE from '../three.js';
import { clamp, lerp, damp, smooth, wrap, dist2, hashStr, noise } from '../../util.js';
import { CREATURE } from '../../cast.js';
import { A } from './tuning.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const INTENSE = new Set(['grief', 'angry', 'afraid', 'pain', 'sad']);
const SOFT = new Set(['warm', 'awe', 'tired']);

// Authored coverage for moments the general rules would miss.
// pair: the two talk to each other. seen: the line after which they notice Siri.
const SCENES = {
  kitchen: { pair: ['jim', 'helen'], seen: 'Then they saw me', cam: [-0.9, 1.3, 2.75], close: [0.35, 1.3, 1.9] },
  eaves: { pair: ['ike', 'susan'], spot: true },
};

export class Director {
  constructor(ctx) { this.ctx = ctx; this.reset(); this.shown = null; }
  reset() { this.shot = null; this.talk = null; this.line = null; this.out = { pos: V(), look: V(), raw: true }; this.moved = false; this.n = 0; this.side = 1; this.noticed = false; this.hold = 0; this.own = false; this.seenKey = null; this.pick = null; this.opening = false; }

  eye(view, a) { return view.eyeOf(a); }
  people(g, view, r = 30) { return g.actors.filter(a => a !== g.p && !a.hidden && !CREATURE.has(a.model) && view.figs.get(a.id) && dist2(a, g.p) < r); }

  // The next visible speaker in this conversation.
  upcoming(g) {
    const f = g.talk.stack[g.talk.stack.length - 1]; if (!f) return null;
    for (let i = f.i; i < Math.min(f.body.length, f.i + 6); i++) { const b = f.body[i]; if (b.t && b.w !== 'n') { const a = g.actor(b.w); if (a && a !== g.p) return a; } }
    return null;
  }

  direct(view, g, gaze, pos, dt) {
    const k = g.talk, L = view.L;
    if (!k || L.space || L.flight || this.ctx.off) return this.leave();
    const line = k.line, sc = SCENES[g.scene.id];
    const fresh = this.talk !== k; if (fresh) { if (this.talk) this.release(view); this.talk = k; this.shot = null; this.line = null; this.n = 0; this.noticed = false; this.seenKey = null; this.own = false; this.pick = null; this.opening = this.opens(view, g); }
    const probe = this.ctx.probe();
    if (fresh) this.homeYaw = view.yaw;

    // who to watch
    let a = gaze?.a && gaze.a.id ? gaze.a : null;
    const scripted = g.st.view && L.views[g.st.view] && gaze?.wide;
    if (scripted) return this.leave(view);
    if (gaze?.holo) return this.holo(view, g, gaze, pos, dt);
    const speaker = line && line.w !== 'n' ? g.actor(line.w) || (line.w === 'captain' && g.scene.id === 'boarded' ? g.byId.sarasti : null) : null;
    const pair = (!sc?.spot || k.spot) && sc?.pair ? sc.pair.map(id => g.byId[id]).filter(x => x && !x.hidden) : null;
    if (pair?.length === 2) {
      if (line && sc.seen && line.t.includes(sc.seen)) this.noticed = true;
      this.pairUp(view, pair, !this.noticed);
      if (!a || pair.includes(a)) a = speaker && pair.includes(speaker) ? speaker : (this.shot?.a && pair.includes(this.shot.a) ? this.shot.a : pair[0]);
    }
    const staged = pair?.length === 2;
    const key0 = line || k.ask || this.line;
    // Narration stays with Siri's own view unless its subject is close by and in sight.
    const told = !staged && (!speaker || speaker === g.p) && (line || k.ask);
    if (told && key0 !== this.seenKey) {
      this.seenKey = key0; this.own = false; this.pick = null;
      const spotLook = k.spot && L.marks[k.spot.at]?.look;
      const held = this.shot?.a && !this.shot.a.hidden ? this.shot.a : null;
      const known = x => x && (x === held || x === k.speaker || x === k.focus || (k.spot && g.byId[k.spot.at] === x));
      const fits = x => x && x !== g.p && !x.hidden && (CREATURE.has(x.model) || (known(x) ? dist2(x, g.p) < 22 : this.inSight(view, g, x, pos, probe)));
      if (held && fits(held) && (!a || a === held || !known(a))) this.pick = held;
      else if (a && fits(a) && (known(a) || this.joins(g, a) || dist2(a, g.p) < 3.5)) this.pick = a;
      else if (!spotLook && !(gaze?.wide && !a && !this.wall(probe, pos, gaze.v))) {
        const next = this.upcoming(g);
        if (next && !CREATURE.has(next.model) && fits(next)) this.pick = next;
        else if (!gaze) this.pick = this.people(g, view, A.camNarrateM).filter(x => fits(x) && this.joins(g, x)).sort((x, y) => dist2(x, g.p) - dist2(y, g.p))[0] || null;
      }
      this.own = !this.pick;
    } else if (speaker && speaker !== g.p) { this.seenKey = key0; this.own = false; this.pick = null; }
    if (!staged) {
      if (this.own || (!line && !k.ask && !this.shot?.a && !this.pick && !(a && this.inSight(view, g, a, pos, probe)))) {
        // Siri's own view, turned away from a blank wall if need be
        if (gaze?.a && gaze.a !== g.p) return this.open(view, g, pos, dt, true);
        if (!gaze || (gaze.wide && !view.holo && !(k.spot && L.marks[k.spot.at]?.look) && this.wall(probe, pos, gaze.v))) return this.open(view, g, pos, dt);
        return this.leave(view);
      }
      if (this.pick) a = this.pick;
      if (!a) return this.leave(view);
    }
    if (CREATURE.has(a.model) || !view.figs.get(a.id)) return this.leave(view);

    const perf = line ? this.ctx.speech.get({ id: line.v, mood: line.m, text: line.t, dur: k.dur }) : null;
    const key = line || k.ask || this.line;
    const S0 = this.shot?.a ? this.shot : null;
    let cut = false;
    // the opening wide shot gives way once the room has been seen
    const est = S0?.est;
    const over = est && (k.ask || (key !== this.line && this.hold > A.camEstablishMinS) || (this.hold > A.camEstablishS && speaker === S0.a && k.dur - k.t > 1.2));
    if (est && !over) this.line = key;
    else if (!S0 || over || key !== this.line || (S0.a !== a && this.hold > 0.5)) {
      this.line = key;
      let plan = null;
      if (this.opening && !S0 && !staged && !k.ask) {
        plan = this.establish(view, g, a, pos, probe);
        if (plan) this.shown = { t: view.time, x: g.p.x, z: g.p.z };
      }
      this.opening = false;
      plan ||= this.plan(view, g, a, speaker === a ? perf : null, pos, probe, sc, pair, !!k.ask);
      const same = S0 && S0.a === a;
      if (same && !est && (this.hold < A.camHoldS || Math.abs(plan.size - S0.size) < 0.25) && S0.pos.distanceTo(plan.pos) < 0.6 && !plan.force) { S0.want = lerp(S0.want, plan.size, 0.5); }
      else {
        if (S0) {
          const jump = S0.pos.distanceTo(plan.pos), swing = Math.abs(wrap(Math.atan2(plan.at.x - plan.pos.x, plan.at.z - plan.pos.z) - view.yaw));
          cut = est || jump > 0.5 || swing > A.camCutRad || (same && Math.abs(plan.size - S0.size) > 0.4 && plan.punch);
          if (!cut && !same) plan.pos.copy(S0.pos);
        } else {
          // entering a conversation: a clean cut beats a long swing and zoom
          const swing = Math.abs(wrap(Math.atan2(plan.at.x - plan.pos.x, plan.at.z - plan.pos.z) - view.yaw));
          cut = plan.pos.distanceTo(pos) > 0.5 || swing > A.camEnterRad || view.fov > 45;
          if (cut && dt > 0) view.dip = Math.max(view.dip, plan.pos.distanceTo(pos) > 0.5 || swing > A.camEnterRad ? 0.35 : 0.15);
        }
        this.shot = plan; this.hold = 0; this.n++;
        // across a cut, people have already turned to face each other
        if (cut || view.snap) for (const x of this.people(g, view)) if (x.face !== undefined && !x.path && Math.abs(wrap(x.face - x.yaw)) > 0.3) view.figs.get(x.id)?.actor?.faceNow?.();
      }
    }
    const S = this.shot; this.hold += dt;
    // follow the subject gently
    const e = this.eye(view, S.a);
    if (S.with) e.lerp(this.eye(view, S.with), 0.5);
    if (S.est) e.add(S.shift);
    if (cut || !S.live || view.snap) { S.at.copy(e); S.live = true; } else S.at.lerp(e, 1 - Math.exp(-(S.a.path ? 4 : 1.8) * dt));
    S.size = cut || view.snap ? S.want : damp(S.size, S.want, 1.5, dt);

    const mo = view.opts.motion ?? 1, t = view.time;
    const P = this.out.pos.copy(S.pos);
    const push = smooth(this.hold / A.camPushS) * A.camPushK * mo * (S.push ? 1.5 : 0.6);
    P.x += (noise(t * 0.35, 1.7) - 0.5) * A.camDriftM * 2 * mo; P.y += (noise(t * 0.3, 9.1) - 0.5) * A.camDriftM * 2 * mo;
    const d = Math.max(0.4, P.distanceTo(S.at));
    const aspect = view.w / view.h || 1.78, tall = aspect < 1;
    let h = S.size * (1 - push);
    if (tall) h = Math.max(h * 1.25, h * 0.62 / aspect);
    const fov = clamp(2 * Math.atan(h / 2 / d) * 180 / Math.PI, A.camMinFov, tall ? 75 : S.est ? A.camEstablishFov + 6 : A.camMaxFov);
    const hh = 2 * d * Math.tan(fov * Math.PI / 360), hw = hh * aspect;
    // place the eyes on a third, with room on the side they face
    const fwd = _f.subVectors(S.at, P).normalize(), right = _r.crossVectors(fwd, _up).normalize();
    const look = this.out.look.copy(S.at);
    const off = S.with ? 0 : S.side * A.camThirds * (S.lead ?? 1) * (tall ? 0.3 : 1) * (S.size < 0.6 ? 0.8 : 1);
    look.addScaledVector(right, -off * hw / 2);
    _u.crossVectors(right, fwd);
    // wide frames keep a fixed margin over the head, close ones never crop the crown
    let up = k.ask ? A.camEyeLine + 0.12 : tall ? A.camEyeLine + 0.1 : A.camEyeLine;
    if (S.est) up = 0;
    else if (!S.with && !S.lying) {
      up = Math.max(up, Math.min(0.5, 1 - 2 * A.camHeadroomM * 1.1 * S.scale / hh));
      up = Math.min(up, 1 - 2 * S.crown / hh);
    }
    look.addScaledVector(_u, -up * hh / 2);
    this.moved = S.pos.distanceTo(pos) > 0.3;
    Object.assign(this.out, { fov, dof: S.est ? 0.15 : lerp(A.camDofClose, A.camDof * 0.7, clamp((S.size - 0.45) / 1.2, 0, 1)), focus: d, roll: S.roll * mo, k: A.camTurnPerS, cut });
    return this.out;
  }

  leave(view) {
    if (this.moved && view) { view.snap = true; view.dip = Math.max(view.dip, 0.4); view.R.cut(); }
    this.moved = false; this.shot = null; return null;
  }

  // Is this the start of a conversation in a place not shown lately?
  opens(view, g) {
    const k = g.talk;
    if (k.seen > 1) return false;
    const s = this.shown;
    return !s || view.time - s.t > A.camEstablishAgainS || view.time < s.t || dist2(s, g.p) > 4;
  }
  inSight(view, g, a, pos, probe) {
    if (dist2(a, g.p) > A.camNarrateM || !view.figs.get(a.id)) return false;
    if (view.L.net && !view.L.net.clear(g.p.x, g.p.z, a.x, a.z)) return false;
    return !probe || probe.sees(pos, this.eye(view, a), 0.3);
  }
  // Does `a` take part in this conversation?
  joins(g, a) {
    if (a === g.talk.speaker || a === g.talk.prev) return true;
    return g.talk.stack.some(f => f.body.some(b => b.t && b.w !== 'n' && g.actor(b.w) === a));
  }
  // Called every frame, also outside conversation.
  tick(view, g) {
    if (!g.talk) {
      if (this.moved) { view.snap = true; view.dip = Math.max(view.dip, 0.5); }
      if (this.talk !== null) { const n = this.noticed; this.reset(); this.noticed = n; this.release(view); }
    }
  }
  release(view) { for (const f of view.figs.values()) if (f.actor) { f.actor.gazeAt = null; f.actor.turnTo = null; f.actor.ahead = 0; f.actor.shiftTo.set(0, 0, 0); } }
  pairUp(view, [x, y], on) {
    for (const [p, q] of [[x, y], [y, x]]) {
      const A1 = view.figs.get(p.id)?.actor; if (!A1) continue;
      A1.gazeAt = on ? view.eyeOf(q) : null; A1.turnTo = on ? Math.atan2(q.x - p.x, q.z - p.z) : null;
      // step in to take hold of the other
      const d = dist2(p, q), k = p.pose === 'pull' && d > 0.75 ? (d - 0.75) / d : 0;
      A1.shiftTo.set((q.x - p.x) * k, 0, (q.z - p.z) * k);
      if (q.pose === 'pull') A1.recoil = 1;
    }
  }
  wall(probe, pos, v) {
    if (!probe) return false;
    const d = _f.subVectors(v, pos), l = d.length(); if (l < 0.01) return false; d.divideScalar(l);
    return probe.cast(pos, d, Math.min(l, 12)) < Math.min(1.6, l * 0.5);
  }

  // With nobody to watch, look down the longest open line.
  open(view, g, pos, dt, keep = false) {
    const probe = this.ctx.probe(); if (!probe) return null;
    if (!this.shot || this.shot.kind !== 'open') {
      if (this.moved) { view.snap = true; view.dip = Math.max(view.dip, 0.4); view.R.cut(); }
      const y0 = this.moved ? (this.homeYaw ?? g.p.yaw) : view.yaw;
      let best = y0, bs = -1e9;
      for (let i = 0; i < 16; i++) {
        const y = y0 + i * Math.PI / 8; _f.set(Math.sin(y), -0.05, Math.cos(y)).normalize();
        const d = view.L.net ? view.L.net.wall(pos.x, pos.y, pos.z, _f.x, _f.y, _f.z).t : probe.cast(pos, _f, 15);
        if (keep && i === 0 && d > 3) break;
        const s = d - Math.abs(wrap(y - y0)) * 1.5; if (s > bs) { bs = s; best = y; }
      }
      this.shot = { kind: 'open', look: pos.clone().add(V(Math.sin(best) * 8, -0.3, Math.cos(best) * 8)), pos: pos.clone() };
    }
    this.out.pos.copy(pos); this.out.look.copy(this.shot.look); this.moved = false;
    return Object.assign(this.out, { fov: 58 * (view.w < view.h ? 1.3 : 1), dof: 0, focus: 8, roll: 0, k: 2, cut: false });
  }

  holo(view, g, gaze, pos, dt) {
    const f = view.holo?.f; if (!f?.eyePos || !f.init) return this.leave(view);
    const e = f.eyePos(V()), d = e.distanceTo(pos), tall = view.w < view.h;
    const fov = clamp(2 * Math.atan((tall ? 1.5 : 1.0) / 2 / d) * 180 / Math.PI, 20, 60), hh = 2 * d * Math.tan(fov * Math.PI / 360);
    _f.subVectors(e, pos).normalize(); _r.crossVectors(_f, _up).normalize();
    this.out.pos.copy(pos); this.out.look.copy(e).addScaledVector(_r, tall ? 0 : -0.12 * hh); this.out.look.y -= 0.12 * hh;
    this.moved = false; this.shot = null;
    return Object.assign(this.out, { fov, dof: A.camDof, focus: d, roll: 0, k: A.camTurnPerS, cut: false });
  }

  plan(view, g, a, perf, home, probe, sc, pair, asking) {
    const L = view.L, k = g.talk, e = this.eye(view, a), fig = view.figs.get(a.id), scale = clamp((fig.height || 1.75) / 1.75, 0.75, 1.15);
    const lying = a.pose === 'dead' || a.pose === 'lie' || a.pose === 'seize';
    // shot size
    let size = A.camMidM, punch = false, push = false, roll = 0;
    const first = this.n === 0;
    if (perf) {
      const m = perf.mood, I = perf.k;
      if (perf.flags.close || (INTENSE.has(m) && I > 0.8)) { size = A.camCloseM; punch = perf.e > 0.8; push = true; }
      else if (INTENSE.has(m) || SOFT.has(m) || perf.flags.whisper || perf.flags.tears) { size = lerp(A.camCloseM, A.camMidM, 0.4); push = true; }
      else if (perf.e > 0.75) size = A.camMidM * 1.15;
      // now and then step back to mid-thigh, so coverage does not settle on one size
      else if (this.n % 3 === 2 && a.pose !== 'sit') size = A.camWideM;
      if (perf.flags.close && I > 0.85 && perf.dur > 2.5 && (m === 'grief' || perf.flags.whisper || perf.flags.tears)) size = A.camTightM;
      if (perf.flags.whisper) size = Math.min(size, A.camCloseM);
      if ((m === 'afraid' || m === 'angry') && perf.e > 0.85) roll = A.camRollRad;
    } else size = first ? A.camWideM : asking ? A.camMidM * 1.1 : A.camMidM * 1.2;
    if (a.pose === 'sit') size *= 0.92;
    if (a.path) size = Math.max(size, A.camWideM);

    if (lying) size = Math.max(size, 1.6);
    if (a.pose === 'curl') size = Math.max(size, 1.0);
    size *= scale;
    const crown = (fig.actor?.suit ? A.camSuitCrownM : A.camCrownM) * scale;
    size = Math.max(size, crown / 0.42);

    // a second person in frame for exchanges
    let other = null;
    const lis = perf ? g.listener() : null;
    if (pair?.length === 2 && !this.noticed) other = pair.find(x => x !== a);
    else if (lis && lis !== g.p && lis !== a && !CREATURE.has(lis.model)) other = lis;
    let two = null;
    const staged = sc?.pair && pair?.length === 2 && !this.noticed;
    if (other && ((staged && (first || !perf || a.pose === 'pull')) || (!staged && this.n % 4 === 3 && size > A.camCloseM))) {
      const o = this.eye(view, other), gap = o.distanceTo(e);
      if (gap < 3.2) two = other;
    }

    // where to stand
    const face = this.facing(view, g, a);
    let pos = home.clone();
    const fixed = sc?.cam && pair?.length === 2 && !this.noticed && dist2(g.p, L.marks[g.scene.play] || g.p) < 1.5;
    if (fixed) pos = V(...(k.spot || this.n > 1 && size < 0.8 ? sc.close : sc.cam));
    else if (sc?.cam && pair?.length === 2) pos = V(...sc.close);
    else pos = this.stand(view, g, a, e, home, face, probe, lying, two);

    if (!fixed && !L.float && !L.net && !lying && pos.y - e.y > 0.2 && pos.distanceTo(e) < 4 && !g.p.mark?.eye) {
      // come down toward eye level rather than look over someone onto the floor
      const low = pos.clone(); low.y = lerp(pos.y, e.y + A.camAboveM, a.pose === 'sit' ? 0.85 : 0.6);
      if (!probe || probe.sees(low, e, 0.25)) pos = low;
    }

    const at = two ? e.clone().lerp(this.eye(view, two), 0.5) : e.clone();
    if (two) {
      const o = this.eye(view, two), d = pos.distanceTo(at), aspect = view.w / view.h || 1.78;
      _f.subVectors(at, pos).normalize(); _r.crossVectors(_f, _up).normalize();
      const w = Math.abs(_o.subVectors(o, e).dot(_r)) + 1.1, need = w / aspect;
      const depth = Math.abs(_o.dot(_f));
      if (need > 2.4 || (probe && !probe.sees(pos, o, 0.3)) || d < 1 || (!staged && depth > 1) || w < 1.6) two = null; else size = Math.max(size, need, 1.1);
      if (!two) at.copy(e);
    }
    // which third: keep the subject on the side they stand from Siri, looking into the frame
    _f.subVectors(e, pos).normalize(); _r.crossVectors(_f, _up).normalize();
    const look = other ? this.eye(view, other).sub(e).normalize().dot(_r) : Math.sin(face) * _r.x + Math.cos(face) * _r.z;
    const d = pos.distanceTo(e), aspect = view.w / view.h || 1.78, half = Math.atan(size * aspect / 2 / Math.max(d, 0.5));
    const B = this.backdrop(probe, L, pos, e, half);
    let side, lead = lerp(A.camFrontK, 1, smooth((Math.abs(look) - 0.12) / 0.45));
    if (Math.abs(look) > 0.2) side = look > 0 ? -1 : 1;
    else if (this.shot?.a === a) side = this.shot.side;
    else {
      const others = this.people(g, view, 12).filter(x => x !== a && dist2(x, a) < 6);
      let c = 0; for (const x of others) c += Math.sign(_o.set(x.x - e.x, 0, x.z - e.z).dot(_r));
      // otherwise give the open part of the frame to the deeper background
      if (c) { side = -Math.sign(c); lead = Math.max(lead, 0.7); }
      else if (Math.abs(B.left - B.right) > 1.5) { side = B.left > B.right ? 1 : -1; lead = Math.max(lead, 0.6); }
      else side = hashStr(a.id + g.scene.id) & 1 ? 1 : -1;
    }
    // the open side of the frame should hold something worth seeing
    const open = side > 0 ? B.left : B.right, shut = side > 0 ? B.right : B.left;
    if (open < 1 && shut > open + 1.5 && Math.abs(look) < 0.5) side = -side;
    else if (open < 0.8) lead *= 0.5;
    if (B.corridor) lead *= 0.3;
    if (lying) lead = 0.3;
    return { a, with: two, pos, at, size, want: size, side, lead, lying, scale, crown, punch, push, roll: roll * side, force: !!fixed };
  }

  // A wide opening shot that shows the room and the people in it.
  establish(view, g, a, home, probe) {
    const L = view.L, e = this.eye(view, a), fig = view.figs.get(a.id), scale = clamp((fig.height || 1.75) / 1.75, 0.75, 1.15);
    if (a.pose === 'dead' || a.pose === 'lie' || a.pose === 'seize' || a.path || caged(view, g)) return null;
    const group = this.people(g, view, 30).filter(x => x !== a && dist2(x, a) < 4.5 && x.pose !== 'dead' && x.pose !== 'lie' && (!probe || probe.sees(e, this.eye(view, x), 0.3)));
    const mid = e.clone(); for (const x of group) mid.add(this.eye(view, x)); mid.divideScalar(group.length + 1).lerp(e, group.length ? 0.4 : 0);
    const spread = group.reduce((m, x) => Math.max(m, dist2(x, mid)), dist2(a, mid));
    const toHome = Math.atan2(home.x - mid.x, home.z - mid.z), face = this.facing(view, g, a);
    const tanH = Math.tan(A.camEstablishFov * Math.PI / 360), aspect = view.w / view.h || 1.78;
    const seated = a.pose === 'sit' && !group.length;
    const want = Math.max(A.camEstablishM * scale * (seated ? 0.68 : 1), Math.min(2.9, (spread * 2 + 1.2) / aspect));
    const ceil = L.ceil ? L.ceil : 6;
    let best = null, bs = -1e9;
    const cands = [home.clone()]; if (seated && !L.float && cands[0].y > e.y) cands[0].y = e.y;
    for (const dist of [3.8, 3.1, 2.5]) for (let i = 0; i < 12; i++) {
      const ang = toHome + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 8;
      const p = V(mid.x + Math.sin(ang) * dist, 0, mid.z + Math.cos(ang) * dist);
      if (L.net) { if (!L.net.inside(p.x, p.z, 0.6)) continue; p.y = e.y + 0.2; }
      else {
        const q = L.confine({ x: p.x, z: p.z }, 0.3); if (Math.hypot(q.x - p.x, q.z - p.z) > 0.1) continue;
        const gy = L.ground(p.x, p.z); p.y = gy + Math.min(seated ? e.y - gy - 0.05 : Math.max(1.5, Math.min(g.eye, 1.7)) + 0.1, ceil - 0.3);
      }
      cands.push(p);
    }
    cands.forEach((p, i) => {
      const d = Math.hypot(p.x - mid.x, p.z - mid.z); if (d < 1.6 || d > 9) return;
      const ang = Math.atan2(p.x - mid.x, p.z - mid.z), off = Math.abs(wrap(ang - face)), turn = Math.abs(wrap(ang - toHome));
      const room = Math.min(want, 2 * d * tanH);
      let s = room * 3 - turn * 0.8 - Math.max(0, off - 0.9) * 1.5 - (turn > 1.7 ? 3 : 0) + (i === 0 ? 0.6 : 0) - Math.max(0, d - 6) * 0.5;
      if (s <= bs) return;
      if (i && this.people(g, view).some(o => Math.hypot(o.x - p.x, o.z - p.z) < 1.2)) return;
      if (probe && (!probe.sees(p, e, 0.3) || (i && !probe.roomy(p, 0.35)))) return;
      // nothing may stand in front of the subject
      const y0 = Math.atan2(e.x - p.x, e.z - p.z), de = Math.hypot(e.x - p.x, e.z - p.z), half = Math.atan(room * aspect / 2 / d);
      let blocked = false;
      for (const o of this.people(g, view)) {
        if (o === a) continue;
        const od = Math.hypot(o.x - p.x, o.z - p.z), rel = Math.abs(wrap(Math.atan2(o.x - p.x, o.z - p.z) - y0));
        if (od < de - 0.3 && rel < Math.atan(0.45 / od) + Math.atan(0.2 / de)) { blocked = true; break; }
        if (od < de * 0.75 && rel < half * 1.2) s -= 2.5;
      }
      if (blocked || s <= bs) return;
      if (probe) {
        _r.set(-Math.cos(y0), 0, Math.sin(y0));
        for (const [x, y] of [[0.3, 0], [-0.3, 0], [0, 0.25], [0.25, -0.4], [-0.25, -0.4]]) if (!probe.sees(p, _c.set(e.x + _r.x * x, e.y + y, e.z + _r.z * x), 0.35)) s -= 1.5;
        if (!probe.sees(p, _c.set(e.x, e.y - 0.6, e.z), 0.5)) s -= 1.5;
        if (s <= bs) return;
        // furniture looming in the foreground
        const ym = Math.atan2(mid.x - p.x, mid.z - p.z), far = d * 0.6;
        for (const [x, y] of [[-0.7, 0], [0.7, 0], [-0.75, -0.5], [-0.4, -0.75], [0, -0.7], [0.4, -0.75], [0.75, -0.5], [0, 0.6]]) {
          _b.set(Math.sin(ym + x * half), (mid.y - 0.5 - p.y) / d + y * tanH, Math.cos(ym + x * half)).normalize();
          if (L.net ? L.net.sdf(p.x + _b.x * far, p.y + _b.y * far, p.z + _b.z * far, false) > 0 : probe.cast(p, _b, far) < far) s -= 1.6;
        }
        for (const x of group) if (!probe.sees(p, this.eye(view, x), 0.3)) s -= 0.8;
      }
      if (s > bs) { bs = s; best = p; }
    });
    if (!best || bs < 1.5) return null;
    const d = best.distanceTo(mid), size = Math.min(want, 2 * d * tanH);
    if (size < 1.45 * scale) return null;
    // centre the frame between head and feet, keeping headroom
    const drop = L.float ? size * 0.22 : seated ? size * 0.2 : clamp(Math.min(size / 2 - 0.4 * scale, (e.y - a.y) / 2 - 0.1), 0.15, 0.8);
    const shift = V(mid.x - e.x, mid.y - e.y - drop, mid.z - e.z);
    return { a, est: true, shift, with: null, pos: best, at: e.clone().add(shift), size, want: size, side: 0, lead: 0, scale, crown: 0.2, punch: false, push: false, roll: 0 };
  }

  // Depth of the set behind the subject on either side of the frame, and whether walls hem it in.
  backdrop(probe, L, pos, e, half) {
    const out = { left: 5, right: 5, corridor: false };
    if (!probe || (!probe.items.length && !L.net)) return out;
    const y0 = Math.atan2(e.x - pos.x, e.z - pos.z), d = pos.distanceTo(e);
    const depth = (from, y, far) => {
      _b.set(Math.sin(y), 0, Math.cos(y));
      if (L.net) { for (let t = 0.3; t < far; t += 0.3) if (L.net.sdf(from.x + _b.x * t, from.y, from.z + _b.z * t, false) > 0) return t; return far; }
      return probe.cast(from, _b, far);
    };
    // +yaw turns toward screen left
    const sideOf = s => { let sum = 0; for (const k of [0.45, 0.8]) sum += depth(pos, y0 + s * half * k, d + 12) - d; return sum / 2; };
    out.left = sideOf(1); out.right = sideOf(-1);
    const w = depth(e, y0 + Math.PI / 2, 6) + depth(e, y0 - Math.PI / 2, 6);
    out.corridor = w < A.camCorridorM * 2 && depth(e, y0, 12) > w * 1.5;
    return out;
  }

  facing(view, g, a) {
    const f = view.figs.get(a.id);
    return f?.actor?.turnTo ?? a.face ?? f?.root.rotation.y ?? a.yaw;
  }

  // The nearest good place to the player's own eye.
  // How much other people crowd the frame from p.
  crowd(view, g, a, p, e, skip) {
    let c = 0; const d = Math.hypot(e.x - p.x, e.z - p.z), y0 = Math.atan2(e.x - p.x, e.z - p.z), half = Math.atan(0.75 / Math.max(d, 0.5)) + A.camEdgeRad;
    for (const o of this.people(g, view)) {
      if (o === a || o === skip || o.pose === 'dead' || o.pose === 'lie') continue;
      const od = Math.hypot(o.x - p.x, o.z - p.z); if (od > d + 0.5) continue;
      const ang = Math.abs(wrap(Math.atan2(o.x - p.x, o.z - p.z) - y0)), wid = Math.atan(0.35 / Math.max(od, 0.3));
      if (ang < half + wid) c += od < d * 0.8 ? 1 : 0.4;
    }
    return c;
  }

  stand(view, g, a, e, home, face, probe, lying, skip) {
    const L = view.L, d = Math.hypot(e.x - home.x, e.z - home.z), toHome = Math.atan2(home.x - e.x, home.z - e.z);
    const behind = Math.abs(wrap(toHome - face));
    const clearOf = p => {
      if (probe && !probe.sees(p, e, 0.25)) return false;
      for (const o of this.people(g, view)) {
        if (o === a) continue;
        const c = this.eye(view, o); c.y -= 0.35;
        _o.subVectors(e, p); const l = _o.length(); _o.divideScalar(l);
        const u = _q.subVectors(c, p).dot(_o); if (u < 0 || u > l - 0.3) continue;
        _q.copy(p).addScaledVector(_o, u); if (Math.hypot(_q.x - c.x, _q.z - c.z) < 0.32 && Math.abs(_q.y - c.y) < 0.8) return false;
      }
      return true;
    };
    // How much scenery gets in the way of the body or crowds the foreground.
    const clutter = p => {
      if (!probe || lying) return 0;
      let c = 0;
      if (!probe.sees(p, _c.set(e.x, e.y - 0.4, e.z), 0.45)) c += 1;
      const y0 = Math.atan2(e.x - p.x, e.z - p.z), dd = p.distanceTo(e);
      for (const s of [-0.3, 0.3]) {
        _b.set(Math.sin(y0 + s), (e.y - p.y) / dd - 0.08, Math.cos(y0 + s)).normalize();
        const far = dd * 0.6;
        if (L.net) { if (L.net.sdf(p.x + _b.x * far, p.y + _b.y * far, p.z + _b.z * far, false) > 0) c += 0.5; }
        else if (probe.cast(p, _b, far) < far) c += 0.5;
      }
      return c;
    };
    const far = L.float ? 4.5 : A.camReachM;
    if (caged(view, g)) return home.clone();
    const seated = g.p.seat !== undefined || !!g.p.mark?.eye;
    const told = !g.talk.line || g.talk.line.w === 'n' || g.actor(g.talk.line.w) === g.p || !g.actor(g.talk.line.w);
    const ok = d > 0.9 && d < (seated ? 8 : far) && (behind < (seated ? A.camProfileRad + 0.2 : 1.5) || lying) && clearOf(home);
    // while Siri narrates, the camera stays near Siri
    if (told && !skip && !(this.shot?.a === a) && d < A.camNarrateM + 1 && (ok || clearOf(home))) return home.clone();
    const busy = ok ? this.crowd(view, g, a, home, e, skip) + clutter(home) : 0;
    if (ok && (seated || busy < 1)) return home.clone();
    if (this.shot?.a === a && this.shot.pos && clearOf(this.shot.pos) && !a.path) return this.shot.pos.clone();
    // search around the subject, preferring Siri's side
    let best = null, bs = 1e9;
    const want = clamp(d, A.camNearM + 0.4, A.camFarM);
    for (const dist of skip ? [3, 2.4] : [want, want * 0.7, 1.6, 2.4]) for (let i = 0; i < 16; i++) {
      const ang = toHome + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 8;
      const p = V(e.x + Math.sin(ang) * dist, 0, e.z + Math.cos(ang) * dist);
      if (L.net) { if (!L.net.inside(p.x, p.z, 0.5)) continue; p.y = lerp(L.ground(p.x, p.z) + g.eye, e.y, 0.5); }
      else {
        const q = L.confine({ x: p.x, z: p.z }, 0.25); if (Math.hypot(q.x - p.x, q.z - p.z) > 0.05) continue;
        const gy = L.ground(p.x, p.z); p.y = clamp(lerp(gy + g.eye, e.y, 0.6), gy + 0.6, gy + Math.max(g.eye, 1.7) + 0.3);
      }
      const off = Math.abs(wrap(ang - face));
      let s = Math.abs(wrap(ang - toHome)) * 1.2 + Math.max(0, off - 0.5) * 2.5 + Math.abs(dist - want) * 0.8 + (off < 0.12 ? 0.3 : 0);
      if (lying) { s = Math.abs(off - 1.3) * 2.5 + Math.abs(wrap(ang - toHome)) * 0.5 + Math.abs(dist - 2.2); p.y = Math.max(p.y, e.y + 0.9); }
      if (skip) { const o = this.eye(view, skip), ax = Math.atan2(o.x - e.x, o.z - e.z), rel = Math.abs(wrap(ang - ax)); s = Math.abs(rel - 1.35) * 3 + Math.abs(wrap(ang - toHome)) * 0.5 + Math.abs(dist - 3) * 0.8; }
      if (s >= bs) continue;
      s += this.crowd(view, g, a, p, e, skip) * 3;
      if (s >= bs) continue;
      if (this.people(g, view).some(o => Math.hypot(o.x - p.x, o.z - p.z) < 0.8)) continue;
      if (!clearOf(p) || (probe && !probe.roomy(p, A.camClearM))) continue;
      s += clutter(p) * 2.5;
      if (s >= bs) continue;
      best = p; bs = s;
    }
    if (ok && (!best || bs > 2 + busy * 1.5)) return home.clone();
    if (!ok && seated && (!best || bs > 4)) return home.clone();
    return best || home.clone();
  }
}
// Inside the bell the camera stays with Siri, clear of its lattice.
const caged = (view, g) => !!(g.st.tags?.bell && view.L.marks.bell && dist2(g.p, view.L.marks.bell) < 2.4);
const _c = V(), _b = V(), _u = V(), _f = V(), _r = V(), _o = V(), _q = V(), _up = V(0, 1, 0);
