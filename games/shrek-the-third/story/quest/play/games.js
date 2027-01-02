// Mechanics written for the quest chapters. Each returns {won, score} like the shared minigames and
// never blocks the story. Drawing lives in draw.js.
import { clamp, lerp, damp, dist2, local, yawTo, wrap } from '../../../core/math.js';
import { project } from '../../../core/layout.js';
import { TUNE as T } from './tune.js';
import { DRAW } from './draw.js';

const ease = g => T.ease[g.difficulty] ?? 1;
const pressed = i => { let h = false; for (const a of ['attack', 'use', 'jump']) if (i.consume(a)) h = true; return h; };
const held = i => !!(i.down.attack || i.down.use || i.down.jump);
const flash = (s, ok, word = '') => { s.flash = 1; s.ok = ok; s.word = word; };
const mercy = s => (T.on.mercy && s.miss >= T.mercyAfterMisses ? 1 + T.mercyWidenFrac * Math.min(3, s.miss - T.mercyAfterMisses + 1) : 1);

// Common wrapper. def.update returns a score (number) or result object when finished.
export function activity(g, kind, o, def) {
  if (o.text) g.objective(o.text);
  const hint = o.hint ?? def.hint; if (hint && !g.auto) g.hint(hint, 6);
  return g.activity({
    kind: 'q-' + kind, control: def.control ?? 'none', touch: def.touch ?? ['attack'], labels: def.labels || { attack: o.label || 'Go' }, tap: def.tap, pointer: def.pointer, real: def.real,
    state: { flash: 0, ok: true, word: '', miss: 0, hits: 0, label: o.label || '', draw: DRAW[def.draw || kind] || DRAW.word, ...def.state },
    init: def.init, bot: def.bot, end: def.end,
    update(s, dt, g2, i) { s.flash = Math.max(0, s.flash - g.rdt * 1.8); const r = def.update(s, dt, i); o.onTick?.(g, s, dt); return r; },
  }).then(r => {
    const res = typeof r === 'number' ? { score: r } : r === true ? { score: 1 } : r; let score = clamp(res.score ?? 1); if (g.quick && g.auto) score = Math.max(score, 0.8);
    if (o.text) g.objective(''); g.meter(null); g.counter(null); g.ui.timer = null; g.ui.markers = []; if (hint && g.ui.hint === hint) g.hint('');
    g.score(Math.round(score * 250), 'game'); if (score > 0.9) g.stats.perfect++;
    if (!o.quiet) { g.sfx(score > 0.9 ? 'tada' : 'success', { vol: 0.6 }); if (score > 0.65) g.toast(score > 0.9 ? 'Perfect!' : 'Nicely done!', 1.6); }
    return { ...res, score, won: score >= (o.pass ?? 0.4) };
  });
}
const step = (g, o, s, ok, word) => { if (ok) s.hits++; else s.miss++; flash(s, ok, word ?? (ok ? o.good || 'Nice!' : o.bad || 'Oops!')); g.sfx(ok ? o.sfx || 'prompt_hit' : 'prompt_miss', { vol: 0.7, rate: ok ? 1 + s.hits * 0.05 : 1 }); o.onStep?.(g, ok ? s.hits - 1 : s.miss - 1, ok, s); };

// ------------------------------------------------------------------ stop the sweeping marker inside the zone
// {rounds, speed, zone, label, perfect}
export function timing(g, o = {}) {
  const n = g.quick ? 1 : o.rounds || 3, place = s => { s.c = g.rand.range(0.3, 0.75); };
  return activity(g, 'timing', o, {
    tap: true, real: true, hint: 'Press {attack} when the marker is in the green',
    state: { v: 0, dir: 1, c: 0.6, half: 0.1, n, cool: 0.4, pts: 0 },
    init: place,
    update(s, dt, i) {
      s.half = (o.zone || T.sweepZoneFrac) * ease(g) * mercy(s) / 2 * (1 - s.hits * 0.08);
      if ((s.cool -= dt) > 0) { pressed(i); return; }
      s.v += s.dir * (o.speed || T.sweepPerSec) * (1 + s.hits * 0.12) * dt; if (s.v > 1) { s.v = 1; s.dir = -1; } if (s.v < 0) { s.v = 0; s.dir = 1; }
      if (pressed(i)) {
        const d = Math.abs(s.v - s.c), ok = d <= s.half, pf = d <= s.half * T.sweepPerfectFrac + 0.01;
        if (ok) { s.pts += pf ? 1 : 0.8; s.cool = T.sweepCoolSec; g.player?.boing(0.3); } else { s.cool = T.sweepCoolSec; g.shake(0.15); }
        step(g, o, s, ok, ok ? (pf ? 'Perfect!' : o.good || 'Good!') : undefined);
        if (ok) place(s);
        if (s.hits >= n) return clamp(s.pts / n - s.miss * 0.08 + 0.1, 0.4, 1);
      }
    },
    bot(s, i) { if (s.cool <= 0 && Math.abs(s.v - s.c) < s.half * 0.4) i.tap('attack'); },
  });
}

