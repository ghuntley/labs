// The act's bespoke mechanics. Each returns a promise of { won, score } and carries a winning bot.
import { clamp, lerp, damp, dampAngle, flatDist, yawTo, mix, dist } from '../../../core/math.js';
import { T } from './tuning.js';
import { hud, ring, arrow, mark, C, project, pill } from './hud.js';

const press = g => T.easyMul[g.difficulty] ?? 1, wide = g => T.windowMul[g.difficulty] ?? 1;
// None of the button mechanics use jump for anything else, so Space works as well.
const hit = (i, a = 'act') => { const r = i.take(a) | (a === 'act' ? i.take('use') | i.take('jump') : 0); return !!r; };
const held = (i, a = 'act') => !!(i.down[a] || (a === 'act' && (i.down.use || i.down.jump)));
const blip = (g, n, k = 0, vol = 0.6) => n && g.sound(n, { vol, rate: 1 + Math.min(k, 12) * 0.05 });
// 0..1 help that grows once a mechanic drags on.
const help = (s, after = T.assistAfterSec) => clamp((s.t - after) / 15);

export function game(g, def) {
  const upd = def.update, end = def.end;
  return g.minigame({ draw: hud, tap: true, ...def,
    update: (s, dt, g, i) => { if (g.quick && s.t > (def.quick ?? T.quickSec)) { def.finish?.(s, g); return def.result || { won: true, score: 1 }; } return upd(s, dt, g, i); },
    end: (s, g) => { for (const a of def.buttons || []) g.input.release(a); end?.(s, g); } });
}

// ---------------------------------------------------------------- timing gauge
// Stop a sweeping needle in the zone. o: { n, text, label, speed, zone, onHit(k, perfect), onMiss(k), sound }
export function strike(g, o = {}) {
  const Q = T.gauge, n = o.n || 3, a = o.action || 'act';
  const place = (s) => { s.c = g.rand.range(0.3, 0.75); };
  return game(g, { kind: o.kind || 'strike', stick: false, buttons: [a], labels: { [a]: o.label || 'Hit' },
    state: { text: o.text || `Press {${a}} in the green`, k: 0, miss: 0, ph: 0, v: 0, c: 0.6, wait: 0, pips: [0, n], gauges: [{ label: o.gauge || '', v: 0, lo: 0, hi: 1 }], cues: o.cues },
    init: place,
    update: (s, dt, g, i) => {
      const z = ((o.zone || Q.zone) * wide(g) + s.miss * Q.growPerMiss) / 2, core = Q.perfect * wide(g) / 2 + 0.01;
      s.wait -= dt; s.ph += dt * (o.speed || Q.sweepPerSec) * (1 + s.k * 0.08); s.v = 0.5 - 0.5 * Math.cos(s.ph * Math.PI);
      const b = s.gauges[0]; Object.assign(b, { v: s.v, lo: clamp(s.c - z), hi: clamp(s.c + z), core: [s.c - core, s.c + core] });
      o.update?.(s, dt);
      if (s.wait <= 0 && hit(i, a)) {
        const e = Math.abs(s.v - s.c);
        if (e <= z) { const pf = e <= core; s.k++; s.pips[0] = s.k; g.score(pf ? 100 : 50); if (pf) g.stats.perfect++; blip(g, o.sound ?? 'prompt_hit', s.k); o.onHit?.(s.k, pf, s); place(s); s.wait = 0.25; if (s.k >= n) return { won: true, score: clamp(1 - s.miss * 0.15, 0.3, 1) }; }
        else { s.miss++; s.wait = Q.missPauseSec; g.sound('prompt_miss', { vol: 0.5 }); o.onMiss?.(s.miss, s); }
      }
    },
    bot: (s, i) => { if (s.wait <= 0 && s.t > 0.5 && Math.abs(s.v - s.c) < 0.03) i.tap(a); } });
}

// ---------------------------------------------------------------- crank / mash / stir
// Fill a gauge by tapping, holding or circling the stick. o: { dur, text, label, update(v, dt, s), decay }
export function crank(g, o = {}) {
  const Q = T.crank, k = 3 / (o.dur || 3), a = o.action || 'act';
  return game(g, { kind: o.kind || 'crank', buttons: [a], labels: { [a]: o.label || 'Go' },
    state: { text: o.text || `Tap {${a}} or circle {move}`, v: 0, ang: null, tick: 0, gauges: [{ label: o.gauge || '', v: 0, color: o.color }], cues: o.cues },
    update: (s, dt, g, i) => {
      let d = 0;
      if (hit(i, a)) d += Q.perTap; if (held(i, a)) d += Q.perHold * dt;
      if (Math.hypot(i.x, i.y) > 0.5) { const an = Math.atan2(i.y, i.x); if (s.ang !== null) { let da = Math.abs(an - s.ang); if (da > Math.PI) da = Math.PI * 2 - da; d += (da / (Math.PI * 2)) * Q.perTurn * 2.5; } s.ang = an; }
      s.v = clamp(s.v + d * k * (1 + help(s, 10) * 2) - (o.decay ?? Q.decayPerSec) * dt * press(g) + help(s, 14) * dt * 0.2);
      s.gauges[0].v = s.v; if (s.v - s.tick > 0.12) { s.tick = s.v; blip(g, o.sound || 'tick', Math.floor(s.v * 8), 0.4); }
      o.update?.(s.v, dt, s);
      if (s.v >= 1) { g.score(100); g.sound('success', { vol: 0.5 }); return { won: true, score: 1 }; }
    },
    finish: s => o.update?.(1, 0, s),
    bot: (s, i) => { i.press(a); } });
}

// ---------------------------------------------------------------- charge and release
// Hold to build power, release inside the zone. o: { text, label, update(v), onWeak, n }
export function charge(g, o = {}) {
  const Q = T.charge, a = o.action || 'act', n = o.n || 1;
  return game(g, { kind: o.kind || 'charge', stick: false, buttons: [a], labels: { [a]: o.label || 'Hold' }, tap: false,
    state: { text: o.text || `Hold {${a}} and let go in the green`, v: 0, dir: 1, on: false, k: 0, miss: 0, gauges: [{ label: o.gauge || 'Power', v: 0, lo: Q.zoneLo, hi: Q.zoneHi, fill: true }], pips: n > 1 ? [0, n] : null, cues: o.cues },
    update: (s, dt, g, i) => {
      const grow = (wide(g) - 1) * 0.1 + s.miss * 0.06, lo = clamp(Q.zoneLo - grow, 0.3, 0.8), hi = clamp(Q.zoneHi + grow, 0.8, 1), b = s.gauges[0];
      b.lo = lo; b.hi = hi;
      const down = held(i, a); if (hit(i, a) && !down && !s.on) { s.on = true; s.v = 0.05; }
      if (down) { if (!s.on) { s.on = true; s.v = 0; s.dir = 1; g.sound(o.sound || 'riser', { vol: 0.3 }); } s.v += (s.dir * dt) / (o.fill || Q.fillSec); if (s.v > 1) { s.v = 1; s.dir = -1; } if (s.v < 0) { s.v = 0; s.dir = 1; } }
      else if (s.on) {
        s.on = false;
        if (s.v >= lo && s.v <= hi) { s.k++; if (s.pips) s.pips[0] = s.k; g.score(120); g.sound('prompt_hit'); o.onHit?.(s.k, s.v); if (s.k >= n) return { won: true, score: clamp(1 - s.miss * 0.2, 0.4, 1), power: s.v }; }
        else { s.miss++; g.sound('prompt_miss', { vol: 0.5 }); o.onWeak?.(s.v, s.miss); }
        s.v = 0;
      }
      b.v = s.v; o.update?.(s.v, dt, s);
    },
    bot: (s, i) => { if (s.t < 0.4) return; if (!s.on) i.press(a); else if (s.v > 0.78) i.release(a); } });
}

