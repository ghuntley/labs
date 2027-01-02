// Bespoke mechanics for act 3, built on g.activity. Each works with keys, mouse, pad and touch.
import { TUNE as K } from './tuning.js';
import { D, project, fromPointer, fromPointerScan, visibleX, visibleY, perPixel, scanAspect, scanHalf } from './draw.js';
import { ease, sfx, impact, slow, fail, caption } from './lib.js';
import { approach, clamp, damp, dist2, lerp, sub, wrap, yawTo } from '../../core/util.js';

const ACT = ['attack', 'interact', 'jump'];
export const held = i => ACT.some(a => i.down[a]);
export const tapped = i => { let h = false; for (const a of ACT) if (i.consume(a)) h = true; return h; };
const quick = g => (g.quick ? 6 : 1);

/** Run an activity with shared bookkeeping. */
export function activity(g, kind, def) {
  return g.activity({
    control: 'none', touch: ['attack'], ...def, kind,
    state: { draw: D[kind], ...def.state },
    init(s, g) { s.k = ease(g); if (g.ui.banner) g.ui.banner.dur = Math.min(g.ui.banner.dur, g.ui.banner.t + 0.2); if (def.hint && !def.quiet && g.opts.hints !== false) g.hint(def.hint, 5); def.init?.(s, g); },
    update(s, dt, g, i) { if (K.on.lateHints && def.hint && g.opts.hints !== false && s.t > K.lateHintSec && !s.hinted) { s.hinted = true; g.hint(def.hint, 7); } return def.update(s, dt, g, i); },
    end(s, g) { for (const a of ACT) if (g.auto) g.input.release(a); g.hint(''); def.end?.(s, g); },
  });
}
/**
 * True when an unlocked mouse moved. The shell then parks ax/ay under the pointer and also feeds look;
 * a locked mouse, pad or touch drag only moves ax/ay by the look delta.
 */
export function moved(s, i) {
  const lx = s.lax ?? 0, ly = s.lay ?? 0;
  if (i.mx || i.my) { s.abs = false; return false; }
  if (i.ax === lx && i.ay === ly) return false;
  const c = v => clamp(v, -1, 1);
  if (Math.abs(i.ax - c(lx + i.lookX * 2)) > 1e-4 || Math.abs(i.ay - c(ly - i.lookY * 2)) > 1e-4) s.abs = true;
  else if (i.device !== 'keys' || (globalThis.document?.pointerLockElement)) s.abs = false;
  return !!s.abs;
}
/**
 * Cursor in -1..1 driven by stick, mouse look, touch drag or an unlocked pointer.
 * In world-mapped cursor space the limits follow the visible frame, so narrow screens keep the cursor in view.
 */
function cursor(s, i, dt, rate, lim = 0.95, g, map = fromPointer) {
  let lx = lim, ly = lim, k = 1;
  if (g && map === fromPointer && !g.auto) {
    const vx = visibleX(g), vy = visibleY(g); lx = Math.min(lim, vx * lim); ly = Math.min(lim * 1.4, vy * lim);
    k = Math.min(1, Math.max(0.45, vx));   // the same push crosses a narrow frame at a similar pace
    s.x = clamp(s.x, -lx, lx); s.y = clamp(s.y, -ly, ly);
  }
  s.lx = lx; s.ly = ly;
  if (moved(s, i)) {
    const [x, y] = g ? map(g, i.ax, i.ay) : [i.ax, i.ay];
    s.px = x; s.py = y; s.x = clamp(x + (s.ox || 0), -lx, lx); s.y = clamp(y + (s.oy || 0), -ly, ly); s.lax = i.ax; s.lay = i.ay; return;
  }
  if (!s.abs) s.ox = s.oy = 0;
  if (s.hot && i.assist) k *= 0.6;
  s.x = clamp(s.x + (i.mx * rate * dt + i.lookX * 2.2) * k, -lx, lx); s.y = clamp(s.y + (i.my * rate * dt - i.lookY * 2.2) * k, -ly, ly);
  s.lax = i.ax; s.lay = i.ay;
}
/** Sway the cursor. Under an absolute pointer the sway is a bounded offset. */
function sway(s, dx, dy, ox, oy) {
  const lx = s.lx ?? 0.95, ly = s.ly ?? 0.95;
  if (s.abs && s.px !== undefined) { s.ox = ox; s.oy = oy; s.x = clamp(s.px + ox, -lx, lx); s.y = clamp(s.py + oy, -ly, ly); }
  else { s.x = clamp(s.x + dx, -lx, lx); s.y = clamp(s.y + dy, -ly, ly); }
}
function seek(s, x, y, dt = 1 / 30, rate = 3) { s.x = approach(s.x, x, rate * dt); s.y = approach(s.y, y, rate * dt); }
/** Hit radius in cursor units, never smaller than a fingertip on touch screens. */
const reachOf = (g, r) => (g.input.device === 'touch' && !g.auto ? Math.max(r * K.touchReachMul, K.touchReachPx * perPixel(g)) : r);
/** World point to cursor space for a 16:9 view. Painters project the stored world point, so any aspect works. */
const toCur = (g, p) => { const q = project(g, p, 1600, 900); return [q.x / 800 - 1, 1 - q.y / 450]; };
/** Keep a target within reach of the cursor on any screen. */
function mark(s, g) {
  const [x, y] = toCur(g, s.aim);
  s.tx = g.auto ? x : clamp(x, -s.lx, s.lx); s.ty = g.auto ? y : clamp(y, -s.ly, s.ly);
  return [s.tx, s.ty];
}