// ------------------------------------------------------------------ hold to build power, release in the zone
export function charge(g, o = {}) {
  const n = g.quick ? 1 : o.rounds || 1;
  return activity(g, 'charge', o, {
    tap: true, real: true, hint: 'Hold {attack} to build up, let go in the green',
    state: { v: 0, lo: 0.7, hi: 0.9, n, on: false, cool: 0.3, over: 0, pts: 0 },
    update(s, dt, i) {
      const z = (o.zone || T.chargeZoneFrac) * ease(g) * mercy(s); s.hi = 0.94; s.lo = s.hi - Math.min(0.6, z);
      if ((s.cool -= dt) > 0) { s.v = damp(s.v, 0, 10, dt); return; }
      const h = held(i);
      if (h) { if (!s.on) { s.on = true; g.sfx('charge', { vol: 0.5 }); o.onStart?.(g); } s.v = Math.min(1, s.v + dt / (o.fill || T.chargeFillSec)); if (s.v >= 1) s.over += dt; }
      if (s.on && (!h || s.over > T.chargeOverSec)) {
        s.on = false; s.over = 0; const ok = s.v >= s.lo && s.v <= s.hi + 0.001;
        if (!ok && s.v < 0.15) return; // a stray tap
        s.cool = 0.5; if (ok) s.pts++;
        step(g, o, s, ok, ok ? o.good || 'Heave!' : s.v < s.lo ? 'Too weak!' : 'Too much!');
        if (s.hits >= n) return clamp(1 - s.miss * 0.15, 0.5, 1);
      }
    },
    bot(s, i) { if (s.cool > 0) return i.release('attack'); if (s.v < (s.lo + s.hi) / 2) i.press('attack'); else i.release('attack'); },
    end() { g.input.release('attack'); },
  });
}

// ------------------------------------------------------------------ keep the cursor on a drifting wisp
// {path(t)->[x,y] in -1..1, fill, world(x,y)->pos}  s.x,s.y cursor; s.tx,s.ty target; s.v progress
export function trace(g, o = {}) {
  const fill = g.dur(o.fill || T.traceFillSec, 0.6), ph = g.rand() * 6, sp = o.speed || 0.7;
  const path = o.path || (t => [Math.sin(t * sp + ph) * 0.55, Math.sin(t * sp * 1.7 + ph * 2) * 0.35]);
  return activity(g, 'trace', o, {
    pointer: true, touch: [], real: true, hint: o.hint || 'Follow the glow with {move} or by dragging',
    state: { x: 0, y: 0, tx: 0, ty: 0, v: 0, inside: false, r: T.traceRadius, trail: [], col: o.col, k: 0 },
    update(s, dt, i) {
      [s.tx, s.ty] = path(s.t).map(v => clamp(v, -0.85, 0.85)); s.r = (o.r || T.traceRadius) * ease(g) * (i.device === 'touch' ? 1.3 : 1) * (1 + Math.max(0, s.t - fill * 3) * 0.08);
      if (i.pointing || g.auto) { s.x = damp(s.x, i.ax, 18, dt); s.y = damp(s.y, i.ay, 18, dt); }
      else { s.x = clamp(s.x + i.mx * T.traceStickK * dt + i.lookX * 2, -1, 1); s.y = clamp(s.y + i.my * T.traceStickK * dt - i.lookY * 2, -1, 1); i.ax = s.x; i.ay = s.y; }
      const d = Math.hypot((s.x - s.tx) * 0.5 * g.aspect, (s.y - s.ty) * 0.5);
      if (T.on.assist && !i.pointing && !g.auto && d < s.r * 2 && (i.assist || g.difficulty === 0)) { s.x = damp(s.x, s.tx, T.traceAssistK, dt); s.y = damp(s.y, s.ty, T.traceAssistK, dt); }
      s.inside = d < s.r;
      s.v = clamp(s.v + (s.inside ? dt / fill : -dt * T.traceDrainPerSec * (s.v > 0.05 ? 0.5 : 0)));
      if (!s.inside) s.out = (s.out || 0) + dt;
      s.trail.push([s.x, s.y]); if (s.trail.length > 18) s.trail.shift();
      const k = Math.floor(s.v * 5); if (k > s.k) { s.k = k; g.sfx('note_' + 'abcd'[k % 4], { vol: 0.5 }); o.onStep?.(g, k - 1, true, s); }
      if (s.v >= 1) return clamp(1.1 - (s.out || 0) / (fill * 2), 0.5, 1);
    },
    bot(s, i) { i.ax = damp(i.ax, s.tx, 8, g.rdt); i.ay = damp(i.ay, s.ty, 8, g.rdt); },
  });
}
// Map a -1..1 cursor onto a plane facing the camera through `center`.
export function cursorToWorld(g, x, y, center) {
  const f = g.cam.forward, rl = Math.hypot(f[0], f[2]) || 1, r = [-f[2] / rl, 0, f[0] / rl], u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const d = Math.hypot(center[0] - g.cam.pos[0], center[1] - g.cam.pos[1], center[2] - g.cam.pos[2]), fov = g.aspect < 1.2 ? Math.min(100, g.cam.fov * (1 + (1.2 - g.aspect) * 0.7)) : g.cam.fov, k = Math.tan(fov * Math.PI / 360) * d;
  return [0, 1, 2].map(j => g.cam.pos[j] + f[j] * d + r[j] * x * k * g.aspect + u[j] * y * k);
}
export const worldToCursor = (g, p) => { const [x, y] = project(g, p, g.aspect * 1000, 1000); return [x / (g.aspect * 1000) * 2 - 1, 1 - y / 500]; };

