// Shared set pieces. Each returns a promise of { won, score } with score in 0..1.
// Common options: text, update(s, dt, g), onFail. See README.md.
import { clamp, damp, dampAngle, flatDist, dist, yawTo, along, norm, sub, lerp, mix, offset, angle, smooth, spline } from '../core/math.js';
import { project } from '../core/layout.js';
import { PLAY as P } from './tuning.js';
import { TEMPO } from '../core/extra.js';
import * as D from './draw.js';

const len = g => P.leniency[g.difficulty] ?? 1;
const quick = (g, s, r = { won: true, score: 1 }) => (g.quick && s.t > 1 ? r : undefined);
const groundAt = (g, p, up = 2) => g.world.ground(p[0], p[1] + up, p[2], 0.5)?.y ?? p[1];
// A target, or an object wrapping one as { at }.
const wrapped = t => t && typeof t === 'object' && !Array.isArray(t) && !t.uid && !t.size3 && t.at !== undefined;
const call = (f, ...a) => (typeof f === 'function' ? f(...a) : undefined);
const result = (score, o = {}) => ({ won: true, score: clamp(score), ...o });
// Losing ends the scene unless the caller wants to handle it.
function lose(g, o, text, score = 0) { if (o.noFail) return { won: false, score }; if (o.onFail) { o.onFail(g); return { won: false, score }; } g.fail(o.failText || text); return undefined; }

// Rhythm games keep to the tempo of the music under them, halved or doubled to stay near the pace asked for.
export function beatTempo(want, own) {
  if (!(own > 0)) return want;
  let t = own; while (t > want * Math.SQRT2) t /= 2; while (t < want / Math.SQRT2) t *= 2;
  return t;
}

// A smooth route measured in metres.
export function route(pts) {
  const raw = [], n = Math.max(8, pts.length * 12);
  for (let i = 0; i <= n; i++) raw.push(spline(pts, i / n));
  const acc = [0]; for (let i = 1; i <= n; i++) acc.push(acc[i - 1] + dist(raw[i - 1], raw[i]));
  const total = acc[n] || 1;
  const at = d => { d = clamp(d, 0, total); let lo = 0, hi = n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (acc[m] < d) lo = m; else hi = m; } const u = (d - acc[lo]) / Math.max(1e-6, acc[hi] - acc[lo]); return mix(raw[lo], raw[hi], u); };
  const yaw = d => yawTo(at(d - 1.5), at(d + 1.5));
  const marks = pts.map((_, i) => acc[Math.round((i / Math.max(1, pts.length - 1)) * n)]);
  return { total, at, yaw, marks, side: (d, x) => offset(at(d), yaw(d), x, 0, 0) };
}

