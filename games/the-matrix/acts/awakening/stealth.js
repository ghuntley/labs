// Guided stealth through the cubicles. Guards follow scripted routes; partitions hide a crouching player.
import { A, clamp, damp, lerp, dist2, yawTo, wrap, dampAngle, diff, chatter, aspectOf, tallness } from './lib.js';
import { DRAW } from './hud.js';
import { painter } from './play.js';

// How strongly guard `w` perceives the player (0 = not at all).
export function perceive(world, w, p, crouched) {
  const d = dist2(w.pos, p.pos); if (d > A.seeRangeM) return 0;
  const eye = [w.pos[0], w.pos[1] + 1.65, w.pos[2]], tgt = [p.pos[0], p.pos[1] + (crouched ? A.crouchEyeM : A.standEyeM), p.pos[2]];
  const ang = Math.abs(wrap(yawTo(w.pos, p.pos) - w.yaw));
  // A partition between them hides a crouching player outright.
  const seen = () => world.clear(eye, tgt) && !(crouched && !world.clear([eye[0], tgt[1], eye[2]], tgt));
  if (d < A.hearRangeM) return d < 1 || seen() ? 1.5 : 0;
  if (ang > A.seeHalfAngle) return 0;
  if (!seen()) return 0;
  return (1.25 - d / A.seeRangeM) * (crouched ? 1 : A.detectStandMul);
}

// guards: [{a, path:[[x,z,wait,yaw]...], loop, speed}]
export function patrol(g, guards) {
  for (const G of guards) { G.i = G.i || 0; G.wait = G.delay || 0; G.a.mode = 'fixed'; G.done = false; }
  return dt => {
    for (const G of guards) {
      const a = G.a; if (G.hold || !G.path.length) { a.speed = 0; continue; }
      if (G.wait > 0) { G.wait -= dt; a.speed = damp(a.speed, 0, 10, dt); if (G.face !== undefined) a.yaw = dampAngle(a.yaw, G.face + Math.sin(g.time * 0.9 + G.i) * (G.scan ?? 0.5), 3, dt); continue; }
      if (G.i >= G.path.length) { if (G.loop) G.i = 0; else { G.done = true; a.speed = 0; if (G.face !== undefined) a.yaw = dampAngle(a.yaw, G.face + Math.sin(g.time * 0.7) * (G.scan ?? 0.4), 3, dt); continue; } }
      const [x, z, wait = 0, face] = G.path[G.i], d = Math.hypot(x - a.pos[0], z - a.pos[2]), sp = G.speed || A.guardSpeedMps;
      if (d < 0.08) { G.i++; G.wait = wait; G.face = face; if (G.i >= G.path.length && !G.loop) G.done = true; continue; }
      const st = Math.min(d, sp * dt); a.pos = [a.pos[0] + (x - a.pos[0]) / d * st, a.pos[1], a.pos[2] + (z - a.pos[2]) / d * st];
      a.yaw = dampAngle(a.yaw, Math.atan2(x - a.pos[0], z - a.pos[2]), 8, dt); a.speed = sp; a.moveDir = [Math.sin(a.yaw), 0, Math.cos(a.yaw)];
    }
  };
}