// ------------------------------------------------------------------ hush whoever pipes up
// {who:[actors], cues:[{i, say, act(g)}], window}
export function hushGame(g, o) {
  const acts = ['attack', 'jump', 'heavy'].slice(0, o.who.length), cues = g.quick ? o.cues.slice(0, 2) : o.cues;
  const labels = Object.fromEntries(acts.map((a, k) => [a, o.names?.[k] || g.actor(o.who[k]).name.split(' ')[0]]));
  return activity(g, 'hush', o, {
    touch: acts, labels, real: true, hint: o.hint || 'Stop whoever is about to blab: ' + acts.map(a => `{${a}}`).join(' or '),
    state: { k: -1, live: -1, left: 0, win: 1, gap: 0.8, acts, names: acts.map(a => labels[a]), who: o.who.map(w => g.actor(w)), n: cues.length, verb: o.label || 'Hush' },
    update(s, dt, i) {
      const hit = acts.findIndex(a => i.consume(a) || (a === 'attack' && i.consume('use')));
      if (s.live < 0) {
        if (s.talking || (g.line && !g.quick && s.k >= 0 && cues[s.k].wait !== false)) return;
        if ((s.gap -= dt) > 0) return;
        if (++s.k >= cues.length) return clamp(1 - s.miss / cues.length, 0.4, 1);
        const c = cues[s.k]; s.live = c.i; s.win = s.left = (c.window || o.window || T.hushWindowSec) * ease(g) * mercy(s);
        g.sfx('gasp', { vol: 0.5 }); const a = s.who[c.i]; a.anim(c.anim || 'gasp'); g.fx('idea', { pos: a.top, actor: a }); c.start?.(g, a);
        if (c.say) { g.say(c.say, { wait: false }); s.win = s.left = Math.max(s.win, g.quick ? 0 : g.lineDur(g.lineDef(c.say))); }
        return;
      }
      s.left -= dt; const c = cues[s.k], a = s.who[c.i];
      if (hit === s.live || s.left <= 0) {
        const ok = hit === s.live; s.live = -1; s.gap = o.gap ?? T.hushGapSec;
        if (ok) { a.anim('recoil'); g.player?.turn(a); g.player?.anim(o.anim || 'shush'); } else a.anim('shrug');
        step(g, o, s, ok, ok ? o.good || 'Shushed!' : o.bad || 'Too late!');
        c.end?.(g, ok, a);
        if (c.after) { s.talking = true; g.bg(async () => { while (g.line) await g.wait(0.1); for (const id of [].concat(c.after)) await g.say(id, { gap: 0.15 }); s.talking = false; }); }
      } else if (hit >= 0) { s.left -= 0.4; flash(s, false, 'Wrong one!'); g.sfx('prompt_miss', { vol: 0.4 }); }
    },
    bot(s, i) { if (s.live >= 0 && s.left < s.win * 0.6) i.tap(acts[s.live]); },
  });
}

