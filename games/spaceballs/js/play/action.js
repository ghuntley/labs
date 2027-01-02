// Baseline action set pieces: fly, aim, shoot, brawl, duel, dodge.
import { clamp, damp, lerp, turn, wrap, spline, vadd, vsub, vnorm, vdist, v3 } from '../core/util.js';
import { K, hpBar, finish, damage, cursor, fire, temp, actor, sweep, say } from './util.js';

// Fly a craft along a path. o: { ship, model, path, len, speed, box:[w,h], rings, hazards, hazard:{model,shape,size,color}, foes, foe, fire, hp, cam, ground, onAt:[{at,fn}] }
export const fly = {
  id: 'fly', buttons: { a: 'Fire', b: 'Roll' }, stick: true, hint: 'Steer through the rings and dodge trouble.',
  init(g, s, o) {
    s.path = spline(o.path || [[0, 0, 0], [0, 0, (o.len || 1500) / 2], [0, 0, o.len || 1500]]);
    s.speed = o.speed || 60; [s.bw, s.bh] = o.box || [14, 8]; s.d = 0; s.x = s.y = s.vx = s.vy = 0; s.hp = o.hp || K.heroHp; s.cool = 0; s.roll = 0; s.got = 0; s.hits = 0;
    s.ship = o.ship ? g.thing(o.ship) : temp(g, s, 'ship', { model: o.model || 'eagle5', at: [0, 0, 0] });
    s.k = o.scale || Math.max(s.ship.size[0], s.ship.size[2]) / 9;
    s.items = []; const L = s.path.len, R = g.rand;
    const add = (kind, d, x, y, extra) => { const it = { kind, d, x, y, r: (o.ringR || 4.5) * s.k, ...extra }; s.items.push(it); return it; };
    const nr = o.rings ?? 10, nh = o.hazards ?? 14, nf = o.foes ?? 0;
    for (let i = 0; i < nr; i++) add('ring', L * (0.1 + 0.82 * i / Math.max(1, nr)), R.range(-0.7, 0.7) * s.bw, R.range(-0.6, 0.6) * s.bh);
    for (let i = 0; i < nh; i++) { const d = L * (0.12 + 0.8 * (i + R()) / nh), near = s.items.find(q => q.kind === 'ring' && Math.abs(q.d - d) < 40); let x = R.range(-1, 1) * s.bw, y = R.range(-1, 1) * s.bh; if (near && Math.hypot(near.x - x, near.y - y) < 9 * s.k) x = -near.x; add('rock', d, x, y, { r: 3 * s.k }); }
    for (let i = 0; i < nf; i++) add('foe', L * (0.15 + 0.7 * i / nf), R.range(-0.8, 0.8) * s.bw, R.range(-0.6, 0.6) * s.bh, { r: 4 * s.k, hp: 2 });
    s.total = nr + nf; s.events = (o.onAt || []).map(e => ({ ...e }));
    if (o.fire === false) g.activity.buttons = { b: 'Roll' };
    this.place(g, s);
    g.cam.drive((c, dt) => {
      const F = s.path.frame(s.d), back = (o.cam || 16) * s.k, base = vadd(vadd(F.p, F.r, s.x * 0.7), F.u, s.y * 0.7);
      c.pos = vadd(vadd(base, F.f, -back), F.u, 4 * s.k); c.at = vadd(vadd(vadd(F.p, F.r, s.x * 0.9), F.u, s.y * 0.9 + 1.5 * s.k), F.f, 30 * s.k); c.fov = 62; c.roll = -s.vx * 0.004;
    });
  },
  world(s, d, x, y) { const F = s.path.frame(d); return vadd(vadd(F.p, F.r, x), F.u, y); },
  place(g, s) {
    const F = s.path.frame(s.d), p = vadd(vadd(F.p, F.r, s.x), F.u, s.y), sh = s.ship;
    sh.x = p.x; sh.y = p.y; sh.z = p.z; sh.yaw = Math.atan2(F.f.x, F.f.z) - s.vx * 0.01; sh.pitch = Math.asin(clamp(F.f.y, -1, 1)) + s.vy * 0.01; sh.roll = s.vx * 0.025 + (s.roll > 0 ? (1 - s.roll / 0.6) * Math.PI * 2 : 0);
  },
  update(g, s, dt, I) {
    const o = s.o, sp = s.bw * K.flySteer;
    s.vx = damp(s.vx, I.x * sp, K.flyLag, dt); s.vy = damp(s.vy, I.y * sp * 0.8, K.flyLag, dt);
    s.x = clamp(s.x + s.vx * dt, -s.bw, s.bw); s.y = clamp(s.y + s.vy * dt, -s.bh, s.bh);
    s.d += s.speed * dt; s.cool -= dt; s.roll -= dt;
    if (I.take('b') && s.roll < -0.4) { s.roll = 0.6; g.sfx('whoosh'); }
    this.place(g, s);
    for (const e of s.events) if (!e.done && s.d / s.path.len >= e.at) { e.done = true; e.fn(g, s); }
    let target = null;
    for (const it of s.items) {
      if (it.done) continue; const ahead = it.d - s.d;
      if (!it.p && ahead < 500) {
        const w = this.world(s, it.d, it.x, it.y), F = s.path.frame(it.d), yaw = Math.atan2(F.f.x, F.f.z);
        it.p = temp(g, s, it.kind, it.kind === 'ring' ? { at: w, yaw, shape: 'ring', size: [it.r * 2, 1, 1], color: o.ringColor || 0xffc040 }
          : it.kind === 'foe' ? { at: w, yaw: yaw + Math.PI, model: o.foe || 'fighter', scale: o.foeScale || 0.8 }
          : { at: w, yaw, shape: 'ball', mid: true, size: [it.r * 2, it.r * 2, it.r * 2], color: 0x6a6058, mat: 'rock', ...(o.hazard || {}) });
      }
      if (it.kind === 'foe' && it.p) { it.d += s.speed * 0.55 * dt; const w = this.world(s, it.d, it.x + Math.sin(s.t + it.r * 9 + it.x) * 2, it.y); Object.assign(it.p, w); if (ahead < 260 && ahead > 10 && Math.hypot(it.x - s.x, it.y - s.y) < 7 * s.k) target = it; }
      if (ahead < 0) {
        it.done = true; const m = Math.hypot(it.x - s.x, it.y - s.y);
        if (it.kind === 'ring') { if (m < it.r * 1.25 * (g.assist ? 1.3 : 1)) { s.got++; g.sfx('pickup'); g.award(100, 'ring'); say(g, s, 'ring'); } it.p?.remove(); }
        else { if (m < it.r + 1.5 * s.k && s.roll <= 0) { s.hits++; g.fx('explode', { at: it.p, scale: s.k }); g.sfx('crash'); say(g, s, 'hit'); it.p?.remove(); if (damage(g, s, 25)) return; } else if (it.p) { const p = it.p; g.after(1, () => p.remove()); } }
      }
    }
    if (o.fire !== false && fire(I) && s.cool <= 0) {
      s.cool = K.fireGapS; const to = target ? target.p : this.world(s, s.d + 200, s.x, s.y);
      g.fx('laser', { at: s.ship, to, color: 0x60ff80, scale: 3 * s.k }); g.sfx('laser', { vol: 0.5 });
      if (target && --target.hp <= 0) { target.done = true; s.got++; g.fx('explode', { at: target.p, scale: 1.5 * s.k }); g.sfx('explode'); g.award(200, 'foe'); target.p.remove(); say(g, s, 'kill'); }
    }
    const c = g.cam.project(this.world(s, s.d + 120, s.x, s.y)); s.reticle = o.fire === false ? null : { x: c.x, y: c.y, lock: !!target };
    s.bars = [hpBar(o.hpLabel || 'Hull', s.hp / (o.hp || K.heroHp)), hpBar('Distance', s.d / s.path.len, '#60b0ff')];
    s.count = s.total ? `${s.got}/${s.total}` : '';
    if (s.d >= s.path.len) return finish(g, (s.total ? s.got / s.total : 1) * 0.7 + 0.3 * (s.hp / (o.hp || K.heroHp)));
  },
  bot(g, s, I) {
    const nx = s.items.filter(i => !i.done && i.d > s.d).sort((a, b) => a.d - b.d);
    const goal = nx.find(i => i.kind !== 'rock'), rock = nx.find(i => i.kind === 'rock' && i.d - s.d < 70);
    let tx = goal ? goal.x : 0, ty = goal ? goal.y : 0;
    if (rock && Math.hypot(rock.x - tx, rock.y - ty) < 8 * s.k) tx = rock.x > 0 ? rock.x - 10 * s.k : rock.x + 10 * s.k;
    I.x = clamp((tx - s.x) / 3, -1, 1); I.y = clamp((ty - s.y) / 3, -1, 1); I.down.a = nx.some(i => i.kind === 'foe' && i.d - s.d < 250);
  },
  end(g, s) { sweep(s); s.ship.roll = 0; },
};

