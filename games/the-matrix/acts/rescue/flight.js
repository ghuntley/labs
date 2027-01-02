// Helicopter mechanics: piloting along a corridor, the door gun, the breakout sprint and the drag.
import { TUNE as T } from './tuning.js';
import { clamp, damp, lerp, mix3, sub, norm, madd, dot, wrap, dampAngle, smooth } from '../../core/util.js';
import { act, stick, gesture, flick, onTouch } from './mech.js';
import { aspect, narrow, extent, fovFor } from './framing.js';
import { viewFov } from '../../core/layout.js';
import { forgive, pressed, held, heliPoint, fall, hurt, stop, ride } from './common.js';
import { AIR, OFFICE as O, B212, bayPanes } from './layout.js';
import { path } from './city.js';
import * as H from './hud.js';

// ------------------------------------------------------------ rig
export function setHeli(h, pos, yaw, pitch = 0, roll = 0) { h.pos = [...pos]; h.rot = [pitch, yaw, roll]; h.yaw = yaw; if (h.riders) for (const f of h.riders) f(); }
// Gentle hover drift around a base pose.
export function hover(g, h, base = AIR.hover, amp = 1) {
  const st = { base: [...base], amp, t: 0 };
  st.off = g.every(dt => {
    st.t += dt; const [x, y, z, yaw] = st.base, a = st.amp, t = st.t;
    setHeli(h, [x + Math.sin(t * 0.7) * 0.12 * a, y + Math.sin(t * 1.3) * 0.1 * a, z + Math.sin(t * 0.9 + 1) * 0.1 * a], yaw + Math.sin(t * 0.5) * 0.015 * a, Math.sin(t * 1.1) * 0.012 * a, Math.sin(t * 0.8) * 0.015 * a);
  });
  return st;
}
// Scripted flight between two poses.
export function flyTo(g, h, to, dur, o = {}) {
  const p0 = [...h.pos], r0 = [...h.rot], y1 = r0[1] + wrap((to[3] ?? r0[1]) - r0[1]), id = h.flight = (h.flight || 0) + 1;
  return g.tween(g.quick ? 0.1 : dur, (u, t = u) => {
    if (h.flight !== id) return;
    const p = mix3(p0, to, u); p[1] += (o.arc || 0) * 4 * u * (1 - u);
    const lean = Math.sin(Math.PI * t);
    setHeli(h, p, lerp(r0[1], y1, u) + (o.spin || 0) * u, lerp(r0[0], o.pitch1 || 0, u) + (o.pitch || 0) * lean, lerp(r0[2], o.roll1 || 0, u) + (o.roll || 0) * lean);
  }, o.ease || smooth);
}
// Rope drawn by the gov-air view. Points are world positions; sag in metres.
export function rope(g, pts, sag = 0) { const r = g.prop('rope'); r.data.pts = pts; r.data.sag = sag; return r; }
export const noRope = g => { const r = g.props.get('rope'); if (r) r.data.pts = null; };