// ---------------------------------------------------------------- steady / balance
// Keep a drifting needle centred while progress fills. o: { dur, text, drift, update(off, p, dt), gust }
export function steady(g, o = {}) {
  const dur = o.dur || 6;
  return game(g, { kind: o.kind || 'steady', buttons: [], tap: false,
    state: { text: o.text || 'Stay centred with {move}', v: 0, vel: 0, p: 0, out: 0, gauges: [{ label: o.gauge || 'Balance', v: 0.5, lo: 0.3, hi: 0.7 }, { label: o.goal || 'Progress', v: 0, color: C.gold }], cues: o.cues },
    update: (s, dt, g, i) => {
      const f = (o.drift || 1) * press(g) * (1 - help(s, dur * 2.5) * 0.7);
      const push = (Math.sin(s.t * 1.3) * 0.9 + Math.sin(s.t * 2.9 + 1) * 0.6 + s.v * 1.2) * f;
      s.vel = damp(s.vel, push * 0.8 + i.x * 2.2, 6, dt); s.v = clamp(s.v + s.vel * dt, -1, 1);
      const ok = Math.abs(s.v) < 0.4;
      s.p = clamp(s.p + (dt / dur) * (ok ? 1 : 0.15 + help(s, dur * 2) * 0.6));
      if (!ok) { s.out += dt; if (s.out > 0.8) { s.out = 0; o.onWobble?.(s); } }
      s.gauges[0].v = 0.5 + s.v / 2; s.gauges[1].v = s.p; o.update?.(s.v, s.p, dt, s);
      if (s.p >= 1) { g.score(120); return { won: true, score: 1 }; }
    },
    finish: s => o.update?.(0, 1, 0, s),
    bot: (s, i) => { i.x = clamp(-s.v * 4 - s.vel, -1, 1); } });
}

// ---------------------------------------------------------------- catching on a plane
// Steer a catcher over a plane in front of the camera and touch drifting targets.
// o: { center, right, upv, span:[w,h], n, make(k)->prop, catcher:prop|actor, onCatch(k,pos), speed, bad }
export function catcher(g, o) {
  const Q = T.catcher, n = o.n || 6, [W, H] = o.span || [3, 2], R = o.right || [1, 0, 0], U = o.upv || [0, 1, 0];
  const world = (x, y) => [0, 1, 2].map(k => o.center[k] + R[k] * x * W + U[k] * y * H);
  const items = [];
  const spawn = (s) => { const it = { x: g.rand.range(-0.85, 0.85), y: g.rand.range(-0.8, 0.8), ph: g.rand() * 6, age: 0 }; it.p = o.make?.(s.made++, world(it.x, it.y)); items.push(it); };
  return game(g, { kind: o.kind || 'catch', buttons: [], tap: false,
    state: { text: o.text || 'Steer with {move}', x: 0, y: 0, k: 0, made: 0, pips: [0, n], pipColor: o.color,
      cues: (c, w, h, s, g) => { for (const it of items) mark(c, g, w, h, world(it.x, it.y), 16 + 3 * Math.sin(s.t * 6 + it.ph), 'rgba(255,215,106,0.7)'); mark(c, g, w, h, world(s.x, s.y), 30, '#fff'); } },
    init: s => { for (let k = 0; k < Math.min(3, n); k++) spawn(s); },
    update: (s, dt, g, i) => {
      const sp = (o.speed || Q.speed) * dt; s.x = clamp(s.x + i.x * sp, -1, 1); s.y = clamp(s.y + i.y * sp * (W / H) * 0.8, -1, 1);
      const me = world(s.x, s.y); if (o.catcher) o.catcher.pos = me; o.update?.(me, s, dt);
      for (let k = items.length - 1; k >= 0; k--) {
        const it = items[k]; it.age += dt; const dr = (o.drift ?? Q.driftPerSec) * press(g);
        it.x = clamp(it.x + Math.sin(it.age * 0.9 + it.ph) * dr * dt, -0.95, 0.95); it.y = clamp(it.y + Math.cos(it.age * 1.3 + it.ph) * dr * dt, -0.95, 0.95);
        const p = world(it.x, it.y); if (it.p) it.p.pos = p;
        if (dist(p, me) < (o.radius || Q.radius) * W * (1 + help(s))) {
          items.splice(k, 1); s.k++; s.pips[0] = s.k; g.score(40); blip(g, o.sound || 'pickup', s.k); g.fx(o.fx || 'sparkle', { pos: p });
          if (o.onCatch) o.onCatch(s.k, p, it.p); else it.p?.remove();
          if (s.k >= n) return { won: true, score: 1 };
          if (s.made < n) spawn(s);
        }
      }
    },
    bot: (s, i) => { const it = items[0]; if (!it) return; i.x = clamp((it.x - s.x) * 3, -0.6, 0.6); i.y = clamp((it.y - s.y) * 3, -0.6, 0.6); },
    end: () => { for (const it of items) it.p?.remove?.(); } });
}

