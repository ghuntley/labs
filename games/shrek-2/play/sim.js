// Player control, brawling and shared challenges. PLACEHOLDER: the play owner replaces it.
// Pure simulation: no DOM, no three.js.
import { TUNE } from '../core/tuning.js';
import { FOES } from '../core/ids.js';
import { clamp, toward, damp, dampAngle, turnToward, flatDist, dist, yawTo, along, norm, sub, lerp } from '../core/math.js';
import { PLAY as P } from './tuning.js';

const FOE = {
  villager: ['villager', 40, 'pitchfork'], villager_torch: ['villager', 40, 'torch'], guard: ['guard', 60, 'sword'], guard_heavy: ['guard:visor', 140, 'axe'],
  guard_spear: ['guard', 60, 'halberd'], crossbow: ['guard', 40, 'crossbow', 1], captain: ['guard:captain', 220, 'sword'], elf: ['elf', 30], elf_crossbow: ['elf', 30, 'crossbow', 1],
  henchman: ['henchman', 120], pirate: ['pirate', 60, 'sword'], witch: ['witch', 50, 'wand', 1], furniture: ['servant', 50],
  puss_boss: ['puss', 200, 'rapier'], charming_boss: ['charming', 300, 'sword'], godmother_boss: ['godmother:red', 400, 'wand', 1],
  ally: ['guard', 300], ally_donkey: ['donkey', 300], ally_puss: ['puss', 300, 'rapier'], ally_fiona: ['fiona', 300], ally_shrek: ['shrek', 300], bystander: ['townsman', 30], chaser: ['guard', 999, 'sword'],
};
const COMBO = { ogre: ['punch', 'hook', 'hammer'], fiona: ['kick', 'kick_high', 'kick_spin'], donkey: ['buck', 'headbutt', 'buck'], puss: ['slash', 'slash2', 'slash3'], hero: ['punch', 'punch2', 'uppercut'], giant: ['hammer', 'swing_weapon', 'stomp'] };
const SPECIAL = { ogre: 'roar', fiona: 'flying_kick', donkey: 'buck', puss: 'plead', hero: 'spin_attack', giant: 'roar' };

export function create(g) { return new Play(g); }

class Play {
  constructor(g) {
    this.g = g; this.boost = { dealt: 1, taken: 1 }; this.reset();
    this.challenges = Object.fromEntries(['ride', 'chase', 'escape', 'sneak', 'rhythm', 'tug', 'aim', 'balance', 'keepaway', 'collect', 'dodge'].map(k => [k, s => this[k](s)]));
  }
  reset() { Object.assign(this, { fighters: [], shots: [], fight: null, hud: null, cool: 0, specialCool: 0, combo: 0, coyote: 0, buffer: 0, dash: 0, wave: 0 }); }
  possess(a, o = {}) {
    a.hp = a.maxHp = o.hp || a.maxHp || 100; a.alive = true; a.f = { inv: 0 };
    this.speedMul = o.speed || 1; this.noJump = !!o.noJump; this.heroOpts = o;
    a.driver = (b, dt) => this.drive(b, dt);
  }
  release(a) { a.driver = null; a.f = null; if (this.steed) { this.steed.driver = null; this.steed = null; } }

