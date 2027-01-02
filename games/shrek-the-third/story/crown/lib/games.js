// Custom mechanics used across the crown chapters. Each resolves { won, score } like g.game.
import { TUNE, ease, pace } from './tune.js';
import { drawStd, GOLD, GREEN, RED, reticle, ringAt, timer } from './draw.js';
import { clamp, lerp, dist, dist2, local, yawTo, damp, dampAngle, mix3, spline, pathLength, approach } from '../../../core/math.js';
import { project } from '../../../core/layout.js';
import { keepInView, isTall } from './portrait.js';

const K = kind => (kind.startsWith('c-') ? { kind, model: kind } : { kind });
const ANY = ['attack', 'use', 'jump'];
export const hit = (i, acts = ANY) => { let h = false; for (const a of acts) if (i.consume(a)) h = true; return h; };
export const held = (i, acts = ANY) => acts.some(a => i.down[a]);
export const tapper = (rate = 9, a = 'attack') => (s, i, g, t) => { const k = Math.floor(s.t * rate); if (k !== t.k) { t.k = k; i.tap(a); } };

// Wrapper: objective, hint, scoring and cleanup.
export function activity(g, kind, o, def) {
  if (o.text) g.objective(o.text); if (o.hint) g.hint(o.hint, o.hintSec || 6);
  if (def.control !== 'walk') keepInView(g, null);
  const up = def.update, fin = def.end;
  // On foot, custom mechanics own the buttons.
  const prev = g.heroOpts || {}, calm = def.control === 'walk' && !o.fight && g.player;
  if (calm) { g.heroOpts = { ...prev, noFight: true, keepHp: true }; g.play.possess(g.player, g.heroOpts); }
  return g.activity({ kind: 'c-' + kind, control: 'none', touch: [], ...def, state: { draw: drawStd, ...(def.state || {}) },
    update: (s, dt, g2, i) => { const r = up(s, dt, g2, i); o.onTick?.(g, s, dt); return r; },
    end: (s, g2) => { fin?.(s, g2); if (calm && g.player) { g.heroOpts = prev; g.play.possess(g.player, { ...prev, keepHp: true }); } if (o.text) g.objective(''); g.meter(null); g.counter(null); g.ui.markers = []; g.ui.marker = null; if (o.hint) g.hint(''); },
  }).then(r => {
    const score = clamp(typeof r === 'number' ? r : r?.score ?? 1);
    g.score(Math.round(score * 250), 'game'); if (score > 0.9) g.stats.perfect++;
    if (score < (o.pass ?? 0) && o.fail) return g.fail(o.fail);
    return { won: score >= (o.pass ?? 0.4), score, ...(typeof r === 'object' ? r : {}) };
  });
}

// ---------------------------------------------------------------- timing gauge
// A needle sweeps; press inside the zone. {rounds, label, speed, zone, onStep(g,i,ok,perfect), need}
export function timing(g, o = {}) {
  const n = g.quick ? Math.min(2, o.rounds || 3) : o.rounds || 3, z = (o.zone || TUNE.gaugeZoneFrac) * ease(g), sp = (o.speed || TUNE.gaugeSpeed) * pace(g);
  const B = { label: o.label || 'Now!', v: 0, lo: 0.4, hi: 0.6 };
  const place = s => { const c = o.center ?? g.rand.range(0.3, 0.75), w = z * (1 - (o.shrink || 0) * s.i / n); B.lo = c - w / 2; B.hi = c + w / 2; B.core = [c - TUNE.gaugePerfectFrac / 2, c + TUNE.gaugePerfectFrac / 2]; };
  return activity(g, 'timing', { hint: `Press {attack} when the needle is in the green`, ...o }, {
    touch: ['attack'], tap: true, labels: { attack: o.button || 'Go' }, state: { i: 0, good: 0, miss: 0, ph: 0, lock: 0.4, gauges: [B], pips: [0, n], wait: 0 },
    init: place,
    update(s, dt, g, i) {
      s.ph += dt * sp * (1 + (o.ramp || 0.1) * s.i); B.v = 0.5 - 0.5 * Math.cos(s.ph * Math.PI); s.wait += dt;
      if ((s.lock -= dt) > 0) { hit(i); return; }
      const auto = o.limit && s.wait > o.limit;
      if (hit(i) || auto) {
        const ok = !auto && B.v >= B.lo && B.v <= B.hi, perfect = ok && B.v >= B.core[0] && B.v <= B.core[1];
        s.lock = o.lock ?? TUNE.gaugeLockSec; s.wait = 0;
        if (ok) { g.sfx('prompt_hit', { rate: 1 + s.i * 0.08 }); s.good++; } else { g.sfx('prompt_miss'); s.miss++; }
        o.onStep?.(g, s.i, ok, perfect);
        if (ok || !o.strict || s.miss > (o.mercy ?? 3)) { s.i++; s.pips[0] = s.i; if (s.i >= n) return { score: s.good / (n + (o.strict ? s.miss : 0)), good: s.good, miss: s.miss }; place(s); }
      }
    },
    bot(s, i) { if (s.lock <= 0 && Math.abs(B.v - (B.lo + B.hi) / 2) < 0.04) i.tap('attack'); },
  });
}