// ------------------------------------------------------------ piloting
// Fly a corridor. o: {pts, speed, gates, label, sub, drift, end, camSide}
export function pilot(g, h, o) {
  const P = path(o.pts), f = forgive(g), speed = (o.speed || T.flySpeed) * (g.quick ? 8 : 1), C = o.corridor || T.flyCorridorM;
  const n = o.gates ?? 5, gates = [], offs = [[0, 0], [0.5, 0.3], [-0.5, -0.2], [0.4, -0.4], [-0.3, 0.4], [0, 0]];
  const frame = s => { const y = P.yaw(s); return { y, r: [-Math.cos(y), 0, Math.sin(y)] }; };
  const world = (s, ox, oy) => { const c = P.at(s), { r } = frame(s); return [c[0] + r[0] * ox, c[1] + oy, c[2] + r[2] * ox]; };
  for (let i = 0; i < n; i++) { const s = P.len * (0.18 + 0.68 * i / Math.max(1, n - 1)), [a, b] = offs[(i + (o.seed || 0)) % offs.length]; gates.push({ s, ox: a * C, oy: b * C * 0.6, p: world(s, a * C, b * C * 0.6) }); }
  const R = T.gateRadiusM * Math.min(1.3, f); h.flight = (h.flight || 0) + 1;
  let camYaw = P.yaw(0), st = null;
  ride(g, () => {
    const n = narrow(g), back = (o.camBack || 17) * (1 + n * 0.25), y = camYaw, side = (o.camSide || 0) * (1 - n * 0.8);
    const fx = Math.sin(y), fz = Math.cos(y);
    const c = h.pos;
    return { pos: [c[0] - fx * back - fz * side, c[1] + (o.camUp || 5.5), c[2] - fz * back + fx * side], look: [c[0] + fx * 14, c[1] + (o.camLook ?? 1.5), c[2] + fz * 14], fov: 58 + clamp((st?.speed || 0) - 30, 0, 15) * 0.5, roll: (st?.bank || 0) * 0.25 };
  }, { aperture: 0, fixed: true });
  return act(g, {
    kind: 'flight', control: 'none', touch: o.drift ? [] : ['attack'], draw: H.drawFlight,
    state: { label: o.label, sub: o.sub || (o.drift ? '{move} fight the spin' : ['{move} steer through the gates · hold {attack} to push on', '{move} steer · hold {attack} to push on']),
      gates: gates.map(q => q.p), gi: 0, gateR: R, s: 0, ox: 0, oy: 0, vx: 0, vy: 0, speed: speed * 0.7, bank: 0, pitch: 0, alt: 0, prog: 0, progLabel: o.progLabel, hits: 0, hurt: 0, warn: '', gust: 0, gustT: 1.5, gustWarn: 0, yawOff: 0 },
    update(s, dt, g, inp) {
      st = s;
      const boost = !o.drift && held(inp) ? 1.35 : 1;
      const remain = P.len - s.s, slowK = o.brake ? clamp(remain / 50, 0.3, 1) : 1;
      s.speed = damp(s.speed, speed * boost * slowK, 1.5, dt);
      s.s = Math.min(P.len, s.s + s.speed * dt); s.prog = s.s / P.len;
      const G = gesture(s), mx = stick(inp.mx || G.x), my = stick(inp.my || G.y);
      let ax = mx * T.flyStrafe, ay = my * T.flyClimb;
      if (o.drift) {
        s.gustT -= dt;
        if (s.gustT < 0.7 && !s.gustWarn) { s.gustWarn = g.rand() < 0.5 ? -1 : 1; s.warn = 'COUNTER THE GUST'; s.gustDir = s.gustWarn; g.sfx('alarm', { vol: 0.25, rate: 1.5 }); }
        if (s.gustT <= 0) { s.gust = s.gustWarn * T.flyStrafe * 0.75 / Math.sqrt(f); s.gustWarn = 0; s.gustT = T.descentGustEverySec * 1.3; g.shake(0.3); g.sfx('whoosh_heavy'); }
        if (s.gustT < T.descentGustEverySec * 0.8 && !s.gustWarn) s.warn = '';
        s.gust = damp(s.gust, 0, 0.9, dt);
        ax = mx * T.flyStrafe * 1.2 + s.gust + Math.sin(s.t * 1.3) * T.descentDriftPerSec * 10;
        ay = my * T.flyClimb + Math.sin(s.t * 0.9 + 2) * 4 - 1.5;
      }
      // Funnel back to the centre line at the end.
      const lim = C * clamp(remain / 60, 0.05, 1);
      s.vx = damp(s.vx, ax, T.flyAccelK * 1.5, dt); s.vy = damp(s.vy, ay, T.flyAccelK * 1.5, dt);
      s.ox += s.vx * dt; s.oy += s.vy * dt;
      if (Math.abs(s.ox) > lim) { if (o.drift && Math.abs(s.vx) > 6 && s.hurt <= 0 && lim > C * 0.5) { s.hurt = 1; g.shake(0.5); g.sfx('impact_metal'); s.vx *= -0.5; } s.ox = clamp(s.ox, -lim, lim); }
      s.oy = clamp(s.oy, -lim * 0.7, lim * 0.7);
      s.hurt = Math.max(0, s.hurt - dt * 1.5);
      const gt = gates[s.gi];
      if (gt && s.s >= gt.s) {
        if (Math.hypot(gt.ox - s.ox, gt.oy - s.oy) < R * 1.15 * (onTouch(inp) ? 1.15 : 1)) { s.hits++; g.score(100, 'gate'); g.sfx('ui_ok', { rate: 1 + s.hits * 0.06 }); }
        else g.sfx('ui_back', { vol: 0.5 });
        s.gi++;
      }
      const y = P.yaw(s.s), turn = wrap(P.yaw(s.s + 15) - y);
      // Positive roll lifts +X (port) and so banks to starboard.
      s.bank = damp(s.bank, clamp(s.vx / T.flyStrafe, -1, 1) * T.flyBankRad - turn * 1.2, 4, dt);
      s.pitch = damp(s.pitch, T.flyPitchRad * clamp(s.speed / T.flySpeed, 0, 1.3) - s.vy * 0.008, 3, dt);
      let yaw = y - s.vx * 0.012, roll = s.bank;
      if (o.drift) { s.yawOff = Math.sin(s.t * 1.7) * 0.45 + Math.sin(s.t * 0.6) * 0.5; yaw += s.yawOff; roll += Math.sin(s.t * 2.3) * 0.12; }
      setHeli(h, world(s.s, s.ox, s.oy), yaw, s.pitch, roll);
      s.alt = h.pos[1] - AIR.street;
      camYaw = dampAngle(camYaw, y, 3, dt);
      o.update?.(s, dt);
      if (s.s >= P.len) return { hits: s.hits, gates: n };
    },
    bot(s, inp) {
      const gt = gates[s.gi] || { ox: 0, oy: 0 };
      inp.mx = clamp((gt.ox - s.ox) * 0.4 - s.vx * 0.05 - (s.gust || 0) / 20, -1, 1); inp.my = clamp((gt.oy - s.oy) * 0.5, -1, 1);
    },
    end(s, g) { g.input.release('attack'); },
  });
}