  drive(a, dt) {
    const g = this.g, i = g.input;
    if (a.trip || a.mode === 'fixed') return false;
    if (!g.free) { if (a.facing !== null) return false; a.speed = toward(a.speed, 0, 30 * a.k * dt); a.vel[0] = a.vel[2] = 0; if (a.mode === 'ground') a.settle(dt); return true; }
    const mv = g.moveDir(), mag = Math.hypot(mv[0], mv[2]), k = a.k;
    if (i.take('sneak') && g.can('sneak')) a.crouch = !a.crouch;
    let top = a.crouch ? TUNE.sneakMps * 1.4 : g.can('stroll') ? TUNE.walkMps * 1.2 : i.down.sprint ? (g.can('sprint') ? TUNE.sprintMps : TUNE.runMps) : g.can('brawl') || g.can('sprint') ? TUNE.runMps * 0.85 : TUNE.jogMps * 1.15;
    if (a.rig === 'quad') top = i.down.sprint ? P.rideBoostMps : P.rideMps * 0.7;
    top *= k * this.speedMul * mag;
    if (this.dash > 0) { this.dash -= dt; a.speed = P.dodgeMps * k; }
    else {
      const rate = ((top > a.speed ? 1 / P.accelSec : 1 / P.stopSec) * 6 * k) * (a.grounded ? 1 : P.airControl);
      a.speed = toward(a.speed, top, rate * dt);
      if (mag > 0.05) { a.dir = [mv[0] / mag, 0, mv[2] / mag]; a.yaw = turnToward(a.yaw, Math.atan2(mv[0], mv[2]), (a.rig === 'quad' ? P.rideTurnRate * 1.5 : P.turnRate) * dt); if (a.rig === 'quad') a.dir = [Math.sin(a.yaw), 0, Math.cos(a.yaw)]; }
    }
    a.vel[0] = a.dir[0] * a.speed; a.vel[2] = a.dir[2] * a.speed;
    if (a.mode === 'fly') { a.vel[1] = ((i.down.jump ? 1 : 0) - (i.down.dodge ? 1 : 0)) * 6 * k; for (let n = 0; n < 3; n++) a.pos[n] += a.vel[n] * dt; this.attack(a, dt); return true; }
    const H = P.jumpHeightM * Math.max(0.6, k), grav = (2 * H) / P.jumpApexSec ** 2, step = TUNE.stepUpM * Math.max(1, k);
    this.coyote = a.grounded ? P.coyoteMs / 1000 : this.coyote - dt; this.buffer = i.pressed.jump ? P.jumpBufferMs / 1000 : this.buffer - dt;
    if (a.grounded) this.jumps = 0;
    if (this.buffer > 0 && !this.noJump && !g.can('stroll') && (this.coyote > 0 || (g.can('doublejump') && this.jumps < 1 && i.pressed.jump))) {
      if (this.coyote <= 0) this.jumps++; a.vel[1] = (2 * H) / P.jumpApexSec; a.grounded = false; this.coyote = this.buffer = 0; g.sound('jump', { vol: 0.5 }); a.play('jump');
    }
    if (i.released.jump && a.vel[1] > 0 && !g.auto) a.vel[1] *= P.jumpCutMul;
    a.pos[0] += a.vel[0] * dt; a.pos[2] += a.vel[2] * dt;
    g.world.push(a.pos, a.radius, a.height, step);
    const B = g.world.bounds; a.pos[0] = clamp(a.pos[0], B[0], B[3]); a.pos[2] = clamp(a.pos[2], B[2], B[5]);
    const gr = g.world.ground(a.pos[0], a.pos[1], a.pos[2], step);
    if (a.grounded && gr && a.pos[1] - gr.y < step) { a.pos[1] = gr.y; a.surface = gr.surface; a.vel[1] = 0; }
    else {
      a.grounded = false; a.vel[1] -= grav * (a.vel[1] < 0 ? P.fallGravityMul : 1) * dt; a.pos[1] += a.vel[1] * dt;
      if (gr && a.pos[1] <= gr.y && a.vel[1] <= 0) { if (a.vel[1] < -9) { g.sound('land', { vol: 0.5 }); g.fx('land_dust', { pos: a.pos }); } a.pos[1] = gr.y; a.vel[1] = 0; a.grounded = true; }
    }
    if (a.pos[1] < g.world.fallY) { g.emitEvent('fell', { actor: a }); if (!this.heroOpts.safeFall) g.fail('That was a long way down.'); }
    this.attack(a, dt); return true;
  }
  foesOf(a) { return this.fighters.filter(f => f.alive && !f.gone && f.team !== a.team && f.team !== 'none'); }
  nearest(a, max = 1e9) { let b = null, bd = max; for (const f of this.foesOf(a)) { const d = dist(a.pos, f.pos); if (d < bd) { bd = d; b = f; } } return b; }
  get foes() { return this.fighters.filter(f => f.alive && f.team === 'foe'); }

