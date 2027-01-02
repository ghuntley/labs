// Gameplay camera: rides on the core follow camera through cam.assist, plus brief cinematic inserts.
import { clamp, damp, dampAngle, dist, dist2, lerp, wrap, yawTo, sub, norm, madd, easeInOut, mix3 } from '../core/util.js';
import { TUNE } from './tuning.js';
import { live, isGun } from './body.js';
import { assistTarget } from './guns.js';

const C = TUNE.cam;

export class CombatCam {
  constructor(c) { this.c = c; this.g = c.g; this.fn = (cam, a, rdt) => this.assist(cam, a, rdt); this.reset(); }
  reset() { this.base = null; this.wrote = null; this.kick = 0; this.rec = 0; this.recV = 0; this.idle = 9; this.cineT = -99; this.ins = null; this.shift = [0, 0]; this.w = 0; this.n = 0; this.flick = 0; this.aimW = 0; this.side = 1; this.avoid = 0; this.sightT = 0; this.spread = 1; this.lean = 1; }

  attach() { const cam = this.g.cam; if (!cam.assist) cam.assist = this.fn; }
  detach() {
    const cam = this.g.cam; this.endInsert(true);
    if (cam.assist === this.fn) { this.restore(cam); cam.assist = null; }
  }
  restore(cam) { if (this.base && this.mine(cam)) Object.assign(cam, this.base); this.base = this.wrote = null; }
  mine(cam) { const w = this.wrote; return w && w.dist === cam.dist && w.shoulder === cam.shoulder && w.height === cam.height && w.baseFov === cam.baseFov; }

