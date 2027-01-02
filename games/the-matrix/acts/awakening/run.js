// Traversal for the rooftop chase and the race to the phone. A self-contained controller so
// gaps, vaults and leaps behave the same whatever the combat controller does.
import { A, clamp, damp, lerp, dist2, mix3, yawTo, wrap, dampAngle, diff, sfx, fire, tallness, aspectOf } from './lib.js';
import { DRAW } from './hud.js';
import { painter } from './play.js';

const GRAV = 2 * A.jumpHeightM / A.jumpApexSec ** 2, V0 = 2 * A.jumpHeightM / A.jumpApexSec;

// Find a landing across a gap ahead. Returns {to, edge, gap} or null.
export function findLeap(world, p, dir, reach = A.leapReachM) {
  const gnd = d => world.ground(p[0] + dir[0] * d, p[1] + 2.5, p[2] + dir[2] * d, 0.4);
  let edge = -1;
  for (let d = 0; d <= A.leapEdgeM; d += 0.25) { const g = gnd(d); if (!g || g.y < p[1] - 4) { edge = d; break; } }
  if (edge < 0) return null;
  for (let d = edge + 0.25; d <= edge + reach; d += 0.25) {
    const g = gnd(d);
    if (g && g.y > p[1] - 4) {
      const gap = d - edge; if (gap < A.leapMinGapM) return null;
      const L = d + A.leapLandInM, to = [p[0] + dir[0] * L, 0, p[2] + dir[2] * L], g2 = world.ground(to[0], g.y + 0.5, to[2]);
      to[1] = g2 && g2.y > g.y - 1 ? g2.y : g.y; return { to, edge, gap };
    }
  }
  return null;
}
// A low obstacle directly ahead. Returns the landing point beyond it.
export function findVault(world, p, dir) {
  const x = p[0] + dir[0] * A.vaultProbeM, z = p[2] + dir[2] * A.vaultProbeM, g = world.ground(x, p[1] + A.vaultMaxM, z, 0);
  if (!g || !g.col || g.col.tag !== 'vault' || g.y - p[1] < 0.4) return null;
  for (let d = A.vaultProbeM + 0.4; d < 5; d += 0.3) {
    const q = [p[0] + dir[0] * d, p[1], p[2] + dir[2] * d], g2 = world.ground(q[0], p[1] + 0.3, q[2]);
    if (g2 && g2.y < p[1] + 0.3 && !world.collide([q[0], g2.y, q[2]], 0.35)) return { to: [q[0] + dir[0] * 0.4, g2.y, q[2] + dir[2] * 0.4], top: g.y - p[1] };
  }
  return null;
}

