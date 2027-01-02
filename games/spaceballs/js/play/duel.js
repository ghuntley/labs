// One on one: Schwartz blades, locked blades and dodging blasts. See README.md.
import { clamp, damp, lerp, turn, vmix, v3 } from '../core/util.js';
import { FEEL, SWITCH, K, hpBar, healthBar, activity, damage, health, done, lose, use, want, dressed, sweep, say, cue, later, hold, emit, win, stop, slowmo, crowd, hint, flub, bonus, bag, strike, windUp, release, mood, clearTo, shove, knock, moving, stickDir, yawTo, flat, nav, push, keep, restore, gate, effort, ring, isSoft, seated } from './util.js';

const D = FEEL.duel;
const bladeColor = b => (b === 'saber' ? 0x40ff60 : b === 'saberGold' ? 0xffc040 : 0xffe0a0);

// Attacks the opponent can throw. `answer` is the intended reply.
const MOVES = {
  slash: { wind: D.windS, act: 'slash', answer: 'parry', dmg: 1, reach: 3, color: 0xffd040 },
  slash2: { wind: D.windS * 0.9, act: 'slash2', answer: 'parry', dmg: 1, reach: 3, color: 0xffd040 },
  thrust: { wind: D.windS, act: 'thrust', answer: 'parry', dmg: 1, reach: 3.6, lunge: 1, color: 0xffd040 },
  heavy: { wind: D.heavyWindS, act: 'slash3', answer: 'dodge', dmg: 1.5, reach: 3.2, color: 0xff3020 },
  charge: { wind: D.chargeWindS, act: 'shove', answer: 'dodge', dmg: 1.2, reach: 9, color: 0xff3020, far: true },
  zap: { wind: D.zapWindS, act: 'cast', answer: 'dodge', dmg: 1, reach: 99, color: 0x40ff60, far: true },
  feint: { wind: D.windS * 1.1, act: 'slash', answer: 'parry', dmg: 1, reach: 3, color: 0xffd040 },
};

// A camera that keeps both fighters in frame and out of the walls.
function duelCam(g, s, p, f, o = {}) {
  s.camSide = o.side || 0; s.camPick = 0; s.zoom = 0;
  g.cam.drive((c, dt) => {
    const sep = flat(p, f), mx = (p.x + f.x) / 2, mz = (p.z + f.z) / 2, base = yawTo(p, f), tall = g.aspect < 1;
    const off = (o.off ?? D.camSideRad) * (tall ? 0.45 : 1);
    const d = Math.max(D.camDistM, sep + 3.2) * (tall ? 1.25 : 1) * (1 - s.zoom * 0.18);
    const at = v3(mx, (p.y + f.y) / 2 + 1.15, mz);
    const spot = (side, k = 1) => { const y = base + side * off * k; return v3(mx - Math.sin(y) * d, at.y + D.camUpM - 1.15 + 0.3, mz - Math.cos(y) * d); };
    s.camPick -= dt;
    if (!dt || s.camPick <= 0) {
      s.camPick = 0.6;
      const room = (side, k) => g.world.cast(at, spot(side, k), 'cam', 0.2);
      if (!s.camSide) s.camSide = room(1, 1) >= room(-1, 1) - 0.05 ? 1 : -1;
      let k = 1;
      if (room(s.camSide, 1) < 0.7) { if (room(-s.camSide, 1) > 0.9 && (!dt || s.t - (s.flipAt ?? -9) > 4)) { s.camSide = -s.camSide; s.flipAt = s.t; } else k = 0.4; }
      s.camK = k;
    }
    const yaw = base + s.camSide * off * (s.camK ?? 1);
    s.cyaw = s.cyaw === undefined || !dt ? yaw : turn(s.cyaw, yaw, D.camPerS, dt);
    s.cd2 = !dt || s.cd2 === undefined ? d : damp(s.cd2, d, 3, dt);
    s.cat = !dt || !s.cat ? at : v3(damp(s.cat.x, at.x, 8, dt), damp(s.cat.y, at.y, 5, dt), damp(s.cat.z, at.z, 8, dt));
    const want = v3(s.cat.x - Math.sin(s.cyaw) * s.cd2, s.cat.y + D.camUpM - 0.85, s.cat.z - Math.cos(s.cyaw) * s.cd2);
    const fr = g.world.cast(s.cat, want, 'cam', 0.15);
    s.cfr = !dt || fr < (s.cfr ?? 1) ? fr : damp(s.cfr, fr, 3, dt);
    c.at = s.cat; c.pos = vmix(s.cat, want, Math.max(0.2, s.cfr < 1 ? s.cfr - 0.04 : 1)); c.fov = D.fovDeg;
    if (s.cfr < 0.6) c.fov = D.fovDeg + (0.6 - s.cfr) * 40;
  }, o.blend ?? 0.5);
}

