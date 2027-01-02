// Pursuit along an authored route. Pursuers follow the player's own footsteps, so they handle stairs,
// corners and doorways the same way under any combat implementation.
import { T, clamp, lerp, dist, dist2, damp, wrap, fire, sfx, diff, impact, play } from './stage.js';

export function polyline(g, pts) {
  const P = pts.map(t => [...g.where(t).pos]), S = [0];
  for (let i = 1; i < P.length; i++) S.push(S[i - 1] + dist(P[i - 1], P[i]));
  return {
    P, S, len: S[S.length - 1],
    at(s) { s = clamp(s, 0, this.len); let i = 1; while (i < S.length - 1 && S[i] < s) i++; const u = (s - S[i - 1]) / ((S[i] - S[i - 1]) || 1); return P[i - 1].map((v, k) => lerp(v, P[i][k], u)); },
    // distance along the route nearest p, searching near `from`
    project(p, from = 0, back = 6, ahead = 30) {
      let best = from, bd = Infinity;
      for (let i = 1; i < P.length; i++) {
        if (S[i] < from - back || S[i - 1] > from + ahead) continue;
        const a = P[i - 1], b = P[i], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1;
        const u = clamp(((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / l2, 0, 1);
        const e = Math.hypot(a[0] + d[0] * u - p[0], (a[1] + d[1] * u - p[1]) * 1.5, a[2] + d[2] * u - p[2]);
        if (e < bd) { bd = e; best = S[i - 1] + u * (S[i] - S[i - 1]); }
      }
      return best;
    },
  };
}

// A pursuer that runs the trail the player leaves. While `hold` (seconds) lasts it neither moves nor attacks.
export function pursuer(g, a, o = {}) {
  const p = g.player, C = { a, trail: [[...a.pos]], t: 0, shots: 0, cool: T.chaseShotEverySec, hitCool: 0, on: true, gap: o.gap ?? 10, hold: 0, pace: 0 };
  a.data.chaser = true; a.solid = false; a.mode = 'fixed'; a.team = 'foe';
  if (o.via) C.trail.push(...o.via.map(v => [...g.where(v).pos]));
  C.trail.push([...p.pos]);
  const len = () => { let L = 0, c = a.pos; for (const t of C.trail) { L += dist(c, t); c = t; } return L + dist(c, p.pos); };
  C.dist = len;
  C.stop = g.every(dt => {
    if (a.removed || !C.on) return;
    const last = C.trail[C.trail.length - 1] || a.pos;
    if (dist(last, p.pos) > T.crumbStepM) C.trail.push([...p.pos]);
    if (g.cine || !g.free) { a.speed = C.pace = 0; return; }
    C.t += dt; C.hitCool -= dt; C.hold -= dt;
    const d = len(), k = clamp((d - T.chaseNearM) / (T.chaseFarM - T.chaseNearM), 0, 1);
    let sp = lerp(o.slow ?? T.chaseSlowMps, o.fast ?? T.chaseFastMps, k) * diff(g, 0.85, 1, 1.08) * (o.mul ?? 1);
    if (C.t < (o.grace ?? T.chaseGraceSec)) sp *= 0.5;
    const held = C.hold > 0;
    if (held) sp = 0;
    // keep up when far behind and out of sight
    if (!held && d > 45 && C.trail.length > 20) { C.trail.splice(0, 10); a.place(C.trail[0]); }
    let step = sp * dt;
    while (step > 0) {
      const t = C.trail[0] || p.pos, l = dist(a.pos, t);
      if (!C.trail.length && l < T.chaseCatchM * 0.8) { sp = 0; break; }
      if (l > 0.05 && dist2(a.pos, t) > 0.05) a.yaw = turn(a.yaw, Math.atan2(t[0] - a.pos[0], t[2] - a.pos[2]), 12 * dt);
      if (l <= step) { a.pos = [...t]; step -= l; if (C.trail.length) C.trail.shift(); else break; }
      else { for (let i = 0; i < 3; i++) a.pos[i] += (t[i] - a.pos[i]) / l * step; step = 0; }
    }
    // core brakes a.speed whenever there is no goal, so the smoothed pace is kept here
    a.speed = C.pace = damp(C.pace, sp, 10, dt); a.moveDir = [Math.sin(a.yaw), 0, Math.cos(a.yaw)];
    if (held) return;
    const near = dist(a.pos, p.pos);
    if (near < T.chaseCatchM + 0.3 && C.hitCool <= 0) {
      C.hitCool = T.chaseHitCoolSec; C.hold = 1.2; a.anim('cross'); impact(g, p.chest, 0.5); hurt(g, T.chaseHitDmg, o.failText); o.onCatch?.(C);
    }
    if (o.shoot !== false && a.held.handR && (C.cool -= dt) <= 0 && near < T.chaseShotRangeM && near > 3) {
      C.cool = T.chaseShotEverySec * g.rand.range(0.7, 1.4);
      if (g.world.clear(a.eye, p.chest)) {
        const hit = C.shots++ >= T.chaseMissShots && g.rand() < diff(g, 0.15, 0.3, 0.45);
        const tgt = hit ? p.chest : [p.pos[0] + g.rand.range(-1.5, 1.5), p.pos[1] + g.rand.range(0.2, 2.4), p.pos[2] + g.rand.range(-1.5, 1.5)];
        fire(g, a, tgt, { hit: !hit, vol: 0.8 });
        if (hit) { hurt(g, T.chaseShotDmg, o.failText); g.fx('blood', { pos: p.chest }); } else sfx(g, 'bullet_by', { vol: 0.6 });
      }
    }
  });
  C.end = () => { C.on = false; C.stop(); a.speed = C.pace = 0; };
  return C;
}
const turn = (a, b, d) => { let x = (b - a) % (Math.PI * 2); if (x > Math.PI) x -= Math.PI * 2; if (x < -Math.PI) x += Math.PI * 2; return a + clamp(x, -d, d); };

export function hurt(g, n, why = 'The Agents caught up with you.') {
  const p = g.player; if (!p) return;
  n *= diff(g, 0.5, 1, 1.4); if (g.auto) n *= 0.2;
  // a fight that cannot be lost keeps its floor, as combat's own damage does
  const floor = Math.max(g.auto ? 1 : 0, Math.min(p.hpFloor || 0, p.hp));
  p.hp = Math.max(floor, p.hp - n); p.data.hurtT = g.time;
  g.post.damage = 0.7; g.postTarget.damage = 0; g.shake(0.25); sfx(g, 'hurt');
  if (p.hp <= 0) { p.anim('death_front', { hold: true }); g.fail(why); }
}

// Camera that trails the player along the route itself, for tight switchbacks where an orbiting
// camera falls behind. Forward on the stick always means onward.
function railCam(g, R, { lead = [], out = [0, 0, 0], back = T.railBackM }, getS) {
  const p = g.player, W = polyline(g, [...lead, ...R.P]), off = W.len - R.len;
  let pos = null, yaw = null;
  g.cam.drive((c, dt, rdt) => {
    const s = getS() + off, b = W.at(s - back), f = W.at(s + T.railAheadM);
    const want = [b[0] + out[0], b[1] + T.railUpM + out[1], b[2] + out[2]], look = [lerp(p.pos[0], f[0], 0.5), lerp(p.pos[1], f[1], 0.5) + 1.3, lerp(p.pos[2], f[2], 0.5)];
    const k = pos && rdt ? 1 - Math.exp(-T.railK * rdt) : 1;
    pos = pos ? pos.map((v, i) => lerp(v, want[i], k)) : want;
    const here = W.at(s), to = W.at(s + 1.5), ty = dist2(here, to) > 0.2 ? Math.atan2(to[0] - here[0], to[2] - here[2]) : yaw ?? p.yaw;
    yaw = yaw === null ? ty : yaw + wrap(ty - yaw) * k;
    c.pos = [...pos]; c.look = look; c.yaw = yaw; c.fov = T.railFovDeg; c.roll = 0; c.aperture = 0;
  }, { blend: T.cutBlendSec });
}

// Run a route. o: {text, events: {index: fn}, chasers, r, update, rail: {lead, out, back}}
export async function run(g, pts, o = {}) {
  play(g); const R = polyline(g, pts), p = g.player, mark = { pos: R.at(T.chaseLeadM) }, fired = new Set();
  let s = R.project(p.pos, 0, 0, R.len), fov0 = g.cam.baseFov, idle = 0;
  g.objective(o.text || 'Run!', mark, { hint: o.hint || 'Keep moving. Follow the marker.' });
  const end = R.P[R.P.length - 1], r = o.r ?? 2.5;
  // least time left on this leg, for lines that need room
  g.fin.room = () => Math.max(0, R.len - s - r) / T.chaseTopMps;
  if (o.rail) railCam(g, R, o.rail, () => s);
  const res = await g.task((dt, rdt, t) => {
    let n = R.project(p.pos, s, 6, o.rail ? 10 : 30);
    if (o.rail && dist(R.at(n), p.pos) > 3) n = R.project(p.pos, s, 12, 30);
    s = Math.max(s - (o.rail ? 6 : 2) * dt, n);
    mark.pos = R.at(Math.min(R.len, s + T.chaseLeadM));
    if (o.events) for (const k in o.events) if (!fired.has(k) && s >= R.S[k] - 1) { fired.add(k); o.events[k](); }
    if (p.hp < p.maxHp && g.time - (p.data.hurtT || 0) > T.chaseRegenDelaySec) p.hp = Math.min(p.maxHp, p.hp + T.chaseRegenPerSec * dt);
    if (o.chasers?.length) {
      const d = Math.min(...o.chasers.filter(c => c.on).map(c => c.dist()));
      g.meter(o.label || 'Lead', clamp(d / T.chaseFarM, 0, 1));
      g.intensity(clamp(1.2 - d / 25, 0.5, 1));
    }
    if (g.cam.mode === 'follow') {
      g.cam.baseFov = damp(g.cam.baseFov, fov0 + T.chaseFovKick * clamp(p.speed / 7, 0, 1), 3, rdt);
      // swing the view along the route when the player is not steering it
      const inp = g.input; idle = Math.abs(inp.lookX) + Math.abs(inp.lookY) > 1e-4 ? 0 : idle + rdt;
      const ahead = R.at(Math.min(R.len, s + T.chaseCamAheadM));
      if (idle > T.chaseCamIdleSec && dist2(ahead, p.pos) > 1.5 && (p.speed > 1 || idle > 2)) {
        const off = wrap(Math.atan2(ahead[0] - p.pos[0], ahead[2] - p.pos[2]) - g.cam.yaw);
        const k = T.chaseCamK * (inp.device === 'keys' && !g.auto ? 0.6 : 1);
        g.cam.yaw += clamp(off * k, -3, 3) * rdt;
      }
    }
    const x = o.update?.(s / R.len, dt, s); if (x) return { value: x };
    if (g.quick && t.t > 1) { for (const k in o.events || {}) if (!fired.has(k)) { fired.add(k); o.events[k](); } p.place(end); return { value: 'done' }; }
    return dist2(p.pos, end) < r && Math.abs(p.pos[1] - end[1]) < 2.5 ? { value: 'done' } : false;
  }, { kind: 'reach',
    bot: (inp, t) => {
      // walk the waypoints in order; never step back to an earlier one
      let i = t.i ?? Math.max(1, R.S.findIndex(v => v > s + 0.3)); if (i < 1) i = R.P.length - 1;
      const here = R.project(p.pos, Math.max(s, R.S[i - 1]), 1, 6);
      while (i < R.P.length - 1 && (dist2(p.pos, R.P[i]) < 0.7 || here > R.S[i] + 0.3)) i++;
      t.i = i;
      const w = R.P[i], dx = w[0] - p.pos[0], dz = w[2] - p.pos[2], l = Math.hypot(dx, dz) || 1;
      g.setMove(dx / l, dz / l);
      if (t.chk === undefined || i !== t.ci || l < t.best - 0.5) { t.chk = t.t; t.ci = i; t.best = l; }
      else if (t.t - t.chk > 3) { (g.finStuck ||= []).push(`${g.setId} ${p.pos.map(v => v.toFixed(1))}`); if (!g.quick) g.warn(`cannot walk to ${w.map(v => v.toFixed(1)).join(',')} in ${g.setId}`); p.place(w); t.chk = undefined; }
    },
    init: t => { t.end = () => { if (g.fin) g.fin.room = null; g.objective(''); g.meter(null); g.cam.baseFov = fov0; }; } });
  return res;
}

// Background pedestrians as real actors wandering between points.
export function walkers(g, n, area, o = {}) {
  const out = [], kinds = o.kinds || ['civilian:casual', 'civilianf:casual', 'civilian:suit', 'civilianf:suit', 'civilian:old', 'civilianf:vendor'];
  const pick = () => [g.rand.range(area[0], area[2]), area[4] ?? 0, g.rand.range(area[1], area[3])];
  for (let i = 0; i < n; i++) {
    const a = g.spawn(`${o.id || 'ped'}${i}`, kinds[i % kinds.length], [...pick(), g.rand() * 6.28], { seed: 100 + i * 7 + (o.seed || 0), solid: false, data: { lod: 2, ped: true } });
    out.push(a);
    if (o.still) { if (o.face) a.turn(o.face, true); continue; }
    g.bg(async () => { while (!a.removed && a.data.ped) { await g.wait(g.rand.range(0.1, 1.5)); if (!a.data.ped || a.removed) break; await a.walk(pick(), { speed: g.rand.range(1.1, 1.6), direct: true, timeout: 30 }); } });
  }
  return out;
}
export function scatter(g, list, from) {
  for (const a of list) {
    if (a.removed || !a.data.ped) continue; a.data.ped = false;
    const dx = a.pos[0] - from[0], dz = a.pos[2] - from[2], l = Math.hypot(dx, dz) || 1;
    if (g.rand() < 0.3) { a.stop(); a.pose('cower'); } else a.run([a.pos[0] + dx / l * 14, a.pos[1], a.pos[2] + dz / l * 14], { direct: true, speed: 5, timeout: 4 }).then(() => { if (!a.removed) a.remove(); });
  }
}