export class Runner {
  constructor(g, a, o = {}) {
    Object.assign(this, { g, a, o, vx: 0, vy: 0, vz: 0, coyote: 0, buffer: 0, grounded: true, air: 0, jumped: false, move: null, boost: 0, safe: [...a.pos], leaps: 0, vaults: 0, perfect: 0, falls: 0 });
    a.mode = 'fixed'; a.stop();
  }
  get speed() { return Math.hypot(this.vx, this.vz); }
  reset(p) { this.a.place(p); this.a.mode = 'fixed'; this.vx = this.vy = this.vz = 0; this.move = null; this.grounded = true; this.air = 0; this.jumped = false; this.buffer = 0; this.a.stopAnim(); this.a.pose(null); }
  start(kind, to, dur, arc) {
    const a = this.a; this.move = { kind, from: [...a.pos], to, t: 0, dur, arc }; this.buffer = 0; this.coyote = 0; this.grounded = false; this.air = 0; this.jumped = false;
    if (a.base === 'fall') a.pose(null);
    a.yaw = yawTo(a.pos, to);
    if (kind === 'leap') { a.anim('leap', { dur, hold: true }); this.g.sfx('jump'); this.g.sfx('whoosh'); this.g.fx('dust', { pos: [...a.pos] }); }
    else { a.anim('vault', { dur }); this.g.sfx('cloth'); }
  }
  step(dt, mx, mz, jump, sprint) {
    const { g, a } = this, w = g.world;
    if (jump) this.buffer = A.jumpBufferMs / 1000; else this.buffer -= dt;
    this.boost = Math.max(0, this.boost - A.leapBoostMps / A.boostDecaySec * dt);
    if (this.move) {
      const m = this.move; m.t += dt; const u = Math.min(1, m.t / m.dur);
      a.pos = mix3(m.from, m.to, u); a.pos[1] += m.arc * 4 * u * (1 - u); a.speed = dist2(m.from, m.to) / m.dur;
      if (u >= 1) {
        this.move = null; this.grounded = true; this.vy = 0; a.pos = [...m.to]; this.safe = [...m.to];
        const sp = (this.o.speed || A.runSpeedMps) + this.boost; this.vx = Math.sin(a.yaw) * sp; this.vz = Math.cos(a.yaw) * sp;
        if (m.kind === 'leap') { this.leaps++; a.stopAnim(); a.anim(m.arc > 1.4 ? 'roll' : 'land', { dur: 0.45 }); g.sfx(m.arc > 1.4 ? 'roll' : 'land'); g.fx('land_dust', { pos: [...a.pos] }); g.shake(0.15); this.o.onLand?.(m); }
        else { this.vaults++; g.score(15, 'vault'); this.o.onVault?.(m); }
      }
      return;
    }
    const mag = Math.min(1, Math.hypot(mx, mz)), top = ((sprint ? A.sprintSpeedMps : this.o.speed || A.runSpeedMps) + this.boost) * mag;
    const tx = mag > 0.01 ? mx / Math.hypot(mx, mz) * top : 0, tz = mag > 0.01 ? mz / Math.hypot(mx, mz) * top : 0;
    const rate = (this.o.speed || A.runSpeedMps) / (mag > 0.01 ? A.accelSec : A.decelSec) * (this.grounded ? 1 : A.airControl);
    if (this.grounded || mag > 0.01) { const dx = tx - this.vx, dz = tz - this.vz, d = Math.hypot(dx, dz), k = Math.min(d, rate * dt); if (d > 1e-6) { this.vx += dx / d * k; this.vz += dz / d * k; } }
    const sp = this.speed;
    if (sp > 0.3) a.yaw = dampAngle(a.yaw, Math.atan2(this.vx, this.vz), A.turnRateRad, dt);
    const dir = mag > 0.1 ? [mx / Math.hypot(mx, mz), 0, mz / Math.hypot(mx, mz)] : [Math.sin(a.yaw), 0, Math.cos(a.yaw)];
    // Leaps and vaults.
    this.coyote = this.grounded ? A.coyoteMs / 1000 : this.coyote - dt;
    const base = this.grounded ? a.pos : [a.pos[0], this.safe[1], a.pos[2]];
    this.leap = this.o.leaps !== false && this.coyote > 0 ? findLeap(w, base, dir) : null;
    const vault = this.grounded && mag > 0.3 ? findVault(w, a.pos, dir) : null;
    if (vault && (this.buffer > 0 || sp > 4)) { this.start('vault', vault.to, A.vaultSec, vault.top * 0.8); return; }
    if (this.buffer > 0 && this.coyote > 0) {
      if (this.leap) {
        const L = this.leap, perfect = L.edge <= A.leapPerfectM;
        if (perfect) { this.perfect++; this.boost = A.leapBoostMps; g.score(100, 'leap'); } else g.score(40, 'leap');
        const d = dist2(a.pos, L.to); this.start('leap', L.to, clamp(d / A.leapSpeedMps, 0.55, 1.3), Math.max(0.8, d * A.leapArcRatio)); this.move.perfect = perfect; this.o.onLeap?.(this.move); return;
      }
      this.vy = V0; this.grounded = false; this.coyote = this.buffer = 0; g.sfx('jump');
      // The take-off replaces any landing still playing, and fades into the airborne pose beneath it.
      this.jumped = true; a.anim('jump_start', { dur: A.jumpClipSec, fade: 0.06 });
    }
    const p = a.pos, before = [...p];
    p[0] += this.vx * dt; p[2] += this.vz * dt;
    const hit = w.collide(p, a.radius, a.height);
    if (hit && !this.grounded && hit.col.y1 - p[1] < A.mantleM && hit.col.tag !== '' && !hit.col.src.clip) { p[0] = before[0] + this.vx * dt; p[2] = before[2] + this.vz * dt; p[1] = hit.col.y1; this.vy = 0; }
    const gr = w.ground(p[0], p[1], p[2], 0.4);
    if (this.grounded && gr && p[1] - gr.y < 0.45) { p[1] = gr.y; this.vy = 0; this.safe = [...p]; }
    else {
      this.grounded = false; this.vy = Math.max(-A.maxFallMps, this.vy - GRAV * (this.vy < 0 ? A.fallGravityMul : 1) * dt); p[1] += this.vy * dt;
      this.air += dt;
      if (gr && p[1] <= gr.y && this.vy <= 0) {
        if (this.vy < -9) { g.sfx('land'); g.fx('land_dust', { pos: [...p] }); }
        if (this.jumped || a.base === 'fall') {
          if (this.vy < -5 && (!a.act || a.act.clip === 'jump_start')) a.anim('land', { dur: sp > 2 ? A.landRunClipSec : A.landClipSec, fade: 0.05 });
          else if (a.act?.clip === 'jump_start') a.stopAnim();
        }
        p[1] = gr.y; this.vy = 0; this.grounded = true; this.safe = [...p]; this.air = 0; this.jumped = false;
      }
      else if (p[1] < this.safe[1] - A.fallResetM) { this.falls++; this.o.onFall?.(this); }
    }
    a.speed = this.grounded ? sp : 0; a.vel = [this.vx, this.vy, this.vz]; a.grounded = this.grounded;
    if (sp > 0.1) a.moveDir = [this.vx / sp, 0, this.vz / sp];
    const want = !this.grounded && (this.jumped || this.air > A.fallPoseDelaySec) ? 'fall' : 'idle'; if (a.base !== want) a.pose(want);
  }
}