// ------------------------------------------------------------------ walk somewhere while a load wriggles
// The load pulls the hero sideways; steer against it. {goal, r, text, pull}
export function carry(g, o) {
  const p = g.player, prev = { ...g.heroOpts }, goal = [...g.where(o.goal).pos], d0 = dist2(p.pos, goal) || 1;
  g.kit(g.play.kitName, { speed: (prev.speed || 1) * T.carrySpeedMul, noJump: true, noFight: true, base: o.base || prev.base });
  g.objective(o.text, o.goal);
  return activity(g, 'carry', { ...o, text: undefined }, {
    control: 'walk', touch: ['attack'], labels: { attack: o.label || 'Steady' }, hint: o.hint || 'Keep moving. Press {attack} to steady your load',
    state: { v: 0, vel: 0, next: 1.5, tug: 0, cool: 0, u: 0, safe: 0 },
    update(s, dt, i) {
      s.cool -= dt; s.safe -= dt;
      if ((s.next -= dt) <= 0) { s.next = g.rand.range(1.6, 2.8) * ease(g); s.tug = (g.rand() < 0.5 ? -1 : 1) * (o.pull || 1) * T.carryDriftPerSec * 2.2 / ease(g); g.sfx('grunt', { vol: 0.5 }); o.onTug?.(g, Math.sign(s.tug)); flash(s, false, o.warn || 'Wriggle!'); }
      s.tug = damp(s.tug, 0, 1.5, dt);
      s.vel = damp(s.vel + (s.tug + Math.sin(s.t * 1.3) * 0.3) * dt * 2, 0, T.carryDampK, dt); s.v = clamp(s.v + s.vel * dt, -1, 1);
      if (pressed(i) && s.cool <= 0) { s.cool = 0.5; const was = Math.abs(s.v); s.v *= 0.25; s.vel = 0; s.tug = 0; s.safe = T.carryGraceSec; p.boing(-0.3); g.sfx('grab', { vol: 0.6 }); if (was > 0.3) step(g, o, s, true, o.good || 'Steady!'); }
      // the load drags the hero off course
      const y = g.cam.yaw, push = s.v * 2.2 * dt; p.pos[0] -= Math.cos(y) * push; p.pos[2] += Math.sin(y) * push; g.world.push(p.pos, p.radius, p.height);
      if (Math.abs(s.v) > 0.95 && s.safe <= 0) { s.v = 0; s.vel = 0; s.safe = 1.5; p.anim('stumble'); g.shake(0.3); step(g, o, s, false, o.bad || 'Whoa!'); }
      const d = dist2(p.pos, goal); s.u = clamp(1 - d / d0);
      if (d < (o.r || 2.2)) return clamp(1 - s.miss * 0.15, 0.5, 1);
    },
    bot(s, i, g, t) { g.botWalk(goal, t, false); if (Math.abs(s.v) > 0.45) i.tap('attack'); },
    end() { g.objective(''); if (o.base && p.base === o.base) p.pose('idle'); g.heroOpts = prev; g.play.possess(p, prev); },
  });
}

// ------------------------------------------------------------------ crank: alternate left and right (or tap)
export function crank(g, o = {}) {
  const per = (o.per || T.crankPerStroke) * ease(g) * (g.quick ? 4 : 1);
  return activity(g, 'crank', o, {
    touch: ['attack'], real: true, hint: o.hint || 'Rock {move} left and right, or tap {attack}',
    state: { v: 0, side: 0, ang: 0, kick: 0 },
    update(s, dt, i) {
      const side = i.mx > 0.5 ? 1 : i.mx < -0.5 ? -1 : 0; let k = 0;
      if (side && side !== s.side) { s.side = side; k = 1; }
      if (pressed(i)) k = 0.8; else if (g.opts.autoMash && held(i)) k = dt * 6;
      s.kick = damp(s.kick, 0, 10, dt);
      if (k) { s.v += per * k; s.ang += k * 0.8; if (k > 0.5) { s.kick = 1; s.n = (s.n || 0) + 1; if (s.n % 2) g.sfx(o.sfx || 'crank', { vol: 0.5, rate: 0.9 + s.v * 0.4 }); o.onStep?.(g, s.n, true, s); } }
      else s.v = Math.max(0, s.v - dt * T.crankDecayPerSec);
      if (s.v >= 1) { g.shake(0.25); return clamp(1.3 - s.t / 14, 0.5, 1); }
    },
    bot(s, i) { const k = Math.floor(s.t * 7); i.mx = k % 2 ? 1 : -1; },
  });
}