// Shoot at targets from a fixed view. o: { targets:[thing|{at,model,shape,size,move,hp}], need, from, fx, color, miss (must miss on purpose), time, gap, wobble, cam, spawn }
export const aim = {
  id: 'aim', buttons: { a: 'Fire' }, stick: true, aim: true, hint: 'Aim and fire.',
  init(g, s, o) {
    s.cx = s.cy = 0; s.cool = 0; s.got = 0; s.shots = 0; s.list = [];
    if (o.cam) g.cam.shot(o.cam);
    const add = s.add = t => {
      const spec = t.isActor || t.isProp || typeof t === 'string' ? { thing: g.thing(t) } : t;
      const th = spec.thing ? g.thing(spec.thing) : temp(g, s, 'tgt', { shape: spec.model ? undefined : 'orb', size: [1, 1, 1], color: 0xff5030, ...spec });
      const it = { th, spec, hp: spec.hp || o.hp || 1, x: th.x, y: th.y, z: th.z, ph: g.rand() * 6 }; s.list.push(it); return it;
    };
    (o.targets || []).forEach(add); s.need = o.need || s.list.length; s.spawnT = 0;
  },
  pt: it => (it.th.isActor ? it.th.chest : it.spec.off ? it.th.rel(...it.spec.off) : it.th),
  update(g, s, dt, I) {
    const o = s.o; cursor(s, I, dt); s.cool -= dt;
    if (o.spawn && (s.spawnT -= dt) <= 0 && s.list.filter(i => !i.done).length < (o.alive || 3)) { s.spawnT = o.every || 1; const it = s.add(o.spawn(g, s)); it.life = o.life || 5; }
    let best = null, bd = (o.assist || K.aimAssist) * (g.assist || I.device !== 'keys' ? 1.5 : 1);
    const wob = o.wobble || 0, cx = s.cx + Math.sin(s.t * 2.3) * wob, cy = s.cy + Math.cos(s.t * 1.7) * wob;
    s.marks = [];
    for (const it of s.list) {
      if (it.done) continue;
      if (it.spec.move) { const [ax, ay, az, f = 1] = it.spec.move, q = Math.sin(s.t * f + it.ph); it.th.x = it.x + ax * q; it.th.y = it.y + ay * Math.cos(s.t * f * 0.7 + it.ph); it.th.z = it.z + az * q; }
      if (it.life !== undefined && (it.life -= dt) <= 0) { it.done = true; it.th.remove(); continue; }
      const p = this.pt(it), c = g.cam.project(p); if (c.z <= 0) continue;
      s.marks.push({ at: p, kind: o.miss ? 'ally' : 'target' });
      const d = Math.hypot((c.x - cx) * g.aspect * 0.6, c.y - cy);
      if (d < (it.spec.r || bd)) { if (!best || d < best.d) best = { it, d, p }; }
    }
    s.reticle = { x: cx, y: cy, lock: !!best };
    if (fire(I) && s.cool <= 0 && (!o.single || I.hit.a)) {
      s.cool = o.gap || 0.3; s.shots++;
      const from = o.from ? g.cam.P(o.from) : vadd(g.cam.pos, v3(0, -0.6, 0)), to = best ? best.p : vadd(g.cam.pos, g.cam.ray(cx, cy), o.range || 80);
      g.fx(o.fx || 'laser', { at: from, to, color: o.color, scale: o.scale || 1 }); g.sfx(o.sfx || 'laser');
      if (o.miss) { // warning shots: near misses score
        const near = s.list.some(it => { const c = g.cam.project(this.pt(it)); return Math.hypot(c.x - cx, c.y - cy) < 0.6; });
        if (best) { say(g, s, 'oops'); g.shake(0.3); g.fx('sparks', { at: to, scale: o.scale || 1 }); } else if (near) { s.got++; g.award(150, 'near'); g.fx('explode', { at: to, scale: (o.scale || 1) * 0.5 }); say(g, s, 'hit'); }
      } else if (best) {
        const it = best.it; g.fx(o.impact || 'sparks', { at: best.p, scale: o.scale || 1 });
        if (--it.hp <= 0) { it.done = true; s.got++; g.award(150, 'hit'); if (it.th.isActor) it.th.do('knock'); else if (it.th.temp) { g.fx(o.boom || 'explode', { at: best.p, scale: (o.scale || 1) * 0.6 }); it.th.remove(); } o.onHit?.(g, s, it.th); say(g, s, 'hit'); }
      } else say(g, s, 'miss');
    }
    s.count = `${s.got}/${s.need}`;
    if (o.time) { s.bars = [hpBar('Time', 1 - s.t / (o.time * g.diff.time), '#ffb040')]; if (s.t > o.time * g.diff.time) { if (o.soft) return finish(g, s.got / s.need * 0.5); g.fail(o.fail || 'Cut! Too slow.'); return; } }
    if (s.got >= s.need) return finish(g, o.miss ? 0.9 : s.need / Math.max(s.need, s.shots / (o.hp || 1)) + 0.2);
  },
  bot(g, s, I, dt) {
    const it = s.list.find(i => !i.done); if (!it) return; const c = g.cam.project(this.pt(it));
    const tx = clamp(c.x + (s.o.miss ? (c.x > 0 ? -0.35 : 0.35) : 0), -0.9, 0.9), ty = clamp(c.y, -0.85, 0.85);
    I.x = clamp((tx - s.cx) * 6, -1, 1); I.y = clamp((ty - s.cy) * 6, -1, 1);
    if (Math.hypot(tx - s.cx, ty - s.cy) < 0.08) I.press('a');
  },
  end(g, s) { sweep(s, true); },
};

