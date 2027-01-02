// Gameplay simulation. PLACEHOLDER: the play owner replaces this and keeps every method and option.
// Pure JavaScript, no DOM or three.js.
import { T } from '../core/tuning.js';
import { TUNE, KIT, FOE, KIT_OF } from './tuning.js';
import { GAMES } from './games.js';
import { approach, clamp, dist, dist2, turnTo, yawTo, dampAngle, norm, sub, madd, lerp } from '../core/math.js';

export function create(g) { return new Play(g); }

class Play {
  constructor(g) { this.g = g; this.tune = TUNE; this.boost = { dmg: 1, taken: 1 }; this.reset(); }
  reset() { this.fighters = []; this.shots = []; this.enc = null; this.power = 0.5; this.combo = 0; this.cool = 0; this.coyote = 0; this.buffer = 0; this.hud = null; this.waveN = 0; this.jumps = 0; this.g.cam.group = null; }
  kitFor(a, name) { return KIT[name] ? name : KIT_OF[a.cast] || 'brawler'; }
  possess(a, o = {}) {
    this.opts = o; this.kitName = o.kit || 'explore';
    const K = this.K = KIT[this.kitName === 'fight' ? this.kitFor(a) : this.kitName] || KIT.explore;
    a.hp = a.maxHp = o.hp || K.hp || 100; a.alive = true; a.f = { state: 'idle', t: 0, inv: 0 };
    if (K.held && !a.held.handR) a.hold(K.held);
    a.ctrl = (act, dt) => this.control(act, dt);
  }
  release(a) { a.ctrl = null; a.f = null; a.sneak = false; }