// Progress along a polyline.
export function route(pts) {
  const acc = [0]; for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + dist2(pts[i - 1], pts[i]));
  const len = acc[acc.length - 1];
  const at = s => { s = clamp(s, 0, len); let i = 1; while (i < pts.length - 1 && acc[i] < s) i++; const u = (s - acc[i - 1]) / (acc[i] - acc[i - 1] || 1); return { pos: mix3(pts[i - 1], pts[i], u), yaw: yawTo(pts[i - 1], pts[i]), i, u }; };
  const project = p => { let best = 0, bd = 1e9; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dz = b[2] - a[2], l2 = dx * dx + dz * dz, u = clamp(((p[0] - a[0]) * dx + (p[2] - a[2]) * dz) / l2, 0, 1), d = Math.hypot(a[0] + dx * u - p[0], a[2] + dz * u - p[2]); if (d < bd) { bd = d; best = acc[i - 1] + u * (acc[i] - acc[i - 1]); } } return best; };
  return { pts, len, at, project };
}

// Place a pursuer on the route, arcing over gaps.
export function pursue(g, a, R, s, off = 0, speed = 6) {
  const { pos, yaw } = R.at(s), p = [pos[0] + Math.cos(yaw) * off, pos[1], pos[2] - Math.sin(yaw) * off];
  const gr = g.world.ground(p[0], p[1] + 3, p[2], 0.4);
  a.mode = 'fixed'; a.yaw = yaw;
  if (gr && gr.y > p[1] - 3) { p[1] = gr.y; if (a.data.air) { a.data.air = false; a.stopAnim(); } a.speed = speed; }
  else { p[1] += 1.6; if (!a.data.air) { a.data.air = true; a.anim('leap', { dur: 1, hold: true }); } a.speed = 0; }
  a.pos = p; a.moveDir = [Math.sin(yaw), 0, Math.cos(yaw)];
}