// ---------------------------------------------------------------- call and response
// Watch a sequence of directions, then repeat it. o: { rounds:[len..], onShow(dir,k), onDo(dir,k), onMiss, text }
export function echo(g, o = {}) {
  const D = ['left', 'up', 'right', 'down'], rounds = o.rounds || [2, 3, 4];
  const seq = () => Array.from({ length: rounds[0] }, () => g.rand.pick(D));
  return game(g, { kind: o.kind || 'echo', buttons: [], tap: false,
    state: { text: o.watch || 'Watch closely', r: 0, seq: seq(), k: 0, mode: 'show', wait: 0.8, cur: null, flash: 0, lock: false, miss: 0, pips: [0, rounds.length],
      cues: (c, w, h, s, g, L) => {
        const r = L.slot('bottom', 64, 64 * 4 + 20), sz = Math.min(26, r.w / 10);
        pill(c, r.x, r.y, r.w, r.h, C.ink);
        D.forEach((d, k) => arrow(c, r.x + (k + 0.5) * (r.w / 4), r.cy, sz * (s.cur === d && s.flash > 0 ? 1.15 : 0.8), d, s.cur === d && s.flash > 0 ? (s.bad ? C.red : s.mode === 'show' ? C.pink : C.green) : C.dim));
      } },
    update: (s, dt, g, i) => {
      s.flash -= dt; s.wait -= dt;
      const mag = Math.hypot(i.x, i.y); let d = null;
      if (mag < 0.3) s.lock = false; else if (mag > 0.6 && !s.lock) { s.lock = true; d = Math.abs(i.x) > Math.abs(i.y) ? (i.x > 0 ? 'right' : 'left') : i.y > 0 ? 'up' : 'down'; }
      if (s.mode === 'show') {
        if (s.wait <= 0) {
          if (s.k < s.seq.length) { s.cur = s.seq[s.k]; s.flash = 0.45; s.bad = false; blip(g, o.sound || 'ui_move', D.indexOf(s.cur) * 3); o.onShow?.(s.cur, s.k); s.k++; s.wait = 0.7; }
          else { s.mode = 'do'; s.k = 0; s.text = o.text || 'Your turn! Repeat with {move}'; s.idle = 0; }
        }
      } else {
        s.idle += dt;
        if (s.idle > 6) { s.cur = s.seq[s.k]; s.flash = 0.2; s.bad = false; }
        if (d) {
          s.cur = d; s.flash = 0.35; s.idle = 0;
          if (d === s.seq[s.k] || s.miss > 3) { s.bad = false; blip(g, 'prompt_hit', s.k); o.onDo?.(s.seq[s.k], s.k); g.score(30); s.k++;
            if (s.k >= s.seq.length) { s.r++; s.pips[0] = s.r; o.onRound?.(s.r); if (s.r >= rounds.length) return { won: true, score: clamp(1 - s.miss * 0.15, 0.4, 1) }; s.seq = Array.from({ length: rounds[s.r] }, () => g.rand.pick(D)); s.mode = 'show'; s.k = 0; s.wait = 1; s.text = o.watch || 'Watch closely'; } }
          else { s.bad = true; s.miss++; g.sound('prompt_miss', { vol: 0.5 }); o.onMiss?.(); s.mode = 'show'; s.k = 0; s.wait = 1; s.text = o.watch || 'Watch closely'; }
        }
      }
    },
    bot: (s, i) => { if (s.mode !== 'do' || s.lock || s.flash > 0.15) return; const d = s.seq[s.k]; i.x = d === 'left' ? -1 : d === 'right' ? 1 : 0; i.y = d === 'down' ? -1 : d === 'up' ? 1 : 0; } });
}

// ---------------------------------------------------------------- road
// Drive or gallop along a route. body: actor or prop. o: { route, from, to, tune, blocks:[[d,side,kind]], makeBlock(kind,pos,yaw), coins, onBump, onMark:[[d,fn]], text, cam }
export function drive(g, body, o) {
  const Q = { ...T.ride, ...(o.tune || {}) }, R = o.route, half = o.half || 5, isA = !!body.uid, from = o.from || 0, to = o.to || R.len - 5;
  const grav = (2 * Q.jumpHeightM) / Q.jumpApexSec ** 2, v0 = (2 * Q.jumpHeightM) / Q.jumpApexSec;
  // `clear` [d0, d1] is a stretch kept free of obstacles, for scenic camera angles.
  const blocks = (o.blocks || []).filter(b => b[0] > from + 10 && b[0] < to - 5 && !(o.clear && b[0] > o.clear[0] - 10 && b[0] < o.clear[1] + 25)).map(([d, side, kind]) => { const p = R.side(d, side), w = kind === 'low' ? 2.2 : 1.2; return { d, side, kind, w, p, obj: o.makeBlock?.(kind, p, R.yaw(d)) }; });
  const marks = [...(o.marks || [])].sort((a, b) => a[0] - b[0]);
  if (o.coins !== false) { let k = 0; for (let d = from + 20; d < to - 10; d += 34) { let side = Math.sin(k++ * 1.7) * half * 0.6; const b = blocks.find(b => Math.abs(b.d - d) < 14 && b.kind === 'high'); if (b) side = b.side > 0 ? b.side - 3 : b.side + 3; side = clamp(side, -half + 1, half - 1); g.coins([0, 3, 6, 9].map(e => R.side(d + e, side)), { kind: o.coinKind || 'coin', lift: 1.2 }); } }
  const prevMode = body.mode; if (isA) body.mode = 'fixed';
  const put = (s) => { const p = R.side(s.d, s.x); p[1] += s.y; body.pos = p; const yaw = R.yaw(s.d) - s.vx * 0.03; body.yaw = yaw; if (body.rot) { body.rot[1] = yaw; body.rot[2] = s.vx * Q.leanRad * 0.1; const a = R.at(s.d - 1.5), b = R.at(s.d + 1.5); body.rot[0] = -Math.atan2(b[1] - a[1], 3); } else body.roll = s.vx * Q.leanRad * 0.1; };
  const fire = s => { while (marks.length && marks[0][0] <= s.d) marks.shift()[1](s); };
  return game(g, { kind: o.kind || 'drive', buttons: [...(o.action ? ['act'] : []), ...(o.noJump ? [] : ['jump']), 'sprint'], labels: { jump: o.jumpLabel || 'Jump', sprint: o.boostLabel || 'Faster', act: o.actionLabel || 'Go' }, tap: false,
    state: { text: o.text || (o.noJump ? 'Steer with {move}' : 'Steer with {move}, {jump} to hop'), d: from, x: 0, vx: 0, y: 0, vy: 0, v: Q.cruiseMps * 0.6, slow: 0, buf: 0, coy: 0, bumps: 0, inv: 0, gauges: o.gauges || [{ label: '', v: 0, color: C.gold }], cues: o.cues },
    init: s => {
      put(s); let cp = null, was = null;
      g.cam.drive((cam, dt, rdt) => {
        if (o.cam && o.cam(cam, s, dt) !== false) { if (cp || !s.cut) cam.cut(); s.cut = true; cp = null; return; }
        if (s.cut) { s.cut = false; cam.cut(); }
        const want = R.side(s.d - Q.camBackM, s.x * 0.7, Q.camUpM + s.y * 0.4), look = R.side(s.d + Q.camLookM, s.x * 0.8, Q.camLookUpM ?? 1.4);
        if (s.d < Q.camBackM) { const y = R.yaw(s.d); want[0] -= Math.sin(y) * (Q.camBackM - s.d); want[2] -= Math.cos(y) * (Q.camBackM - s.d); }
        // Carry the lens along with the body's travel, so speed doesn't stretch the distance; only steering and hops are eased.
        const here = R.at(s.d);
        if (cp && was && rdt) cp = [cp[0] + here[0] - was[0], cp[1] + here[1] - was[1], cp[2] + here[2] - was[2]];
        was = here;
        cp = cp && rdt ? mix(cp, want, 1 - Math.exp(-10 * rdt)) : want; cam.pos = [...cp]; cam.look = look; cam.roll = 0;
        cam.fov = damp(cam.fov || Q.camFovDeg, Q.camFovDeg + Q.camFovBoostDeg * clamp((s.v - Q.cruiseMps) / (Q.boostMps - Q.cruiseMps)), 4, rdt || 1);
      });
    },
    update: (s, dt, g, i) => {
      if (s.t > 6 && !o.keepText) s.text = '';
      const boost = i.down.sprint || i.y > 0.5, brake = i.y < -0.5;
      let top = (boost ? Q.boostMps : brake ? Q.cruiseMps * 0.6 : Q.cruiseMps) * (o.speedMul?.(s) ?? 1);
      if (s.slow > 0) { s.slow -= dt; top *= Q.bumpSlowMul; }
      s.v = damp(s.v, top, Q.accelPerSec, dt); s.inv -= dt;
      s.vx = damp(s.vx, i.x * Q.steerMps, Q.steerRespPerSec, dt); s.x = clamp(s.x + s.vx * dt, -half + 0.8, half - 0.8);
      if (o.action && (i.take('act') || i.take('use'))) o.action(s);
      s.buf = i.take('jump') || i.take('act') ? Q.bufferSec : s.buf - dt; s.coy = s.y <= 0 ? Q.coyoteSec : s.coy - dt;
      if (!o.noJump && s.buf > 0 && s.coy > 0) { s.vy = v0; s.buf = s.coy = 0; s.y = 0.001; g.sound('jump', { vol: 0.6 }); o.onJump?.(s); }
      if (s.y > 0) { s.vy -= grav * (s.vy < 0 ? 1.4 : 1) * dt; s.y += s.vy * dt; if (s.y <= 0) { s.y = 0; s.vy = 0; g.sound('land', { vol: 0.5 }); g.fx('land_dust', { pos: body.pos }); o.onLand?.(s); } }
      const d0 = s.d; s.d = Math.min(to, s.d + s.v * dt); put(s); body.speed = s.v;
      for (const b of blocks) {
        if (b.done || b.d > s.d + 0.8 || b.d < d0 - 0.8) continue;
        if (Math.abs(b.side - s.x) < b.w + Q.hurtHalfM && !(b.kind === 'low' && s.y > 0.45) && s.inv <= 0) {
          b.done = true; s.bumps++; s.slow = Q.bumpSec; s.inv = T.mercySec; g.shake(0.5); g.hitstop(T.hitStopSec); g.sound(o.bumpSound || 'thud'); g.fx(o.bumpFx || 'dust', { pos: b.p, scale: 1.5 });
          if (b.obj) b.obj.to({ pos: R.side(b.d + 4, b.side + (b.side > s.x ? 3 : -3)), rot: [1.2, b.obj.yaw + 1, 0.6] }, 0.5, 'out');
          o.onBump?.(s, b);
        } else if (b.d < s.d) { b.done = true; if (b.kind === 'low' && s.y > 0.45 && Math.abs(b.side - s.x) < b.w) { g.score(50); g.toast('Nice hop!', 1); } }
      }
      // Generous pickup reach for fast bodies.
      for (const p of g.pickups) if (!p.pulled && Math.abs(p.pos[0] - body.pos[0]) < Q.pickHalfM && Math.abs(p.pos[2] - body.pos[2]) < Q.pickHalfM + 1) p.pulled = true;
      if (!o.gauges) s.gauges[0].v = (s.d - from) / (to - from);
      fire(s); o.update?.(s, dt, i);
      if (s.d >= to || s.stop) return { won: true, score: clamp(1 - s.bumps * 0.1, 0.3, 1), bumps: s.bumps };
    },
    finish: s => { s.d = to; s.y = 0; s.vx = 0; put(s); fire(s); },
    bot: (s, i) => {
      const b = blocks.find(b => !b.done && b.d > s.d && b.d - s.d < 22); let tx = 0;
      const c = g.pickups.find(p => !p.pulled && !p.hidden && flatDist(p.pos, body.pos) < 25);
      if (c) { const n = R.near(c.pos[0], c.pos[2], s.d); if (n.d > s.d) tx = n.off; }
      if (b) { if (b.kind === 'high') tx = b.side > 0 ? b.side - 3.2 : b.side + 3.2; else if (b.d - s.d < s.v * 0.3 && s.y <= 0) i.tap('jump'); }
      i.x = clamp((clamp(tx, -half + 1, half - 1) - s.x) * 0.8, -1, 1); i.y = o.botBoost === false ? 0 : 1;
    },
    end: s => { body.speed = 0; if (isA) { body.mode = prevMode === 'fixed' ? 'ground' : prevMode; body.roll = 0; } else { body.rot[0] = body.rot[2] = 0; body.sync(); } for (const b of blocks) b.obj?.remove(); g.pickups = []; } });
}