// Settle into a hover box.
export function settle(g, h, target, o = {}) {
  const f = forgive(g), p0 = [...h.pos];
  return act(g, {
    kind: 'hover', control: 'none', touch: [], draw: H.drawFlight,
    state: { label: o.label || 'Hold position', sub: '{move} line up with the window', target: o.mark || [0, 1.5, O.bay.z], ox: 5, oy: 4, vx: 0, vy: 0, hold: 0, locked: false, alt: 0, speed: 0, bank: 0, pitch: 0, k: 0 },
    update(s, dt, g, inp) {
      s.k = Math.min(1, s.k + dt / (g.quick ? 0.1 : 2.5));
      const G = gesture(s);
      s.vx = damp(s.vx, stick(inp.mx || G.x) * 6, 4, dt); s.vy = damp(s.vy, stick(inp.my || G.y) * 6, 4, dt);
      // A light pull toward the mark keeps this brief.
      s.ox = clamp(s.ox + s.vx * dt - s.ox * 0.25 * dt, -8, 8); s.oy = clamp(s.oy + s.vy * dt - s.oy * 0.25 * dt, -6, 6);
      s.locked = Math.hypot(s.ox, s.oy) < 1.6 * f;
      s.hold = clamp(s.hold + (s.locked ? dt / (g.quick ? 0.1 : T.hoverHoldSec) : -dt * 0.5), 0, 1);
      // Camera looks south, so screen right is -X.
      const want = [target[0] - s.ox, target[1] + s.oy, target[2]];
      s.yaw0 ??= h.rot[1];
      setHeli(h, mix3(p0, want, smooth(s.k)), s.yaw0 + wrap(target[3] - s.yaw0) * smooth(s.k), -s.vx * 0.02, 0);
      s.bank = s.vx * 0.03; s.alt = h.pos[1] - AIR.street; s.speed = Math.hypot(s.vx, s.vy);
      if (s.hold >= 1 && s.k >= 1) return true;
    },
    bot(s, inp) { inp.mx = clamp(-s.ox, -1, 1); inp.my = clamp(-s.oy, -1, 1); },
  });
}

// ------------------------------------------------------------ door gun
const PANES = bayPanes();
// Break out every pane. `quiet` marks glass that was already gone when the beat began.
export const shatterAll = (g, dir = [0, 0, 1], quiet = false) => PANES.forEach((p, i) => {
  const pr = g.props.get('pane' + i); if (!pr || pr.broken) return;
  if (quiet) { pr.broken = true; pr.sync(); } else pr.destroy({ dir, force: 6 });
});

// Where a ray from outside crosses the bay. Returns the pane index or -1.
function paneAt(o, d) {
  for (let i = 0; i < PANES.length; i++) {
    const p = PANES[i], nx = Math.sin(p.yaw), nz = Math.cos(p.yaw), den = d[0] * nx + d[2] * nz;
    if (Math.abs(den) < 1e-5) continue;
    const t = ((p.x - o[0]) * nx + (p.z - o[2]) * nz) / den; if (t < 0) continue;
    const x = o[0] + d[0] * t - p.x, y = o[1] + d[1] * t, z = o[2] + d[2] * t - p.z;
    if (Math.abs(x * nz - z * nx) <= p.w / 2 + 0.02 && y > O.bay.sill && y < O.bay.top) return i;
  }
  return -1;
}
const rayDist = (o, d, p) => { const v = sub(p, o), t = dot(v, d); if (t < 0) return { t, r: 1e9 }; return { t, r: Math.hypot(v[0] - d[0] * t, v[1] - d[1] * t, v[2] - d[2] * t) }; };

export const gunPivot = h => heliPoint(h, B212.gun);
export function aimGun(h, dir) {
  // Express the aim in the helicopter's frame: yaw 0 points straight out of the starboard door.
  const c = Math.cos(h.rot[1]), s = Math.sin(h.rot[1]), lx = dir[0] * c - dir[2] * s, lz = dir[0] * s + dir[2] * c;
  h.data.gunYaw = Math.atan2(lz, -lx); h.data.gunPitch = Math.asin(clamp(dir[1], -1, 1));
}