// ---------------------------------------------------------------- hold to charge, release in the zone
export function charge(g, o = {}) {
  const n = g.quick ? 1 : o.rounds || 1, z = (o.zone || 0.25) * ease(g), c = o.center || 0.72;
  const B = { label: o.label || 'Hold, then release', v: 0, lo: c - z / 2, hi: Math.min(1, c + z / 2) };
  return activity(g, 'charge', { hint: 'Hold {attack} to build up, release in the green', ...o }, {
    touch: ['attack'], tap: true, labels: { attack: o.button || 'Hold' }, state: { i: 0, good: 0, tries: 0, on: false, gauges: [B], lock: 0.3 },
    update(s, dt, g, i) {
      if ((s.lock -= dt) > 0) return;
      const h = held(i) || (g.auto && s.botHold);
      if (h) { s.on = true; B.v = Math.min(1, B.v + dt / (o.sec || TUNE.chargeSec)); }
      o.onCharge?.(g, B.v, s);
      if (s.on && (!h || B.v >= 1)) {
        s.on = false; const ok = B.v >= B.lo && B.v <= B.hi; s.tries++; s.lock = 0.5;
        g.sfx(ok ? 'prompt_hit' : 'prompt_miss'); if (ok) s.good++;
        o.onStep?.(g, s.i, ok, B.v);
        if (ok || !o.strict || s.tries > 2) { s.i++; s.tries = 0; }
        B.v = 0; s.botHold = false;
        if (s.i >= n) return { score: Math.max(0.3, s.good / n) };
      }
    },
    bot(s) { if (s.lock <= 0) s.botHold = B.v < c; },
  });
}

// ---------------------------------------------------------------- herding on foot
// Touch (or swat) wandering actors. {actors, need, flee, swat, onGet(g,a,i), dur, area:[x0,z0,x1,z1], center, radius}
export function herd(g, o) {
  const list = o.actors.map(a => ({ a, got: false, run: 0, rest: 0, t: g.rand() * 2, home: [...a.pos] })), need = Math.min(o.need || list.length, list.length);
  const D = o.dur ? g.dur(o.dur, 6) : 0, pl = g.player, reach = (o.reach || TUNE.herdReachM) + pl.radius;
  const clampA = p => { if (o.area) { p[0] = clamp(p[0], o.area[0], o.area[2]); p[2] = clamp(p[2], o.area[1], o.area[3]); } return g.world.spot(p, 0.3); };
  const get = (s, m) => { m.got = true; s.got++; m.a.stop(); g.sfx(o.sfx || 'pickup', { at: m.a }); g.score(20, 'herd'); if (o.onGet) o.onGet(g, m.a, s.got - 1); else { g.fx('poof', { pos: m.a.chest, scale: 0.6 }); m.a.remove(); } };
  return activity(g, 'herd', o, {
    control: 'walk', touch: o.swat ? ['attack', 'jump'] : ['jump'], labels: { attack: o.swat || 'Swat' }, state: { got: 0, cool: 0 },
    update(s, dt, g, i) {
      s.cool -= dt; let swung = false;
      if (o.swat && s.cool <= 0 && (i.consume('attack') || i.consume('use'))) { swung = true; s.cool = 0.3; pl.anim(o.anim || 'shove', { dur: 0.4 }); g.sfx('whoosh', { vol: 0.5 }); }
      for (const m of list) {
        if (m.got) continue; const a = m.a, d = dist2(a.pos, pl.pos) - a.radius;
        if (o.swat ? swung && d < reach + 0.8 : d < reach) { if (o.swat) pl.yaw = yawTo(pl.pos, a.pos); get(s, m); continue; }
        if (o.still) continue;
        const fl = a.mode !== 'ground';
        if (o.flee && d < (o.fleeR || TUNE.herdFleeM) && m.rest <= 0) {
          m.run += dt; if (m.run > TUNE.herdTireSec) { m.rest = TUNE.herdRestSec; m.run = 0; a.stop(); g.fx('sweat', { pos: a.top }); continue; }
          if ((m.t -= dt) <= 0 || !a.goal) {
            m.t = 0.5; let y = yawTo(pl.pos, a.pos) + g.rand.range(-0.7, 0.7), to;
            for (let k = 0; k < 6; k++) { to = [a.pos[0] + Math.sin(y) * 4, a.pos[1], a.pos[2] + Math.cos(y) * 4]; const q = fl ? to : clampA(to); if (o.area && fl) { q[0] = clamp(q[0], o.area[0], o.area[2]); q[2] = clamp(q[2], o.area[1], o.area[3]); } if (dist2(q, a.pos) > 2) { to = q; break; } y += 1.1; to = q; }
            a.go(to, { speed: (o.flee === true ? TUNE.herdFleeMps : o.flee) * pace(g), timeout: 2 });
          }
        } else {
          m.rest -= dt; m.run = Math.max(0, m.run - dt * 0.5);
          if (!a.goal && m.rest <= 0 && (m.t -= dt) <= 0) { m.t = g.rand.range(0.8, 2.5); const an = g.rand() * 6.28, r = o.roam ?? 2.5; let to = [m.home[0] + Math.sin(an) * r, m.home[1], m.home[2] + Math.cos(an) * r]; if (!fl) to = clampA(to); else if (o.area) { to[0] = clamp(to[0], o.area[0], o.area[2]); to[2] = clamp(to[2], o.area[1], o.area[3]); } a.go(to, { speed: o.roamSpeed || TUNE.herdWanderMps, timeout: 4 }); }
        }
      }
      g.counter(o.count || 'Caught', s.got, need);
      g.ui.markers = list.filter(m => !m.got).slice(0, 5).map(m => ({ target: m.a }));
      if (D) g.meter(o.label || 'Time', 1 - s.t / D);
      if (s.got >= need || (D && s.t >= D)) return { score: s.got / need, got: s.got };
    },
    bot(s, i, g, t) {
      const m = list.filter(m => !m.got).sort((a, b) => dist2(a.a.pos, pl.pos) - dist2(b.a.pos, pl.pos))[0]; if (!m) return;
      if (t.m !== m) { t.m = m; t.wp = null; t.walked = 0; t.stuck = 0; t.since = s.t; }
      if (o.swat && dist2(m.a.pos, pl.pos) - m.a.radius < reach) { i.tap('attack'); return; }
      if (s.t - t.since > 12) { get(s, m); return; }
      g.botWalk(m.a, t);
    },
    end() { for (const m of list) if (!m.got && !m.a.removed) m.a.stop(); },
  });
}