  control(a, dt) {
    const g = this.g, inp = g.input, K = this.K, o = this.opts;
    if (a.goal || a.mode === 'fixed') return false;
    if (!a.alive) { a.speed = 0; return true; }
    if (!g.free) { a.speed = approach(a.speed, 0, 30 * dt); a.vel[0] = a.vel[2] = 0; if (a.mode === 'ground') a.settle(dt); return a.faceTarget === null; }
    const mv = g.moveVec(), mag = Math.hypot(mv[0], mv[2]), k = clamp(0.6 + a.height * 0.22, 0.65, 1.3) * (o.speed || 1) * (K.speed || 1);
    if (K.sneak) a.sneak = !inp.down.sprint; else if (inp.consume('sneak')) a.sneak = !a.sneak;
    let top = (a.sneak ? T.sneakMps * 1.3 : o.walkOnly || K.walk ? T.walkMps * 1.4 : inp.down.sprint ? T.runMps * 1.15 : T.jogMps) * k * mag;
    a.speed = approach(a.speed, top, (top > a.speed ? 5 / T.accelSec : 5 / T.decelSec) * dt);
    if (mag > 0.05) { a.moveDir = [mv[0] / mag, 0, mv[2] / mag]; a.yaw = turnTo(a.yaw, Math.atan2(mv[0], mv[2]), T.turnRadPerSec * dt); }
    a.vel[0] = a.moveDir[0] * a.speed; a.vel[2] = a.moveDir[2] * a.speed;
    if (a.mode === 'fly') { a.vel[1] = ((inp.down.jump ? 1 : 0) - (inp.down.dodge ? 1 : 0)) * 8; for (let i = 0; i < 3; i++) a.pos[i] += a.vel[i] * dt; return true; }
    const H = T.jumpHeightM * (K.jump || 1) * clamp(0.5 + a.height * 0.3, 0.6, 1.2), grav = 2 * H / T.jumpApexSec ** 2;
    this.coyote = a.grounded ? T.coyoteMs / 1000 : this.coyote - dt; if (a.grounded) this.jumps = 0;
    this.buffer = inp.hit.jump ? T.jumpBufferMs / 1000 : this.buffer - dt;
    if (!K.walk && !o.walkOnly && ((this.buffer > 0 && this.coyote > 0) || (inp.hit.jump && !a.grounded && this.jumps < (K.jumps || 1) && this.coyote <= 0))) {
      a.vel[1] = 2 * H / T.jumpApexSec; this.jumps = a.grounded || this.coyote > 0 ? 1 : this.jumps + 1; a.grounded = false; this.coyote = this.buffer = 0; a.boing(0.5); g.sfx('jump', { vol: 0.5 });
    }
    a.pos[0] += a.vel[0] * dt; a.pos[2] += a.vel[2] * dt;
    g.world.push(a.pos, a.radius, a.height); g.world.contain(a.pos, a.radius);
    const gr = g.world.ground(a.pos[0], a.pos[1], a.pos[2], T.stepUpM);
    if (a.grounded && gr && a.pos[1] - gr.y < T.snapDownM) { a.pos[1] = gr.y; a.surface = gr.mat; a.vel[1] = 0; }
    else { a.grounded = false; a.vel[1] -= grav * (a.vel[1] < 0 ? T.fallGravityMul : 1) * dt; a.pos[1] += a.vel[1] * dt; if (gr && a.pos[1] <= gr.y && a.vel[1] <= 0) { if (a.vel[1] < -8) { g.sfx('land', { vol: 0.5 }); g.fx('land_dust', { pos: [...a.pos], surface: gr.mat }); a.boing(-0.5); } a.pos[1] = gr.y; a.vel[1] = 0; a.grounded = true; } }
    if (a.pos[1] < g.world.killY) { g.event('fell', { actor: a }); if (!this.enc?.spec.noFail && !o.noFall) g.fail('You took a tumble.'); }
    this.fight(a, dt);
    return true;
  }
  foes(a) { return this.fighters.filter(f => f.alive && !f.removed && f.team !== a.team && f.team !== 'neutral'); }
  get enemies() { return this.fighters.filter(f => f.alive && !f.removed && f.team === 'foe'); }
  nearest(a, max = 1e9) { let b = null, bd = max; for (const f of this.foes(a)) { const d = dist(a.pos, f.pos) - f.radius; if (d < bd) { bd = d; b = f; } } return b; }
  smashNear(a, r) { for (const p of this.g.props.values()) if (p.breakable && !p.broken && p.visible && dist2(p.pos, a.pos) < r + Math.max(p.size[0], p.size[2]) / 2) { p.hp -= 1; if (p.hp <= 0) p.destroy({ dir: norm(sub(p.pos, a.pos)) }); } }
  fight(a, dt) {
    const g = this.g, inp = g.input, K = this.K; this.cool -= dt; a.f.inv -= dt;
    if (!K.moves) return;
    const reach = (K.reach || 1.6) + a.radius;
    if (inp.consume('dodge')) { a.anim('dodge'); a.f.inv = 0.45; g.event('dodge', { actor: a }); }
    if (inp.consume('special') && this.power >= 0.5) { this.power -= 0.5; a.anim(K.special || 'special'); g.fx(K.specialFx || 'shockwave', { actor: a, dir: [Math.sin(a.yaw), 0, Math.cos(a.yaw)] }); g.sfx(K.specialSfx || 'roar'); g.shake(0.4); g.event('special', { actor: a }); for (const f of this.foes(a)) if (dist2(f.pos, a.pos) < 6) this.damage(f, 35, a, { heavy: true }); this.smashNear(a, 5); }
    if (this.cool > 0) return;
    const heavy = inp.hit.heavy || inp.hit.grab;
    if (inp.hit.attack || heavy || (inp.down.attack && TUNE.opts.holdToCombo)) {
      const f = this.nearest(a, 5); this.cool = heavy ? 0.55 : 0.3;
      a.anim(inp.hit.grab ? 'hurl' : heavy ? K.heavy || 'hammer' : K.moves[this.combo % K.moves.length]); g.sfx('whoosh', { vol: 0.4 });
      if (f) { a.yaw = yawTo(a.pos, f.pos); const d = dist2(a.pos, f.pos), want = a.radius + f.radius + 0.5; if (d > want) { const s = Math.min(d - want, 2.5); a.pos[0] += (f.pos[0] - a.pos[0]) / d * s; a.pos[2] += (f.pos[2] - a.pos[2]) / d * s; } }
      this.smashNear(a, reach);
      if (f && dist2(a.pos, f.pos) - f.radius < reach + 0.6) { this.damage(f, (heavy ? 24 : 12) * (K.dmg || 1), a, { heavy }); this.combo++; this.comboT = 2.5; g.stats.combo = Math.max(g.stats.combo, this.combo); this.power = Math.min(1, this.power + 0.06); }
    }
  }
  damage(t, n, src, o = {}) {
    if (!t?.alive) return 0; const g = this.g;
    if (!o.remote) {
      if (t.f?.inv > 0 || t.invulnerable) return 0;
      if (t === g.player) { n *= ([0.5, 1, 1.4][g.difficulty] ?? 1) * this.boost.taken * (g.auto ? 0.15 : 1); this.combo = 0; g.post.hurt = 0.6; g.postTarget.hurt = 0; if (t.f) t.f.inv = 0.6; }
      else if (src === g.player) n *= this.boost.dmg;
    }
    const before = t.hp; t.hp = Math.max(t.hpFloor || 0, t.hp - n); const dmg = before - t.hp;
    g.event('hit', { target: t, src, dmg, ...o });
    if (!o.quiet) { g.fx(o.heavy ? 'hit_heavy' : 'hit', { pos: t.chest }); g.sfx(o.heavy ? 'punch_heavy' : 'punch', { pos: t.pos }); }
    if (src === g.player && !o.remote) { g.score(5, 'hit'); g.freeze(o.heavy ? 0.07 : 0.035); }
    if (t.hp <= 0) this.ko(t, src); else if (t !== g.player && !t.f?.puppet) t.anim(o.heavy ? 'hit_heavy' : 'hit');
    return dmg;
  }
  ko(t, src) {
    const g = this.g; if (!t.alive) return; t.alive = false; t.hp = 0; t.speed = 0; t.anim('ko', { hold: true });
    g.event('ko', { target: t, src }); g.sfx('ko', { pos: t.pos }); g.fx('ko_stars', { pos: t.top });
    if (t === g.player) { if (!this.enc?.spec.noFail) g.fail(this.enc?.spec.failText || 'You got knocked flat.'); }
    else if (t.team === 'foe') { g.stats.kos++; g.score(100, 'ko'); if (this.enc?.spec.coins !== false) g.spill(t.chest, 3); }
  }
  revive(a, frac = 1) { a.alive = true; a.hp = Math.max(1, a.maxHp * frac); a.stopAnim(); if (a.f) a.f.inv = 1.5; }
  heal(n = 1e9) { const p = this.g.player; if (p?.alive) p.hp = Math.min(p.maxHp, p.hp + n); }

