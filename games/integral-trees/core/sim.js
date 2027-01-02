// Flight and combat. One simulation serves the campaign, offline skirmish and the hub.
import { T, W, CLASSES, FRAMES, FOES, DIFF } from './tuning.js';
import { clamp, len, sub, add, madd, scale, norm, dot, cross, dist, acc, copy, fwd, upv, right, qrot, qinv, qlook, qturn, qi, rng, intercept, perp } from './math.js';
import { think } from './ai.js';

export const idle = () => ({ mx: 0, my: 0, mz: 0, yaw: 0, pitch: 0, roll: 0, jet: false, drift: false, fire: false, alt: false, line: false, dash: false, melee: false, use: false, swap: -1 });

export class Sim {
  constructor(world, o = {}) {
    this.w = world; this.r = rng(o.seed || 1); this.t = 0; this.tick = 0;
    this.bodies = []; this.shots = []; this.events = []; this.nextId = 1;
    this.mode = o.mode || 'story'; this.diff = DIFF[o.diff] || DIFF.normal;
    this.rules = o.rules || null; this.god = false; this.dmgMul = 1; this.mirror = false;
    this.me = null;
  }
  ev(k, o = {}) { if (this.events.length < 400) this.events.push({ k, ...o }); }
  get(id) { for (const b of this.bodies) if (b.id === id) return b; return null; }

  spawn(o) {
    const def = o.def || (o.cls ? CLASSES[o.cls] : o.frame ? FRAMES[o.frame] : FOES[o.foe]) || FRAMES.flier;
    const human = !!o.human;
    const hp = (o.hp ?? def.hp) * (!human && o.team !== 0 && this.mode === 'story' ? this.diff.hp : 1);
    const kit = (o.kit || def.kit || [def.gun, def.gun2].filter(Boolean)).slice();
    const b = {
      id: o.id ?? this.nextId++, team: o.team ?? 1, def, kind: o.foe || o.cls || o.frame || 'body', cls: o.cls, foe: o.foe, frame: o.frame,
      p: [...(o.p || [0, 0, 0])], v: [...(o.v || [0, 0, 0])], q: o.q ? [...o.q] : o.face ? qlook(sub(o.face, o.p || [0, 0, 0]), o.up || this.w.up) : qi(),
      pp: null, pq: null, hp, max: hp, en: def.energy ?? 100, maxEn: def.energy ?? 100, r: o.r ?? def.r, mass: def.mass || 1, speed: o.speed ?? def.speed,
      kit, wi: 0, ammo: kit.map(k => W[k].ammo || 999), cd: 0, buf: 0, dashCd: 0, dashBuf: 0, carry: 0, enT: 0, meleeCd: 0,
      line: null, lineCd: 0, in: idle(), human, remote: !!o.remote, alive: true, mercy: 0, hurtT: 9, burn: 0, burnBy: 0, slow: 0, shield: 0,
      ai: o.ai || def.ai || null, brain: { t: 0, cd: 1 + this.r() * 1.5, seen: 0, strafe: [1, 0, 0], st: 0, state: 'move', home: [...(o.p || [0, 0, 0])] },
      name: o.name || def.name, look: o.look, tag: o.tag, kills: 0, deaths: 0, score: 0, age: 0, skim: false, jetting: false, firing: 0, flash: 0, fixed: !!def.fixed,
      ...o.x,
    };
    b.pp = [...b.p]; b.pq = [...b.q];
    if (b.id >= this.nextId) this.nextId = b.id + 1;
    this.bodies.push(b); return b;
  }
  remove(b) { b.gone = true; b.alive = false; }
  hostile(a, b) { return a.team !== b.team && a.team !== 9 && b.team !== 9 && !a.crowd === !b.crowd; }

