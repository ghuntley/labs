// Shorthand for staging scenes. Every method here is available on `g`.
import { lerp, v3, vadd, vsub, vnorm, vmix } from './util.js';
import { fitHeads, headOf } from './camera.js';
import { perform, leadWalk, faceThreat } from './perform.js';

let uid = 0;
const id = p => `${p}~${++uid}`;
const SEATED = ['sit', 'drive', 'ride', 'type', 'eat', 'organ', 'tied'];

export const STAGING = {
  // ------------------------------------------------------------ placing people
  // Put several people in their places: g.seat({ starr: 'pilot', barf: 'copilot' }, 'sit'). 'id=cast' picks another body.
  seat(map, pose = 'sit', o = {}) {
    const out = {};
    for (const [k, m] of Object.entries(map)) { const [who, c] = k.includes('=') ? k.split('=') : [k, k]; out[who] = this.spawn(who, c, m, { pose, solid: false, ...o }); }
    return out;
  },
  // Stand several people: g.stand({ helmet: 'helmet', 'guard=trooper': 'door' }).
  stand(map, o = {}) { return this.seat(map, o.pose || 'idle', { solid: true, ...o }); },
  // A point offset in the world from another.
  off(t, dx = 0, dz = 0, yaw, dy = 0) { const p = this.spot(t), x = p.x + dx, z = p.z + dz; return [x, this.set.floor === null ? p.y + dy : this.world.ground(x, z, p.y + 0.5) + dy, z, yaw ?? p.yaw ?? 0]; },
  // A point relative to the facing of a mark or thing: right and forward.
  by(t, r = 0, f = 0, turn = 0, up = 0) {
    const th = typeof t === 'string' ? (this.set.marks?.[t] && !this.actors.has(t) ? null : this.thing(t, true)) : t?.isActor || t?.isProp ? t : null;
    const p = th || this.spot(t), yaw = p.yaw || 0, s = Math.sin(yaw), c = Math.cos(yaw), x = p.x + s * f - c * r, z = p.z + c * f + s * r;
    return [x, (this.set.floor === null || up ? p.y : this.world.ground(x, z, p.y + 0.5)) + up, z, yaw + turn];
  },
  // Like `by`, always measured from the mark even when someone of that name stands elsewhere.
  at(mark, r = 0, f = 0, turn = 0) { return this.by(this.mark(mark), r, f, turn); },
  // The nearest open floor to a point.
  free(t, r = 0.4) {
    const p = this.spot(t), W = this.world;
    if (!W.blocked(p.x, p.z, r, p.y)) return [p.x, p.y, p.z, p.yaw || 0];
    for (let d = 0.3; d < 8; d += 0.3) for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d, y = W.ground(x, z, p.y + 0.5); if (!W.blocked(x, z, r, y)) return [x, y, z, p.yaw || 0]; }
    return [p.x, p.y, p.z, p.yaw || 0];
  },
  // Two people face each other.
  pair(a, b, now) { a = this.thing(a); b = this.thing(b); a.face(b, now); b.face(a, now); },
  // Walk up to someone and square off.
  async meet(a, b, gap = 1.4, o = {}) { a = this.thing(a); b = this.thing(b); if (a.dist(b) > gap + 0.4) await a.go(b, { near: gap, face: b, ...o }); if (!SEATED.includes(a.loop)) a.face(b); if (!SEATED.includes(b.loop) && o.turn !== false) b.face(a); },
  // Several people walk to their places together.
  block(map, o = {}) { return this.all(Object.entries(map).map(([k, t]) => { const a = this.thing(k); if (SEATED.includes(a.loop)) a.pose('idle'); return a.go(t, o); })); },
  extras() { return [...this.actors.values()].filter(a => a.o.extra); },
  // Take control of an actor already on stage, standing them up first.
  take(a, o = {}) { a = this.thing(a); if (SEATED.includes(a.loop) || o.stand) { a.pose('idle'); a.solid = true; a.fixed = false; if (o.at) a.place(o.at); else a.place(this.free(a, 0.35)); } else if (o.at) a.place(o.at); a.look(null); return this.possess(a, o); },
  // Hand control back and sit someone down.
  async sitDown(a, mark, pose = 'sit') { a = this.thing(a); a.ctl = null; if (a === this.player) { if (this.cutscene) this.afterCut = 'none'; else this.control = 'none'; } a.solid = false; if (a.dist(this.mark(mark)) > 0.3) await a.go(mark, { speed: 2.2 }); a.place(mark); a.pose(pose); return a; },

  // ------------------------------------------------------------ acting
  // Several actors react at once.
  react(list, act, o = {}) {
    for (const a of [].concat(list)) {
      const A = this.thing(a, true); if (!A) continue;
      const f = () => { if (A.gone) return; if (o.pose) A.pose(o.pose); if (act) A.do(act); if (o.face) A.face(o.face); if (o.look) A.look(o.look); if (o.mood) { A.feel(o.mood, 2); A.moodT = 2.5; } };
      const d = (o.spread ?? 0.2) * this.rand(); if (d > 0.02 && !this.skipping && !this.quick) this.after(d, f); else f();
    }
    return this.wait(o.wait ?? 0.5);
  },
  // A passing expression.
  emote(a, mood, s = 2.5, k = 2) { a = this.thing(a); a.feel(mood, k); a.moodT = s; return a; },
  // Background life: idle business now and then.
  mill(list, acts = ['nod', 'scratch', 'shrug', 'wipe'], every = 3) { let t = 1; return this.every(dt => { if ((t -= dt) > 0) return; t = every * this.rand.range(0.5, 1.5); const a = this.rand.pick(list); if (a && !a.gone && !a.act && !a.talk) a.do(this.rand.pick(acts), { upper: true }); }, true); },
  // The visor.
  visor(up, a = 'helmet') { a = this.thing(a); a.do('visor', { upper: true }); this.sfx('servo', { vol: 0.6 }); return a.tween({ visor: up ? 1 : 0 }, 0.3); },
  // Knock someone flat.
  async flatten(a, o = {}) {
    a = this.thing(a); a.do(o.act || 'knock');
    if (o.by) { const b = this.pos(o.by), d = Math.hypot(a.x - b.x, a.z - b.z) || 1, k = (o.push ?? 1) / d, q = { x: a.x + (a.x - b.x) * k, y: a.y, z: a.z + (a.z - b.z) * k }; this.world.collide(q, 0.4); this.slide(a, [q.x, q.z], 0.5); }
    await this.wait(0.45); this.sfx(o.sfx || 'thud'); this.fx('dust', { at: a, feet: true }); this.shake(0.25); await this.wait(o.wait ?? 0.5);
  },
  async getUp(a) { a = this.thing(a); a.pose('idle'); await a.do('getup'); },
  // Bring two people within arm's reach for a touch, and put both in the picture.
  async closeIn(a, b, gap = 0.85) {
    const free = q => q.isActor && !q.fixed && !q.attach && !q.driven && !SEATED.includes(q.loop) && q.loop !== 'lie' && q.loop !== 'faint' && q.loop !== 'sleep';
    const d = a.dist(b); let back = null;
    if (d > gap + 0.15 && d < 4) {
      const [m, s] = free(a) ? [a, b] : free(b) ? [b, a] : [];
      const k = gap / d, to = m && [s.x + (m.x - s.x) * k, m.y, s.z + (m.z - s.z) * k];
      if (m && this.world.clearWalk(m, { x: to[0], z: to[2] }, 0.15)) {
        const lead = m.leader, r = Math.min(d, 1.4) / d, home = [s.x + (m.x - s.x) * r, m.y, s.z + (m.z - s.z) * r];
        if (d - gap > 0.7) { m.go(to, { speed: 2.6, direct: true, face: s }); await this.until(() => !m.path, 1.2, { skip: true }); }
        else await this.slide(m, to, 0.25, 'inOut');
        m.stop(); m.leader = lead;
        // afterwards give them room to talk again
        if (r * d > gap + 0.2) back = () => this.slide(m, home, 0.35, 'inOut');
      }
    }
    if (free(a)) a.face(b, true); if (free(b)) b.face(a);
    const S = this.cam.s;
    if (this.cutscene && this.cam.mode === 'shot' && S?.auto && S.fit && !(S.fit.b && [S.on, S.with].includes(a) && [S.on, S.with].includes(b) && d < gap + 0.3)) this.cam.frame(b, 'two', { from: a, angle: 0.2, side: this.sideFor(b, a), push: 0, size: back ? 1.5 : 1.1 });
    return back;
  },
  // One hits the other.
  async smack(a, b, act = 'slap', o = {}) {
    a = this.thing(a); b = this.thing(b); const back = o.reach !== false && await this.closeIn(a, b, act === 'kick' ? 0.95 : 0.8); a.face(b); a.do(act); await this.wait(o.at ?? 0.25);
    this.sfx(o.sfx || (act === 'slap' ? 'slap' : 'punch')); this.fx(o.fx || 'bonk', { at: b.head }); this.shake(o.shake ?? 0.2); this.hitStop();
    if (o.down) await this.flatten(b, { by: a, ...o }); else { b.do(o.react || 'hit'); await this.wait(o.wait ?? 0.5); if (back && o.wait !== 0) await back(); }
  },
  // Toss a prop from one actor to another.
  async toss(item, from, to, o = {}) {
    const A = this.thing(from, true), B = this.thing(to, true);
    const p0 = A?.isActor ? A.rel(0.2, A.h * 0.7, 0.3) : this.pos(from), p1 = B?.isActor ? B.rel(0.2, B.h * 0.7, 0.3) : this.pos(to);
    if (A?.isActor) { A.hold(null); A.do('toss'); }
    const pr = this.prop(id('toss'), { at: p0, ...(item && !o.shape && !o.model ? { item } : { shape: o.shape || 'box', model: o.model, size: o.size || [0.12, 0.12, 0.12], color: o.color ?? 0xd8b060, mid: true }) });
    this.sfx('whoosh', { vol: 0.4 }); await pr.move({ to: p1, arc: o.arc ?? 0.6, roll: 6 }, o.dur || 0.6, 'linear'); pr.remove();
    if (B?.isActor) { B.do('catch'); if (item) B.hold(item); }
  },
  // Hand something over.
  async give(item, from, to) { const A = this.thing(from), B = this.thing(to); A.hold(item); const back = A.isActor && B.isActor && await this.closeIn(A, B, 0.9); A.do('give'); B.do('reach'); await this.wait(0.45); A.hold(null); B.hold(item); await this.wait(0.3); if (back) await back(); },
  // A loose prop that looks like a held item.
  item(item, at, o = {}) { return this.prop(o.id || id(item), { item, at, size: [0.3, 0.3, 0.3], ...o }); },

  // ------------------------------------------------------------ camera
  // Snap in on a face for a double take.
  async punchIn(a, o = {}) {
    a = this.thing(a); this.cam.frame(a, o.from || 'medium', { angle: o.angle ?? 0.15, push: 0, x: 0, y: 0.15 });
    if (o.act) a.do(o.act); if (o.mood) this.emote(a, o.mood, 2, 3);
    await this.wait(o.pre ?? 0.15); this.sfx(o.sfx || 'whoosh', { vol: 0.5 });
    await this.cam.zoomTo(o.fov || this.cam.fov * 0.55, 0.18); await this.wait(o.hold ?? 0.7);
  },
  // Hold on a reaction.
  async reactTo(a, act = 'doubletake', hold = 0.9, kind = 'close', mood) { a = this.thing(a); this.cam.frame(a, kind); if (mood) this.emote(a, mood); if (act) a.do(act); await this.wait(hold); },
  // An insert shot of a prop or point. `yaw` is the direction the camera looks from.
  insert(t, o = {}) {
    const th = this.thing(t, true), p = this.cam.P(t), yaw = (o.yaw ?? th?.yaw ?? 0) + (o.angle ?? 0.3), d = o.d ?? 1.2, y = p.y + (o.lift ?? 0), up = o.up ?? 0.15;
    const at = v3(p.x, y, p.z), pos = this.cam.pull(at, v3(p.x + Math.sin(yaw) * d, y + up, p.z + Math.cos(yaw) * d));
    this.cam.shot({ pos, at, fov: o.fov || 35, dof: 0.6, to: { pos: vmix(pos, at, 0.12) }, dur: o.dur || 1.5 }); this.cam.s.auto = true;
    return this.wait(o.wait ?? 0);
  },
  // Establishing move between two camera positions.
  establish(from, to, at, dur = 3, o = {}) { return this.cam.shot({ pos: from, at, to: { pos: to, at: o.at2 || at, fov: o.fov2 }, dur, fov: o.fov || 50, ease: o.ease || 'inOut' }); },
  // A named shot of the set with a slow push in.
  push(name = 'est', dur = 3, k = 0.15, o = {}) { const S = this.set.shots?.[name] || this.set.shots?.est; if (!S) return this.wait(0); const p = this.pos(S.pos), a = this.pos(S.at); return this.cam.shot({ pos: p, at: a, fov: S.fov || 50, to: { pos: vmix(p, a, k) }, dur, ease: 'out', ...o }); },
  // Frame a group from a direction (yaw from the group toward the camera).
  group(list, o = {}) {
    const L = list.map(a => this.thing(a)), H = L.map(a => (a.isActor ? headOf(a) : { e: this.cam.P(a), k: 1 })), n = L.length;
    const c = v3(H.reduce((s, h) => s + h.e.x, 0) / n, H.reduce((s, h) => s + h.e.y, 0) / n - 0.15, H.reduce((s, h) => s + h.e.z, 0) / n);
    let yaw = o.yaw;
    if (yaw === undefined) { const fx = L.reduce((s, a) => s + Math.sin(a.yaw || 0), 0), fz = L.reduce((s, a) => s + Math.cos(a.yaw || 0), 0); yaw = Math.hypot(fx, fz) > n * 0.4 ? Math.atan2(fx, fz) : (L[0].yaw || 0) + 1.1; }
    const fov = o.fov || 40, t = Math.tan(this.cam.shown(fov) * Math.PI / 360), opts = { min: o.span || 1.6, side: 0.5, above: 0.5, below: 0.9, spare: 0.35 }, up = o.up ?? 0.25;
    const solve = q => { let d = o.d ? o.d * (this.aspect < 1 ? 1.5 : 1) : 4; if (!o.d) for (let i = 0; i < 5; i++) { const r = fitHeads(v3(c.x + Math.sin(q) * d, c.y + up, c.z + Math.cos(q) * d), H, this.aspect, opts); d = Math.min(20, Math.max(1.2, d * lerp(1, r.t / t, 0.8))); } return d; };
    const d = solve(yaw); this.cam.occ = this.cam.hulls(); const pos = this.cam.free(c, yaw, d, up, 1, undefined, L, H.slice(0, 4).map(h => h.e)); this.cam.occ = null;
    const r = fitHeads(pos, H, this.aspect, opts), f = Math.min(65, Math.max(o.fov || 24, 2 * Math.atan(r.t) * 180 / Math.PI / (this.cam.shown(40) / 40)));
    this.cam.shot({ pos, at: r.at, fov: o.d ? o.fov || 45 : f, to: { pos: vmix(pos, r.at, o.push ?? 0.06) }, dur: o.dur || 5, ease: 'out', blend: o.blend, light: o.light, dof: o.dof ?? 0.2 }); Object.assign(this.cam.s, { auto: true, on: L[0], group: true });
    return this.wait(o.wait ?? 0);
  },
  // A held shot for a set piece, and one that walks ahead of its performer. See perform.js.
  perform(a, o) { return perform(this, a, o); },
  leadWalk(a, o) { return leadWalk(this, a, o); },
  faceThreat(a, src, o) { return faceThreat(this, a, src, o); },
  // A shot placed relative to a thing: [right, up, forward].
  rel(t, pos, at = [0, 1.2, 0], o = {}) { const p = this.cam.shot({ rel: t, pos, at, fov: o.fov || 40, ...o }); if (!o.dur) this.cam.s.auto = true; return p; },

  // ------------------------------------------------------------ action
  // Fire a bolt between two things.
  bolt(a, b, o = {}) {
    const A = this.thing(a, true) || a, B = this.thing(b, true) || b;
    const p = A.isActor ? A.rel(0.25, A.h * 0.72, 0.5) : this.pos(A), q = B.isActor ? (o.low ? v3(B.x, B.y + B.h * 0.48, B.z) : B.chest) : this.pos(B);
    if (A.isActor) { if (o.face !== false) A.face(q); A.do(o.act || 'shoot', { upper: true }); }
    this.fx(o.fx || 'laser', { at: p, to: q, color: o.color, scale: o.scale, dur: o.dur }); this.fx(o.hit || 'sparks', { at: q, scale: o.scale, color: o.color });
    this.sfx(o.sfx || (o.fx?.startsWith('zap') ? 'zap' : 'laser'), { vol: o.vol ?? 0.7 });
    return this.wait(o.wait ?? 0.25);
  },
  boom(at, scale = 1, o = {}) { this.fx(o.big ? 'bigExplode' : 'explode', { at, scale, color: o.color }); this.sfx(o.big ? 'bigExplode' : 'explode', { vol: o.vol ?? 1 }); this.shake(o.shake ?? 0.5); if (o.big) this.flash(0.4); return this.wait(o.wait ?? 0); },
  // Rattle the set.
  rumble(s = 1, k = 0.5, sfx = 'rumble') { if (sfx) this.sfx(sfx); let t = 0; const stop = this.every(dt => { t += dt; if (!this.skipping) this.trauma = Math.max(this.trauma, k * (1 - t / s)); if (t >= s) stop(); }, true); return this.wait(s); },
  // A steady tremor until stopped.
  tremor(k = 0.3) { return this.every(() => { this.trauma = Math.max(this.trauma, k); }, true); },
  async door(name = 'door', open = 1, dur = 0.6) { const p = this.props.get(name); this.sfx(open ? 'door' : 'doorSlam', { vol: 0.7 }); if (p) await p.tween({ open: +open }, dur); },
  // Transporter shimmer.
  async beam(a, on) { a = this.thing(a); this.sfx('teleport'); this.fx(on ? 'beamIn' : 'beamOut', { at: a }); if (on) { a.effect('dissolve', 1); a.show(); } await this.tween(1.2, u => a.effect('dissolve', on ? 1 - u : u)); if (!on) { a.hide(); a.effect('dissolve', 0); } },
  // Walk on and off.
  walkOn(who, cast, from, to, o = {}) { const a = this.spawn(who, cast, from, o); a.arrived = a.go(to, { speed: o.speed || 2.4, face: o.to }); return a; },
  walkOff(a, to, o = {}) { a = this.thing(a); a.pose('idle'); a.look(null); return a.go(to, { speed: o.speed || 2.6 }).then(() => { if (!o.keep) a.remove(); }); },

  // ------------------------------------------------------------ ships
  ship(name, model, at = [0, 0, 0], o = {}) { return this.prop(name, { model, at, ...o }); },
  // A ship crossing frame.
  flyPast(model, from, to, dur = 4, o = {}) { const p = this.prop(o.id || id('fly'), { model, at: from, scale: o.scale, st: o.st, roll: o.roll }); p.aimAt(to); if (o.sfx !== null) this.sfx(o.sfx || 'flyby'); p.done = p.move({ to }, dur, o.ease || 'linear').then(() => { if (!o.keep) p.remove(); return p; }); return p; },
  // Keep a ship moving along its nose.
  drift(ship, speed) { ship = this.thing(ship); return this.every(dt => { const f = ship.fwd; ship.x += f.x * speed * dt; ship.y += f.y * speed * dt; ship.z += f.z * speed * dt; }, true); },
  // Jump to light speed or arrive from it.
  async warp(ship, out = true) {
    ship = this.thing(ship); const f = ship.fwd, k = Math.max(1, ship.size[2] / 9), d = 700 * Math.min(3, k); this.sfx('warp');
    if (out) { ship.set('hyper', 1); await this.wait(0.3); this.fx('warpOut', { at: ship, scale: 4 * k }); await ship.move({ x: ship.x + f.x * d, y: ship.y + f.y * d, z: ship.z + f.z * d }, 0.5, 'in'); ship.hide(); }
    else { const e = { x: ship.x, y: ship.y, z: ship.z }; ship.place([e.x - f.x * d, e.y - f.y * d, e.z - f.z * d]); ship.show(); await ship.move({ to: e }, 0.6, 'out'); this.fx('warpIn', { at: ship, scale: 4 * k }); this.flash(0.3); }
  },
  // A camera move around a ship, in multiples of its size. Angles: 0 is dead ahead.
  shipShot(ship, o = {}) {
    ship = this.thing(ship); const r = (o.size || Math.max(...ship.size)) * ship.scale, tall = this.aspect < 1 ? 1.35 : 1, d0 = (o.d ?? 1.6) * r * tall, d1 = (o.d2 ?? (o.d ?? 1.6) * 0.85) * r * tall, a0 = o.a ?? 0.7, a1 = o.a2 ?? a0 + 0.25, h0 = (o.h ?? 0.25) * r, h1 = (o.h2 ?? o.h ?? 0.25) * r;
    const dur = o.dur || 4, lift = ship.def?.ground ? ship.size[1] * 0.5 * ship.scale : 0, look = o.look || [0, 0, 0]; let t = 0;
    this.cam.drive((c, dt) => { t = Math.min(dur, t + dt); const u = t / dur, e = o.linear ? u : u * u * (3 - 2 * u), a = ship.yaw + lerp(a0, a1, e), d = lerp(d0, d1, e), q = ship.rel(look[0] * r, look[1] * r + lift, look[2] * r); c.at = q; c.pos = v3(q.x + Math.sin(a) * d, q.y + lerp(h0, h1, e), q.z + Math.cos(a) * d); c.fov = o.fov || 45; c.roll = o.roll || 0; });
    this.cam.s.auto = true;
    return this.wait(o.wait ?? dur);
  },
  // Something seen through the window of an interior set.
  outside(name, model, dist = 400, o = {}) {
    const w = this.set.shots?.window || this.set.shots?.wind || { pos: [0, 2, 0], at: [0, 2, 30] }, p = this.pos(w.pos), dir = vnorm(vsub(this.pos(w.at), p)), right = vnorm(v3(-dir.z, 0, dir.x));
    const at = vadd(vadd(vadd(p, dir, dist), right, (o.x || 0) * dist), v3(0, 1, 0), (o.y || 0) * dist);
    return this.prop(name, { ...o, model, at, yaw: o.yaw ?? Math.atan2(-dir.x, -dir.z) });
  },

  // ------------------------------------------------------------ dialogue and play
  // Let the player pick one of a group's lines; the first is canonical.
  pick(group, o = {}) {
    const L = this.lines[group].filter(l => l.text), order = o.order || L.map((_, i) => i);
    if (!o.order && L.length > 2) order.push(order.shift());
    return this.choose(order.map(i => ({ line: L[i].id, value: i, best: o.free ? undefined : i === 0 })), o);
  },
  // Walk somewhere while others chatter.
  async goChat(t, text, group, o = {}) { const h = group ? this.chatter(group) : null; await (o.use ? this.use(t, o.use, { text, ...o }) : this.reach(t, text, o)); if (h) { if (o.finish) await h.done; else h.cancel(); } },
  // Bark from a group every so often until stopped.
  nag(group, every = 8, first = every) { let t = first; return this.every(dt => { if (this.cutscene || this.line) return; if ((t -= dt) <= 0) { t = every; this.bark(group); } }, true); },
  // A single press to make something happen, then do it.
  async act(label, fn, o = {}) { const r = await this.press({ kind: 'now', label, quiet: true, ...o }); if (fn) await fn(r); return r; },
  // Visit several spots in any order. spots: { key: { at, label, fn, act } }.
  async errands(spots, o = {}) {
    const left = { ...spots }, n = Object.keys(left).length; let done = 0;
    while (Object.keys(left).length && done < (o.need || n)) {
      this.ui.count = `${done}/${o.need || n}`;
      const marks = Object.values(left).map(s => ({ at: s.at, kind: 'goal', edge: true })); if (o.mark !== false) this.marks = marks;
      const k = await this.useAny(left, { text: o.text, hint: o.hint });
      this.marks = []; const s = left[k]; delete left[k]; done++; this.ui.count = `${done}/${o.need || n}`;
      await s.fn?.(k);
    }
    this.ui.count = null;
  },
  // Merch for scenes without walking: offer it once with a press, or hand it over from an activity.
  merchHere() { return !this.found.has('*') && ![...this.found].some(k => k.startsWith(this.ch.id + ':')); },
  grabMerch(name, at) { if (!this.merchHere()) return; const z = this.merch('m', at || this.player || this.cam.at, name); if (z) this.collect(z); },
  // A fleeting chance to snag merch during a directed scene.
  async merchChance(name, label = 'Snag the merch', at) { if (!this.merchHere() || this.skipping) return; const r = await this.press({ kind: 'now', label, limit: 2.5, pass: true, quiet: true, at }); if (r !== 'pass') this.grabMerch(name, at); },
  // Fade through black around a change.
  async dip(fn, d = 0.25) { await this.fadeOut(d); await fn(); await this.fadeIn(d); },
  // A held sound from the audio module, e.g. an engine or a hum.
  loop(name, vol = 1, rate = 1) { const h = { id: ++uid, name, vol, rate }; this.emit('loop', { ...h }); h.set = (v, r = h.rate) => { h.vol = v; h.rate = r; this.emit('loop', { id: h.id, name, vol: v, rate: r }); }; h.stop = () => this.emit('loop', { id: h.id, name, stop: true }); return h; },
  heat(k) { this.emit('heat', { k }); },
};