// ------------------------------------------------------------------ dodge telegraphed hazards across lanes
// {at, yaw, lanes, gap, n, warn, spawn(g, lane, pos, s), strike(g, h), label}
export function dodge(g, o) {
  const p = g.player, c = [...g.where(o.at || p).pos], yaw = o.yaw ?? p.yaw, L = o.lanes || 3, gap = o.gap || 2.4, n = g.quick ? 2 : o.n || 8;
  const laneAt = k => local(c, yaw, (k - (L - 1) / 2) * gap, 0, 0), mode = p.mode; p.mode = 'fixed'; p.stop();
  return activity(g, 'dodge', o, {
    touch: [], hint: o.hint || 'Dodge left and right with {move}',
    state: { lane: (L - 1) >> 1, x: 0, made: 0, next: 1, hz: [], inv: 0, lock: 0, n, L, done: 0 },
    update(s, dt, i) {
      s.inv -= dt; const dir = i.mx > 0.5 ? 1 : i.mx < -0.5 ? -1 : 0;
      if (dir && dir !== s.lock) { const nl = clamp(s.lane + dir, 0, L - 1); if (nl !== s.lane) { s.lane = nl; g.sfx('whoosh', { vol: 0.4 }); p.anim(dir > 0 ? 'dodge_r' : 'dodge_l', { dur: 0.35 }); } }
      s.lock = dir;
      const tx = (s.lane - (L - 1) / 2) * gap; s.x = damp(s.x, tx, T.dodgeMoveK, dt); p.pos = local(c, yaw, s.x, 0, 0); p.yaw = yaw + (o.faceBack ? Math.PI : 0);
      if (s.made < n && (s.next -= dt) <= 0) {
        const k = s.made % 3 === 2 ? g.rand.int(0, L - 1) : s.lane, warn = (o.warn || T.dodgeWarnSec) * ease(g) * lerp(1.1, 0.85, s.made / n);
        const h = { lane: k, t: 0, warn, pos: laneAt(k), i: s.made++ }; h.obj = o.spawn?.(g, h); s.hz.push(h); s.next = warn * (o.pace || 0.95); g.sfx(o.warnSfx || 'charge', { vol: 0.35 });
      }
      for (const h of s.hz) {
        h.t += dt; o.move?.(g, h, clamp(h.t / h.warn), dt);
        if (h.t >= h.warn && !h.hit) {
          h.hit = true; s.done++; const hitMe = Math.abs(s.x - (h.lane - (L - 1) / 2) * gap) < gap * 0.5 && s.inv <= 0;
          o.strike?.(g, h, hitMe);
          if (hitMe) { s.inv = T.dodgeInvSec; p.anim('hit'); g.shake(0.4); g.fx('bonk', { pos: p.top }); g.sfx('bonk'); step(g, o, s, false, o.bad || 'Ouch!'); }
          else { g.score(20, 'dodge'); step(g, o, s, true, o.good || 'Dodged!'); }
        }
      }
      s.hz = s.hz.filter(h => { if (h.t > h.warn + (o.linger ?? 0.4)) { o.clear ? o.clear(g, h) : h.obj?.remove?.(); return false; } return true; });
      g.counter(o.count || 'Dodged', s.hits, n);
      if (s.done >= n && !s.hz.length) return clamp(s.hits / n, 0.4, 1);
    },
    bot(s, i) { const h = s.hz.find(h => !h.hit && h.lane === s.lane && h.t > h.warn * 0.35); if (h && !s.lock) { const free = [s.lane - 1, s.lane + 1].filter(k => k >= 0 && k < L).sort((a, b) => s.hz.filter(q => !q.hit && q.lane === a).length - s.hz.filter(q => !q.hit && q.lane === b).length)[0]; i.mx = free > s.lane ? 1 : -1; } },
    end(s) { for (const h of s.hz) o.clear ? o.clear(g, h) : h.obj?.remove?.(); p.mode = mode; },
  });
}