// ---------------------------------------------------------------- fetch and carry
// {items:[{from, prop|actor, label, kind}], to, dropLabel, onPick, onDrop, need}
export function ferry(g, o) {
  const items = o.items.map((it, i) => ({ ...it, i, st: 0 })), need = o.need || items.length, pl = g.player, R = o.r || TUNE.carryReachM;
  const where = it => (it.actor ? it.actor : it.from || it.prop);
  const dest = it => it.to || o.to;
  return activity(g, 'ferry', o, {
    control: 'walk', touch: ['jump'], state: { got: 0, cur: null },
    update(s, dt, g, i) {
      g.counter(o.count || 'Delivered', s.got, need);
      let near = null;
      if (!s.cur) {
        let bd = 1e9; for (const it of items) if (!it.st) { const d = dist2(pl.pos, g.where(where(it)).pos); if (d < (it.r || R) + pl.radius && d < bd) { bd = d; near = it; } }
        g.ui.markers = items.filter(it => !it.st).map(it => ({ target: where(it), label: it.label })); g.ui.marker = null;
        g.ui.prompt = near ? { action: 'use', label: near.label || 'Pick up' } : null;
        if (near && (i.consume('use') || o.auto)) {
          s.cur = near; near.st = 1; g.sfx('grab'); pl.anim('pickup', { speed: 1.6 });
          if (near.actor) near.actor.attach(pl, near.off || [0, pl.height * 0.5, pl.radius + 0.2], { socket: near.socket, base: near.base || 'carried' });
          if (near.prop) { near.prop.set({ solid: false }); }
          if (near.held) pl.hold(near.held);
          stance(g, o.carryPose || 'carry'); o.onPick?.(g, near);
        }
      } else {
        const it = s.cur, to = dest(it);
        if (it.prop) { it.prop.pos = pl.at(...(it.off || [0, pl.height * 0.45, pl.radius + 0.25])); it.prop.rot[1] = it.prop.yaw = pl.yaw; }
        g.ui.markers = []; g.ui.marker = { target: to, label: it.dropLabel || o.dropLabel || '' };
        const ok = dist2(pl.pos, g.where(to).pos) < (o.dropR || R) + pl.radius;
        g.ui.prompt = ok ? { action: 'use', label: it.dropLabel || o.dropLabel || 'Put down' } : null;
        if (ok && (i.consume('use') || o.auto)) {
          it.st = 2; s.cur = null; s.got++; stance(g, null); pl.anim('give', { speed: 1.5 }); if (it.held) pl.hold(null);
          if (it.actor) it.actor.attach(null, null, { base: 'idle' });
          g.sfx(o.sfx || 'thud'); g.score(30, 'ferry'); o.onDrop?.(g, it, s.got - 1);
        }
      }
      if (s.got >= need) return { score: 1 };
    },
    bot(s, i, g, t) {
      const tgt = s.cur ? dest(s.cur) : (() => { const it = items.filter(x => !x.st).sort((a, b) => dist2(g.where(where(a)).pos, pl.pos) - dist2(g.where(where(b)).pos, pl.pos))[0]; return it && where(it); })();
      if (!tgt) return; if (t.m !== tgt) { t.m = tgt; t.wp = null; t.walked = 0; t.stuck = 0; }
      if (dist2(pl.pos, g.where(tgt).pos) < (s.cur ? o.dropR || R : R) * 0.8 + pl.radius) i.tap('use'); else g.botWalk(tgt, t);
    },
    end() { stance(g, null); },
  });
}

// Set the hero's walking stance.
export function stance(g, clip) { const o = { ...(g.heroOpts || {}), base: clip || undefined, keepHp: true }; g.heroOpts = o; g.play.possess(g.player, o); g.player.base = clip || 'idle'; }