// o: {targets:[{a, hp, agent, spots}], friend, waves}
export function minigun(g, h, neo, o) {
  const f = forgive(g), dmgP = g.prop('damage');
  const base = gunPivot(h), centre = norm(sub([0, 1.3, -2], base));
  const yaw0 = Math.atan2(centre[0], centre[2]), pit0 = Math.asin(centre[1]);
  const dirOf = (y, p) => [Math.sin(yaw0 + y) * Math.cos(pit0 + p), Math.sin(pit0 + p), Math.cos(yaw0 + y) * Math.cos(pit0 + p)];
  const angOf = p => { const d = norm(sub(p, gunPivot(h))); return [wrap(Math.atan2(d[0], d[2]) - yaw0), Math.asin(d[1]) - pit0]; };
  const mk = (t, i) => ({ ...t, hp: (t.hp || T.agentHp) * (g.difficulty === 2 ? 1.2 : 1), max: (t.hp || T.agentHp) * (g.difficulty === 2 ? 1.2 : 1), dodge: 0, dodgeCd: 0.6 + i * 0.5, fire: 2.5 + i * 1.3, tele: 0, move: 2 + i, spot: 0, shots: 0 });
  const waves = o.waves.map(w => w);
  let wi = 0, st = null;
  // Just outside the door and above the barrels: the gun sits in the lower corner and the office fills the frame.
  // Narrow screens open the lens a little and pan with the aim.
  const lens = () => { const a = aspect(g), n = narrow(g); return n > 0 ? Math.max(T.gunFov, fovFor(lerp(viewFov(T.gunFov, a), T.gunTallFov, n), a)) : T.gunFov; };
  ride(g, () => {
    const n = narrow(g), y = (st?.cy || 0), p = (st?.cp || 0), d = dirOf(y, p - n * 0.07);
    const pos = heliPoint(h, [B212.gun[0] - 0.05 - n * 0.35, B212.gun[1] + 0.24 + n * 0.06, B212.gun[2] + 0.26 - n * 0.12]);
    const look = madd(heliPoint(h, B212.gun), d, 14);
    return { pos, look: [look[0], look[1] - 0.15, look[2]], fov: lens() };
  }, { aperture: 0, fixed: true });
  const spawnWave = s => { for (const [i, t] of waves[wi](g).entries()) s.targets.push(mk(t, i)); wi++; };
  const setAim = (s, y, p) => { s.y = clamp(y, -T.gunYawRad, T.gunYawRad); s.p = clamp(p, -T.gunPitchRad, T.gunPitchRad); };
  // Aim angles for a point on screen.
  const under = (s, px, py) => {
    const { w, h: vh } = s.view, ray = H.unproject(g, px / w * 2 - 1, 1 - py / vh * 2, w, vh), C = g.cam.pos;
    let far = g.world.raycast(C, ray, 60, 'shot')?.t ?? 40;
    for (const t of s.targets) if (t.a.alive) { const r = rayDist(C, ray, t.a.chest); if (r.r < T.gunHitRadiusM) far = Math.min(far, r.t); }
    return angOf(madd(C, ray, far));
  };
  const nearestOnScreen = (s, px, py) => {
    let best = null, bd = T.gunTouchSnapPx;
    for (const t of s.targets) if (t.a.alive) { const q = H.project(g, t.a.chest, s.view.w, s.view.h); if (!q) continue; const d = Math.hypot(q[0] - px, q[1] - py); if (d < bd) { bd = d; best = t; } }
    return best;
  };
  return act(g, {
    kind: 'minigun', control: 'none', touch: ['attack'], draw: H.drawGun,
    state: { y: 0, p: 0.05, cy: 0, cp: 0, view: null, pointed: false, spin: 0, rot: 0, heat: 0, over: 0, hull: 1, on: false, hitT: 0, hurt: 0, targets: [], aim: [0, 1, 0], friend: o.friend?.chest, danger: false, acc: 0, n: 0, warnT: 0, firing: false, pause: 0, kills: 0, ff: 0, lock: null, burst: 0, manual: 0, dragged: 0 },
    init(s) { st = s; spawnWave(s); },
    update(s, dt, g, inp) {
      const piv = gunPivot(h);
      // aim: stick and mouse, slowed over a target
      // The shell offers aim help on touch and gamepad.
      const touch = onTouch(inp) && !g.auto, helped = ((g.auto || inp.device !== 'keys') && (g.input.assist || g.opts.assist)) || g.difficulty === 0;
      const assist = helped ? 1.6 : 1;
      let near = null, nd = 1e9, na = null;
      for (const t of s.targets) if (t.a.alive) { const a = angOf(t.a.chest), d = Math.hypot(a[0] - s.y, a[1] - s.p); if (d < nd) { nd = d; near = t; na = a; } }
      const cone = T.gunAssistRad * assist, slowK = nd < cone ? 0.65 : 1;
      const kx = stick(inp.mx), ky = stick(inp.my);
      const n = narrow(g), fin = s.view ? s.finger : null;
      // With a free mouse the reticle sits under the pointer; otherwise look input nudges it.
      if (kx || ky || !s.view?.free) s.pointed = false; else if (inp.lookX || inp.lookY) s.pointed = true;
      if (s.lock && !s.lock.a.alive) s.lock = null;
      s.burst -= dt; s.manual -= dt;
      let edge = 0; const y0 = s.y, p0 = s.p;
      // A tap too quick to be seen held still earns a short burst.
      for (const tp of s.taps || []) if (s.view && tp.held < T.gunTouchTapSec && tp.moved < 20) {
        if (!s.grabbed) { s.lock = nearestOnScreen(s, tp.x, tp.y); if (!s.lock) setAim(s, ...under(s, tp.x, tp.y)); }
        s.burst = T.gunTouchTapSec;
      }
      s.taps = []; if (!fin) s.grabbed = false;
      if (fin) {
        // Touch a target to lock on and fire; drag to sweep.
        s.grabbed = true; s.pointed = false;
        const k = T.gunTouchDragGain / H.focal(g, s.view.w, s.view.h);
        if (fin.fresh) {
          fin.fresh = false; fin.lx = fin.x; fin.ly = fin.y;
          s.lock = nearestOnScreen(s, fin.x, fin.y);
          if (!s.lock) { const [ay, ap] = under(s, fin.x, fin.y); fin.want = [ay, ap]; }
        }
        const dx = fin.x - fin.lx, dy = fin.y - fin.ly; fin.lx = fin.x; fin.ly = fin.y;
        if (fin.moved > 18 && (s.lock || fin.want)) { s.lock = null; fin.want = null; fin.sweep = true; }
        if (fin.want) setAim(s, damp(s.y, fin.want[0], 25, dt), damp(s.p, fin.want[1], 25, dt));
        else if (fin.sweep) setAim(s, s.y - dx * k, s.p - dy * k);
        if (n > 0) { const e = fin.x / s.view.w; edge = e < T.gunTouchEdge ? 1 : e > 1 - T.gunTouchEdge ? -1 : 0; if (edge && !s.lock) setAim(s, s.y + edge * 0.3 * dt, s.p); }
      } else if (s.pointed) {
        const { w, h: vh } = s.view, [ay, ap] = under(s, (inp.ax + 1) / 2 * w, (1 - inp.ay) / 2 * vh);
        setAim(s, damp(s.y, ay, 30, dt), damp(s.p, ap, 30, dt));
        if (n > 0 && Math.abs(inp.ax) > 0.7) edge = -Math.sign(inp.ax);
      } else {
        if (kx || ky) { s.lock = null; s.manual = 0.6; }
        // The shell reports a thumb drag at 0.0065 rad per pixel; bring that close to the picture's own scale.
        let lx = inp.lookX * 0.6, ly = inp.lookY * 0.6;
        if (touch && s.view) { const k = T.gunTouchDragGain / H.focal(g, s.view.w, s.view.h) / 0.0065; lx = inp.lookX * k; ly = inp.lookY * k * 1.25; }
        // A slow drag arrives in slivers, so add them up.
        s.dragged = s.dragged * Math.exp(-dt * 8) + Math.abs(lx) + Math.abs(ly);
        if (touch && s.dragged > T.gunTouchManualRad) { s.lock = null; s.manual = T.gunTouchManualSec; }
        setAim(s, s.y - kx * T.gunAimPerSec * 0.5 * slowK * dt - lx, s.p + ky * T.gunAimPerSec * 0.4 * slowK * dt - ly);
        // Holding the trigger alone walks the gun from target to target.
        if (touch && helped && held(inp) && !s.lock && s.manual <= 0 && near) s.lock = near;
        if (touch && !held(inp) && s.burst <= 0) s.lock = null;
      }
      if (s.lock) { const [ay, ap] = angOf(s.lock.a.chest); setAim(s, damp(s.y, ay, T.gunTouchSeekK * (fin ? 3 : 1), dt), damp(s.p, ap, T.gunTouchSeekK * (fin ? 3 : 1), dt)); }
      if (n > 0) {
        const [hx] = extent(lens(), aspect(g)), half = Math.atan(hx);
        if (s.pointed || (fin && !fin.sweep && !s.lock)) s.cy = clamp(s.cy + edge * 0.35 * dt, -T.gunYawRad, T.gunYawRad);
        else {
          // Keep the reticle well inside the frame.
          const slack = half * lerp(0.6, 0.3, n), want = clamp(s.cy, s.y - slack, s.y + slack);
          s.cy = damp(s.cy, lerp(want, s.y, 0.5 * n), 6, dt);
        }
        s.cp = damp(s.cp, s.p * 0.45, 5, dt);
      } else { const follow = s.pointed || fin ? 0.15 : 0.45; s.cy = damp(s.cy, s.y * follow, 5, dt); s.cp = damp(s.cp, s.p * follow, 5, dt); }
      if (near && !s.lock && nd < cone && (kx || ky || assist > 1)) {
        // Help the player onto a target, never drag them back to one they are leaving.
        const my = s.y - y0, mp = s.p - p0, toward = my * (na[0] - y0) + mp * (na[1] - p0);
        const pull = g.auto || (my || mp ? toward >= 0 : Math.hypot(na[0] - s.y, na[1] - s.p) < T.gunSettleRad);
        if (pull) { s.y = damp(s.y, na[0], T.gunAssistK * assist * 0.6, dt); s.p = damp(s.p, na[1], T.gunAssistK * assist * 0.6, dt); }
      }
      const d = dirOf(s.y, s.p);
      aimGun(h, d);
      neo.lookAt = madd(piv, d, 12);

      // trigger and heat
      // On touch the gun checks its own fire while it crosses Morpheus.
      const trig = (held(inp) || !!fin || s.burst > 0) && s.over <= 0 && !(touch && s.danger);
      if (trig && !s.trig) g.sfx('minigun_spin', { pos: piv, vol: 0.7 });
      s.trig = trig;
      s.spin = clamp(s.spin + (trig ? dt / T.gunSpinUpSec : -dt / T.gunSpinDownSec), 0, 1);
      s.rot += s.spin * dt * 20; h.data.spin = s.spin;
      const firing = trig && s.spin > 0.8;
      if (firing) { s.heat += T.gunHeatPerSec * dt / Math.sqrt(f); if (s.heat >= 1) { s.heat = 1; s.over = T.gunOverheatSec; g.sfx('dry_fire'); g.fx('steam_puff', { pos: madd(piv, d, 1) }); } }
      else s.heat = Math.max(0, s.heat - T.gunCoolPerSec * dt);
      if (s.over > 0) s.over -= dt;
      h.data.fire = firing ? 1 : 0; h.data.heat = s.heat;
      s.firing = firing;
      if (firing && s.n % 6 === 0) neo.flinch = { dir: [-d[0], 0, -d[2]], k: 0.25, seq: s.n };

      // what is under the reticle
      const wh = g.world.raycast(piv, d, 60, 'shot');
      let hitT = null, far = wh ? wh.t : 40;
      for (const t of s.targets) if (t.a.alive) { const r = rayDist(piv, d, t.a.chest); const r2 = rayDist(piv, d, [t.a.pos[0], t.a.pos[1] + 0.8, t.a.pos[2]]); const m = Math.min(r.r, r2.r); if (m < T.gunHitRadiusM * (touch ? T.gunTouchHitMul : 1) && r.t < far + 0.5) { far = Math.min(far, r.t); hitT = t; } }
      s.on = !!hitT; s.over_t = hitT;
      s.friend = o.friend?.chest;
      const fr = o.friend ? rayDist(piv, d, o.friend.chest) : { r: 9, t: 99 };
      s.danger = fr.r < 0.6 && (!hitT || fr.t < far);
      s.aim = madd(piv, d, far);
      s.hitT -= dt; s.hurt = Math.max(0, s.hurt - dt * 1.5); s.warnT -= dt;

      if (firing) {
        s.acc += dt * T.gunRoundsPerSec;
        g.cam.trauma = Math.max(g.cam.trauma, 0.22);
        while (s.acc >= 1) {
          s.acc -= 1; s.n++;
          const sd = norm([d[0] + g.rand.range(-0.012, 0.012), d[1] + g.rand.range(-0.012, 0.012), d[2] + g.rand.range(-0.012, 0.012)]);
          const mz = madd(piv, d, B212.muzzle + 0.1);
          if (s.n % 3 === 0) { g.fx('tracer', { pos: madd(mz, sd, 1.5), to: madd(piv, sd, far), dir: sd, weapon: 'minigun', scale: 0.7, wake: false }); }
          if (s.n % 4 === 0) g.sfx('minigun', { pos: piv, vol: 0.9, rate: 0.95 + g.rand() * 0.1 });
          if (s.n % 5 === 0) g.fx('shell', { pos: piv, dir: [0, -1, 0], weapon: 'minigun' });
          if (s.n % 20 === 0) g.fx('brass_rain', { pos: heliPoint(h, [-1.6, 0.6, 0.3]), scale: 1 });
          const pi = paneAt(piv, sd);
          if (pi >= 0) {
            const pr = g.prop('pane' + pi);
            if (!pr.broken) { pr.hp -= T.gunDamage; if (pr.hp <= 0) { pr.destroy({ dir: sd, force: 8 }); g.sfx('glass_break', { pos: pr.pos }); g.shake(0.2); } }
            // Neighbouring panes go soon after.
            if (s.n % 12 === 0) { const j = g.rand.int(0, PANES.length - 1), q = g.prop('pane' + j); if (!q.broken) { q.destroy({ dir: sd, force: 6 }); g.sfx('glass_break', { pos: q.pos, vol: 0.6 }); } }
          }
          if (s.danger) {
            s.ff += 1 / T.gunRoundsPerSec;
            if (s.warnT <= 0) { s.warnT = 5; if (o.warn) g.say(o.warn, { wait: false }); }
            if (s.ff > 2.5 * f && g.difficulty > 0) { g.fail('Morpheus was caught in the crossfire.'); return; }
            continue;
          }
          if (hitT) {
            if (hitT.agent && hitT.dodgeCd <= 0 && hitT.dodge <= 0) {
              hitT.dodge = T.agentDodgeSec; hitT.dodgeCd = T.agentDodgeEverySec * g.rand.range(0.8, 1.3); hitT.tele = 0;
              hitT.a.anim('agent_dodge'); hitT.a.effect('ghost', 1); g.sfx('whoosh', { pos: hitT.a.pos });
              const sp = hitT.spots[(++hitT.spot) % hitT.spots.length]; g.leap(hitT.a, sp, 0.35, { face: false });
            }
            if (hitT.dodge > 0) continue;
            hitT.hp -= T.gunDamage * (g.quick ? 6 : 1) * (g.difficulty === 0 ? 1.4 : 1); s.hitT = 0.1;
            hitT.a.hp = Math.max(1, hitT.hp / hitT.max * 100);
            if (s.n % 3 === 0) { g.fx('blood', { pos: hitT.a.chest, dir: d, scale: 0.8 }); hitT.a.flinch = { dir: d, k: 0.8, seq: s.n }; }
            if (s.n % 8 === 0 && !hitT.a.act) hitT.a.anim('hit_shot', { upper: true });
            if (hitT.hp <= 0) {
              s.kills++; g.stats.kills++; g.score(hitT.agent ? 400 : 150, 'kill');
              g.fx('blood_mist', { pos: hitT.a.chest, dir: d }); stop(g, hitT.agent ? T.hitStopHeavyMs : T.hitStopLightMs); g.shake(0.35);
              const a = hitT.a; a.effect('ghost', 0);
              fall(g, a, s.kills % 2 ? 'death_back' : 'death_spin');
              const to = [clamp(a.pos[0] + d[0] * 1.5, O.x0 + 0.6, O.x1 - 0.6), 0, clamp(a.pos[2] + d[2] * 1.5, O.z0, O.z1 - 0.8)];
              g.leap(a, to, 0.4, { face: false });
              if (hitT.agent && !g.quick) g.slowmo(0.35, 0.6);
              o.onKill?.(hitT, s);
              hitT = null;
            }
            continue;
          }
          if (wh && s.n % 2 === 0) {
            const pt = madd(piv, sd, wh.t);
            g.fx('impact', { pos: pt, normal: wh.normal, dir: sd, surface: wh.mat, scale: 1.3 });
            if (s.n % 10 === 0) { g.fx(wh.mat === 'plaster' ? 'debris' : 'sparks', { pos: pt, normal: wh.normal, dir: wh.normal, surface: wh.mat, scale: 0.5 }); g.fx('bullet_hole', { pos: pt, normal: wh.normal, surface: wh.mat }); }
            if (s.n % 10 === 0) g.sfx(wh.mat === 'metal' ? 'impact_metal' : 'impact_concrete', { pos: pt, vol: 0.4 });
            if (s.n % 40 === 0) g.fx('paper_burst', { pos: [O.desk.x, 1, O.desk.z] });
          }
          if (wh && inside(wh.pos)) { dmgP.state = Math.min(1, dmgP.state + 0.004); if (s.n % 10 === 0) dmgP.sync(); }
        }
      }
      s.ff = Math.max(0, s.ff - dt * 0.3);

      // return fire, one shooter telegraphing at a time
      let busy = s.targets.some(t => t.a.alive && t.tele > 0);
      for (const t of s.targets) {
        if (!t.a.alive) continue;
        t.dodgeCd -= dt;
        if (t.dodge > 0) { t.dodge -= dt; if (t.dodge <= 0) t.a.effect('ghost', 0); continue; }
        t.a.turn(piv, false); t.a.aim = { to: piv, w: 1 };
        t.move -= dt;
        if (t.move <= 0 && t.tele <= 0 && t.spots.length > 1) { t.move = g.rand.range(2.5, 4.5); t.a.walk(t.spots[(++t.spot) % t.spots.length], { speed: 2.2 }); }
        if (t.tele > 0) {
          t.tele -= dt;
          if (t.tele <= 0) {
            t.shots++; t.fire = T.agentFireEverySec * g.rand.range(0.8, 1.4) * (t.agent ? 1 : 1.3);
            const from = t.a.at(0.2, 1.45, 0.5), to = heliPoint(h, [-1.3, g.rand.range(0.8, 2.4), g.rand.range(-1, 2)]);
            g.fx('muzzle', { pos: from, dir: norm(sub(to, from)) }); g.fx('tracer', { pos: from, to }); g.sfx(t.agent ? 'deagle' : 'rifle', { pos: from, vol: 0.6 });
            t.a.anim(t.agent ? 'pistol_fire' : 'rifle_fire', { upper: true });
            if (t.shots > 1 || g.difficulty === 2) {       // the first shot misses
              const k = s.hull < 0.2 ? 0.6 : 1;
              s.hull = Math.max(0, s.hull - T.agentDamage * (t.agent ? 1.3 : 0.8) * k / f * (g.auto ? 0.3 : 1)); s.hurt = 0.7;
              g.fx('sparks', { pos: to }); g.sfx('impact_metal', { pos: to, vol: 0.7 }); hurt(g, 0.35);
            } else g.sfx('bullet_by');
          }
        } else if ((t.fire -= dt) <= 0 && !busy) { busy = true; t.tele = T.agentTelegraphSec * Math.max(1, f); t.a.stop(); g.sfx('cock', { pos: t.a.pos, vol: 0.5 }); }
      }
      s.hull = Math.min(1, s.hull + T.hullRegenPerSec * dt * (s.hurt > 0 ? 0 : 0.5));
      if (s.hull <= 0) { g.fail('The helicopter was shot out of the sky.'); return; }
      const left = s.targets.filter(t => t.a.alive).length;
      if (wi < waves.length && left <= (o.reinforceAt ?? 0)) {
        s.pause += dt; if (s.pause > (g.quick ? 0.05 : 1.0)) { s.pause = 0; s.targets = s.targets.filter(t => t.a.alive); spawnWave(s); }
      } else if (!left) {
        {
        s.pause += dt; if (s.pause > (g.quick ? 0.05 : 0.8)) return { hull: s.hull, kills: s.kills }; }
      }
    },
    bot(s, inp) {
      const t = s.targets.find(t => t.a.alive); if (!t) { inp.release('attack'); return; }
      const [ay, ap] = angOf(t.a.chest), ey = ay - s.y, ep = ap - s.p;
      inp.mx = clamp(-ey * 25, -1, 1); inp.my = clamp(ep * 25, -1, 1);
      if (Math.abs(ey) < 0.04 && Math.abs(ep) < 0.04 && s.over <= 0 && (s.heat < 0.9 || (inp.down.attack && s.heat < 0.97))) inp.press('attack'); else inp.release('attack');
    },
    end(s, g) { g.input.release('attack'); h.data.fire = 0; h.data.spin = 0; h.data.heat = 0; neo.lookAt = null; dmgP.sync(); for (const t of s.targets) t.a.effect('ghost', 0); },
  });
}
const inside = p => p[2] > O.bay.z - 0.5 && p[2] < O.z1 + 0.5 && Math.abs(p[0]) < O.x1 + 0.5;