// ------------------------------------------------------------------ scan the scene and pick things out
// {from, targets:[{at, label, found(g)}], yaw, range, pitch}
export function scan(g, o) {
  const from = [...g.where(o.from).pos], T0 = o.targets.map((t, i) => ({ ...t, i, got: false })), P = t => { const w = g.where(t.at); return w.actor ? w.actor.chest : w.prop ? w.prop.center : w.pos; };
  const dirTo = p => [yawTo(from, p), Math.atan2(p[1] - from[1], dist2(p, from))];
  const y0 = o.yaw ?? dirTo(P(T0[0]))[0] + 0.5, R = o.range || 1.3, camWas = { ...g.cam.opts };
  let S;
  return activity(g, 'scan', o, {
    touch: [], hint: o.hint || 'Look around with {move} and hold your gaze on what you find',
    state: { yaw: y0, pitch: o.pitch ?? -0.05, lock: 0, cur: null, list: T0, P, scope: o.scope !== false },
    init(s) { S = s; g.cam.drive(c => { c.pos = from; c.look = [from[0] + Math.sin(S.yaw) * Math.cos(S.pitch) * 10, from[1] + Math.sin(S.pitch) * 10, from[2] + Math.cos(S.yaw) * Math.cos(S.pitch) * 10]; c.fov = o.fov || 40; c.roll = 0; }, { blend: 0.4 }); },
    update(s, dt, i) {
      s.yaw -= (i.mx * T.scopeTurnK * dt * (o.fov ? o.fov / 40 : 1)) + i.lookX; s.pitch = clamp(s.pitch + i.my * T.scopeTurnK * 0.7 * dt - i.lookY, -0.6, 0.6);
      s.yaw = y0 + clamp(wrap(s.yaw - y0), -R, R);
      let best = null, bd = (o.cone || T.scopeConeRad) * ease(g) * 1.4;
      for (const t of T0) if (!t.got) { const [y, p] = dirTo(P(t)), d = Math.hypot(wrap(y - s.yaw), p - s.pitch); if (d < bd) { bd = d; best = t; } }
      if (best !== s.cur) { s.cur = best; s.lock = 0; if (best) g.sfx('tick'); }
      if (best) {
        const [y, p] = dirTo(P(best)); if (T.on.assist) { s.yaw += wrap(y - s.yaw) * Math.min(1, dt * 4); s.pitch = damp(s.pitch, p, 4, dt); }
        if ((s.lock += dt / T.scopeLockSec) >= 1) { best.got = true; s.cur = null; s.lock = 0; s.hits++; flash(s, true, best.label || 'Found!'); g.sfx('chime'); g.fx('sparkle', { pos: P(best) }); best.found?.(g); o.onStep?.(g, best.i, true, s); }
      }
      g.counter(o.count || 'Spotted', s.hits, T0.length);
      if (s.hits >= T0.length) return clamp(1.2 - s.t / (T0.length * 12), 0.5, 1);
    },
    bot(s, i) { const t = T0.find(t => !t.got); if (!t) return; const [y, p] = dirTo(P(t)); i.mx = clamp(-wrap(y - s.yaw) * 4, -1, 1); i.my = clamp((p - s.pitch) * 5, -1, 1); },
    end() { if (o.keepCam !== true) g.cam.follow({ ...camWas, blend: 0.5 }); },
  });
}

// ------------------------------------------------------------------ pump a rope swing, let go at the top
// {pivot, len, yaw, to}
export function swing(g, o) {
  const p = g.player, len = o.len || 6, w = Math.sqrt(T.swingGravity / len), need = o.need || T.swingReleaseRad;
  p.stop(); p.mode = 'fixed'; p.pose(o.base || 'hang');
  const at = a => local(o.pivot, o.yaw, 0, -Math.cos(a) * len - p.height * 1.1, Math.sin(a) * len);
  return activity(g, 'swing', o, {
    touch: ['jump'], labels: { jump: o.label || 'Let go' }, hint: o.hint || 'Push {move} forward and back to swing higher, then {jump} at the top',
    state: { a: -0.25, v: 0.3, amp: 0.25, need, ready: false, hand: at(-0.25) },
    update(s, dt, i) {
      const push = Math.abs(i.my) > Math.abs(i.mx) ? i.my : i.mx;
      if (Math.sign(push) === Math.sign(s.v) && Math.abs(push) > 0.3) s.v += push * T.swingPumpK * w * dt;
      s.v += Math.sign(s.v || 1) * T.swingAutoK * w * dt * (s.t > 8 ? 2.5 : 1); // never stalls
      s.v -= w * w * Math.sin(s.a) * dt; s.v *= 1 - T.swingDampK * dt; s.a = clamp(s.a + s.v * dt, -1.2, 1.2);
      if (g.quick) s.amp = 1;
      s.amp = Math.max(s.amp * (1 - dt * 0.2), Math.abs(s.a));
      const was = s.ready; s.ready = s.amp >= need; if (s.ready && !was) { g.sfx('chime', { vol: 0.6 }); flash(s, true, 'Now let go!'); }
      if (Math.sign(s.v) !== s.sg) { s.sg = Math.sign(s.v); g.sfx('creak', { vol: 0.3 }); }
      p.pos = at(s.a); p.yaw = o.yaw; p.pitch = -s.a * 0.6; s.hand = local(o.pivot, o.yaw, 0, -Math.cos(s.a) * len, Math.sin(s.a) * len);
      o.rope?.(s.hand, s);
      if (pressed(i)) s.let = true;
      if (s.let) { if (s.ready) { if (s.a > need * 0.5 || s.t > 20) return { score: clamp(1.3 - s.t / 20, 0.6, 1), a: s.a }; } else { s.let = false; flash(s, false, 'Higher!'); } }
    },
    bot(s, i) { i.my = Math.sign(s.v) || 1; if (s.ready && s.a > need * 0.6 && s.t > 1) i.tap('jump'); },
    end() { p.pitch = 0; },
  }).then(async r => { g.sfx('whoosh'); await g.leap(p, o.to, o.dur || 0.8, { arc: o.arc ?? 1.2, clip: 'leap' }); p.mode = 'ground'; p.pose('idle'); p.anim('land'); g.fx('land_dust', { pos: [...p.pos] }); g.sfx('land'); return r; });
}