  // ------------------------------------------------------------ step
  step(dt) {
    this.t += dt; this.tick++;
    this.tokens = 0;
    for (const b of this.bodies) if (b.alive && b.brain.token) this.tokens++;
    for (const b of this.bodies) {
      copy(b.pp, b.p); b.pq[0] = b.q[0]; b.pq[1] = b.q[1]; b.pq[2] = b.q[2]; b.pq[3] = b.q[3];
      if (!b.alive) continue;
      b.age += dt; b.flash = Math.max(0, b.flash - dt); b.firing = Math.max(0, b.firing - dt); if (b.shotT > 0 && !b.remote) b.shotT -= dt;
      b.mercy -= dt; b.shield -= dt; b.slow -= dt; b.hurtT += dt;
      if (!b.human && !b.remote && !this.mirror && b.ai) think(this, b, dt);
      if (!b.remote && (!this.mirror || b === this.me)) { this.fly(b, dt); this.arms(b, dt); }
      else if (b.remote && !this.mirror && (b.extrap || 0) < 0.2) { b.extrap = (b.extrap || 0) + dt; acc(b.p, b.v, dt); }
      if (!this.mirror) {
        if (b.burn > 0) { b.burn -= dt; this.damage(b, (b.burnDps || 5) * dt, this.get(b.burnBy), 'burn', true); }
        if (T.on.regen && b.alive && b.hurtT > T.regenDelayS && b.hp < b.max && (b.human || b.cls) && !b.noRegen) b.hp = Math.min(b.max, b.hp + T.regenPerS * dt);
      }
    }
    this.stepShots(dt);
    this.rules?.step(this, dt);
    if (this.bodies.some(b => b.gone)) this.bodies = this.bodies.filter(b => !b.gone);
  }