// ---------------------------------------------------------------- dodging in an arena
// Move freely inside a circle while telegraphed hazards land. o: { center, r, dur, n, warn, make(pos)->obj, land(pos,obj,hitMe), text, gap }
export function evade(g, o) {
  const Q = T.dodge, a = g.player, c = o.center, dur = o.dur || 12, hz = [], rad = o.radius || Q.radiusM;
  return game(g, { kind: o.kind || 'evade', buttons: o.buttons || [], labels: o.labels, tap: false,
    state: { text: o.text || 'Keep moving with {move}!', next: 0.8, hits: 0, inv: 0, k: 0, gauges: [{ label: o.gauge || 'Hold on', v: 0, color: o.color || C.gold }],
      cues: (cv, w, h, s, g) => { for (const z of hz) { const [x, y, d] = project(g, z.pos, w, h); if (d < 0.1) continue; const [x2] = project(g, [z.pos[0] + rad, z.pos[1], z.pos[2]], w, h), [x3, y3] = project(g, [z.pos[0], z.pos[1], z.pos[2] + rad], w, h); const rx = Math.max(14, Math.hypot(x2 - x, 0), Math.abs(x3 - x)), ry = Math.max(8, Math.abs(y3 - y), rx * 0.35); cv.strokeStyle = o.warnColor || C.red; cv.lineWidth = 3; cv.beginPath(); cv.ellipse(x, y, rx, ry, 0, 0, 7); cv.stroke(); cv.fillStyle = 'rgba(255,90,120,0.3)'; cv.beginPath(); cv.ellipse(x, y, rx * (1 - z.t / z.T), ry * (1 - z.t / z.T), 0, 0, 7); cv.fill(); } o.cues?.(cv, w, h, s, g); } },
    init: () => { if (o.yaw !== undefined) g.cam.yaw = o.yaw; },
    update: (s, dt, g, i) => {
      const m = g.moveDir(), mag = Math.hypot(m[0], m[2]); a.speed = damp(a.speed, mag * (o.speed || Q.speedMps), 14, dt);
      if (mag > 0.1) { a.yaw = dampAngle(a.yaw, Math.atan2(m[0], m[2]), 16, dt); a.pos = [a.pos[0] + m[0] * (o.speed || Q.speedMps) * dt, a.pos[1], a.pos[2] + m[2] * (o.speed || Q.speedMps) * dt]; }
      const dx = a.pos[0] - c[0], dz = a.pos[2] - c[2], l = Math.hypot(dx, dz); if (l > o.r) { a.pos[0] = c[0] + (dx / l) * o.r; a.pos[2] = c[2] + (dz / l) * o.r; }
      g.world.push(a.pos, a.radius, a.height); s.inv -= dt;
      if ((s.next -= dt) <= 0 && s.t < dur - 0.5) {
        s.next = (o.gap || Q.gapSec) / press(g); const lead = s.k++ % 3 === 2 ? [c[0] + g.rand.range(-o.r, o.r) * 0.7, c[1], c[2] + g.rand.range(-o.r, o.r) * 0.7] : [a.pos[0] + m[0] * 0.8, c[1], a.pos[2] + m[2] * 0.8];
        const z = { pos: lead, t: (o.warn || Q.warnSec) * wide(g), k: s.k }; z.T = z.t; z.obj = o.make?.(z.pos, z); hz.push(z);
      }
      for (let k = hz.length - 1; k >= 0; k--) {
        const z = hz[k]; z.t -= dt; o.fall?.(z, 1 - z.t / z.T);
        if (z.t <= 0) { hz.splice(k, 1); const me = flatDist(z.pos, a.pos) < rad * 0.8 && s.inv <= 0; if (me) { s.hits++; s.inv = T.mercySec; g.shake(0.3); } else g.score(15); o.land?.(z.pos, z.obj, me, z); }
      }
      s.gauges[0].v = s.t / dur; o.update?.(s, dt, i);
      if (s.t >= dur) return { won: true, score: clamp(1 - s.hits * 0.15, 0.3, 1), hits: s.hits };
    },
    bot: (s, i) => {
      let fx = (c[0] - a.pos[0]) * 0.15, fz = (c[2] - a.pos[2]) * 0.15, danger = false;
      for (const z of hz) { const dx = a.pos[0] - z.pos[0], dz = a.pos[2] - z.pos[2], l = Math.hypot(dx, dz); if (l < rad * 1.8) { danger = true; const ux = l > 0.05 ? dx / l : 1, uz = l > 0.05 ? dz / l : 0; fx += ux * 2 - uz * 0.8; fz += uz * 2 + ux * 0.8; } }
      if (!danger && o.botGoal) { const t = o.botGoal(s); if (t) { fx = t[0] - a.pos[0]; fz = t[2] - a.pos[2]; } }
      const l = Math.hypot(fx, fz); if (l > 0.3) g.steerTo(fx / l, fz / l);
    },
    end: () => { a.speed = 0; for (const z of hz) z.obj?.remove?.(); } });
}

