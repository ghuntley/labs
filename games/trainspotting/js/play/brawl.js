// Trouble: the pub brawl, wrecking a room, and getting across a road.
import { Play, P, clamp, damp, dampAngle, lerp, dist2, ring, disc, freeAll, pursue, spec as rec } from './base.js';
import { CARS } from './run.js';

const MOVES = [['punch', 'punch'], ['punch2', 'punch'], ['shove', 'shove'], ['kick', 'thud'], ['headbutt', 'thud']];
const FOES = ['hardman', 'punter', 'man2', 'skinhead', 'man3'];

// brawl: { foes, mode: 'fight'|'dodge'|'escape', to, sec, waves, props, hp, foeHp, allies, barks, onKo }
export class Brawl extends Play {
  start() {
    const g = this.g, o = this.o, me = this.mine(); this.mode = o.mode || 'fight';
    const fight = this.mode === 'fight';
    this.controls = { move: true, act: fight ? 'Hit' : 'Dodge', alt: fight ? 'Dodge' : '' };
    this.help = fight ? 'Hit, and dodge when someone winds up. A late dodge opens them up.' : 'Watch for the wind-up and dodge clear.';
    this.max = Math.round(this.easier(o.hp || P.brawlHp)); this.hp = this.max;
    this.queue = []; const base = o.foes || FOES.slice(0, 4);
    for (let w = 0; w < (o.waves || 1); w++) for (const f of base) this.queue.push(f);
    this.total = this.queue.length; this.foes = []; this.ko = 0; this.dodges = 0; this.perfects = 0;
    this.swing = 0; this.chain = 0; this.chainT = 0; this.dodge = 0; this.cool = 0; this.mercy = 0; this.stun = 0; this.kx = this.kz = 0;
    this.sec = o.sec || (this.mode === 'dodge' ? P.brawlSec : 0); this.left = this.mode === 'dodge' ? this.harder(this.sec, 0.5) : this.easier(this.sec);
    this.cap = o.cap || (this.mode === 'fight' ? 3 : 4);
    this.centre = g.pos(o.at || me);
    if (this.mode === 'escape') { this.to = this.spot(o.to ?? this.far(8)); g.mark([this.to]); }
    this.allies = (o.allies || []).map(id => ({ p: this.cast(id), t: this.r(0.5, 1.5) }));
    this.loose = (o.props === false ? [] : Array.isArray(o.props) ? o.props : fight ? ['g_bottle', 'g_stool', 'g_pint'] : []).map((m, i) => { const at = typeof m === 'object' ? g.pos(m.at) : this.scatter(1, { r: 4, min: 1.5 })[0]; const model = m.prop || m; return { model, p: this.prop(model, at), i }; });
    this.shots = [];
    for (let i = 0; i < this.cap; i++) this.spawn(i);
    me.pose('guard'); g.intensity = 1;
    if (this.mode === 'escape') this.follow({ dist: g.w.indoor ? 3.2 : 5, pitch: 0.35, shoulder: 0 }); else this.arena(() => this.foes.filter(f => f.st !== 'ko').map(f => f.p));
    this.hud();
  }
  spawn(i = 0) {
    if (!this.queue.length) return; const g = this.g, id = this.queue.shift(), spec = rec(id, 'id');
    const known = g.who(spec.id), reuse = known && !this.lent.has(known) && known !== this.me;
    const at = spec.at ? this.spot(spec.at) : reuse ? g.pos(known) : this.open(this.scatter(5, { near: this.me, r: 6, min: 2.5 }));
    const p = this.cast(spec.id || spec.model, at, { model: 'punter' }); p.pose('guard'); p.fixed = true; p.face(this.me, true);
    const heavy = spec.heavy ?? /hardman|begbie/.test(p.model);
    this.foes.push({ p, spec, hp: spec.hp || (this.o.foeHp || P.brawlFoeHp) + (heavy ? 1 : 0), heavy, st: 'wait', t: 1 + i * 0.8 + this.r(0, 0.6), kx: 0, kz: 0, ang: this.r(0, 6.28), thrower: !!spec.throws });
  }
  // Prefer somewhere in plain view over the far side of a counter.
  open(list) { return list.find(p => this.g.w.clear(this.me, p, 0.4)) || list[0]; }
  hud() {
    const g = this.g; g.meter('hp', this.hp <= 2 ? 'Nearly done' : 'Bottle', this.hp / this.max, { kind: this.hp <= 2 ? 'bad' : 'good' });
    if (this.mode === 'fight') g.count(this.ko, this.total, 'down'); if (this.sec) g.timer(this.left);
  }
  target(mx, mz, range = P.brawlMagnetM) {
    const b = this.me.b, l = Math.hypot(mx, mz), dx = l > 0.2 ? mx / l : b.fx, dz = l > 0.2 ? mz / l : b.fz; let best = null, bs = 1e9;
    for (const f of this.foes) { if (f.st === 'ko') continue; const d = dist2(f.p, b); if (d > range) continue; const dot = ((f.p.x - b.x) * dx + (f.p.z - b.z) * dz) / (d || 1), s = d - dot * 1.2; if (s < bs) { bs = s; best = f; } }
    return best;
  }
  tick(dt, inp) {
    const g = this.g, me = this.me, b = me.b, fight = this.mode === 'fight';
    this.swing -= dt; this.chainT -= dt; this.dodge -= dt; this.cool -= dt; this.mercy -= dt; this.stun -= dt;
    let mx = inp.mx || 0, mz = inp.mz || 0; const ml = Math.hypot(mx, mz);
    const wantDodge = fight ? this.buf2 : this.buf;
    if (this.cool <= 0 && wantDodge.take(this.ms)) {
      this.dodge = P.brawlDodgeSec; this.cool = P.brawlDodgeSec + P.brawlDodgeCoolSec; this.swing = 0; this.stun = 0; this.dodgedAt = this.t;
      this.dx = ml > 0.2 ? mx / ml : -b.fx; this.dz = ml > 0.2 ? mz / ml : -b.fz; me.act('dodge', 0.4); g.sfx('whoosh');
    }
    if (fight && this.swing <= 0.08 && this.dodge <= 0 && this.stun <= 0 && this.pressed()) this.attack(mx, mz);
    if (this.dodge > 0) { b.x += this.dx * P.brawlDodgeMps * dt; b.z += this.dz * P.brawlDodgeMps * dt; g.w.collide(b); b.speed = 0; b.vx = b.vz = 0; }
    else if (this.lunge && this.t - this.swungAt < 0.2) { const f = this.lunge, d = dist2(f.p, b); if (d > 0.95) { const s = Math.min(d - 0.95, 9 * dt); b.x += (f.p.x - b.x) / d * s; b.z += (f.p.z - b.z) / d * s; g.w.collide(b); } b.stop(); }
    else b.move(g.w, this.stun > 0 ? 0 : mx, this.stun > 0 ? 0 : mz, P.brawlMps * (this.swing > 0 ? 0.3 : 1) * (this.mode === 'escape' ? 1.15 : 1), dt);
    if (Math.abs(this.kx) + Math.abs(this.kz) > 0.05) { b.x += this.kx * dt; b.z += this.kz * dt; g.w.collide(b); this.kx = damp(this.kx, 0, 10, dt); this.kz = damp(this.kz, 0, 10, dt); }
    if (this.pending && (this.pending.t -= dt) <= 0) { const q = this.pending; this.pending = null; this.land(q); }

    // foes
    let tokens = this.foes.filter(f => f.st === 'wind').length; const maxTok = P.brawlTokens + (this.mode === 'dodge' || this.ko > 3 && this.hp > 2 ? 1 : 0);
    for (const f of this.foes) {
      const fb = f.p.b; f.t -= dt;
      if (Math.abs(f.kx) + Math.abs(f.kz) > 0.05) { fb.x += f.kx * dt; fb.z += f.kz * dt; if (g.w.collide(fb) && Math.hypot(f.kx, f.kz) > 3) { g.sfx('thud', 0.6); g.burst('dust', f.p, 5); } f.kx = damp(f.kx, 0, 8, dt); f.kz = damp(f.kz, 0, 8, dt); }
      if (f.st === 'ko') continue;
      const d = dist2(fb, b);
      if (f.st === 'wait' || f.st === 'hurt') {
        if (f.st === 'hurt') { fb.stop(); if (f.t <= 0) { f.st = 'wait'; f.t = f.poise > this.t ? 0 : this.r(0.2, 0.8); } continue; }
        const want = f.thrower ? 4.5 : tokens >= maxTok || f.t > 0 ? 2.3 : 1.1;
        f.ang += dt * 0.4 * (f.heavy ? -1 : 1);
        let tx = b.x, tz = b.z; if (want > 2) { const a = Math.atan2(fb.x - b.x, fb.z - b.z) + 0.5 * Math.sin(f.ang); tx = b.x + Math.sin(a) * want; tz = b.z + Math.cos(a) * want; }
        if (Math.hypot(tx - fb.x, tz - fb.z) > 0.4 && (d > want || want > 2)) { const sp = P.brawlFoeMps * this.harder(1, 0.4); if (d > 2.5) pursue(g, f.p, b, sp, dt); else fb.toward(g.w, { x: tx, z: tz }, sp, dt); } else { fb.move(g.w, 0, 0, 2, dt); }
        if (fb.speed < 0.5) fb.face(b.x, b.z, dt, 8);
        if (f.t <= 0 && tokens < maxTok && d < (f.thrower ? 8 : P.brawlFoeReachM + 0.3)) { f.st = 'wind'; f.firm = f.poise > this.t; f.wind = f.t = this.easier(P.brawlWindSec * (f.heavy ? 1.2 : 1) * (f.firm ? 0.85 : 1)); tokens++; fb.stop(); f.p.overlay = 'windUp'; g.sfx('tick', 0.8, 0.7); f.ax = b.x; f.az = b.z; }
      } else if (f.st === 'wind') {
        fb.face(b.x, b.z, dt, 6); if (f.t > 0.2) { f.ax = b.x; f.az = b.z; }
        if (f.t <= 0) { f.p.overlay = null; f.firm = false; f.poise = 0; f.st = 'rest'; f.t = P.brawlRecoverSec * this.easier(1); this.strike(f); if (this.over) return; }
      } else if (f.st === 'rest' && f.t <= 0) { f.st = 'wait'; f.t = this.r(0.4, 1.4) * this.easier(1); }
    }
    // keep apart
    const live = this.foes.filter(f => f.st !== 'ko');
    for (let i = 0; i < live.length; i++) { const a = live[i].p.b; for (const c of [b, ...live.slice(i + 1).map(f => f.p.b)]) { const d = dist2(a, c); if (d < 0.65 && d > 0.01) { a.x += (a.x - c.x) / d * (0.65 - d); a.z += (a.z - c.z) / d * (0.65 - d); g.w.collide(a); } } }
    for (const a of this.allies) { a.t -= dt; const f = live[0]; if (!f) break; if (dist2(a.p, f.p) > 1.3) pursue(g, a.p, f.p.b, 3, dt); else { a.p.b.stop(); a.p.b.face(f.p.x, f.p.z, dt); if (a.t <= 0) { a.t = this.r(1.5, 2.5); a.p.act(this.one(MOVES)[0], 0.5); this.damage(f, 0.5, a.p); } } }
    for (const s of this.shots.slice()) {
      s.t += dt; const u = Math.min(1, s.t / s.T); s.p.x = lerp(s.a.x, s.b.x, u); s.p.z = lerp(s.a.z, s.b.z, u); s.p.y = lerp(s.a.y, s.b.y, u) + Math.sin(u * Math.PI) * 0.4; s.p.rx += dt * 15;
      if (u >= 1) { this.shots.splice(this.shots.indexOf(s), 1); g.burst(/bottle|pint/.test(s.p.model) ? 'glass' : 'debris', { x: s.p.x, y: s.p.y, z: s.p.z }, 14); g.sfx(/bottle|pint/.test(s.p.model) ? 'smash' : 'thud'); s.p.remove();
        if (s.f) { if (s.f.st !== 'ko') this.damage(s.f, 2, me); } else if (dist2(s.b, b) < 0.9) this.hurt(s.from); if (this.over) return; }
    }
    const near = fight && this.loose.find(l => !l.used && dist2(l.p, b) < 1.6); this.prompt = near ? 'Throw' : '';
    if (this.sec) { this.left -= dt; }
    this.hud(); g.grade({ hurt: this.hp <= 2 ? 0.3 : 0 }, 3);
    if (this.mode === 'fight') { if (live.length < this.cap && this.queue.length && (this.spawnT = (this.spawnT ?? 1) - dt) <= 0) { this.spawn(); this.spawnT = 1.2; } if (this.ko >= this.total) return this.finish(clamp(0.3 + 0.7 * this.hp / this.max, 0, 1), { hp: this.hp, perfects: this.perfects }, 1.3); if (this.sec && this.left <= 0) return this.o.survive ? this.finish(0.6, {}, 0.5) : this.fail('The polis arrived'); }
    if (this.mode === 'dodge' && this.left <= 0) return this.finish(clamp(0.3 + 0.7 * this.hp / this.max, 0, 1), { dodges: this.dodges }, 0.5);
    if (this.mode === 'escape') { if (dist2(b, this.to) < (g.w.indoor ? 1.3 : 2.2)) return this.finish(clamp(0.3 + 0.7 * this.hp / this.max, 0, 1), {}, 0.3); if (this.sec && this.left <= 0) this.fail('They cornered you'); }
  }
  attack(mx, mz) {
    const g = this.g, me = this.me, b = me.b;
    const l = this.loose.find(l => !l.used && dist2(l.p, b) < 1.6), far = l && this.target(mx, mz, 9);
    if (l && far) { l.used = true; this.swing = 0.4; me.face(far.p, true); me.act('throw', 0.5); g.sfx('whoosh'); const a = { x: b.x, y: b.y + 1.5, z: b.z }, e = { x: far.p.x, y: far.p.y + 1.3, z: far.p.z }; this.shots.push({ p: l.p, a, b: e, t: 0, T: Math.max(0.15, dist2(a, e) / P.brawlThrowMps), f: far }); return; }
    const f = this.target(mx, mz); this.chain = this.chainT > 0 ? this.chain + 1 : 0; this.chainT = P.brawlChainSec;
    const fin = this.chain >= 2, [anim, sfx] = fin ? MOVES[2 + Math.floor(this.r(0, 3))] : MOVES[this.chain];
    if (fin) this.chainT = 0;
    this.swing = fin ? P.brawlFinRestSec : P.brawlSwingSec; this.lunge = f; this.swungAt = this.t; if (f) me.face(f.p, true);
    me.act(anim, Math.min(this.swing, 0.42) + 0.15, { rate: 1.4 }); g.sfx('whoosh', 0.4, 1.2);
    this.pending = { f, t: 0.09, fin, sfx };
  }
  land({ f, fin, sfx }) {
    if (!f || f.st === 'ko' || dist2(f.p, this.me) > P.brawlReachM + 0.5) return;
    const open = f.open > this.t;
    // someone who has taken a beating plants their feet: jabs glance off until they have swung back
    if (!open && (f.poise > this.t || f.firm && f.st === 'wind')) { this.g.sfx('thud', 0.5, 1.3); f.hp = Math.max(0.5, f.hp - 0.25); if (!this.told) { this.told = true; this.g.hint('They have their guard up. Dodge the swing, then hit back.'); } return; }
    this.g.sfx(sfx, 1, fin ? 0.85 : 1);
    f.took = (this.t - (f.tookAt ?? -9) < 2 ? f.took : 0) + 1; f.tookAt = this.t;
    if (!open && f.took >= P.brawlPoise + (this.ease > 0.2 ? 1 : 0) - (f.heavy ? 1 : 0)) { f.took = 0; f.poise = this.t + P.brawlPoiseSec; }
    this.damage(f, (fin ? 1.5 : 1) * (open ? 1.5 : 1), this.me, fin);
  }
  damage(f, n, from, fin) {
    const g = this.g, d = dist2(f.p, from) || 1, nx = (f.p.x - from.x) / d, nz = (f.p.z - from.z) / d; f.hp -= n;
    const k = P.brawlKnockMps * (fin ? 1.6 : 0.7); f.kx = nx * k; f.kz = nz * k;
    g.burst('spit', { x: f.p.x, y: f.p.y + 1.5, z: f.p.z }, 6, 0.6);
    if (f.hp <= 0) {
      f.st = 'ko'; this.ko++; f.p.overlay = null; f.p.b.stop(); f.p.pose('fall'); f.kx *= 1.5; f.kz *= 1.5;
      g.hitstop(P.heavyStopMs); g.shake(0.45); g.sfx('fall'); g.burst('dust', f.p, 10, 1, 0.2); this.bark(this.o.barks);
      if (this.ko >= this.total && this.mode === 'fight') g.slowmo(P.slowScale, P.slowSec);
      this.call(f.spec.fn || this.o.onKo, f.p, this.ko); return;
    }
    if (from === this.me) { g.hitstop(fin ? 80 : P.lightStopMs); g.shake(fin ? 0.3 : 0.15); }
    if (!(f.heavy && f.st === 'wind' && !fin) && !(f.firm && f.st === 'wind')) { f.st = 'hurt'; f.t = fin ? 0.7 : 0.4; f.p.overlay = null; f.p.act(fin ? 'stumble' : 'hit', f.t); }
  }
  strike(f) {
    const g = this.g, b = this.me.b;
    if (f.thrower) { f.p.act('throw', 0.5); const a = { x: f.p.x, y: f.p.y + 1.6, z: f.p.z }, e = { x: f.ax, y: b.y + 1.2, z: f.az }; this.shots.push({ p: this.prop('g_bottle', a), a, b: e, t: 0, T: dist2(a, e) / 9, from: f.p }); return; }
    f.p.act(this.one(MOVES)[0], 0.5);
    const d = dist2(f.p, b);
    if (this.dodge > 0 || this.t - (this.dodgedAt ?? -9) < P.brawlDodgeSec + 0.1) {
      if (d < 3.5) { this.dodges++; g.sfx('whoosh'); if (this.t - this.dodgedAt < P.brawlPerfectSec) { this.perfects++; f.open = this.t + 1.5; f.t += 0.5; g.slowmo(0.4, 0.35); g.sfx('perfect', 0.6); } }
      return;
    }
    if (d < P.brawlFoeReachM + 0.2 || dist2({ x: f.ax, z: f.az }, b) < 0.7) this.hurt(f.p); else g.sfx('whoosh', 0.5);
  }
  hurt(from) {
    const g = this.g, b = this.me.b; if (this.mercy > 0 || this.dodge > 0) return;
    this.hp -= this.hp <= 1.5 && !this.lastStand ? 0.5 : 1; if (this.hp <= 1) this.lastStand = true;
    this.mercy = P.mercySec * 0.8; this.stun = 0.3; this.pending = null; this.me.act('hit', 0.4);
    const d = dist2(from, b) || 1; this.kx = (b.x - from.x) / d * 4; this.kz = (b.z - from.z) / d * 4;
    g.sfx('punch', 1, 0.8); g.shake(0.45); g.hitstop(70); g.flash(0.12);
    if (this.hp <= 0) { this.me.pose('fall'); g.sfx('fall'); this.fail(this.mode === 'fight' ? 'You got flattened' : 'They got you'); }
  }
  idle(dt) { this.me.b.move(this.g.w, 0, 0, 2, dt); for (const f of this.foes) { f.p.overlay = null; f.p.b.stop(); } }
  end_() { for (const f of this.foes) { f.p.overlay = null; if (this.result && this.o.leave && f.st === 'ko' && f.p.temp) this.owned.splice(this.owned.indexOf(f.p), 1); } }
  stop() { const down = this.result ? this.foes.filter(f => f.st === 'ko' && !f.p.temp).map(f => f.p) : []; super.stop(); for (const p of down) p.anim = 'lie'; }
  auto() {
    const b = this.me.b, threat = this.foes.find(f => f.st === 'wind' && f.t < 0.22 && dist2(f.p, b) < 2.6) || this.shots.find(s => !s.f && s.T - s.t < 0.2);
    const fight = this.mode === 'fight';
    if (threat && this.cool <= 0) { const src = threat.p.b || threat.from, d = dist2(src, b) || 1; let mx = -(src.z - b.z) / d, mz = (src.x - b.x) / d; if (this.g.w.blocked(b.x + mx * 1.5, b.z + mz * 1.5)) { mx = -mx; mz = -mz; } return { mx, mz, y: 1, [fight ? 'alt' : 'act']: true }; }
    if (this.mode === 'escape') return this.walk(this.to);
    const live = this.foes.filter(f => f.st !== 'ko').sort((p, q) => dist2(p.p, b) - dist2(q.p, b)), f = live[0]; if (!f) return {};
    const d = dist2(f.p, b) || 1, mx = (f.p.x - b.x) / d, mz = (f.p.z - b.z) / d;
    if (!fight) { const c = dist2(this.centre, b); if (c > 3) return this.walk(this.centre); return d < 2.5 ? { mx: -mz - mx * 0.5, mz: mx - mz * 0.5, y: 1 } : {}; }
    if (d > 1.6) return this.walk(f.p.b);
    return { mx: mx * 0.3, mz: mz * 0.3, act: this.swing <= 0 && !(f.st === 'wind' && f.t < 0.4) };
  }
  draw(kit) {
    const pool = []; for (let i = 0; i < 6; i++) pool.push({ r: ring(kit, 1, [2.5, 0.3, 0.15], 0.08), d: disc(kit, 1, [1.6, 0.15, 0.1], 0.3) });
    return { update: () => {
      const w = this.foes.filter(f => f.st === 'wind');
      pool.forEach((o, i) => { const f = w[i]; o.r.visible = o.d.visible = !!f; if (!f) return; const u = 1 - f.t / f.wind, R = f.thrower ? 0.9 : 1.1, x = f.thrower ? f.ax : lerp(f.p.x, f.ax, 0.6), z = f.thrower ? f.az : lerp(f.p.z, f.az, 0.6);
        o.r.position.set(x, f.p.y + 0.05, z); o.r.scale.setScalar(R); o.d.position.set(x, f.p.y + 0.04, z); o.d.scale.setScalar(Math.max(0.05, R * u)); });
    }, dispose: () => freeAll(kit) };
  }
}

