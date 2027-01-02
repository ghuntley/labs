// Player movement and slapstick brawling. Pure simulation.
import { TUNE } from '../engine/tune.js';
import { BRAWL as B, MOVES, FOE } from './tune.js';
import { makeGames } from './games.js';
import { clamp, flat, dist, heading, turn, toward, follow, followAngle, ahead, angle, sub, unit, along } from '../engine/math.js';

export const create = g => new Play(g);
const styleOf = (a, kit) => MOVES[kit] || (/^(villager|villagerf|hood|merryman|guard|knight|captain|farquaad|gingy|pinocchio|pig|dwarf|wolf|crier|geppetto|oldwoman)$/.test(a.who) ? MOVES.folk : null) || (a.who === 'donkey' ? MOVES.hooves : a.who === 'fiona' && !a.costume.startsWith('ogre') ? MOVES.kungfu : a.who === 'shrek' || a.who === 'fiona' ? MOVES.ogre : MOVES.kungfu);
const defaultKit = a => (a.who === 'donkey' ? 'hooves' : a.who === 'fiona' ? 'kungfu' : 'ogre');

class Play {
  constructor(g) { this.g = g; this.games = makeGames(g, this); this.mods = { deal: 1, take: 1 }; this.reset(); }
  reset() { Object.assign(this, { fighters: [], fight: null, shots: [], hud: null, combo: 0, comboT: 0, spirit: 0, roarCool: 0, wave: 0, hazards: [], watchers: [], speedMul: 1, walkOnly: false }); if (this.g.cam) this.g.cam.group = null; }
  possess(a, o = {}) {
    a.maxHp = a.hp = o.hp || B.heroHp; a.up = true;
    a.f = { st: 'idle', t: 0, chain: 0, queued: null, qT: 0, safe: 0, cool: 0, coyote: 0, buffer: 0, knock: [0, 0], since: 9, air: false };
    this.style = styleOf(a, this.g.kitName); this.speedMul = o.speed || 1; this.walkOnly = !!o.walkOnly || this.g.kitName === 'stroll';
    a.brain = (x, dt) => this.drive(x, dt);
  }
  release(a) { a.brain = null; a.f = null; a.speed = 0; if (a.stance === 'brawl_idle') a.stance = 'idle'; }

  // ------------------------------------------------------------ movement
  drive(a, dt) {
    const g = this.g, inp = g.input, f = a.f;
    if (a.goal || a.mode === 'fixed') return false;
    if (!g.free || !a.up || g.cam.back) { a.speed = toward(a.speed, 0, 30 * dt); f.queued = null; f.buffer = 0; if (f.st !== 'idle' && a.up) this.rest(a); if (a.mode === 'walk') a.settle(dt); return a.facing === null || !a.up; }
    f.safe -= dt; f.cool -= dt; f.since += dt; f.t += dt; this.roarCool -= dt;
    const mv = g.moveDir(), mag = Math.hypot(mv[0], mv[2]);
    if (g.can('sneak') && inp.take('sneak')) a.sneaking = !a.sneaking;
    if (g.can('brawl') || g.can('roar') || g.can('dodge')) this.actions(a, dt, mv, mag);
    const busy = f.st !== 'idle';
    let top = a.sneaking ? TUNE.sneakMps : this.walkOnly ? TUNE.walkMps * 1.35 : inp.held.run && g.can('run') ? TUNE.runMps : TUNE.jogMps;
    top *= a.pace * this.speedMul * mag * (busy ? (f.st === 'carry' ? 0.8 : 0) : 1);
    if (a.facing !== null) {
      if (mag > 0.05 || busy) a.facing = null;
      else { const y = typeof a.facing === 'number' ? a.facing : heading(a.pos, g.spot(a.facing).pos); a.yaw = turn(a.yaw, y, 6 * dt); a.dir = ahead(a.yaw); if (typeof a.facing === 'number' && Math.abs(angle(y - a.yaw)) < 1e-3) a.facing = null; }
    }
    if (f.st === 'dodge') { a.speed = B.dodgeMps * a.pace * (1 - f.t / B.dodgeSec * 0.6); }
    else {
      const ctl = a.grounded ? 1 : TUNE.airControl, full = TUNE.jogMps * a.pace;
      if (mag > 0.05 && (!busy || f.st === 'carry')) {
        const d = [mv[0] / mag, 0, mv[2] / mag], back = d[0] * a.dir[0] + d[2] * a.dir[2] < -0.3;
        a.dir = d; a.yaw = turn(a.yaw, Math.atan2(d[0], d[2]), TUNE.turnRadps * dt * (back ? 1.5 : 1));
      }
      if (a.grounded || mag > 0.05) a.speed = toward(a.speed, top, full / (top > a.speed ? TUNE.accelSec : TUNE.stopSec) * ctl * dt * (busy ? 3 : 1));
    }
    g.cam.fovKick = a.speed > TUNE.jogMps * a.pace * 1.2 ? 5 : 0;
    if ((f.knock[0] || f.knock[1]) && a.grounded && !this.footing(a, f.knock[0], f.knock[1])) f.knock = [0, 0];
    let vx = a.dir[0] * a.speed + f.knock[0], vz = a.dir[2] * a.speed + f.knock[1];
    f.knock[0] = follow(f.knock[0], 0, B.knockDecay, dt); f.knock[1] = follow(f.knock[1], 0, B.knockDecay, dt);
    if (a.mode === 'fly') { const vy = ((inp.held.jump ? 1 : 0) - (inp.held.dodge ? 1 : 0)) * 6 * a.pace; a.pos = [a.pos[0] + vx * dt, a.pos[1] + vy * dt, a.pos[2] + vz * dt]; return true; }
    // jumping
    const jh = TUNE.jumpHeightM * clamp(a.pace, 0.4, 2), grav = 2 * jh / TUNE.jumpApexSec ** 2;
    f.coyote = a.grounded ? TUNE.coyoteMs / 1000 : f.coyote - dt;
    f.buffer = inp.hit.jump && g.can('jump') && !this.walkOnly ? TUNE.jumpBufferMs / 1000 : f.buffer - dt;
    if (f.buffer > 0 && !busy && (f.coyote > 0 || (g.can('flip') && !f.flipped))) {
      if (f.coyote <= 0) { f.flipped = true; a.play('leap', { dur: 0.6 }); } else a.play('jump', { dur: 0.5 });
      a.vel[1] = 2 * jh / TUNE.jumpApexSec; a.grounded = false; f.coyote = f.buffer = 0; f.rising = true; g.sound('jump', { vol: 0.5 });
    }
    if (f.rising && !inp.held.jump && a.vel[1] > 0 && !g.auto) { a.vel[1] *= TUNE.shortHopMul; f.rising = false; }
    if (a.vel[1] <= 0) f.rising = false;
    a.pos[0] += vx * dt; a.pos[2] += vz * dt;
    g.world.push(a.pos, Math.min(a.r, 0.8), a.h);
    for (const o of g.actors.values()) if (o !== a && o.solid && o.visible && o.up && !o.mount && o.mode === 'walk' && Math.abs(o.pos[1] - a.pos[1]) < 1.5) separate(a, o, o.r > 2 ? 1 : 0.7);
    const gr = g.world.ground(a.pos[0], a.pos[1], a.pos[2], TUNE.stepUpM);
    if (a.grounded && gr && a.pos[1] - gr.y < TUNE.snapDownM) { a.pos[1] = gr.y; a.surface = gr.surface; a.vel[1] = 0; }
    else {
      a.grounded = false; a.vel[1] = Math.max(-40, a.vel[1] - grav * (a.vel[1] < 0 ? TUNE.fallGravityMul : 1) * dt); a.pos[1] += a.vel[1] * dt;
      if (gr && a.pos[1] <= gr.y && a.vel[1] <= 0) { if (a.vel[1] < -7) { g.sound('land', { vol: 0.6 }); g.fx('land', { pos: [...a.pos], surface: gr.surface, scale: a.pace }); } a.pos[1] = gr.y; a.vel[1] = 0; a.grounded = true; f.flipped = false; }
    }
    a.vel[0] = vx; a.vel[2] = vz;
    if (a.pos[1] < g.world.killY) { g.emitEvent('fell', { actor: a }); if (!g.ears.get('fell')?.size) g.fail(g.set?.fallText || 'That was a long way down.'); }
    return true;
  }
  // Is there ground just ahead, so that forced movement doesn't carry anyone off a ledge?
  footing(a, x, z) { const l = Math.hypot(x, z); if (l < 1e-3) return true; const w = this.g.world; if (w.terrain || w.floor !== null) return true; const gr = w.ground(a.pos[0] + x / l * 0.7, a.pos[1], a.pos[2] + z / l * 0.7); return !!gr && a.pos[1] - gr.y < B.ledgeDropM; }
  gain(n) { const was = this.spirit; this.spirit = clamp(was + n); if (was < 1 && this.spirit >= 1) { this.g.sound('chime', { vol: 0.6 }); if (!this.g.memory.taughtSpecial) { this.g.memory.taughtSpecial = 1; this.g.hint('Spirit full! Press {heavy} for a special move.', 4); } } }
  rest(a) { const f = a.f; if (f.held) this.drop(a); f.st = 'idle'; f.t = 0; f.move = null; }
  set(a, st, o = {}) { Object.assign(a.f, { st, t: 0, done: false }, o); }