// ---------------------------------------------------------------- Cypher's phone drop
export function phoneDrop(g, watchers, me) {
  const look = on => watchers.forEach(a => { if (on) { a.turn(me); a.look(me); } else { a.turn(a.data.home); a.look(null); } });
  watchers.forEach(a => { a.data.home = a.yaw; });
  return activity(g, 'drop', {
    touch: ['interact'], labels: { interact: 'Drop' }, quiet: true, hint: 'Hold {interact} while nobody is looking',
    state: { phase: 'safe', left: K.dropSafeSec * 0.6, hold: 0, caught: 0 },
    update(s, dt, g, i) {
      s.left -= dt;
      if (s.left <= 0) {
        if (s.phase === 'safe') { s.phase = 'warn'; s.left = K.dropWarnSec * s.k; sfx(g, 'cloth'); }
        else if (s.phase === 'warn') { s.phase = 'watch'; s.left = K.dropGazeSec; look(true); }
        else { s.phase = 'safe'; s.left = K.dropSafeSec * s.k; look(false); }
      }
      if (held(i)) {
        if (s.phase === 'watch') { if (s.hold > 0.05) { s.caught++; g.sfx('ui_error'); g.toast('Too risky. Wait for them to look away.'); } s.hold = 0; }
        else { if (s.hold === 0) sfx(g, 'cloth', { vol: 0.5 }); s.hold += dt * quick(g) / K.dropHoldSec; }
      } else s.hold = Math.max(0, s.hold - dt * 2);
      if (s.hold >= 1) return { caught: s.caught };
    },
    bot(s, i) { if (s.phase === 'safe') i.press('interact'); else i.release('interact'); },
    end() { look(false); },
  });
}

// ---------------------------------------------------------------- first-person looking
/** targets: [{pos, label, must, live, onSpot}]. Ends when `until(s)` or every `must` target is spotted. */
export function lookAround(g, eye, o) {
  const s0 = { yaw: o.yaw ?? 0, pitch: o.pitch ?? 0, targets: o.targets, need: o.need ?? K.driveSpotSec, text: o.text, sub: o.sub, guide: o.guide, eye };
  const cam = c => { const e = typeof eye === 'function' ? eye() : eye; c.pos = e; c.look = [e[0] + Math.sin(s.yaw) * Math.cos(s.pitch), e[1] + Math.sin(s.pitch), e[2] + Math.cos(s.yaw) * Math.cos(s.pitch)]; c.fov = o.fov || 55; c.aperture = 0; c.roll = 0; };
  let s = s0;
  const yr = o.yawRange || [-Math.PI * 4, Math.PI * 4], pr = o.pitchRange || [-0.6, 0.7];
  const aimAt = t => { const e = typeof eye === 'function' ? eye() : eye, d = sub(t.pos, e); return [yawTo(e, t.pos), Math.atan2(d[1], Math.hypot(d[0], d[2]))]; };
  return activity(g, 'look', {
    touch: [], state: s0, hint: g.input.device === 'touch' ? (o.touchHint || 'Drag or use the stick to look around') : o.hint || 'Look around with {move}',
    init(st) { s = st; g.cam.drive(cam, { blend: o.blend ?? 0.4 }); },
    update(s, dt, g, i) {
      s.yaw = clamp(s.yaw - i.mx * K.driveLookRate * dt - i.lookX * 1.2, yr[0], yr[1]);
      s.pitch = clamp(s.pitch + i.my * K.driveLookRate * 0.7 * dt - i.lookY * 1.2, pr[0], pr[1]);
      const tap = tapped(i);
      o.tick?.(s, dt);
      for (const t of s.targets) {
        if (t.done || !t.live) continue;
        const [y, p] = aimAt(t), err = Math.hypot(wrap(y - s.yaw), p - s.pitch);
        if (err < (t.r || K.driveSpotRadius) * s.k) { t.v = (t.v || 0) + (tap ? s.need : dt * quick(g)); }
        else t.v = Math.max(0, (t.v || 0) - dt * 0.5);
        if (t.v >= s.need) { t.done = true; g.sfx('ui_ok', { rate: 1 + 0.06 * s.targets.filter(q => q.done).length }); t.onSpot?.(s); }
      }
      if (o.until ? o.until(s) : s.targets.every(t => !t.must || t.done)) return s;
    },
    bot(s, i) {
      const t = s.targets.find(t => t.live && !t.done && (t.must || o.botAll));
      const [y, p] = t ? aimAt(t) : (o.botIdle?.(s) || [s.yaw, s.pitch]);
      const st = (g.quick ? 0.5 : 0.06); s.yaw = clamp(s.yaw + clamp(wrap(y - s.yaw), -st, st), yr[0], yr[1]); s.pitch = approach(s.pitch, p, st);
    },
  });
}