  // ------------------------------------------------------------ flight
  fly(b, dt) {
    const I = b.in, w = this.w;
    if (I.yaw || I.pitch || I.roll) { qturn(b.q, I.yaw, I.pitch, I.roll); I.yaw = I.pitch = I.roll = 0; }
    if (b.fixed) { b.jetting = false; if (b.lineFromRest) this.stepLine(b, dt, fwd(b.q)); return; }
    const f = fwd(b.q), u = upv(b.q), rt = right(b.q);
    let wish = [rt[0] * I.mx + u[0] * I.my + f[0] * I.mz, rt[1] * I.mx + u[1] * I.my + f[1] * I.mz, rt[2] * I.mx + u[2] * I.my + f[2] * I.mz];
    let wl = len(wish); if (wl > 1) { wish = scale(wish, 1 / wl); wl = 1; }
    const zone = w.zones.length ? w.zoneAt(b.p) : null;
    b.wet = zone?.kind === 'water';
    let cruise = b.speed * (b.slow > 0 ? 0.6 : 1) * (b.carryFlag ? T.carrierSpeedMul : 1) * (b.wet ? T.waterSpeedMul : 1) * (b.speedMul || 1);
    const v = b.v;

    // skimming: close to a surface and moving along it
    const n = [0, 1, 0]; const gap = (b.human || b.cls) ? w.sd(b.p, n) - b.r : 99;
    let sp = len(v);
    b.skim = T.on.skim && gap < T.skimRangeM && sp > cruise * 0.8;
    b.near = gap < 2.5;
    if (b.skim) cruise *= T.skimBonus;

    // dash
    b.dashCd -= dt; b.carry -= dt;
    if (I.dash) { b.dashBuf = T.on.buffer ? T.dashBufferS : 1e-4; I.dash = false; }
    if (b.dashBuf > 0) {
      b.dashBuf -= dt;
      if (T.on.dash && b.dashCd <= 0 && b.en >= T.dashCost * 0.6) {
        const d = wl > 0.1 ? norm(wish) : f;
        const along = dot(v, d); acc(v, d, Math.max(T.dashSpeed * 0.5, T.dashSpeed - Math.max(0, along) * 0.4));
        b.en = Math.max(0, b.en - T.dashCost); b.enT = T.energyDelayS; b.dashCd = T.dashCooldownS; b.carry = T.dashCarryS; b.dashBuf = 0;
        this.ev('dash', { id: b.id, d });
      } else if (b.dashBuf <= 0 && b.human) this.ev('refuse', { id: b.id, why: 'dash' });
    }

    // jets
    const wantJet = I.jet && !b.noJet;
    if (wantJet && !b.jetting && b.en < T.jetMinEnergy && b.human && !b.jetHeld) this.ev('refuse', { id: b.id, why: 'jet' });
    b.jetHeld = wantJet;
    b.jetting = wantJet && (b.jetting ? b.en > 0 : b.en >= T.jetMinEnergy);
    sp = len(v);
    if (b.jetting) {
      const d = wl > 0.1 ? norm(wish) : f, top = cruise * T.jetMaxMul;
      const along = dot(v, d);
      if (along < top) acc(v, d, Math.min(T.jetAccel * (b.jetMul || 1) * dt, top - along));
      // bend sideways drift into the jet
      const side = madd(v, d, -along); acc(v, side, -Math.min(1, 1.2 * dt));
      if (!b.freeJet) b.en = Math.max(0, b.en - T.jetCost * dt);
      b.enT = T.energyDelayS;
    } else {
      b.enT -= dt;
      if (b.enT <= 0) b.en = Math.min(b.maxEn, b.en + T.energyRegen * (b.skim || b.near ? T.skimRegenMul : 1) * dt);
      const tethered = b.line && b.line.on;
      if (I.drift || tethered || b.carry > 0 || b.ballistic) {
        if (!b.ballistic) acc(v, wish, (tethered ? T.driftSteer * 2 : T.driftSteer) * dt);
        const k = Math.exp(-T.driftDrag * dt); v[0] *= k; v[1] *= k; v[2] *= k;
        acc(v, w.tide, dt);
      } else if (T.on.carry && sp > cruise * 1.05) {
        // carried speed: keep it, steer it, bleed it slowly
        const dir = scale(v, 1 / sp);
        let drag = (wl > 0.1 ? T.carryDrag : T.idleDrag) * (b.skim ? T.skimDragMul : 1);
        if (wl > 0.1) {
          const wd = scale(wish, 1 / wl), c = dot(wd, dir);
          if (c < -0.3) { acc(v, wd, T.turnAccel * dt); drag = 0; }
          else {
            const nd = norm(madd(dir, madd(wd, dir, -c), T.carveRate * dt));
            const ns = cruise + (sp - cruise) * Math.exp(-drag * dt);
            v[0] = nd[0] * ns; v[1] = nd[1] * ns; v[2] = nd[2] * ns; drag = 0;
          }
        }
        if (drag) { const ns = (cruise + (sp - cruise) * Math.exp(-drag * dt)) / sp; v[0] *= ns; v[1] *= ns; v[2] *= ns; }
      } else {
        const dv = [wish[0] * cruise - v[0], wish[1] * cruise - v[1], wish[2] * cruise - v[2]], dl = len(dv);
        const rate = (wl < 0.1 ? T.brakeAccel : dot(dv, v) < 0 && dot(wish, v) < 0 ? T.turnAccel : T.cruiseAccel) * (b.accelMul || 1) * Math.max(1, cruise / 22);
        if (dl > 1e-6) acc(v, dv, Math.min(1, rate * dt / dl));
      }
    }
    if (b.wet) { const k = Math.exp(-T.waterDrag * (sp > cruise ? 1 : 0.1) * dt); v[0] *= k; v[1] *= k; v[2] *= k; }
    else if (zone?.kind === 'foliage') { const k = Math.exp(-T.foliageDrag * dt); v[0] *= k; v[1] *= k; v[2] *= k; }
    if (w.wind[0] || w.wind[1] || w.wind[2]) acc(v, w.wind, dt * (b.windK ?? 1));
    if (b.flow) acc(v, b.flow, dt);

    this.stepLine(b, dt, f);

    sp = len(v); if (sp > T.hardMaxSpeed && !b.ballistic) { const k = T.hardMaxSpeed / sp; v[0] *= k; v[1] *= k; v[2] *= k; }
    acc(b.p, v, dt);
    if (!b.ghost) {
      const c = w.collide(b.p, b.r);
      if (c) {
        const vn = dot(v, c);
        if (vn < 0) {
          if (-vn > 12 && b.human) this.ev('bump', { id: b.id, s: -vn });
          if (-vn > T.impactSafe && !this.mirror && b.human) this.damage(b, (-vn - T.impactSafe) * T.impactDmg, null, 'impact');
          acc(v, c, -vn * (1 + T.bounce));
        }
      }
    }
    // soft edge of the arena
    const off = sub(b.p, w.center), od = len(off);
    b.out = od > w.radius && !b.ghost;
    if (b.out && !b.ghost) { const k = (od - w.radius) * 0.8 + 10; acc(v, off, -k * dt / od); }
  }

