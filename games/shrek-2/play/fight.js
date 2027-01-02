// Slapstick brawling: the hero's moves, foe behaviour, bosses and the flow of a fight.
import { FOES } from '../core/ids.js';
import { clamp, damp, dampAngle, turnToward, flatDist, dist, yawTo, along, norm, sub, angle, mix, offset, lerp } from '../core/math.js';
import { PLAY as P } from './tuning.js';
import { KITS, FOE, ATTACKS, ALLY_STYLE, BLADES } from './kits.js';
import { reachK, stepOf } from './move.js';

const fwd = y => [Math.sin(y), 0, Math.cos(y)];
const gap = (a, b) => flatDist(a.pos, b.pos) - a.radius - b.radius;

export const fighter = {
  kitOf() {
    const g = this.g, p = g.player; let k = KITS[g.kitName] ? g.kitName : g.defaultKit(p);
    if (!KITS[k]) k = 'hero';
    if (k === 'hero' && BLADES.test(p?.held.hand_r || '')) k = 'sword';
    return KITS[k];
  },
  foesOf(a) { return this.fighters.filter(f => f.alive && !f.gone && f.team !== a.team && f.team !== 'none'); },
  nearest(a, max = 1e9) { let b = null, bd = max; for (const f of this.foesOf(a)) { const d = dist(a.pos, f.pos); if (d < bd) { bd = d; b = f; } } return b; },

  // ------------------------------------------------------------ hero
  busy(soft) { const s = this.strike; return !!s && (soft ? !!s.locked : s.t < s.dur * (s.cancel ?? 0.7)); },
  lockMove() {
    const s = this.strike, M = this.m;
    if (this.stun > 0) return [M.vx * 0.9, M.vz * 0.9];
    if (!s) return null;
    if (s.vel) return s.vel(s);
    return s.free ? null : [0, 0];
  },
  // Pick whom to hit: near, and toward the stick.
  pick(a, dir, max) {
    const hero = this.g.player, want = dir ? Math.atan2(dir[0], dir[1]) : a.yaw; let best = null, bs = 1e9;
    for (const f of this.foesOf(hero)) {
      if (f.f?.hidden || Math.abs(f.pos[1] - a.pos[1]) > 3 * Math.max(1, a.k) + f.height) continue;
      const d = Math.max(0, gap(a, f)); if (d > max) continue;
      const off = Math.abs(angle(yawTo(a.pos, f.pos) - want)), sc = d + off * (dir ? 2.2 : 0.8) * reachK(a) - (f.f?.wind > 0 ? 0.8 : 0);
      if (sc < bs) { bs = sc; best = f; }
    }
    return best;
  },
  combat(a, dt, dir) {
    const g = this.g, i = g.input, hero = g.player;
    this.specialCool = Math.max(0, this.specialCool - dt); this.stun -= dt; this.counterT -= dt; this.chainT -= dt;
    if (this.combo && (this.comboT -= dt) <= 0) this.combo = 0;
    if (this.strike) this.runStrike(a, dt);
    if (!g.can('brawl')) return;
    const kit = this.kitOf();
    if (kit.weapon && !hero.held.hand_r && this.fight && !this.fight.spec.unarmed && !this.armed) { hero.hold(kit.weapon); this.armed = true; g.sound('sword_draw', { vol: 0.5 }); }

    if (this.held) return this.holdFoe(a, dt, dir);
    for (const b of ['act', 'special']) if (i.take(b)) this.queued = { b, t: P.bufferMs / 1000 };
    if (this.queued && (this.queued.t -= dt) <= 0 && this.busy()) this.queued = null;
    if (this.stun > 0 || this.busy()) return;

    if (kit.grab && g.can('grab') && this.fight && !g.ui.prompt && i.pressed.use) {
      const f = this.pick(a, dir, 1.6 * reachK(a));
      if (f && this.grabbable(f, a)) { i.take('use'); return this.grab(a, f); }
    }
    const q = this.queued; if (!q) return; this.queued = null;
    if (q.b === 'special') {
      if (!g.can('special')) return;
      if (this.specialCool > 0) { if (g.clock - (this.refused || 0) > 0.4) { this.refused = g.clock; g.sound('ui_error', { vol: 0.25 }); g.emitEvent('refused', { what: 'special' }); } return; }
      this.specialCool = P.specialCooldownSec; this.m.dash = 0; return this.special(a, kit, dir);
    }
    this.m.dash = 0;
    let def;
    if (this.counterT > 0) { def = kit.counter; this.counterT = 0; this.chain = 0; }
    else if (!a.grounded && a.mode === 'ground') def = kit.air;
    else if ((i.down.sprint || a.speed > P.fightMps * a.k * 1.15) && dir && this.chainT <= 0) def = kit.rush;
    else { if (this.chainT <= 0) this.chain = 0; def = kit.chain[this.chain % kit.chain.length]; this.chain = (this.chain + 1) % kit.chain.length; }
    this.chainT = def.dur + P.comboResetSec;
    this.swing(a, def, dir, def === kit.counter);
  },
  swing(a, def, dir, counter) {
    const g = this.g, k = reachK(a), f = this.pick(a, dir, (def.dash ? P.magnetM * 1.6 : P.magnetM) * k);
    if (f) a.yaw = yawTo(a.pos, f.pos); else if (dir) a.yaw = Math.atan2(dir[0], dir[1]);
    this.target = f;
    const hitAt = def.dur * def.hit, d = fwd(a.yaw);
    let lunge = def.dash ? def.dash * k : 1.5 * k;
    if (f) { const need = clamp(gap(a, f) - def.reach * 0.45 * k, 0, (def.dash ? 7 : P.lungeMaxM) * k); lunge = need / Math.max(0.05, hitAt); }
    if (def.hang && this.m.air < 2) { this.m.hang = 0.3; a.vel[1] = Math.max(a.vel[1], 1); }
    if (def.ring && !a.grounded) a.vel[1] = -14 * Math.max(1, a.k);
    const body = a; body.play(def.move, { dur: def.dur * 1.15, fade: 0.05, hitAt: def.hit / 1.15 });
    g.sound(def.heavy ? 'whoosh_heavy' : BLADES.test(g.player.held.hand_r || '') ? 'sword_swing' : 'whoosh', { vol: 0.5, at: a, rate: 0.92 + g.rand() * 0.16 });
    this.strike = { def, t: 0, dur: def.dur, hitAt, done: false, cancel: Math.min(0.85, def.hit + 0.35), f,
      vel: s => (s.t < hitAt ? [d[0] * lunge, d[2] * lunge] : [0, 0]),
      onHit: () => this.land(a, def, counter) };
  },
  abort() { const s = this.strike; this.strike = null; this.queued = null; if (s?.locked) s.end?.(); },
  runStrike(a, dt) {
    const s = this.strike; s.t += dt;
    if (!s.done && s.t >= s.hitAt) { s.done = true; s.onHit?.(); }
    s.tick?.(s, dt);
    if (this.strike === s && s.t >= s.dur) { this.strike = null; s.end?.(); }
  },
  land(a, def, counter) {
    const g = this.g, k = reachK(a), hero = g.player; let n = 0;
    const reach = def.reach * k;
    for (const f of this.foesOf(hero)) {
      if (f.f?.hidden) continue;
      const d = gap(a, f), dy = f.pos[1] - a.pos[1];
      if (dy > a.height + 1 || dy < -f.height - 1) continue;
      if (def.ring) { if (d > def.ring * k) continue; }
      else if (d > reach || (d > 0.3 && Math.abs(angle(yawTo(a.pos, f.pos) - a.yaw)) > def.arc)) continue;
      if (this.damage(f, def.dmg * (counter ? 1.2 : 1), hero, { heavy: !!def.heavy, knock: def.knock, lift: def.lift, down: def.down, snd: def.snd, counter, melee: true }) > 0) n++;
    }
    // Swat incoming shots back where they came from.
    for (const s of this.shots) if (s.hostile && !s.harmless && dist(s.pos, a.chest) < reach + 1.2 * k + a.radius) this.reflect(s);
    this.smashNear(a.at(0, 0, a.radius + reach * 0.6), (def.ring ? def.ring * k : reach), fwd(a.yaw));
    if (def.ring) { g.fx('shockwave', { pos: a.pos, radius: def.ring * k, scale: k }); g.fx('dust', { pos: a.pos, scale: 1.5 * k }); g.sound(def.snd, { at: a }); g.shake(0.35); }
    else if (def.heavy || BLADES.test(hero.held.hand_r || '')) g.fx('slash', { pos: a.at(0, a.height * 0.55, a.radius + reach * 0.5), dir: fwd(a.yaw), scale: k });
    if (n) { this.specialCool = Math.max(0, this.specialCool - P.specialPerHitSec * n); if (counter) { g.score(50, 'counter'); g.toast('Counter!', 1); } }
  },
  smashNear(p, r, dir) {
    for (const t of this.g.props.values()) if (t.breakable && !t.broken && t.visible && flatDist(t.pos, p) < r + Math.max(t.size3[0], t.size3[2]) / 2 && Math.abs(t.pos[1] - p[1]) < 3 + t.size3[1]) { t.smash({ dir, force: 6 }); this.g.score(10, 'smash'); }
  },
  reflect(s) {
    const g = this.g; s.hostile = false; const to = s.src?.alive ? s.src.chest : along(s.pos, s.vel, -1);
    s.vel = along([0, 0, 0], norm(sub(to, s.pos)), s.speed * 1.4); s.home = s.src; s.src = g.player; s.dmg *= 3; s.t = 0; s.life = 2; s.grav = 0;
    g.sound('parry', { pos: s.pos }); g.fx('sparks', { pos: s.pos }); g.score(25, 'parry'); g.hitstop(0.05);
  },
  area(a, r, dmg, o = {}, at = a.pos) {
    let n = 0; for (const f of this.foesOf(this.g.player)) if (!f.f?.hidden && flatDist(f.pos, at) - f.radius < r) { this.damage(f, dmg, this.g.player, { heavy: true, special: true, from: at, ...o }); n++; }
    return n;
  },
  special(a, kit, dir) {
    const g = this.g, k = reachK(a), hero = g.player; if (hero.f) hero.f.inv = Math.max(hero.f.inv, 0.8);
    g.emitEvent('special', { actor: hero, kind: kit.special }); this.bark('special');
    const S = (o) => (this.strike = { t: 0, done: false, locked: true, cancel: 1, ...o });
    switch (kit.special) {
      case 'roar': {
        const big = a.k > 3; a.play('roar', { dur: 1.1 }); g.sound(big ? 'roar_giant' : 'roar', { at: a });
        return S({ dur: 1, hitAt: 0.25, onHit: () => { g.fx('roar', { actor: a, dir: fwd(a.yaw), scale: k, radius: 6 * k }); g.fx('shockwave', { pos: a.pos, radius: 6 * k }); g.shake(0.6);
          this.area(a, 6.5 * k, 30, { knock: 12, down: true, stun: 2.5, snd: 'thud' }); this.smashNear(a.pos, 5 * k, fwd(a.yaw)); for (const s of this.shots) if (s.hostile) s.t = 1e9; } });
      }
      case 'flying': {
        // Leap, hang in the air to fix her hair, then a storm of kicks.
        const f = this.pick(a, dir, 9 * k), from = [...a.pos]; if (f) a.yaw = yawTo(a.pos, f.pos);
        const to = f ? along(f.pos, norm([from[0] - f.pos[0], 0, from[2] - f.pos[2]]), f.radius + a.radius + 0.6) : along(from, fwd(a.yaw), 3);
        g.world.push(to, a.radius, a.height); to[1] = g.world.ground(to[0], from[1] + 1, to[2])?.y ?? from[1];
        a.play('flying_kick', { dur: 0.5 }); g.sound('whoosh_heavy', { at: a }); hero.f.inv = 1.8; let beat = 0, fixed = false;
        return S({ dur: 1.6, hitAt: 99, tick: s => {
          if (s.t < 0.3) { const u = s.t / 0.3; a.pos = mix(from, to, u); a.pos[1] += 1.1 * Math.sin(u * 1.57); a.grounded = false; }
          else if (s.t < 0.85) { a.pos = [to[0], to[1] + 1.1, to[2]]; if (!fixed) { fixed = true; a.play('hair_flip', { dur: 0.55 }); g.slowmo(0.6, 0.5); g.sound('shimmer', { vol: 0.5 }); g.fx('sparkle', { pos: a.eye }); } }
          else { if (beat < 5 && s.t > 0.85 + beat * 0.11) { if (!beat) a.play('flurry', { dur: 0.6 }); beat++; g.sound('kick', { at: a, rate: 1 + beat * 0.05 }); this.area(a, 3.2 * k, beat === 5 ? 22 : 8, { heavy: beat === 5, down: beat === 5, knock: beat === 5 ? 11 : 0.5, snd: 'kick_heavy', quiet: beat < 5 }); }
            a.pos[1] = lerp(to[1] + 1.1, to[1], clamp((s.t - 1.3) / 0.25)); }
          a.vel[1] = 0; this.m.hang = 0.05;
        }, end: () => { a.pos[1] = to[1]; a.grounded = true; this.m.air = 0; } });
      }
      case 'buckwild': {
        g.sound('bray', { at: a }); let beat = 0; a.play('buck', { dur: 0.5 });
        return S({ dur: 1.2, hitAt: 99, free: true, tick: s => { a.yaw += 14 * (g.dt || 0.016); if (s.t > 0.15 + beat * 0.3 && beat < 4) { beat++; if (beat === 3) a.play('buck', { dur: 0.5 });
          g.fx('dust', { pos: a.pos, scale: 1.2 }); g.sound('kick_heavy', { at: a }); this.area(a, 3.6 * k, 13, { knock: beat === 4 ? 13 : 3, down: beat === 4, snd: 'kick', quiet: beat < 4 }); } } });
      }
      case 'plead': {
        a.play('plead', { dur: 1.3 }); hero.effect('bigeyes', 1); hero.emote('pleading'); g.sound('purr', { at: a }); g.sound('crowd_aww', { vol: 0.6 });
        return S({ dur: 1.1, hitAt: 0.35, onHit: () => { g.fx('hearts', { actor: a });
          for (const f of this.foesOf(hero)) if (flatDist(f.pos, a.pos) < 12) { this.daze(f, f.f?.boss ? 2.2 : 4); f.emote('love'); g.fx('hearts', { actor: f }); f.f.smitten = 4; } },
          end: () => { hero.effect('bigeyes', 0); hero.emote('smirk'); } });
      }
      default: {
        a.play(BLADES.test(hero.held.hand_r || '') ? 'spin_slash' : 'spin_attack', { dur: 1 }); let beat = 0; g.sound('whoosh_heavy', { at: a });
        return S({ dur: 1, hitAt: 99, free: true, tick: s => { if (s.t > 0.15 + beat * 0.28 && beat < 3) { beat++; g.fx('slash', { pos: a.chest, scale: 1.6 * k }); g.fx('shockwave', { pos: a.pos, radius: 3.5 * k, scale: 0.6 });
          this.area(a, 3.8 * k, 16, { knock: beat === 3 ? 11 : 1, down: beat === 3, snd: 'sword_clash', quiet: beat < 3 }); } } });
      }
    }
  },

  // grab and throw
  grabbable(f, a) { return f.f && !f.f.boss && !f.f.def.puppet && !f.f.def.noGrab && f.mode === 'ground' && f.height < a.height * 1.3 && !(f.f.kind.armor && f.f.stun <= 0 && f.f.down <= 0); },
  grab(a, f) {
    const g = this.g; this.strike = null; this.held = f; this.heldT = 0; this.cancelAttack(f);
    f.f.held = true; f.mode = 'fixed'; f.stopMove(); f.idle('struggle'); f.emote('fear');
    a.play('grab', { dur: 0.3 }); g.sound('cloth', { at: a }); g.sound('grunt', { at: f, vol: 0.6 });
    g.hint('{act} to throw', 2);
  },
  holdFoe(a, dt, dir) {
    const g = this.g, f = this.held, i = g.input; this.heldT += dt;
    if (!f.alive || f.gone) { this.drop(); return; }
    f.pos = a.at(0, a.height * 0.95, a.radius * 0.6); f.yaw = a.yaw + 1.57; f.roll = 1.4; f.speed = 0;
    if ((this.heldT > 0.2 && (i.take('act') || i.take('use'))) || this.heldT > P.grabHoldSec) {
      this.drop(); const t = this.pick(a, dir, 14 * reachK(a)); if (t) a.yaw = yawTo(a.pos, t.pos); else if (dir) a.yaw = Math.atan2(dir[0], dir[1]);
      const d = fwd(a.yaw), sp = P.throwMps * Math.max(1, a.k * 0.7);
      f.f.thrown = { vx: d[0] * sp, vz: d[2] * sp, vy: 4 * Math.max(1, a.k * 0.6), t: 0, hit: new Set() }; f.mode = 'fixed'; f.play('tossed', { dur: 0.8 });
      a.play('toss', { dur: 0.5 }); g.sound('whoosh_heavy', { at: a });
      this.strike = { t: 0, dur: 0.35, hitAt: 0, done: true };
    }
  },
  drop() { const f = this.held; if (!f) return; this.held = null; f.roll = 0; if (f.f) f.f.held = false; f.mode = 'ground'; if (f.alive) { f.idle('fight_idle'); f.emote('angry'); } },

  checkPerfect() {
    const g = this.g, hero = g.player; if (!this.fight) return;
    const near = this.fighters.find(f => f.alive && f.f?.wind > 0 && f.f.wind < P.perfectDodgeSec + 0.1 && f.f.tgt === hero && f.f.atk?.shape !== 'shot')
      || this.shots.find(s => s.hostile && dist(s.pos, hero.chest) < 3.5);
    if (near) this.perfect();
  },
  perfect() {
    const g = this.g; if (g.clock - (this.perfectAt || -9) < 1) return; this.perfectAt = g.clock;
    this.counterT = P.counterWindowSec; this.specialCool = Math.max(0, this.specialCool - 1.5);
    g.slowmo(P.perfectSlow, P.perfectSlowSec, true); g.sound('slow_in', { vol: 0.5 }); g.score(40, 'dodge'); g.emitEvent('perfectDodge');
    g.player.f.inv = Math.max(g.player.f.inv, 0.6);
  },

  // ------------------------------------------------------------ damage
  damage(t, n, src, o = {}) {
    const g = this.g, hero = g.player; if (!t?.alive || t.gone) return 0;
    const F = t.f, mine = src && src === hero, onMe = t === hero;
    if (!o.remote) {
      if (F?.inv > 0 || t.invulnerable || F?.hidden) { if (onMe && g.clock - (this.m.dodgedAt ?? -9) < 0.5) this.perfect(); return 0; }
      if (onMe) {
        n *= P.damageTaken[g.difficulty] * (src?.f?.kind ? P.foeDmgMul : 1) * this.boost.taken * (g.auto ? 0.1 : 1) * (this.ease || 1);
        // The last sliver holds out longer, and one blow never fells a healthy hero.
        if (t.hp < t.maxHp * P.lastSliver) n *= 0.7;
        if (n >= t.hp && t.hp > t.maxHp * 0.2) n = t.hp - 1;
        if (g.difficulty === 0 && n >= t.hp && !this.fight?.spec.canFail) n = Math.max(0, t.hp - 1);
      } else {
        if (mine) n *= this.boost.dealt * P.damageDealt[g.difficulty] * (F?.smitten > 0 || F?.stagger > 0 ? 1.3 : 1);
        else if (src?.team === 'hero') n *= P.allyDmgMul;
        if (t.team === 'hero') n *= 0.3;
        if (F?.kind && o.melee && !o.counter && !o.special && this.guards(t, o)) return 0;
      }
    }
    const before = t.hp; t.hp = Math.max(t.hpFloor || 0, t.hp - n); const dmg = before - t.hp;
    const from = o.from || src?.pos, dir = from ? norm([t.pos[0] - from[0], 0, t.pos[2] - from[2]]) : [0, 0, 0];
    if (onMe) {
      this.combo = 0; this.hurtAt = g.clock; g.post.hurt = 0.6; g.postGoal.hurt = 0; g.shake(o.heavy ? 0.45 : 0.25);
      if (F) F.inv = P.mercySec;
      if (!this.strike?.locked) { this.strike = null; this.drop(); this.stun = o.heavy ? 0.5 : P.hurtStunSec; const b = g.body(); this.m.vx = dir[0] * (o.heavy ? 9 : 4); this.m.vz = dir[2] * (o.heavy ? 9 : 4); if (!t.mount) t.play(o.heavy ? 'hit_heavy' : 'hit', { dur: this.stun + 0.15 }); }
      g.sound('hurt', { at: t, vol: 0.7 });
    } else if (mine) {
      this.combo++; this.comboT = P.comboFadeSec; g.stats.combo = Math.max(g.stats.combo, this.combo); g.score(Math.round(10 * (1 + Math.min(this.combo, 30) / 10)));
      if (!o.quiet) g.hitstop(o.heavy ? P.heavyStopSec : P.hitStopSec);
      if (o.heavy) g.shake(0.22);
      this.lastHit = g.clock;
    }
    g.emitEvent('hit', { target: t, src, dmg, raw: n, dir, ...o });
    const at = t.chest; if (!o.quiet || g.rand() < 0.5) g.fx(o.heavy ? 'hit_heavy' : o.snd === 'bonk' ? 'bonk' : 'hit', { pos: [at[0] - dir[0] * t.radius, at[1], at[2] - dir[2] * t.radius], dir, scale: clamp(t.k, 0.6, 4) });
    g.sound(o.snd || (o.heavy ? 'punch_heavy' : 'punch'), { pos: t.pos, vol: mine || onMe ? 1 : 0.5, rate: 0.9 + g.rand() * 0.2 });
    if (F) { t.effect('flash', 1); F.flash = P.flashSec; }
    if (t.hp <= 0) { this.knockOut(t, src, { ...o, dir }); return dmg; }
    if (!onMe && F?.kind) this.react(t, o, dir, dmg);
    else if (!onMe && !F && t.rig !== 'custom') t.play(o.heavy ? 'hit_heavy' : 'hit');
    return dmg;
  },
  // Guards block, bosses parry or slip away. Never against heavies, counters or from behind.
  guards(t, o) {
    const F = t.f, K = F.kind, g = this.g;
    if (o.heavy || F.stun > 0 || F.down > 0 || F.stagger > 0 || F.wind > 0 || F.rec > 0 || F.held) return false;
    if (Math.abs(angle(yawTo(t.pos, g.player.pos) - t.yaw)) > 1.2) return false;
    const pressure = F.pressure || 0;
    if (K.evade && pressure >= 3 && g.rand() < K.evade + 0.3) {
      F.pressure = 0; const s = g.rand() < 0.5 ? 1 : -1; F.kv = [-Math.cos(t.yaw) * 12 * s, Math.sin(t.yaw) * 12 * s]; F.inv = 0.3; t.play(s > 0 ? 'dodge_r' : 'cartwheel', { dur: 0.45 }); g.sound('whoosh', { at: t }); return true;
    }
    if (K.block && (F.guardT > 0 || (pressure >= 2 && g.rand() < K.block * (g.difficulty ? 1.5 : 0.6)))) {
      if (!(F.guardT > 0)) { F.guardT = 1.2; F.pressure = 0; if (!this.taughtBlock) { this.taughtBlock = true; g.hint('Blocked! Finish a combo, counter, or use {special} to break a guard.', 4); } }
      t.play('block', { dur: 0.35 }); g.sound('sword_clash', { at: t, vol: 0.8 }); g.fx('sparks', { pos: t.at(0, t.height * 0.6, 0.5) });
      this.m.vx = -Math.sin(g.player.yaw) * 3; this.m.vz = -Math.cos(g.player.yaw) * 3; g.emitEvent('blocked', { target: t }); return true;
    }
    return false;
  },
  react(t, o, dir, dmg) {
    const F = t.f, K = F.kind, g = this.g; if (F.def.puppet || F.thrown) return;
    F.pressure = (F.pressure || 0) + 1; F.calm = 1.5;
    const knock = (o.knock ?? (o.heavy ? 8 : 2.5)) * (o.remote ? 0.4 : 1);
    if (F.boss || K.ai === 'boss') {
      F.poise = (F.poise || 0) + (o.special || o.counter ? 4 : o.heavy ? 2 : 0.7);
      this.phaseCheck(t);
      if (F.stagger > 0) { t.play('hit', { dur: 0.3 }); return; }
      if ((F.poise >= P.bossStaggerHits || o.stun) && !(F.calmPoise > g.clock)) { F.poise = 0; this.daze(t, o.stun ? Math.min(o.stun, 1.5) : P.bossStaggerSec); F.stagger = F.stun; F.calmPoise = g.clock + F.stun + 4; return; }
      if (F.wind <= 0 && !F.act) { if (o.heavy || g.rand() < 0.4) t.play('hit', { dur: 0.3 }); F.kv = [dir[0] * knock * 0.3, dir[2] * knock * 0.3]; if (F.pressure > 4) { F.t = 0; F.rec = Math.min(F.rec, 0.1); } }
      return;
    }
    if (K.armor && !o.heavy && !o.special && F.stun <= 0 && F.down <= 0) { F.poise = (F.poise || 0) + 1; if (F.poise < 5) return; F.poise = 0; }
    if (t.team === 'hero' && !o.heavy) return;
    // Light blows interrupt only so often; a pummelled foe swings through them.
    if (!o.heavy && !o.special && !o.stun && F.down <= 0 && g.difficulty > 0) {
      if (F.act || (F.wind > 0 && F.wind < F.windMax * 0.6) || F.steady > 0) return;
      if ((F.flinch = (F.flinch || 0) + 1) >= P.flinchLimit) { F.flinch = 0; F.steady = P.steadySec; F.t = Math.min(F.t, 0.2); }
    }
    this.cancelAttack(F.wind > 0 || F.act ? t : null); F.guardT = 0;
    const w = K.armor ? 0.5 : 1; F.kv = [dir[0] * knock * w, dir[2] * knock * w];
    if (o.stun) return this.daze(t, o.stun);
    if ((o.down || o.lift) && t.mode === 'ground') { F.down = P.foeDownSec; F.stun = 0; if (o.lift) { t.vel[1] = o.lift; t.grounded = false; } t.play(o.lift ? 'launched' : 'knockdown', { dur: 0.7 }); }
    else if (F.down <= 0) { F.stun = P.foeStunSec; t.play(g.rand.pick(['hit', 'hit_head', 'hit_gut']), { dur: 0.4 }); }
  },
  daze(t, sec) {
    const F = t.f; if (!F?.kind || F.def.puppet) return; this.cancelAttack(t);
    F.stun = sec; F.guardT = 0; if (F.boss || F.kind.ai === 'boss') F.stagger = sec;
    t.stopMove(); F.pose0 ??= t.pose; t.idle('dizzy'); t.effect('dizzy', 1); this.g.fx('stars', { actor: t, dur: sec }); this.g.sound('dizzy', { at: t, vol: 0.5 });
  },
  undaze(t) { const F = t.f; if (F.pose0) { t.idle(F.pose0); F.pose0 = null; } t.effect('dizzy', 0); F.stagger = 0; },

  knockOut(t, src, o = {}) {
    const g = this.g; if (!t.alive) return;
    t.alive = false; t.hp = 0; t.speed = 0; t.effect('flash', 0); t.effect('dizzy', 0);
    const F = t.f;
    if (t === this.held) this.drop();
    if (t === g.player) {
      this.strike = null; this.drop(); this.queued = null; t.effect('bigeyes', 0);
      t.play('ko'); g.emitEvent('ko', { target: t, src, remote: o.remote }); g.sound('ko', { at: t }); g.fx('stars', { actor: t });
      const spec = this.fight?.spec;
      if (!spec?.noFail) { this.losses[this.lossKey()] = (this.losses[this.lossKey()] || 0) + 1; g.fail(spec?.failText || 'You got knocked flat!'); }
      return;
    }
    if (F?.kind) {
      this.cancelAttack(t); F.koT = 0; F.held = false;
      const dir = o.dir || (src ? norm([t.pos[0] - src.pos[0], 0, t.pos[2] - src.pos[2]]) : [0, 0, 0]), big = o.heavy || o.special;
      if (!F.def.puppet && !F.thrown) {
        if (t.mode === 'fly') t.mode = 'ground';
        F.kv = [dir[0] * (big ? 10 : 5), dir[2] * (big ? 10 : 5)];
        if (big && t.mode === 'ground') { t.vel[1] = 6; t.grounded = false; }
      }
      t.roll = 0;
    }
    t.emote('pain'); t.play(o.lift || (o.heavy && !F?.boss) ? 'launched' : g.rand() < 0.5 ? 'ko' : 'ko_front', { dur: 1 });
    g.emitEvent('ko', { target: t, src, remote: o.remote }); g.sound('ko', { at: t }); g.sound('body_fall', { at: t, vol: 0.6, delay: 0.5 }); g.fx('stars', { actor: t, dur: 2.5 });
    if (t.team === 'foe') {
      g.stats.kos++; g.score(F?.boss ? 1000 : 100, 'ko');
      if (src === g.player && !o.remote) { g.hitstop(P.koStopSec); this.bark('ko'); }
      const left = this.foes.length;
      if (this.fight && !left && !this.fight.spec.external && this.fight.wave >= this.fight.waves - 1 && !g.quick) { g.slowmo(P.finalSlow, P.finalSlowSec, true); g.shake(0.4); }
      if (!F?.def.actor && !F?.boss && g.player && (g.rand() < P.dropChance * (g.player.hp < g.player.maxHp * 0.5 ? 2.5 : 1))) this.snack(t.pos);
      this.bodies.push(t);
      while (this.bodies.length > P.maxBodies) { const b = this.bodies.shift(); if (!b.gone && !b.alive && !b.f?.def.actor && !this.fight?.spec.keep) { g.fx('poof', { pos: b.chest, scale: 0.6 }); b.remove(); } }
    }
  },
  snack(p) { this.g.coins([[p[0], p[1], p[2]]], { kind: 'apple', onGet: g => { this.heal(P.dropHeal); g.fx('hearts', { actor: g.player, scale: 0.6 }); g.sound('munch', { vol: 0.6 }); } }); },
  lossKey() { return `${this.g.chapter?.id}/${this.g.index}`; },
  revive(a, frac = 1) {
    a.alive = true; a.hp = a.maxHp * frac; a.stopMove(); a.emote('neutral'); a.roll = 0;
    if (a === this.g.player) { a.idle(this.fight ? 'fight_idle' : 'idle'); if (a.f) a.f.inv = 1.5; this.stun = 0; this.strike = null; }
    else { a.idle('fight_idle'); if (a.f) Object.assign(a.f, { stun: 0, down: 0, wind: 0, kv: [0, 0], thrown: null, koT: 0 }); if (a.mode === 'fixed' && a.f?.kind && !a.mount) a.mode = 'ground'; }
  },
  heal(n = 1e9) { const p = this.g.player; if (p?.alive) p.hp = Math.min(p.maxHp, p.hp + n); },

  // ------------------------------------------------------------ foes
  addFighter(d, i = 0) {
    const g = this.g, type = d.type || 'guard'; if (!FOES.includes(type)) g.warn(`unknown foe ${type}`);
    const K = FOE[type] || FOE.guard, ally = type.startsWith('ally') || d.team === 'hero';
    const a = d.actor ? g.actor(d.actor) : g.spawn(d.id || `${type}${this.wave}_${i}`, d.char || K.ref, d.at || [0, 0, 0], { name: d.name || (d.char ? undefined : K.name), ...(d.spawn || {}) });
    if (!a) { g.warn(`unknown fighter ${d.actor}`); return null; }
    const style = ally ? ALLY_STYLE[a.char] : null;
    a.team = d.team || (type.startsWith('ally') ? 'hero' : type === 'bystander' ? 'none' : 'foe');
    a.type = type; a.hp = a.maxHp = d.hp || K.hp; a.hpFloor = (d.floor || 0) * a.maxHp; a.alive = true; a.leader = null; a.halt();
    if (a.mode === 'fixed' && !a.mount) a.mode = 'ground';
    const atks = d.attacks || (style ? [style.atk] : K.atks.length ? K.atks : ['swat']);
    const ranged = d.ranged ?? atks.every(k => ATTACKS[k]?.shape === 'shot');
    a.f = { t: 0.8 + g.rand() * 1.4, def: d, kind: K, atks: d.ranged && !atks.some(k => ATTACKS[k]?.shape === 'shot') ? ['arrow'] : atks, style, ranged, wind: 0, inv: 0, stun: 0, down: 0, rec: 0, stagger: 0, guardT: 0,
      kv: [0, 0], boss: !!d.boss || (K.ai === 'boss' && type !== 'captain'), phase: 0, side: i % 2 ? 1 : -1, seen: 0, n: 0, slot: i, passive: !!d.passive, home: [...a.pos], first: true, route: null, repath: 0 };
    const w = d.weapon !== undefined ? d.weapon : a.held.hand_r || style?.weapon || (d.actor && ally ? null : K.weapon); if (w) a.hold(w);
    if (K.hover && !d.puppet && d.hover !== false) { a.mode = 'fly'; a.f.hover = K.hover; }
    if (a.team !== 'none') { a.idle(a.f.hover ? 'hover' : BLADES.test(w || '') ? 'fence_idle' : 'fight_idle'); if (!ally) a.emote('angry', 0.7); }
    a.driver = d.puppet ? (typeof d.puppet === 'function' ? d.puppet : () => true) : (b, dt) => this.think(b, dt);
    if (!this.fighters.includes(a)) this.fighters.push(a);
    if (this.fight && a.team === 'foe' && !this.spawning && !this.fight.list.includes(a)) this.fight.list.push(a);
    if (d.boss) g.ui.boss = { name: d.name || a.name, actor: a };
    g.emitEvent('fighter', { actor: a }); return a;
  },
  cancelAttack(a) { if (!a?.f) return; const F = a.f; F.wind = 0; F.act = null; F.tele = null; F.again = 0; if (F.atk?.aim && a.pose === F.atk.aim) a.idle('fight_idle'); F.atk = null; },
  phaseCheck(a) {
    const F = a.f, K = F.kind; if (!K.phases) return;
    const span = a.maxHp - (a.hpFloor || 0), u = (a.hp - (a.hpFloor || 0)) / Math.max(1, span), ph = P.bossPhaseAt.filter(x => u <= x).length;
    if (ph > F.phase) {
      F.phase = ph; F.atks = K.phases[ph]; F.shift = true; this.g.emitEvent('phase', { actor: a, phase: ph }); F.def.onPhase?.(this.g, a, ph);
    }
  },
  // Who this foe goes after.
  quarry(a) {
    const g = this.g, p = g.player;
    if (a.f.def.target) { const t = g.actor(a.f.def.target); if (t?.alive) return t; }
    if (a.team !== 'foe') return this.nearest(a, 30);
    if (a.f.boss || !p) return p?.alive ? p : this.nearest(a);
    // Every third foe pesters an ally, if there is one.
    if (a.f.slot % 3 === 2 || !p.alive) { const al = this.fighters.filter(f => f.alive && !f.gone && f.team === 'hero' && f !== p); if (al.length) return al[a.f.slot % al.length]; }
    return p.alive ? p : null;
  },
  tokens(a, t) {
    const g = this.g; if (t !== g.player) return true;
    const shot = a.f.ranged; let n = 0;
    for (const f of this.fighters) if (f !== a && f.alive && f.f?.tgt === t && (f.f.wind > 0 || f.f.act) && !!f.f.ranged === shot) n++;
    let max = (shot ? P.maxShooters : P.maxAttackers)[g.difficulty]; if (!shot && t.hp < t.maxHp * 0.3 && max > 1) max--;
    return a.f.boss || n < max;
  },
  inView(a) { const c = this.g.cam, f = c.forward, d = sub(a.pos, c.pos), l = Math.hypot(d[0], d[2]) || 1; return (f[0] * d[0] + f[2] * d[2]) / l > 0.45; },

  think(a, dt) {
    const g = this.g, F = a.f; if (!F) return false;
    if (F.held) return true;
    if (F.thrown) return this.thrown(a, dt);
    // knockback
    const kv = Math.hypot(F.kv[0], F.kv[1]);
    if (kv > 0.05) { this.stepBody(a, F.kv[0] * dt, F.kv[1] * dt); const e = Math.exp(-P.knockDecay * (a.grounded ? 1 : 0.25) * dt); F.kv[0] *= e; F.kv[1] *= e; }
    if (!a.alive) { F.koT += dt; if (a.mode === 'ground') a.settle(dt); return true; }
    if (a.trip) return false;
    F.inv -= dt; F.guardT -= dt; F.steady = (F.steady || 0) - dt; F.smitten = (F.smitten || 0) - dt;
    if ((F.calm -= dt) <= 0) F.pressure = 0;
    if (g.cine || F.passive || a.team === 'none' || g.state !== 'play') { a.speed = 0; if (F.wind > 0 || F.act) this.cancelAttack(a); if (a.mode === 'ground') a.settle(dt); return true; }
    if (a.mode === 'ground') a.settle(dt);
    else if (F.hover) { const gy = g.world.ground(a.pos[0], a.pos[1] + 1, a.pos[2])?.y ?? 0; a.pos[1] = damp(a.pos[1], gy + (F.stun > 0 ? 0.1 : F.hover + Math.sin(g.time * 2) * 0.15), 4, dt); }
    if (F.down > 0) { a.speed = 0; F.down -= dt; if (F.down <= 0.45 && !F.rising) { F.rising = true; a.play('get_up', { dur: 0.5 }); } if (F.down <= 0) { F.rising = false; F.t = Math.max(F.t, 0.6); } return true; }
    if (F.stun > 0) { a.speed = 0; F.stun -= dt; if (F.stun <= 0) this.undaze(a); return true; }
    if (F.stagger > 0 || F.pose0) this.undaze(a);
    if (F.shift && !F.act) { // a boss gathers itself for the next phase
      F.shift = false; this.cancelAttack(a); F.rec = 1.2; F.inv = 1; a.play(F.kind.taunt || 'taunt', { dur: 1.2 }); g.fx('shockwave', { pos: a.pos, radius: 5, color: '#ff6040' }); g.sound('sting', { vol: 0.5 }); g.shake(0.3);
      const p = g.body(); if (p && flatDist(p.pos, a.pos) < 5) { const d = norm([p.pos[0] - a.pos[0], 0, p.pos[2] - a.pos[2]]); this.m.vx = d[0] * 12; this.m.vz = d[2] * 12; this.stun = 0.3; }
      return true;
    }
    const t = (F.tgt && F.tgt.alive && !F.tgt.gone && (F.wind > 0 || F.act)) ? F.tgt : (F.tgt = this.quarry(a));
    if (!t) { a.speed = 0; if (a.team === 'hero' && g.player && flatDist(a.pos, g.player.pos) > 4) this.walk(a, g.player.pos, P.foeMps * 1.3, dt); return true; }
    const tb = t === g.player ? g.body() : t, d = flatDist(a.pos, tb.pos), K = F.kind, k = reachK(a);
    F.seen = this.inView(a) ? F.seen + dt : 0;

    if (F.act) return this.perform(a, tb, dt);
    if (F.wind > 0) {
      a.speed = 0; F.wind -= dt; const A = F.atk;
      if (F.wind > F.windMax * 0.35) { a.yaw = dampAngle(a.yaw, yawTo(a.pos, tb.pos), 10, dt); this.mark(a, tb); }
      if (F.tele) F.tele.u = 1 - F.wind / F.windMax;
      if (F.wind <= 0) { F.wind = 0; this.unleash(a, t, tb, A); }
      return true;
    }
    if (F.rec > 0) { F.rec -= dt; a.speed = 0; return true; }

    // choose an attack
    F.t -= dt * (F.boss ? 1 + F.phase * 0.25 : 1);
    const sp = (F.def.speed || P.foeMps * K.speed) * Math.max(0.8, a.k) * (a.team === 'hero' ? 1.5 : 1);
    if (F.t <= 0 && this.tokens(a, t) && (t !== g.player || F.seen > P.offscreenGraceSec || F.boss || d < 3 || F.t < -3)) {
      const opts = F.atks.map(n => [n, ATTACKS[n]]).filter(([, A]) => A && d - tb.radius - a.radius <= A.range * k && d >= (A.min || 0) * k);
      if (opts.length) {
        let [name, A] = F.boss ? opts[F.n++ % opts.length] : g.rand.pick(opts);
        if (A.shape === 'shot' && !g.world.sees(a.chest, tb.chest)) { F.t = 0.4; }
        else { this.windup(a, t, tb, name, A); return true; }
      }
    }
    // witches and the Godmother slip away when crowded
    if (K.blink && d < 3.5 && (F.blinkT = (F.blinkT || 0) - dt) <= 0 && g.rand() < 0.05) {
      F.blinkT = 4; const an = g.rand() * 6.28, to = [tb.pos[0] + Math.sin(an) * 8, tb.pos[1], tb.pos[2] + Math.cos(an) * 8];
      if (g.world.walkable(tb.pos, to, 0.4)) { g.fx('poof', { pos: a.chest, color: '#d890ff' }); g.sound('poof', { at: a }); a.pos = [to[0], a.pos[1], to[2]]; a.warped++; g.fx('poof', { pos: a.chest, color: '#d890ff' }); F.t = 0.5; return true; }
    }
    // footwork
    const melee = ATTACKS[F.atks[0]], want = K.keep ? K.keep * k : a.radius + tb.radius + Math.min(melee.reach, 2.4) * k * 0.55;
    const ready = F.t <= 0.3 && this.tokens(a, t);
    let goal = null, v = sp;
    if (K.keep && F.ranged) {
      if (d > want + 4) goal = tb.pos; else if (d < want - 4) { goal = along(a.pos, norm([a.pos[0] - tb.pos[0], 0, a.pos[2] - tb.pos[2]]), 3); v = sp * 0.8; }
      else if (F.boss) { goal = offset(a.pos, yawTo(a.pos, tb.pos), 2 * F.side, 0, 0); v = sp * 0.6; if (g.rand() < dt * 0.4) F.side *= -1; }
    } else if (ready || a.team === 'hero' || F.boss) { if (d > want) goal = tb.pos; }
    else {
      const ring = Math.max(want + 1, P.foeCircleM * k + tb.radius);
      if (d > ring + 2.5) goal = tb.pos;
      else { const an = yawTo(tb.pos, a.pos) + F.side * 0.5; goal = [tb.pos[0] + Math.sin(an) * ring, a.pos[1], tb.pos[2] + Math.cos(an) * ring]; v = sp * 0.45; if (g.rand() < dt * 0.3) F.side *= -1;
        if (g.rand() < dt * 0.12 && !a.move && a.rig === 'biped') a.play('taunt', { dur: 1.2 }); }
    }
    if (goal) this.walk(a, goal, v, dt, d < 8 ? tb : null); else { a.speed = 0; a.yaw = dampAngle(a.yaw, yawTo(a.pos, tb.pos), 10, dt); }
    return true;
  },
  stepBody(a, dx, dz) {
    const g = this.g, st = Math.max(0.45, stepOf(a)), x = a.pos[0] + dx, z = a.pos[2] + dz;
    if (a.mode === 'ground' && a.grounded) { const gr = g.world.ground(x, a.pos[1], z, st); if (!gr || gr.y < a.pos[1] - 2.5) return true; } // never off a cliff
    a.pos[0] = x; a.pos[2] = z; const hit = g.world.push(a.pos, a.radius, a.height, st);
    const B = g.world.bounds; a.pos[0] = clamp(a.pos[0], B[0], B[3]); a.pos[2] = clamp(a.pos[2], B[2], B[5]);
    return !!hit;
  },
  walk(a, goal, v, dt, face) {
    const g = this.g, F = a.f; let to = goal;
    F.repath -= dt;
    if (F.repath <= 0) { F.repath = 0.7 + g.rand() * 0.4; F.route = flatDist(a.pos, goal) > 3 && a.mode === 'ground' && !g.world.walkable(a.pos, goal, Math.min(a.radius, 0.5)) ? g.world.path(a.pos, goal, Math.min(a.radius, 0.6)) : null; }
    if (F.route?.length) { if (flatDist(a.pos, F.route[0]) < 0.6 && F.route.length > 1) F.route.shift(); if (F.route.length > 1 || flatDist(F.route[0], goal) < 4) to = F.route[0]; }
    const dx = to[0] - a.pos[0], dz = to[2] - a.pos[2], l = Math.hypot(dx, dz);
    if (l < 0.05) { a.speed = 0; return; }
    let mx = (dx / l) * v, mz = (dz / l) * v;
    for (const o of this.fighters) if (o !== a && o.alive && !o.gone) { const e = flatDist(a.pos, o.pos), m = (a.radius + o.radius) * 1.25; if (e < m && e > 1e-3) { mx += ((a.pos[0] - o.pos[0]) / e) * (m - e) * 6; mz += ((a.pos[2] - o.pos[2]) / e) * (m - e) * 6; } }
    a.speed = damp(a.speed, v, 10, dt); a.dir = [dx / l, 0, dz / l];
    this.stepBody(a, mx * dt, mz * dt);
    a.yaw = dampAngle(a.yaw, face ? yawTo(a.pos, face.pos) : Math.atan2(dx, dz), 10, dt);
  },

  windup(a, t, tb, name, A, quick) {
    const g = this.g, F = a.f;
    F.atk = A; F.atkName = name; F.tgt = t;
    F.windMax = F.wind = (quick ? 0.28 : Math.max(0.4, A.wind * P.windupMul[g.difficulty] * (F.boss ? 1 - F.phase * 0.1 : 1))) * (a.team === 'hero' ? 0.6 : 1);
    if (!quick) F.again = A.again || 0;
    if (A.aim) a.idle(A.aim); else a.play(A.heavy ? 'windup_heavy' : 'windup', { dur: F.wind, hold: true });
    this.mark(a, tb, true);
    if (a.team === 'foe' && t === g.player) { g.emitEvent('windup', { actor: a, attack: name, heavy: !!A.heavy }); if (A.heavy) g.sound(A.shape === 'zone' && !A.leap ? 'wand' : 'sword_draw', { at: a, vol: 0.5 }); }
  },
  mark(a, tb, first) {
    const F = a.f, A = F.atk, k = reachK(a), show = a.team === 'foe';
    const gy = p => [p[0], this.g.world.ground(p[0], p[1] + 1, p[2])?.y ?? p[1], p[2]];
    let T;
    if (A.shape === 'arc') T = { shape: 'arc', pos: gy(a.pos), yaw: a.yaw, r: a.radius + A.reach * k + 0.3, arc: A.arc };
    else if (A.shape === 'line') T = { shape: 'line', pos: gy(a.pos), yaw: a.yaw, len: (A.dash ? clamp(flatDist(a.pos, tb.pos) + 2 * k, 3 * k, A.reach * k) : A.reach * k) + a.radius, w: A.width * k };
    else if (A.shape === 'ring') T = { shape: 'ring', pos: gy(a.at(0, 0, (A.ahead || 0) * k)), r: A.r * k };
    else if (A.shape === 'zone') {
      const c = gy(tb.pos), pts = [c];
      if (A.n) { if (first || !F.zones) F.zones = Array.from({ length: A.n - 1 + (F.phase > 1 ? 1 : 0) }, (_, i) => { const an = i * 2.4 + F.n; return [Math.sin(an) * 3.6, 0, Math.cos(an) * 3.6]; }); for (const z of F.zones) pts.push(gy([c[0] + z[0], c[1], c[2] + z[2]])); }
      T = { shape: 'ring', pos: c, r: A.r * k, more: pts.slice(1) };
    } else T = { shape: 'aim', pos: a.chest, to: tb.chest };
    T.u = F.tele?.u || 0; T.heavy = !!A.heavy; T.color = A.color; F.zone = T; F.tele = show ? T : null;
  },
  hits(T, b) {
    const r = b.radius * 0.7, d = flatDist(T.pos, b.pos);
    if (Math.abs(b.pos[1] - T.pos[1]) > 3 * Math.max(1, b.k)) return false;
    if (T.shape === 'ring') return d < T.r + r || !!T.more?.some(p => flatDist(p, b.pos) < T.r + r);
    if (T.shape === 'arc') return d < T.r + r && (d < 0.8 || Math.abs(angle(yawTo(T.pos, b.pos) - T.yaw)) < T.arc);
    if (T.shape === 'line') { const f = fwd(T.yaw), x = b.pos[0] - T.pos[0], z = b.pos[2] - T.pos[2], u = x * f[0] + z * f[2], s = Math.abs(x * f[2] - z * f[0]); return u > -0.5 && u < T.len + r && s < T.w / 2 + r; }
    return false;
  },
  hurt(a, A, T, done) {
    for (const v of this.foesOf(a)) {
      if (done?.has(v)) continue; const b = v === this.g.player ? this.g.body() : v;
      if (this.hits(T, b)) { done?.add(v); this.damage(v, (a.f.def.dmg || a.f.style?.dmg || A.dmg) * (a.f.def.dmgMul || 1), a, { heavy: !!A.heavy, from: a.pos, snd: A.heavy ? 'punch_heavy' : BLADES.test(a.held.hand_r || '') ? 'sword_stab' : 'punch' }); }
    }
  },
  unleash(a, t, tb, A) {
    const g = this.g, F = a.f, T = F.zone, k = reachK(a); F.tele = null;
    const mv = F.style?.move || A.move; if (A.aim) a.idle('fight_idle');
    a.play(mv, { dur: A.heavy ? 0.6 : 0.4, from: 0.1, hitAt: A.dash ? undefined : 0.1 / (g.moveInfo(mv).dur || 0.5) + 0.12 });
    const dmg = (F.def.dmg || F.style?.dmg || A.dmg) * (F.def.dmgMul || 1);
    if (A.shape === 'shot') {
      const n = (A.n || 1) + (A.n && F.phase > 1 ? 2 : 0), from = a.at(0, a.height * 0.65, a.radius + 0.2);
      let to = tb.chest; if (F.first && t === g.player && !F.boss) to = offset(to, yawTo(from, to), 1.6, 0.3, 0); // the first shot misses
      F.first = false;
      for (let i = 0; i < n; i++) {
        const an = (i - (n - 1) / 2) * (A.spread || 0), dx = to[0] - from[0], dz = to[2] - from[2], c = Math.cos(an), s = Math.sin(an);
        this.shoot(from, [from[0] + dx * c + dz * s, to[1], from[2] - dx * s + dz * c], { src: a, dmg, kind: A.shot, color: A.color, speed: P.shotMps * (g.difficulty ? 1 : 0.75), hostile: a.team === 'foe', arc: A.shot === 'pie' ? 2 : 0 });
      }
      g.sound(A.shot === 'arrow' ? 'crossbow' : A.shot === 'pie' ? 'whoosh' : 'wand', { at: a, vol: 0.7 });
      return this.recover(a);
    }
    if (A.dash) { F.act = { kind: 'dash', t: 0, dur: 0.35, dir: fwd(T.yaw), sp: (T.len / 0.35), done: new Set(), A }; g.sound('whoosh_heavy', { at: a }); return; }
    if (A.leap) { F.act = { kind: 'leap', t: 0, dur: 0.5, from: [...a.pos], to: [...T.pos], A, T }; a.play(mv, { dur: 0.6 }); g.sound('whoosh', { at: a }); return; }
    if (A.shape === 'zone') { for (const p of [T.pos, ...(T.more || [])]) g.fx(A.fx || 'explosion', { pos: p, radius: T.r, scale: 1 }); g.sound('zap', { pos: T.pos }); g.shake(0.25); }
    else if (A.shape === 'ring') { g.fx(A.fx || 'shockwave', { pos: T.pos, radius: T.r }); g.fx('dust', { pos: T.pos, scale: 1.4 * k }); g.sound(A.fx ? 'magic' : 'thud', { pos: T.pos }); g.shake(0.3); }
    else {
      g.sound(BLADES.test(a.held.hand_r || '') ? 'sword_swing' : 'whoosh', { at: a, vol: 0.6 });
      if (A.shape === 'arc') { const d = fwd(T.yaw), st = clamp(gap(a, tb) - 0.3, 0, 0.8 * k); this.stepBody(a, d[0] * st, d[2] * st); T.pos = [a.pos[0], T.pos[1], a.pos[2]]; }
    }
    this.hurt(a, A, T);
    if (F.again > 0 && t.alive) { F.again--; const left = F.again; F.act = { kind: 'again', t: 0, dur: 0.18, A, left }; return; }
    this.recover(a);
  },
  perform(a, tb, dt) {
    const g = this.g, F = a.f, X = F.act; X.t += dt;
    if (X.kind === 'dash') {
      a.speed = X.sp; const hit = this.stepBody(a, X.dir[0] * X.sp * dt, X.dir[2] * X.sp * dt);
      this.hurt(a, X.A, { shape: 'ring', pos: a.pos, r: a.radius + X.A.width * 0.6 * reachK(a) }, X.done);
      if (hit && X.t > 0.05) { g.fx('impact', { pos: a.chest }); g.sound('thud', { at: a }); F.act = null; a.speed = 0; this.daze(a, 1.5); return true; }
    } else if (X.kind === 'leap') {
      const u = clamp(X.t / X.dur); a.pos = mix(X.from, X.to, u); a.pos[1] += Math.sin(u * Math.PI) * 1.8 * reachK(a);
      if (u >= 1) { a.pos = [...X.to]; g.world.push(a.pos, a.radius, a.height); this.hurt(a, X.A, X.T); g.fx('dust', { pos: a.pos }); g.sound('thud', { at: a, vol: 0.7 }); }
    } else if (X.kind === 'again' && X.t >= X.dur) { F.act = null; if (F.tgt?.alive) { this.windup(a, F.tgt, tb, F.atkName, X.A, true); F.again = X.left; } return true; }
    if (X.t >= X.dur) { F.act = null; a.speed = 0; this.recover(a); }
    return true;
  },
  recover(a) {
    const g = this.g, F = a.f; F.rec = P.foeRecoverSec * (F.atk?.heavy ? 1.5 : 1) * (F.boss ? 0.8 : 1); F.atk = null;
    F.t = a.team === 'hero' ? g.rand.range(...P.allyGapSec) : g.rand.range(...P.foeGapSec) * P.foeGapMul[g.difficulty] * (F.boss ? 0.55 : F.kind.ai === 'swarm' ? 0.8 : 1);
    if (F.boss && F.kind.taunt && g.rand() < 0.2) { F.rec = 1.4; a.play(F.kind.taunt, { dur: 1.4 }); }
  },
  thrown(a, dt) {
    const g = this.g, F = a.f, T = F.thrown; T.t += dt;
    T.vy -= 20 * dt; a.pos[0] += T.vx * dt; a.pos[1] += T.vy * dt; a.pos[2] += T.vz * dt; a.roll += dt * 10;
    const wall = g.world.push(a.pos, a.radius, a.height * 0.6);
    for (const o of this.foesOf(g.player)) if (o !== a && !T.hit.has(o) && flatDist(o.pos, a.pos) < o.radius + a.radius + 0.4) { T.hit.add(o); this.damage(o, P.throwDmg * 0.8, g.player, { heavy: true, down: true, knock: 10, special: true, from: a.pos }); T.vx *= 0.5; T.vz *= 0.5; }
    this.smashNear(a.pos, 0.8, norm([T.vx, 0, T.vz]));
    const gr = g.world.ground(a.pos[0], a.pos[1], a.pos[2], 0.6);
    if (wall || (gr && a.pos[1] <= gr.y) || T.t > 2.5) {
      F.thrown = null; a.roll = 0; a.mode = 'ground'; if (gr) a.pos[1] = Math.max(a.pos[1], gr.y); a.grounded = false; a.vel[1] = 0;
      g.fx('dust', { pos: a.pos, scale: 1.3 }); g.sound('thud', { at: a }); g.shake(0.3);
      if (a.alive) { this.damage(a, P.throwDmg, g.player, { heavy: true, down: true, knock: 2, special: true, snd: 'body_fall' }); if (a.alive) { F.down = P.foeDownSec; a.play('knockdown', { dur: 0.5 }); } }
    }
    return true;
  },

  // Projectile: { kind: 'arrow'|'bolt'|'star'|'fireball'|'food'|'pie'|'rock', speed, dmg, src, hostile, arc, color, onHit }
  shoot(from, to, o = {}) {
    const s = { kind: 'arrow', speed: 25, dmg: 8, hostile: true, ...o, pos: [...from], from: [...from], to: [...to], t: 0 };
    const d = dist(from, to), T = Math.max(0.05, d / s.speed);
    s.vel = along([0, 0, 0], norm(sub(to, from)), s.speed); s.life = o.life || T + (o.arc ? 0 : 0.6); s.grav = 0;
    if (o.arc) { s.grav = (8 * o.arc) / (T * T); s.vel[1] += (s.grav * T) / 2; }
    this.shots.push(s); this.g.emitEvent('shot', { shot: s }); return s;
  },
  stepShots(dt) {
    const g = this.g, p = g.player; if (!this.shots.length) return;
    for (const s of this.shots) {
      s.t += dt; if (s.t >= s.life) { if (s.grav || s.ghost) this.burst(s); continue; }
      if (s.ghost) { s.vel[1] -= s.grav * dt; s.pos = along(s.pos, s.vel, dt); continue; }
      if (s.home?.alive) s.vel = along([0, 0, 0], norm(sub(s.home.chest, s.pos)), Math.hypot(...s.vel));
      s.vel[1] -= s.grav * dt; const prev = s.pos; s.pos = along(s.pos, s.vel, dt);
      for (const f of this.fighters.length ? this.fighters : p ? [p] : []) {
        if (!f.alive || f === s.src || f.gone || !(s.hostile ? f.team === 'hero' : f.team === 'foe')) continue;
        const b = f === p ? g.body() : f, r = b.radius * (f === p ? 0.8 : 1.2) + 0.25;
        if (flatDist(b.pos, s.pos) < r && s.pos[1] > b.pos[1] - 0.2 && s.pos[1] < b.pos[1] + b.height + 0.2) {
          if (!s.harmless) this.damage(f, s.dmg, s.src, { from: prev, heavy: !s.hostile || s.kind === 'fireball' || s.kind === 'rock', special: !s.hostile, down: !s.hostile });
          s.onHit?.(f, s); this.burst(s); s.t = 1e9; break;
        }
      }
      if (s.t < s.life && !s.ghost) { const seg = sub(s.pos, prev), l = Math.hypot(...seg); if (l > 1e-4 && g.world.ray(prev, seg.map(v => v / l), l)) { this.burst(s); s.onHit?.(null, s); s.t = 1e9; } }
    }
    this.shots = this.shots.filter(s => s.t < s.life);
  },
  burst(s) {
    const g = this.g, fx = { arrow: 'arrow_hit', bolt: 'magic_burst', star: 'magic_burst', fireball: 'explosion', food: 'food_splat', pie: 'food_splat', rock: 'debris', milk: 'milk_splash' }[s.kind] || 'impact';
    g.fx(fx, { pos: s.pos, color: s.color, scale: 0.6 }); g.sound({ arrow: 'arrow_hit', fireball: 'explosion', food: 'splat', pie: 'splat', rock: 'impact_stone', milk: 'splash' }[s.kind] || 'zap', { pos: s.pos, vol: 0.5 });
  },

  // ------------------------------------------------------------ the fight
  brawl(spec) {
    const g = this.g, p = g.player;
    if (!p) throw new Error('g.brawl needs a hero');
    const before = { kit: g.kitName, set: [...g.kit], opts: this.heroOpts };
    if (spec.kit) g.abilities(spec.kit, { ...this.heroOpts, hp: spec.hp || p.maxHp });
    else if (!g.can('brawl')) g.abilities(KITS[g.defaultKit()] ? 'auto' : 'hero', { ...this.heroOpts, hp: spec.hp || p.maxHp });
    else if (spec.hp) p.hp = p.maxHp = spec.hp;
    if (spec.weapon) p.hold(spec.weapon);
    if (!this.fighters.includes(p)) this.fighters.push(p);
    if (p.pose === 'idle' && !p.mount) p.idle('fight_idle');
    g.setControl('free');
    const waves = spec.waves || [{ foes: spec.foes || [] }];
    const F = this.fight = { spec, wave: -1, waves: waves.length, t: 0, wt: 0, list: [], gapT: 0, over: false };
    // Quietly ease off after repeated losses.
    this.ease = Math.max(0.6, 1 - 0.15 * (this.losses[this.lossKey()] || 0));
    this.specialCool = Math.min(this.specialCool, 2); this.lastHit = g.clock; this.combo = 0;
    if (spec.text) g.goal(spec.text); if (spec.music) g.music(spec.music, { level: 1 }); else if (g.musicId !== 'none') g.intensity(Math.max(g.musicLevel, 0.85));
    (spec.allies || []).forEach((d, i) => this.addFighter(typeof d === 'string' || d.uid ? { type: 'ally', actor: d } : { type: 'ally', ...d }, 100 + i));
    const next = () => {
      F.wave++; F.wt = 0; this.wave++; const w = waves[F.wave]; let n = 0;
      this.spawning = true;
      F.list = (w.foes || []).flatMap(f => Array.from({ length: f.n || 1 }, (_, k) => {
        const many = Array.isArray(f.at) && typeof f.at[0] !== 'number'; let at = many ? f.at[k % f.at.length] : f.at;
        if (at != null && (f.n || 1) > (many ? f.at.length : 1) && k >= (many ? f.at.length : 1)) { const c = g.locate(at).pos, an = k * 2.4; at = [c[0] + Math.sin(an) * 1.5, c[1], c[2] + Math.cos(an) * 1.5]; g.world.push(at, 0.4, 1.8); }
        return this.addFighter({ ...f, at, id: f.n > 1 ? undefined : f.id }, n++);
      })).filter(Boolean);
      this.spawning = false;
      if (w.text) g.goal(w.text); w.start?.(g, F); g.emitEvent('wave', { index: F.wave });
      if (F.wave > 0) g.sound('horn', { vol: 0.4 });
    };
    next(); this.bark('start');
    if (!this.taught && !g.auto && g.opts.hints !== false && !g.ui.hint && F.list.length) { this.taught = true; g.hint(`{act} attack · {dodge} dodge${g.can('special') ? ` · {special} ${this.kitOf().label.toLowerCase()}` : ''}`, 5); }
    return g.task((dt, rdt) => {
      F.t += dt; F.wt += dt; const w = waves[F.wave];
      const alive = F.list.filter(f => f.alive && f.team === 'foe' && !f.gone);
      spec.update?.(g, F, dt); w.update?.(g, F, dt);
      if (this.fight !== F) return false;
      if (g.quick && !spec.external && F.wt > 1.5) for (const f of alive) { if (spec.until || w.until) f.hp = Math.min(f.hp, Math.max(1, f.hpFloor || 0)); else this.knockOut(f, p); }
      if (g.auto && !g.quick && !spec.external) this.assist(alive, rdt, !!(spec.until || w.until));
      if (spec.until?.(g, F) || (spec.survive && F.t >= (g.quick ? 2 : spec.survive))) return { value: 'won' };
      if (spec.survive) g.meter(spec.label || 'Hold out', F.t / spec.survive);
      if (F.gapT > 0) { if ((F.gapT -= dt) <= 0) next(); return false; }
      const cleared = w.until ? w.until(g, F) : !spec.until && !spec.survive && !spec.external && !alive.length;
      if (cleared) {
        w.end?.(g, F);
        if (F.wave + 1 < waves.length) { this.heal(p.maxHp * 0.25); if (g.quick || spec.gap === 0) next(); else F.gapT = spec.gap ?? P.waveGapSec; }
        else return { value: 'won' };
      }
      return false;
    }, { kind: 'brawl', bot: (i, t) => this.bot(i, t), end: () => this.endFight(F, before) });
  },
  // Keeps automated runs moving if a foe is out of reach.
  assist(alive, rdt, scripted) {
    const g = this.g, F = this.fight;
    if ((g.clock - this.lastHit > P.botAssistSec && F.wt > P.botAssistSec) || F.wt > 100) {
      if ((F.aidT = (F.aidT || 0) - rdt) > 0) return; F.aidT = 1;
      for (const f of alive) { if (f.f) { f.f.inv = 0; f.f.hidden = false; } f.invulnerable = false; this.damage(f, f.maxHp * 0.34, g.player, { remote: true, quiet: true, assist: true }); }
    }
  },
  endFight(F, before) {
    const g = this.g, p = g.player, spec = F.spec;
    this.drop(); this.fight = null; this.strike = null; this.queued = null; this.shots = []; this.combo = 0; this.stun = 0; this.ease = 1; this.target = null;
    g.ui.boss = null; if (spec.text || spec.waves) g.ui.goal = ''; if (spec.survive) g.meter(null);
    for (const f of this.fighters) {
      if (f === p || f.gone || !f.f?.kind) continue;
      const own = !!f.f.def.actor; this.cancelAttack(f); f.effect('flash', 0); f.effect('dizzy', 0); f.roll = 0;
      if (f.team === 'foe' && !spec.keep && !(own && f.alive)) { if (f.alive && !g.quick) g.fx('poof', { pos: f.chest, scale: 0.7 }); f.remove(); continue; }
      f.driver = null; f.speed = 0; if (f.mode === 'fixed' && !f.mount) f.mode = 'ground';
      if (f.alive) { f.stopMove(); f.idle('idle'); f.emote('neutral'); if (f.team !== 'hero') f.team = 'none'; }
      f.f = null;
    }
    this.fighters = []; this.bodies = [];
    if (p) {
      if (!p.alive) this.revive(p, 0.5);
      p.effect('bigeyes', 0); p.effect('flash', 0); if (p.pose === 'fight_idle') p.idle('idle');
      if (this.armed && spec.restore) p.hold(null);
      if (spec.restore && !before.set.includes('brawl')) { const hp = p.maxHp; g.abilities(before.kit === 'custom' ? before.set : before.kit, { ...before.opts, hp }); if (before.kit !== 'custom') g.kit = new Set(before.set); }
    }
    this.armed = false;
  },

  bot(i, t) {
    const g = this.g, p = g.player; if (!p?.alive) return; const b = g.body();
    if (this.held) { if (this.heldT > 0.4) i.tap('act'); return; }
    const f = this.nearest(p); if (!f) return;
    const d = flatDist(b.pos, f.pos) || 1, k = reachK(b);
    g.cam.yaw = dampAngle(g.cam.yaw, yawTo(b.pos, f.pos), 4, g.rdt);
    const threat = this.fighters.find(o => o.alive && o.f?.wind > 0 && o.f.wind < 0.2 && o.f.tgt === p && o.f.atk?.heavy);
    if (threat && this.m.dashCool <= 0 && g.can('dodge')) { g.steerTo(-(f.pos[2] - b.pos[2]) / d, (f.pos[0] - b.pos[0]) / d); i.tap('dodge'); return; }
    const reach = 1.1 * k;
    if (gap(b, f) > reach) {
      if (d > 6 && t) { const keep = i.down.sprint; g.botWalk(f, t); i.down.sprint = keep; if (t.stuck > 2.5) { b.place(along(f.pos, norm([b.pos[0] - f.pos[0], 0, b.pos[2] - f.pos[2]]), 2)); t.stuck = 0; } }
      else g.steerTo((f.pos[0] - b.pos[0]) / d, (f.pos[2] - b.pos[2]) / d);
    }
    const beat = Math.floor(g.clock * 8); if (beat === this.beat) return; this.beat = beat;
    if (gap(b, f) < 3.5 * k) i.tap(this.specialCool <= 0 && g.can('special') && this.combo > 2 ? 'special' : 'act');
  },
};