  attack(a, dt) {
    const g = this.g, i = g.input, k = Math.max(0.7, a.k); this.cool -= dt; this.specialCool -= dt; if (a.f) a.f.inv -= dt;
    if (g.can('dodge') && this.dash <= -0 && i.take('dodge')) { this.dash = P.dodgeSec; if (a.f) a.f.inv = P.dodgeSec + 0.1; a.play('roll', { dur: 0.45 }); g.sound('roll'); }
    if (!g.can('brawl')) return;
    const kit = KITS_OF(g, a);
    if (g.can('special') && this.specialCool <= 0 && i.take('special')) {
      this.specialCool = P.specialCooldownSec; a.play(SPECIAL[kit] || 'spin_attack', { dur: 1 }); g.fx(kit === 'ogre' || kit === 'giant' ? 'roar' : 'shockwave', { actor: a }); g.sound(kit === 'ogre' ? 'roar' : 'whoosh_heavy'); g.shake(0.4);
      for (const f of this.foesOf(a)) if (flatDist(f.pos, a.pos) < 5 * k) this.damage(f, P.specialDmg, a, { heavy: true });
      return;
    }
    if (this.cool > 0 || !i.take('act')) return;
    const list = COMBO[kit] || COMBO.hero, n = this.combo++ % 3, heavy = n === 2, f = this.nearest(a, P.magnetM * k + 1);
    this.cool = heavy ? P.heavySec : P.attackSec; a.play(list[n], { dur: this.cool + 0.1 }); g.sound('whoosh', { vol: 0.5 });
    if (f) {
      a.yaw = yawTo(a.pos, f.pos); const d = flatDist(a.pos, f.pos), want = a.radius + f.radius + 0.5 * k;
      if (d > want) { const s = Math.min(d - want, 2.5 * k) / d; a.pos[0] += (f.pos[0] - a.pos[0]) * s; a.pos[2] += (f.pos[2] - a.pos[2]) * s; g.world.push(a.pos, a.radius, a.height); }
      this.damage(f, heavy ? P.heavyDmg : P.lightDmg, a, { heavy });
    }
  }
  damage(t, n, src, o = {}) {
    const g = this.g; if (!t?.alive) return 0;
    if (!o.remote) {
      if (t.f?.inv > 0 || t.invulnerable) return 0;
      if (t === g.player) n *= P.damageTaken[g.difficulty] * this.boost.taken * (g.auto ? 0.1 : 1);
      else if (src === g.player) n *= this.boost.dealt;
    }
    const before = t.hp; t.hp = Math.max(t.hpFloor || 0, t.hp - n); const dmg = before - t.hp;
    if (t === g.player) { this.combo = 0; g.post.hurt = 0.6; g.postGoal.hurt = 0; if (t.f) t.f.inv = P.mercySec; g.shake(0.25); }
    if (src === g.player) { g.score(10); g.hitstop(o.heavy ? P.hitStopSec * 2 : P.hitStopSec); g.stats.combo = Math.max(g.stats.combo, this.combo); }
    g.emitEvent('hit', { target: t, src, dmg, ...o }); g.fx(o.heavy ? 'hit_heavy' : 'hit', { pos: t.chest }); g.sound(o.heavy ? 'punch_heavy' : 'punch', { pos: t.pos });
    if (t.hp <= 0) this.knockOut(t, src, o); else if (t !== g.player) { t.play(o.heavy ? 'hit_heavy' : 'hit'); if (t.f) t.f.wind = 0; }
    return dmg;
  }
  knockOut(t, src, o = {}) {
    const g = this.g; if (!t.alive) return; t.alive = false; t.hp = 0; t.speed = 0; t.play('ko');
    g.emitEvent('ko', { target: t, src, remote: o.remote }); g.sound('ko', { pos: t.pos }); g.fx('stars', { actor: t });
    if (t === g.player) { if (!this.fight?.spec.noFail) g.fail(this.fight?.spec.failText || 'You got knocked flat!'); }
    else if (t.team === 'foe') { g.stats.kos++; g.score(100, 'ko'); }
  }
  revive(a, frac = 1) { a.alive = true; a.hp = a.maxHp * frac; a.stopMove(); a.idle('idle'); }
  heal(n = 1e9) { const p = this.g.player; if (p) p.hp = Math.min(p.maxHp, p.hp + n); }

