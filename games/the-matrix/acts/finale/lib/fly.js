// Free flight over downtown for the closing chapter. Pure simulation.
import { T, clamp, lerp, damp, dist, sub, norm, madd, mix3, wrap, diff } from './stage.js';
import { hud, ring, keyName, MONO } from './screens.js';
import { project, say, measure, viewFov } from '../../../core/layout.js';

export const heading = (yaw, pitch) => [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
const pitchTo = (a, b) => Math.atan2(b[1] - a[1], Math.hypot(b[0] - a[0], b[2] - a[2]));
const yawTo = (a, b) => Math.atan2(b[0] - a[0], b[2] - a[2]);

// Take the actor away from the walking controller so scripts can move it through the air.
export function airborne(g, a) {
  g.combat?.release?.(a); a.stop(); a.ctrl = () => true; a.mode = 'fly'; a.grounded = false; a.solid = false; a.pose('fly');
  a.data.glance = false; a.data.gestures = false; return a;
}
// Move an airborne actor along a scripted path.
export function glide(g, a, to, dur, o = {}) {
  const from = [...a.pos], d = sub(to, from), l = Math.hypot(...d) || 1, n = d.map(v => v / l);
  if (Math.hypot(d[0], d[2]) > 0.5) a.yaw = Math.atan2(d[0], d[2]);
  const sp = o.speed || l / Math.max(dur, 0.1);
  a.vel = n.map(v => v * sp); a.speed = sp; a.moveDir = n;
  return g.tween(dur, u => { a.pos = mix3(from, to, u); }, o.ease || (t => t));
}

// Highest roof under a point.
const roof = (g, x, z) => g.world.ground(x, 2000, z, 0, 3)?.y ?? 0;

// Fly a course of rings. o: {course, onRing(i, n), linger()}. An empty course is free flight.
export function fly(g, a, o) {
  const F = g.fin, C = o.course, n = C.length;
  const rings = C.map((p, i) => ({ pos: p, dir: norm(sub(C[i + 1] || p, C[i - 1] || a.pos)), r: T.flyRingM, k: 0 }));
  F.rings = rings;
  const s0 = { yaw: a.yaw, pitch: 0, v: T.flyCruiseMps, turn: 0, climb: 0, i: 0, since: 0, idle: 0, boost: 0, burst: 0, boomed: false, free: !n, freeT: 0, end: 0, flash: 0, held: 0, camYaw: a.yaw, camPitch: 0, bump: 0, streak: 0, perfect: 0 };
  let S = s0;
  const cam = (c, dt, rdt) => {
    const s = S, k = rdt ? 1 : 0;
    s.camYaw = k ? s.camYaw + wrap(s.yaw - s.camYaw) * (1 - Math.exp(-T.flyCamK * rdt)) : s.yaw;
    const tilt = s.pitch * 0.8 - T.flyCamTiltRad * clamp((a.pos[1] - 40) / 80, 0, 1);
    s.camPitch = k ? damp(s.camPitch, tilt, T.flyCamK * 0.7, rdt) : tilt;
    const f = heading(s.camYaw, s.camPitch), mid = [a.pos[0], a.pos[1] + 1, a.pos[2]], d = T.flyCamDistM + s.boost * 1.8;
    let pos = madd(mid, f, -d); pos[1] += T.flyCamUpM;
    const back = sub(pos, mid), l = Math.hypot(...back), hit = g.world.raycast(mid, norm(back), l + 0.5, 'cam');
    if (hit) pos = madd(mid, norm(back), Math.max(1.5, hit.t - 0.5));
    c.pos = pos; c.look = madd(mid, f, 14); c.look[1] += 0.8;
    // narrow screens already widen the view, so keep the boost kick inside the limit
    const base = g.aspect < 1.2 ? Math.min(T.flyFovDeg, (100 - T.flyFovBoostDeg) / (viewFov(10, g.aspect) / 10)) : T.flyFovDeg, kick = g.aspect < 1.2 ? 10 / viewFov(10, g.aspect) : 1;
    c.fov = base + (T.flyFovBoostDeg * s.boost + s.flash * 6) * kick; c.roll = -s.turn * 0.12; c.yaw = s.camYaw; c.aperture = 0; c.focusOverride = d;
  };
  const pass = (s, off) => {
    const r = rings[s.i], clean = off < r.r * 0.45;
    s.streak = clean ? s.streak + 1 : 0; if (clean) { s.perfect++; g.stats.perfect++; }
    g.score(T.flyRingScore * (clean ? 2 : 1) + s.streak * 25, 'ring');
    g.sfx('code', { rate: 0.9 + s.i * 0.05, vol: 0.7 }); g.sfx('whoosh_heavy', { vol: 0.5 });
    g.fx('code_burst', { pos: r.pos, count: 60, dir: r.dir, scale: 6 }); g.fx('sound_rings', { pos: r.pos, dir: r.dir, radius: r.r * 1.4, color: '#40ff80', count: 2 });
    r.k = 0; r.gone = true; s.i++; s.since = 0; s.flash = 1; s.burst = T.flyBurstSec;
    s.msg = clean ? (s.streak > 1 ? `Clean ×${s.streak}` : 'Clean') : ''; s.msgT = 1.2;
    g.intensity(clamp(0.6 + s.i / n * 0.4, 0, 1));
    o.onRing?.(s.i, n, s);
  };
  g.cam.drive(cam, { blend: o.blend ?? 1 });

  return g.activity({ kind: 'fly', control: 'fly', real: true, touch: n ? ['sprint'] : ['sprint', 'interact'], labels: { sprint: 'Boost', interact: 'Finish' }, state: { ...s0, draw },
    init(s) { S = s; },
    update(s, dt, g, inp) {
      if (g.quick) { if (s.t < 0.3) return; while (s.i < n) pass(s, 0); return { perfect: n }; }
      const target = s.i < n ? rings[s.i] : null;
      s.since += dt; s.flash = damp(s.flash, 0, 4, dt); s.burst -= dt; s.msgT = (s.msgT || 0) - dt; s.bump -= dt;

      // steering
      let tx = clamp(inp.mx, -1, 1), ty = clamp(inp.my + (inp.down.jump ? 1 : 0) - (inp.down.dodge || inp.down.crouch ? 1 : 0), -1, 1);
      const mouse = Math.abs(inp.lookX) + Math.abs(inp.lookY) > 1e-4;
      s.idle = tx || ty || mouse ? 0 : s.idle + dt;
      const touch = inp.device === 'touch', gain = touch ? T.flyTouchGain : T.flyMouseGain;
      s.turn = damp(s.turn, tx, T.flySteerK, dt); s.climb = damp(s.climb, ty, T.flySteerK, dt);
      s.yaw -= s.turn * T.flyTurnRadPerSec * dt + inp.lookX * gain;
      s.pitch = clamp(s.pitch + s.climb * T.flyPitchRadPerSec * dt - inp.lookY * gain, -T.flyMaxPitchRad, T.flyMaxPitchRad);
      if (!ty && !mouse && !target) s.pitch = damp(s.pitch, 0, 0.8, dt);

      // gentle guidance toward the next ring; firmer when the player lets go or struggles
      if (target) {
        const lost = s.since > T.flyAssistAfterSec;
        const k = (s.idle > 0.6 ? T.flyAssistIdle : T.flyAssist) * diff(g, 1.6, 1, 0.6) * (lost ? 2.5 : 1) + (g.input.assist ? 0.5 : 0) + (touch ? T.flyTouchAssist : 0);
        // when a tower is in the way, aim above it first
        if ((s.chk = (s.chk || 0) - dt) <= 0) { s.chk = 0.25; s.blocked = !g.world.clear([a.pos[0], a.pos[1] + 1, a.pos[2]], target.pos, 'cam'); }
        const dy = wrap(yawTo(a.pos, target.pos) - s.yaw), dp = (s.blocked ? Math.max(0.7, pitchTo(a.pos, target.pos)) : pitchTo(a.pos, target.pos)) - s.pitch;
        const near = clamp(dist(a.pos, target.pos) / 60, 0.3, 1);
        s.yaw += clamp(dy * k, -1.8, 1.8) * dt * (s.idle > 0.6 || lost ? 1 : near);
        s.pitch += clamp(dp * k * 1.5, -1.5, 1.5) * dt;
      }

      // speed
      if (inp.consume('attack') && !inp.down.attack) s.latch = !s.latch;
      // on touch a quick tap latches the boost and holding it boosts for as long as the thumb stays
      if (touch) {
        if (inp.down.sprint) s.held += dt;
        else if (s.held > 0 || inp.hit.sprint) { if (s.held < T.flyTapSec && Math.hypot(inp.mx, inp.my) < 0.9) s.latch = !s.latch; else s.latch = false; s.held = 0; }
        inp.consume('sprint');
      }
      const want = s.latch || inp.down.sprint || inp.down.attack || inp.down.focus || inp.down.heavy || s.burst > 0;
      if (want && !s.want) g.sfx('whoosh_cine', { vol: 0.5 }); s.want = !!want;
      s.boost = damp(s.boost, want ? 1 : 0, 3, dt);
      s.v = damp(s.v, lerp(T.flyCruiseMps, T.flyBoostMps, s.boost), T.flyAccelK * 1.5, dt);
      if (s.v > T.flyBoostMps * 0.88 && !s.boomed) { s.boomed = true; g.fx('sonic_boom', { pos: a.chest, dir: heading(s.yaw, s.pitch), actor: a }); g.sfx('boom_low', { vol: 0.7 }); g.shake(0.3); }
      if (s.v < T.flyCruiseMps * 1.2) s.boomed = false;
      g.grade({ aberration: s.boost * 0.35 });

      // stay inside the sky
      const out = Math.max(Math.abs(a.pos[0]), Math.abs(a.pos[2]));
      if (out > T.flyEdgeM) s.yaw += clamp(wrap(yawTo(a.pos, [0, 0, 0]) - s.yaw), -1, 1) * 2.2 * dt;
      if (a.pos[1] > T.flyCeilM - 40) s.pitch = Math.min(s.pitch, clamp((T.flyCeilM - a.pos[1]) / 40, -0.3, 1));
      // rise over whatever lies ahead
      const f0 = heading(s.yaw, 0), ahead = T.flyLookAheadM * (0.6 + s.v / 60);
      let top = 0; for (const u of [0, 0.35, 0.7, 1]) top = Math.max(top, roof(g, a.pos[0] + f0[0] * ahead * u, a.pos[2] + f0[2] * ahead * u));
      const need = top + T.flyFloorM - a.pos[1];
      if (need > 0) { const lift = clamp(Math.atan2(need, ahead * 0.5), 0.15, 1.2); if (s.pitch < lift) s.pitch = damp(s.pitch, lift, T.flyAvoidK * (need > 20 ? 1.6 : 1), dt); }

      const f = heading(s.yaw, s.pitch), prev = [...a.pos], p = madd(a.pos, f, s.v * dt);
      const hit = g.world.collide(p, 1.5, 2, 1);
      if (hit) { p[1] += s.v * 0.8 * dt; if (s.bump <= 0) { s.bump = 1; g.shake(0.25); g.sfx('whoosh', { vol: 0.6 }); } s.v = Math.max(T.flyMinMps, s.v - 30 * dt); }
      const gr = roof(g, p[0], p[2]) + T.flyFloorM * 0.5;
      if (p[1] < gr) { p[1] = gr - p[1] > 4 ? Math.min(gr, p[1] + 60 * dt) : gr; if (s.pitch < 0) s.pitch = damp(s.pitch, 0.1, 8, dt); }
      p[1] = Math.min(p[1], T.flyCeilM + 20);
      a.pos = p; a.yaw = s.yaw; a.vel = f.map(v => v * s.v); a.speed = s.v; a.moveDir = f; a.roll = s.turn * T.flyBankRad;
      F.wind = s.boost;

      // rings
      rings.forEach((r, i) => { r.k = damp(r.k, r.gone ? 0 : i === s.i ? 1 : i === s.i + 1 ? 0.35 : i === s.i + 2 ? 0.12 : 0, 6, dt); });
      if (target) {
        target.r = T.flyRingM * diff(g, 1.3, 1, 0.85) + Math.max(0, s.since - T.flyAssistAfterSec) * T.flyRingGrowPerSec * 2;
        const c = [p[0], p[1] + 1, p[2]], d = dist(c, target.pos);
        const side0 = (prev[0] - target.pos[0]) * target.dir[0] + (prev[1] + 1 - target.pos[1]) * target.dir[1] + (prev[2] - target.pos[2]) * target.dir[2];
        const side1 = (c[0] - target.pos[0]) * target.dir[0] + (c[1] - target.pos[1]) * target.dir[1] + (c[2] - target.pos[2]) * target.dir[2];
        if (d < target.r * 0.8 || (side0 * side1 <= 0 && d < target.r * 1.25) || (s.since > T.flyAssistAfterSec * 3)) pass(s, d);
        if (s.i >= n) { if (!o.linger?.()) return { perfect: s.perfect }; s.linger = true; }
      } else if (s.free) {
        s.freeT += dt;
        // a tap ends free flight for touch players and for devices that only deliver taps
        if (inp.consume('interact') && (!inp.down.interact || touch) && s.freeT > 1) s.ending = true;
        s.end = clamp(s.end + ((inp.down.interact || s.ending) && s.freeT > 1 ? dt / T.flyEndHoldSec : -dt), 0, 1);
        if (s.end >= 1 || s.freeT > T.flyFreeMaxSec || (g.auto && s.freeT > (o.autoFree ?? 4))) return { perfect: s.perfect };
      }
    },
    bot(s, inp) {
      const t = rings[s.i];
      if (!t) { inp.mx = 0.35; inp.my = 0.15; return; }
      const dy = wrap(yawTo(a.pos, t.pos) - s.yaw), dp = (s.blocked ? Math.max(0.7, pitchTo(a.pos, t.pos)) : pitchTo(a.pos, t.pos)) - s.pitch;
      inp.mx = clamp(-dy * 3, -1, 1); inp.my = clamp(dp * 3, -1, 1);
      if (Math.abs(dy) < 0.2 && dist(a.pos, t.pos) > 90) inp.press('sprint');
    },
    end() { F.rings = []; F.wind = 0; a.roll = 0; g.grade({ aberration: 0 }); g.cam.focusOverride = undefined; g.cam.roll = 0; g.input.release('sprint'); g.input.release('attack'); },
  });

  function draw(c, w, h, s, g) {
    // speed streaks
    if (s.boost > 0.05) {
      const rx = w / 2 * 1.58, ry = h / 2 * 2;
      c.strokeStyle = `rgba(230,255,240,${0.12 * s.boost})`; c.lineWidth = 1; c.beginPath();
      for (let i = 0; i < 22; i++) {
        const an = i * 2.39996, u = (s.t * 2.2 + i * 0.618) % 1, r0 = 0.55 + u * 0.5, r1 = r0 + 0.12 * s.boost, cx = Math.cos(an) * rx, cy = Math.sin(an) * ry;
        c.moveTo(w / 2 + cx * r0, h / 2 + cy * r0); c.lineTo(w / 2 + cx * r1, h / 2 + cy * r1);
      }
      c.stroke();
    }
    const t = rings[s.i], dev = g.input.device, D = hud(c, w, h, g), L = D.L;
    const steer = D.touch ? 'Stick or drag to steer' : `${keyName(g, 'move')} to steer`;
    const boost = D.touch ? `tap or hold ${keyName(g, 'sprint')}` : `hold ${keyName(g, dev === 'pad' ? 'attack' : 'sprint')} to boost`;
    let d = 0;
    if (t) {
      d = Math.round(dist(a.pos, t.pos));
      const [x, y, z] = project(g, t.pos, w, h);
      if (z <= 0 || x < w * 0.05 || x > w * 0.95 || y < h * 0.08 || y > h * 0.92) {
        const dy = wrap(yawTo(a.pos, t.pos) - s.camYaw), dp = pitchTo(a.pos, t.pos) - s.camPitch, an = Math.atan2(-dp, -dy), Z = L.clear;
        c.save(); c.translate(Z.cx + Math.cos(an) * (Z.w / 2 + (L.tall ? 0 : w * 0.12)), Z.cy + Math.sin(an) * Z.h / 2); c.rotate(an); c.fillStyle = '#4dff88'; c.shadowColor = '#000'; c.shadowBlur = 6; c.beginPath(); c.moveTo(18, 0); c.lineTo(-8, -13); c.lineTo(-2, 0); c.lineTo(-8, 13); c.fill(); c.restore();
      }
    }
    // readouts: a column at the left edge where there is one, otherwise a single strip
    const size = Math.max(12, Math.round(D.small * 0.85)), opt = { size, font: MONO, weight: 700, color: '#dfffe8' };
    const lead = t ? `RING ${s.i + 1}/${n}  ${d} m` : n ? `${n}/${n} RINGS` : '';
    const alt = `ALT ${Math.round(a.pos[1])} m`, spd = `${Math.round(s.v * 3.6)} km/h`;
    if (L.left && L.left.h >= size * 6 && L.left.w >= 150) {
      const text = [lead, alt, spd].filter(Boolean).join('\n'), o = { ...opt, align: 'left', max: L.left.w }, m = measure(c, text, o), r = D.take('left', m.h, m.w);
      say(c, text, r.x, r.cy, o);
    } else D.note([lead, alt, spd].filter(Boolean).join(' · '), { ...opt, dock: L.tall ? 'top' : 'bottom' });
    if (s.msgT > 0 && s.msg) { c.globalAlpha = Math.min(1, s.msgT * 2); D.note(s.msg, { dock: 'top', size: Math.round(D.px * 1.25), color: '#8dffb0' }); c.globalAlpha = 1; }
    if (t) {
      if (s.t < T.flyHintSec) { c.globalAlpha = clamp(T.flyHintSec - s.t, 0, 1); D.caption(o.text || 'Fly through the rings', `${steer}  ·  ${boost}`, { dock: 'bottom' }); c.globalAlpha = 1; }
    } else if (s.free) {
      D.caption('The city is yours', D.touch ? `Tap ${keyName(g, 'interact')} when you are ready to finish` : `Hold ${keyName(g, 'interact')} when you are ready to finish`);
      if (s.end > 0) { const G = D.gauge(1.2); ring(c, G.x, G.y, G.r, s.end, D.key(G, 'interact')); }
    }
  }
}