  // ------------------------------------------------------------ hero actions
  foes(a = this.g.player) { return this.fighters.filter(f => f.up && !f.gone && f.side !== a.side && f.side !== 'none'); }
  target(a, range, dir) {
    let best = null, bs = Infinity; const want = dir ? Math.atan2(dir[0], dir[2]) : a.yaw;
    for (const f of this.foes(a)) {
      const d = flat(a.pos, f.pos) - f.r; if (d > range || f.f.st === 'held') continue;
      const off = Math.abs(angle(heading(a.pos, f.pos) - want)); if (dir && off > B.magnetConeRad && d > 1.5) continue;
      const s = d + off * 1.5; if (s < bs) { bs = s; best = f; }
    }
    return best;
  }
  actions(a, dt, mv, mag) {
    const g = this.g, inp = g.input, f = a.f, S = this.style, dir = mag > 0.2 ? mv : null;
    for (const k of ['hit', 'heavy', 'grab', 'dodge', 'roar']) if (inp.take(k)) { f.queued = k; f.qT = B.bufferMs / 1000; }
    if ((f.qT -= dt) <= 0) f.queued = null;
    if (g.o.holdCombo && inp.held.hit && !f.queued) { f.queued = 'hit'; f.qT = 0.1; }
    const q = f.queued, use = () => { f.queued = null; };
    if (f.st === 'idle') {
      if (!q) return;
      if (q === 'roar' && g.can('roar')) { use(); return this.roar(a); }
      if (q === 'dodge' && g.can('dodge') && f.cool <= 0) { use(); return this.dodge(a, dir); }
      if (!g.can('brawl')) { if (q === 'hit' && g.can('roar') && !this.fight) { use(); this.poke(a); } return; }
      if (q === 'grab' && g.can('grab')) { use(); return this.grab(a, dir); }
      if (q === 'heavy') { use(); if (this.spirit >= 1) return this.special(a); const H = [S.heavy, ...(S.heavies || [])]; f.heavies = (f.heavies ?? -1) + 1; return this.strike(a, a.held.handR && f.prop ? ['smash_prop', 40, 12] : H[f.heavies % H.length], dir, true); }
      if (q === 'hit') {
        use(); if (this.comboT <= 0) f.chain = 0;
        if (S.dash && !f.prop && f.chain % S.chain.length === 0 && a.speed > TUNE.jogMps * a.pace * 1.2) { f.chain++; return this.strike(a, S.dash, dir, true); }
        const n = S.chain.length, i = f.chain % n; if (i === 0) f.round = (f.round ?? -1) + 1;
        const C = f.round % ((S.more?.length || 0) + 1), chain = C ? S.more[C - 1] : S.chain;
        const m = f.prop ? ['swing_prop', 24, 8] : chain[i]; f.chain++; return this.strike(a, m, dir, i === n - 1);
      }
      return;
    }
    if (f.st === 'strike') {
      const m = f.move;
      if (!f.done && m.on?.up) { a.yaw = turn(a.yaw, heading(a.pos, m.on.pos), 20 * dt); const d = flat(a.pos, m.on.pos) - (S.reach * 0.6 + m.on.r); if (d > 0) { const s = Math.min(d, B.lungeMps * dt), v = ahead(a.yaw); if (this.footing(a, v[0], v[2])) { a.pos[0] += v[0] * s; a.pos[2] += v[2] * s; } } }
      if (!f.done && f.t >= m.hit) { f.done = true; this.land(a, m); }
      if (f.done && q === 'dodge' && g.can('dodge')) { use(); return this.dodge(a, dir); }
      if (f.t >= m.dur || (f.done && f.t > m.hit + 0.12 && (q || mag > 0.3 && f.t > m.hit + 0.25))) { f.st = 'idle'; f.t = 0; }
    } else if (f.st === 'dodge') { if (f.t >= B.dodgeSec) { f.st = 'idle'; f.cool = B.dodgeCoolSec * 0.5; a.speed *= 0.5; } }
    else if (f.st === 'busy') { if (f.fn && !f.done && f.t >= f.at) { f.done = true; f.fn(); } if (f.t >= f.dur) { f.st = 'idle'; f.fn = null; } }
    else if (f.st === 'carry') {
      if (q === 'grab' || q === 'hit' || q === 'heavy' || f.t > 3) { use(); this.hurl(a, dir); }
    }
  }
  busy(a, clip, dur, at, fn) { a.play(clip, { dur }); this.set(a, 'busy', { dur, at, fn }); }
  poke(a) { const g = this.g; g.emitEvent('poke', { actor: a }); }
  strike(a, [clip, dmg, knock], dir, heavy) {
    const g = this.g, c = g.clip(clip), rate = this.style.rate, on = this.target(a, B.magnetM, dir) || this.target(a, 2.2);
    if (dir && !on) a.yaw = Math.atan2(dir[0], dir[2]);
    if (a.f.counter > g.clock) { dmg *= B.counterMul; knock = Math.max(knock, 9); heavy = true; a.f.counter = 0; }
    a.play(clip, { rate, fade: 0.06 }); g.sound(heavy ? 'whoosh_big' : 'whoosh', { pos: a.pos, vol: 0.6 });
    this.set(a, 'strike', { move: { clip, dmg, knock, on, heavy, hit: c.hit / rate, dur: c.dur / rate } });
  }
  land(a, m) {
    const g = this.g, reach = this.style.reach + (a.f.prop ? 0.8 : 0); let any = false, n = 0;
    const list = this.foes(a); if (m.on) list.sort((p, q) => (q === m.on) - (p === m.on));
    for (const f of list) {
      const d = flat(a.pos, f.pos) - f.r, off = Math.abs(angle(heading(a.pos, f.pos) - a.yaw));
      if (d > reach || (off > (m.heavy ? 1.5 : 1.1) && f !== m.on)) continue;
      if (any && n > (m.heavy ? B.cleaveMax : 0)) break;
      any = true; this.hurt(f, m.dmg * (n++ ? B.cleaveMul : 1), a, { knock: m.knock, heavy: m.heavy, launch: m.heavy && m.clip === 'uppercut', clip: m.clip });
    }
    for (const p of g.props.values()) if (p.breakable && !p.broken && p.visible && flat(a.pos, p.pos) < reach + Math.max(p.size[0], p.size[2]) / 2 && Math.abs(angle(heading(a.pos, p.pos) - a.yaw)) < 1.2) { p.smash({ dir: ahead(a.yaw) }); g.score(20); g.shake(0.2); }
    if (any && a.f.prop && --a.f.prop <= 0) { a.hold(null); g.fx('splinters', { pos: a.at(0, 1.2, 1) }); g.sound('wood_break'); }
    if (any) { g.hitstop((m.heavy ? B.heavyStopMs : B.lightStopMs) / 1000); if (m.heavy && g.cam.ring) g.cam.ring.push = TUNE.fightPunchM; }
  }
  dodge(a, dir) { const d = dir || ahead(a.yaw + Math.PI); a.dir = [...d]; if (dir) a.yaw = Math.atan2(d[0], d[2]); a.play(dir ? (this.style === MOVES.kungfu ? 'dash' : 'roll') : 'dodge', { dur: B.dodgeSec + 0.1, fade: 0.05 }); this.set(a, 'dodge'); a.f.safe = B.dodgeSafeSec; a.f.dodged = false; this.g.sound('whoosh', { vol: 0.5 }); this.g.fx('dust', { pos: [...a.pos], surface: a.surface, scale: 0.7 }); }
  roar(a) {
    const g = this.g, S = this.style;
    if (this.roarCool > 0) { g.sound('ui_no', { vol: 0.4 }); return; }
    this.roarCool = this.fight ? B.roarCoolSec : 1.5;
    this.busy(a, S.roar, this.fight ? 1.0 : 1.4, 0.25, () => {
      g.sound(S.sound, { pos: a.pos }); if (S.roar === 'roar') g.fx('roar_wave', { pos: a.eye, dir: ahead(a.yaw), actor: a, scale: 0.7 }); else g.fx('shockwave', { pos: [...a.pos], scale: 0.6, surface: a.surface }); g.shake(S.roar === 'roar' ? 0.35 : 0.15);
      g.emitEvent('roar', { actor: a });
      for (const f of this.foes(a)) if (flat(a.pos, f.pos) < B.roarRadiusM) { this.hurt(f, B.roarDmg, a, { knock: 5 }); if (f.up) this.stun(f, B.roarStunSec); }
    });
    if (this.fight && this.fight.spec.barks !== false) g.bark(a, a.who + '_roar', 0.7);
    a.emote(S.roar === 'roar' ? 'roar' : 'shout'); g.after(1.2, () => a.emote('neutral'));
  }
  special(a) {
    const g = this.g; this.spirit = 0; a.f.safe = 1.2;
    if (this.style.special === 'flurry') for (let i = 1; i < 5; i++) g.after(i * 0.1, () => { const t = this.target(a, 3); if (t && a.f?.st === 'busy') { a.turn(t, true); this.impact(t, a, {}); } });
    this.busy(a, this.style.special, 1.0, 0.5, () => {
      g.fx('shockwave', { pos: [...a.pos], scale: this.style.special === 'flurry' ? 0.9 : 1.3, surface: a.surface }); g.sound('land_heavy'); g.sound('explosion_small', { vol: 0.6 }); g.shake(0.7); g.hitstop(0.12);
      for (const f of this.foes(a)) if (flat(a.pos, f.pos) < B.specialRadiusM) this.hurt(f, B.specialDmg, a, { knock: 14, heavy: true, launch: true });
    });
  }
  grab(a, dir) {
    const g = this.g;
    if (g.can('props') && !a.f.prop) for (const p of g.props.values()) if (p.wield && p.visible && !p.broken && flat(a.pos, p.pos) < B.grabRangeM) {
      p.show(false); a.hold(p.wield); a.f.prop = p.uses || 4; a.play('pick_up', { dur: 0.4 }); g.sound('pickup'); return;
    }
    const t = this.target(a, B.grabRangeM, dir) || this.target(a, B.grabRangeM);
    if (!t) { g.sound('whoosh', { vol: 0.4 }); a.play('grab', { dur: 0.4 }); return; }
    if (t.f.puppet) { this.strike(a, ['hurl', 30, 12], dir, true); return; }
    if (t.f.def.armor && t.f.st !== 'stun') { g.toast('Too heavy! Stun them first.'); this.hurt(t, 4, a, { knock: 2 }); return; }
    a.turn(t, true); this.release_(t);
    if (this.style === MOVES.kungfu) return this.toss(a, t, dir);
    a.play('lift', { dur: 0.4 });
    t.attach(a, t.info.rig === 'biped' ? { at: [0, a.h * 0.95, 0.1], yaw: Math.PI / 2, pose: 'hoisted' } : { at: [0, a.h * 0.95, 0.3], pose: 'struggle' }); t.halt(); this.set(t, 'held');
    this.set(a, 'carry', { held: t }); a.stance = 'hold_up';
  }
  // A lighter fighter throws from the hip without lifting.
  toss(a, t, dir) {
    const g = this.g, on = this.foes(a).filter(f => f !== t).sort((p, q) => flat(p.pos, a.pos) - flat(q.pos, a.pos))[0];
    const yaw = dir ? Math.atan2(dir[0], dir[2]) : on ? heading(a.pos, on.pos) : a.yaw + Math.PI;
    this.set(t, 'flying'); t.halt(); t.play('hit_big', { dur: 0.4 });
    this.busy(a, 'hurl', 0.6, 0.3, () => {
      if (!t.up || !t.f) return;
      a.yaw = yaw; a.dir = ahead(yaw); g.sound('whoosh_big');
      this.sail(a, t, this.landing(a, yaw, on && !dir ? clamp(flat(on.pos, a.pos), 3, 8) : 5), 0.5, 1.4, B.hurlDmg * 0.8);
    });
  }
  // The furthest clear spot up to `far` metres along a heading.
  landing(a, yaw, far) {
    const w = this.g.world, v = ahead(yaw), from = [a.pos[0], a.pos[1] + 1, a.pos[2]], hit = w.ray(from, v, far + 0.5);
    let d = hit ? Math.max(0, hit.t - 0.7) : far, to = along(a.pos, v, d), gr = w.ground(to[0], a.pos[1] + 1, to[2]);
    while (d > 0.5 && (!gr || Math.abs(gr.y - a.pos[1]) > 1)) { d = Math.max(0, d - 1); to = along(a.pos, v, d); gr = w.ground(to[0], a.pos[1] + 1, to[2]); }
    to[1] = gr ? gr.y : a.pos[1]; return to;
  }
  sail(a, t, to, dur, height, dmg) {
    const g = this.g; this.set(t, 'flying'); t.yaw = heading(to, a.pos); t.play('launched', { dur: dur / 0.9 });
    return g.arc(t, to, dur, { height, turn: false }).then(() => {
      g.world.push(t.pos, t.r); g.fx('land', { pos: [...t.pos], scale: 2, surface: t.surface }); g.sound('crash_body', { pos: t.pos }); g.shake(0.4);
      if (!t.f) { if (t.up) t.play('get_up'); return; }
      for (const f of this.foes(a)) if (f !== t && flat(f.pos, t.pos) < B.hurlSplashM) this.hurt(f, dmg * 0.7, a, { knock: 8, heavy: true });
      this.set(t, 'idle'); this.hurt(t, dmg, a, { knock: 3, heavy: true, landed: true });
    });
  }
  drop(a) { const t = a.f.held; a.f.held = null; a.stance = this.fight ? 'brawl_idle' : 'idle'; if (t) { t.attach(null); t.mode = 'walk'; t.stance = 'brawl_idle'; t.pos = a.at(0, 0, 1.2); this.set(t, 'idle'); } return t; }
  hurl(a, dir) {
    const g = this.g, t = this.drop(a); if (!t) return;
    const on = this.foes(a).filter(f => f !== t).sort((p, q) => flat(p.pos, a.pos) - flat(q.pos, a.pos))[0];
    if (dir) a.yaw = Math.atan2(dir[0], dir[2]); else if (on) a.turn(on, true);
    a.play('toss', { dur: 0.5 }); this.set(a, 'busy', { dur: 0.4, fn: null });
    const far = on && !dir ? clamp(flat(on.pos, a.pos), 3, 10) : 8, to = this.landing(a, a.yaw, far);
    t.pos = a.at(0, a.h * 0.9, 0.3); g.sound('whoosh_big');
    this.sail(a, t, to, 0.55, 1.5, B.hurlDmg);
  }