export const duel = activity({
  id: 'duel', control: 'walk', buttons: { a: 'Strike', b: 'Parry', c: 'Dodge' }, stick: true, hint: 'Strike to wear down the guard. Parry as the ring closes. Dodge red attacks.',
  presets: { unarmed: { blade: null, zap: true }, brawl: { blade: null, foeBlade: null, lock: false } },
  init(g, s, o) {
    const p = g.player, f = s.f = g.thing(o.foe || 'helmet');
    Object.assign(s, { hp: o.hp || K.heroHp, max: o.foeHp || 100, cool: 0, parry: -1, parryAt: -9, roll: -1, cd: 1.4, wind: 0, open: 0, combo: 0, comboT: 0, chain: 0, guard: 0, zap: false, move: null, n: 0, re: 0, side: 1, late: 0, lock: null, locked: false, blocks: 0, parries: 0, swingId: 0, tired: 0 });
    s.fhp = o.start ? s.max * o.start : s.max; s.fhp0 = s.fhp;
    s.floor = s.max * (typeof o.until === 'number' ? o.until : 0);
    s.kept = keep(p); s.fkept = keep(f);
    const blade = o.blade === undefined ? 'saberGold' : o.blade, fb = o.foeBlade === undefined ? 'saber' : o.foeBlade;
    p.hold(blade); f.hold(fb); s.armed = !!blade; s.blades = /^saber/.test(blade || '') && /^saber/.test(fb || '');
    s.pc = o.color || bladeColor(blade); s.fc = o.foeColor || bladeColor(fb);
    s.swings = o.moves || (s.armed ? ['slash', 'slash2', 'slash3'] : ['punch', 'slap', 'kick']);
    f.stop(); f.leader = null;
    p.pose('guard'); f.pose('guard'); p.strafe = true; f.strafe = true;
    if (s.blades || /^saber/.test(fb || '')) { g.sfx('saberOn'); s.hum = hold(g, s, 'hum', 0.25); for (const a of [p, f]) if (/^saber/.test(a.held.R || '') && a.st.blade === 0) a.tween({ blade: 1 }, 0.3); }
    if (!s.armed && o.zap) { g.activity.buttons = { a: o.label || 'Shove', c: 'Dodge' }; if (!o.hint) g.hint('Dodge the blasts, then rush in and shove.', 6); }
    s.deck = o.attacks || (o.zap ? ['zap'] : ['slash', 'slash2', 'thrust', 'heavy', ...(o.zaps ? ['zap', 'zap'] : []), ...(g.diffI > 0 ? ['feint'] : []), ...(o.charge === false ? [] : ['charge'])]);
    s.canLock = SWITCH.bladeLock && (o.lock ?? (s.blades && !o.zap && (s.fhp0 - s.floor) >= 50));
    if (!o.keepCam) duelCam(g, s, p, f, { side: o.side });
    mood(f, 'smug', 2);
  },
  mid(g, s) { const p = g.player, f = s.f; return v3((p.x + f.x) / 2, p.y + Math.min(p.h, f.h) * 0.75, (p.z + f.z) / 2); },

  hurtFoe(g, s, n, big) {
    const f = s.f, p = g.player;
    s.fhp -= n * (s.o.dmgK || 1);
    f.do(big ? 'recoil' : 'hit', { speed: 1.3 }); mood(f, big ? 'surprise' : 'pain', 1);
    const at = f.chest;
    g.fx(s.armed ? 'sparks' : 'bonk', { at: s.armed ? at : f.head, color: s.armed ? s.pc : undefined, scale: big ? 1.4 : 1 });
    g.sfx(s.blades ? 'clash' : s.armed ? 'clang' : 'punch', { vol: 0.8, rate: big ? 0.85 : 1.05 });
    if (big && f.kind === 'helmet') { g.sfx('clang', { vol: 0.5, rate: 0.8 }); g.fx('stars', { at: f.head, scale: 0.8 }); }
    stop(g, big ? FEEL.stopHeavyS * 0.8 : FEEL.stopMidS * 0.7); g.shake(big ? FEEL.shakeMidK : FEEL.shakeLightK);
    knock(g, s, f, p, big ? 1.1 : 0.3, big ? 0.3 : 0.15);
    cue(s, 'hit', { at, big, a: f });
    say(g, s, 'hit');
  },
  stagger(g, s, t, why) {
    const f = s.f; s.open = s.open0 = t; s.openHits = 0; s.wind = 0; s.chain = 0; s.guard = 0; s.move = null; s.late = 0; f.stop();
    f.pose('stagger'); cue(s, 'open', { a: f });
    if (why) say(g, s, why);
  },

  update(g, s, dt, I) {
    const p = g.player, f = s.f, o = s.o, d = flat(p, f), w = win(g);
    s.cool -= dt; s.parry -= dt; s.roll -= dt; s.comboT -= dt; s.zoom = damp(s.zoom || 0, s.lock ? 1 : 0, 4, dt);
    if (s.comboT <= 0) s.combo = 0;
    if (s.lock) return this.lockStep(g, s, dt, I);
    const wasOpen = s.open > 0; s.open -= dt;
    if (wasOpen && s.open <= 0) { f.pose('guard'); s.cd = Math.max(s.cd, 0.6); knock(g, s, f, p, 0.8, 0.25); }
    if (!(s.move === 'charge' && s.rush)) f.yaw = turn(f.yaw, yawTo(f, p), 10, dt);
    if (s.roll <= 0) p.yaw = turn(p.yaw, yawTo(p, f), 14, dt);

    // parry
    const canParry = !!g.activity.buttons.b;
    if (canParry && use(I, 'b', s.parry < -D.parryCoolS || s.late > 0, 0.12)) {
      s.parry = D.parryS * w; s.parryAt = s.t; s.cool = Math.min(s.cool, 0.1); s.swingId++;
      strike(p, 'parry', 0.04, { len: 0.45 }); g.sfx('whoosh', { vol: 0.3, rate: 1.4 }); cue(s, 'guard');
    }
    // dodge (b also dodges when there is no parry)
    if ((use(I, 'c', s.roll < -D.dodgeCoolS, 0.15) || (!canParry && use(I, 'b', s.roll < -D.dodgeCoolS, 0.15)))) {
      s.roll = D.dodgeS; s.rollAt = s.t; s.swingId++; s.cool = Math.min(s.cool, 0.2);
      const ux = (f.x - p.x) / (d || 1), uz = (f.z - p.z) / (d || 1);
      const dir = stickDir(g, I) || { x: -uz * s.side + -ux * 0.3, z: ux * s.side - uz * 0.3 };
      let to = clearTo(g, p, dir.x, dir.z, D.dodgeM);
      if (flat(to, p) < 1) { s.side = -s.side; to = clearTo(g, p, -dir.x, -dir.z, D.dodgeM); }
      shove(g, s, p, to, D.dodgeS * 0.7); p.do('dodge', { speed: 1.3 }); g.sfx('whoosh', { vol: 0.5 }); g.fx('dust', { at: p, feet: true, scale: 0.5 });
      cue(s, 'dash');
    }
    // strike
    if ((want(I, 'a', 0.25) || (I.down.a && s.cool < -0.15)) && s.cool <= 0 && s.roll <= 0.1) {
      I.take('a', 0.25);
      const n = s.swings.length, i = s.combo % n, fin = i === n - 1 && n > 1;
      s.combo++; s.comboT = 1.0; s.cool = D.swingS * (fin ? 1.4 : 1); s.parry = Math.min(s.parry, 0);
      strike(p, s.swings[i], D.hitAtS, { len: s.cool + 0.1 });
      g.sfx(s.blades ? 'saberSwing' : 'whoosh', { vol: 0.5, rate: 0.95 + i * 0.08 });
      cue(s, 'swing', { a: p, i, c: s.pc });
      const reach = D.lungeM * (SWITCH.magnetism ? 1 : 0.6);
      if (d < reach) {
        if (d > D.gapM + 0.1) shove(g, s, p, clearTo(g, p, f.x - p.x, f.z - p.z, d - D.gapM), D.hitAtS + 0.02);
        const id = s.swingId;
        later(s, D.hitAtS, () => { if (id === s.swingId && !s.lock && !s.out && s.cutT === null) this.land(g, s, fin); });
      }
    }

    // the opponent
    if (s.rush) { if (this.rushStep(g, s, dt)) return; }
    else if (s.late > 0) {
      // a hair of grace after the blow, for late thumbs
      s.late -= dt;
      if (s.parry > 0) { s.late = 0; this.parried(g, s, true); }
      else if (s.late <= 0 && this.struck(g, s)) return;
    } else if (s.wind > 0) {
      s.wind -= dt;
      const M = MOVES[s.move];
      if (s.move === 'feint' && !s.feinted && s.wind < s.wind0 * 0.45) {
        s.feinted = true; s.wind = s.wind0 = D.chainWindS * 1.2 * Math.max(0.85, w); f.do('twirl', { speed: 2.2 }); g.sfx('squeak', { vol: 0.3 });
        later(s, 0.25, () => { if (s.wind > 0 && s.move === 'feint') windUp(f, 'slash2', s.wind); });
        if (!s.toldFeint) { s.toldFeint = 1; hint(g, s, 'A feint! Wait for the real swing.', 2.5); }
      }
      if (s.move === 'zap' && s.wind > 0.3) s.zapAt = { x: p.x, y: p.y, z: p.z };
      if (s.wind <= 0) {
        s.wind = 0;
        if (s.move === 'charge') { s.rush = { t: 0, dx: Math.sin(f.yaw), dz: Math.cos(f.yaw), left: Math.min(9, d + 2.5) }; f.pose('idle'); f.do('shove', { speed: 0.8 }); g.sfx('whoosh', { rate: 0.7 }); }
        else {
          release(f, s.move === 'feint' ? 'slash2' : M.act);
          cue(s, 'swing', { a: f, i: 1, c: s.fc });
          if (s.move === 'zap') {
            const to = v3(s.zapAt.x, s.zapAt.y + 1, s.zapAt.z);
            g.fx(o.zapFx || 'zap', { at: f.rel(0.2, f.h * 0.7, 0.5), to, color: o.zapColor }); g.fx('scorch', { at: s.zapAt }); g.sfx('zap'); f.pose('guard');
            cue(s, 'zap', { from: f.chest, at: to });
          } else { g.sfx(s.blades ? 'saberSwing' : 'whoosh', { vol: 0.5, rate: 0.8 }); if (d > 1.6 && d < 4.5) shove(g, s, f, clearTo(g, f, p.x - f.x, p.z - f.z, Math.min(M.lunge ? 2.5 : 1.2, d - 1.4)), 0.1); }
          if (this.resolve(g, s)) return;
        }
      }
    } else if (s.open <= 0 && !moving(s, f)) {
      s.re -= dt; s.cd -= dt;
      const ranged = !!o.zap;
      if (!ranged && d > 2.6) { if (!f.path || s.re <= 0) { s.re = 0.4; f.go(p, { near: 1.9, speed: D.foeMps * (d > 6 ? 1.3 : 1) }); } s.far = (s.far || 0) + dt; }
      else {
        s.far = 0;
        if (f.path && d < 2.2 && !s.circling) f.stop();
        if (!f.path) s.circling = false;
        if (!f.path && s.re <= 0 && s.cd > 0.5 && !ranged) {
          s.re = 1.2; const a = yawTo(p, f) + s.side * 0.6, q = { x: p.x + Math.sin(a) * 2.3, y: f.y, z: p.z + Math.cos(a) * 2.3 };
          if (!g.world.blocked(q.x, q.z, 0.4, f.y) && g.world.clearWalk(f, q)) { s.circling = true; f.go([q.x, q.z], { speed: 1.5, direct: true }); } else s.side = -s.side;
          if (g.rand() < 0.3 && !f.act && o.taunts !== false) { f.do(g.rand.pick(['taunt', 'point', 'laugh']), { upper: true }); }
        }
      }
      if (s.cd <= 0) {
        const mv = this.choose(g, s, d);
        if (mv) this.begin(g, s, mv);
      }
    }
    if (s.hum) s.hum.set(0.2 + (s.wind > 0 ? 0.15 : 0), 1 + (s.wind > 0 ? 0.15 : 0));

    // blade lock at the midpoint
    if (s.canLock && !s.locked && s.fhp <= lerp(s.fhp0, s.floor, o.lockAt ?? D.lockAtK) && s.fhp > s.floor && !s.rush) this.startLock(g, s);

    s.marks = s.wind > 0 ? [{ at: f, kind: 'warn' }] : [];
    this.hud(g, s);
    if (s.fhp <= s.floor) return this.over(g, s);
  },
  hud(g, s) {
    const p = g.player, f = s.f;
    s.bars = [healthBar(s.o.hpLabel || p.name, s.hp / s.maxHp), hpBar(s.o.foeLabel || f.name, s.fhp / s.max, '#e04848')];
    if (!s.o.zap && s.o.guardBar !== false) s.bars.push(hpBar(s.open > 0 ? 'Guard broken!' : 'Their guard', s.open > 0 ? s.open / s.open0 : 1 - s.guard / D.guardHits, s.open > 0 ? '#ffc040' : '#a0a8c0'));
  },
  over(g, s) {
    const p = g.player, f = s.f; s.fhp = Math.max(s.fhp, 0); this.hud(g, s);
    s.wind = 0; s.rush = null; f.stop(); stop(g, FEEL.stopHeavyS); slowmo(g, s); g.shake(FEEL.shakeHeavyK);
    g.fx('shockwave', { at: this.mid(g, s), scale: 0.4, color: s.pc }); cue(s, 'final', { at: this.mid(g, s) });
    knock(g, s, f, p, 1.6, 0.4);
    if (s.o.ko) f.do('knock'); else { f.pose('stagger'); f.do('recoil'); g.fx('stars', { at: f.head }); }
    mood(f, 'surprise', 2, 3); say(g, s, 'won');
    return done(g, s, health(s) + 0.1 + Math.min(0.15, s.parries * 0.03), { t: 1.3 });
  },

  choose(g, s, d) {
    const deck = s.deck.filter(m => MOVES[m]);
    if (s.o.zap && !s.o.attacks) return 'zap';
    const near = deck.filter(m => !MOVES[m].far), far = deck.filter(m => MOVES[m].far);
    if (d > 3.4) { if (far.length && (s.far > 1.2 || (d > 5 && s.n > 0))) return g.rand.pick(far); if (s.far > 5) { const q = clearTo(g, g.player, s.f.x - g.player.x, s.f.z - g.player.z, 2.5); s.f.place([q.x, q.y, q.z]); s.far = 0; } return null; }
    if (s.n === 0 && near.includes('slash')) return 'slash';
    if (s.n === 2 && near.includes('heavy')) return 'heavy';
    const pool = s.n < 2 ? near.filter(m => m !== 'feint') : deck.filter(m => m !== 'charge');
    s.pool ||= pool; if (s.poolN !== pool.length) { s.pool = pool; s.poolN = pool.length; }
    return pool.length ? bag(g, s, s.pool) : deck[0];
  },
  begin(g, s, mv, chained) {
    const f = s.f, p = g.player, M = MOVES[mv], w = Math.max(0.8, win(g));
    f.stop(); s.circling = false; f.face(p, true);
    s.move = mv; s.zap = mv === 'zap'; s.feinted = false; s.answer = M.answer; s.mc = M.color;
    const base = s.o.wind ? s.o.wind * (M.wind / D.windS) : M.wind;
    s.wind = s.wind0 = (chained ? D.chainWindS : base) * w;
    if (!chained) { s.n++; s.chain = M.answer === 'parry' && mv !== 'feint' && s.n > 1 && g.rand() < 0.4 * g.diff.foe ? (g.diffI > 1 ? 2 : 1) : 0; }
    s.zapAt = { x: p.x, y: p.y, z: p.z };
    if (mv === 'zap') { f.pose('castHold'); g.sfx('powerUp', { vol: 0.4, rate: 1.3 }); }
    else if (mv === 'charge') { f.pose('brace'); g.sfx('growl', { vol: 0.4 }); if (!s.toldCharge) { s.toldCharge = 1; hint(g, s, 'Here comes a charge. Dodge aside!', 2.5); } }
    else { f.pose('guard'); windUp(f, M.act, s.wind); g.sfx(mv === 'heavy' ? 'powerUp' : 'shimmer', { vol: 0.35, rate: mv === 'heavy' ? 0.8 : 1.2 }); }
    if (mv === 'heavy' && !s.toldHeavy) { s.toldHeavy = 1; hint(g, s, 'Red means heavy. Dodge it!', 3); }
    g.fx('flash', { at: f.head, color: M.color, scale: 0.5 });
    mood(f, mv === 'heavy' || mv === 'charge' ? 'anger' : 'menace', 1.2);
    cue(s, 'wind', { a: f, c: M.color }); say(g, s, 'attack');
  },
  land(g, s, fin) {
    const p = g.player, f = s.f, mid = this.mid(g, s);
    if (flat(p, f) > D.reachM + 1.2) return;
    if (s.open > 0) { this.hurtFoe(g, s, D.openDmg * (fin ? D.finishK : 1), fin); if (++s.openHits >= 3 || fin) { s.open = Math.min(s.open, 0.2); } return; }
    if (s.rush || s.late > 0) return;
    if (s.wind > 0) {
      // trading into a wind-up: light attacks can be interrupted early on, heavy ones cannot
      if (MOVES[s.move].answer === 'parry' && s.wind > s.wind0 * 0.5 && (s.interrupts = (s.interrupts || 0) + 1) % 3 === 1) { s.wind = 0; s.move = null; s.chain = 0; s.cd = 0.9; this.hurtFoe(g, s, D.chipDmg * 1.5); return; }
      g.fx('clang', { at: mid, scale: 0.7 }); g.sfx('clash', { vol: 0.5, rate: 1.3 }); return;
    }
    if (s.o.zap && !s.o.attacks) { // no blades between you: shoves land, then he blinks away
      this.hurtFoe(g, s, D.openDmg, fin); s.guard++;
      if (s.guard >= 2) { s.guard = 0; knock(g, s, f, p, 3, 0.4, 0.5); s.cd = 0.8; }
      return;
    }
    // blocked: wear the guard down
    s.guard += fin ? 1.5 : 1; s.blocks++;
    s.fhp -= D.chipDmg * 0.5 * (s.o.dmgK || 1);
    strike(f, s.armed ? 'parry' : 'dodge', 0.03, { len: 0.35 });
    g.fx('clang', { at: mid, color: s.pc }); g.sfx(s.blades || s.armed ? 'clash' : 'thud', { vol: 0.6, rate: 1.1 + s.guard * 0.05 });
    stop(g, FEEL.stopLightS * 0.7); cue(s, 'clash', { at: mid });
    knock(g, s, f, p, 0.25, 0.12);
    say(g, s, 'block');
    if (s.guard >= D.guardHits) {
      g.sfx('glass', { vol: 0.4 }); g.fx('stars', { at: f.head }); f.do('recoil'); bonus(g, s, 150, 'break', 'good');
      this.stagger(g, s, D.openS, 'break'); return;
    }
    if (s.blocks === 6 && !s.parries) hint(g, s, 'Parrying opens them up far faster than mashing.');
    s.cd = Math.min(s.cd, fin ? 0.35 : 0.7);
  },
  resolve(g, s) {
    const p = g.player, f = s.f, M = MOVES[s.move], d = flat(p, f);
    const perfect = s.t - s.parryAt <= D.parryPerfectS * win(g);
    if (s.move === 'zap') {
      if (s.roll > -0.1 || flat(p, s.zapAt) > 1.3) return this.evaded(g, s);
      return this.struck(g, s);
    }
    if (s.parry > 0 && (M.answer === 'parry' || perfect)) { this.parried(g, s, perfect); return false; }
    if (s.roll > -0.1 || d > M.reach) return this.evaded(g, s);
    if (s.parry > 0 && M.answer === 'dodge') { // blocking a heavy blow only halves it
      g.fx('clang', { at: this.mid(g, s), scale: 1.5 }); g.sfx('clash'); knock(g, s, p, f, 1.5, 0.3); s.half = true;
      hint(g, s, 'Too heavy to block. Dodge red attacks.', 2.5);
      return this.struck(g, s);
    }
    if (M.answer === 'parry' && g.activity.buttons.b && !g.auto) { s.late = D.parryLateS * win(g); return false; }
    return this.struck(g, s);
  },
  parried(g, s, perfect) {
    const f = s.f, mid = this.mid(g, s);
    s.parries++; s.parry = -D.parryCoolS; s.cool = 0; s.combo = 0;
    strike(g.player, 'parry', 0.02, { len: 0.35 }); f.do('recoil');
    g.fx('clang', { at: mid, scale: perfect ? 2 : 1.4, color: s.pc }); g.sfx('clash', { vol: 1 }); g.sfx('ricochet', { vol: 0.4 });
    stop(g, perfect ? FEEL.stopHeavyS : FEEL.stopMidS); g.shake(FEEL.shakeMidK);
    if (perfect) slowmo(g, s, 0.4, 0.35);
    g.rate(perfect ? 'perfect' : 'good', 0.4);
    s.hp = Math.min(s.maxHp, s.hp + (perfect ? 6 : 3));
    cue(s, 'parry', { at: mid, perfect }); mood(f, 'surprise', 1.5, 3);
    knock(g, s, f, g.player, 0.5, 0.2);
    this.stagger(g, s, D.openS * (perfect ? 1.25 : 1));
    say(g, s, 'parry');
    if (s.parries === 1) hint(g, s, 'Now strike back!', 2);
  },
  evaded(g, s) {
    const M = MOVES[s.move], f = s.f, dodged = s.roll > -0.25;
    if (dodged) { bonus(g, s, 100, 'dodge', 'good'); say(g, s, 'dodge'); }
    if (M.answer === 'dodge') {
      if (s.move === 'heavy') { g.fx('sparks', { at: f.rel(0, 0.1, 1.2), scale: 1.5 }); g.fx('scorch', { at: f.rel(0, 0, 1.2) }); g.shake(0.3); g.sfx('crash', { vol: 0.4 }); }
      if (dodged || s.move !== 'zap') { this.stagger(g, s, s.move === 'zap' ? 1.6 : 1.1); if (s.move === 'zap') { f.do('shake'); g.fx('fizzle', { at: f.rel(0.2, 1.2, 0.5) }); } return false; }
    }
    this.again(g, s); return false;
  },
  struck(g, s) {
    const p = g.player, f = s.f, M = MOVES[s.move] || MOVES.slash, o = s.o;
    const n = (o.foeDmg || D.foeDmg) * M.dmg * (s.half ? 0.5 : 1); s.half = false;
    p.do(M.dmg > 1.2 ? 'bump' : 'hit', { speed: 1.3 }); mood(p, 'pain', 1);
    g.sfx(s.move === 'zap' ? 'sizzle' : s.blades ? 'clash' : 'punch', { rate: 0.8 });
    g.fx(s.move === 'zap' ? 'smoke' : 'sparks', { at: p.chest, scale: 0.8 });
    knock(g, s, p, f, M.dmg > 1.2 ? 1.4 : 0.6, 0.25); s.swingId++; s.combo = 0;
    say(g, s, 'hurt');
    flub(g, s, M.answer === 'parry' ? 'Press Parry just as the closing ring meets the inner one.' : 'Dodge out of the way of red and green attacks.');
    if (damage(g, s, n)) return true;
    if (g.rand() < 0.3) mood(f, 'smug', 1.5);
    this.again(g, s); return false;
  },
  again(g, s) {
    if (s.chain > 0 && s.open <= 0) { s.chain--; this.begin(g, s, s.chain ? 'slash' : g.rand.pick(['slash2', 'thrust']), true); return; }
    s.move = null; s.zap = false; s.chain = 0;
    s.cd = g.rand.range(D.gapMinS, D.gapMaxS) / g.diff.foe * (s.o.pace ? 1 / s.o.pace : 1);
    if (s.f.loop !== 'guard') s.f.pose('guard');
  },
  rushStep(g, s, dt) {
    const R = s.rush, f = s.f, p = g.player, st = 13 * dt; R.t += dt; R.left -= st;
    const q = { x: f.x + R.dx * st, y: f.y, z: f.z + R.dz * st };
    const wall = g.world.blocked(q.x, q.z, 0.35, f.y);
    if (!wall) { f.x = q.x; f.z = q.z; f.y = g.world.ground(q.x, q.z, f.y + 0.5); }
    if (gate(s, 'rushDust', 0.1)) g.fx('dust', { at: f, feet: true, scale: 0.6 });
    if (!R.hit && flat(f, p) < 1.1 && s.roll <= 0) { R.hit = true; s.rush = null; f.pose('guard'); return this.struck(g, s); }
    if (wall || R.left <= 0) {
      s.rush = null; say(g, s, 'dodge'); bonus(g, s, 150, 'dodge', 'good');
      if (wall) { f.do('bonk'); g.sfx('clang'); g.sfx('boing', { vol: 0.5 }); g.shake(0.4); g.fx('bonk', { at: f.head, scale: 1.4 }); crowd(g, s, 'laugh', 0.4); cue(s, 'clash', { at: f.head }); }
      else { f.do('bump'); g.sfx('skid', { vol: 0.5 }); }
      g.fx('stars', { at: f.head }); this.stagger(g, s, 1.8, 'crash');
    }
    return false;
  },

  // blades bind and it becomes a shoving match
  startLock(g, s) {
    const p = g.player, f = s.f; s.locked = true; s.wind = 0; s.open = 0; s.move = null; s.late = 0; s.chain = 0; s.swingId++;
    f.stop(); const d = flat(p, f) || 1;
    shove(g, s, f, clearTo(g, f, p.x - f.x, p.z - f.z, Math.max(0, d - 1.3)), 0.2);
    if (d < 1.2) shove(g, s, p, clearTo(g, p, p.x - f.x, p.z - f.z, 1.3 - d), 0.2);
    p.face(f, true); f.face(p, true);
    s.lock = { v: 0.5, t: 0 }; s.saved = g.activity.buttons; g.activity.buttons = { a: 'Push!' };
    g.control = 'none'; p.ctl = null;
    p.pose('strain'); f.pose('strain'); mood(p, 'resolve', 4, 3); mood(f, 'anger', 4, 3);
    g.sfx('clash'); g.fx('clang', { at: this.mid(g, s), scale: 2 }); stop(g, FEEL.stopHeavyS);
    s.lockHum = hold(g, s, 'saberLock', 0.5);
    say(g, s, 'lock');
  },
  lockStep(g, s, dt, I) {
    const L = s.lock, p = g.player, f = s.f, w = win(g); L.t += dt;
    const e = effort(g, I, dt, 'a', 7) + effort(g, I, dt, 'b', 0);
    // holding also pushes, slowly, so nobody is locked out
    const held = I.down.a && !(g.o.holdToMash || g.assist || g.auto) ? dt * 2.5 : 0;
    if (e >= 1) { cue(s, 'clash', { at: this.mid(g, s) }); if (gate(s, 'lockSnd', 0.12)) g.sfx('clash', { vol: 0.3, rate: 1 + L.v * 0.5 }); g.shake(0.08); }
    if (L.t > 0.5) L.v += (e + held) * D.lockPerPress * w - D.lockPushPerS * g.diff.foe * dt * (L.t > D.lockS ? 0.3 : 1);
    L.v = clamp(L.v, 0.08, 1);
    if (gate(s, 'lockFx', 0.15)) g.fx('sparks', { at: this.mid(g, s), color: s.pc, scale: 0.8 });
    s.lean = (L.v - 0.5) * 2;
    ring(g, s, { kind: 'mash', b: 'a', label: s.o.lockLabel || 'Push back', v: L.v, t: L.t });
    this.hud(g, s);
    if (L.v >= 1 || L.t > D.lockS + 4) {
      const won = L.v >= 0.5; ring(g, s, null); s.lock = null; s.lockHum.stop(); s.lean = 0;
      g.activity.buttons = s.saved; g.control = 'walk'; p.pose('guard'); f.pose('guard');
      g.fx('shockwave', { at: this.mid(g, s), scale: 0.35, color: won ? s.pc : s.fc }); g.sfx('explode', { vol: 0.4, rate: 1.4 });
      if (won) { this.stagger(g, s, 1.4); this.hurtFoe(g, s, D.lockDmg, true); knock(g, s, f, p, 2.2, 0.4, 0.4); g.rate('perfect', 0.5); say(g, s, 'lockWon'); }
      else { knock(g, s, p, f, 2, 0.4); p.do('bump'); s.cd = 1.2; say(g, s, 'lockLost'); if (damage(g, s, (s.o.foeDmg || D.foeDmg) * 0.7)) return; }
    }
  },

  bot(g, s, I, dt) {
    const p = g.player, d = flat(p, s.f);
    if (s.lock) { I.down.a = true; return; }
    if (s.rush) { if (s.roll < -D.dodgeCoolS && d < 4) I.press('c'); return; }
    if (s.wind > 0) {
      const M = MOVES[s.move];
      if (s.move === 'feint' && !s.feinted) return;
      if (s.move === 'charge') return;
      if (s.wind < 0.12) I.press(M.answer === 'parry' && g.activity.buttons.b ? 'b' : 'c');
      return;
    }
    if (s.late > 0) { I.press('b'); return; }
    if (d > 2.6) nav(g, s, s.f, dt);
    else if (s.cool <= 0 && (s.open > 0 || g.quick || s.cd > 0.3 || s.o.zap)) I.press('a');
  },
  end(g, s) {
    const f = s.f, p = g.player; f.stop(); f.strafe = false;
    if (f.loop === 'stagger' || f.loop === 'strain' || f.loop === 'castHold' || f.loop === 'brace') f.pose('guard');
    if (p && p.loop === 'strain') p.pose('guard');
    if (s.o.sheathe) { restore(s.kept); restore(s.fkept); }
  },
});