  assist(cam, a, rdt) {
    const c = this.c, g = this.g, f = a.f;
    if (a !== g.player || !f?.hero) return;
    // adopt whatever the script asked for
    if (!this.mine(cam)) this.base = { dist: cam.dist, shoulder: cam.shoulder, height: cam.height, baseFov: cam.baseFov ?? 55 };
    const B = this.base; if (!rdt) return;
    const inp = g.input, look = Math.abs(inp.lookX) + Math.abs(inp.lookY);
    this.idle = look > 1e-4 ? 0 : this.idle + rdt;
    const engaged = c.engaged(a) && g.free !== undefined && !g.cine && c.enc?.spec.cam !== false;
    const armed = isGun(a.weapon) && g.can('guns');
    const motion = TUNE.opts.motionMul;
    let dist_ = B.dist, sh = B.shoulder, h = B.height, fov = B.baseFov, k = C.blendK;

    if (engaged) {
      const foes = c.foes(a).filter(e => dist2(e.pos, a.pos) < C.groupRadiusM * 1.5);
      const duel = c.isDuel(a);
      if (armed) { dist_ = C.gunDistM; sh = C.gunShoulderM; }
      if (f.shelter) {
        const K = TUNE.cover, cv = f.shelter;
        // the core camera drops with a crouch; hold it high enough to see over the cover
        if (cv.low) h = (Math.max(h, cv.h + 0.45) - K.camDropM) / (a.crouch ? 0.7 : 1);
        else {
          const sd = cv.side || (cv.ends[0] && !cv.ends[1] ? -1 : cv.ends[1] && !cv.ends[0] ? 1 : cv.lastSide || 1);
          const r = -Math.cos(cam.yaw) * cv.t[0] + Math.sin(cam.yaw) * cv.t[2];
          this.lean = (r < 0 ? -sd : sd); sh = this.lean * K.camLeanM;
        }
      }
      else if (!armed) {
        const near = foes.filter(e => dist2(e.pos, a.pos) < C.groupRadiusM);
        dist_ = (duel ? C.duelDistM : C.fightDistM) + Math.min(C.crowdMaxM, Math.max(0, near.length - 1) * C.crowdPerFoeM) + (c.enc?.spec.camDist || 0);
        sh = C.fightShoulderM; h = C.fightHeightM;
        // lean the frame toward the group's centre
        let cx = 0, cz = 0; for (const e of near) { cx += e.pos[0] - a.pos[0]; cz += e.pos[2] - a.pos[2]; }
        if (near.length) { cx /= near.length; cz /= near.length; }
        const r = [-Math.cos(cam.yaw), Math.sin(cam.yaw)], lat = clamp((cx * r[0] + cz * r[1]) * 0.3, -C.groupShiftM, C.groupShiftM);
        this.shift[0] = damp(this.shift[0], live(f.lock) ? 0 : lat, 2, rdt); sh += this.shift[0];
        if (this.idle > C.autoFollowDelaySec && !live(f.lock)) {
          cam.pitch = damp(cam.pitch, duel ? C.duelPitchRad : C.fightPitchRad, 1.5, rdt);
          // drift to keep the opposition in view
          const src = near.length ? near : foes;
          if (src.length && (a.speed > 1 || f.state !== 'idle' || g.auto || inp.device === 'touch')) {
            let mx = 0, mz = 0; for (const e of src) { const d = Math.max(1, dist2(e.pos, a.pos)); mx += (e.pos[0] - a.pos[0]) / d / d; mz += (e.pos[2] - a.pos[2]) / d / d; }
            if (Math.hypot(mx, mz) > 0.05) { const want = Math.atan2(mx, mz), off = wrap(want - cam.yaw); if (Math.abs(off) > 0.5) cam.yaw += clamp(off, -1, 1) * C.autoFollowK * rdt * (inp.device === 'touch' || g.auto ? 1.5 : 0.8); }
          }
        }
      }
      if (armed && !f.aiming && (inp.device === 'touch') && live(f.aimAt) && this.idle > 0.5) cam.yaw = dampAngle(cam.yaw, yawTo(a.pos, f.aimAt.pos), 3, rdt);
    }

    // lock-on
    if (live(f.lock) && !g.cine) {
      const e = f.lock, d = dist2(a.pos, e.pos);
      if (Math.abs(inp.lookX) > C.switchFlick * 0.2) { this.flick = (this.flick || 0) + inp.lookX; if (Math.abs(this.flick) > C.switchFlick) { this.switchTarget(a, Math.sign(this.flick)); this.flick = 0; } } else this.flick = damp(this.flick || 0, 0, 8, rdt);
      const to = yawTo(a.pos, e.pos);
      if (armed) { cam.yaw = dampAngle(cam.yaw, to - Math.atan2(sh, Math.max(d, 2)), C.lockK, rdt); cam.pitch = damp(cam.pitch, Math.atan2(e.chest[1] - (a.pos[1] + h), d + dist_), C.lockK, rdt); }
      else {
        const rel = wrap(cam.yaw - to), off = C.lockOffsetRad * clamp(1.6 - d / 6, 0.4, 1.3);
        if (this.avoid > 0) this.avoid -= rdt; else { this.spread = 1; if (Math.abs(rel) > 0.15) this.side = Math.sign(rel); }
        // move around the pair when a post or wall hides the opponent
        if ((this.sightT = (this.sightT || 0) - rdt) <= 0) {
          this.sightT = C.sightCheckSec;
          const sees = (s, k) => { const y = to + s * off * k, o = [a.pos[0] - Math.sin(y) * dist_, a.pos[1] + h + 0.6, a.pos[2] - Math.cos(y) * dist_]; return g.world.clear(o, e.chest, 'cam') && g.world.clear(o, e.eye, 'cam') && g.world.clear([a.pos[0], o[1], a.pos[2]], o, 'cam'); };
          if (!sees(this.side, this.spread)) {
            const s = this.side, alt = [[-s, 1], [s, 1.6], [-s, 1.6], [s, 0.6], [-s, 0.6]].find(([s2, k]) => sees(s2, k));
            if (alt) { [this.side, this.spread] = alt; this.avoid = 2.5; }
          } else if (this.avoid > 0 && this.avoid < 0.5 && !sees(this.side, 1)) this.avoid = 1;
        }
        const want = to + this.side * off * this.spread;
        if (d > 0.8) cam.yaw = dampAngle(cam.yaw, want, C.lockK * (d < 2 ? 0.6 : 1), rdt);
        cam.pitch = damp(cam.pitch, C.duelPitchRad - 0.06 + clamp((e.pos[1] - a.pos[1]) * 0.08, -0.2, 0.25), 4, rdt);
        dist_ = Math.max(dist_, C.duelDistM + clamp(d - 3, 0, 6) * 0.25);
      }
    }

    // over-the-shoulder aim
    this.aimW = damp(this.aimW, f.aiming ? 1 : 0, C.aimK, rdt);
    if (this.aimW > 0.01) {
      dist_ = lerp(dist_, C.aimDistM, this.aimW); sh = lerp(sh, f.shelter && !f.shelter.low ? this.lean * Math.max(C.aimShoulderM, TUNE.cover.camLeanM * 0.85) : C.aimShoulderM, this.aimW); h = lerp(h, f.shelter?.low ? Math.max(C.aimHeightM, f.shelter.h + 0.35) : C.aimHeightM, this.aimW); fov = lerp(fov, C.aimFovDeg, this.aimW); k = C.aimK;
      // stick friction and gentle pull
      const help = TUNE.opts.aimAssistMul;
      if (f.aiming && TUNE.on.aimAssist && help > 0 && (inp.assist ?? (inp.device === 'pad' || inp.device === 'touch'))) {
        const v = c.viewRay(a), t = assistTarget(c, a, v.o, v.d, TUNE.gun.padAssistRad * help);
        if (t) {
          const s = Math.min(0.7, (1 - TUNE.gun.assistSlowMul) * help); cam.yaw += inp.lookX * s; cam.pitch += inp.lookY * s;
          const dd = sub(t.chest, v.o), ty = Math.atan2(dd[0], dd[2]), tp = Math.atan2(dd[1], Math.hypot(dd[0], dd[2]));
          if (look > 0 || a.speed > 0.5) { cam.yaw = dampAngle(cam.yaw, ty, TUNE.gun.assistPullK * help, rdt); cam.pitch = damp(cam.pitch, tp, TUNE.gun.assistPullK * help, rdt); }
        }
      }
    }

    // speed and state
    if (a.mode === 'fly' && g.can('fly')) { dist_ = C.flyDistM + clamp(a.speed / 10, 0, 3); sh = 0; if (TUNE.on.speedFov) fov += C.flyFovDeg * clamp(a.speed / 35, 0, 1) * motion; if (this.idle > 1 && a.speed > 8) cam.yaw = dampAngle(cam.yaw, a.yaw, 1.5, rdt); }
    else if (TUNE.on.speedFov) { const s = clamp((a.speed - 5.5) / 6, 0, 1); if (f.state === 'idle' || f.state === 'slide' || f.state === 'wallrun') { fov += C.speedFovDeg * s * motion; dist_ += s * 0.5; } }
    if (f.leaping) dist_ += 1.2;
    if (f.state === 'dive') { dist_ += 0.6; h -= 0.3; }
    if (f.state === 'slide') h -= 0.4;
    if (c.focusing) fov += C.focusFovDeg * motion;
    if (!engaged && !g.auto && inp.device === 'touch' && this.idle > 1.5 && a.speed > 2 && Math.abs(inp.mx) < 0.9 && inp.my > 0) cam.yaw = dampAngle(cam.yaw, a.yaw, 1.2, rdt);

    // recoil: a sharp rise that mostly recovers
    if (this.recV > 0) { const s = this.recV * Math.min(1, rdt * 30); cam.pitch += s; this.rec += s; this.recV -= s; if (this.recV < 1e-5) this.recV = 0; }
    else if (this.rec > 0) { const s = this.rec * (1 - Math.exp(-TUNE.gun.recoilRecoverK * rdt)); cam.pitch -= s * 0.8; this.rec -= s; }
    this.kick = damp(this.kick, 0, TUNE.feel.fovKickK, rdt);

    const same = Math.abs(dist_ - B.dist) < 1e-3 && Math.abs(cam.dist - B.dist) < 0.01;
    cam.dist = same ? B.dist : damp(cam.dist, dist_, k, rdt);
    cam.shoulder = sh; cam.height = damp(cam.height, h, k, rdt); cam.baseFov = fov - this.kick * motion;
    if (this.kick > 0.05) cam.fovNow = Math.min(cam.fovNow ?? fov, cam.baseFov + 1);
    this.wrote = { dist: cam.dist, shoulder: cam.shoulder, height: cam.height, baseFov: cam.baseFov };
  }