// ---------------------------------------------------------------- lane duel (food fight)
// Three lanes. o: { me, foe, lane(k, who)->pos, make(kind)->prop, hp, onHit(n), onHurt(n), onDodge }
export function duel(g, o) {
  const Q = T.duel, hp = o.hp || Q.hp, shots = []; let buf = 0;
  const kinds = o.kinds || ['food'];
  return game(g, { kind: 'duel', buttons: ['act'], labels: { act: o.label || 'Throw' },
    state: { text: o.text || '{move} to dodge, {act} to throw', lane: 1, fl: 1, x: 1, fx: 1, cool: 0, next: 1.6, fm: 1.2, lock: false, hp, ghost: hp, me: 1, tele: 0, aim: 1, n: 0, hurt: 0,
      gauges: [{ label: o.foeName || 'Opponent', v: 1, ghost: 1, color: C.red }, { label: o.meName || 'You', v: 1, color: C.green }],
      cues: (c, w, h, s, g) => { if (s.tele > 0) { const [x, y, d] = project(g, o.lane(s.aim, 'me'), w, h); if (d > 0) { ring(c, x, y, 34, C.red, 5, s.tele / Q.telegraphSec); arrow(c, x, y, 14, 'down', C.red); } } mark(c, g, w, h, o.lane(s.lane, 'foe'), 22, s.lane === s.fl ? C.gold : 'rgba(255,255,255,0.5)'); } },
    update: (s, dt, g, i) => {
      if (s.t > 7) s.text = '';
      if (Math.abs(i.x) < 0.3) s.lock = false; else if (Math.abs(i.x) > 0.5 && !s.lock) { s.lock = true; const nl = clamp(s.lane + Math.sign(i.x), 0, 2); if (nl !== s.lane) { s.lane = nl; g.sound('whoosh', { vol: 0.3 }); } }
      s.x = damp(s.x, s.lane, Q.moveRespPerSec, dt); s.fx = damp(s.fx, s.fl, 8, dt);
      o.me.pos = o.stand(s.x, 'me'); o.foe.pos = o.stand(s.fx, 'foe');
      s.cool -= dt; buf = hit(i) ? T.inputBufferSec : buf - dt;
      const rage = 1 + (1 - s.hp / hp) * 0.5;
      if (buf > 0 && s.cool <= 0) { buf = 0; s.cool = Q.throwCoolSec; const kind = g.rand.pick(kinds); o.me.play('throw', { dur: 0.4, upper: true, hitAt: 0.15 }); g.sound('whoosh', { vol: 0.5, rate: 1.2 }); shots.push({ mine: true, lane: s.lane, t: 0, T: Q.flySec, a: o.lane(s.x, 'me'), b: o.lane(s.lane, 'foe'), kind, p: o.make(kind) }); }
      if ((s.fm -= dt) <= 0 && s.tele <= 0) { s.fm = Q.foeMoveSec / rage * g.rand.range(0.7, 1.3); s.fl = g.rand.chance(0.6) ? (s.fl + g.rand.int(1, 2)) % 3 : s.lane; }
      if (s.tele > 0) { if ((s.tele -= dt) <= 0) { const kind = g.rand.pick(kinds); o.foe.play('throw', { dur: 0.5, upper: true, hitAt: 0.15 }); g.sound('whoosh', { vol: 0.5, rate: 0.9 }); shots.push({ mine: false, lane: s.aim, t: 0, T: Q.foeFlySec / (0.8 + 0.2 * rage) * (0.8 + 0.2 * wide(g)), a: o.lane(s.fx, 'foe'), b: o.lane(s.aim, 'me'), kind, p: o.make(kind) }); } }
      else if ((s.next -= dt) <= 0) { s.next = g.rand.range(...Q.foeGapSec) / (press(g) * rage); s.tele = Q.telegraphSec * wide(g); s.aim = s.n++ === 0 ? (s.lane + 1) % 3 : s.lane; o.foe.play('windup', { dur: s.tele, upper: true }); g.sound('prompt_ready', { vol: 0.3, rate: 0.7 }); }
      for (let k = shots.length - 1; k >= 0; k--) {
        const q = shots[k]; q.t += dt / q.T; const u = Math.min(1, q.t); q.p.pos = mix(q.a, q.b, u); q.p.pos[1] += Math.sin(u * Math.PI) * (o.arc ?? 0.8); q.p.rot[0] += dt * 12;
        if (q.t < 1) continue; shots.splice(k, 1); q.p.remove();
        if (q.mine) { if (Math.abs(s.fx - q.lane) < 0.6) { s.hp--; g.score(60); g.hitstop(T.hitStopSec); g.shake(0.2); g.sound('splat', { rate: 0.9 + g.rand() * 0.3 }); g.fx('food_splat', { pos: q.b }); o.foe.play('hit', { upper: true }); o.onHit?.(hp - s.hp, q); s.fm = Math.min(s.fm, 0.5); } else { g.sound('splat', { vol: 0.3 }); g.fx('food_splat', { pos: q.b, scale: 0.6 }); } }
        else if (Math.abs(s.x - q.lane) < 0.55) { s.me = Math.max(0.1, s.me - Q.hurt * press(g)); s.hurt++; g.shake(0.4); g.post.hurt = 0.4; g.postGoal.hurt = 0; g.sound('splat'); g.fx('food_splat', { pos: q.b }); o.me.play('hit', { upper: true }); o.onHurt?.(s.hurt, q); }
        else { g.score(20); g.fx('food_splat', { pos: q.b, scale: 0.6 }); o.onDodge?.(q); }
      }
      s.me = Math.min(1, s.me + Q.regenPerSec * dt); s.ghost = damp(s.ghost, s.hp, 3, dt);
      Object.assign(s.gauges[0], { v: s.hp / hp, ghost: s.ghost / hp }); s.gauges[1].v = s.me;
      if (s.t > 60) s.fm = 5;
      o.update?.(s, dt);
      if (s.hp <= 0) return { won: true, score: clamp(1 - s.hurt * 0.1, 0.3, 1), hurt: s.hurt };
    },
    bot: (s, i) => {
      const bad = new Set(shots.filter(q => !q.mine).map(q => q.lane)); if (s.tele > 0) bad.add(s.aim);
      let want = s.fl; if (bad.has(want)) want = [s.lane, s.lane - 1, s.lane + 1, 0, 1, 2].find(l => l >= 0 && l < 3 && !bad.has(l)) ?? s.lane;
      if (want !== s.lane && !s.lock) i.x = Math.sign(want - s.lane);
      if (s.lane === s.fl && s.cool <= 0) i.tap('act');
    },
    end: () => { for (const q of shots) q.p.remove(); } });
}