// ------------------------------------------------------------ dodge
const G = FEEL.dodge;
export const dodge = activity({
  id: 'dodge', control: 'walk', buttons: { b: 'Dive' }, stick: true, hint: 'Keep out of the marked spots. Dive clear at the last moment for style.',
  init(g, s, o) {
    Object.assign(s, { hp: o.hp || K.heroHp, cd: 0.8, zones: [], n: 0, roll: -1, need: o.n || (o.dur ? Math.max(1, Math.round(o.dur / (o.every || G.everyS))) : G.n), close: 0, dodged: 0 });
    s.src = o.from ? g.thing(o.from, true) : null; s.kept = keep(s.src?.isActor ? s.src : null);
    s.color = o.color ?? (o.fx === 'zapGold' ? 0xffc040 : !o.fx || o.fx === 'zap' ? 0x40ff60 : 0xff4020);
    s.patterns = o.patterns || (o.pattern ? [o.pattern] : s.need >= 6 ? ['one', 'one', 'line', 'one', 'ring', 'lead', 'cross'] : ['one', 'lead', 'one']);
    s.home = { x: g.player.x, y: g.player.y, z: g.player.z };
    if (!o.keepCam && g.cam.mode === 'follow') { const b = { ...(g.heroCam || {}) }; if (!b.fixed) { delete b.yaw; if (s.src) b.yaw = yawTo(g.player, g.pos(s.src)); } g.cam.follow({ ...b, dist: Math.max(b.dist || 0, g.set.room ? 5.5 : 7.5), pitch: 0.62, shoulder: 0, ...(o.cam || {}), blend: 0.6 }); }
  },
  zone(g, s, x, z, delay = 0, main) {
    const o = s.o, p = g.player, r = o.r || G.rM;
    if (!main && g.world.blocked(x, z, 0.1, p.y)) return;
    const y = g.world.ground(x, z, p.y + 0.5), T = (o.wind || G.windS) * g.diff.window * (g.assist ? 1.25 : 1) + delay;
    const pr = dressed(g, s, 'zone', { at: [x, y + 0.04, z], size: [r * 2, 0.1, r * 2], color: o.zoneColor || 0xff3020 });
    const Z = { x, y, z, t: T, T, r, pr, src: s.src, main }; pr.data.z = Z; s.zones.push(Z); return Z;
  },
  update(g, s, dt, I) {
    const p = g.player, o = s.o; s.roll -= dt;
    if ((want(I, 'b', 0.15) || want(I, 'a', 0.15)) && s.roll < -G.diveCoolS) {
      I.take('b', 0.15); I.take('a', 0.15);
      s.roll = G.diveS;
      let dir = stickDir(g, I);
      if (!dir) { const z = s.zones.find(z => flat(z, p) < z.r + 0.3); dir = z && flat(z, p) > 0.2 ? { x: p.x - z.x, z: p.z - z.z } : { x: Math.cos(p.yaw), z: -Math.sin(p.yaw) }; }
      let to = clearTo(g, p, dir.x, dir.z, G.diveM);
      if (flat(to, p) < 1.5) for (let i = 1; i < 8; i++) { const a = Math.atan2(dir.x, dir.z) + i * 0.8 * (i % 2 ? 1 : -1) * 0.5 + (i > 4 ? 3 : 0), q = clearTo(g, p, Math.sin(a), Math.cos(a), G.diveM); if (flat(q, p) > flat(to, p) + 0.6) to = q; }
      if (flat(to, p) > 0.3) p.yaw = yawTo(p, to);
      shove(g, s, p, to, G.diveS * 0.85); p.do('roll', { speed: 1.7 }); g.sfx('whoosh', { vol: 0.5 }); g.fx('dust', { at: p, feet: true, scale: 0.6 });
      s.diveFrom = s.zones.find(z => flat(z, p) < z.r) || null;
    }
    if ((s.cd -= dt) <= 0 && s.n < s.need) {
      const ramp = 1 - 0.25 * (s.n / s.need);
      s.cd = (o.every || G.everyS) / g.diff.foe * ramp; s.n++;
      const src = s.src; if (src?.isActor) { src.face(p); src.pose(o.pose || 'castHold'); }
      const pat = s.n === 1 ? 'one' : s.patterns[(s.n - 1) % s.patterns.length], r = o.r || G.rM;
      const from = src ? g.pos(src) : { x: p.x + 1, z: p.z }, a = yawTo(from, p), ux = Math.sin(a), uz = Math.cos(a);
      if (pat === 'lead') this.zone(g, s, ...((q => [q.x, q.z])(clearTo(g, p, p.vx, p.vz, Math.min(2.5, Math.hypot(p.vx, p.vz) * 0.6)))), 0, true);
      else this.zone(g, s, p.x, p.z, 0, true);
      if (pat === 'line') for (const k of [-2, -1, 1, 2]) this.zone(g, s, p.x - uz * k * r * 1.5, p.z + ux * k * r * 1.5, Math.abs(k) * 0.12);
      if (pat === 'cross') for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) this.zone(g, s, p.x + (ux * i - uz * j) * r * 1.7, p.z + (uz * i + ux * j) * r * 1.7, 0.25);
      if (pat === 'ring') { const gapA = g.rand() * 6.28; for (let i = 1; i < 6; i++) { const b = gapA + i * Math.PI / 3; this.zone(g, s, p.x + Math.sin(b) * r * 2.6, p.z + Math.cos(b) * r * 2.6, 0.5); } s.cd += 0.5; }
      if (pat === 'rain') for (let i = 0; i < 4; i++) { const b = g.rand() * 6.28, m = g.rand.range(2.5, 5); this.zone(g, s, p.x + Math.sin(b) * m, p.z + Math.cos(b) * m, 0.1 * i); }
      g.sfx('powerUp', { vol: 0.3, rate: 1.4 }); say(g, s, 'warn');
    }
    let hitNow = false, mainDone = null;
    s.zones = s.zones.filter(z => {
      if ((z.t -= dt) > 0) return true;
      const to = v3(z.x, z.y + 0.3, z.z), from = z.src ? (z.src.isActor ? z.src.rel(0.25, z.src.h * 0.72, 0.5) : g.cam.P(z.src)) : v3(z.x, z.y + 20, z.z);
      if (z.src?.isActor && z.main) { z.src.pose('idle'); strike(z.src, o.act || 'cast', 0.03); }
      if (z.main || !o.fx || gate(s, 'zfx', 0.05)) g.fx(o.fx || 'zap', { at: from, to, color: o.color });
      g.fx('scorch', { at: to }); if (z.main || gate(s, 'zsnd', 0.12)) { g.sfx(o.sfx || 'zap', { vol: z.main ? 0.9 : 0.4 }); g.shake(0.15); }
      cue(s, 'blast', { at: to, r: z.r, from }); z.pr.remove();
      const m = flat(p, z);
      if (m < z.r * G.hurtK + 0.15 && s.roll <= 0) hitNow = true;
      else if (z.main || s.diveFrom === z) mainDone = { z, close: m < z.r + G.perfectM || s.diveFrom === z };
      return false;
    });
    if (hitNow && s.mercy <= 0) {
      p.do('hit'); g.fx('smoke', { at: p, scale: 0.7 }); mood(p, 'pain', 1, 3); s.mercy = 0;
      if (o.zap !== false && (!o.fx || o.fx.startsWith('zap'))) { p.effect('flash', 1); later(s, 0.15, () => p.effect('flash', 0)); }
      say(g, s, 'hurt'); flub(g, s, 'Move as soon as the circle appears, or dive.');
      if (damage(g, s, o.dmg || G.dmg, { sfx: 'sizzle' })) { p.effect('flash', 0); return; }
    } else if (mainDone && !hitNow) {
      s.dodged++; g.award(100, 'dodge');
      if (mainDone.close) { s.close++; bonus(g, s, 100, 'close', 'perfect'); g.sfx('good', { vol: 0.4 }); say(g, s, 'close'); if (s.close % 3 === 0) slowmo(g, s, 0.5, 0.3); }
      if (s.src?.isActor && s.dodged % 4 === 0 && !s.zones.length) { later(s, 0.3, () => { if (!s.zones.length) { s.src.do(g.rand.pick(['stomp', 'tantrum', 'shake']), { speed: 1.5 }); mood(s.src, 'anger'); } }); }
      say(g, s, 'dodged');
    }
    s.bars = [healthBar(o.hpLabel || p.name, s.hp / s.maxHp)]; s.count = `${s.n}/${s.need}`;
    if (s.n >= s.need && !s.zones.length) return done(g, s, health(s) + s.close * 0.03, { fn: () => { if (s.src?.isActor) { s.src.pose('idle'); s.src.do('tantrum'); } } });
  },
  bot(g, s, I, dt) {
    const p = g.player, danger = (x, z, pad = 0.5) => s.zones.some(z => Math.hypot(x - z.x, z.z - z.z) < z.r + pad);
    if (!danger(p.x, p.z, 0.6)) { s.safe = null; return; }
    if (!s.safe || danger(s.safe.x, s.safe.z, 0.3)) {
      const b = g.world.bounds, c = s.o.center ? g.pos(s.o.center) : s.src ? g.pos(s.src) : { x: (b[0] + b[2]) / 2, z: (b[1] + b[3]) / 2 };
      let best = null, bs = 1e9;
      for (const r of [2.2, 3.2, 4.5, 6]) for (let i = 0; i < 16; i++) {
        const a = i / 16 * 6.283, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
        if (danger(x, z, 0.7) || g.world.blocked(x, z, 0.4, p.y) || !g.world.clearWalk(p, { x, z })) continue;
        const sc = r + Math.abs(flat({ x, z }, c) - 6) * 0.3; if (sc < bs) { bs = sc; best = { x, z }; }
      }
      s.safe = best;
    }
    const soon = s.zones.some(z => z.t < 0.3 && flat(z, p) < z.r);
    if (s.safe) push(g, I, s.safe.x - p.x, s.safe.z - p.z);
    if ((soon || !s.safe) && s.roll < -G.diveCoolS) I.press('b');
  },
  end(g, s) { sweep(s); if (g.player) g.player.effect('flash', 0); if (s.kept && !s.kept.a.gone && ['castHold', 'idle', s.o.pose].includes(s.kept.a.loop)) s.kept.a.pose(s.kept.loop); },
});