  spawnFoe(d, i = 0) {
    const g = this.g, type = d.type || 'pirate', A = FOE[type] || FOE.pirate;
    let a = d.actor ? g.actor(d.actor) : null;
    const cast = d.cast || (Array.isArray(A.cast) ? A.cast[i % A.cast.length] : A.cast);
    if (!a) a = g.spawn(d.id || `${type}${this.waveN}_${i}`, cast, d.at || [0, 0, 0], { name: d.name });
    a.team = d.team || (type === 'ally' ? 'hero' : type === 'bystander' ? 'neutral' : 'foe');
    a.type = type; a.hp = a.maxHp = d.hp || A.hp; a.hpFloor = (d.floor || 0) * a.maxHp; a.alive = true; a.base = 'fight_idle'; a.leader = null;
    if (d.held || A.held) a.hold(d.held || A.held);
    a.f = { state: 'idle', t: 1 + g.rand() * 1.5, def: d, arch: A, inv: 0, puppet: !!d.puppet, passive: !!d.passive };
    a.ctrl = (act, dt) => this.controlFoe(act, dt);
    if (!this.fighters.includes(a)) this.fighters.push(a);
    if (d.boss || (A.boss && d.boss !== false)) g.ui.boss = { name: d.name || a.name, actor: a };
    g.event('foeSpawn', { actor: a });
    return a;
  }
  controlFoe(a, dt) {
    const g = this.g, F = a.f, A = F.arch; if (!a.alive || F.puppet) return true; if (a.goal) return false;
    if (g.cine || F.passive || a.team === 'neutral' || a.type === 'dummy') { a.speed = 0; return true; }
    const tgt = a.team === 'hero' ? this.nearest(a) : g.player;
    if (!tgt?.alive) { a.speed = 0; return true; }
    const d = dist2(a.pos, tgt.pos), want = A.ranged ? 8 : a.radius + tgt.radius + 0.7;
    a.yaw = dampAngle(a.yaw, yawTo(a.pos, tgt.pos), 10, dt);
    a.speed = d > want ? F.def.speed || A.speed || 3.4 : 0;
    a.moveDir = [Math.sin(a.yaw), 0, Math.cos(a.yaw)];
    a.pos[0] += a.moveDir[0] * a.speed * dt; a.pos[2] += a.moveDir[2] * a.speed * dt;
    for (const o of this.fighters) if (o !== a && o.alive) { const dd = dist2(a.pos, o.pos), m = a.radius + o.radius; if (dd < m && dd > 1e-3) { a.pos[0] += (a.pos[0] - o.pos[0]) / dd * (m - dd) * 0.5; a.pos[2] += (a.pos[2] - o.pos[2]) / dd * (m - dd) * 0.5; } }
    g.world.push(a.pos, a.radius, a.height); a.settle(dt);
    F.t -= dt;
    if (F.wind > 0) { F.wind -= dt; if (F.wind <= 0) { a.anim(A.move || 'hook'); if (A.ranged) this.shoot(a.chest, tgt.chest, { src: a, dmg: (A.dmg || 8) * (F.def.dmgMul || 1), kind: A.ranged }); else if (d < want + 1) this.damage(tgt, (a.team === 'hero' ? 8 : A.dmg || 8) * (F.def.dmgMul || 1), a); } }
    else if (F.t <= 0 && d < (A.ranged ? 25 : want + 0.6)) { F.t = (A.gap || 1.8) + g.rand() * 1.2; F.wind = 0.5; a.anim('windup'); }
    return true;
  }
  // A visible projectile. o: {speed, src, dmg, kind:'arrow'|'magic'|'tomato'|'fire'|'rock', hostile, arc}
  shoot(from, to, o = {}) { const s = { id: ++this.g.seq, pos: [...from], from: [...from], to: [...to], vel: madd([0, 0, 0], norm(sub(to, from)), o.speed || 16), t: 0, life: o.life || dist(from, to) / (o.speed || 16), alive: true, kind: 'magic', hostile: true, ...o }; this.shots.push(s); this.g.event('shot', { shot: s }); return s; }