// ---------------------------------------------------------------- stealth
// Reach `to` without filling the suspicion meter. watchers: [{ a, range, fov, sweep, path }]. Being noticed nudges rather than fails, unless o.fail.
export async function sneak(g, o) {
  const Q = T.sneak, p = g.player; let v = 0, caught = 0, cool = 0;
  g.abilities('sneak');
  let live = true;
  const W = o.watchers.map((w, k) => ({ range: Q.rangeM, fov: Q.fovRad, sweep: 0.8, ...w, base: w.a.yaw, ph: k * 1.9, leg: 0 }));
  for (const w of W) if (w.path) g.side(async () => { while (live) { await w.a.go(w.path[w.leg++ % w.path.length], { speed: 1.3 }); await g.wait(w.pause || 1.5); } });
  const ov = g.overlay({ kind: 'cones', paint: (c, w, h, s, g) => {
    for (const q of W) { if (q.off) continue; const r = q.range * (p.crouch ? Q.crouchMul : 1), o0 = project(g, [q.a.pos[0], 0.05 + q.a.pos[1], q.a.pos[2]], w, h); if (o0[2] < 0.2) continue;
      c.beginPath(); c.moveTo(o0[0], o0[1]); for (let k = 0; k <= 8; k++) { const an = q.a.yaw - q.fov / 2 + (q.fov * k) / 8, e = project(g, [q.a.pos[0] + Math.sin(an) * r, q.a.pos[1] + 0.05, q.a.pos[2] + Math.cos(an) * r], w, h); if (e[2] > 0.2) c.lineTo(e[0], e[1]); } c.closePath();
      c.fillStyle = q.sees ? 'rgba(255,80,60,0.35)' : 'rgba(255,220,120,0.16)'; c.fill(); c.strokeStyle = q.sees ? C.red : 'rgba(255,220,120,0.5)'; c.lineWidth = 2; c.stroke(); }
  } });
  let t = 0;
  const stop = g.every(dt => {
    t += dt; cool -= dt; let seen = null;
    for (const q of W) {
      if (q.off) continue; if (!q.path && q.sweep && !q.hold) q.a.yaw = q.base + Math.sin(t * (q.rate || 0.6) + q.ph) * q.sweep;
      const d = flatDist(q.a.pos, p.pos); let an = Math.abs(yawTo(q.a.pos, p.pos) - q.a.yaw) % (Math.PI * 2); if (an > Math.PI) an = Math.PI * 2 - an;
      q.sees = !g.cine && d < q.range * (p.crouch ? Q.crouchMul : 1) * (0.85 + 0.15 * press(g)) && an < q.fov / 2; if (q.sees) seen = q;
    }
    if (cool > 0) seen = null;
    v = clamp(v + (seen && !g.auto ? Q.fillPerSec * press(g) : -Q.drainPerSec) * dt);
    g.meter(o.meter || 'Suspicion', v, { color: C.red });
    if (v >= 1) { caught++; v = 0.3; cool = 3; g.sound('sting_comic'); if (o.fail && caught > o.fail) g.fail(o.failText || 'Spotted!'); o.onCaught?.(seen.a, caught); }
  });
  g.hint('{sneak} to tiptoe. Stay out of the lit cones.', 6);
  for (const leg of [].concat(Array.isArray(o.to) && typeof o.to[0] === 'number' ? [o.to] : o.to)) await g.reach(leg, { text: o.text || 'Sneak past', r: o.r || 1.5 });
  live = false; stop(); g.meter(null); if (g.ui.overlay === ov) g.overlay(null); p.crouch = false; for (const w of W) if (w.path) w.a.halt();
  g.score(Math.max(50, 200 - caught * 50)); g.feat?.(1 - caught * 0.25); return { won: true, score: clamp(1 - caught * 0.25), caught };
}