// ---------------------------------------------------------------- the spoon
export const swayAt = t => Math.sin(t * K.spoonSwayHz * Math.PI * 2) * 0.62;
export function bendSpoon(g, o = {}) {
  return activity(g, 'spoon', {
    touch: [], quiet: true, hint: 'Sway gently with {move}. Forcing it does nothing.',
    state: { x: 0, tx: 0, v: 0, force: 0, calm: 0, band: K.spoonBand, grace: 0, forced: 0, cool: 0, in: false },
    update(s, dt, g, i) {
      const q = quick(g);
      s.tx = swayAt(s.t);
      s.band = K.spoonBand * s.k * (1 + clamp((s.t - K.spoonAssistAfterSec) / 30, 0, 0.8));
      // An unlocked mouse may also lead the sway.
      const abs = moved(s, i);
      if (abs) s.goal = clamp(i.ax * 1.4, -1, 1);
      s.lax = i.ax; s.lay = i.ay;
      if (i.mx || (i.lookX && !abs)) { s.goal = undefined; s.x = clamp(s.x + i.mx * K.spoonFollowRate * dt + i.lookX * 2, -1, 1); }
      else if (s.goal !== undefined) s.x = approach(s.x, s.goal, K.spoonFollowRate * 1.5 * dt);
      const push = held(i);
      s.force = clamp(s.force + (push ? K.spoonForceRise : -K.spoonForceFall) * dt, 0, 1);
      s.forcing = push || s.force > K.spoonForceLimit;
      if (Math.abs(s.x - s.tx) < s.band) s.grace = K.spoonGraceSec; else s.grace -= dt;
      s.in = s.grace > 0 && !s.forcing;
      s.cool -= dt;
      if (s.forcing) { s.v = Math.max(0, s.v - K.spoonDrainPerSec * dt); if (s.force > K.spoonForceLimit && s.cool <= 0) { s.cool = 5; s.forced++; g.shake(0.15); o.onForce?.(s); } }
      else if (s.in) s.v += K.spoonFillPerSec * dt * q * (s.t > K.spoonAssistAfterSec ? 1.5 : 1);
      else s.v = Math.max(0, s.v - K.spoonDrainPerSec * 0.15 * dt);
      s.calm = damp(s.calm, s.in ? 1 : 0, 3, dt);
      const step = Math.floor(s.v * 6); if (step > (s.step || 0)) { s.step = step; g.sfx('spoon', { rate: 0.8 + step * 0.08, vol: 0.5 }); }
      o.tick?.(s, dt);
      if (s.v >= 1) return { forced: s.forced, t: s.t };
    },
    bot(s) { s.goal = swayAt(s.t + 0.05); },
  });
}

// ---------------------------------------------------------------- weighing two lives
export function weighLives(g, o = {}) {
  return activity(g, 'hands', {
    touch: [], quiet: true, hint: 'Tilt toward each life with {move}',
    state: { tilt: 0, l: 0, r: 0, need: 1.2 },
    update(s, dt, g, i) {
      const drift = Math.sin(s.t * 1.3) * K.handsDrift * 0.4;
      const m = i.mx;
      const abs = moved(s, i);
      if (abs) s.goal = clamp(i.ax * 1.5, -1, 1); s.lax = i.ax; s.lay = i.ay;
      if (i.lookX && !abs) { s.goal = undefined; s.tilt = clamp(s.tilt + i.lookX * 2.5, -1, 1); }
      if (m) { s.goal = undefined; s.tilt = clamp(s.tilt + (m * 1.6 + drift) * dt, -1, 1); } else if (s.goal !== undefined) s.tilt = approach(s.tilt, s.goal, 2 * dt); else s.tilt = clamp(s.tilt + drift * dt, -1, 1);
      const q = quick(g) * dt;
      if (s.tilt < -0.5) { if (s.l < s.need && s.l + q >= s.need) g.sfx('heartbeat'); s.l += q; }
      if (s.tilt > 0.5) { if (s.r < s.need && s.r + q >= s.need) g.sfx('heartbeat', { rate: 1.1 }); s.r += q; }
      o.tick?.(s, dt);
      if ((s.l >= s.need && s.r >= s.need) || s.t > K.handsSec * 3) return s.tilt < 0 ? 'morpheus' : 'neo';
    },
    bot(s) { s.goal = s.r < s.need ? 1 : -1; },
  });
}

