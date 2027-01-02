// Combat simulation. PLACEHOLDER implementation of the contract; the combat owner replaces it.
// Must stay free of DOM and three.js imports.
import { T } from '../core/tuning.js';
import { WEAPONS } from '../core/vocab.js';
import { approach, dist, dist2, turnTo, yawTo, dampAngle, norm, sub, madd } from '../core/util.js';

const ARCH = {
  thug: { hp: 50, cast: 'civilian:casual' }, cop: { hp: 50, cast: 'cop', weapon: 'pistol' }, cop_melee: { hp: 50, cast: 'cop' },
  guard: { hp: 50, cast: 'guard', weapon: 'pistol' }, soldier: { hp: 70, cast: 'soldier', weapon: 'rifle' }, heavy: { hp: 160, cast: 'soldier', weapon: 'shotgun' },
  swat: { hp: 80, cast: 'cop:tactical', weapon: 'smg' }, sparring: { hp: 100, cast: 'morpheus:dojo' }, master: { hp: 200, cast: 'morpheus:dojo' },
  agent: { hp: 250, cast: 'jones', weapon: 'deagle' }, agent_boss: { hp: 400, cast: 'smith', weapon: 'deagle' }, boss_smith: { hp: 600, cast: 'smith' },
  ally: { hp: 300, cast: 'trinity' }, ally_gunner: { hp: 300, cast: 'trinity', weapon: 'dual_pistol' }, civilian: { hp: 30, cast: 'civilian' }, chaser: { hp: 999, cast: 'smith', weapon: 'deagle' },
};

export function create(g) { return new Combat(g); }