function spawnFoes(g, s, wave) {
  for (const w of wave) {
    const f = typeof w === 'object' && !Array.isArray(w) ? w : { at: w };
    const a = f.actor ? g.thing(f.actor) : actor(g, s, 'foe', f.cast || s.o.cast || 'trooper', f.at, { hp: f.hp || s.o.foeHp || 30, team: 'foe', held: f.held ?? s.o.foeHeld ?? null, extra: true });
    a.hp = a.maxHp = f.hp || s.o.foeHp || a.hp; a.team = 'foe'; a.alive = true;
    s.foes.push({ a, cd: g.rand.range(0.8, 2.2), wind: 0, stun: 0, ...f });
  }
}
function waves(g, s, o) { s.waves = (o.waves || [o.foes || []]).slice(); s.foes = []; s.kills = 0; s.total = s.waves.reduce((n, w) => n + w.length, 0); spawnFoes(g, s, s.waves.shift() || []); }
function nextWave(g, s) { if (s.foes.some(f => f.a.alive)) return false; if (!s.waves.length) return true; spawnFoes(g, s, s.waves.shift()); say(g, s, 'wave'); return false; }
function hurtFoe(g, s, f, n) {
  f.a.hp -= n; f.wind = 0;
  if (f.a.hp <= 0) { f.a.alive = false; f.a.stop(); f.a.solid = false; f.a.do(g.rand() < 0.5 ? 'knock' : 'fall'); s.kills++; g.award(150, 'foe'); g.hitStop(); say(g, s, 'kill'); s.o.onKill?.(g, s, f.a); }
  else { f.a.do('hit'); f.stun = 0.35; }
}
const nearest = (s, p, max = 1e9) => { let b = null, bd = max; for (const f of s.foes) if (f.a.alive) { const d = f.a.dist(p); if (d < bd) { bd = d; b = f; } } return b; };