// ---------------------------------------------------------------- side-step arena: catch or dodge
// The hero slides along a line. mode 'catch' | 'dodge'. {at, width, count, kind|kinds, bad, make(g,i,bad)->thing, onCatch, onHit, onMiss, fall, every, need}
export function lanes(g, o = {}) {
  const pl = g.player, w = g.where(o.at || pl), c = [...w.pos], yaw = o.yaw ?? w.yaw ?? pl.yaw, W = (o.width || 4) * (g.aspect < 1 ? 0.7 : 1);
  const n = g.quick ? 3 : o.count || 10, dodge = o.mode === 'dodge', H = o.height || 7, k = o.scale || 1;
  const every = (o.every || TUNE.catchEverySec) / pace(g), fall = (o.fall || TUNE.catchFallMps) * pace(g) * k, reach = (o.reach || TUNE.catchReachM) * ease(g) * k;
  const top = o.top ?? pl.height * 0.8;
  pl.place([...c, yaw + (o.face ?? Math.PI)]); const mode = pl.mode; pl.mode = 'fixed';
  const posOf = (x, y, f = 0) => local(c, yaw, x, y, f);
  keepInView(g, [posOf(-W, top), posOf(W, top)], { swing: false, pad: 0.4 * k });
  const kill = d => { d.done = true; if (d.keep) return; d.th?.remove(); d.mark?.remove(); };
  return activity(g, dodge ? 'dodge' : 'catch', { hint: dodge ? 'Move with {move} to dodge. {jump} rolls aside' : 'Move with {move} to catch', ...o }, {
    touch: dodge ? ['jump'] : [], labels: { jump: 'Roll' }, state: { x: 0, made: 0, good: 0, bad: 0, drops: [], next: 0.6, inv: 0, roll: 0, total: 0 },
    update(s, dt, g, i) {
      let vx = i.mx * TUNE.catchSpeedMps * k * (o.speed || 1);
      if (dodge) { if (s.roll <= 0 && hit(i, ['jump', 'dodge', 'attack'])) { s.roll = TUNE.dodgeRollSec; s.dir = Math.sign(i.mx) || (s.x > 0 ? -1 : 1); s.inv = 0.45; pl.anim('roll', { dur: 0.45 }); g.sfx('roll'); } if (s.roll > 0) { s.roll -= dt; vx = s.dir * TUNE.dodgeRollM * k / TUNE.dodgeRollSec; } }
      s.inv -= dt; s.x = clamp(s.x + vx * dt, -W, W); pl.pos = posOf(s.x, 0); pl.speed = Math.abs(vx) * 0.7; pl.moveDir = local([0, 0, 0], yaw, Math.sign(vx), 0, 0);
      if (s.made < n && (s.next -= dt) <= 0) {
        s.next = every * g.rand.range(0.8, 1.2) * (g.quick ? 0.4 : 1);
        const bad = dodge || (o.bad && s.made % (o.badEvery || 4) === 2);
        let x = dodge && s.made % 2 === 0 ? clamp(s.x + g.rand.range(-0.5, 0.5), -W, W) : g.rand.range(-W * 0.9, W * 0.9);
        if (!dodge && s.last !== undefined) x = clamp(x, s.last - W * 1.1, s.last + W * 1.1); s.last = x;
        const kind = bad && !dodge ? o.bad : Array.isArray(o.kinds) ? o.kinds[s.made % o.kinds.length] : o.kind || 'c-tomato';
        const d = { x, y: H, bad, i: s.made, t: 0, warn: dodge ? (o.warn || TUNE.dodgeWarnSec) * ease(g) : 0 };
        d.th = o.make ? o.make(g, s.made, bad, posOf(x, H)) : g.addProp('drop' + ++g.seq, { ...K(kind), pos: posOf(x, H), size: [0.5, 0.5, 0.5], scale: o.scales?.[kind] || o.dropScale || 1 });
        if (dodge || o.shadow !== false) d.mark = g.addProp('mark' + ++g.seq, { ...K(bad ? 'c-warn' : 'c-spot'), pos: posOf(x, 0.03), size: [1, 0.05, 1], scale: reach });
        if (!bad || dodge) s.total++;
        s.drops.push(d); s.made++;
      }
      for (const d of s.drops) {
        d.t += dt;
        if (o.from) {
          // Lobbed in from behind the camera: one arc that spans the warning and the fall.
          const T = (d.T ||= d.warn + H / (fall * 2.2)), u = Math.min(1, d.t / T);
          d.y = H * (1 - u);
          if (d.th) { d.th.pos = posOf(d.x, 0.3 * (1 - u) + H * 4 * u * (1 - u) * 0.8 + (u < 1 ? 0.4 * Math.sin(u * Math.PI) : 0), -o.from * (1 - u)); if (d.th.rot) d.th.rot[0] += dt * 7; }
        } else {
          if (d.warn > 0) { d.warn -= dt; continue; }
          d.y -= fall * (dodge ? 2.2 : 1) * dt * (g.quick ? 2 : 1);
          if (d.th) { d.th.pos = posOf(d.x, Math.max(0, d.y)); if (d.th.rot) d.th.rot[0] += dt * 4; }
        }
        if (d.y <= top && !d.checked) {
          d.checked = true;
          if (Math.abs(d.x - s.x) < reach && !(d.bad && s.inv > 0)) {
            if (d.bad) { s.bad++; s.inv = TUNE.dodgeInvSec; g.shake(0.35); g.sfx(o.hitSfx || 'splat'); g.fx(o.hitFx || 'food_splat', { pos: pl.chest }); pl.anim('hit'); pl.boing(-0.6); o.onHit?.(g, d); }
            else { s.good++; g.sfx(o.sfx || 'pickup', { rate: 1 + (s.good % 6) * 0.06 }); g.fx('pickup', { pos: pl.chest }); pl.boing(0.35); if (o.anim) pl.anim(o.anim, { speed: 1.8 }); g.score(15, 'catch'); o.onCatch?.(g, d, s.good); }
            kill(d); continue;
          }
        }
        if (d.y <= 0) { if (d.bad && dodge) s.good++; g.fx(o.landFx || (d.bad ? 'food_splat' : 'dust'), { pos: posOf(d.x, 0.1) }); g.sfx(o.landSfx || (d.bad ? 'splat' : 'thud'), { vol: 0.5 }); if (!d.bad) o.onMiss?.(g, d); else o.onLand?.(g, d); kill(d); }
      }
      s.drops = s.drops.filter(d => !d.done);
      g.counter(o.count_label || o.counter || (dodge ? 'Dodged' : 'Caught'), s.good, o.need ? Math.min(o.need, n) : n);
      if ((s.made >= n && !s.drops.length) || (o.need && s.good >= o.need)) return { score: clamp(s.good / Math.max(1, Math.min(o.need || n, s.total || 1)) - (dodge ? 0 : s.bad * 0.08)), good: s.good, bad: s.bad };
    },
    bot(s, i) {
      if (dodge) { const threat = x => s.drops.some(d => Math.abs(d.x - x) < reach * 1.5); if (threat(s.x) || s.goal !== undefined) { if (s.goal === undefined || threat(s.goal)) { let best = s.x, bd = 1e9; for (let x = -W; x <= W; x += 0.5) if (!threat(x) && Math.abs(x - s.x) < bd) { bd = Math.abs(x - s.x); best = x; } s.goal = best; } i.mx = clamp((s.goal - s.x) * 3, -1, 1); if (Math.abs(s.goal - s.x) < 0.2) s.goal = undefined; } return; }
      const d = s.drops.filter(d => !d.bad && !d.checked)[0]; if (d) i.mx = clamp((d.x - s.x) * 3, -1, 1);
    },
    end(s) { s.drops.forEach(kill); pl.mode = mode; pl.speed = 0; },
  });
}