// ---------------------------------------------------------------- herding
// Walk behind a reluctant actor to push it toward a goal.
export function herd(g, a, to, o = {}) {
  const Q = T.herd, goal = g.locate(to).pos, d0 = flatDist(a.pos, goal) || 1; let t = 0, balk = 0, mem = { t: 0 };
  g.goal(o.text || 'Herd them along', goal);
  return g.task(dt => {
    t += dt; mem.t += dt; const p = g.player, d = flatDist(a.pos, p.pos), left = flatDist(a.pos, goal);
    g.meter(o.gauge || 'Progress', 1 - left / d0);
    if (g.quick && t > 1.5) { a.place(goal); return { value: { won: true, score: 1 } }; }
    balk -= dt;
    if (d < Q.pushM && balk <= 0) {
      let fx = (a.pos[0] - p.pos[0]) / (d || 1), fz = (a.pos[2] - p.pos[2]) / (d || 1); const gx = (goal[0] - a.pos[0]) / (left || 1), gz = (goal[2] - a.pos[2]) / (left || 1);
      const pull = 0.55 + clamp(t / 40) * 0.4; fx = lerp(fx, gx, pull); fz = lerp(fz, gz, pull); const l = Math.hypot(fx, fz) || 1;
      a.pos = [a.pos[0] + (fx / l) * Q.fleeMps * dt, a.pos[1], a.pos[2] + (fz / l) * Q.fleeMps * dt]; g.world.push(a.pos, Math.min(a.radius, 0.35), 1.5);
      a.yaw = dampAngle(a.yaw, Math.atan2(fx, fz), 8, dt); a.speed = Q.fleeMps; a.facing = null;
      if (o.balk && g.rand() < dt * o.balk) { balk = 1.2; o.onBalk?.(a); }
    } else { a.speed = damp(a.speed, 0, 10, dt); if (balk <= 0) a.yaw = dampAngle(a.yaw, yawTo(a.pos, p.pos), 3, dt); }
    o.update?.(1 - left / d0, dt);
    if (t > 45 && left >= (o.r || 1.2)) { const u = Math.min(1, (Q.wanderMps * 2 * dt) / left); a.pos = mix(a.pos, goal, u); a.yaw = yawTo(a.pos, goal); a.speed = Q.wanderMps * 2; }
    return left < (o.r || 1.2) ? { value: { won: true, score: 1 } } : false;
  }, { kind: 'herd', bot: () => { const l = flatDist(a.pos, goal) || 1; const b = [a.pos[0] - ((goal[0] - a.pos[0]) / l) * 1.2, a.pos[1], a.pos[2] - ((goal[2] - a.pos[2]) / l) * 1.2]; const p = g.player.pos, dx = b[0] - p[0], dz = b[2] - p[2], m = Math.hypot(dx, dz); if (m > 0.2) g.steerTo(dx / m, dz / m); if (mem.t > 30) a.place(goal); },
    end: () => { a.speed = 0; g.meter(null); g.goal(''); } });
}

// ---------------------------------------------------------------- carrying
// Fetch items one at a time and bring them to a drop point. items: [{ prop, label, onGet, onDrop }]. o.held: a hand prop carried in place of the item.
export async function carry(g, items, drop, o = {}) {
  const left = [...items]; let n = 0; const a = g.player;
  while (left.length) {
    g.counter(o.counter || 'Loaded', n, items.length);
    const k = await g.useAny(Object.fromEntries(left.map((it, i) => [i, { at: it.at || it.prop.pos, label: it.label || 'Pick up', r: 2 }])), { text: o.text || 'Fetch the luggage' });
    const it = left.splice(+k, 1)[0]; a.play('pickup', { dur: 0.5 }); g.sound('pickup');
    let stop;
    if (o.held) { it.prop.show(false); a.hold(o.held); stop = () => { a.hold(null); it.prop.show(true); }; }
    else { stop = g.every(() => { it.prop.pos = a.at(0, a.height * (o.lift ?? 0.45), a.height * 0.32); it.prop.rot[1] = it.prop.yaw = a.yaw; }); a.play('carry', { loop: true, upper: true }); }
    await it.onGet?.(g, n);
    await g.use(drop, o.dropLabel || 'Load', { text: o.dropText || 'Carry it over', r: o.r || 2.8 });
    stop(); a.stopMove(); a.play('put_down', { dur: 0.5 }); g.sound('thud', { vol: 0.6 }); g.score(60); n++;
    g.counter(o.counter || 'Loaded', n, items.length); await it.onDrop?.(g, n);
  }
  g.counter(null);
}

// ---------------------------------------------------------------- flight through rings
export function fly(g, v, o) {
  const Q = { ...T.flight, ...(o.tune || {}) }, R = o.route, to = o.to || R.len - 2, rings = [], marks = [...(o.marks || [])];
  let k = 0; for (let d = 60; d < to - 60; d += o.every || 45) { const x = Math.sin(k * 1.3) * Q.spanM * 0.7, y = Math.cos(k * 0.9) * Q.spanM * 0.4; k++; const p = R.side(d, x, y); rings.push({ d, x, y, p, obj: o.makeRing?.(p, R.yaw(d)) }); }
  const fire = s => { while (marks.length && marks[0][0] <= s.d) marks.shift()[1](s); };
  const put = s => { const fade = clamp((to - s.d) / 60); v.pos = R.side(s.d, s.x * fade, s.y * fade); v.yaw = v.rot[1] = R.yaw(s.d) - s.vx * 0.02; v.rot[2] = s.vx * 0.03; const a = R.at(s.d - 2), b = R.at(s.d + 2); v.rot[0] = -Math.atan2(b[1] - a[1], 4) * 0.7 - s.vy * 0.015; };
  return game(g, { kind: 'fly', buttons: ['sprint'], labels: { sprint: 'Boost' }, tap: false,
    state: { text: o.text || 'Steer through the rings with {move}', d: 0, x: 0, y: 0, vx: 0, vy: 0, v: Q.speedMps * 0.5, got: 0, gauges: [{ label: '', v: 0, color: C.pink }],
      cues: (c, w, h, s, g) => { const r = rings.find(r => !r.done); if (r) mark(c, g, w, h, r.p, 30, C.pink); } },
    init: s => { put(s); let cp = null; g.cam.drive((cam, dt, rdt) => { if (o.cam && o.cam(cam, s, dt) !== false) { cp = null; return; } const want = R.side(Math.max(0, s.d - Q.camBackM), s.x * 0.6, Q.camUpM + s.y * 0.6); if (s.d < Q.camBackM) { const y = R.yaw(0); want[0] -= Math.sin(y) * (Q.camBackM - s.d); want[2] -= Math.cos(y) * (Q.camBackM - s.d); } cp = cp && rdt ? mix(cp, want, 1 - Math.exp(-8 * rdt)) : want; cam.pos = [...cp]; cam.look = R.side(s.d + 14, s.x * 0.8, s.y * 0.8); cam.fov = 60; cam.roll = -s.vx * 0.006; }); },
    update: (s, dt, g, i) => {
      if (s.t > 6) s.text = '';
      s.v = damp(s.v, Q.speedMps * (i.down.sprint ? 1.4 : 1) * (0.35 + 0.65 * clamp((to - s.d) / 50)), 2, dt);
      s.vx = damp(s.vx, i.x * Q.steerMps, 5, dt); s.vy = damp(s.vy, i.y * Q.steerMps * 0.8, 5, dt);
      s.x = clamp(s.x + s.vx * dt, -Q.spanM, Q.spanM); s.y = clamp(s.y + s.vy * dt, -Q.spanM * 0.6, Q.spanM * 0.6);
      s.d = Math.min(to, s.d + s.v * dt); put(s); v.speed = s.v;
      for (const r of rings) if (!r.done && r.d <= s.d) { r.done = true; if (Math.hypot(r.x - s.x, r.y - s.y) < Q.ringR * (0.8 + 0.2 * wide(g))) { s.got++; g.score(80); g.stats.coins++; blip(g, 'sparkle', s.got); g.fx('magic_burst', { pos: r.p, color: '#ff8fc8' }); o.onRing?.(s.got); } r.obj?.remove(); }
      s.gauges[0].v = s.d / to; fire(s); o.update?.(s, dt);
      if (s.d >= to) return { won: true, score: rings.length ? s.got / rings.length : 1, got: s.got };
    },
    finish: s => { s.d = to; put(s); fire(s); },
    bot: (s, i) => { const r = rings.find(r => !r.done); const tx = r ? r.x : 0, ty = r ? r.y : 0; i.x = clamp((tx - s.x) * 0.5, -1, 1); i.y = clamp((ty - s.y) * 0.5, -1, 1); },
    end: () => { v.speed = 0; v.rot[0] = v.rot[2] = 0; v.sync(); for (const r of rings) r.obj?.remove(); g.cam.roll = 0; } });
}