// Third-person blaster fight with auto-aim. o: { waves|foes, cast, foeHp, weapon, allies, reflect, dmg, hp, range }
export const shoot = {
  id: 'shoot', control: 'walk', buttons: { a: 'Fire', b: 'Roll' }, stick: true, hint: 'Fire at the troopers. Roll to dodge.',
  init(g, s, o) {
    const p = g.player; s.hp = o.hp || K.heroHp; s.cool = 0; s.roll = 0; s.bolts = []; s.held = p.held.R; s.loop = p.loop;
    if (o.weapon !== null) p.hold(o.weapon || 'rifle'); waves(g, s, { foeHeld: 'rifle', foeHp: 60, ...o });
    if (!o.keepCam) g.cam.follow({ ...(g.heroCam || {}), dist: 5.5, pitch: 0.32, ...(o.cam || {}), blend: 0.5 });
  },
  update(g, s, dt, I) {
    const p = g.player, o = s.o; s.cool -= dt; s.roll -= dt;
    if (I.take('b', 0.15) && s.roll < -0.3) { s.roll = K.dodgeS; p.do('roll', { speed: 1.5 }); g.sfx('whoosh', { vol: 0.5 }); const d = p.rel(0, 0, 3.5); g.world.collide(d, 0.3); g.slide(p, [d.x, d.z], K.dodgeS); }
    const t = nearest(s, p, o.range || 40);
    p.strafe = !!t && s.roll <= 0; if (p.strafe) p.yaw = turn(p.yaw, Math.atan2(t.a.x - p.x, t.a.z - p.z), 14, dt);
    if (fire(I) && s.cool <= 0 && s.roll <= 0 && !o.reflect) {
      s.cool = o.gap || K.fireGapS; p.do('shoot', { upper: true }); g.sfx('laser', { vol: 0.6 });
      const from = p.rel(0.25, 1.3, 0.6);
      if (t && g.world.sees(from, t.a.chest)) { g.fx('laser', { at: from, to: t.a.chest, color: o.color || 0x50ff70 }); g.fx('sparks', { at: t.a.chest }); hurtFoe(g, s, t, o.dmg || 15); }
      else g.fx('laser', { at: from, to: p.rel(0, 1.3, 30), color: o.color || 0x50ff70 });
    }
    for (const f of s.foes) {
      if (!f.a.alive) continue; const a = f.a, d = a.dist(p); a.face(p);
      if ((f.stun -= dt) > 0) continue;
      if (d > (f.keep || 12) && !a.path && !f.still) a.go(p, { near: 9, speed: 3 });
      if (f.wind > 0) { f.wind -= dt; if (f.wind <= 0) { a.do('shoot', { upper: true }); g.sfx('laser', { vol: 0.4, rate: 0.8 }); const from = a.rel(0.2, 1.3, 0.6), dir = vnorm(vsub(vadd(p.chest, v3(g.rand.range(-0.6, 0.6), 0, g.rand.range(-0.6, 0.6))), from)); s.bolts.push({ p: from, dir, t: 2.5, f }); } continue; }
      if ((f.cd -= dt * g.diff.foe) <= 0 && g.world.sees(a.chest, p.chest)) { f.wind = K.foeWindS; f.cd = K.foeGapS * g.rand.range(0.7, 1.5); a.pose('aim'); g.fx('flash', { at: a.rel(0.2, 1.3, 0.6), color: 0xff3020 }); }
    }
    for (const al of o.allies || []) { const a = g.thing(al); a.data.cd = (a.data.cd ?? 1) - dt; const f = nearest(s, a, 30); if (f && a.data.cd <= 0) { a.data.cd = 1.6; a.face(f.a); a.do('shoot', { upper: true }); g.fx('laser', { at: a.chest, to: f.a.chest, color: 0x50ff70 }); hurtFoe(g, s, f, 8); } }
    s.bolts = s.bolts.filter(b => {
      const q = vadd(b.p, b.dir, K.boltMps * dt); b.t -= dt;
      g.fx('laser', { at: b.p, to: vadd(q, b.dir, 1.2), color: b.back ? 0x50ff70 : 0xff3020, dur: 0.05 });
      b.p = q;
      if (b.back) { if (vdist(q, b.f.a.chest) < 1.2 || !b.f.a.alive) { if (b.f.a.alive) hurtFoe(g, s, b.f, 99); return false; } b.dir = vnorm(vsub(b.f.a.chest, q)); return b.t > 0; }
      if (vdist(q, p.chest) < (o.reflect ? 1.6 : 0.7)) {
        if (o.reflect && (fire(I) || g.assist)) { b.back = true; b.t = 3; g.sfx('ricochet'); g.rate('good', 0.3); return true; }
        if (s.roll <= 0) { damage(g, s, o.foeDmg || 10); say(g, s, 'hurt'); return false; }
      }
      return b.t > 0 && g.world.ground(q.x, q.z) < q.y;
    });
    s.marks = s.foes.filter(f => f.a.alive).map(f => ({ at: f.a.head, kind: f.wind > 0 ? 'warn' : f === t ? 'target' : 'foe' }));
    s.bars = [hpBar(p.name, s.hp / (o.hp || K.heroHp))]; s.count = `${s.kills}/${s.total}`;
    if (nextWave(g, s)) return finish(g, s.hp / (o.hp || K.heroHp));
  },
  bot(g, s, I) { const t = nearest(s, g.player); if (!t) return; I.down.a = true; if (t.a.dist(g.player) > 14 || !g.world.sees(g.player.chest, t.a.chest)) g.steer(t.a); },
  end(g, s, r) { const p = g.player; if (p) { p.hold(s.held); p.pose(s.loop); } sweep(s, s.o.keepBodies); },
};