// One leg of the escape. o: {goal, via:[[x,z]...], text, guards, waitFor(), goLine, waitLine, safe}
// `safe` lists hiding places (cell centres) where a crouching player cannot be seen.
export function sneak(g, p, o) {
  const tick = patrol(g, o.guards), via = [...(o.via || []), [o.goal[0], o.goal[2]]];
  p.mode = 'fixed'; p.crouch = true; p.pose('crouch_idle');
  g.objective(o.text, o.goal);
  // The ceiling stops the camera pulling back, so narrow screens look down more steeply through a wider lens.
  const tall = tallness(aspectOf(g));
  g.cam.follow({ dist: A.stealthCamDistM, pitch: lerp(A.stealthCamPitch, -0.95, tall), shoulder: 0, fov: lerp(55, A.stealthTallFov, tall), yaw: yawTo(p.pos, o.via?.[0] ? [o.via[0][0], 0, o.via[0][1]] : o.goal), blend: 0.5 });
  g.cam.assist = c => { c.pitch = clamp(c.pitch, -1.1, -0.35); };
  const k = diff(g, 0.6, 1, 1.35); let ready = !o.waitFor, vi = 0, warned = false;
  const first = !ready && o.waitLine ? o.waitLine : o.goLine, voice = chatter(g, first ? [first] : []);
  return g.activity({ kind: 'stealth', control: 'sneak', touch: ['crouch'], state: { det: 0, crouch: true, draw: painter(DRAW.stealth), label: o.label || 'Stay low behind the partitions. {crouch} toggles stance.', goT: 0 },
    update(s, dt, g, inp) {
      tick(dt);
      if (!ready && (o.waitFor() || s.t > (o.maxWait || 14))) { ready = true; s.goT = 2; if (o.goLine) voice.swap(o.goLine); g.sfx('objective'); }
      s.goT -= dt; s.go = !ready ? 'WAIT' : s.goT > 0 ? 'GO' : '';
      if (s.t > 6 && s.label) s.label = '';
      if (inp.consume('crouch')) { p.crouch = !p.crouch; p.pose(p.crouch ? 'crouch_idle' : 'idle'); g.sfx('cloth', { vol: 0.5 }); }
      s.crouch = p.crouch;
      const mv = g.moveVec(), m = Math.min(1, Math.hypot(mv[0], mv[2])), top = (p.crouch ? A.sneakSpeedMps : A.walkSpeedMps) * m * (g.quick ? 3 : 1);
      p.speed = s.v = damp(s.v || 0, top, 14, dt);
      if (m > 0.05) { p.moveDir = [mv[0] / m, 0, mv[2] / m]; p.yaw = dampAngle(p.yaw, Math.atan2(mv[0], mv[2]), 12, dt); }
      const np = [p.pos[0] + p.moveDir[0] * p.speed * dt, p.pos[1], p.pos[2] + p.moveDir[2] * p.speed * dt]; g.world.collide(np, 0.28, 1.2); p.pos = np;
      let see = 0, who = null;
      const hid = p.crouch && (o.safe || []).some(c => Math.abs(c[0] - p.pos[0]) < 1.5 && Math.abs(c[2] - p.pos[2]) < 1.5); s.hidden = hid;
      for (const G of o.guards) { if (G.blind || hid) continue; const v = perceive(g.world, G.a, p, p.crouch); if (v > see) { see = v; who = G; } }
      if (g.auto) see *= 0.2;
      s.det = clamp(s.det + (see ? see * A.detectPerSec * k : -A.detectDecayPerSec) * dt, 0, 1);
      if (who) { s.dir = -wrap(yawTo(p.pos, who.a.pos) - g.cam.yaw); s.who = who; }
      g.awk.det = s.det; g.intensity(0.3 + s.det * 0.7);
      if (s.det > A.detectWarn && !warned) { warned = true; g.sfx('heartbeat'); if (o.warnLine && !g.line && voice.over) voice.push(o.warnLine); }
      if (s.det < 0.1) warned = false;
      if (s.det >= 1) { if (s.who) { s.who.a.turn(p, true); s.who.a.look(p); } return 'caught'; }
      if (dist2(p.pos, o.goal) < (o.r || 0.9)) { g.score(100, 'sneak'); return 'ok'; }
    },
    bot(s, inp) {
      if (!ready) return;
      let t = via[vi]; if (Math.hypot(t[0] - p.pos[0], t[1] - p.pos[2]) < 0.3 && vi < via.length - 1) t = via[++vi];
      const dx = t[0] - p.pos[0], dz = t[1] - p.pos[2], l = Math.hypot(dx, dz) || 1; g.setMove(dx / l, dz / l);
    },
    end() { voice.cancel(); g.cam.assist = null; g.objective(''); p.speed = 0; g.awk.det = 0; for (const G of o.guards) G.a.speed = 0; },
  });
}