// ---------------------------------------------------------------- operator console
const PLANS = {
  code: { plan: Array.from({ length: 22 }, (_, i) => [-0.95 + i * 0.09, 1 - ((i * 37) % 10) / 12, -0.95 + i * 0.09, -1 + ((i * 53) % 10) / 14]) },
  blueprint: { plan: [[-0.9, -0.8, 0.9, -0.8], [0.9, -0.8, 0.9, 0.8], [0.9, 0.8, -0.9, 0.8], [-0.9, 0.8, -0.9, -0.8], [-0.9, 0.1, 0.9, 0.1], [-0.9, -0.1, 0.9, -0.1], [-0.5, 0.1, -0.5, 0.8], [-0.1, 0.1, -0.1, 0.8], [0.35, 0.1, 0.35, 0.8], [-0.4, -0.1, -0.4, -0.8], [0.1, -0.1, 0.1, -0.8], [0.5, -0.1, 0.5, -0.8], [0.1, -0.3, 0.3, -0.3], [0.1, -0.45, 0.3, -0.45], [0.1, -0.6, 0.3, -0.6], [0.3, -0.1, 0.3, -0.8], [-0.75, 0.45, -0.5, 0.45]] },
  map: { plan: [[-1, -0.5, 1, -0.4], [-1, 0.1, 1, 0.2], [-1, 0.65, 1, 0.6], [-0.6, -1, -0.55, 1], [-0.15, -1, -0.1, 1], [0.4, -1, 0.45, 1], [0.8, -1, 0.75, 1], [-1, -0.9, 0.2, 1]] },
};
export function scan(g, theme, text, targets, o = {}) {
  return activity(g, 'scan', {
    touch: [], quiet: true, hint: 'Sweep with {move} until the signal peaks, then hold still',
    state: { theme, text, ...PLANS[theme], targets: targets.map(t => ({ ...t })), n: 0, x: 0, y: 0, lock: 0, near: 0, reveal: 0, since: 0, tick: 0 },
    init(s) { s.cur = s.targets[0]; g.sfx('typing'); },
    update(s, dt, g, i) {
      cursor(s, i, dt, K.scanRate, 1, g, fromPointerScan); s.since += dt;
      const t = s.cur, d = Math.hypot(s.x - t.x, (s.y - t.y) * (g.auto ? 0.64 : scanAspect(g))), r = i.device === 'touch' ? Math.max(K.scanRadius * s.k * K.touchScanMul, K.touchScanPx / scanHalf(g)) : K.scanRadius * s.k;
      s.r = r; s.near = clamp(1 - (d - r) / 0.9, 0, 1);
      s.reveal = clamp((s.since - K.scanHintAfterSec / s.k) / 3, 0, 1);
      if ((s.tick -= dt) <= 0) { s.tick = lerp(0.7, 0.12, s.near); g.sfx('beep', { vol: 0.25, rate: 0.8 + s.near * 0.8 }); }
      s.lock = d < r * 1.3 ? s.lock + dt * quick(g) / K.scanLockSec : Math.max(0, s.lock - dt);
      if (s.lock >= 1) {
        t.done = true; s.lock = 0; s.since = 0; s.n++; g.sfx('download', { vol: 0.6, rate: 1 + s.n * 0.06 }); g.score(K.scoreStep, 'scan');
        o.onLock?.(t, s.n);
        s.cur = s.targets[s.n]; if (!s.cur) return { t: s.t };
      }
    },
    bot(s) { if (s.cur) seek(s, s.cur.x, s.cur.y, 1 / 30, g.quick ? 20 : 1.2); },
  });
}

// ---------------------------------------------------------------- stealth against flashlight patrols
/** guards: [{actor, route:[a,b,...]}]. Returns a controller; `caught` resolves never (fails) unless onCaught. */
export function patrols(g, guards, o = {}) {
  const S = { v: 0, seen: false, grace: 0, peak: 0, from: null, on: true, k: ease(g), guards };
  for (const G of guards) {
    G.i = 0; G.wait = G.delay || 0; G.actor.data.torch = 1; G.actor.pose('rifle_aim'); G.actor.hold('smg'); G.actor.team = 'foe';
    G.pts = G.route.map(p => g.where(p).pos);
  }
  const scr = g.screen({ kind: 'btr-stealth', paint: D.stealth, v: 0 });
  const stop = g.every(dt => {
    const p = g.player; if (!p || !S.on) return;
    let seen = 0, from = null;
    for (const G of guards) {
      const a = G.actor;
      if (!a.goal) {
        if ((G.wait -= dt) <= 0) { G.i = (G.i + 1) % G.pts.length; a.turn(null); a.walk(G.pts[G.i], { speed: G.speed || K.guardSpeedMps, timeout: 20 }); G.wait = K.guardPauseSec; G.base = null; }
        else { G.base ??= a.yaw; a.yaw = G.base + Math.sin(g.time * 1.4 + G.i) * 0.7; }
      }
      const d = dist2(a.pos, p.pos), ang = Math.abs(wrap(yawTo(a.pos, p.pos) - a.yaw));
      const range = K.guardRangeM * (p.crouch ? 0.75 : 1);
      let see = 0;
      if (Math.abs(a.pos[1] - p.pos[1]) < 2.5 && g.world.clear(a.eye, p.chest, 'shot')) {
        if (d < K.nearM) see = 2; else if (d < range && ang < K.guardHalfAngleRad) see = 1.3 - d / range;
      }
      a.data.alert = see > 0 ? 1 : 0;
      if (see > seen) { seen = see; from = a.eye; }
    }
    if (g.cine || g.ctrl !== 'walk') seen = 0;
    if (seen) {
      S.grace += dt;
      if (S.grace > K.guardGraceSec * S.k) {
        if (!S.seen) { g.sfx('sting', { vol: 0.4 }); }
        S.seen = true; S.from = from;
        S.v += K.guardFillPerSec * seen * (p.crouch ? K.crouchMul : p.speed > 4 ? K.runMul : 1) / S.k * dt;
      }
    } else { S.grace = Math.max(0, S.grace - dt); S.seen = false; S.v = Math.max(0, S.v - K.guardDrainPerSec * dt); }
    S.peak = Math.max(S.peak, S.v); g.intensity(0.3 + S.v * 0.7);
    Object.assign(scr, { v: S.v, seen: S.seen, from: S.from });
    if (S.v >= 1) { S.on = false; if (o.onCaught) o.onCaught(S); else fail(g, o.why || 'A flashlight found you in the dark.'); }
  });
  S.stop = () => { S.on = false; stop(); if (g.ui.screen === scr) g.screen(null); for (const G of guards) G.actor.stop(); };
  /** Would standing at `p` be risky soon? Used by the autopilot. */
  S.risk = p => guards.some(G => { const a = G.actor, d = dist2(a.pos, p); return d < K.guardRangeM * 0.9 && (d < 3.5 || Math.abs(wrap(yawTo(a.pos, p) - a.yaw)) < 1.1) && g.world.clear(a.eye, [p[0], p[1] + 1.2, p[2]]); });
  return S;
}
/** Sneak through waypoints; the autopilot waits in cover while a guard watches the way ahead. */
export async function sneak(g, S, route, text, o = {}) {
  g.objective(text, route[route.length - 1], { hint: o.hint });
  if (o.tip && g.opts.hints !== false) g.hint(o.tip, 7);
  g.ui.touch = ['crouch'];
  let wi = 0, waited = 0;
  await g.task(dt => {
    const p = g.player, end = g.where(route[route.length - 1]).pos;
    while (wi < route.length - 1 && dist2(p.pos, g.where(route[wi]).pos) < 1.3) { wi++; o.onLeg?.(wi); }
    return dist2(p.pos, end) < (o.r || 1.6);
  }, { kind: 'reach', bot: (i, t) => {
    const wp = g.where(route[wi]).pos, p = g.player.pos, d = dist2(p, wp) || 1, ahead = [p[0] + (wp[0] - p[0]) / d * 1.5, p[1], p[2] + (wp[2] - p[2]) / d * 1.5];
    if (g.quick) { g.player.place(g.where(route[route.length - 1]).pos); return; }
    if (S.risk(ahead) && !S.risk(p) && waited < 14) { waited += 1 / 60; t.stuck = 0; return; }
    if (t.wi !== wi) { t.wi = wi; t.wp = null; waited = 0; }
    g.botWalk(wp, t, false);
  } });
  g.ui.touch = null; g.objective('');
}