// Fists and slapstick. o: { waves|foes, moves, dmg }
export const brawl = {
  id: 'brawl', control: 'walk', buttons: { a: 'Bop', b: 'Dodge' }, stick: true, hint: 'Bop them. Dodge when they wind up.',
  init(g, s, o) { s.hp = o.hp || K.heroHp; s.cool = 0; s.roll = 0; s.combo = 0; waves(g, s, o); },
  update(g, s, dt, I) {
    const p = g.player, o = s.o; s.cool -= dt; s.roll -= dt;
    if (I.take('b', 0.15) && s.roll < -0.2) { s.roll = K.dodgeS; p.do('dodge'); g.sfx('whoosh', { vol: 0.5 }); const d = p.rel(0, 0, -2); g.world.collide(d, 0.3); g.slide(p, [d.x, d.z], 0.3); }
    if ((I.take('a', 0.2) || (I.down.a && s.cool < -0.1)) && s.cool <= 0) {
      s.cool = K.swingS; const t = nearest(s, p, 3.5), mv = (o.moves || ['punch', 'slap', 'kick'])[s.combo++ % (o.moves || [1, 2, 3]).length];
      p.do(mv, { speed: 1.3 }); g.sfx('whoosh', { vol: 0.4 });
      if (t) { p.face(t.a, true); if (t.a.dist(p) > 1.3) { const d = t.a.dist(p), k = (d - 1.1) / d; g.slide(p, [lerp(p.x, t.a.x, k), lerp(p.z, t.a.z, k)], 0.12); } g.after(0.12, () => { if (!t.a.alive) return; g.sfx(mv === 'slap' ? 'slap' : 'punch'); g.fx('bonk', { at: t.a.head }); g.shake(0.15); hurtFoe(g, s, t, o.dmg || 15); }); }
    }
    let busy = s.foes.filter(f => f.wind > 0).length;
    for (const f of s.foes) {
      if (!f.a.alive) continue; const a = f.a, d = a.dist(p);
      if ((f.stun -= dt) > 0) continue;
      if (f.wind > 0) { f.wind -= dt; if (f.wind <= 0) { a.do('punch'); if (d < 2.2 && s.roll <= 0) { p.do('hit'); g.sfx('punch'); damage(g, s, o.foeDmg || 10); say(g, s, 'hurt'); } } continue; }
      if (d > 1.6) { if (!a.path || (f.re = (f.re || 0) - dt) <= 0) { f.re = 0.5; a.go(p, { near: 1.3, speed: 2.8 * g.diff.foe }); } }
      else { a.stop(); a.face(p); if ((f.cd -= dt * g.diff.foe) <= 0 && busy < 1) { f.wind = K.foeWindS; f.cd = g.rand.range(1, 2); busy++; g.fx('flash', { at: a.head, color: 0xff4020, scale: 0.5 }); } }
      if (d > 1.6) f.cd -= dt * 0.5;
    }
    s.marks = s.foes.filter(f => f.a.alive && f.wind > 0).map(f => ({ at: f.a.head, kind: 'warn' }));
    s.bars = [hpBar(p.name, s.hp / (o.hp || K.heroHp))]; s.count = `${s.kills}/${s.total}`;
    if (nextWave(g, s)) return finish(g, s.hp / (o.hp || K.heroHp));
  },
  bot(g, s, I) { const t = nearest(s, g.player); if (!t) return; if (t.wind > 0 && t.wind < 0.2) I.press('b'); else if (t.a.dist(g.player) > 2.5) g.steer(t.a); else if (s.cool <= 0) I.press('a'); },
  end(g, s) { sweep(s, s.o.keepBodies); },
};