// Run a route to its end. o: {route, chasers:[{a, off, lag, max}], text, onTick, shooters}
export function chase(g, a, o) {
  const R = route(o.route), run = new Runner(g, a, { speed: o.speed, leaps: o.leaps, onVault: o.onVault, onLeap: m => { if (m.perfect) g.toast('Perfect leap', 1); o.onLeap?.(m); }, onLand: o.onLand,
    onFall: r => { const s = Math.max(0, R.project(r.safe) - 6); let p = R.at(s).pos; for (let k = 0; k < 40; k++) { const q = R.at(Math.max(0, s - k)).pos, gr = g.world.ground(q[0], q[1] + 2, q[2]); if (gr && gr.y > q[1] - 2.5) { p = [q[0], gr.y, q[2]]; break; } } r.reset([...p, R.at(s).yaw]); g.post.fade = 0.8; g.fadeIn(0.4); g.toast('Back on the roof. Jump at the edge to leap.'); st.cs = Math.min(st.cs, s - 10); } });
  const st = { cs: -4, shotT: 3, aim: 0, mercy: 0, hp: 100, shots: 0, back: 0, pinned: 0 };
  const end = o.route[o.route.length - 1];
  g.objective(o.text, end); if (o.hint) g.hint(o.hint, o.hintSec || 6);
  // Close behind the shoulder. Upright screens centre her and stand a little further off; leaps pull back.
  const tall = tallness(aspectOf(g)), dist0 = A.chaseCamDistM + tall * 0.5;
  g.cam.follow({ dist: dist0, height: A.chaseCamHeightM, fov: A.chaseCamFov, shoulder: A.chaseCamShoulderM * (1 - tall), snap: true, yaw: R.at(R.project(a.pos)).yaw, pitch: -0.1 });
  let idle = 0;
  g.cam.assist = (c, _, dt) => {
    idle = g.input.lookX ? 0 : idle + dt; if (idle > 0.8 && run.speed > 2) c.yaw = dampAngle(c.yaw, R.at(R.project(a.pos) + 4).yaw, A.chaseCamK * 0.6, dt);
    c.baseFov = A.chaseCamFov + A.chaseFovGain * clamp((run.speed - 5) / 6, 0, 1);
    c.dist = damp(c.dist, dist0 + (run.move?.kind === 'leap' ? A.chaseLeapPullM : 0), 3, dt);
  };
  const k = diff(g, 0.8, 1, 1.08);
  return g.activity({ kind: 'chase', control: 'run', touch: o.fireBack ? ['jump', 'sprint', 'attack', 'dodge'] : ['jump', 'sprint'], labels: { attack: 'Fire', dodge: 'Evade' }, state: { draw: painter(DRAW.chase), danger: 0, aim: 0, gapLabel: o.gapLabel || 'Lead' },
    update(s, dt, g, inp) {
      const mv = g.moveVec(); run.step(dt, mv[0], mv[2], inp.consume("jump"), inp.down.sprint || o.autoSprint);
      if (g.quick) for (let i = 0; i < 3 && dist2(a.pos, end) > 4; i++) run.step(dt, mv[0], mv[2], !!run.leap && run.leap.edge < 0.8, true);
      const ps = R.project(a.pos); s.prog = ps / R.len;
      s.prompt = run.leap && run.grounded ? (run.leap.edge <= A.leapPerfectM ? 'LEAP!' : '{jump}  Leap') : st.aim > 0.2 && o.fireBack && st.shots < 3 ? inp.device === 'touch' ? 'Fire back or Evade' : '{attack} Fire back · {dodge} Evade' : ''; s.perfect = !!run.leap && run.leap.edge <= A.leapPerfectM;
      if (o.chasers) {
        const gap = ps - st.cs, band = clamp((gap - A.chaserGapM) / A.chaserGapM, -1, 1) * A.chaserBand * 2;
        let v = s.t < A.chaserGraceSec ? 2 : A.chaserSpeedMps * k * (1 + band); if (ps > R.len - 15) v *= 0.9;
        if (g.auto) v = Math.min(v, Math.max(0, (gap - 11) * 3));
        // Firing back spoils their aim and slows the pursuit for a moment.
        st.back -= dt; st.pinned -= dt;
        if (o.fireBack && inp.consume('attack') && st.back <= 0) {
          st.back = A.fireBackEverySec; const c = o.chasers[0].a;
          if (c.visible && !run.move) { fire(g, a, c.at(0, 1.3, 0)); if (st.pinned <= 0) { g.score(25, 'suppress'); o.onFireBack?.(); } st.pinned = A.suppressSec; if (st.aim) { st.aim = 0; st.shotT = A.shotEverySec; } }
        }
        // A well-timed evasion slips the incoming shot.
        st.evade = (st.evade || 0) - dt;
        if (inp.consume('dodge') && st.evade <= 0 && run.grounded && !run.move) {
          st.evade = A.evadeCooldownSec; a.anim(g.rand() < 0.5 ? 'dodge_l' : 'dodge_r', { dur: 0.4, upper: true }); sfx(g, 'whoosh');
          if (st.aim > 0) { st.mercy = A.mercySec; g.score(50, 'evade'); g.toast('Evaded', 0.8); }
        }
        if (st.pinned > 0) v *= A.suppressMul;
        st.cs += v * dt;
        for (const c of o.chasers) { const cs = Math.min(st.cs - (c.lag || 0), c.max ?? 1e9); c.a.show(cs > -2); if (cs > -2) pursue(g, c.a, R, cs, c.off || 0, cs >= (c.max ?? 1e9) ? 0 : v); }
        s.gap = clamp(gap / (A.chaserGapM * 1.6), 0, 1); s.danger = clamp(1 - gap / 10, 0, 1); g.intensity(0.6 + s.danger * 0.4);
        // Telegraphed shots from behind.
        st.mercy -= dt; st.shotT -= dt;
        if (o.shoot && s.t > A.chaserGraceSec && gap < 30) {
          if (st.shotT < A.shotTelegraphSec) { if (!st.aim) g.sfx('cock', { vol: 0.7 }); st.aim = 1 - st.shotT / A.shotTelegraphSec; }
          if (st.shotT <= 0) {
            st.shotT = A.shotEverySec * (0.8 + g.rand() * 0.5); st.aim = 0; st.shots++;
            const sh = o.chasers[st.shots % o.chasers.length].a, from = sh.at(0.2, 1.4, 0.5);
            const hit = st.shots > 2 && !run.move && st.mercy <= 0 && gap < 14 && !g.auto && g.rand() < 0.5;
            const to = hit ? a.chest : a.at((g.rand() < 0.5 ? -1 : 1) * 1.2, 0.2 + g.rand(), 3);
            g.fx('muzzle', { pos: from, weapon: 'pistol' }); g.fx('tracer', { pos: from, to, weapon: 'pistol' }); sfx(g, 'pistol', { pos: from, vol: 0.7 });
            if (hit) { st.hp -= A.shotDamage * diff(g, 0.5, 1, 1.4); st.mercy = A.mercySec; g.post.damage = 0.5; g.postTarget.damage = 0; g.sfx('hurt'); if (st.hp <= 0) return g.fail('Cut down on the rooftops. Keep moving and keep leaping.'); }
            else { g.fx('impact', { pos: to, surface: 'concrete' }); sfx(g, 'bullet_by', { vol: 0.6 }); }
          }
        }
        s.aim = st.aim; st.hp = Math.min(100, st.hp + dt * 2);
        if (gap < A.chaserCatchM) return g.fail(o.failText || 'The Agent caught you. Keep running.');
      }
      const r = o.onTick?.(s, dt, run, st); if (r) return r;
      if (dist2(a.pos, end) < (o.r || 3) || ps >= R.len - 1.5) return { leaps: run.leaps, perfect: run.perfect, falls: run.falls, vaults: run.vaults, t: s.t };
    },
    bot(s, inp) {
      const ps = R.project(a.pos), t = R.at(ps + 3).pos, dx = t[0] - a.pos[0], dz = t[2] - a.pos[2], l = Math.hypot(dx, dz) || 1;
      g.setMove(dx / l, dz / l); inp.down.sprint = true;
      if (run.leap && run.leap.edge < 0.8) inp.tap('jump');
      if (o.fireBack && st.aim > 0.5) inp.tap('attack');
    },
    end() { g.cam.assist = null; g.objective(''); a.speed = 0; a.vel = [0, 0, 0]; a.stopAnim(); a.pose(null); if (!o.keepFixed) { if (run.move) a.pos = [...run.move.to]; a.mode = 'ground'; a.grounded = true; } },
  });
}