  addFighter(d, i = 0) {
    const g = this.g, type = d.type || 'guard'; if (!FOES.includes(type)) g.warn(`unknown foe ${type}`);
    const [ref, hp, weapon, ranged] = FOE[type] || FOE.guard;
    const a = d.actor ? g.actor(d.actor) : g.spawn(d.id || `${type}${this.wave}_${i}`, d.char || ref, d.at || [0, 0, 0], { name: d.name });
    a.team = d.team || (type.startsWith('ally') ? 'hero' : type === 'bystander' ? 'none' : 'foe');
    a.type = type; a.hp = a.maxHp = d.hp || hp; a.hpFloor = (d.floor || 0) * a.maxHp; a.alive = true; a.leader = null; if (a.mode === 'fixed' && !a.mount) a.mode = 'ground';
    a.f = { t: 1 + g.rand() * 1.5, def: d, ranged: d.ranged ?? !!ranged, wind: 0, inv: 0 };
    const w = d.weapon ?? weapon; if (w) a.hold(w);
    a.idle('fight_idle'); a.driver = d.puppet ? () => true : (b, dt) => this.think(b, dt);
    if (!this.fighters.includes(a)) this.fighters.push(a);
    if (d.boss) g.ui.boss = { name: d.name || a.name, actor: a };
    g.emitEvent('fighter', { actor: a }); return a;
  }
  think(a, dt) {
    const g = this.g, F = a.f; if (!a.alive) return true; if (a.trip) return false;
    if (g.cine || F.passive || a.team === 'none') { a.speed = 0; return true; }
    const t = a.team === 'foe' && g.player?.alive ? g.player : this.nearest(a); if (!t) { a.speed = 0; return true; }
    const d = flatDist(a.pos, t.pos), reach = a.radius + t.radius + 1.1, want = F.ranged ? 9 : reach * 0.8;
    a.yaw = dampAngle(a.yaw, yawTo(a.pos, t.pos), 10, dt);
    a.speed = d > want && !F.wind ? (F.def.speed || P.foeMps) : 0; a.dir = [Math.sin(a.yaw), 0, Math.cos(a.yaw)];
    a.pos[0] += a.dir[0] * a.speed * dt; a.pos[2] += a.dir[2] * a.speed * dt;
    for (const o of this.fighters) if (o !== a && o.alive) { const e = flatDist(a.pos, o.pos), m = a.radius + o.radius; if (e < m && e > 1e-3) { a.pos[0] += ((a.pos[0] - o.pos[0]) / e) * (m - e) * 0.5; a.pos[2] += ((a.pos[2] - o.pos[2]) / e) * (m - e) * 0.5; } }
    g.world.push(a.pos, a.radius, a.height); a.settle(dt);
    if (F.wind > 0) {
      if ((F.wind -= dt) <= 0) { F.wind = 0; a.play(F.ranged ? 'crossbow_fire' : 'swing_weapon'); if (F.ranged) this.shoot(a.chest, t.chest, { src: a, dmg: 8, kind: a.held.hand_r === 'wand' ? 'bolt' : 'arrow' }); else if (d < reach + 0.6) this.damage(t, F.def.dmg || 10, a); }
      return true;
    }
    F.t -= dt;
    if (F.t <= 0 && d < (F.ranged ? 30 : reach + 0.3) && this.fighters.filter(f => f.f?.wind > 0).length < P.maxAttackers) { F.t = g.rand.range(...P.foeGapSec); F.wind = P.foeWindupSec; a.play('windup', { dur: P.foeWindupSec }); g.emitEvent('windup', { actor: a }); }
    return true;
  }
  // Projectile: { kind: 'arrow'|'bolt'|'fireball'|'food'|'pie', speed, dmg, src, hostile, arc }
  shoot(from, to, o = {}) {
    const s = { kind: 'arrow', speed: 25, dmg: 8, hostile: true, ...o, pos: [...from], from: [...from], to: [...to], t: 0 };
    s.vel = along([0, 0, 0], norm(sub(to, from)), s.speed); s.life = o.life || dist(from, to) / s.speed + 0.5; this.shots.push(s); g_emit(this.g, s); return s;
  }