// One on one with Schwartz blades. o: { foe, hp, foeHp, blade, foeBlade, until (stop at this share of foe health), zap }
export const duel = {
  id: 'duel', control: 'walk', buttons: { a: 'Strike', b: 'Parry', c: 'Dodge' }, stick: true, hint: 'Strike, and parry just before the blow lands.',
  init(g, s, o) {
    const p = g.player, f = s.f = g.thing(o.foe || 'helmet'); s.hp = o.hp || K.heroHp; s.max = s.fhp = o.foeHp || 100; s.cool = 0; s.parry = 0; s.roll = 0; s.cd = 1.5; s.wind = 0; s.open = 0; s.combo = 0; s.chain = 0;
    p.hold(o.blade || 'saberGold'); f.hold(o.foeBlade || 'saber'); p.pose('guard'); f.pose('guard'); p.strafe = true; f.strafe = true; g.sfx('saberOn');
    g.cam.drive((c, dt) => {
      const mx = (p.x + f.x) / 2, mz = (p.z + f.z) / 2, yaw = Math.atan2(f.x - p.x, f.z - p.z) + 0.6, d = Math.max(5, p.dist(f) + 3);
      s.cyaw = s.cyaw === undefined || !dt ? yaw : turn(s.cyaw, yaw, 2.5, dt);
      const at = v3(mx, p.y + 1.2, mz); c.at = at; c.pos = g.cam.pull(at, v3(mx - Math.sin(s.cyaw) * d, p.y + 2.2, mz - Math.cos(s.cyaw) * d)); c.fov = 50;
    }, 0.5);
  },
  update(g, s, dt, I) {
    const p = g.player, f = s.f, o = s.o, d = p.dist(f), w = g.diff.window * (g.assist ? 1.4 : 1);
    s.cool -= dt; s.parry -= dt; s.roll -= dt; s.open -= dt;
    p.yaw = turn(p.yaw, Math.atan2(f.x - p.x, f.z - p.z), 12, dt); f.yaw = turn(f.yaw, Math.atan2(p.x - f.x, p.z - f.z), 10, dt);
    const mid = v3((p.x + f.x) / 2, p.y + 1.3, (p.z + f.z) / 2);
    if (I.take('b', 0.1) && s.parry < -0.15) { s.parry = K.parryS * w; p.do('parry'); }
    if (I.take('c', 0.1) && s.roll < -0.3) { s.roll = K.dodgeS; p.do('dodge'); g.sfx('whoosh', { vol: 0.5 }); const q = p.rel(I.x || 1, 0, -1.5); g.world.collide(q, 0.3); g.slide(p, [q.x, q.z], 0.3); }
    if (I.take('a', 0.2) && s.cool <= 0) {
      s.cool = K.swingS; p.do(['slash', 'slash2', 'slash3'][s.combo++ % 3], { speed: 1.3 }); g.sfx('whoosh', { vol: 0.5, rate: 0.7 });
      if (d < 4 && d > 1.6) { const k = (d - 1.5) / d; g.slide(p, [lerp(p.x, f.x, k), lerp(p.z, f.z, k)], 0.12); }
      if (d < 4) g.after(0.13, () => {
        if (s.open > 0 || (s.wind <= 0 && g.rand() < 0.35)) { s.fhp -= s.open > 0 ? 14 : 7; f.do('hit'); g.fx('sparks', { at: f.chest, color: 0xffc040 }); g.sfx('clash'); g.hitStop(0.05); g.shake(0.2); say(g, s, 'hit'); }
        else { f.do('parry'); g.fx('clang', { at: mid }); g.sfx('clash', { rate: 1.2 }); if (s.wind <= 0) s.cd = Math.min(s.cd, 0.5); }
      });
    }
    if (s.wind > 0) {
      s.wind -= dt;
      if (s.wind <= 0) {
        f.do(s.zap ? 'cast' : ['slash', 'slash2', 'thrust'][s.chain % 3], { speed: 1.3 });
        if (s.zap) g.fx('zap', { at: f.chest, to: p.chest });
        if (s.parry > 0 && !s.zap) { s.open = 1.4; s.chain = 0; f.do('recoil'); g.fx('clang', { at: mid, scale: 1.5 }); g.sfx('clash'); g.hitStop(0.1); g.rate('perfect', 0.4); say(g, s, 'parry'); }
        else if (s.roll > 0 || (!s.zap && d > 2.8)) { g.rate('good', 0.2); s.open = Math.max(s.open, 0.5); }
        else { p.do('hit'); g.sfx('clash', { rate: 0.8 }); say(g, s, 'hurt'); if (damage(g, s, o.foeDmg || 12)) return; }
        if (s.chain > 0 && s.open <= 0) { s.chain--; s.wind = 0.5; } else s.cd = g.rand.range(1.1, 2) / g.diff.foe;
      }
    } else if (s.open <= 0) {
      if (d > 2.2 && !o.zap) { if (!f.path || (s.re = (s.re || 0) - dt) <= 0) { s.re = 0.4; f.go(p, { near: 1.8, speed: 3 }); } }
      else f.path && f.stop();
      if ((s.cd -= dt) <= 0 && (d < 3 || o.zap)) { f.stop(); s.zap = !!o.zap || (o.zaps && g.rand() < 0.3); s.wind = (o.wind || 0.65) * Math.max(0.8, w); s.chain = g.rand() < 0.35 * g.diff.foe ? 1 : 0; g.fx('flash', { at: f.head, color: 0x40ff60, scale: 0.6 }); g.sfx('hum', { vol: 0.5 }); }
    }
    s.marks = s.wind > 0 ? [{ at: f.head, kind: 'warn' }] : [];
    s.bars = [hpBar(p.name, s.hp / (o.hp || K.heroHp)), hpBar(f.name, s.fhp / s.max, '#e04848')];
    if (s.fhp <= s.max * (o.until || 0)) return finish(g, s.hp / (o.hp || K.heroHp));
  },
  bot(g, s, I) {
    const d = g.player.dist(s.f);
    if (s.wind > 0) { if (s.wind < 0.15) I.press(s.zap ? 'c' : 'b'); return; }
    if (d > 2.4) g.steer(s.f); else if (s.cool <= 0) I.press('a');
  },
  end(g, s) { s.f.stop(); s.f.strafe = false; },
};