class Combat {
  constructor(g) { this.g = g; this.reset(); }
  reset() { this.fighters = []; this.bullets = []; this.enc = null; this.focus = 1; this.focusing = false; this.combo = 0; this.cool = 0; this.coyote = 0; this.buffer = 0; this.hud = null; this.waves = 0; }
  possess(a, o = {}) {
    a.hp = a.maxHp = o.hp || 100; a.alive = true; a.f = { state: 'idle', t: 0, ammo: 0, reserve: 0 };
    a.ctrl = (act, dt) => this.controlPlayer(act, dt);
    this.speedMul = o.speed || 1; this.walkOnly = !!o.walkOnly;
  }
  release(a) { a.ctrl = null; a.f = null; }
  arm(a, w, ammo) {
    const W = WEAPONS[w] || WEAPONS.fists; a.weapon = w; a.f ||= { state: 'idle', t: 0 };
    a.f.ammo = W.mag || 0; a.f.reserve = ammo ?? (W.mag || 0) * 6;
    for (const s of ['handR', 'handL']) if (WEAPONS[a.held[s]]) a.hold(null, s);
    if (W.kind === 'gun') { const m = w.replace('dual_', ''); a.hold(m, 'handR'); if (w.startsWith('dual_')) a.hold(m, 'handL'); }
  }
  // ------------------------------------------------------------ player controller
  controlPlayer(a, dt) {
    const g = this.g, inp = g.input;
    if (a.goal || a.mode === 'fixed') return false;
    if (!g.free) { a.speed = approach(a.speed, 0, 30 * dt); a.vel[0] = a.vel[2] = 0; if (a.mode === 'ground') a.settle(dt); return !(a.faceTarget !== null); }
    const mv = g.moveVec(), mag = Math.hypot(mv[0], mv[2]);
    if (inp.consume('crouch')) a.crouch = !a.crouch;
    let top = a.crouch ? T.crouchSpeed : this.walkOnly ? T.walkSpeed * 1.3 : inp.down.sprint ? (g.can('sprint') ? T.sprintSpeed : T.runSpeed) : T.jogSpeed;
    top *= this.speedMul * mag;
    a.speed = approach(a.speed, top, (top > a.speed ? 6 / T.accelSec : 6 / T.decelSec) * 0.6 * dt);
    if (mag > 0.05) { a.moveDir = [mv[0] / mag, 0, mv[2] / mag]; a.yaw = turnTo(a.yaw, Math.atan2(mv[0], mv[2]), T.turnRate * dt); }
    a.vel[0] = a.moveDir[0] * a.speed; a.vel[2] = a.moveDir[2] * a.speed;
    if (a.mode === 'fly') { a.vel[1] = ((inp.down.jump ? 1 : 0) - (inp.down.dodge ? 1 : 0)) * 8; for (let i = 0; i < 3; i++) a.pos[i] += a.vel[i] * dt; return true; }
    // jump
    const grav = 2 * T.jumpHeightM / T.jumpApexSec ** 2;
    this.coyote = a.grounded ? T.coyoteMs / 1000 : this.coyote - dt;
    this.buffer = inp.hit.jump ? T.jumpBufferMs / 1000 : this.buffer - dt;
    if (this.buffer > 0 && this.coyote > 0 && !this.walkOnly) { a.vel[1] = 2 * T.jumpHeightM / T.jumpApexSec; a.grounded = false; this.coyote = this.buffer = 0; g.sfx('jump'); }
    a.pos[0] += a.vel[0] * dt; a.pos[2] += a.vel[2] * dt;
    g.world.collide(a.pos, a.radius, a.height);
    const gr = g.world.ground(a.pos[0], a.pos[1], a.pos[2], T.stepUpM);
    if (a.grounded && gr && a.pos[1] - gr.y < 0.45) { a.pos[1] = gr.y; a.surface = gr.mat; a.vel[1] = 0; }
    else { a.grounded = false; a.vel[1] -= grav * (a.vel[1] < 0 ? T.fallGravityMul : 1) * dt; a.pos[1] += a.vel[1] * dt; if (gr && a.pos[1] <= gr.y && a.vel[1] <= 0) { if (a.vel[1] < -8) g.sfx('land'); a.pos[1] = gr.y; a.vel[1] = 0; a.grounded = true; } }
    if (a.pos[1] < g.world.killY) { g.event('fell', { actor: a }); if (this.enc?.spec.fallKills !== false) g.fail('You fell.'); }
    this.playerCombat(a, dt);
    return true;
  }
  foes(a) { return this.fighters.filter(f => f.alive && f.team !== a.team && f.team !== 'neutral'); }
  nearest(a, max = 1e9) { let b = null, bd = max; for (const f of this.foes(a)) { const d = dist(a.pos, f.pos); if (d < bd) { bd = d; b = f; } } return b; }
  playerCombat(a, dt) {
    const g = this.g, inp = g.input, W = WEAPONS[a.weapon] || WEAPONS.fists; this.cool -= dt;
    if (g.can('focus') && inp.consume('focus')) { this.focusing = !this.focusing && this.focus > 0.15; g.slowmo(this.focusing ? 0.3 : 1); g.sfx(this.focusing ? 'slow_in' : 'slow_out'); }
    if (this.focusing) { this.focus -= g.rdt * 0.15; a.timeScale = 1.8; if (this.focus <= 0) { this.focusing = false; g.slowmo(1); } } else { this.focus = Math.min(1, this.focus + dt * 0.05); a.timeScale = 1; }
    if (g.can('dodge') && inp.consume('dodge')) { a.anim('dodge_back'); a.f.inv = 0.5; }
    if (g.can('counter') && inp.consume('counter')) { const f = this.nearest(a, 3); a.anim('counter_a'); if (f) this.damage(f, 20, a); }
    a.f.inv = (a.f.inv || 0) - dt;
    if (this.cool > 0) return;
    if (W.kind === 'gun' && g.can('guns')) {
      if (inp.hit.attack || (W.auto && inp.down.attack) || (g.auto && inp.down.attack)) {
        this.cool = 60 / W.rpm * (W.auto ? 1 : 0.8);
        const f = this.nearest(a, 60); if (f) { a.yaw = yawTo(a.pos, f.pos); this.shoot(a, f); }
        if (--a.f.ammo <= 0) { a.f.ammo = W.mag; this.cool = 1; g.sfx('reload'); }
      }
    } else if (g.can('melee') && (inp.hit.attack || inp.hit.heavy)) {
      const heavy = !!inp.hit.heavy, f = this.nearest(a, 4); this.cool = heavy ? 0.5 : 0.3;
      a.anim(heavy ? 'kick_round' : ['jab', 'cross', 'hook'][this.combo % 3]);
      if (f) { a.yaw = yawTo(a.pos, f.pos); const d = dist2(a.pos, f.pos); if (d > 1) { a.pos[0] += (f.pos[0] - a.pos[0]) / d * (d - 1); a.pos[2] += (f.pos[2] - a.pos[2]) / d * (d - 1); } this.damage(f, heavy ? 25 : 14, a); this.combo++; g.stats.combo = Math.max(g.stats.combo, this.combo); }
    }
  }
  shoot(a, f) {
    const W = WEAPONS[a.weapon], from = a.at(0.2, 1.4, 0.5), dir = norm(sub(f.chest, from));
    this.g.fx('muzzle', { pos: from, dir }); this.g.fx('tracer', { pos: from, to: f.chest }); this.g.sfx(a.weapon.replace('dual_', ''));
    a.anim(W.auto ? 'rifle_fire' : 'pistol_fire', { upper: true });
    if (a.team === 'hero' || this.g.rand() < 0.35) this.damage(f, a.team === 'hero' ? W.dmg * 1.5 : W.dmg * 0.25, a);
  }
  damage(t, n, src, o = {}) {
    if (!t.alive || t.f?.inv > 0 || t.invulnerable) return 0;
    const g = this.g;
    if (t === g.player) { n *= [0.4, 1, 1.5][g.difficulty] ?? 1; if (g.auto) n *= 0.1; this.combo = 0; g.post.damage = 0.6; g.postTarget.damage = 0; }
    t.hp = Math.max(t.hpFloor || 0, t.hp - n);
    g.event('hit', { target: t, src, dmg: n, ...o }); g.fx('hit', { pos: t.chest }); g.sfx('punch', { pos: t.pos });
    if (src === g.player) { g.stats.hits++; g.score(10); }
    if (t.hp <= 0) this.kill(t, src); else if (t !== g.player) t.anim('hit_face');
    return n;
  }
  kill(t, src) {
    const g = this.g; t.alive = false; t.hp = 0; t.anim('death_back', { hold: true }); g.event('kill', { target: t, src });
    if (t === g.player) { if (!this.enc?.spec.noFail) g.fail(this.enc?.spec.failText || 'Your mind made it real.'); }
    else if (t.team !== 'hero') { g.stats.kills++; g.score(100, 'kill'); }
  }
  heal(n = 1e9) { const p = this.g.player; if (p) p.hp = Math.min(p.maxHp, p.hp + n); }
  // ------------------------------------------------------------ enemies
  spawnFoe(d, i = 0) {
    const g = this.g, A = ARCH[d.type || 'thug'] || ARCH.thug;
    let a = d.actor ? g.actor(d.actor) : null;
    const id = d.id || `${d.type || 'foe'}${this.waves}_${i}`;
    if (!a) a = g.spawn(id, d.cast || A.cast, d.at || [0, 0, 0]);
    a.team = d.team || (String(d.type).startsWith('ally') ? 'hero' : d.type === 'civilian' ? 'neutral' : 'foe');
    a.type = d.type || 'thug'; a.hp = a.maxHp = d.hp || A.hp; a.hpFloor = (d.floor || 0) * a.maxHp; a.alive = true; a.mode = 'ground'; a.base = 'fight_idle';
    a.f = { state: 'idle', t: 1 + g.rand() * 1.5, def: d, ammo: 0 };
    this.arm(a, d.weapon || A.weapon || 'fists');
    a.ctrl = (act, dt) => this.controlFoe(act, dt);
    if (!this.fighters.includes(a)) this.fighters.push(a);
    if (d.boss) g.ui.boss = { name: d.name || a.name, actor: a };
    g.event('foeSpawn', { actor: a });
    return a;
  }
  controlFoe(a, dt) {
    const g = this.g; if (!a.alive) return true; if (a.goal) return false;
    if (g.cine || a.f.passive) { a.speed = 0; return true; }
    const tgt = a.team === 'hero' ? this.nearest(a) : (this.nearest(a) && g.rand() < 0 ? null : g.player);
    if (!tgt || !tgt.alive || a.team === 'neutral') { a.speed = 0; return true; }
    const W = WEAPONS[a.weapon], gun = W.kind === 'gun', d = dist2(a.pos, tgt.pos), want = gun ? 9 : 1.2;
    a.yaw = dampAngle(a.yaw, yawTo(a.pos, tgt.pos), 10, dt);
    a.speed = d > want ? (a.f.def.speed || 3.5) : 0;
    a.moveDir = [Math.sin(a.yaw), 0, Math.cos(a.yaw)];
    a.pos[0] += a.moveDir[0] * a.speed * dt; a.pos[2] += a.moveDir[2] * a.speed * dt;
    g.world.collide(a.pos, a.radius); a.settle(dt);
    a.f.t -= dt;
    if (a.f.t <= 0 && d < (gun ? 40 : 1.8)) {
      a.f.t = 1.2 + g.rand() * 1.5;
      if (a.type === 'chaser') { if (d < 1.5) this.damage(tgt, 15, a); else this.shoot(a, tgt); }
      else if (gun) this.shoot(a, tgt); else { a.anim('cross'); this.damage(tgt, a.team === 'hero' ? 8 : 6, a); }
    }
    return true;
  }
  // ------------------------------------------------------------ encounters
  fight(spec) {
    const g = this.g, p = g.player;
    if (spec.kit) g.abilities(spec.kit, spec); else if (!g.can('melee') && !g.can('guns')) g.abilities('awakened');
    if (spec.weapon) this.arm(p, spec.weapon, spec.ammo);
    if (!this.fighters.includes(p)) this.fighters.push(p);
    g.control('walk');
    const waves = spec.waves || [{ foes: spec.foes || [] }];
    const enc = this.enc = { spec, wave: -1, t: 0, waves };
    if (spec.text) g.objective(spec.text);
    if (spec.music) g.music(spec.music, { level: 1 });
    for (const [i, d] of (spec.allies || []).entries()) this.spawnFoe({ type: 'ally', ...d }, 100 + i);
    const next = () => { enc.wave++; this.waves++; const w = waves[enc.wave]; enc.list = w.foes.flatMap(f => Array.from({ length: f.n || 1 }, (_, k) => ({ ...f, at: Array.isArray(f.at) && (Array.isArray(f.at[0]) || typeof f.at[0] === 'string') ? f.at[k % f.at.length] : f.at, id: f.n > 1 ? undefined : f.id }))).map((f, i) => this.spawnFoe(f, i)); if (w.text) g.objective(w.text); w.start?.(g, enc); g.event('wave', { index: enc.wave }); };
    next();
    return g.task((dt, rdt) => {
      enc.t += dt; const w = waves[enc.wave];
      const alive = enc.list.filter(f => f.alive && f.team === 'foe');
      spec.update?.(g, enc, dt);
      if (g.quick && enc.t > 2 + enc.wave) for (const f of alive) { f.hpFloor = 0; if (spec.until || w.until) f.hp = 1; else this.kill(f, p); }
      if (spec.until?.(g, enc)) return { value: 'done' };
      if (spec.survive && enc.t >= (g.quick ? 2 : spec.survive)) return { value: 'done' };
      const cleared = w.until ? w.until(g, enc) : !spec.until && !spec.survive && alive.length === 0;
      if (cleared) { w.end?.(g, enc); if (enc.wave + 1 < waves.length) next(); else return { value: 'done' }; }
      return false;
    }, { kind: 'fight', bot: inp => this.bot(inp), init: t => { t.end = () => { this.enc = null; g.ui.boss = null; if (spec.text) g.ui.objective = ''; if (this.focusing) { this.focusing = false; g.slowmo(1); } p.timeScale = 1; for (const f of this.fighters) if (f !== p && f.alive) { if (spec.keep) { f.ctrl = null; f.base = 'idle'; f.speed = 0; } else if (f.team === 'foe') f.remove(); else { f.ctrl = null; f.base = 'idle'; } } this.fighters = []; inp0(g); }; } });
  }
  bot(inp) {
    const g = this.g, p = g.player, f = this.nearest(p); if (!f) return;
    const d = dist2(p.pos, f.pos), gun = WEAPONS[p.weapon]?.kind === 'gun';
    g.cam.yaw = dampAngle(g.cam.yaw, yawTo(p.pos, f.pos), 5, T.stepSec);
    if (!gun && d > 1.5) g.setMove((f.pos[0] - p.pos[0]) / d, (f.pos[2] - p.pos[2]) / d);
    if (gun ? d < 60 : d < 3) { if (Math.floor(g.realTime * 8) % 2) inp.tap('attack'); }
    this.botT = (this.botT || 0) + T.stepSec; if (this.botT > 20) { this.botT = 0; f.hp = Math.max(f.hpFloor, f.hp - f.maxHp * 0.5); if (f.hp <= 0) this.kill(f, p); }
  }
  // Scripted helpers the full implementation must keep.
  get enemies() { return this.fighters.filter(f => f.alive && f.team === 'foe'); }
  // Fire a visible projectile from `from` toward `to`. Returns the bullet record.
  fireBullet(from, to, o = {}) { const b = { pos: [...from], vel: madd([0, 0, 0], norm(sub(to, from)), o.speed || 60), from: [...from], t: 0, alive: true, hostile: o.hostile ?? true, ...o }; this.bullets.push(b); this.g.event('bullet', { b }); return b; }
  // The signature dodge: bullets fly, time dilates, camera orbits. Resolves when done.
  async bulletTime(o = {}) {
    const g = this.g, p = g.actor(o.actor || 'player'), src = o.from ? g.where(o.from) : { pos: p.at(0, 0, 10) };
    const from = src.actor ? src.actor.at(0.2, 1.45, 0.5) : [src.pos[0], src.pos[1] + 1.45, src.pos[2]];
    const prev = g.ctrl; g.control('none'); p.turn(from, true);
    if (o.qte !== false) await g.qte({ action: 'dodge', label: o.label || 'Dodge', slow: 0.25, window: 1.8 });
    g.slowmo(o.scale || 0.08, 0, { now: true }); g.sfx('slow_in');
    for (let i = 0; i < (o.count || 6); i++) this.fireBullet(madd(from, norm(sub(p.chest, from)), i * 1.2), p.at((i % 3 - 1) * 0.35, 1.2 + (i % 2) * 0.4, 0), { speed: 40, harmless: true });
    p.anim(o.clip || 'matrix_dodge');
    await g.cam.orbit(p, { from: o.a0 ?? 1.2, to: o.a1 ?? -1.6, radius: 3.2, dur: g.quick ? 0.2 : o.dur || 4, height: 1.0 });
    g.slowmo(1); g.sfx('slow_out'); this.bullets = []; g.control(prev); if (!o.keepCamera) g.cam.follow({ blend: 0.5 });
    return true;
  }
  update(dt) {
    for (const b of this.bullets) { if (b.frozen) continue; b.t += dt; b.pos = madd(b.pos, b.vel, dt); if (b.t > (b.life || 3)) b.alive = false; }
    this.bullets = this.bullets.filter(b => b.alive);
    const p = this.g.player;
    this.hud = p && (this.enc || this.kitHud) ? { hp: p.hp / p.maxHp, focus: this.g.can('focus') ? this.focus : null, focusing: this.focusing, weapon: p.weapon, ammo: p.f?.ammo ?? 0, reserve: p.f?.reserve ?? 0, combo: this.combo, foes: this.enemies.length } : null;
  }
}
const inp0 = g => { g.input.down.attack = false; };