// ---------------------------------------------------------------- aim and throw
// {targets:[target|actor|prop], need, kind, from, onHit(g,i,target), radius, dur, respawn}
export function fling(g, o) {
  const T = o.targets.map((t, i) => ({ t, i, hit: false })), need = Math.min(o.need || T.length, T.length), pl = g.player;
  const posOf = m => { const w = g.where(m.t); return w.actor ? (o.aimUp !== undefined ? w.actor.at(0, o.aimUp * w.actor.height, 0) : w.actor.chest) : w.prop ? w.prop.center : [...w.pos]; };
  const VW = 1280, VH = 1280 / (g.aspect || 16 / 9), R = (o.radius || TUNE.tossRadiusFrac) * ease(g);
  const scr = m => { const [x, y, z] = project(g, posOf(m), VW, VH); return [x / VW, y / VH, z]; };
  const nearest = s => { let b = null, bd = 1e9; for (const m of T) { if (m.hit) continue; const [x, y, z] = scr(m); if (z <= 0) continue; const d = Math.hypot((x - s.cx) * VW / VH, y - s.cy); if (d < bd) { bd = d; b = m; } } return [b, bd]; };
  keepInView(g, T.map(posOf), { pad: 0.6 });
  return activity(g, 'fling', { hint: 'Aim and press {attack} to throw', ...o }, {
    touch: ['attack'], pointer: true, labels: { attack: o.button || 'Throw' },
    state: { cx: 0.5, cy: 0.5, got: 0, shots: 0, cool: 0.3, flying: 0, paint(c, w, h, s) { for (const m of T) if (!m.hit) ringAt(c, g, w, h, posOf(m), Math.max(16, R * Math.min(h, w * 0.75) * 0.7), m === s.lock ? GREEN : GOLD, m === s.lock ? 5 : 3); reticle(c, s.cx * w, s.cy * h, s.lock ? GREEN : '#fff'); } },
    update(s, dt, g, i) {
      s.cx = i.ax * 0.5 + 0.5; s.cy = 0.5 - i.ay * 0.5; s.cool -= dt;
      const [m, d] = nearest(s); s.lock = m && d < R * (i.assist || i.device === 'touch' ? 1.6 : 1.15) ? m : null;
      g.counter(o.count || 'Hits', s.got, need);
      if (s.cool <= 0 && hit(i) && s.got + s.flying < need) {
        s.cool = TUNE.tossCoolSec; s.shots++;
        const from = o.from ? [...g.where(o.from).pos] : pl.at(0.2, pl.height * 0.75, 0.5), tgt = s.lock;
        if (pl && o.anim !== null) { if (tgt) pl.turn(posOf(tgt)); pl.anim(o.anim || 'throw', { speed: 1.5 }); }
        if (!o.onFire) g.sfx('throw');
        let to; if (tgt) { to = posOf(tgt); tgt.hit = true; s.flying++; } else { const any = m ? posOf(m) : g.cam.look; to = [any[0] + g.rand.range(-2, 2), Math.max(0, any[1] - 1.5), any[2] + g.rand.range(-1, 1)]; }
        const fl = o.flight || TUNE.tossFlightSec; let land;
        if (o.onFire) { o.onFire(g, to, tgt?.t, fl); land = g.wait(fl); }
        else { const p = g.addProp('fl' + ++g.seq, { ...K(o.kind || 'c-tomato'), pos: from, size: [0.3, 0.3, 0.3], scale: o.scale || 1 }); land = g.leap(p, to, fl, { arc: o.arc ?? 1, spin: 2 }).then(() => p.remove()); }
        land.then(() => {
          if (tgt) { s.flying--; s.got++; const q = posOf(tgt); g.fx(o.fx || 'hit', { pos: q }); g.sfx(o.sfx || 'bonk', { pos: q }); g.score(25, 'fling'); const w = g.where(tgt.t); if (w.prop?.breakable) w.prop.destroy(); o.onHit?.(g, tgt.i, tgt.t); if (o.respawn) tgt.hit = false; }
          else { g.fx('dust', { pos: to }); g.sfx('thud', { pos: to, vol: 0.5 }); o.onMiss?.(g); }
        });
      }
      if (s.got >= need) return { score: clamp(need / Math.max(need, s.shots) + 0.2) };
      if (o.dur && s.t > g.dur(o.dur, 8)) return { score: s.got / need };
    },
    bot(s, i) { const m = T.find(m => !m.hit); if (!m) return; const [x, y] = scr(m); i.ax = x * 2 - 1; i.ay = 1 - y * 2; if (s.cool <= 0 && s.t > 0.8) i.tap('attack'); },
  });
}