  brawl(spec) {
    const g = this.g, p = g.player;
    if (spec.kit) g.abilities(spec.kit, spec); else if (!g.can('brawl')) g.abilities(g.defaultKit() in COMBO ? 'auto' : 'hero', this.heroOpts);
    if (spec.weapon) p.hold(spec.weapon);
    if (!this.fighters.includes(p)) this.fighters.push(p);
    g.setControl('free');
    const waves = spec.waves || [{ foes: spec.foes || [] }], F = this.fight = { spec, wave: -1, t: 0, list: [] };
    if (spec.text) g.goal(spec.text); if (spec.music) g.music(spec.music, { level: 1 });
    (spec.allies || []).forEach((d, i) => this.addFighter(typeof d === 'string' || d.uid ? { type: 'ally', actor: d } : { type: 'ally', ...d }, 100 + i));
    const next = () => {
      F.wave++; this.wave++; const w = waves[F.wave]; let n = 0;
      F.list = (w.foes || []).flatMap(f => Array.from({ length: f.n || 1 }, (_, k) => { const many = Array.isArray(f.at) && typeof f.at[0] !== 'number'; return this.addFighter({ ...f, at: many ? f.at[k % f.at.length] : f.at, id: f.n > 1 ? undefined : f.id }, n++); }));
      if (w.text) g.goal(w.text); w.start?.(g, F); g.emitEvent('wave', { index: F.wave });
    };
    next();
    return g.task(dt => {
      F.t += dt; const w = waves[F.wave], alive = F.list.filter(f => f.alive && f.team === 'foe' && !f.gone);
      spec.update?.(g, F, dt);
      if (g.quick && F.t > 1.5 * (F.wave + 1)) for (const f of alive) { if (spec.until || w.until) f.hp = Math.max(1, f.hpFloor); else this.knockOut(f, p); }
      if (spec.until?.(g, F) || (spec.survive && F.t >= (g.quick ? 2 : spec.survive))) return { value: 'won' };
      const cleared = w.until ? w.until(g, F) : !spec.until && !spec.survive && !spec.external && !alive.length;
      if (cleared) { w.end?.(g, F); if (F.wave + 1 < waves.length) next(); else return { value: 'won' }; }
      return false;
    }, { kind: 'brawl', bot: i => this.bot(i), end: () => {
      this.fight = null; g.ui.boss = null; if (spec.text) g.ui.goal = ''; this.shots = [];
      for (const f of this.fighters) if (f !== p && !f.gone) { if (f.team === 'foe' && !spec.keep && !(f.f?.def.actor && f.alive)) f.remove(); else { f.driver = null; f.speed = 0; if (f.alive) { f.idle('idle'); f.team = f.team === 'hero' ? 'hero' : 'none'; } } }
      this.fighters = [];
    } });
  }
  bot(i) {
    const g = this.g, p = g.player, f = this.nearest(p); if (!f) return; const d = flatDist(p.pos, f.pos) || 1;
    g.cam.yaw = dampAngle(g.cam.yaw, yawTo(p.pos, f.pos), 4, g.rdt);
    if (d > p.radius + f.radius + 1) g.steerTo((f.pos[0] - p.pos[0]) / d, (f.pos[2] - p.pos[2]) / d);
    if (d < p.radius + f.radius + 3 && Math.floor(g.clock * 10) % 3 === 0) i.tap(this.specialCool <= 0 ? 'special' : 'act');
    if ((this.botT = (this.botT || 0) + g.rdt) > 15) { this.botT = 0; this.damage(f, f.maxHp * 0.5, p, { remote: true }); }
  }
  update(dt) {
    const g = this.g, p = g.player;
    // A mounted hero steers the mount.
    const m = p?.mount?.on?.driver !== undefined ? p.mount.on : null;
    if (m !== (this.steed || null)) { if (this.steed) this.steed.driver = null; this.steed = m; if (m) m.driver = (b, d) => this.drive(b, d); }
    for (const s of this.shots) {
      s.t += dt; s.pos = along(s.pos, s.vel, dt);
      for (const f of this.fighters.length ? this.fighters : p ? [p] : []) if (f.alive && f !== s.src && (s.hostile ? f.team === 'hero' : f.team === 'foe') && dist(f.chest, s.pos) < f.radius + 0.5) { if (!s.harmless) this.damage(f, s.dmg, s.src); s.t = 1e9; break; }
    }
    this.shots = this.shots.filter(s => s.t < s.life);
    this.hud = p && this.fight ? { hp: p.hp / p.maxHp, special: g.can('special') ? clamp(1 - this.specialCool / P.specialCooldownSec) : null, combo: this.combo, buttons: ['act', 'special', 'dodge', 'jump'] } : null;
  }

