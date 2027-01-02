// Walking a scene of the book: stations, cast, bystanders and loose notes.
import { THREE, model } from './world.js';
import { walker, walk } from '../core/games/arena.js';
import { heroLook, lookFor, extraLook } from '../core/cast.js';
import { T } from '../core/tuning.js';
import { rng, dampAngle, clamp } from '../core/util.js';
import * as Save from '../core/save.js';
import { POV } from '../core/story.js';
import { LIB } from './gfx/build.js';
import { themeFor } from './gfx/dress.js';
import { survey } from './gfx/cast/furniture.js';
import { plan, huddle, facing, twist } from './gfx/cast/staging.js';


// moods that call for a closer shot
const CHARGED = new Set(['angry', 'shout', 'grief', 'sad', 'fear', 'tender', 'whisper', 'bitter', 'cold', 'surprise', 'grave']);
const eyeY = a => a.y + a.eyeH;
const gapOf = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Explore {
  constructor(world, ch, sc, save, sound) {
    this.w = world; this.set = world.set; this.ch = ch; this.sc = sc; this.sound = sound;
    const S = this.set, r = rng(sc.seed + ch.id), B = S.bounds, sp = S.spawn;
    this.lift = S.swim ? 2 : 0;
    this.p = walker(sp.x, sp.z, sp.yaw); this.path = null; this.stepT = 0;
    this.me = world.actor(heroLook(ch.pov, ch.id), sp.x, sp.z, sp.yaw);
    if (S.swim) { this.me.play('swim'); this.me.pitch = 1.2; } else this.me.perform('idle');
    const span = Math.hypot(B.x1 - B.x0, B.z1 - B.z0); this.tight = span < 16 || Math.min(B.x1 - B.x0, B.z1 - B.z0) < 5;
    // stations lead away from the entrance
    const n = sc.stations.length;
    let pts = S.spots.length >= n ? S.spots.slice(0, n).map(s => S.nav.snap(s.x, s.z)) : S.nav.spread(n, r, { maxD: clamp(span * 0.4, 5, 16), margin: this.tight ? 0.5 : 1.3 });
    pts.sort((a, b) => Math.hypot(a.x - sp.x, a.z - sp.z) - Math.hypot(b.x - sp.x, b.z - sp.z));
    this.cast = new Map();
    const castAt = this.castAt = (name, x, z) => { if (this.cast.has(name)) return this.cast.get(name); const a = world.actor(lookFor(name, ch.era, ch.id), x, z, Math.atan2(sp.x - x, sp.z - z)); a.name = name; a.home = { x, z }; this.cast.set(name, a); if (S.swim) a.root.visible = false; else a.perform('idle'); return a; };
    this.furn = S.furn ||= survey(S, LIB.models);
    const plans = plan(S, this.furn, sc, pts, { hero: POV[ch.pov].name, era: ch.era, theme: themeFor(S.name, S.v), tight: this.tight });
    pts = plans.map(q => ({ x: q.x, z: q.z }));
    this.stations = sc.stations.map((st, i) => {
      const P = plans[i], o = { st, x: P.x, z: P.z, who: P.host, plan: P };
      if (P.kit) for (const [n, x, y, z, ry, s, tilt] of P.kit.pieces) {
        const m = world.prop(n, x, z, ry, s, y); if (P.kit.on) m.position.y = P.kit.on.y + y;
        if (tilt) { m.rotation.order = 'YXZ'; m.rotation.z = tilt; }
        o.prop ||= m;
      }
      if (P.kind === 'stand') {
        // the host waits at the station and company waits alongside
        const a = Math.atan2(sp.x - P.x, sp.z - P.z), side = P.kit ? a + 1.3 : a;
        const h = P.kit ? S.nav.snap(P.x + Math.sin(side) * 1.1, P.z + Math.cos(side) * 1.1) : P;
        o.wait = { x: h.x, z: h.z };
        const me = S.nav.snap(h.x + Math.sin(a) * T.talkGapM, h.z + Math.cos(a) * T.talkGapM);
        P.marks = [{ x: h.x, z: h.z, yaw: a }, ...(P.names.length > 1 ? huddle(S, me, h, P.names.length - 1, P.kit?.at ? [P.kit.at] : []) : [])];
      } else o.wait = P.marks[0];
      P.names.forEach((name, k) => {
        const m = P.marks[k]; let a = this.cast.get(name);
        if (!a && m && ((k === 0 && P.host) || sc.cast.includes(name))) { a = castAt(name, m.x, m.z); a.yaw = m.yaw; if (m.pose) a.settle(m); }
        if (k === 0 && P.host) o.actor = a || castAt(name, P.x, P.z);
      });
      return o;
    });
    // remaining cast stand near the first station
    const idle = sc.cast.filter(name => !this.cast.has(name));
    if (idle.length) {
      const o = this.stations[0], h = o.wait || o, a = Math.atan2(sp.x - h.x, sp.z - h.z), me = S.nav.snap(h.x + Math.sin(a) * 2, h.z + Math.cos(a) * 2);
      huddle(S, me, h, idle.length, [...this.cast.values()]).forEach((m, i) => { castAt(idle[i], m.x, m.z).yaw = m.yaw; });
    }
    // bystanders
    this.extras = [];
    const lite = world.R.q.lite || world.R.tier === 'low';
    if (!this.tight) S.extras.slice(0, lite ? 2 : 4).forEach((t, i) => { const [q] = S.nav.spread(1, r, { avoid: [...pts, sp], maxD: 20 }); const a = world.actor(extraLook(t, i + ch.id, ch.era), q.x, q.z, r() * 6); a.wait = r() * 4; a.goal = null; this.extras.push(a); });
    // notes: one loose page per beat that has any
    const beats = sc.stations.flatMap(s => s.steps).filter(s => s.t === 'b' && s.notes.some(n => !Save.hasNote(save, n.id)));
    const pick = beats.length > 5 ? beats.filter((_, i) => i % Math.ceil(beats.length / 5) === 0) : beats;
    const rest = beats.filter(b => !pick.includes(b));
    const np = S.nav.spread(pick.length, r, { avoid: [...pts, sp], maxD: 14, margin: 0.6 });
    this.notes = pick.map((b, i) => {
      const group = [b, ...rest.filter((_, k) => k % pick.length === i)].flatMap(x => x.notes).filter(n => !Save.hasNote(save, n.id));
      // loose papers lying where they fell, given away by a glint
      const m = model('note'); m.scale.setScalar(1.5); const g = world.add(new THREE.Group()); g.add(m); m.rotation.set(S.land ? 0.35 : 0.12, r() * 6.28, 0, 'YXZ'); m.position.y = S.land ? 0.12 : 0.03; world.pool(g);
      const y = S.swim ? this.y(np[i].x, np[i].z) + 1 : (S.floorAt ? S.floorAt(np[i].x, np[i].z) : this.y(np[i].x, np[i].z)) + 0.02;
      g.position.set(np[i].x, y, np[i].z); return { ...np[i], y, g, list: group, fly: -1 };
    });
    this.r = r; world.snapCam(sp.x, sp.z, sp.yaw, true);
  }
  y(x, z) { return this.w.h(x, z) + this.lift; }
  get cur() { return this.stations[this.idx]; }
  focus(i) {
    this.idx = i; this.w.remove(this.beacon); this.beacon = null; this.path = null;
    const s = this.cur; if (!s) return;
    this.beacon = this.w.beacon(s.x, s.z, s.st.mission && s.st.steps[0].t === 'm' ? 0xff7a50 : 0xffc860, { r: this.tight ? 0.7 : 1.1, h: this.set.indoor ? Math.min(3, this.set.ceil - 0.5) : 7 });
    this.beacon.position.y = this.y(s.x, s.z) + 0.05; this.beacon.userData.gy = this.set.indoor ? Math.min(2.3, this.set.ceil - 0.6) : 2.5;
    s.plan.names.forEach((name, k) => {
      const a = this.cast.get(name), m = s.plan.marks[k]; if (!a || !m || (k ? !s.plan.me : !s.actor)) return;
      if (gapOf(a, m) < 1) return;
      this.rise(a); a.next = m;
      a.goto = this.set.nav.path(a, m.stand || m);
    });
  }
  // Get up from a seat onto open floor.
  rise(a) { if (!a.perch) return; const m = a.perch.stand || a.perch; a.settle(null); a.x = m.x; a.z = m.z; }
  get dist() { const s = this.cur; return s ? Math.hypot(s.x - this.p.x, s.z - this.p.z) : 1e9; }
  get inReach() { const lim = T.reachM + (this.was ? T.reachGraceM : 0); return (this.was = this.dist < lim); }
  guide() { const s = this.cur; if (s) { this.path = this.set.nav.path(this.p, s); this.guided = true; } }
  placeNear() {
    const s = this.cur; if (!s) return; let best = null;
    if (s.plan.me) { Object.assign(this.p, { x: s.x, z: s.z, vx: 0, vz: 0, yaw: Math.atan2(s.wait.x - s.x, s.wait.z - s.z) }); return; }
    const a0 = Math.atan2(this.p.x - s.x, this.p.z - s.z);
    // approach from a side with room for the camera behind
    for (let i = 0; i < 12; i++) {
      const a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.52, q = this.set.nav.snap(s.x + Math.sin(a) * 1.8, s.z + Math.cos(a) * 1.8);
      const b = Math.atan2(q.x - s.x, q.z - s.z), from = new THREE.Vector3(q.x, this.y(q.x, q.z) + T.camHeightM, q.z), want = Math.min(T.camDistM, this.set.indoor ? this.set.camMax : 99);
      const d = this.w.reach(from, new THREE.Vector3(Math.sin(b) * 0.98, 0.2, Math.cos(b) * 0.98), want), k = d / want - i * 0.03;
      if (!best || k > best.k) best = { q, k, b }; if (d > want * 0.8) break;
    }
    Object.assign(this.p, best.q, { vx: 0, vz: 0, yaw: best.b + Math.PI });
  }

  // returns 'arrive' when a guided walk reaches the station
  update(dt, I, talking) {
    const p = this.p; let mx = I.mx || 0, mz = I.mz || 0, top = this.set.swim ? T.swimMps : I.sprint ? T.sprintMps : this.set.indoor ? T.indoorMps : T.runMps, out = null;
    if (talking) { mx = mz = 0; this.path = null; }
    else if (Math.hypot(mx, mz) > 0.2) { this.path = null; this.guided = false; }
    else if (this.path) {
      while (this.path.length > 1 && Math.hypot(this.path[0].x - p.x, this.path[0].z - p.z) < 0.5) this.path.shift();
      const q = this.path[0], d = Math.hypot(q.x - p.x, q.z - p.z);
      if (this.guided && this.dist < T.reachM * 0.7) { this.path = null; this.guided = false; out = 'arrive'; }
      else if (d < 0.3) this.path = null;
      else { mx = (q.x - p.x) / d; mz = (q.z - p.z) / d; top = this.guided ? T.guideMps : top; this.stuck = p.speed < 0.3 ? (this.stuck || 0) + dt : 0; if (this.stuck > 1) { this.stuck = 0; this.path = null; if (this.guided) { this.guided = false; this.placeNear(); out = 'arrive'; } } }
    }
    const s = this.cur, other = this.other || s?.actor, face = talking && s ? Math.atan2((other?.x ?? s.x) - p.x, (other?.z ?? s.z) - p.z) : null;
    if (this.me.perch) { p.vx = p.vz = p.speed = 0; }
    else walk(this.set, p, mx, mz, top, dt, face !== null && this.group ? facing(p, other || s, this.group) : face);
    // don't walk through people
    for (const a of this.cast.values()) { const dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz); if (d < 0.7 && d > 0.01 && !this.tight && !this.me.perch) { p.x = a.x + dx / d * 0.7; p.z = a.z + dz / d * 0.7; } }
    Object.assign(this.me, { x: p.x, z: p.z, y: this.y(p.x, p.z), yaw: p.yaw, speed: p.speed });
    if (p.speed > 1 && !this.lift && (this.stepT -= dt * p.speed) <= 0) { this.stepT = 1.7; this.sound?.play('step', { vol: 0.8 }); }
    this.w.fovAdd = p.speed > 5.5 ? T.sprintFovDeg : 0;

    const mine = talking && this.voiced && this.speaker === this.me && !this.set.swim;
    this.me.act?.set(mine ? 'say' : talking && this.shot ? 'hear' : 'idle');
    if (mine && this.me.state === 'move') { this.me.offset = this.r() * 4; this.me.play('clip', 'talk'); } else if (!mine && this.me.state === 'clip') this.me.play('move');
    if (talking && other && !this.set.swim) this.me.gaze(other.x, eyeY(other), other.z); else this.me.gaze(null);
    for (const a of this.cast.values()) {
      this.stroll(a, dt, 2.2);
      const d = Math.hypot(p.x - a.x, p.z - a.z), to = Math.atan2(p.x - a.x, p.z - a.z), active = talking && (s?.actor === a || other === a);
      if (!a.goto) {
        // listeners watch whoever is speaking
        const w = talking && this.speaker && this.speaker !== a && d < 6 ? this.speaker : this.me;
        if (a.perch) a.yaw = dampAngle(a.yaw, d < 6 ? twist(a.perch, Math.atan2(w.x - a.x, w.z - a.z)) : a.perch.yaw, 2.5, dt);
        else if (d < 5 || active) a.yaw = dampAngle(a.yaw, talking && this.group && d < 5 ? facing(a, w, this.group) : to, active ? 4 : 2.5, dt);
        if (d < 8 || active) a.gaze(w.x, eyeY(w), w.z); else a.gaze(null);
      }
      const want = (this.voiced ? talking && this.speaker === a : active) ? 'talk' : null;
      a.chatter = !!want && !this.voiced;
      a.act?.set(want && !a.goto ? 'say' : talking && this.shot && d < 6 && !a.goto ? 'hear' : 'idle');
      if (!this.set.swim) { if (want && a.state === 'move' && !a.goto) { a.offset = this.r() * 4; a.play('clip', 'talk'); } else if (!want && a.state === 'clip') a.play('move'); }
    }
    for (const a of this.extras) {
      if (!a.goto && (a.wait -= dt) <= 0) { a.wait = 3 + this.r() * 6; const [q] = this.set.nav.spread(1, this.r, { from: a, maxD: 10 }); a.goto = this.set.nav.path(a, q); }
      this.stroll(a, dt, 1.3);
    }
    for (const n of this.notes) {
      if (n.got) continue; const d = Math.hypot(n.x - p.x, n.z - p.z);
      if (n.fly < 0 && d < T.noteMagnetM && !talking) n.fly = 0;
      if (n.fly >= 0) { n.g.rotation.y += dt * 8; n.fly += dt / T.noteFlyS; n.g.position.lerp(new THREE.Vector3(p.x, this.y(p.x, p.z) + 1.2, p.z), Math.min(1, n.fly)); n.g.scale.setScalar(Math.max(0.05, 1 - n.fly)); if (n.fly >= 1) { n.got = true; this.w.glint(p.x, this.y(p.x, p.z) + 1.2, p.z, [2, 2.5, 3]); this.w.remove(n.g); this.onNotes?.(n.list); } }
      else if (n.g.visible && d < 40) {
        if (Math.random() < dt * 5) this.w.fx.spawn({ x: n.x + (Math.random() - 0.5) * 0.5, y: n.y + 0.05, z: n.z + (Math.random() - 0.5) * 0.5, vy: 0.7, s: 0.045, life: 1.6, c: [1.6, 2, 2.8] });
        if ((n.gl = (n.gl ?? Math.random() * 2) - dt) < 0) { n.gl = 1.6 + Math.random(); this.w.fx.spawn({ x: n.x, y: n.y + 0.12, z: n.z, s: 0.1, s1: 0.5 + d * 0.02, life: 0.5, c: [2, 2.6, 3.4], a: 0.5 }); }
      }
    }
    return out;
  }
  stroll(a, dt, sp) {
    if (!a.goto) { a.speed = 0; return; }
    const q = a.goto[0], d = q ? Math.hypot(q.x - a.x, q.z - a.z) : 0;
    if (d < 0.15) { a.goto.shift(); if (!a.goto.length) { a.goto = null; a.speed = 0; const m = a.next; a.next = null; if (m?.pose) { a.y = this.w.h(m.x, m.z); a.settle(m); } else if (m) a.yaw = m.yaw; } return; }
    const k = Math.min(d, sp * dt); a.x += (q.x - a.x) / d * k; a.z += (q.z - a.z) / d * k; a.y = this.w.h(a.x, a.z); a.yaw = dampAngle(a.yaw, Math.atan2(q.x - a.x, q.z - a.z), 8, dt); a.speed = sp; a.lookT = 0;
  }
  // Bring everyone who speaks in this passage into the conversation.
  gather(names) {
    const s = this.cur, p = this.p; if (!s || this.set.swim) return;
    const hero = POV[this.ch.pov].name, come = [];
    for (const n of new Set(names)) {
      if (!n || n === hero) continue;
      const a = this.cast.get(n) || this.castAt(n, p.x + 50, p.z); if (a === s.actor || this.party?.includes(a)) continue;
      if (this.party) come.push(a);
      else if (gapOf(a, p) >= 4.5) come.push(a);
    }
    if (!come.length) return;
    const host = s.actor || s, here = this.party || [...this.cast.values()].filter(a => gapOf(a, p) < 4.5);
    const spare = s.plan.me ? s.plan.marks.filter(m => ![...this.cast.values()].some(a => a.perch && gapOf(a, m) < 0.5)) : [];
    const stand = come.length > spare.length ? huddle(this.set, p, host, come.length - spare.length, [...here, ...(s.plan.kit?.at ? [s.plan.kit.at] : [])]) : [];
    come.forEach((a, i) => { this.put(a, spare[i] || stand[i - spare.length]); this.party?.push(a); });
    this.centre();
    if (this.shot && !this.shot.cover && !this.cuts) this.frame(s.actor, false);
  }
  put(a, m) { a.next = null; a.y = this.w.h(m.x, m.z); a.settle(m); }
  centre() {
    const all = [this.p, ...(this.party || [])];
    this.group = all.length > 2 ? { x: all.reduce((t, a) => t + a.x, 0) / all.length, z: all.reduce((t, a) => t + a.z, 0) / all.length } : null;
  }
  // Everyone takes their place for the conversation.
  arrange() {
    const s = this.cur, P = s.plan, p = this.p; if (this.set.swim) return;
    this.party = [];
    if (P.me) {
      P.names.forEach((n, k) => { const m = P.marks[k]; if (!m) return; const a = this.cast.get(n) || this.castAt(n, m.x, m.z); this.put(a, m); this.party.push(a); });
      // anyone else sitting in the way gets up
      for (const a of this.cast.values()) if (!this.party.includes(a) && a.perch && [P.me, ...P.marks.slice(0, P.names.length)].some(m => gapOf(m, a) < 0.5)) { this.rise(a); const q = this.set.nav.snap(a.x + 1.5, a.z + 1.5); a.x = q.x; a.z = q.z; }
      if (P.me.pose) { Object.assign(p, { x: P.me.x, z: P.me.z, vx: 0, vz: 0, yaw: P.me.yaw }); this.put(this.me, P.me); }
      else if (gapOf(p, P.me) > 0.8) { Object.assign(p, { x: P.me.x, z: P.me.z, vx: 0, vz: 0, yaw: P.me.yaw }); this.put(this.me, P.me); }
    } else if (s.actor) {
      const h = s.actor; this.party.push(h);
      // close in, or step back, to a comfortable distance
      const d = gapOf(p, h);
      if (d > T.talkGapM + 0.5 || d < 1.1) {
        const a = Math.atan2(p.x - h.x, p.z - h.z), q = this.set.nav.snap(h.x + Math.sin(a) * T.talkGapM, h.z + Math.cos(a) * T.talkGapM);
        if (gapOf(q, h) > 1 && this.set.nav.clear(q, h)) { Object.assign(p, q, { vx: 0, vz: 0 }); Object.assign(this.me, q); }
      }
      const others = P.names.slice(1).map(n => this.cast.get(n) || this.castAt(n, p.x + 50, p.z));
      if (others.length) {
        const marks = huddle(this.set, p, h, others.length, P.kit?.at ? [P.kit.at] : []);
        others.forEach((a, i) => { this.put(a, marks[i]); this.party.push(a); });
      }
    }
    this.centre();
    for (const a of this.party) if (this.group) a.yaw = a.perch ? twist(a.perch, facing(a, p, this.group)) : facing(a, p, this.group);
    if (this.group && s.actor) { p.yaw = this.me.yaw = this.me.perch ? twist(this.me.perch, facing(p, s.actor, this.group)) : facing(p, s.actor, this.group); }
  }
  // name: who is speaking ('' for the narrator); undefined hands the scene back to silent reading.
  // line: what their face performs, from world.spoken().
  speak(name, line = null) {
    this.voiced = name !== undefined;
    const a = !name ? null : name === POV[this.ch.pov].name ? this.me : this.cast.get(name) || null;
    this.speaker = a;
    for (const o of [this.me, ...this.cast.values()]) { o.say(o === a ? line : null); o.heard = o !== a && a && line && Math.hypot(o.x - a.x, o.z - a.z) < 6 ? line : null; }
    if (!a || !this.shot || this.set.swim) return;
    if (this.shot.on === a && this.shot.cover) return;
    const rev = a === this.me;
    const was = this.shot; this.cuts = (this.cuts || 0) + 1;
    this.frame(rev ? this.other || this.cur?.actor : a, rev, line?.mood);
    if (this.shot.d < (this.shot.cover ? 0.85 : 1.6)) { this.shot = was; return; }
    if (!rev) this.other = a;
    this.w.cut = true;
  }
  // over-the-shoulder framing for conversations
  talkCam(on) {
    this.w.reframe(); this.shot = null; this.other = this.speaker = null; this.voiced = false; this.side = 0; this.cuts = 0;
    for (const o of [this.me, ...this.cast.values()]) { o.say(null); o.heard = null; o.chatter = false; o.root.visible = o === this.me || !this.set.swim; }
    for (const o of this.extras) o.root.visible = true;
    this.me.gaze(null);
    if (this.me.perch) { this.rise(this.me); Object.assign(this.p, { x: this.me.x, z: this.me.z, yaw: this.me.yaw }); }
    this.party = this.group = null;
    if (!on) { this.w.R.fx.dof = 0; this.w.talkFov = 0; return; }
    const s = this.cur; if (!s) return;
    if (s.actor?.goto) { const e = s.actor.goto[s.actor.goto.length - 1]; if (e) Object.assign(s.actor, { x: e.x, z: e.z, y: this.w.h(e.x, e.z) }); s.actor.goto = null; s.actor.next = null; }
    this.arrange();
    this.frame(s.actor, false);
  }
  // Everyone turns to face whoever they are talking with before the camera is placed.
  square(a, b) { for (const [o, t] of [[a, b], [b, a]]) { if (!o || !t || o.goto) continue; const a = facing(o, t, this.group); o.yaw = o.perch ? twist(o.perch, a) : a; if (o === this.me) this.p.yaw = o.yaw; o.lookA = o.lookT = 0; } }
  frame(actor, reverse, mood) {
    const s = this.cur, p = this.p;
    let t = actor && !this.set.swim ? actor : s, from = p, person = !!actor && !this.set.swim;
    const wide = this.w.cam.aspect > 1 && (this.w.W > 760 || this.w.H <= 520), base = this.w.fov || (this.w.cam.aspect < 1 ? 68 : T.fovDeg);
    const keep = this.side ? (reverse ? -this.side : this.side) : 0, sides = keep ? [keep, -keep] : [1, -1];
    if (this.voiced && (person || reverse)) {
      // coverage of the speaker on a longer lens: closer on charged lines, looser now and then
      const subj = reverse ? this.me : actor, mate = reverse ? (person ? actor : null) : this.me;
      if (mate) this.square(subj, mate);
      const a = mate ? Math.atan2(subj.x - mate.x, subj.z - mate.z) : subj.yaw + Math.PI, gap = mate ? Math.hypot(subj.x - mate.x, subj.z - mate.z) : 2;
      const eye = eyeY(subj);
      const tight = CHARGED.has(mood), loose = !tight && this.cuts % 4 === 1;
      const fov = this.w.fov || (wide ? T.talkFovDeg : T.talkFovDeg * 1.5);
      const span = (tight ? T.talkCloseM : loose ? T.talkWideM : T.talkMidM) * (wide ? 1 : 1.7);
      const want = span / 2 / Math.tan(fov * Math.PI / 360), at = new THREE.Vector3(subj.x, eye - span * 0.16, subj.z);
      let best = null; const room = (tight ? 0.12 : 0.2) * span;
      for (const sg of sides) for (const off of [0.5, 0.75, 0.32, 1.05]) {
        const ang = a + Math.PI + sg * off, dir = new THREE.Vector3(Math.sin(ang), 0.04, Math.cos(ang)).normalize(), d = this.w.reach(at, dir, want, true);
        const pos = at.clone().addScaledVector(dir, d); let cost = (want - d) * 3 + Math.abs(off - 0.5) + (keep && sg !== keep ? 2.5 : 0);
        for (const o of [this.me, ...this.cast.values()]) {
          if (o === subj || o === mate) continue;
          const ox = o.x - at.x, oz = o.z - at.z, al = ox * dir.x + oz * dir.z; if (al > 0 && al < d + 0.3 && Math.abs(ox * dir.z - oz * dir.x) < 0.5) cost += 3;
        }
        cost += sg > 0 && wide ? 0.6 : 0; // prefer the subject looking into the open side of the frame
        if (!best || cost < best.cost) best = { d, dir, sg, pos, cost, off };
      }
      if (!this.side) this.side = reverse ? -best.sg : best.sg;
      // open the lens when a wall keeps the camera close
      const f2 = this.w.fov || clamp(2 * Math.atan(span / 2 / best.d) * 180 / Math.PI, fov, 60);
      const look = at.clone(), half = Math.tan(f2 * Math.PI / 360) * best.d;
      if (subj.look.hat) look.y += 0.05;
      if (wide) { const r = new THREE.Vector3().subVectors(look, best.pos).cross(new THREE.Vector3(0, 1, 0)).normalize(); look.addScaledVector(r, -half * this.w.cam.aspect * T.talkShiftX - best.sg * room); } else look.y -= half * T.talkShiftY;
      this.shot = { pos: best.pos, look, t: 0, d: best.d, on: subj, actor, reverse, wide, mood, cover: true, fov: f2, focus: best.d, mate, hideMate: !wide || best.d < gap + 0.2 || Math.sin(best.off) * gap < 0.45 };
      return;
    }
    if (reverse) { from = person ? t : { x: p.x + Math.sin(p.yaw) * 2, z: p.z + Math.cos(p.yaw) * 2 }; t = p; person = true; }
    const a = Math.atan2(t.x - from.x, t.z - from.z), low = person ? Math.max(0, 1.62 - ((reverse ? this.me : t).eyeH ?? 1.62)) : 0, y = this.y(t.x, t.z) - low;
    const mid = new THREE.Vector3((from.x + t.x) / 2, y + 1.5, (from.z + t.z) / 2), side = wide ? 1.0 : 0.6;
    let best = null;
    for (const sg of sides) for (const k of [1, 0.6, 1.5]) { const ang = a + Math.PI + sg * side * k, dir = new THREE.Vector3(Math.sin(ang), 0.1, Math.cos(ang)).normalize(), d = this.w.reach(mid, dir, person ? 3.4 : 4.4, true); if (!best || d > best.d + (keep ? 1.2 : 0.5)) best = { d, dir, sg }; }
    if (!this.side) this.side = reverse ? -best.sg : best.sg;
    const pos = mid.clone().addScaledVector(best.dir, best.d), look = new THREE.Vector3(t.x, y + (person ? 1.45 : 1.0), t.z).lerp(mid, 0.3);
    // leave room for the text panel
    const dist = pos.distanceTo(look), half = Math.tan(base * Math.PI / 360) * dist;
    if (wide) { const r = new THREE.Vector3().subVectors(look, pos).cross(new THREE.Vector3(0, 1, 0)).normalize(); look.addScaledVector(r, -half * this.w.cam.aspect * T.talkShiftX); } else look.y -= half * T.talkShiftY;
    this.shot = { pos, look, t: this.shot?.t || 0, d: best.d, on: reverse ? this.me : actor, actor, reverse, wide, fov: 0, focus: dist };
  }
  camera(dt, auto) {
    if (this.shot && this.shot.wide !== (this.w.cam.aspect > 1 && (this.w.W > 760 || this.w.H <= 520))) { this.w.reframe(); this.frame(this.shot.actor, this.shot.reverse, this.shot.mood); }
    const S = this.shot;
    if (S) {
      S.t += dt; const m = this.w.motion, o = new THREE.Vector3(Math.sin(S.t * 0.2) * 0.1 * m, Math.sin(S.t * 0.31) * 0.015 * m, 0);
      // a slow push in while someone speaks
      if (S.cover) o.addScaledVector(new THREE.Vector3().subVectors(S.look, S.pos).normalize(), Math.min(S.t, 8) * 0.012 * m);
      this.w.place(S.pos.clone().add(o), S.look, dt); this.w.clearCut(); this.w.talkFov = S.fov; this.w.R.fx.dof = S.cover ? 0.7 : 0.6; this.w.R.fx.focus = S.focus;
      if (S.cover) this.w.R.focus.set(S.on.x, S.on.y + 0.6, S.on.z);
      const cp = this.w.cpos, close = o2 => Math.hypot(cp.x - o2.x, cp.z - o2.z);
      if (S.cover) {
        for (const a of [this.me, ...this.cast.values(), ...this.extras]) a.root.visible = a === S.on || !(close(a) < 0.7 || (a === S.mate && S.hideMate) || this.extras.includes(a) && close(a) < S.d + 0.5);
      } else this.me.root.visible = this.w.cam.aspect > 1 && close(this.p) > 1.3;
      for (const n of this.notes) n.g.visible = false;
      if (this.beacon) this.beacon.visible = false; return;
    }
    this.w.talkFov = 0; for (const n of this.notes) n.g.visible = true;
    if (this.beacon) this.beacon.visible = true;
    this.w.follow({ ...this.p, y: this.y(this.p.x, this.p.z) }, dt, { auto: auto || this.path ? 1 : 0, shoulder: 0.45 });
    this.me.root.visible = this.w.cur > 1;
  }
  destroy() { this.w.fovAdd = 0; this.w.talkFov = 0; this.w.clearDyn(); }
}