  // ------------------------------------------------------------ damage
  hurt(t, n, src, o = {}) {
    const g = this.g; if (!t?.up || !t.f) return 0;
    const hero = t === g.player;
    if (!o.remote) {
      if (hero) {
        if (t.f.safe > 0) {
          if (t.f.st === 'dodge' && !t.f.dodged && src) { t.f.dodged = true; t.f.counter = g.clock + B.counterSec; this.gain(B.perfectDodgeSpirit); g.score(30, 'dodge'); g.sound('whoosh_big', { vol: 0.7, rate: 1.2 }); if (!g.arena) g.slow(B.perfectDodgeSlow, B.perfectDodgeSec); g.emitEvent('dodged', { src }); }
          return 0;
        }
        n *= (B.takenMul[g.level] ?? 1) * this.mods.take * (g.auto ? 0.15 : 1);
        if (!g.arena && g.level < 2) { n *= 1 - Math.min(B.easeMax, (g.tries || 0) * B.easePerFall); if (n >= t.hp && t.hp > t.maxHp * B.lastStandFrac) n = t.hp - 1; }
      }
      else if (src === g.player) n *= this.mods.deal;
      else if (t.side === 'hero') n *= 0.3;
    }
    if (t.f.puppet) { if (!o.remote) g.emitEvent('strike', { target: t, src, dmg: n, heavy: !!o.heavy }); this.impact(t, src, o); return n; }
    const before = t.hp; t.hp = Math.max(t.f.floor || 0, t.hp - n); const dmg = before - t.hp;
    const d = src ? unit([t.pos[0] - src.pos[0], 0, t.pos[2] - src.pos[2]]) : [0, 0, 1];
    const w = hero ? 2 : t.f.def?.weight || 1, k = (o.knock || 3) / w;
    t.f.knock = [d[0] * k, d[2] * k]; t.f.since = 0; t.f.blow = src ? [d[0], d[2], o.clip || ''] : null;
    g.emitEvent('hurt', { target: t, src, dmg, dir: d, heavy: !!o.heavy, remote: !!o.remote });
    this.impact(t, src, o);
    if (hero) {
      t.f.safe = B.mercyMs / 1000; this.combo = 0; g.post.hurt = 0.7; g.postGoal.hurt = 0; g.shake(0.3);
      if (t.hp <= 0) this.knockOut(t, src); else { if (t.f.st === 'idle') t.play('hit', { dur: 0.35 }); if (this.fight && this.fight.spec.barks !== false) g.bark(t, t.who + '_hurt', 0.25); }
      return dmg;
    }
    if (src === g.player) { this.combo++; this.comboT = B.comboResetSec; g.stats.combo = Math.max(g.stats.combo, this.combo); this.gain(B.spiritPerHit); g.score(5 + Math.min(20, this.combo)); if (o.heavy) g.shake(0.25); }
    if (t.hp <= 0) { this.knockOut(t, src, o); return dmg; }
    if (t.f.st === 'flying' || t.f.st === 'held') return dmg;
    const F = t.f, foe = t.side !== 'hero' && g.level > 0 && F.def?.moves.length;
    if (foe && !o.heavy && !o.launch) {
      F.hits = g.clock - (F.hitAt ?? -9) < B.poiseSec ? (F.hits || 0) + 1 : 1; F.hitAt = g.clock;
      // Committed blows carry through light hits, and nobody stays pinned by them forever.
      if ((F.st === 'windup' && F.t > F.dur * B.commitFrac) || F.st === 'swing' && !F.done) { F.knock = [0, 0]; return dmg; }
      if (F.hits > B.poiseHits && F.st === 'reel' && src?.up) { F.hits = 0; F.token = true; F.knock = [0, 0]; t.yaw = heading(t.pos, src.pos); this.windup(t, 0.8); return dmg; }
    }
    if (o.heavy || o.launch) { F.hits = 0; this.release_(t); if (src && t.info.rig === 'biped') t.yaw = heading(t.pos, src.pos); t.play(o.launch ? 'launched' : o.clip === 'sweep' || o.clip === 'clothesline' ? 'slip' : 'knockdown', { dur: 0.8, hold: true, from: o.landed ? 0.6 : 0 }); this.set(t, 'down', { dur: 1.3 }); }
    else if (!(t.f.def?.armor && t.f.st === 'windup') && t.f.st !== 'down') { this.release_(t); t.play((F.hits || 0) % 3 === 0 ? 'hit_big' : 'hit', { dur: 0.45, fade: 0.05 }); if (t.f.st !== 'stun') this.set(t, 'reel', { dur: 0.4 }); }
    return dmg;
  }
  impact(t, src, o) {
    const g = this.g, d = src ? unit([t.pos[0] - src.pos[0], 0, t.pos[2] - src.pos[2]]) : [0, 0, 1], metal = /knight|guard|captain/.test(t.who);
    const c = t.chest, at = [c[0] - d[0] * t.r * 0.7, c[1], c[2] - d[2] * t.r * 0.7];
    g.fx(metal ? 'clang' : o.heavy ? 'hit_big' : 'hit', { pos: at, dir: d, scale: B.impactScale * (metal && o.heavy ? 1.5 : 1) });
    if (metal && o.heavy) g.fx('hit', { pos: at, dir: d, scale: B.impactScale * 1.2 });
    if (o.heavy) g.fx('dust', { pos: [...t.pos], surface: t.surface, scale: 0.9 });
    g.sound(metal ? 'clang' : o.heavy ? 'smack' : g.rand() < 0.5 ? 'punch' : 'slap', { pos: t.pos, vol: o.remote ? 0.4 : 0.8 });
    if (metal && o.heavy) g.sound('smack', { pos: t.pos, vol: 0.6 });
    t.fx('flash', o.heavy ? B.flashHeavy : B.flash); g.after(0.06, () => t.fx('flash', 0));
    if (t.f.puppet && src === g.player) { this.combo++; this.comboT = B.comboResetSec; g.stats.combo = Math.max(g.stats.combo, this.combo); this.gain(B.spiritPerHit); if (o.heavy) g.shake(0.25); }
  }
  stun(t, sec) { if (t.f?.puppet) { this.g.emitEvent('stun', { target: t }); return; } if (!t.f || t === this.g.player) return; this.release_(t); this.set(t, 'stun', { dur: sec }); t.halt(); t.stance = 'dizzy'; t.fx('dizzy', 1); }
  release_(t) { if (t.f) { t.f.token = false; t.fx('dizzy', 0); if (t.stance === 'dizzy') t.stance = 'brawl_idle'; } }
  knockOut(t, src, o = {}) {
    const g = this.g; if (!t.up) return; t.up = false; t.hp = 0; t.speed = 0; this.release_(t);
    if (t.mount) t.attach(null);
    const big = o.launch || o.heavy, F = this.fight, last = F && src === g.player && t.side !== 'hero' && !F.queue.length && F.wave === F.waves.length - 1 && !F.spec.until && !F.spec.survive && !F.list.some(f => f.up);
    t.play(big ? 'launched' : g.rand() < 0.3 ? 'collapse' : 'knockdown', { hold: true, ...(big && src && t !== g.player && t.f && !g.quick && t.mode === 'walk' ? { dur: B.koFlySec / 0.9 } : {}) }); t.fx('dizzy', 1); t.emote('sleep');
    if (big && src && t !== g.player && t.f && !g.quick && t.mode === 'walk') {
      // Sent sailing.
      const yaw = heading(src.pos, t.pos), w = t.f.def?.weight || 1; t.yaw = yaw + Math.PI; t.f.knock = [0, 0];
      const to = this.landing(t, yaw, B.koFlyM / Math.sqrt(w) * (last ? 1.4 : 1));
      g.arc(t, to, B.koFlySec, { height: B.koFlyUpM / Math.sqrt(w) * (o.launch ? 1.6 : 1), turn: false }).then(() => { g.fx('land', { pos: [...t.pos], scale: 1.5, surface: t.surface }); g.sound('crash_body', { pos: t.pos, vol: 0.7 }); });
    }
    if (last && !g.quick) g.cam.ring?.admire(t, 1);
    g.emitEvent('ko', { target: t, src, remote: !!o.remote }); g.sound('body_fall', { pos: t.pos }); g.sound('bonk', { pos: t.pos, vol: 0.7, rate: 0.8 }); g.fx('stars', { pos: t.eye });
    if (t === g.player) { if (t.f.held) this.drop(t); if (!this.fight?.spec.noFail) { const why = this.fight?.spec.failText || 'You got knocked flat.'; g.after(1.2, () => g.fail(why)); } return; }
    if (t.side !== 'hero') { g.stats.bonks++; g.score(100, 'ko'); g.hitstop(B.koStopMs / 1000); this.gain(0.1); if (src === g.player && !o.remote && this.fight) this.cheer(t); }
  }
  // A foe refereed elsewhere fell.
  felled(t, mine) { const g = this.g; if (!t.up) return; t.up = false; t.hp = 0; t.speed = 0; t.fx('dizzy', 1); t.stance = 'brawl_idle'; t.play('knockdown', { hold: true }); t.emote('sleep'); g.sound('body_fall', { pos: t.pos }); g.fx('stars', { pos: t.eye }); if (mine) g.sound('bonk', { pos: t.pos, vol: 0.7, rate: 0.8 }); if (mine) { this.cheer(t); g.stats.bonks++; g.hitstop(B.koStopMs / 1000); this.gain(0.1); } }
  cheer(t) { const g = this.g; if (this.fight?.spec.barks === false) return; if (g.stats.bonks % 2) g.bark(t, voiceOf(t) + '_hurt', 0.6); else g.bark(g.player, g.player.who + '_hit', 0.6); }
  revive(t, frac = 1) { t.up = true; t.hp = t.maxHp * frac; t.halt(); t.fx('dizzy', 0); t.emote('neutral'); if (t.f) { t.f.st = 'idle'; t.f.safe = 1.5; } }
  heal(n = 1e9) { const p = this.g.player; if (p) p.hp = Math.min(p.maxHp, p.hp + n); }