// ------------------------------------------------------------------ hazards that fall around the player during free play or a brawl
// Returns a stop function. {every, r, warn, make(g,pos), hit(g,pos,obj), dmg}
export function rain(g, o) {
  let t = o.first ?? 2; const live = [];
  const stop = g.every(dt => {
    const p = g.player; if (!p || g.cine) return;
    if ((t -= dt) <= 0) {
      t = (o.every || 3) * ease(g) * g.rand.range(0.8, 1.2);
      const at = o.where ? o.where(g) : [p.pos[0] + p.vel[0] * 0.5, p.pos[1], p.pos[2] + p.vel[2] * 0.5];
      const h = { pos: at, t: 0, warn: (o.warn || T.hazardWarnSec) * ease(g), r: o.r || 2 };
      if (o.ring !== false) { h.mark = g.addProp('hz' + (++g.seq), { model: 'q', pos: at, size: [h.r * 2, 0.1, h.r * 2], data: { make: 'ring', u: 0 } }); }
      h.obj = o.make?.(g, h); live.push(h); g.sfx(o.warnSfx || 'slide_down', { pos: at, vol: 0.4 });
    }
    for (const h of live) {
      h.t += dt; const u = clamp(h.t / h.warn); if (h.mark) h.mark.data.u = u; o.move?.(g, h, u);
      if (u >= 1 && !h.done) {
        h.done = true; h.mark?.remove(); const hit = dist2(p.pos, h.pos) < h.r + p.radius * 0.5;
        o.hit?.(g, h, hit); g.shake(0.3);
        if (hit) { if (g.play.enc && o.dmg) g.play.damage(p, o.dmg, { pos: h.pos }, { heavy: true }); else { p.anim('hit'); g.sfx('bonk'); g.fx('bonk', { pos: p.top }); } }
        if (g.play.enc && o.foeDmg) for (const f of g.play.enemies) if (dist2(f.pos, h.pos) < h.r + 0.5) g.play.damage(f, o.foeDmg, p, { heavy: true, down: true });
      }
    }
    for (let i = live.length; i--;) if (live[i].done) live.splice(i, 1);
  });
  return () => { stop(); for (const h of live) { h.mark?.remove(); h.obj?.remove?.(); } live.length = 0; };
}

export { step as mark, pressed, held, ease, flash };