// ---------------------------------------------------------------- descent inside the wall
export function descend(g, me, o) {
  const y0 = me.pos[1], len = o.len || K.descendM;
  return activity(g, 'climb', {
    touch: ['attack'], labels: { attack: 'Hurry' }, quiet: true, hint: '{move} down to climb. Hold {attack} to hurry, but that is loud.',
    state: { phase: 'go', left: len, next: K.patrolGapSec, noise: 0, p: 0, sub: 'Move down. Hurrying makes noise.', n: 0, stepT: 0, v: 0 },
    update(s, dt, g, i) {
      s.next -= dt * (g.quick ? 3 : 1);
      if (s.next <= 0) {
        if (s.phase === 'go') { s.phase = 'warn'; s.next = K.patrolWarnSec * s.k; sfx(g, 'step', { vol: 0.9 }); caption(g, '[boots approaching]'); o.onPhase?.('warn', s); }
        else if (s.phase === 'warn') { s.phase = 'hold'; s.next = K.patrolSec; s.held = 0; o.onPhase?.('hold', s); }
        else { s.phase = 'go'; s.next = K.patrolGapSec * g.rand.range(0.8, 1.2); s.n++; g.score(K.scoreStep, 'still'); o.onPhase?.('go', s); }
      }
      const mv = held(i) ? 1 : clamp(-i.my, 0, 1), rush = held(i) || (i.down.sprint && i.device !== 'touch');
      s.v = damp(s.v, mv * (rush ? K.climbRushMps : K.climbSpeedMps), 10, dt);
      const moving = mv > 0.1;
      s.left = Math.max(0, s.left - s.v * dt * (g.quick ? 5 : 1)); s.p = 1 - s.left / len;
      if (moving) {
        if (s.phase === 'hold') { s.held += dt; if (s.held > 0.25 * s.k) s.noise += K.noiseRushPerSec * 1.3 / s.k * dt; }
        else s.noise += (rush ? K.noiseRushPerSec : K.noisePerSec) / s.k * dt;
        if ((s.stepT -= dt * s.v) <= 0) { s.stepT = 0.7; sfx(g, rush ? 'impact_metal' : 'cloth', { vol: rush ? 0.35 : 0.5, pos: me.pos }); }
      } else { s.noise -= K.noiseDrainPerSec * dt; if (s.phase === 'hold') s.held = 0; }
      s.noise = clamp(s.noise, 0, 1);
      me.base = moving ? 'climb' : 'hang';
      me.pos[1] = y0 - (len - s.left);
      g.intensity(0.25 + s.noise * 0.6 + (s.phase === 'hold' ? 0.2 : 0));
      o.tick?.(s, dt);
      if (s.noise >= 1) { if (g.auto) s.noise = 0.5; else { fail(g, 'The pipes rang out and the troopers heard you.'); return; } }
      if (s.left <= 0) return { t: s.t };
    },
    bot(s, i) { i.my = s.phase === 'go' && s.noise < 0.6 ? -1 : 0; if (s.phase === 'go' && s.noise < 0.25 && !g.quick) i.press('attack'); else i.release('attack'); },
    end() { me.base = 'hang'; },
  });
}