export const challenges = {
  // ------------------------------------------------------------ ride
  // Gallop or drive along a route. { path, mount, vehicle, speed, width, text, obstacles, coins, time, fly, onPoint, onBump, cam }
  ride(o) {
    const g = this.g, self = this;
    if (o.mount && !g.player.mount) g.player.ride(o.mount, o.seat || 'saddle');
    const body = o.vehicle ? g.thing(o.vehicle) : g.body(), isA = !!body.uid, mode = body.mode;
    const pts = [[...body.pos]], idx = [];
    for (const t of o.path) { const p = [...g.locate(t).pos]; if (dist(p, pts.at(-1)) > 0.5) pts.push(p); idx.push(pts.length - 1); }
    if (pts.length < 2) { idx.forEach((_, i) => o.onPoint?.(i, g)); return Promise.resolve(result(1)); }
    const R = route(pts), base = o.speed || P.rideMps, W = o.width ?? P.rideLaneM, k = isA ? Math.max(1, body.k) : 1.3, rad = isA ? body.radius : 1;
    if (!isA) { g.world.remove(body.col); body.col = null; }
    const fly = !!o.fly, lane = (d, x) => {
      const p = R.side(d, x); if (fly) return p;
      const c = R.at(d); p[1] = groundAt(g, c, 1.5);
      if (x && o.walls !== false) { g.world.push(p, rad, 1.6); const y = groundAt(g, p, 1); if (Math.abs(y - p[1]) > 1.5) return [c[0], p[1], c[2]]; p[1] = y; }
      return p;
    };
    const passed = s => { while (s.i < idx.length && s.d >= R.marks[idx[s.i]] - 0.01) { const n = s.i++; o.onPoint?.(n, g); } };
    // obstacles: number (scattered) or [{ at: 0..1 | target, x, kind: 'block'|'hurdle', model }]
    let obs = o.obstacles || [];
    if (typeof obs === 'number') obs = Array.from({ length: obs }, (_, i) => ({ at: 0.12 + (0.8 * (i + 0.5)) / obs, x: [-0.6, 0.5, 0, -0.3, 0.7][i % 5] * W, kind: i % 3 === 2 && !fly ? 'hurdle' : 'block' }));
    obs = obs.map((b, i) => {
      b = typeof b === 'object' && !Array.isArray(b) ? b : { at: b };
      let d, x = b.x || 0;
      if (typeof b.at === 'number') d = b.at * R.total; else { const p = g.locate(b.at).pos; let best = 1e9; for (let s = 0; s <= R.total; s += 1) { const e = flatDist(R.at(s), p); if (e < best) { best = e; d = s; } } const c = R.at(d), y = R.yaw(d); x = -(p[0] - c[0]) * Math.cos(y) + (p[2] - c[2]) * Math.sin(y); }
      const kind = b.kind || 'block', ob = { d, x, kind, w: b.w || (kind === 'hurdle' ? W * 2.4 : 1.8 * k), pos: lane(d, x), yaw: R.yaw(d), hit: false, look: b.look || o.look };
      if (b.model || b.prop) ob.prop = b.prop ? g.thing(b.prop) : g.addProp('obs' + i, { model: b.model, pos: ob.pos, yaw: ob.yaw, size: b.size });
      return ob;
    });
    const coins = [];
    if (o.coins) { const n = o.coins === true ? Math.floor(R.total / 12) : o.coins; for (let i = 0; i < n; i++) { const d = ((i + 1) / (n + 1)) * R.total; if (obs.some(b => Math.abs(b.d - d) < 4)) continue; const x = Math.sin(i * 0.7) * W * 0.6, p = lane(d, x); g.coins([p], { kind: o.coinKind || 'coin', lift: 1.2 }); coins.push(g.pickups.at(-1)); } }
    if (o.text) g.goal(o.text);
    const camKeep = { ...g.cam.opts }; let stopT = () => {};
    this.obstacles = obs;
    return g.minigame({ kind: 'ride', control: 'ride', buttons: o.buttons || [...(fly ? ['sprint'] : ['sprint', 'jump']), ...(obs.length ? [] : ['act'])], labels: { sprint: o.boostLabel || (isA ? 'Gallop' : 'Faster'), jump: 'Jump', ...(o.labels || {}) },
      state: { i: 0, v: base * 0.5, d: 0, x: 0, xv: 0, y: 0, vy: 0, p: 0, stamina: 1, bumps: 0, slow: 0, route: R, body, text: o.text },
      draw: D.ride,
      init: s => {
        if (isA) body.mode = 'fixed';
        g.cam.follow({ target: body, snap: true, dist: (isA ? 6.5 : 9) * (isA ? k : 1), shoulder: 0, pitch: -0.16, ...(o.cam || {}) });
        if (o.time) stopT = g.countdown(o.time * (g.difficulty ? 1 : 1.5), o.failText && g.difficulty ? () => g.fail(o.failText) : () => { s.late = true; });
        if (obs.length && !g.auto) g.hint(fly ? '{move} to steer' : 'Steer with {move}, jump hurdles with {jump}, hold {sprint} to go faster', 4);
      },
      update: (s, dt, g, i) => {
        const q = quick(g, s); if (q) { place(R.total, 0, 0); s.d = R.total; s.p = 1; passed(s); return q; }
        const boost = (i.down.sprint || (i.y > 0.5 && i.device !== 'touch')) && s.stamina > 0.02;
        s.stamina = clamp(s.stamina + (boost ? -dt / P.rideStaminaSec : dt / P.rideRefillSec));
        s.slow -= dt;
        const top = base * (boost ? P.rideBoostMps / P.rideMps : i.y < -0.5 ? 0.6 : 1) * (s.slow > 0 ? P.rideBumpSlow : 1) * (s.mul || 1);
        s.v = damp(s.v, top, s.slow > 0 ? 6 : 2.2, dt); s.d = Math.min(R.total, s.d + s.v * dt); s.p = s.d / R.total;
        s.xv = damp(s.xv, i.x * P.rideSteerMps * k, 8, dt); s.x = clamp(s.x + s.xv * dt, -W, W);
        if (!i.x && o.centre !== false) s.x = damp(s.x, 0, 0.25, dt);
        if (!fly) { if (i.take('jump') && s.y <= 0) { s.vy = Math.sqrt(2 * 22 * P.rideJumpM); g.sound('jump', { at: isA ? body : undefined }); if (isA) body.play('leap', { dur: 0.8 }); } if (s.y > 0 || s.vy > 0) { s.vy -= 22 * dt; s.y = Math.max(0, s.y + s.vy * dt); if (!s.y) { s.vy = 0; g.sound('land', { vol: 0.5 }); g.fx('land_dust', { pos: body.pos }); } } }
        place(s.d, s.x, s.y); body.speed = s.v; s.boost = boost;
        const lean = -s.xv * 0.012; if (isA) { body.roll = damp(body.roll, lean, 6, dt); body.dir = [Math.sin(body.yaw), 0, Math.cos(body.yaw)]; } else { body.rot[2] = damp(body.rot[2], lean, 6, dt); body.data.steer = i.x; }
        if (g.player.mount && (g.player.pose === 'ride' || g.player.pose === 'ride_gallop')) g.player.pose = s.v > Math.min(base, P.rideMps) * 0.8 ? 'ride_gallop' : 'ride';
        g.cam.yaw = dampAngle(g.cam.yaw, R.yaw(s.d + 4), 5, dt); g.cam.baseFov = (o.cam?.fov || 58) + (boost ? P.camSpeedFovDeg : 0);
        for (const b of obs) {
          if (b.hit || Math.abs(b.d - s.d) > 1.2) continue;
          const touch = b.kind === 'hurdle' ? s.y < 0.7 : Math.abs(b.x - s.x) < b.w / 2 + 0.5 * k;
          if (touch) { b.hit = true; s.bumps++; s.slow = P.rideBumpSec; g.shake(0.5); g.sound('crash', { pos: b.pos, vol: 0.7 }); g.fx(b.fx || 'splinters', { pos: [b.pos[0], b.pos[1] + 0.8, b.pos[2]] }); b.prop?.smash?.({ dir: [Math.sin(body.yaw), 0, Math.cos(body.yaw)] }); o.onBump?.(b, g); }
          else if (b.d < s.d && !b.passed) { b.passed = true; g.score(25, 'dodge'); }
        }
        for (const c of g.pickups) if (!c.got && flatDist(c.pos, body.pos) < 2.2 * k && Math.abs(c.pos[1] - body.pos[1]) < 4) c.pulled = true;
        if (s.d >= R.total - 0.01) s.d = R.total; passed(s);
        const r = call(o.update, s, dt, g); if (r) return r === true ? result(1 - s.bumps * 0.15) : r;
        if (s.d >= R.total - 0.01) return result(1 - s.bumps * 0.15 - (s.late ? 0.3 : 0), { bumps: s.bumps, time: s.t });
      },
      bot: (s, i) => {
        i.press('sprint'); if (s.stamina < 0.1) s.rest = true; if (s.stamina > 0.8) s.rest = false; if (s.rest) i.release('sprint');
        const b = obs.find(b => !b.hit && b.d > s.d - 1 && b.d - s.d < 16); let want = 0;
        if (b?.kind === 'hurdle') { want = s.x; if (b.d - s.d < s.v * 0.35 && s.y <= 0) i.tap('jump'); }
        else if (b) want = b.x > 0 ? Math.max(-W, b.x - b.w - 1.5) : Math.min(W, b.x + b.w + 1.5);
        i.x = clamp((want - s.x) * 0.8, -1, 1);
      },
      end: () => {
        stopT(); self.obstacles = []; body.speed = 0; g.input.release('sprint');
        for (const b of obs) if (b.prop && b.prop.temp) b.prop.remove();
        g.pickups = g.pickups.filter(p => !coins.includes(p));
        if (isA) { body.mode = mode === 'fixed' && !fly ? 'ground' : mode; body.roll = 0; body.grounded = true; } else { body.rot[2] = 0; body.sync(); }
        if (g.player?.pose === 'ride_gallop') g.player.pose = 'ride';
        g.ui.marker = null; if (o.text) g.ui.goal = ''; g.cam.follow({ ...camKeep, blend: 0.6 });
      } });
    function place(d, x, y) { body.pos = lane(d, x); body.pos[1] += y; body.yaw = R.yaw(d); if (body.rot) body.rot[1] = body.yaw; }
  },

  // ------------------------------------------------------------ chase
  // Catch someone running away. { target, path, speed, text, r, onPoint, loop }
  async chase(o) {
    const g = this.g, t = g.actor(o.target), pts = o.path.map(p => [...g.locate(p).pos]), r = o.r || P.chaseCatchM;
    const keep = this.lend(['sprint']), base = o.speed || P.sprintMps * 0.92 * g.body().k * this.speedMul;
    g.goal(o.text || `Catch ${t.name}`, t);
    const s = { t: 0, i: 0, d: 0, done: false, target: t };
    const reach = n => { while (s.i < n) { const j = s.i++; o.onPoint?.(j, g); } };
    const go = () => t.go(pts, { speed: base, direct: o.direct, timeout: 300 }).then(() => { if (s.over) return; reach(pts.length); if (o.loop) { s.i = 0; go(); } else s.done = true; });
    go();
    const start = Math.max(8, flatDist(g.body().pos, t.pos));
    await g.task(dt => {
      s.t += dt; const b = g.body(); s.d = flatDist(b.pos, t.pos);
      if (s.i < pts.length - 1 && flatDist(t.pos, pts[s.i]) < 2.5 * Math.max(1, t.k)) reach(s.i + 1);
      // Stay tantalisingly close: ease off when far ahead, sprint when pressed early on.
      const early = s.i < pts.length * (o.hold ?? 0.5) && s.t < 20;
      if (t.trip) t.trip.speed = base * (s.d > 18 ? 0.5 : s.d > 11 ? 1 - P.chaseRubber : early && s.d < 7 ? 1.25 : 0.9) * (g.difficulty ? 1 : 0.85);
      g.meter(o.label || 'Closing in', s.done ? 1 : 1 - clamp((s.d - r) / (start + 6)));
      call(o.update, s, dt, g);
      if (g.quick && s.t > 1) return true;
      return (s.d < r + b.radius + t.radius && (s.t > (o.minTime ?? 1.5) || s.done)) || (s.done && s.d < Math.max(6, r * 2)) || (g.auto && s.t > 60);
    }, { kind: 'chase', bot: (i, k) => { g.botWalk(t, k); i.down.sprint = true; }, end: () => { s.over = true; g.meter(null); } });
    t.halt(); t.turn(g.player); g.goal(''); keep(); g.sound('success', { vol: 0.6 }); g.score(150, 'chase');
    return result(1 - s.t / 90 + 0.3);
  },

  // ------------------------------------------------------------ escape
  // Outrun pursuers. { to, chasers:[{type,char,at,actor}], speed, text, r, strikes }
  async escape(o) {
    const g = this.g, keep = this.lend(['sprint', 'dodge']), goal = [...g.locate(o.to).pos], b0 = g.body(), far = Math.max(5, flatDist(b0.pos, goal));
    const list = (o.chasers || []).map((c, i) => this.addFighter({ type: 'chaser', ...c, puppet: true }, 200 + i)).filter(Boolean);
    const s = { t: 0, strikes: 0, safe: P.escapeGraceSec, near: 99, chasers: list }, max = o.strikes ?? P.escapeStrikes[g.difficulty], base = o.speed || P.sprintMps * 0.78 * b0.k * this.speedMul;
    for (const c of list) { c.f.route = null; c.driver = (a, dt) => {
      const b = g.body(), d = flatDist(a.pos, b.pos); if (g.cine) { a.speed = 0; return true; }
      // Keep the pressure on without an unfair catch from a standstill.
      const v = s.t < P.escapeGraceSec * 0.6 ? 0 : base * (d > 14 ? 1.5 : d > 8 ? 1.15 : 1) * (s.safe > 0 ? 0.4 : 1) * (g.difficulty === 0 ? 0.8 : 1) * (g.auto ? 0.8 : 1);
      if (v) this.walk(a, b.pos, v, dt); else a.speed = 0; a.settle(dt); return true; }; }
    g.goal(o.text || 'Run!', o.to); if (!g.auto) g.hint('Hold {sprint} to run!', 3);
    g.sound('sting_drama', { vol: 0.5 });
    await g.task(dt => {
      s.t += dt; s.safe -= dt; const b = g.body(); s.near = Math.min(99, ...list.map(c => flatDist(c.pos, b.pos) - c.radius - b.radius));
      g.meter(o.label || 'Get away', 1 - flatDist(b.pos, goal) / far);
      g.post.hurt = Math.max(g.post.hurt * 0.9, s.near < 3 ? 0.25 : 0);
      call(o.update, s, dt, g);
      if (s.near < P.escapeCatchM * 0.5 && s.safe <= 0 && !g.auto) {
        s.strikes++; s.safe = 2.5; g.shake(0.4); g.sound('punch'); g.post.hurt = 0.7;
        if (s.strikes >= max) { const r = lose(g, o, 'Caught!'); if (r) return { value: r }; return false; }
        g.toast(max - s.strikes === 1 ? 'Broke free! One more grab and you are caught.' : 'Broke free!', 2);
        for (const c of list) if (flatDist(c.pos, b.pos) < 4) c.play('stumble');
      }
      return g.near(goal, o.r || 3, 4) ? { value: result(1 - s.strikes * 0.3) } : false;
    }, { kind: 'escape', bot: (i, k) => { g.botWalk(goal, k); i.down.sprint = true; }, end: () => { g.meter(null); g.post.hurt = 0; } }).then(r => (s.r = r));
    for (const c of list) { if (c.f?.def.actor) { c.driver = null; c.speed = 0; c.f = null; c.team = 'none'; c.idle('idle'); } else c.remove(); }
    this.fighters = this.fighters.filter(f => !list.includes(f)); g.goal(''); keep();
    if (s.r.won) { g.score(150, 'escape'); g.sound('success', { vol: 0.6 }); }
    return s.r;
  },

  // ------------------------------------------------------------ sneak
  // Get somewhere unseen. { to | until, watchers:[{actor|char, at, path, range, fov, pause, sweep}], lights:[{path|at, r, speed}], text }
  async sneak(o) {
    const g = this.g, keep = this.lend(['sneak']);
    const ws = (o.watchers || []).map((w, i) => {
      const a = w.actor ? g.actor(w.actor) : g.spawn('watch' + i, w.char || 'guard', w.at);
      if (!w.actor && (w.weapon ?? (a.char === 'guard' ? 'halberd' : null))) a.hold(w.weapon || 'halberd');
      return { ...w, a, i: 0, wait: w.delay || 0, yaw0: a.yaw, range: (w.range || P.sneakRangeM) / (g.difficulty ? 1 : 1.25), fov: w.fov || P.sneakFovRad, alert: 0, moving: false };
    });
    const lights = (o.lights || []).map(l => ({ ...l, pts: (l.path || [l.at]).map(p => [...g.locate(p).pos]), r: l.r || P.searchlightM, t: l.phase || 0, pos: [0, 0, 0] }));
    const s = { t: 0, alarm: 0, peak: 0, seen: false, watchers: ws, lights };
    this.watch = s;
    if (o.text !== '') g.goal(o.text || 'Sneak past unseen', o.to ?? null);
    if (!g.auto) g.hint('{sneak} to creep. Stay out of their sight.', 4);
    const r = await g.task(dt => {
      s.t += dt; const p = g.body(); let seen = 0;
      for (const w of ws) {
        const a = w.a; if (a.gone || w.off) { w.alert = 0; continue; }
        if (w.path?.length && !w.moving && w.alert < 0.5) {
          if ((w.wait -= dt) <= 0) { w.moving = true; a.go(w.path[w.i++ % w.path.length], { speed: w.speed || 1.5 }).then(() => { w.moving = false; w.wait = w.pause ?? 1.5; w.yaw0 = a.yaw; }); }
        } else if (w.sweep && !w.moving) a.yaw = w.yaw0 + Math.sin(s.t * (w.sweepRate || 0.8)) * w.sweep;
        const d = flatDist(a.pos, p.pos), R = w.range * (p.crouch ? P.sneakCrouchMul : 1), off = Math.abs(angle(yawTo(a.pos, p.pos) - a.yaw));
        const hid = o.hidden?.(g) || (o.cover || []).some(c => flatDist(g.locate(wrapped(c) ? c.at : c).pos, p.pos) < ((wrapped(c) && c.r) || 1.5));
        const see = !hid && ((d < R && off < w.fov / 2) || d < P.sneakNearM * (p.crouch ? 0.6 : 1)) && Math.abs(a.pos[1] - p.pos[1]) < 4 && g.world.sees(a.eye, p.chest);
        w.alert = clamp(w.alert + (see ? dt * 3 : -dt));
        if (see) seen = Math.max(seen, 1.4 - d / R);
      }
      for (const l of lights) {
        l.t += dt * (l.speed || 0.25); const n = l.pts.length;
        if (n > 1) { const u = (l.t % (2 * (n - 1))), v = u > n - 1 ? 2 * (n - 1) - u : u, j = Math.min(n - 2, Math.floor(v)); l.pos = mix(l.pts[j], l.pts[j + 1], smooth(v - j)); } else l.pos = l.pts[0];
        l.on = flatDist(l.pos, p.pos) < l.r; if (l.on) seen = Math.max(seen, 1.5);
      }
      if (seen && !s.seen) { g.sound('sting', { vol: 0.35 }); g.emitEvent('spotted'); }
      s.seen = !!seen;
      s.alarm = clamp(s.alarm + (seen && !g.auto ? (dt * P.sneakFillPerSec * seen) / len(g) : -dt * P.sneakDrainPerSec)); s.peak = Math.max(s.peak, s.alarm);
      g.meter(s.seen ? 'Spotted!' : o.label || 'Suspicion', s.alarm, { color: s.seen ? '#ff5a3a' : '#e0a030' });
      call(o.update, s, dt, g);
      if (s.alarm >= 1) { const x = lose(g, o, 'You were spotted!'); if (x) return { value: x }; s.alarm = 0.99; }
      if (g.quick && o.until && s.t > 1.5) return { value: result(1) };
      if (g.auto && o.until && s.t > 60) return { value: result(1) };
      return (o.until ? o.until(g, s) : g.near(o.to, o.r || 1.8)) ? { value: result(1 - s.peak * 0.6) } : false;
    }, { kind: 'sneak', bot: (i, k) => { if (o.bot) o.bot(i, k, g, s); else if (o.to != null) g.botWalk(o.to, k); }, end: () => { g.meter(null); this.watch = null; } });
    for (const w of ws) { if (w.actor) w.a.halt(); else if (!o.keep) w.a.remove(); }
    g.goal(''); if (g.player) g.player.crouch = false; keep();
    if (r.won) g.score(150, 'sneak');
    return r;
  },
  searchlights(o) { return this.sneak({ text: 'Keep out of the searchlights', ...o }); },

  // ------------------------------------------------------------ rhythm
  // { beats | pattern | dur, bpm, every, lanes, labels, moves, text, onBeat(i, hit, g, grade), pass, music }
  rhythm(o) {
    const g = this.g, lanes = o.lanes || ['act', 'jump'], bpm = beatTempo(o.bpm || 110, TEMPO[o.music || g.musicId]), beat = 60 / bpm, every = o.every || 2;
    const n = o.pattern?.length || o.beats || Math.max(4, Math.round((o.dur || 16) / (beat * every)));
    const lead = Math.ceil(P.rhythmLeadSec / beat) * beat + beat;
    // A repeating phrase reads better than noise.
    const phrase = [0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 2, 1, 0, 2, 1, 0];
    const notes = Array.from({ length: n }, (_, i) => { const q = o.pattern?.[i]; const l = q === undefined ? phrase[i % 16] % lanes.length : typeof q === 'number' ? q : q.lane ?? lanes.indexOf(q.a ?? q); return { t: lead + (q?.b ?? i * every) * beat, lane: clamp(l, 0, lanes.length - 1), a: lanes[clamp(l, 0, lanes.length - 1)], done: false }; });
    const good = P.rhythmGoodSec * len(g) * (o.window || 1), perf = P.rhythmPerfectSec * len(g), pass = o.pass ?? (o.failText ? P.rhythmPass[g.difficulty] : 0);
    if (o.music) g.music(o.music, { restart: true, sync: true, level: 0.8 });
    const who = o.actor ? g.actor(o.actor) : g.player;
    return g.minigame({ kind: 'rhythm', stick: false, real: true, buttons: lanes, labels: o.labels, control: o.control, draw: D.rhythm,
      state: { text: o.text || 'Keep the beat', notes, lanes, hits: 0, perfect: 0, streak: 0, best: 0, grade: '', gradeT: 0, lead: P.rhythmLeadSec, beat, flash: lanes.map(() => 0), labels: o.labels },
      update: (s, dt, g, i) => {
        const q = quick(g, s); if (q) return q;
        s.gradeT -= dt; s.flash = s.flash.map(f => Math.max(0, f - dt * 4));
        const judge = (nt, grade) => {
          nt.done = true; nt.grade = grade; const hit = grade !== 'miss', idx = notes.indexOf(nt);
          s.grade = grade; s.gradeT = 0.6;
          if (hit) { s.hits++; s.streak++; s.best = Math.max(s.best, s.streak); if (grade === 'perfect') s.perfect++; s.flash[nt.lane] = 1; g.score(grade === 'perfect' ? 30 : 15, 'beat'); g.sound('prompt_hit', { vol: 0.35, rate: 1 + (nt.lane * 0.12) + Math.min(s.streak, 12) * 0.02 });
            const mv = o.moves?.[nt.lane]; if (mv && who) who.play(Array.isArray(mv) ? mv[idx % mv.length] : mv, { dur: Math.min(0.8, beat * every) }); }
          else { s.streak = 0; g.sound('prompt_miss', { vol: 0.3 }); }
          o.onBeat?.(idx, hit, g, grade);
        };
        for (let l = 0; l < lanes.length; l++) {
          const pressed = i.take(lanes[l]) || (lanes.length === 1 && (i.take('act') || i.take('use') || i.take('jump')));
          if (!pressed) continue;
          const nt = notes.find(n => !n.done && n.lane === l); if (nt && Math.abs(nt.t - s.t) <= good) judge(nt, Math.abs(nt.t - s.t) <= perf ? 'perfect' : 'good'); else s.flash[l] = 0.4;
        }
        for (const nt of notes) { if (nt.t > s.t) break; if (!nt.done && s.t > nt.t + good) judge(nt, 'miss'); }
        call(o.update, s, dt, g);
        if (s.t > notes.at(-1).t + 0.6) { const sc = (s.hits + s.perfect * 0.25) / (n * 1.25); return s.hits / n < pass && !g.auto ? lose(g, o, 'Out of step!', sc) : result(sc, { hits: s.hits, of: n, best: s.best }); }
      },
      bot: (s, i) => { for (const nt of notes) if (!nt.done && s.t >= nt.t - 0.01) { i.tap(nt.a); break; } } });
  },

  // ------------------------------------------------------------ tug
  // { text, label, dur, pull, start, update(v, g), surges }
  tug(o) {
    const g = this.g, pull = (o.pull ?? P.tugPullPerSec) / len(g);
    return g.minigame({ kind: 'tug', stick: false, buttons: ['act'], labels: { act: o.label || 'Pull' }, tap: true, draw: D.tug, control: o.control,
      state: { text: o.text || 'Pull!', label: o.label || 'Pull', v: o.start ?? 0.4, kick: 0, surge: 0, next: 3 },
      update: (s, dt, g, i) => {
        const q = quick(g, s); if (q) { o.update?.(1, g); return q; }
        const mercy = clamp((s.t - (o.mercy ?? P.tugMercySec)) / 6);
        if (o.surges !== false && (s.next -= dt) <= 0) { s.surge = 1; s.next = 3 + g.rand() * 2; g.shake(0.15); }
        s.surge = Math.max(0, s.surge - dt); s.kick = Math.max(0, s.kick - dt * 5);
        if ((i.take('act') || i.take('use')) && s.t - (s.lastP || -1) > 0.08) { s.lastP = s.t; s.v += P.tugPerPress * (o.rate || 1); s.kick = 1; g.sound('cloth', { vol: 0.4, rate: 0.8 + s.v * 0.6 }); }
        if (i.down.act) s.v += dt * P.tugHoldPerSec * (o.rate || 1);
        s.v = clamp(s.v - dt * pull * (1 + s.surge) * (1 - mercy) + dt * 0.25 * mercy);
        o.update?.(s.v, g);
        if (o.dur && s.t > o.dur && !g.auto && g.difficulty) return lose(g, o, 'Overpowered!', s.v);
        if (s.v >= 1) { g.score(100, 'tug'); g.sound('success', { vol: 0.5 }); return result(1 - s.t / 30 + 0.4); }
      },
      bot: (s, i) => { i.press('act'); if (Math.floor(s.t * 5) !== s.b) { s.b = Math.floor(s.t * 5); i.pressed.act = true; } },
      end: () => g.input.release('act') });
  },

  // ------------------------------------------------------------ aim
  // Throw or shoot at things in the world. { targets, need, text, from, kind, label, onHit(i, g), onMiss, time, ammo, respawn, radius }
  aim(o) {
    const g = this.g, self = this, need = o.need || o.targets.length, kind = o.kind || 'food';
    const where = t => { const w = g.locate(wrapped(t) ? t.at : t); return w.actor ? w.actor.chest : w.thing ? [w.pos[0], w.pos[1] + w.thing.size3[1] / 2, w.pos[2]] : [...w.pos]; };
    const T = o.targets.map((t, i) => ({ t, i, hit: false, r: (wrapped(t) && t.r) || 1, back: 0 }));
    const frame = () => g.ui.frame || { w: 720 * g.aspect, h: 720 };
    const scr = p => { const f = frame(); const [x, y, z] = project(g, p, f.w, f.h); return [x / f.w, y / f.h, z]; };
    let stopT = () => {};
    return g.minigame({ kind: 'aim', stick: false, buttons: ['act'], labels: { act: o.label || 'Throw' }, tap: true, draw: D.aim, control: o.control,
      state: { text: o.text || 'Take aim', n: 0, need, cx: 0.5, cy: 0.5, cool: 0, shots: 0, marks: [], lock: null, ammo: o.ammo ?? Infinity, flying: 0, asp: 1.78 },
      init: s => { g.input.pointer = null; if (o.time) stopT = g.countdown(o.time * len(g), () => { s.late = true; }); if (!g.auto) g.hint(g.input.device === 'touch' ? 'Tap a target' : 'Aim and press {act}', 3); },
      update: (s, dt, g, i) => {
        const q = quick(g, s); if (q) { for (const t of T.slice(0, need)) if (!t.hit) { t.hit = true; o.onHit?.(t.i, g); } return q; }
        const f = frame(); s.asp = f.w / f.h; s.cool -= dt;
        for (const t of T) if (t.hit && o.respawn && (t.back -= dt) <= 0) t.hit = false;
        if (!o.respawn && T.every(t => t.hit) && s.n < need) T.forEach(t => (t.hit = false));
        s.marks = T.filter(t => !t.hit).map(t => { const p = where(t.t), [x, y, z] = scr(p); return { t, p, x, y, z, r: (P.aimRadius * len(g) * (o.radius || 1) * t.r) }; }).filter(m => m.z > 0);
        const touch = i.device === 'touch'; let fire = i.take('act') || i.take('use');
        if (touch && i.pointer && fire) { [s.cx, s.cy] = i.pointer; i.pointer = null; }
        else if (!touch) { s.cx = 0.5 + i.aimX / 2; s.cy = 0.5 - i.aimY / 2; }
        let best = null, bd = 1e9; for (const m of s.marks) { const d = Math.hypot((m.x - s.cx) * s.asp, m.y - s.cy) / m.r; if (d < bd) { bd = d; best = m; } }
        s.lock = best && bd < (touch ? 1.6 : 1) ? best : null;
        if (!touch && best && bd < 2 && (i.x || i.y) && !g.auto) { i.aimX += ((best.x - s.cx) * 2) * P.aimAssist * dt * 4; i.aimY -= ((best.y - s.cy) * 2) * P.aimAssist * dt * 4; }
        if (fire && s.cool <= 0 && s.ammo > 0) {
          s.cool = o.cool ?? P.aimCoolSec; s.shots++; s.ammo--; const m = s.lock, src = o.from != null ? g.locate(o.from) : { actor: g.player };
          const from = src.actor ? src.actor.at(0.2, src.actor.height * 0.8, 0.5) : [...src.pos];
          if (src.actor && o.move !== false) src.actor.play(o.move || (kind === 'arrow' ? 'bow_fire' : kind === 'bolt' || kind === 'star' ? 'cast' : 'throw'), { dur: 0.45, upper: true });
          g.sound(kind === 'arrow' ? 'bow_fire' : kind === 'bolt' || kind === 'star' ? 'wand' : 'whoosh', { vol: 0.6 });
          let to;
          if (m) to = m.p; else { const c = g.cam, fw = c.forward, rt = norm([-fw[2], 0, fw[0]]), up = [rt[1] * fw[2] - rt[2] * fw[1], rt[2] * fw[0] - rt[0] * fw[2], rt[0] * fw[1] - rt[1] * fw[0]], h = Math.tan((c.fov * Math.PI) / 360) * 15; to = along(along(along(c.pos, fw, 15), rt, (s.cx - 0.5) * 2 * h * s.asp), up, (0.5 - s.cy) * 2 * h); }
          const fl = o.flight ?? P.aimFlightSec, sh = self.shoot(from, to, { kind, speed: Math.max(5, dist(from, to) / fl), arc: o.arc ?? (/arrow|bolt|star/.test(kind) ? 0 : 1.2), hostile: false, harmless: true, ghost: true, life: fl, color: o.color });
          if (m) { m.t.hit = true; m.t.back = o.respawn || 0; s.flying++; }
          g.after(fl, () => { if (m) { s.flying--; s.n++; g.score(50, 'aim'); g.fx(o.fx || 'hit', { pos: where(m.t.t) }); g.sound(o.sound || 'prompt_hit', { vol: 0.6, rate: 1 + s.n * 0.05 }); o.onHit?.(m.t.i, g); } else o.onMiss?.(g, to); });
        }
        call(o.update, s, dt, g);
        const acc = s.shots ? s.n / s.shots : 1;
        if (s.n >= need) return result(acc, { hits: s.n });
        if (!s.flying && (s.late || s.ammo <= 0)) { if (o.failText || o.noFail || o.onFail) { if (g.difficulty || o.noFail) return lose(g, o, 'Missed!', s.n / need); } if (s.late) return result(s.n / need, { hits: s.n }); s.ammo = o.ammo; g.toast('Have a few more!', 1.5); }
      },
      bot: (s, i) => { const m = s.marks[0]; if (!m) { if (s.t > 3 && !s.flying) { const t = T.find(t => !t.hit); if (t) { t.hit = true; s.n++; o.onHit?.(t.i, g); } } return; } i.device = 'keys'; i.aimX = (m.x - 0.5) * 2; i.aimY = (0.5 - m.y) * 2; if (s.cool <= 0) i.tap('act'); },
      end: () => stopT() });
  },

  // ------------------------------------------------------------ balance
  // { dur, text, label, update(offset, progress, g), drift, band }
  balance(o) {
    const g = this.g, dur = o.dur || 8, band = (o.band || P.balanceBand) * len(g), ph = g.rand() * 10;
    return g.minigame({ kind: 'balance', draw: D.balance, control: o.control, state: { text: o.text || 'Keep steady', label: o.label || 'Balance', v: 0, vel: 0, p: 0, band, out: 0, ok: true },
      update: (s, dt, g, i) => {
        const q = quick(g, s); if (q) { o.update?.(0, 1, g); return q; }
        const dr = (o.drift || 1) * P.balanceDrift * (0.6 + 0.6 * s.p) / len(g), push = (Math.sin(s.t * 1.3 + ph) + 0.6 * Math.sin(s.t * 2.9 + ph * 2)) * dr + s.v * 0.5;
        s.vel = damp(s.vel, push * 1.6 + i.x * P.balanceSteer, 6, dt); s.v = clamp(s.v + s.vel * dt, -1, 1);
        const ok = Math.abs(s.v) < band * 2; if (ok !== s.ok && !ok) g.sound('prompt_miss', { vol: 0.3 }); s.ok = ok;
        if (ok) s.p += dt / dur; else { s.out += dt; s.p = Math.max(0, s.p - (dt / dur) * 0.3); }
        if (s.t > dur * 3) s.p += dt / dur;
        o.update?.(s.v / 2, clamp(s.p), g);
        if (s.p >= 1) { g.score(100, 'balance'); g.sound('success', { vol: 0.5 }); return result(1 - s.out / dur); }
      },
      bot: (s, i) => { i.x = clamp(-s.v * 5 - s.vel, -1, 1); } });
  },

  // ------------------------------------------------------------ keepaway
  // Pass something between friends, away from a grabber. { friends, grabber, item, passes, text, label, onAim(i, from, to, g), onPass(i, from, to, g) }
  async keepaway(o) {
    const g = this.g, fr = o.friends.map(f => g.actor(f)).filter(Boolean), n = o.passes || 5, grab = o.grabber ? g.actor(o.grabber) : null, item = o.item || 'wand';
    let cur = o.holder ? g.actor(o.holder) : g.player, prev = null, clean = 0, i = 0, tries = 0;
    cur.hold(item); if (o.text) g.goal(o.text);
    // Watch the whole ring from above unless the scene framed it already.
    const own = g.cam.mode === 'follow' && o.cam !== false, camKeep = { ...g.cam.opts }, ctl = g.control;
    if (own) {
      const all = [...new Set([...fr, cur])], c = [0, 1, 2].map(i => all.reduce((a, f) => a + f.pos[i], 0) / all.length), R = Math.max(4, ...all.map(f => flatDist(f.pos, c)));
      const y = g.cam.yaw, back = R * 1.5 + 4; let pos = [c[0] - Math.sin(y) * back, c[1] + R * 0.8 + 3, c[2] - Math.cos(y) * back];
      const from = [c[0], c[1] + 1.5, c[2]], d = sub(pos, from), l = Math.hypot(...d), hit = g.world.ray(from, d.map(v => v / l), l, 'cam'); if (hit) pos = along(from, d.map(v => v / l), Math.max(2, hit.t - 0.4));
      g.cam.shot({ pos, look: [c[0], c[1] + 1, c[2]], fov: 55, blend: 0.6, blur: 0 }); g.setControl('none');
    }
    while (i < n) {
      g.counter(o.label2 || 'Passes', i, n);
      const opts = fr.filter(f => f !== cur && f !== prev); const nx = (opts.length ? opts : fr.filter(f => f !== cur))[i % Math.max(1, opts.length || 1)] || fr[0];
      if (grab) { grab.lookAt(cur); const to = mix(grab.pos, cur.pos, 0.6); grab.go(to, { speed: 4 }); }
      cur.turn(nx); nx.turn(cur); nx.play('beckon'); g.ui.marker = { target: nx }; o.onAim?.(i, cur, nx, g);
      const r = g.quick ? 'good' : await g.timing({ action: 'act', label: o.label || `Pass to ${nx.name}!`, window: (o.window || P.keepawayWindowSec), retry: false });
      tries++;
      if (r === 'miss' && tries < n * 3) {
        // Fumbled: a scramble, and the same friend tries again.
        cur.play('stumble'); g.fx('stars', { actor: cur, dur: 1 }); if (grab) grab.play('reach'); o.onFumble?.(i, cur, g); await g.wait(0.6); continue;
      }
      if (r !== 'miss') clean++;
      cur.hold(null); cur.play('throw', { dur: 0.5 }); g.sound('whoosh', { at: cur });
      const fl = g.quick ? 0.05 : clamp(flatDist(cur.pos, nx.pos) / 14, 0.3, 0.8);
      this.toss = { from: cur.chest, to: nx, t: 0, dur: fl, item }; g.fx('sparkle', { pos: cur.chest, to: nx.chest });
      await g.tween(fl, u => { if (this.toss) this.toss.t = u; }, 'linear'); this.toss = null;
      nx.hold(item); nx.play('take', { dur: 0.4 }); g.sound('pickup', { at: nx, rate: 1 + i * 0.06 });
      if (grab) { grab.halt(); grab.play('startle'); }
      o.onPass?.(i, cur, nx, g); prev = cur; cur = nx; i++;
      await g.wait(g.quick ? 0.05 : 0.35);
    }
    g.counter(null); g.ui.marker = null; if (o.text) g.goal('');
    if (grab) { grab.halt(); grab.lookAt(null); }
    if (own) { g.setControl(ctl); g.cam.follow({ ...camKeep, blend: 0.6 }); }
    return result(clean / n, { holder: cur });
  },

  // ------------------------------------------------------------ collect
  async collect(o) {
    const g = this.g, need = o.need || o.points.length; let n = 0, late = false;
    const s = { t: 0, n: 0, need };
    g.coins(o.points, { kind: o.kind || 'star', lift: o.lift, onGet: (g, p) => { n++; s.n = n; g.counter(o.label || 'Collected', Math.min(n, need), need); o.onGet?.(n, g, p); } });
    const mine = g.pickups.slice(-o.points.length);
    g.goal(o.text || 'Collect them all'); g.counter(o.label || 'Collected', 0, need);
    const stop = o.time ? g.countdown(o.time * (g.difficulty ? 1 : 1.5), () => { late = true; }) : () => {};
    const nextP = () => { let b = null, bd = 1e9; const p = g.body().pos; for (const c of mine) if (!c.got) { const d = dist(c.pos, p); if (d < bd) { bd = d; b = c; } } return b; };
    await g.task(dt => { s.t += dt; const c = nextP(); g.ui.marker = c && o.marker !== false ? { target: c.pos } : null; call(o.update, s, dt, g); return n >= need || late; },
      { kind: 'collect', bot: (i, t) => { const c = nextP(); if (!c) return; g.botWalk(c.pos, t); if (t.stuck > 2 || (g.quick && t.t > 1) || t.t > 60 || (flatDist(c.pos, g.body().pos) < 1.5 && (t.near = (t.near || 0) + g.rdt) > 1)) { c.pulled = true; t.stuck = 0; t.near = 0; } } });
    stop(); g.pickups = g.pickups.filter(p => !mine.includes(p)); g.counter(null); g.goal('');
    if (n < need && (o.failText || o.noFail || o.onFail) && (g.difficulty || o.noFail)) return lose(g, o, 'Out of time!', n / need) || new Promise(() => {});
    g.sound('success', { vol: 0.6 }); return result(n / need, { got: n });
  },

  // ------------------------------------------------------------ dodge
  // Avoid hazards. { dur, area:[x,z,r], kind, fx, text, rate, r, warn, lives, from, onHit, onLand }
  dodge(o) {
    const g = this.g, b0 = g.body(), k = Math.max(0.5, b0.k), dur = o.dur || 12, R = (o.r || P.dodgeRadiusM) * (o.r ? 1 : k), warn = (o.warn || P.dodgeWarnSec) * len(g);
    const lives = o.lives ?? P.dodgeLives[g.difficulty], s = { t: 0, hp: lives, lives, hits: 0, next: 0.8, n: 0 };
    const fx = o.fx || { fireball: 'explosion', rock: 'debris', milk: 'milk_splash', magic: 'magic_burst', pie: 'food_splat' }[o.kind] || 'explosion';
    const snd = o.sound || { rock: 'impact_stone', milk: 'splash_big', magic: 'zap', pie: 'splat' }[o.kind] || 'explosion';
    this.hazards = []; g.goal(o.text || 'Look out!');
    const add = (p, delay = 0) => { const h = { pos: [p[0], groundAt(g, p), p[2]], t: -delay, dur: warn, r: R, kind: o.kind || 'fireball', from: o.from ? [...g.locate(o.from).pos] : null, color: o.color }; this.hazards.push(h); };
    s.add = add;
    return g.task(dt => {
      s.t += dt; const b = g.body(); g.meter(o.label || 'Hold on', s.t / dur);
      if (lives < 20) g.counter('Lives', Math.max(0, s.hp), lives);
      if ((s.next -= dt) <= 0 && s.t < dur - warn) {
        s.next = (o.rate || P.dodgeGapSec) * len(g) * lerp(1.1, 0.75, s.t / dur); s.n++;
        add(along(b.pos, b.dir, Math.min(b.speed, 6) * 0.4));
        const extra = o.extra ?? (s.t > dur / 2 ? 1 : 0);
        for (let e = 0; e < extra; e++) { const c = o.area ? [o.area[0], b.pos[1], o.area[1]] : b.pos, an = g.rand() * 6.28, rr = o.area ? g.rand() * o.area[2] : 3 + g.rand() * 4; add([c[0] + Math.sin(an) * rr * (o.area ? 1 : k), c[1], c[2] + Math.cos(an) * rr * (o.area ? 1 : k)], 0.15 * (e + 1)); }
        g.sound(o.warnSound || 'slide_whistle', { vol: 0.25 });
      }
      for (const h of this.hazards) {
        h.t += dt; if (h.t < h.dur || h.done) continue; h.done = true;
        g.fx(fx, { pos: h.pos, scale: 0.8 * k, radius: h.r, color: o.color }); g.sound(snd, { pos: h.pos, vol: 0.6 }); g.shake(0.2); o.onLand?.(h.pos, g);
        if (flatDist(h.pos, b.pos) < h.r + b.radius * 0.5 && !g.auto && !(g.player.f?.inv > 0)) {
          s.hp--; s.hits++; g.post.hurt = 0.7; g.postGoal.hurt = 0; g.shake(0.5); g.sound('hurt', { at: g.player }); if (!g.player.mount) g.player.play('hit_heavy', { dur: 0.5 }); if (g.player.f) g.player.f.inv = 0.8; o.onHit?.(s.hits, g);
          if (s.hp <= 0) { const r = lose(g, o, 'Flattened!'); if (r) return { value: r }; }
        }
      }
      this.hazards = this.hazards.filter(h => !h.done);
      call(o.update, s, dt, g);
      return s.t >= (g.quick ? 1 : dur) ? { value: result(1 - s.hits * 0.25, { hits: s.hits }) } : false;
    }, { kind: 'dodge', bot: () => {
      const b = g.body(); let x = 0, z = 0;
      for (const h of this.hazards) { const d = flatDist(h.pos, b.pos); if (d < h.r * 1.8) { const w = 1 / Math.max(0.3, d); x += ((b.pos[0] - h.pos[0]) || 0.7) * w; z += ((b.pos[2] - h.pos[2]) || 0.3) * w; } }
      const c = o.area ? [o.area[0], 0, o.area[1]] : (s.home ||= [...b.pos]); if (flatDist(c, b.pos) > (o.area ? o.area[2] : 8 * k)) { x += (c[0] - b.pos[0]) * 0.2; z += (c[2] - b.pos[2]) * 0.2; }
      const l = Math.hypot(x, z); if (l > 0) g.steerTo(x / l, z / l);
    }, end: () => { this.hazards = []; g.meter(null); g.counter(null); g.goal(''); } });
  },

  // ------------------------------------------------------------ carry
  // Fetch things and bring them somewhere. { items:[{at, prop, model, look, label}], to, text, need, onPick(i,g), onDrop(i,g) }
  async carry(o) {
    const g = this.g, items = o.items.map((it, i) => ({ ...(Array.isArray(it) || typeof it === 'string' ? { at: it } : it), i })), need = o.need || items.length;
    const to = o.to; let n = 0;
    for (const it of items) { it.pos = [...g.locate(it.at ?? it.prop).pos]; it.thing = it.prop ? g.thing(it.prop) : it.model ? g.addProp('carry' + it.i, { model: it.model, pos: it.pos, size: it.size }) : null; }
    this.parcels = items.filter(it => !it.thing).map(it => (it.parcel = { pos: it.pos, look: it.look || o.look || 'sack' }));
    const left = [...items];
    try {
      while (n < need && left.length) {
        g.counter(o.label || 'Delivered', n, need);
        const key = await g.useAny(Object.fromEntries(left.map(it => [it.i, { at: it.pos, label: it.label || o.pickLabel || 'Pick up' }])), { text: o.text || 'Fetch the goods', r: o.r });
        const it = items[key]; left.splice(left.indexOf(it), 1);
        const p = g.player; p.play('pickup', { dur: 0.5 }); g.sound('pickup'); this.carrying = true; const pose = p.pose; if (p.rig === 'biped') p.idle('carry');
        if (it.held) p.hold(it.held);
        const load = it.parcel;
        const stop = g.every(() => { const at = p.at(0, p.height * 0.5, p.radius + 0.25 * p.k); if (it.thing) { it.thing.pos = at; it.thing.rot[1] = it.thing.yaw = p.yaw; } else if (load) load.pos = at; });
        o.onPick?.(+key, g);
        const dest = it.to ?? to;
        await g.use(dest, o.dropLabel || 'Put down', { text: o.dropText || 'Bring it over', r: o.r });
        stop(); this.carrying = false; p.idle(pose); p.play('put_down', { dur: 0.5 }); if (it.held) p.hold(null);
        const dp = g.locate(dest).pos, spot = [dp[0] + ((n % 3) - 1) * 0.7, dp[1], dp[2] + Math.floor(n / 3) * 0.7];
        if (it.thing) it.thing.set({ pos: spot }); else if (o.stack === false) this.parcels = this.parcels.filter(q => q !== it.parcel); else it.parcel.pos = spot;
        g.sound('thud', { vol: 0.5 }); g.score(50, 'carry'); n++; o.onDrop?.(+key, g);
      }
    } finally { this.carrying = false; }
    g.counter(null); if (!o.keep) this.parcels = [];
    return result(1);
  },

  // ------------------------------------------------------------ crank
  // Wind something round: stir, winch, haul. { turns, text, label, update(p, angle, g), actor, pose }
  crank(o) {
    const g = this.g, per = (o.turns ? 1 / o.turns : P.crankPerTurn) * (g.difficulty ? 1 : 1.3), who = o.actor ? g.actor(o.actor) : g.player, pose = who?.pose;
    return g.minigame({ kind: 'crank', buttons: ['act'], labels: { act: o.label || 'Turn' }, tap: true, draw: D.crank, state: { text: o.text || 'Keep turning', label: o.label || 'Turn', p: 0, a: 0, spin: 0, last: null, tick: 0 },
      init: () => { if (who && o.pose !== false) who.idle(o.pose || 'stir'); },
      update: (s, dt, g, i) => {
        const q = quick(g, s); if (q) { o.update?.(1, 0, g); return q; }
        let turn = 0; const m = Math.hypot(i.x, i.y);
        if (m > 0.5) { const an = Math.atan2(i.y, i.x); if (s.last !== null) turn += Math.min(1.8, Math.abs(angle(an - s.last))); s.last = an; }
        if (i.take('act') || i.take('use')) s.spin += 1.6;
        if (i.down.act) turn += dt * 5;
        const e = Math.min(s.spin, dt * 14); s.spin -= e; turn += e;
        s.a += turn; s.p = clamp(s.p + (turn / 6.283) * per - (o.slip || 0) * dt);
        if (s.t > 25) s.p = clamp(s.p + dt * 0.2);
        if (Math.floor(s.a / 1.57) !== s.tick) { s.tick = Math.floor(s.a / 1.57); g.sound(o.sound || 'click', { vol: 0.4, rate: 0.9 + s.p * 0.4 }); }
        o.update?.(s.p, s.a, g);
        if (s.p >= 1) { g.score(100, 'crank'); g.sound('success', { vol: 0.5 }); return result(1 - s.t / 30 + 0.4); }
      },
      bot: (s, i) => { i.x = Math.cos(s.t * 9); i.y = Math.sin(s.t * 9); },
      end: () => { if (who && o.pose !== false) who.idle(pose); } });
  },

  // ------------------------------------------------------------ mix
  // Add ingredients in the right measure. { steps:[{label, color, at, sound}], text, onStep(i, grade, g), update(v, i, g) }
  mix(o) {
    const g = this.g, steps = (o.steps || ['Flour', 'Sugar', 'Spice']).map((s, i) => ({ ...(typeof s === 'string' ? { label: s } : s), i }));
    steps.forEach((s, i) => { s.at ??= [0.62, 0.45, 0.75, 0.55, 0.68][i % 5]; s.color ??= ['#f4e6c0', '#ff9ad5', '#e0803a', '#8ad06a', '#8ab8ff'][i % 5]; });
    const band = P.mixWindow * len(g);
    return g.minigame({ kind: 'mix', stick: false, buttons: ['act'], labels: { act: o.label || 'Pour' }, tap: true, draw: D.mix, state: { text: o.text || 'Just the right amount', steps, i: 0, v: 0, dir: 1, band, pts: 0, wait: 0, grade: '', pouring: false },
      update: (s, dt, g, i) => {
        const q = quick(g, s); if (q) { steps.forEach((st, k) => k >= s.i && o.onStep?.(k, 'perfect', g)); return q; }
        if (s.wait > 0) { s.wait -= dt; if (s.wait <= 0) { s.i++; s.v = 0; s.dir = 1; s.grade = ''; if (s.i >= steps.length) { g.sound('success', { vol: 0.5 }); return result(s.pts / steps.length); } } return; }
        const st = steps[s.i]; s.v += s.dir * dt * (o.speed || 0.75) * (1 + s.i * 0.08) / (g.difficulty ? 1 : 1.3);
        if (s.v > 1) { s.v = 1; s.dir = -1; } if (s.v < 0) { s.v = 0; s.dir = 1; }
        o.update?.(s.v, s.i, g);
        if ((i.take('act') || i.take('use')) && s.t > 0.2) {
          const e = Math.abs(s.v - st.at), grade = e < band * 0.4 ? 'perfect' : e < band ? 'good' : 'miss';
          s.grade = grade; s.wait = 0.7; s.pts += grade === 'perfect' ? 1 : grade === 'good' ? 0.7 : 0.3;
          g.sound(st.sound || 'pour', { vol: 0.6 }); g.sound(grade === 'miss' ? 'boing' : 'prompt_hit', { vol: 0.5 }); g.score(grade === 'perfect' ? 60 : 30, 'mix');
          if (grade === 'perfect') g.stats.perfect++;
          o.onStep?.(s.i, grade, g);
        }
      },
      bot: (s, i) => { const st = steps[s.i]; if (st && s.wait <= 0 && Math.abs(s.v - st.at) < 0.03) i.tap('act'); } });
  },
};