// ---------------------------------------------------------------- hold your nerve
// A meter drains; hold to recover, but holding too long overheats. Pokes arrive on a schedule. o: { dur, pokes:[[t,fn]], }
export function nerve(g, o = {}) {
  const Q = T.calm, dur = o.dur || 14, pokes = [...(o.pokes || [])];
  return game(g, { kind: o.kind || 'nerve', stick: false, buttons: ['act'], labels: { act: o.label || 'Breathe' }, tap: false,
    state: { text: o.text || 'Hold {act} to keep calm. Let go before you run out of breath.', v: 0.7, br: 1, tired: false, low: 0, gauges: [{ label: o.gauge || 'Patience', v: 0.7, color: C.green }, { label: o.gauge2 || 'Breath', v: 1, color: C.blue }], cues: o.cues },
    update: (s, dt, g, i) => {
      while (pokes.length && pokes[0][0] <= s.t) { pokes.shift()[1](s); s.v -= Q.pokeCost * press(g); }
      const on = held(i) && !s.tired;
      if (on) { s.v += Q.breathePerSec * dt; s.br -= dt / Q.breathSec; if (s.br <= 0) { s.br = 0; s.tired = true; g.sound('breath', { vol: 0.5 }); } if (!s.was) g.sound(o.sound || 'breath', { vol: 0.35 }); }
      else { s.br = Math.min(1, s.br + dt / (Q.breathSec * 0.8)); if (s.tired && s.br > 0.5) s.tired = false; }
      s.was = on; s.v = clamp(s.v - (o.drain || Q.drainPerSec) * press(g) * dt * (0.7 + s.t / dur * 0.6));
      if (s.v < 0.15) { s.low += dt; if (!s.warned) { s.warned = true; o.onLow?.(s); } } else if (s.v > 0.4) s.warned = false;
      s.gauges[0].v = s.v; s.gauges[0].color = s.v < 0.3 ? C.red : C.green; s.gauges[1].v = s.br; s.gauges[1].color = s.tired ? C.dim : C.blue;
      o.update?.(s, dt, on);
      if (s.t >= dur || (o.breakable && s.low > 2.5)) return { won: true, score: clamp(1 - s.low / 5, 0.2, 1) };
    },
    finish: s => { while (pokes.length) pokes.shift()[1](s); },
    bot: (s, i) => { if (s.v < 0.6 && !s.tired && s.br > 0.3) i.press('act'); if (s.v > 0.9 || s.br < 0.15 || s.tired) i.release('act'); } });
}

// ---------------------------------------------------------------- pick the right one of several
// Cycle through options laid out in a row and confirm. o: { items:[{label, pos}], rounds:[{want, text, ask}], onPick(item, ok, round) }
export function choose3(g, o) {
  const n = o.items.length;
  const where = it => (typeof it.pos === 'function' ? it.pos() : it.pos);
  // The option nearest a pointer position, if close enough.
  const under = (s, ptr) => { const [w, h] = s.size; let best = -1, bd = Math.max(60, h * 0.12); o.items.forEach((it, k) => { const [x, y, d] = project(g, where(it), w, h), e = Math.hypot(x - ptr[0] * w, y - ptr[1] * h); if (d > 0.1 && e < bd) { bd = e; best = k; } }); return best; };
  const move = (s, k) => { if (k === s.k || k < 0) return; s.k = k; g.sound('ui_move', { vol: 0.5 }); o.onMove?.(o.items[k], k); };
  return game(g, { kind: o.kind || 'select', buttons: ['act', 'special'], labels: { act: o.label || 'Choose', special: 'Next' }, tap: false,
    state: { text: '', r: 0, k: o.start ?? Math.floor(n / 2), lock: false, miss: 0, wait: 0, size: [1280, 720], seen: null, pips: [0, o.rounds.length],
      cues: (c, w, h, s, g) => { s.size = [w, h]; o.items.forEach((it, k) => { const [x, y, d] = project(g, where(it), w, h); if (d < 0.1) return; if (k === s.k) { ring(c, x, y, 30, C.gold, 5); arrow(c, x, y - 48 + Math.sin(s.t * 6) * 4, 12, 'down', C.gold); } else ring(c, x, y, 14, 'rgba(255,255,255,0.45)', 2); }); } },
    init: s => { g.input.pointer = null; ask(s); },
    update: (s, dt, g, i) => {
      s.wait -= dt; const R = o.rounds[s.r];
      if (Math.abs(i.x) < 0.3) s.lock = false; else if (Math.abs(i.x) > 0.5 && !s.lock) { s.lock = true; move(s, (s.k + Math.sign(i.x) + n) % n); }
      if (i.take('special')) move(s, (s.k + 1) % n);
      let tapped = false;
      if (i.pointer && i.pointer !== s.seen && !g.auto) {
        s.seen = i.pointer; const k = under(s, i.pointer);
        // A tap picks an option and a second tap confirms it; a mouse selects by hovering.
        if (i.device === 'touch') { if (k >= 0 && k === s.k) tapped = true; i.pointer = null; }
        move(s, k);
      }
      s.text = `${R.text}  ‹ ${o.items[s.k].label} ›`;
      if (s.wait <= 0 && (hit(i) || tapped)) {
        const ok = R.want === undefined || R.want === s.k || (Array.isArray(R.want) && R.want.includes(s.k));
        o.onPick?.(o.items[s.k], ok, s.r, s.k); s.wait = o.pause ?? 0.8;
        if (ok || o.any || ++s.tries >= (o.tries || 2)) { if (ok) { g.score(80); g.sound('prompt_hit', { vol: 0.6 }); } else g.sound('prompt_miss', { vol: 0.5 }); if (!ok) s.miss++; s.r++; s.pips[0] = s.r; if (s.r >= o.rounds.length) return { won: true, score: clamp(1 - s.miss / o.rounds.length, 0.2, 1), miss: s.miss }; ask(s); }
        else { s.miss += 0.5; g.sound('prompt_miss', { vol: 0.5 }); }
      }
    },
    bot: (s, i) => { if (s.wait > 0 || s.t < 0.6) return; const R = o.rounds[s.r], w = Array.isArray(R.want) ? R.want[0] : R.want ?? s.k; if (w !== s.k) { if (!s.lock) i.x = 1; } else i.tap('act'); } });
  function ask(s) { s.tries = 0; o.rounds[s.r].ask?.(s); }
}