// ---------------------------------------------------------------- on-rails course with our own props
// {path, speed, width, body, items:[{u,x,y,bad,kind}] | n, fly, onGet, onHit, cam:[back,up], hop}
export function course(g, o) {
  const pts = o.path.map(p => [...g.where(p).pos]), L = pathLength(pts), W = o.width || 4, k = o.scale || 1, body = o.body || g.player, isA = !!body.uid;
  const was = body.mode, base = body.base; if (isA) { body.stop(); body.mode = 'fixed'; if (o.anim) body.base = o.anim; }
  const at = u => { const c = spline(pts, clamp(u)), a = spline(pts, clamp(u + 0.004)), b = spline(pts, clamp(u - 0.004)); return { c, yaw: yawTo(b, a) }; };
  const n = o.n || 14, items = (o.items || Array.from({ length: n }, (_, i) => ({ u: 0.08 + 0.86 * i / n, x: Math.sin(i * 1.7) * W * 0.7, y: o.fly ? Math.sin(i * 2.3) * (o.rise || 3) * 0.7 : 0, bad: o.bad !== false && i % (o.badEvery || 3) === 2 }))).map((m, i) => {
    const { c, yaw } = at(m.u), kind = m.kind || (m.bad ? (Array.isArray(o.bad) ? o.bad[i % o.bad.length] : o.bad || 'c-rock') : o.good || 'c-ring');
    const p = local(c, yaw, m.x, (m.y || 0) + (m.bad ? 0 : o.lift ?? 0), 0);
    return { ...m, i, p, th: g.addProp('crs' + i, { ...K(kind), pos: p, yaw, size: [1, 1, 1], scale: m.scale || (m.bad ? o.badScale : o.goodScale) || 1 }) };
  });
  const total = items.filter(m => !m.bad).length, R = (o.reach || TUNE.courseHitM) * k;
  const camWas = { ...g.cam.opts }, [back, up] = o.cam || [8 * k, 3.5 * k];
  const st = { u: 0, x: 0, y: 0, got: 0, hits: 0, slow: 0, hop: 0, v: 0 };
  const place = () => { const { c, yaw } = at(st.u), hy = st.hop > 0 ? Math.sin(Math.PI * (1 - st.hop / TUNE.courseHopSec)) * TUNE.courseHopM * k : 0; body.pos = local(c, yaw, st.x, st.y + hy, 0); st.yaw = yaw; if (isA) body.yaw = yaw; else { body.rot[1] = body.yaw = yaw; } };
  place();
  let first = true;
  g.cam.drive((cm, dt, rdt) => { const { c, yaw } = at(st.u), tall = isTall(g) ? 1.3 : 1, lag = isTall(g) ? 0.85 : 0.6, p = local(c, yaw, st.x * lag, up * tall + st.y * 0.6, -back * tall), l = local(c, yaw, st.x * (lag + 0.1), (o.lookUp ?? 1.2) * k + st.y * 0.7 - (tall > 1 ? 0.8 * k : 0), (o.ahead ?? 6) * k); if (first || !rdt) { cm.pos = p; cm.look = l; first = false; } else { const q = 1 - Math.exp(-8 * rdt); cm.pos = mix3(cm.pos, p, q); cm.look = mix3(cm.look, l, q); } cm.fov = 60; cm.roll = 0; }, { blend: o.blend ?? 0.4, reframe: false });
  return activity(g, 'course', { hint: o.fly ? 'Steer with {move}' : 'Steer with {move}, {jump} to hop', ...o }, {
    touch: o.fly ? [] : ['jump'], labels: { jump: o.button || 'Hop' }, state: st,
    update(s, dt, g, i) {
      s.slow -= dt; const want = (o.speed || 12) * (s.slow > 0 ? TUNE.courseSlowFrac : 1) * (g.quick ? 5 : 1) * (!o.fly && i.my > 0.5 ? 1.2 : 1);
      s.v = damp(s.v || want * 0.5, want, 3, dt); s.u = Math.min(1, s.u + s.v * dt / L);
      s.x = clamp(s.x + (o.mirror ? -i.mx : i.mx) * W * TUNE.courseSteerK * dt, -W, W);
      if (o.fly) s.y = clamp(s.y + i.my * (o.rise || 3) * 1.8 * dt, -(o.rise || 3), o.rise || 3);
      else { if (s.hop > 0) s.hop -= dt; else if (hit(i, ['jump', 'attack'])) { s.hop = TUNE.courseHopSec; g.sfx('jump'); if (isA) body.boing(0.5); } }
      place(); const roll = damp(s.roll || 0, i.mx * (o.bank ?? 0.25), 6, dt); s.roll = roll;
      if (isA) { body.roll = roll; body.speed = s.v; } else body.rot[2] = roll;
      for (const m of items) {
        if (m.done) continue; const du = (m.u - s.u) * L; if (du > R * 0.6) continue;
        const near = Math.abs(m.x - s.x) < R * (m.bad ? 0.8 : 1.15 * ease(g)) && (!o.fly || Math.abs((m.y || 0) - s.y) < R * 1.3) && !(m.bad && s.hop > 0.1 && !m.tall);
        if (near) { m.done = true; if (m.bad) { s.hits++; s.slow = TUNE.courseSlowSec; g.shake(0.45); g.sfx(o.hitSfx || 'crash'); g.fx(o.hitFx || 'hit_heavy', { pos: [m.p[0], m.p[1] + k, m.p[2]] }); if (isA) body.boing(-0.6); o.onHit?.(g, m); if (!o.keepBad) m.th.remove(); } else { s.got++; g.sfx(o.sfx || 'coin', { rate: 1 + (s.got % 8) * 0.05 }); g.fx(o.fx || 'sparkle', { pos: [m.p[0], m.p[1] + k, m.p[2]] }); g.score(15, 'course'); m.th.remove(); o.onGet?.(g, m, s.got); } }
        else if (du < -R) m.done = true;
      }
      g.counter(o.count || 'Rings', s.got, total);
      if (s.u >= 1) return { score: clamp((total ? s.got / total : 1) * 0.8 + 0.2 - s.hits * 0.04, 0.2, 1), hits: s.hits, got: s.got };
    },
    bot(s, i) { const m = items.find(m => !m.done); if (!m) return; let tx = m.x; if (m.bad) tx = clamp(m.x + (m.x > 0 ? -1 : 1) * R * 2, -W, W); i.mx = clamp((tx - s.x) * 2 / k, -1, 1) * (o.mirror ? -1 : 1); if (o.fly) i.my = clamp(((m.y || 0) - s.y) * 2, -1, 1); },
    end() { for (const m of items) m.th.remove(); if (isA) { body.mode = was; body.roll = 0; body.speed = 0; body.base = base; } else { body.rot[2] = 0; body.sync(); } g.cam.follow({ ...camWas, blend: 0.5 }); },
  });
}