// ------------------------------------------------------------ Morpheus's sprint
// Push forward to run for the window; sidestep telegraphed shots through the east wall.
export function sprint(g, m, o = {}) {
  const f = forgive(g), z0 = m.pos[2], z1 = o.z1 ?? -6.2, len = z0 - z1, speed = len / (g.quick ? 0.6 : T.runSec * 0.6);
  const cues = [0.25, 0.5, 0.72];
  return act(g, {
    kind: 'sprint', control: 'none', touch: ['jump', 'dodge'], draw: H.drawRun,
    state: { prog: 0, x: 0, vx: 0, v: 0, ci: 0, cue: 0, ct: 0, hurt: 0, hits: 0, step: 0, idle: 0 },
    update(s, dt, g, inp) {
      const G = gesture(s), sw = G.swipe || flick(s, inp, dt);
      // Swerving on a stick costs some forward push, so any firm push keeps him running on touch.
      const push = inp.my > 0.3 || (onTouch(inp) && (Math.hypot(inp.mx, inp.my) > 0.4 || G.down)) || held(inp, ['jump', 'attack', 'interact']) || pressed(inp);
      s.idle = push ? 0 : s.idle + dt;
      const want = push ? 1 : s.idle > 2.5 ? 0.5 : 0.15;
      s.v = damp(s.v, want, 6, dt);
      s.prog = Math.min(1, s.prog + s.v * speed * dt / len);
      s.hurt = Math.max(0, s.hurt - dt * 2);
      // Camera faces north, so screen right is +X.
      if (!s.cue && s.ci < cues.length && s.prog >= cues[s.ci]) { s.cue = s.ci % 2 ? 1 : -1; s.ct = 0; s.ci++; g.sfx('qte_ready'); o.onCue?.(s); }
      let tx = stick(inp.mx || G.x) * 0.9;
      if (s.cue) {
        s.ct += dt / ((g.quick ? 0.3 : T.runDodgeWindowSec) * f);
        if ((sw && sw[0] * s.cue > 0) || pressed(inp, ['dodge'])) s.queued = true;
        const go = (inp.mx * s.cue > 0.5 || G.x * s.cue > 0.5 || s.queued) && s.ct > 0.1;
        if (go || s.ct >= 1) {
          const ok = go || g.difficulty === 0;
          if (ok) { s.dodgeX = s.cue * 0.9; s.dodgeT = 0.6; g.score(100, 'dodge'); g.sfx('bullet_by'); } else { s.hits++; s.hurt = 1; hurt(g, 0.6); g.sfx('hurt'); m.anim('stumble', { root: false }); }
          o.onShot?.(s, ok); s.cue = 0; s.queued = false;
        }
      }
      if (s.dodgeT > 0) { s.dodgeT -= dt; tx = s.dodgeX; }
      s.x = damp(s.x, tx * (1 - smooth((s.prog - 0.85) / 0.15)), 8, dt);
      m.pos = [s.x, 0, z0 - len * s.prog]; m.yaw = Math.PI; m.speed = s.v * speed; m.moveDir = [0, 0, -1];
      s.step -= dt * s.v;
      if (s.step <= 0) { s.step = 0.28; g.fx('splash', { pos: [...m.pos], scale: 0.6 }); g.sfx('splash', { pos: m.pos, vol: 0.35, rate: 1 + g.rand() * 0.3 }); }
      o.update?.(s, dt);
      if (s.prog >= 1) return { hits: s.hits };
    },
    bot(s, inp) { inp.my = 1; if (s.cue && s.ct > 0.3) inp.mx = s.cue; },
    end() { m.speed = 0; },
  });
}

// ------------------------------------------------------------ dragged to the edge
export function drag(g, o = {}) {
  const f = forgive(g), dur = g.quick ? 0.5 : T.dragSec;
  return act(g, {
    kind: 'drag', control: 'none', touch: ['interact'], draw: H.drawRope, real: true,
    state: { side: 0.8, hold: true, label: 'Dig in your heels', sub: 'Hold {interact} to brake', grip: 0.6, gripLabel: 'FOOTING', prog: 0, pull: 0, braced: 0 },
    update(s, dt, g, inp) {
      const on = held(inp) || inp.my < -0.4;
      if (on) s.braced += dt;
      s.grip = clamp(s.grip + (on ? 0.35 : -0.3 / f) * dt, 0.05, 1);
      s.prog = Math.min(1, s.prog + dt / dur * (on ? 1 - T.dragBrake * 0.6 : 1.2));
      o.update?.(s, dt, on);
      if (s.prog >= 1) return { grip: s.grip };
    },
    bot(s, inp) { inp.press('interact'); },
    end(s, g) { g.input.release('interact'); },
  });
}