  // ------------------------------------------------------------ foes
  // spawn({ type, who, at, id, actor, hp, floor, boss, name, side, puppet, held })
  spawn(d, i = 0) {
    const g = this.g, type = d.type || 'knight', def = { ...(FOE[type] || FOE.knight), ...(d.stats || {}) };
    let a = d.actor && g.actor(d.actor);
    if (!a) a = g.add(d.who || def.who, d.at || [0, 0], { id: d.id || `${type}_${this.wave}_${i}_${g.seq++}`, name: d.name });
    a.attach(null); a.halt(); a.mode = 'walk'; a.leader = null; a.stop();
    a.side = d.side || (type === 'ally' ? 'hero' : 'foe'); a.type = type; const tough = a.side !== 'hero' && !d.puppet && type !== 'dummy' && type !== 'chaser'; a.hp = a.maxHp = (d.hp || def.hp) * (tough ? B.foeHpMul[g.level] ?? 1 : 1); a.up = true; a.stance = 'brawl_idle';
    if (a.side === 'hero' && a.who !== 'donkey' && !d.stats) { const M = styleOf(a); def.moves = [...M.chain.map(m => m[0]), M.heavy[0]]; }
    const held = d.held === undefined ? def.held : d.held; if (held) a.hold(held, held === 'bow' || held === 'shield' ? 'handL' : undefined);
    a.f = { st: 'idle', t: 0, def, knock: [0, 0], wait: 0.8 + g.rand() * 1.5, floor: (d.floor || 0) * a.maxHp, puppet: !!d.puppet, orbit: g.rand() < 0.5 ? 1 : -1, dmgMul: (d.dmgMul || 1) * (tough ? B.foeDmgMul[g.level] ?? 1 : 1), spec: d };
    if (!d.puppet) a.brain = (x, dt) => this.think(x, dt);
    if (!this.fighters.includes(a)) this.fighters.push(a);
    if (d.boss) g.ui.boss = { name: d.name || a.name, actor: a };
    g.emitEvent('foe', { actor: a }); return a;
  }
  think(a, dt) {
    const g = this.g, f = a.f, D = f.def;
    if ((f.knock[0] || f.knock[1]) && !this.footing(a, f.knock[0], f.knock[1])) f.knock = [0, 0];
    a.pos[0] += f.knock[0] * dt; a.pos[2] += f.knock[1] * dt; f.knock[0] = follow(f.knock[0], 0, B.knockDecay, dt); f.knock[1] = follow(f.knock[1], 0, B.knockDecay, dt);
    if (a.goal) return false;
    const end = () => { g.world.push(a.pos, a.r, a.h); a.settle(dt); return true; };
    if (!a.up || g.cine || f.st === 'flying') { a.speed = 0; return end(); }
    f.t += dt;
    if (f.st === 'reel' || f.st === 'stun' || f.st === 'down') {
      a.speed = 0;
      if (f.st === 'down' && f.t > f.dur - 0.5 && !f.done) { f.done = true; a.play('get_up', { dur: 0.5 }); }
      if (f.t >= f.dur) { this.release_(a); a.stance = 'brawl_idle'; this.set(a, 'idle'); f.wait = 0.5 + g.rand(); }
      return end();
    }
    let t = null, td = Infinity;
    for (const o of [g.player, ...this.fighters]) if (o && o.up && o.side !== a.side && o.side !== 'none' && !o.gone) { const d = flat(a.pos, o.pos) * (o === g.player ? 0.7 : 1.3); if (d < td) { td = d; t = o; } }
    if (!t || !D.moves.length) { a.speed = 0; return end(); }
    const d = flat(a.pos, t.pos), gap = d - t.r, yaw = heading(a.pos, t.pos);
    if (f.st === 'windup') {
      a.speed = 0; if (f.t < f.dur * 0.7) a.yaw = turn(a.yaw, yaw, 5 * dt);
      if (f.t >= f.dur) {
        const c = g.clip(f.clip); a.play(f.clip, { rate: 1.2, from: Math.max(0, c.hit - B.swingSec * 1.2) }); this.set(a, 'swing', { dur: 0.6, on: t, stepped: 0 });
        if (D.ranged) this.shoot(a, t, D.dmg * f.dmgMul);
      }
      return end();
    }
    if (f.st === 'swing') {
      if (D.charge && !f.done) { const v = ahead(a.yaw); if (this.footing(a, v[0], v[2])) { a.pos[0] += v[0] * 9 * dt; a.pos[2] += v[2] * 9 * dt; } }
      else if (!f.done && !D.ranged && f.on.up) {
        const left = flat(a.pos, f.on.pos) - f.on.r - D.reach * B.foeStepFrac, v = ahead(a.yaw), s = Math.min(left, B.foeStepMps * dt);
        if (s > 0 && Math.abs(angle(heading(a.pos, f.on.pos) - a.yaw)) < 0.8 && this.footing(a, v[0], v[2])) { a.pos[0] += v[0] * s; a.pos[2] += v[2] * s; f.stepped += s; }
      }
      if (!f.done && f.t > B.swingSec) { f.done = true; if (!D.ranged && f.on.up && flat(a.pos, f.on.pos) + f.stepped - f.on.r < D.reach + 0.5) this.hurt(f.on, D.dmg * f.dmgMul, a, { knock: 6, heavy: D.armor, clip: f.clip }); }
      if (f.t >= f.dur) { f.token = false; this.set(a, 'idle'); f.wait = (B.gapSec[g.level] ?? 1) * g.rand.range(0.8, 1.8); }
      return end();
    }
    f.wait -= dt; a.yaw = followAngle(a.yaw, yaw, 8, dt);
    const ally = a.side === 'hero';
    if (!f.token && f.wait <= 0) {
      let cap = B.tokens[g.level] ?? 2; const p = g.player;
      if (p && p.hp < p.maxHp * B.hurtTokenFrac && g.level < 2) cap = Math.max(1, cap - 1);
      // Attackers behind the camera hold back for a moment.
      const fw = g.cam.forward, behind = t === p && !g.auto && g.level < 2 && f.wait > -B.offscreenWaitSec && (a.pos[0] - g.cam.pos[0]) * fw[0] + (a.pos[2] - g.cam.pos[2]) * fw[2] < 0.5 * dist(a.pos, g.cam.pos);
      if (ally || (!behind && this.fighters.filter(o => o.f?.token && o.up && o.side !== 'hero').length < cap)) f.token = true;
    }
    const want = D.ranged ? 9 : f.token ? D.reach * 0.7 : B.circleM + a.r;
    let mx = 0, mz = 0; const ux = (t.pos[0] - a.pos[0]) / (d || 1), uz = (t.pos[2] - a.pos[2]) / (d || 1);
    // Waiting foes work round into view of the camera.
    const staged = !f.token && t === g.player && g.cam.mode === 'follow' && gap < 10 && !g.quick, off = staged ? angle(yaw + Math.PI - g.cam.yaw) : 0;
    if (staged && Math.abs(off) > B.stageArcRad) f.orbit = off > 0 ? -1 : 1;
    if (staged && Math.abs(off) > B.stageArcRad && gap < want + 3) { const r = gap > want + 0.3 ? 0.5 : gap < want - 1 ? -0.5 : 0; mx = -uz * f.orbit * B.stagePace + ux * r; mz = ux * f.orbit * B.stagePace + uz * r; }
    else if (gap > want + 0.3) { mx = ux; mz = uz; } else if (gap < want - 1 && !f.token) { mx = -ux * 0.6; mz = -uz * 0.6; }
    else if (!f.token) {
      if ((f.jeer = (f.jeer ?? g.rand.range(...B.tauntEverySec)) - dt) < 0) { f.jeer = g.rand.range(...B.tauntEverySec); if (!ally && !a.act) { a.play(g.rand.pick(['taunt', 'beckon', 'fist_pump']), { dur: 1 }); f.pause = 0.9; } else f.orbit = -f.orbit; }
      if ((f.pause -= dt) > 0) { mx = mz = 0; } else { mx = -uz * f.orbit * 0.35; mz = ux * f.orbit * 0.35; }
    }
    a.speed = toward(a.speed, Math.hypot(mx, mz) * D.mps, 20 * dt);
    if (mx || mz) { const l = Math.hypot(mx, mz); a.dir = [mx / l, 0, mz / l]; }
    if (a.speed && !this.footing(a, a.dir[0], a.dir[2])) { a.speed = 0; f.orbit = -f.orbit; }
    a.pos[0] += a.dir[0] * a.speed * dt; a.pos[2] += a.dir[2] * a.speed * dt;
    for (const o of this.fighters) if (o !== a && o.up && !o.mount) separate(a, o, 0.5);
    if (f.token && gap < (D.charge ? 5 : D.reach) + 0.2) this.windup(a);
    return end();
  }
  windup(a, k = 1) {
    const g = this.g, f = a.f, D = f.def;
    f.clip = g.rand.pick(D.moves); const dur = B.windupSec * (B.windupMul[g.level] ?? 1) * (D.armor ? 1.3 : 1) * k;
    this.set(a, 'windup', { dur }); a.play('windup', { dur }); g.emitEvent('windup', { actor: a, dur }); if (this.fight?.spec.barks !== false) g.bark(a, voiceOf(a) + '_hit', a.side === 'hero' ? 0.3 : 0.2); g.sound('cloth', { pos: a.pos, vol: 0.7 });
  }
  shoot(a, t, dmg, o = {}) {
    const from = a.at(0, a.h * 0.75, 0.5), to = o.to || t.chest, sp = o.speed || 22;
    const s = { pos: from, vel: along([0, 0, 0], unit(sub(to, from)), sp), src: a, dmg, t: 0, kind: o.kind || 'arrow', side: a.side };
    this.shots.push(s); this.g.sound('arrow_shoot', { pos: from }); return s;
  }