// ---------------------------------------------------------------- keep a wandering spot covered (scratching, soothing, stirring)
// Move a cursor onto a drifting target to fill a meter. {dur, label, onFill}
export function seek(g, o = {}) {
  const D = g.dur(o.dur || 6, 1), B = { label: o.label || 'Relief', v: 0, color: GREEN }, R = 0.2 * ease(g);
  return activity(g, 'seek', { hint: 'Use {move} to follow the spot', ...o }, {
    touch: [], state: { x: 0, y: 0, tx: 0.4, ty: 0.2, v: 0, gauges: [B], on: false, paint(c, w, h, s) { const wide = w > h * 1.2, k = Math.min(w, h) * (wide ? 0.24 : 0.3), X = wide ? w * 0.74 : w / 2, Y = h / 2; c.fillStyle = s.on ? 'rgba(140,210,70,0.45)' : 'rgba(242,182,50,0.35)'; c.strokeStyle = s.on ? GREEN : GOLD; c.lineWidth = 4; c.beginPath(); c.arc(X + s.tx * k, Y - s.ty * k, R * k * 1.3, 0, 7); c.fill(); c.stroke(); reticle(c, X + s.x * k, Y - s.y * k); } },
    update(s, dt, g, i) {
      const f = (o.drift || 0.5) * pace(g); s.tx = Math.sin(s.t * f * 1.3 + 1) * 0.75; s.ty = Math.sin(s.t * f * 1.9) * 0.6;
      s.x = clamp(s.x + i.mx * 1.8 * dt, -1, 1); s.y = clamp(s.y + i.my * 1.8 * dt, -1, 1);
      s.on = Math.hypot(s.x - s.tx, s.y - s.ty) < R * 1.3;
      if (s.on) { s.v += dt / D; if ((s.snd = (s.snd || 0) - dt) <= 0) { s.snd = 0.4; g.sfx(o.sfx || 'scrub', { vol: 0.5 }); o.onStep?.(g, s); } }
      B.v = s.v; if (s.v >= 1 || s.t > D * 4 + 10) return { score: clamp(1.3 - s.t / (D * 4), 0.4, 1) };
    },
    bot(s, i) { i.mx = clamp((s.tx - s.x) * 6, -1, 1); i.my = clamp((s.ty - s.y) * 6, -1, 1); },
  });
}

// ---------------------------------------------------------------- flee along a route with pursuers that rubber-band
// Never a hard fail: getting caught is a comic stumble. {goal, via, chasers, speed, onCatch}
export function flee(g, o) {
  const pl = g.player, route = [...(o.via || []), o.goal], ch = o.chasers || [];
  return activity(g, 'flee', o, {
    control: 'walk', touch: ['jump'], state: { k: 0, caught: 0, inv: 1.5, re: 0 },
    update(s, dt, g, i) {
      const tgt = route[s.k]; g.ui.marker = { target: tgt }; s.inv -= dt; s.re -= dt;
      let near = 1e9;
      for (const [j, c] of ch.entries()) {
        const d = dist2(c.pos, pl.pos); near = Math.min(near, d);
        if (s.re <= 0) { const gap = (o.gap || TUNE.fleeGapM) * 0.5 + j * 0.8, sp = (o.speed || 5) * pace(g) * (d > gap * 2 ? 1.5 : d < gap ? 0.75 : 1.05) * (s.inv > 0 ? 0.3 : 1); c.go([...pl.pos], { speed: sp, timeout: 1.5, within: 0.5 }); }
      }
      if (s.re <= 0) s.re = 0.35;
      if (ch.length) g.meter(o.label || 'Right behind you!', 1 - near / 14);
      if (near < TUNE.fleeCatchM + pl.radius && s.inv <= 0 && !g.auto) { s.caught++; s.inv = 2.5; g.shake(0.3); g.sfx(o.sfx || 'boing'); pl.anim('stumble'); o.onCatch?.(g, s.caught); if (o.fail && s.caught >= (o.lives || 3)) g.fail(o.fail); }
      if (g.near(tgt, o.r || 3)) { o.onVia?.(g, s.k); if (++s.k >= route.length) return { score: clamp(1 - s.caught * 0.2, 0.4, 1) }; }
    },
    bot(s, i, g, t) { if (t.k !== s.k) { t.k = s.k; t.wp = null; t.walked = 0; } g.botWalk(route[s.k], t); },
    end() { for (const c of ch) c.stop(); },
  });
}