const SMASH = { g_lamp: ['glass', 'smash', 1], g_vase: ['glass', 'smash', 1], g_chair: ['debris', 'thud', 2], g_tv: ['spark', 'smash', 3], g_bottle: ['glass', 'smash', 1], g_stool: ['debris', 'thud', 2], g_phone: ['debris', 'crunch', 1], g_papers: ['paper', 'rip', 1] };

// wreck: { props: [model | at | { at, prop, hp, tag, fx, sfx, fn }], n, sec, barks }
export class Wreck extends Play {
  start() {
    const g = this.g, o = this.o, me = this.mine();
    this.controls = { move: true, act: o.verb || 'Smash', run: true }; this.help = 'Get stuck in. Wreck the place.';
    const kinds = Object.keys(SMASH), src = o.props || Array.from({ length: o.n || P.wreckN }, (_, i) => kinds[i % kinds.length]);
    const spots = this.scatter(src.length, { r: 5, gap: 1.3 });
    this.list = src.map((s, i) => {
      const it = typeof s === 'string' && !g.has(s) ? { prop: s, at: spots[i] } : { prop: kinds[i % kinds.length], ...rec(s) };
      const K = SMASH[it.prop] || ['debris', 'smash', 1]; it.p = g.pos(it.at); it.s = this.stand(it.p); it.fx ||= K[0]; it.sfx ||= K[1]; it.hp ||= K[2];
      if (it.prop && !it.tag) it.obj = this.prop(it.prop, it.at, { dy: it.dy || 0 }); return it;
    });
    this.need = Math.min(o.n || this.list.length, this.list.length); this.n = 0; this.swing = 0; this.rage = 0;
    this.sec = this.easier(o.sec || P.wreckSec); this.left = this.sec; me.mood('furious');
    this.arena(() => this.list.filter(i => !i.done).map(i => i.p), { dist: 4.5 }); g.count(0, this.need, 'wrecked'); g.intensity = 1;
  }
  tick(dt, inp) {
    const g = this.g, me = this.me, b = me.b; this.left -= dt; this.swing -= dt; this.rage = Math.max(0, this.rage - dt * 0.15); g.timer(this.left);
    b.move(g.w, inp.mx || 0, inp.mz || 0, this.swing > 0.1 ? 1 : 3.8, dt);
    const it = this.nearest(this.list), near = it && (dist2(it.p, b) < P.wreckReachM || dist2(it.s, b) < 1.2) ? it : null;
    this.prompt = near ? near.label || 'Smash' : '';
    if (this.swing <= 0 && this.pressed()) {
      this.swing = P.wreckSwingSec; me.act(this.one(['punch', 'kick', 'swing', 'punch2', 'shove']), 0.45, { rate: 1.3 });
      if (!near) g.sfx('whoosh', 0.5);
      else {
        me.face(near.p, true); near.hp--; const at = { x: near.p.x, y: near.p.y + (near.dy || 0) + 0.4, z: near.p.z };
        g.sfx(near.sfx, 1, 0.9 + this.rage * 0.3); g.shake(0.3); g.hitstop(P.lightStopMs); g.burst(near.fx, at, 14); this.rage = Math.min(1, this.rage + 0.2);
        if (near.obj) { near.obj.rz = this.r(-0.4, 0.4); near.obj.ry += 0.5; }
        if (near.hp <= 0) {
          near.done = true; this.n++; g.count(this.n, this.need, 'wrecked'); g.sfx('thud'); g.burst('debris', at, 18, 1.3); g.burst('dust', at, 6); g.shake(0.2);
          if (near.tag) g.tag(near.tag, !!near.show);
          if (near.obj) { if (near.fx === 'glass') near.obj.remove(); else this.toss(near.obj, b.fx * 3, 2.5, b.fz * 3, { floor: g.w.height(near.p.x, near.p.z, near.p.y), sfx: 'thud' }); }
          this.bark(this.o.barks); this.call(near.fn, near); this.call(this.o.onSmash, near, this.n);
        }
      }
    }
    this.marks(this.list.filter(i => !i.done), true, 1.2); g.grade({ fever: this.rage * 0.35 }, 3);
    if (this.n >= this.need) { for (const i of this.list) if (i.obj && i.done && this.o.leave) this.owned.splice(this.owned.indexOf(i.obj), 1); return this.finish(clamp(0.4 + this.left / this.sec, 0.4, 1), {}, 0.8); }
    if (this.left <= 0) this.fail('You ran out of puff');
  }
  auto() { const it = this.nearest(this.list); if (!it) return {}; if (dist2(it.p, this.me) < P.wreckReachM - 0.2 || dist2(it.s, this.me) < 1) return { act: this.swing <= 0 }; return this.walk(it.s); }
}