export function stifle(g, o = {}) {
  return activity(g, 'breath', {
    touch: ['interact'], labels: { interact: 'Stifle' }, quiet: true, hint: 'Hold {interact} to push the cough down. Release before you run out of air.',
    state: { who: o.title, v: 0.5, p: 0, lo: K.breathLo, hi: K.breathHi, spike: 2.2, out: 0, over: 0 },
    init(s) { const m = (s.lo + s.hi) / 2, w = (s.hi - s.lo) / 2 * s.k; s.lo = m - w; s.hi = m + w; },
    update(s, dt, g, i) {
      s.v += (held(i) ? -K.breathCalmPerSec : K.breathRisePerSec * (1 + s.p * 0.5)) * dt;
      if ((s.spike -= dt) <= 0) { s.spike = g.rand.range(1.8, 3); s.v += K.breathSpike * 0.6; g.shake(0.2); sfx(g, 'breath'); o.onSpike?.(s); }
      s.v = clamp(s.v, 0, 1);
      const ok = s.v >= s.lo && s.v <= s.hi;
      s.p += dt * quick(g) / K.breathSec * (ok ? 1 : 0.45);
      if (!ok) s.out += dt;
      if (s.v >= 1) s.over += dt;
      g.grade({ vignette: s.v * 0.6, desat: s.v < s.lo ? 0.5 : 0 });
      o.tick?.(s, dt);
      if (s.p >= 1 || s.over > 2.5) return { clean: s.out < 2 };
    },
    bot(s, i) { if (s.v > (s.lo + s.hi) / 2 + 0.08) i.press('interact'); else if (s.v < (s.lo + s.hi) / 2 - 0.08) i.release('interact'); },
    end() { g.grade({ vignette: 0, desat: 0 }); },
  });
}

// ---------------------------------------------------------------- firing blind through plaster
/**
 * The cursor maps onto a rectangle of wall: toWorld(x, y) with x,y in -1..1.
 * o: {toWorld, onShot(p, hit), onIncoming(p, hit), onSpawn(f), onMove(f), onKill(f)}
 */
export function wallFire(g, o) {
  const total = g.quick ? 2 : K.wallFoes;
  return activity(g, 'wall', {
    touch: ['attack', 'reload'], labels: { attack: 'Fire' }, quiet: true, hint: 'Aim with {move}, fire with {attack}. Shoot the ones about to fire.',
    state: { x: 0, y: 0, foes: [], left: total, spawned: 0, hp: 1, lag: 1, ammo: K.wallMag, reload: 0, cool: 0, buf: 0, mercy: 0, hitT: 0, spawnT: 0.5, r: K.wallHitRadius, max: K.wallFoeHp, shots: 0, hits: 0, incoming: 0, streak: 0 },
    init(s) { s.r = K.wallHitRadius * Math.min(1.3, s.k); s.span = 0.8; },
    update(s, dt, g, i) {
      cursor(s, i, dt, K.wallAimRate, 0.95, g);
      if (!g.auto || !g.opts.headless || g.aspect !== 16 / 9) { s.span = clamp(visibleX(g) * 0.7, 0.15, 0.8); s.r = reachOf(g, K.wallHitRadius * Math.min(1.3, s.k)); }
      s.cool -= dt; s.buf -= dt; s.mercy -= dt; s.hitT -= dt; s.lag = approach(s.lag, s.hp, dt * 0.3);
      const live = s.foes.filter(f => f.alive);
      if ((s.spawnT -= dt) <= 0 && s.spawned < total && live.length < 2) {
        const side = s.spawned % 2 ? 1 : -1, f = { id: s.spawned, x: side * g.rand.range(0.25, 0.87) * s.span, y: g.rand.range(-0.25, 0.3), hp: K.wallFoeHp, alive: true, tele: 0, next: K.wallFoeGapSec * g.rand.range(0.7, 1.2) * s.k, vx: -side * 0.12, t: 0 };
        s.spawned++; s.foes.push(f); live.push(f); s.spawnT = 1.8; o.onSpawn?.(f); sfx(g, 'step_run', { pos: o.toWorld(f.x, f.y) });
      }
      let busy = live.some(f => f.tele > 0);
      for (const f of live) {
        f.t += dt;
        if (f.tele > 0) {
          f.tele += dt / (K.wallTelegraphSec * s.k);
          if (f.tele >= 1) {
            f.tele = 0; f.next = K.wallFoeGapSec * g.rand.range(0.8, 1.3) * s.k; s.incoming++;
            const hit = s.incoming > 1 && s.mercy <= 0;   // the first volley always misses
            if (hit) { const dmg = K.wallDamage / s.k * (s.hp < 0.2 ? 0.5 : 1) * (g.auto ? 0.3 : 1); s.hp -= dmg; s.mercy = K.on.mercy ? K.wallMercySec : 0; s.streak = 0; g.post.damage = 0.7; g.postTarget.damage = 0; impact(g, false); sfx(g, 'hurt'); }
            o.onIncoming?.(f, hit);
          }
        } else {
          f.x = clamp(f.x + f.vx * dt, -s.span, s.span); if (Math.abs(f.x) >= s.span) f.vx = -Math.sign(f.x) * Math.abs(f.vx);
          f.next -= dt;
          if (f.next <= 0 && !busy) { busy = true; f.tele = 0.001; g.sfx('cock', { pos: o.toWorld(f.x, f.y) }); }
        }
        o.onMove?.(f);
      }
      const tgt = live.find(f => Math.hypot((f.x - s.x) * 1.6, f.y - s.y) < s.r * 1.25);
      if (tgt && i.assist && !g.auto) { s.x = damp(s.x, tgt.x, 3, dt); s.y = damp(s.y, tgt.y, 3, dt); }
      s.hot = !!tgt;
      if (s.reload > 0) { s.reload -= dt / K.wallReloadSec; if (s.reload <= 0) { s.reload = 0; s.ammo = K.wallMag; } }
      else if (i.consume('reload') && s.ammo < K.wallMag) { s.reload = 1; g.sfx('reload'); }
      if (tapped(i)) s.buf = K.inputBufferSec;
      else if (i.device === 'touch' && i.down.attack && (i.held.attack || 0) > K.touchAutoFireSec) s.buf = K.inputBufferSec;   // holding the button keeps firing
      if (s.buf > 0 && s.cool <= 0 && s.reload <= 0) {
        s.buf = 0; s.cool = K.wallFireGapSec; s.ammo--; s.shots++;
        const p = o.toWorld(s.x, s.y);
        if (tgt) {
          tgt.hp--; s.hits++; s.hitT = 0.15; tgt.tele = 0; tgt.next = Math.max(tgt.next, 1.2); g.score(10, 'hit');
          if (tgt.hp <= 0) { tgt.alive = false; s.left--; s.streak++; g.stats.kills++; g.score(100 + s.streak * 10, 'kill'); impact(g, s.left === 0); if (s.left === 0) slow(g); o.onKill?.(tgt); }
          else impact(g, false);
        }
        o.onShot?.(p, tgt, s);
        if (s.ammo <= 0) { s.reload = 1; g.sfx('reload'); }
      }
      o.tick?.(s, dt);
      if (s.hp <= 0) { fail(g, 'Gunfire through the plaster cut you down.'); return; }
      if (s.left <= 0) return { acc: s.hits / Math.max(1, s.shots), hp: s.hp };
    },
    bot(s, i) {
      const f = s.foes.filter(f => f.alive).sort((a, b) => b.tele - a.tele)[0]; if (!f) return;
      seek(s, f.x, f.y, 1 / 30, g.quick ? 30 : 2.2);
      if (Math.hypot(f.x - s.x, f.y - s.y) < 0.06 && f.t > (g.quick ? 0 : 0.8)) i.tap('attack');
    },
  });
}