// Stay out of telegraphed blasts. o: { from, n | dur, every, r, wind, fx, color }
export const dodge = {
  id: 'dodge', control: 'walk', buttons: { b: 'Dive' }, stick: true, hint: 'Keep out of the marked spots.',
  init(g, s, o) { s.hp = o.hp || K.heroHp; s.cd = 0.8; s.zones = []; s.n = 0; s.roll = 0; s.need = o.n || 8; },
  update(g, s, dt, I) {
    const p = g.player, o = s.o; s.roll -= dt;
    if ((I.take('b', 0.15) || I.take('a', 0.15)) && s.roll < -0.3) { s.roll = K.dodgeS; p.do('roll', { speed: 1.5 }); g.sfx('whoosh', { vol: 0.5 }); const q = p.speed > 0.5 ? v3(p.x + p.vx / p.speed * 3, p.y, p.z + p.vz / p.speed * 3) : p.rel(2.5, 0, 0); g.world.collide(q, 0.3); g.slide(p, [q.x, q.z], 0.35); }
    if ((s.cd -= dt) <= 0 && s.n < s.need) {
      s.cd = (o.every || 1.3) / g.diff.foe; s.n++;
      const src = o.from ? g.thing(o.from) : null; if (src?.isActor) { src.face(p); src.pose('castHold'); }
      const pr = temp(g, s, 'zone', { at: [p.x, p.y + 0.05, p.z], shape: 'ring', size: [(o.r || 1.6) * 2, 1, 1], color: 0xff3020, pitch: Math.PI / 2 });
      s.zones.push({ x: p.x, y: p.y, z: p.z, t: (o.wind || 1.0) * g.diff.window, r: o.r || 1.6, pr, src });
    }
    s.zones = s.zones.filter(z => {
      if ((z.t -= dt) > 0) return true;
      const to = v3(z.x, z.y + 0.3, z.z), from = z.src ? g.cam.P(z.src) : v3(z.x, z.y + 20, z.z);
      if (z.src?.isActor) { z.src.pose('idle'); z.src.do('cast'); }
      g.fx(o.fx || 'zap', { at: from, to, color: o.color }); g.fx('scorch', { at: to }); g.sfx(o.sfx || 'zap'); z.pr.remove();
      if (Math.hypot(p.x - z.x, p.z - z.z) < z.r && s.roll <= 0) { p.do('hit'); damage(g, s, o.dmg || 25); say(g, s, 'hurt'); } else { g.award(100, 'dodge'); say(g, s, 'dodged'); }
      return false;
    });
    s.bars = [hpBar(p.name, s.hp / (o.hp || K.heroHp))]; s.count = `${s.n}/${s.need}`;
    if (s.n >= s.need && !s.zones.length) return finish(g, s.hp / (o.hp || K.heroHp));
  },
  bot(g, s, I) { const p = g.player, z = s.zones.find(z => Math.hypot(p.x - z.x, p.z - z.z) < z.r + 0.5); if (!z) return; const c = g.pos(s.o.center || [ (g.world.bounds[0] + g.world.bounds[2]) / 2, (g.world.bounds[1] + g.world.bounds[3]) / 2 ]); let a = Math.atan2(c.x - p.x, c.z - p.z) + 1.2; for (let i = 0; i < 8; i++, a += 0.8) { const q = { x: p.x + Math.sin(a) * 3, y: p.y, z: p.z + Math.cos(a) * 3 }; if (!g.world.blocked(q.x, q.z)) { g.steer(q); return; } } },
  end(g, s) { sweep(s); },
};
