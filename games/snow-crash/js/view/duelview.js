// Draws a sword fight.
import * as THREE from '../gfx/three.js';
import { model, MODELS } from '../gfx/models.js';
import { Kit } from '../gfx/kit.js';
import { bush } from '../gfx/scenery.js';
import { FootView, bodyOf, peerBody, gait, place } from './common.js';
import { wield, META_SETS } from '../world/cast.js';
import { T } from '../../core/tuning.js';
import { clamp, damp, dampAngle, wrap, lerp, rng } from '../../core/util.js';

const CAST = { swordsman: ['swordsman'], clint: ['clint'], drill: [], spears: ['raven'], brawlers: ['brawler', 'heavy'], boarders: ['boarder'], wireheads: ['wirehead'], raven: ['raven'] };
const CHAIN = [['cutA', 'recA'], ['cutB', 'recB'], ['cutC'], ['cutD']];
const FOE_CUT = { cut: 'cutA', combo: 'cutB', heavy: 'cutD', thrust: 'dash', spear: 'throw', scroll: 'zap' };
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class DuelView extends FootView {
  static needs(g) {
    const cast = [bodyOf(g.pov, g.set), ...(CAST[g.p.foe] || CAST.swordsman)];
    if (g.shared) cast.push(peerBody(g));
    return { cast, models: ['props', 'street'], surfs: ['bark'] };
  }
  constructor(V, g, S) {
    super(V, g, S);
    this.meta = META_SETS.has(g.set);
    this.me = this.fighter(g.pov, g.weapon, this.meta ? 0x60c8ff : 0xfff0e0);
    this.foes = new Map(); this.spears = new Map();
    this.yaw = 0; this.cdist = 5.5; this.mid = new THREE.Vector3();
    if (this.fill.p) this.fill.p = 16;
    if (g.set === 'hops') Object.assign(this.fill, { lift: 6, p: 30, r: 14 }); // above the vines
    if (g.p.foe === 'clint') this.scrollGlow = true;
  }
  fighter(id, w, col, o) {
    const a = this.add(id, { idle: 'guard', ...o });
    const f = { a, w, stroke: null };
    if (w) {
      f.m = wield(a, w === 'razor' ? 'knife' : w);
      if (w === 'razor') f.m.scale.set(1, 0.8, 1);
      if (w === 'knife' && id === 'raven') { wield(a, 'knife', 'L').scale.setScalar(1.4); f.m.scale.setScalar(1.4); }
      f.len = (MODELS[w]?.hi[1] || 0.8) * f.m.scale.y;
      if (w !== 'scroll') f.trail = this.fx.trail(col);
    }
    return f;
  }
  foe(f) {
    let v = this.foes.get(f);
    if (v) return v;
    if (f.who === 'dummy' || f.who === 'vine') {
      const o = new THREE.Group(); o.position.set(f.x, 0, f.z); o.rotation.y = f.id; this.root.add(o);
      if (f.who === 'dummy') o.add(model('dummy'));
      else {
        const k = new Kit({ chunk: 1e9 }), R = rng(f.id + 3);
        for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.5; k.cyl('bark', 0xd0c090, x, 0, R.range(-0.3, 0.3), 0.05, 3, { n: 5 }); bush(k, R, x, 0, 1.1, 0.2, 0x90a878); bush(k, R, x, 0, 1, 1.4, 0xa0b888); }
        k.build(o);
      }
      v = { o, prop: true, wob: 0, fall: 0 };
    } else {
      v = this.fighter(f.who, f.K.weapon, f.who === 'raven' ? 0xff5030 : 0xffa060, { seed: f.id * 0.7 });
      v.o = v.a.root; if (f.who === 'wirehead') { v.a.gait = 'shamble'; v.a.set('dazed', 0); }
      place(v.a, f, 0, 0, true);
      if (this.t > 0.5 && this.meta) this.fx.pixels(f.x, 1, f.z, 30, 0xff6040);
    }
    this.foes.set(f, v); return v;
  }
  swing(v, clip, hit, next) { if (!v.a) return; v.stroke = v.a.play(clip, { hit, next, fade: 0.05 }); }

  handle(e) {
    const g = this.g, V = this.V, fx = this.fx, me = g.me, M = this.me, f = e.f, v = f && this.foe(f);
    const spark = this.meta ? 0x80d0ff : 0xffb060;
    switch (e.type) {
      case 'swing': { const [c, n] = g.weapon === 'razor' ? [['hook', 'recH'], ['cross'], ['hook', 'recH'], ['cutD']][e.n] : CHAIN[e.n]; this.swing(M, c, e.n === 3 ? 0.1 : 0.09, n); break; }
      case 'charge': M.a.play('cutD', { from: 0.1, speed: 0.6, fade: 0.1 }); fx.ring(me.x, 1.2, me.z, 1.2, 0xffd080, 0.3); break;
      case 'guard': M.a.play('block', { from: 0.1, speed: 1.6, fade: 0.04 }); break;
      case 'dash': M.a.play('roll', { dur: 0.4, fade: 0.04 }); if (this.meta) fx.pixels(me.x, 1, me.z, 14, 0x60c0ff, 1.5); else fx.puff(me.x, 0.1, me.z, 3, { size: 0.35, a: 0.2 }); break;
      case 'hit': {
        const x = lerp(f.x, me.x, 0.2), z = lerp(f.z, me.z, 0.2);
        V.shake(e.heavy ? 0.35 : 0.15); if (e.heavy) V.kick(0.7);
        if (v.prop) { v.wob = 1; this.chips(f); }
        else {
          v.a.flash = 1;
          if (f.st === 'flinch' || f.st === 'stagger' || f.st === 'recover' || e.heavy) v.a.play(e.heavy ? 'hit2' : 'hit', { dur: e.heavy ? 0.5 : 0.3, upper: f.st === 'wind' });
          if (this.meta) fx.pixels(x, 1.3, z, e.heavy ? 30 : 14, 0xff6040, 4); else fx.sparks(x, 1.3, z, e.heavy ? 16 : 8, 0xffe0c0, 6);
        }
        if (e.riposte) { fx.ring(x, 1.3, z, 0.8, 0xffd060, 0.25); V.flashV = 0.15; }
        break;
      }
      case 'blocked': fx.sparks(lerp(f.x, me.x, 0.4), 1.4, lerp(f.z, me.z, 0.4), 14, spark, 6); v.a?.play('block', { from: 0.15, speed: 2 }); V.shake(0.1); break;
      case 'block': fx.sparks(me.x + Math.sin(me.a) * 0.6, 1.4, me.z + Math.cos(me.a) * 0.6, 12, spark, 6); M.a.play('block', { from: 0.15, speed: 2 }); V.shake(0.2); break;
      case 'parry':
        fx.sparks(e.x, 1.4, e.z, 40, 0xffd080, 11); fx.ring(e.x, 1.4, e.z, 1.1, 0xffe0a0, 0.3); fx.light(e.x, 1.6, e.z, 0xffc080, 8, 60, 0.3);
        V.shake(0.35); V.kick(1); V.flashV = 0.2; M.a.play('block', { from: 0.2, speed: 1.8 }); v?.a?.play('stagger', { dur: 1 });
        break;
      case 'perfect': V.slowmo(0.4); fx.ring(me.x, 1, me.z, 1.1, 0x80c0ff, 0.3); break;
      case 'down':
        V.shake(0.45); V.kick(1);
        if (e.last || f.K.boss) { V.slowmo(1); V.flashV = 0.25; }
        if (v.prop) { v.fall = 0.001; v.dir = Math.atan2(f.x - me.x, f.z - me.z); this.chips(f, 3); }
        else { v.a.flash = 1; v.a.speed = 0; v.a.play(f.K.boss ? 'death' : 'knock', { hold: true, speed: f.K.boss ? 1 : 0.9 }); if (this.meta) { fx.pixels(f.x, 1.2, f.z, 90, 0xff5030, 6); fx.ring(f.x, 1.2, f.z, 2.2, 0xff6040, 0.5); } else fx.sparks(f.x, 1.2, f.z, 24, 0xffe0c0, 8); }
        break;
      case 'telegraph':
        if (v.a) {
          const clip = !f.K.weapon ? (e.move === 'heavy' ? 'claw' : 'hook') : f.K.weapon === 'knife' && e.move === 'cut' ? 'hook' : FOE_CUT[e.move];
          const c = v.a.clip(clip), hit = c.hit || 0.2;
          // stretch the wind-up over the telegraph, then release at full speed
          v.a.play(clip, { speed: Math.max(0.05, hit * 0.8 / f.T), fade: 0.1, hold: true }); v.clip = clip;
        } else v.wob = 0.5;
        break;
      case 'foeSwing': case 'throw':
        if (v.a?.act && v.clip) { const c = v.a.act.c; v.a.act.t = Math.max(0, (c.hit || 0.2) - 0.06); v.a.act.rate = 1.4; v.a.act.hold = false; v.stroke = v.a.act; }
        if (e.move === 'heavy') { fx.ring(f.x + Math.sin(f.a) * 1.5, 0.3, f.z + Math.cos(f.a) * 1.5, 2.5, 0xff4020, 0.35); V.shake(0.25); }
        if (e.move === 'scroll') V.glitch = 0.6;
        break;
      case 'gaze': V.snow = 1; V.glitch = 1; break;
      case 'hurt': if (e.n > 0 || g.god) { M.a.play('hit2', { dur: 0.4 }); M.a.flash = 0.8; if (this.meta) { fx.pixels(me.x, 1.2, me.z, 20, 0xff3020); V.glitch = Math.max(V.glitch, 0.4); } } break;
      case 'fury': fx.ring(me.x, 1, me.z, 1.8, 0xffc040, 0.5); fx.pixels(me.x, 1, me.z, 40, 0xffc040, 3); V.kick(1); break;
      case 'phase': fx.ring(f.x, 1, f.z, 2.6, 0xff3020, 0.6); V.shake(0.5); V.flashV = 0.2; break;
      case 'lose': if (e.why !== 'The scroll was opened') M.a.play('death', { hold: true }); else V.snow = 1; break;
      case 'victory': M.a.stop(0.3); M.a.set(M.a.def.female ? 'idleF' : 'idle', 0.5); break;
    }
  }
  chips(f, k = 1) { for (let i = 0; i < 10 * k; i++) this.fx.emit({ add: false, kind: 3, x: f.x, y: 1.2, z: f.z, vx: (Math.random() - 0.5) * 6, vy: Math.random() * 5, vz: (Math.random() - 0.5) * 6, grav: 12, life: 0.8, size: 0.04, col: f.who === 'vine' ? 0x4a7a30 : 0x8a6a40, floor: 0.02 }); }

  animate(v, o, dt) {
    const a = v.a; place(a, o, dt, 20, this.snap);
    gait(a, o.vx, o.vz, o.a);
    if (a.act && a.act.c.name.startsWith('rec') && Math.abs(a.speed) > 2) a.stop(0.15);
    if (!v.trail) { a.update(dt); return; }
    // a stroke cut short by a parry or a hit leaves no more trail
    const S = v.stroke, hit = S?.c.hit || 0, end = hit + T.trailFollowMs / 1000;
    if (S && (a.act !== S || S.t > end)) v.stroke = null;
    // a cut crosses the screen in a frame or two, so follow the clip in between
    const n = v.stroke ? clamp(Math.ceil(dt * S.rate * 240), 1, 12) : 1, L = v.len / v.m.scale.y;
    for (let i = 0; i < n; i++) {
      a.update(dt / n);
      v.m.updateWorldMatrix(true, false);
      _a.set(0, L * T.trailFromFrac, 0).applyMatrix4(v.m.matrixWorld); _b.set(0, L, 0).applyMatrix4(v.m.matrixWorld);
      const on = !!v.stroke && a.act === S && a.fade > 0.9 && S.t > hit - T.trailLeadMs / 1000 && S.t < end;
      v.trail.track(_a, _b, _c.set(o.x, 1.3, o.z), dt / n, on);
    }
  }

  update(dt) {
    const g = this.g, me = g.me, fx = this.fx, V = this.V, M = this.me; this.t += dt;
    const sdt = g.stop > 0 ? dt * 0.08 : dt;
    if (me.st === 'guard' && !M.a.act) M.a.play('block', { from: 0.3, speed: 0.3, hold: true });
    else if (me.st !== 'guard' && M.a.act?.hold && M.a.act.c.name === 'block') M.a.stop(0.12);
    this.animate(M, me, sdt);
    if (g.fury > 0) { fx.decal(me.x, 0, me.z, 1, 0xffc040, { a: 1.5 }); if (Math.random() < 0.6) fx.emit({ x: me.x + (Math.random() - 0.5) * 0.8, y: Math.random() * 1.6, z: me.z + (Math.random() - 0.5) * 0.8, vy: 2, life: 0.5, size: 0.05, col: 0xffc040, gain: 4 }); }

    const list = g.thrower ? [...g.foes, g.thrower] : g.foes;
    for (const [f, v] of this.foes) if (!list.includes(f)) { v.o.visible = false; v.trail?.reset(); this.foes.delete(f); }
    for (const f of list) {
      const v = this.foe(f);
      if (v.prop) {
        v.wob = Math.max(0, v.wob - dt * 3);
        if (v.fall) { v.fall = Math.min(1, v.fall + dt * 3); v.o.rotation.set(v.fall * v.fall * 1.5, v.dir, 0, 'YXZ'); if (f.t > 1.5) v.o.position.y = -(f.t - 1.5); }
        else v.o.rotation.x = Math.sin(this.t * 40) * v.wob * 0.12 + (f.st === 'wind' ? -0.3 * (1 - f.t / f.T) : 0);
      } else {
        if (f.st === 'stagger' && !v.a.act) v.a.set('dazed'); else if (f.st !== 'down') v.a.set(f.who === 'wirehead' ? 'dazed' : 'guard');
        if (f.st !== 'wind' && v.a.act?.hold && f.st !== 'down') v.a.stop(0.1);
        this.animate(v, f, sdt);
        if (f.st === 'down' && this.meta) { v.a.u.uFx.value.w = clamp(f.t - 0.8, 0, 1.5); if (f.t > 1 && f.t < 2.2 && Math.random() < 0.5) fx.pixels(f.x, 0.4, f.z, 3, 0xff6040, 2); v.o.visible = f.t < 2.2; }
        if (f.phase === 2 && f.st !== 'down' && Math.random() < 0.3) fx.emit({ x: f.x, y: 1 + Math.random(), z: f.z, vx: (Math.random() - 0.5), vy: 1.5, vz: (Math.random() - 0.5), life: 0.6, size: 0.06, col: 0xff3010, gain: 4 });
      }
      if (f.st === 'wind' && !g.over) {
        const u = clamp(1 - f.t / f.T, 0, 1), m = f.move, col = m.red ? 0xff2010 : 0xffc040, sx = Math.sin(f.a), sz = Math.cos(f.a);
        if (v.a) { v.a.u.uFlash.value.setRGB(0.15 + u * 0.35, m.red ? 0.02 : 0.1 + u * 0.2, 0); v.lit = true; }
        fx.sprite(f.x + sx * 0.3, 2.2, f.z + sz * 0.3, 0.3 + u * 0.35, col, 2.5);
        if (u > 0.55 && !m.red) fx.sprite(f.x + sx * 0.5, 1.5, f.z + sz * 0.5, 0.9 * (u - 0.5), 0xffffff, 3);
        const rot = f.a + Math.PI;
        if (m.lunge || m.gaze || m.shoot) { const L = m.shoot ? Math.hypot(me.x - f.x, me.z - f.z) : m.reach; fx.decal(f.x + sx * L / 2, 0, f.z + sz * L / 2, m.gaze ? 2.2 : m.shoot ? 0.25 : 0.8, col, { kind: 1, len: L / 2, rot, fill: u, a: m.shoot ? 0.6 : 1.1 }); }
        else fx.decal(f.x + sx * m.reach * 0.45, 0, f.z + sz * m.reach * 0.45, m.reach * 0.6, col, { fill: u, a: m.red ? 1.8 : 0.8 });
        if (m.gaze) { fx.sprite(f.x + sx * 0.5, 1.5, f.z + sz * 0.5, 1 + u * 2, 0xc0d0ff, 3); V.glitch = Math.max(V.glitch, u * 0.25); }
      } else if (v.lit) { v.a.u.uFlash.value.setRGB(0, 0, 0); v.lit = false; }
      if (f.st === 'stagger') fx.sprite(f.x, 2.2, f.z, 0.4, 0x60c0ff, 2, 2);
      if (f === g.tgt && !g.over) fx.decal(f.x, 0, f.z, 0.7, 0xffffff, { a: 0.5 });
    }
    for (const [s, o] of this.spears) if (!g.spears.includes(s)) { o.removeFromParent(); this.spears.delete(s); }
    for (const s of g.spears) {
      let o = this.spears.get(s);
      if (!o) { o = new THREE.Group(); const m = model(s.from.who === 'raven' && s.from.K.ranged ? 'spear' : 'knife'); m.rotation.x = Math.PI / 2; if (!s.from.K.ranged) m.scale.setScalar(2); o.add(m); this.root.add(o); this.spears.set(s, o); }
      o.position.set(s.x, 1.3 - (s.dead ? s.dead * 1.5 : 0), s.z); o.rotation.y = Math.atan2(s.vx, s.vz) + (s.cut ? s.dead * 20 : 0);
      if (!s.dead) { fx.sprite(s.x, 1.3, s.z, 0.6, 0xffa060, 1.5); fx.beam(s.x, 1.3, s.z, s.x - s.vx * 0.15, 1.3, s.z - s.vz * 0.15, 0.05, 0xffa060, 2, 2); }
    }
    if (g.F.timer && g.timer < 20 && !g.over) V.glitch = Math.max(V.glitch, 0.1);
    this.updatePeers(dt);
    this.camera(dt);
    // vines between the camera and the player duck out of the way
    const c = V.camPos, dx = me.x - c.x, dz = me.z - c.z, L = Math.hypot(dx, dz) || 1;
    for (const [f, v] of this.foes) if (v.prop && f.who === 'vine') {
      const along = ((f.x - c.x) * dx + (f.z - c.z) * dz) / L, off = Math.abs((f.x - c.x) * dz - (f.z - c.z) * dx) / L;
      const want = along < L - 0.3 && off < 1.8 ? 0.25 : 1;
      v.o.scale.y = this.snap ? want : damp(v.o.scale.y, want, 8, dt);
    }
    this.updateCrowd(dt);
    this.snap = false;
  }

  camera(dt) {
    const g = this.g, me = g.me, V = this.V, t = g.tgt || g.target();
    let tx = me.x + Math.sin(me.a) * 2, tz = me.z + Math.cos(me.a) * 2;
    if (t) { tx = t.x; tz = t.z; }
    const d = Math.hypot(tx - me.x, tz - me.z);
    // sit behind the player, offset to one shoulder
    if (t && d > 0.8) { const want = Math.atan2(me.x - tx, me.z - tz) + 0.45; this.yaw = this.snap ? want : dampAngle(this.yaw, want, g.alive.length > 1 ? 1.6 : 2.6, dt); }
    if (g.over && g.state === 'won') this.yaw += dt * 0.25 * V.opts.motion;
    g.camYaw = this.yaw;
    const tall = V.R.cam.aspect < 1, k = t ? Math.min(0.45, 3 / Math.max(d, 1)) : 0.3;
    _w.set(lerp(me.x, tx, k), 1.15, lerp(me.z, tz, k));
    const want = clamp(4 + d * 0.3 + (g.alive.length > 1 ? 0.8 : 0), 4.2, 7) + (tall ? 2.5 : 0) - (g.over ? 1 : 0);
    this.cdist = this.snap ? want : damp(this.cdist, want, 2.5, dt);
    if (this.snap) this.mid.copy(_w); else this.mid.lerp(_w, 1 - Math.exp(-8 * dt));
    _v.set(this.mid.x + Math.sin(this.yaw) * this.cdist, 1.9 + this.cdist * 0.1 + (tall ? 1 : 0), this.mid.z + Math.cos(this.yaw) * this.cdist);
    this.clampCam(_v, 0.5);
    if (this.snap) V.camPos.copy(_v); else V.camPos.lerp(_v, 1 - Math.exp(-10 * dt));
    V.camLook.copy(this.mid);
    V.fov = 52 + V.kickV * 3 * V.opts.motion - (V.slow > 0 ? 5 : 0);
    V.R.focus.set(me.x, 0, me.z);
  }
}