// ---------------------------------------------------------------- the drop
export function slideDown(g, me, o) {
  const y0 = me.pos[1], len = y0 - o.floor;
  return activity(g, 'slide', {
    touch: [], quiet: true, hint: 'Steer left and right with {move}',
    state: { hp: 1, left: len, v: 2, warn: 0, hits: 0, mercy: 0, bars: o.bars.map(b => ({ ...b })) },
    update(s, dt, g, i) {
      s.v = approach(s.v, K.slideSpeedMps * (g.quick ? 3 : 1) * (i.my < -0.3 ? 1.25 : i.my > 0.3 ? 0.7 : 1), 8 * dt);
      const drag = i.device === 'touch' ? i.lookX * K.touchDragSteerM : 0;
      me.pos[2] = clamp(me.pos[2] + (i.mx * K.slideSteerMps * dt + drag) * (o.flip || 1), -1.5, 1.5);
      me.roll = damp(me.roll, -i.mx * 0.15, 8, dt);
      const prev = me.pos[1]; me.pos[1] = Math.max(o.floor, prev - s.v * dt); s.left = me.pos[1] - o.floor; s.mercy -= dt;
      s.warn = 0;
      for (const b of s.bars) {
        if (!b.passed && b.y < me.pos[1] && me.pos[1] - b.y < 6 && !s.warn) s.warn = (b.z > 0 ? -1 : 1) * (o.flip || 1);
        if (!b.passed && me.pos[1] <= b.y) {
          b.passed = true;
          if (Math.sign(me.pos[2]) === Math.sign(b.z) && Math.abs(me.pos[2]) > 0.25) { if (s.mercy <= 0) { s.hp = Math.max(0.1, s.hp - K.slideHitCost / s.k); s.hits++; s.mercy = 0.6; s.v *= 0.5; impact(g, true); sfx(g, 'impact_metal'); g.fx('sparks', { pos: me.chest }); g.post.damage = 0.5; g.postTarget.damage = 0; } }
          else { g.score(K.scoreStep, 'dodge'); sfx(g, 'whoosh'); }
        }
      }
      o.tick?.(s, dt);
      if (s.left <= 0) return { hits: s.hits };
    },
    bot(s, i) { const b = s.bars.find(b => !b.passed); const want = b ? -Math.sign(b.z) * 0.9 : 0; i.mx = clamp((want - me.pos[2]) * 3, -1, 1) * (o.flip || 1); },
    end() { me.roll = 0; },
  });
}