  // ------------------------------------------------------------ encounters
  // brawl({ text, kit, foes | waves: [{ foes, text, until, start, end }], allies, until, survive, noFail, failText, keep, music, update, max })
  brawl(spec) {
    const g = this.g, p = g.player;
    if (spec.kit || !g.can('brawl')) g.abilities(spec.kit || defaultKit(p), { hp: spec.hp });
    g.control = 'walk'; p.stance = 'brawl_idle';
    const waves = spec.waves || [{ foes: spec.foes || [] }];
    const F = this.fight = { spec, wave: -1, t: 0, list: [], queue: [], waves };
    if (spec.text) g.goal(spec.text);
    if (spec.music !== false) g.music(spec.music || 'brawl', { energy: 0.8 });
    if (!g.memory.taughtBrawl && spec.teach !== false) { g.memory.taughtBrawl = 1; g.hint(`{hit} attack · {heavy} big hit · {dodge} dodge${g.can('grab') ? ' · {grab} grab and throw' : ''} · {roar} ${this.style.label.toLowerCase()}`, 8); }
    (spec.allies || []).forEach((d, i) => this.spawn({ type: 'ally', ...d }, i));
    const expand = list => list.flatMap(d => Array.from({ length: d.n || 1 }, (_, k) => {
      const many = Array.isArray(d.at) && (typeof d.at[0] !== 'number');
      let at = many ? d.at[k % d.at.length] : d.at;
      if (!at) { const an = g.rand() * 6.283; at = [p.pos[0] + Math.sin(an) * 9, p.pos[1], p.pos[2] + Math.cos(an) * 9]; }
      else if ((d.n || 1) > 1) { const s = g.pos(at), an = k * 2.4; at = [s[0] + Math.sin(an) * (1 + k * 0.4), s[1], s[2] + Math.cos(an) * (1 + k * 0.4)]; }
      return { ...d, at, id: k ? undefined : d.id };
    }));
    const fill = () => { while (F.queue.length && F.list.filter(f => f.up).length < (spec.max || 6)) F.list.push(this.spawn(F.queue.shift(), F.list.length)); };
    const next = () => { F.wave++; this.wave++; const w = waves[F.wave]; F.list = []; F.queue = expand(w.foes || []); F.wt = 0; fill(); if (w.text) g.goal(w.text); w.start?.(g, F); g.emitEvent('wave', { index: F.wave }); };
    next();
    return g.job(dt => {
      F.t += dt; F.wt += dt; const w = waves[F.wave]; fill();
      const alive = F.list.filter(f => f.up);
      g.cam.group = alive.filter(f => flat(f.pos, p.pos) < 12);
      spec.update?.(g, F, dt);
      if (g.quick && F.wt > 1) { F.queue = []; for (const f of alive) { f.f.floor = 0; if (spec.until || w.until) f.hp = Math.min(f.hp, 1); else this.knockOut(f, p); } }
      if (spec.until?.(g, F)) return { v: 'done' };
      if (spec.survive && F.t >= (g.quick ? 1.5 : spec.survive)) return { v: 'done' };
      const over = w.until ? w.until(g, F) : (!spec.until || spec.waves) && !spec.survive && !alive.length && !F.queue.length;
      if (over) { w.end?.(g, F); if (F.wave + 1 < waves.length) next(); else { if (!g.quick) g.slow(B.lastKoSlow, B.lastKoSec); g.sound('sting_win'); if (spec.barks !== false && F.t > 6) g.after(0.4, () => g.bark(p, p.who + '_win', 1, true)); return { v: 'done' }; } }
      return false;
    }, { kind: 'brawl', bot: i => this.bot(i), end: () => {
      this.fight = null; g.ui.boss = null; g.cam.group = null; this.shots = []; if (spec.text || waves.some(w => w.text)) g.ui.goal = '';
      if (p.f) { this.rest(p); if (p.f.prop) { p.hold(null); p.f.prop = 0; } }
      p.stance = 'idle';
      for (const f of this.fighters) { if (f.gone) continue; f.brain = null; f.speed = 0; if (f.mount) f.attach(null); if (f.up) { f.stance = 'idle'; f.halt(); f.fx('dizzy', 0); if (f.side === 'foe' && !spec.keep) f.remove(); else if (f.f.spec.actor) { f.side = 'none'; f.hold(null); } } else if (spec.clear) f.remove(); f.f = null; }
      this.fighters = [];
      if (spec.after) g.music(spec.after, { energy: 0.5 }); else if (spec.music !== false) g.energy(0.5);
      if (!spec.kitAfter && g.kitName !== 'roam' && !spec.keepKit) g.abilities('roam');
    } });
  }
  bot(inp) {
    const g = this.g, p = g.player; if (!p?.f) return;
    const t = this.foes(p).sort((a, b) => flat(a.pos, p.pos) - flat(b.pos, p.pos))[0]; if (!t) return;
    const d = flat(p.pos, t.pos); if (!g.cam.group?.includes(t)) g.cam.yaw = followAngle(g.cam.yaw, heading(p.pos, t.pos), 3, g.rdt);
    if (d - t.r > this.style.reach * 0.8) g.steerTo((t.pos[0] - p.pos[0]) / d, (t.pos[2] - p.pos[2]) / d);
    else { const k = Math.floor(g.clock * 6); if (k !== this.bk) { this.bk = k; inp.tap(this.spirit >= 1 || k % 7 === 0 ? 'heavy' : k % 23 === 0 ? 'roar' : 'hit'); } }
    this.bt = (this.bt || 0) + g.rdt; if (this.bt > 12 && !t.f.puppet) { this.bt = 0; t.hp = Math.max(t.f.floor, t.hp - t.maxHp * 0.5); if (t.hp <= 0) this.knockOut(t, p); }
  }
  update(dt) {
    const g = this.g, p = g.player;
    if ((this.comboT -= dt) <= 0) this.combo = 0;
    for (const s of this.shots) {
      s.t += dt; s.pos = along(s.pos, s.vel, dt);
      for (const t of [p, ...this.fighters]) if (t?.up && t.f && t.side !== s.side && dist(s.pos, t.chest) < t.r + 0.5) { this.hurt(t, s.dmg, s.src, { knock: 3 }); s.dead = true; break; }
      const gy = g.world.base(s.pos[0], s.pos[2]); if (s.t > 4 || (gy !== null && s.pos[1] < gy)) s.dead = true;
    }
    this.shots = this.shots.filter(s => !s.dead);
    if (p?.f && p.up && p.f.since > B.regenDelaySec && this.fight) p.hp = Math.min(p.maxHp, p.hp + B.regenPerSec * dt * (g.level === 0 ? 2 : p.hp < p.maxHp * 0.5 ? 1 : 0));
    this.hud = p && this.fight ? { hp: p.hp / p.maxHp, spirit: this.spirit, roar: clamp(1 - this.roarCool / B.roarCoolSec), roarLabel: this.style.label, combo: this.combo, left: this.foes(p).length + this.fight.queue.length,
      buttons: ['hit', 'heavy', 'dodge', ...(g.can('grab') ? ['grab'] : []), 'roar'] } : null;
  }
}
export const voiceOf = a => (a.side === 'hero' ? a.who : { guard: 'guard', captain: 'guard', merryman: 'merryman', villager: 'villager' }[a.who] || (/knight/.test(a.who) ? 'knight' : 'none'));
function separate(a, o, share) {
  const dx = a.pos[0] - o.pos[0], dz = a.pos[2] - o.pos[2], min = a.r + o.r, d = Math.hypot(dx, dz);
  if (d >= min || d < 1e-4) return; const k = (min - d) / d;
  a.pos[0] += dx * k * share; a.pos[2] += dz * k * share;
  if (share < 1 && o.brain && o.f) { o.pos[0] -= dx * k * (1 - share); o.pos[2] -= dz * k * (1 - share); }
}