// ---------------------------------------------------------------- free-form on-foot task
// update(s,dt,g,i) -> result; bot(s,i,g,t). Helper `walkTo` for bots.
export function roam(g, o, def) { return activity(g, o.kind || 'roam', o, { control: 'walk', touch: undefined, ...def }); }
export function walkTo(g, t, target, r = 1.5) {
  if (t.m !== target) { t.m = target; t.wp = null; t.walked = 0; t.stuck = 0; }
  if (g.near(target, r)) return true; g.botWalk(target, t); return false;
}

// ---------------------------------------------------------------- one-button microgame
// {text, dur, kind:'mash'|'stop'|'alt'|'hold', n}
export function micro(g, o) {
  const D = (o.dur || TUNE.microSec) * ease(g), kind = o.kind || 'mash', n = o.n || (kind === 'mash' ? 10 : kind === 'alt' ? 8 : 1);
  const B = { label: o.label || o.text, v: 0 }, Tm = { label: '', v: 1, color: RED };
  if (kind === 'stop') { const c = g.rand.range(0.55, 0.8), z = 0.13 * ease(g); B.lo = c - z; B.hi = c + z; }
  if (kind === 'hold') { B.lo = 0.6; B.hi = 0.6 + 0.25 * ease(g); }
  g.banner(o.verb || o.text, '', TUNE.microIntroSec); g.sfx('go');
  return activity(g, 'micro', { text: o.text, ...o }, {
    touch: ['attack'], tap: true, labels: { attack: o.button || 'Go!' }, state: { v: 0, side: 0, gauges: [B, Tm], on: false },
    update(s, dt, g, i) {
      Tm.v = 1 - s.t / D; let res;
      if (kind === 'mash') { if (hit(i)) { s.v += 1 / n; g.sfx(o.sfx || 'tick', { vol: 0.6 }); o.onStep?.(g, s.v); } if (g.opts.autoMash && held(i)) s.v += dt * 0.6; B.v = s.v; if (s.v >= 0.999) res = 1; }
      else if (kind === 'alt') { let sd = i.mx > 0.5 ? 1 : i.mx < -0.5 ? -1 : 0; if (hit(i)) sd = -(s.side || 1); if (g.opts.autoMash && held(i) && Math.floor(s.t * 6) !== Math.floor((s.t - dt) * 6)) sd = -(s.side || 1); if (sd && sd !== s.side) { s.side = sd; s.v += 1 / n; g.sfx(o.sfx || 'tick', { vol: 0.6 }); o.onStep?.(g, s.v, sd); } B.v = s.v; if (s.v >= 0.999) res = 1; }
      else if (kind === 'stop') { B.v = 0.5 - 0.5 * Math.cos(s.t * 3.2 * pace(g)); o.onStep?.(g, B.v); if (s.t > 0.3 && hit(i)) res = B.v >= B.lo && B.v <= B.hi ? 1 : 0; }
      else if (kind === 'hold') { const h = held(i) || s.botHold; if (h) { s.on = true; B.v = Math.min(1, B.v + dt / 1.4); } o.onStep?.(g, B.v); if (s.on && (!h || B.v >= 1)) res = B.v >= B.lo && B.v <= B.hi ? 1 : 0; }
      if (res === undefined && s.t >= D) res = 0;
      if (res !== undefined) { g.sfx(res ? 'success' : 'fail'); return { score: res }; }
    },
    bot(s, i, g, t) {
      if (s.t < 0.5) return;
      if (kind === 'mash') tapper(10)(s, i, g, t); else if (kind === 'alt') i.mx = Math.floor(s.t * 8) % 2 ? 1 : -1;
      else if (kind === 'stop') { if (Math.abs(B.v - (B.lo + B.hi) / 2) < 0.06) i.tap('attack'); } else s.botHold = B.v < (B.lo + B.hi) / 2;
    },
  });
}

// ---------------------------------------------------------------- call and response buttons
// A prompt shows one of several actions; answer in time. {calls:[{a,label,text}], labels, window, onStep}
export function calls(g, o) {
  const list = g.quick ? o.calls.slice(0, 2) : o.calls, acts = [...new Set(o.calls.map(c => c.a))], win = (o.window || 2.2) * ease(g);
  const B = { label: '', v: 1, color: GOLD };
  return activity(g, 'calls', o, {
    touch: acts, labels: o.labels, state: { i: -1, good: 0, left: 0, gap: 0.3, gauges: [B], pips: [0, list.length] },
    update(s, dt, g, i) {
      if (s.gap > 0) { s.gap -= dt; for (const a of acts) i.consume(a); if (s.gap <= 0) { s.i++; if (s.i >= list.length) return { score: s.good / list.length }; s.left = win; const c = list[s.i]; B.label = `${c.text || o.labels?.[c.a] || c.a}`; s.say = `${c.text || o.labels?.[c.a]} {${c.a}}`; g.sfx('prompt'); g.ui.prompt = null; o.onCall?.(g, c, s.i); } return; }
      const c = list[s.i]; s.left -= dt; B.v = s.left / win; B.label = o.labels?.[c.a] || '';
      let pressed = null; for (const a of acts) if (i.consume(a)) pressed = a;
      if (pressed || s.left <= 0) { const ok = pressed === c.a; if (ok) s.good++; g.sfx(ok ? 'prompt_hit' : 'prompt_miss'); o.onStep?.(g, s.i, ok, c); s.pips[0] = s.i + 1; s.say = ''; s.gap = o.gap ?? 0.6; }
    },
    bot(s, i) { if (s.gap <= 0 && s.left < win - 0.5 && list[s.i]) i.tap(list[s.i].a); },
  });
}
export { timer, RED, GREEN, GOLD, approach, dampAngle, dist };