  // ------------------------------------------------------------ grapnel
  stepLine(b, dt, f) {
    const I = b.in; b.lineCd -= dt;
    if (I.line && !b.line && b.lineCd <= 0 && !b.lineHeld && !b.noLine) {
      const hit = this.aimLine(b, f);
      if (hit) { b.line = { at: hit.p, on: false, t: 0, fly: Math.max(0.04, hit.t / T.lineSpeed), L: hit.t, target: hit.body?.id || 0 }; this.ev('line', { id: b.id, at: hit.p }); }
      else { b.lineCd = 0.25; if (b.human) this.ev('refuse', { id: b.id, why: 'line' }); }
    }
    b.lineHeld = I.line;
    const L = b.line; if (!L) return;
    L.t += dt;
    let tb = null;
    if (L.target) { tb = this.get(L.target); if (!tb || !tb.alive) { this.dropLine(b); return; } L.at = [...tb.p]; }
    if (!I.line || L.t > T.lineHoldS) { this.dropLine(b, true); return; }
    if (!L.on) { if (L.t >= L.fly) { L.on = true; L.L = dist(b.p, L.at); this.ev('hooked', { id: b.id, at: L.at, target: L.target }); } else return; }
    const d = sub(L.at, b.p), l = len(d) || 1e-3, dir = scale(d, 1 / l);
    if (tb && tb.mass < 3 && !tb.anchor) {
      // light things come to you
      if (!this.mirror) { acc(tb.v, dir, -T.linePull * 1.2 * dt); tb.carry = 0.2; }
      if (l < 6 + b.r) this.dropLine(b);
      return;
    }
    const rel = tb ? sub(b.v, tb.v) : b.v, out = -dot(rel, dir);
    L.L = Math.max(T.lineMinM, Math.min(L.L, l) - T.lineReel * 0.5 * dt);
    if (I.mz >= -0.1) acc(b.v, dir, T.linePull * (I.mz > 0.1 ? 1 : 0.45) * dt);
    if (l >= L.L && out > 0) acc(b.v, dir, out);
    if (l < T.lineMinM + b.r + (tb ? tb.r : 0)) this.dropLine(b, true);
  }
  aimLine(b, f) {
    let best = null, bs = Math.cos(T.lineAimDeg * 2 * Math.PI / 180);
    for (const o of this.bodies) {
      if (o === b || !o.alive || !(o.hook || (this.hostile(b, o) && !o.noHook))) continue;
      const d = sub(o.p, b.p), l = len(d); if (l > T.lineRangeM + o.r || l < 3) continue;
      const c = dot(d, f) / l + (o.hook ? 0.12 : 0) + Math.min(0.2, o.r / l);
      if (c > bs) { bs = c; best = { p: [...o.p], t: l, body: o }; }
    }
    const hit = this.w.ray(b.p, f, T.lineRangeM);
    if (best && (!hit || best.t < hit.t + 2)) return best;
    if (hit) return hit;
    // forgive a near miss on scenery
    const rt = right(b.q), u = upv(b.q), k = Math.tan(T.lineAimDeg * Math.PI / 180);
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const h = this.w.ray(b.p, norm(madd(madd(f, rt, x * k), u, y * k)), T.lineRangeM); if (h) return h; }
    return null;
  }
  dropLine(b, kick) {
    if (!b.line) return;
    if (kick && b.line.on) { const s = len(b.v); if (s > 10) acc(b.v, b.v, T.lineReleaseKick / s); b.carry = 0.3; }
    b.line = null; b.lineCd = T.lineCooldownS; this.ev('unline', { id: b.id });
  }

  // ------------------------------------------------------------ arms
  arms(b, dt) {
    const I = b.in; b.cd -= dt; b.meleeCd -= dt;
    if (I.swap >= 0) {
      const n = b.kit.length;
      if (n > 1) { const to = I.swap === 99 ? (b.wi + 1) % n : I.swap === 98 ? (b.wi + n - 1) % n : I.swap; if (to < n && to !== b.wi) { b.wi = to; b.cd = Math.max(b.cd, T.swapS); b.buf = 0; this.ev('swap', { id: b.id, w: b.kit[to] }); } }
      I.swap = -1;
    }
    if (I.melee) {
      I.melee = false;
      if (b.meleeCd <= 0 && !b.def.carm && !b.fixed) {
        b.meleeCd = T.meleeCooldownS; const f = fwd(b.q); let hit = null, hd = 1e9;
        for (const o of this.bodies) {
          if (!o.alive || o === b || !(this.hostile(b, o) || o.shootable)) continue;
          const d = sub(o.p, b.p), l = len(d) - o.r;
          if (l < T.meleeRangeM && l < hd && dot(norm(d), f) > 0.5) { hd = l; hit = o; }
        }
        this.ev('melee', { id: b.id, hit: !!hit });
        if (hit) { this.strike(hit, T.meleeDmg, b, 'melee'); this.kick(hit, f, T.meleeKick); }
      }
    }
    const pressed = I.fire && !b.fireHeld; b.fireHeld = I.fire;
    if (pressed) b.buf = T.on.buffer ? T.fireBufferS : 1e-4; else b.buf -= dt;
    // a dry magazine slowly fills again, so nobody is left without a shot
    if (b.human && this.mode !== 'story' && (b.trickle = (b.trickle || 0) + dt) > T.ammoTrickleS) { b.trickle = 0; b.kit.forEach((k, i) => { const full = W[k].ammo; if (full && b.ammo[i] < full * 0.25) b.ammo[i] = Math.min(full, b.ammo[i] + Math.ceil(full * 0.05)); }); }
    const wk = b.kit[b.wi]; if (!wk) return;
    const w = W[wk];
    if ((I.fire || b.buf > 0) && b.cd <= 0) {
      b.buf = 0;
      if (b.ammo[b.wi] <= 0) {
        if (b.human) { this.ev('refuse', { id: b.id, why: 'ammo' }); const o = b.ammo.findIndex(a => a > 0); if (o >= 0) I.swap = o; }
        b.cd = 0.3; return;
      }
      this.shoot(b, wk, I.aim || fwd(b.q));
      if (this.mode !== 'story' && b.human || b.useAmmo) b.ammo[b.wi]--;
      b.cd = w.cd * (b.cdMul || 1);
    }
  }

  shoot(b, wk, dir, o = {}) {
    const w = W[wk], n = w.pellets || 1;
    b.firing = 0.15; b.shotT = 0.25; b.shield = Math.min(b.shield, 0);
    let target = 0;
    if (w.homing) target = this.pick(b, dir, 0.9, 220)?.id || 0;
    for (let i = 0; i < n; i++) {
      let d = dir;
      const spr = (w.spread || 0) + (o.spread || 0);
      if (spr) d = norm([d[0] + (this.r() - 0.5) * 2 * spr, d[1] + (this.r() - 0.5) * 2 * spr, d[2] + (this.r() - 0.5) * 2 * spr]);
      const v = scale(d, w.speed * (o.speedMul || 1));
      if (T.on.inherit && !b.fixed) acc(v, b.v, T.inherit);
      this.shots.push({ w: wk, p: madd(b.p, d, Math.min(b.r, 3) * 0.8), v, by: b.id, team: b.team, life: w.life, age: 0, dmg: w.dmg * (o.mul || 1) * (b.dmgMul || 1), target, ghost: !!o.ghost, mine: b === this.me, crowd: !!b.crowd });
    }
    if (w.kick > 8 && !b.fixed && !b.remote) acc(b.v, dir, -w.kick * 0.08 / b.mass);
    this.ev('fire', { id: b.id, w: wk, p: [...b.p], d: dir, team: b.team });
  }
  /** Best hostile near the aim line. */
  pick(b, dir, minCos = 0.95, range = 250) {
    let best = null, bs = minCos;
    for (const o of this.bodies) {
      if (!o.alive || o === b || !(this.hostile(b, o) || (o.shootable && b.human))) continue;
      const d = sub(o.p, b.p), l = len(d); if (l > range + o.r) continue;
      const c = dot(d, dir) / (l || 1); if (c > bs) { bs = c; best = o; }
    }
    return best;
  }
  lead(from, fv, o, speed) {
    const rel = sub(o.p, from), rv = T.on.inherit ? madd(o.v, fv, -T.inherit) : o.v;
    return madd(o.p, rv, Math.min(3, intercept(rel, rv, speed)));
  }

  stepShots(dt) {
    const keep = [];
    for (const s of this.shots) {
      const w = W[s.w]; s.age += dt; s.life -= dt;
      if (s.target) {
        const t = this.get(s.target);
        if (t && t.alive && s.age > 0.15) { const sp = len(s.v), d = norm(s.v), want = norm(sub(t.p, s.p)); s.v = scale(norm(madd(d, want, w.homing * dt)), sp); }
      }
      const step = scale(s.v, dt), sl = len(step), dir = scale(step, 1 / (sl || 1));
      let hitT = sl, hit = null, wall = null;
      const by = this.get(s.by);
      for (const o of this.bodies) {
        if (!o.alive || o.id === s.by || o.ghostShot) continue;
        if (w.heal) { if (o.team !== s.team) continue; }
        else if (o.team === s.team || (o.team === 9 && !(o.shootable && (by?.human || s.mine)))) continue;
        if (s.team === 9 || (o.only && o.only !== s.w) || (s.crowd && !o.crowd)) continue;
        const mul = by?.human || s.mine ? T.hitboxMul : (o.human ? T.hurtboxMul : 1);
        const R = o.r * (o.r > 4 ? 1 : mul) + w.r;
        const ox = o.p[0] - s.p[0], oy = o.p[1] - s.p[1], oz = o.p[2] - s.p[2];
        const tc = ox * dir[0] + oy * dir[1] + oz * dir[2];
        if (tc < -R || tc > hitT + R) continue;
        const d2 = ox * ox + oy * oy + oz * oz - tc * tc; if (d2 > R * R) continue;
        const th = Math.max(0, tc - Math.sqrt(R * R - d2));
        if (th <= hitT) { hitT = th; hit = o; }
      }
      if (!s.pass) { const h = this.w.ray(s.p, dir, hitT); if (h) { wall = h; hit = null; hitT = h.t; } }
      acc(s.p, dir, hitT);
      if (hit || wall || s.life <= 0) {
        if (w.heal) { if (hit) { hit.hp = Math.min(hit.max, hit.hp + w.heal * 0.2); this.ev('mend', { id: hit.id }); } continue; }
        if (w.splash) { if (hit || wall || w.kind === 'seeker' || w.kind === 'mortar') this.blast(s, w, hit, by); }
        else if (hit) {
          this.ev('hit', { id: hit.id, by: s.by, p: s.p, w: s.w, d: dir });
          if (!s.ghost) {
            if (w.burn) { hit.burn = 2.5; hit.burnBy = s.by; hit.burnDps = w.burn; }
            if (w.slow) hit.slow = w.slow;
            this.strike(hit, s.dmg, by, s.w, s);
            this.kick(hit, dir, w.kick);
          }
        } else if (wall) this.ev('puff', { p: s.p, n: wall.n, w: s.w });
        continue;
      }
      keep.push(s);
    }
    this.shots = keep;
  }

  blast(s, w, direct, by) {
    this.ev('blast', { p: [...s.p], w: s.w, r: w.splash, by: s.by, team: s.team });
    if (s.ghost) return;
    for (const o of this.bodies) {
      if (!o.alive || o.ghostShot) continue;
      const self = o.id === s.by;
      if ((o.only && o.only !== s.w) || (s.crowd && !o.crowd)) continue;
      if (!self && (o.team === s.team || (o.team === 9 && !(o.shootable && (by?.human || s.mine))))) continue;
      const d = sub(o.p, s.p), l = Math.max(0, len(d) - o.r * 0.7);
      if (o !== direct && l > w.splash) continue;
      const k = o === direct ? 1 : 1 - 0.65 * (l / w.splash);
      let dmg = s.dmg * k * (o === direct ? T.directBonus : 1);
      if (self) dmg *= T.selfDmgMul;
      if (o === direct) this.ev('hit', { id: o.id, by: s.by, p: s.p, w: s.w, direct: true });
      this.strike(o, dmg, by, s.w, s, o === direct);
      if (!self || T.on.selfKick) this.kick(o, len(d) > 0.01 ? norm(d) : [0, 1, 0], w.kick * k * (self ? T.selfKickMul : 1));
    }
  }
  kick(o, d, k) {
    if (!k || o.fixed || o.anchor || o.remote || (this.mirror && o !== this.me)) return;
    acc(o.v, d, k / o.mass); if (k / o.mass > 6) o.carry = 0.25;
  }
  strike(o, dmg, by, how, s, direct) {
    if (this.mirror) { if (by === this.me || s?.mine) { o.flash = T.flashS; if (o !== this.me) this.rules?.report(o, dmg, how, direct); else this.rules?.selfHit(dmg); } return; }
    this.damage(o, dmg, by, how, false, direct);
  }

  damage(o, dmg, by, how, quiet, direct) {
    if (!o.alive || dmg <= 0) return 0;
    if (o.shield > 0 || o.invuln) { if (!quiet && o.invuln) { this.ev('block', { id: o.id, by: by?.id }); o.onHit?.(dmg, by, how); } return 0; }
    if (o.def.armor) dmg *= 1 - o.def.armor * (o.exposed > 0 ? 0 : 1);
    if (o.armor) dmg *= 1 - o.armor;
    if (this.mode === 'story') {
      if (o === this.me) {
        if (this.god) return 0;
        dmg *= this.diff.dmg * this.dmgMul;
        if (!quiet && T.on.mercy) { if (o.mercy > 0 && dmg > 12) dmg *= 0.5; o.mercy = T.mercyS; }
        if (T.on.lastSliver) {
          if (o.hp < o.max * T.lastSliver) dmg *= T.lastSliverMul;
          else if (dmg >= o.hp && o.hp > o.max * 0.3) dmg = o.hp - 1;
        }
      } else if (o.team === 0 && !o.mortal) dmg = Math.min(dmg * 0.5, Math.max(0, o.hp - o.max * 0.2));
    }
    if (o.floor) dmg = Math.min(dmg, Math.max(0, o.hp - o.floor * o.max));
    o.hp -= dmg; o.hurtT = 0;
    if (by && by !== o) { o.lastBy = by.id; o.lastT = this.t; }
    if (!quiet) { o.flash = T.flashS; this.ev('hurt', { id: o.id, by: by?.id || 0, dmg, how, direct: !!direct, from: by ? [...by.p] : null }); }
    o.onHit?.(dmg, by, how);
    if (o.hp <= 0 && o.alive) this.kill(o, by || (this.t - (o.lastT ?? -9) < 6 ? this.get(o.lastBy) : null), how, direct);
    return dmg;
  }
  kill(o, by, how, direct) {
    o.alive = false; o.hp = 0; o.deaths++; o.line = null; o.brain.token = false; o.deadT = this.t;
    if (by && by !== o && by.team !== o.team) by.kills++;
    this.ev('kill', { id: o.id, by: by?.id || 0, how, p: [...o.p], v: [...o.v], kind: o.kind, team: o.team, direct: !!direct, r: o.r });
    o.onDie?.(by, how);
    this.rules?.killed(this, o, by, how, direct);
    if (!o.keep && o !== this.me) o.gone = true;
  }
  clearInput(b) { b.in = idle(); b.buf = 0; b.dashBuf = 0; b.fireHeld = false; }
}
