// A stand-in player for attract tests and capture. Drives the same input a person would.
import { Nav } from '../core/world.js';
import { POINTS } from '../core/map.js';
import { WEAPONS, VEHICLES } from '../core/data.js';
import { ALIVE, DEAD } from '../core/sim.js';
import { T } from '../core/tuning.js';
import { clamp, wrap, yawTo } from '../core/util.js';
import { blankInput, targetable } from './player.js';

export class Pilot {
  constructor(o = {}) { this.o = { turn: 7, range: 70, fight: true, ...o }; this.inp = blankInput(); this.t = 0; this.tgt = null; this.scanT = 0; this.dir = { x: 0, z: 0 }; this.hold = 0; this.goal = o.goal ?? -1; this.stuckT = 0; this.lx = 0; this.lz = 0; this.sideT = 0; }
  nav(g) { return g.world.nav || (this._nav ||= new Nav(g.world.world)); }
  input(g, dt) {
    const I = this.inp, p = g.p, me = g.me, w = g.world;
    I.pressed.clear(); I.mx = I.mz = I.lookX = I.lookY = 0; I.fire = I.aim = I.jump = I.sprint = I.use = false;
    this.t += dt;
    if (!me || w.over) return I;
    if (me.st === DEAD) { if (!g.wantDeploy) g.deploy(p.wantCls, this.o.at ?? 0); return I; }
    if (me.st !== ALIVE) { if (this.o.giveUp !== false) I.jump = true; return I; }
    const turn = (yaw, pitch, k = 1) => { const r = this.o.turn * k * dt; I.lookX = -clamp(wrap(yaw - p.yaw) * Math.min(1, dt * 12 * k), -r, r) * p.zoomK; I.lookY = clamp((pitch - p.pitch) * Math.min(1, dt * 12 * k), -r, r) * p.zoomK; };

    this.scanT -= dt;
    if (this.scanT <= 0 || (this.tgt && this.tgt.st !== ALIVE)) {
      this.scanT = 0.3; this.tgt = null; let bd = this.o.range;
      if (this.o.fight) for (const s of w.men) {
        if (!targetable(w, s, me.team)) continue;
        const d = Math.hypot(s.x - p.x, s.z - p.z); if (d >= bd) continue;
        if (this.o.cone && Math.abs(wrap(yawTo(s.x - p.x, s.z - p.z) - p.yaw)) > this.o.cone && d > 6) continue;
        const ey = p.veh >= 0 ? p.y + 4 : p.y + 1.6;
        if (w.world.sees(p.x, ey, p.z, s.x, s.y + 1.3, s.z, me.team)) { bd = d; this.tgt = s; }
      }
    }
    let goal = this.goal;
    if (goal < 0) { let bd = 1e9; w.points.forEach((q, i) => { const d = Math.hypot(POINTS[i].x - p.x, POINTS[i].z - p.z) + (q.owner === me.team ? 400 : 0); if (d < bd) { bd = d; goal = i; } }); }
    const G = this.o.to || POINTS[goal];
    const nav = this.nav(g);
    const route = () => {
      if (!this.o.to && nav.dir(nav.field(goal), p.x, p.z, this.dir)) return true;
      const dx = G.x - p.x, dz = G.z - p.z, d = Math.hypot(dx, dz); if (d < 2) return false; this.dir.x = dx / d; this.dir.z = dz / d; return true;
    };
    const s = this.tgt;

    if (p.veh >= 0) {
      const v = p.v, V = VEHICLES[v.type];
      if (V.air) {
        const tx = s ? s.x : G.x, tz = s ? s.z : G.z, d = Math.hypot(tx - v.x, tz - v.z);
        turn(yawTo(tx - v.x, tz - v.z), s ? clamp(-Math.atan2(v.y - s.y, d) , -0.7, 0) : -0.1, 0.4);
        I.mz = 1; I.jump = v.y - G.y < (this.o.alt || 22) && !(s && d < 60); if (v.y < 14) I.jump = true;
        if (s && d < 110) I.fire = true;
        if (s && p.aimPt && Math.hypot(p.aimPt.x - s.x, p.aimPt.z - s.z) < 8) I.pressed.add('aim');
        return I;
      }
      const moving = route(); let hx = this.dir.x, hz = this.dir.z;
      if (s && V.id === 'horse') { hx = s.x - v.x; hz = s.z - v.z; }
      const err = wrap(yawTo(hx, hz) - v.yaw);
      if (moving || s) { I.mx = -clamp(err * 2.5, -1, 1); I.mz = V.id === 'mangonel' && s ? 0 : 1; if (V.id === 'ram' && s && Math.hypot(s.x - v.x, s.z - v.z) < 25) I.mz = 0.3; }
      if (this.o.throttle !== undefined) I.mz = this.o.throttle;
      if (s) {
        const d = Math.hypot(s.x - v.x, s.z - v.z), yaw = yawTo(s.x - v.x, s.z - v.z);
        if (V.id === 'mangonel') { const W = WEAPONS[V.w[0]]; turn(yaw, -0.6 + (d - 25) / (W.rangeM - 25) * 0.9); if (Math.abs(wrap(yaw - p.yaw)) < 0.05) I.fire = true; }
        else if (V.id === 'ram') { const r = g.camRay?.(); const o = r ? r.o : [v.x, v.y + 5, v.z]; turn(yawTo(s.x - o[0], s.z - o[2]), Math.atan2(s.y + 0.8 - o[1], Math.hypot(s.x - o[0], s.z - o[2]))); if (Math.abs(wrap(yaw - v.tyaw)) < 0.1) I.fire = true; }
        else { turn(yaw, -0.15); if (d < 6) I.fire = true; }
      } else turn(v.yaw, V.id === 'mangonel' ? -0.3 : -0.12, 0.5);
      return I;
    }

    const C = p.C, W = p.W;
    if (me.hp < me.maxHp * 0.5 && p.bandages > 0 && !p.chan && (!s || Math.hypot(s.x - p.x, s.z - p.z) > 15)) I.pressed.add('bandage');
    if (g.squad.renown >= T.renownMax && s && Math.hypot(s.x - p.x, s.z - p.z) > 30) I.pressed.add('barrage');
    if (p.ctx?.kind === 'revive' && !p.quick && !p.swing && (!s || (C.id === 'surgeon' && Math.hypot(s.x - p.x, s.z - p.z) > 12) || p.chan)) { I.use = true; if (!p.chan) I.pressed.add('use'); return I; }

    let mx = 0, mz = 0;
    if (s) {
      const dx = s.x - p.x, dz = s.z - p.z, d = Math.hypot(dx, dz) || 0.01;
      const ranged = C.w.indexOf(C.ranged), mel = C.w.indexOf(C.melee), ammo = p.ammo[ranged];
      const hasAmmo = ammo.mag + ammo.res > 0;
      const wantSlot = !hasAmmo || d < 4 || (C.id === 'knight' && !(this.o.axes) ) ? mel : ranged;
      if (wantSlot !== p.slot && !p.quick && this.o.swap !== false) I.pressed.add('slot' + (wantSlot + 1));
      let ty = s.y + (s.veh >= 0 ? 2.2 : this.o.head ? 1.62 : 1.15), lead = 0;
      const [ex, ey, ez] = p.eyePos();
      if (W.kind !== 'melee') {
        const t = d / W.speed; lead = t; if (W.kind === 'lob') ty = s.y + 0.3;
        const zero = W.kind === 'lob' ? 30 : W.drawS ? 45 : 40, zt = zero / W.speed;
        ty += 0.5 * W.drop * t * t - 0.5 * W.drop * zt * zt * (d / zero) + 0.05;
      }
      const ax = s.x + (s.vx || 0) * lead - ex, az = s.z + (s.vz || 0) * lead - ez;
      const yaw = yawTo(ax, az), pitch = W.kind === 'melee' ? clamp(Math.atan2(ty - ey, d), -0.5, 0.5) * 0.7 : Math.atan2(ty - ey, Math.hypot(ax, az));
      turn(yaw, pitch);
      const on = Math.abs(wrap(yaw - p.yaw)) < (W.kind === 'melee' ? 0.4 : 0.06) && (W.kind === 'melee' || Math.abs(pitch - p.pitch) < 0.06);
      if (W.kind === 'melee') {
        if (d > W.reachM * 0.7) { mx = dx / d; mz = dz / d; I.sprint = d > 8; }
        if (d < W.reachM + 1.2 && on && (this.hold -= dt) <= 0) { I.pressed.add('fire'); I.fire = true; this.hold = 0.25; }
        if (C.gadget === 'charge' && d > 5 && d < 9 && on && p.gadCd <= 0) I.pressed.add('gadget');
      } else {
        if (d > 45) { mx = dx / d; mz = dz / d; }
        I.aim = d > 25 && !!this.o.ads;
        if (W.drawS) { I.fire = p.drawing ? !(p.draw >= 1 && (on || (this.drawHold = (this.drawHold || 0) + dt) > 1.5)) : p.canAttack(); if (!I.fire) this.drawHold = 0; }
        else if (on) { if (W.auto) I.fire = true; else if (p.canAttack()) { I.pressed.add('fire'); I.fire = true; } }
        if (d > 12 && d < 22 && on && p.throws > 0 && g.rand() < dt * 0.5) I.pressed.add('throw');
        if (p.gadCd <= 0 && on && (C.gadget === 'mark' || C.gadget === 'supply' || (C.gadget === 'satchel' && me.hp < me.maxHp))) I.pressed.add('gadget');
      }
    } else if (Math.hypot(G.x - p.x, G.z - p.z) > (this.o.to ? 2 : 6) && route()) {
      mx = this.dir.x; mz = this.dir.z; I.sprint = true;
      turn(this.o.lookYaw ?? yawTo(mx, mz), this.o.lookPitch ?? -0.03, 0.5);
      if (p.slot !== 0 && this.o.swap !== false && (p.ammo[0].mag + p.ammo[0].res > 0 || WEAPONS[C.w[0]].kind === 'melee')) I.pressed.add('slot1');
    } else if (this.o.lookYaw !== undefined) turn(this.o.lookYaw, this.o.lookPitch ?? 0, 0.5);

    this.stuckT += dt;
    if (this.stuckT > 1) { if ((mx || mz) && Math.hypot(p.x - this.lx, p.z - this.lz) < 1) { I.pressed.add('jump'); this.sideT = 0.7; this.side = g.rand() < 0.5 ? 1 : -1; } this.stuckT = 0; this.lx = p.x; this.lz = p.z; }
    // world move -> local
    const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
    I.mx = cy * mx - sy * mz; I.mz = -sy * mx - cy * mz;
    if (this.sideT > 0) { this.sideT -= dt; I.mx = this.side; }
    if (this.o.still) I.mx = I.mz = 0;
    return I;
  }
}