  switchTarget(a, sgn) {
    const c = this.c, cur = a.f.lock, y0 = yawTo(a.pos, cur.pos); let best = null, bs = 9;
    for (const e of c.foes(a)) { if (e === cur || dist2(e.pos, a.pos) > C.lockRangeM) continue; const d = -wrap(yawTo(a.pos, e.pos) - y0) * sgn; if (d > 0 && d < bs) { bs = d; best = e; } }
    if (best) { a.f.lock = best; this.g.cam.frameOn = best; this.g.event('lock', { target: best }); }
  }
  addKick(deg) { this.kick = Math.min(8, this.kick + deg); }
  addRecoil(r) { this.recV = Math.min(TUNE.gun.recoilMaxRad, this.recV + r); }

  // ---- cinematic inserts. Control stays live; movement keeps the pre-insert frame of reference.
  canInsert(force) {
    const g = this.g; if (!TUNE.on.finisherCam || !TUNE.opts.cinematic || this.c.noSlow || this.c.enc?.spec.cineCam === false || g.quick) return false;
    if (g.cam.mode !== 'follow' || g.cine) return false;
    return force || g.realTime - this.cineT > C.cineCoolSec;
  }
  insert(a, e, o = {}) {
    if (!this.canInsert(o.force)) return false;
    const g = this.g, mid = mix3(a.pos, e.pos, 0.5), axis = yawTo(a.pos, e.pos), r = (o.wide ? 4.2 : C.cineRadiusM) + (o.wide ? dist2(a.pos, e.pos) * 0.4 : 0);
    // choose the side nearer the current camera with room to breathe
    const camSide = Math.sign(wrap(yawTo(mid, g.cam.pos) - axis)) || 1;
    let pick = null;
    for (const s of [camSide, -camSide]) for (const off of [1.25, 1.7, 0.8, 2.3]) {
      const an = axis + s * off, from = [mid[0], mid[1] + 1.2, mid[2]], d = [Math.sin(an), 0, Math.cos(an)];
      const hit = g.world.raycast(from, d, r + 0.3, 'cam'), free = hit ? hit.t - 0.3 : r;
      if (!pick || free > pick.free + 0.5) pick = { an, free, s };
      if (free >= r) break;
    }
    if (pick.free < 1.6) return false;
    const low = (this.n = (this.n || 0) + 1) % 2 === 0;
    return this.orbit(null, { a0: pick.an - pick.s * 0.25, sweep: pick.s * 0.5, r: Math.min(r, pick.free), dur: o.dur || C.cineSec, h0: low ? 0.7 : 1.5, h1: low ? 1.0 : 1.3, up: 1.15, abs: true, pair: [a, e], fov: 46 });
  }
  orbit(subj, o) {
    const g = this.g, cam = g.cam;
    if (subj && !this.canInsert(true)) return false;
    this.cineT = g.realTime;
    const saved = { yaw: cam.yaw, pitch: cam.pitch, opts: cam.followOpts ? { ...cam.followOpts } : { ...(this.base ? { dist: this.base.dist, shoulder: this.base.shoulder, height: this.base.height, fov: this.base.baseFov } : {}) } };
    const base = o.abs ? 0 : subj.yaw; let t = 0, ctr = null;
    const ins = this.ins = { saved, t: 0, dur: o.dur };
    ins.fn = (cm, dt, rdt) => {
      t += rdt; ins.t = t; const u = easeInOut(clamp(t / o.dur, 0, 1));
      let p = subj ? subj.pos : mix3(o.pair[0].pos, o.pair[1].removed ? o.pair[0].pos : o.pair[1].pos, 0.5);
      ctr = ctr ? mix3(ctr, p, 1 - Math.exp(-10 * rdt)) : [...p];
      const an = base + o.a0 + o.sweep * u, look = [ctr[0], ctr[1] + o.up, ctr[2]];
      let pos = [ctr[0] + Math.sin(an) * o.r, ctr[1] + lerp(o.h0, o.h1, u), ctr[2] + Math.cos(an) * o.r];
      const d = sub(pos, look), l = Math.hypot(...d), n = norm(d), hit = g.world.raycast(look, n, l + C.collidePadM, 'cam');
      if (hit) pos = madd(look, n, Math.max(0.5, hit.t - C.collidePadM));
      cm.pos = pos; cm.look = look; cm.fov = o.fov || 50; cm.roll = 0;
    };
    cam.drive(ins.fn, { blend: 0.12 }); cam.aperture = 0.3;
    g.event('cineCam', { on: true });
    return true;
  }
  update(rdt) {
    const i = this.ins; if (!i) return;
    if (this.g.cam.custom !== i.fn) { this.ins = null; return; }     // a script took the camera
    if (i.t >= i.dur || this.g.cine) this.endInsert();
  }
  endInsert(now) {
    const i = this.ins; if (!i) return; this.ins = null; const cam = this.g.cam;
    if (cam.custom !== i.fn) return;
    const s = i.saved; cam.follow({ ...s.opts, yaw: s.yaw, pitch: s.pitch, blend: now ? 0 : C.returnBlendSec });
    this.base = this.wrote = null; this.g.event('cineCam', { on: false });
  }
}