// ---------------------------------------------------------------- lightning rifle
export function arcRifle(g, target, o = {}) {
  const aim = () => (typeof target === 'function' ? target() : target.chest);
  return activity(g, 'rifle', {
    touch: ['attack'], labels: { attack: 'Charge' }, quiet: true, hint: 'Aim with {move}. Hold {attack} to charge, release to fire.',
    state: { x: (o.x ?? -0.5) * (g.auto ? 1 : Math.min(1, visibleX(g))), y: o.y ?? -0.3, charge: 0, r: K.rifleRadius, text: o.text || 'Fire the lightning rifle', aim: aim(), misses: 0 },
    init(s) { s.r = K.rifleRadius * s.k; },
    update(s, dt, g, i) {
      cursor(s, i, dt, K.rifleAimRate, 0.95, g); s.r = reachOf(g, s.r0 ?? (s.r0 = s.r)) * (s.grow || 1);
      s.aim = aim(); const [tx, ty] = mark(s, g);
      const sw = (o.sway ?? 0) * K.rifleSway; if (sw) sway(s, Math.sin(s.t * 2.1) * sw * dt * 3, Math.cos(s.t * 1.7) * sw * dt * 2, -Math.cos(s.t * 2.1) * sw * 1.4, Math.sin(s.t * 1.7) * sw * 1.2);
      s.hot = Math.hypot((s.x - tx) * 1.78, s.y - ty) < s.r * 1.2;
      if (s.hot && (i.assist || g.auto)) { s.x = damp(s.x, tx, 4, dt); s.y = damp(s.y, ty, 4, dt); }
      const h = held(i), tap = tapped(i);
      if (h || (tap && !s.latch)) { if (s.charge === 0) g.sfx('riser', { vol: 0.4, rate: 1.6 }); s.latch = true; }
      if (s.latch) {
        const before = s.charge; s.charge = Math.min(1, s.charge + dt * quick(g) / K.rifleChargeSec);
        if (before < 1 && s.charge >= 1) g.sfx('beep', { rate: 1.4 });
        // A tap charges fully and fires by itself; a hold fires on release.
        if (!h && s.charge >= 1) {
          s.latch = false; s.charge = 0;
          if (s.hot || Math.hypot((s.x - tx) * 1.78, s.y - ty) < s.r * 1.8) return { misses: s.misses };
          s.misses++; g.sfx('zap', { vol: 0.6 }); g.flash(0.3); o.onMiss?.(s);
          if (s.misses >= 3) s.grow = (s.grow || 1) * 1.3;
        }
      }
      o.tick?.(s, dt);
    },
    bot(s, i) { if (s.tx === undefined) return; seek(s, s.tx, s.ty, 1 / 30, g.quick ? 30 : 1.5); if (s.hot && s.charge < 1) i.press('attack'); else i.release('attack'); },
  });
}

// ---------------------------------------------------------------- pulling a plug / hauling
export function haul(g, o = {}) {
  return activity(g, 'pull', {
    touch: ['interact'], labels: { interact: o.label || 'Pull' }, quiet: true, hint: o.hint || 'Push up with {move} or hold {interact}',
    state: { v: 0, text: o.text || 'Pull', sub: o.sub || 'Push up and hold', col: o.col },
    update(s, dt, g, i) {
      const on = i.my > 0.3 || held(i) || (i.lookY < -0.01 && i.device !== 'touch');
      if (on && s.v === 0) { sfx(g, o.sfx || 'lever', { vol: 0.6 }); o.onStart?.(); }
      s.v = clamp(s.v + (on ? dt * quick(g) / (o.sec || K.plugPullSec) : -dt * K.plugResistPerSec), 0, 1);
      if (on) g.cam.addTrauma(dt * 0.5 * s.v);
      o.tick?.(s, dt);
      if (s.v >= 1) return true;
    },
    bot(s, i) { i.my = 1; },
  });
}

export function holdGaze(g, who, o = {}) {
  return activity(g, 'gaze', {
    touch: [], quiet: true, hint: 'Keep your eyes on his with {move}',
    state: { x: 0.4 * (g.auto ? 1 : Math.min(1, visibleX(g))), y: -0.3, v: 0, r: K.gazeRadius, text: o.text || 'Look into his eyes', aim: who.eye, beat: 0 },
    init(s) { s.r *= s.k; },
    update(s, dt, g, i) {
      cursor(s, i, dt, 1.2, 0.95, g); s.r = reachOf(g, s.r0 ?? (s.r0 = s.r)); s.aim = who.eye; const [tx, ty] = mark(s, g);
      if (!g.auto) sway(s, Math.sin(s.t * 1.1 + 1) * K.gazeDrift * dt, Math.cos(s.t * 0.8) * K.gazeDrift * 0.7 * dt, -Math.cos(s.t * 1.1 + 1) * K.gazeDrift * 0.6, Math.sin(s.t * 0.8) * K.gazeDrift * 0.6);
      s.hot = Math.hypot((s.x - tx) * 1.78, s.y - ty) < s.r;
      s.v = clamp(s.v + (s.hot ? dt * quick(g) / K.gazeSec : -dt * 0.08), 0, 1);
      if ((s.beat -= dt) <= 0) { s.beat = lerp(1.1, 0.6, s.v); g.sfx('heartbeat', { vol: 0.5 + s.v * 0.5 }); }
      o.tick?.(s, dt);
      if (s.v >= 1) return true;
    },
    bot(s) { if (s.tx !== undefined) seek(s, s.tx, s.ty); },
  });
}