  brawl(spec) {
    const g = this.g, p = g.player;
    if (spec.kit || !this.K?.moves) { const hp = p.hp / p.maxHp; this.possess(p, { ...this.opts, kit: spec.kit || this.kitFor(p), hp: spec.hp }); if (spec.keepHp) p.hp = p.maxHp * hp; }
    if (!this.fighters.includes(p)) this.fighters.push(p);
    g.control('walk');
    const waves = spec.waves || [{ foes: spec.foes || [] }], enc = this.enc = { spec, wave: -1, t: 0, waves, list: [] };
    if (spec.text) g.objective(spec.text);
    if (spec.music) g.music(spec.music, { level: 1 });
    (spec.allies || []).forEach((d, i) => this.spawnFoe({ type: 'ally', ...(typeof d === 'string' || d.uid ? { actor: d } : d) }, 100 + i));
    const next = () => {
      enc.wave++; this.waveN++; const w = waves[enc.wave];
      enc.list = (w.foes || []).flatMap(f => Array.from({ length: f.n || 1 }, (_, k) => {
        const many = Array.isArray(f.at) && (Array.isArray(f.at[0]) || typeof f.at[0] === 'string');
        let at = many ? f.at[k % f.at.length] : f.at; if (!many && k) { const c = g.where(at).pos; at = g.world.spot([c[0] + Math.sin(k * 2.4) * 1.8, c[1], c[2] + Math.cos(k * 2.4) * 1.8]); }
        return { ...f, at, id: f.n > 1 ? undefined : f.id };
      })).map((f, i) => this.spawnFoe(f, i));
      if (w.text) g.objective(w.text); w.start?.(g, enc); g.event('wave', { index: enc.wave });
    };
    next();
    return g.task(dt => {
      enc.t += dt; const w = waves[enc.wave], alive = enc.list.filter(f => f.alive && !f.removed && f.team === 'foe');
      g.cam.group = alive; spec.update?.(g, enc, dt);
      if (g.quick && !spec.external && enc.t > 1.5 + enc.wave) for (const f of alive) { if (spec.until || w.until) f.hp = Math.max(f.hpFloor, 1); else { f.hpFloor = 0; this.ko(f, p); } }
      if (spec.until?.(g, enc)) return { value: 'done' };
      if (spec.survive && enc.t >= g.dur(spec.survive, 2)) return { value: 'done' };
      const cleared = w.until ? w.until(g, enc) : !spec.until && !spec.survive && alive.length === 0;
      if (cleared) { w.end?.(g, enc); if (enc.wave + 1 < waves.length) next(); else return { value: 'done' }; }
      return false;
    }, { kind: 'brawl', bot: inp => this.bot(inp), end: () => {
      this.enc = null; g.ui.boss = null; g.cam.group = null; this.shots = []; if (spec.text) g.ui.objective = '';
      for (const f of this.fighters) if (f !== p && !f.removed) { if (f.alive) { if (spec.keep || f.team === 'hero' || f.f?.def.actor) { f.ctrl = null; f.f = null; f.base = 'idle'; f.speed = 0; f.stopAnim(); } else f.remove(); } else if (!spec.keepFallen) f.remove(); }
      this.fighters = [];
    } });
  }
  bot(inp) {
    const g = this.g, p = g.player, f = this.nearest(p); if (!f) return;
    const d = dist2(p.pos, f.pos); g.cam.yaw = dampAngle(g.cam.yaw, yawTo(p.pos, f.pos), 4, g.rdt);
    if (d > p.radius + f.radius + 1.2) g.setMove((f.pos[0] - p.pos[0]) / d, (f.pos[2] - p.pos[2]) / d);
    else if (Math.floor(g.realTime * 8) % 2) inp.tap(this.power >= 1 ? 'special' : 'attack');
    this.botT = (this.botT || 0) + g.rdt; if (this.botT > 15) { this.botT = 0; f.hp = Math.max(f.hpFloor, f.hp - f.maxHp * 0.5); if (f.hp <= 0) this.ko(f, p); }
  }
  game(kind, o = {}) { const G = GAMES[kind]; if (!G) { this.g.warn(`unknown game ${kind}`); return this.g.promise(r => r({ won: true, score: 1 })); } return G(this.g, o, this); }
  update(dt) {
    for (const s of this.shots) { s.t += dt; s.pos = madd(s.pos, s.vel, dt); if (s.t >= s.life) { s.alive = false; const p = this.g.player; if (s.dmg && p && dist(p.chest, s.pos) < 1.5) this.damage(p, s.dmg, s.src); this.g.fx('magic_burst', { pos: s.pos, scale: 0.5 }); } }
    this.shots = this.shots.filter(s => s.alive);
    if (this.combo && (this.comboT -= dt) <= 0) this.combo = 0;
    const p = this.g.player;
    this.hud = p && (this.enc || this.opts?.hud) ? { hp: p.hp / p.maxHp, power: this.power, ready: this.power >= 0.5, combo: this.combo, foes: this.enemies.length, touch: ['attack', 'heavy', 'dodge', 'special', 'jump'], labels: this.K?.label ? { special: this.K.label } : null } : null;
  }
}