// cross: { to, lanes, traffic: n | { models, speed, gap }, group, width, swagger }
export class Cross extends Play {
  start() {
    const g = this.g, o = this.o, me = this.mine();
    this.controls = { move: true, act: 'Dash' }; this.help = 'Wait for a gap, then go. Dash to clear a lane.';
    this.a = g.pos(me); this.b = this.spot(o.to ?? (g.has('cross') ? 'cross' : g.near(me, 16)));
    const L = dist2(this.a, this.b); this.len = Math.max(6, L); this.fx = L > 0.1 ? (this.b.x - this.a.x) / L : 0; this.fz = L > 0.1 ? (this.b.z - this.a.z) / L : -1;
    const T = typeof o.traffic === 'object' && !Array.isArray(o.traffic) ? o.traffic : { models: Array.isArray(o.traffic) ? o.traffic : null, k: typeof o.traffic === 'number' ? o.traffic : 1 };
    const kerb = o.kerb ?? (g.sc.set === 'london' && Math.abs(this.fx) > 0.9 ? clamp(Math.abs(this.a.x) - 6.4, 0.5, 6) : Math.min(2.5, this.len * 0.15)), road = Math.max(3, this.len - kerb * 2), n = clamp(o.lanes || Math.round(road / P.crossLaneM / 2) * 2 || 1, 1, Math.max(1, Math.min(6, Math.floor(road / 3)))), lw = road / n;
    this.lanes = Array.from({ length: n }, (_, i) => ({ s: kerb + lw * (i + 0.5), w: lw, dir: i < n / 2 ? -1 : 1, v: (T.speed || P.crossCarMps) * this.r(0.8, 1.2) * this.harder(1, 0.4), gap: (T.gap || P.crossGapSec) / (T.k || 1) * this.easier(1), cars: [], next: 0 }));
    this.models = T.models || (g.sc.set === 'london' ? [...CARS, 'cab', 'cab', 'redbus'] : CARS); this.span = o.span || P.crossSpanM;
    for (const l of this.lanes) { for (let x = -this.span + this.r(0, 15); x < this.span; x += l.v * l.gap * this.r(0.8, 1.5)) this.car(l, x); l.next = this.r(0.5, l.gap); }
    this.group = (o.group || []).map((id, i, L) => { const off = (i - (L.length - 1) / 2) * 1.1 + (i >= L.length / 2 ? 0.6 : -0.6); const p = this.cast(id, this.at(0, off)); p.gait = o.gait || 'swagger'; return { p, off }; });
    me.gait = o.gait || (this.group.length ? 'swagger' : 'walk');
    this.hits = 0; this.max = (o.hits || P.crossHits) + Math.round(this.ease * 3); this.mercy = 0; this.hop = 0; this.cool = 0; this.close = 0;
    g.mark([this.b]);
    const ry = Math.atan2(this.fx, this.fz);
    // the camera backs up only as far as the buildings behind allow
    const room = s0 => Math.max(1.8, g.w.ray(this.a.x, this.a.z, -this.fx, -this.fz, 8, 3) + s0 - 0.5);
    this.view((dt, S) => { const tall = S?.v.cam.aspect < 1 ? 1 : 0, far = 5.5 + tall * 2.5, s = this.along(me), back = Math.min(far, room(s)), c = this.at(s - back, this.side(me) * 0.6 + 0.5), t = this.at(s + 4.5, this.side(me) * 0.6); return { pos: [c.x, me.y + 3.2 + tall * 2.5, c.z], at: [t.x, me.y + 0.4, t.z], fov: 58 + (far - back) * 4, k: 5 }; }, { yaw: ry });
  }
  at(s, off = 0) { const x = this.a.x + this.fx * s - this.fz * off, z = this.a.z + this.fz * s + this.fx * off; return { x, z, y: this.g.w.height(x, z), ry: Math.atan2(this.fx, this.fz) }; }
  along(p) { return (p.x - this.a.x) * this.fx + (p.z - this.a.z) * this.fz; }
  side(p) { return -(p.x - this.a.x) * this.fz + (p.z - this.a.z) * this.fx; }
  car(l, x) { const m = this.one(this.models), c = { x, p: this.prop(m, this.at(l.s, x * l.dir)), L: /bus|coach/.test(m) ? 4.5 : 2.2, v: l.v }; l.cars.push(c); this.place(l, c); return c; }
  place(l, c) { const q = this.at(l.s, c.x * l.dir); Object.assign(c.p, { x: q.x, y: q.y, z: q.z, ry: Math.atan2(-this.fz * l.dir, this.fx * l.dir), v: c.v }); }
  tick(dt, inp) {
    const g = this.g, me = this.me, b = me.b; this.mercy -= dt; this.hop -= dt; this.cool -= dt;
    let mx = inp.mx || 0, mz = inp.mz || 0; const ml = Math.hypot(mx, mz);
    if (this.cool <= 0 && this.pressed()) { this.hop = P.crossHopSec; this.cool = 0.7; this.hx = ml > 0.2 ? mx / ml : this.fx; this.hz = ml > 0.2 ? mz / ml : this.fz; g.sfx('whoosh'); me.act('dodge', 0.35); }
    if (this.hop > 0) b.move(g.w, this.hx, this.hz, 10, dt, true); else b.move(g.w, mx, mz, this.o.speed || P.crossMps, dt, true);
    let s = clamp(this.along(b), -1.5, this.len + 1), off = clamp(this.side(b), -(this.o.width || 5), this.o.width || 5);
    const q = this.at(s, off); b.x = q.x; b.z = q.z; b.y = q.y;
    for (const f of this.group) { const t = this.at(s - 0.2, off + f.off); f.p.b.x = damp(f.p.x, t.x, 10, dt); f.p.b.z = damp(f.p.z, t.z, 10, dt); f.p.b.y = t.y; f.p.b.speed = b.speed; f.p.b.ry = dampAngle(f.p.ry, b.ry, 8, dt); }
    for (const l of this.lanes) {
      if ((l.next -= dt) <= 0) { const lastC = l.cars[l.cars.length - 1]; if (!lastC || lastC.x > -this.span + 8) { this.car(l, -this.span); l.next = l.gap * this.r(0.8, 1.6); } }
      const inLane = Math.abs(s - l.s) < 1.25;
      for (const c of l.cars.slice()) {
        const rel = off * l.dir - c.x; // >0: the car is coming toward us
        if (inLane && rel > 0 && rel < 9 && !c.honk) { c.honk = true; g.sfx('horn', 0.6); }
        c.x += c.v * dt; this.place(l, c);
        if (c.x > this.span) { c.p.remove(); l.cars.splice(l.cars.indexOf(c), 1); continue; }
        if (Math.abs(s - l.s) < 1.0 && Math.abs(rel) < c.L * 0.85 && this.mercy <= 0) {
          this.hits++; this.mercy = 1.5; g.sfx('brakes'); g.sfx('thud'); g.sfx('horn'); g.shake(0.6); g.hitstop(P.heavyStopMs); me.act('stumble', 0.8);
          const back = this.at(Math.max(0, l.s - Math.max(1.7, l.w / 2)), off); b.x = back.x; b.z = back.z; s = this.along(b); this.bark(this.o.barks);
          if (this.hits >= this.max) return this.fail('Flattened in traffic');
          g.toast('Watch the road!', 'bad');
        } else if (!c.near && Math.abs(rel) < 1 && Math.abs(s - l.s) < 2.2 && Math.abs(s - l.s) >= 1.0) { c.near = true; this.close++; g.sfx('whoosh', 0.7); }
      }
    }
    g.count(this.max - this.hits, this.max, 'chances left');
    if (s > this.len - 1) this.finish(clamp(1 - this.hits * 0.25, 0.3, 1), { hits: this.hits }, 0.4);
  }
  // Seconds until the next car reaches the player in this lane.
  eta(l) { const off = this.side(this.me) * l.dir; let e = 1e9; for (const c of l.cars) { const rel = off - c.x; if (rel > -c.L) e = Math.min(e, Math.max(0, rel - c.L) / c.v); } return e; }
  // A warning on the tarmac of any lane about to be crossed by traffic, for when the car is still out of frame.
  draw(kit) {
    const { THREE } = kit, geo = new THREE.PlaneGeometry(14, 1.8).rotateX(-Math.PI / 2);
    const strips = this.lanes.map(l => { const m = kit.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.25, 0.1), transparent: true, opacity: 0, depthWrite: false }))); m.renderOrder = 5; m.rotation.y = Math.atan2(this.fx, this.fz); return m; });
    return { update: () => this.lanes.forEach((l, i) => {
      const m = strips[i], e = this.eta(l), k = e < P.crossWarnSec && l.s > this.along(this.me) - 1.5 ? 1 - e / P.crossWarnSec : 0; m.visible = k > 0; if (!k) return;
      const q = this.at(l.s, this.side(this.me) - l.dir * 4); m.position.set(q.x, q.y + 0.05, q.z); m.material.opacity = 0.08 + k * 0.22 + (Math.sin(this.t * 18) > 0 ? 0.06 : 0);
    }), dispose: () => freeAll(kit) };
  }
  clear(l, secs) { const off = this.side(this.me) * l.dir; return !l.cars.some(c => { const rel = off - c.x; return rel > -c.L - 1 && rel < c.L + 1.5 + c.v * secs; }); }
  auto() {
    const s = this.along(this.me), go = { mx: this.fx, mz: this.fz, y: 1 }, sp = this.o.speed || P.crossMps;
    const cur = this.lanes.find(l => Math.abs(s - l.s) < 1.25);
    if (cur || this.goTo > s) return { ...go, act: !!cur && !this.clear(cur, 0.3) && this.cool <= 0 };
    const nxt = this.lanes.find(l => l.s > s); if (!nxt) return go;
    const d = nxt.s - 1.5 - s; if (d > 0.4) return go;
    // commit through every lane we cannot stop between
    let need = (d + 2.8) / sp, ok = this.clear(nxt, need + 0.15), end = nxt.s + 1.4; const i = this.lanes.indexOf(nxt);
    for (let j = i + 1; ok && j < this.lanes.length && this.lanes[j].w < 3.2; j++) { need += this.lanes[j].w / sp; end = this.lanes[j].s + 1.4; ok = this.clear(this.lanes[j], need + 0.15); }
    if (ok) this.goTo = end;
    if (ok) return go;
    this.stall = (this.stall || 0) + Math.min(0.1, this.t - (this.seenT ?? this.t)); this.seenT = this.t;
    if (this.stall > 8) { this.stall = 0; for (const l of this.lanes) for (const c of l.cars) if (this.side(this.me) * l.dir - c.x > -3) { c.p.remove(); c.x = 1e9; } }
    return {};
  }
}