  // ------------------------------------------------------------ challenges (simple stand-ins)
  quickDone(s, r = { won: true, score: 1 }) { return this.g.quick && s.t > 1 ? r : undefined; }
  // Follow a route on a mount or vehicle. { path:[targets], mount, vehicle, speed, text, obstacles, time, onPoint }
  ride(o) {
    const g = this.g, pts = o.path.map(p => [...g.locate(p).pos]), body = o.vehicle ? g.thing(o.vehicle) : g.body();
    if (o.text) g.goal(o.text);
    return g.minigame({ kind: 'ride', control: 'ride', buttons: ['sprint', 'jump'], labels: { sprint: 'Gallop' }, state: { i: 0, v: 0 },
      init: s => { g.cam.follow({ target: body, snap: true, ...(o.cam || {}) }); body.mode = body.uid ? 'fixed' : body.mode; },
      update: (s, dt, g, i) => {
        const q = this.quickDone(s); if (q) { body.pos = [...pts.at(-1)]; return q; }
        const tgt = pts[s.i], want = yawTo(body.pos, tgt), top = (o.speed || P.rideMps) * (i.down.sprint || i.y > 0.5 ? 1.4 : 1);
        s.v = damp(s.v, top, 2, dt); body.yaw = dampAngle(body.yaw - i.x * 1.5 * dt, want, g.auto ? 6 : 1.2, dt);
        if (body.rot) body.rot[1] = body.yaw;
        body.pos = [body.pos[0] + Math.sin(body.yaw) * s.v * dt, lerp(body.pos[1], g.world.ground(body.pos[0], body.pos[1] + 2, body.pos[2])?.y ?? tgt[1], 0.2), body.pos[2] + Math.cos(body.yaw) * s.v * dt];
        body.speed = s.v; g.cam.yaw = dampAngle(g.cam.yaw, body.yaw, 4, dt); g.ui.marker = { target: tgt };
        o.update?.(s, dt, g);
        if (flatDist(body.pos, tgt) < (o.r || 5)) { o.onPoint?.(s.i, g); if (++s.i >= pts.length) return { won: true, score: 1 }; }
      },
      bot: (s, i) => { i.y = 1; },
      end: () => { body.speed = 0; if (body.uid) body.mode = 'ground'; else body.sync(); g.ui.marker = null; g.ui.goal = ''; g.cam.follow({ blend: 0.5 }); } });
  }
  // Catch a fleeing actor. { target, path, speed, text }
  async chase(o) {
    const g = this.g, t = g.actor(o.target); g.goal(o.text || `Catch ${t.name}`, t);
    let done = false; t.go(o.path, { speed: o.speed || 5 }).then(() => { done = true; });
    await g.task(() => g.near(t, o.r || 2.5) || (done && g.near(t, 6)), { kind: 'chase', bot: (i, k) => g.botWalk(t, k) });
    t.halt(); g.goal(''); return { won: true, score: 1 };
  }
  // Run from pursuers to a goal. { to, chasers:[{type,char,at}], speed, text }
  async escape(o) {
    const g = this.g, list = (o.chasers || []).map((c, i) => this.addFighter({ type: 'chaser', ...c }, 200 + i));
    for (const c of list) c.driver = (a, dt) => { const p = g.body(), d = flatDist(a.pos, p.pos); a.yaw = yawTo(a.pos, p.pos); a.speed = o.speed || 4.5; a.pos[0] += Math.sin(a.yaw) * a.speed * dt; a.pos[2] += Math.cos(a.yaw) * a.speed * dt; a.settle(dt); if (d < 1.2 && !g.auto) g.fail(o.failText || 'Caught!'); return true; };
    await g.reach(o.to, { text: o.text || 'Run!', r: o.r || 3 });
    for (const c of list) c.remove(); this.fighters = []; return { won: true, score: 1 };
  }
  // Reach a goal unseen. { to, watchers:[{actor|char, at, path, range, fov}], text }
  async sneak(o) {
    const g = this.g, ws = (o.watchers || []).map((w, i) => ({ ...w, a: w.actor ? g.actor(w.actor) : g.spawn('watch' + i, w.char || 'guard', w.at) }));
    let alarm = 0; g.abilities('sneak');
    const stop = g.every(dt => {
      const p = g.player; let seen = false;
      for (const w of ws) { const d = flatDist(w.a.pos, p.pos), an = Math.abs(Math.atan2(Math.sin(yawTo(w.a.pos, p.pos) - w.a.yaw), Math.cos(yawTo(w.a.pos, p.pos) - w.a.yaw))); if (d < (w.range || 8) * (p.crouch ? 0.7 : 1) && an < (w.fov || 1.2) / 2 && g.world.sees(w.a.eye, p.chest)) seen = true; }
      alarm = clamp(alarm + (seen && !g.auto ? dt * 1.2 : -dt * 0.5)); g.meter('Suspicion', alarm, { color: '#e0503a' });
      if (alarm >= 1) g.fail(o.failText || 'You were spotted!');
    });
    await g.reach(o.to, { text: o.text || 'Sneak past', r: o.r }); stop(); g.meter(null);
    for (const w of ws) if (!w.actor) w.a.remove(); return { won: true, score: 1 };
  }
  // Hit beats in time. { beats | dur, bpm, lanes:[actions], text, onBeat(i, hit), pass }
  rhythm(o) {
    const g = this.g, lanes = o.lanes || ['act', 'jump'], n = o.beats || Math.round(((o.dur || 16) * (o.bpm || 110)) / 60 / 2), gap = 120 / (o.bpm || 110);
    const notes = Array.from({ length: n }, (_, i) => ({ t: 1.5 + i * gap, a: lanes[(i * 7 + (i >> 2)) % lanes.length], done: false }));
    return g.minigame({ kind: 'rhythm', buttons: lanes, labels: o.labels, control: o.control, state: { text: o.text || 'Keep the beat', notes, hits: 0, bars: [{ label: 'Next beat', v: 0 }] },
      update: (s, dt, g, i) => {
        const q = this.quickDone(s); if (q) return q; const nx = notes.find(n => !n.done); if (!nx) return { won: true, score: s.hits / n };
        s.bars[0].v = clamp(1 - (nx.t - s.t) / gap); s.bars[0].lo = 0.8; s.bars[0].hi = 1;
        const hit = i.take(nx.a) && Math.abs(nx.t - s.t) < 0.25;
        if (hit || s.t > nx.t + 0.25) { nx.done = true; if (hit) { s.hits++; g.score(20); g.sound('prompt_hit', { vol: 0.5 }); } o.onBeat?.(notes.indexOf(nx), hit, g); }
      }, bot: (s, i) => { const nx = notes.find(n => !n.done); if (nx && s.t >= nx.t) i.tap(nx.a); } });
  }
  // Tug of war. { text, dur, pull }
  tug(o) {
    return this.g.minigame({ kind: 'tug', buttons: ['act'], labels: { act: o.label || 'Pull' }, tap: true, state: { text: o.text || 'Pull! Press {act} rapidly', v: 0.4, bars: [{ label: o.label || 'Pull', v: 0.4 }] },
      update: (s, dt, g, i) => { if (i.take('act')) s.v += 0.07; if (i.down.act) s.v += dt * 0.25; s.v = clamp(s.v - dt * (o.pull || 0.12) * (s.t > 12 ? 0 : 1) + (s.t > 12 ? dt * 0.3 : 0)); s.bars[0].v = s.v; o.update?.(s.v, g); return this.quickDone(s) || (s.v >= 1 ? { won: true, score: 1 } : undefined); },
      bot: (s, i) => i.press('act') });
  }
  // Aim and throw/shoot at targets. { targets:[targets], need, text, from, kind, onHit(i) }
  aim(o) {
    const g = this.g, T = o.targets.map((t, i) => ({ t, i, x: 0.25 + (0.5 * ((i * 0.618) % 1)), y: 0.35 + 0.3 * ((i * 0.382) % 1), hit: false })), need = o.need || T.length;
    return g.minigame({ kind: 'aim', buttons: ['act'], labels: { act: o.label || 'Throw' }, state: { text: o.text || 'Aim and press {act}', n: 0, cursor: { x: 0.5, y: 0.5, r: 0.07 } },
      update: (s, dt, g, i) => {
        const q = this.quickDone(s); if (q) return q; const t = T.find(t => !t.hit) || T[0]; if (t.hit) T.forEach(t => (t.hit = false));
        Object.assign(s.cursor, { x: 0.5 + i.aimX / 2, y: 0.5 - i.aimY / 2, tx: t.x, ty: t.y });
        if (i.take('act')) { g.sound('whoosh'); if (Math.hypot(s.cursor.x - t.x, s.cursor.y - t.y) < 0.09) { t.hit = true; s.n++; g.score(50); g.fx('hit', { at: t.t }); o.onHit?.(t.i, g); if (s.n >= need) return { won: true, score: 1 }; } }
      }, bot: (s, i) => { if (s.cursor.tx === undefined) return; i.aimX = (s.cursor.tx - 0.5) * 2; i.aimY = (0.5 - s.cursor.ty) * 2; i.tap('act'); } });
  }
  // Keep a marker centred. { dur, text }
  balance(o) {
    const dur = o.dur || 8;
    return this.g.minigame({ kind: 'balance', state: { text: o.text || 'Keep your balance with {move}', v: 0.5, p: 0, bars: [{ label: 'Balance', v: 0.5, lo: 0.3, hi: 0.7 }, { label: 'Progress', v: 0 }] },
      update: (s, dt, g, i) => { s.v = clamp(s.v + (Math.sin(s.t * 1.7) * 0.25 + (s.v - 0.5) * 0.6 + i.x * 0.8) * dt); if (s.v > 0.3 && s.v < 0.7) s.p += dt / dur; s.bars[0].v = s.v; s.bars[1].v = s.p; o.update?.(s.v - 0.5, s.p, g); return this.quickDone(s) || (s.p >= 1 ? { won: true, score: 1 } : undefined); },
      bot: (s, i) => { i.x = clamp((0.5 - s.v) * 6, -1, 1); } });
  }
  // Pass an item between friends, away from a grabber. { friends:[actors], grabber, item, passes, text }
  async keepaway(o) {
    const g = this.g, fr = o.friends.map(f => g.actor(f)), n = o.passes || 5; let cur = g.player;
    for (let i = 0; i < n; i++) { g.counter(o.text || 'Passes', i, n); cur.hold(o.item || 'wand'); await g.timing({ action: 'act', label: o.label || 'Pass!', window: 2 }); const nx = fr.filter(f => f !== cur)[i % Math.max(1, fr.length - (fr.includes(cur) ? 1 : 0))] || fr[0]; cur.hold(null); cur.play('throw'); g.fx('sparkle', { pos: cur.chest, to: nx.chest }); o.onPass?.(i, cur, nx, g); cur = nx; await g.wait(0.4); }
    g.counter(null); return { won: true, score: 1, holder: cur };
  }
  // Pick up items in the world. { points, kind, need, time, text }
  async collect(o) {
    const g = this.g, need = o.need || o.points.length; let n = 0; const mine = [];
    g.coins(o.points, { kind: o.kind || 'star', onGet: () => { n++; g.counter(o.label || 'Collected', n, need); } }); mine.push(...g.pickups.slice(-o.points.length));
    g.goal(o.text || 'Collect them all'); g.counter(o.label || 'Collected', 0, need);
    const stop = o.time ? g.countdown(o.time, o.failText ? () => g.fail(o.failText) : () => { n = need; }) : () => {};
    await g.task(() => { const nx = mine.find(p => !p.got); g.ui.marker = nx ? { target: nx.pos } : null; return n >= need; }, { kind: 'collect', bot: (i, t) => { const nx = mine.find(p => !p.got); if (nx) { g.botWalk(nx.pos, t); if (t.t > 20 || (g.quick && t.t > 1)) { nx.got = true; nx.onGet(); } } } });
    stop(); g.pickups = g.pickups.filter(p => !mine.includes(p)); g.counter(null); g.goal(''); return { won: true, score: 1 };
  }
  // Avoid falling hazards for a while. { dur, area:[x,z,r], kind, text, rate }
  dodge(o) {
    const g = this.g, dur = o.dur || 12; let hp = 3, next = 1; const hz = [];
    g.goal(o.text || 'Look out!');
    return g.task((dt, rdt, t) => {
      const p = g.body(); g.meter('Hold on', t.t / dur);
      if ((next -= dt) <= 0) { next = o.rate || 1.2; const h = { pos: [...p.pos], t: 1.1 }; hz.push(h); g.fx('shockwave', { pos: h.pos, radius: 2, dur: 1.1, color: '#ff4020' }); }
      for (const h of hz) if ((h.t -= dt) <= 0 && !h.done) { h.done = true; g.fx(o.fx || 'explosion', { pos: h.pos, scale: 0.6 }); if (flatDist(h.pos, p.pos) < 2 && !g.auto && --hp <= 0) g.fail(o.failText || 'Flattened!'); }
      return t.t >= (g.quick ? 1 : dur) ? { value: { won: true, score: hp / 3 } } : false;
    }, { kind: 'dodge', bot: i => { const h = hz.find(h => !h.done); if (h) g.steerTo(1, 0.3); }, end: () => { g.meter(null); g.goal(''); } });
  }
}
const KITS_OF = (g, a) => (COMBO[g.kitName] ? g.kitName : g.defaultKit(a));
const g_emit = (g, s) => g.emitEvent('shot', { shot: s });