// ------------------------------------------------------------------ steer a ship down a channel of hazards
// The ship stays put and the world slides past. {len, hazards:[{x,z,r,good}], make(g,h), onHit(g,h), onMove(g,s,dt)}
// s.x is sideways offset (screen right positive), s.z distance run.
export function helm(g, o) {
  const len = o.len || 500, W = o.width || T.helmHalfWidthM, hz = o.hazards.map((h, i) => ({ r: 4, ...h, i }));
  const goods = hz.filter(h => h.good).length;
  // ship faces +Z, so screen right is -X
  const place = (h, s) => { if (h.obj) { h.obj.pos = [-(h.x - s.x), h.y ?? -3, h.z - s.z]; h.obj.visible = h.z - s.z < 260 && h.z - s.z > -60; } };
  return activity(g, 'helm', o, {
    touch: ['jump'], labels: { jump: 'Full sail' }, hint: o.hint || 'Steer with {move}. Dodge the rocks and pass the lanterns',
    state: { x: 0, z: 0, vx: 0, v: T.helmSpeedMps * 0.5, slow: 0, boost: 0, cool: 0, hz, W, len, bar: 0 },
    init(s) { for (const h of hz) { h.obj = o.make?.(g, h); place(h, s); } },
    update(s, dt, i) {
      s.slow -= dt; s.boost -= dt; s.cool -= dt;
      if (pressed(i) && s.cool <= 0) { s.boost = 1.5; s.cool = 4; g.sfx('wind_gust', { vol: 0.6 }); }
      const top = T.helmSpeedMps * (s.slow > 0 ? 0.5 : s.boost > 0 ? 1.3 : 1); s.v = damp(s.v, top, 1.5, dt);
      s.vx = damp(s.vx, i.mx * T.helmTurnMps, T.helmGripK, dt); s.x = clamp(s.x + s.vx * dt, -W, W); s.z += s.v * dt * (g.quick ? 4 : 1); s.bar = s.z / len;
      g.grade({ speed: s.boost > 0 ? 0.5 : 0.1 });
      for (const h of hz) {
        place(h, s); if (h.done || h.z - s.z > 12) continue; h.done = true;
        const d = Math.abs(h.x - s.x);
        if (h.good) { if (d < (h.r + 2) * ease(g)) { step(g, { ...o, sfx: 'chime' }, s, true, o.good || 'On course!'); g.score(30, 'gate'); o.onHit?.(g, h); } }
        else if (d < (h.r + 2.5) / Math.sqrt(ease(g)) && !g.quick) { s.slow = T.helmHitSlowSec; s.vx = (s.x > h.x ? 1 : -1) * 8; g.shake(0.7); g.sfx('crash'); g.fx('splinters', { pos: [0, 1, 12], scale: 2 }); step(g, o, s, false, 'Crunch!'); o.onHit?.(g, h); }
        else if (d < h.r + 2.5 + T.helmNearM) { flash(s, true, 'Close one!'); g.score(20, 'near'); g.sfx('whoosh_heavy', { vol: 0.5 }); }
      }
      if (goods) g.counter(o.count || 'Lanterns', s.hits, goods);
      o.onMove?.(g, s, dt);
      if (s.z >= len) return clamp((goods ? 0.4 + 0.6 * s.hits / goods : 1) - s.miss * 0.1, 0.4, 1);
    },
    bot(s, i) {
      const next = s.hz.filter(h => !h.done).sort((a, b) => a.z - b.z)[0]; if (!next) return;
      let tx = next.x; if (!next.good) { const after = s.hz.find(h => !h.done && h.good); const dir = (after ? after.x : s.x) > next.x ? 1 : -1; tx = next.x + dir * (next.r + 6); if (Math.abs(tx) > W) tx = next.x - dir * (next.r + 6); }
      i.mx = clamp((tx - s.x) * 0.4 - s.vx * 0.15, -1, 1);
    },
    end() { g.grade({ speed: 0 }); for (const h of hz) h.obj?.remove(); },
  });
}

// ------------------------------------------------------------------ keep a gauge inside a band by tapping (breath, heat, volume)
// {dur, lo, hi, label}
export function sustain(g, o = {}) {
  const D = g.dur(o.dur || 6, 1.2), half = (o.half || 0.16) * ease(g);
  return activity(g, 'sustain', o, {
    tap: true, real: true, hint: o.hint || 'Tap {attack} to keep the gauge in the green',
    state: { v: 0.2, c: 0.6, half, fill: 0, inside: false },
    update(s, dt, i) {
      if (o.wander !== false) s.c = 0.6 + Math.sin(s.t * 0.8) * 0.12;
      if (pressed(i)) { s.v = Math.min(1, s.v + T.puffPerPress * 0.6); s.kick = 1; o.onPuff?.(g, s); if ((s.n = (s.n || 0) + 1) % 3 === 0) g.sfx(o.sfx || 'tick', { vol: 0.4, rate: 0.8 + s.v * 0.6 }); }
      else if (g.opts.autoMash && held(i)) s.v = Math.min(1, s.v + dt * 0.6);
      s.v = Math.max(0, s.v - dt * T.puffDecayPerSec * 2.2); s.kick = damp(s.kick || 0, 0, 8, dt);
      s.inside = Math.abs(s.v - s.c) < s.half * (1 + Math.max(0, s.t - D * 2.5) * 0.1);
      if (s.inside) s.fill += dt / D;
      const k = Math.floor(s.fill * 4); if (k > (s.k || 0)) { s.k = k; step(g, o, s, true, o.good || 'Good!'); }
      if (s.fill >= 1) return clamp(1.3 - s.t / (D * 3), 0.5, 1);
    },
    bot(s, i, g, t) { if (s.v < s.c - 0.02 && s.t > (t.n || 0)) { t.n = s.t + 0.12; i.tap('attack'); } },
  });
}