// ------------------------------------------------------------ tug of war
const U = FEEL.tug;
export const tug = activity({
  id: 'tug', buttons: { a: 'Heave' }, stick: false, hint: 'Mash or hold to win the struggle. Push through their surges.',
  presets: { knot: { style: 'knot', label: 'Pull!', pull: true }, lock: { style: 'lock', label: 'Push!' }, arm: { style: 'arm', label: 'Strain!' } },
  init(g, s, o) {
    const p = s.a = o.who ? g.thing(o.who) : g.player, f = s.f = o.foe ? g.thing(o.foe, true) : null;
    Object.assign(s, { v: o.start ?? U.startK, surge: 0, warn: 0, next: U.surgeEveryS * 0.8, presses: 0, kick: 0, low: 1 });
    s.style = o.style || (f && /^saber/.test(p?.held.R || '') ? 'lock' : f ? 'knot' : 'strain');
    s.pull = o.pull ?? s.style === 'knot';
    s.label = o.label || (s.pull ? 'Heave!' : 'Push!');
    g.activity.buttons = { a: s.label };
    s.ka = keep(p); s.kf = keep(f?.isActor ? f : null);
    if (o.blade && p) p.hold(o.blade); if (o.foeBlade && f?.isActor) f.hold(o.foeBlade);
    const pose = o.pose || (s.pull ? 'pull' : s.style === 'lock' ? 'strain' : 'push');
    for (const a of [p, f]) if (a?.isActor && o.pose !== null && !seated(a)) a.pose(pose);
    if (p && f) { if (!seated(p)) p.face(f); if (f.isActor && !seated(f)) f.face(p); s.pa = { x: p.x, y: p.y, z: p.z }; s.pf = { x: f.x, y: f.y, z: f.z }; }
    if (p) mood(p, 'resolve', 20, 3); if (f?.isActor) mood(f, 'anger', 20, 3);
    if (p && f && !o.keepCam && o.cam !== false) { if (o.cam) g.cam.shot(o.cam); else if (f.isActor) duelCam(g, s, p, f, { off: 1.35 }); }
    else if (o.cam) g.cam.shot(o.cam);
    if (o.beam) s.em = emit(g, s, o.beam.fx || 'schwartzGold', g.thing(o.beam.from, true) || o.beam.from, { to: o.beam.to, off: o.beam.off || [0.2, 1.3, 0.5], scale: o.beam.scale });
    s.hum = hold(g, s, o.loop || (s.style === 'lock' || s.style === 'knot' ? 'saberLock' : 'strain'), 0.4);
    s.panel = { kind: 'meter', look: 'tug', v: s.v, lo: 0.5, hi: 1, label: o.meter || '', s };
  },
  at(g, s) { const a = s.a, f = s.f; if (a && f) { const k = 0.35 + s.v * 0.3; return v3(lerp(a.x, f.x, s.pull ? 0.5 : k), a.y + 1.25, lerp(a.z, f.z, s.pull ? 0.5 : k)); } return a ? a.chest : g.cam.at; },
  update(g, s, dt, I) {
    const o = s.o, w = 1 + (win(g) - 1) * 0.5, max = (o.maxT || o.dur || U.maxS);
    let e = effort(g, I, dt, 'a', U.holdPerS / U.perPress) + (I.take('b') ? 1 : 0) + (I.take('c') ? 1 : 0);
    const auto = g.o.holdToMash || g.assist || g.auto;
    s.bank = Math.min(0.15, (s.bank || 0) + e * (o.per || U.perPress) * w);
    const cap = U.maxGainPerS * w * dt * (s.t > max ? 2 : 1), take = Math.min(s.bank, cap); s.bank -= take;
    const gain = Math.max(take, !auto && I.down.a ? U.holdPerS * 0.8 * w * dt : 0);
    if (e >= 1) { s.presses++; s.kick = 1; g.emit('mash', { v: s.v }); if (gate(s, 'tugSnd', 0.1)) g.sfx(o.sfx || (s.style === 'lock' || s.style === 'knot' ? 'clash' : 'creak'), { vol: 0.35, rate: 0.8 + s.v * 0.6 }); g.shake(0.06); cue(s, 'heave', { at: this.at(g, s) }); if (s.a && s.presses % 6 === 0) g.fx('sweat', { at: s.a.head }); }
    s.kick = damp(s.kick, 0, 10, dt);
    // the other side surges now and then, with warning
    if (o.surges !== false) {
      s.next -= dt;
      if (s.next <= U.surgeWarnS && !s.warn && s.surge <= 0) { s.warn = 1; g.sfx('growl', { vol: 0.35 }); if (s.f?.isActor) mood(s.f, 'outrage', 2, 3); cue(s, 'warn'); say(g, s, 'surge'); }
      if (s.next <= 0) { s.warn = 0; s.surge = 1.1; s.next = U.surgeEveryS * g.rand.range(0.9, 1.4); g.shake(0.25); }
      s.surge -= dt;
    }
    // tire the opponent out over time so every struggle ends
    const tire = clamp(1.2 - s.t / max, 0.15, 1.2);
    const pushK = (o.push ?? 1) * U.pushPerS * (1 + (g.diff.foe - 1) * 0.5) * tire * (s.surge > 0 ? U.surgeK : 1) * (g.assist ? 0.6 : 1);
    if (s.t > 0.6) s.v += gain - pushK * dt;
    s.low = Math.min(s.low, s.v);
    if (s.v <= 0) {
      if (o.hard && !isSoft(g, s)) return lose(g, s, 'Cut! Out-muscled.', 0.3);
      s.v = 0.02; if (gate(s, 'lowHint', 5)) { hint(g, s, `Keep tapping ${s.label.replace('!', '')}!`, 2.5); say(g, s, 'slipping'); }
    }
    s.v = Math.min(1, s.v);
    s.panel.v = s.v; s.panel.surge = s.surge > 0 ? 1 : s.warn ? 0.5 : 0;
    ring(g, s, { kind: 'mash', b: 'a', label: s.label, v: s.v, t: s.t });
    s.hum.set(0.3 + s.kick * 0.2, 0.85 + s.v * 0.4);
    if (s.em) s.em.k = 0.4 + s.v * 0.6;
    if (s.pa && o.shift !== false) {
      const k = (s.v - 0.5) * (o.shift ?? 0.5), dx = s.pf.x - s.pa.x, dz = s.pf.z - s.pa.z, l = Math.hypot(dx, dz) || 1, m = (s.pull ? -k : k);
      s.m = damp(s.m || 0, m, 6, dt);
      for (const [a, q, sg] of [[s.a, s.pa, 1], [s.f, s.pf, s.pull ? -1 : 1]]) if (a.isActor && !a.fixed && !seated(a) && !a.attach) { const n = { x: q.x + dx / l * s.m * sg, y: q.y, z: q.z + dz / l * s.m * sg }; g.world.collide(n, 0.3); a.x = n.x; a.z = n.z; }
    }
    if ((s.style === 'lock' || s.style === 'knot') && s.f && gate(s, 'tugFx', 0.2)) g.fx('sparks', { at: this.at(g, s), scale: 0.7 });
    o.onK?.(g, s, s.v);
    if (s.v >= 1) {
      const at = this.at(g, s); s.panel = null;
      g.fx(o.fx || 'shockwave', { at, scale: 0.4, color: 0xffc040 }); g.sfx(o.winSfx || (s.pull ? 'pop' : 'explode'), { vol: 0.7 }); g.sfx('boing', { vol: 0.5 });
      stop(g, FEEL.stopHeavyS); g.shake(FEEL.shakeHeavyK); cue(s, 'snap', { at });
      if (s.f?.isActor && s.a && !seated(s.f)) { const ko = o.ko ?? s.pull; s.f.pose(ko ? 'idle' : 'stagger'); s.f.do(o.foeAct || (ko ? 'knock' : 'recoil')); knock(g, s, s.f, s.a, 1.5, 0.45, ko ? 0.3 : 0); if (ko) later(s, 0.45, () => g.sfx('thud')); }
      if (s.a && !seated(s.a)) { s.a.pose('idle'); if (s.pull && s.f) { s.a.do(o.act || 'bump'); knock(g, s, s.a, s.f, 1.2, 0.4); } else s.a.do(o.act || 'cheerOnce'); }
      say(g, s, 'won'); crowd(g, s, 'laugh', 0.4, true);
      return done(g, s, clamp(1.5 - s.t / max, 0.45, 1) - (s.low < 0.15 ? 0.15 : 0), { t: 1.3 });
    }
  },
  bot(g, s, I, dt) { s.bt = (s.bt || 0) - dt; if (s.bt <= 0 && (g.quick || s.t > 0.8)) { s.bt = g.quick ? 0.08 : 0.14; I.press('a'); } },
  end(g, s) {
    for (const k of [s.ka, s.kf]) if (k && !k.a.gone) { if (['pull', 'push', 'strain', 'stagger'].includes(k.a.loop)) k.a.pose(k.loop); k.a.feel(k.a.o.mood || null); if (s.o.sheathe) restore(k, { loop: false }); }
  },
});
